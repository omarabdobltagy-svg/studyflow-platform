import * as THREE from "three";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, Clock3, Maximize2, RotateCcw, X, ZoomIn, ZoomOut } from "lucide-react";
import { buildExecutionWaypoints, calculateMapPinchZoom, getFiniteMapLaneOffset } from "@/lib/home-study-map";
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
  subjectId?: string;
  subjectLabel?: string;
  branchId?: string;
  branchLabel?: string;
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
  platformMaterial: THREE.MeshStandardMaterial;
  haloMaterial: THREE.MeshBasicMaterial;
  coreMaterial: THREE.MeshStandardMaterial;
  phase: number;
};

type RouteBranch = {
  key: string;
  label: string;
  indices: number[];
  side: -1 | 1;
};

const STATE_COPY = {
  completed: "مكتملة",
  current: "المهمة الحالية",
  upcoming: "مهمة قادمة",
} as const;

const STATE_COLORS = {
  completed: 0x9aa477,
  current: 0xe2c17d,
  upcoming: 0x827f76,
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
    curveSegments: 8,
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
  const markerOverlayRef = useRef<HTMLDivElement>(null);
  const selectedWaypointIndexRef = useRef(-1);
  const renderNowRef = useRef<(() => void) | null>(null);
  const sceneWaypoints = useMemo(() => buildExecutionWaypoints(steps, 8), [steps]);
  const routeBranches = useMemo<RouteBranch[]>(() => {
    const groups = new Map<string, { label: string; indices: number[] }>();
    steps.forEach((step, index) => {
      const key = step.branchId
        ? (step.subjectId || "subject") + "::" + step.branchId
        : step.category
          ? "category::" + step.category
          : step.subjectLabel
            ? "subject::" + step.subjectLabel
            : step.unitLabel
              ? "unit::" + step.unitLabel
              : "daily::general";
      const label = step.branchLabel || step.category || step.subjectLabel || step.unitLabel || "مسار اليوم";
      const existing = groups.get(key);
      if (existing) existing.indices.push(index);
      else groups.set(key, { label, indices: [index] });
    });
    return Array.from(groups.entries()).map(([key, group], index) => ({
      key,
      label: group.label,
      indices: group.indices,
      side: index % 2 === 0 ? -1 : 1,
    }));
  }, [steps]);
  const [webglState, setWebglState] = useState<"pending" | "ready" | "unavailable">("pending");
  const [webglRetryNonce, setWebglRetryNonce] = useState(0);
  const [viewMode, setViewMode] = useState<"map" | "route">("map");
  const [isExpanded, setIsExpanded] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(1);
  const zoomFactorRef = useRef(1);
  const worldRotationRef = useRef({ x: 0, y: 0 });
  const fittedDistanceRef = useRef(0);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const worldRef = useRef<THREE.Group | null>(null);
  const requestRenderMapRef = useRef<() => void>(() => {});
  const expandedCloseRef = useRef<HTMLButtonElement>(null);
  const expandButtonRef = useRef<HTMLButtonElement>(null);
  const selectedWaypointIndex = selectedIndex !== null && selectedIndex >= 0 && selectedIndex < steps.length
    ? selectedIndex
    : -1;
  const selected = selectedIndex === null ? null : steps[selectedIndex] ?? null;
  const currentIndex = steps.findIndex(step => step.status === "current");

  useEffect(() => {
    if (!isExpanded) return;
    const previousActive = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const frame = window.requestAnimationFrame(() => expandedCloseRef.current?.focus());
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setIsExpanded(false);
        return;
      }
      if (event.key !== "Tab") return;
      const dialog = expandedCloseRef.current?.closest<HTMLElement>(".sf-home-map3d");
      if (!dialog) return;
      const focusable = Array.from(dialog.querySelectorAll<HTMLElement>('button:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])'));
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousActive?.focus({ preventScroll: true });
    };
  }, [isExpanded]);
  const selectTask = (index: number) => {
    if (index < 0 || index >= steps.length) return;
    onSelect(index);
  };

  const setMapZoom = (nextZoom: number) => {
    const safeZoom = THREE.MathUtils.clamp(nextZoom, 0.72, 1.55);
    zoomFactorRef.current = safeZoom;
    setZoomLevel(safeZoom);
    const camera = cameraRef.current;
    const baseDistance = fittedDistanceRef.current;
    if (!camera || !baseDistance) return;
    const distance = baseDistance / safeZoom;
    camera.position.set(0, distance * 0.58, distance);
    camera.lookAt(0, 0.015, 0);
    camera.updateProjectionMatrix();
    requestRenderMapRef.current();
  };

  const resetMapView = () => {
    worldRef.current?.rotation.set(0, 0, 0);
    worldRotationRef.current = { x: 0, y: 0 };
    setMapZoom(1);
  };

  useEffect(() => {
    selectedWaypointIndexRef.current = selectedWaypointIndex;
    renderNowRef.current?.();
  }, [selectedIndex, selectedWaypointIndex]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (viewMode !== "map" || !canvas || !stage || sceneWaypoints.length === 0) return;
    setWebglState("pending");

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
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
    scene.fog = new THREE.FogExp2(0x090c0e, 0.018);
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
    const world = new THREE.Group();
    world.rotation.set(worldRotationRef.current.x, worldRotationRef.current.y, 0);
    cameraRef.current = camera;
    worldRef.current = world;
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

    scene.add(new THREE.HemisphereLight(0xe7dcc4, 0x111416, 1.25));
    const keyLight = new THREE.DirectionalLight(0xffe5b4, 2.25);
    keyLight.position.set(-5.5, 10, 7.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 28;
    keyLight.shadow.camera.left = -7;
    keyLight.shadow.camera.right = 7;
    keyLight.shadow.camera.top = 8;
    keyLight.shadow.camera.bottom = -8;
    keyLight.shadow.bias = -0.00018;
    scene.add(keyLight);
    const rimLight = new THREE.PointLight(0xd8b66f, 15, 23, 2);
    rimLight.position.set(4.4, 4.8, -3.8);
    scene.add(rimLight);
    const fillLight = new THREE.PointLight(0xa5b38a, 8, 19, 2);
    fillLight.position.set(-4.5, 2.8, 4.5);
    scene.add(fillLight);

    const board = new THREE.Mesh(
      addGeometry(roundedPlatform(10.1, 11.05, 0.42, 0.62)),
      addMaterial(new THREE.MeshStandardMaterial({
        color: 0x202326, roughness: 0.48, metalness: 0.58,
      })),
    );
    board.position.set(0, -0.48, 0);
    board.receiveShadow = true;
    world.add(board);

    const boardTop = new THREE.Mesh(
      addGeometry(new THREE.PlaneGeometry(9.82, 10.78)),
      addMaterial(new THREE.MeshStandardMaterial({
        color: 0x111518, roughness: 0.82, metalness: 0.24,
      })),
    );
    boardTop.rotation.x = -Math.PI / 2;
    boardTop.position.y = -0.035;
    boardTop.receiveShadow = true;
    world.add(boardTop);

    const grid = new THREE.GridHelper(10.65, 30, 0xa17d46, 0x47433b);
    grid.position.y = -0.015;
    geometries.push(grid.geometry);
    const gridMaterials = Array.isArray(grid.material) ? grid.material : [grid.material];
    materials.push(...gridMaterials);
    gridMaterials.forEach(material => {
      material.transparent = true;
      material.opacity = 0.14;
    });
    world.add(grid);

    const railMaterial = addMaterial(new THREE.MeshStandardMaterial({
      color: 0xa9854b,
      emissive: 0x48371f,
      emissiveIntensity: 0.38,
      roughness: 0.34,
      metalness: 0.72,
      transparent: true,
      opacity: 0.68,
    }));
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(
        addGeometry(new THREE.BoxGeometry(0.026, 0.02, 10.05)),
        railMaterial,
      );
      rail.position.set(side * 4.83, -0.006, 0);
      world.add(rail);
    }

    const positions: THREE.Vector3[] = new Array(sceneWaypoints.length);
    const branchLabelPositions: THREE.Vector3[] = [];
    const routeStart = new THREE.Vector3(0, 0.075, 4.58);
    const routeFinish = new THREE.Vector3(0, 0.075, -4.58);

    const drawRouteTube = (
      points: THREE.Vector3[],
      color: number,
      radius: number,
      opacity: number,
      glow = false,
    ) => {
      if (points.length < 2) return;
      const curve = new THREE.CatmullRomCurve3(points, false, "centripetal");
      const segments = Math.max(24, points.length * 20);
      const tube = new THREE.Mesh(
        addGeometry(new THREE.TubeGeometry(curve, segments, radius, 12, false)),
        addMaterial(new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: glow ? 0.72 : 0.24,
          roughness: 0.24,
          metalness: 0.76,
          transparent: true,
          opacity,
        })),
      );
      tube.castShadow = true;
      world.add(tube);

      const highlight = new THREE.Mesh(
        addGeometry(new THREE.TubeGeometry(curve, segments, radius * 0.22, 8, false)),
        addMaterial(new THREE.MeshBasicMaterial({
          color: glow ? 0xffe5ae : color,
          transparent: true,
          opacity: glow ? 0.66 : 0.34,
        })),
      );
      highlight.position.y = 0.045;
      world.add(highlight);
    };

    // One illuminated central spine connects the start to the terminal point.
    drawRouteTube([
      routeStart,
      new THREE.Vector3(0, 0.055, 3.35),
      new THREE.Vector3(0, 0.055, 1.7),
      new THREE.Vector3(0, 0.055, 0),
      new THREE.Vector3(0, 0.055, -1.7),
      new THREE.Vector3(0, 0.055, -3.35),
      routeFinish,
    ], 0xc09a59, 0.076, 0.96, true);

    const startPad = new THREE.Mesh(
      addGeometry(new THREE.CylinderGeometry(0.54, 0.7, 0.24, 64)),
      addMaterial(new THREE.MeshStandardMaterial({
        color: 0x4b3b24,
        roughness: 0.22,
        metalness: 0.84,
        emissive: 0xb18442,
        emissiveIntensity: 0.42,
      })),
    );
    startPad.position.set(routeStart.x, 0.05, routeStart.z);
    startPad.castShadow = true;
    startPad.receiveShadow = true;
    world.add(startPad);

    const startRing = new THREE.Mesh(
      addGeometry(new THREE.TorusGeometry(0.46, 0.036, 10, 72)),
      addMaterial(new THREE.MeshStandardMaterial({
        color: 0xffe1a6,
        emissive: 0xc18a39,
        emissiveIntensity: 0.92,
        roughness: 0.18,
        metalness: 0.82,
      })),
    );
    startRing.rotation.x = Math.PI / 2;
    startRing.position.set(routeStart.x, 0.19, routeStart.z);
    world.add(startRing);

    const startCore = new THREE.Mesh(
      addGeometry(new THREE.SphereGeometry(0.145, 32, 24)),
      addMaterial(new THREE.MeshStandardMaterial({
        color: 0xffe8bb,
        emissive: 0xe7ad4e,
        emissiveIntensity: 1.45,
        roughness: 0.16,
        metalness: 0.55,
      })),
    );
    startCore.position.set(routeStart.x, 0.42, routeStart.z);
    world.add(startCore);

    const finishPad = new THREE.Mesh(
      addGeometry(new THREE.CylinderGeometry(0.31, 0.42, 0.12, 56)),
      addMaterial(new THREE.MeshStandardMaterial({
        color: 0x34383a,
        roughness: 0.34,
        metalness: 0.72,
        emissive: 0x777b73,
        emissiveIntensity: 0.18,
      })),
    );
    finishPad.position.set(routeFinish.x, 0.015, routeFinish.z);
    world.add(finishPad);

    const finishRing = new THREE.Mesh(
      addGeometry(new THREE.TorusGeometry(0.32, 0.026, 8, 56)),
      addMaterial(new THREE.MeshBasicMaterial({
        color: 0xc9c2af,
        transparent: true,
        opacity: 0.78,
      })),
    );
    finishRing.rotation.x = Math.PI / 2;
    finishRing.position.set(routeFinish.x, 0.1, routeFinish.z);
    world.add(finishRing);

    const branchSpan = routeBranches.length <= 1 ? 0 : 6 / (routeBranches.length - 1);
    routeBranches.forEach((branch, branchIndex) => {
      const junctionZ = routeBranches.length <= 1 ? 0 : 2.65 - branchIndex * branchSpan;
      const junction = new THREE.Vector3(0, 0.075, junctionZ);
      branchLabelPositions.push(new THREE.Vector3(branch.side * 0.52, 0.62, junctionZ + 0.68));

      const junctionBase = new THREE.Mesh(
        addGeometry(new THREE.CylinderGeometry(0.19, 0.26, 0.12, 48)),
        addMaterial(new THREE.MeshStandardMaterial({
          color: 0x665331,
          emissive: 0x9a783f,
          emissiveIntensity: 0.45,
          roughness: 0.24,
          metalness: 0.82,
        })),
      );
      junctionBase.position.set(0, 0.095, junctionZ);
      world.add(junctionBase);

      const junctionRing = new THREE.Mesh(
        addGeometry(new THREE.TorusGeometry(0.22, 0.025, 8, 52)),
        addMaterial(new THREE.MeshBasicMaterial({
          color: 0xf0d39a,
          transparent: true,
          opacity: 0.86,
        })),
      );
      junctionRing.rotation.x = Math.PI / 2;
      junctionRing.position.set(0, 0.17, junctionZ);
      world.add(junctionRing);

      // Long branches split into short parallel lanes so every task keeps its own node.
      const laneCount = Math.ceil(branch.indices.length / 5);
      for (let lane = 0; lane < laneCount; lane += 1) {
        const laneIndices = branch.indices.slice(lane * 5, lane * 5 + 5);
        const laneSide = (lane % 2 === 0 ? branch.side : -branch.side) as -1 | 1;
        const laneOffset = getFiniteMapLaneOffset(lane, laneCount, 1.18);
        const lanePoints: THREE.Vector3[] = [junction];

        laneIndices.forEach((stepIndex, laneIndex) => {
          const outward = 1.1 + laneIndex * 0.76;
          const z = THREE.MathUtils.clamp(
            junctionZ + laneOffset + Math.sin((laneIndex + 1) * 0.68) * 0.12,
            -4.58,
            4.58,
          );
          const point = new THREE.Vector3(laneSide * outward, 0.075, z);
          positions[stepIndex] = point;
          lanePoints.push(point);
        });

        for (let laneIndex = 0; laneIndex < lanePoints.length - 1; laneIndex += 1) {
          const start = lanePoints[laneIndex];
          const end = lanePoints[laneIndex + 1];
          const taskIndex = laneIndices[Math.min(laneIndex, laneIndices.length - 1)];
          const status = sceneWaypoints[taskIndex]?.status ?? "upcoming";
          drawRouteTube([
            start,
            new THREE.Vector3((start.x + end.x) / 2, 0.055, (start.z + end.z) / 2 + 0.12),
            end,
          ], STATE_COLORS[status], 0.047, status === "upcoming" ? 0.62 : 0.96, status === "current");
        }
      }
    });

    const nodes: SceneNode[] = [];
    sceneWaypoints.forEach((step, index) => {
      const position = positions[index] ?? new THREE.Vector3(0, 0.075, 0);
      const color = STATE_COLORS[step.status];
      const tint = new THREE.Color(color);
      const group = new THREE.Group();
      group.position.set(position.x, 0.025, position.z);
      world.add(group);

      const shadow = new THREE.Mesh(
        addGeometry(new THREE.CylinderGeometry(0.38, 0.48, 0.065, 48)),
        addMaterial(new THREE.MeshBasicMaterial({
          color: 0x000000,
          transparent: true,
          opacity: 0.48,
        })),
      );
      shadow.position.set(0.035, -0.012, -0.03);
      group.add(shadow);

      const platformMaterial = addMaterial(new THREE.MeshStandardMaterial({
        color: step.status === "current" ? 0x4b3924 : step.status === "completed" ? 0x39452f : 0x292f31,
        roughness: 0.23,
        metalness: 0.82,
        emissive: tint.clone().multiplyScalar(0.18),
        emissiveIntensity: step.status === "current" ? 0.92 : 0.28,
      }));
      const platform = new THREE.Mesh(
        addGeometry(new THREE.CylinderGeometry(0.31, 0.39, 0.2, 56)),
        platformMaterial,
      );
      platform.position.y = 0.075;
      platform.castShadow = true;
      platform.receiveShadow = true;
      group.add(platform);

      const topPlate = new THREE.Mesh(
        addGeometry(new THREE.CylinderGeometry(0.265, 0.32, 0.038, 56)),
        addMaterial(new THREE.MeshStandardMaterial({
          color: 0x15191b,
          roughness: 0.2,
          metalness: 0.88,
        })),
      );
      topPlate.position.y = 0.19;
      topPlate.receiveShadow = true;
      group.add(topPlate);

      const trim = new THREE.Mesh(
        addGeometry(new THREE.TorusGeometry(0.252, 0.022, 9, 56)),
        addMaterial(new THREE.MeshStandardMaterial({
          color,
          emissive: tint.clone().multiplyScalar(0.86),
          emissiveIntensity: step.status === "current" ? 1.42 : 0.48,
          roughness: 0.17,
          metalness: 0.84,
        })),
      );
      trim.rotation.x = Math.PI / 2;
      trim.position.y = 0.22;
      group.add(trim);

      const haloMaterial = addMaterial(new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: step.status === "current" ? 0.82 : 0.22,
        depthWrite: false,
      }));
      const halo = new THREE.Mesh(
        addGeometry(new THREE.TorusGeometry(0.43, 0.013, 7, 64)),
        haloMaterial,
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 0.23;
      group.add(halo);

      const stem = new THREE.Mesh(
        addGeometry(new THREE.CylinderGeometry(0.008, 0.014, 0.12, 12)),
        addMaterial(new THREE.MeshStandardMaterial({
          color,
          emissive: tint,
          emissiveIntensity: 0.92,
          roughness: 0.18,
          metalness: 0.8,
        })),
      );
      stem.position.y = 0.3;
      group.add(stem);

      const coreMaterial = addMaterial(new THREE.MeshStandardMaterial({
        color: tint,
        emissive: tint,
        emissiveIntensity: step.status === "current" ? 1.58 : 0.55,
        roughness: 0.14,
        metalness: 0.56,
      }));
      const core = new THREE.Mesh(
        addGeometry(new THREE.SphereGeometry(0.105, 32, 24)),
        coreMaterial,
      );
      core.position.y = 0.385;
      core.castShadow = true;
      group.add(core);

      const pulse = new THREE.Mesh(
        addGeometry(new THREE.SphereGeometry(0.18, 24, 18)),
        addMaterial(new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: step.status === "current" ? 0.16 : 0.06,
          depthWrite: false,
        })),
      );
      pulse.position.y = 0.385;
      group.add(pulse);

      nodes.push({
        group, core, halo, pulse, platformMaterial, haloMaterial, coreMaterial,
        phase: index * 0.72,
      });
    });

    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.16;
    renderer.shadowMap.enabled = true;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const compactScene = window.matchMedia("(max-width: 600px)").matches;
    renderer.shadowMap.enabled = !compactScene;
    let disposed = false;
    let inViewport = true;
    let pageVisible = document.visibilityState !== "hidden";
    let animationFrame = 0;
    let lastFrame = 0;
    let lastSelection: number | null = null;
    let requestRender: () => void = () => {};

    const updateOverlayMarkers = () => {
      const overlay = markerOverlayRef.current;
      if (!overlay) return;
      const project = (localPoint: THREE.Vector3, height = 0.45) => {
        const point = localPoint.clone();
        point.y += height;
        point.applyMatrix4(world.matrixWorld);
        point.project(camera);
        return {
          left: (point.x * 0.5 + 0.5) * 100,
          top: (-point.y * 0.5 + 0.5) * 100,
          visible: point.z > -1 && point.z < 1 && Math.abs(point.x) < 1.08 && Math.abs(point.y) < 1.08,
        };
      };

      overlay.querySelectorAll<HTMLElement>("[data-route-index]").forEach(element => {
        const index = Number(element.dataset.routeIndex);
        const node = nodes[index];
        if (!node) return;
        const projected = project(node.group.position);
        element.style.left = projected.left + "%";
        element.style.top = projected.top + "%";
        element.style.opacity = projected.visible ? "1" : "0";
      });

      overlay.querySelectorAll<HTMLElement>("[data-route-branch-index]").forEach(element => {
        const index = Number(element.dataset.routeBranchIndex);
        const position = branchLabelPositions[index];
        if (!position) return;
        const projected = project(position, 0);
        element.style.left = projected.left + "%";
        element.style.top = projected.top + "%";
        element.style.opacity = projected.visible ? "1" : "0";
      });

      const startMarker = overlay.querySelector<HTMLElement>("[data-route-start]");
      if (startMarker) {
        const projected = project(routeStart, 0.68);
        startMarker.style.left = projected.left + "%";
        startMarker.style.top = projected.top + "%";
        startMarker.style.opacity = projected.visible ? "1" : "0";
      }
      const finishMarker = overlay.querySelector<HTMLElement>("[data-route-finish]");
      if (finishMarker) {
        const projected = project(routeFinish, 0.36);
        finishMarker.style.left = projected.left + "%";
        finishMarker.style.top = projected.top + "%";
        finishMarker.style.opacity = projected.visible ? "1" : "0";
      }
    };

    const renderScene = (time: number) => {
      if (disposed) return;
      camera.updateMatrixWorld();
      world.updateMatrixWorld(true);

      const activeSelection = selectedWaypointIndexRef.current;
      if (activeSelection !== lastSelection) {
        nodes.forEach((node, index) => {
          const selected = index === activeSelection;
          const status = sceneWaypoints[index].status;
          node.group.scale.setScalar(selected ? 1.055 : 1);
          node.haloMaterial.opacity = selected ? 0.9 : status === "current" ? 0.62 : 0.2;
          node.platformMaterial.emissiveIntensity = selected ? 0.98 : status === "current" ? 0.78 : 0.25;
          node.coreMaterial.emissiveIntensity = selected ? 1.65 : status === "current" ? 1.25 : 0.48;
        });
        lastSelection = activeSelection;
      }

      if (!reduceMotion) {
        nodes.forEach((node, index) => {
          const active = index === selectedWaypointIndexRef.current || sceneWaypoints[index].status === "current";
          node.core.position.y = 0.385 + Math.sin(time * 0.001 + node.phase) * (active ? 0.027 : 0.012);
          node.pulse.scale.setScalar(1 + (Math.sin(time * 0.00125 + node.phase) + 1) * (active ? 0.105 : 0.05));
          node.halo.rotation.z = time * 0.00012 + node.phase;
        });
        rimLight.position.x = 4.4 + Math.sin(time * 0.00035) * 0.35;
      }

      world.updateMatrixWorld(true);
      updateOverlayMarkers();
      renderer.render(scene, camera);
    };

    const stopAnimation = () => {
      if (animationFrame) {
        window.cancelAnimationFrame(animationFrame);
        animationFrame = 0;
      }
    };

    const animate = (time: number) => {
      animationFrame = 0;
      if (disposed || reduceMotion || !inViewport || !pageVisible) return;
      if (time - lastFrame >= 33) {
        renderScene(time);
        lastFrame = time;
      }
      animationFrame = window.requestAnimationFrame(animate);
    };

    const wakeAnimation = () => {
      if (disposed || !inViewport || !pageVisible) return;
      if (reduceMotion) renderScene(performance.now());
      else if (!animationFrame) animationFrame = window.requestAnimationFrame(animate);
    };

    requestRender = wakeAnimation;
    requestRenderMapRef.current = () => requestRender();
    renderNowRef.current = () => renderScene(performance.now());

    const resize = () => {
      const width = Math.max(1, stage.clientWidth);
      const height = Math.max(1, stage.clientHeight);
      const compact = width < 600;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, compact ? 1.34 : 1.7));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.fov = compact ? 38 : 35;
      const verticalHalfFov = (camera.fov * Math.PI) / 360;
      const horizontalHalfFov = Math.atan(Math.tan(verticalHalfFov) * (width / height));
      const fitByHeight = (11.05 / 2) / Math.tan(verticalHalfFov);
      const fitByWidth = (10.1 / 2) / Math.tan(horizontalHalfFov);
      const fitDistance = Math.max(fitByHeight, fitByWidth) * 1.34;
      fittedDistanceRef.current = fitDistance;
      const zoomedDistance = fitDistance / zoomFactorRef.current;
      camera.position.set(0, zoomedDistance * 0.58, zoomedDistance);
      camera.lookAt(0, 0.015, 0);
      camera.updateProjectionMatrix();
      updateOverlayMarkers();
      requestRender();
    };

    const activePointers = new Map<number, { x: number; y: number }>();
    let dragPointerId: number | null = null;
    let dragStartX = 0;
    let dragStartY = 0;
    let startRotationX = world.rotation.x;
    let startRotationY = world.rotation.y;
    let pinchStartDistance = 0;
    let pinchStartZoom = zoomFactorRef.current;
    const pointerDistance = () => {
      const points = Array.from(activePointers.values());
      return points.length < 2 ? 0 : Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
    };
    const beginSinglePointerDrag = () => {
      const first = activePointers.entries().next().value as [number, { x: number; y: number }] | undefined;
      if (!first) { dragPointerId = null; return; }
      dragPointerId = first[0];
      dragStartX = first[1].x;
      dragStartY = first[1].y;
      startRotationX = world.rotation.x;
      startRotationY = world.rotation.y;
    };
    const onPointerDown = (event: PointerEvent) => {
      activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      try { canvas.setPointerCapture(event.pointerId); } catch { /* pointer may already be cancelled */ }
      if (activePointers.size === 1) beginSinglePointerDrag();
      else if (activePointers.size === 2) {
        dragPointerId = null;
        pinchStartDistance = pointerDistance();
        pinchStartZoom = zoomFactorRef.current;
      }
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!activePointers.has(event.pointerId)) return;
      activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (activePointers.size >= 2 && pinchStartDistance > 0) {
        const nextZoom = calculateMapPinchZoom(pinchStartZoom, pinchStartDistance, pointerDistance());
        if (Math.abs(nextZoom - zoomFactorRef.current) >= 0.004) setMapZoom(nextZoom);
        return;
      }
      if (dragPointerId !== event.pointerId || activePointers.size !== 1) return;
      const dx = event.clientX - dragStartX;
      const dy = event.clientY - dragStartY;
      world.rotation.y = THREE.MathUtils.clamp(startRotationY + dx * 0.0025, -0.36, 0.36);
      world.rotation.x = THREE.MathUtils.clamp(startRotationX + dy * 0.0014, -0.12, 0.1);
      worldRotationRef.current = { x: world.rotation.x, y: world.rotation.y };
      requestRender();
    };
    const onPointerFinished = (event: PointerEvent) => {
      activePointers.delete(event.pointerId);
      if (activePointers.size < 2) pinchStartDistance = 0;
      if (activePointers.size === 1) beginSinglePointerDrag();
      else dragPointerId = null;
    };
    const onVisibilityChange = () => {
      pageVisible = document.visibilityState !== "hidden";
      if (pageVisible) wakeAnimation();
      else stopAnimation();
    };
    const onContextLost = (event: Event) => {
      event.preventDefault();
      stopAnimation();
      setWebglState("unavailable");
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerFinished);
    canvas.addEventListener("pointercancel", onPointerFinished);
    canvas.addEventListener("lostpointercapture", onPointerFinished);
    canvas.addEventListener("webglcontextlost", onContextLost);
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", onVisibilityChange);

    const resizeObserver = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    resizeObserver?.observe(stage);

    const intersectionObserver = typeof IntersectionObserver !== "undefined"
      ? new IntersectionObserver(entries => {
          inViewport = Boolean(entries[0]?.isIntersecting);
          if (inViewport) wakeAnimation();
          else stopAnimation();
        }, { rootMargin: "120px 0px" })
      : null;
    intersectionObserver?.observe(stage);

    resize();
    renderScene(performance.now());
    setWebglState("ready");
    if (!reduceMotion && inViewport && pageVisible) wakeAnimation();

    return () => {
      disposed = true;
      stopAnimation();
      renderNowRef.current = null;
      requestRenderMapRef.current = () => {};
      cameraRef.current = null;
      worldRef.current = null;
      fittedDistanceRef.current = 0;
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerFinished);
      canvas.removeEventListener("pointercancel", onPointerFinished);
      canvas.removeEventListener("lostpointercapture", onPointerFinished);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      geometries.forEach(geometry => geometry.dispose());
      [...new Set(materials)].forEach(material => material.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
    };
  }, [sceneWaypoints, routeBranches, viewMode, webglRetryNonce]);

  const doneCount = steps.filter(step => step.status === "completed").length;

  const mapView = (
    <section
      className={"sf-home-map3d" + (isExpanded ? " is-expanded" : "")}
      aria-label="خريطة مهام اليوم ثلاثية الأبعاد"
      role={isExpanded ? "dialog" : undefined}
      aria-modal={isExpanded ? true : undefined}
      data-map-expanded={isExpanded ? "true" : "false"}
    >
      {isExpanded && (
        <div className="sf-home-map3d-expanded-bar">
          <div>
            <strong>الخريطة الكاملة</strong>
            <span>المسار محدود ويعرض جميع الفروع والمهام في مساحة واحدة</span>
          </div>
          {viewMode === "map" && (
            <div className="sf-home-map3d-zoom-controls" role="group" aria-label="التحكم في تكبير الخريطة">
              <button type="button" onClick={() => setMapZoom(zoomFactorRef.current - 0.12)} aria-label="تصغير الخريطة"><ZoomOut size={16} /></button>
              <span>{Math.round(zoomLevel * 100).toLocaleString("ar-EG")}%</span>
              <button type="button" onClick={() => setMapZoom(zoomFactorRef.current + 0.12)} aria-label="تكبير الخريطة"><ZoomIn size={16} /></button>
              <button type="button" className="is-reset" onClick={resetMapView}><RotateCcw size={14} /> إعادة الضبط</button>
            </div>
          )}
          <button ref={expandedCloseRef} type="button" className="sf-home-map3d-expanded-close" onClick={() => setIsExpanded(false)}>
            <X size={16} /> إغلاق
          </button>
        </div>
      )}
      <div className="sf-home-map3d-stage" ref={stageRef}>
        <div className="sf-home-map3d-stage-heading">
          <div>
            <span className="sf-home-map3d-kicker">SIE / STUDY ROUTE</span>
            <strong>مسار التنفيذ</strong>
          </div>
          <div className="sf-home-map3d-heading-actions">
            <span className="sf-home-map3d-stage-counter">
              {doneCount.toLocaleString("ar-EG")} / {steps.length.toLocaleString("ar-EG")} مهام مكتملة
            </span>
            <button
              ref={expandButtonRef}
              type="button"
              className="sf-home-map3d-expand"
              onClick={() => setIsExpanded(true)}
              disabled={steps.length === 0}
              aria-haspopup="dialog"
              aria-expanded={isExpanded}
              aria-label="عرض الخريطة كاملة"
            >
              <Maximize2 size={15} /> عرض الخريطة كاملة
            </button>
            <div className="sf-home-map3d-view-switch" role="group" aria-label="اختيار طريقة عرض مسار التنفيذ">
              <button type="button" aria-pressed={viewMode === "map"} className={viewMode === "map" ? "is-active" : ""}
                onClick={() => setViewMode("map")}>الخريطة ثلاثية الأبعاد</button>
              <button type="button" aria-pressed={viewMode === "route"} className={viewMode === "route" ? "is-active" : ""}
                onClick={() => setViewMode("route")}>قائمة المسار</button>
            </div>
          </div>
        </div>

        {viewMode === "map" && webglState !== "unavailable" ? (
          <>
            <canvas ref={canvasRef} className="sf-home-map3d-canvas" aria-hidden="true" />
            <div className="sf-home-map3d-nodes" ref={markerOverlayRef} aria-label="الفروع والمهام في مسار اليوم">
              <div className="sf-home-map3d-start-marker" data-route-start>نقطة البداية</div>
              {routeBranches.map((branch, index) => (
                <span key={branch.key} className="sf-home-map3d-branch-label" data-route-branch-index={index}>{branch.label}</span>
              ))}
              <div className="sf-home-map3d-finish-marker" data-route-finish>نهاية المسار</div>
              {sceneWaypoints.map((waypoint, index) => (
                <button
                  key={waypoint.id}
                  type="button"
                  data-route-index={index}
                  className={"sf-home-map3d-node is-" + waypoint.status + (selectedWaypointIndex === index ? " is-selected" : "")}
                  onClick={() => selectTask(index)}
                  aria-pressed={selectedWaypointIndex === index}
                  aria-label={"المهمة " + (index + 1).toLocaleString("ar-EG") + ": " + waypoint.title + "، " + statusLabel(waypoint)}
                  title={waypoint.title}
                >
                  <span className="sf-home-map3d-node-index">
                    {waypoint.status === "completed" ? <Check size={13} /> : (index + 1).toLocaleString("ar-EG", { useGrouping: false })}
                  </span>
                  <span className="sf-home-map3d-node-copy" aria-hidden="true">
                    <b>{waypoint.title}</b>
                    <small>{statusLabel(waypoint)}</small>
                  </span>
                </button>
              ))}
            </div>
          </>
        ) : (
          <div className="sf-home-map3d-fallback">
            <p>{viewMode === "map"
              ? "تعذّر تشغيل العرض ثلاثي الأبعاد على هذا المتصفح. استخدم قائمة التنفيذ للوصول إلى كل خطوة وتفاصيلها."
              : "قائمة التنفيذ تعرض نفس خطوات خطة اليوم، ويمكنك اختيار أي خطوة لعرض تفاصيلها."}</p>
            {viewMode === "map" && (
              <button type="button" className="sf-home-map3d-webgl-retry" onClick={() => {
                setWebglState("pending");
                setWebglRetryNonce(value => value + 1);
              }}>
                إعادة محاولة تشغيل الخريطة ثلاثية الأبعاد
              </button>
            )}
            <div>
              {steps.map((step, index) => (
                <button key={step.id} type="button" onClick={() => selectTask(index)}
                  aria-pressed={selectedIndex === index}
                  className={"is-" + step.status + (selectedIndex === index ? " is-selected" : "")}>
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
          <small>{viewMode === "map" && webglState === "ready" ? "ابدأ من نقطة البداية · الفروع تربط كل مجموعة بمهامها · اضغط على رقم المهمة للتفاصيل" : "اختر مهمة من القائمة لعرض تفاصيلها"}</small>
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
                  <small>المهمة {(selectedIndex! + 1).toLocaleString("ar-EG")} من {steps.length.toLocaleString("ar-EG")}</small>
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
                  افتح الدرس المرتبط بالمهمة <ArrowLeft size={15} />
                </a>
              ) : (
                <span className="sf-home-map3d-no-link">لا يوجد رابط درس مباشر لهذه المهمة؛ تفاصيلها محفوظة في الخطة.</span>
              )}
              {currentIndex >= 0 && selectedIndex !== currentIndex && (
                <button type="button" className="sf-home-map3d-current" onClick={() => selectTask(currentIndex)}>
                  عرض المهمة الحالية <ArrowLeft size={13} />
                </button>
              )}
            </div>
          </motion.section>
        ) : steps.length > 0 ? (
          <motion.div
            key="map-empty-selection"
            className="sf-home-map3d-selection-hint"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <span>اختر مهمة من الخريطة لعرض اسمها وتفاصيلها وحالتها.</span>
            {currentIndex >= 0 && <button type="button" onClick={() => selectTask(currentIndex)}>
              <RotateCcw size={14} /> عرض المهمة الحالية
            </button>}
          </motion.div>
        ) : (
          <div className="sf-home-map3d-selection-hint is-empty" role="status">
            <span>لا توجد خطوات في خطة اليوم حتى الآن.</span>
          </div>
        )}
      </AnimatePresence>
    </section>
  );
  return mapView;
}
