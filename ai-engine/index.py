import os
import shutil
from pathlib import Path
from dotenv import load_dotenv
from langchain_google_genai import GoogleGenerativeAIEmbeddings
from langchain_qdrant import QdrantVectorStore, FastEmbedSparse, RetrievalMode
from ingest import load_documents, chunk_documents

load_dotenv()
SOURCE_DB_PATH = Path(__file__).resolve().parent / "qdrant_db"
DB_PATH = str(SOURCE_DB_PATH)
COLLECTION = "schemes"


def _get_runtime_db_path() -> str:
    """Copy bundled Qdrant store to /tmp on Vercel since /var/task is read-only."""
    if not os.getenv("VERCEL"):
        return DB_PATH
    tmp_db = Path("/tmp/qdrant_db")
    if not tmp_db.exists() and SOURCE_DB_PATH.exists():
        shutil.copytree(SOURCE_DB_PATH, tmp_db)
    return str(tmp_db)


embeddings = GoogleGenerativeAIEmbeddings(
    model=os.getenv("EMBED_MODEL", "models/gemini-embedding-001")
)
sparse_kwargs = {"cache_dir": "/tmp/fastembed_cache"} if os.getenv("VERCEL") else {}
sparse = FastEmbedSparse(model_name="Qdrant/bm25", **sparse_kwargs)


def build_index():
    chunks = chunk_documents(load_documents())
    shutil.rmtree(DB_PATH, ignore_errors=True)
    store = QdrantVectorStore.from_documents(
        chunks,
        embedding=embeddings,
        sparse_embedding=sparse,
        retrieval_mode=RetrievalMode.HYBRID,
        path=DB_PATH,
        collection_name=COLLECTION,
    )
    print(f"Indexed {len(chunks)} chunks (dense + BM25)")
    return store


def load_index():
    return QdrantVectorStore.from_existing_collection(
        embedding=embeddings,
        sparse_embedding=sparse,
        retrieval_mode=RetrievalMode.HYBRID,
        path=_get_runtime_db_path(),
        collection_name=COLLECTION,
    )


if __name__ == "__main__":
    build_index()