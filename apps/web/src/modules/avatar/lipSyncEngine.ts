import type { AvatarAnimationState, PlaybackStatus } from '@jd-ai/shared';

export interface LiveLipSyncSignal {
  /** 0..1 instantaneous audio energy or speech cadence */
  level: number;
  /** Currently active spoken text (if any) */
  text: string;
  /** Current character cursor / boundary word */
  currentWord: string;
  /** Monotonic timestamp (performance.now()) when word boundary last fired */
  wordUpdatedAt: number;
  /** Live audio playback status */
  playbackStatus: PlaybackStatus;
  /** Avatar animation state */
  animationState: AvatarAnimationState;
}

export type VisemeTargets = {
  jawOpen: number;
  aa: number;
  ee: number;
  ih: number;
  oh: number;
  ou: number;
  pp: number;
  ff: number;
  th: number;
  ss: number;
  rr: number;
};

const ZERO_VISEMES: VisemeTargets = {
  jawOpen: 0,
  aa: 0,
  ee: 0,
  ih: 0,
  oh: 0,
  ou: 0,
  pp: 0,
  ff: 0,
  th: 0,
  ss: 0,
  rr: 0,
};

/**
 * Classifies an active word or grapheme cluster into target viseme weights.
 * Supports English, Tamil transliteration (Thanglish), Hindi, and Unicode vowels.
 */
export function inferWordVisemeWeights(
  word: string,
  intensity: number,
  elapsedSec: number
): VisemeTargets {
  const clamped = Math.max(0, Math.min(1, intensity));
  if (clamped < 0.03) return ZERO_VISEMES;

  const clean = word.trim().toLowerCase();
  if (!clean) {
    // Organic syllabic fallback when audio energy exists without word boundary text
    const wave = 0.5 + 0.5 * Math.sin(elapsedSec * 12.5);
    return {
      ...ZERO_VISEMES,
      jawOpen: clamped * (0.28 + 0.25 * wave),
      aa: clamped * 0.42 * wave,
      oh: clamped * 0.24 * (1 - wave),
    };
  }

  // Pick character inside the current word proportional to elapsed syllable phase
  const idx = Math.floor((elapsedSec * 11) % Math.max(1, clean.length));
  const ch = clean[idx] ?? clean[0] ?? 'a';
  const next = clean[idx + 1] ?? '';
  const pair = `${ch}${next}`;

  const out: VisemeTargets = {
    ...ZERO_VISEMES,
    jawOpen: clamped * 0.34,
  };

  if (pair === 'th' || ch === 'த' || ch === 'ध') {
    out.th = clamped * 0.72;
    out.jawOpen = clamped * 0.26;
  } else if ('pbmபமப'.includes(ch)) {
    out.pp = clamped * 0.78;
    out.jawOpen = clamped * 0.08;
  } else if ('fv'.includes(ch)) {
    out.ff = clamped * 0.7;
    out.jawOpen = clamped * 0.14;
  } else if ('szcசशस'.includes(ch)) {
    out.ss = clamped * 0.62;
    out.jawOpen = clamped * 0.18;
  } else if ('rர'.includes(ch)) {
    out.rr = clamped * 0.58;
    out.jawOpen = clamped * 0.24;
  } else if ('oōоஒஓओ'.includes(ch)) {
    out.oh = clamped * 0.78;
    out.jawOpen = clamped * 0.46;
  } else if ('uūuwஉஊउऊ'.includes(ch)) {
    out.ou = clamped * 0.75;
    out.jawOpen = clamped * 0.3;
  } else if ('eēஎஏए'.includes(ch)) {
    out.ee = clamped * 0.72;
    out.jawOpen = clamped * 0.36;
  } else if ('iīyஇஈइई'.includes(ch)) {
    out.ih = clamped * 0.7;
    out.jawOpen = clamped * 0.26;
  } else {
    // Open vowel / general vocalic ('a', 'ā', etc.)
    out.aa = clamped * 0.8;
    out.jawOpen = clamped * 0.52;
  }

  return out;
}

/** Smoothly damp scalar weight toward target with frame-rate-independent lerp. */
export function dampWeight(current: number, target: number, lambda: number, delta: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * Math.min(delta, 0.1)));
}
