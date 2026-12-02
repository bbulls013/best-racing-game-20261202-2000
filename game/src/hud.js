// hud.js — everything drawn over the world: lap counter, speed readout,
// race position, timers, the minimap, start lights, menus and results.
// The interface hugs the edges so it never covers the road.

import { speedKmh } from './car-physics.js';

export function formatTime(seconds) {
  if (seconds == null || !isFinite(seconds)) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(12,16,22,0.72)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

export function drawHud(ctx, view, state) {
  const { player, totalLaps, raceTime, position, fieldSize, track, cars, message } = state;
  ctx.save();
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.textBaseline = 'middle';

  // Top-left: lap + position.
  panel(ctx, 16, 16, 216, 78);
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.fillText(`LAP ${Math.min(player.lap, totalLaps)}/${totalLaps}`, 30, 42);
  ctx.fillStyle = '#e8edf2';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillText(`POS ${position}/${fieldSize}`, 30, 72);

  // Top-centre: race clock + best lap.
  panel(ctx, view.width / 2 - 118, 16, 236, 56);
  ctx.fillStyle = '#e8edf2';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(formatTime(raceTime), view.width / 2, 36);
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillStyle = '#9fb0c0';
  ctx.fillText(`BEST ${formatTime(player.bestLap)}   LAST ${formatTime(player.lastLap)}`, view.width / 2, 58);
  ctx.textAlign = 'left';

  // Bottom-right: speedometer.
  drawSpeedometer(ctx, view.width - 118, view.height - 96, speedKmh(player), player.model.topSpeed * 0.55);

  // Bottom-left: minimap.
  drawMinimap(ctx, 16, view.height - 168, 220, 152, track, cars, player);

  // Bottom-centre: controls hint (fades after the start).
  if (raceTime < 12) {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WASD / arrows drive · SPACE drift · R reset · P pause · M mute', view.width / 2, view.height - 22);
    ctx.textAlign = 'left';
  }

  if (message) {
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 6;
    ctx.strokeText(message, view.width / 2, 150);
    ctx.fillText(message, view.width / 2, 150);
    ctx.textAlign = 'left';
  }
  ctx.restore();
}

function drawSpeedometer(ctx, cx, cy, kmh, maxKmh) {
  ctx.save();
  ctx.fillStyle = 'rgba(12,16,22,0.72)';
  ctx.beginPath();
  ctx.arc(cx, cy, 74, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.stroke();
  const start = Math.PI * 0.75;
  const sweep = Math.PI * 1.5;
  ctx.strokeStyle = '#39424e';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(cx, cy, 58, start, start + sweep);
  ctx.stroke();
  const frac = Math.min(1, kmh / maxKmh);
  ctx.strokeStyle = frac > 0.85 ? '#e4572e' : '#ffd23f';
  ctx.beginPath();
  ctx.arc(cx, cy, 58, start, start + sweep * frac);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(kmh), cx, cy + 2);
  ctx.font = '12px system-ui, sans-serif';
  ctx.fillStyle = '#9fb0c0';
  ctx.fillText('km/h', cx, cy + 26);
  ctx.restore();
}

function drawMinimap(ctx, x, y, w, h, track, cars, player) {
  ctx.save();
  panel(ctx, x, y, w, h);
  const pts = track.samples;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const s of pts) {
    minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x);
    minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y);
  }
  const scale = Math.min((w - 24) / (maxX - minX), (h - 24) / (maxY - minY));
  const ox = x + w / 2 - ((minX + maxX) / 2) * scale;
  const oy = y + h / 2 - ((minY + maxY) / 2) * scale;
  ctx.strokeStyle = '#8fa3b8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  pts.forEach((s, i) => {
    const px = s.x * scale + ox;
    const py = s.y * scale + oy;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
  for (const car of cars) {
    ctx.fillStyle = car === player ? '#ffd23f' : car.model.body;
    ctx.beginPath();
    ctx.arc(car.x * scale + ox, car.y * scale + oy, car === player ? 4.5 : 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawStartLights(ctx, view, lightsLit, go) {
  ctx.save();
  const cx = view.width / 2;
  const cy = 120;
  panel(ctx, cx - 120, cy - 36, 240, 72);
  for (let i = 0; i < 4; i++) {
    const lit = go ? i === 3 : i < lightsLit;
    ctx.fillStyle = go ? (i === 3 ? '#37d67a' : '#26303a') : (lit ? '#e63946' : '#26303a');
    ctx.beginPath();
    ctx.arc(cx - 72 + i * 48, cy, 17, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawMenu(ctx, view, menu) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,12,16,0.62)';
  ctx.fillRect(0, 0, view.width, view.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('EMBER CIRCUIT GP', view.width / 2, 130);
  ctx.fillStyle = '#e8edf2';
  ctx.font = '19px system-ui, sans-serif';
  ctx.fillText('Three laps. Six cars. One hairpin with your name on it.', view.width / 2, 168);

  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.fillStyle = '#9fb0c0';
  ctx.fillText('TRACK', view.width / 2, 216);
  menu.trackButtons.forEach((b) => drawButton(ctx, b, menu.trackIndex === b.index));
  ctx.fillText('CAR', view.width / 2, 330);
  menu.carButtons.forEach((b) => drawButton(ctx, b, menu.carIndex === b.index));
  drawButton(ctx, menu.startButton, true, true);
  ctx.font = '14px system-ui, sans-serif';
  ctx.fillStyle = '#9fb0c0';
  ctx.fillText('Click a track and a car, then START RACE — or press Enter. WASD / arrows drive, Space drifts.', view.width / 2, 560);
  ctx.restore();
}

function drawButton(ctx, b, selected, big = false) {
  ctx.save();
  ctx.fillStyle = selected ? '#ffd23f' : 'rgba(30,40,52,0.92)';
  ctx.beginPath();
  ctx.roundRect(b.x, b.y, b.w, b.h, 10);
  ctx.fill();
  ctx.fillStyle = selected ? '#14202e' : '#e8edf2';
  ctx.font = big ? 'bold 24px system-ui, sans-serif' : 'bold 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 - (b.sub ? 10 : 0));
  if (b.sub) {
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = selected ? '#43536a' : '#9fb0c0';
    ctx.fillText(b.sub, b.x + b.w / 2, b.y + b.h / 2 + 13);
  }
  ctx.restore();
}

export function drawResults(ctx, view, results, playerName) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,12,16,0.66)';
  ctx.fillRect(0, 0, view.width, view.height);
  const w = 520;
  const x = view.width / 2 - w / 2;
  panel(ctx, x, 130, w, 420);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 36px system-ui, sans-serif';
  ctx.fillText('FINISH', view.width / 2, 178);
  ctx.font = 'bold 17px system-ui, sans-serif';
  results.forEach((r, i) => {
    const y = 226 + i * 40;
    const isPlayer = r.name === playerName;
    ctx.fillStyle = isPlayer ? '#ffd23f' : '#e8edf2';
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}.  ${r.name}`, x + 40, y);
    ctx.textAlign = 'right';
    ctx.fillText(r.finishTime != null ? formatTime(r.finishTime) : 'DNF', x + w - 40, y);
    ctx.textAlign = 'center';
  });
  ctx.fillStyle = '#9fb0c0';
  ctx.font = '15px system-ui, sans-serif';
  ctx.fillText('Press Enter or click to race again', view.width / 2, 512);
  ctx.restore();
}

export function drawPaused(ctx, view) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,12,16,0.55)';
  ctx.fillRect(0, 0, view.width, view.height);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 40px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PAUSED', view.width / 2, view.height / 2);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillText('P to resume · R to reset to track', view.width / 2, view.height / 2 + 36);
  ctx.restore();
}
