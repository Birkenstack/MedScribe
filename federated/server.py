import argparse
import os
import sys
from pathlib import Path
from typing import Dict, List, Optional, Tuple

# Flower + protobuf stack in this MVP is not stable on Python 3.14+ yet.
if sys.version_info >= (3, 13):
    raise RuntimeError(
        "Federated demo requires Python 3.12.x. "
        f"Detected {sys.version_info.major}.{sys.version_info.minor}."
    )

# Python 3.14 compatibility: force pure-Python protobuf runtime
# to avoid google._upb binary extension issues in some environments.
os.environ.setdefault("PROTOCOL_BUFFERS_PYTHON_IMPLEMENTATION", "python")

import numpy as np
import flwr as fl
from flwr.common import NDArrays, Scalar, ndarrays_to_parameters, parameters_to_ndarrays

from common.model import init_weights, load_model_artifact, save_model_artifact

ARTIFACT_DIR = Path(__file__).resolve().parent / "artifacts"


def _pull_from_firebase(bucket: str, prefix: str) -> bool:
    """Download primary model from Firebase into ARTIFACT_DIR. Returns True if successful."""
    try:
        from common.firebase_model import download_artifacts
        ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
        ok = download_artifacts(ARTIFACT_DIR, bucket_name=bucket, prefix=prefix)
        if ok:
            print(f"[server] pulled primary model from Firebase bucket={bucket} prefix={prefix}")
        return ok
    except Exception as e:
        print(f"[server] Firebase pull skipped: {e}")
        return False


def _push_to_firebase(bucket: str, prefix: str) -> None:
    """Upload aggregated model to Firebase (primary model server)."""
    try:
        from common.firebase_model import upload_artifacts
        upload_artifacts(ARTIFACT_DIR, bucket_name=bucket, prefix=prefix)
        print(f"[server] pushed primary model to Firebase bucket={bucket} prefix={prefix}")
    except Exception as e:
        print(f"[server] Firebase push failed: {e}")


class SavingFedAvg(fl.server.strategy.FedAvg):
    """FedAvg that saves artifacts locally and optionally syncs with Firebase (primary model server)."""

    def __init__(
        self,
        firebase_bucket: Optional[str] = None,
        firebase_prefix: str = "federated_model",
        *,
        initial_parameters: Optional[fl.common.Parameters] = None,
        **kwargs: object,
    ) -> None:
        super().__init__(initial_parameters=initial_parameters, **kwargs)
        self._firebase_bucket = firebase_bucket
        self._firebase_prefix = firebase_prefix or "federated_model"

    def aggregate_fit(
        self,
        server_round: int,
        results,
        failures,
    ) -> Tuple[Optional[fl.common.Parameters], Dict[str, Scalar]]:
        aggregated, metrics = super().aggregate_fit(server_round, results, failures)
        if aggregated is not None:
            ndarrays: NDArrays = parameters_to_ndarrays(aggregated)
            weights = ndarrays[0]
            save_model_artifact(weights, ARTIFACT_DIR, round_number=server_round)
            round_path = ARTIFACT_DIR / f"global_weights_round_{server_round}.npz"
            np.savez(round_path, weights=weights)
            print(f"[server] saved global model for round {server_round} to {round_path}")
            if self._firebase_bucket:
                _push_to_firebase(self._firebase_bucket, self._firebase_prefix)

        return aggregated, metrics


def fit_config(server_round: int) -> Dict[str, Scalar]:
    return {
        "lr": 0.35,
        "local_epochs": 6,
    }


def weighted_average(metrics: List[Tuple[int, Dict[str, Scalar]]]) -> Dict[str, Scalar]:
    if not metrics:
        return {"accuracy": 0.0}
    total_examples = sum(num_examples for num_examples, _ in metrics)
    weighted_accuracy = sum(num_examples * float(m["accuracy"]) for num_examples, m in metrics)
    return {"accuracy": weighted_accuracy / total_examples}


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Flower server for federated text correction demo")
    parser.add_argument("--address", default="0.0.0.0:8080")
    parser.add_argument("--rounds", type=int, default=5)
    parser.add_argument(
        "--firebase-bucket",
        default=os.environ.get("FIREBASE_STORAGE_BUCKET") or os.environ.get("GCS_BUCKET"),
        help="Firebase Storage / GCS bucket for primary model (env: FIREBASE_STORAGE_BUCKET or GCS_BUCKET)",
    )
    parser.add_argument(
        "--firebase-prefix",
        default=os.environ.get("FIREBASE_MODEL_PREFIX", "federated_model"),
        help="Object prefix in bucket (env: FIREBASE_MODEL_PREFIX)",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    init_weights()  # ensures model dimensions stay explicit in this process

    # Primary model server: pull from Firebase so clients always get the canonical model
    initial_parameters = None
    if args.firebase_bucket:
        _pull_from_firebase(args.firebase_bucket, args.firebase_prefix)
    weights_file = ARTIFACT_DIR / "global_weights_latest.npz"
    if weights_file.exists():
        try:
            weights = load_model_artifact(ARTIFACT_DIR)
            initial_parameters = ndarrays_to_parameters([weights])
            print("[server] using initial parameters from local artifacts (primary model)")
        except Exception as e:
            print(f"[server] could not load initial parameters: {e}")

    strategy = SavingFedAvg(
        args.firebase_bucket,
        args.firebase_prefix,
        initial_parameters=initial_parameters,
        fraction_fit=1.0,
        fraction_evaluate=1.0,
        min_fit_clients=3,
        min_evaluate_clients=3,
        min_available_clients=3,
        on_fit_config_fn=fit_config,
        evaluate_metrics_aggregation_fn=weighted_average,
    )

    print("[server] starting federated server")
    print("[server] for clinician review only. not medical advice")
    if args.firebase_bucket:
        print(f"[server] primary model server: Firebase bucket={args.firebase_bucket} prefix={args.firebase_prefix}")
    fl.server.start_server(
        server_address=args.address,
        config=fl.server.ServerConfig(num_rounds=args.rounds),
        strategy=strategy,
    )


if __name__ == "__main__":
    main()
