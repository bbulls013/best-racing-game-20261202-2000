// car-physics.js — the arcade car model shared by the player and the AI.
// Velocity is split into forward and lateral parts each step; lateral grip
// bleeds sideways slide away, and the handbrake drops that grip to drift.
// Off the asphalt the car drags hard, so cutting corners never pays.

import { ROAD_HALF_WIDTH, nearestSample } from './track-data.js';

export const CAR_MODELS = [
  {
    id: 'dart',
    name: 'Dart 2000',
    blurb: 'Balanced all-rounder. Forgiving at the limit.',
    topSpeed: 335, accel: 210, grip: 7.2, turnRate: 2.9,
    body: '#e4572e', accent: '#ffd23f', shape: 'wedge',
  },
  {
    id: 'mule',
    name: 'Mule GT',
    blurb: 'Heavy grip, planted rear. Slow to rotate, hard to spin.',
    topSpeed: 315, accel: 195, grip: 9.4, turnRate: 2.5,
    body: '#2e86ab', accent: '#f6f7eb', shape: 'boxy',
  },
  {
    id: 'wasp',
    name: 'Wasp R',
    blurb: 'Fastest in a straight line, nervous in the esses.',
    topSpeed: 362, accel: 228, grip: 5.8, turnRate: 3.3,
    body: '#7fb069', accent: '#1d3557', shape: 'sleek',
  },
];

export function makeCar(model, x, y, heading, isPlayer, name) {
  return {
    model, name, isPlayer,
    x, y, heading,
    vx: 0, vy: 0,
    steer: 0, throttle: 0, brake: 0, handbrake: false,
    sampleIndex: 0, lateral: 0, progress: 0, lap: 1,
    lapStart: 0, lastLap: null, bestLap: null, finished: false, finishTime: null,
    offRoad: false, drifting: false, speed: 0,
    skid: [], smoke: [], sparks: [],
    aiSeed: Math.random() * 1000,
  };
}

// Advance one car by dt seconds. input: { steer -1..1, throttle 0..1,
// brake 0..1, handbrake bool }. Returns events the caller may turn into
// sound or particles ({ scraped, offRoad }).
export function stepCar(car, track, input, dt) {
  const m = car.model;
  const fx = Math.cos(car.heading);
  const fy = Math.sin(car.heading);
  const rx = -fy;
  const ry = fx;

  let vForward = car.vx * fx + car.vy * fy;
  let vLateral = car.vx * rx + car.vy * ry;

  const near = nearestSample(track, car.x, car.y, car.sampleIndex);
  car.sampleIndex = near.index;
  car.lateral = near.lateral;
  car.offRoad = Math.abs(near.lateral) > ROAD_HALF_WIDTH;

  const surfaceDrag = car.offRoad ? 1.9 : 0.32;
  const engine = input.throttle * m.accel;
  const braking = input.brake * 340 * Math.sign(vForward || 1);
  vForward += (engine - braking) * dt;
  vForward -= vForward * surfaceDrag * dt * (car.offRoad ? 1 : 0.45);
  if (car.offRoad) vForward = clamp(vForward, -60, m.topSpeed * 0.45);
  else vForward = clamp(vForward, -80, m.topSpeed);
  if (Math.abs(vForward) < 2 && input.throttle === 0) vForward = 0;

  const grip = input.handbrake ? m.grip * 0.32 : m.grip;
  vLateral -= vLateral * Math.min(1, grip * dt);
  car.drifting = Math.abs(vLateral) > 55 && Math.abs(vForward) > 90;

  const speedFactor = clamp(Math.abs(vForward) / 120, 0, 1);
  const turn = input.steer * m.turnRate * speedFactor * Math.sign(vForward || 1);
  car.heading += turn * dt * (input.handbrake ? 1.35 : 1);

  const nfx = Math.cos(car.heading);
  const nfy = Math.sin(car.heading);
  const nrx = -nfy;
  const nry = nfx;
  car.vx = nfx * vForward + nrx * vLateral;
  car.vy = nfy * vForward + nry * vLateral;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);

  // Soft wall at the kerb edge far out: beyond 2.2 road widths, push back.
  const limit = ROAD_HALF_WIDTH * 2.3;
  let scraped = false;
  if (Math.abs(near.lateral) > limit) {
    const s = track.samples[near.index];
    const over = Math.abs(near.lateral) - limit;
    const dir = Math.sign(near.lateral);
    car.x -= s.nx * over * dir;
    car.y -= s.ny * over * dir;
    const vn = car.vx * s.nx + car.vy * s.ny;
    car.vx -= s.nx * vn * 1.4;
    car.vy -= s.ny * vn * 1.4;
    car.vx *= 0.72;
    car.vy *= 0.72;
    scraped = true;
  }
  return { scraped, offRoad: car.offRoad };
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// Speed in km/h for the HUD (world units are tuned so this reads like a
// club racer: top speed lands near 180-200 km/h).
export function speedKmh(car) {
  return Math.round(car.speed * 0.55);
}
