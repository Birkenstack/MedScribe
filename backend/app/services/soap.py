from typing import List

from app.models import ClinicalFacts, ICDSuggestion, SOAPNoteDraft


def _format_list(items: List[str], empty_text: str = "Not specified") -> str:
    return ", ".join(items) if items else empty_text


def build_soap_note(
    transcript: str,
    facts: ClinicalFacts,
    icd_suggestions: List[ICDSuggestion],
) -> SOAPNoteDraft:
    symptom_text = _format_list(facts.symptoms)
    risk_text = _format_list(facts.risk_factors)
    med_text = _format_list(facts.medications)
    allergy_text = _format_list(facts.allergies, empty_text="No allergies documented")
    duration = facts.duration or "unspecified duration"

    subjective = (
        f"Patient reports {symptom_text} for {duration}. "
        f"Risk factors noted: {risk_text}. "
        f"Current medications: {med_text}. Allergies: {allergy_text}."
    )

    objective = (
        "Transcript-derived objective data only (no vitals/physical exam available in this MVP). "
        "Consider confirming ECG, troponin, and focused cardiopulmonary exam findings."
    )

    top_codes = ", ".join([f"{item.code} ({item.description})" for item in icd_suggestions[:3]])
    if not top_codes:
        top_codes = "No specific ICD-10 candidates detected"

    assessment = (
        f"Provisional differential based on transcript context: {top_codes}. "
        "Final diagnosis requires clinician verification."
    )

    plan = (
        "1) Verify symptom chronology and red flags. "
        "2) Confirm medication/allergy history in chart. "
        "3) Order/confirm indicated diagnostics based on clinician judgment. "
        "4) Edit this draft before signing."
    )

    return SOAPNoteDraft(
        subjective=subjective,
        objective=objective,
        assessment=assessment,
        plan=plan,
        editable=True,
    )
