// Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See LICENSE.
import {
  BoxGeometry, BufferGeometry, CatmullRomCurve3, Color, ConeGeometry, CylinderGeometry, DirectionalLight, DoubleSide,
  Float32BufferAttribute, Group, HemisphereLight, IcosahedronGeometry, Line, LineBasicMaterial, Mesh,
  MeshLambertMaterial, PerspectiveCamera, PlaneGeometry, Scene, ShadowMaterial, SRGBColorSpace, TextureLoader, Vector3,
} from 'three';
import { createStage, damp, mix, smooth } from './stage';

const C = {
  white: '#fbfaf5', pistachio: '#b9d3cd', sky: '#8fbcc4', coral: '#e2a184', green: '#1c6f80', deep: '#0f4f5e', rose: '#ecd2b4',
  road: '#71868c', line: '#ffffff', glass: '#1d4f5c', lit: '#ffe9b8', leaf: '#5f9a86', leaf2: '#47806f', trunk: '#8a6a50',
  tank: '#294a52', card: '#d3a066', tape: '#f6ead0', metal: '#d5dfe0', orange: '#e8834a', cow: '#fbf6ea', stone: '#dfd2bd',
};
const paint = new Map();
const mat = (c) => paint.get(c) || paint.set(c, new MeshLambertMaterial({ color: C[c] || c })).get(c);

function box(parent, w, h, d, color, x = 0, y = 0, z = 0) {
  const m = new Mesh(new BoxGeometry(w, h, d), mat(color));
  m.position.set(x, y + h / 2, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
function cyl(parent, r, h, color, x, y, z, sides = 14) {
  const m = new Mesh(new CylinderGeometry(r, r, h, sides), mat(color));
  m.position.set(x, y + h / 2, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

// Fixed random numbers, so the neighbourhood looks the same on every visit
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const pick = (list) => list[Math.floor(rnd() * list.length)];

const road = new CatmullRomCurve3(
  [[-23, 2.2], [-17, 2], [-10, 2.2], [-4, -1], [3, -2], [9, 1.4], [17, 2], [24, 2.2]].map(([x, z]) => new Vector3(x, 0, z))
);
const roadZ = (x) => {
  let best = 0;
  let gap = Infinity;
  for (let i = 0; i <= 200; i++) {
    const p = road.getPointAt(i / 200);
    if (Math.abs(p.x - x) < gap) { gap = Math.abs(p.x - x); best = p.z; }
  }
  return best;
};

function ribbon(width, color, y, from = 0, to = 1, steps = 160) {
  const v = [];
  const index = [];
  for (let i = 0; i <= steps; i++) {
    const u = mix(from, to, i / steps);
    const p = road.getPointAt(u);
    const t = road.getTangentAt(u);
    v.push(p.x - t.z * width, y, p.z + t.x * width, p.x + t.z * width, y, p.z - t.x * width);
    if (i < steps) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(v, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const m = new Mesh(g, new MeshLambertMaterial({ color: C[color], side: DoubleSide }));
  m.receiveShadow = true;
  return m;
}

function windowAt(g, x, y, z, w = 0.62, h = 0.8, color = 'glass') {
  box(g, w + 0.16, h + 0.16, 0.06, 'white', x, y - 0.08, z);
  box(g, w, h, 0.09, color, x, y, z + 0.01);
  box(g, w + 0.3, 0.07, 0.24, 'white', x, y - 0.14, z + 0.08);
}

function rooftop(g, w, h, d, wall) {
  box(g, w + 0.24, 0.16, d + 0.24, 'white', 0, h, 0);
  for (const [bw, bd, x, z] of [[w + 0.1, 0.12, 0, d / 2], [w + 0.1, 0.12, 0, -d / 2], [0.12, d, w / 2, 0], [0.12, d, -w / 2, 0]]) box(g, bw, 0.34, bd, wall, x, h + 0.16, z);
  // The black water tank every Indian roof has
  const tx = (rnd() - 0.5) * (w - 1.4);
  box(g, 0.8, 0.22, 0.8, 'white', tx, h + 0.16, -d * 0.2);
  cyl(g, 0.36, 0.62, 'tank', tx, h + 0.38, -d * 0.2);
  cyl(g, 0.16, 0.1, 'tank', tx, h + 1, -d * 0.2);
}

function flats(x, floors, wall, w = 3, d = 2.6) {
  const g = new Group();
  const h = floors * 1.45 + 0.3;
  box(g, w, h, d, wall);
  const front = d / 2;
  const across = w > 2.8 ? [-w * 0.3, 0, w * 0.3] : [-w * 0.24, w * 0.24];
  for (let f = 0; f < floors; f++) {
    for (const [i, wx] of across.entries()) {
      if (f === 0 && i === 0) { box(g, 0.75, 1.15, 0.1, pick(['green', 'coral', 'sky']), wx, 0, front); continue; }
      windowAt(g, wx, f * 1.45 + 0.5, front, 0.56, 0.72, rnd() > 0.72 ? 'lit' : 'glass');
    }
    if (f > 0 && rnd() > 0.35) {
      const bx = pick(across);
      box(g, 1, 0.09, 0.55, 'white', bx, f * 1.45 + 0.24, front + 0.27);
      box(g, 1, 0.34, 0.05, pick(['green', 'coral', 'white']), bx, f * 1.45 + 0.33, front + 0.52);
    }
    if (rnd() > 0.6) box(g, 0.44, 0.32, 0.24, 'metal', w / 2 - 0.4, f * 1.45 + 0.12, front + 0.1);
  }
  rooftop(g, w, h, d, wall);
  g.position.set(x, 0, roadZ(x) - 2.4 - d / 2);
  return g;
}

function shop(x, wall, awning) {
  const g = new Group();
  box(g, 2.8, 2, 2.2, wall);
  box(g, 2.2, 1.3, 0.08, 'glass', 0, 0.1, 1.1);
  for (let i = 0; i < 7; i++) {
    const s = box(g, 0.4, 0.07, 1, i % 2 ? 'white' : awning, -1.2 + i * 0.4, 1.5, 1.5);
    s.rotation.x = 0.36;
  }
  for (const [dx, c] of [[-0.8, 'card'], [-0.25, 'coral'], [0.75, 'leaf']]) box(g, 0.42, 0.34, 0.4, c, dx, 0, 1.55);
  rooftop(g, 2.8, 2, 2.2, wall);
  g.position.set(x, 0, roadZ(x) - 3.5);
  return g;
}

// The two homes at either end. The door swings open when the parcel arrives.
function home(x, wall, doorColor) {
  const g = new Group();
  box(g, 4.4, 2.9, 3, wall);
  box(g, 5, 0.16, 4.4, 'white', 0, 2.9, 0.5);
  box(g, 2.6, 1.9, 2.2, wall, -0.7, 3.06, -0.2);
  windowAt(g, -0.7, 3.6, 0.92, 0.9, 0.8);
  box(g, 3, 0.16, 2.6, 'white', -0.7, 4.96, -0.2);
  for (let i = 0; i < 9; i++) box(g, 0.06, 0.5, 0.06, 'white', 0.85 + i * 0.2, 3.06, 2.5);
  box(g, 1.75, 0.07, 0.1, 'white', 1.65, 3.56, 2.5);
  cyl(g, 0.34, 0.6, 'tank', -1.2, 5.12, -0.3);
  for (const px of [-2.2, 2.2]) box(g, 0.18, 2.9, 0.18, 'white', px, 0, 2.4);
  box(g, 4.6, 0.14, 1.3, 'white', 0, 0, 2);
  box(g, 1.6, 0.07, 0.5, 'white', 0.7, 0, 2.85);
  windowAt(g, -1.1, 0.9, 1.5, 1.1, 1);
  box(g, 1.14, 2.06, 0.08, 'white', 0.7, 0.14, 1.48);
  const inside = box(g, 0.94, 1.9, 0.08, 'glass', 0.7, 0.14, 1.5);
  inside.material = new MeshLambertMaterial({ color: C.glass });
  const hinge = new Group();
  hinge.position.set(0.23, 0.14, 1.58);
  box(hinge, 0.94, 1.9, 0.07, doorColor, 0.47);
  box(hinge, 0.07, 0.07, 0.12, 'orange', 0.8, 0.9);
  g.add(hinge);
  for (const px of [-1.8, 1.75]) { cyl(g, 0.2, 0.32, 'coral', px, 0.14, 2.2, 8); const b = new Mesh(new IcosahedronGeometry(0.34, 0), mat('leaf')); b.position.set(px, 0.72, 2.2); b.castShadow = true; g.add(b); }
  g.position.set(x, 0, roadZ(x) - 4.6);
  return { g, open(t) { hinge.rotation.y = -1.9 * t; inside.material.color.set(C.glass).lerp(new Color(C.lit), t); } };
}

function tree(x, z, s = 1) {
  const g = new Group();
  cyl(g, 0.11, 1.2, 'trunk', 0, 0, 0, 6);
  const crown = new Group();
  crown.position.y = 1.15;
  for (const [cx, cy, cz, r, c] of [[0, 0.65, 0, 0.82, 'leaf'], [0.55, 0.3, 0.2, 0.55, 'leaf2'], [-0.5, 0.35, 0.15, 0.58, 'leaf'], [0.05, 0.4, -0.5, 0.55, 'leaf2']]) {
    const m = new Mesh(new IcosahedronGeometry(r, 1), mat(c));
    m.position.set(cx, cy, cz);
    m.castShadow = m.receiveShadow = true;
    crown.add(m);
  }
  g.add(crown);
  g.position.set(x, 0, z);
  g.scale.setScalar(s);
  return { g, crown, phase: rnd() * 6 };
}

function cow(x, z, turn) {
  const g = new Group();
  box(g, 1, 0.5, 0.46, 'cow', 0, 0.42);
  box(g, 0.34, 0.3, 0.48, 'trunk', -0.12, 0.6);
  for (const [lx, lz] of [[-0.38, 0.14], [-0.38, -0.14], [0.38, 0.14], [0.38, -0.14]]) box(g, 0.12, 0.44, 0.12, 'cow', lx, 0, lz);
  const head = new Group();
  head.position.set(0.55, 0.86, 0);
  box(head, 0.36, 0.28, 0.26, 'cow', 0.12, -0.1);
  box(head, 0.12, 0.17, 0.2, 'rose', 0.34, -0.1);
  for (const s of [1, -1]) { const horn = new Mesh(new ConeGeometry(0.045, 0.22, 5), mat('trunk')); horn.position.set(0, 0.26, s * 0.1); head.add(horn); }
  g.add(head);
  g.position.set(x, 0, z);
  g.rotation.y = turn;
  return { g, head };
}

function cargoAuto() {
  const g = new Group();
  const body = new Group();
  g.add(body);
  // Faces +x
  box(body, 2.5, 0.16, 1.2, 'deep', -0.1, 0.36);
  box(body, 1.5, 0.1, 1.24, 'metal', -0.62, 0.52);
  for (const z of [0.6, -0.6]) box(body, 1.5, 0.4, 0.06, 'white', -0.62, 0.62, z);
  box(body, 0.06, 0.4, 1.2, 'white', -1.36, 0.62);
  box(body, 0.92, 0.6, 1.16, 'green', 0.62, 0.52);
  box(body, 0.12, 1.5, 1.16, 'green', 0.18, 0.52);
  box(body, 0.05, 0.62, 1, 'glass', 1.03, 1.12);
  for (const z of [0.55, -0.55]) box(body, 0.07, 0.72, 0.07, 'green', 1.02, 1.1, z);
  box(body, 1.12, 0.14, 1.28, 'white', 0.62, 1.8);
  box(body, 0.34, 0.42, 0.62, 'green', 1.2, 0.42);
  for (const z of [0.36, -0.36]) { const l = cyl(body, 0.1, 0.06, 'lit', 1.38, 0.72, z); l.rotation.z = Math.PI / 2; }
  // Driver
  box(body, 0.34, 0.46, 0.44, 'sky', 0.52, 1.02);
  const face = new Mesh(new IcosahedronGeometry(0.17, 1), mat('trunk'));
  face.position.set(0.54, 1.62, 0);
  body.add(face);
  const wheels = [[1.12, 0], [-0.85, 0.56], [-0.85, -0.56]].map(([x, z]) => {
    const w = new Group();
    w.position.set(x, 0.28, z);
    const tyre = cyl(w, 0.28, 0.18, 'tank', 0, -0.09, 0, 18);
    const hub = cyl(w, 0.13, 0.2, 'metal', 0, -0.1, 0, 5);
    for (const m of [tyre, hub]) { m.position.y = 0; m.rotation.x = Math.PI / 2; }
    g.add(w);
    return w;
  });
  return { g, body, wheels };
}

function parcel() {
  const g = new Group();
  box(g, 0.74, 0.58, 0.62, 'card');
  box(g, 0.76, 0.59, 0.13, 'tape');
  box(g, 0.3, 0.2, 0.02, 'white', 0.16, 0.24, 0.31);
  return g;
}

function kite(x, y, z, a, b) {
  const g = new Group();
  const shape = (color, side) => {
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute([0, 0.75, 0, side * 0.58, 0.1, 0, 0, -0.75, 0], 3));
    geo.computeVertexNormals();
    return new Mesh(geo, new MeshLambertMaterial({ color: C[color], side: DoubleSide }));
  };
  const sail = new Group();
  sail.add(shape(a, 1), shape(b, -1));
  sail.position.set(x, y, z);
  sail.rotation.z = 0.3;
  const string = new Line(new BufferGeometry(), new LineBasicMaterial({ color: C.deep, transparent: true, opacity: 0.45 }));
  g.add(sail, string);
  return { g, sail, string, home: new Vector3(x, y, z), phase: rnd() * 6 };
}

const FRAMES = [
  // where in the story, which way the camera leans, how far away, how high it looks
  { p: 0, lean: 5, dist: 27, up: 1.7 },
  { p: 0.25, lean: 4, dist: 17, up: 1.4 },
  { p: 0.5, lean: 6, dist: 19, up: 1.2 },
  { p: 0.72, lean: -3, dist: 27, up: 1.4 },
  { p: 1, lean: -4, dist: 18, up: 1.5 },
];
const frameAt = (p) => {
  const i = Math.max(1, FRAMES.findIndex((f) => p <= f.p));
  const [a, b] = [FRAMES[i - 1], FRAMES[i]];
  const t = smooth(p, a.p, b.p);
  return { lean: mix(a.lean, b.lean, t), dist: mix(a.dist, b.dist, t), up: mix(a.up, b.up, t) };
};

/**
 * progress: 0 waiting, 0.25 booked, 0.5 collected, 0.75 on the road, 1 delivered.
 * tour: drives back and forth by itself. shift: moves the subject aside to leave room for text.
 */
export function mountCity(canvas, { still = false, tour = false, shift = [0, 0], start = 0, pace = 4 } = {}) {
  seed = 7;
  const scene = new Scene();
  const camera = new PerspectiveCamera(24, 1, 1, 160);

  scene.add(new HemisphereLight('#ffffff', '#e8d9c0', 2.15));
  const sun = new DirectionalLight('#fff0dc', 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 14, bottom: -12, near: 1, far: 60 });
  sun.shadow.normalBias = 0.04;
  scene.add(sun, sun.target);

  const ground = new Mesh(new PlaneGeometry(200, 60), new ShadowMaterial({ color: '#2b5560', opacity: 0.26 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.z = -24.2;
  ground.receiveShadow = true;
  scene.add(ground, ribbon(1.75, 'white', 0.02), ribbon(1.3, 'road', 0.035));
  for (let i = 1; i < 34; i++) scene.add(ribbon(0.05, 'line', 0.05, i / 34 - 0.007, i / 34 + 0.007, 3));

  const from = home(-17, 'sky', 'coral');
  const to = home(17, 'coral', 'green');
  scene.add(from.g, to.g);
  scene.add(
    flats(-11.6, 3, 'pistachio'), shop(-8, 'white', 'coral'), flats(-4.4, 2, 'rose', 2.6), flats(-1, 4, 'white', 3.2),
    shop(2.6, 'sky', 'green'), flats(6.1, 3, 'coral', 2.6), flats(9.6, 2, 'pistachio', 3), shop(12.9, 'white', 'green'), flats(22, 3, 'white')
  );
  // A second row behind
  for (const [x, f, c, w] of [[-13.5, 4, 'white', 3], [-9.4, 5, 'coral', 2.6], [-5.6, 4, 'sky', 3], [0.8, 3, 'pistachio', 2.6], [4.2, 5, 'rose', 3], [8, 4, 'white', 2.8], [12, 5, 'sky', 3]]) {
    const b = flats(x, f, c, w);
    b.position.z -= 4.4;
    scene.add(b);
  }

  const trees = [[-13.9, -1.6, 1.15], [-6.2, 4.9, 1], [-2.6, 2.6, 0.85], [6.4, 1.9, 1.1], [14.4, -1.4, 1.1], [20.4, -1.7, 1.2], [1.6, 2, 0.8], [11.5, 5, 0.95], [20.6, 5.2, 0.85]].map((t) => tree(...t));
  const cows = [cow(-0.4, 1.3, 0.6), cow(9.7, 4.6, 2.7)];
  scene.add(...trees.map((t) => t.g), ...cows.map((c) => c.g));

  // Steps down to the lake, and the lake itself
  for (let i = 0; i < 3; i++) box(scene, 120, 0.2, 0.46, i % 2 ? 'white' : 'stone', 0, -0.16 - i * 0.18, 6 + i * 0.46);
  const water = new Mesh(new PlaneGeometry(120, 30, 110, 26), new MeshLambertMaterial({ color: '#9cc8cd', flatShading: true }));
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, -0.6, 22.1);
  water.receiveShadow = true;
  const swell = water.geometry.attributes.position;
  const ripple = (t) => {
    for (let i = 0; i < swell.count; i++) {
      const x = swell.getX(i);
      const y = swell.getY(i);
      swell.setZ(i, Math.sin(x * 0.7 + t) * 0.07 + Math.sin(y * 1.1 - t * 0.8 + x * 0.3) * 0.08);
    }
    swell.needsUpdate = true;
  };
  ripple(0);
  const boat = new Group();
  box(boat, 1.9, 0.26, 0.74, 'orange');
  box(boat, 1.6, 0.05, 0.5, 'white', 0, 0.24);
  for (const s of [1, -1]) box(boat, 0.42, 0.24, 0.42, 'orange', s * 1.05, 0.08);
  box(boat, 0.16, 0.08, 0.7, 'trunk', 0.2, 0.28);
  boat.position.set(-13.4, -0.6, 8.9);
  boat.rotation.y = 0.3;
  scene.add(water, boat);

  // Street lights and the wires between them
  const poles = [-10.4, -5.6, -0.2, 5, 10.9, 19.4].map((x) => {
    const z = roadZ(x) + 2.1;
    cyl(scene, 0.06, 3.7, 'tank', x, 0, z, 6);
    box(scene, 0.9, 0.06, 0.06, 'tank', x, 3.45, z);
    return new Vector3(x, 3.52, z);
  });
  for (let i = 1; i < poles.length; i++) {
    const mid = poles[i - 1].clone().lerp(poles[i], 0.5);
    mid.y -= 0.55;
    const wire = new CatmullRomCurve3([poles[i - 1], mid, poles[i]]);
    scene.add(new Line(new BufferGeometry().setFromPoints(wire.getPoints(16)), new LineBasicMaterial({ color: C.deep })));
  }

  const kites = [kite(-10, 9.6, -7, 'coral', 'white'), kite(3.4, 10.4, -7, 'green', 'pistachio'), kite(13.4, 9.6, -7, 'sky', 'white')];
  scene.add(...kites.map((k) => k.g));

  const auto = cargoAuto();
  // The company's mascot on both sides of the cab
  let refresh;
  const badge = new TextureLoader().load('/logo.png', () => refresh?.());
  badge.colorSpace = SRGBColorSpace;
  for (const s of [1, -1]) {
    box(auto.body, 0.74, 0.68, 0.02, 'white', 0.62, 0.5, s * 0.585);
    const m = new Mesh(new PlaneGeometry(0.51, 0.62), new MeshLambertMaterial({ map: badge, transparent: true }));
    m.position.set(0.62, 0.84, s * 0.605);
    if (s < 0) m.rotation.y = Math.PI;
    auto.body.add(m);
  }
  const box3 = parcel();
  scene.add(auto.g, box3);

  const length = road.getLength();
  const uAt = (x) => { let u = 0; while (u < 1 && road.getPointAt(u).x < x) u += 0.002; return u; };
  const [u0, u1] = [uAt(-14.6), uAt(15.2)];
  const doorstep = (h) => h.g.position.clone().add(new Vector3(0.7, 0.07, 3));
  const [stepA, stepB] = [doorstep(from), doorstep(to)];
  const bed = new Vector3();
  const spot = new Vector3();
  const look = new Vector3();
  const pointer = { x: 0, y: 0 };
  const lean = { x: 0, y: 0 };

  let target = start;
  let p = still ? start : tour ? 0.55 : Math.min(start, 0);
  let clock = 0;
  let width = 1;

  function place(time) {
    const u = mix(u0, u1, smooth(p, 0.52, 0.92));
    const at = road.getPointAt(u);
    const dir = road.getTangentAt(u);
    auto.g.position.copy(at);
    auto.g.rotation.y = Math.atan2(-dir.z, dir.x);
    for (const w of auto.wheels) w.rotation.z = (-u * length) / 0.28;
    const rolling = p > 0.53 && p < 0.91;
    auto.body.position.y = still ? 0 : rolling ? Math.sin(time * 22) * 0.018 : Math.sin(time * 30) * 0.006;
    auto.g.updateMatrixWorld();
    bed.set(-0.62, 0.62, 0);
    auto.g.localToWorld(bed);

    const load = smooth(p, 0.3, 0.46);
    const drop = smooth(p, 0.93, 0.995);
    if (load < 1) {
      box3.position.lerpVectors(stepA, bed, load);
      box3.position.y += Math.sin(load * Math.PI) * 2.4;
      box3.rotation.set(0, load * Math.PI * 2, 0);
      if (!still && load === 0) box3.position.y += Math.max(0, Math.sin(time * 2.6)) ** 3 * 0.32;
    } else {
      box3.position.lerpVectors(bed, stepB, drop);
      box3.position.y += Math.sin(drop * Math.PI) * 2.4 + auto.body.position.y;
      box3.rotation.set(0, auto.g.rotation.y * (1 - drop) + drop * Math.PI * 2, 0);
    }
    from.open(1 - smooth(p, 0.34, 0.5));
    to.open(smooth(p, 0.9, 1));

    // Follow the parcel through the story
    const f = frameAt(p);
    spot.copy(load < 1 ? stepA : at).lerp(stepB, drop);
    if (load < 1) spot.lerp(at, load);
    const narrow = width < 700 ? 1.3 + (shift[1] ? 0.45 : 0) : 1;
    look.set(spot.x, f.up - 0.9, spot.z - 0.4);
    camera.position.set(look.x + f.lean + lean.x * 2, look.y + f.dist * 0.52 * narrow - lean.y, look.z + f.dist * narrow);
    camera.lookAt(look);
    sun.position.set(spot.x - 9, 19, spot.z + 11);
    sun.target.position.copy(spot);
  }

  function frame(time, dt) {
    if (tour) {
      clock += dt;
      p = 0.54 + 0.36 * (0.5 - 0.5 * Math.cos(clock * 0.22));
    } else {
      p = still ? target : damp(p, target, pace, dt);
      if (Math.abs(p - target) < 0.0004) p = target;
    }
    lean.x = damp(lean.x, pointer.x, 3, dt);
    lean.y = damp(lean.y, pointer.y, 3, dt);
    if (!still) {
      ripple(time);
      boat.position.y = -0.6 + Math.sin(time * 0.9) * 0.05;
      boat.rotation.x = Math.sin(time * 0.7) * 0.05;
      for (const t of trees) t.crown.rotation.set(Math.sin(time * 0.9 + t.phase) * 0.035, 0, Math.sin(time * 1.2 + t.phase) * 0.045);
      cows.forEach((c, i) => { c.head.rotation.z = Math.sin(time * 0.8 + i * 2) > 0.4 ? damp(c.head.rotation.z, -0.55, 2, dt) : damp(c.head.rotation.z, 0, 2, dt); });
    }
    for (const k of kites) {
      const t = still ? 0 : time;
      k.sail.position.set(k.home.x + Math.sin(t * 0.7 + k.phase) * 0.9, k.home.y + Math.sin(t * 1.1 + k.phase) * 0.45, k.home.z);
      k.sail.rotation.z = 0.3 + Math.sin(t * 1.4 + k.phase) * 0.18;
      const end = new Vector3(k.home.x - 1.8, 5.4, k.home.z + 1);
      const mid = k.sail.position.clone().lerp(end, 0.5);
      mid.y -= 0.9;
      k.string.geometry.setFromPoints(new CatmullRomCurve3([k.sail.position, mid, end]).getPoints(14));
    }
    place(time);
    return p !== target && !tour;
  }

  const stage = createStage(canvas, scene, camera, {
    frame,
    still,
    resize(w, h) {
      width = w;
      const [sx, sy] = w < 900 ? [0, shift[1]] : [shift[0], 0];
      camera.setViewOffset(w, h, -w * sx, -h * sy, w, h);
    },
  });
  refresh = stage.wake;
  const move = (e) => { pointer.x = (e.clientX / innerWidth) * 2 - 1; pointer.y = (e.clientY / innerHeight) * 2 - 1; };
  if (!still) addEventListener('pointermove', move, { passive: true });
  if (import.meta.env.DEV) window.__city = { set: (v) => { p = target = v; stage.wake(); }, info: () => stage.renderer.info.render };

  return {
    set(next) { target = next; stage.wake(); },
    dispose() { removeEventListener('pointermove', move); stage.dispose(); paint.clear(); },
  };
}
