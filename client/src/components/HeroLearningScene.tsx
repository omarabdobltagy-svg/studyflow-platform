// @ts-nocheck
import * as THREE from "three";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Compass, Layers3, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";

export type HeroConstellationProps = {
  studentName?: string;
  completedTasks?: number;
  totalTasks?: number;
  subjectNames?: string[];
  completionPct?: number;
  onOpenMap?: () => void;
  onOpenPlanner?: () => void;
};

export default function HeroLearningScene({
  studentName = "طالب StudyFlow",
  completedTasks = 0,
  totalTasks = 0,
  subjectNames = [],
  completionPct = 0,
  onOpenMap,
  onOpenPlanner,
}: HeroConstellationProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [unsupported, setUnsupported] = useState(false);

  const displaySubjects = subjectNames.length
    ? subjectNames.slice(0, 5)
    : ["اللغة العربية", "اللغة الإنجليزية", "التاريخ", "البرمجة والذكاء الاصطناعي"];

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let renderer: THREE.WebGLRenderer | null = null;
    let frame = 0;
    let disposed = false;
    let visible = true;
    let pageVisible = !document.hidden;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let dragRotY = 0;
    let dragRotX = 0.08;
    const pointerTarget = new THREE.Vector2(0, 0);
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 45);
    camera.position.set(0, 0.55, 6.4);
    const stage = new THREE.Group();
    const core = new THREE.Group();
    stage.add(core);
    scene.add(stage);

    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setClearColor(0x000000, 0);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.18;
      renderer.domElement.style.cssText = "display:block;width:100%;height:100%;pointer-events:auto;touch-action:pan-y;cursor:grab";
      renderer.domElement.setAttribute("aria-hidden", "true");
      host.replaceChildren(renderer.domElement);

      // Sovereign Studio Lighting: Neutral Ice + Champagne Gold + Emerald-Teal Rim
      scene.add(new THREE.AmbientLight(0xdbeafe, 1.35));
      const keyLight = new THREE.DirectionalLight(0xf8fafc, 2.5);
      keyLight.position.set(-3.2, 4.5, 5);
      scene.add(keyLight);
      const goldLight = new THREE.PointLight(0xe5ba6b, 26, 16);
      goldLight.position.set(2.8, 1.8, 3.2);
      scene.add(goldLight);
      const tealLight = new THREE.PointLight(0x2dd4bf, 22, 16);
      tealLight.position.set(-3.0, -1.6, 2.8);
      scene.add(tealLight);

      // Studio perspective floor grid (Forma 3D Studio reference)
      const grid = new THREE.GridHelper(11, 18, 0x2dd4bf, 0x132a33);
      grid.position.y = -1.68;
      if (Array.isArray(grid.material)) {
        grid.material.forEach(mat => {
          mat.transparent = true;
          mat.opacity = 0.26;
        });
      } else {
        grid.material.transparent = true;
        grid.material.opacity = 0.26;
      }
      stage.add(grid);

      // Central Sovereign Gold Core + Brushed Silver Wireframe Cage
      const coreMesh = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.68, 3),
        new THREE.MeshPhysicalMaterial({
          color: 0xe5ba6b,
          emissive: 0x704910,
          emissiveIntensity: 0.42,
          metalness: 0.72,
          roughness: 0.16,
          clearcoat: 1,
          clearcoatRoughness: 0.1,
        }),
      );
      core.add(coreMesh);

      const silverKnot = new THREE.Mesh(
        new THREE.TorusKnotGeometry(0.95, 0.085, 140, 20, 2, 3),
        new THREE.MeshPhysicalMaterial({
          color: 0xdbe4ea,
          metalness: 0.82,
          roughness: 0.18,
          clearcoat: 0.9,
        }),
      );
      core.add(silverKnot);

      const coreWire = new THREE.Mesh(
        new THREE.IcosahedronGeometry(1.18, 1),
        new THREE.MeshBasicMaterial({ color: 0x2dd4bf, wireframe: true, transparent: true, opacity: 0.16 }),
      );
      core.add(coreWire);

      // Technical Concentric Constellation Rings
      const ringSpecs = [
        { radius: 1.72, tube: 0.011, color: 0xe5ba6b, rot: [0.95, 0.14, -0.32], speed: 0.14 },
        { radius: 2.28, tube: 0.008, color: 0x2dd4bf, rot: [1.32, -0.45, 0.25], speed: -0.10 },
        { radius: 2.75, tube: 0.005, color: 0x64748b, rot: [1.18, 0.22, -0.12], speed: 0.06 },
      ];
      const rings = ringSpecs.map(cfg => {
        const mesh = new THREE.Mesh(
          new THREE.TorusGeometry(cfg.radius, cfg.tube, 10, 180),
          new THREE.MeshBasicMaterial({ color: cfg.color, transparent: true, opacity: 0.65 }),
        );
        mesh.rotation.set(...cfg.rot);
        mesh.userData.speed = cfg.speed;
        stage.add(mesh);
        return mesh;
      });

      // Constellation Orbiting Subject Spheres + Glowing Curved Beams + Travelling Pulses
      const orbitPalette = [0xe5ba6b, 0x2dd4bf, 0x38bdf8, 0xdbe5ec, 0x34d399];
      const satellitesGroup = new THREE.Group();
      stage.add(satellitesGroup);
      const beamPulses: Array<{ curve: THREE.CatmullRomCurve3; mesh: THREE.Mesh; offset: number; speed: number }> = [];
      const pulseGeom = new THREE.SphereGeometry(0.045, 14, 12);

      const nodeCount = Math.max(4, Math.min(6, displaySubjects.length + 1));
      for (let i = 0; i < nodeCount; i += 1) {
        const angle = (i / nodeCount) * Math.PI * 2;
        const radius = i % 2 === 0 ? 2.15 : 2.55;
        const targetPos = new THREE.Vector3(
          Math.cos(angle) * radius,
          Math.sin(angle * 2) * 0.58 + (i % 2 === 0 ? 0.18 : -0.18),
          Math.sin(angle) * radius * 0.65,
        );
        const midPos = targetPos.clone().multiplyScalar(0.5);
        midPos.y += i % 2 === 0 ? 0.42 : -0.35;
        const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), midPos, targetPos]);

        const beamColor = orbitPalette[i % orbitPalette.length];
        const beamTube = new THREE.Mesh(
          new THREE.TubeGeometry(curve, 36, 0.011, 8, false),
          new THREE.MeshBasicMaterial({ color: beamColor, transparent: true, opacity: 0.52 }),
        );
        satellitesGroup.add(beamTube);

        const sphereColor = orbitPalette[i % orbitPalette.length];
        const sphere = new THREE.Mesh(
          new THREE.SphereGeometry(i === 0 ? 0.16 : 0.125, 24, 20),
          new THREE.MeshPhysicalMaterial({
            color: sphereColor,
            emissive: sphereColor,
            emissiveIntensity: 0.32,
            metalness: 0.58,
            roughness: 0.18,
            clearcoat: 0.9,
          }),
        );
        sphere.position.copy(targetPos);
        satellitesGroup.add(sphere);

        const haloRing = new THREE.Mesh(
          new THREE.TorusGeometry(i === 0 ? 0.24 : 0.19, 0.008, 8, 48),
          new THREE.MeshBasicMaterial({ color: sphereColor, transparent: true, opacity: 0.55 }),
        );
        haloRing.position.copy(targetPos);
        haloRing.rotation.set(0.9, angle, 0.2);
        satellitesGroup.add(haloRing);

        const pulse = new THREE.Mesh(
          pulseGeom,
          new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.92 }),
        );
        satellitesGroup.add(pulse);
        beamPulses.push({ curve, mesh: pulse, offset: i * 0.21, speed: 0.24 + (i % 3) * 0.05 });
      }

      // Ambient Starfield Constellation Dust
      const dustPositions = new Float32Array(96 * 3);
      for (let i = 0; i < 96; i += 1) {
        const angle = i * 2.399963;
        const radius = 2.0 + (i % 9) * 0.22;
        dustPositions[i * 3] = Math.cos(angle) * radius;
        dustPositions[i * 3 + 1] = Math.sin(angle * 1.4) * 1.45;
        dustPositions[i * 3 + 2] = Math.sin(angle) * 1.2;
      }
      const dustGeometry = new THREE.BufferGeometry();
      dustGeometry.setAttribute("position", new THREE.BufferAttribute(dustPositions, 3));
      const dust = new THREE.Points(
        dustGeometry,
        new THREE.PointsMaterial({ color: 0x5eead4, size: 0.024, transparent: true, opacity: 0.58, sizeAttenuation: true }),
      );
      stage.add(dust);

      const resize = () => {
        if (!renderer || disposed) return;
        const width = Math.max(1, host.clientWidth);
        const height = Math.max(1, host.clientHeight);
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.position.z = width < 400 ? 7.2 : 6.1;
        camera.updateProjectionMatrix();
      };
      resize();
      const resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(host);

      const canvas = renderer.domElement;
      const onPointerDown = (event: PointerEvent) => {
        dragging = true;
        lastX = event.clientX;
        lastY = event.clientY;
        canvas.style.cursor = "grabbing";
      };
      const onPointerMove = (event: PointerEvent) => {
        if (reducedMotion) return;
        const rect = canvas.getBoundingClientRect();
        pointerTarget.set(
          ((event.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2,
          -((event.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2,
        );
        if (dragging) {
          dragRotY += (event.clientX - lastX) * 0.006;
          dragRotX = Math.max(-0.45, Math.min(0.55, dragRotX + (event.clientY - lastY) * 0.004));
          lastX = event.clientX;
          lastY = event.clientY;
        }
      };
      const onPointerUp = () => {
        dragging = false;
        canvas.style.cursor = "grab";
      };
      canvas.addEventListener("pointerdown", onPointerDown);
      canvas.addEventListener("pointermove", onPointerMove);
      window.addEventListener("pointerup", onPointerUp);

      const render = (time: number) => {
        frame = 0;
        if (disposed || !renderer || !visible || !pageVisible) return;
        if (!reducedMotion) {
          const seconds = time * 0.001;
          core.rotation.y = seconds * 0.24 + pointerTarget.x * 0.18;
          core.rotation.x = Math.cos(seconds * 0.22) * 0.14 + pointerTarget.y * 0.14;
          core.position.y = Math.sin(seconds * 0.85) * 0.06;
          coreWire.rotation.y -= 0.003;
          rings.forEach(ring => {
            ring.rotation.z += ring.userData.speed * 0.005;
          });
          satellitesGroup.rotation.y += (dragRotY + seconds * 0.11 + pointerTarget.x * 0.08 - satellitesGroup.rotation.y) * 0.06;
          stage.rotation.x += (dragRotX + pointerTarget.y * 0.06 - stage.rotation.x) * 0.06;
          dust.rotation.y += 0.0004;
          beamPulses.forEach(item => {
            const t = (seconds * item.speed + item.offset) % 1;
            item.mesh.position.copy(item.curve.getPoint(t));
          });
        }
        renderer.render(scene, camera);
        if (!reducedMotion && visible && pageVisible && !disposed) {
          frame = window.requestAnimationFrame(render);
        }
      };

      const stopRender = () => {
        if (frame) {
          window.cancelAnimationFrame(frame);
          frame = 0;
        }
      };
      const startRender = () => {
        if (!disposed && visible && pageVisible && frame === 0) {
          frame = window.requestAnimationFrame(render);
        }
      };
      const visibilityObserver = new IntersectionObserver(entries => {
        visible = entries.some(e => e.isIntersecting);
        if (visible) startRender();
        else stopRender();
      }, { threshold: 0.04 });
      visibilityObserver.observe(host);
      const onVisibility = () => {
        pageVisible = !document.hidden;
        if (pageVisible) startRender();
        else stopRender();
      };
      document.addEventListener("visibilitychange", onVisibility);

      if (reducedMotion) renderer.render(scene, camera);
      else startRender();

      return () => {
        disposed = true;
        window.cancelAnimationFrame(frame);
        resizeObserver.disconnect();
        visibilityObserver.disconnect();
        document.removeEventListener("visibilitychange", onVisibility);
        canvas.removeEventListener("pointerdown", onPointerDown);
        canvas.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("pointerup", onPointerUp);
        scene.traverse(object => {
          if (object.geometry) object.geometry.dispose();
          if (object.material) {
            const materials = Array.isArray(object.material) ? object.material : [object.material];
            materials.forEach(material => material.dispose());
          }
        });
        renderer?.dispose();
        renderer?.forceContextLoss?.();
        if (renderer?.domElement.parentElement === host) host.removeChild(renderer.domElement);
      };
    } catch (error) {
      console.warn("[StudyFlow] Hero 3D constellation unavailable; using fallback.", error);
      renderer?.dispose();
      setUnsupported(true);
      return () => {
        disposed = true;
        window.cancelAnimationFrame(frame);
      };
    }
  }, [displaySubjects.length]);

  return (
    <section className="sf-hero-constellation-card p-5 sm:p-6" data-testid="hero-constellation-deck" dir="rtl">
      <div className="sf-hero-constellation-grid">
        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="sf-hero-hud-badge">
              <span className="sf-hero-hud-dot" aria-hidden="true" />
              خريطة تفاعلية ثلاثية الأبعاد
            </span>
            <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold text-slate-200 tabular-nums">
              الإنجاز {completionPct.toLocaleString("ar-EG-u-nu-latn")}%
            </span>
          </div>

          <div className="space-y-1.5">
            <h3 className="text-xl font-extrabold tracking-tight text-slate-50 sm:text-2xl">
              خريطة مسارك التفاعلية — {studentName}
            </h3>
            <p className="max-w-xl text-xs leading-6 text-slate-300 sm:text-sm">
              اسحب المجسم ثلاثي الأبعاد لاستكشاف ترابط المواد والأهداف، وانتقل مباشرة لخريطة المنهج أو خطة المذاكرة.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {displaySubjects.map((name, idx) => (
              <span
                key={idx}
                className="inline-flex items-center gap-1.5 rounded-xl border border-teal-400/25 bg-teal-950/40 px-2.5 py-1 text-xs font-medium text-teal-100"
              >
                <span
                  className="size-1.5 rounded-full"
                  style={{ backgroundColor: idx % 2 === 0 ? "#E5BA6B" : "#2DD4BF" }}
                />
                {name}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2.5 pt-1">
            <div className="rounded-xl border border-white/10 bg-black/30 px-3 py-2">
              <span className="block text-xs text-slate-400">مهام اليوم</span>
              <strong className="mt-0.5 block text-sm font-extrabold text-amber-300 tabular-nums">
                {completedTasks.toLocaleString("ar-EG-u-nu-latn")} / {totalTasks.toLocaleString("ar-EG-u-nu-latn")}
              </strong>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/30 px-3 py-2">
              <span className="block text-xs text-slate-400">المواد النشطة</span>
              <strong className="mt-0.5 block text-sm font-extrabold text-teal-300 tabular-nums">
                {displaySubjects.length.toLocaleString("ar-EG-u-nu-latn")}
              </strong>
            </div>
            <div className="rounded-xl border border-white/10 bg-black/30 px-3 py-2">
              <span className="block text-xs text-slate-400">العرض البصري</span>
              <strong className="mt-0.5 block text-sm font-extrabold text-slate-100">تفاعلي مباشر</strong>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            {onOpenMap && (
              <Button
                type="button"
                onClick={onOpenMap}
                className="min-h-10 rounded-xl bg-gradient-to-l from-[#F5D58E] to-[#E5BA6B] px-4 text-xs font-bold text-[#081014] hover:brightness-105"
              >
                <Compass className="size-4" /> خريطة المنهج التفاعلية
              </Button>
            )}
            {onOpenPlanner && (
              <Button
                type="button"
                variant="outline"
                onClick={onOpenPlanner}
                className="min-h-10 rounded-xl border-teal-400/35 bg-teal-950/35 px-4 text-xs font-semibold text-teal-100 hover:bg-teal-900/50"
              >
                <Layers3 className="size-4" /> خطة المذاكرة <ArrowLeft className="size-3.5" />
              </Button>
            )}
          </div>
        </div>

        <div className="sf-hero-constellation-viewport">
          <div className="sf-hero-three-scene" ref={hostRef} aria-hidden="true">
            {unsupported && (
              <div className="sf-hero-three-fallback">
                <span className="sf-hero-fallback-ring sf-hero-fallback-ring-a" />
                <span className="sf-hero-fallback-ring sf-hero-fallback-ring-b" />
                <span className="sf-hero-fallback-core">
                  <Sparkles className="size-6" />
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
