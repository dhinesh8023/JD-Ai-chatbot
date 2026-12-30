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
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import {
  Avatar,
  AvatarAnimator,
  FaceExpression,
  loadAvatar,
  loadClipSet,
  type ClipSet,
} from 'rocketbox-threejs';
import type { AvatarAnimationState } from '@jd-ai/shared';
import { Camera, RefreshCw, Sparkles } from 'lucide-react';
import {
  dampWeight,
  inferWordVisemeWeights,
  type LiveLipSyncSignal,
} from './lipSyncEngine';

export interface ThreeAvatarCanvasProps {
  modelUrl: string;
  mobileModelUrl?: string | null;
  animationsUrl?: string | null;
  animationState: AvatarAnimationState;
  lipSyncSignalRef: MutableRefObject<LiveLipSyncSignal>;
  onSwitchToPhoto: () => void;
  onAssetStatusChange?: (status: 'loading' | 'ready' | 'fallback', detail?: string) => void;
}

class AvatarWebGLErrorBoundary extends Component<
  { children: ReactNode; onFallback: () => void; onRetry: () => void },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode; onFallback: () => void; onRetry: () => void }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message || 'WebGL renderer error' };
  }

  override componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Handled visually via fallback card
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full w-full flex-col items-center justify-center p-5 text-center">
          <Sparkles className="h-8 w-8 text-amber-300" />
          <p className="mt-2 font-display text-sm font-semibold text-white">
            3D WebGL Renderer Unavailable
          </p>
          <p className="mt-1 max-w-xs text-xs text-zinc-400">
            {this.state.message || 'Hardware 3D acceleration could not initialize in this view.'}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                this.props.onRetry();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/10"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry 3D
            </button>
            <button
              type="button"
              onClick={this.props.onFallback}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-3 py-1.5 text-xs font-medium text-white"
            >
              <Camera className="h-3.5 w-3.5" />
              Use Real Photo
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function setMorphAny(avatar: Avatar, names: string[], weight: number): void {
  for (const name of names) {
    if (avatar.setMorph(name, weight)) {
      return;
    }
  }
}

interface HumanAvatarActorProps {
  modelUrl: string;
  animationsUrl?: string | null;
  animationState: AvatarAnimationState;
  lipSyncSignalRef: MutableRefObject<LiveLipSyncSignal>;
  reducedMotion: boolean;
  isMobile: boolean;
  onFocusReady?: (focusY: number) => void;
  onAssetStatusChange?: (status: 'loading' | 'ready' | 'fallback', detail?: string) => void;
}

const RIM_COLORS: Record<AvatarAnimationState, string> = {
  idle: '#7c3aed',
  listening: '#10b981',
  thinking: '#f59e0b',
  speaking: '#ec4899',
};

function HumanAvatarActor({
  modelUrl,
  animationsUrl,
  animationState,
  lipSyncSignalRef,
  reducedMotion,
  isMobile,
  onFocusReady,
  onAssetStatusChange,
}: HumanAvatarActorProps) {
  const { scene, camera } = useThree();
  const groupRef = useRef<THREE.Group | null>(null);
  const avatarRef = useRef<Avatar | null>(null);
  const animatorRef = useRef<AvatarAnimator | null>(null);
  const clipSetRef = useRef<ClipSet | null>(null);
  const expressionRef = useRef<FaceExpression | null>(null);
  const rimLightRef = useRef<THREE.PointLight | null>(null);
  const targetLookRef = useRef({ yaw: 0, pitch: 0 });
  const blinkTimerRef = useRef(2.4);
  const blinkProgressRef = useRef(-1);
  const jawCurrentRef = useRef(0);
  const visemeCurrentRef = useRef<Record<string, number>>({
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
  });

  // Load 3D human GLB and animation clips cleanly with abort/disposal safety
  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;
    onAssetStatusChange?.('loading');

    async function initAvatar() {
      try {
        const avatar = await loadAvatar(modelUrl, {
          castShadow: !isMobile,
          receiveShadow: !isMobile,
          signal: controller.signal,
        });

        if (!mounted || controller.signal.aborted) {
          avatar.dispose();
          return;
        }

        // Normalize model height around ~1.76m if an external rig was exported in cm/mm
        const rawBox = new THREE.Box3().setFromObject(avatar.scene);
        const rawHeight = rawBox.max.y - rawBox.min.y;
        if (rawHeight > 4 || (rawHeight > 0 && rawHeight < 0.4)) {
          const factor = 1.76 / rawHeight;
          avatar.scene.scale.multiplyScalar(factor);
        }

        const box = new THREE.Box3().setFromObject(avatar.scene);
        const center = box.getCenter(new THREE.Vector3());
        avatar.scene.position.x -= center.x;
        avatar.scene.position.z -= center.z;
        avatar.scene.position.y -= box.min.y;

        // Frame camera gracefully around chest-to-head portrait range with generous headroom above hair
        const totalHeight = Math.max(1.2, box.max.y - box.min.y);
        const focusY = totalHeight * 0.82;
        camera.position.set(0, focusY + 0.04, isMobile ? 1.82 : 1.62);
        camera.lookAt(0, focusY, 0);
        onFocusReady?.(focusY);

        const animator = new AvatarAnimator(avatar, {
          inPlace: true,
          fade: 0.38,
          warnUnmatched: false,
        });
        const expression = new FaceExpression(avatar);

        let clips: ClipSet | null = null;
        if (animationsUrl) {
          try {
            clips = await loadClipSet(animationsUrl, { signal: controller.signal });
          } catch {
            clips = null;
          }
        }

        if (!mounted || controller.signal.aborted) {
          expression.dispose();
          animator.dispose();
          avatar.dispose();
          return;
        }

        avatarRef.current = avatar;
        animatorRef.current = animator;
        clipSetRef.current = clips;
        expressionRef.current = expression;

        if (groupRef.current) {
          groupRef.current.clear();
          groupRef.current.add(avatar.scene);
        }

        // Start default idle clip (Rocketbox clip set or embedded glb animation)
        const initialClip =
          clips?.clipFor('idle_breathe', avatar) ??
          clips?.clipFor('idle', avatar) ??
          avatar.animations[0];
        if (initialClip) {
          animator.play(initialClip, { fade: 0, loop: true });
        }

        expression.set(
          { AK_44_MouthSmileLeft: 0.14, AK_45_MouthSmileRight: 0.14 },
          { fade: 0.4 }
        );

        onAssetStatusChange?.('ready');
      } catch (err) {
        if (controller.signal.aborted || !mounted) return;
        const message =
          err instanceof Error ? err.message : 'Unable to load 3D avatar model.';
        onAssetStatusChange?.('fallback', message);
      }
    }

    void initAvatar();

    return () => {
      mounted = false;
      controller.abort();
      expressionRef.current?.dispose();
      animatorRef.current?.dispose();
      avatarRef.current?.dispose();
      expressionRef.current = null;
      animatorRef.current = null;
      clipSetRef.current = null;
      avatarRef.current = null;
    };
  }, [animationsUrl, camera, isMobile, modelUrl, onAssetStatusChange, onFocusReady, scene]);

  // Synchronize skeletal animation clip and facial mood when animationState changes
  useEffect(() => {
    const avatar = avatarRef.current;
    const animator = animatorRef.current;
    const clips = clipSetRef.current;
    const expression = expressionRef.current;
    if (!avatar || !animator) return;

    const clipNameByState: Record<AvatarAnimationState, string[]> = {
      idle: ['idle_breathe', 'idle'],
      listening: ['listen', 'idle_breathe', 'idle'],
      thinking: ['idle_look_around', 'idle', 'idle_breathe'],
      speaking: ['talk', 'idle_breathe', 'idle'],
    };

    let chosenClip: THREE.AnimationClip | null = null;
    if (clips) {
      for (const name of clipNameByState[animationState]) {
        const fitted = clips.clipFor(name, avatar);
        if (fitted) {
          chosenClip = fitted;
          break;
        }
      }
    } else if (avatar.animations.length > 0) {
      chosenClip =
        avatar.animations.find((c) =>
          c.name.toLowerCase().includes(animationState)
        ) ??
        avatar.animations[0] ??
        null;
    }

    if (chosenClip) {
      animator.play(chosenClip, { fade: 0.35, loop: true });
    }

    if (expression) {
      if (animationState === 'speaking') {
        expression.set(
          {
            AK_44_MouthSmileLeft: 0.24,
            AK_45_MouthSmileRight: 0.24,
            AK_03_BrowInnerUp: 0.14,
            AK_04_BrowOuterUpLeft: 0.12,
            AK_05_BrowOuterUpRight: 0.12,
          },
          { fade: 0.3 }
        );
      } else if (animationState === 'listening') {
        expression.set(
          {
            AK_44_MouthSmileLeft: 0.12,
            AK_45_MouthSmileRight: 0.12,
            AK_03_BrowInnerUp: 0.22,
            AK_21_EyeWideLeft: 0.14,
            AK_22_EyeWideRight: 0.14,
          },
          { fade: 0.28 }
        );
      } else if (animationState === 'thinking') {
        expression.set(
          {
            AK_01_BrowDownLeft: 0.22,
            AK_02_BrowDownRight: 0.22,
            AK_36_MouthPressLeft: 0.14,
            AK_37_MouthPressRight: 0.14,
          },
          { fade: 0.35 }
        );
      } else {
        expression.set(
          {
            AK_44_MouthSmileLeft: 0.14,
            AK_45_MouthSmileRight: 0.14,
          },
          { fade: 0.4 }
        );
      }
    }
  }, [animationState]);

  useFrame((state, delta) => {
    const avatar = avatarRef.current;
    const animator = animatorRef.current;
    const expression = expressionRef.current;

    // Smooth reactive rim light glow
    if (rimLightRef.current) {
      const targetColor = new THREE.Color(RIM_COLORS[animationState]);
      rimLightRef.current.color.lerp(targetColor, Math.min(1, delta * 5));
    }

    if (!avatar) return;

    animator?.update(Math.min(delta, 0.05));
    expression?.update(Math.min(delta, 0.05));

    const elapsed = state.clock.elapsedTime;
    const signal = lipSyncSignalRef.current;

    // 1) Procedural subtle head, neck & eye gaze following cursor + cognitive state
    const headBone =
      avatar.getBone('Bip01 Head') ??
      avatar.getBone('Head') ??
      avatar.getBone('mixamorig:Head');
    const neckBone =
      avatar.getBone('Bip01 Neck') ??
      avatar.getBone('Neck') ??
      avatar.getBone('mixamorig:Neck');
    const lEyeBone = avatar.getBone('Bip01 LEye') ?? avatar.getBone('LeftEye');
    const rEyeBone = avatar.getBone('Bip01 REye') ?? avatar.getBone('RightEye');

    let desiredYaw = reducedMotion ? 0 : state.pointer.x * 0.14;
    let desiredPitch = reducedMotion ? 0 : -state.pointer.y * 0.08;

    if (animationState === 'thinking') {
      desiredYaw += 0.12 + Math.sin(elapsed * 0.9) * 0.04;
      desiredPitch -= 0.09;
    } else if (animationState === 'listening') {
      desiredYaw *= 0.5;
      desiredPitch -= 0.03;
    } else if (animationState === 'speaking') {
      desiredYaw += Math.sin(elapsed * 2.1) * 0.04;
      desiredPitch += Math.sin(elapsed * 3.1) * 0.025;
    } else if (!reducedMotion) {
      desiredYaw += Math.sin(elapsed * 0.45) * 0.035;
      desiredPitch += Math.sin(elapsed * 0.7) * 0.015;
    }

    targetLookRef.current.yaw = dampWeight(targetLookRef.current.yaw, desiredYaw, 5, delta);
    targetLookRef.current.pitch = dampWeight(
      targetLookRef.current.pitch,
      desiredPitch,
      5,
      delta
    );

    if (neckBone) {
      neckBone.rotation.y += targetLookRef.current.yaw * 0.25;
      neckBone.rotation.z += targetLookRef.current.pitch * 0.22;
    }
    if (headBone) {
      headBone.rotation.y += targetLookRef.current.yaw * 0.55;
      headBone.rotation.z += targetLookRef.current.pitch * 0.45;
      if (animationState === 'listening') {
        headBone.rotation.x += 0.05;
      }
    }
    if (lEyeBone && rEyeBone) {
      const eyeYaw = Math.max(-0.18, Math.min(0.18, targetLookRef.current.yaw * 0.7));
      const eyePitch = Math.max(-0.12, Math.min(0.12, targetLookRef.current.pitch * 0.7));
      lEyeBone.rotation.y += eyeYaw;
      rEyeBone.rotation.y += eyeYaw;
      lEyeBone.rotation.z += eyePitch;
      rEyeBone.rotation.z += eyePitch;
    }

    // 2) Natural eye blinking every 3.0 - 5.2 seconds
    blinkTimerRef.current -= delta;
    if (blinkTimerRef.current <= 0) {
      blinkProgressRef.current = 0;
      blinkTimerRef.current = 2.8 + Math.random() * 2.5;
    }
    let blinkWeight = 0;
    if (blinkProgressRef.current >= 0) {
      blinkProgressRef.current += delta * 7.5;
      if (blinkProgressRef.current >= Math.PI) {
        blinkProgressRef.current = -1;
        blinkWeight = 0;
      } else {
        blinkWeight = Math.sin(blinkProgressRef.current);
      }
    }
    setMorphAny(avatar, ['AK_09_EyeBlinkLeft', 'eyeBlinkLeft'], blinkWeight);
    setMorphAny(avatar, ['AK_10_EyeBlinkRight', 'eyeBlinkRight'], blinkWeight);

    // 3) Real-time speech / lip synchronization
    const isActivelySpeaking =
      animationState === 'speaking' || signal.playbackStatus === 'playing';
    const recentCue = performance.now() - signal.wordUpdatedAt < 950;
    const baseEnergy = isActivelySpeaking
      ? Math.max(
          signal.level,
          signal.playbackStatus === 'playing'
            ? recentCue
              ? 0.55 + 0.3 * Math.abs(Math.sin(elapsed * 14))
              : 0.38 + 0.25 * Math.abs(Math.sin(elapsed * 11.2))
            : 0.28 + 0.22 * Math.abs(Math.sin(elapsed * 9.5))
        )
      : 0;

    const targetVisemes = inferWordVisemeWeights(
      signal.currentWord || signal.text.slice(-18),
      baseEnergy,
      elapsed
    );

    jawCurrentRef.current = dampWeight(jawCurrentRef.current, targetVisemes.jawOpen, 22, delta);
    setMorphAny(avatar, ['AK_25_JawOpen', 'jawOpen', 'mouthOpen'], jawCurrentRef.current);

    const vMap: Array<[keyof typeof visemeCurrentRef.current, number, string[]]> = [
      ['aa', targetVisemes.aa, ['AA_VI_10_aa', 'viseme_aa']],
      ['ee', targetVisemes.ee, ['AA_VI_11_E', 'viseme_E']],
      ['ih', targetVisemes.ih, ['AA_VI_12_I', 'viseme_I']],
      ['oh', targetVisemes.oh, ['AA_VI_13_O', 'viseme_O']],
      ['ou', targetVisemes.ou, ['AA_VI_14_U', 'viseme_U']],
      ['pp', targetVisemes.pp, ['AA_VI_01_PP', 'viseme_PP']],
      ['ff', targetVisemes.ff, ['AA_VI_02_FF', 'viseme_FF']],
      ['th', targetVisemes.th, ['AA_VI_03_TH', 'viseme_TH']],
      ['ss', targetVisemes.ss, ['AA_VI_07_SS', 'viseme_SS']],
      ['rr', targetVisemes.rr, ['AA_VI_09_RR', 'viseme_RR']],
    ];

    for (const [key, targetVal, morphNames] of vMap) {
      const nextVal = dampWeight(visemeCurrentRef.current[key] ?? 0, targetVal, 20, delta);
      visemeCurrentRef.current[key] = nextVal;
      setMorphAny(avatar, morphNames, nextVal);
    }
  });

  return (
    <>
      <ambientLight intensity={0.85} color="#f3efff" />
      <directionalLight
        position={[1.8, 2.7, 2.4]}
        intensity={2.1}
        color="#fff6ec"
        castShadow={!isMobile}
        shadow-mapSize-width={512}
        shadow-mapSize-height={512}
      />
      <directionalLight position={[-1.9, 1.8, 1.3]} intensity={0.95} color="#9b87f5" />
      <pointLight
        ref={rimLightRef}
        position={[0.2, 1.95, -1.35]}
        intensity={3.6}
        distance={5}
        color={RIM_COLORS[animationState]}
      />

      <group ref={groupRef} />

      {!isMobile ? (
        <ContactShadows
          position={[0, 0.01, 0]}
          opacity={0.42}
          scale={2.4}
          blur={2.2}
          far={2}
        />
      ) : null}
    </>
  );
}

export function ThreeAvatarCanvas({
  modelUrl,
  mobileModelUrl,
  animationsUrl,
  animationState,
  lipSyncSignalRef,
  onSwitchToPhoto,
  onAssetStatusChange,
}: ThreeAvatarCanvasProps) {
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
  const [canvasKey, setCanvasKey] = useState(0);
  const [contextLost, setContextLost] = useState(false);
  const [orbitTargetY, setOrbitTargetY] = useState(1.48);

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

  const resolvedModelUrl = useMemo(() => {
    if (viewportInfo.isMobile && mobileModelUrl) return mobileModelUrl;
    return modelUrl;
  }, [mobileModelUrl, modelUrl, viewportInfo.isMobile]);

  if (contextLost) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center p-5 text-center">
        <Sparkles className="h-8 w-8 text-amber-300" />
        <p className="mt-2 font-display text-sm font-semibold text-white">
          3D Graphics Context Paused
        </p>
        <p className="mt-1 max-w-xs text-xs text-zinc-400">
          Your device paused WebGL rendering. Reload the 3D avatar or switch to the Real Photo view.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setContextLost(false);
              setCanvasKey((k) => k + 1);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-zinc-200 hover:bg-white/10"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Reload 3D
          </button>
          <button
            type="button"
            onClick={onSwitchToPhoto}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-3 py-1.5 text-xs font-medium text-white"
          >
            <Camera className="h-3.5 w-3.5" />
            Real Photo
          </button>
        </div>
      </div>
    );
  }

  return (
    <AvatarWebGLErrorBoundary
      onFallback={onSwitchToPhoto}
      onRetry={() => setCanvasKey((k) => k + 1)}
    >
      <Canvas
        key={canvasKey}
        dpr={viewportInfo.isMobile ? [1, 1.25] : [1, 1.75]}
        shadows={!viewportInfo.isMobile && !viewportInfo.reducedMotion}
        camera={{
          position: [0, 1.52, viewportInfo.isMobile ? 1.82 : 1.62],
          fov: viewportInfo.isMobile ? 36 : 34,
          near: 0.1,
          far: 30,
        }}
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: viewportInfo.isMobile ? 'low-power' : 'high-performance',
        }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.08;
          const handleLost = (e: Event) => {
            e.preventDefault();
            setContextLost(true);
            onAssetStatusChange?.('fallback', 'WebGL context was lost.');
          };
          gl.domElement.addEventListener('webglcontextlost', handleLost, false);
        }}
        className="h-full w-full touch-pan-y"
      >
        <HumanAvatarActor
          modelUrl={resolvedModelUrl}
          animationsUrl={animationsUrl}
          animationState={animationState}
          lipSyncSignalRef={lipSyncSignalRef}
          reducedMotion={viewportInfo.reducedMotion}
          isMobile={viewportInfo.isMobile}
          onFocusReady={setOrbitTargetY}
          onAssetStatusChange={onAssetStatusChange}
        />
        <OrbitControls
          makeDefault
          target={[0, orbitTargetY, 0]}
          enablePan={false}
          enableDamping
          dampingFactor={0.08}
          minDistance={0.95}
          maxDistance={2.5}
          minPolarAngle={Math.PI * 0.34}
          maxPolarAngle={Math.PI * 0.56}
          minAzimuthAngle={-0.6}
          maxAzimuthAngle={0.6}
        />
      </Canvas>
    </AvatarWebGLErrorBoundary>
  );
}
