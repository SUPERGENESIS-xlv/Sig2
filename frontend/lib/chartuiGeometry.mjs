// Pure-JS geometry for ChartUI researchers: closed knot tubes as exact meshes (binary STL), and explicitly named "equality" rules between shapes.
// No dependencies, no network, no file access here (the CLI does the writing).

export const KINDS = ['trefoil', 'figure_eight', 'torus_knot'];

const gcd = (a, b) => (b ? gcd(b, a % b) : a);
export const coprimeWith = (p) => { let q = 2; while (gcd(p, q) !== 1) q++; return q; };

export function centerline(kind, u, turns = 3) {
  const t = u * Math.PI * 2;
  if (kind === 'figure_eight') {
    const r = (2 + Math.cos(2 * t)) * 0.6;
    return [r * Math.cos(3 * t), r * Math.sin(3 * t), Math.sin(4 * t)];
  }
  if (kind === 'torus_knot') { // T(p, q) with q the smallest number >= 2 sharing no factor with p, so it is one closed knot
    const p = Math.max(2, Math.round(turns)), q = coprimeWith(p), r = 2 + Math.cos(q * t);
    return [r * Math.cos(p * t) * 0.6, r * Math.sin(p * t) * 0.6, Math.sin(q * t)];
  }
  if (kind !== 'trefoil') throw new Error(`unknown knot kind: ${kind}`);
  return [Math.sin(t) + 2 * Math.sin(2 * t), Math.cos(t) - 2 * Math.cos(2 * t), -Math.sin(3 * t)];
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => mul(a, 1 / (len(a) || 1));
const rot = (v, axis, ang) => add(add(mul(v, Math.cos(ang)), mul(cross(axis, v), Math.sin(ang))), mul(axis, dot(axis, v) * (1 - Math.cos(ang)))); // Rodrigues

// Closed tube: parallel-transport frames, with the leftover twist (holonomy) spread evenly so the last ring meets the first exactly.
export function tubeMesh(kind, { samples = 240, radius = 0.38, sides = 16, turns = 3 } = {}) {
  if (!(samples >= 16 && samples <= 4096) || !(sides >= 3 && sides <= 128) || !(radius > 0 && radius < 1)) throw new Error('samples 16..4096, sides 3..128, radius 0..1');
  const N = samples, S = sides, P = [], T = [];
  for (let i = 0; i < N; i++) P.push(centerline(kind, i / N, turns));
  for (let i = 0; i < N; i++) T.push(unit(sub(P[(i + 1) % N], P[(i - 1 + N) % N])));
  const helper = Math.abs(T[0][2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const n0 = unit(cross(T[0], helper)), frames = [n0];
  let n = n0;
  for (let i = 1; i <= N; i++) {
    const a = T[i - 1], b = T[i % N], ax = cross(a, b), s = len(ax);
    if (s > 1e-12) n = rot(n, mul(ax, 1 / s), Math.atan2(s, dot(a, b)));
    n = unit(sub(n, mul(T[i % N], dot(n, T[i % N]))));
    if (i < N) frames.push(n);
  }
  // twist: signed angle from the start normal to the transported one, about the start tangent
  const twist = Math.atan2(dot(cross(n0, n), T[0]), dot(n0, n));
  const V = [];
  for (let i = 0; i < N; i++) {
    const ni = rot(frames[i], T[i], -twist * (i / N)), bi = cross(T[i], ni);
    for (let j = 0; j < S; j++) {
      const ph = (2 * Math.PI * j) / S;
      V.push(add(P[i], add(mul(ni, radius * Math.cos(ph)), mul(bi, radius * Math.sin(ph)))));
    }
  }
  let F = [];
  for (let i = 0; i < N; i++) for (let j = 0; j < S; j++) {
    const a = i * S + j, b = i * S + ((j + 1) % S), c = ((i + 1) % N) * S + j, d = ((i + 1) % N) * S + ((j + 1) % S);
    F.push([a, b, d], [a, d, c]);
  }
  let vol = 0; // signed volume: make the normals point outward
  for (const [a, b, c] of F) vol += dot(V[a], cross(V[b], V[c])) / 6;
  if (vol < 0) F = F.map(([a, b, c]) => [a, c, b]);
  // self-clearance: smallest distance between centerline points that are far apart ALONG the curve; below 2*radius the tube would pass through itself
  const L = [0]; for (let i = 1; i <= N; i++) L.push(L[i - 1] + len(sub(P[i % N], P[i - 1])));
  const total = L[N]; let clearance = Infinity;
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
    const d = L[j] - L[i];
    if (Math.min(d, total - d) > 4 * radius) clearance = Math.min(clearance, len(sub(P[i], P[j])));
  }
  return { vertices: V, triangles: F, volume: Math.abs(vol), clearance, selfIntersects: clearance < 2 * radius, maxSafeRadius: clearance / 2 };
}

// Binary STL, same layout as mesh_meta.py: 80-byte header, uint32 count, 50 bytes per triangle (normal, 3 vertices as float32 LE, 2 attribute bytes).
export function toStl(mesh, header = 'ChartUI mesh_meta') {
  const { vertices: V, triangles: F } = mesh, buf = Buffer.alloc(84 + 50 * F.length);
  buf.write(header, 0, 80, 'latin1'); buf.writeUInt32LE(F.length, 80);
  F.forEach(([a, b, c], k) => {
    const nrm = unit(cross(sub(V[b], V[a]), sub(V[c], V[a])));
    let o = 84 + 50 * k;
    for (const v of [nrm, V[a], V[b], V[c]]) for (const x of v) { buf.writeFloatLE(x, o); o += 4; }
  });
  return buf;
}

// ---- Named equality rules ---------------------------------------------------------------------------------------------
// "point === triangle" or "point === car" is never silent: you must name the rule that makes it true, and every answer says which rule decided it.
export const point = (at) => ({ kind: 'point', at });
export const triangle = (v) => ({ kind: 'triangle', v });
export const car = (anchor, size = [4, 2, 1.5]) => ({ kind: 'car', anchor, size }); // anchor = reference point on the ground under the car

const vec = (x, n = 3) => { if (!Array.isArray(x) || x.length !== n || !x.every(Number.isFinite)) throw new Error('bad coordinates'); return x; };
export function centroid(s) {
  if (s.kind === 'point') return vec(s.at);
  if (s.kind === 'triangle') { const [a, b, c] = s.v.map((p) => vec(p)); return mul(add(add(a, b), c), 1 / 3); }
  if (s.kind === 'car') { const a = vec(s.anchor), z = vec(s.size)[2]; return [a[0], a[1], a[2] + z / 2]; }
  throw new Error(`unknown shape kind: ${s.kind}`);
}
export function anchorOf(s) {
  if (s.kind === 'point') return vec(s.at);
  if (s.kind === 'triangle') return vec(s.v[0]);
  if (s.kind === 'car') return vec(s.anchor);
  throw new Error(`unknown shape kind: ${s.kind}`);
}
const near = (a, b, tol) => len(sub(a, b)) <= tol;
const pts = (s) => (s.kind === 'point' ? [s.at] : s.kind === 'triangle' ? s.v : [s.anchor]);

const RULES = new Map([
  ['strict', (a, b, tol) => {
    const same = a.kind === b.kind && pts(a).length === pts(b).length && pts(a).every((p, i) => near(p, pts(b)[i], tol)) && (a.kind !== 'car' || a.size.every((x, i) => Math.abs(x - b.size[i]) <= tol));
    return { equal: same, reason: same ? 'same kind and coordinates' : 'different kind or coordinates' };
  }],
  ['degenerate', (a, b, tol) => {
    const [p, t] = a.kind === 'point' ? [a, b] : [b, a];
    if (p.kind !== 'point' || t.kind !== 'triangle') return { equal: false, reason: 'needs one point and one triangle' };
    const ok = t.v.every((v) => near(vec(v), vec(p.at), tol));
    return { equal: ok, reason: ok ? 'all three vertices collapsed onto the point' : 'triangle has not collapsed onto the point' };
  }],
  ['location', (a, b, tol) => {
    const ok = near(centroid(a), centroid(b), tol);
    return { equal: ok, reason: ok ? 'centres coincide' : 'centres differ' };
  }],
  ['anchor', (a, b, tol) => {
    const ok = near(anchorOf(a), anchorOf(b), tol);
    return { equal: ok, reason: ok ? 'reference points coincide' : 'reference points differ' };
  }],
]);
export const ruleNames = () => [...RULES.keys()];
export function defineRule(name, fn) {
  if (!/^[a-z][a-z0-9_-]{1,31}$/.test(name) || RULES.has(name)) throw new Error('rule name must be new, lowercase, 2-32 chars');
  RULES.set(name, fn);
}
export function equal(a, b, rule, tol = 1e-9) {
  if (!RULES.has(rule)) throw new Error(`unknown rule: ${rule} (known: ${ruleNames().join(', ')})`);
  if (!(tol >= 0 && tol < 1e3)) throw new Error('bad tolerance');
  return { rule, ...RULES.get(rule)(a, b, tol) };
}

// ---- Digest-log audit (same chain as kaggle/lego_circuit/digestlog.py) ---------------------------------------------
import { createHash } from 'node:crypto';
const esc = (s) => JSON.stringify(s).replace(/[\u0080-￿]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
export function canon(o) {
  if (Array.isArray(o)) return '[' + o.map(canon).join(',') + ']';
  if (o && typeof o === 'object') return '{' + Object.keys(o).sort().map((k) => esc(k) + ':' + canon(o[k])).join(',') + '}';
  return typeof o === 'string' ? esc(o) : JSON.stringify(o);
}
export function verifyLog(entries, expectHead) {
  let prev = '0'.repeat(64);
  const allowed = new Set(['i', 't', 'aud', 'fields', 'bytes', 'digest', 'decision', 'reason', 'prev', 'h']);
  entries.forEach((e, i) => {
    const body = Object.fromEntries(Object.entries(e).filter(([k]) => k !== 'h'));
    if (e.i !== i || e.prev !== prev || createHash('sha256').update(canon(body)).digest('hex') !== e.h) throw new Error(`chain broken at entry ${i}`);
    if (Object.keys(e).some((k) => !allowed.has(k))) throw new Error(`unexpected key at entry ${i}`);
    prev = e.h;
  });
  if (expectHead && prev !== expectHead) throw new Error('head differs: entries were cut off or replaced');
  return { entries: entries.length, head: prev };
}
