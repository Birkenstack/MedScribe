"""
Sync federated model artifacts with Firebase Storage (GCS-backed).

The primary model server is Firebase Storage. Clients get the model from the
Flower server, which pulls from Firebase on start and pushes updated weights
after each aggregation round.
"""

from pathlib import Path
from typing import Optional

# Optional: only required when Firebase sync is used
try:
    from google.cloud import storage
except ImportError:
    storage = None  # type: ignore

# Artifact filenames we sync to/from Firebase
WEIGHTS_FILENAME = "global_weights_latest.npz"
CORRECTION_MAP_FILENAME = "correction_map_latest.json"
VOCAB_FILENAME = "vocab.json"


def _require_storage() -> "storage.Client":
    if storage is None:
        raise RuntimeError(
            "google-cloud-storage is required for Firebase model sync. "
            "Install with: pip install google-cloud-storage"
        )
    return storage.Client()


def download_artifacts(
    local_artifact_dir: Path,
    bucket_name: str,
    prefix: str = "federated_model",
    credentials_path: Optional[str] = None,
) -> bool:
    """
    Download the primary model from Firebase Storage into local artifact dir.
    Returns True if download succeeded, False if bucket/objects missing.
    """
    client = _require_storage()
    bucket = client.bucket(bucket_name)
    local_artifact_dir.mkdir(parents=True, exist_ok=True)
    prefix = prefix.rstrip("/") + "/"
    downloaded = 0
    for name in (WEIGHTS_FILENAME, CORRECTION_MAP_FILENAME, VOCAB_FILENAME):
        blob = bucket.blob(prefix + name)
        if not blob.exists():
            continue
        dest = local_artifact_dir / name
        blob.download_to_filename(str(dest))
        downloaded += 1
    return downloaded > 0


def upload_artifacts(
    local_artifact_dir: Path,
    bucket_name: str,
    prefix: str = "federated_model",
    credentials_path: Optional[str] = None,
) -> None:
    """
    Upload local artifact files to Firebase Storage (primary model server).
    Overwrites the remote base model with the current weights and correction map.
    """
    client = _require_storage()
    bucket = client.bucket(bucket_name)
    prefix = prefix.rstrip("/") + "/"
    for name in (WEIGHTS_FILENAME, CORRECTION_MAP_FILENAME, VOCAB_FILENAME):
        src = local_artifact_dir / name
        if not src.exists():
            continue
        blob = bucket.blob(prefix + name)
        blob.upload_from_filename(str(src), content_type=_content_type(name))


def _content_type(name: str) -> str:
    if name.endswith(".json"):
        return "application/json"
    if name.endswith(".npz"):
        return "application/octet-stream"
    return "application/octet-stream"
