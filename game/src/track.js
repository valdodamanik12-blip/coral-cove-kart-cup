// The Coral Cove circuit: a closed Catmull-Rom loop sampled into a
// centreline the physics, AI, lap counter and minimap all share.
//
// Layout (north up): the start straight runs along the south shore,
// a fast right sweeper climbs the east beach, a tight hairpin folds
// back at the lighthouse point, the back straight crosses the island
// past the grandstand, and a double-apex left drops you home. A sandy
// shortcut chord cuts the hairpin — quicker if you carry the speed,
// slower if you bog down in the sand.

import { SAMPLES, TRACK_WIDTH, WORLD } from './config.js';

const CONTROL_POINTS = [
  [760, 1640], [1300, 1700], [1880, 1660], [2320, 1460],   // start straight, east sweeper
  [2500, 1120], [2380, 760], [2050, 560], [1700, 640],      // lighthouse hairpin
  [1420, 430], [1050, 400], [720, 560], [520, 900],         // back straight, grandstand
  [560, 1260], [640, 1500],                                  // double-apex left home
];

// The shortcut: a dirt chord across the hairpin infield.
export const SHORTCUT = { from: [2260, 980], to: [1810, 610], width: 120 };

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const points = [];
  const n = CONTROL_POINTS.length;
  for (let i = 0; i < SAMPLES; i++) {
    const u = (i / SAMPLES) * n;
    const seg = Math.floor(u) % n;
    const t = u - Math.floor(u);
    const [x, y] = catmullRom(
      CONTROL_POINTS[(seg - 1 + n) % n], CONTROL_POINTS[seg],
      CONTROL_POINTS[(seg + 1) % n], CONTROL_POINTS[(seg + 2) % n], t,
    );
    points.push({ x, y, tx: 0, ty: 0, nx: 0, ny: 0, curve: 0 });
  }
  let length = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const p = points[i];
    const next = points[(i + 1) % SAMPLES];
    const prev = points[(i - 1 + SAMPLES) % SAMPLES];
    const dx = next.x - prev.x, dy = next.y - prev.y;
    const d = Math.hypot(dx, dy) || 1;
    p.tx = dx / d; p.ty = dy / d;
    p.nx = -p.ty; p.ny = p.tx;
    length += Math.hypot(next.x - p.x, next.y - p.y);
  }
  // Curvature ahead, smoothed: the AI brakes for what it can see coming.
  for (let i = 0; i < SAMPLES; i++) {
    let worst = 0;
    for (let k = 4; k <= 46; k += 6) {
      const a = points[(i + k) % SAMPLES];
      const b = points[(i + k + 14) % SAMPLES];
      const turn = Math.abs(Math.atan2(a.tx * b.ty - a.ty * b.tx, a.tx * b.tx + a.ty * b.ty));
      worst = Math.max(worst, turn);
    }
    points[i].curve = worst;
  }
  return { points, length, width: TRACK_WIDTH };
}

export function pointAt(track, sampleFloat, lateral = 0) {
  const wrapped = ((sampleFloat % SAMPLES) + SAMPLES) % SAMPLES;
  const i = Math.floor(wrapped);
  const f = wrapped - i;
  const a = track.points[i];
  const b = track.points[(i + 1) % SAMPLES];
  return {
    x: a.x + (b.x - a.x) * f + a.nx * lateral,
    y: a.y + (b.y - a.y) * f + a.ny * lateral,
    tx: a.tx, ty: a.ty, nx: a.nx, ny: a.ny,
    angle: Math.atan2(a.ty, a.tx),
  };
}

// Nearest centreline sample near a kart's last known sample. The search
// window is wide enough to credit the sandy shortcut, narrow enough
// that driving backwards across the island cannot fake a lap.
export function nearestSample(track, x, y, hint) {
  let best = hint, bestDist = Infinity;
  for (let k = -170; k <= 170; k++) {
    const i = (((hint + k) % SAMPLES) + SAMPLES) % SAMPLES;
    const p = track.points[i];
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < bestDist) { bestDist = d; best = i; }
  }
  const p = track.points[best];
  const lateral = (x - p.x) * p.nx + (y - p.y) * p.ny;
  return { index: best, lateral, distance: Math.sqrt(bestDist) };
}

export function distanceToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

// Surface under a point: 'road' | 'shortcut' | 'offroad'. The shortcut
// sand is grippier than grass but still slower than asphalt.
export function surfaceAt(track, x, y, hint) {
  const near = nearestSample(track, x, y, hint);
  if (Math.abs(near.lateral) <= track.width / 2) return { kind: 'road', ...near };
  const d = distanceToSegment(x, y, SHORTCUT.from[0], SHORTCUT.from[1], SHORTCUT.to[0], SHORTCUT.to[1]);
  if (d <= SHORTCUT.width / 2) return { kind: 'shortcut', ...near };
  return { kind: 'offroad', ...near };
}

// Item crate rows: five spots around the lap, three crates abreast so
// taking the racing line and taking a crate are different choices.
export const CRATE_ROWS = [0.055, 0.24, 0.47, 0.68, 0.845];
export function cratePositions(track) {
  const crates = [];
  for (const frac of CRATE_ROWS) {
    for (const lateral of [-58, 0, 58]) {
      const p = pointAt(track, frac * SAMPLES, lateral);
      crates.push({ x: p.x, y: p.y, lateral, frac, cooldown: 0, spin: frac * 9 + lateral });
    }
  }
  return crates;
}

// Boost pads on the two straights: free speed for holding the line.
export const BOOST_PADS = [
  { frac: 0.155, lateral: -34 }, { frac: 0.155, lateral: 34 },
  { frac: 0.575, lateral: 0 },
  { frac: 0.965, lateral: -40 }, { frac: 0.965, lateral: 40 },
];
export function boostPadPositions(track) {
  return BOOST_PADS.map((pad) => {
    const p = pointAt(track, pad.frac * SAMPLES, pad.lateral);
    return { ...pad, x: p.x, y: p.y, angle: p.angle };
  });
}

export const inWorld = (x, y) => x >= 0 && y >= 0 && x <= WORLD.width && y <= WORLD.height;
