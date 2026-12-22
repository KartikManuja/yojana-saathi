# Yojana Saathi

An AI-powered assistant for discovering and understanding **Indian government schemes**, built with a React + TypeScript frontend, an Express + MongoDB backend, and a FastAPI + LangGraph RAG engine with citation verification.

## Live Deployment

- **Frontend:** https://yojana-saathi-ochre.vercel.app
- **Backend API:** https://yojana-saathi-server.vercel.app
- **AI Engine:** https://yojana-saathi-ai.vercel.app

## Architecture

```text
yojana-saathi/
├── frontend/          # React 19 + TypeScript + Vite + Tailwind CSS v4
│   └── src/
│       ├── api.ts
│       ├── App.tsx
│       └── components/
│           ├── AuthForm.tsx
│           └── ChatInterface.tsx
├── backend/           # Express 5 + TypeScript + Mongoose + JWT Auth
│   └── src/
│       ├── index.ts
│       ├── middleware/auth.ts
│       └── models/
│           ├── User.ts
│           └── Conversation.ts
└── ai-engine/         # Python FastAPI + LangGraph + Qdrant Hybrid RAG
    ├── app.py         # Vercel FastAPI entrypoint
    ├── server.py      # FastAPI `/ask` endpoint
    ├── graph.py       # LangGraph retrieve → grade → rewrite/web → generate → verify pipeline
    ├── ask.py         # Retrieval, grading, generation, and citation verification
    ├── index.py       # Qdrant dense (Gemini) + sparse (BM25) hybrid index
    ├── ingest.py      # PDF loading & chunking
    └── data/          # Official scheme PDF documents
```

## Key Features

- **User Authentication:** JWT-based registration and login with bcrypt password hashing (`POST /api/auth/register`, `POST /api/auth/login`).
- **Persistent Conversations:** Saved chat threads per user in MongoDB (`GET /api/chats`, `GET /api/chats/:id`, `POST /api/chat`).
- **Corrective & Verifiable RAG Pipeline:**
  - Hybrid vector + BM25 search via Qdrant (`langchain-qdrant` + `fastembed`) over scheme PDFs.
  - Relevance grading and automatic query rewriting if retrieved chunks are insufficient.
  - Official domain web search fallback (`gov.in` / `nic.in`) via Tavily when PDFs lack the answer.
  - Dual-stage verification (deterministic citation check + LLM claim-support judge) before returning answers.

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

Install dependencies, build the local Qdrant index from `ai-engine/data/`, and start FastAPI:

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
