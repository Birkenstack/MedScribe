from app.models import ClinicalFacts, PatientSummary


def _comma(items: list[str], fallback: str) -> str:
    return ", ".join(items) if items else fallback


def generate_patient_summary(facts: ClinicalFacts) -> PatientSummary:
    symptoms = _comma(facts.symptoms, "your symptoms")
    duration = facts.duration or "a recent period"
    meds = _comma(facts.medications, "your current medicines")
    allergies = _comma(facts.allergies, "no allergies were clearly documented")

    english = (
        f"Today we discussed {symptoms} lasting {duration}. "
        f"We reviewed your medicines ({meds}) and allergy history ({allergies}). "
        "Your care team will confirm tests and next steps after clinical review."
    )

    spanish = (
        f"Hoy hablamos sobre {symptoms} durante {duration}. "
        f"Revisamos sus medicamentos ({meds}) y antecedentes de alergias ({allergies}). "
        "Su equipo clinico confirmara los estudios y los proximos pasos despues de la revision medica."
    )

    chinese = (
        f"今天我们讨论了您在{duration}内出现的{symptoms}。"
        f"我们回顾了您的用药（{meds}）和过敏史（{allergies}）。"
        "您的医疗团队将在临床复核后确认检查与后续计划。"
    )

    return PatientSummary(english=english, spanish=spanish, chinese=chinese)
