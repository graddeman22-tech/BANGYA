'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RotateCcw, ZoomIn, ZoomOut, Flame } from 'lucide-react';

interface FoodViewer3DProps {
  title?: string;
  subtitle?: string;
  accent?: 'thali' | 'biryani' | 'south';
  heightClass?: string;
}

export function FoodViewer3D({
  title = 'Ghar Jaisa Thali — 360° Preview',
  subtitle = 'Drag to rotate · Scroll or buttons to zoom',
  accent = 'thali',
  heightClass = 'h-[320px]',
}: FoodViewer3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [webglError, setWebglError] = useState(false);
  const [steamOn, setSteamOn] = useState(true);
  const controlsRef = useRef<{
    zoomIn: () => void;
    zoomOut: () => void;
    reset: () => void;
  } | null>(null);
  const steamFlagRef = useRef(true);

  useEffect(() => {
    steamFlagRef.current = steamOn;
  }, [steamOn]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setWebglError(true);
      return;
    }

    const width = el.clientWidth || 420;
    const height = el.clientHeight || 320;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    el.innerHTML = '';
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    let camDist = 5.4;
    let rotY = 0.4;
    let rotX = 0.55;
    let targetRotY = rotY;
    let targetRotX = rotX;
    let autoSpin = true;

    const updateCam = () => {
      const clampedX = Math.max(0.22, Math.min(1.28, rotX));
      camera.position.set(
        camDist * Math.sin(rotY) * Math.cos(clampedX),
        camDist * Math.sin(clampedX),
        camDist * Math.cos(rotY) * Math.cos(clampedX)
      );
      camera.lookAt(0, 0.15, 0);
    };
    updateCam();

    // Warm studio lighting
    scene.add(new THREE.AmbientLight(0xfff5e4, 0.85));
    const key = new THREE.DirectionalLight(0xfff0d4, 1.5);
    key.position.set(4, 7, 5);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xf6b26b, 0.7);
    fill.position.set(-5, 3, -4);
    scene.add(fill);
    const rim = new THREE.PointLight(0xffffff, 0.65, 16);
    rim.position.set(0, 3.2, -3.5);
    scene.add(rim);

    // Table disc
    const matTable = new THREE.MeshStandardMaterial({ color: 0xe6dac7, roughness: 0.9, metalness: 0.02 });
    const table = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.3, 0.14, 48), matTable);
    table.position.y = -0.22;
    scene.add(table);

    const dishGroup = new THREE.Group();
    scene.add(dishGroup);

    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a44d, roughness: 0.28, metalness: 0.78 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0xc9cdd4, roughness: 0.25, metalness: 0.85 });
    const plateMat = accent === 'south'
      ? new THREE.MeshStandardMaterial({ color: 0x3f7d4c, roughness: 0.52, metalness: 0.05 })
      : steelMat;

    // Main thali base
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 1.9, 0.12, 48), plateMat);
    plate.position.y = -0.04;
    dishGroup.add(plate);

    // Raised rim
    const rimMesh = new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.075, 16, 64), accent === 'south' ? brassMat : steelMat);
    rimMesh.rotation.x = Math.PI / 2;
    rimMesh.position.y = 0.07;
    dishGroup.add(rimMesh);

    const addBowl = (x: number, z: number, color: number, radius = 0.48) => {
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.72, 0.34, 28), brassMat);
      bowl.position.set(x, 0.18, z);
      dishGroup.add(bowl);
      const fillMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 0.9, radius * 0.88, 0.06, 24),
        new THREE.MeshStandardMaterial({ color, roughness: 0.45 })
      );
      fillMesh.position.set(x, 0.32, z);
      dishGroup.add(fillMesh);
    };

    if (accent === 'biryani') {
      // Handi centerpiece
      const handi = new THREE.Mesh(new THREE.SphereGeometry(0.95, 32, 20, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.58), new THREE.MeshStandardMaterial({ color: 0xb4532a, roughness: 0.72 }));
      handi.position.set(0, 0.65, 0);
      dishGroup.add(handi);
      const mound = new THREE.Mesh(new THREE.SphereGeometry(0.84, 28, 16), new THREE.MeshStandardMaterial({ color: 0xf4c96b, roughness: 0.78 }));
      mound.scale.set(1, 0.45, 1);
      mound.position.set(0, 0.56, 0);
      dishGroup.add(mound);
      // Saffron & mint specks
      const mintMat = new THREE.MeshStandardMaterial({ color: 0x2f6f3e, roughness: 0.7 });
      for (let i = 0; i < 8; i += 1) {
        const ang = (i / 8) * Math.PI * 2;
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), mintMat);
        leaf.scale.set(1.4, 0.35, 0.8);
        leaf.position.set(Math.cos(ang) * 0.35, 0.9, Math.sin(ang) * 0.35);
        dishGroup.add(leaf);
      }
      addBowl(-1.15, -0.5, 0xfff8ec, 0.4); // Raita
      addBowl(1.12, -0.55, 0x8b3a1f, 0.4); // Salan
    } else if (accent === 'south') {
      // Rice mound + sambar + chutneys + papad
      const rice = new THREE.Mesh(new THREE.SphereGeometry(0.68, 28, 18), new THREE.MeshStandardMaterial({ color: 0xfbf7ee, roughness: 0.82 }));
      rice.scale.set(1, 0.46, 1);
      rice.position.set(-0.35, 0.14, 0.25);
      dishGroup.add(rice);
      addBowl(0.85, -0.55, 0xc2541a, 0.45); // Sambar
      addBowl(-0.05, -0.95, 0xf2efe6, 0.35); // Coconut chutney
      addBowl(-0.95, -0.65, 0x4d7c3f, 0.35); // Mint chutney
      const dosa = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, 1.35, 24), new THREE.MeshStandardMaterial({ color: 0xc88435, roughness: 0.6 }));
      dosa.rotation.z = Math.PI / 2.2;
      dosa.position.set(0.65, 0.3, 0.6);
      dishGroup.add(dosa);
    } else {
      // North Indian Ghar Jaisa Thali: Rice, Dal, Paneer/Sabzi, Raita, 3 Phulkas
      addBowl(-0.95, -0.65, 0xc97b1e, 0.46); // Dal Tadka
      addBowl(0.0, -1.05, 0xb84a27, 0.46); // Rajma / Paneer
      addBowl(0.95, -0.65, 0xfaf5eb, 0.42); // Raita
      const rice = new THREE.Mesh(new THREE.SphereGeometry(0.62, 24, 16), new THREE.MeshStandardMaterial({ color: 0xfcf9f2, roughness: 0.86 }));
      rice.scale.set(1, 0.45, 1);
      rice.position.set(-0.55, 0.16, 0.55);
      dishGroup.add(rice);
      const rotiMat = new THREE.MeshStandardMaterial({ color: 0xd9a86c, roughness: 0.82 });
      for (let i = 0; i < 3; i += 1) {
        const roti = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.045, 28), rotiMat);
        roti.position.set(0.75 + i * 0.04, 0.08 + i * 0.055, 0.45 - i * 0.03);
        roti.rotation.z = -0.05 + i * 0.03;
        dishGroup.add(roti);
      }
      // Small sweet gulab jamun
      const sweetBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.24, 20), brassMat);
      sweetBowl.position.set(0.15, 0.14, 1.15);
      dishGroup.add(sweetBowl);
      const gj = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 16), new THREE.MeshStandardMaterial({ color: 0x5c2b12, roughness: 0.35 }));
      gj.position.set(0.15, 0.26, 1.15);
      dishGroup.add(gj);
    }

    // Procedural rising steam particles
    const steamCount = 48;
    const steamGeo = new THREE.BufferGeometry();
    const steamPos = new Float32Array(steamCount * 3);
    const steamSpeed = new Float32Array(steamCount);
    for (let i = 0; i < steamCount; i += 1) {
      const ang = Math.random() * Math.PI * 2;
      const r = Math.random() * 1.15;
      steamPos[i * 3] = Math.cos(ang) * r;
      steamPos[i * 3 + 1] = 0.35 + Math.random() * 1.65;
      steamPos[i * 3 + 2] = Math.sin(ang) * r;
      steamSpeed[i] = 0.004 + Math.random() * 0.007;
    }
    steamGeo.setAttribute('position', new THREE.BufferAttribute(steamPos, 3));
    const steamMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.24,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
    const steamPoints = new THREE.Points(steamGeo, steamMat);
    scene.add(steamPoints);

    // Pointer drag & wheel zoom
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    const dom = renderer.domElement;
    dom.style.cursor = 'grab';
    dom.style.touchAction = 'none';

    const onDown = (e: PointerEvent) => {
      dragging = true;
      autoSpin = false;
      lastX = e.clientX;
      lastY = e.clientY;
      dom.style.cursor = 'grabbing';
      dom.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      targetRotY -= (e.clientX - lastX) * 0.008;
      targetRotX += (e.clientY - lastY) * 0.006;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onUp = () => {
      dragging = false;
      dom.style.cursor = 'grab';
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      camDist = Math.max(3.0, Math.min(8.5, camDist + e.deltaY * 0.003));
    };

    dom.addEventListener('pointerdown', onDown);
    dom.addEventListener('pointermove', onMove);
    dom.addEventListener('pointerup', onUp);
    dom.addEventListener('pointercancel', onUp);
    dom.addEventListener('wheel', onWheel, { passive: false });

    controlsRef.current = {
      zoomIn: () => { camDist = Math.max(3.0, camDist - 0.7); },
      zoomOut: () => { camDist = Math.min(8.5, camDist + 0.7); },
      reset: () => {
        targetRotY = 0.4;
        targetRotX = 0.55;
        camDist = 5.4;
        autoSpin = true;
      },
    };

    const onResize = () => {
      const w = el.clientWidth || 420;
      const h = el.clientHeight || 320;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (autoSpin) targetRotY += 0.003;
      rotY += (targetRotY - rotY) * 0.08;
      rotX += (targetRotX - rotX) * 0.08;
      updateCam();

      steamPoints.visible = steamFlagRef.current;
      if (steamFlagRef.current) {
        const attr = steamGeo.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < steamCount; i += 1) {
          let y = attr.getY(i) + steamSpeed[i];
          const x = attr.getX(i) + Math.sin(y * 3 + i) * 0.0018;
          if (y > 2.2) {
            y = 0.35;
          }
          attr.setY(i, y);
          attr.setX(i, x);
        }
        attr.needsUpdate = true;
      }

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      dom.removeEventListener('pointerdown', onDown);
      dom.removeEventListener('pointermove', onMove);
      dom.removeEventListener('pointerup', onUp);
      dom.removeEventListener('pointercancel', onUp);
      dom.removeEventListener('wheel', onWheel);
      renderer.dispose();
    };
  }, [accent]);

  if (webglError) {
    return (
      <div className={`flex flex-col items-center justify-center rounded-2xl border border-line bg-sand p-6 text-center ${heightClass}`}>
        <p className="text-sm font-semibold text-ink">WebGL 3D preview unavailable on this device</p>
        <p className="mt-1 text-xs text-ink-muted">Standard food photos remain fully available.</p>
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-2xl border border-line bg-gradient-to-b from-[#fbf6ec] via-[#f2e8d7] to-[#e6d7be] shadow-warm">
      <div ref={containerRef} className={`w-full ${heightClass}`} aria-label={title} />
      <div className="pointer-events-none absolute left-4 top-4">
        <p className="font-display text-sm font-bold text-ink">{title}</p>
        <p className="text-[11px] text-ink-muted">{subtitle}</p>
      </div>
      <div className="absolute bottom-3 right-3 flex items-center gap-1.5 rounded-xl border border-line/80 bg-surface/90 p-1 backdrop-blur">
        <button
          type="button"
          onClick={() => setSteamOn((v) => !v)}
          title="Toggle steam animation"
          className={`rounded-lg p-1.5 text-xs transition-colors ${steamOn ? 'bg-brand-600 text-white' : 'text-ink-muted hover:bg-sand'}`}
        >
          <Flame className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => controlsRef.current?.zoomIn()}
          title="Zoom in"
          className="rounded-lg p-1.5 text-ink-muted hover:bg-sand"
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => controlsRef.current?.zoomOut()}
          title="Zoom out"
          className="rounded-lg p-1.5 text-ink-muted hover:bg-sand"
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => controlsRef.current?.reset()}
          title="Reset view"
          className="rounded-lg p-1.5 text-ink-muted hover:bg-sand"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
