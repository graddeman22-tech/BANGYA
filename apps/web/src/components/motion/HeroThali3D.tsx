'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Sparkles, Rotate3d } from 'lucide-react';

gsap.registerPlugin(ScrollTrigger);

/**
 * Fizzi-inspired interactive 3D hero showcase: a hovering brass-rimmed Indian home thali
 * with realistic warm PBR studio lighting, rising procedural steam, floating saffron-gold
 * ambient motes, drag-to-spin 360° interaction, and GSAP ScrollTrigger scroll-linked rotation.
 *
 * Tuned for 8 GB RAM / Intel integrated graphics:
 * - DPR capped at 1.5
 * - Compact geometry (no heavy textures/GLTF downloads)
 * - Auto-pauses rendering when scrolled offscreen via IntersectionObserver
 * - Falls back seamlessly to /images/hero-thali.jpg if WebGL fails
 */
export function HeroThali3D() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    const wrap = wrapRef.current;
    const el = canvasHostRef.current;
    if (!wrap || !el) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'default',
      });
    } catch {
      setFallback(true);
      return;
    }

    const width = el.clientWidth || 520;
    const height = el.clientHeight || 420;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    el.innerHTML = '';
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 80);
    camera.position.set(0, 3.35, 5.15);
    camera.lookAt(0, 0.08, 0);

    // Warm studio lighting inspired by editorial food photography
    scene.add(new THREE.AmbientLight(0xfff5e6, 0.92));
    const key = new THREE.DirectionalLight(0xfff2dc, 1.85);
    key.position.set(4.5, 7.5, 5);
    scene.add(key);

    const warmRim = new THREE.DirectionalLight(0xf97316, 0.72);
    warmRim.position.set(-5, 3, -3.5);
    scene.add(warmRim);

    const mintBounce = new THREE.PointLight(0x86efac, 0.42, 16);
    mintBounce.position.set(3.5, 1.2, -3.5);
    scene.add(mintBounce);

    const heroGroup = new THREE.Group();
    heroGroup.rotation.x = 0.08;
    scene.add(heroGroup);

    // Subtle floating pedestal shadow ring
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x78350f,
      transparent: true,
      opacity: 0.11,
      depthWrite: false,
    });
    const shadowDisc = new THREE.Mesh(new THREE.CircleGeometry(2.05, 48), shadowMat);
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = -0.68;
    scene.add(shadowDisc);

    // Materials
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd9a84e,
      roughness: 0.24,
      metalness: 0.84,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0xd6d3d1,
      roughness: 0.22,
      metalness: 0.88,
    });
    const copperMat = new THREE.MeshStandardMaterial({
      color: 0xc2410c,
      roughness: 0.3,
      metalness: 0.72,
    });

    // Main gleaming home-style Thali plate
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(2.08, 1.88, 0.14, 56), steelMat);
    plate.position.y = -0.05;
    heroGroup.add(plate);

    const brassRim = new THREE.Mesh(new THREE.TorusGeometry(2.03, 0.072, 16, 64), brassMat);
    brassRim.rotation.x = Math.PI / 2;
    brassRim.position.y = 0.06;
    heroGroup.add(brassRim);

    const outerHalo = new THREE.Mesh(
      new THREE.TorusGeometry(2.38, 0.012, 8, 96),
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.26 })
    );
    outerHalo.rotation.x = Math.PI / 2;
    outerHalo.position.y = -0.04;
    heroGroup.add(outerHalo);

    // Katori helper
    const addKatori = (x: number, z: number, fillHex: number, radius = 0.48, mat = brassMat) => {
      const kGroup = new THREE.Group();
      kGroup.position.set(x, 0.2, z);
      const bowl = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius * 0.7, 0.34, 28),
        mat
      );
      kGroup.add(bowl);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.025, 10, 32), brassMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.16;
      kGroup.add(rim);
      const dish = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 0.9, radius * 0.87, 0.06, 28),
        new THREE.MeshStandardMaterial({ color: fillHex, roughness: 0.42 })
      );
      dish.position.y = 0.15;
      kGroup.add(dish);
      // Garnish cilantro dot
      const garnish = new THREE.Mesh(
        new THREE.SphereGeometry(0.055, 10, 10),
        new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.7 })
      );
      garnish.scale.set(1.3, 0.45, 0.9);
      garnish.position.set(0.04, 0.19, 0.02);
      kGroup.add(garnish);
      heroGroup.add(kGroup);
    };

    // Dal Tadka, Rajma Masala, Cooling Cucumber Raita
    addKatori(-0.96, -0.66, 0xd97706, 0.47, copperMat);
    addKatori(0.0, -1.08, 0x9a3412, 0.49, brassMat);
    addKatori(0.96, -0.66, 0xfaf5eb, 0.43, steelMat);

    // Jeera Rice mound
    const rice = new THREE.Mesh(
      new THREE.SphereGeometry(0.66, 30, 18),
      new THREE.MeshStandardMaterial({ color: 0xfefcf6, roughness: 0.84 })
    );
    rice.scale.set(1.04, 0.46, 0.96);
    rice.position.set(-0.56, 0.14, 0.54);
    heroGroup.add(rice);

    // Jeera specks on rice
    const jeeraMat = new THREE.MeshStandardMaterial({ color: 0x713f12, roughness: 0.75 });
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      const r = 0.16 + (i % 3) * 0.13;
      const speck = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.015, 0.02), jeeraMat);
      speck.position.set(-0.56 + Math.cos(a) * r, 0.36 - r * 0.15, 0.54 + Math.sin(a) * r);
      speck.rotation.y = a;
      heroGroup.add(speck);
    }

    // 3 warm ghee phulkas stacked delicately
    const rotiMat = new THREE.MeshStandardMaterial({ color: 0xd9a15b, roughness: 0.82 });
    const puffMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.88 });
    for (let i = 0; i < 3; i += 1) {
      const roti = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.048, 32), rotiMat);
      roti.position.set(0.76 + i * 0.045, 0.08 + i * 0.056, 0.44 - i * 0.03);
      roti.rotation.z = -0.04 + i * 0.028;
      heroGroup.add(roti);
      if (i === 2) {
        for (let s = 0; s < 5; s += 1) {
          const dot = new THREE.Mesh(new THREE.CircleGeometry(0.045, 10), puffMat);
          dot.rotation.x = -Math.PI / 2;
          dot.position.set(0.78 + (s - 2) * 0.12, 0.22, 0.42 + (s % 2 ? 0.12 : -0.1));
          heroGroup.add(dot);
        }
      }
    }

    // Dessert brass katori + gulab jamun
    const sweetBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.22, 24), brassMat);
    sweetBowl.position.set(0.14, 0.12, 1.18);
    heroGroup.add(sweetBowl);
    const jamun = new THREE.Mesh(
      new THREE.SphereGeometry(0.135, 18, 16),
      new THREE.MeshStandardMaterial({ color: 0x5c260e, roughness: 0.26, metalness: 0.1 })
    );
    jamun.position.set(0.14, 0.24, 1.18);
    heroGroup.add(jamun);

    // Rising steam wisps (compact particle buffer)
    const steamCount = 42;
    const steamGeo = new THREE.BufferGeometry();
    const steamPos = new Float32Array(steamCount * 3);
    const steamVel = new Float32Array(steamCount);
    for (let i = 0; i < steamCount; i += 1) {
      const ang = Math.random() * Math.PI * 2;
      const r = Math.random() * 1.18;
      steamPos[i * 3] = Math.cos(ang) * r;
      steamPos[i * 3 + 1] = 0.35 + Math.random() * 1.55;
      steamPos[i * 3 + 2] = Math.sin(ang) * r;
      steamVel[i] = 0.004 + Math.random() * 0.006;
    }
    steamGeo.setAttribute('position', new THREE.BufferAttribute(steamPos, 3));
    const steamPoints = new THREE.Points(
      steamGeo,
      new THREE.PointsMaterial({
        color: 0xffffff,
        size: 0.26,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      })
    );
    heroGroup.add(steamPoints);

    // Floating warm spice-gold dust motes
    const moteCount = 34;
    const moteGeo = new THREE.BufferGeometry();
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i += 1) {
      const ang = Math.random() * Math.PI * 2;
      const r = 2.0 + Math.random() * 1.1;
      motePos[i * 3] = Math.cos(ang) * r;
      motePos[i * 3 + 1] = (Math.random() - 0.3) * 2.1;
      motePos[i * 3 + 2] = Math.sin(ang) * r;
    }
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
    const motes = new THREE.Points(
      moteGeo,
      new THREE.PointsMaterial({
        color: 0xf59e0b,
        size: 0.06,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      })
    );
    scene.add(motes);

    // Interaction: pointer parallax + drag-to-spin 360°
    let drag = false;
    let lastX = 0;
    let userSpin = 0;
    let targetParallaxX = 0;
    let targetParallaxY = 0;
    let scrollProgress = 0;
    const dom = renderer.domElement;
    dom.style.cursor = 'grab';
    dom.style.touchAction = 'pan-y';

    const onDown = (e: PointerEvent) => {
      drag = true;
      lastX = e.clientX;
      dom.style.cursor = 'grabbing';
    };
    const onMove = (e: PointerEvent) => {
      const rect = el.getBoundingClientRect();
      targetParallaxX = ((e.clientX - rect.left) / rect.width - 0.5) * 0.25;
      targetParallaxY = ((e.clientY - rect.top) / rect.height - 0.5) * 0.16;
      if (drag) {
        userSpin += (e.clientX - lastX) * 0.012;
        lastX = e.clientX;
      }
    };
    const onUp = () => {
      drag = false;
      dom.style.cursor = 'grab';
    };

    dom.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    // GSAP ScrollTrigger scrub tied to hero container
    const st = reducedMotion
      ? null
      : ScrollTrigger.create({
          trigger: wrap,
          start: 'top top',
          end: 'bottom top',
          scrub: true,
          onUpdate: (self) => {
            scrollProgress = self.progress;
          },
        });

    // Pause render loop when scrolled offscreen (huge win for Intel integrated GPU)
    let visible = true;
    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
      },
      { threshold: 0.05 }
    );
    io.observe(wrap);

    const onResize = () => {
      const nw = el.clientWidth || 520;
      const nh = el.clientHeight || 420;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);

    const clock = new THREE.Clock();
    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (!visible) return;
      const t = clock.getElapsedTime();

      if (!reducedMotion) {
        heroGroup.position.y = Math.sin(t * 1.15) * 0.09 - scrollProgress * 0.28;
        const autoRot = t * 0.26;
        heroGroup.rotation.y = autoRot + userSpin + scrollProgress * Math.PI * 0.9 + targetParallaxX;
        heroGroup.rotation.x = 0.08 + targetParallaxY * 0.8 + scrollProgress * 0.22;
        motes.rotation.y = -t * 0.08;
        shadowDisc.scale.setScalar(1 - heroGroup.position.y * 0.28);

        const attr = steamGeo.getAttribute('position') as THREE.BufferAttribute;
        for (let i = 0; i < steamCount; i += 1) {
          let y = attr.getY(i) + steamVel[i];
          const x = attr.getX(i) + Math.sin(y * 3.1 + i) * 0.0014;
          if (y > 2.0) y = 0.35;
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
      io.disconnect();
      st?.kill();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      dom.removeEventListener('pointerdown', onDown);
      renderer.dispose();
    };
  }, []);

  if (fallback) {
    return (
      <div className="relative mx-auto max-w-xl overflow-hidden rounded-3xl border border-line bg-surface p-2 shadow-warm-lg">
        <img
          src="/images/hero-thali.jpg"
          alt="Freshly prepared home-style Indian thali on a linen table"
          className="aspect-[4/3] w-full rounded-[20px] object-cover"
        />
      </div>
    );
  }

  return (
    <div
      ref={wrapRef}
      className="relative mx-auto max-w-xl overflow-hidden rounded-[28px] border border-brand-200/60 bg-gradient-to-br from-[#fff8ef] via-[#f9efe0] to-[#efe2cc] shadow-warm-lg"
    >
      {/* Subtle ambient glow blobs */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-16 -top-16 h-48 w-48 rounded-full bg-brand-300/25 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-16 -right-12 h-48 w-48 rounded-full bg-sage-300/25 blur-3xl"
      />

      <div
        ref={canvasHostRef}
        className="relative z-10 aspect-[4/3] w-full"
        aria-label="Interactive 3D home-style brass thali with rising steam"
      />

      <div className="pointer-events-none absolute left-4 top-4 z-20 inline-flex items-center gap-1.5 rounded-full border border-line/80 bg-surface/90 px-3 py-1 text-[11px] font-semibold text-ink backdrop-blur-md">
        <Sparkles className="h-3 w-3 text-brand-600" />
        Interactive 3D Thali
      </div>
      <div className="pointer-events-none absolute bottom-3.5 right-4 z-20 inline-flex items-center gap-1.5 rounded-full bg-ink/80 px-2.5 py-1 text-[10px] font-semibold text-white/95 backdrop-blur-sm">
        <Rotate3d className="h-3 w-3 text-amber-300" />
        Drag to spin · Scroll to orbit
      </div>
    </div>
  );
}
