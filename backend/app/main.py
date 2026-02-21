from typing import Dict, List

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.models import (
    ScribeResult,
    StreamTranscriptResponse,
    TranscriptChunkRequest,
    TranscriptFullRequest,
)
from app.services.pipeline import run_scribe_pipeline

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


@app.get("/api/v1/health")
def health() -> dict:
    return {
        "status": "ok",
        "service": "federated-ambient-scribe-backend",
        "disclaimer": "For clinician review only. Not medical advice.",
    }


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
