import json
import re
from pathlib import Path
from typing import Dict, Iterable, List, Sequence, Tuple

import numpy as np

MISHEARD_TERMS: List[str] = [
    "chess pains",
    "chess pain",
    "trophy",
    "short of breath",
    "metaformin",
    "listinopril",
]

CORRECT_TERMS: List[str] = [
    "chest pains",
    "chest pain",
    "troponin",
    "shortness of breath",
    "metformin",
    "lisinopril",
]

UNK_TOKEN = "__unk__"
INPUT_TOKENS: List[str] = [UNK_TOKEN] + sorted(set(MISHEARD_TERMS + CORRECT_TERMS))
LABELS: List[str] = sorted(set(CORRECT_TERMS))

TOKEN_TO_ID: Dict[str, int] = {token: i for i, token in enumerate(INPUT_TOKENS)}
LABEL_TO_ID: Dict[str, int] = {label: i for i, label in enumerate(LABELS)}


def normalize_token(text: str) -> str:
    return re.sub(r"\s+", " ", text.strip().lower())


def token_to_id(token: str) -> int:
    return TOKEN_TO_ID.get(normalize_token(token), TOKEN_TO_ID[UNK_TOKEN])


def label_to_id(label: str) -> int:
    normalized = normalize_token(label)
    if normalized not in LABEL_TO_ID:
        raise ValueError(f"Unknown label: {label}")
    return LABEL_TO_ID[normalized]


def init_weights(seed: int = 42) -> np.ndarray:
    rng = np.random.default_rng(seed)
    return rng.normal(loc=0.0, scale=0.01, size=(len(INPUT_TOKENS), len(LABELS))).astype(np.float32)


def softmax(x: np.ndarray) -> np.ndarray:
    x = x - np.max(x)
    exp = np.exp(x)
    return exp / np.sum(exp)


def train_local(
    weights: np.ndarray,
    examples: Sequence[Tuple[str, str]],
    epochs: int = 5,
    lr: float = 0.3,
) -> Tuple[np.ndarray, float]:
    w = weights.copy()
    if not examples:
        return w, 0.0

    total_loss = 0.0
    for _ in range(epochs):
        for observed, corrected in examples:
            row_id = token_to_id(observed)
            label_id = label_to_id(corrected)

            probs = softmax(w[row_id])
            loss = -np.log(max(probs[label_id], 1e-9))
            total_loss += float(loss)

            grad = probs
            grad[label_id] -= 1.0
            w[row_id] -= lr * grad

    avg_loss = total_loss / (len(examples) * epochs)
    return w, avg_loss


def evaluate(weights: np.ndarray, examples: Sequence[Tuple[str, str]]) -> Tuple[float, float]:
    if not examples:
        return 0.0, 0.0

    correct = 0
    total_loss = 0.0

    for observed, corrected in examples:
        row_id = token_to_id(observed)
        label_id = label_to_id(corrected)

        probs = softmax(weights[row_id])
        pred = int(np.argmax(probs))
        if pred == label_id:
            correct += 1

        total_loss += -np.log(max(probs[label_id], 1e-9))

    return total_loss / len(examples), correct / len(examples)


def predict_correction(term: str, weights: np.ndarray) -> str:
    row_id = token_to_id(term)
    probs = softmax(weights[row_id])
    label_id = int(np.argmax(probs))
    return LABELS[label_id]


def apply_corrections_to_text(text: str, weights: np.ndarray) -> str:
    corrected = text
    for source in sorted(MISHEARD_TERMS, key=len, reverse=True):
        replacement = predict_correction(source, weights)
        pattern = re.compile(re.escape(source), flags=re.IGNORECASE)
        corrected = pattern.sub(replacement, corrected)
    return corrected


def save_model_artifact(
    weights: np.ndarray,
    artifact_dir: Path,
    round_number: int | None = None,
) -> None:
    artifact_dir.mkdir(parents=True, exist_ok=True)
    np.savez(artifact_dir / "global_weights_latest.npz", weights=weights)
    correction_map = {
        source: predict_correction(source, weights)
        for source in MISHEARD_TERMS
    }
    metadata = {
        "input_tokens": INPUT_TOKENS,
        "labels": LABELS,
        "round": round_number,
        "note": "For clinician review only. Not medical advice.",
    }
    (artifact_dir / "vocab.json").write_text(json.dumps(metadata, indent=2), encoding="utf-8")
    (artifact_dir / "correction_map_latest.json").write_text(
        json.dumps(
            {
                "round": round_number,
                "correction_map": correction_map,
                "note": "For clinician review only. Not medical advice.",
            },
            indent=2,
        ),
        encoding="utf-8",
    )


def load_model_artifact(artifact_dir: Path) -> np.ndarray:
    data = np.load(artifact_dir / "global_weights_latest.npz")
    return data["weights"]


def pretty_examples(examples: Iterable[Tuple[str, str]]) -> str:
    return ", ".join([f"{a}->{b}" for a, b in examples])
