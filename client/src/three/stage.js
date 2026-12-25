// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import { PCFShadowMap, WebGLRenderer } from 'three';

// Owns the renderer and the frame loop. It stops drawing when the canvas is off screen
// or the tab is hidden, and frees GPU memory when the page is left.
export function createStage(canvas, scene, camera, { frame, resize, still }) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  let visible = true;
  let request = 0;
  let last = performance.now();
  // Slow devices step down: fewer pixels, then no shadows, then only a few frames a second
  let level = 0;
  let slow = 0;
  let nap = 0;

  const draw = (now) => {
    request = 0;
    const gap = now - last;
    const dt = Math.min(0.05, gap / 1000);
    last = now;
    const moving = frame(now / 1000, dt);
    renderer.render(scene, camera);
    slow = gap > 45 && gap < 2000 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 4 && level < 3) {
      slow = 0;
      level += 1;
      if (level === 2) {
        renderer.shadowMap.enabled = false;
        scene.traverse((o) => { for (const m of [o.material].flat()) if (m) m.needsUpdate = true; });
      }
      fit();
    }
    if (still && !moving) return;
    if (level < 3) wake();
    else nap = setTimeout(wake, 160);
  };
  const wake = () => {
    if (!request && visible && !document.hidden) request = requestAnimationFrame(draw);
  };

  const fit = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, [1.75, 1, 0.75, 0.6][level]));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    resize?.(w, h);
    camera.updateProjectionMatrix();
    wake();
  };
  const sizes = new ResizeObserver(fit);
  sizes.observe(canvas);
  const seen = new IntersectionObserver(([e]) => { visible = e.isIntersecting; wake(); });
  seen.observe(canvas);
  document.addEventListener('visibilitychange', wake);
  fit();

  return {
    wake,
    renderer,
    dispose() {
      cancelAnimationFrame(request);
      clearTimeout(nap);
      sizes.disconnect();
      seen.disconnect();
      document.removeEventListener('visibilitychange', wake);
      visible = false;
      scene.traverse((o) => {
        o.geometry?.dispose();
        for (const m of [o.material].flat()) { m?.map?.dispose(); m?.dispose?.(); }
      });
      renderer.dispose();
    },
  };
}

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (p, a, b) => { const t = clamp((p - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mix = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, rate, dt) => mix(a, b, 1 - Math.exp(-rate * dt));
