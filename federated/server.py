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

import flwr as fl
from flwr.common import NDArrays, Scalar

from common.model import init_weights, save_model_artifact

ARTIFACT_DIR = Path(__file__).resolve().parent / "artifacts"


class SavingFedAvg(fl.server.strategy.FedAvg):
    def aggregate_fit(
        self,
        server_round: int,
        results,
        failures,
    ) -> Tuple[Optional[fl.common.Parameters], Dict[str, Scalar]]:
        aggregated, metrics = super().aggregate_fit(server_round, results, failures)
        if aggregated is not None:
            ndarrays: NDArrays = fl.common.parameters_to_ndarrays(aggregated)
            weights = ndarrays[0]
            save_model_artifact(weights, ARTIFACT_DIR, round_number=server_round)
            round_path = ARTIFACT_DIR / f"global_weights_round_{server_round}.npz"
            import numpy as np
            np.savez(round_path, weights=weights)
            print(f"[server] saved global model for round {server_round} to {round_path}")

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
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    init_weights()  # ensures model dimensions stay explicit in this process

    strategy = SavingFedAvg(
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
    fl.server.start_server(
        server_address=args.address,
        config=fl.server.ServerConfig(num_rounds=args.rounds),
        strategy=strategy,
    )


if __name__ == "__main__":
    main()
