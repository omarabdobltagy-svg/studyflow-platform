import { useEffect, useRef } from "react";

const vertexShaderSource = `
attribute vec2 aPosition;
varying vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

const fragmentShaderSource = `
precision mediump float;
varying vec2 vUv;
uniform vec2 uResolution;
uniform vec2 uPointer;
uniform float uTime;
uniform float uScroll;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
    f.y
  );
}
float fbm(vec2 p) {
  float value = 0.0;
  float amplitude = 0.5;
  mat2 rotate = mat2(1.6, -1.2, 1.2, 1.6);
  for (int i = 0; i < 4; i++) {
    value += amplitude * noise(p);
    p = rotate * p + vec2(17.1, 9.2);
    amplitude *= 0.5;
  }
  return value;
}
void main() {
  float aspect = uResolution.x / max(1.0, uResolution.y);
  vec2 uv = vUv;
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  float time = uTime;
  vec2 pointer = (uPointer - 0.5) * vec2(aspect, 1.0);
  p += vec2(
    sin(uv.y * 5.2 + time * 0.075),
    cos(uv.x * 4.0 - time * 0.06)
  ) * 0.018;
  p += pointer * 0.025;
  p.y += uScroll * 0.12;

  // Layered warm vapor: broad smoke masses remain visible over near-black,
  // while finer wisps drift independently to create depth rather than a flat glow.
  float broad = fbm(p * 1.72 + vec2(time * 0.013, -time * 0.010));
  float silk = fbm(p * 3.65 + vec2(-time * 0.015, time * 0.018));
  float haze = fbm(p * 0.92 + vec2(-time * 0.007, time * 0.009));
  float clouds = smoothstep(0.29, 0.73, broad * 0.54 + silk * 0.25 + haze * 0.21);
  float veil = smoothstep(0.22, 0.72, fbm(p * 1.18 + vec2(-time * 0.009, time * 0.007)));
  float smokeDensity = clamp(clouds * 0.92 + veil * 0.36, 0.0, 1.0);
  float smokeSilver = smoothstep(0.38, 0.80, silk) * smoothstep(0.22, 0.74, haze);

  vec3 color = vec3(0.026, 0.027, 0.031);
  color += vec3(0.112, 0.078, 0.048) * smokeDensity;
  color += vec3(0.052, 0.047, 0.040) * smokeSilver * 0.62;
  color += vec3(0.030, 0.021, 0.014) * veil * 0.36;

  float veinWave = sin((p.x * 3.5 + p.y * 2.1 + broad * 1.8 + silk * 0.55 + time * 0.018) * 4.4);
  float vein = (1.0 - smoothstep(0.0, 0.055, abs(veinWave)));
  vein *= smoothstep(0.43, 0.82, broad) * 0.24;
  float fineVeinWave = sin((p.x * 7.2 - p.y * 4.8 + silk * 1.5 - time * 0.012) * 3.2);
  float fineVein = (1.0 - smoothstep(0.0, 0.035, abs(fineVeinWave)));
  fineVein *= smoothstep(0.54, 0.91, silk) * 0.10;
  color += vec3(0.78, 0.52, 0.22) * (vein + fineVein);

  float emberNoise = noise(p * 31.0 + vec2(time * 0.025, -time * 0.018));
  float embers = smoothstep(0.986, 0.999, emberNoise) * smoothstep(0.36, 0.86, broad);
  color += vec3(0.92, 0.64, 0.29) * embers * 0.48;

  // A ray-intersected obsidian sphere with metallic gold rings and a soft Fresnel rim.
  // Its position follows the pointer slightly, giving the entire workspace a restrained parallax anchor.
  vec2 orbCenter = vec2(0.82, 0.34) + (uPointer - 0.5) * vec2(0.018, 0.012);
  vec2 orbSpace = (uv - orbCenter) * vec2(aspect, 1.0);
  vec3 cameraOrigin = vec3(0.0, 0.0, 2.15);
  vec3 rayDirection = normalize(vec3(orbSpace * 2.05, -2.15));
  float sphereRadius = 0.43;
  float sphereB = dot(cameraOrigin, rayDirection);
  float sphereC = dot(cameraOrigin, cameraOrigin) - sphereRadius * sphereRadius;
  float sphereDiscriminant = sphereB * sphereB - sphereC;
  if (sphereDiscriminant > 0.0) {
    float sphereT = -sphereB - sqrt(sphereDiscriminant);
    if (sphereT > 0.0) {
      vec3 spherePosition = cameraOrigin + rayDirection * sphereT;
      vec3 sphereNormal = normalize(spherePosition);
      vec3 viewDirection = -rayDirection;
      vec3 lightDirection = normalize(vec3(-0.55, 0.72, 1.05));
      float diffuse = max(dot(sphereNormal, lightDirection), 0.0);
      float fresnel = pow(1.0 - max(dot(sphereNormal, viewDirection), 0.0), 3.0);
      float specular = pow(max(dot(reflect(-lightDirection, sphereNormal), viewDirection), 0.0), 52.0);
      float sphereAngle = atan(sphereNormal.z, sphereNormal.x);
      float ringArc = abs(sphereNormal.y - 0.16 * sin(sphereAngle * 2.0 + 0.35));
      float goldRing = 1.0 - smoothstep(0.012, 0.032, ringArc);
      float innerRing = 1.0 - smoothstep(0.009, 0.025, abs(length(spherePosition.xz) - 0.35));
      vec3 sphereColor = vec3(0.018, 0.021, 0.026) + vec3(0.06, 0.044, 0.028) * diffuse;
      sphereColor += vec3(0.62, 0.40, 0.14) * fresnel * 0.54;
      sphereColor += vec3(0.74, 0.52, 0.23) * goldRing * 0.72;
      sphereColor += vec3(0.60, 0.42, 0.19) * innerRing * 0.32;
      sphereColor += vec3(1.0, 0.84, 0.55) * specular * 0.85;
      color = mix(color, sphereColor, 0.92);
    }
  }

  float cursorGlow = exp(-length(p - pointer) * 3.4) * 0.09;
  color += vec3(0.48, 0.30, 0.13) * cursorGlow;
  float vignette = 1.0 - smoothstep(0.18, 1.55, length(p * vec2(0.72, 1.0)));
  color *= 0.72 + vignette * 0.28;
  gl_FragColor = vec4(color, 1.0);
}`;

function compileShader(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export default function StudyFlowAtmosphere() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || typeof window === "undefined") return;

    const gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "low-power",
      preserveDrawingBuffer: false,
    });
    if (!gl) { canvas.dataset.webglStatus = "fallback"; return; }

    const vertex = compileShader(gl, gl.VERTEX_SHADER, vertexShaderSource);
    const fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentShaderSource);
    if (!vertex || !fragment) {
      canvas.dataset.webglStatus = "shader-error";
      if (vertex) gl.deleteShader(vertex);
      if (fragment) gl.deleteShader(fragment);
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
      return;
    }
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      canvas.dataset.webglStatus = "link-error";
      gl.deleteProgram(program);
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
      return;
    }

    const buffer = gl.createBuffer();
    if (!buffer) {
      gl.deleteProgram(program);
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
      return;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      -1, -1, 1, -1, -1, 1, 1, 1,
    ]), gl.STATIC_DRAW);

    gl.useProgram(program);
    const position = gl.getAttribLocation(program, "aPosition");
    const resolution = gl.getUniformLocation(program, "uResolution");
    const pointerUniform = gl.getUniformLocation(program, "uPointer");
    const timeUniform = gl.getUniformLocation(program, "uTime");
    const scrollUniform = gl.getUniformLocation(program, "uScroll");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

    canvas.dataset.webglStatus = "ready";

    let frame = 0;
    let visible = !document.hidden;
    let pointerX = 0.5;
    let pointerY = 0.5;
    let targetX = 0.5;
    let targetY = 0.5;
    let scroll = 0;
    let targetScroll = 0;
    let startTime = performance.now();
    let previousFrame = 0;
    let disposed = false;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const resize = () => {
      const mobile = window.matchMedia("(max-width: 760px)").matches;
      const ratio = Math.min(window.devicePixelRatio || 1, mobile ? 1.15 : 1.45);
      let width = Math.max(1, Math.floor(window.innerWidth * ratio));
      let height = Math.max(1, Math.floor(window.innerHeight * ratio));
      const longest = Math.max(width, height);
      if (longest > 1900) {
        const scale = 1900 / longest;
        width = Math.max(1, Math.floor(width * scale));
        height = Math.max(1, Math.floor(height * scale));
      }
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    };

    const updateScroll = () => {
      const total = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      targetScroll = Math.min(1, Math.max(0, window.scrollY / total));
    };
    const onPointerMove = (event: PointerEvent) => {
      targetX = event.clientX / Math.max(1, window.innerWidth);
      targetY = 1 - event.clientY / Math.max(1, window.innerHeight);
    };
    const onVisibility = () => {
      visible = !document.hidden;
      if (visible) {
        startTime = performance.now();
        previousFrame = 0;
        if (!reducedMotion && !frame) frame = requestAnimationFrame(render);
      } else if (frame) {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    };
    const render = (now: number) => {
      if (disposed || !visible) return;
      const delta = previousFrame ? Math.min(48, now - previousFrame) : 16;
      previousFrame = now;
      const ease = reducedMotion ? 1 : Math.min(1, delta * 0.0016);
      pointerX += (targetX - pointerX) * ease;
      pointerY += (targetY - pointerY) * ease;
      scroll += (targetScroll - scroll) * ease;
      gl.useProgram(program);
      gl.uniform2f(resolution, canvas.width, canvas.height);
      gl.uniform2f(pointerUniform, pointerX, pointerY);
      gl.uniform1f(timeUniform, reducedMotion ? 0 : (now - startTime) * 0.001);
      gl.uniform1f(scrollUniform, scroll);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (!reducedMotion) frame = requestAnimationFrame(render);
      else frame = 0;
    };

    resize();
    updateScroll();
    render(performance.now());
    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("scroll", updateScroll, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    canvas.addEventListener("webglcontextlost", event => event.preventDefault(), { once: true });

    return () => {
      disposed = true;
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      window.removeEventListener("scroll", updateScroll);
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("visibilitychange", onVisibility);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
    };
  }, []);

  return (
    <div className="sf-atmosphere-root" aria-hidden="true">
      <canvas ref={canvasRef} className="sf-atmosphere-canvas" />
    </div>
  );
}
