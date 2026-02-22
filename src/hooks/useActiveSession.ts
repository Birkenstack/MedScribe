/**
 * MedScribe — useActiveSession Hook
 * Manages the lifecycle of an active recording session:
 * - Creates session in DB on start
 * - Uses expo-speech-recognition for INSTANT real-time text
 * - Periodically refines transcript via Gemini (medical terms, typos, translation)
 * - Generates real clinical notes via Gemini on session end
 */
import { useState, useEffect, useRef, useCallback } from 'react';
import * as Haptics from 'expo-haptics';
import {
    ExpoSpeechRecognitionModule,
    useSpeechRecognitionEvent,
} from 'expo-speech-recognition';
import {
    createSession,
    createUtterance,
    updateSessionStatus,
    createNote,
    logAuditEvent,
} from '@/src/modules/db/queries';
import {
    refineTranscript,
    generateClinicalNote,
} from '@/src/modules/ai/gemini';
import type { Session, Specialty, EntityType } from '@/src/types';

export interface TranscriptEntry {
    id: string;
    speaker: 'DR' | 'PT';
    text: string;
    translatedText: string | null;
    sourceLang: string;
    timestamp: string;
    confidence: number;
    entities: { text: string; type: EntityType }[];
    startMs: number;
    endMs: number;
}

interface UseActiveSessionOptions {
    patientName?: string;
    patientLang?: string;
    specialty?: Specialty;
}

function generateId(): string {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        const v = c === 'x' ? r : (r & 0x3) | 0x8;
        return v.toString(16);
    });
}

const REFINE_INTERVAL_MS = 30000; // Gemini polish pass every 30s

export function useActiveSession(options: UseActiveSessionOptions = {}) {
    const [session, setSession] = useState<Session | null>(null);
    const [isRecording, setIsRecording] = useState(false);
    const [isPaused, setIsPaused] = useState(false);
    const [elapsedSeconds, setElapsedSeconds] = useState(0);
    const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
    const [detectedLang, setDetectedLang] = useState('en');
    const [langConfidence, setLangConfidence] = useState(98);
    const [isTranscribing, setIsTranscribing] = useState(false);

    const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const sessionRef = useRef<Session | null>(null);
    const refineIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const runtimeOptionsRef = useRef<UseActiveSessionOptions>({});
    const lastRefineIndexRef = useRef(0);
    const elapsedRef = useRef(0); // track elapsed in ref for speech event handlers
    const speechActiveRef = useRef(false);

    // Keep elapsedRef in sync with state
    useEffect(() => {
        elapsedRef.current = elapsedSeconds;
    }, [elapsedSeconds]);

    // Timer
    useEffect(() => {
        if (isRecording && !isPaused) {
            timerRef.current = setInterval(() => {
                setElapsedSeconds((s) => s + 1);
            }, 1000);
        } else if (timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
        }
        return () => {
            if (timerRef.current) clearInterval(timerRef.current);
        };
    }, [isRecording, isPaused]);

    const formatTime = (seconds: number): string => {
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        return `${m}:${s.toString().padStart(2, '0')}`;
    };

    // ─── Speech Recognition Events ───────────────────────
    // These fire INSTANTLY as the user speaks (device native engine)

    useSpeechRecognitionEvent('start', () => {
        console.log('🎙️ Speech recognition STARTED');
    });

    useSpeechRecognitionEvent('result', (event) => {
        console.log('🎙️ Speech result event:', JSON.stringify(event).substring(0, 300));
        if (!sessionRef.current) {
            console.log('🎙️ No session ref, ignoring result');
            return;
        }

        const results = event.results;
        if (!results || results.length === 0) return;

        // isFinal is on the EVENT, not on individual results
        const isFinal = event.isFinal;
        const latestResult = results[0]; // First result is the best/primary
        const text = latestResult?.transcript?.trim();
        if (!text) return;

        console.log(`🎙️ ${isFinal ? 'FINAL' : 'INTERIM'}: "${text}"`);

        if (!isFinal) {
            setIsTranscribing(true);
            return;
        }

        // Final result — add to transcript
        setIsTranscribing(false);
        const opts = runtimeOptionsRef.current;
        const currentSec = elapsedRef.current;
        const speaker: 'DR' | 'PT' = detectSpeaker(text);

        const entry: TranscriptEntry = {
            id: generateId(),
            speaker,
            text,
            translatedText: null,
            sourceLang: speaker === 'PT' ? (opts.patientLang || 'en') : 'en',
            timestamp: formatTime(currentSec),
            confidence: latestResult.confidence >= 0 ? latestResult.confidence : 0.9,
            entities: [],
            startMs: currentSec * 1000,
            endMs: currentSec * 1000,
        };

        setTranscript((prev) => [...prev, entry]);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        console.log(`🎙️ Added to transcript: [${speaker}] "${text}"`);
    });

    useSpeechRecognitionEvent('end', () => {
        console.log('🎙️ Speech recognition ENDED, active:', speechActiveRef.current);
        // Speech recognition stopped — restart if we're still recording
        if (speechActiveRef.current && sessionRef.current) {
            const opts = runtimeOptionsRef.current;
            const langCode = mapLangCode(opts.patientLang || 'en');
            console.log('🎙️ Restarting speech recognition...');
            setTimeout(() => {
                try {
                    ExpoSpeechRecognitionModule.start({
                        lang: langCode,
                        interimResults: true,
                        continuous: true,
                    });
                } catch (err) {
                    console.warn('Failed to restart speech recognition:', err);
                }
            }, 300); // 300ms delay to avoid rapid restarts
        }
    });

    useSpeechRecognitionEvent('error', (event) => {
        console.warn('Speech recognition error:', event.error, event.message);
        // Auto-restart on transient errors
        if (speechActiveRef.current && event.error !== 'not-allowed') {
            setTimeout(() => {
                try {
                    const opts = runtimeOptionsRef.current;
                    ExpoSpeechRecognitionModule.start({
                        lang: mapLangCode(opts.patientLang || 'en'),
                        interimResults: true,
                        continuous: true,
                    });
                } catch { }
            }, 500);
        }
    });

    // ─── Speaker Detection Heuristic ─────────────────────
    function detectSpeaker(text: string): 'DR' | 'PT' {
        const lower = text.toLowerCase();
        // Doctor patterns: questions, instructions, medical assessment language
        const doctorPatterns = [
            /\?$/, // ends with question mark
            /^(how|what|when|where|do you|are you|have you|can you|tell me|describe)/,
            /^(let me|i('ll| will)|we('ll| will)|i('m| am) going to)/,
            /^(take|prescri|recommend|refer|schedule|order|increase|decrease)/,
            /\b(diagnos|assessment|plan|follow.?up|referral)\b/,
        ];
        // Patient patterns: symptom descriptions, personal statements
        const patientPatterns = [
            /^(i feel|i have|i('ve| have) been|it hurts|my .* (hurts|aches|is))/,
            /^(yes|no|yeah|nah|ok|okay|i don.t know)/,
            /\b(pain|hurt|ache|swollen|dizzy|nausea|tired|cough|fever)\b/,
        ];

        let drScore = 0;
        let ptScore = 0;
        for (const p of doctorPatterns) if (p.test(lower)) drScore++;
        for (const p of patientPatterns) if (p.test(lower)) ptScore++;

        if (drScore > ptScore) return 'DR';
        if (ptScore > drScore) return 'PT';
        return 'DR'; // Default to doctor if ambiguous
    }

    // ─── Language Code Mapping ───────────────────────────
    function mapLangCode(code: string): string {
        const map: Record<string, string> = {
            en: 'en-US', es: 'es-US', ar: 'ar-SA', ht: 'ht-HT',
            vi: 'vi-VN', ru: 'ru-RU', fr: 'fr-FR', zh: 'zh-CN',
            pt: 'pt-BR', ko: 'ko-KR', ja: 'ja-JP', km: 'km-KH',
        };
        return map[code] || `${code}-${code.toUpperCase()}`;
    }

    // ─── Background Refinement ───────────────────────────
    const runRefinement = useCallback(async () => {
        const startIdx = lastRefineIndexRef.current;
        setTranscript(currentTranscript => {
            if (currentTranscript.length <= startIdx) return currentTranscript;

            const entriesToRefine = currentTranscript.slice(startIdx).map((e, i) => ({
                index: startIdx + i,
                speaker: e.speaker,
                text: e.text,
                sourceLang: e.sourceLang,
            }));

            refineTranscript(entriesToRefine).then(refinements => {
                if (refinements.length === 0) return;

                setTranscript(prev => {
                    const updated = [...prev];
                    for (const fix of refinements) {
                        if (fix.index >= 0 && fix.index < updated.length) {
                            updated[fix.index] = {
                                ...updated[fix.index],
                                text: fix.text || updated[fix.index].text,
                                speaker: fix.speaker || updated[fix.index].speaker,
                                translatedText: fix.translatedText || updated[fix.index].translatedText,
                            };
                        }
                    }
                    return updated;
                });
            }).catch(err => console.warn('Refinement failed:', err));

            lastRefineIndexRef.current = currentTranscript.length;
            return currentTranscript;
        });
    }, []);

    // ─── Start Session ──────────────────────────────────
    const startSession = useCallback(async (runtimeOpts?: { name?: string; lang?: string; specialty?: string }) => {
        try {
            if (runtimeOpts) {
                runtimeOptionsRef.current = {
                    patientName: runtimeOpts.name,
                    patientLang: runtimeOpts.lang,
                    specialty: runtimeOpts.specialty as Specialty,
                };
            }
            const opts = runtimeOptionsRef.current;

            const newSession = await createSession({
                patient_name: opts.patientName || options.patientName || 'New Patient',
                patient_lang: opts.patientLang || options.patientLang || 'en',
                specialty: opts.specialty || options.specialty || 'general',
                status: 'recording',
            });
            setSession(newSession);
            sessionRef.current = newSession;
            setIsRecording(true);
            setIsPaused(false);
            setElapsedSeconds(0);
            setTranscript([]);
            lastRefineIndexRef.current = 0;
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);

            // Request permissions and start speech recognition
            const permResult = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
            if (!permResult.granted) {
                console.warn('Speech recognition permissions denied');
                return;
            }

            // Start native speech recognition — text appears INSTANTLY
            const langCode = mapLangCode(opts.patientLang || 'en');
            speechActiveRef.current = true;
            ExpoSpeechRecognitionModule.start({
                lang: langCode,
                interimResults: true,
                continuous: true,
            });

            // Start background Gemini refinement interval
            refineIntervalRef.current = setInterval(async () => {
                await runRefinement();
            }, REFINE_INTERVAL_MS);

            // Log audit event
            await logAuditEvent(
                'session_started',
                `Session started for ${opts.patientName || 'New Patient'}`,
                { specialty: opts.specialty, lang: opts.patientLang }
            );
        } catch (err) {
            console.error('Failed to start session:', err);
        }
    }, [runRefinement]);

    // Pause / resume
    const togglePause = useCallback(() => {
        setIsPaused((prev) => {
            const newPaused = !prev;
            if (newPaused) {
                // Pausing — stop speech recognition
                speechActiveRef.current = false;
                ExpoSpeechRecognitionModule.stop();
            } else {
                // Resuming — restart speech recognition
                speechActiveRef.current = true;
                const opts = runtimeOptionsRef.current;
                ExpoSpeechRecognitionModule.start({
                    lang: mapLangCode(opts.patientLang || 'en'),
                    interimResults: true,
                    continuous: true,
                });
            }
            return newPaused;
        });
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }, []);

    // Flag current position
    const flagPosition = useCallback(() => {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        const flagEntry: TranscriptEntry = {
            id: generateId(),
            speaker: 'DR',
            text: '⚑ FLAG — Review this section',
            translatedText: null,
            sourceLang: 'en',
            timestamp: formatTime(elapsedSeconds),
            confidence: 1.0,
            entities: [],
            startMs: elapsedSeconds * 1000,
            endMs: elapsedSeconds * 1000,
        };
        setTranscript((prev) => [...prev, flagEntry]);
    }, [elapsedSeconds]);

    // ─── End Session ────────────────────────────────────
    const endSession = useCallback(async () => {
        // Guard against double-call
        const currentSession = sessionRef.current;
        if (!currentSession) return;
        // Immediately null out to prevent second call
        sessionRef.current = null;

        try {
            const endedAt = Date.now();
            const opts = runtimeOptionsRef.current;

            // Stop speech recognition
            speechActiveRef.current = false;
            ExpoSpeechRecognitionModule.stop();

            // Stop refinement interval
            if (refineIntervalRef.current) {
                clearInterval(refineIntervalRef.current);
                refineIntervalRef.current = null;
            }

            // Run one final refinement pass (fixes medical terms, translation, typos)
            await runRefinement();

            await updateSessionStatus(currentSession.session_id, 'processing', endedAt);

            // Save all utterances to DB
            for (const entry of transcript) {
                if (entry.text.startsWith('⚑ FLAG')) continue;
                await createUtterance({
                    session_id: currentSession.session_id,
                    speaker: entry.speaker,
                    original_text: entry.text,
                    translated_text: entry.translatedText,
                    source_lang: entry.sourceLang,
                    confidence: entry.confidence,
                    start_ms: entry.startMs,
                    end_ms: entry.endMs,
                });
            }

            // Generate REAL clinical note using Gemini
            const transcriptForAI = transcript
                .filter(t => !t.text.startsWith('⚑ FLAG'))
                .map(t => ({
                    speaker: t.speaker,
                    text: t.translatedText || t.text,
                    confidence: t.confidence,
                }));

            if (transcriptForAI.length > 0) {
                try {
                    const clinicalNote = await generateClinicalNote(
                        transcriptForAI,
                        opts.specialty || options.specialty || 'general',
                        opts.patientLang || options.patientLang || 'en',
                    );

                    await createNote({
                        session_id: currentSession.session_id,
                        soap_json: JSON.stringify(clinicalNote.soap),
                        icd_codes_json: JSON.stringify(clinicalNote.icd_codes),
                        patient_summary: clinicalNote.patient_summary,
                        contradiction_flags: JSON.stringify(clinicalNote.contradiction_flags),
                    });

                    await logAuditEvent(
                        'note_generated',
                        `Clinical note generated for ${opts.patientName || 'patient'}`,
                        {
                            icd_count: clinicalNote.icd_codes.length,
                            urgency: clinicalNote.urgency_level,
                        }
                    );
                } catch (noteErr) {
                    console.error('Failed to generate clinical note:', noteErr);
                    await createNote({
                        session_id: currentSession.session_id,
                        soap_json: JSON.stringify({
                            subjective: 'Note generation failed. Raw transcript available.',
                            objective: '',
                            assessment: '',
                            plan: '',
                        }),
                        patient_summary: 'Clinical note could not be generated. Please review the transcript.',
                    });
                }
            }

            await updateSessionStatus(currentSession.session_id, 'complete');

            await logAuditEvent(
                'session_completed',
                `Session completed for ${opts.patientName || 'patient'}`,
                { duration_ms: endedAt - currentSession.started_at, utterance_count: transcript.length }
            );

            // Reset session state so user can start a new one
            setIsRecording(false);
            setIsPaused(false);
            setSession(null);
            runtimeOptionsRef.current = {};
            lastRefineIndexRef.current = 0;
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

            return currentSession.session_id;
        } catch (err) {
            console.error('Failed to end session:', err);
            if (currentSession) {
                await updateSessionStatus(currentSession.session_id, 'error');
            }
        }
    }, [transcript, runRefinement]);

    return {
        session,
        isRecording,
        isPaused,
        elapsedSeconds,
        transcript,
        detectedLang,
        langConfidence,
        isTranscribing,
        formatTime,
        startSession,
        togglePause,
        flagPosition,
        endSession,
    };
}
