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
  Color,
  Group,
  LinearFilter,
  Mesh,
  NoToneMapping,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  WebGLRenderer,
} from 'three';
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

export interface ThreeTalkingPortraitProps {
  photoUrl: string;
  landmarks?: PortraitLandmarks;
  animationState: AvatarAnimationState;
  lipSyncSignalRef: MutableRefObject<LiveLipSyncSignal>;
  onReady?: () => void;
  onFallbackError?: (message: string) => void;
}

class PortraitErrorBoundary extends Component<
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
    // Handled via instant static portrait fallback
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="relative h-full w-full overflow-hidden bg-[#0b0b12]">
          <img
            src={this.props.photoUrl}
            alt="Dhinesh Jayavel personal portrait"
            className="h-full w-full object-cover object-[56%_22%]"
          />
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false });
              this.props.onRetry();
            }}
            className="absolute right-3 bottom-12 inline-flex items-center gap-1 rounded-lg border border-white/15 bg-black/70 px-2.5 py-1 text-[11px] text-white backdrop-blur-md hover:bg-black/85"
          >
            <RefreshCw className="h-3 w-3" />
            Retry 3D
          </button>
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
    vec2 centered = planeUv - 0.5;
    float spanX = 1.0 / uCropZoom;
    float spanY = spanX / uAspectRatio;
    return clamp(uCropCenter + centered * vec2(spanX, spanY), vec2(0.002), vec2(0.998));
  }

  void main() {
    vUv = toPhotoUv(uv);

    vec2 faceDelta = (vUv - uFaceCenter) / vec2(0.115, 0.145);
    float headMask = exp(-dot(faceDelta, faceDelta) * 1.15);

    vec2 noseDelta = (vUv - vec2(uFaceCenter.x + 0.005, uFaceCenter.y - 0.015)) / vec2(0.036, 0.055);
    float noseBridge = exp(-dot(noseDelta, noseDelta) * 1.8) * 0.038;

    vec2 torsoDelta = (vUv - vec2(uFaceCenter.x - 0.01, uFaceCenter.y - 0.25)) / vec2(0.24, 0.25);
    float torsoMask = exp(-dot(torsoDelta, torsoDelta) * 1.25);

    float relief = clamp(headMask * 0.11 + noseBridge + torsoMask * 0.085, 0.0, 0.155);
    vDepth = relief;

    vec3 pos = position;
    pos.z += relief - 0.035;
    pos.y += torsoMask * uBreath * 0.011;

    float headPivotWeight = smoothstep(0.15, 0.85, headMask);
    pos.x += uHeadTilt.x * relief * 0.18 * headPivotWeight;
    pos.y += uHeadTilt.y * relief * 0.14 * headPivotWeight;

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

  vec2 applyEyeDeform(vec2 uv, vec2 eyeCenter, vec2 eyeRadius, out float closedLidMask, out float lashLine) {
    vec2 rel = (uv - eyeCenter) / eyeRadius;
    float r2 = dot(rel, rel);
    closedLidMask = 0.0;
    lashLine = 0.0;

    if (r2 >= 1.9) return uv;

    float falloff = 1.0 - smoothstep(0.55, 1.85, r2);
    float irisMask = 1.0 - smoothstep(0.2, 0.92, r2);
    vec2 gazedUv = uv - uGaze * vec2(0.0048, 0.0026) * irisMask * (1.0 - uBlink * 0.95);

    if (uBlink > 0.005) {
      float innerEye = 1.0 - smoothstep(0.45, 1.12, r2);
      float openFactor = max(0.08, 1.0 - uBlink * 0.92);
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

    float leftClosedMask = 0.0;
    float leftLash = 0.0;
    sampleUv = applyEyeDeform(sampleUv, uLeftEye, uLeftEyeRadius, leftClosedMask, leftLash);

    float rightClosedMask = 0.0;
    float rightLash = 0.0;
    sampleUv = applyEyeDeform(sampleUv, uRightEye, uRightEyeRadius, rightClosedMask, rightLash);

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

      float upperInfluence = smoothstep(seamY + 0.022, seamY, vUv.y) * step(seamY, vUv.y) * cornerArch;
      sampleUv.y -= upperInfluence * 0.0022 * openAmt;

      float jawZoneX = exp(-pow((vUv.x - uMouthCenter.x) / (uMouthRadius.x * 1.55), 2.0));
      float jawFadeDown = smoothstep(uMouthCenter.y - 0.068, seamY - cavityHalfHeight * 1.45, vUv.y);
      if (vUv.y < seamY) {
        sampleUv.y += cavityHalfHeight * 1.45 * jawZoneX * jawFadeDown;
      }

      float cornerFactor = smoothstep(0.35, 1.15, absDx) * smoothstep(0.028, 0.0, abs(vUv.y - seamY));
      sampleUv.x -= sign(mouthDx) * cornerFactor * (uMouthRound * 0.0055 - uMouthSpread * 0.0038) * openAmt;

      if (absDx < 0.92 && vUv.y < upperLipTop && vUv.y > lowerLipTop) {
        float yNorm = (vUv.y - lowerLipTop) / max(0.0005, upperLipTop - lowerLipTop);
        float edgeFadeX = 1.0 - smoothstep(0.62, 0.92, absDx);
        float edgeFadeY = smoothstep(0.0, 0.18, yNorm) * (1.0 - smoothstep(0.84, 1.0, yNorm));
        inMouthCavity = edgeFadeX * edgeFadeY * smoothstep(0.02, 0.22, openAmt);
        toothRegion = edgeFadeX * smoothstep(0.56, 0.85, yNorm) * (1.0 - smoothstep(0.86, 0.98, yNorm)) * smoothstep(0.18, 0.55, openAmt);
      }
    }

    vec3 color = texture2D(uTexture, clamp(sampleUv, vec2(0.001), vec2(0.999))).rgb;

    vec3 leftLidSkin = texture2D(uTexture, clamp(uLeftEye + vec2(0.0, uLeftEyeRadius.y * 1.35), vec2(0.001), vec2(0.999))).rgb;
    vec3 rightLidSkin = texture2D(uTexture, clamp(uRightEye + vec2(0.0, uRightEyeRadius.y * 1.35), vec2(0.001), vec2(0.999))).rgb;

    color = mix(color, leftLidSkin * 0.92, leftClosedMask * 0.82);
    color = mix(color, vec3(0.08, 0.06, 0.06), leftLash * 0.65);

    color = mix(color, rightLidSkin * 0.92, rightClosedMask * 0.82);
    color = mix(color, vec3(0.08, 0.06, 0.06), rightLash * 0.65);

    if (inMouthCavity > 0.005) {
      vec3 innerMouthColor = mix(vec3(0.075, 0.032, 0.035), vec3(0.22, 0.085, 0.09), 0.35);
      vec3 subtleTeeth = vec3(0.84, 0.80, 0.76) * (0.85 + 0.15 * cornerArch);
      vec3 cavityShaded = mix(innerMouthColor, subtleTeeth, toothRegion * 0.72);
      color = mix(color, cavityShaded, inMouthCavity * 0.9);
    }

    float rim = smoothstep(0.02, 0.13, vDepth) * (1.0 - smoothstep(0.10, 0.155, vDepth));
    float edgeVignette = smoothstep(0.68, 0.34, length(vUv - vec2(0.56, 0.45)));
    color += uAccentColor * rim * (0.04 + 0.06 * uSpeakGlow) * (0.5 + 0.5 * sin(uTime * 2.0));
    color *= mix(0.94, 1.03, edgeVignette);

    gl_FragColor = vec4(color, 1.0);
  }
`;

const STATE_ACCENTS: Record<AvatarAnimationState, Color> = {
  idle: new Color('#8b5cf6'),
  listening: new Color('#10b981'),
  thinking: new Color('#f59e0b'),
  speaking: new Color('#ec4899'),
};

function ThreePortraitStage({
  photoUrl,
  landmarks = DEFAULT_DHINESH_PORTRAIT_LANDMARKS,
  animationState,
  lipSyncSignalRef,
  onReady,
  onFallbackError,
}: ThreeTalkingPortraitProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef(animationState);
  stateRef.current = animationState;

  const [webglReady, setWebglReady] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    let rafId = 0;

    const isMobile = window.innerWidth < 768;
    const reducedMotion =
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: isMobile ? 'low-power' : 'high-performance',
      });
    } catch {
      onFallbackError?.('WebGL unavailable — displaying 2D portrait fallback.');
      return;
    }

    renderer.toneMapping = NoToneMapping;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.35 : 2));
    renderer.domElement.className = 'h-full w-full block touch-pan-y select-none cursor-grab active:cursor-grabbing';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
      onFallbackError?.('3D WebGL context paused — showing crisp portrait.');
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost, false);

    const scene = new Scene();
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    const camera = new PerspectiveCamera(38, width / height, 0.1, 20);
    camera.position.set(0, 0, isMobile ? 2.55 : 2.5);
    renderer.setSize(width, height, false);

    const group = new Group();
    scene.add(group);

    // 48x64 subdivisions = 6,144 triangles (4x faster init than 96x128 with identical visual relief)
    const geometry = new PlaneGeometry(1.65, 2.2, 48, 64);

    const pointer = { x: 0, y: 0, dragX: 0, dragY: 0, dragging: false, lastX: 0, lastY: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointer.dragging = true;
      pointer.lastX = e.clientX;
      pointer.lastY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      }
      if (pointer.dragging) {
        const dx = e.clientX - pointer.lastX;
        const dy = e.clientY - pointer.lastY;
        pointer.lastX = e.clientX;
        pointer.lastY = e.clientY;
        pointer.dragX = Math.max(-0.34, Math.min(0.34, pointer.dragX + dx * 0.004));
        pointer.dragY = Math.max(-0.22, Math.min(0.22, pointer.dragY + dy * 0.003));
      }
    };
    const onPointerUp = () => {
      pointer.dragging = false;
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || disposed) return;
      const w = Math.max(1, entry.contentRect.width);
      const h = Math.max(1, entry.contentRect.height);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    resizeObserver.observe(container);

    let material: ShaderMaterial | null = null;
    let loadedTex: ReturnType<TextureLoader['load']> | null = null;

    const loader = new TextureLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(
      photoUrl,
      (texture) => {
        if (disposed) {
          texture.dispose();
          return;
        }
        texture.colorSpace = SRGBColorSpace;
        texture.minFilter = LinearFilter;
        texture.magFilter = LinearFilter;
        texture.generateMipmaps = false;
        texture.needsUpdate = true;
        loadedTex = texture;

        const img = texture.image as { width?: number; height?: number } | undefined;
        const imageAspect = img?.width && img?.height ? img.width / img.height : 0.75;

        const uniforms = {
          uTexture: { value: texture },
          uCropCenter: {
            value: new Vector2(landmarks.cropCenter.x, 1.0 - landmarks.cropCenter.yFromTop),
          },
          uCropZoom: { value: landmarks.cropZoom },
          uAspectRatio: { value: imageAspect },
          uFaceCenter: {
            value: new Vector2(landmarks.faceCenter.x, 1.0 - landmarks.faceCenter.yFromTop),
          },
          uLeftEye: {
            value: new Vector2(landmarks.leftEye.x, 1.0 - landmarks.leftEye.yFromTop),
          },
          uLeftEyeRadius: { value: new Vector2(landmarks.leftEye.rx, landmarks.leftEye.ry) },
          uRightEye: {
            value: new Vector2(landmarks.rightEye.x, 1.0 - landmarks.rightEye.yFromTop),
          },
          uRightEyeRadius: { value: new Vector2(landmarks.rightEye.rx, landmarks.rightEye.ry) },
          uMouthCenter: {
            value: new Vector2(landmarks.mouth.x, 1.0 - landmarks.mouth.yFromTop),
          },
          uMouthRadius: { value: new Vector2(landmarks.mouth.rx, landmarks.mouth.ry) },
          uBlink: { value: 0 },
          uGaze: { value: new Vector2(0, 0) },
          uJawOpen: { value: 0 },
          uMouthSpread: { value: 0 },
          uMouthRound: { value: 0 },
          uBreath: { value: 0 },
          uHeadTilt: { value: new Vector2(0, 0) },
          uTime: { value: 0 },
          uSpeakGlow: { value: 0 },
          uAccentColor: { value: STATE_ACCENTS.idle.clone() },
        };

        material = new ShaderMaterial({
          vertexShader: PORTRAIT_VERTEX_SHADER,
          fragmentShader: PORTRAIT_FRAGMENT_SHADER,
          uniforms,
        });

        const mesh = new Mesh(geometry, material);
        group.add(mesh);

        // Render initial frame immediately, reveal canvas cleanly, notify parent
        renderer.render(scene, camera);
        setWebglReady(true);
        onReady?.();

        let lastTime = performance.now();
        const startTime = lastTime;
        let blinkTimer = 2.4;
        let blinkPhase = -1;
        const gazeTarget = { x: 0, y: 0, timer: 1.6 };
        const gazeCurr = { x: 0, y: 0 };
        const headCurr = { x: 0, y: 0 };
        let jawCurr = 0;
        let spreadCurr = 0;
        let roundCurr = 0;

        const tick = (now: number) => {
          if (disposed) return;
          const dt = Math.min((now - lastTime) / 1000, 0.06);
          lastTime = now;
          const elapsed = (now - startTime) / 1000;

          if (!pointer.dragging) {
            pointer.dragX = dampWeight(pointer.dragX, 0, 2.2, dt);
            pointer.dragY = dampWeight(pointer.dragY, 0, 2.2, dt);
          }

          const animState = stateRef.current;
          const signal = lipSyncSignalRef.current;

          uniforms.uTime.value = elapsed;
          uniforms.uAccentColor.value.lerp(STATE_ACCENTS[animState], Math.min(1, dt * 5));

          const breath = reducedMotion ? 0 : Math.sin(elapsed * 1.45);
          uniforms.uBreath.value = breath;

          let targetRotY = (reducedMotion ? 0 : pointer.x * 0.085) + pointer.dragX;
          let targetRotX = (reducedMotion ? 0 : -pointer.y * 0.05) + pointer.dragY;
          let targetRotZ = 0;

          if (animState === 'thinking') {
            targetRotY += 0.05 + Math.sin(elapsed * 0.9) * 0.02;
            targetRotX -= 0.035;
            targetRotZ = -0.028;
          } else if (animState === 'listening') {
            targetRotY *= 0.6;
            targetRotX += 0.02;
            targetRotZ = 0.022;
          } else if (animState === 'speaking') {
            const energy = Math.max(0.25, signal.level);
            targetRotY += Math.sin(elapsed * 2.1) * 0.035 * energy;
            targetRotX += Math.sin(elapsed * 3.4) * 0.026 * energy;
            targetRotZ = Math.sin(elapsed * 1.5) * 0.018;
          } else if (!reducedMotion) {
            targetRotY += Math.sin(elapsed * 0.55) * 0.032;
            targetRotX += Math.sin(elapsed * 0.8) * 0.016;
            targetRotZ = Math.sin(elapsed * 0.42) * 0.012;
          }

          headCurr.x = dampWeight(headCurr.x, targetRotY, 4.5, dt);
          headCurr.y = dampWeight(headCurr.y, targetRotX, 4.5, dt);
          uniforms.uHeadTilt.value.set(headCurr.x, headCurr.y);

          group.rotation.y = headCurr.x;
          group.rotation.x = headCurr.y;
          group.rotation.z = dampWeight(group.rotation.z, targetRotZ, 4, dt);
          group.position.y = reducedMotion ? 0 : breath * 0.008;

          blinkTimer -= dt;
          if (blinkTimer <= 0) {
            blinkPhase = 0;
            blinkTimer = 2.6 + Math.random() * 2.6;
          }
          let blinkVal = 0;
          if (blinkPhase >= 0) {
            blinkPhase += dt * 9.0;
            if (blinkPhase >= Math.PI) {
              blinkPhase = -1;
              blinkVal = 0;
            } else {
              blinkVal = Math.sin(blinkPhase);
            }
          }
          uniforms.uBlink.value = blinkVal;

          gazeTarget.timer -= dt;
          if (gazeTarget.timer <= 0) {
            gazeTarget.timer = 1.4 + Math.random() * 2.4;
            if (animState === 'thinking') {
              gazeTarget.x = 0.45 + (Math.random() - 0.5) * 0.35;
              gazeTarget.y = 0.35 + (Math.random() - 0.5) * 0.2;
            } else {
              gazeTarget.x = (Math.random() - 0.5) * 0.45;
              gazeTarget.y = (Math.random() - 0.5) * 0.25;
            }
          }

          const desiredGazeX = reducedMotion
            ? 0
            : Math.max(-0.85, Math.min(0.85, pointer.x * 0.55 + gazeTarget.x * 0.45));
          const desiredGazeY = reducedMotion
            ? 0
            : Math.max(-0.7, Math.min(0.7, pointer.y * 0.45 + gazeTarget.y * 0.4));

          gazeCurr.x = dampWeight(gazeCurr.x, desiredGazeX, 9, dt);
          gazeCurr.y = dampWeight(gazeCurr.y, desiredGazeY, 9, dt);
          uniforms.uGaze.value.set(gazeCurr.x, gazeCurr.y);

          const isActivelySpeaking =
            animState === 'speaking' && signal.playbackStatus === 'playing';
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

          jawCurr = dampWeight(jawCurr, Math.max(0, targetJaw), 24, dt);
          spreadCurr = dampWeight(spreadCurr, targetSpread, 18, dt);
          roundCurr = dampWeight(roundCurr, targetRound, 18, dt);

          uniforms.uJawOpen.value = jawCurr;
          uniforms.uMouthSpread.value = spreadCurr;
          uniforms.uMouthRound.value = roundCurr;
          uniforms.uSpeakGlow.value = dampWeight(
            uniforms.uSpeakGlow.value,
            isActivelySpeaking ? 1 : 0,
            8,
            dt
          );

          renderer.render(scene, camera);
          rafId = requestAnimationFrame(tick);
        };

        rafId = requestAnimationFrame(tick);
      },
      undefined,
      () => {
        if (!disposed) {
          onFallbackError?.('Unable to load personal portrait texture.');
        }
      }
    );

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      material?.dispose();
      geometry.dispose();
      loadedTex?.dispose();
      renderer.dispose();
    };
  }, [landmarks, lipSyncSignalRef, onFallbackError, onReady, photoUrl]);

  if (contextLost) {
    return (
      <img
        src={photoUrl}
        alt="Dhinesh Jayavel personal portrait"
        className="h-full w-full object-cover object-[56%_22%]"
      />
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* Instant zero-latency personal photo poster shown immediately while WebGL initializes (~20ms) */}
      <img
        src={photoUrl}
        alt="Dhinesh Jayavel personal portrait"
        className={`pointer-events-none absolute inset-0 h-full w-full object-cover object-[56%_22%] transition-opacity duration-200 ${
          webglReady ? 'opacity-0' : 'opacity-100'
        }`}
      />
      <div
        ref={containerRef}
        className={`h-full w-full transition-opacity duration-200 ${
          webglReady ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
}

export function ThreeTalkingPortrait(props: ThreeTalkingPortraitProps) {
  const [retryKey, setRetryKey] = useState(0);

  return (
    <PortraitErrorBoundary
      photoUrl={props.photoUrl}
      onRetry={() => setRetryKey((k) => k + 1)}
    >
      <ThreePortraitStage key={retryKey} {...props} />
    </PortraitErrorBoundary>
  );
}
