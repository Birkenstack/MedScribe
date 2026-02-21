import argparse
import os
import sys
from typing import Dict, List, Tuple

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
import numpy as np

from common.data import get_client_dataset
from common.model import evaluate, init_weights, pretty_examples, train_local


class CorrectionClient(fl.client.NumPyClient):
    def __init__(
        self,
        client_id: str,
        train_data: List[Tuple[str, str]],
        val_data: List[Tuple[str, str]],
        lr: float,
        local_epochs: int,
    ) -> None:
        self.client_id = client_id
        self.train_data = train_data
        self.val_data = val_data
        self.lr = lr
        self.local_epochs = local_epochs
        self.weights = init_weights(seed=100 + len(train_data))

    def get_parameters(self, config: Dict[str, str]):
        return [self.weights]

    def fit(self, parameters, config):
        self.weights = np.array(parameters[0], dtype=np.float32)

        lr = float(config.get("lr", self.lr))
        epochs = int(config.get("local_epochs", self.local_epochs))

        self.weights, loss = train_local(
            self.weights,
            self.train_data,
            epochs=epochs,
            lr=lr,
        )

        print(
            f"[{self.client_id}] fit complete: samples={len(self.train_data)} "
            f"loss={loss:.4f} examples={pretty_examples(self.train_data)}"
        )

        return [self.weights], len(self.train_data), {"loss": float(loss)}

    def evaluate(self, parameters, config):
        self.weights = np.array(parameters[0], dtype=np.float32)
        loss, accuracy = evaluate(self.weights, self.val_data)
        print(f"[{self.client_id}] eval: loss={loss:.4f} acc={accuracy:.3f}")
        return float(loss), len(self.val_data), {"accuracy": float(accuracy)}


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Flower client for text correction federated demo")
    parser.add_argument("--client-id", default="clinic_1")
    parser.add_argument("--server-address", default="127.0.0.1:8080")
    parser.add_argument("--lr", type=float, default=0.35)
    parser.add_argument("--local-epochs", type=int, default=6)
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    data = get_client_dataset(args.client_id)
    client = CorrectionClient(
        client_id=args.client_id,
        train_data=list(data["train"]),
        val_data=list(data["val"]),
        lr=args.lr,
        local_epochs=args.local_epochs,
    )
    fl.client.start_numpy_client(server_address=args.server_address, client=client)


if __name__ == "__main__":
    main()
