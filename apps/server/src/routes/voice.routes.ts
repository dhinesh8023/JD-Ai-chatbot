import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { AppError } from '../middleware/errorHandler.js';
import { validateBody } from '../middleware/validate.js';
import {
  getVoiceConfig,
  synthesizeSpeechWithCloud,
  transcribeAudioWithCloud,
} from '../services/voice.service.js';

export const voiceRouter = Router();

const MAX_AUDIO_BYTES = 15 * 1024 * 1024;
const uploadAudio = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_AUDIO_BYTES, files: 1 },
});

function handleAudioUpload(req: Request, res: Response, next: NextFunction) {
  uploadAudio.single('audio')(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      next(new AppError(err.message, 400, `AUDIO_UPLOAD_${err.code}`));
      return;
    }
    if (err) {
      next(err);
      return;
    }
    next();
  });
}

const ttsSchema = z.object({
  text: z.string().trim().min(1, 'Text for speech synthesis is required.').max(4000),
  speed: z.coerce.number().min(0.5).max(2.0).optional().default(1.0),
  voiceId: z.string().trim().max(120).optional(),
});

voiceRouter.get('/config', (_req, res) => {
  res.status(200).json(getVoiceConfig());
});

voiceRouter.post('/stt', handleAudioUpload, async (req, res, next) => {
  try {
    const consentHeader = String(req.headers['x-voice-consent'] ?? '').toLowerCase();
    if (consentHeader === 'denied') {
      throw new AppError(
        'Microphone recording consent is required before uploading audio for transcription.',
        403,
        'VOICE_CONSENT_REQUIRED'
      );
    }

    if (!req.file) {
      throw new AppError(
        'No audio recording provided. Send multipart/form-data field "audio".',
        400,
        'MISSING_AUDIO_FILE'
      );
    }

    const language =
      typeof req.body?.language === 'string' ? req.body.language : undefined;

    const result = await transcribeAudioWithCloud({
      buffer: req.file.buffer,
      filename: req.file.originalname,
      mimetype: req.file.mimetype,
      language,
    });

    // Explicitly affirm transient memory-only handling: audio buffer is never saved to disk or DB.
    res.setHeader('X-Audio-Retention', 'none');
    res.status(200).json({ ...result, audioRetained: false });
  } catch (err) {
    next(err);
  }
});

voiceRouter.post('/tts', validateBody(ttsSchema), async (req, res, next) => {
  try {
    const body = req.body as z.infer<typeof ttsSchema>;
    const result = await synthesizeSpeechWithCloud(body);
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('X-Voice-Provider', result.provider);
    res.status(200).send(result.audioBuffer);
  } catch (err) {
    next(err);
  }
});
