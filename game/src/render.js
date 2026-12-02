// render.js — all canvas drawing: the circuit (grass, asphalt, kerbs,
// checkered start/finish line), the cars in three silhouettes, skid marks,
// drift smoke, scrape sparks and speed lines. The camera follows the player
// with lookahead and eases its zoom with speed so velocity reads in frame.

import { ROAD_HALF_WIDTH } from './track-data.js';

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Scatter trees and tyre stacks away from the asphalt, deterministically.
export function buildDecor(track) {
  const rand = seededRandom(track.definition.id.length * 7919 + 13);
  const items = [];
  let guard = 0;
  while (items.length < 90 && guard++ < 4000) {
    const x = (rand() - 0.5) * 2400;
    const y = (rand() - 0.5) * 1700;
    let clear = true;
    for (let i = 0; i < track.count; i += 3) {
      const s = track.samples[i];
      if (Math.hypot(x - s.x, y - s.y) < ROAD_HALF_WIDTH + 46) { clear = false; break; }
    }
    if (clear) items.push({ x, y, r: 12 + rand() * 16, kind: rand() < 0.8 ? 'tree' : 'tyres' });
  }
  return items;
}

export function drawWorld(ctx, view, track, decor, cars, player, effects, time) {
  const cam = view.camera;
  ctx.save();
  ctx.translate(view.width / 2, view.height / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);

  drawGrass(ctx, track, cam, view);
  drawRoad(ctx, track);
  drawStartLine(ctx, track);
  drawDecor(ctx, decor);
  drawSkids(ctx, effects.skids);
  for (const car of cars) drawCar(ctx, car, car === player);
  drawParticles(ctx, effects);
  ctx.restore();

  if (player.speed > 250) drawSpeedLines(ctx, view, player, time);
}

function drawGrass(ctx, track, cam, view) {
  const halfW = view.width / cam.zoom / 2 + 80;
  const halfH = view.height / cam.zoom / 2 + 80;
  ctx.fillStyle = track.definition.grass;
  ctx.fillRect(cam.x - halfW, cam.y - halfH, halfW * 2, halfH * 2);
  ctx.fillStyle = track.definition.grassAlt;
  const stripe = 140;
  const startX = Math.floor((cam.x - halfW) / stripe) * stripe;
  for (let x = startX; x < cam.x + halfW; x += stripe * 2) {
    ctx.fillRect(x, cam.y - halfH, stripe, halfH * 2);
  }
}

function roadPath(ctx, track, inset) {
  const { samples, count } = track;
  ctx.beginPath();
  for (let i = 0; i <= count; i++) {
    const s = samples[i % count];
    const x = s.x + s.nx * inset;
    const y = s.y + s.ny * inset;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawRoad(ctx, track) {
  // Kerb base (red/white blocks drawn as alternating thick strokes).
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#c33';
  ctx.lineWidth = ROAD_HALF_WIDTH * 2 + 18;
  roadPath(ctx, track, 0);
  ctx.stroke();
  ctx.strokeStyle = '#f2f2f2';
  ctx.lineWidth = ROAD_HALF_WIDTH * 2 + 18;
  ctx.setLineDash([46, 46]);
  roadPath(ctx, track, 0);
  ctx.stroke();
  ctx.setLineDash([]);
  // Asphalt.
  ctx.strokeStyle = '#3a3f46';
  ctx.lineWidth = ROAD_HALF_WIDTH * 2;
  roadPath(ctx, track, 0);
  ctx.stroke();
  ctx.strokeStyle = '#434a53';
  ctx.lineWidth = ROAD_HALF_WIDTH * 2 - 14;
  roadPath(ctx, track, 0);
  ctx.stroke();
  // Edge lines and centre dashes.
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 3;
  roadPath(ctx, track, ROAD_HALF_WIDTH - 6);
  ctx.stroke();
  roadPath(ctx, track, -ROAD_HALF_WIDTH + 6);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,214,64,0.55)';
  ctx.lineWidth = 4;
  ctx.setLineDash([30, 34]);
  roadPath(ctx, track, 0);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawStartLine(ctx, track) {
  const s = track.samples[0];
  const cols = 8;
  const rows = 3;
  const cellW = (ROAD_HALF_WIDTH * 2) / cols;
  const cellH = 11;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(Math.atan2(s.ty, s.tx));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#f5f5f5';
      ctx.fillRect(r * cellH - (rows * cellH) / 2, -ROAD_HALF_WIDTH + c * cellW, cellH, cellW);
    }
  }
  // Grid slots behind the line.
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 6; i++) {
    const back = 46 + Math.floor(i / 2) * 58;
    const side = i % 2 === 0 ? -28 : 28;
    ctx.strokeRect(-back - 26, side - 13, 52, 26);
  }
  ctx.restore();
}

function drawDecor(ctx, decor) {
  for (const d of decor) {
    if (d.kind === 'tree') {
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath();
      ctx.arc(d.x + 5, d.y + 6, d.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1e4d24';
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2a6b33';
      ctx.beginPath();
      ctx.arc(d.x - d.r * 0.25, d.y - d.r * 0.25, d.r * 0.62, 0, Math.PI * 2);
      ctx.fill();
    } else {
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = i % 2 ? '#ddd' : '#b33';
        ctx.beginPath();
        ctx.arc(d.x, d.y - i * 7, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#222';
        ctx.beginPath();
        ctx.arc(d.x, d.y - i * 7, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawSkids(ctx, skids) {
  ctx.strokeStyle = 'rgba(20,20,20,0.45)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (const seg of skids) {
    ctx.beginPath();
    ctx.moveTo(seg.x1, seg.y1);
    ctx.lineTo(seg.x2, seg.y2);
    ctx.stroke();
  }
}

export function drawCar(ctx, car, isPlayer) {
  const m = car.model;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.heading);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  roundRect(ctx, -21, -10, 46, 24, 7);
  ctx.fill();
  // Wheels.
  ctx.fillStyle = '#151515';
  const wheelTurn = car.steerVisual || 0;
  for (const [wx, wy, front] of [[13, -13, 1], [13, 9, 1], [-15, -13, 0], [-15, 9, 0]]) {
    ctx.save();
    ctx.translate(wx, wy + 2);
    if (front) ctx.rotate(wheelTurn * 0.45);
    ctx.fillRect(-5, -2.5, 10, 5);
    ctx.restore();
  }
  // Body by silhouette.
  ctx.fillStyle = m.body;
  if (m.shape === 'wedge') {
    ctx.beginPath();
    ctx.moveTo(24, 0);
    ctx.lineTo(10, -11);
    ctx.lineTo(-20, -11);
    ctx.lineTo(-22, 0);
    ctx.lineTo(-20, 11);
    ctx.lineTo(10, 11);
    ctx.closePath();
    ctx.fill();
  } else if (m.shape === 'boxy') {
    roundRect(ctx, -22, -12, 45, 24, 4);
    ctx.fill();
    ctx.fillStyle = m.accent;
    ctx.fillRect(-22, -12, 8, 24);
  } else {
    roundRect(ctx, -23, -10.5, 47, 21, 10);
    ctx.fill();
  }
  // Cabin + stripe + spoiler.
  ctx.fillStyle = '#18222e';
  roundRect(ctx, -8, -7.5, 17, 15, 5);
  ctx.fill();
  ctx.fillStyle = m.accent;
  ctx.fillRect(9, -2.2, 13, 4.4);
  ctx.fillRect(-24, -12, 4, 24);
  // Headlights.
  ctx.fillStyle = '#ffe9a8';
  ctx.fillRect(20, -9, 3.5, 4);
  ctx.fillRect(20, 5, 3.5, 4);
  ctx.restore();

  // Name tag for rivals; a marker arrow for the player.
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  if (isPlayer) {
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.moveTo(0, -30);
    ctx.lineTo(-7, -40);
    ctx.lineTo(7, -40);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillText(car.name, 0, -24);
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawParticles(ctx, effects) {
  for (const p of effects.smoke) {
    ctx.fillStyle = `rgba(230,230,230,${0.35 * p.life})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffcf4d';
  for (const p of effects.sparks) {
    ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
  }
}

function drawSpeedLines(ctx, view, player, time) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.20)';
  ctx.lineWidth = 2;
  const cx = view.width / 2;
  const cy = view.height / 2;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.sin(time * 3 + i) * 0.15;
    const r1 = 300 + ((time * 500 + i * 90) % 160);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1 * 0.6);
    ctx.lineTo(cx + Math.cos(a) * (r1 + 46), cy + Math.sin(a) * (r1 + 46) * 0.6);
    ctx.stroke();
  }
  ctx.restore();
}
