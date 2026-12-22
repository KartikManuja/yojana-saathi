from pathlib import Path
from langchain_community.document_loaders import PyPDFLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter

DATA_DIR = Path("data")


def load_documents(data_dir: Path = DATA_DIR):
    """Load every PDF in the folder, one Document per page."""
    docs = []
    for pdf in sorted(data_dir.glob("*.pdf")):
        pages = PyPDFLoader(str(pdf)).load()
        for p in pages:
            p.metadata["page"] = p.metadata["page"] + 1   # 1-based, matches the PDF viewer
            p.metadata["source"] = pdf.name
        docs.extend(pages)
    return docs


def chunk_documents(docs, chunk_size: int = 800, chunk_overlap: int = 100):
    """Split pages into overlapping chunks. Metadata is carried over."""
    docs = [d for d in docs if d.page_content.strip()]   # drop empty pages
    splitter = RecursiveCharacterTextSplitter(
        chunk_size=chunk_size, chunk_overlap=chunk_overlap
    )
    return splitter.split_documents(docs)


if __name__ == "__main__":
    pages = load_documents()
    chunks = chunk_documents(pages)
    print(f"{len(pages)} pages -> {len(chunks)} chunks")
    print("\nSample chunk metadata:", chunks[3].metadata)
    print("\nSample chunk text:\n", chunks[3].page_content)