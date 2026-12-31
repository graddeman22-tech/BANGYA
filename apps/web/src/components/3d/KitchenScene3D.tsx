'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RotateCcw } from 'lucide-react';

type CameraPreset = 'overview' | 'stove' | 'counter' | 'pickup';

const PRESETS: Record<CameraPreset, { label: string; angle: number; pitch: number; dist: number; look: [number, number, number]; desc: string }> = {
  overview: {
    label: 'Full Kitchen',
    angle: 0.72,
    pitch: 0.42,
    dist: 10.5,
    look: [0, 1.0, 0],
    desc: 'Warm home kitchen layout designed around clean prep, stove, and self-pickup handover zones.',
  },
  stove: {
    label: 'Live Cooking',
    angle: -0.35,
    pitch: 0.34,
    dist: 5.2,
    look: [-1.4, 1.25, -1.6],
    desc: 'Stainless pressure-cooking & simmering station with fresh dal/sabzi steam animation.',
  },
  counter: {
    label: 'Hygiene & Spices',
    angle: 0.32,
    pitch: 0.36,
    dist: 5.6,
    look: [1.4, 1.35, -1.6],
    desc: 'Labelled dry spice shelf, sanitised cutting board, and FSSAI-compliant prep counter.',
  },
  pickup: {
    label: 'OTP Pickup Shelf',
    angle: 1.15,
    pitch: 0.32,
    dist: 5.5,
    look: [1.8, 1.1, 1.2],
    desc: 'Dedicated stainless handover shelf where customers verify their single-use 6-digit OTP.',
  },
};

export function KitchenScene3D() {
  const mountRef = useRef<HTMLDivElement>(null);
  const [preset, setPreset] = useState<CameraPreset>('overview');
  const [webglError, setWebglError] = useState(false);
  const targetRef = useRef(PRESETS.overview);

  useEffect(() => {
    targetRef.current = PRESETS[preset];
  }, [preset]);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      setWebglError(true);
      return;
    }

    const w = el.clientWidth || 720;
    const h = el.clientHeight || 420;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.setClearColor(0xf4ece0);
    el.innerHTML = '';
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xf4ece0, 14, 28);
    const camera = new THREE.PerspectiveCamera(44, w / h, 0.1, 60);

    // Lighting
    scene.add(new THREE.AmbientLight(0xfff5e6, 0.9));
    const sun = new THREE.DirectionalLight(0xffeed6, 1.25);
    sun.position.set(6, 10, 6);
    scene.add(sun);
    const warmPendant = new THREE.PointLight(0xffd089, 1.4, 14);
    warmPendant.position.set(0, 3.8, -0.5);
    scene.add(warmPendant);

    // Floor tiles
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 16),
      new THREE.MeshStandardMaterial({ color: 0xe5d8c5, roughness: 0.85 })
    );
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    // Back & left warm plaster walls
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xfbf7f0, roughness: 0.95 });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(9, 4.4, 0.2), wallMat);
    backWall.position.set(0, 2.2, -2.8);
    scene.add(backWall);

    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4.4, 7), wallMat);
    leftWall.position.set(-4.4, 2.2, 0.6);
    scene.add(leftWall);

    // Tile backsplash
    const tileMat = new THREE.MeshStandardMaterial({ color: 0xd6e2d4, roughness: 0.55 });
    const backsplash = new THREE.Mesh(new THREE.BoxGeometry(8.2, 1.3, 0.08), tileMat);
    backsplash.position.set(0, 1.75, -2.66);
    scene.add(backsplash);

    // Main counter cabinets
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x9b6b43, roughness: 0.72 });
    const graniteMat = new THREE.MeshStandardMaterial({ color: 0x3b3532, roughness: 0.35, metalness: 0.15 });
    const baseCab = new THREE.Mesh(new THREE.BoxGeometry(7.6, 1.05, 1.5), woodMat);
    baseCab.position.set(0, 0.525, -1.9);
    scene.add(baseCab);
    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.1, 1.65), graniteMat);
    counterTop.position.set(0, 1.1, -1.9);
    scene.add(counterTop);

    // Gas stove + steel cooking pot
    const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd0d8, roughness: 0.25, metalness: 0.85 });
    const stove = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.14, 1.05), steelMat);
    stove.position.set(-1.4, 1.22, -1.8);
    scene.add(stove);

    const flame1 = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.03, 10, 24), new THREE.MeshBasicMaterial({ color: 0x3b82f6 }));
    flame1.rotation.x = Math.PI / 2;
    flame1.position.set(-1.75, 1.31, -1.8);
    scene.add(flame1);

    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.36, 0.45, 28), steelMat);
    pot.position.set(-1.75, 1.54, -1.8);
    scene.add(pot);

    const kadhai = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.25, 0.26, 28), new THREE.MeshStandardMaterial({ color: 0x52525b, roughness: 0.4, metalness: 0.7 }));
    kadhai.position.set(-0.98, 1.43, -1.8);
    scene.add(kadhai);

    // Steam particles above pot & kadhai
    const sCount = 34;
    const sGeo = new THREE.BufferGeometry();
    const sPos = new Float32Array(sCount * 3);
    for (let i = 0; i < sCount; i += 1) {
      sPos[i * 3] = -1.75 + (Math.random() - 0.5) * 0.45;
      sPos[i * 3 + 1] = 1.85 + Math.random() * 1.4;
      sPos[i * 3 + 2] = -1.8 + (Math.random() - 0.5) * 0.35;
    }
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    const steam = new THREE.Points(
      sGeo,
      new THREE.PointsMaterial({ color: 0xffffff, size: 0.22, transparent: true, opacity: 0.42, depthWrite: false })
    );
    scene.add(steam);

    // Upper spice shelf + colorful jars
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.08, 0.55), woodMat);
    shelf.position.set(1.5, 2.55, -2.42);
    scene.add(shelf);
    const jarColors = [0xd97706, 0xb91c1c, 0xca8a04, 0x4d7c0f, 0x7c2d12, 0xfbbf24];
    jarColors.forEach((col, i) => {
      const jar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.11, 0.28, 16),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.45 })
      );
      jar.position.set(0.25 + i * 0.48, 2.73, -2.4);
      scene.add(jar);
    });

    // Prep board + fresh veggies
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 0.72), new THREE.MeshStandardMaterial({ color: 0xd4a373, roughness: 0.85 }));
    board.position.set(1.3, 1.18, -1.78);
    scene.add(board);
    const tomato = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 14), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35 }));
    tomato.position.set(1.12, 1.3, -1.72);
    scene.add(tomato);
    const herb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 12), new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.7 }));
    herb.position.set(1.52, 1.29, -1.8);
    scene.add(herb);

    // Self-pickup handover island / counter
    const island = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.0, 1.15), woodMat);
    island.position.set(1.8, 0.5, 1.25);
    scene.add(island);
    const islandTop = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.09, 1.3), graniteMat);
    islandTop.position.set(1.8, 1.05, 1.25);
    scene.add(islandTop);

    // Tiffin boxes waiting for OTP pickup
    const tiffinMat = new THREE.MeshStandardMaterial({ color: 0xd4a44d, roughness: 0.3, metalness: 0.72 });
    for (let i = 0; i < 3; i += 1) {
      const tiffin = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.42, 20), tiffinMat);
      tiffin.position.set(1.25 + i * 0.55, 1.3, 1.25);
      scene.add(tiffin);
    }

    // Pendant lamp
    const shade = new THREE.Mesh(
      new THREE.ConeGeometry(0.45, 0.38, 24, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xc45a28, side: THREE.DoubleSide, roughness: 0.5 })
    );
    shade.position.set(0, 3.85, -0.5);
    scene.add(shade);

    let angle = PRESETS.overview.angle;
    let pitch = PRESETS.overview.pitch;
    let dist = PRESETS.overview.dist;
    const look = new THREE.Vector3(...PRESETS.overview.look);
    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    const dom = renderer.domElement;
    dom.style.cursor = 'grab';
    dom.style.touchAction = 'none';
    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      dom.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      angle -= (e.clientX - lastX) * 0.008;
      pitch = Math.max(0.14, Math.min(1.15, pitch + (e.clientY - lastY) * 0.006));
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onUp = () => { dragging = false; };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      dist = Math.max(4.0, Math.min(14.5, dist + e.deltaY * 0.004));
    };

    dom.addEventListener('pointerdown', onDown);
    dom.addEventListener('pointermove', onMove);
    dom.addEventListener('pointerup', onUp);
    dom.addEventListener('pointercancel', onUp);
    dom.addEventListener('wheel', onWheel, { passive: false });

    const onResize = () => {
      const nw = el.clientWidth || 720;
      const nh = el.clientHeight || 420;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (!dragging) {
        const t = targetRef.current;
        angle += (t.angle - angle) * 0.05;
        pitch += (t.pitch - pitch) * 0.05;
        dist += (t.dist - dist) * 0.05;
        look.lerp(new THREE.Vector3(...t.look), 0.06);
      }
      camera.position.set(
        look.x + dist * Math.sin(angle) * Math.cos(pitch),
        look.y + dist * Math.sin(pitch),
        look.z + dist * Math.cos(angle) * Math.cos(pitch)
      );
      camera.lookAt(look);

      const attr = sGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < sCount; i += 1) {
        let y = attr.getY(i) + 0.006;
        if (y > 3.2) y = 1.85;
        attr.setY(i, y);
      }
      attr.needsUpdate = true;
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
  }, []);

  if (webglError) {
    return (
      <div className="flex h-[420px] items-center justify-center rounded-3xl border border-line bg-sand p-6 text-center text-sm text-ink-muted">
        WebGL 3D walkthrough unavailable on this browser.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-3xl border border-line bg-surface shadow-warm">
      <div className="relative">
        <div ref={mountRef} className="h-[420px] w-full" aria-label="Interactive 3D Home Kitchen Walkthrough" />
        <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-surface/92 px-3 py-2 backdrop-blur">
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(PRESETS) as CameraPreset[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setPreset(key)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                  preset === key ? 'bg-brand-600 text-white' : 'bg-canvas text-ink-muted hover:bg-sand hover:text-ink'
                }`}
              >
                {PRESETS[key].label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setPreset('overview')}
            className="inline-flex items-center gap-1 rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink shadow-sm hover:bg-sand"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
        </div>
      </div>
      <div className="border-t border-line bg-canvas px-5 py-3 text-xs text-ink-muted">
        <strong className="text-ink">{PRESETS[preset].label}:</strong> {PRESETS[preset].desc}
      </div>
    </div>
  );
}
