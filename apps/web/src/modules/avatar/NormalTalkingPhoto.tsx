import {
  Component,
  type ErrorInfo,
  type MutableRefObject,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  DEFAULT_DHINESH_PORTRAIT_LANDMARKS,
  type AvatarAnimationState,
  type PortraitLandmarks,
} from '@jd-ai/shared';
import { RefreshCw } from 'lucide-react';
import {
  dampWeight,
  inferWordVisemeWeights,
  type LiveLipSyncSignal,
} from './lipSyncEngine';

export interface NormalTalkingPhotoProps {
  photoUrl: string;
  landmarks?: PortraitLandmarks;
  animationState: AvatarAnimationState;
  lipSyncSignalRef: MutableRefObject<LiveLipSyncSignal>;
  staticOnly?: boolean;
  onReady?: () => void;
  onFallbackError?: (message: string) => void;
}

class Portrait2DErrorBoundary extends Component<
  { children: ReactNode; photoUrl: string; onRetry: () => void },
  { hasError: boolean }
> {
  constructor(props: { children: ReactNode; photoUrl: string; onRetry: () => void }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  override componentDidCatch(_err: Error, _info: ErrorInfo) {
    // Graceful static 2D fallback activated below
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="relative h-full w-full overflow-hidden rounded-2xl bg-[#0e0e16]">
          <img
            src={this.props.photoUrl}
            alt="Dhinesh Jayavel personal portrait"
            className="h-full w-full object-cover object-[56%_28%]"
          />
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false });
              this.props.onRetry();
            }}
            className="absolute bottom-12 right-3 inline-flex items-center gap-1 rounded-lg border border-white/15 bg-black/75 px-2.5 py-1 text-[11px] text-zinc-200 hover:bg-black/90"
          >
            <RefreshCw className="h-3 w-3" />
            Retry Live Talking Photo
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

interface SampledSkinColors {
  eyelidHex: string;
  eyelidShadowHex: string;
  lipFillHex: string;
}

const DEFAULT_SKIN_COLORS: SampledSkinColors = {
  eyelidHex: 'rgb(174, 128, 98)',
  eyelidShadowHex: 'rgba(54, 34, 24, 0.72)',
  lipFillHex: 'rgb(142, 86, 74)',
};

function samplePhotoSkinColors(
  img: HTMLImageElement,
  landmarks: PortraitLandmarks
): SampledSkinColors {
  try {
    const offscreen = document.createElement('canvas');
    const w = 128;
    const h = Math.max(128, Math.round((img.naturalHeight / Math.max(1, img.naturalWidth)) * 128));
    offscreen.width = w;
    offscreen.height = h;
    const ctx = offscreen.getContext('2d', { willReadFrequently: true });
    if (!ctx) return DEFAULT_SKIN_COLORS;
    ctx.drawImage(img, 0, 0, w, h);

    const readRgb = (nx: number, ny: number): [number, number, number] => {
      const px = Math.max(0, Math.min(w - 1, Math.round(nx * w)));
      const py = Math.max(0, Math.min(h - 1, Math.round(ny * h)));
      const d = ctx.getImageData(px, py, 1, 1).data;
      return [d[0] ?? 160, d[1] ?? 116, d[2] ?? 88];
    };

    const [er, eg, eb] = readRgb(
      landmarks.leftEye.x,
      Math.max(0, landmarks.leftEye.yFromTop - landmarks.leftEye.ry * 1.45)
    );
    const [lr, lg, lb] = readRgb(landmarks.mouth.x, landmarks.mouth.yFromTop);

    return {
      eyelidHex: `rgb(${Math.round(er * 0.94)}, ${Math.round(eg * 0.92)}, ${Math.round(eb * 0.9)})`,
      eyelidShadowHex: `rgba(${Math.round(er * 0.34)}, ${Math.round(eg * 0.28)}, ${Math.round(eb * 0.24)}, 0.78)`,
      lipFillHex: `rgb(${Math.max(85, Math.round(lr * 0.88))}, ${Math.max(52, Math.round(lg * 0.82))}, ${Math.max(46, Math.round(lb * 0.82))})`,
    };
  } catch {
    return DEFAULT_SKIN_COLORS;
  }
}

/**
 * Pure 2D Normal Talking Personal Photo component.
 * Uses a real HTML <img> + 2D HTML5 Canvas (<canvas>.getContext('2d')).
 * Strictly ZERO Three.js, ZERO WebGL, ZERO 3D models or depth rendering.
 */
function NormalTalkingPhotoInner({
  photoUrl,
  landmarks = DEFAULT_DHINESH_PORTRAIT_LANDMARKS,
  animationState,
  lipSyncSignalRef,
  staticOnly = false,
  onReady,
  onFallbackError,
}: NormalTalkingPhotoProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animStateRef = useRef<AvatarAnimationState>(animationState);
  const landmarksRef = useRef<PortraitLandmarks>(landmarks);
  const onReadyRef = useRef(onReady);
  const onFallbackErrorRef = useRef(onFallbackError);

  animStateRef.current = animationState;
  landmarksRef.current = landmarks;
  onReadyRef.current = onReady;
  onFallbackErrorRef.current = onFallbackError;

  const [imgStatus, setImgStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [activeSrc, setActiveSrc] = useState(photoUrl);
  const [canvasFailed, setCanvasFailed] = useState(false);

  useEffect(() => {
    setActiveSrc(photoUrl);
    setImgStatus('loading');
    setCanvasFailed(false);
  }, [photoUrl]);

  useEffect(() => {
    if (staticOnly || canvasFailed) return;

    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setCanvasFailed(true);
      onFallbackErrorRef.current?.('2D Canvas unavailable; showing static personal photo.');
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let imgLoaded: HTMLImageElement | null = null;
    let skinColors = DEFAULT_SKIN_COLORS;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';

    img.onload = () => {
      if (cancelled) return;
      imgLoaded = img;
      skinColors = samplePhotoSkinColors(img, landmarksRef.current);
      setImgStatus('ready');
      onReadyRef.current?.();
    };

    img.onerror = () => {
      if (cancelled) return;
      const defaultPortrait = '/assets/portrait/dhinesh-portrait.jpg';
      if (activeSrc !== defaultPortrait) {
        setActiveSrc(defaultPortrait);
        onFallbackErrorRef.current?.('Custom portrait could not load; restored Dhinesh default photo.');
      } else {
        setImgStatus('error');
        onFallbackErrorRef.current?.('Personal photograph could not be loaded.');
      }
    };

    img.src = activeSrc;

    const syncSize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(1, Math.round(rect.width * dpr));
      const targetH = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    };

    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(container);

    let lastTime = performance.now();
    let elapsed = 0;
    let nextBlinkAt = 2.6;
    let blinkProgress = -1;
    let jawOpen = 0;
    let mouthStretch = 0;
    let mouthRound = 0;
    let smileLift = 0;

    const drawFrame = (now: number) => {
      if (cancelled) return;
      rafId = requestAnimationFrame(drawFrame);

      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      if (!imgLoaded || imgLoaded.naturalWidth === 0) return;

      syncSize();
      const cw = canvas.width;
      const ch = canvas.height;
      ctx.clearRect(0, 0, cw, ch);

      const lm = landmarksRef.current;
      const state = animStateRef.current;
      const sig = lipSyncSignalRef.current;
      const isActivelySpeaking =
        state === 'speaking' &&
        sig.playbackStatus === 'playing' &&
        !reducedMotion;

      // Viseme & expression dynamics (2D only — zero 3D rotation or depth relief)
      let targetJaw = 0;
      let targetStretch = 0;
      let targetRound = 0;
      let targetSmile = state === 'listening' ? 0.25 : state === 'speaking' ? 0.32 : 0.08;

      if (isActivelySpeaking) {
        const recentWord = now - sig.wordUpdatedAt < 900 ? sig.currentWord : '';
        const intensity = Math.max(0.28, sig.level);
        const vis = inferWordVisemeWeights(recentWord, intensity, elapsed);
        targetJaw = Math.min(1, vis.jawOpen + vis.aa * 0.42 + vis.oh * 0.25);
        targetStretch = Math.min(1, vis.ee * 0.65 + vis.ih * 0.5 + vis.ss * 0.35);
        targetRound = Math.min(1, vis.oh * 0.72 + vis.ou * 0.75);
        targetSmile = 0.25 + vis.ee * 0.2;
      }

      jawOpen = dampWeight(jawOpen, targetJaw, 22, dt);
      mouthStretch = dampWeight(mouthStretch, targetStretch, 18, dt);
      mouthRound = dampWeight(mouthRound, targetRound, 18, dt);
      smileLift = dampWeight(smileLift, targetSmile, 8, dt);

      // Organic eye blink envelope (~140ms)
      let blinkAmount = 0;
      if (!reducedMotion) {
        if (elapsed >= nextBlinkAt && blinkProgress < 0) {
          blinkProgress = 0;
        }
        if (blinkProgress >= 0) {
          blinkProgress += dt / 0.14;
          if (blinkProgress >= 1) {
            blinkProgress = -1;
            nextBlinkAt = elapsed + 3.2 + Math.random() * 1.9;
          } else {
            blinkAmount = Math.sin(blinkProgress * Math.PI);
          }
        }
      }

      // Compute exact 2D cover+crop rectangle matching cropCenter & cropZoom
      const iw = imgLoaded.naturalWidth;
      const ih = imgLoaded.naturalHeight;
      const zoom = lm.cropZoom || 1.78;
      const coverScale = Math.max(cw / iw, ch / ih) * zoom;
      const drawW = iw * coverScale;
      const drawH = ih * coverScale;

      const rawX = cw * 0.5 - lm.cropCenter.x * drawW;
      const rawY = ch * 0.5 - lm.cropCenter.yFromTop * drawH;
      const drawX = Math.min(0, Math.max(cw - drawW, rawX));
      const subtleBreathY = reducedMotion
        ? 0
        : Math.sin(elapsed * 1.8) * (ch * 0.0028);
      const drawY = Math.min(0, Math.max(ch - drawH, rawY)) + subtleBreathY;

      // 1. Draw the clean real 2D photograph
      ctx.drawImage(imgLoaded, drawX, drawY, drawW, drawH);

      // Helper mapping normalized photo landmark -> canvas pixel coords
      const toPx = (nx: number, ny: number) => ({
        x: drawX + nx * drawW,
        y: drawY + ny * drawH,
      });

      // 2. Subtle natural 2D eyelid blink (left & right eyes)
      if (blinkAmount > 0.03) {
        for (const eye of [lm.leftEye, lm.rightEye]) {
          const ep = toPx(eye.x, eye.yFromTop);
          const rx = eye.rx * drawW * 1.06;
          const ry = Math.max(1.5, eye.ry * drawH * 1.28);

          ctx.save();
          ctx.beginPath();
          ctx.ellipse(ep.x, ep.y, rx, ry, 0, 0, Math.PI * 2);
          ctx.clip();

          const lidBottom = ep.y - ry + blinkAmount * ry * 2.02;
          ctx.fillStyle = skinColors.eyelidHex;
          ctx.globalAlpha = 0.88 * blinkAmount;
          ctx.fillRect(ep.x - rx - 2, ep.y - ry - 2, rx * 2 + 4, lidBottom - (ep.y - ry) + 2);

          // Subtle natural lash crease
          ctx.strokeStyle = skinColors.eyelidShadowHex;
          ctx.lineWidth = Math.max(1.2, ry * 0.24);
          ctx.globalAlpha = 0.65 * blinkAmount;
          ctx.beginPath();
          ctx.moveTo(ep.x - rx, lidBottom);
          ctx.quadraticCurveTo(ep.x, lidBottom + ry * 0.22, ep.x + rx, lidBottom);
          ctx.stroke();
          ctx.restore();
        }
      }

      // 3. Realistic 2D lip-sync + natural speaking jaw motion (only while speaking!)
      if (jawOpen > 0.025 || mouthStretch > 0.04 || mouthRound > 0.04) {
        const mp = toPx(lm.mouth.x, lm.mouth.yFromTop);
        const mrx = lm.mouth.rx * drawW * (1 + mouthStretch * 0.14 - mouthRound * 0.18);
        const mry = lm.mouth.ry * drawH;
        const openPx = jawOpen * mry * 1.75;

        // Softly shift a feathered patch of Dhinesh's real lower lip & chin down for natural jaw articulation
        if (openPx > 0.5) {
          const patchW = mrx * 2.5;
          const patchH = mry * 4.4;
          const srcX = (lm.mouth.x * iw) - (patchW / coverScale) * 0.5;
          const srcY = (lm.mouth.yFromTop * ih);
          const srcW = patchW / coverScale;
          const srcH = patchH / coverScale;

          ctx.save();
          ctx.beginPath();
          ctx.ellipse(
            mp.x,
            mp.y + patchH * 0.42 + openPx * 0.45,
            patchW * 0.48,
            patchH * 0.48,
            0,
            0,
            Math.PI * 2
          );
          ctx.clip();
          ctx.globalAlpha = 0.92;
          ctx.drawImage(
            imgLoaded,
            srcX,
            srcY,
            srcW,
            srcH,
            mp.x - patchW * 0.5,
            mp.y + openPx * 0.72,
            patchW,
            patchH
          );
          ctx.restore();
        }

        // Natural parted-mouth oral cavity & upper teeth hint proportional to jawOpen
        const cavityH = Math.max(0.8, openPx * 0.78);
        const cavityW = mrx * (0.76 - mouthRound * 0.18 + mouthStretch * 0.12);

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(mp.x - cavityW, mp.y);
        ctx.quadraticCurveTo(mp.x, mp.y - mry * 0.14 - smileLift * 1.2, mp.x + cavityW, mp.y);
        ctx.quadraticCurveTo(mp.x, mp.y + cavityH * 1.75, mp.x - cavityW, mp.y);
        ctx.closePath();

        // Warm natural mouth shadow gradient
        const grad = ctx.createRadialGradient(
          mp.x,
          mp.y + cavityH * 0.4,
          cavityH * 0.1,
          mp.x,
          mp.y + cavityH * 0.45,
          Math.max(cavityW, cavityH)
        );
        grad.addColorStop(0, 'rgba(34, 15, 16, 0.92)');
        grad.addColorStop(0.72, 'rgba(56, 24, 24, 0.85)');
        grad.addColorStop(1, 'rgba(92, 46, 42, 0.38)');
        ctx.fillStyle = grad;
        ctx.fill();

        // Subtle natural upper tooth glint only on wider vowel openings
        if (cavityH > mry * 0.45) {
          ctx.clip();
          ctx.fillStyle = 'rgba(232, 224, 214, 0.46)';
          ctx.beginPath();
          ctx.ellipse(mp.x, mp.y + cavityH * 0.14, cavityW * 0.56, cavityH * 0.28, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        // Subtle lower-lip rim shading anchored to the actual lip tone
        if (openPx > 1) {
          ctx.save();
          ctx.strokeStyle = skinColors.lipFillHex;
          ctx.globalAlpha = 0.45 * Math.min(1, jawOpen * 1.4);
          ctx.lineWidth = Math.max(1.2, mry * 0.28);
          ctx.beginPath();
          ctx.moveTo(mp.x - cavityW * 0.92, mp.y + openPx * 0.18);
          ctx.quadraticCurveTo(mp.x, mp.y + cavityH * 1.42, mp.x + cavityW * 0.92, mp.y + openPx * 0.18);
          ctx.stroke();
          ctx.restore();
        }
      }
    };

    rafId = requestAnimationFrame(drawFrame);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [activeSrc, canvasFailed, lipSyncSignalRef, staticOnly]);

  const showStaticImg = staticOnly || canvasFailed || imgStatus !== 'ready';

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-hidden rounded-2xl bg-[#0e0e16]"
      aria-label="Dhinesh Jayavel normal 2D talking personal photograph"
    >
      {/* Clean static 2D photograph base & automatic fallback */}
      <img
        src={activeSrc}
        alt="Dhinesh Jayavel personal photograph"
        loading="eager"
        decoding="async"
        onLoad={() => {
          if (staticOnly || canvasFailed) {
            setImgStatus('ready');
            onReadyRef.current?.();
          }
        }}
        onError={() => {
          const defaultPortrait = '/assets/portrait/dhinesh-portrait.jpg';
          if (activeSrc !== defaultPortrait) {
            setActiveSrc(defaultPortrait);
          } else {
            setImgStatus('error');
          }
        }}
        className={`h-full w-full object-cover object-[56%_28%] transition-opacity duration-300 ${
          showStaticImg ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* 2D HTML5 Canvas layer for blinking, subtle expressions & TTS lip-sync (no WebGL/3D) */}
      {!staticOnly && !canvasFailed ? (
        <canvas
          ref={canvasRef}
          className={`absolute inset-0 h-full w-full transition-opacity duration-300 ${
            imgStatus === 'ready' ? 'opacity-100' : 'opacity-0'
          }`}
        />
      ) : null}

      {/* Loading State Overlay */}
      {imgStatus === 'loading' ? (
        <div
          role="status"
          aria-live="polite"
          className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-[#0e0e16]/80 backdrop-blur-sm text-xs text-zinc-300"
        >
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-fuchsia-400 border-t-transparent" />
          <span>Loading personal photograph...</span>
        </div>
      ) : null}

      {/* Error State Fallback */}
      {imgStatus === 'error' ? (
        <div
          role="alert"
          className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-[#0e0e16]/90 px-4 text-center text-xs text-rose-200"
        >
          <p>Unable to load personal photograph right now.</p>
          <button
            type="button"
            onClick={() => {
              setImgStatus('loading');
              setActiveSrc('/assets/portrait/dhinesh-portrait.jpg');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs text-white hover:bg-white/20"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Reload Default Photo
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function NormalTalkingPhoto(props: NormalTalkingPhotoProps) {
  const [retrySeq, setRetrySeq] = useState(0);

  return (
    <Portrait2DErrorBoundary
      photoUrl={props.photoUrl}
      onRetry={() => setRetrySeq((s) => s + 1)}
    >
      <NormalTalkingPhotoInner key={`${props.photoUrl}-${retrySeq}`} {...props} />
    </Portrait2DErrorBoundary>
  );
}
