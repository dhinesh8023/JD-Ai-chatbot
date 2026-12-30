import {
  Component,
  type ErrorInfo,
  type MutableRefObject,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import {
  DEFAULT_DHINESH_PORTRAIT_LANDMARKS,
  type AvatarAnimationState,
  type PortraitLandmarks,
} from '@jd-ai/shared';
import { RefreshCw, UserCheck } from 'lucide-react';
import {
  dampWeight,
  inferWordVisemeWeights,
  type LiveLipSyncSignal,
} from './lipSyncEngine';

export interface ThreeTalkingPortraitProps {
  photoUrl: string;
  landmarks?: PortraitLandmarks;
  animationState: AvatarAnimationState;
  lipSyncSignalRef: MutableRefObject<LiveLipSyncSignal>;
  onReady?: () => void;
  onFallbackError?: (message: string) => void;
}

class PortraitWebGLErrorBoundary extends Component<
  {
    children: ReactNode;
    photoUrl: string;
    onRetry: () => void;
  },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode; photoUrl: string; onRetry: () => void }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message || 'WebGL portrait renderer failed.' };
  }

  override componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Handled via static photo fallback UI
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-[#0b0b12]">
          <img
            src={this.props.photoUrl}
            alt="Dhinesh Jayavel personal portrait"
            className="h-full w-full object-cover object-[56%_22%]"
          />
          <div className="absolute inset-x-3 bottom-12 flex items-center justify-between gap-2 rounded-xl border border-amber-400/35 bg-black/75 px-3 py-2 text-[11px] text-amber-100 backdrop-blur-md">
            <span>2D Fallback active (WebGL unavailable)</span>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                this.props.onRetry();
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2 py-1 text-[10px] font-medium text-white hover:bg-white/20"
            >
              <RefreshCw className="h-3 w-3" />
              Retry 3D
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const PORTRAIT_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying float vDepth;
  uniform vec2 uCropCenter;
  uniform float uCropZoom;
  uniform float uAspectRatio;
  uniform vec2 uFaceCenter;
  uniform vec2 uMouthCenter;
  uniform float uJawOpen;
  uniform float uBreath;
  uniform vec2 uHeadTilt;

  vec2 toPhotoUv(vec2 planeUv) {
    // Map plane UV (0..1) into calibrated portrait framing while preserving photo aspect
    vec2 centered = planeUv - 0.5;
    float spanX = 1.0 / uCropZoom;
    float spanY = spanX / uAspectRatio;
    return clamp(uCropCenter + centered * vec2(spanX, spanY), vec2(0.002), vec2(0.998));
  }

  void main() {
    vUv = toPhotoUv(uv);

    // Build smooth 3D anatomical relief around head, nose bridge, and shoulders
    vec2 faceDelta = (vUv - uFaceCenter) / vec2(0.115, 0.145);
    float headMask = exp(-dot(faceDelta, faceDelta) * 1.15);

    vec2 noseDelta = (vUv - vec2(uFaceCenter.x + 0.005, uFaceCenter.y - 0.015)) / vec2(0.036, 0.055);
    float noseBridge = exp(-dot(noseDelta, noseDelta) * 1.8) * 0.038;

    // Upper torso + crossed arms depth relief in lower half
    vec2 torsoDelta = (vUv - vec2(uFaceCenter.x - 0.01, uFaceCenter.y - 0.25)) / vec2(0.24, 0.25);
    float torsoMask = exp(-dot(torsoDelta, torsoDelta) * 1.25);

    float relief = clamp(headMask * 0.11 + noseBridge + torsoMask * 0.085, 0.0, 0.155);
    vDepth = relief;

    vec3 pos = position;

    // Subtle breathing chest rise + parallax depth separation
    pos.z += relief - 0.035;
    pos.y += torsoMask * uBreath * 0.011;

    // Subtle 3D head parallax orientation centered around face pivot
    float headPivotWeight = smoothstep(0.15, 0.85, headMask);
    pos.x += uHeadTilt.x * relief * 0.18 * headPivotWeight;
    pos.y += uHeadTilt.y * relief * 0.14 * headPivotWeight;

    // Dynamic chin / jaw 3D movement synchronized with speech
    float belowMouth = smoothstep(uMouthCenter.y + 0.004, uMouthCenter.y - 0.025, vUv.y);
    float jawWidth = exp(-pow((vUv.x - uMouthCenter.x) / 0.055, 2.0));
    float jawHeightMask = smoothstep(uMouthCenter.y - 0.075, uMouthCenter.y - 0.012, vUv.y);
    float jawFactor = belowMouth * jawWidth * jawHeightMask * uJawOpen;
    pos.y -= jawFactor * 0.022;
    pos.z += jawFactor * 0.014;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const PORTRAIT_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  varying vec2 vUv;
  varying float vDepth;

  uniform sampler2D uTexture;
  uniform vec2 uLeftEye;
  uniform vec2 uLeftEyeRadius;
  uniform vec2 uRightEye;
  uniform vec2 uRightEyeRadius;
  uniform vec2 uMouthCenter;
  uniform vec2 uMouthRadius;
  uniform float uBlink;
  uniform vec2 uGaze;
  uniform float uJawOpen;
  uniform float uMouthSpread;
  uniform float uMouthRound;
  uniform float uTime;
  uniform float uSpeakGlow;
  uniform vec3 uAccentColor;

  float ellipseFactor(vec2 p, vec2 center, vec2 radius) {
    vec2 q = (p - center) / radius;
    return dot(q, q);
  }

  vec2 applyEyeDeform(vec2 uv, vec2 eyeCenter, vec2 eyeRadius, out float closedLidMask, out float lashLine) {
    vec2 rel = (uv - eyeCenter) / eyeRadius;
    float r2 = dot(rel, rel);
    closedLidMask = 0.0;
    lashLine = 0.0;

    if (r2 >= 1.9) return uv;

    // Gentle orbital falloff
    float falloff = 1.0 - smoothstep(0.55, 1.85, r2);

    // 1. Subtle iris / pupil gaze inside open eye contour
    float irisMask = 1.0 - smoothstep(0.2, 0.92, r2);
    vec2 gazedUv = uv - uGaze * vec2(0.0048, 0.0026) * irisMask * (1.0 - uBlink * 0.95);

    // 2. Natural upper-lid blinking compression toward lower lash crease
    if (uBlink > 0.005) {
      float innerEye = 1.0 - smoothstep(0.45, 1.12, r2);
      float openFactor = max(0.08, 1.0 - uBlink * 0.92);
      // Squash vertical eye coordinate toward eyelid closure line (slightly below eye center)
      float closeTargetY = eyeCenter.y - eyeRadius.y * 0.22;
      gazedUv.y = mix(gazedUv.y, closeTargetY + (gazedUv.y - closeTargetY) * (1.0 / openFactor) * 0.45, uBlink * falloff);
      closedLidMask = innerEye * smoothstep(0.32, 0.92, uBlink);
      float seamDist = abs(uv.y - closeTargetY) / max(0.0005, eyeRadius.y * 0.22);
      lashLine = innerEye * smoothstep(0.35, 0.95, uBlink) * (1.0 - smoothstep(0.0, 1.35, seamDist));
    }

    return gazedUv;
  }

  void main() {
    vec2 sampleUv = vUv;

    // Apply natural blinking & subtle eye movement independently per eye
    float leftClosedMask = 0.0;
    float leftLash = 0.0;
    sampleUv = applyEyeDeform(sampleUv, uLeftEye, uLeftEyeRadius, leftClosedMask, leftLash);

    float rightClosedMask = 0.0;
    float rightLash = 0.0;
    sampleUv = applyEyeDeform(sampleUv, uRightEye, uRightEyeRadius, rightClosedMask, rightLash);

    // Lip synchronization & realistic mouth articulation anchored at real lips
    float mouthDx = (vUv.x - uMouthCenter.x) / max(0.001, uMouthRadius.x * (1.0 + uMouthSpread * 0.14 - uMouthRound * 0.16));
    float absDx = abs(mouthDx);
    float cornerArch = max(0.0, 1.0 - absDx * absDx);

    float openAmt = clamp(uJawOpen, 0.0, 1.0);
    float cavityHalfHeight = openAmt * uMouthRadius.y * 1.15 * cornerArch;
    float seamY = uMouthCenter.y + uMouthRound * 0.0012;

    float inMouthCavity = 0.0;
    float toothRegion = 0.0;

    if (openAmt > 0.01 && absDx < 1.25) {
      float upperLipTop = seamY + uMouthRadius.y * 0.35 * openAmt * cornerArch;
      float lowerLipTop = seamY - cavityHalfHeight * 1.45;

      // Subtle upper lip curl
      float upperInfluence = smoothstep(seamY + 0.022, seamY, vUv.y) * step(seamY, vUv.y) * cornerArch;
      sampleUv.y -= upperInfluence * 0.0022 * openAmt;

      // Smooth lower lip + jaw descent (moves real lower lip + chin downward seamlessly)
      float jawZoneX = exp(-pow((vUv.x - uMouthCenter.x) / (uMouthRadius.x * 1.55), 2.0));
      float jawFadeDown = smoothstep(uMouthCenter.y - 0.068, seamY - cavityHalfHeight * 1.45, vUv.y);
      if (vUv.y < seamY) {
        sampleUv.y += cavityHalfHeight * 1.45 * jawZoneX * jawFadeDown;
      }

      // Soft horizontal pucker/spread near corners
      float cornerFactor = smoothstep(0.35, 1.15, absDx) * smoothstep(0.028, 0.0, abs(vUv.y - seamY));
      sampleUv.x -= sign(mouthDx) * cornerFactor * (uMouthRound * 0.0055 - uMouthSpread * 0.0038) * openAmt;

      // Anatomical oral cavity mask inside parted upper/lower lips
      if (absDx < 0.92 && vUv.y < upperLipTop && vUv.y > lowerLipTop) {
        float yNorm = (vUv.y - lowerLipTop) / max(0.0005, upperLipTop - lowerLipTop);
        float edgeFadeX = 1.0 - smoothstep(0.62, 0.92, absDx);
        float edgeFadeY = smoothstep(0.0, 0.18, yNorm) * (1.0 - smoothstep(0.84, 1.0, yNorm));
        inMouthCavity = edgeFadeX * edgeFadeY * smoothstep(0.02, 0.22, openAmt);
        toothRegion = edgeFadeX * smoothstep(0.56, 0.85, yNorm) * (1.0 - smoothstep(0.86, 0.98, yNorm)) * smoothstep(0.18, 0.55, openAmt);
      }
    }

    vec3 color = texture2D(uTexture, clamp(sampleUv, vec2(0.001), vec2(0.999))).rgb;

    // Blend natural skin tone from just above each eyelid during blink
    vec3 leftLidSkin = texture2D(uTexture, clamp(uLeftEye + vec2(0.0, uLeftEyeRadius.y * 1.35), vec2(0.001), vec2(0.999))).rgb;
    vec3 rightLidSkin = texture2D(uTexture, clamp(uRightEye + vec2(0.0, uRightEyeRadius.y * 1.35), vec2(0.001), vec2(0.999))).rgb;

    color = mix(color, leftLidSkin * 0.92, leftClosedMask * 0.82);
    color = mix(color, vec3(0.08, 0.06, 0.06), leftLash * 0.65);

    color = mix(color, rightLidSkin * 0.92, rightClosedMask * 0.82);
    color = mix(color, vec3(0.08, 0.06, 0.06), rightLash * 0.65);

    // Inner oral cavity + subtle shaded upper teeth inside real mouth gap
    if (inMouthCavity > 0.005) {
      vec3 innerMouthColor = mix(vec3(0.075, 0.032, 0.035), vec3(0.22, 0.085, 0.09), 0.35);
      vec3 subtleTeeth = vec3(0.84, 0.80, 0.76) * (0.85 + 0.15 * cornerArch);
      vec3 cavityShaded = mix(innerMouthColor, subtleTeeth, toothRegion * 0.72);
      color = mix(color, cavityShaded, inMouthCavity * 0.9);
    }

    // Subtle depth contrast & soft ambient studio edge accent aligned with JD-AI theme
    float rim = smoothstep(0.02, 0.13, vDepth) * (1.0 - smoothstep(0.10, 0.155, vDepth));
    float edgeVignette = smoothstep(0.68, 0.34, length(vUv - vec2(0.56, 0.45)));
    color += uAccentColor * rim * (0.04 + 0.06 * uSpeakGlow) * (0.5 + 0.5 * sin(uTime * 2.0));
    color *= mix(0.94, 1.03, edgeVignette);

    gl_FragColor = vec4(color, 1.0);
  }
`;

const STATE_ACCENTS: Record<AvatarAnimationState, THREE.Color> = {
  idle: new THREE.Color('#8b5cf6'),
  listening: new THREE.Color('#10b981'),
  thinking: new THREE.Color('#f59e0b'),
  speaking: new THREE.Color('#ec4899'),
};

interface TalkingPortraitMeshProps {
  texture: THREE.Texture;
  landmarks: PortraitLandmarks;
  animationState: AvatarAnimationState;
  lipSyncSignalRef: MutableRefObject<LiveLipSyncSignal>;
  reducedMotion: boolean;
}

function TalkingPortraitMesh({
  texture,
  landmarks,
  animationState,
  lipSyncSignalRef,
  reducedMotion,
}: TalkingPortraitMeshProps) {
  const groupRef = useRef<THREE.Group | null>(null);
  const blinkTimerRef = useRef(2.4);
  const blinkPhaseRef = useRef(-1);
  const gazeTargetRef = useRef({ x: 0, y: 0, timer: 1.6 });
  const gazeCurrentRef = useRef({ x: 0, y: 0 });
  const headTiltCurrentRef = useRef({ x: 0, y: 0 });
  const jawCurrentRef = useRef(0);
  const spreadCurrentRef = useRef(0);
  const roundCurrentRef = useRef(0);

  const imageAspect = useMemo(() => {
    const img = texture.image as { width?: number; height?: number } | undefined;
    if (img?.width && img?.height) {
      return img.width / img.height;
    }
    return 0.75;
  }, [texture]);

  const uniforms = useMemo(
    () => ({
      uTexture: { value: texture },
      uCropCenter: {
        value: new THREE.Vector2(landmarks.cropCenter.x, 1.0 - landmarks.cropCenter.yFromTop),
      },
      uCropZoom: { value: landmarks.cropZoom },
      uAspectRatio: { value: imageAspect },
      uFaceCenter: {
        value: new THREE.Vector2(landmarks.faceCenter.x, 1.0 - landmarks.faceCenter.yFromTop),
      },
      uLeftEye: {
        value: new THREE.Vector2(landmarks.leftEye.x, 1.0 - landmarks.leftEye.yFromTop),
      },
      uLeftEyeRadius: {
        value: new THREE.Vector2(landmarks.leftEye.rx, landmarks.leftEye.ry),
      },
      uRightEye: {
        value: new THREE.Vector2(landmarks.rightEye.x, 1.0 - landmarks.rightEye.yFromTop),
      },
      uRightEyeRadius: {
        value: new THREE.Vector2(landmarks.rightEye.rx, landmarks.rightEye.ry),
      },
      uMouthCenter: {
        value: new THREE.Vector2(landmarks.mouth.x, 1.0 - landmarks.mouth.yFromTop),
      },
      uMouthRadius: {
        value: new THREE.Vector2(landmarks.mouth.rx, landmarks.mouth.ry),
      },
      uBlink: { value: 0 },
      uGaze: { value: new THREE.Vector2(0, 0) },
      uJawOpen: { value: 0 },
      uMouthSpread: { value: 0 },
      uMouthRound: { value: 0 },
      uBreath: { value: 0 },
      uHeadTilt: { value: new THREE.Vector2(0, 0) },
      uTime: { value: 0 },
      uSpeakGlow: { value: 0 },
      uAccentColor: { value: STATE_ACCENTS.idle.clone() },
    }),
    [imageAspect, landmarks, texture]
  );

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.06);
    const elapsed = state.clock.elapsedTime;
    uniforms.uTime.value = elapsed;
    uniforms.uAccentColor.value.lerp(STATE_ACCENTS[animationState], Math.min(1, dt * 5));

    const signal = lipSyncSignalRef.current;

    // 1. Natural respiratory breath & subtle head movement
    const breath = reducedMotion ? 0 : Math.sin(elapsed * 1.45);
    uniforms.uBreath.value = breath;

    let targetRotY = reducedMotion ? 0 : state.pointer.x * 0.09;
    let targetRotX = reducedMotion ? 0 : -state.pointer.y * 0.055;
    let targetRotZ = 0;

    if (animationState === 'thinking') {
      targetRotY += 0.05 + Math.sin(elapsed * 0.9) * 0.02;
      targetRotX -= 0.035;
      targetRotZ = -0.028;
    } else if (animationState === 'listening') {
      targetRotY *= 0.6;
      targetRotX += 0.02;
      targetRotZ = 0.022;
    } else if (animationState === 'speaking') {
      const energy = Math.max(0.25, signal.level);
      targetRotY += Math.sin(elapsed * 2.1) * 0.035 * energy;
      targetRotX += Math.sin(elapsed * 3.4) * 0.026 * energy;
      targetRotZ = Math.sin(elapsed * 1.5) * 0.018;
    } else if (!reducedMotion) {
      targetRotY += Math.sin(elapsed * 0.55) * 0.032;
      targetRotX += Math.sin(elapsed * 0.8) * 0.016;
      targetRotZ = Math.sin(elapsed * 0.42) * 0.012;
    }

    headTiltCurrentRef.current.x = dampWeight(headTiltCurrentRef.current.x, targetRotY, 4.5, dt);
    headTiltCurrentRef.current.y = dampWeight(headTiltCurrentRef.current.y, targetRotX, 4.5, dt);
    uniforms.uHeadTilt.value.set(headTiltCurrentRef.current.x, headTiltCurrentRef.current.y);

    if (groupRef.current) {
      groupRef.current.rotation.y = headTiltCurrentRef.current.x;
      groupRef.current.rotation.x = headTiltCurrentRef.current.y;
      groupRef.current.rotation.z = dampWeight(groupRef.current.rotation.z, targetRotZ, 4, dt);
      groupRef.current.position.y = reducedMotion ? 0 : breath * 0.008;
    }

    // 2. Natural blinking every 2.8 - 5.2 seconds
    blinkTimerRef.current -= dt;
    if (blinkTimerRef.current <= 0) {
      blinkPhaseRef.current = 0;
      blinkTimerRef.current = 2.6 + Math.random() * 2.6;
    }
    let blinkVal = 0;
    if (blinkPhaseRef.current >= 0) {
      blinkPhaseRef.current += dt * 9.0;
      if (blinkPhaseRef.current >= Math.PI) {
        blinkPhaseRef.current = -1;
        blinkVal = 0;
      } else {
        blinkVal = Math.sin(blinkPhaseRef.current);
      }
    }
    uniforms.uBlink.value = blinkVal;

    // 3. Subtle eye gaze saccades + gentle pointer eye tracking
    gazeTargetRef.current.timer -= dt;
    if (gazeTargetRef.current.timer <= 0) {
      gazeTargetRef.current.timer = 1.4 + Math.random() * 2.4;
      if (animationState === 'thinking') {
        gazeTargetRef.current.x = 0.45 + (Math.random() - 0.5) * 0.35;
        gazeTargetRef.current.y = 0.35 + (Math.random() - 0.5) * 0.2;
      } else {
        gazeTargetRef.current.x = (Math.random() - 0.5) * 0.45;
        gazeTargetRef.current.y = (Math.random() - 0.5) * 0.25;
      }
    }
    const desiredGazeX = reducedMotion
      ? 0
      : Math.max(-0.85, Math.min(0.85, state.pointer.x * 0.55 + gazeTargetRef.current.x * 0.45));
    const desiredGazeY = reducedMotion
      ? 0
      : Math.max(-0.7, Math.min(0.7, state.pointer.y * 0.45 + gazeTargetRef.current.y * 0.4));

    gazeCurrentRef.current.x = dampWeight(gazeCurrentRef.current.x, desiredGazeX, 9, dt);
    gazeCurrentRef.current.y = dampWeight(gazeCurrentRef.current.y, desiredGazeY, 9, dt);
    uniforms.uGaze.value.set(gazeCurrentRef.current.x, gazeCurrentRef.current.y);

    // 4. Audio-driven realistic lip synchronization (active strictly during live TTS speech)
    const isActivelySpeaking =
      animationState === 'speaking' && signal.playbackStatus === 'playing';
    const recentCue = performance.now() - signal.wordUpdatedAt < 900;

    const speechEnergy = isActivelySpeaking
      ? Math.max(
          signal.level,
          recentCue
            ? 0.52 + 0.32 * Math.abs(Math.sin(elapsed * 14.2))
            : 0.34 + 0.24 * Math.abs(Math.sin(elapsed * 11.4))
        )
      : 0;

    const visemes = inferWordVisemeWeights(
      signal.currentWord || signal.text.slice(-18),
      speechEnergy,
      elapsed
    );

    const targetJaw = Math.min(
      1,
      visemes.jawOpen * 1.15 + visemes.aa * 0.45 + visemes.oh * 0.35 - visemes.pp * 0.35
    );
    const targetSpread = Math.min(1, visemes.ee * 0.9 + visemes.ih * 0.7 + visemes.ss * 0.5);
    const targetRound = Math.min(1, visemes.oh * 0.85 + visemes.ou * 0.95);

    jawCurrentRef.current = dampWeight(jawCurrentRef.current, Math.max(0, targetJaw), 24, dt);
    spreadCurrentRef.current = dampWeight(spreadCurrentRef.current, targetSpread, 18, dt);
    roundCurrentRef.current = dampWeight(roundCurrentRef.current, targetRound, 18, dt);

    uniforms.uJawOpen.value = jawCurrentRef.current;
    uniforms.uMouthSpread.value = spreadCurrentRef.current;
    uniforms.uMouthRound.value = roundCurrentRef.current;
    uniforms.uSpeakGlow.value = dampWeight(
      uniforms.uSpeakGlow.value,
      isActivelySpeaking ? 1 : 0,
      8,
      dt
    );
  });

  // Portrait geometry 3:4 aspect ratio scaled nicely inside viewport
  return (
    <group ref={groupRef}>
      <mesh position={[0, 0, 0]}>
        <planeGeometry args={[1.65, 2.2, 96, 128]} />
        <shaderMaterial
          vertexShader={PORTRAIT_VERTEX_SHADER}
          fragmentShader={PORTRAIT_FRAGMENT_SHADER}
          uniforms={uniforms}
        />
      </mesh>
    </group>
  );
}

export function ThreeTalkingPortrait({
  photoUrl,
  landmarks = DEFAULT_DHINESH_PORTRAIT_LANDMARKS,
  animationState,
  lipSyncSignalRef,
  onReady,
  onFallbackError,
}: ThreeTalkingPortraitProps) {
  const [viewportInfo, setViewportInfo] = useState<{
    isMobile: boolean;
    reducedMotion: boolean;
  }>(() => {
    if (typeof window === 'undefined') {
      return { isMobile: false, reducedMotion: false };
    }
    return {
      isMobile: window.innerWidth < 768,
      reducedMotion:
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
    };
  });
  const [texture, setTexture] = useState<THREE.Texture | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [canvasKey, setCanvasKey] = useState(0);
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    const onResize = () => {
      setViewportInfo({
        isMobile: window.innerWidth < 768,
        reducedMotion:
          window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
      });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoadFailed(false);
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');

    loader.load(
      photoUrl,
      (loaded) => {
        if (cancelled) {
          loaded.dispose();
          return;
        }
        loaded.colorSpace = THREE.SRGBColorSpace;
        loaded.minFilter = THREE.LinearFilter;
        loaded.magFilter = THREE.LinearFilter;
        loaded.generateMipmaps = false;
        loaded.needsUpdate = true;
        setTexture(loaded);
        onReady?.();
      },
      undefined,
      () => {
        if (cancelled) return;
        setLoadFailed(true);
        onFallbackError?.('Unable to load personal portrait texture into WebGL.');
      }
    );

    return () => {
      cancelled = true;
    };
  }, [onFallbackError, onReady, photoUrl]);

  useEffect(() => {
    return () => {
      texture?.dispose();
    };
  }, [texture]);

  if (loadFailed) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#1f1833] via-[#131320] to-[#0a0a12] p-6 text-center">
        <UserCheck className="h-10 w-10 text-amber-300" />
        <p className="mt-2 font-display text-sm font-semibold text-white">
          Portrait Photograph Unavailable
        </p>
        <p className="mt-1 max-w-xs text-xs text-zinc-400">
          Verify the uploaded portrait URL in Admin Dashboard or reload the page.
        </p>
      </div>
    );
  }

  if (contextLost) {
    return (
      <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#0b0b12]">
        <img
          src={photoUrl}
          alt="Dhinesh Jayavel personal portrait"
          className="h-full w-full object-cover object-[56%_22%]"
        />
        <div className="absolute inset-x-3 bottom-12 flex items-center justify-between gap-2 rounded-xl border border-amber-400/35 bg-black/75 px-3 py-2 text-[11px] text-amber-100 backdrop-blur-md">
          <span>3D context paused • showing portrait</span>
          <button
            type="button"
            onClick={() => {
              setContextLost(false);
              setCanvasKey((k) => k + 1);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2 py-1 text-[10px] font-medium text-white hover:bg-white/20"
          >
            <RefreshCw className="h-3 w-3" />
            Resume 3D
          </button>
        </div>
      </div>
    );
  }

  if (!texture) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#0b0b12]">
        <img
          src={photoUrl}
          alt="Dhinesh Jayavel personal portrait loading"
          className="h-full w-full object-cover object-[56%_22%] opacity-80"
        />
      </div>
    );
  }

  return (
    <PortraitWebGLErrorBoundary
      photoUrl={photoUrl}
      onRetry={() => setCanvasKey((k) => k + 1)}
    >
      <Canvas
        key={canvasKey}
        dpr={viewportInfo.isMobile ? [1, 1.35] : [1, 2]}
        camera={{
          position: [0, 0, viewportInfo.isMobile ? 2.55 : 2.5],
          fov: 38,
          near: 0.1,
          far: 20,
        }}
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: viewportInfo.isMobile ? 'low-power' : 'high-performance',
        }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.NoToneMapping;
          const handleLost = (e: Event) => {
            e.preventDefault();
            setContextLost(true);
            onFallbackError?.('WebGL context lost.');
          };
          gl.domElement.addEventListener('webglcontextlost', handleLost, false);
        }}
        className="h-full w-full touch-pan-y"
      >
        <TalkingPortraitMesh
          texture={texture}
          landmarks={landmarks}
          animationState={animationState}
          lipSyncSignalRef={lipSyncSignalRef}
          reducedMotion={viewportInfo.reducedMotion}
        />
        <OrbitControls
          makeDefault
          enableZoom={false}
          enablePan={false}
          enableDamping
          dampingFactor={0.08}
          minPolarAngle={Math.PI * 0.4}
          maxPolarAngle={Math.PI * 0.6}
          minAzimuthAngle={-0.36}
          maxAzimuthAngle={0.36}
        />
      </Canvas>
    </PortraitWebGLErrorBoundary>
  );
}
