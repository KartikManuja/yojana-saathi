from fastapi import FastAPI
from pydantic import BaseModel
from graph import graph as rag_graph

api = FastAPI(title="Yojana Saathi AI Engine")


class AskRequest(BaseModel):
    question: str
    thread_id: str = "default-session"


@api.post("/ask")
def ask_yojana(req: AskRequest):
    result = rag_graph.invoke(
        {"question": req.question},
        config={"configurable": {"thread_id": req.thread_id}},
    )

    sources = []
    for doc in result.get("good", []):
        sources.append({
            "content": doc.page_content,
            "source": doc.metadata.get("source", "Unknown"),
            "page": doc.metadata.get("page"),
        })

    return {
        "answer": result.get("answer", ""),
        "origin": result.get("origin"),
        "sources": sources,
    }