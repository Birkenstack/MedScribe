from datetime import UTC, datetime
from typing import Dict, List

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.models import (
    FederatedStatusResponse,
    ReviewSubmitRequest,
    ReviewSubmitResponse,
    ScribeResult,
    StreamTranscriptResponse,
    TranscriptChunkRequest,
    TranscriptFullRequest,
)
from app.services.pipeline import run_scribe_pipeline
from app.services.text_correction import get_correction_model_info

app = FastAPI(
    title="Federated Ambient Scribe API",
    version="0.1.0",
    description="Hackathon MVP API. For clinician review only. Not medical advice.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Ephemeral in-memory session store for stream chunks.
# In production, replace this with Redis or DB-backed state.
STREAM_SESSIONS: Dict[str, List[str]] = {}
REVIEW_EVENTS: List[dict] = []


@app.get("/api/v1/health")
def health() -> dict:
    model_info = get_correction_model_info()
    return {
        "status": "ok",
        "service": "federated-ambient-scribe-backend",
        "correction_model": model_info.model_dump(),
        "disclaimer": "For clinician review only. Not medical advice.",
    }


@app.get("/api/v1/federated/status", response_model=FederatedStatusResponse)
def federated_status() -> FederatedStatusResponse:
    return FederatedStatusResponse(correction_model=get_correction_model_info())


@app.post("/api/v1/transcript/full", response_model=ScribeResult)
def process_full_transcript(payload: TranscriptFullRequest) -> ScribeResult:
    return run_scribe_pipeline(payload.transcript)


@app.post("/api/v1/transcript/stream", response_model=StreamTranscriptResponse)
def process_stream_chunk(payload: TranscriptChunkRequest) -> StreamTranscriptResponse:
    session_chunks = STREAM_SESSIONS.setdefault(payload.session_id, [])
    if payload.chunk.strip():
        session_chunks.append(payload.chunk)
    joined = "\n".join(session_chunks)

    if not payload.is_final:
        return StreamTranscriptResponse(
            status="collecting",
            session_id=payload.session_id,
            collected_chars=len(joined),
        )

    final_text = "\n".join(STREAM_SESSIONS.pop(payload.session_id, []))
    result = run_scribe_pipeline(final_text)

    return StreamTranscriptResponse(
        status="completed",
        session_id=payload.session_id,
        collected_chars=len(final_text),
        corrected_transcript=result.corrected_transcript,
        result=result,
    )


@app.post("/api/v1/review/submit", response_model=ReviewSubmitResponse)
def submit_review(payload: ReviewSubmitRequest) -> ReviewSubmitResponse:
    review_id = f"rev-{int(datetime.now(tz=UTC).timestamp() * 1000)}"
    reviewed_at = datetime.now(tz=UTC).isoformat()

    REVIEW_EVENTS.append(
        {
            "review_id": review_id,
            "reviewed_at": reviewed_at,
            "clinician_id": payload.clinician_id,
            "encounter_id": payload.encounter_id,
            "reviewed": payload.reviewed,
            "model_source": payload.model_source,
            "soap_note_chars": len(payload.soap_note),
        }
    )

    return ReviewSubmitResponse(
        review_id=review_id,
        reviewed_at=reviewed_at,
        clinician_id=payload.clinician_id,
        encounter_id=payload.encounter_id,
    )
