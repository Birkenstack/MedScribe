import re
from typing import Dict, List, Optional

from app.models import ClinicalFacts

SYMPTOM_KEYWORDS: Dict[str, List[str]] = {
    "chest pain": ["chest pain", "chest pains", "chest pressure"],
    "shortness of breath": ["shortness of breath", "breathless", "dyspnea"],
    "fatigue": ["fatigue", "tired", "exhausted"],
    "cough": ["cough"],
    "fever": ["fever"],
    "headache": ["headache"],
}

RISK_FACTOR_KEYWORDS: Dict[str, List[str]] = {
    "smoking": ["smoke", "smoking", "pack per day"],
    "family history of early cardiac disease": ["family history", "heart attack at", "dad had a heart attack"],
    "diabetes": ["diabetes", "diabetic"],
    "hypertension": ["high blood pressure", "hypertension"],
    "hyperlipidemia": ["high cholesterol", "hyperlipidemia"],
}

KNOWN_MEDICATIONS = [
    "metformin",
    "lisinopril",
    "atorvastatin",
    "aspirin",
    "ibuprofen",
    "insulin",
    "albuterol",
    "amoxicillin",
]


def _extract_age(text: str) -> Optional[int]:
    match = re.search(r"\b(\d{1,3})\s*(?:year[- ]old|yo)\b", text, flags=re.IGNORECASE)
    if not match:
        return None
    age = int(match.group(1))
    if 0 < age < 120:
        return age
    return None


def _extract_duration(text: str) -> Optional[str]:
    match = re.search(
        r"\bfor\s+([a-zA-Z0-9\s-]{1,40}?(?:day|days|week|weeks|month|months|year|years))\b",
        text,
        flags=re.IGNORECASE,
    )
    if match:
        return match.group(1).strip()

    alt = re.search(
        r"\b(\d+\s*(?:day|days|week|weeks|month|months|year|years))\b",
        text,
        flags=re.IGNORECASE,
    )
    return alt.group(1).strip() if alt else None


def _keyword_hits(text: str, mapping: Dict[str, List[str]]) -> List[str]:
    lowered = text.lower()
    hits: List[str] = []
    for canonical, aliases in mapping.items():
        if any(alias in lowered for alias in aliases):
            hits.append(canonical)
    return hits


def _extract_medications(text: str) -> List[str]:
    lowered = text.lower()
    meds = [med for med in KNOWN_MEDICATIONS if med in lowered]

    # Extra generic pattern for "take X"
    for match in re.finditer(r"\b(?:take|takes|taking)\s+([a-zA-Z0-9-]+)", lowered):
        candidate = match.group(1).strip()
        if len(candidate) > 2 and candidate not in meds:
            meds.append(candidate)

    return meds


def _extract_allergies(text: str) -> List[str]:
    allergies: List[str] = []
    lowered = text.lower()

    if "no known allergies" in lowered or "no other allergies" in lowered:
        allergies.append("No known additional allergies")

    for match in re.finditer(
        r"\ballergic\s+to\s+([a-zA-Z0-9,\s-]+?)(?:[\.;\n]|$)",
        text,
        flags=re.IGNORECASE,
    ):
        phrase = match.group(1).strip().rstrip(",")
        if phrase and phrase.lower() not in [a.lower() for a in allergies]:
            allergies.append(phrase)

    return allergies


def extract_clinical_facts(transcript: str) -> ClinicalFacts:
    return ClinicalFacts(
        age=_extract_age(transcript),
        duration=_extract_duration(transcript),
        symptoms=_keyword_hits(transcript, SYMPTOM_KEYWORDS),
        risk_factors=_keyword_hits(transcript, RISK_FACTOR_KEYWORDS),
        medications=_extract_medications(transcript),
        allergies=_extract_allergies(transcript),
    )
