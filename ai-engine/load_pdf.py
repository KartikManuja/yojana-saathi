from langchain_community.document_loaders import PyPDFLoader

docs = PyPDFLoader("data/RevisedPM-KISANOperationalGuidelines(English).pdf").load()

print(len(docs), "pages")
print(docs[0].page_content[:500])
print(docs[0].metadata)