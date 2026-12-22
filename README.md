# MedScribe

**First place, Diagnostic Assistant challenge | Axxess Hackathon 2026, UT Dallas**

MedScribe is a mobile clinical documentation prototype that helps clinicians capture conversations, transcribe and translate speech, and review AI-generated visit notes. Our four-person UTPB team developed the project during the hackathon.

[![Watch the MedScribe demo](https://img.youtube.com/vi/VxrzK1Asp90/hqdefault.jpg)](https://www.youtube.com/watch?v=VxrzK1Asp90)

[Watch the demo](https://www.youtube.com/watch?v=VxrzK1Asp90) · [Award-winning Devpost submission](https://devpost.com/software/medscribe-xn86hp) · [Original team repository](https://github.com/BryanLim0214/Axxess)

## My contribution

I built the initial React Native UI prototype and worked heavily on the voice features, including the speech capture and transcription workflow. Bryan and I collaborated on much of the implementation, and the team worked across the app together. We used rapid prototyping and pair programming to integrate the mobile UI, voice pipeline, and AI-assisted documentation workflow.

## What the prototype demonstrates

- A mobile interface for recording and reviewing clinical conversations.
- Speech transcription and translation, including a Whisper-based on-device path and a Gemini-based cloud path.
- AI-generated draft visit notes that a clinician can review and edit.
- A federated-learning prototype coordinated through Firebase, designed to explore learning from clinician feedback.

## Technology

React Native, Expo, TypeScript, Whisper, Gemini, Firebase Firestore, and SQLite.

For detailed architecture, setup instructions and environment variables, see the [original project README](https://github.com/BryanLim0214/Axxess#readme) and [technical documentation](https://github.com/BryanLim0214/Axxess/blob/main/TECHNICAL_DOCUMENT.md). Native dependencies may require an Expo development build.

## Project status

This is a hackathon prototype, not a production clinical service. The design explores privacy-aware workflows, but the cloud transcription path means the overall application should not be described as entirely on-device or as verified HIPAA compliant. Use synthetic demo data only.

## Team and attribution

Justin Poole, Bryan Lim, Hamza Bachnak, and Alejandro Sotelo. The original repository is maintained under Bryan's GitHub account; the commit history reflects our shared development workflow. This showcase preserves the original team's credit.
