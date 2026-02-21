import json
import re
from datetime import UTC, datetime
from pathlib import Path
from typing import Dict, List, Tuple

from app.models import CorrectionModelInfo

# Hackathon fallback table used when no federated artifact is available.
STATIC_CORRECTION_MAP: Dict[str, str] = {
    "chess pains": "chest pains",
    "chess pain": "chest pain",
    "trophy": "troponin",
    "short of breath": "shortness of breath",
    "metaformin": "metformin",
    "listinopril": "lisinopril",
}

ARTIFACT_PATH = (
    Path(__file__).resolve().parents[3]
    / "federated"
    / "artifacts"
    / "correction_map_latest.json"
)


def _read_federated_artifact() -> Tuple[Dict[str, str], int | None, str | None] | None:
    if not ARTIFACT_PATH.exists():
        return None

    payload = json.loads(ARTIFACT_PATH.read_text(encoding="utf-8"))
    correction_map = {
        str(k).strip().lower(): str(v).strip().lower()
        for k, v in (payload.get("correction_map") or {}).items()
        if str(k).strip() and str(v).strip()
    }
    if not correction_map:
        return None

    round_value = payload.get("round")
    model_round = int(round_value) if isinstance(round_value, int) else None

    updated_at = datetime.fromtimestamp(ARTIFACT_PATH.stat().st_mtime, tz=UTC).isoformat()
    return correction_map, model_round, updated_at


def get_correction_model_info() -> CorrectionModelInfo:
    artifact = _read_federated_artifact()
    if artifact is None:
        return CorrectionModelInfo(
            source="static_fallback",
            correction_count=len(STATIC_CORRECTION_MAP),
            artifact_path=str(ARTIFACT_PATH),
            note="Federated artifact not found; static fallback in use. For clinician review only. Not medical advice.",
        )

    correction_map, model_round, updated_at = artifact
    return CorrectionModelInfo(
        source="federated_artifact",
        correction_count=len(correction_map),
        model_round=model_round,
        artifact_path=str(ARTIFACT_PATH),
        updated_at=updated_at,
    )


def apply_text_corrections(text: str) -> Tuple[str, List[str], CorrectionModelInfo]:
    artifact = _read_federated_artifact()
    if artifact is None:
        correction_map = STATIC_CORRECTION_MAP
        model_info = get_correction_model_info()
    else:
        correction_map, model_round, updated_at = artifact
        model_info = CorrectionModelInfo(
            source="federated_artifact",
            correction_count=len(correction_map),
            model_round=model_round,
            artifact_path=str(ARTIFACT_PATH),
            updated_at=updated_at,
        )

    corrected = text
    events: List[str] = []

    for source in sorted(correction_map.keys(), key=len, reverse=True):
        target = correction_map[source]
        pattern = re.compile(re.escape(source), flags=re.IGNORECASE)

        def _repl(match: re.Match[str]) -> str:
            found = match.group(0)
            events.append(f"{found} -> {target}")
            return target

        corrected = pattern.sub(_repl, corrected)

    return corrected, events, model_info
