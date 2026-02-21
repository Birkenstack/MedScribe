from typing import List, Literal, Optional

from pydantic import BaseModel, Field

DISCLAIMER_TEXT = "For clinician review only. Not medical advice."


class TranscriptFullRequest(BaseModel):
    transcript: str = Field(..., min_length=1, description="Complete transcript text")


class TranscriptChunkRequest(BaseModel):
    session_id: str = Field(..., min_length=1)
    chunk: str = Field(default="")
    is_final: bool = False


class ClinicalFacts(BaseModel):
    age: Optional[int] = None
    duration: Optional[str] = None
    symptoms: List[str] = Field(default_factory=list)
    risk_factors: List[str] = Field(default_factory=list)
    medications: List[str] = Field(default_factory=list)
    allergies: List[str] = Field(default_factory=list)


class SOAPNoteDraft(BaseModel):
    subjective: str
    objective: str
    assessment: str
    plan: str
    editable: bool = True


class EvidencePointer(BaseModel):
    start: int
    end: int
    snippet: str


class ICDSuggestion(BaseModel):
    code: str
    description: str
    score: float
    evidence: List[EvidencePointer] = Field(default_factory=list)


class PatientSummary(BaseModel):
    english: str
    spanish: str
    chinese: str
    disclaimer: str = DISCLAIMER_TEXT


class ScribeResult(BaseModel):
    corrected_transcript: str
    correction_events: List[str] = Field(default_factory=list)
    extracted_facts: ClinicalFacts
    soap_note_draft: SOAPNoteDraft
    icd10_suggestions: List[ICDSuggestion]
    patient_summary: PatientSummary
    disclaimer: str = DISCLAIMER_TEXT


class StreamTranscriptResponse(BaseModel):
    status: Literal["collecting", "completed"]
    session_id: str
    collected_chars: int
    corrected_transcript: Optional[str] = None
    result: Optional[ScribeResult] = None
    disclaimer: str = DISCLAIMER_TEXT
