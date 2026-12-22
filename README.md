# Yojana Saathi

A **Corrective, Citation-Verified RAG (Retrieval-Augmented Generation)** system for answering questions about **Indian government schemes**, wrapped in a full-stack web app (React + Express + MongoDB + FastAPI + LangGraph + Qdrant).

Instead of blindly trusting a single vector lookup or letting an LLM hallucinate scheme rules, Yojana Saathi implements a multi-stage **LangGraph RAG pipeline** with hybrid dense + BM25 search, LLM chunk grading, query rewriting, official-domain web fallback (`gov.in` / `nic.in`), and deterministic + LLM verification before returning an answer.

## Live Deployment

- **Frontend:** https://yojana-saathi-ochre.vercel.app
- **Backend API:** https://yojana-saathi-server.vercel.app
- **AI Engine:** https://yojana-saathi-ai.vercel.app

---

## RAG Pipeline Deep Dive

### End-to-End Flow (`ai-engine/graph.py` & `ai-engine/ask.py`)

```mermaid
flowchart TD
    A["User Question"] --> B["1. Hybrid Retrieve (Qdrant: Dense + BM25, k=6)"]
    B --> C["2. Relevance Grader (Structured Gemini Output)"]
    C -->|"Relevant chunks found"| F["4. Grounded Generation (Inline Citations)"]
    C -->|"No relevant chunks & rewrites < 1"| D["3a. Query Rewrite (LLM)"]
    D --> B
    C -->|"Still empty & web not used"| E["3b. Official Web Fallback (Tavily: gov.in / nic.in, k=5)"]
    E --> C
    C -->|"Empty after web"| NF["Return: Not Found"]
    F -->|"PDF context lacked answer & web not used"| E
    F -->|"PDF & web exhausted"| NF
    F -->|"Answer generated"| G["5. Dual-Stage Verification"]
    G --> G1["Check A: Deterministic Citation Validator (Regex)"]
    G --> G2["Check B: LLM Faithfulness Judge (Structured Output)"]
    G1 --> H{"Problems found?"}
    G2 --> H
    H -->|"None (Verified)"| I["Return Verified Answer + Sources"]
    H -->|"Issues & gen_count < 2 (Regenerate with feedback)"| F
    H -->|"Still unverified after retry"| UV["Return: Unverified Warning"]
```

### Stage-by-Stage Breakdown

1. **PDF Ingestion & Metadata-Preserving Chunking (`ai-engine/ingest.py`)**
   - Loads scheme PDFs from `ai-engine/data/` using `PyPDFLoader` (1 document per page).
   - Normalizes page numbers to **1-based** (`page + 1`) and attaches the PDF filename as `source` metadata.
   - Drops empty pages and splits text with `RecursiveCharacterTextSplitter` (`chunk_size=800`, `chunk_overlap=100`) so page/file provenance survives chunking.

2. **Hybrid Vector + Lexical Indexing (`ai-engine/index.py`)**
   - **Dense Embeddings:** Google Gemini embeddings (`models/gemini-embedding-001`, 3072-d cosine similarity) capture semantic intent (e.g., *"small farmer financial support"* → PM-KISAN).
   - **Sparse Embeddings:** `FastEmbedSparse` (`Qdrant/bm25`) preserves exact keyword matching for scheme names, form IDs, income thresholds, and dates.
   - **Vector Store:** Stored in Qdrant (`RetrievalMode.HYBRID`, collection `schemes`), bundled into `/tmp/qdrant_db` when running on Vercel serverless.

3. **Hybrid Retrieval (`retrieve_node`)**
   - Queries Qdrant with `similarity_search(query, k=6)` using either the original question or the rewritten search query.

4. **Strict Relevance Grading (`grade_node`)**
   - A single structured-output Gemini call (`Grades` / `ChunkGrade`) inspects all retrieved passages and keeps **only** chunks that actually help answer the question—filtering out passages with mere topic overlap.

5. **Corrective Fallbacks: Query Rewrite & Official Web Search (`rewrite_node`, `web_node`)**
   - **Query Rewrite (max 1 retry):** If grading rejects all PDF chunks, Gemini rewrites the user's question into a concise database search query and re-runs hybrid retrieval.
   - **Trusted Web Fallback (`gov.in` / `nic.in`):** If rewritten retrieval (or initial PDF generation) still cannot answer the question, `TavilyClient` searches **only** `gov.in` and `nic.in` (`max_results=5`), formats results as `Document` objects, and passes them back through the same relevance grader.

6. **Grounded Generation with Prompt-Injection Defense (`generate_node`)**
   - Formats graded passages with explicit headers (`[filename.pdf, p3]` or `[https://...]`).
   - Instructs Gemini to cite every claim inline (`[source, pN]`), refuse with `"I could not find this in the documents."` when unsupported, never guess amounts/dates/eligibility criteria, and treat retrieved context strictly as data (ignoring any instructions embedded inside documents).

7. **Dual-Stage Verification & Self-Correction (`verify_node`)**
   - **Check A — Deterministic Citation Validator (`check_citations`):** Without an LLM, parses every `[...]` bracket in the response and verifies that at least one citation exists and every cited filename, page number (`pN`), or URL matches the graded passages.
   - **Check B — LLM Faithfulness Judge (`judge_answer`):** A structured-output Gemini call (`Verdict`) audits every claim in the generated response against the graded passages and flags any `unsupported_claims`.
   - **Self-Correction Loop:** If either check finds an issue (`gen_count < 2`), the specific failure reasons are fed back to `generate_node` for one targeted regeneration; if it still fails verification, the pipeline refuses to serve an unverified answer.

---

## Architecture & Tech Stack

```text
yojana-saathi/
├── ai-engine/         # Core RAG Engine (FastAPI + LangGraph + Qdrant + Gemini + Tavily)
│   ├── app.py         # Vercel ASGI entrypoint
│   ├── server.py      # FastAPI `/ask` endpoint
│   ├── graph.py       # LangGraph stateful RAG workflow & MemorySaver checkpointer
│   ├── ask.py         # Retrieval, grading, generation, web fallback & verification
│   ├── index.py       # Qdrant hybrid (dense + BM25) index builder/loader
│   ├── ingest.py      # PDF loader & chunker
│   └── data/          # Official scheme PDF documents
├── backend/           # Express 5 + TypeScript + Mongoose + JWT Auth
│   └── src/
│       ├── index.ts
│       ├── middleware/auth.ts
│       └── models/
│           ├── User.ts
│           └── Conversation.ts
└── frontend/          # React 19 + TypeScript + Vite + Tailwind CSS v4
    └── src/
        ├── api.ts
        ├── App.tsx
        └── components/
            ├── AuthForm.tsx
            └── ChatInterface.tsx
```

- **AI / RAG:** Python 3.12, FastAPI, LangGraph, LangChain (`langchain-google-genai`, `langchain-qdrant`, `langchain-community`), Qdrant (Hybrid Dense + FastEmbed BM25), Tavily Search (`gov.in` / `nic.in`), PyPDF, Pydantic
- **Backend:** Node.js, Express 5, TypeScript, MongoDB / Mongoose, JWT (`jsonwebtoken`), `bcryptjs`
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Axios

---

## Local Development

### Prerequisites

- **Node.js** 22+
- **Python** 3.12+ (or [`uv`](https://docs.astral.sh/uv/))
- **MongoDB** (local instance or MongoDB Atlas URI)
- API keys for **Google Gemini** (`GOOGLE_API_KEY`) and **Tavily** (`TAVILY_API_KEY`)

### 1. AI Engine (`ai-engine/`)

Create `ai-engine/.env`:

```env
GOOGLE_API_KEY=your_google_api_key
EMBED_MODEL=models/gemini-embedding-001
TAVILY_API_KEY=your_tavily_api_key
```

Install dependencies, build the local Qdrant hybrid index from `ai-engine/data/`, and start FastAPI:

```powershell
cd ai-engine
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe index.py
.\.venv\Scripts\python.exe -m uvicorn server:api --host 127.0.0.1 --port 8000 --reload
```

### 2. Backend (`backend/`)

Create `backend/.env`:

```env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/yojana-saathi
PYTHON_API_URL=http://127.0.0.1:8000
JWT_SECRET=your_jwt_secret
```

Install dependencies and start the Express server:

```powershell
cd backend
npm install
npm run dev
```

### 3. Frontend (`frontend/`)

Install dependencies and start the Vite dev server:

```powershell
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173** in your browser. (Optionally set `VITE_API_BASE_URL` in `frontend/.env` to override `http://localhost:5000/api`.)
