# Federated Ambient Scribe (Hackathon MVP)

A hackathon MVP with:
- Flutter mobile UI (`Live Scribe`, `Note+Codes`, `Summary+Translation`, `Privacy/Federated`)
- Python FastAPI backend for transcript analysis
- Python Flower federated-learning demo with 1 server + 3 simulated clinics

**Disclaimer:** For clinician review only. Not medical advice.

## Repo Structure

```
.
├── backend
│   ├── app
│   │   ├── main.py
│   │   ├── models.py
│   │   └── services
│   │       ├── facts_extractor.py
│   │       ├── icd_ranker.py
│   │       ├── pipeline.py
│   │       ├── soap.py
│   │       ├── summary.py
│   │       └── text_correction.py
│   ├── requirements.txt
│   └── tests/test_pipeline.py
├── demo
│   └── demo_transcript.txt
├── federated
│   ├── artifacts/
│   ├── client.py
│   ├── common
│   │   ├── data.py
│   │   └── model.py
│   ├── infer_demo.py
│   ├── requirements.txt
│   ├── run_demo.py
│   └── server.py
└── mobile_app
    ├── lib
    │   ├── main.dart
    │   ├── models/scribe_models.dart
    │   ├── screens
    │   │   ├── live_scribe_screen.dart
    │   │   ├── note_codes_screen.dart
    │   │   ├── patient_summary_screen.dart
    │   │   └── privacy_federated_screen.dart
    │   └── services/api_service.dart
    └── pubspec.yaml
```

## 1) Run Backend (FastAPI)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Health check:
```bash
curl http://127.0.0.1:8000/api/v1/health
```

### Full transcript endpoint

```bash
curl -X POST http://127.0.0.1:8000/api/v1/transcript/full \
  -H "Content-Type: application/json" \
  -d '{"transcript":"Patient has chess pains for three days, shortness of breath, takes metformin, allergic to penicillin."}'
```

### Streaming endpoint

```bash
curl -X POST http://127.0.0.1:8000/api/v1/transcript/stream \
  -H "Content-Type: application/json" \
  -d '{"session_id":"demo-1","chunk":"Patient has chess pains for three days.","is_final":false}'

curl -X POST http://127.0.0.1:8000/api/v1/transcript/stream \
  -H "Content-Type: application/json" \
  -d '{"session_id":"demo-1","chunk":"Also short of breath. Allergic to penicillin.","is_final":true}'
```

Returned payload includes:
1. extracted clinical facts
2. editable SOAP note draft
3. ranked ICD-10 suggestions with evidence spans
4. patient-friendly summary (English + Spanish + Chinese)
5. correction model provenance (`federated_artifact` or `static_fallback`)

### Federated model status endpoint

```bash
curl http://127.0.0.1:8000/api/v1/federated/status
```

### Clinician review audit endpoint (mock)

```bash
curl -X POST http://127.0.0.1:8000/api/v1/review/submit \
  -H "Content-Type: application/json" \
  -d '{"clinician_id":"demo_clinician","encounter_id":"enc-123","reviewed":true,"model_source":"federated_artifact","soap_note":"S: ..."}'
```

## 2) Run Federated Learning Demo (Flower)

```bash
cd federated
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python run_demo.py
```

Note: run federated demo with Python 3.12.x (Flower/protobuf in this MVP is not stable on Python 3.14+).

This launches:
- 1 Flower server
- 3 simulated clinic clients

No raw transcripts are exchanged between clients/server; only model weights are aggregated.

After training, artifacts are saved in `federated/artifacts/`.
The server now also emits `correction_map_latest.json`, which the backend auto-loads for live correction.

Check correction output using the trained model:

```bash
python infer_demo.py
```

### Judge mode (one-command federated proof)

```bash
cd demo
ROUNDS=1 BACKEND_URL=http://127.0.0.1:8000 ./demo_judge.sh
```

Optional overrides:
- `SERVER_HOST` (default `127.0.0.1`)
- `SERVER_PORT` (auto-picks a free port if omitted)

What it does:
- runs server + 3 simulated clinics
- verifies `correction_map_latest.json` was refreshed
- prints correction map summary
- checks backend `/api/v1/federated/status`
- writes `demo/judge_proof_report.txt`

## 3) Run Flutter App

```bash
cd mobile_app
flutter pub get
flutter run
```

Inside app:
- **Live Scribe**: voice-first capture (`Start Visit`/`Stop + Finalize`) or manual chunks/full transcript
- **Note+Codes**: review extracted facts, edit SOAP, tap ICD evidence to highlight transcript spans
- **Summary+Translation**: patient summary in EN/ES/ZH
- **Privacy/Federated**: API URL + privacy notes

If testing on Android emulator, use backend URL `http://10.0.2.2:8000` in the Privacy/Federated screen.

## 4) Demo Transcript

Use `demo/demo_transcript.txt` to validate:
- correction layer behavior (`chess pains -> chest pains`, `trophy -> troponin`)
- symptom/risk extraction
- ICD evidence ranking
- multilingual summary

## Notes

- This MVP uses deterministic/mock heuristics for hackathon speed.
- All generated outputs require clinician review.
- **Not medical advice.**
