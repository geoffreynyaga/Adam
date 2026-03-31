# Spec: Speech-to-Text

Your concern: "I am very clueless on how I'll do the speech to text on Expo or the web."

It's simpler than you think. There are two tiers.

---

## Tier 1: On-Device (Quick Captures)

### Expo (Mobile)

Use `expo-speech` for text-to-speech output (reading things back to you) and the device's built-in speech recognition for input. On iOS, this is the native dictation API. On Android, it's Google's speech recogniser.

The practical approach: use `@react-native-voice/voice` (compatible with Expo via config plugin). User taps the mic button on the chat FAB → device speech recognition activates → transcribed text streams into the chat input → user taps send → text goes to `/api/v1/capture/` like any other text input.

Latency: near-instant (it's on-device). Accuracy: good for English, decent for Kenyan-accented English. Cost: free (no API calls).

Limitation: on-device recognition is best for short phrases (reminders, quick notes). For longer dictation (meeting summaries, brain dumps), use Tier 2.

### Web

Use the Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`). It's built into Chrome, Edge, and Safari. Same flow: user clicks mic → browser transcribes → text appears in chat input → user sends.

Limitation: Web Speech API requires an internet connection (audio is sent to Google/Apple servers for processing). Accuracy is similar to mobile on-device recognition. Not available in Firefox.

---

## Tier 2: Server-Side (High Accuracy / Long Form)

For longer recordings or when you need higher accuracy (meeting notes, brain dumps, walking dictation):

1. User taps "record" on the app → Expo AV records audio to a local file
2. Audio file uploads to Django via `POST /api/v1/capture/voice/`
3. Django saves the file to `media/voice/`
4. Celery task `transcribe_voice` picks it up
5. The task sends the audio to OpenAI Whisper API (or a self-hosted Whisper model via Ollama)
6. Whisper returns the transcript
7. The transcript gets processed as regular text input through the capture pipeline

Latency: 5-15 seconds for a 1-minute recording. Accuracy: significantly better than on-device, especially with accents and background noise. Cost: Whisper API is $0.006 per minute. A 5-minute brain dump costs $0.03.

---

## The Voice Skill

Once the transcript arrives (from either tier), it goes through the AI with `skills/voice.md` loaded. This skill tells the AI to:
- Filter filler words (um, uh, like, you know)
- Extract intent and actionable items
- Detect dates, times, and people names
- Organise brain dumps into structured headers
- Never change the user's intent, only the structure

The voice skill is not about transcription — it's about turning messy human speech into clean, structured input for the rest of the system.

---

## Walking / Driving Mode

On Expo, create a dedicated "Voice Mode" screen with:
- Very large mic button (full-screen tap target)
- Minimal visual UI (no reading required)
- Continuous listening with silence detection (auto-send after 2 seconds of silence)
- Visual feedback: pulsing circle while recording, checkmark when sent
- Audio confirmation: short haptic + sound when capture is saved

This screen is accessible from the home widget and from a Siri Shortcut (iOS) that deep-links to it.

---

## Siri Shortcut

On iOS, register a Siri Shortcut that:
1. Activates Siri dictation
2. Sends the transcribed text directly to `POST /api/v1/capture/` with `source: siri`
3. No app UI needed

This lets you say "Hey Siri, log a thought to Nyaga" from your watch, car, or lock screen. The text flows into the capture pipeline like any other input.
