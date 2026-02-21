from app.services.pipeline import run_scribe_pipeline


def test_pipeline_basic_extraction() -> None:
    transcript = (
        "Patient is a 54 year old with chess pains for three days. "
        "Patient is allergic to penicillin and takes metformin."
    )
    result = run_scribe_pipeline(transcript)

    assert "chest pains" in result.corrected_transcript.lower()
    assert result.correction_model.correction_count >= 1
    assert result.extracted_facts.age == 54
    assert "chest pain" in result.extracted_facts.symptoms
    assert any(item.code == "R07.9" for item in result.icd10_suggestions)
