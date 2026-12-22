from typing import TypedDict
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.memory import MemorySaver

import ask  # your existing functions: retrieve, grade_chunks, generate, ...


# ---------- STATE: the data shared by all steps ----------
class State(TypedDict, total=False):
    question: str
    search_query: str      # rewritten query (empty = use the question)
    docs: list             # chunks just retrieved
    good: list             # chunks that passed grading
    origin: str            # "PDFs" or the official web
    used_web: bool
    rewrites: int          # retry counters stop infinite loops
    gen_count: int
    problems: list         # what verification found wrong
    answer: str


# ---------- NODES ----------
def retrieve_node(state: State):
    query = state.get("search_query") or state["question"]
    return {"docs": ask.retrieve(query), "origin": "PDFs"}


def grade_node(state: State):
    return {"good": ask.grade_chunks(state["question"], state["docs"])}


def rewrite_node(state: State):
    print("[no relevant chunks, rewriting query]")
    return {
        "search_query": ask.rewrite_query(state["question"]),
        "rewrites": state.get("rewrites", 0) + 1,
    }


def web_node(state: State):
    print("[searching official sites]")
    return {
        "docs": ask.web_search(state["question"]),
        "origin": "official web (gov.in / nic.in)",
        "used_web": True,
        "answer": "",          # clear any earlier "not found" answer
    }


def generate_node(state: State):
    text = ask.generate(state["question"], state["good"], feedback=state.get("problems"))
    return {"answer": text, "gen_count": state.get("gen_count", 0) + 1}


def verify_node(state: State):
    problems = ask.check_citations(state["answer"], state["good"]) + \
               ask.judge_answer(state["answer"], state["good"])
    if problems:
        print(f"[verification failed: {problems}]")
    return {"problems": problems}


def not_found_node(state: State):
    return {"answer": "I could not find this in the documents or on official sites.",
            "good": []}


def unverified_node(state: State):
    return {"answer": "I found related passages but could not verify an answer "
                      "against them. Please check the official source directly."}


# ---------- ROUTERS ----------
def after_grade(state: State):
    if state["good"]:
        return "generate"
    if state.get("used_web"):
        return "not_found"                    # the web was the last resort
    if state.get("rewrites", 0) < 1:
        return "rewrite"                      # one corrective retry
    return "web"


def after_generate(state: State):
    if state["answer"].startswith("I could not find"):
        if state.get("used_web"):
            return "not_found"                # already tried the web: give up
        return "web"                          # PDFs did not answer: try the web once
    return "verify"


def after_verify(state: State):
    if not state["problems"]:
        return "end"
    if state.get("gen_count", 0) < 2:
        return "generate"                     # one regeneration with feedback
    return "unverified"


# ---------- BUILD THE GRAPH ----------
g = StateGraph(State)
g.add_node("retrieve", retrieve_node)
g.add_node("grade", grade_node)
g.add_node("rewrite", rewrite_node)
g.add_node("web", web_node)
g.add_node("generate", generate_node)
g.add_node("verify", verify_node)
g.add_node("not_found", not_found_node)
g.add_node("unverified", unverified_node)

g.add_edge(START, "retrieve")
g.add_edge("retrieve", "grade")
g.add_conditional_edges("grade", after_grade, {
    "generate": "generate", "rewrite": "rewrite",
    "web": "web", "not_found": "not_found",
})
g.add_edge("rewrite", "retrieve")
g.add_edge("web", "grade")
g.add_conditional_edges("generate", after_generate, {
    "verify": "verify", "web": "web", "not_found": "not_found",
})
g.add_conditional_edges("verify", after_verify, {
    "end": END, "generate": "generate", "unverified": "unverified",
})
g.add_edge("not_found", END)
g.add_edge("unverified", END)

graph = g.compile(checkpointer=MemorySaver())


def run(question: str, thread_id: str = "session-1"):
    config = {"configurable": {"thread_id": thread_id}}
    # reset the per-question fields: the checkpointer remembers old state
    return graph.invoke({
        "question": question, "search_query": "", "docs": [], "good": [],
        "used_web": False, "rewrites": 0, "gen_count": 0, "problems": [],
        "answer": "",
    }, config)


if __name__ == "__main__":
    print("Ask about a scheme (blank line to quit).")
    while True:
        q = input("\nQuestion: ").strip()
        if not q:
            break
        out = run(q)
        print("\nANSWER:\n", out["answer"])
        if out.get("good"):
            print(f"\nSOURCES USED (from {out['origin']}):")
            for s in sorted({ask.label(d) for d in out["good"]}):
                print("  -", s)