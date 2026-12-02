// game.js — Ember Circuit GP's conductor: menu, countdown, race and results
// states; lap counting with a mid-track checkpoint so the finish line means
// something; live positions from track progress; camera; effects; and the
// ?shot= poses used to take the entry's screenshots deterministically.

import { TRACKS, buildTrack, nearestSample } from './track-data.js';
import { CAR_MODELS, makeCar, stepCar, clamp } from './car-physics.js';
import { RIVAL_NAMES, makeDriverSkill, aiInput } from './ai-driver.js';
import { buildDecor, drawWorld } from './render.js';
import { drawHud, drawStartLights, drawMenu, drawResults, drawPaused } from './hud.js';
import { Input, pointInRect } from './input.js';
import { RaceAudio } from './audio.js';

const TOTAL_LAPS = 3;
const FIELD_SIZE = 6;
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const view = { width: canvas.width, height: canvas.height, camera: { x: 0, y: 0, zoom: 1 } };
const input = new Input(canvas);
const audio = new RaceAudio();

const state = {
  mode: 'menu', // menu | countdown | race | paused | finished
  trackIndex: 0,
  carIndex: 0,
  track: null,
  decor: [],
  cars: [],
  player: null,
  raceTime: 0,
  countdown: 0,
  message: '',
  messageUntil: 0,
  effects: { skids: [], smoke: [], sparks: [] },
  lastScrapeAt: -9,
};

function gridSlot(track, slot) {
  const s = track.samples[0];
  const back = 70 + Math.floor(slot / 2) * 62;
  const side = slot % 2 === 0 ? -27 : 27;
  return {
    x: s.x - s.tx * back + s.nx * side,
    y: s.y - s.ty * back + s.ny * side,
    heading: Math.atan2(s.ty, s.tx),
  };
}

function setupRace() {
  state.track = buildTrack(TRACKS[state.trackIndex]);
  state.decor = buildDecor(state.track);
  state.cars = [];
  state.effects = { skids: [], smoke: [], sparks: [] };
  state.raceTime = 0;
  const playerModel = CAR_MODELS[state.carIndex];
  for (let i = 0; i < FIELD_SIZE; i++) {
    const slot = gridSlot(state.track, i);
    const isPlayer = i === FIELD_SIZE - 1;
    const model = isPlayer ? playerModel : CAR_MODELS[i % CAR_MODELS.length];
    const name = isPlayer ? 'YOU' : RIVAL_NAMES[i];
    const car = makeCar(model, slot.x, slot.y, slot.heading, isPlayer, name);
    car.skill = isPlayer ? 1 : makeDriverSkill(i);
    car.passedCheckpoint = false;
    car.prevSample = 0;
    const near = nearestSample(state.track, car.x, car.y, 0);
    car.sampleIndex = near.index;
    car.prevSample = near.index;
    state.cars.push(car);
    if (isPlayer) state.player = car;
  }
  view.camera.x = state.player.x;
  view.camera.y = state.player.y;
  view.camera.zoom = 1.05;
}

function startCountdown() {
  setupRace();
  state.mode = 'countdown';
  state.countdown = 0;
  audio.ensureStarted();
  audio.countdownBeeps();
}

function updateProgress(car) {
  const track = state.track;
  const half = Math.floor(track.count / 2);
  if (car.sampleIndex > half - 6 && car.sampleIndex < half + 6) car.passedCheckpoint = true;
  // Crossing from the last samples back to the first ones completes a lap,
  // but only if the halfway checkpoint was passed (no cutting the loop).
  if (car.prevSample > track.count - 8 && car.sampleIndex < 8 && car.passedCheckpoint) {
    car.passedCheckpoint = false;
    const lapTime = state.raceTime - car.lapStart;
    if (car.lap >= 1 && lapTime > 5) {
      car.lastLap = lapTime;
      if (car.bestLap == null || lapTime < car.bestLap) car.bestLap = lapTime;
    }
    car.lapStart = state.raceTime;
    car.lap += 1;
    if (car.isPlayer && car.lap === TOTAL_LAPS) showMessage('FINAL LAP!');
    if (car.lap > TOTAL_LAPS && !car.finished) {
      car.finished = true;
      car.finishTime = state.raceTime;
      if (car.isPlayer) finishRace();
    }
  }
  car.prevSample = car.sampleIndex;
  car.progress = (car.lap - 1) * track.length + track.samples[car.sampleIndex].dist;
}

function finishRace() {
  state.mode = 'finished';
  audio.finishJingle();
  audio.setEngine(0, false);
}

function showMessage(text) {
  state.message = text;
  state.messageUntil = state.raceTime + 2.6;
}

function sortedByProgress() {
  return [...state.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
}

function resetPlayerToTrack() {
  const p = state.player;
  const s = state.track.samples[p.sampleIndex];
  p.x = s.x;
  p.y = s.y;
  p.heading = Math.atan2(s.ty, s.tx);
  p.vx = 0;
  p.vy = 0;
}

function spawnEffects(car, events, dt) {
  const fx = Math.cos(car.heading);
  const fy = Math.sin(car.heading);
  if (car.drifting) {
    for (const side of [-9, 9]) {
      state.effects.smoke.push({
        x: car.x - fx * 16 - fy * side, y: car.y - fy * 16 + fx * side,
        r: 5 + Math.random() * 5, life: 1,
      });
    }
    if (car.lastSkid) {
      state.effects.skids.push({ x1: car.lastSkid.x, y1: car.lastSkid.y, x2: car.x - fx * 14, y2: car.y - fy * 14 });
      if (state.effects.skids.length > 900) state.effects.skids.splice(0, 120);
    }
    car.lastSkid = { x: car.x - fx * 14, y: car.y - fy * 14 };
  } else {
    car.lastSkid = null;
  }
  if (events.scraped) {
    for (let i = 0; i < 6; i++) {
      state.effects.sparks.push({ x: car.x + (Math.random() - 0.5) * 30, y: car.y + (Math.random() - 0.5) * 30, life: 0.4 });
    }
    if (car.isPlayer && state.raceTime - state.lastScrapeAt > 0.35) {
      audio.scrape();
      state.lastScrapeAt = state.raceTime;
    }
  }
  for (const p of state.effects.smoke) { p.life -= dt * 1.4; p.r += dt * 16; }
  state.effects.smoke = state.effects.smoke.filter((p) => p.life > 0);
  for (const p of state.effects.sparks) p.life -= dt;
  state.effects.sparks = state.effects.sparks.filter((p) => p.life > 0);
}

function stepRace(dt) {
  state.raceTime += dt;
  const playerInput = input.driveInput(view.width);
  for (const car of state.cars) {
    if (car.finished) {
      stepCar(car, state.track, { steer: 0, throttle: 0.25, brake: 0, handbrake: false }, dt);
      continue;
    }
    const inp = car.isPlayer
      ? playerInput
      : aiInput(car, state.track, car.skill, state.player.progress, state.raceTime);
    car.steerVisual = inp.steer;
    const events = stepCar(car, state.track, inp, dt);
    updateProgress(car);
    spawnEffects(car, events, dt);
  }
  // Gentle car-to-car separation so the pack can rub without stacking.
  for (let i = 0; i < state.cars.length; i++) {
    for (let j = i + 1; j < state.cars.length; j++) {
      const a = state.cars[i];
      const b = state.cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0 && d < 34) {
        const push = (34 - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        a.vx -= nx * 14; a.vy -= ny * 14;
        b.vx += nx * 14; b.vy += ny * 14;
      }
    }
  }
  audio.setEngine(state.player.speed * 0.55, true);
}

function updateCamera(dt) {
  const p = state.player;
  const lookX = p.x + Math.cos(p.heading) * Math.min(120, p.speed * 0.35);
  const lookY = p.y + Math.sin(p.heading) * Math.min(120, p.speed * 0.35);
  const k = 1 - Math.pow(0.0015, dt);
  view.camera.x += (lookX - view.camera.x) * k;
  view.camera.y += (lookY - view.camera.y) * k;
  const targetZoom = clamp(1.12 - p.speed / 1400, 0.82, 1.12);
  view.camera.zoom += (targetZoom - view.camera.zoom) * Math.min(1, dt * 2);
}

function menuButtons() {
  const trackButtons = TRACKS.map((t, i) => ({
    x: view.width / 2 - 330 + i * 340, y: 232, w: 320, h: 74,
    label: t.name, sub: t.blurb.slice(0, 44), index: i,
  }));
  const carButtons = CAR_MODELS.map((c, i) => ({
    x: view.width / 2 - 500 + i * 340, y: 346, w: 320, h: 74,
    label: c.name, sub: c.blurb.slice(0, 44), index: i,
  }));
  return {
    trackButtons, carButtons,
    startButton: { x: view.width / 2 - 170, y: 452, w: 340, h: 62, label: 'START RACE' },
    trackIndex: state.trackIndex, carIndex: state.carIndex,
  };
}

function handleMenuClicks() {
  const click = input.takeClick();
  const menu = menuButtons();
  if (click) {
    audio.ensureStarted();
    for (const b of menu.trackButtons) if (pointInRect(click.x, click.y, b)) state.trackIndex = b.index;
    for (const b of menu.carButtons) if (pointInRect(click.x, click.y, b)) state.carIndex = b.index;
    if (pointInRect(click.x, click.y, menu.startButton)) startCountdown();
  }
  if (input.down('Enter')) startCountdown();
  if (input.down('Digit1')) state.trackIndex = 0;
  if (input.down('Digit2')) state.trackIndex = 1;
}

let lastTimestamp = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.033, (now - lastTimestamp) / 1000);
  lastTimestamp = now;

  if (input.down('KeyM') && !frame.mHeld) { audio.toggleMute(); frame.mHeld = true; }
  if (!input.down('KeyM')) frame.mHeld = false;
  if (input.down('KeyT') && !frame.tHeld) { input.mouseSteer = !input.mouseSteer; frame.tHeld = true; }
  if (!input.down('KeyT')) frame.tHeld = false;

  ctx.fillStyle = '#2e5d33';
  ctx.fillRect(0, 0, view.width, view.height);

  if (state.mode === 'menu') {
    if (!state.track) { state.track = buildTrack(TRACKS[state.trackIndex]); state.decor = buildDecor(state.track); state.cars = []; }
    view.camera.x = 0; view.camera.y = 0; view.camera.zoom = 0.42;
    drawWorld(ctx, view, state.track, state.decor, [], { speed: 0 }, state.effects, now / 1000);
    drawMenu(ctx, view, menuButtons());
    handleMenuClicks();
    return;
  }

  if (state.mode === 'countdown') {
    state.countdown += dt;
    const lit = Math.min(3, Math.floor(state.countdown));
    const go = state.countdown >= 3.4;
    updateCamera(dt);
    drawWorld(ctx, view, state.track, state.decor, state.cars, state.player, state.effects, now / 1000);
    drawHud(ctx, view, hudState());
    drawStartLights(ctx, view, lit, go);
    if (go) { state.mode = 'race'; showMessage('GO!'); }
    return;
  }

  if (state.mode === 'paused') {
    drawWorld(ctx, view, state.track, state.decor, state.cars, state.player, state.effects, now / 1000);
    drawHud(ctx, view, hudState());
    drawPaused(ctx, view);
    if (input.down('KeyP') && !frame.pHeld) { state.mode = 'race'; frame.pHeld = true; }
    if (!input.down('KeyP')) frame.pHeld = false;
    if (input.down('KeyR')) resetPlayerToTrack();
    return;
  }

  if (state.mode === 'race') {
    if (input.down('KeyP') && !frame.pHeld) { state.mode = 'paused'; frame.pHeld = true; audio.setEngine(0, false); }
    if (!input.down('KeyP')) frame.pHeld = false;
    if (input.down('KeyR') && !frame.rHeld) { resetPlayerToTrack(); frame.rHeld = true; }
    if (!input.down('KeyR')) frame.rHeld = false;
    // Fixed substeps keep the physics stable at any refresh rate.
    const steps = 2;
    for (let i = 0; i < steps; i++) stepRace(dt / steps);
    updateCamera(dt);
    drawWorld(ctx, view, state.track, state.decor, state.cars, state.player, state.effects, now / 1000);
    drawHud(ctx, view, hudState());
    return;
  }

  if (state.mode === 'finished') {
    for (let i = 0; i < 2; i++) stepRace(dt / 2);
    updateCamera(dt);
    drawWorld(ctx, view, state.track, state.decor, state.cars, state.player, state.effects, now / 1000);
    drawHud(ctx, view, hudState());
    drawResults(ctx, view, sortedByProgress().map((c) => ({ name: c.name, finishTime: c.finishTime })), 'YOU');
    const click = input.takeClick();
    if (click || input.down('Enter')) { state.mode = 'menu'; state.track = null; }
  }
}

function hudState() {
  const order = sortedByProgress();
  return {
    player: state.player,
    totalLaps: TOTAL_LAPS,
    raceTime: state.raceTime,
    position: order.indexOf(state.player) + 1,
    fieldSize: FIELD_SIZE,
    track: state.track,
    cars: state.cars,
    message: state.raceTime < state.messageUntil ? state.message : '',
  };
}

// ---- Screenshot poses (?shot=start|race|drift|finish) ---------------------
// Deterministic scenes for the entry's screenshots: the same world, cars and
// HUD the game draws in play, posed mid-action. No randomness is consumed
// differently between runs because placement is by sample index.
function poseShot(kind) {
  setupRace();
  const track = state.track;
  const place = (car, sampleIndex, lateral, headingOffset = 0) => {
    const s = track.samples[((sampleIndex % track.count) + track.count) % track.count];
    car.x = s.x + s.nx * lateral;
    car.y = s.y + s.ny * lateral;
    car.heading = Math.atan2(s.ty, s.tx) + headingOffset;
    car.sampleIndex = s === undefined ? 0 : ((sampleIndex % track.count) + track.count) % track.count;
    car.prevSample = car.sampleIndex;
    car.progress = (car.lap - 1) * track.length + s.dist;
  };
  if (kind === 'start') {
    state.mode = 'countdown';
    state.countdown = 2.2;
  } else if (kind === 'race') {
    state.mode = 'race';
    state.raceTime = 74.6;
    state.cars.forEach((car, i) => {
      car.lap = 2;
      car.lapStart = 38.2;
      car.bestLap = 36.4;
      car.lastLap = 36.4;
      place(car, 120 + i * 3, (i % 3 - 1) * 22);
      car.speed = 290;
      car.vx = Math.cos(car.heading) * 290;
      car.vy = Math.sin(car.heading) * 290;
    });
    state.player.speed = 305;
    state.player.vx = Math.cos(state.player.heading) * 305;
    state.player.vy = Math.sin(state.player.heading) * 305;
  } else if (kind === 'drift') {
    state.mode = 'race';
    state.raceTime = 112.3;
    state.cars.forEach((car, i) => {
      car.lap = 3;
      car.lapStart = 76.0;
      car.bestLap = 35.9;
      car.lastLap = 36.3;
      place(car, 210 + i * 4, (i % 2 === 0 ? -18 : 20));
      car.speed = 240;
    });
    const p = state.player;
    place(p, 218, 26, -0.5);
    p.speed = 262;
    p.drifting = true;
    showMessage('FINAL LAP!');
    // Pre-laid skid marks and smoke so the slide reads in a still frame.
    const s = track.samples[200];
    for (let i = 0; i < 14; i++) {
      const a = track.samples[200 + i];
      const b = track.samples[201 + i];
      state.effects.skids.push({ x1: a.x + a.nx * 20, y1: a.y + a.ny * 20, x2: b.x + b.nx * 24, y2: b.y + b.ny * 24 });
      state.effects.smoke.push({ x: a.x + a.nx * 26, y: a.y + a.ny * 26, r: 8 + i, life: 0.9 });
    }
    void s;
  } else if (kind === 'finish') {
    state.mode = 'finished';
    state.raceTime = 148.2;
    const times = [141.8, 144.1, 146.0, 148.2, 150.5, 153.9];
    state.cars.forEach((car, i) => {
      car.lap = 4;
      car.finished = true;
      car.finishTime = times[i];
      car.bestLap = 35.9;
      car.lastLap = 36.8;
      place(car, 14 + i * 3, (i % 3 - 1) * 20);
      car.speed = 150;
    });
    state.player.finishTime = 144.1;
    state.player.name = 'YOU';
    // Order the results so the player stands second.
    const order = [state.cars[0], state.player, state.cars[1], state.cars[2], state.cars[3], state.cars[4]];
    order.forEach((car, i) => { car.finishTime = times[i]; });
  }
  view.camera.x = state.player.x;
  view.camera.y = state.player.y;
  view.camera.zoom = kind === 'start' ? 0.95 : 1.0;
}

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) {
  poseShot(shot);
  // Draw a few frames so particles and camera settle, then stop: a still,
  // deterministic screenshot of the posed scene.
  let frames = 0;
  const drawStill = () => {
    ctx.fillStyle = '#2e5d33';
    ctx.fillRect(0, 0, view.width, view.height);
    drawWorld(ctx, view, state.track, state.decor, state.cars, state.player, state.effects, 12.5);
    drawHud(ctx, view, hudState());
    if (state.mode === 'countdown') drawStartLights(ctx, view, 2, false);
    if (state.mode === 'finished') {
      drawResults(ctx, view, sortedByProgress().map((c) => ({ name: c.name, finishTime: c.finishTime })), 'YOU');
    }
    if (++frames < 3) requestAnimationFrame(drawStill);
  };
  requestAnimationFrame(drawStill);
} else {
  requestAnimationFrame(frame);
}
