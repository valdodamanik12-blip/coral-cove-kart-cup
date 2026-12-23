// Coral Cove Kart Cup — shared tuning and the cast of racers.
// Everything the other modules need to agree on lives here so the
// physics, the AI and the painter never drift apart.

export const WORLD = { width: 2800, height: 2050 };
export const TRACK_WIDTH = 196;          // asphalt width in world units
export const SAMPLES = 900;              // centreline samples around the loop
export const TOTAL_LAPS = 3;
export const KART_COUNT = 8;

export const PHYSICS = {
  engine: 355,          // forward acceleration at full throttle
  reverse: 190,
  brake: 520,
  drag: 0.55,           // quadratic-ish top-speed shaping
  topSpeed: 432,
  boostTopSpeed: 585,
  offroadTopSpeed: 205,
  grip: 9.5,            // how fast sideways slide is killed, per second
  driftGrip: 2.1,       // ...and while drifting, so the kart really slides
  steerRate: 2.55,      // radians per second at speed
  driftSteerRate: 3.35,
  kartRadius: 26,
};

// The eight racers. The player is always Coral (index 0); the rest are
// driven by the AI in karts.js. Colours are deliberately far apart so
// every kart reads at a glance on the minimap and in a screenshot.
export const RACERS = [
  { name: 'You · Coral', short: 'YOU', body: '#ff5964', trim: '#ffe74c', helmet: '#ffffff', skill: 1.0 },
  { name: 'Mango',       short: 'MAN', body: '#ffb400', trim: '#7a3b00', helmet: '#fff3d6', skill: 0.955 },
  { name: 'Lagoon',      short: 'LAG', body: '#00b4d8', trim: '#073b4c', helmet: '#caf0f8', skill: 0.97 },
  { name: 'Palm',        short: 'PAL', body: '#2ec4b6', trim: '#064e3b', helmet: '#eafff8', skill: 0.945 },
  { name: 'Plum',        short: 'PLU', body: '#8338ec', trim: '#ffbe0b', helmet: '#f1e4ff', skill: 0.975 },
  { name: 'Papaya',      short: 'PAP', body: '#fb5607', trim: '#3a0ca3', helmet: '#ffe5d9', skill: 0.94 },
  { name: 'Soda',        short: 'SOD', body: '#3a86ff', trim: '#ffffff', helmet: '#dbeafe', skill: 0.965 },
  { name: 'Kiwi',        short: 'KIW', body: '#80b918', trim: '#283618', helmet: '#f4ffd8', skill: 0.95 },
];

// Item table. `weight(position)` is the comeback system: the further
// back you are, the better the crate treats you. Leaders mostly get a
// coconut to defend with; last place can pull the golden pineapple.
export const ITEMS = {
  chili: {
    label: 'Turbo Chili', icon: '🌶', colour: '#e63946',
    blurb: 'A fiery 2.2 s boost.',
    weight: (pos) => 34 - pos * 2,
  },
  coconut: {
    label: 'Coconut', icon: '🥥', colour: '#8d5a2b',
    blurb: 'Hurls forward; spins the first kart it meets.',
    weight: (pos) => 10 + pos * 3,
  },
  soap: {
    label: 'Soap Shield', icon: '🫧', colour: '#90e0ef',
    blurb: 'A bubble that eats one hit.',
    weight: (pos) => 8 + pos * 2.4,
  },
  slick: {
    label: 'Sunscreen Slick', icon: '🧴', colour: '#ffd60a',
    blurb: 'Dropped behind you; spins whoever crosses it.',
    weight: (pos) => 6 + pos * 2.6,
  },
  pineapple: {
    label: 'Golden Pineapple', icon: '🍍', colour: '#ffb703',
    blurb: 'Four golden seconds: fast, and untouchable.',
    weight: (pos) => Math.max(0, (pos - 4) * 7),
  },
};

export function pickItem(position, rng) {
  const entries = Object.entries(ITEMS)
    .map(([key, item]) => [key, Math.max(0, item.weight(position))])
    .filter(([, w]) => w > 0);
  const total = entries.reduce((sum, [, w]) => sum + w, 0);
  let roll = rng() * total;
  for (const [key, w] of entries) {
    roll -= w;
    if (roll <= 0) return key;
  }
  return 'chili';
}

// Small deterministic RNG so staged screenshots and the headless
// simulation replay identically every time.
export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return () => {
    state ^= state << 13; state >>>= 0;
    state ^= state >> 17;
    state ^= state << 5; state >>>= 0;
    return state / 4294967296;
  };
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;

export function angleLerp(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

export function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
