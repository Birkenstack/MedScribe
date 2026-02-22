#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FEDERATED_DIR="$ROOT_DIR/federated"
LOG_DIR="$ROOT_DIR/demo/.judge_logs"
ARTIFACT_PATH="$FEDERATED_DIR/artifacts/correction_map_latest.json"
BACKEND_URL="${BACKEND_URL:-http://127.0.0.1:8000}"
ROUNDS="${ROUNDS:-2}"
SERVER_HOST="${SERVER_HOST:-127.0.0.1}"
SERVER_PORT="${SERVER_PORT:-}"
FED_PY="$FEDERATED_DIR/.venv/bin/python"
PROOF_FILE="$ROOT_DIR/demo/judge_proof_report.txt"

mkdir -p "$LOG_DIR"

if [[ ! -x "$FED_PY" ]]; then
  echo "[error] Federated Python environment not found: $FED_PY"
  echo "Run: cd federated && python3.12 -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt"
  exit 1
fi

if ! command -v curl >/dev/null 2>&1; then
  echo "[error] curl is required for backend status checks"
  exit 1
fi

if [[ -z "$SERVER_PORT" ]]; then
  SERVER_PORT="$("$FED_PY" - <<'PY'
import socket
s = socket.socket()
s.bind(("127.0.0.1", 0))
print(s.getsockname()[1])
s.close()
PY
)"
fi
SERVER_ADDR="$SERVER_HOST:$SERVER_PORT"

before_epoch=0
if [[ -f "$ARTIFACT_PATH" ]]; then
  before_epoch="$(stat -f %m "$ARTIFACT_PATH" 2>/dev/null || echo 0)"
fi

echo "=== Federated Ambient Scribe Judge Demo ==="
echo "Timestamp (UTC): $(date -u +"%Y-%m-%dT%H:%M:%SZ")"
echo "Rounds: $ROUNDS"
echo "Backend URL: $BACKEND_URL"
echo "Flower server address: $SERVER_ADDR"
echo

echo "[1/4] Running federated training (server + 3 clinic clients)..."
"$FED_PY" "$FEDERATED_DIR/server.py" --address "$SERVER_ADDR" --rounds "$ROUNDS" \
  > "$LOG_DIR/server.log" 2>&1 &
server_pid=$!
sleep 2

client_pids=()
cleanup() {
  if [[ "${server_pid:-}" =~ ^[0-9]+$ ]] && kill -0 "$server_pid" 2>/dev/null; then
    kill "$server_pid" 2>/dev/null || true
  fi
  for pid in "${client_pids[@]:-}"; do
    if [[ "$pid" =~ ^[0-9]+$ ]] && kill -0 "$pid" 2>/dev/null; then
      kill "$pid" 2>/dev/null || true
    fi
  done
}
trap cleanup EXIT

for client_id in clinic_1 clinic_2 clinic_3; do
  "$FED_PY" "$FEDERATED_DIR/client.py" \
    --client-id "$client_id" \
    --server-address "$SERVER_ADDR" \
    > "$LOG_DIR/${client_id}.log" 2>&1 &
  client_pids+=("$!")
done

training_failed=0
for pid in "${client_pids[@]}"; do
  if ! wait "$pid"; then
    training_failed=1
  fi
done
if ! wait "$server_pid"; then
  training_failed=1
fi

if [[ "$training_failed" -ne 0 ]]; then
  echo "[error] Federated training failed. Log tails:"
  echo "--- server.log ---"
  tail -n 80 "$LOG_DIR/server.log" || true
  for client_id in clinic_1 clinic_2 clinic_3; do
    echo "--- ${client_id}.log ---"
    tail -n 40 "$LOG_DIR/${client_id}.log" || true
  done
  exit 1
fi

trap - EXIT
echo "[ok] Federated training completed."

echo "[2/4] Verifying artifact refresh..."
after_epoch=0
if [[ -f "$ARTIFACT_PATH" ]]; then
  after_epoch="$(stat -f %m "$ARTIFACT_PATH" 2>/dev/null || echo 0)"
fi

artifact_refreshed="no"
if [[ "$after_epoch" -gt "$before_epoch" ]]; then
  artifact_refreshed="yes"
fi

if [[ ! -f "$ARTIFACT_PATH" ]]; then
  echo "[error] Missing artifact: $ARTIFACT_PATH"
  exit 1
fi

echo "[ok] Artifact present: $ARTIFACT_PATH"
echo "[ok] Artifact refreshed in this run: $artifact_refreshed"

echo "[3/4] Inspecting correction map snapshot..."
artifact_summary="$LOG_DIR/artifact_summary.txt"
"$FED_PY" - <<PY > "$artifact_summary"
import json
from pathlib import Path
path = Path(r"$ARTIFACT_PATH")
data = json.loads(path.read_text(encoding="utf-8"))
correction_map = data.get("correction_map", {})
print(f"round={data.get('round')}")
print(f"correction_count={len(correction_map)}")
for source in sorted(correction_map.keys()):
    print(f"- {source} -> {correction_map[source]}")
PY
cat "$artifact_summary"

echo "[4/4] Checking backend federated status endpoint..."
backend_status_file="$LOG_DIR/backend_status.json"
backend_status_summary="$LOG_DIR/backend_status_summary.txt"
backend_reachable="no"
if curl -fsS "$BACKEND_URL/api/v1/federated/status" > "$backend_status_file"; then
  backend_reachable="yes"
  python3 - <<PY > "$backend_status_summary"
import json
from pathlib import Path
payload = json.loads(Path(r"$backend_status_file").read_text(encoding="utf-8"))
model = payload.get("correction_model", {})
print(f"status={payload.get('status')}")
print(f"source={model.get('source')}")
print(f"correction_count={model.get('correction_count')}")
print(f"model_round={model.get('model_round')}")
print(f"artifact_path={model.get('artifact_path')}")
print(f"updated_at={model.get('updated_at')}")
PY
  cat "$backend_status_summary"
  echo "[ok] Backend federated status reachable."
else
  echo "[warn] Backend not reachable at $BACKEND_URL"
  echo "       Start backend: cd backend && source .venv/bin/activate && uvicorn app.main:app --reload --port 8000"
fi

cat > "$PROOF_FILE" <<EOF_REPORT
# Judge Proof Report
Generated: $(date -u +"%Y-%m-%dT%H:%M:%SZ")

## Federated Training
- Completed: yes
- Rounds: $ROUNDS
- Clients: clinic_1, clinic_2, clinic_3

## Artifact Verification
- Path: $ARTIFACT_PATH
- Refreshed this run: $artifact_refreshed

$(cat "$artifact_summary")

## Backend Status
- Reachable: $backend_reachable
$(if [[ "$backend_reachable" == "yes" ]]; then cat "$backend_status_summary"; fi)

## Disclaimer
For clinician review only. Not medical advice.
EOF_REPORT

echo
echo "Proof report written to: $PROOF_FILE"
echo "Demo complete."
