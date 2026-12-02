import * as THREE from "three";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, Clock3, RotateCcw, X } from "lucide-react";
import { buildExecutionWaypoints } from "@/lib/home-study-map";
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
  platformMaterial: THREE.MeshStandardMaterial;
  haloMaterial: THREE.MeshBasicMaterial;
  coreMaterial: THREE.MeshStandardMaterial;
  phase: number;
};

type ProjectedMarker = {
  index: number;
  x: number;
  y: number;
  button: HTMLButtonElement;
};

const STATE_COPY = {
  completed: "مكتملة",
  current: "الخطوة الحالية",
  upcoming: "قادمة",
} as const;

const STATE_COLORS = {
  completed: 0x9aa477,
  current: 0xe2c17d,
  upcoming: 0x827f76,
} as const;

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), Math.max(min, max));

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
  const nodeButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const selectedWaypointIndexRef = useRef(-1);
  const renderNowRef = useRef<(() => void) | null>(null);
  const sceneWaypoints = useMemo(() => buildExecutionWaypoints(steps, 8), [steps]);
  const [webglState, setWebglState] = useState<"pending" | "ready" | "unavailable">("pending");
  const [viewMode, setViewMode] = useState<"map" | "route">("map");
  const [selectedClusterStart, setSelectedClusterStart] = useState<number | null>(null);
  const selectedWaypointIndex = selectedIndex === null
    ? -1
    : sceneWaypoints.findIndex(waypoint => selectedIndex >= waypoint.startIndex && selectedIndex <= waypoint.endIndex);
  const selected = selectedIndex === null ? null : steps[selectedIndex] ?? null;
  const selectedCluster = selectedClusterStart !== null && selectedIndex === selectedClusterStart
    ? sceneWaypoints.find(waypoint => waypoint.startIndex === selectedClusterStart && waypoint.count > 1) ?? null
    : null;
  const currentIndex = steps.findIndex(step => step.status === "current");
  const currentWaypointIndex = sceneWaypoints.findIndex(waypoint =>
    currentIndex >= waypoint.startIndex && currentIndex <= waypoint.endIndex
  );

  const selectWaypoint = (waypointIndex: number) => {
    const waypoint = sceneWaypoints[waypointIndex];
    if (!waypoint) return;
    setSelectedClusterStart(waypoint.count > 1 ? waypoint.startIndex : null);
    onSelect(waypoint.startIndex);
  };
  const selectTask = (index: number) => {
    setSelectedClusterStart(null);
    onSelect(index);
  };

  useEffect(() => {
    selectedWaypointIndexRef.current = selectedWaypointIndex;
    if (selectedIndex !== selectedClusterStart) setSelectedClusterStart(null);
    renderNowRef.current?.();
  }, [selectedIndex, selectedClusterStart, selectedWaypointIndex]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (viewMode !== "map" || !canvas || !stage || sceneWaypoints.length === 0) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: window.devicePixelRatio <= 1.25 && window.innerWidth > 680,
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
    scene.fog = new THREE.FogExp2(0x0a0c0e, 0.022);
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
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

    scene.add(new THREE.HemisphereLight(0xe7dcc4, 0x111416, 1.25));
    const keyLight = new THREE.DirectionalLight(0xffe5b4, 2.25);
    keyLight.position.set(-5.5, 10, 7.5);
    scene.add(keyLight);
    const rimLight = new THREE.PointLight(0xd8b66f, 13, 20, 2);
    rimLight.position.set(4.4, 4.5, -3.8);
    scene.add(rimLight);
    const fillLight = new THREE.PointLight(0x929d73, 6, 17, 2);
    fillLight.position.set(-4.5, 2.8, 4.5);
    scene.add(fillLight);

    const board = new THREE.Mesh(
      addGeometry(roundedPlatform(9.15, 10.75, 0.34, 0.5)),
      addMaterial(new THREE.MeshStandardMaterial({
        color: 0x202326, roughness: 0.48, metalness: 0.58,
      })),
    );
    board.position.set(0, -0.42, 0);
    world.add(board);

    const boardTop = new THREE.Mesh(
      addGeometry(new THREE.PlaneGeometry(8.88, 10.48)),
      addMaterial(new THREE.MeshStandardMaterial({
        color: 0x111518, roughness: 0.82, metalness: 0.24,
      })),
    );
    boardTop.rotation.x = -Math.PI / 2;
    boardTop.position.y = -0.03;
    world.add(boardTop);

    const grid = new THREE.GridHelper(10.25, 24, 0x816b43, 0x393a35);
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
      rail.position.set(side * 4.36, -0.006, 0);
      world.add(rail);
    }

    const positions = sceneWaypoints.map((_, index) => {
      const progress = sceneWaypoints.length <= 1 ? 0.5 : index / (sceneWaypoints.length - 1);
      return new THREE.Vector3(Math.sin(index * 1.08) * 1.36, 0.06, 4.15 - progress * 8.3);
    });

    for (let index = 0; index < positions.length - 1; index += 1) {
      const first = sceneWaypoints[index].status;
      const second = sceneWaypoints[index + 1].status;
      const segmentStatus = first === "completed" && second === "completed"
        ? "completed"
        : first === "current" || second === "current"
          ? "current"
          : "upcoming";
      const color = STATE_COLORS[segmentStatus];
      const a = positions[index];
      const b = positions[index + 1];
      const mid = new THREE.Vector3((a.x + b.x) / 2, 0.025, (a.z + b.z) / 2);
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(a.x, 0.025, a.z),
        mid,
        new THREE.Vector3(b.x, 0.025, b.z),
      ], false, "centripetal");

      const segment = new THREE.Mesh(
        addGeometry(new THREE.TubeGeometry(curve, 30, 0.043, 8, false)),
        addMaterial(new THREE.MeshStandardMaterial({
          color,
          emissive: color,
          emissiveIntensity: segmentStatus === "current" ? 0.42 : 0.16,
          roughness: 0.34,
          metalness: 0.58,
          transparent: true,
          opacity: segmentStatus === "upcoming" ? 0.62 : 0.96,
        })),
      );
      world.add(segment);

      const highlight = new THREE.Mesh(
        addGeometry(new THREE.TubeGeometry(curve, 30, 0.011, 6, false)),
        addMaterial(new THREE.MeshBasicMaterial({
          color: segmentStatus === "current" ? 0xf2dba7 : color,
          transparent: true,
          opacity: segmentStatus === "upcoming" ? 0.24 : 0.5,
        })),
      );
      highlight.position.y = 0.032;
      world.add(highlight);
    }

    const nodes: SceneNode[] = [];
    sceneWaypoints.forEach((step, index) => {
      const position = positions[index];
      const color = STATE_COLORS[step.status];
      const tint = new THREE.Color(color);
      const group = new THREE.Group();
      group.position.set(position.x, 0.025, position.z);
      world.add(group);

      const shadow = new THREE.Mesh(
        addGeometry(new THREE.CylinderGeometry(0.82, 0.94, 0.06, 40)),
        addMaterial(new THREE.MeshBasicMaterial({
          color: 0x000000, transparent: true, opacity: 0.34,
        })),
      );
      shadow.position.set(0.04, -0.012, -0.04);
      group.add(shadow);

      const platformMaterial = addMaterial(new THREE.MeshStandardMaterial({
        color: step.status === "current" ? 0x393020 : step.status === "completed" ? 0x2c3326 : 0x282b2c,
        roughness: 0.36,
        metalness: 0.68,
        emissive: tint.clone().multiplyScalar(0.16),
        emissiveIntensity: step.status === "current" ? 0.75 : 0.22,
      }));
      const platform = new THREE.Mesh(
        addGeometry(roundedPlatform(1.86, 1.02, 0.19, 0.2)),
        platformMaterial,
      );
      group.add(platform);

      const topPlate = new THREE.Mesh(
        addGeometry(roundedPlatform(1.69, 0.85, 0.045, 0.17)),
        addMaterial(new THREE.MeshStandardMaterial({
          color: 0x171b1d, roughness: 0.3, metalness: 0.76,
        })),
      );
      topPlate.position.y = 0.19;
      group.add(topPlate);

      const trim = new THREE.Mesh(
        addGeometry(new THREE.TorusGeometry(0.53, 0.023, 8, 48)),
        addMaterial(new THREE.MeshStandardMaterial({
          color,
          emissive: tint.clone().multiplyScalar(0.72),
          emissiveIntensity: step.status === "current" ? 1.1 : 0.36,
          roughness: 0.25,
          metalness: 0.7,
        })),
      );
      trim.rotation.x = Math.PI / 2;
      trim.position.y = 0.265;
      group.add(trim);

      const haloMaterial = addMaterial(new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: step.status === "current" ? 0.78 : 0.22,
        depthWrite: false,
      }));
      const halo = new THREE.Mesh(
        addGeometry(new THREE.TorusGeometry(0.72, 0.014, 6, 56)),
        haloMaterial,
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 0.275;
      group.add(halo);

      const stem = new THREE.Mesh(
        addGeometry(new THREE.CylinderGeometry(0.012, 0.018, 0.2, 10)),
        addMaterial(new THREE.MeshStandardMaterial({
          color, emissive: tint, emissiveIntensity: 0.72,
          roughness: 0.3, metalness: 0.6,
        })),
      );
      stem.position.y = 0.39;
      group.add(stem);

      const coreMaterial = addMaterial(new THREE.MeshStandardMaterial({
        color: tint,
        emissive: tint,
        emissiveIntensity: step.status === "current" ? 1.2 : 0.44,
        roughness: 0.2,
        metalness: 0.48,
      }));
      const core = new THREE.Mesh(
        addGeometry(new THREE.SphereGeometry(0.14, 24, 18)),
        coreMaterial,
      );
      core.position.y = 0.52;
      group.add(core);

      const pulse = new THREE.Mesh(
        addGeometry(new THREE.SphereGeometry(0.24, 18, 14)),
        addMaterial(new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: step.status === "current" ? 0.11 : 0.045,
          depthWrite: false,
        })),
      );
      pulse.position.y = 0.52;
      group.add(pulse);

      nodes.push({
        group, core, halo, pulse, platformMaterial, haloMaterial, coreMaterial,
        phase: index * 0.76,
      });
    });

    if (positions.length > 1) {
      const startRing = new THREE.Mesh(
        addGeometry(new THREE.TorusGeometry(0.18, 0.024, 7, 32)),
        addMaterial(new THREE.MeshBasicMaterial({
          color: STATE_COLORS.completed, transparent: true, opacity: 0.8,
        })),
      );
      startRing.rotation.x = Math.PI / 2;
      startRing.position.set(positions[0].x, 0.075, positions[0].z + 0.78);
      world.add(startRing);

      const endRing = new THREE.Mesh(
        addGeometry(new THREE.TorusGeometry(0.18, 0.024, 7, 32)),
        addMaterial(new THREE.MeshBasicMaterial({
          color: STATE_COLORS.current, transparent: true, opacity: 0.8,
        })),
      );
      endRing.rotation.x = Math.PI / 2;
      endRing.position.set(positions[positions.length - 1].x, 0.075, positions[positions.length - 1].z - 0.78);
      world.add(endRing);
    }

    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.shadowMap.enabled = false;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let disposed = false;
    let inViewport = true;
    let pageVisible = document.visibilityState !== "hidden";
    let animationFrame = 0;
    let lastFrame = 0;
    let lastSelection: number | null = null;
    let requestRender: () => void = () => {};
    const projected = new THREE.Vector3();

    const updateMarkers = () => {
      const width = stage.clientWidth;
      const height = stage.clientHeight;
      const projectedMarkers: ProjectedMarker[] = [];

      nodes.forEach((node, index) => {
        node.group.getWorldPosition(projected);
        projected.project(camera);
        const button = nodeButtonRefs.current[index];
        if (!button) return;
        const visible = projected.z > -1 && projected.z < 1
          && projected.x > -1.2 && projected.x < 1.2
          && projected.y > -1.2 && projected.y < 1.2;
        if (!visible) {
          button.style.opacity = "0";
          button.style.pointerEvents = "none";
          return;
        }
        projectedMarkers.push({
          index,
          x: (projected.x * 0.5 + 0.5) * width,
          y: (-projected.y * 0.5 + 0.5) * height,
          button,
        });
      });

      projectedMarkers.sort((a, b) => a.y - b.y);
      const markerHeight = projectedMarkers.reduce(
        (max, marker) => Math.max(max, marker.button.offsetHeight || 46),
        46,
      );
      const minY = 56 + markerHeight / 2;
      const maxY = Math.max(minY, height - 54 - markerHeight / 2);
      const gap = projectedMarkers.length > 1
        ? Math.min(markerHeight + 4, (maxY - minY) / (projectedMarkers.length - 1))
        : 0;
      const yPositions = projectedMarkers.map(marker => clamp(marker.y, minY, maxY));

      for (let index = 1; index < yPositions.length; index += 1) {
        yPositions[index] = Math.max(yPositions[index], yPositions[index - 1] + gap);
      }
      if (yPositions.length && yPositions[yPositions.length - 1] > maxY) {
        const overflow = yPositions[yPositions.length - 1] - maxY;
        for (let index = 0; index < yPositions.length; index += 1) yPositions[index] -= overflow;
      }
      for (let index = yPositions.length - 2; index >= 0; index -= 1) {
        yPositions[index] = Math.min(yPositions[index], yPositions[index + 1] - gap);
      }
      if (yPositions.length && yPositions[0] < minY) {
        const shift = minY - yPositions[0];
        for (let index = 0; index < yPositions.length; index += 1) yPositions[index] += shift;
      }

      projectedMarkers.forEach((marker, order) => {
        const buttonWidth = marker.button.offsetWidth || Math.min(154, width * 0.38);
        const halfWidth = buttonWidth / 2;
        let side = marker.index % 2 === 0 ? "right" : "left";
        let centerX = marker.x + (side === "right" ? 1 : -1) * (halfWidth + 24);
        if (centerX < halfWidth + 8) {
          side = "right";
          centerX = marker.x + halfWidth + 24;
        } else if (centerX > width - halfWidth - 8) {
          side = "left";
          centerX = marker.x - halfWidth - 24;
        }
        centerX = clamp(centerX, halfWidth + 7, width - halfWidth - 7);
        marker.button.dataset.side = side;
        marker.button.style.left = centerX + "px";
        marker.button.style.top = yPositions[order] + "px";
        marker.button.style.opacity = "1";
        marker.button.style.pointerEvents = "auto";
      });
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
          node.platformMaterial.emissiveIntensity = selected ? 0.62 : status === "current" ? 0.42 : 0.16;
          node.coreMaterial.emissiveIntensity = selected ? 1.45 : status === "current" ? 0.9 : 0.38;
        });
        lastSelection = activeSelection;
      }

      if (!reduceMotion) {
        nodes.forEach((node, index) => {
          const active = index === selectedWaypointIndexRef.current || sceneWaypoints[index].status === "current";
          node.core.position.y = 0.52 + Math.sin(time * 0.001 + node.phase) * (active ? 0.027 : 0.012);
          node.pulse.scale.setScalar(1 + (Math.sin(time * 0.00125 + node.phase) + 1) * (active ? 0.105 : 0.05));
          node.halo.rotation.z = time * 0.00012 + node.phase;
        });
        rimLight.position.x = 4.4 + Math.sin(time * 0.00035) * 0.35;
      }

      world.updateMatrixWorld(true);
      updateMarkers();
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
    renderNowRef.current = () => renderScene(performance.now());

    const resize = () => {
      const width = Math.max(1, stage.clientWidth);
      const height = Math.max(1, stage.clientHeight);
      const compact = width < 600;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, compact ? 1.18 : 1.45));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.fov = compact ? 38 : 33;
      camera.position.set(0, compact ? 11.8 : 12.4, compact ? 17.3 : 18.5);
      camera.lookAt(0, 0.015, 0);
      camera.updateProjectionMatrix();
      requestRender();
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
      world.rotation.y = THREE.MathUtils.clamp(startRotationY + dx * 0.0025, -0.36, 0.36);
      world.rotation.x = THREE.MathUtils.clamp(startRotationX + dy * 0.0014, -0.12, 0.1);
      requestRender();
    };
    const onPointerUp = () => { dragging = false; };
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
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    canvas.addEventListener("lostpointercapture", onPointerUp);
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
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibilityChange);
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
  }, [sceneWaypoints, viewMode]);

  const doneCount = steps.filter(step => step.status === "completed").length;

  return (
    <section className="sf-home-map3d" aria-label="خريطة مهام اليوم ثلاثية الأبعاد">
      <div className="sf-home-map3d-stage" ref={stageRef}>
        <div className="sf-home-map3d-stage-heading">
          <div>
            <span className="sf-home-map3d-kicker">SIE / STUDY ROUTE</span>
            <strong>مسار التنفيذ</strong>
          </div>
          <div className="sf-home-map3d-heading-actions">
            <span className="sf-home-map3d-stage-counter">
              {doneCount.toLocaleString("ar-EG")} / {steps.length.toLocaleString("ar-EG")} مهام مكتملة · {sceneWaypoints.length.toLocaleString("ar-EG")} محطات
            </span>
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
            <div className="sf-home-map3d-nodes" aria-label="محطات المسار">
              {sceneWaypoints.map((waypoint, index) => (
                <button
                  key={waypoint.id}
                  ref={element => { nodeButtonRefs.current[index] = element; }}
                  type="button"
                  className={"sf-home-map3d-node is-" + waypoint.status + (selectedWaypointIndex === index ? " is-selected" : "")}
                  onClick={() => selectWaypoint(index)}
                  aria-pressed={selectedWaypointIndex === index}
                  aria-label={"المحطة " + (index + 1).toLocaleString("ar-EG") + ": " + waypoint.title + "، " + waypoint.count.toLocaleString("ar-EG") + " مهام"}
                >
                  <span className="sf-home-map3d-node-index">
                    {waypoint.status === "completed" ? <Check size={13} /> : (index + 1).toLocaleString("ar-EG", { useGrouping: false })}
                  </span>
                  <span className="sf-home-map3d-node-copy">
                    <b>{waypoint.title}</b>
                    <small>{statusLabel(waypoint as HomeStudyMap3DStep)} · {waypoint.count.toLocaleString("ar-EG")} مهام</small>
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
          <small>{viewMode === "map" && webglState === "ready" ? "اسحب الخلفية للتدوير · اختر محطة للتفاصيل" : "اختر خطوة من القائمة لعرض تفاصيلها"}</small>
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {selectedCluster ? (
          <motion.section
            key={"cluster-" + selectedCluster.id}
            className="sf-home-map3d-detail sf-home-map3d-cluster-detail"
            aria-live="polite"
            initial={{ opacity: 0, y: 12, filter: "blur(4px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: 8, filter: "blur(3px)" }}
            transition={{ duration: 0.22, ease: "easeOut" }}
          >
            <div className="sf-home-map3d-detail-top">
              <div className="sf-home-map3d-detail-copy">
                <div className="sf-home-map3d-detail-status">
                  <span className={"sf-home-map3d-status-dot is-" + selectedCluster.status} />
                  مجموعة تنفيذ
                  <small>{selectedCluster.count.toLocaleString("ar-EG")} مهام · {selectedCluster.dayLabel || "جزء من الخطة"}</small>
                </div>
                <h4>{selectedCluster.title}</h4>
                <p className="sf-home-map3d-description">اختر مهمة من المجموعة لعرض تفاصيلها وفتح مصدرها. لم يتم حذف أو دمج المهام الأصلية.</p>
              </div>
              <button className="sf-home-map3d-close" type="button" onClick={onClear} aria-label="إخفاء تفاصيل المجموعة">
                <X size={17} />
              </button>
            </div>
            <ol className="sf-home-map3d-cluster-items" aria-label="مهام المجموعة">
              {selectedCluster.steps.map((step, itemIndex) => {
                const taskIndex = selectedCluster.startIndex + itemIndex;
                return (
                  <li key={step.id}>
                    <button type="button" onClick={() => selectTask(taskIndex)} className={"is-" + step.status}>
                      <span>{(taskIndex + 1).toLocaleString("ar-EG")}</span>
                      <span className="sf-home-map3d-cluster-task">
                        <strong>{step.title}</strong>
                        <small>{statusLabel(step)}{step.durationLabel ? " · " + step.durationLabel : ""}</small>
                      </span>
                      <ArrowLeft size={14} />
                    </button>
                  </li>
                );
              })}
            </ol>
          </motion.section>
        ) : selected ? (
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
        ) : steps.length > 0 ? (
          <motion.div
            key="map-empty-selection"
            className="sf-home-map3d-selection-hint"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <span>اختر محطة لعرض مجموعة مهام أو تفاصيل المهمة الفردية.</span>
            <button type="button" onClick={() => selectTask(Math.max(0, currentIndex))}>
              <RotateCcw size={14} /> العودة للمهمة الحالية
            </button>
          </motion.div>
        ) : (
          <div className="sf-home-map3d-selection-hint is-empty" role="status">
            <span>لا توجد خطوات في خطة اليوم حتى الآن.</span>
          </div>
        )}
      </AnimatePresence>
    </section>
  );
}
