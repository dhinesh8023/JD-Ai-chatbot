# JD-AI — Configurable Voice Providers, Pricing & Limitations

JD-AI supports configurable Speech-to-Text (`STT_PROVIDER`) and Text-to-Speech (`TTS_PROVIDER`) adapters so you can launch at **\$0/month** using built-in browser APIs and optionally upgrade to cloud speech providers for higher Tamil/Thanglish accuracy or studio neural voices.

---

## 1. Speech-to-Text (STT) Providers

| Provider (`STT_PROVIDER`) | Cost / Pricing | Tamil & English Support | Known Limitations |
| --- | --- | --- | --- |
| **`web-speech`** *(Default)* | **Free (\$0)** — Browser Web Speech API | Supports `en-IN`, `en-US`, `ta-IN`, `hi-IN`. | Works best in Chromium/Edge; unsupported or limited in Firefox/older browsers; lower accuracy on code-mixed Thanglish; requires internet in Chrome. |
| **`groq`** *(Whisper)* | **Free tier / very low cost** (`whisper-large-v3-turbo`) | Strong English, Tamil, Hindi & code-mixed Thanglish. | Requires `STT_API_KEY` + `STT_BASE_URL=https://api.groq.com/openai/v1`; records audio clip before upload (not word-by-word live interim). |
| **`openai`** *(Whisper)* | **Pay-as-you-go** (~\$0.006 / minute on `whisper-1`) | High accuracy across English, Tamil, Hindi, and mixed speech. | Requires paid `STT_API_KEY` / `OPENAI_API_KEY`; network latency for short utterances. |

---

## 2. Text-to-Speech (TTS) Providers

| Provider (`TTS_PROVIDER`) | Cost / Pricing | Tamil & English Support | Known Limitations |
| --- | --- | --- | --- |
| **`web-speech`** *(Default)* | **Free (\$0)** — Browser `SpeechSynthesis` API | Supports installed OS/browser voices (`en-IN`, `en-US`, `ta-IN`, `hi-IN`) with Play, Pause, Resume, Stop, and Speed (`0.75x–1.75x`). | Voice naturalness varies by OS/browser; some devices lack a Tamil voice pack unless installed; no phoneme viseme stream. |
| **`openai`** (`gpt-4o-mini-tts`) | **Pay-as-you-go** | Natural multilingual voices (`alloy`, `aria`, `verse`, etc.). | Requires `TTS_API_KEY` / `OPENAI_API_KEY`; adds API latency before audio starts. |
| **`elevenlabs`** | **Free starter quota / Paid plans** | Expressive neural voices (`eleven_multilingual_v2`). | Requires paid `TTS_API_KEY` & `TTS_VOICE_ID`; character quota limits on free/starter tiers. |

---

## 3. Error Handling Coverage

Both frontend (`useVoiceModule.ts`) and backend (`/api/voice/stt`, `/api/voice/tts`) explicitly handle:
- **Microphone permission denied** (`NotAllowedError` / `not-allowed`)
- **Unsupported browser** (missing `SpeechRecognition` / `MediaRecorder` / `speechSynthesis`)
- **No speech detected** (`no-speech` / empty transcription)
- **Network failures & timeouts**
- **Provider unavailable / unconfigured** (`503 STT_NOT_CONFIGURED`, `503 TTS_NOT_CONFIGURED`)
- **Audio playback failures** (speech synthesis interruption or unsupported codec)
