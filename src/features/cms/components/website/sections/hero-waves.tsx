"use client";

import { useEffect, useRef } from "react";

const VERTEX = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// Layered moving sine bands with a soft light streak, in the resort's greens. Cheap: one full-screen quad.
const FRAGMENT = `
precision mediump float;
varying vec2 vUv;
uniform float uTime;
uniform float uAspect;
uniform float uOpacity;
void main(){
  vec2 p = vec2(vUv.x * uAspect, vUv.y);
  float h = 0.0;
  h += sin(p.x * 4.0 + uTime * 0.6 + p.y * 9.0) * 0.5;
  h += sin(p.x * 7.0 - uTime * 0.45 + p.y * 16.0) * 0.3;
  h += sin(p.x * 12.0 + uTime * 0.8 - p.y * 26.0) * 0.15;
  float depth = smoothstep(0.0, 1.0, vUv.y);
  vec3 deep = vec3(0.004, 0.176, 0.114);
  vec3 mid = vec3(0.106, 0.263, 0.196);
  vec3 light = vec3(0.45, 0.74, 0.62);
  vec3 col = mix(deep, mid, depth * 0.8 + h * 0.12);
  float crest = smoothstep(0.62, 0.9, h * 0.5 + 0.5 + (1.0 - depth) * 0.1);
  col = mix(col, light, crest * 0.32);
  float glow = exp(-pow((vUv.x - 0.78) * 2.2, 2.0)) * (1.0 - depth) * 0.18;
  col += vec3(0.9, 0.8, 0.5) * glow;
  gl_FragColor = vec4(col, uOpacity);
}`;

/** Animated sea drawn with Three.js behind the hero text. Loads three on demand; the dark green base shows if WebGL is unavailable. */
/** `overlay` draws the water as a faint layer over a photo; without it the sea fills the banner. */
export function HeroWaves({ overlay = false }: { overlay?: boolean }) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let disposed = false;
    let cleanup = () => {};

    (async () => {
      const THREE = await import("three");
      if (disposed) return;
      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: "low-power" });
      } catch {
        return; // no WebGL: the CSS background stays
      }
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      renderer.setClearColor(0x000000, 0);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      const canvas = renderer.domElement;
      canvas.setAttribute("aria-hidden", "true");
      canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
      el.appendChild(canvas);

      const scene = new THREE.Scene();
      const camera = new THREE.Camera();
      const uniforms = { uTime: { value: 0 }, uAspect: { value: 1 }, uOpacity: { value: overlay ? 0.28 : 1 } };
      const material = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms, transparent: true });
      const geometry = new THREE.PlaneGeometry(2, 2);
      scene.add(new THREE.Mesh(geometry, material));

      const resize = () => {
        const { clientWidth: w, clientHeight: h } = el;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        uniforms.uAspect.value = w / h;
        renderer.render(scene, camera);
      };
      const ro = new ResizeObserver(resize);
      ro.observe(el);
      resize();

      let raf = 0;
      let visible = true;
      const clock = new THREE.Clock();
      const frame = () => {
        raf = 0;
        if (disposed || !visible || document.hidden) return;
        uniforms.uTime.value += clock.getDelta();
        renderer.render(scene, camera);
        raf = requestAnimationFrame(frame);
      };
      const start = () => {
        if (reduce || raf) return;
        clock.getDelta();
        raf = requestAnimationFrame(frame);
      };
      const io = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        if (visible) start();
      });
      io.observe(el);
      const onVisibility = () => (document.hidden ? undefined : start());
      document.addEventListener("visibilitychange", onVisibility);
      start();

      cleanup = () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        io.disconnect();
        document.removeEventListener("visibilitychange", onVisibility);
        geometry.dispose();
        material.dispose();
        renderer.dispose();
        canvas.remove();
      };
    })();

    return () => {
      disposed = true;
      cleanup();
    };
  }, [overlay]);

  return <div ref={host} aria-hidden="true" className={`absolute inset-0 ${overlay ? "" : "bg-kr-primary"}`} />;
}
