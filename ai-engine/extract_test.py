import os
from dotenv import load_dotenv
from langchain.chat_models import init_chat_model
from models import UserProfile

load_dotenv()

llm = init_chat_model(
    os.getenv("LLM_MODEL", "gemini-3.5-flash-lite"),
    model_provider="google_genai",
)
extractor = llm.with_structured_output(UserProfile)

PROMPT = (
    "Extract the user's details from the text. "
    "Use null for anything not clearly stated. Do not guess.\n\n"
)

text = "I am a 45 year old farmer from MP"
profile = extractor.invoke(PROMPT + text)

print(profile)
print(profile.model_dump())