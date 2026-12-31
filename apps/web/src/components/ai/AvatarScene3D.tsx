'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export type AvatarState =
  | 'IDLE'
  | 'LISTENING'
  | 'THINKING'
  | 'SPEAKING'
  | 'SUCCESS'
  | 'ERROR'
  | 'SLEEP';

interface AvatarScene3DProps {
  state: AvatarState;
  audioLevel: number; // 0..1 live microphone or speech energy
  speechPulse: number; // 0..1 boundary/syllable mouth aperture during TTS
  ecoMode?: boolean;
  onModeDetected?: (mode: 'GLB_ARKIT' | 'PROCEDURAL_3D' | 'FALLBACK_2D') => void;
}

const STATE_COLORS: Record<AvatarState, { ring: number; rim: number; accent: number; eye: number }> = {
  IDLE: { ring: 0x8b5cf6, rim: 0xc4b5fd, accent: 0x38bdf8, eye: 0x67e8f9 },
  LISTENING: { ring: 0x38bdf8, rim: 0x7dd3fc, accent: 0xa78bfa, eye: 0x38bdf8 },
  THINKING: { ring: 0xa855f7, rim: 0x60a5fa, accent: 0xe879f9, eye: 0xc084fc },
  SPEAKING: { ring: 0x7c3aed, rim: 0x60a5fa, accent: 0x38bdf8, eye: 0x7dd3fc },
  SUCCESS: { ring: 0x34d399, rim: 0x6ee7b7, accent: 0x38bdf8, eye: 0x6ee7b7 },
  ERROR: { ring: 0xf59e0b, rim: 0xfb7185, accent: 0xc084fc, eye: 0xfbbf24 },
  SLEEP: { ring: 0x4c1d95, rim: 0x6d28d9, accent: 0x312e81, eye: 0x4c1d95 },
};

function canCreateWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl'))
    );
  } catch {
    return false;
  }
}

export function AvatarScene3D({
  state,
  audioLevel,
  speechPulse,
  ecoMode = false,
  onModeDetected,
}: AvatarScene3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<AvatarState>(state);
  const audioRef = useRef(audioLevel);
  const speechRef = useRef(speechPulse);
  const ecoRef = useRef(ecoMode);
  const pointerRef = useRef({ x: 0, y: 0 });
  const [fallback2D, setFallback2D] = useState(false);

  stateRef.current = state;
  audioRef.current = audioLevel;
  speechRef.current = speechPulse;
  ecoRef.current = ecoMode;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (!canCreateWebGL()) {
      setFallback2D(true);
      onModeDetected?.('FALLBACK_2D');
      return;
    }

    const width = container.clientWidth || 500;
    const height = container.clientHeight || 500;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 40);
    camera.position.set(0, 0.25, 4.35);

    const renderer = new THREE.WebGLRenderer({
      antialias: !ecoRef.current,
      alpha: true,
      powerPreference: 'default',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, ecoRef.current ? 1.25 : 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // ─── Purple / Violet / Electric Blue Studio Lighting ───
    const ambient = new THREE.AmbientLight(0xd8b4fe, 1.05);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xf5f3ff, 2.3);
    keyLight.position.set(2.2, 3.0, 3.8);
    scene.add(keyLight);

    const violetFill = new THREE.PointLight(0x8b5cf6, 4.5, 10);
    violetFill.position.set(-2.5, 0.8, 2.2);
    scene.add(violetFill);

    const blueRim = new THREE.PointLight(0x38bdf8, 4.0, 10);
    blueRim.position.set(2.4, 1.5, -1.8);
    scene.add(blueRim);

    const underGlow = new THREE.PointLight(0x7c3aed, 2.5, 8);
    underGlow.position.set(0, -1.8, 1.6);
    scene.add(underGlow);

    // ─── Root Groups ───
    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    // ─── Holographic Rings ───
    const ringMat1 = new THREE.MeshBasicMaterial({
      color: 0x8b5cf6,
      transparent: true,
      opacity: 0.42,
    });
    const ringMat2 = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.34,
    });
    const ringMat3 = new THREE.MeshBasicMaterial({
      color: 0xc4b5fd,
      transparent: true,
      opacity: 0.2,
    });

    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.012, 12, 100), ringMat1);
    ring1.position.y = -0.62;
    ring1.rotation.x = Math.PI * 0.46;
    worldGroup.add(ring1);

    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.72, 0.008, 10, 100), ringMat2);
    ring2.position.y = -0.45;
    ring2.rotation.set(Math.PI * 0.42, 0.25, 0);
    worldGroup.add(ring2);

    const haloRing = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.01, 10, 80), ringMat3);
    haloRing.position.set(0, 0.24, -0.75);
    worldGroup.add(haloRing);

    // ─── Ambient Holographic Particles ───
    const particleCount = ecoRef.current ? 55 : 130;
    const pPositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const r = 1.45 + Math.random() * 1.45;
      const theta = Math.random() * Math.PI * 2;
      const y = (Math.random() - 0.5) * 2.7;
      pPositions[i * 3] = Math.cos(theta) * r;
      pPositions[i * 3 + 1] = y;
      pPositions[i * 3 + 2] = Math.sin(theta) * r - 0.3;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0xc4b5fd,
      size: 0.028,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const particles = new THREE.Points(pGeo, pMat);
    worldGroup.add(particles);

    // ─── Built-in Procedural Sculpted 3D Human-Like Bust ───
    const proceduralRoot = new THREE.Group();
    worldGroup.add(proceduralRoot);

    const skinMat = new THREE.MeshPhysicalMaterial({
      color: 0xede9fe,
      emissive: 0x2e1065,
      emissiveIntensity: 0.14,
      roughness: 0.34,
      metalness: 0.12,
      clearcoat: 0.35,
      clearcoatRoughness: 0.28,
    });

    const mantleMat = new THREE.MeshPhysicalMaterial({
      color: 0x1e1338,
      emissive: 0x4c1d95,
      emissiveIntensity: 0.28,
      roughness: 0.28,
      metalness: 0.55,
      clearcoat: 0.65,
    });

    const hairMat = new THREE.MeshPhysicalMaterial({
      color: 0x241447,
      emissive: 0x3b0764,
      emissiveIntensity: 0.22,
      roughness: 0.42,
      metalness: 0.38,
    });

    const trimMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.85,
    });

    // Shoulders & torso mantle
    const torsoGroup = new THREE.Group();
    proceduralRoot.add(torsoGroup);

    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.95, 36, 24), mantleMat);
    chest.scale.set(1.08, 0.56, 0.58);
    chest.position.set(0, -1.02, -0.04);
    torsoGroup.add(chest);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.022, 12, 48), trimMat);
    collar.position.set(0, -0.56, 0.02);
    collar.rotation.x = Math.PI * 0.47;
    torsoGroup.add(collar);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.24, 0.52, 24), skinMat);
    neck.position.set(0, -0.34, -0.02);
    torsoGroup.add(neck);

    // Head Group (rotates independently for gaze & nods)
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 0.22, 0.02);
    torsoGroup.add(headGroup);

    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.56, 48, 36), skinMat);
    cranium.scale.set(0.89, 1.07, 0.94);
    headGroup.add(cranium);

    const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.38, 32, 24), skinMat);
    jaw.scale.set(0.94, 0.78, 0.84);
    jaw.position.set(0, -0.25, 0.14);
    headGroup.add(jaw);

    // Sculpted futuristic hair crown (kept well above brows/eyes)
    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.578, 36, 24, 0, Math.PI * 2, 0, Math.PI * 0.44),
      hairMat
    );
    hairCap.scale.set(0.92, 1.05, 0.96);
    hairCap.position.set(0, 0.14, -0.06);
    headGroup.add(hairCap);

    const hairSideL = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 16), hairMat);
    hairSideL.scale.set(0.48, 1.18, 0.86);
    hairSideL.position.set(-0.46, 0.08, -0.09);
    headGroup.add(hairSideL);

    const hairSideR = hairSideL.clone();
    hairSideR.position.x = 0.46;
    headGroup.add(hairSideR);

    // Luminous temple crown accent
    const templeArc = new THREE.Mesh(
      new THREE.TorusGeometry(0.525, 0.009, 10, 48, Math.PI * 0.78),
      trimMat
    );
    templeArc.position.set(0, 0.25, 0.04);
    templeArc.rotation.set(Math.PI * 0.34, 0, Math.PI * 0.11);
    headGroup.add(templeArc);

    // Subtle Ears
    const earGeo = new THREE.SphereGeometry(0.11, 16, 12);
    const earL = new THREE.Mesh(earGeo, skinMat);
    earL.scale.set(0.42, 0.95, 0.65);
    earL.position.set(-0.49, 0.0, -0.02);
    headGroup.add(earL);
    const earR = earL.clone();
    earR.position.x = 0.49;
    headGroup.add(earR);

    // Nose
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.22, 16), skinMat);
    nose.position.set(0, -0.05, 0.51);
    nose.rotation.x = Math.PI * 0.12;
    headGroup.add(nose);

    // Eyes + Irises + Blinking Eyelids
    const scleraMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.15 });
    const irisMat = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0f0722 });

    const makeEye = (side: -1 | 1) => {
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(side * 0.175, 0.075, 0.44);

      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.082, 20, 16), scleraMat);
      sclera.scale.set(1.05, 0.82, 0.52);
      eyeGroup.add(sclera);

      const irisGroup = new THREE.Group();
      const iris = new THREE.Mesh(new THREE.CircleGeometry(0.045, 24), irisMat);
      iris.position.z = 0.044;
      irisGroup.add(iris);

      const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.022, 20), pupilMat);
      pupil.position.z = 0.046;
      irisGroup.add(pupil);

      const glint = new THREE.Mesh(
        new THREE.CircleGeometry(0.01, 12),
        new THREE.MeshBasicMaterial({ color: 0xffffff })
      );
      glint.position.set(0.013, 0.015, 0.048);
      irisGroup.add(glint);

      eyeGroup.add(irisGroup);

      const lid = new THREE.Mesh(
        new THREE.SphereGeometry(0.087, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
        skinMat
      );
      lid.scale.set(1.08, 0.86, 0.56);
      lid.rotation.x = -Math.PI * 0.45; // open position
      eyeGroup.add(lid);

      headGroup.add(eyeGroup);
      return { eyeGroup, irisGroup, lid };
    };

    const eyeL = makeEye(-1);
    const eyeR = makeEye(1);

    // Expressive Eyebrows
    const browGeo = new THREE.BoxGeometry(0.16, 0.022, 0.02);
    const browMat = new THREE.MeshBasicMaterial({ color: 0x2e1065 });
    const browL = new THREE.Mesh(browGeo, browMat);
    browL.position.set(-0.175, 0.215, 0.465);
    browL.rotation.z = 0.08;
    headGroup.add(browL);

    const browR = new THREE.Mesh(browGeo, browMat);
    browR.position.set(0.175, 0.215, 0.465);
    browR.rotation.z = -0.08;
    headGroup.add(browR);

    // Articulated Mouth / Lip-Sync Core
    const mouthGroup = new THREE.Group();
    mouthGroup.position.set(0, -0.195, 0.472);
    headGroup.add(mouthGroup);

    const lipMat = new THREE.MeshStandardMaterial({
      color: 0x5b21b6,
      emissive: 0x6d28d9,
      emissiveIntensity: 0.5,
      roughness: 0.28,
    });
    const upperLip = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.015, 10, 24, Math.PI), lipMat);
    upperLip.rotation.z = 0;
    upperLip.scale.set(1.15, 0.52, 0.6);
    mouthGroup.add(upperLip);

    const lowerLip = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.015, 10, 24, Math.PI), lipMat);
    lowerLip.rotation.z = Math.PI;
    lowerLip.scale.set(1.15, 0.52, 0.6);
    mouthGroup.add(lowerLip);

    const mouthGlowMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.0,
    });
    const mouthInner = new THREE.Mesh(new THREE.CircleGeometry(0.068, 24), mouthGlowMat);
    mouthInner.position.z = -0.005;
    mouthInner.scale.set(1.2, 0.12, 1);
    mouthGroup.add(mouthInner);

    // ─── Optional External ARKit/Oculus GLB Detection (TalkingHead-compatible!) ───
    let glbModel: THREE.Object3D | null = null;
    const morphMeshes: Array<{ mesh: THREE.Mesh; dict: Record<string, number> }> = [];
    let activeMode: 'GLB_ARKIT' | 'PROCEDURAL_3D' = 'PROCEDURAL_3D';

    fetch('/models/bangya-avatar.glb', { method: 'HEAD' })
      .then((res) => {
        if (!res.ok) {
          onModeDetected?.('PROCEDURAL_3D');
          return;
        }
        const loader = new GLTFLoader();
        loader.load(
          '/models/bangya-avatar.glb',
          (gltf) => {
            glbModel = gltf.scene;
            glbModel.position.set(0, -1.42, 0);
            glbModel.scale.setScalar(1.0);
            glbModel.traverse((obj) => {
              if ((obj as THREE.Mesh).isMesh) {
                const m = obj as THREE.Mesh;
                if (m.morphTargetDictionary && m.morphTargetInfluences) {
                  morphMeshes.push({ mesh: m, dict: m.morphTargetDictionary });
                }
              }
            });
            proceduralRoot.visible = false;
            worldGroup.add(glbModel);
            activeMode = 'GLB_ARKIT';
            onModeDetected?.('GLB_ARKIT');
          },
          undefined,
          () => {
            onModeDetected?.('PROCEDURAL_3D');
          }
        );
      })
      .catch(() => {
        onModeDetected?.('PROCEDURAL_3D');
      });

    // Pointer tracking
    const handlePointerMove = (e: PointerEvent) => {
      pointerRef.current.x = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
      pointerRef.current.y = (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 500;
      const h = container.clientHeight || 500;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    // ─── Animation Loop (All 7 States) ───
    let rafId = 0;
    const clock = new THREE.Clock();
    const targetRingColor = new THREE.Color();
    const targetRimColor = new THREE.Color();
    const targetEyeColor = new THREE.Color();
    let blinkTimer = 2.6;
    let blinkAmount = 0;
    let lastFrameMs = 0;

    const animate = (nowMs: number) => {
      rafId = requestAnimationFrame(animate);
      const st = stateRef.current;
      const minInterval = ecoRef.current || st === 'SLEEP' ? 66 : 16; // ~15fps in eco/sleep
      if (nowMs - lastFrameMs < minInterval) return;
      lastFrameMs = nowMs;

      const t = clock.getElapsedTime();
      const dt = 0.016;
      const palette = STATE_COLORS[st];
      const energy = audioRef.current;
      const speakOpen = speechRef.current;

      // Smooth palette interpolation
      targetRingColor.setHex(palette.ring);
      targetRimColor.setHex(palette.rim);
      targetEyeColor.setHex(palette.eye);
      ringMat1.color.lerp(targetRingColor, 0.08);
      ringMat2.color.lerp(targetRimColor, 0.08);
      irisMat.color.lerp(targetEyeColor, 0.08);
      trimMat.color.lerp(targetEyeColor, 0.08);
      blueRim.color.lerp(targetRimColor, 0.08);
      violetFill.color.lerp(targetRingColor, 0.08);

      // Blinking scheduler
      if (st === 'SLEEP') {
        blinkAmount = THREE.MathUtils.lerp(blinkAmount, 1, 0.08);
      } else {
        blinkTimer -= dt;
        if (blinkTimer <= 0) {
          blinkTimer = 2.4 + Math.random() * 3.6;
          blinkAmount = 1;
        } else {
          blinkAmount = THREE.MathUtils.lerp(blinkAmount, 0, 0.24);
        }
      }

      // Rings & Particles
      const ringSpeed = st === 'THINKING' ? 1.8 : st === 'SPEAKING' ? 1.1 : st === 'SLEEP' ? 0.15 : 0.45;
      if (!prefersReduced) {
        ring1.rotation.z += 0.004 * ringSpeed;
        ring2.rotation.z -= 0.006 * ringSpeed;
        ring2.rotation.x = Math.PI * 0.35 + Math.sin(t * 0.6) * (st === 'THINKING' ? 0.22 : 0.06);
        particles.rotation.y += 0.0014 * ringSpeed;
      }

      const ringScale = 1 + (st === 'LISTENING' ? energy * 0.16 : st === 'SPEAKING' ? speakOpen * 0.09 : Math.sin(t * 1.4) * 0.015);
      ring1.scale.setScalar(ringScale);
      haloRing.scale.setScalar(1 + (st === 'SUCCESS' ? Math.sin(t * 5) * 0.05 : energy * 0.08));

      // Breathing & Posture
      const breathSpeed = st === 'SLEEP' ? 0.85 : st === 'LISTENING' ? 1.8 : 1.35;
      const breathAmp = prefersReduced ? 0.005 : st === 'SLEEP' ? 0.025 : 0.032;
      torsoGroup.position.y = Math.sin(t * breathSpeed) * breathAmp;

      // Head kinematics per state
      let desiredRotX = pointerRef.current.y * 0.08;
      let desiredRotY = pointerRef.current.x * 0.18;
      let desiredRotZ = 0;

      if (st === 'LISTENING') {
        desiredRotX += -0.05;
        desiredRotZ = Math.sin(t * 1.4) * 0.04;
      } else if (st === 'THINKING') {
        desiredRotX = -0.14;
        desiredRotY = Math.sin(t * 0.8) * 0.22;
        desiredRotZ = 0.06;
      } else if (st === 'SPEAKING') {
        desiredRotX = Math.sin(t * 4.2) * 0.055 * (0.4 + speakOpen);
        desiredRotY = pointerRef.current.x * 0.1 + Math.sin(t * 1.7) * 0.05;
      } else if (st === 'SUCCESS') {
        desiredRotX = Math.sin(t * 5.0) * 0.08;
      } else if (st === 'ERROR') {
        desiredRotY = Math.sin(t * 6.5) * 0.11;
      } else if (st === 'SLEEP') {
        desiredRotX = 0.18;
        desiredRotY = 0;
      }

      headGroup.rotation.x = THREE.MathUtils.lerp(headGroup.rotation.x, desiredRotX, 0.08);
      headGroup.rotation.y = THREE.MathUtils.lerp(headGroup.rotation.y, desiredRotY, 0.08);
      headGroup.rotation.z = THREE.MathUtils.lerp(headGroup.rotation.z, desiredRotZ, 0.08);

      // Eyelids & Eye Gaze
      const lidClosedAngle = 0.08;
      const lidOpenAngle = -Math.PI * 0.45;
      const currentLidAngle = THREE.MathUtils.lerp(lidOpenAngle, lidClosedAngle, blinkAmount);
      eyeL.lid.rotation.x = currentLidAngle;
      eyeR.lid.rotation.x = currentLidAngle;

      const gazeX = st === 'THINKING' ? 0.014 : pointerRef.current.x * 0.015;
      const gazeY = st === 'THINKING' ? 0.012 : -pointerRef.current.y * 0.01;
      eyeL.irisGroup.position.set(gazeX, gazeY, 0);
      eyeR.irisGroup.position.set(gazeX, gazeY, 0);

      // Brows & Expressions
      let browTargetY = 0.215;
      let browTilt = 0.06;
      if (st === 'THINKING') { browTargetY = 0.24; browTilt = 0.14; }
      else if (st === 'LISTENING') { browTargetY = 0.232; browTilt = 0.04; }
      else if (st === 'SUCCESS') { browTargetY = 0.238; browTilt = -0.04; }
      else if (st === 'ERROR') { browTargetY = 0.195; browTilt = -0.18; }
      browL.position.y = THREE.MathUtils.lerp(browL.position.y, browTargetY, 0.12);
      browR.position.y = THREE.MathUtils.lerp(browR.position.y, browTargetY, 0.12);
      browL.rotation.z = THREE.MathUtils.lerp(browL.rotation.z, browTilt, 0.12);
      browR.rotation.z = THREE.MathUtils.lerp(browR.rotation.z, -browTilt, 0.12);

      // Lip-Sync Aperture (procedural mouth OR ARKit GLB morph targets)
      const jawAperture =
        st === 'SPEAKING'
          ? Math.min(1, Math.max(0.08, speakOpen))
          : st === 'SUCCESS'
            ? 0.22
            : 0;
      const smileAmount = st === 'SUCCESS' ? 0.9 : st === 'SPEAKING' ? 0.35 : st === 'ERROR' ? -0.35 : 0.12;

      upperLip.position.y = THREE.MathUtils.lerp(upperLip.position.y, jawAperture * 0.025, 0.35);
      lowerLip.position.y = THREE.MathUtils.lerp(lowerLip.position.y, -jawAperture * 0.055, 0.35);
      mouthInner.scale.y = THREE.MathUtils.lerp(mouthInner.scale.y, 0.12 + jawAperture * 0.95, 0.35);
      mouthGlowMat.opacity = THREE.MathUtils.lerp(mouthGlowMat.opacity, st === 'SPEAKING' ? 0.72 * jawAperture : 0, 0.25);
      mouthGroup.scale.x = THREE.MathUtils.lerp(mouthGroup.scale.x, 1 + smileAmount * 0.16, 0.1);

      if (activeMode === 'GLB_ARKIT' && glbModel) {
        glbModel.rotation.y = THREE.MathUtils.lerp(glbModel.rotation.y, desiredRotY * 0.65, 0.08);
        for (const { mesh, dict } of morphMeshes) {
          const inf = mesh.morphTargetInfluences!;
          if (dict.eyeBlinkLeft !== undefined) inf[dict.eyeBlinkLeft] = blinkAmount;
          if (dict.eyeBlinkRight !== undefined) inf[dict.eyeBlinkRight] = blinkAmount;
          if (dict.jawOpen !== undefined) inf[dict.jawOpen] = jawAperture;
          if (dict.mouthSmileLeft !== undefined) inf[dict.mouthSmileLeft] = Math.max(0, smileAmount);
          if (dict.mouthSmileRight !== undefined) inf[dict.mouthSmileRight] = Math.max(0, smileAmount);
          if (dict.browInnerUp !== undefined) inf[dict.browInnerUp] = st === 'THINKING' ? 0.55 : 0;
        }
      }

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('resize', handleResize);
      renderer.dispose();
    };
  }, [onModeDetected]);

  if (fallback2D) {
    return (
      <div className="flex h-full w-full items-center justify-center">
        <div
          className={`relative flex h-56 w-56 items-center justify-center rounded-full border border-violet-400/50 bg-gradient-to-br from-violet-700/40 via-purple-900/60 to-sky-500/20 shadow-[0_0_90px_rgba(139,92,246,0.45)] transition-transform duration-300 ${
            state === 'SPEAKING' || state === 'LISTENING' ? 'scale-105' : 'scale-100'
          }`}
        >
          <span className="font-display text-lg font-semibold text-violet-100">BANGYA AI</span>
        </div>
      </div>
    );
  }

  return <div ref={containerRef} className="h-full w-full cursor-grab active:cursor-grabbing" />;
}
