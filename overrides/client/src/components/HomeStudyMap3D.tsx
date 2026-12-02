import * as THREE from "three";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, Clock3, RotateCcw, X } from "lucide-react";
import "./home-study-map-3d.css";

export type HomeStudyMap3DStep = {
  id: string;
  title: string;
  status: "completed" | "current" | "upcoming";
  category?: string;
  unitLabel?: string;
  lessonLabel?: string;
  durationLabel?: string;
  dayLabel?: string;
  description?: string;
  stages?: string[];
  href?: string;
};

type Props = {
  steps: HomeStudyMap3DStep[];
  selectedIndex: number | null;
  onSelect: (index: number) => void;
  onClear: () => void;
};

type SceneNode = {
  group: THREE.Group;
  core: THREE.Mesh;
  halo: THREE.Mesh;
  pulse: THREE.Mesh;
  phase: number;
};

const STATE_COPY = {
  completed: "مكتملة",
  current: "الخطوة الحالية",
  upcoming: "قادمة",
} as const;

const STATE_COLORS = {
  completed: 0x9aa477,
  current: 0xe2c17d,
  upcoming: 0x89847a,
} as const;

function roundedPlatform(width: number, depth: number, height: number, radius: number) {
  const halfW = width / 2;
  const halfD = depth / 2;
  const r = Math.min(radius, halfW * 0.45, halfD * 0.45);
  const shape = new THREE.Shape();
  shape.moveTo(-halfW + r, -halfD);
  shape.lineTo(halfW - r, -halfD);
  shape.quadraticCurveTo(halfW, -halfD, halfW, -halfD + r);
  shape.lineTo(halfW, halfD - r);
  shape.quadraticCurveTo(halfW, halfD, halfW - r, halfD);
  shape.lineTo(-halfW + r, halfD);
  shape.quadraticCurveTo(-halfW, halfD, -halfW, halfD - r);
  shape.lineTo(-halfW, -halfD + r);
  shape.quadraticCurveTo(-halfW, -halfD, -halfW + r, -halfD);

  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: Math.min(0.045, height * 0.28),
    bevelThickness: Math.min(0.035, height * 0.24),
    curveSegments: 6,
  });
  geometry.rotateX(-Math.PI / 2);
  geometry.computeVertexNormals();
  return geometry;
}

function statusLabel(step: HomeStudyMap3DStep) {
  return STATE_COPY[step.status];
}

export default function HomeStudyMap3D({ steps, selectedIndex, onSelect, onClear }: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nodeButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const selectedIndexRef = useRef(selectedIndex);
  const [webglState, setWebglState] = useState<"pending" | "ready" | "unavailable">("pending");

  useEffect(() => {
    selectedIndexRef.current = selectedIndex;
  }, [selectedIndex]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage || steps.length === 0) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: window.devicePixelRatio <= 1.5,
        powerPreference: "low-power",
        stencil: false,
        depth: true,
      });
    } catch (error) {
      console.warn("[StudyFlow] 3D study map unavailable; using accessible fallback.", error);
      setWebglState("unavailable");
      return;
    }

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x0a0c0e, 0.026);
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 90);
    const world = new THREE.Group();
    scene.add(world);

    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const addMaterial = <T extends THREE.Material>(material: T): T => {
      materials.push(material);
      return material;
    };
    const addGeometry = <T extends THREE.BufferGeometry>(geometry: T): T => {
      geometries.push(geometry);
      return geometry;
    };

    scene.add(new THREE.HemisphereLight(0xe7dcc4, 0x151719, 1.18));
    const keyLight = new THREE.DirectionalLight(0xffe6b8, 2.1);
    keyLight.position.set(-5, 10, 7);
    scene.add(keyLight);
    const rimLight = new THREE.PointLight(0xd6ad68, 17, 18, 2);
    rimLight.position.set(3.8, 4.2, -3.5);
    scene.add(rimLight);
    const fillLight = new THREE.PointLight(0x8e9870, 7, 14, 2);
    fillLight.position.set(-3.8, 2.6, 4.5);
    scene.add(fillLight);

    const board = new THREE.Mesh(
      addGeometry(roundedPlatform(9.0, 10.55, 0.28, 0.48)),
      addMaterial(new THREE.MeshStandardMaterial({
        color: 0x181a1c,
        roughness: 0.62,
        metalness: 0.42,
      })),
    );
    board.position.set(0, -0.31, 0);
    world.add(board);

    const boardTop = new THREE.Mesh(
      addGeometry(new THREE.PlaneGeometry(8.76, 10.30)),
      addMaterial(new THREE.MeshStandardMaterial({
        color: 0x101316,
        roughness: 0.88,
        metalness: 0.15,
      })),
    );
    boardTop.rotation.x = -Math.PI / 2;
    boardTop.position.y = -0.055;
    world.add(boardTop);

    const grid = new THREE.GridHelper(10.15, 22, 0x76603a, 0x37332b);
    grid.position.y = -0.045;
    geometries.push(grid.geometry);
    if (Array.isArray(grid.material)) materials.push(...grid.material);
    else materials.push(grid.material);
    const gridMaterial = grid.material;
    if (Array.isArray(gridMaterial)) {
      gridMaterial.forEach(material => {
        material.transparent = true;
        material.opacity = 0.19;
      });
    } else {
      gridMaterial.transparent = true;
      gridMaterial.opacity = 0.19;
    }
    world.add(grid);

    const edgeMaterial = addMaterial(new THREE.MeshStandardMaterial({
      color: 0xb39157,
      emissive: 0x6a4d25,
      emissiveIntensity: 0.35,
      roughness: 0.4,
      metalness: 0.65,
      transparent: true,
      opacity: 0.6,
    }));
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(
        addGeometry(new THREE.BoxGeometry(0.025, 0.018, 9.95)),
        edgeMaterial,
      );
      rail.position.set(side * 4.34, -0.025, 0);
      world.add(rail);
    }

    const positions = steps.map((_, index) => {
      const progress = steps.length <= 1 ? 0.5 : index / (steps.length - 1);
      const z = 4.25 - progress * 8.5;
      const x = Math.sin(index * 1.12) * 1.48;
      return new THREE.Vector3(x, 0.06, z);
    });

    if (positions.length > 1) {
      const routePoints = positions.map((position, index) => new THREE.Vector3(
        position.x,
        0.015,
        position.z,
      ));
      const routeCurve = new THREE.CatmullRomCurve3(routePoints, false, "centripetal");
      const route = new THREE.Mesh(
        addGeometry(new THREE.TubeGeometry(routeCurve, Math.max(90, steps.length * 28), 0.047, 8, false)),
        addMaterial(new THREE.MeshStandardMaterial({
          color: 0xb9955a,
          emissive: 0x9c7139,
          emissiveIntensity: 0.56,
          roughness: 0.3,
          metalness: 0.72,
        })),
      );
      world.add(route);

      const routeHighlight = new THREE.Mesh(
        addGeometry(new THREE.TubeGeometry(routeCurve, Math.max(90, steps.length * 28), 0.012, 6, false)),
        addMaterial(new THREE.MeshBasicMaterial({ color: 0xf3dca6, transparent: true, opacity: 0.7 })),
      );
      routeHighlight.position.y = 0.028;
      world.add(routeHighlight);
    }

    const nodes: SceneNode[] = [];
    steps.forEach((step, index) => {
      const position = positions[index];
      const color = STATE_COLORS[step.status];
      const tint = new THREE.Color(color);
      const group = new THREE.Group();
      group.position.set(position.x, 0.025, position.z);
      world.add(group);

      const shadow = new THREE.Mesh(
        addGeometry(new THREE.CylinderGeometry(0.83, 0.91, 0.07, 40)),
        addMaterial(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.34 })),
      );
      shadow.position.set(0.035, -0.005, -0.05);
      group.add(shadow);

      const platformMaterial = addMaterial(new THREE.MeshStandardMaterial({
        color: step.status === "current" ? 0x30291e : step.status === "completed" ? 0x252a22 : 0x242528,
        roughness: 0.38,
        metalness: 0.64,
        emissive: tint.clone().multiplyScalar(0.12),
        emissiveIntensity: step.status === "current" ? 0.7 : 0.24,
      }));
      const platform = new THREE.Mesh(
        addGeometry(roundedPlatform(1.82, 0.98, 0.18, 0.22)),
        platformMaterial,
      );
      group.add(platform);

      const topPlate = new THREE.Mesh(
        addGeometry(roundedPlatform(1.68, 0.84, 0.045, 0.18)),
        addMaterial(new THREE.MeshStandardMaterial({
          color: 0x16191b,
          roughness: 0.32,
          metalness: 0.72,
        })),
      );
      topPlate.position.y = 0.18;
      group.add(topPlate);

      const trim = new THREE.Mesh(
        addGeometry(new THREE.TorusGeometry(0.54, 0.024, 8, 48)),
        addMaterial(new THREE.MeshStandardMaterial({
          color,
          emissive: tint.clone().multiplyScalar(0.7),
          emissiveIntensity: step.status === "current" ? 1.05 : 0.34,
          roughness: 0.28,
          metalness: 0.72,
        })),
      );
      trim.rotation.x = Math.PI / 2;
      trim.position.y = 0.265;
      group.add(trim);

      const halo = new THREE.Mesh(
        addGeometry(new THREE.TorusGeometry(0.72, 0.014, 6, 56)),
        addMaterial(new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: step.status === "current" ? 0.78 : 0.25,
        })),
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 0.27;
      group.add(halo);

      const stem = new THREE.Mesh(
        addGeometry(new THREE.CylinderGeometry(0.012, 0.018, 0.22, 10)),
        addMaterial(new THREE.MeshStandardMaterial({
          color,
          emissive: tint,
          emissiveIntensity: 0.8,
          roughness: 0.32,
          metalness: 0.55,
        })),
      );
      stem.position.y = 0.39;
      group.add(stem);

      const core = new THREE.Mesh(
        addGeometry(new THREE.SphereGeometry(0.135, 24, 18)),
        addMaterial(new THREE.MeshStandardMaterial({
          color: tint,
          emissive: tint,
          emissiveIntensity: step.status === "current" ? 1.15 : 0.42,
          roughness: 0.25,
          metalness: 0.46,
        })),
      );
      core.position.y = 0.525;
      group.add(core);

      const pulse = new THREE.Mesh(
        addGeometry(new THREE.SphereGeometry(0.22, 18, 14)),
        addMaterial(new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: step.status === "current" ? 0.12 : 0.055,
          depthWrite: false,
        })),
      );
      pulse.position.y = 0.525;
      group.add(pulse);

      nodes.push({ group, core, halo, pulse, phase: index * 0.82 });
    });

    const startRing = new THREE.Mesh(
      addGeometry(new THREE.TorusGeometry(0.18, 0.025, 7, 32)),
      addMaterial(new THREE.MeshBasicMaterial({ color: 0x9ba77a, transparent: true, opacity: 0.75 })),
    );
    startRing.rotation.x = Math.PI / 2;
    startRing.position.set(positions[0].x, 0.075, positions[0].z + 0.79);
    world.add(startRing);

    const endRing = new THREE.Mesh(
      addGeometry(new THREE.TorusGeometry(0.18, 0.025, 7, 32)),
      addMaterial(new THREE.MeshBasicMaterial({ color: 0xd9b975, transparent: true, opacity: 0.75 })),
    );
    endRing.rotation.x = Math.PI / 2;
    endRing.position.set(positions[positions.length - 1].x, 0.075, positions[positions.length - 1].z - 0.79);
    world.add(endRing);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.45));
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = false;

    const resize = () => {
      const width = Math.max(1, stage.clientWidth);
      const height = Math.max(1, stage.clientHeight);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      const compact = width < 560;
      const distance = compact ? 15.3 : 19.5;
      camera.fov = compact ? 36 : 28;
      camera.position.set(0, distance * 0.78, distance * 0.63);
      camera.lookAt(0, 0.02, 0);
      camera.updateProjectionMatrix();
    };

    let dragging = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let startRotationX = world.rotation.x;
    let startRotationY = world.rotation.y;
    const onPointerDown = (event: PointerEvent) => {
      dragging = true;
      dragStartX = event.clientX;
      dragStartY = event.clientY;
      startRotationX = world.rotation.x;
      startRotationY = world.rotation.y;
      canvas.setPointerCapture?.(event.pointerId);
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!dragging) return;
      const dx = event.clientX - dragStartX;
      const dy = event.clientY - dragStartY;
      world.rotation.y = THREE.MathUtils.clamp(startRotationY + dx * 0.003, -0.42, 0.42);
      world.rotation.x = THREE.MathUtils.clamp(startRotationX + dy * 0.0017, -0.17, 0.12);
    };
    const onPointerUp = () => { dragging = false; };
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    canvas.addEventListener("lostpointercapture", onPointerUp);

    const resizeObserver = typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(resize)
      : null;
    resizeObserver?.observe(stage);
    window.addEventListener("resize", resize);
    resize();

    let lastFrame = 0;
    let animationFrame = 0;
    let lastSelection: number | null = null;
    const projected = new THREE.Vector3();
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const frame = (time: number) => {
      animationFrame = window.requestAnimationFrame(frame);
      if (time - lastFrame < 30) return;
      lastFrame = time;

      camera.updateMatrixWorld();
      world.updateMatrixWorld(true);
      const activeSelection = selectedIndexRef.current;
      if (activeSelection !== lastSelection) {
        nodes.forEach((node, index) => {
          const scale = index === activeSelection ? 1.075 : 1;
          node.group.scale.setScalar(scale);
          if (!Array.isArray(node.halo.material)) {
            node.halo.material.opacity = index === activeSelection ? 0.86 : 0.25;
          }
        });
        lastSelection = activeSelection;
      }

      nodes.forEach((node, index) => {
        if (!reduceMotion) {
          node.core.position.y = 0.525 + Math.sin(time * 0.00105 + node.phase) * 0.025;
          const pulseScale = 1 + (Math.sin(time * 0.0013 + node.phase) + 1) * 0.09;
          node.pulse.scale.setScalar(pulseScale);
          node.halo.rotation.z = time * 0.00013 + index * 0.08;
        }
        node.group.getWorldPosition(projected);
        projected.project(camera);
        const button = nodeButtonRefs.current[index];
        if (button) {
          const visible = projected.z > -1 && projected.z < 1;
          if (visible) {
            button.style.left = ((projected.x * 0.5 + 0.5) * stage.clientWidth) + "px";
            button.style.top = ((-projected.y * 0.5 + 0.5) * stage.clientHeight) + "px";
            button.style.opacity = "1";
            button.style.pointerEvents = "auto";
          } else {
            button.style.opacity = "0";
            button.style.pointerEvents = "none";
          }
        }
      });

      renderer.render(scene, camera);
    };

    setWebglState("ready");
    animationFrame = window.requestAnimationFrame(frame);

    const onContextLost = (event: Event) => {
      event.preventDefault();
      window.cancelAnimationFrame(animationFrame);
      setWebglState("unavailable");
    };
    canvas.addEventListener("webglcontextlost", onContextLost);

    return () => {
      window.cancelAnimationFrame(animationFrame);
      resizeObserver?.disconnect();
      window.removeEventListener("resize", resize);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("lostpointercapture", onPointerUp);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      geometries.forEach(geometry => geometry.dispose());
      [...new Set(materials)].forEach(material => material.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
    };
  }, [steps]);

  const selected = selectedIndex === null ? null : steps[selectedIndex] ?? null;
  const doneCount = steps.filter(step => step.status === "completed").length;
  const currentIndex = steps.findIndex(step => step.status === "current");

  return (
    <section className="sf-home-map3d" aria-label="خريطة مهام اليوم ثلاثية الأبعاد">
      <div className="sf-home-map3d-stage" ref={stageRef}>
        <div className="sf-home-map3d-stage-heading">
          <div>
            <span className="sf-home-map3d-kicker">SIE / STUDY ROUTE</span>
            <strong>مسار التنفيذ</strong>
          </div>
          <span className="sf-home-map3d-stage-counter">
            {doneCount.toLocaleString("ar-EG")} / {steps.length.toLocaleString("ar-EG")} مكتملة
          </span>
        </div>

        {webglState !== "unavailable" ? (
          <>
            <canvas ref={canvasRef} className="sf-home-map3d-canvas" aria-hidden="true" />
            <div className="sf-home-map3d-nodes" aria-label="محطات المسار">
              {steps.map((step, index) => (
                <button
                  key={step.id}
                  ref={element => { nodeButtonRefs.current[index] = element; }}
                  type="button"
                  className={"sf-home-map3d-node is-" + step.status + (selectedIndex === index ? " is-selected" : "")}
                  onClick={() => onSelect(index)}
                  aria-pressed={selectedIndex === index}
                  aria-label={"المحطة " + (index + 1).toLocaleString("ar-EG") + ": " + step.title + "، " + statusLabel(step)}
                >
                  <span>{(index + 1).toLocaleString("ar-EG", { useGrouping: false })}</span>
                  {step.status === "completed" && <i aria-hidden="true"><Check size={10} /></i>}
                </button>
              ))}
            </div>
          </>
        ) : (
          <div className="sf-home-map3d-fallback">
            <p>تعذّر تشغيل العرض ثلاثي الأبعاد على هذا المتصفح. ما زالت المحطات والتفاصيل متاحة.</p>
            <div>
              {steps.map((step, index) => (
                <button key={step.id} type="button" onClick={() => onSelect(index)} className={"is-" + step.status}>
                  <span>{(index + 1).toLocaleString("ar-EG", { useGrouping: false })}</span>
                  <b>{step.title}</b>
                  <small>{statusLabel(step)}</small>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="sf-home-map3d-stage-footer">
          <span><i className="is-complete" /> منجزة</span>
          <span><i className="is-current" /> حالية</span>
          <span><i className="is-upcoming" /> قادمة</span>
          <small>{webglState === "ready" ? "اسحب المشهد للتدوير · اضغط محطة للتفاصيل" : "اختر محطة لعرض تفاصيلها"}</small>
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {selected ? (
          <motion.section
            key={selected.id}
            className={"sf-home-map3d-detail is-" + selected.status}
            aria-live="polite"
            initial={{ opacity: 0, y: 12, filter: "blur(4px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: 8, filter: "blur(3px)" }}
            transition={{ duration: 0.22, ease: "easeOut" }}
          >
            <div className="sf-home-map3d-detail-top">
              <div className="sf-home-map3d-detail-copy">
                <div className="sf-home-map3d-detail-status">
                  <span className={"sf-home-map3d-status-dot is-" + selected.status} />
                  {statusLabel(selected)}
                  <small>المحطة {(selectedIndex! + 1).toLocaleString("ar-EG")} من {steps.length.toLocaleString("ar-EG")}</small>
                </div>
                <h4>{selected.title}</h4>
              </div>
              <button className="sf-home-map3d-close" type="button" onClick={onClear} aria-label="إخفاء تفاصيل المهمة">
                <X size={17} />
              </button>
            </div>

            {(selected.category || selected.unitLabel || selected.lessonLabel || selected.durationLabel || selected.dayLabel) && (
              <div className="sf-home-map3d-meta">
                {selected.category && <span>{selected.category}</span>}
                {selected.unitLabel && <span>{selected.unitLabel}</span>}
                {selected.lessonLabel && <span>{selected.lessonLabel}</span>}
                {selected.durationLabel && <span><Clock3 size={12} />{selected.durationLabel}</span>}
                {selected.dayLabel && <span>{selected.dayLabel}</span>}
              </div>
            )}

            {selected.description && <p className="sf-home-map3d-description">{selected.description}</p>}

            {selected.stages && selected.stages.length > 0 && (
              <ol className="sf-home-map3d-stages" aria-label="مراحل تنفيذ المهمة">
                {selected.stages.map((stage, index) => (
                  <li key={stage + index}>
                    <span>{(index + 1).toLocaleString("ar-EG")}</span>
                    <b>{stage}</b>
                  </li>
                ))}
              </ol>
            )}

            <div className="sf-home-map3d-detail-actions">
              {selected.href ? (
                <a href={selected.href} className="sf-home-map3d-open">
                  افتح الدرس <ArrowLeft size={15} />
                </a>
              ) : (
                <span className="sf-home-map3d-no-link">تفاصيل المهمة من خطتك اليومية</span>
              )}
              {currentIndex >= 0 && selectedIndex !== currentIndex && (
                <button type="button" className="sf-home-map3d-current" onClick={() => onSelect(currentIndex)}>
                  انتقل للخطوة الحالية <ArrowLeft size={13} />
                </button>
              )}
            </div>
          </motion.section>
        ) : (
          <motion.div
            key="map-empty-selection"
            className="sf-home-map3d-selection-hint"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <span>اختر إحدى المحطات لعرض تفاصيل المهمة ومراحل تنفيذها.</span>
            <button type="button" onClick={() => onSelect(Math.max(0, currentIndex))}>
              <RotateCcw size={14} /> العودة للمهمة الحالية
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
