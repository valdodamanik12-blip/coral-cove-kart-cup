// Coral Cove Kart Cup — game state, the race loop, and the staged
// screenshot scenes (?shot=grid|race|item|finish) that render real
// simulated moments of the game for the entry's screenshots.

import { ITEMS, KART_COUNT, TOTAL_LAPS, clamp, makeRng } from './config.js';
import { boostPadPositions, buildTrack, cratePositions } from './track.js';
import {
  aiInput, checkLap, collideKarts, grantItem, makeKart,
  rankKarts, resetRace, speedOf, stepKart, stepProjectiles, useItem,
} from './karts.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer } from './render.js';

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const track = buildTrack();
const renderer = createRenderer(canvas, track);
const input = createInput(canvas);
const audio = createAudio();
const rng = makeRng(987654321);

const state = {
  track,
  karts: Array.from({ length: KART_COUNT }, (_, i) => makeKart(i, track)),
  crates: cratePositions(track),
  pads: boostPadPositions(track),
  projectiles: [],
  particles: [],
  standings: [],
  phase: 'title',            // title | countdown | racing | paused | finished
  countdown: 0,
  countdownStage: -1,
  raceTime: 0,
  time: 0,
  message: null,
  camera: { x: 1400, y: 1025, zoom: 0.62 },
  buttons: input.buttons,
  muted: false,
  playerAutopilot: false,
};
state.player = state.karts[0];
state.standings = rankKarts(state.karts);

function say(text, colour = '#ffe74c', seconds = 2.4) {
  state.message = { text, colour, until: state.time + seconds };
  status.textContent = text;
}

function burst(x, y, colour, count, speed = 130, size = 7, life = 0.7) {
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2;
    const v = speed * (0.35 + rng() * 0.85);
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 26,
      colour, size: size * (0.6 + rng() * 0.8),
      life: life * (0.6 + rng() * 0.7), maxLife: life,
    });
  }
}

function startRace() {
  resetRace(state.karts, track);
  state.crates = cratePositions(track);
  state.projectiles = [];
  state.particles = [];
  state.raceTime = 0;
  state.countdown = 3.0;
  state.countdownStage = -1;
  state.phase = 'countdown';
  state.standings = rankKarts(state.karts);
  say('3 LAPS — GOOD LUCK!', '#ffffff', 2.6);
}

function handleEvents(events) {
  for (const event of events) {
    const kart = event.kart;
    const isPlayer = kart && kart.index === 0;
    switch (event.type) {
      case 'miniturbo':
        burst(kart.x, kart.y, '#ffb703', isPlayer ? 16 : 7, 110, 6, 0.5);
        if (isPlayer) { audio.boost(); say('MINI-TURBO!', '#ffb703', 1.1); }
        break;
      case 'use-item':
        if (event.item === 'chili' || event.item === 'pineapple') {
          burst(kart.x, kart.y, '#ff8500', 18, 150, 7, 0.6);
          if (isPlayer) audio.boost();
        } else if (event.item === 'soap') {
          if (isPlayer) audio.shield();
        } else if (isPlayer) audio.throwItem();
        if (isPlayer) say(`${ITEMS[event.item].icon} ${ITEMS[event.item].label}!`, ITEMS[event.item].colour, 1.4);
        break;
      case 'spin':
        burst(kart.x, kart.y, '#ffffff', 20, 170, 8, 0.8);
        if (isPlayer) { audio.spin(); say('SPUN OUT!', '#ff5964', 1.6); }
        break;
      case 'shield-pop':
        burst(kart.x, kart.y, '#90e0ef', 22, 190, 7, 0.7);
        if (isPlayer) { audio.shieldPop(); say('SHIELD POPPED!', '#90e0ef', 1.5); }
        break;
      case 'hit-blocked':
        if (isPlayer) say('UNTOUCHABLE! 🍍', '#ffb703', 1.2);
        break;
      case 'lap':
        if (isPlayer) {
          if (event.lap === TOTAL_LAPS) audio.finalLap(); else audio.lap();
          say(event.lap === TOTAL_LAPS ? 'FINAL LAP!' : `LAP ${event.lap} / ${TOTAL_LAPS}`,
            event.lap === TOTAL_LAPS ? '#ff5964' : '#7bf1a8', 2.2);
        }
        break;
      case 'finish':
        burst(kart.x, kart.y, '#ffe74c', 42, 260, 9, 1.2);
        if (isPlayer) {
          audio.fanfare();
          state.phase = 'finished';
          say('FINISH!', '#7bf1a8', 3);
        }
        break;
      default:
        break;
    }
  }
}

function stepRace(dt) {
  const events = [];
  const player = state.player;

  for (const kart of state.karts) {
    let drive;
    if (kart.index === 0 && !state.playerAutopilot) {
      drive = input.drive();
      if (state.phase === 'racing' && input.itemPressed()) {
        const spawned = useItem(kart, events);
        if (spawned) state.projectiles.push(spawned);
      }
    } else {
      drive = aiInput(kart, track, player, dt, rng);
      // AI item sense: boosts on straights, coconuts at a kart ahead,
      // shields and slicks whenever they feel threatened.
      kart.aiItemTimer -= dt;
      if (kart.item && kart.itemRoulette <= 0 && kart.aiItemTimer <= 0 && state.phase === 'racing') {
        const ahead = state.karts.some((other) =>
          other.index !== kart.index &&
          Math.hypot(other.x - kart.x, other.y - kart.y) < 330 &&
          (other.x - kart.x) * Math.cos(kart.angle) + (other.y - kart.y) * Math.sin(kart.angle) > 90);
        const keen =
          (kart.item === 'chili' && track.points[kart.sample].curve < 0.12) ||
          (kart.item === 'coconut' && ahead) ||
          kart.item === 'soap' || kart.item === 'slick' || kart.item === 'pineapple';
        if (keen) {
          const spawned = useItem(kart, events);
          if (spawned) state.projectiles.push(spawned);
          kart.aiItemTimer = 3 + rng() * 4;
        } else {
          kart.aiItemTimer = 0.6;
        }
      }
    }
    // Held on the grid until the lights go green at countdown 0.75,
    // then the last beat of the countdown is the launch itself.
    if (state.phase === 'countdown' && state.countdown > 0.75) {
      drive = { throttle: 0, steer: 0, drift: false };
    }
    if (kart.finished && kart.index === 0 && !state.playerAutopilot) {
      // After the flag the player keeps cruising under AI control so
      // the standings screen sits over a living race.
      drive = aiInput(kart, track, player, dt, rng);
    }
    stepKart(kart, drive, dt, track, events);
    if (kart.itemRoulette > 0) kart.itemRoulette -= dt;
    if (kart.drifting && rng() < 0.75) {
      state.particles.push({
        x: kart.x - Math.cos(kart.angle) * 26, y: kart.y - Math.sin(kart.angle) * 26,
        vx: -kart.vx * 0.12, vy: -kart.vy * 0.12 - 22,
        colour: kart.driftCharge > 0.55 ? '#ffb703' : '#e8f4ff',
        size: 8, life: 0.55, maxLife: 0.55,
      });
    }
    if ((kart.boost > 0 || kart.golden > 0) && rng() < 0.8) {
      state.particles.push({
        x: kart.x - Math.cos(kart.angle) * 40, y: kart.y - Math.sin(kart.angle) * 40,
        vx: -kart.vx * 0.25, vy: -kart.vy * 0.25,
        colour: kart.golden > 0 ? '#ffd60a' : '#ff8500',
        size: 9, life: 0.4, maxLife: 0.4,
      });
    }
  }
  collideKarts(state.karts);

  // Crates and boost pads.
  for (const crate of state.crates) {
    if (crate.cooldown > 0) { crate.cooldown -= dt; continue; }
    for (const kart of state.karts) {
      if (kart.item || kart.finished) continue;
      if (Math.hypot(kart.x - crate.x, kart.y - crate.y) < 52) {
        grantItem(kart, rng);
        crate.cooldown = 6;
        burst(crate.x, crate.y, '#ffd670', 14, 140, 7, 0.6);
        if (kart.index === 0) audio.pickup();
        break;
      }
    }
  }
  for (const pad of state.pads) {
    for (const kart of state.karts) {
      if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 58 && kart.boost < 0.7) {
        kart.boost = 0.85;
        if (kart.index === 0) audio.boost();
      }
    }
  }

  state.projectiles = stepProjectiles(state.projectiles, state.karts, dt, events);
  if (state.phase === 'racing' || state.phase === 'finished') {
    state.raceTime += dt;
    for (const kart of state.karts) checkLap(kart, state.raceTime, events);
  }
  state.standings = rankKarts(state.karts);
  handleEvents(events);

  for (const p of state.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - 1.6 * dt;
    p.vy *= 1 - 1.6 * dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

function updateCamera(dt, view) {
  const player = state.player;
  let targetX, targetY, targetZoom;
  if (state.phase === 'title') {
    targetX = 1400 + Math.sin(state.time * 0.07) * 320;
    targetY = 1025 + Math.cos(state.time * 0.05) * 170;
    targetZoom = Math.max(view.w / 2350, view.h / 1650);
  } else if (state.phase === 'countdown') {
    targetX = player.x + 130;
    targetY = player.y - 40;
    targetZoom = clamp(Math.min(view.w, view.h) / 980, 0.72, 1.15);
  } else {
    const lookX = player.vx * 0.42;
    const lookY = player.vy * 0.42;
    targetX = player.x + lookX;
    targetY = player.y + lookY;
    const speedZoom = clamp(1.06 - speedOf(player) / 2600, 0.8, 1.06);
    targetZoom = clamp(Math.min(view.w, view.h) / 900, 0.78, 1.12) * speedZoom;
  }
  const ease = state.phase === 'countdown' ? 1 : Math.min(1, dt * 4.2);
  state.camera.x += (targetX - state.camera.x) * ease;
  state.camera.y += (targetY - state.camera.y) * ease;
  state.camera.zoom += (targetZoom - state.camera.zoom) * Math.min(1, dt * 2.4);
}

// ---- staged screenshot scenes -------------------------------------------
// Each scene runs the real simulation headlessly for a few seconds with
// the player on autopilot, then freezes on a composed moment. They are
// renders of this game's own code, exactly as a player would see it.

function simulate(seconds, dt = 1 / 60) {
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    state.time += dt;
    if (state.phase === 'countdown') {
      state.countdown -= dt;
      if (state.countdown <= 0) state.phase = 'racing';
    }
    stepRace(dt);
  }
}

function stageShot(name, atSeconds = null) {
  state.playerAutopilot = true;
  startRace();
  if (name === 'grid') {
    state.phase = 'countdown';
    state.countdown = 1.9;               // two red lights lit
    state.camera.x = state.player.x + 150;
    state.camera.y = state.player.y - 30;
    state.camera.zoom = 0.98;
    say('3 LAPS — GOOD LUCK!', '#ffffff', 99);
  } else if (name === 'race') {
    simulate(atSeconds ?? 21);           // crossing the line, pack in touch
    state.player.item = 'chili';
    state.player.itemRoulette = 0;
    say('MINI-TURBO!', '#ffb703', 99);
  } else if (name === 'item') {
    simulate(atSeconds ?? 19);
    // A golden moment: pineapple lit, coconut away, shield up nearby.
    state.player.item = null;
    state.player.golden = 3.4;
    state.player.boost = 3.4;
    const rival = state.karts[2];
    rival.shield = 6;
    const fx = Math.cos(state.player.angle), fy = Math.sin(state.player.angle);
    state.projectiles.push({
      kind: 'coconut', owner: 0,
      x: state.player.x + fx * 190, y: state.player.y + fy * 190,
      vx: fx * 560, vy: fy * 560, life: 2.4, spin: 1.2,
    });
    burst(state.player.x, state.player.y, '#ffd60a', 26, 210, 9, 0.9);
    say('🍍 Golden Pineapple!', '#ffb703', 99);
  } else if (name === 'finish') {
    // Run the whole cup, stopping just after the player takes the flag
    // so the standings sit over the finish straight, not open water.
    let guard = 0;
    while (!state.player.finished && guard++ < 60 * 120) simulate(0.25);
    // Let the rest of the field take the flag too, so every row of
    // the standings carries a time.
    guard = 0;
    while (!state.karts.every((k) => k.finished) && guard++ < 40) simulate(0.25);
    state.phase = 'finished';
    state.standings = rankKarts(state.karts);
    say('FINISH!', '#7bf1a8', 99);
  }
  state.standings = rankKarts(state.karts);
}

// ---- main loop ------------------------------------------------------------

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) stageShot(shot, params.has('t') ? Number(params.get('t')) : null);

let view = { w: innerWidth, h: innerHeight };
function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  view = { w: innerWidth, h: innerHeight };
  canvas.width = Math.round(view.w * dpr);
  canvas.height = Math.round(view.h * dpr);
  canvas.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', resize);
resize();
if (shot) updateCamera(10, view);

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 1 / 30);
  last = now;
  if (!shot) {
    state.time += dt;
    if (input.mutePressed()) {
      state.muted = audio.toggleMute();
      say(state.muted ? '🔇 Sound off' : '🔊 Sound on', '#ffffff', 1.2);
    }
    if (state.phase === 'title') {
      // The island idles behind the title: karts parked on the grid.
      if (input.startPressed() || input.anyClick()) {
        audio.unlock();
        audio.startMusic();
        startRace();
      }
    } else if (state.phase === 'countdown') {
      const stage = state.countdown > 2.25 ? 0 : state.countdown > 1.5 ? 1 : state.countdown > 0.75 ? 2 : 3;
      if (stage !== state.countdownStage) {
        state.countdownStage = stage;
        audio.countdownBeep(stage === 3);
        if (stage === 3) say('GO!', '#7bf1a8', 1.2);
      }
      state.countdown -= dt;
      stepRace(dt);
      if (state.countdown <= 0) state.phase = 'racing';
    } else if (state.phase === 'racing') {
      stepRace(dt);
      if (input.pausePressed()) state.phase = 'paused';
      if (input.restartPressed()) startRace();
    } else if (state.phase === 'paused') {
      if (input.pausePressed()) state.phase = 'racing';
      if (input.restartPressed()) startRace();
    } else if (state.phase === 'finished') {
      stepRace(dt);
      if (input.restartPressed() || input.startPressed()) startRace();
    }
    audio.engine(clamp(speedOf(state.player) / 560, 0, 1),
      state.phase === 'racing' || state.phase === 'countdown');
    updateCamera(dt, view);
  }
  renderer.draw(state, view);
  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A tiny handle for the headless checks: the same objects the game uses.
window.__coralCove = { state, track, startRace, simulate, stageShot };
