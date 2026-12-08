// @ts-nocheck
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { gsap } from "gsap";

type StudyOrbSceneProps = { className?: string };

/**
 * Forma-inspired procedural Brushed-Silver & Champagne-Gold 3D TorusKnot sculpture
 * with counter-rotating Emerald-Teal and Gold gyroscopic orbits.
 */
export default function StudyOrbScene({ className = "" }: StudyOrbSceneProps) {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 40);
    camera.position.set(0, 0, 5.4);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: "low-power",
      });
    } catch {
      host.dataset.sceneFallback = "true";
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    host.appendChild(renderer.domElement);
    renderer.domElement.setAttribute("aria-hidden", "true");
    renderer.domElement.style.display = "block";

    scene.add(new THREE.AmbientLight(0xd8eef2, 1.45));
    const keyLight = new THREE.PointLight(0xe5ba6b, 22, 18);
    keyLight.position.set(3.1, 2.5, 4.2);
    scene.add(keyLight);
    const emeraldLight = new THREE.PointLight(0x2dd4bf, 18, 16);
    emeraldLight.position.set(-3.1, -1.6, 2.8);
    scene.add(emeraldLight);
    const coolLight = new THREE.DirectionalLight(0xe2e8f0, 1.8);
    coolLight.position.set(-2, 4, 3);
    scene.add(coolLight);

    const core = new THREE.Group();
    scene.add(core);

    const knotGeometry = new THREE.TorusKnotGeometry(0.84, 0.23, 180, 28, 2, 3);
    const knotMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xdbe4ea,
      metalness: 0.78,
      roughness: 0.18,
      clearcoat: 0.92,
      clearcoatRoughness: 0.12,
      emissive: 0x0b2228,
      emissiveIntensity: 0.28,
    });
    const knot = new THREE.Mesh(knotGeometry, knotMaterial);
    core.add(knot);

    const innerCoreGeometry = new THREE.IcosahedronGeometry(0.42, 2);
    const innerCoreMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xe5ba6b,
      emissive: 0x8a5b14,
      emissiveIntensity: 0.45,
      metalness: 0.68,
      roughness: 0.18,
      clearcoat: 0.9,
    });
    const innerCore = new THREE.Mesh(innerCoreGeometry, innerCoreMaterial);
    core.add(innerCore);

    const wireGeometry = new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1.36, 1));
    const wireMaterial = new THREE.LineBasicMaterial({ color: 0x2dd4bf, transparent: true, opacity: 0.24 });
    const wire = new THREE.LineSegments(wireGeometry, wireMaterial);
    core.add(wire);

    const ringGoldMaterial = new THREE.MeshBasicMaterial({
      color: 0xe5ba6b,
      transparent: true,
      opacity: 0.62,
    });
    const ringTealMaterial = new THREE.MeshBasicMaterial({
      color: 0x2dd4bf,
      transparent: true,
      opacity: 0.48,
    });
    const ringSilverMaterial = new THREE.MeshBasicMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0.34,
    });

    const ringGold = new THREE.Mesh(new THREE.TorusGeometry(1.56, 0.011, 8, 160), ringGoldMaterial);
    ringGold.rotation.set(0.84, 0.12, 0.42);
    core.add(ringGold);

    const ringTeal = new THREE.Mesh(new THREE.TorusGeometry(1.78, 0.008, 8, 160), ringTealMaterial);
    ringTeal.rotation.set(-0.62, 0.48, -0.35);
    core.add(ringTeal);

    const ringSilver = new THREE.Mesh(new THREE.TorusGeometry(1.34, 0.006, 8, 140), ringSilverMaterial);
    ringSilver.rotation.set(1.22, -0.35, 0.72);
    core.add(ringSilver);

    const particlesGeometry = new THREE.BufferGeometry();
    const particleCount = 110;
    const positions = new Float32Array(particleCount * 3);
    for (let index = 0; index < particleCount; index += 1) {
      const radius = 1.9 + ((index * 37) % 100) / 100 * 1.9;
      const angle = (index / particleCount) * Math.PI * 2;
      const height = (((index * 53) % 100) / 100 - 0.5) * 3.8;
      positions[index * 3] = Math.cos(angle) * radius;
      positions[index * 3 + 1] = height;
      positions[index * 3 + 2] = Math.sin(angle) * radius * 0.55;
    }
    particlesGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const particlesMaterial = new THREE.PointsMaterial({ color: 0x5eead4, size: 0.017, transparent: true, opacity: 0.62 });
    const particles = new THREE.Points(particlesGeometry, particlesMaterial);
    scene.add(particles);

    let pointerX = 0;
    let pointerY = 0;
    const onPointerMove = (event: PointerEvent) => {
      if (reducedMotion) return;
      pointerX = (event.clientX / Math.max(1, window.innerWidth) - 0.5) * 0.36;
      pointerY = (event.clientY / Math.max(1, window.innerHeight) - 0.5) * 0.24;
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    const resize = () => {
      const width = Math.max(1, host.clientWidth);
      const height = Math.max(1, host.clientHeight);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      renderer.render(scene, camera);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();

    const render = () => {
      if (document.visibilityState === "hidden") return;
      core.position.x += (pointerX * 0.5 - core.position.x) * 0.04;
      core.position.y += (-pointerY * 0.5 - core.position.y) * 0.04;
      renderer.render(scene, camera);
    };
    const rotate = reducedMotion ? null : gsap.to(core.rotation, {
      y: Math.PI * 2,
      x: Math.PI * 0.16,
      duration: 36,
      ease: "none",
      repeat: -1,
    });
    const orbitA = reducedMotion ? null : gsap.to(ringGold.rotation, {
      z: Math.PI * 2,
      duration: 24,
      ease: "none",
      repeat: -1,
    });
    const orbitB = reducedMotion ? null : gsap.to(ringTeal.rotation, {
      y: -Math.PI * 2,
      duration: 30,
      ease: "none",
      repeat: -1,
    });
    const breathe = reducedMotion ? null : gsap.to(knot.scale, {
      x: 1.045,
      y: 1.045,
      z: 1.045,
      duration: 4.2,
      yoyo: true,
      repeat: -1,
      ease: "sine.inOut",
    });
    const particleDrift = reducedMotion ? null : gsap.to(particles.rotation, {
      y: -Math.PI * 2,
      duration: 72,
      ease: "none",
      repeat: -1,
    });
    gsap.ticker.add(render);

    return () => {
      observer.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      gsap.ticker.remove(render);
      rotate?.kill();
      orbitA?.kill();
      orbitB?.kill();
      breathe?.kill();
      particleDrift?.kill();
      knotGeometry.dispose();
      knotMaterial.dispose();
      innerCoreGeometry.dispose();
      innerCoreMaterial.dispose();
      wireGeometry.dispose();
      wireMaterial.dispose();
      ringGold.geometry.dispose();
      ringGoldMaterial.dispose();
      ringTeal.geometry.dispose();
      ringTealMaterial.dispose();
      ringSilver.geometry.dispose();
      ringSilverMaterial.dispose();
      particlesGeometry.dispose();
      particlesMaterial.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={hostRef} className={"sf-3d-scene " + className} aria-hidden="true" />;
}
