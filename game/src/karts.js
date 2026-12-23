// Kart physics, the AI drivers, and everything items do when used.
//
// A kart is a point with a heading and a velocity. Grip kills the
// sideways part of the velocity; drifting lowers grip and sharpens
// steering, and holding a drift charges a mini-turbo that fires when
// you straighten up. That one mechanic is the skill ceiling.

import { PHYSICS, RACERS, SAMPLES, TOTAL_LAPS, clamp, pickItem } from './config.js';
import { nearestSample, pointAt, surfaceAt } from './track.js';

export function makeKart(index, track) {
  const racer = RACERS[index];
  // Two-by-four starting grid just behind the line (sample 0 area is
  // the start straight; the grid sits a little before it).
  const row = Math.floor(index / 2);
  const col = index % 2 === 0 ? -46 : 46;
  const startSample = SAMPLES - 26 - row * 17;
  const spot = pointAt(track, startSample, col);
  return {
    index, racer,
    x: spot.x, y: spot.y, vx: 0, vy: 0,
    angle: spot.angle,
    sample: Math.round(startSample) % SAMPLES,
    progress: startSample - SAMPLES,      // unwrapped samples; 0 = crossing the line
    lap: 1, lapStart: 0, bestLap: Infinity, lastLap: null,
    finished: false, finishTime: null, position: index + 1,
    item: null, itemRoulette: 0,
    boost: 0, shield: 0, golden: 0, spin: 0, spinDir: 1,
    drifting: false, driftCharge: 0, driftSide: 0,
    offroad: false, surface: 'road',
    aiOffset: 0, aiOffsetTarget: 0, aiItemTimer: 2 + index,
    wheelSpin: 0, steerVisual: 0,
  };
}

export function resetRace(karts, track) {
  for (let i = 0; i < karts.length; i++) Object.assign(karts[i], makeKart(i, track));
}

const forwardSpeed = (kart) => kart.vx * Math.cos(kart.angle) + kart.vy * Math.sin(kart.angle);
export const speedOf = (kart) => Math.hypot(kart.vx, kart.vy);

// One physics step. `input` is { throttle -1..1, steer -1..1, drift }.
export function stepKart(kart, input, dt, track, events) {
  const P = PHYSICS;
  const surface = surfaceAt(track, kart.x, kart.y, kart.sample);
  kart.surface = surface.kind;
  kart.offroad = surface.kind !== 'road';
  kart.sample = surface.index;

  if (kart.spin > 0) {
    kart.spin -= dt;
    kart.angle += kart.spinDir * 11 * dt;
    kart.vx *= Math.max(0, 1 - 3.2 * dt);
    kart.vy *= Math.max(0, 1 - 3.2 * dt);
    kart.drifting = false; kart.driftCharge = 0;
  } else {
    const speed = forwardSpeed(kart);
    const speedFactor = clamp(Math.abs(speed) / 130, 0, 1);
    const wantDrift = input.drift && Math.abs(input.steer) > 0.25 && speed > 190;
    if (wantDrift && !kart.drifting) {
      kart.drifting = true;
      kart.driftSide = Math.sign(input.steer);
      kart.driftCharge = 0;
    }
    if (kart.drifting) {
      if (!input.drift || speed < 120) {
        // Release: a charged drift pays out as a mini-turbo.
        if (kart.driftCharge > 0.55) {
          kart.boost = Math.max(kart.boost, 0.55 + kart.driftCharge * 0.55);
          events.push({ type: 'miniturbo', kart });
        }
        kart.drifting = false; kart.driftCharge = 0;
      } else {
        kart.driftCharge = Math.min(1.6, kart.driftCharge + dt);
      }
    }
    const steerRate = kart.drifting ? P.driftSteerRate : P.steerRate;
    const steerInput = kart.drifting
      ? kart.driftSide * 0.72 + input.steer * 0.45
      : input.steer;
    kart.angle += steerInput * steerRate * speedFactor * dt * (speed < 0 ? -1 : 1);
    kart.steerVisual = input.steer;

    const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
    const boosting = kart.boost > 0 || kart.golden > 0;
    let top = boosting ? P.boostTopSpeed : P.topSpeed;
    if (kart.surface === 'offroad' && !boosting) top = P.offroadTopSpeed;
    if (kart.surface === 'shortcut' && !boosting) top = P.topSpeed * 0.82;

    if (input.throttle > 0) {
      const headroom = clamp(1 - speed / top, 0, 1);
      kart.vx += fx * P.engine * input.throttle * (0.35 + 0.65 * headroom) * dt;
      kart.vy += fy * P.engine * input.throttle * (0.35 + 0.65 * headroom) * dt;
    } else if (input.throttle < 0) {
      if (speed > 24) {           // braking
        kart.vx -= fx * P.brake * dt; kart.vy -= fy * P.brake * dt;
      } else {                    // reversing
        kart.vx -= fx * P.reverse * dt; kart.vy -= fy * P.reverse * dt;
      }
    }
    if (boosting) {
      kart.vx += fx * 620 * dt; kart.vy += fy * 620 * dt;
    }
    // Grip: bleed off the sideways velocity component.
    const grip = kart.drifting ? P.driftGrip : P.grip;
    const sideX = -fy, sideY = fx;
    const sideSpeed = kart.vx * sideX + kart.vy * sideY;
    const kill = clamp(grip * dt, 0, 1);
    kart.vx -= sideX * sideSpeed * kill;
    kart.vy -= sideY * sideSpeed * kill;
    // Rolling drag, stronger offroad so cutting corners costs time.
    const drag = kart.offroad && !boosting ? 1.15 : 0.32;
    const keep = Math.max(0, 1 - drag * dt * clamp(speedOf(kart) / top, 0, 1.4));
    kart.vx *= keep; kart.vy *= keep;
  }

  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.wheelSpin += forwardSpeed(kart) * dt * 0.09;
  kart.boost = Math.max(0, kart.boost - dt);
  kart.shield = Math.max(0, kart.shield - dt);
  kart.golden = Math.max(0, kart.golden - dt);

  // Unwrapped progress for laps and positions.
  const near = nearestSample(track, kart.x, kart.y, kart.sample);
  let delta = near.index - kart.sample;
  if (delta > SAMPLES / 2) delta -= SAMPLES;
  if (delta < -SAMPLES / 2) delta += SAMPLES;
  kart.progress += delta;
  kart.sample = near.index;
  kart.lateral = near.lateral;
}

// Kart-to-kart bumps: soft circles, momentum shared, nobody tunnels.
export function collideKarts(karts) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = PHYSICS.kartRadius * 1.72;
      if (dist > 0 && dist < min) {
        const push = (min - dist) / 2;
        const nx = dx / dist, ny = dy / dist;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          a.vx += nx * rel * 0.55; a.vy += ny * rel * 0.55;
          b.vx -= nx * rel * 0.55; b.vy -= ny * rel * 0.55;
        }
      }
    }
  }
}

// The AI: aim at a point up the road, brake for curvature it can see,
// wander its line a little, drift the hairpin, and use items with
// intent. Rubber-banding is gentle and capped so a good lap still wins.
export function aiInput(kart, track, player, dt, rng) {
  if (kart.finished) return { throttle: 0.55, steer: 0, drift: false };
  kart.aiOffsetTarget += (rng() - 0.5) * dt * 14;
  kart.aiOffsetTarget = clamp(kart.aiOffsetTarget, -62, 62);
  kart.aiOffset += (kart.aiOffsetTarget - kart.aiOffset) * Math.min(1, dt * 0.7);

  const speed = speedOf(kart);
  const lookAhead = 26 + speed * 0.16;
  const target = pointAt(track, kart.sample + lookAhead, kart.aiOffset);
  const want = Math.atan2(target.y - kart.y, target.x - kart.x);
  let diff = want - kart.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = clamp(diff * 2.4, -1, 1);

  const curve = track.points[kart.sample].curve;
  let targetSpeed = PHYSICS.topSpeed * kart.racer.skill;
  targetSpeed *= clamp(1.12 - curve * 1.55, 0.42, 1);
  // Gentle catch-up / ease-off relative to the player, ±7% at most.
  const gap = (player.progress - kart.progress) / SAMPLES;
  targetSpeed *= 1 + clamp(gap * 0.16, -0.07, 0.07);
  if (kart.offroad) targetSpeed = Math.min(targetSpeed, PHYSICS.offroadTopSpeed + 30);

  const throttle = speed < targetSpeed ? 1 : (speed > targetSpeed + 46 ? -0.7 : 0.25);
  const drift = curve > 0.34 && speed > 250 && Math.abs(steer) > 0.55;
  return { throttle, steer, drift };
}

// Items ----------------------------------------------------------------

export function grantItem(kart, rng) {
  kart.item = pickItem(kart.position, rng);
  kart.itemRoulette = 0.85;   // the slot spins before it settles
  return kart.item;
}

// Use the held item. Returns a projectile/slick object to add to the
// world, or null for instant effects.
export function useItem(kart, events) {
  if (!kart.item || kart.itemRoulette > 0 || kart.spin > 0) return null;
  const item = kart.item;
  kart.item = null;
  const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
  events.push({ type: 'use-item', kart, item });
  switch (item) {
    case 'chili':
      kart.boost = Math.max(kart.boost, 2.2);
      return null;
    case 'pineapple':
      kart.golden = 4;
      kart.boost = Math.max(kart.boost, 4);
      return null;
    case 'soap':
      kart.shield = 9;
      return null;
    case 'coconut':
      return {
        kind: 'coconut', owner: kart.index,
        x: kart.x + fx * 44, y: kart.y + fy * 44,
        vx: kart.vx + fx * 560, vy: kart.vy + fy * 560,
        life: 3.2, spin: 0,
      };
    case 'slick':
      return {
        kind: 'slick', owner: kart.index,
        x: kart.x - fx * 52, y: kart.y - fy * 52,
        vx: 0, vy: 0, life: 14, spin: 0, armTime: 0.8,
      };
    default:
      return null;
  }
}

// A hit spins a kart exactly once — unless a shield or the golden
// pineapple eats it. Returns true when the spin actually landed.
export function applyHit(kart, events, source) {
  if (kart.spin > 0 || kart.finished) return false;
  if (kart.golden > 0) { events.push({ type: 'hit-blocked', kart, source }); return false; }
  if (kart.shield > 0) {
    kart.shield = 0;
    events.push({ type: 'shield-pop', kart, source });
    return false;
  }
  kart.spin = 1.15;
  kart.spinDir = kart.index % 2 === 0 ? 1 : -1;
  kart.drifting = false;
  kart.driftCharge = 0;
  events.push({ type: 'spin', kart, source });
  return true;
}

export function stepProjectiles(projectiles, karts, dt, events) {
  for (const p of projectiles) {
    p.life -= dt;
    p.spin += dt * 9;
    if (p.armTime > 0) p.armTime -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'coconut') { p.vx *= 1 - 0.22 * dt; p.vy *= 1 - 0.22 * dt; }
    if (p.life <= 0) continue;
    for (const kart of karts) {
      // A coconut never hits its thrower; a slick only spares its
      // owner while it is still arming, then it is fair game for all.
      if (kart.index === p.owner && (p.kind === 'coconut' || p.armTime > 0)) continue;
      const radius = p.kind === 'coconut' ? 40 : 46;
      if (Math.hypot(kart.x - p.x, kart.y - p.y) < radius) {
        if (applyHit(kart, events, p.kind)) p.life = 0;
        else if (p.kind === 'coconut') p.life = 0;
        break;
      }
    }
  }
  return projectiles.filter((p) => p.life > 0);
}

// Positions by unwrapped progress; finished karts keep their order.
export function rankKarts(karts) {
  const order = [...karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  order.forEach((kart, i) => { kart.position = i + 1; });
  return order;
}

export function checkLap(kart, raceTime, events) {
  const lapNow = Math.floor(kart.progress / SAMPLES) + 1;
  if (lapNow > kart.lap && !kart.finished) {
    const lapTime = raceTime - kart.lapStart;
    if (kart.lap >= 1 && raceTime > 5) {
      kart.lastLap = lapTime;
      kart.bestLap = Math.min(kart.bestLap, lapTime);
    }
    kart.lapStart = raceTime;
    kart.lap = lapNow;
    if (lapNow > TOTAL_LAPS) {
      kart.finished = true;
      kart.finishTime = raceTime;
      events.push({ type: 'finish', kart });
    } else {
      events.push({ type: 'lap', kart, lap: lapNow });
    }
  }
}
