// The painter. The island and circuit are pre-rendered once onto an
// offscreen canvas (water, sand, grass, kerbs, asphalt, palms, the
// lighthouse, the grandstand), then each frame draws the camera's
// slice of it plus the living things: crates, karts, projectiles,
// particles and the HUD. North stays up so the minimap always agrees
// with the world.

import { ITEMS, SAMPLES, TOTAL_LAPS, WORLD, clamp, formatTime, makeRng } from './config.js';
import { SHORTCUT, pointAt } from './track.js';
import { speedOf } from './karts.js';

const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function blobPath(ctx, cx, cy, rx, ry, wobble, rng) {
  ctx.beginPath();
  const steps = 26;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const w = 1 + Math.sin(a * 3 + 1.2) * wobble + Math.cos(a * 5) * wobble * 0.6;
    const x = cx + Math.cos(a) * rx * w;
    const y = cy + Math.sin(a) * ry * w;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawPalm(ctx, x, y, size, lean, rng) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = size * 0.16;
  ctx.beginPath(); ctx.moveTo(6, 8); ctx.lineTo(lean * size + 10, -size * 0.7 + 8); ctx.stroke();
  ctx.strokeStyle = '#8d5a2b';
  ctx.lineWidth = size * 0.13;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(lean * size * 0.4, -size * 0.45, lean * size, -size * 0.78);
  ctx.stroke();
  const topX = lean * size, topY = -size * 0.78;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + rng() * 0.4;
    ctx.strokeStyle = i % 2 ? '#1b8a4b' : '#27ae60';
    ctx.lineWidth = size * 0.09;
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.quadraticCurveTo(
      topX + Math.cos(a) * size * 0.55, topY + Math.sin(a) * size * 0.3 - size * 0.22,
      topX + Math.cos(a) * size * 0.85, topY + Math.sin(a) * size * 0.45 + size * 0.12,
    );
    ctx.stroke();
  }
  ctx.fillStyle = '#6f4518';
  ctx.beginPath(); ctx.arc(topX - 5, topY + 6, size * 0.09, 0, 7); ctx.arc(topX + 6, topY + 7, size * 0.08, 0, 7); ctx.fill();
  ctx.restore();
}

function paintIsland(ctx, track) {
  const rng = makeRng(20261223);
  // Lagoon water with a sunset tint toward the west.
  const water = ctx.createLinearGradient(0, 0, WORLD.width, WORLD.height);
  water.addColorStop(0, '#0b5e7a');
  water.addColorStop(0.45, '#0e86a8');
  water.addColorStop(1, '#12a5b8');
  ctx.fillStyle = water;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 260; i++) {
    const x = rng() * WORLD.width, y = rng() * WORLD.height;
    const len = 22 + rng() * 46;
    ctx.beginPath();
    ctx.arc(x, y, len / 2, Math.PI * 1.08, Math.PI * 1.55);
    ctx.stroke();
  }
  // Sand, then grass.
  blobPath(ctx, 1400, 1025, 1330, 950, 0.028, rng);
  ctx.fillStyle = '#f4d58d';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 10;
  ctx.stroke();
  blobPath(ctx, 1400, 1025, 1245, 872, 0.03, rng);
  const grass = ctx.createRadialGradient(1400, 1000, 200, 1400, 1025, 1350);
  grass.addColorStop(0, '#57b24a');
  grass.addColorStop(1, '#3d9142');
  ctx.fillStyle = grass;
  ctx.fill();
  // Mowing stripes on the infield.
  ctx.save();
  blobPath(ctx, 1400, 1025, 1245, 872, 0.03, rng);
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let x = 0; x < WORLD.width; x += 190) ctx.fillRect(x, 0, 95, WORLD.height);
  ctx.restore();

  // The sandy shortcut chord across the hairpin.
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#e8c476';
  ctx.lineWidth = SHORTCUT.width + 26;
  ctx.beginPath();
  ctx.moveTo(SHORTCUT.from[0], SHORTCUT.from[1]);
  ctx.lineTo(SHORTCUT.to[0], SHORTCUT.to[1]);
  ctx.stroke();
  ctx.strokeStyle = '#dcb264';
  ctx.lineWidth = SHORTCUT.width;
  ctx.setLineDash([46, 34]);
  ctx.beginPath();
  ctx.moveTo(SHORTCUT.from[0], SHORTCUT.from[1]);
  ctx.lineTo(SHORTCUT.to[0], SHORTCUT.to[1]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Kerbs: alternating red and white chunks under the asphalt edge.
  const pts = track.points;
  ctx.lineJoin = 'round';
  for (let i = 0; i < SAMPLES; i += 6) {
    ctx.strokeStyle = (i / 6) % 2 === 0 ? '#e63946' : '#f8f9fa';
    ctx.lineWidth = track.width + 34;
    ctx.beginPath();
    ctx.moveTo(pts[i].x, pts[i].y);
    const mid = pts[(i + 3) % SAMPLES];
    const end = pts[(i + 6) % SAMPLES];
    ctx.quadraticCurveTo(mid.x, mid.y, end.x, end.y);
    ctx.stroke();
  }
  // Asphalt.
  ctx.strokeStyle = '#3c4048';
  ctx.lineWidth = track.width;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i <= SAMPLES; i++) ctx.lineTo(pts[i % SAMPLES].x, pts[i % SAMPLES].y);
  ctx.stroke();
  // Worn racing line sheen.
  ctx.strokeStyle = 'rgba(255,255,255,0.055)';
  ctx.lineWidth = track.width * 0.62;
  ctx.stroke();
  // Edge lines and centre dashes.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let i = 0; i <= SAMPLES; i++) {
      const p = pts[i % SAMPLES];
      const x = p.x + p.nx * side * (track.width / 2 - 9);
      const y = p.y + p.ny * side * (track.width / 2 - 9);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,224,130,0.75)';
  ctx.lineWidth = 6;
  ctx.setLineDash([42, 48]);
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i <= SAMPLES; i++) ctx.lineTo(pts[i % SAMPLES].x, pts[i % SAMPLES].y);
  ctx.stroke();
  ctx.setLineDash([]);

  // Chequered start/finish line.
  const start = pointAt(track, 0, 0);
  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(start.angle);
  const cell = track.width / 8;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 8; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#fff';
      ctx.fillRect(-cell / 1.4 + r * (cell / 1.4), -track.width / 2 + c * cell, cell / 1.4, cell);
    }
  }
  ctx.restore();

  paintScenery(ctx, track, rng);
}

function farFromTrack(track, x, y, minDist) {
  for (let i = 0; i < SAMPLES; i += 9) {
    const p = track.points[i];
    if (Math.hypot(p.x - x, p.y - y) < minDist) return false;
  }
  return true;
}

function paintScenery(ctx, track, rng) {
  // Palms and round trees wherever they clear the asphalt.
  let planted = 0;
  for (let tries = 0; tries < 900 && planted < 130; tries++) {
    const x = 180 + rng() * (WORLD.width - 360);
    const y = 150 + rng() * (WORLD.height - 300);
    if (!farFromTrack(track, x, y, 168)) continue;
    if (rng() < 0.62) drawPalm(ctx, x, y, 52 + rng() * 40, (rng() - 0.5) * 0.7, rng);
    else {
      ctx.fillStyle = 'rgba(0,0,0,0.16)';
      ctx.beginPath(); ctx.arc(x + 9, y + 11, 34, 0, 7); ctx.fill();
      ctx.fillStyle = '#2d7a35';
      ctx.beginPath(); ctx.arc(x, y, 36 + rng() * 14, 0, 7); ctx.fill();
      ctx.fillStyle = '#3f9e4d';
      ctx.beginPath(); ctx.arc(x - 12, y - 12, 24, 0, 7); ctx.fill();
      ctx.fillStyle = '#ff8fab';
      for (let i = 0; i < 6; i++) {
        ctx.beginPath();
        ctx.arc(x + (rng() - 0.5) * 52, y + (rng() - 0.5) * 52, 4.5, 0, 7);
        ctx.fill();
      }
    }
    planted++;
  }
  // Lighthouse inside the hairpin.
  const lh = { x: 2135, y: 905 };
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath(); ctx.ellipse(lh.x + 16, lh.y + 58, 62, 20, 0, 0, 7); ctx.fill();
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 ? '#e63946' : '#f8f9fa';
    const w = 46 - i * 4.5;
    ctx.fillRect(lh.x - w / 2, lh.y + 52 - (i + 1) * 34, w, 34);
  }
  ctx.fillStyle = '#1d3557';
  ctx.beginPath();
  ctx.moveTo(lh.x - 26, lh.y - 118);
  ctx.lineTo(lh.x, lh.y - 156);
  ctx.lineTo(lh.x + 26, lh.y - 118);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffe66d';
  ctx.beginPath(); ctx.arc(lh.x, lh.y - 108, 13, 0, 7); ctx.fill();
  // Grandstand along the back straight.
  const gs = { x: 1180, y: 250 };
  ctx.save();
  ctx.translate(gs.x, gs.y);
  ctx.rotate(0.035);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  roundedRect(ctx, -238, -52, 500, 128, 14); ctx.fill();
  ctx.fillStyle = '#f1faee';
  roundedRect(ctx, -250, -66, 500, 128, 14); ctx.fill();
  const crowd = ['#e63946', '#ffb400', '#00b4d8', '#8338ec', '#2ec4b6', '#fb5607'];
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 44; i++) {
      ctx.fillStyle = crowd[Math.floor(rng() * crowd.length)];
      ctx.beginPath();
      ctx.arc(-232 + i * 10.6 + rng() * 4, -42 + row * 24 + rng() * 5, 4.6, 0, 7);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#1d3557';
  roundedRect(ctx, -262, -104, 524, 40, 12); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = `800 27px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('CORAL COVE KART CUP', 0, -76);
  ctx.restore();
  // Beach umbrellas and boats for the postcard corners.
  for (const [x, y, colour] of [[330, 1720, '#e63946'], [430, 1810, '#ffb400'], [2480, 1800, '#00b4d8'], [2620, 430, '#8338ec']]) {
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.beginPath(); ctx.arc(x + 8, y + 9, 42, 0, 7); ctx.fill();
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? colour : '#ffffff';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.arc(x, y, 44, (i / 8) * Math.PI * 2, ((i + 1) / 8) * Math.PI * 2);
      ctx.closePath(); ctx.fill();
    }
  }
  for (const [x, y, a] of [[240, 300, 0.5], [2560, 1720, -0.7], [150, 1050, 1.2]]) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(a);
    ctx.fillStyle = '#8d5a2b';
    ctx.beginPath();
    ctx.moveTo(-58, 0); ctx.lineTo(58, 0); ctx.lineTo(38, 24); ctx.lineTo(-38, 24);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -72); ctx.lineTo(0, -4); ctx.lineTo(42, -4);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd60a';
    ctx.beginPath();
    ctx.moveTo(-4, -60); ctx.lineTo(-4, -4); ctx.lineTo(-34, -4);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // Start-line bunting flags.
  const start = pointAt(track, 0, 0);
  for (const side of [-1, 1]) {
    const px = start.x + start.nx * side * (track.width / 2 + 42);
    const py = start.y + start.ny * side * (track.width / 2 + 42);
    ctx.strokeStyle = '#5a4632';
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(px, py + 40); ctx.lineTo(px, py - 92); ctx.stroke();
    const flagColours = ['#e63946', '#ffb400', '#00b4d8', '#2ec4b6'];
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = flagColours[i];
      ctx.beginPath();
      const fy = py - 92 + i * 30;
      ctx.moveTo(px, fy);
      ctx.lineTo(px - side * 52, fy + 13);
      ctx.lineTo(px, fy + 27);
      ctx.closePath(); ctx.fill();
    }
  }
}

// ---- living things ----------------------------------------------------

function drawCrate(ctx, crate, time) {
  if (crate.cooldown > 0) return;
  const bob = Math.sin(time * 3.2 + crate.spin) * 5;
  ctx.save();
  ctx.translate(crate.x, crate.y + bob);
  ctx.rotate(Math.sin(time * 1.7 + crate.spin) * 0.16);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  roundedRect(ctx, -24, -16 - bob, 52, 52, 10); ctx.fill();
  const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 46);
  glow.addColorStop(0, 'rgba(255,214,64,0.85)');
  glow.addColorStop(1, 'rgba(255,214,64,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, 46, 0, 7); ctx.fill();
  const body = ctx.createLinearGradient(-26, -26, 26, 26);
  body.addColorStop(0, '#ff70a6');
  body.addColorStop(0.5, '#ff9770');
  body.addColorStop(1, '#ffd670');
  ctx.fillStyle = body;
  roundedRect(ctx, -26, -26, 52, 52, 11); ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  roundedRect(ctx, -26, -26, 52, 52, 11); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 36px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, 2);
  ctx.restore();
}

function drawBoostPad(ctx, pad, time) {
  ctx.save();
  ctx.translate(pad.x, pad.y);
  ctx.rotate(pad.angle);
  const pulse = 0.65 + Math.sin(time * 6) * 0.25;
  ctx.fillStyle = `rgba(0,229,255,${0.24 * pulse + 0.18})`;
  roundedRect(ctx, -46, -34, 92, 68, 12); ctx.fill();
  ctx.strokeStyle = `rgba(0,229,255,${pulse})`;
  ctx.lineWidth = 5;
  for (const off of [-26, 2, 30]) {
    ctx.beginPath();
    ctx.moveTo(off - 14, -22);
    ctx.lineTo(off + 12, 0);
    ctx.lineTo(off - 14, 22);
    ctx.stroke();
  }
  ctx.restore();
}

function drawProjectile(ctx, p, time) {
  ctx.save();
  ctx.translate(p.x, p.y);
  if (p.kind === 'coconut') {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.arc(5, 7, 17, 0, 7); ctx.fill();
    ctx.rotate(p.spin);
    ctx.fillStyle = '#7a4a21';
    ctx.beginPath(); ctx.arc(0, 0, 17, 0, 7); ctx.fill();
    ctx.fillStyle = '#96622f';
    ctx.beginPath(); ctx.arc(-5, -5, 10, 0, 7); ctx.fill();
    ctx.fillStyle = '#4a2c10';
    for (const [dx, dy] of [[-5, -3], [4, -5], [0, 4]]) {
      ctx.beginPath(); ctx.arc(dx, dy, 3, 0, 7); ctx.fill();
    }
  } else {
    // Sunscreen slick: a glossy puddle that catches the light.
    ctx.fillStyle = 'rgba(255,214,10,0.72)';
    ctx.beginPath(); ctx.ellipse(0, 0, 42, 30, 0.4, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.beginPath(); ctx.ellipse(-12 + Math.sin(time * 4) * 4, -9, 16, 7, 0.4, 0, 7); ctx.fill();
    ctx.fillStyle = '#fb8500';
    roundedRect(ctx, -7, -16, 14, 26, 5); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(0, -2, 5, 0, 7); ctx.fill();
  }
  ctx.restore();
}

function drawKart(ctx, kart, time, isPlayer) {
  const { racer } = kart;
  ctx.save();
  ctx.translate(kart.x, kart.y);
  // Shadow stays put while the kart hops over bumps.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath(); ctx.ellipse(5, 9, 40, 27, kart.angle, 0, 7); ctx.fill();
  ctx.rotate(kart.angle);
  if (kart.golden > 0) {
    const glow = ctx.createRadialGradient(0, 0, 8, 0, 0, 92);
    glow.addColorStop(0, 'rgba(255,214,64,0.95)');
    glow.addColorStop(0.55, 'rgba(255,183,3,0.45)');
    glow.addColorStop(1, 'rgba(255,183,3,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, 92, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,214,64,0.9)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, 0, 58 + Math.sin(time * 7) * 5, 0, 7); ctx.stroke();
  }
  // Boost flames.
  if (kart.boost > 0 || kart.golden > 0) {
    const flicker = 30 + Math.sin(time * 42 + kart.index) * 13;
    for (const side of [-13, 13]) {
      const flame = ctx.createLinearGradient(-34, side, -34 - flicker - 26, side);
      flame.addColorStop(0, '#fff3b0');
      flame.addColorStop(0.45, '#ff8500');
      flame.addColorStop(1, 'rgba(230,57,70,0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(-32, side - 8);
      ctx.lineTo(-34 - flicker - 28, side);
      ctx.lineTo(-32, side + 8);
      ctx.closePath(); ctx.fill();
    }
  }
  // Wheels (front pair steers).
  ctx.fillStyle = '#16181d';
  const wheel = (x, y, steer) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(steer);
    roundedRect(ctx, -13, -8, 26, 16, 6); ctx.fill();
    ctx.fillStyle = '#e8e8e8';
    ctx.beginPath(); ctx.arc(0, 0, 5.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#16181d';
    ctx.restore();
  };
  wheel(24, -27, kart.steerVisual * 0.42);
  wheel(24, 27, kart.steerVisual * 0.42);
  wheel(-25, -28, 0);
  wheel(-25, 28, 0);
  // Body: nose, side pods, seat and spoiler in the racer's colours.
  ctx.fillStyle = racer.body;
  ctx.beginPath();
  ctx.moveTo(44, 0);
  ctx.quadraticCurveTo(40, -17, 18, -20);
  ctx.lineTo(-30, -23);
  ctx.quadraticCurveTo(-40, -12, -40, 0);
  ctx.quadraticCurveTo(-40, 12, -30, 23);
  ctx.lineTo(18, 20);
  ctx.quadraticCurveTo(40, 17, 44, 0);
  ctx.fill();
  ctx.fillStyle = racer.trim;
  ctx.beginPath();
  ctx.moveTo(44, 0);
  ctx.quadraticCurveTo(38, -11, 16, -12);
  ctx.lineTo(16, 12);
  ctx.quadraticCurveTo(38, 11, 44, 0);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  roundedRect(ctx, -4, -19, 30, 7, 3); ctx.fill();
  // Spoiler.
  ctx.fillStyle = racer.trim;
  roundedRect(ctx, -46, -30, 11, 60, 4); ctx.fill();
  ctx.fillStyle = '#22252b';
  ctx.fillRect(-37, -18, 8, 7);
  ctx.fillRect(-37, 11, 8, 7);
  // Seat and driver: helmet, visor, little arms to the wheel.
  ctx.fillStyle = '#22252b';
  roundedRect(ctx, -26, -16, 30, 32, 9); ctx.fill();
  ctx.strokeStyle = racer.body;
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-6, -13); ctx.lineTo(9, -8); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-6, 13); ctx.lineTo(9, 8); ctx.stroke();
  ctx.strokeStyle = '#111';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(12, 0, 9, 0, 7); ctx.stroke();
  ctx.fillStyle = racer.helmet;
  ctx.beginPath(); ctx.arc(-10, 0, 14.5, 0, 7); ctx.fill();
  ctx.fillStyle = racer.body;
  ctx.beginPath(); ctx.arc(-10, 0, 14.5, -0.9, 0.9); ctx.fill();
  ctx.fillStyle = '#14213d';
  roundedRect(ctx, -3, -10, 9, 20, 4); ctx.fill();
  // Number roundel.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(24, 0, 9.5, 0, 7); ctx.fill();
  ctx.fillStyle = '#14213d';
  ctx.font = `900 13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(kart.index + 1), 24, 1);
  ctx.restore();

  // Soap shield bubble and the player's marker ring.
  if (kart.shield > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    const bubble = ctx.createRadialGradient(-16, -18, 6, 0, 0, 56);
    bubble.addColorStop(0, 'rgba(255,255,255,0.55)');
    bubble.addColorStop(0.7, 'rgba(144,224,239,0.20)');
    bubble.addColorStop(1, 'rgba(144,224,239,0.45)');
    ctx.fillStyle = bubble;
    ctx.beginPath(); ctx.arc(0, 0, 55, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }
  if (isPlayer) {
    ctx.save();
    ctx.translate(kart.x, kart.y - 58 + Math.sin(time * 4) * 4);
    ctx.fillStyle = '#ffe74c';
    ctx.strokeStyle = '#14213d';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 14); ctx.lineTo(-11, -4); ctx.lineTo(11, -4);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  // Name tag for rivals when close enough to matter.
  if (!isPlayer) {
    ctx.save();
    ctx.font = `700 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10,20,35,0.55)';
    const w = ctx.measureText(racer.name).width + 14;
    roundedRect(ctx, kart.x - w / 2, kart.y - 62, w, 21, 8); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(racer.name, kart.x, kart.y - 47);
    ctx.restore();
  }
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1) * 0.85;
    ctx.fillStyle = p.colour;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (1.6 - p.life / p.maxLife), 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---- HUD ----------------------------------------------------------------

function panel(ctx, x, y, w, h, alpha = 0.62) {
  ctx.fillStyle = `rgba(10,24,42,${alpha})`;
  roundedRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2;
  roundedRect(ctx, x, y, w, h, 16);
  ctx.stroke();
}

function drawMinimap(ctx, state, x, y, w, h) {
  const { track, karts } = state;
  panel(ctx, x, y, w, h, 0.55);
  const sx = (w - 26) / WORLD.width;
  const sy = (h - 26) / WORLD.height;
  const s = Math.min(sx, sy);
  const ox = x + (w - WORLD.width * s) / 2;
  const oy = y + (h - WORLD.height * s) / 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i <= SAMPLES; i += 6) {
    const p = track.points[i % SAMPLES];
    const px = ox + p.x * s, py = oy + p.y * s;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.strokeStyle = '#3c4048';
  ctx.lineWidth = 4;
  ctx.stroke();
  const start = pointAt(track, 0, 0);
  ctx.fillStyle = '#fff';
  ctx.fillRect(ox + start.x * s - 4, oy + start.y * s - 4, 8, 8);
  for (const kart of karts) {
    ctx.fillStyle = kart.racer.body;
    ctx.strokeStyle = kart.index === 0 ? '#ffe74c' : '#10233c';
    ctx.lineWidth = kart.index === 0 ? 3.5 : 2;
    ctx.beginPath();
    ctx.arc(ox + kart.x * s, oy + kart.y * s, kart.index === 0 ? 8 : 6, 0, 7);
    ctx.fill(); ctx.stroke();
  }
}

function ordinal(n) {
  const suffix = n % 100 >= 11 && n % 100 <= 13
    ? 'th'
    : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th';
  return `${n}${suffix}`;
}

// Item icons drawn as shapes, not emoji glyphs, so the slot reads the
// same on every machine whether or not it has a colour emoji font.
function drawItemIcon(ctx, key, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  const s = size / 60;
  ctx.scale(s, s);
  if (key === 'chili') {
    ctx.fillStyle = '#e63946';
    ctx.beginPath();
    ctx.moveTo(-6, -22);
    ctx.quadraticCurveTo(26, -14, 22, 12);
    ctx.quadraticCurveTo(19, 30, -14, 30);
    ctx.quadraticCurveTo(8, 18, 6, 2);
    ctx.quadraticCurveTo(4, -14, -6, -22);
    ctx.fill();
    ctx.strokeStyle = '#2d7a35';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-6, -22); ctx.quadraticCurveTo(-14, -32, -24, -30); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.ellipse(10, -4, 5, 13, 0.35, 0, 7); ctx.fill();
  } else if (key === 'coconut') {
    ctx.fillStyle = '#7a4a21';
    ctx.beginPath(); ctx.arc(0, 2, 26, 0, 7); ctx.fill();
    ctx.fillStyle = '#96622f';
    ctx.beginPath(); ctx.arc(-8, -7, 15, 0, 7); ctx.fill();
    ctx.fillStyle = '#4a2c10';
    for (const [dx, dy] of [[-8, -4], [6, -8], [0, 8]]) {
      ctx.beginPath(); ctx.arc(dx, dy, 4.5, 0, 7); ctx.fill();
    }
  } else if (key === 'soap') {
    for (const [dx, dy, r] of [[-13, 9, 17], [13, 12, 14], [2, -13, 19]]) {
      const bubble = ctx.createRadialGradient(dx - r * 0.35, dy - r * 0.35, 2, dx, dy, r);
      bubble.addColorStop(0, 'rgba(255,255,255,0.95)');
      bubble.addColorStop(0.65, 'rgba(144,224,239,0.35)');
      bubble.addColorStop(1, 'rgba(72,202,228,0.75)');
      ctx.fillStyle = bubble;
      ctx.beginPath(); ctx.arc(dx, dy, r, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
  } else if (key === 'slick') {
    ctx.fillStyle = '#ffd60a';
    roundedRect(ctx, -15, -12, 30, 42, 9); ctx.fill();
    ctx.fillStyle = '#fb8500';
    roundedRect(ctx, -9, -26, 18, 16, 5); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(0, 8, 10, 0, 7); ctx.fill();
    ctx.fillStyle = '#fb8500';
    ctx.font = `900 15px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('SPF', 0, 13);
  } else if (key === 'pineapple') {
    ctx.strokeStyle = '#2d7a35';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    for (const lean of [-0.55, -0.2, 0.2, 0.55]) {
      ctx.beginPath();
      ctx.moveTo(0, -16);
      ctx.quadraticCurveTo(lean * 26, -30, lean * 38, -34);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffb703';
    ctx.beginPath(); ctx.ellipse(0, 9, 21, 26, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(146,90,0,0.65)';
    ctx.lineWidth = 2.5;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(i * 10 - 12, -12); ctx.lineTo(i * 10 + 12, 30); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(i * 10 + 12, -12); ctx.lineTo(i * 10 - 12, 30); ctx.stroke();
    }
  }
  ctx.restore();
}

function drawHud(ctx, state, view) {
  const { player, raceTime, phase, message, buttons } = state;
  buttons.length = 0;
  ctx.textBaseline = 'alphabetic';

  // Position and lap, top left — the two numbers that matter.
  panel(ctx, 18, 16, 252, 104);
  ctx.fillStyle = '#ffe74c';
  ctx.font = `900 58px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(ordinal(player.position), 36, 78);
  ctx.fillStyle = '#fff';
  ctx.font = `800 25px ${FONT}`;
  ctx.fillText(`/ ${state.karts.length}`, 140, 78);
  ctx.font = `800 27px ${FONT}`;
  ctx.fillStyle = player.lap > TOTAL_LAPS ? '#7bf1a8' : '#fff';
  ctx.fillText(
    player.finished ? 'FINISHED!' : `LAP ${Math.min(player.lap, TOTAL_LAPS)} / ${TOTAL_LAPS}`,
    36, 112,
  );

  // Race clock, top centre.
  panel(ctx, view.w / 2 - 150, 16, 300, 66);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = `900 36px ${FONT}`;
  ctx.fillText(formatTime(raceTime), view.w / 2, 58);
  ctx.font = `700 17px ${FONT}`;
  ctx.fillStyle = '#bcd7f5';
  ctx.fillText(
    player.bestLap === Infinity ? 'best lap —' : `best lap ${formatTime(player.bestLap)}`,
    view.w / 2, 78,
  );

  drawMinimap(ctx, state, view.w - 292, 16, 274, 196);

  // Live order strip under the minimap.
  panel(ctx, view.w - 292, 222, 274, state.standings.length * 27 + 16, 0.5);
  ctx.textAlign = 'left';
  state.standings.forEach((kart, i) => {
    const y = 222 + 30 + i * 27;
    ctx.fillStyle = kart.racer.body;
    ctx.beginPath(); ctx.arc(view.w - 262, y - 7, 8, 0, 7); ctx.fill();
    ctx.fillStyle = kart.index === 0 ? '#ffe74c' : '#fff';
    ctx.font = `${kart.index === 0 ? 900 : 700} 19px ${FONT}`;
    ctx.fillText(`${i + 1}. ${kart.racer.name}`, view.w - 246, y);
    if (kart.finished) {
      ctx.textAlign = 'right';
      ctx.fillText(formatTime(kart.finishTime), view.w - 30, y);
      ctx.textAlign = 'left';
    }
  });

  // Speed and item slot, bottom right.
  const speedKmh = Math.round(speedOf(player) * 0.32);
  panel(ctx, view.w - 292, view.h - 138, 274, 120);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#fff';
  ctx.font = `900 52px ${FONT}`;
  ctx.fillText(String(speedKmh), view.w - 108, view.h - 62);
  ctx.font = `800 20px ${FONT}`;
  ctx.fillStyle = '#bcd7f5';
  ctx.fillText('km/h', view.w - 36, view.h - 62);
  // Drift charge meter.
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundedRect(ctx, view.w - 272, view.h - 46, 234, 13, 6); ctx.fill();
  if (player.driftCharge > 0) {
    ctx.fillStyle = player.driftCharge > 0.55 ? '#ff8500' : '#00b4d8';
    roundedRect(ctx, view.w - 272, view.h - 46, 234 * clamp(player.driftCharge / 1.2, 0, 1), 13, 6);
    ctx.fill();
  }
  ctx.textAlign = 'left';
  ctx.font = `700 15px ${FONT}`;
  ctx.fillStyle = '#bcd7f5';
  ctx.fillText(player.drifting ? 'DRIFTING — release for mini-turbo!' : 'drift charge', view.w - 272, view.h - 100);

  // Item slot, bottom centre-right; clickable.
  const slot = { id: 'item', x: view.w - 430, y: view.h - 138, w: 120, h: 120 };
  buttons.push(slot);
  panel(ctx, slot.x, slot.y, slot.w, slot.h, 0.72);
  ctx.textAlign = 'center';
  if (player.item) {
    const item = ITEMS[player.item];
    const spinning = player.itemRoulette > 0;
    const shownKey = spinning
      ? Object.keys(ITEMS)[Math.floor(state.time * 14) % Object.keys(ITEMS).length]
      : player.item;
    drawItemIcon(ctx, shownKey, slot.x + 60, slot.y + 52, 66);
    ctx.fillStyle = '#fff';
    ctx.font = `800 16px ${FONT}`;
    ctx.fillText(spinning ? '…' : item.label, slot.x + 60, slot.y + 102);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.font = `900 44px ${FONT}`;
    ctx.fillText('?', slot.x + 60, slot.y + 70);
    ctx.font = `700 15px ${FONT}`;
    ctx.fillText('grab a crate', slot.x + 60, slot.y + 100);
  }
  ctx.fillStyle = '#bcd7f5';
  ctx.font = `700 14px ${FONT}`;
  ctx.fillText('E / click to use', slot.x + 60, slot.y - 8);

  // Mouse pedals, bottom left.
  const pedal = (id, x, y, w, h, label) => {
    buttons.push({ id, x, y, w, h });
    panel(ctx, x, y, w, h, 0.45);
    ctx.fillStyle = '#fff';
    ctx.font = `900 24px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(label, x + w / 2, y + h / 2 + 8);
  };
  pedal('left', 18, view.h - 118, 74, 100, '◀');
  pedal('right', 102, view.h - 118, 74, 100, '▶');
  pedal('brake', 196, view.h - 118, 92, 100, 'BRAKE');
  pedal('gas', 298, view.h - 138, 92, 120, 'GAS');
  pedal('drift', 400, view.h - 118, 92, 100, 'DRIFT');

  // Controls reminder.
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = `700 16px ${FONT}`;
  ctx.fillText('WASD / arrows drive · Shift drift · E item · P pause · M mute · R restart', 18, view.h - 132);

  // Centre banner messages (lap, final lap, item names).
  if (message && message.until > state.time) {
    const fade = clamp((message.until - state.time) / 0.4, 0, 1);
    ctx.globalAlpha = fade;
    ctx.textAlign = 'center';
    ctx.font = `900 54px ${FONT}`;
    ctx.lineWidth = 9;
    ctx.strokeStyle = 'rgba(10,24,42,0.85)';
    const bannerY = phase === 'countdown' ? 262 : 168;
    ctx.strokeText(message.text, view.w / 2, bannerY);
    ctx.fillStyle = message.colour || '#ffe74c';
    ctx.fillText(message.text, view.w / 2, bannerY);
    ctx.globalAlpha = 1;
  }

  if (phase === 'countdown') drawCountdown(ctx, state, view);
  if (state.muted) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fff';
    ctx.font = `800 18px ${FONT}`;
    ctx.fillText('🔇 muted (M)', view.w - 18, view.h - 150);
  }
}

function drawCountdown(ctx, state, view) {
  const t = state.countdown;
  const lights = t > 2.25 ? 1 : t > 1.5 ? 2 : t > 0.75 ? 3 : 3;
  panel(ctx, view.w / 2 - 170, 108, 340, 108, 0.78);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < lights ? (t <= 0.75 ? '#2ee66b' : '#e63946') : 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.arc(view.w / 2 - 92 + i * 92, 152, 34, 0, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = `900 34px ${FONT}`;
  ctx.fillText(t <= 0.75 ? 'GO!' : 'READY…', view.w / 2, 206);
}

function drawTitle(ctx, state, view) {
  ctx.fillStyle = 'rgba(6,20,38,0.45)';
  ctx.fillRect(0, 0, view.w, view.h);
  const w = Math.min(760, view.w - 60);
  const x = (view.w - w) / 2;
  const y = Math.max(36, view.h / 2 - 300);
  panel(ctx, x, y, w, 600, 0.88);
  ctx.textAlign = 'center';
  ctx.font = '64px sans-serif';
  ctx.fillText('🏝️ 🏎️ 🍍', view.w / 2, y + 84);
  ctx.fillStyle = '#ffe74c';
  ctx.font = `900 66px ${FONT}`;
  ctx.fillText('CORAL COVE', view.w / 2, y + 156);
  ctx.fillStyle = '#fff';
  ctx.fillText('KART CUP', view.w / 2, y + 224);
  ctx.font = `700 23px ${FONT}`;
  ctx.fillStyle = '#bcd7f5';
  ctx.fillText('Eight karts, three laps of the island, one golden pineapple.', view.w / 2, y + 266);
  ctx.fillStyle = '#fff';
  ctx.font = `700 21px ${FONT}`;
  const lines = [
    '🏁  WASD / arrow keys to drive — Shift or Space to drift',
    '🔥  Hold a drift, release it for a mini-turbo',
    '🎁  Smash the ? crates: chili boost, coconut, soap shield,',
    '      sunscreen slick — trailing racers draw better items',
    '🛣️  Cyan pads boost. Sand is slow… except the hairpin shortcut',
    '🖱️  Mouse works too: hold the pedals, click the item slot',
  ];
  lines.forEach((line, i) => ctx.fillText(line, view.w / 2, y + 316 + i * 34));
  const btn = { id: 'start', x: view.w / 2 - 170, y: y + 512, w: 340, h: 64 };
  state.buttons.push(btn);
  ctx.fillStyle = '#e63946';
  roundedRect(ctx, btn.x, btn.y, btn.w, btn.h, 18); ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 3;
  roundedRect(ctx, btn.x, btn.y, btn.w, btn.h, 18); ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = `900 30px ${FONT}`;
  ctx.fillText('▶  START RACE', view.w / 2, btn.y + 42);
}

function drawFinish(ctx, state, view) {
  ctx.fillStyle = 'rgba(6,20,38,0.5)';
  ctx.fillRect(0, 0, view.w, view.h);
  const w = 560, h = 120 + state.standings.length * 44 + 96;
  const x = (view.w - w) / 2, y = (view.h - h) / 2;
  panel(ctx, x, y, w, h, 0.92);
  ctx.textAlign = 'center';
  const player = state.player;
  ctx.font = '54px sans-serif';
  ctx.fillText(player.position === 1 ? '🏆' : player.position <= 3 ? '🥈' : '🏁', view.w / 2, y + 66);
  ctx.fillStyle = '#ffe74c';
  ctx.font = `900 44px ${FONT}`;
  ctx.fillText(
    player.position === 1 ? 'YOU WIN THE CUP!' : `YOU FINISH ${ordinal(player.position).toUpperCase()}`,
    view.w / 2, y + 118,
  );
  state.standings.forEach((kart, i) => {
    const rowY = y + 158 + i * 44;
    if (kart.index === 0) {
      ctx.fillStyle = 'rgba(255,231,76,0.2)';
      roundedRect(ctx, x + 26, rowY - 30, w - 52, 40, 10); ctx.fill();
    }
    ctx.fillStyle = kart.racer.body;
    ctx.beginPath(); ctx.arc(x + 66, rowY - 10, 13, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = `800 24px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}.  ${kart.racer.name}`, x + 94, rowY);
    ctx.textAlign = 'right';
    ctx.fillText(kart.finished ? formatTime(kart.finishTime) : 'racing…', x + w - 44, rowY);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#bcd7f5';
  ctx.font = `700 20px ${FONT}`;
  ctx.fillText(
    `Your best lap ${formatTime(player.bestLap)} · press R or click to race again`,
    view.w / 2, y + h - 34,
  );
  state.buttons.push({ id: 'start', x, y, w, h });
}

export function createRenderer(canvas, track) {
  const ctx = canvas.getContext('2d');
  const island = document.createElement('canvas');
  island.width = WORLD.width;
  island.height = WORLD.height;
  paintIsland(island.getContext('2d'), track);

  return {
    draw(state, view) {
      const { camera, karts, crates, pads, projectiles, particles, time } = state;
      ctx.clearRect(0, 0, view.w, view.h);
      ctx.save();
      ctx.translate(view.w / 2, view.h / 2);
      ctx.scale(camera.zoom, camera.zoom);
      ctx.translate(-camera.x, -camera.y);
      ctx.drawImage(island, 0, 0);
      for (const pad of pads) drawBoostPad(ctx, pad, time);
      for (const crate of crates) drawCrate(ctx, crate, time);
      for (const p of projectiles) if (p.kind === 'slick') drawProjectile(ctx, p, time);
      drawParticles(ctx, particles);
      const sorted = [...karts].sort((a, b) => a.y - b.y);
      for (const kart of sorted) drawKart(ctx, kart, time, kart.index === 0);
      for (const p of projectiles) if (p.kind === 'coconut') drawProjectile(ctx, p, time);
      ctx.restore();

      // Sunset vignette.
      const vignette = ctx.createRadialGradient(
        view.w / 2, view.h / 2, Math.min(view.w, view.h) * 0.42,
        view.w / 2, view.h / 2, Math.max(view.w, view.h) * 0.78,
      );
      vignette.addColorStop(0, 'rgba(255,150,60,0)');
      vignette.addColorStop(1, 'rgba(40,10,60,0.28)');
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, view.w, view.h);

      if (state.phase === 'title') {
        state.buttons.length = 0;
        drawTitle(ctx, state, view);
      } else {
        drawHud(ctx, state, view);
        if (state.phase === 'finished') drawFinish(ctx, state, view);
        if (state.phase === 'paused') {
          ctx.fillStyle = 'rgba(6,20,38,0.55)';
          ctx.fillRect(0, 0, view.w, view.h);
          ctx.textAlign = 'center';
          ctx.fillStyle = '#fff';
          ctx.font = `900 56px ${FONT}`;
          ctx.fillText('⏸ PAUSED', view.w / 2, view.h / 2);
          ctx.font = `700 22px ${FONT}`;
          ctx.fillText('P to resume · R to restart', view.w / 2, view.h / 2 + 44);
        }
      }
    },
  };
}
