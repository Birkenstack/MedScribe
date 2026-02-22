#!/usr/bin/env python3
"""
Google/Firebase CLI for the federated primary model.

Clients always get the model from the Flower server, which syncs with Firebase
Storage (the primary model server). Use this CLI to:
  - save-base: upload current local artifacts to Firebase (update the primary model)
  - download:   pull the primary model from Firebase into local artifacts

Requires: GOOGLE_APPLICATION_CREDENTIALS (path to service account JSON),
          FIREBASE_STORAGE_BUCKET or GCS_BUCKET (bucket name, e.g. your-project.appspot.com).
"""

import argparse
import os
import sys
from pathlib import Path

# Ensure we can import from common
ROOT = Path(__file__).resolve().parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from common.firebase_model import download_artifacts, upload_artifacts


ARTIFACT_DIR = ROOT / "artifacts"
DEFAULT_BUCKET = os.environ.get("FIREBASE_STORAGE_BUCKET") or os.environ.get("GCS_BUCKET")
DEFAULT_PREFIX = os.environ.get("FIREBASE_MODEL_PREFIX", "federated_model")


def _bucket_required(bucket: str | None) -> str:
    if not (bucket or DEFAULT_BUCKET):
        print(
            "Error: bucket not set. Set FIREBASE_STORAGE_BUCKET or GCS_BUCKET, or pass --bucket.",
            file=sys.stderr,
        )
        sys.exit(1)
    return bucket or DEFAULT_BUCKET


def cmd_save_base(args: argparse.Namespace) -> None:
    """Upload local artifacts to Firebase (save as the primary/base model)."""
    bucket = _bucket_required(args.bucket)
    artifact_dir = Path(args.artifacts) if args.artifacts else ARTIFACT_DIR
    if not artifact_dir.exists():
        print(f"Error: artifact dir does not exist: {artifact_dir}", file=sys.stderr)
        sys.exit(1)
    if not (artifact_dir / "global_weights_latest.npz").exists():
        print(
            "Error: global_weights_latest.npz not found. Run federated training first or download from Firebase.",
            file=sys.stderr,
        )
        sys.exit(1)
    print(f"[firebase-cli] Saving base model to Firebase bucket={bucket} prefix={args.prefix}")
    upload_artifacts(
        artifact_dir,
        bucket_name=bucket,
        prefix=args.prefix,
        credentials_path=args.credentials,
    )
    print("[firebase-cli] Base model saved. Clients will receive this model from the primary server.")


def cmd_download(args: argparse.Namespace) -> None:
    """Download the primary model from Firebase into local artifacts."""
    bucket = _bucket_required(args.bucket)
    artifact_dir = Path(args.artifacts) if args.artifacts else ARTIFACT_DIR
    print(f"[firebase-cli] Downloading primary model from Firebase bucket={bucket} prefix={args.prefix}")
    ok = download_artifacts(
        artifact_dir,
        bucket_name=bucket,
        prefix=args.prefix,
        credentials_path=args.credentials,
    )
    if ok:
        print(f"[firebase-cli] Model downloaded to {artifact_dir}")
    else:
        print(
            "[firebase-cli] No model found in Firebase (or bucket/prefix missing). Use save-base first.",
            file=sys.stderr,
        )
        sys.exit(1)


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Firebase/Google CLI for federated primary model (save base, download).",
        epilog="Env: FIREBASE_STORAGE_BUCKET or GCS_BUCKET, GOOGLE_APPLICATION_CREDENTIALS, FIREBASE_MODEL_PREFIX.",
    )
    parser.add_argument(
        "--bucket",
        default=None,
        help="Firebase Storage / GCS bucket (default: FIREBASE_STORAGE_BUCKET or GCS_BUCKET)",
    )
    parser.add_argument(
        "--prefix",
        default=DEFAULT_PREFIX,
        help="Object prefix in bucket (default: FIREBASE_MODEL_PREFIX or 'federated_model')",
    )
    parser.add_argument(
        "--artifacts",
        default=None,
        help=f"Local artifact directory (default: {ARTIFACT_DIR})",
    )
    parser.add_argument(
        "--credentials",
        default=None,
        help="Path to service account JSON (default: GOOGLE_APPLICATION_CREDENTIALS)",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    save = sub.add_parser("save-base", help="Upload local artifacts to Firebase (update primary model)")
    save.set_defaults(run=cmd_save_base)

    dl = sub.add_parser("download", help="Download primary model from Firebase to local artifacts")
    dl.set_defaults(run=cmd_download)

    args = parser.parse_args()
    args.run(args)
    return 0


if __name__ == "__main__":
    sys.exit(main())
