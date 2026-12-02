// ai-driver.js — rival drivers. Each AI aims at a point a few samples ahead
// on the centreline with a personal lateral offset, brakes for curvature,
// and rubber-bands gently so the pack stays close for a whole race without
// ever teleporting. Skill varies per driver so the field strings out.

import { ROAD_HALF_WIDTH, curvatureAhead } from './track-data.js';
import { clamp } from './car-physics.js';

export const RIVAL_NAMES = ['Vex', 'Marla', 'Odo', 'Pip', 'Sable'];

export function makeDriverSkill(index) {
  // Deterministic spread: index 0 is the sharpest rival.
  const table = [0.97, 0.94, 0.92, 0.90, 0.88];
  return table[index % table.length];
}

// Compute this frame's input for an AI car. playerProgress lets the field
// bunch up: rivals far behind gain a little pace, leaders ease off a touch.
export function aiInput(car, track, skill, playerProgress, time) {
  const samples = track.samples;
  const lookAhead = 7 + Math.floor(car.speed / 45);
  const target = samples[(car.sampleIndex + lookAhead) % track.count];
  const wobble = Math.sin(time * 0.35 + car.aiSeed) * 10;
  const laneOffset = clamp((car.aiSeed % 1 - 0.5) * ROAD_HALF_WIDTH * 0.9 + wobble, -38, 38);
  const tx = target.x + target.nx * laneOffset;
  const ty = target.y + target.ny * laneOffset;

  const desired = Math.atan2(ty - car.y, tx - car.x);
  let diff = desired - car.heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = clamp(diff * 2.1, -1, 1);

  const bend = curvatureAhead(track, car.sampleIndex, 12);
  const bendSpeed = clamp(360 - bend * 420, 130, 360);
  const rubberBand = clamp(1 + (playerProgress - car.progress) / 9000, 0.94, 1.07);
  const targetSpeed = bendSpeed * skill * rubberBand;

  const throttle = car.speed < targetSpeed ? 1 : 0;
  const brake = car.speed > targetSpeed + 28 ? 0.85 : 0;
  const handbrake = Math.abs(diff) > 0.85 && car.speed > 210;
  return { steer, throttle, brake, handbrake };
}
