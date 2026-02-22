# MedScribe — Federated Clinical Intelligence Platform

> AI-powered clinical documentation for healthcare providers, built for the **Axxess Healthcare Innovation Hackathon**.

MedScribe listens to doctor–patient conversations, transcribes and translates them in real time, generates structured SOAP notes with ICD-10 codes, and continuously improves its AI model through on-device federated learning — all while keeping Protected Health Information (PHI) strictly on-device.

---

## Table of Contents

- [Features](#features)
- [Screenshots](#screenshots)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Running the App](#running-the-app)
- [Building for Production](#building-for-production)
- [Federated Learning Pipeline](#federated-learning-pipeline)
- [HIPAA Considerations](#hipaa-considerations)
- [FHIR Export](#fhir-export)
- [Contributing](#contributing)
- [License](#license)

---

## Features

### Clinical Documentation
- **Real-time transcription** — live speech-to-text during clinical encounters via `expo-speech-recognition`
- **Multilingual support** — 12 languages (Spanish, Arabic, Haitian Creole, Vietnamese, Russian, French, Chinese, Portuguese, Korean, Japanese, Khmer, English) with automatic translation
- **AI-generated SOAP notes** — structured Subjective / Objective / Assessment / Plan documentation via Gemini 2.5 Pro
- **ICD-10 coding** — automatic diagnosis code suggestions with confidence scores
- **Risk stratification** — flags urgency levels (routine / urgent / emergent) and clinical risk factors
- **Medication tracking** — extracts and lists all medications (current, new, discontinued)
- **Contradiction detection** — surfaces conflicts between current and previous visit notes
- **Patient-language summaries** — discharge instructions generated in the patient's native language at a 6th-grade reading level

### Dual Transcription Pipeline
- **Gemini 2.5 Pro (cloud)** — primary pipeline for speaker diarization, entity extraction, and multilingual translation
- **Whisper Small (on-device)** — secondary pipeline running in parallel for offline fallback and FL signal generation
- Differences between the two outputs are used as training signals for federated learning

### Federated Learning
- Privacy-preserving model improvement across devices — no raw PHI ever leaves the device
- Differential privacy (Gaussian noise, gradient clipping) applied before any upload
- Firebase Firestore used for FL round coordination and de-identified signal aggregation
- Privacy receipts generated after every training round

### Data & Privacy
- Local SQLite database (expo-sqlite) with WAL mode
- Audit log for every significant event
- Configurable data retention (default 90 days, auto-cleanup daily)
- Biometric lock (Face ID / Fingerprint) via `expo-local-authentication`
- FHIR R4 bundle export (Patient, Encounter, DocumentReference, Condition, Observation resources)

---

## Tech Stack

| Category | Technology |
|---|---|
| Framework | [Expo](https://expo.dev) ~54 (React Native 0.81) |
| Language | TypeScript ~5.9 |
| Navigation | Expo Router (file-based) |
| AI — Cloud | Google Gemini 2.5 Pro API |
| AI — On-device | [Whisper.rn](https://github.com/mybigday/whisper.rn) (Small model, 466 MB) |
| Backend | Firebase Firestore (FL coordination) |
| Local DB | expo-sqlite (SQLite with WAL) |
| Storage | AsyncStorage (settings & device ID) |
| Audio | expo-speech-recognition + expo-av |
| File I/O | expo-file-system |
| Haptics | expo-haptics |
| Auth | expo-local-authentication (biometric) |
| Icons | @expo/vector-icons (Ionicons) |

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        MedScribe App                         │
│                                                             │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────┐  │
│  │   Dashboard  │  │   Session    │  │  Session History │  │
│  │  (index.tsx) │  │ (session.tsx)│  │  (sessions.tsx)  │  │
│  └──────────────┘  └──────┬───────┘  └──────────────────┘  │
│                           │                                  │
│              ┌────────────▼────────────┐                    │
│              │   useActiveSession hook  │                    │
│              └────────────┬────────────┘                    │
│                           │                                  │
│          ┌────────────────┼────────────────┐                │
│          ▼                ▼                ▼                │
│  ┌───────────────┐ ┌──────────────┐ ┌───────────────┐      │
│  │  gemini.ts    │ │  whisper.ts  │ │   queries.ts  │      │
│  │ (cloud ASR +  │ │ (on-device   │ │  (SQLite CRUD)│      │
│  │  note gen)    │ │    ASR)      │ └───────────────┘      │
│  └───────┬───────┘ └──────┬───────┘                        │
│          │                │                                  │
│          └────────┬───────┘                                 │
│                   ▼                                          │
│           ┌───────────────┐     ┌───────────────┐          │
│           │  FL Service   │────▶│   Firebase    │          │
│           │ (service.ts)  │     │  Firestore    │          │
│           └───────────────┘     └───────────────┘          │
└─────────────────────────────────────────────────────────────┘
```

**Data flow for a session:**
1. Clinician starts session → `useActiveSession` creates a DB record
2. `expo-speech-recognition` captures audio and streams live partial text to the UI
3. On stop, the audio file is read as base64 and sent to Gemini (cloud) and Whisper (on-device) in parallel
4. Gemini returns speaker-attributed, entity-tagged, translated segments (primary result)
5. Whisper result is compared to Gemini — differences become FL training signals
6. Clinician reviews and approves the transcript
7. Gemini generates a full SOAP note, ICD-10 codes, risk factors, and medications
8. Note is saved to SQLite; de-identified metadata is uploaded to Firebase for FL

---

## Project Structure

```
medscribe/
├── app/                          # Expo Router — all screens
│   ├── (tabs)/
│   │   ├── index.tsx             # Dashboard
│   │   ├── session.tsx           # Recording & note generation
│   │   ├── sessions.tsx          # Session history & search
│   │   ├── federation.tsx        # Federated learning dashboard
│   │   └── settings.tsx          # App settings
│   ├── note-review.tsx           # Full note review & export
│   └── patient-profile.tsx       # Patient profile view
│
├── src/
│   ├── config/
│   │   └── firebase.ts           # Firebase init (reads from env vars)
│   ├── hooks/
│   │   └── useActiveSession.ts   # Session lifecycle hook
│   ├── modules/
│   │   ├── ai/
│   │   │   ├── gemini.ts         # Gemini 2.5 Pro — ASR, notes, translation
│   │   │   └── whisper.ts        # Whisper.rn — on-device ASR
│   │   ├── db/
│   │   │   ├── schema.ts         # SQLite schema & migrations
│   │   │   └── queries.ts        # All CRUD + seed data
│   │   ├── fhir/
│   │   │   └── generator.ts      # FHIR R4 bundle generation
│   │   └── fl/
│   │       └── service.ts        # Federated learning pipeline
│   ├── stores/
│   │   └── settingsStore.ts      # AsyncStorage settings persistence
│   └── types/
│       └── index.ts              # Shared TypeScript types
│
├── components/                   # Reusable UI components
│   └── ui/                       # Header, Card, Badge, etc.
├── constants/                    # Theme, colors, typography
├── assets/                       # Images, icons, fonts
│
├── .env.example                  # Template — copy to .env and fill in keys
├── app.json                      # Expo configuration
├── package.json
└── tsconfig.json
```

---

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org) 18 or newer
- [Expo CLI](https://docs.expo.dev/get-started/installation/) — `npm install -g expo-cli`
- An Android device or emulator (iOS simulator also works)
- A [Google AI Studio](https://aistudio.google.com/apikey) account for the Gemini API key
- A [Firebase](https://console.firebase.google.com) project with Firestore enabled

### 1. Clone the repository

```bash
git clone https://github.com/BryanLim0214/Axxess.git
cd Axxess
```

### 2. Install dependencies

```bash
npm install
```

### 3. Set up environment variables

```bash
cp .env.example .env
```

Open `.env` and fill in your keys (see [Environment Variables](#environment-variables) below).

### 4. Set up Firebase

1. Go to [Firebase Console](https://console.firebase.google.com) and create a new project
2. Enable **Firestore Database** (start in test mode for development)
3. Copy the Web App config values into your `.env` file
4. Create the following Firestore collections (they are created automatically on first use):
   - `fl_rounds`, `fl_signals`, `fl_adapters`, `fl_devices`, `fl_approved_data`

---

## Environment Variables

Copy `.env.example` to `.env` and fill in your values. **Never commit the `.env` file.**

```env
# Google Gemini API — https://aistudio.google.com/apikey
EXPO_PUBLIC_GEMINI_API_KEY=your_gemini_api_key_here

# Firebase — https://console.firebase.google.com → Project Settings → Your apps
EXPO_PUBLIC_FIREBASE_API_KEY=your_firebase_api_key_here
EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=your_project_id.firebaseapp.com
EXPO_PUBLIC_FIREBASE_PROJECT_ID=your_project_id
EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET=your_project_id.firebasestorage.app
EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=your_messaging_sender_id
EXPO_PUBLIC_FIREBASE_APP_ID=your_firebase_app_id
EXPO_PUBLIC_FIREBASE_MEASUREMENT_ID=your_measurement_id
```

All variables use the `EXPO_PUBLIC_` prefix so Expo's build system makes them available at runtime without any additional configuration.

---

## Running the App

### Start the development server

```bash
npx expo start
```

Then press:
- `a` — open on Android emulator
- `i` — open on iOS simulator
- Scan the QR code with the Expo Go app on your physical device

### Run directly on Android

```bash
npx expo run:android
```

### Run directly on iOS

```bash
npx expo run:ios
```

> **Note:** The Whisper on-device model (~466 MB) is downloaded automatically the first time you stop a recording session. This requires a Wi-Fi connection and may take a few minutes.

---

## Building for Production

MedScribe uses [EAS Build](https://docs.expo.dev/build/introduction/) for production builds.

### Install EAS CLI

```bash
npm install -g eas-cli
eas login
```

### Configure EAS

```bash
eas build:configure
```

### Build an Android APK

```bash
eas build --platform android --profile preview
```

### Build an Android App Bundle (Play Store)

```bash
eas build --platform android --profile production
```

> **Important:** Set your `EXPO_PUBLIC_*` environment variables as EAS secrets rather than checking them in. See the [EAS environment variables guide](https://docs.expo.dev/build-reference/variables/).

---

## Federated Learning Pipeline

MedScribe implements a privacy-preserving federated learning system to continuously improve its clinical ASR model without centralizing patient data.

### How it works

```
Device A                Device B                Firebase (FL Server)
   │                       │                           │
   │── collect signals ─▶  │                           │
   │    (de-identified)     │── collect signals ──▶    │
   │                       │    (de-identified)         │
   │── upload round ───────────────────────────────▶   │
   │                       │── upload round ────────▶  │
   │                       │                    FedAvg aggregation
   │◀─────────────── updated adapter ──────────────────│
   │                       │◀─── updated adapter ──────│
```

### Privacy guarantees

| What is uploaded | What is NOT uploaded |
|---|---|
| Hashed text (SHA-style, non-reversible) | Raw transcript text |
| Word counts and section lengths | SOAP note content |
| ICD-10 codes (standardized, not PHI) | Patient names or demographics |
| Entity types (not entity values) | Audio recordings |
| Speaker turn counts | Diagnoses or clinical findings |

### Differential Privacy

Before any data is uploaded, Gaussian noise is added to gradient values using the formula:

```
σ = sensitivity × √(2 × ln(1.25 / δ)) / ε
```

With default parameters: `ε = 0.3–0.7`, `δ = 0.00001`, `clipping_norm = 1.0`.

### Privacy Receipts

After every FL round a tamper-evident privacy receipt is generated locally showing exactly what was and was not transmitted, along with a hash of the round payload.

---

## HIPAA Considerations

> **Disclaimer:** MedScribe is a hackathon prototype and has not undergone a formal HIPAA compliance audit. The following measures are implemented as a foundation.

| Control | Implementation |
|---|---|
| PHI stays on-device | Audio and transcript stored in local SQLite only |
| Biometric lock | `expo-local-authentication` (Face ID / Fingerprint) |
| Data retention | Configurable auto-deletion (default 90 days) |
| Audit log | Every significant event written to `audit_logs` table |
| PHI stripping | Regex-based scrubbing before any FL upload |
| Hashing before upload | Text is hashed (non-reversible) before leaving the device |
| Differential privacy | Noise injection on all uploaded signals |

**Known limitations for production:**
- SQLite is not encrypted at rest (SQLCipher integration planned)
- The custom hash function is not cryptographic (SHA-256 via Web Crypto API planned)
- Firebase security rules should be tightened before production deployment

---

## FHIR Export

MedScribe generates [FHIR R4](https://www.hl7.org/fhir/R4/) compliant bundles for EMR integration.

**Resources included:**
- `Patient` — name and preferred language
- `Encounter` — specialty, start/end time, ICD-10 reason codes
- `DocumentReference` — SOAP note encoded as base64 text/plain
- `Condition` — one resource per ICD-10 code
- `Observation` — one resource per transcript utterance (up to 20)

Export is available from the Dashboard (Export button) or the full Note Review screen via the native Share sheet.

---

## Supported Specialties

| Specialty | Notes |
|---|---|
| Cardiology | Optimized prompts for cardiac terminology |
| Emergency Medicine (ER) | Fast-track documentation, high urgency detection |
| General Practice | Broad clinical vocabulary |
| Hospice | Comfort-care focus, palliative ICD codes |
| Palliative Care | Goals of care, DNR/DNI documentation |

---

## Supported Languages

English · Spanish · Arabic · Haitian Creole · Vietnamese · Russian · French · Chinese (Mandarin) · Portuguese · Korean · Japanese · Khmer

The patient-facing summary is generated directly in the patient's language. All SOAP notes are generated in English regardless of the patient's language.

---

## Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/your-feature`
3. Copy `.env.example` → `.env` and fill in your keys
4. Make your changes
5. Push to your fork and open a Pull Request

Please do not commit:
- The `.env` file or any real API keys
- `*.apk` / `*.ipa` / `*.aab` build artifacts
- The `android/` or `ios/` generated native folders

---

## License

This project was created for the **Axxess Healthcare Innovation Hackathon**. All rights reserved.

---

*Built with Gemini 2.5 Pro · Whisper Small · Firebase · Expo*
