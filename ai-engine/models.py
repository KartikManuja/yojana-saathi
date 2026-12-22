from typing import Optional, Literal
from pydantic import BaseModel, Field

class UserProfile(BaseModel):
    age: Optional[int] = Field(None, description="Age in years, only if stated")
    gender: Optional[Literal["male", "female", "other"]] = Field(
        None, description="Gender, only if stated"
    )
    state: Optional[str] = Field(
        None, description="Full Indian state name, e.g. 'Madhya Pradesh' for 'MP'"
    )
    annual_income: Optional[int] = Field(
        None, description="Annual household income in rupees, only if stated"
    )
    occupation: Optional[str] = Field(
        None, description="e.g. farmer, student, laborer, only if stated"
    )