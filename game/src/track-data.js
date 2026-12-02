// track-data.js — the two Ember Circuit layouts and the spline maths that
// turn a handful of control points into a drivable centreline with samples,
// normals and cumulative distances. Everything else (physics, AI, rendering)
// reads the samples built here.

export const ROAD_HALF_WIDTH = 58;
export const SAMPLE_STEP = 14;

export const TRACKS = [
  {
    id: 'ember-loop',
    name: 'Ember Loop',
    blurb: 'A fast, flowing circuit with one hairpin that punishes late braking.',
    grass: '#2e5d33',
    grassAlt: '#33683a',
    // Control points of the closed centreline, in world units (x right, y down).
    points: [
      [0, -520], [420, -560], [760, -430], [880, -140], [720, 60],
      [760, 330], [520, 520], [180, 470], [40, 250], [-180, 330],
      [-430, 470], [-720, 380], [-820, 90], [-640, -180], [-700, -430],
      [-380, -540],
    ],
  },
  {
    id: 'harbor-serpent',
    name: 'Harbor Serpent',
    blurb: 'Tight esses along the docks. Grip beats top speed here.',
    grass: '#274b4a',
    grassAlt: '#2c5452',
    points: [
      [0, -480], [300, -520], [520, -350], [330, -160], [520, 30],
      [680, 240], [430, 430], [80, 360], [-60, 140], [-320, 220],
      [-560, 420], [-800, 260], [-700, -40], [-820, -300], [-480, -470],
      [-200, -380],
    ],
  },
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Build evenly spaced centreline samples for a track definition.
// Each sample: { x, y, tx, ty (unit tangent), nx, ny (unit normal), dist }.
export function buildTrack(definition) {
  const pts = definition.points;
  const n = pts.length;
  const dense = [];
  const perSegment = 40;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i + n - 1) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < perSegment; s++) {
      dense.push(catmullRom(p0, p1, p2, p3, s / perSegment));
    }
  }
  // Resample to roughly SAMPLE_STEP spacing by walking the dense polyline.
  const samples = [];
  let carry = 0;
  let prev = dense[dense.length - 1];
  for (const p of dense) {
    carry += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
    prev = p;
    if (carry >= SAMPLE_STEP) {
      samples.push({ x: p[0], y: p[1] });
      carry = 0;
    }
  }
  const count = samples.length;
  let total = 0;
  for (let i = 0; i < count; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % count];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    a.tx = dx / len;
    a.ty = dy / len;
    a.nx = -a.ty;
    a.ny = a.tx;
    a.dist = total;
    total += len;
    a.segLen = len;
  }
  return { definition, samples, length: total, count };
}

// Nearest sample index to a world point, searching near a hint index first so
// per-frame lookups stay cheap. Returns { index, lateral, along } where
// lateral is the signed distance from the centreline (positive = left side).
export function nearestSample(track, x, y, hint = 0) {
  const { samples, count } = track;
  let best = hint;
  let bestD2 = Infinity;
  const windowSize = 24;
  for (let k = -windowSize; k <= windowSize; k++) {
    const i = ((hint + k) % count + count) % count;
    const dx = x - samples[i].x;
    const dy = y - samples[i].y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) { bestD2 = d2; best = i; }
  }
  // If the window missed (teleport/reset), fall back to a full scan.
  if (bestD2 > 400 * 400) {
    for (let i = 0; i < count; i++) {
      const dx = x - samples[i].x;
      const dy = y - samples[i].y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) { bestD2 = d2; best = i; }
    }
  }
  const s = samples[best];
  const lateral = (x - s.x) * s.nx + (y - s.y) * s.ny;
  return { index: best, lateral, dist: s.dist };
}

// Curvature ahead: how sharply the centreline turns over the next samples.
// AI drivers and the brake-warning sign read this.
export function curvatureAhead(track, index, ahead = 10) {
  const { samples, count } = track;
  const a = samples[index % count];
  const b = samples[(index + ahead) % count];
  const dot = a.tx * b.tx + a.ty * b.ty;
  return Math.acos(Math.max(-1, Math.min(1, dot)));
}
