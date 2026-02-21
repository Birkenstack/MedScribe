import re
from typing import Dict, List

from app.models import EvidencePointer, ICDSuggestion

ICD_RULES: List[Dict[str, object]] = [
    {
        "code": "R07.9",
        "description": "Chest pain, unspecified",
        "weight": 1.0,
        "keywords": ["chest pain", "chest pains", "chest pressure"],
    },
    {
        "code": "R06.02",
        "description": "Shortness of breath",
        "weight": 0.9,
        "keywords": ["shortness of breath", "breathless", "dyspnea"],
    },
    {
        "code": "I10",
        "description": "Essential (primary) hypertension",
        "weight": 0.6,
        "keywords": ["blood pressure", "hypertension", "lisinopril"],
    },
    {
        "code": "E11.9",
        "description": "Type 2 diabetes mellitus without complications",
        "weight": 0.6,
        "keywords": ["diabetes", "metformin", "insulin"],
    },
    {
        "code": "Z72.0",
        "description": "Tobacco use, current",
        "weight": 0.5,
        "keywords": ["smoke", "smoking", "pack per day"],
    },
]


def _find_evidence(transcript: str, keyword: str) -> List[EvidencePointer]:
    pattern = re.compile(re.escape(keyword), flags=re.IGNORECASE)
    items: List[EvidencePointer] = []

    for match in pattern.finditer(transcript):
        start, end = match.span()
        left = max(0, start - 25)
        right = min(len(transcript), end + 25)
        snippet = transcript[left:right].strip().replace("\n", " ")
        items.append(EvidencePointer(start=start, end=end, snippet=snippet))

    return items


def rank_icd10_suggestions(transcript: str) -> List[ICDSuggestion]:
    ranked: List[ICDSuggestion] = []

    for rule in ICD_RULES:
        all_evidence: List[EvidencePointer] = []
        for keyword in rule["keywords"]:
            all_evidence.extend(_find_evidence(transcript, str(keyword)))

        if not all_evidence:
            continue

        weight = float(rule["weight"])
        score = round(weight * len(all_evidence), 3)
        ranked.append(
            ICDSuggestion(
                code=str(rule["code"]),
                description=str(rule["description"]),
                score=score,
                evidence=all_evidence[:3],
            )
        )

    ranked.sort(key=lambda item: item.score, reverse=True)
    return ranked
