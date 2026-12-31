import { SPEECH_LOCALES, type VoiceConfigResponse } from '@jd-ai/shared';
import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';
import { getRuntimeConfigSync } from './runtime-config.service.js';

export function getVoiceConfig(): VoiceConfigResponse {
  const voiceCfg = getRuntimeConfigSync().voice;
  const sttCloudConfigured =
    voiceCfg.sttProvider !== 'web-speech' &&
    Boolean(env.STT_API_KEY.trim() || env.OPENAI_API_KEY.trim());

  const ttsCloudConfigured =
    voiceCfg.ttsProvider !== 'web-speech' &&
    Boolean(env.TTS_API_KEY.trim() || env.OPENAI_API_KEY.trim());

  return {
    phase: 'Phase 6 / Phase 11 — Two-Way Voice Conversation System',
    audioRetention: 'none',
    stt: {
      provider: voiceCfg.sttProvider,
      cloudConfigured: sttCloudConfigured,
      model: voiceCfg.sttModel || 'whisper-1',
      supportedLocales: SPEECH_LOCALES,
    },
    tts: {
      provider: voiceCfg.ttsProvider,
      cloudConfigured: ttsCloudConfigured,
      model: voiceCfg.ttsModel || 'gpt-4o-mini-tts',
    },
    limitations: [
      'Browser Web Speech STT/TTS works free with zero API keys, but depends on browser engine support and OS voice packs (Chromium/Edge best for ta-IN & en-IN).',
      'Code-mixed Thanglish recognition is more accurate when STT_PROVIDER is set to Whisper (OpenAI/Groq) than browser Web Speech.',
      'Cloud STT/TTS providers require paid API credentials in backend environment variables.',
    ],
  };
}

export async function transcribeAudioWithCloud(params: {
  buffer: Buffer;
  filename: string;
  mimetype: string;
  language?: string;
}): Promise<{ text: string; provider: string; model: string }> {
  const voiceCfg = getRuntimeConfigSync().voice;
  if (voiceCfg.sttProvider === 'web-speech') {
    throw new AppError(
      'Server-side STT is disabled because STT_PROVIDER is set to "web-speech". Use browser speech recognition or configure STT_PROVIDER=openai/groq.',
      503,
      'STT_PROVIDER_BROWSER_ONLY'
    );
  }

  const apiKey = env.STT_API_KEY.trim() || env.OPENAI_API_KEY.trim();
  if (!apiKey) {
    throw new AppError(
      `Cloud STT provider "${voiceCfg.sttProvider}" requires STT_API_KEY (or OPENAI_API_KEY) in backend .env.`,
      503,
      'STT_NOT_CONFIGURED'
    );
  }

  const baseUrl = (
    voiceCfg.sttProvider === 'groq' && !env.STT_BASE_URL
      ? 'https://api.groq.com/openai/v1'
      : env.STT_BASE_URL || 'https://api.openai.com/v1'
  ).replace(/\/$/, '');

  const model =
    voiceCfg.sttModel ||
    (voiceCfg.sttProvider === 'groq' ? 'whisper-large-v3-turbo' : 'whisper-1');

  const form = new FormData();
  const blob = new Blob([new Uint8Array(params.buffer)], {
    type: params.mimetype || 'audio/webm',
  });
  form.append('file', blob, params.filename || 'recording.webm');
  form.append('model', model);
  if (params.language && params.language !== 'auto') {
    form.append('language', params.language.split('-')[0] || 'en');
  }

  const res = await fetch(`${baseUrl}/audio/transcriptions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
    body: form,
    signal: AbortSignal.timeout(20_000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new AppError(
      `Cloud STT failed (${res.status}): ${errText.slice(0, 250) || res.statusText}`,
      res.status >= 500 ? 502 : res.status,
      'STT_PROVIDER_ERROR'
    );
  }

  const data = (await res.json()) as { text?: string };
  return {
    text: (data.text ?? '').trim(),
    provider: voiceCfg.sttProvider,
    model,
  };
}

export async function synthesizeSpeechWithCloud(params: {
  text: string;
  speed?: number;
  voiceId?: string;
}): Promise<{ audioBuffer: Buffer; contentType: string; provider: string }> {
  const voiceCfg = getRuntimeConfigSync().voice;
  if (voiceCfg.ttsProvider === 'web-speech') {
    throw new AppError(
      'Server-side TTS is disabled because TTS_PROVIDER is set to "web-speech". Use browser SpeechSynthesis or configure TTS_PROVIDER=openai/elevenlabs.',
      503,
      'TTS_PROVIDER_BROWSER_ONLY'
    );
  }

  const apiKey = env.TTS_API_KEY.trim() || env.OPENAI_API_KEY.trim();
  if (!apiKey) {
    throw new AppError(
      `Cloud TTS provider "${voiceCfg.ttsProvider}" requires TTS_API_KEY (or OPENAI_API_KEY) in backend .env.`,
      503,
      'TTS_NOT_CONFIGURED'
    );
  }

  const voice = params.voiceId?.trim() || voiceCfg.ttsVoiceId || 'alloy';

  if (voiceCfg.ttsProvider === 'elevenlabs') {
    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'xi-api-key': apiKey,
        },
        body: JSON.stringify({
          text: params.text,
          model_id: voiceCfg.ttsModel || 'eleven_multilingual_v2',
        }),
        signal: AbortSignal.timeout(20_000),
      }
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new AppError(
        `ElevenLabs TTS failed (${res.status}): ${errText.slice(0, 250)}`,
        res.status >= 500 ? 502 : res.status,
        'TTS_PROVIDER_ERROR'
      );
    }

    const arrayBuf = await res.arrayBuffer();
    return {
      audioBuffer: Buffer.from(arrayBuf),
      contentType: 'audio/mpeg',
      provider: 'elevenlabs',
    };
  }

  const baseUrl = (env.TTS_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const res = await fetch(`${baseUrl}/audio/speech`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: voiceCfg.ttsModel || 'gpt-4o-mini-tts',
      input: params.text,
      voice,
      speed: params.speed ?? 1.0,
    }),
    signal: AbortSignal.timeout(20_000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new AppError(
      `OpenAI TTS failed (${res.status}): ${errText.slice(0, 250)}`,
      res.status >= 500 ? 502 : res.status,
      'TTS_PROVIDER_ERROR'
    );
  }

  const arrayBuf = await res.arrayBuffer();
  return {
    audioBuffer: Buffer.from(arrayBuf),
    contentType: 'audio/mpeg',
    provider: 'openai',
  };
}
