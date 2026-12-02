/**
 * Local structural typings for the small Three.js surface used by the Home
 * study-map scene. The runtime package is already installed by the project;
 * this file keeps the scene's TypeScript boundary explicit without pulling
 * unrelated addon typings into the application.
 */
declare module "three" {
  export class BufferGeometry {
    [key: string]: any;
    dispose(): void;
    rotateX(angle: number): this;
    computeVertexNormals(): void;
  }

  export class Material {
    [key: string]: any;
    transparent: boolean;
    opacity: number;
    dispose(): void;
  }

  export class Object3D {
    [key: string]: any;
    position: any;
    rotation: any;
    scale: any;
    add(...objects: Object3D[]): this;
    getWorldPosition(target: Vector3): Vector3;
    updateMatrixWorld(force?: boolean): void;
  }

  export class Group extends Object3D {}

  export class Scene extends Object3D {
    fog: FogExp2 | null;
  }

  export class Mesh extends Object3D {
    geometry: BufferGeometry;
    material: Material | Material[];
    constructor(geometry?: BufferGeometry, material?: Material | Material[]);
  }

  export class WebGLRenderer {
    [key: string]: any;
    constructor(parameters?: Record<string, unknown>);
    setPixelRatio(value: number): void;
    setClearColor(color: number, alpha?: number): void;
    setSize(width: number, height: number, updateStyle?: boolean): void;
    render(scene: Scene, camera: PerspectiveCamera): void;
    dispose(): void;
    forceContextLoss(): void;
  }

  export class PerspectiveCamera extends Object3D {
    constructor(fov?: number, aspect?: number, near?: number, far?: number);
    fov: number;
    aspect: number;
    updateProjectionMatrix(): void;
    lookAt(x: number | Vector3, y?: number, z?: number): void;
  }

  export class Vector3 {
    [key: string]: any;
    constructor(x?: number, y?: number, z?: number);
    set(x: number, y: number, z: number): this;
    clone(): Vector3;
    project(camera: PerspectiveCamera): this;
  }

  export class Color {
    [key: string]: any;
    constructor(color?: number | string);
    multiplyScalar(value: number): this;
  }

  export class Shape {
    [key: string]: any;
    moveTo(x: number, y: number): void;
    lineTo(x: number, y: number): void;
    quadraticCurveTo(cpx: number, cpy: number, x: number, y: number): void;
  }

  export class Curve<T = any> {}

  export class CatmullRomCurve3 extends Curve<Vector3> {
    constructor(points?: Vector3[], closed?: boolean, curveType?: string, tension?: number);
  }

  export class ExtrudeGeometry extends BufferGeometry {
    constructor(shape: Shape, options?: Record<string, unknown>);
  }

  export class PlaneGeometry extends BufferGeometry {
    constructor(width?: number, height?: number, widthSegments?: number, heightSegments?: number);
  }

  export class BoxGeometry extends BufferGeometry {
    constructor(width?: number, height?: number, depth?: number);
  }

  export class CylinderGeometry extends BufferGeometry {
    constructor(radiusTop?: number, radiusBottom?: number, height?: number, radialSegments?: number);
  }

  export class SphereGeometry extends BufferGeometry {
    constructor(radius?: number, widthSegments?: number, heightSegments?: number);
  }

  export class TorusGeometry extends BufferGeometry {
    constructor(radius?: number, tube?: number, radialSegments?: number, tubularSegments?: number);
  }

  export class TubeGeometry extends BufferGeometry {
    constructor(path: Curve<Vector3>, tubularSegments?: number, radius?: number, radialSegments?: number, closed?: boolean);
  }

  export class MeshStandardMaterial extends Material {
    constructor(parameters?: Record<string, unknown>);
  }

  export class MeshBasicMaterial extends Material {
    constructor(parameters?: Record<string, unknown>);
  }

  export class GridHelper extends Object3D {
    geometry: BufferGeometry;
    material: Material | Material[];
    constructor(size?: number, divisions?: number, color1?: number, color2?: number);
  }

  export class FogExp2 {
    constructor(color?: number | string, density?: number);
  }

  export class HemisphereLight extends Object3D {
    constructor(skyColor?: number | string, groundColor?: number | string, intensity?: number);
  }

  export class DirectionalLight extends Object3D {
    constructor(color?: number | string, intensity?: number);
  }

  export class PointLight extends Object3D {
    constructor(color?: number | string, intensity?: number, distance?: number, decay?: number);
  }

  export const MathUtils: {
    clamp(value: number, min: number, max: number): number;
  };

  export const SRGBColorSpace: string;
  export const ACESFilmicToneMapping: number;
}
