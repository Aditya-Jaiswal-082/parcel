// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import {
  BoxGeometry, CanvasTexture, DirectionalLight, Group, HemisphereLight, Mesh, MeshLambertMaterial, PerspectiveCamera,
  PlaneGeometry, Scene, ShadowMaterial, SRGBColorSpace,
} from 'three';
import { createStage, damp } from './stage';

const SIZES = { '0-1': [1.5, 0.75, 1.1], '1-3': [1.75, 1.05, 1.3], '3-5': [1.95, 1.35, 1.45], '5-10': [2.15, 1.7, 1.6], '10+': [2.4, 2.05, 1.8] };
const CARD = '#d3a066';
const FONT = '"Hanken Grotesk Variable", sans-serif';

const mascot = new Image();
mascot.src = '/logo.png';

// The address label is drawn with the words typed in the form.
function drawLabel(ctx, d) {
  const { width: w, height: h } = ctx.canvas;
  ctx.fillStyle = '#fffdf4';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#0c3a46';
  ctx.textBaseline = 'alphabetic';
  const wrap = (text, x, y, size, weight, lines, line = size * 1.12, keep = 0) => {
    ctx.font = `${weight} ${size}px ${FONT}`;
    let row = '';
    let used = 0;
    for (const word of String(text).split(/\s+/)) {
      if (row && ctx.measureText(`${row} ${word}`).width > w - x - 26 - keep) {
        ctx.fillText(row, x, y + used * line);
        row = word;
        if (++used === lines) return;
      } else row = row ? `${row} ${word}` : word;
    }
    ctx.fillText(row, x, y + used * line);
  };
  if (mascot.complete && mascot.naturalWidth) ctx.drawImage(mascot, w - 108, 12, 92, 92 * (mascot.naturalHeight / mascot.naturalWidth));
  wrap('From', 28, 50, 26, 500, 1);
  wrap(d.sender || '', 108, 50, 30, 700, 1);
  wrap(d.from || '', 108, 84, 24, 400, 2, 27, 100);
  ctx.fillRect(0, 140, w, 5);
  wrap('To', 28, 196, 26, 500, 1);
  wrap(d.recipient || '', 108, 204, 50, 800, 1);
  wrap(d.to || '', 108, 248, 31, 500, 3);
  ctx.fillRect(0, 350, w, 5);
  wrap(d.contents || '', 28, 392, 28, 500, 1);
}

function texture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return { t, redraw: (fn) => { fn(ctx); t.needsUpdate = true; } };
}
const sticker = (text, bg, fg) =>
  texture(320, 120, (ctx) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 320, 120);
    ctx.fillStyle = fg;
    ctx.font = `800 66px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(text, 160, 83);
  }).t;

export function mountParcel(canvas, { still = false } = {}) {
  const scene = new Scene();
  const camera = new PerspectiveCamera(26, 1, 0.1, 40);
  scene.add(new HemisphereLight('#ffffff', '#e8d9c0', 2.2));
  const sun = new DirectionalLight('#fff0dc', 2.3);
  sun.position.set(-3, 7, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
  sun.shadow.normalBias = 0.03;
  scene.add(sun);
  const floor = new Mesh(new PlaneGeometry(30, 30), new ShadowMaterial({ color: '#2b5560', opacity: 0.26 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const card = new MeshLambertMaterial({ color: CARD });
  const inner = new MeshLambertMaterial({ color: '#b07f49' });
  const unit = new BoxGeometry(1, 1, 1);
  const root = new Group();
  scene.add(root);
  const part = (parent, material) => { const m = new Mesh(unit, material); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  const walls = [0, 1, 2, 3].map(() => part(root, card));
  const base = part(root, inner);
  const flaps = [0, 1, 2, 3].map(() => { const hinge = new Group(); root.add(hinge); return { hinge, m: part(hinge, card) }; });
  const tapeMat = new MeshLambertMaterial({ color: '#f6ead0' });
  const tape = [part(root, tapeMat), part(root, tapeMat), part(root, tapeMat)];

  const decal = (map, w, h) => { const m = new Mesh(new PlaneGeometry(w, h), new MeshLambertMaterial({ map, transparent: true })); m.receiveShadow = true; root.add(m); return m; };
  const label = texture(640, 420, (ctx) => drawLabel(ctx, {}));
  const labelMesh = decal(label.t, 1, 0.656);
  const fragile = decal(sticker('FRAGILE', '#b0402f', '#ffffff'), 0.72, 0.27);
  const express = decal(sticker('EXPRESS', '#0c3a46', '#f3e4c8'), 0.72, 0.27);

  const now = { w: 1.5, h: 0.75, d: 1.1, open: 1, tape: 0, fragile: 0, express: 0, y: 0, spin: 0 };
  const goal = { ...now };
  let data = {};
  let drag = null;
  let turn = -0.42;
  let vel = 0;
  let fall = 0;
  let portrait = 1;

  function layout() {
    const { w, h, d } = now;
    const t = 0.04;
    walls[0].scale.set(w, h, t); walls[0].position.set(0, h / 2, d / 2);
    walls[1].scale.set(w, h, t); walls[1].position.set(0, h / 2, -d / 2);
    walls[2].scale.set(t, h, d); walls[2].position.set(w / 2, h / 2, 0);
    walls[3].scale.set(t, h, d); walls[3].position.set(-w / 2, h / 2, 0);
    base.scale.set(w, t, d); base.position.set(0, t / 2, 0);
    // Short flaps close first, long ones over them
    const swing = (a, b) => Math.min(1, Math.max(0, (now.open - a) / (b - a)));
    const long = swing(0, 0.6) * 2.25;
    const short = swing(0.35, 1) * 2.1;
    const set = (f, x, z, ry, len, depth, angle, lift) => {
      f.hinge.position.set(x, h + lift, z);
      f.hinge.rotation.set(0, ry, 0);
      f.m.scale.set(len, 0.03, depth);
      f.hinge.rotateX(angle);
      f.m.position.set(0, 0, -depth / 2);
    };
    set(flaps[0], 0, d / 2, 0, w, d / 2, long, 0.035);
    set(flaps[1], 0, -d / 2, Math.PI, w, d / 2, long, 0.035);
    set(flaps[2], w / 2, 0, Math.PI / 2, d * 0.98, w * 0.3, short, 0);
    set(flaps[3], -w / 2, 0, -Math.PI / 2, d * 0.98, w * 0.3, short, 0);
    const k = Math.max(0.001, now.tape);
    tape[0].scale.set((w + 0.05) * k, 0.012, 0.26); tape[0].position.set((-w * (1 - k)) / 2, h + 0.058, 0);
    tape[1].scale.set(0.012, h * 0.32 * k, 0.26); tape[1].position.set(w / 2 + 0.026, h - (h * 0.32 * k) / 2 + 0.05, 0);
    tape[2].scale.copy(tape[1].scale); tape[2].position.copy(tape[1].position).setX(-w / 2 - 0.026);
    for (const m of tape) m.visible = now.tape > 0.01;

    const front = d / 2 + 0.024;
    const lw = Math.min(w * 0.76, (h * 0.82) / 0.656);
    labelMesh.scale.set(lw, lw, 1);
    labelMesh.position.set(-w * 0.5 + lw * 0.5 + w * 0.06, h * 0.5, front);
    for (const [m, amount, y, tilt] of [[fragile, now.fragile, 0.5, 0.05], [express, now.express, 0.19, -0.04]]) {
      m.visible = amount > 0.01;
      const s = Math.min(0.95, h * 1.05) + (1 - amount) * 1.4;
      m.scale.set(s, s, 1);
      m.material.opacity = amount;
      m.rotation.set(0, Math.PI / 2, tilt);
      m.position.set(w / 2 + 0.03, h * y, d * 0.02);
    }
  }

  function frame(time, dt) {
    let moving = false;
    for (const key of ['w', 'h', 'd', 'open', 'tape', 'fragile', 'express', 'spin']) {
      const next = still ? goal[key] : damp(now[key], goal[key], key === 'spin' ? 3 : 6, dt);
      now[key] = Math.abs(next - goal[key]) < 0.0005 ? goal[key] : next;
      if (now[key] !== goal[key]) moving = true;
    }
    if (fall > 0 && !still) {
      // Hop and land when booked
      fall = Math.max(0, fall - dt);
      now.y = Math.abs(Math.sin((1.2 - fall) * 5.2)) * 1.1 * (fall / 1.2) ** 2;
    } else now.y = 0;
    if (!drag) { turn += vel * dt; vel = damp(vel, 0, 3, dt); turn = damp(turn, -0.42, 0.9, dt); }
    // Step back as the box grows, so it always fills the frame
    const far = (4.7 + now.w * 0.9 + now.h * 0.55 + now.open * 0.7) * portrait;
    camera.position.set(0, far * 0.42 + now.h * 0.5, far * 0.92);
    camera.lookAt(0, now.h * 0.55 + now.open * 0.22, 0);
    root.position.y = now.y;
    root.rotation.y = turn + now.spin + (still ? 0 : Math.sin(time * 0.55) * 0.1);
    layout();
    return moving;
  }

  const stage = createStage(canvas, scene, camera, {
    frame,
    still,
    resize(w, h) {
      portrait = w / h < 1 ? 1.12 : 1;
    },
  });

  const down = (e) => { drag = { x: e.clientX }; canvas.setPointerCapture(e.pointerId); };
  const move = (e) => {
    if (!drag) return;
    const step = (e.clientX - drag.x) * 0.012;
    turn += step;
    vel = step * 40;
    drag.x = e.clientX;
    stage.wake();
  };
  const up = () => { drag = null; };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  const relabel = () => { label.redraw((ctx) => drawLabel(ctx, data)); stage.wake(); };
  mascot.addEventListener('load', relabel, { once: true });
  document.fonts?.load(`800 40px ${FONT}`).then(relabel, () => {});

  return {
    set(next) {
      const [w, h, d] = SIZES[next.weight] || SIZES['0-1'];
      Object.assign(goal, { w, h, d, open: next.open, tape: next.booked ? 1 : 0, fragile: +!!next.fragile, express: +!!next.express });
      if (next.booked && !data.booked) { fall = 1.2; goal.spin = Math.PI * 2; }
      data = next;
      relabel();
    },
    dispose() {
      for (const [t, f] of [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up]]) canvas.removeEventListener(t, f);
      stage.dispose();
    },
  };
}
