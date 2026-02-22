import os
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SERVER_ADDRESS = "127.0.0.1:8080"


def _assert_supported_python() -> None:
    if sys.version_info >= (3, 13):
        raise RuntimeError(
            "Federated demo requires Python 3.12.x. "
            f"Detected {sys.version_info.major}.{sys.version_info.minor}."
        )


def launch_process(cmd: list[str]) -> subprocess.Popen:
    return subprocess.Popen(
        cmd,
        cwd=ROOT,
    )


def main() -> None:
    _assert_supported_python()
    print("Starting federated demo with one server and three clinic clients")
    print("For clinician review only. Not medical advice.")
    if os.environ.get("FIREBASE_STORAGE_BUCKET") or os.environ.get("GCS_BUCKET"):
        print("Firebase/GCS bucket set: server will pull primary model on start and push after each round.")

    server_cmd = [sys.executable, "server.py", "--address", SERVER_ADDRESS, "--rounds", "5"]
    client_ids = ["clinic_1", "clinic_2", "clinic_3"]

    server_proc = launch_process(server_cmd)
    time.sleep(2)

    client_procs = []
    try:
        for client_id in client_ids:
            cmd = [
                sys.executable,
                "client.py",
                "--client-id",
                client_id,
                "--server-address",
                SERVER_ADDRESS,
            ]
            proc = launch_process(cmd)
            client_procs.append((client_id, proc))
            time.sleep(0.5)

        for client_id, proc in client_procs:
            proc.wait()

        server_proc.wait(timeout=30)

    finally:
        for _, proc in client_procs:
            if proc.poll() is None:
                proc.terminate()
        if server_proc.poll() is None:
            server_proc.terminate()

    print("Demo complete. Check federated/artifacts for the global model.")


if __name__ == "__main__":
    main()
