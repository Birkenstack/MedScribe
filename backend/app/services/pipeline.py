from app.models import ScribeResult
from app.services.facts_extractor import extract_clinical_facts
from app.services.icd_ranker import rank_icd10_suggestions
from app.services.soap import build_soap_note
from app.services.summary import generate_patient_summary
from app.services.text_correction import apply_text_corrections


def run_scribe_pipeline(transcript: str) -> ScribeResult:
    corrected_text, correction_events, correction_model = apply_text_corrections(transcript)
    facts = extract_clinical_facts(corrected_text)
    icd = rank_icd10_suggestions(corrected_text)
    soap = build_soap_note(corrected_text, facts, icd)
    summary = generate_patient_summary(facts)

    return ScribeResult(
        corrected_transcript=corrected_text,
        correction_events=correction_events,
        correction_model=correction_model,
        extracted_facts=facts,
        soap_note_draft=soap,
        icd10_suggestions=icd,
        patient_summary=summary,
    )
