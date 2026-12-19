// Flight model: throttle, pitch, roll, coordinated turns, stall buffet,
// ground roll, crosswind drift and a scored touchdown. Forgiving arcade
// physics with real instruments — every number on the HUD comes from here.

import { WORLD, GRADE_BANDS } from './config.js';
import { terrainHeight, onRunway, isWater } from './world.js';
import { clamp, wrapAngle } from './random.js';

export function newFlight(mission) {
  const s = mission.start;
  return {
    x: s.x, y: s.y, z: s.z,
    heading: s.heading, pitch: 0, roll: 0,
    speed: s.speed, throttle: s.throttle,
    gear: s.gear, gearAnim: s.gear ? 1 : 0,
    airborne: s.airborne, vs: 0, stall: 0, buffet: 0,
    propAngle: 0, elapsed: 0, ringsHit: 0, stallTime: 0,
    touchdown: null, crashed: null, finished: false,
  };
}

// controls: { pitch: -1..1 (up positive), roll: -1..1, throttleDelta, brake }
export function stepFlight(f, mission, controls, dt, time) {
  f.elapsed += dt;
  f.propAngle += dt * (4 + f.throttle * 46);
  f.gearAnim = clamp(f.gearAnim + (f.gear ? dt : -dt) * 0.55, 0, 1);

  // Wind: steady component plus a slow gust breathing.
  const windFrom = (mission.wind.from * Math.PI) / 180;
  const gust = 1 + (mission.wind.gust / Math.max(1, mission.wind.knots)) *
    0.5 * Math.sin(time * 0.7 + Math.sin(time * 0.23) * 2);
  const windMs = mission.wind.knots * 0.514 * gust;
  const windX = -Math.sin(windFrom) * windMs;
  const windZ = -Math.cos(windFrom) * windMs;
  f.windKnots = mission.wind.knots * gust;

  f.throttle = clamp(f.throttle + controls.throttleDelta * dt, 0, 1);

  if (!f.airborne) {
    // Ground roll: throttle accelerates, brake and drag slow, rudder steers.
    const accel = f.throttle * 7.5 - f.speed * 0.045 - (controls.brake ? 6 : 0);
    f.speed = Math.max(0, f.speed + accel * dt);
    f.heading = wrapAngle(f.heading + controls.roll * dt * clamp(f.speed / 26, 0, 1) * 0.5);
    f.roll += (controls.roll * 0.05 - f.roll) * Math.min(1, dt * 4);
    f.pitch += ((controls.pitch > 0 && f.speed > WORLD.rotateSpeed ? 0.16 : 0) - f.pitch) * Math.min(1, dt * 3);
    f.x += Math.sin(f.heading) * f.speed * dt;
    f.z += Math.cos(f.heading) * f.speed * dt;
    f.y = groundAt(f) + 1.6;
    f.vs = 0;
    if (f.speed > WORLD.rotateSpeed && controls.pitch > 0.25) {
      f.airborne = true;
      f.pitch = 0.18;
    }
    return;
  }

  // Airborne: pitch and roll chase the controls, bank makes the turn.
  const authority = clamp(f.speed / 34, 0.35, 1.15);
  f.pitch = clamp(f.pitch + controls.pitch * dt * 0.85 * authority, -0.62, 0.55);
  if (Math.abs(controls.pitch) < 0.05) f.pitch += (0.02 - f.pitch) * dt * 0.35;
  const targetRoll = controls.roll * 1.05;
  f.roll += (targetRoll - f.roll) * Math.min(1, dt * 3.2);
  f.heading = wrapAngle(f.heading + Math.tan(f.roll) * 9.81 / Math.max(18, f.speed) * dt);

  // Energy: thrust against drag, gravity along the flight path.
  const drag = 0.00042 * f.speed * f.speed + (f.gearAnim > 0.5 ? 0.55 : 0);
  const thrust = f.throttle * 6.4;
  f.speed = clamp(f.speed + (thrust - drag - Math.sin(f.pitch) * 9.81) * dt, 6, WORLD.maxSpeed + 26);

  // Stall: too slow with the nose up — buffet, nose drops, lift fades.
  const stalling = f.speed < WORLD.stallSpeed + Math.max(0, f.pitch) * 14;
  f.stall = clamp(f.stall + (stalling ? dt * 2.4 : -dt * 3), 0, 1);
  if (f.stall > 0.25) {
    f.stallTime += dt;
    f.pitch -= dt * 0.55 * f.stall;
    f.buffet = f.stall;
  } else f.buffet = Math.max(0, f.buffet - dt * 2);

  const climb = Math.sin(f.pitch) * f.speed - f.stall * 7;
  f.vs = climb;
  f.x += (Math.sin(f.heading) * Math.cos(f.pitch) * f.speed + windX) * dt;
  f.z += (Math.cos(f.heading) * Math.cos(f.pitch) * f.speed + windZ) * dt;
  f.y += climb * dt;
  if (f.y > WORLD.ceiling) { f.y = WORLD.ceiling; f.pitch = Math.min(f.pitch, 0); }

  // Touchdown / terrain contact.
  const ground = groundAt(f);
  if (f.y <= ground + 1.6) {
    f.y = ground + 1.6;
    land(f, ground);
  }
}

function groundAt(f) {
  if (onRunway(f.x, f.z)) return WORLD.fieldElevation;
  return Math.max(0, terrainHeight(f.x, f.z));
}

function land(f, ground) {
  const sink = -f.vs;
  const onStrip = onRunway(f.x, f.z);
  if (!f.gear && f.gearAnim < 0.9) {
    f.crashed = 'Gear up! The belly scrapes the strip in a shower of sparks.';
    f.finished = true; f.airborne = false; f.speed = 0;
    return;
  }
  if (isWater(f.x, f.z)) {
    f.crashed = 'A very wet arrival. The harbour launch fishes you out.';
    f.finished = true; f.airborne = false; f.speed = 0;
    return;
  }
  if (sink > 6.5 || Math.abs(f.roll) > 0.5) {
    f.crashed = sink > 6.5
      ? `Arrived at ${sink.toFixed(1)} m/s. The gear folds — walk away, try again.`
      : 'A wingtip digs in and the little plane ground-loops.';
    f.finished = true; f.airborne = false; f.speed = 0;
    return;
  }
  f.airborne = false;
  f.pitch = 0; f.roll = 0;
  if (!f.touchdown) {
    f.touchdown = {
      sink: Math.max(0, sink),
      centreline: Math.abs(f.x),
      speedKnots: f.speed * 1.944,
      onRunway: onStrip,
      headingError: Math.abs(wrapAngle(f.heading)) * 57.3,
      zone: Math.abs(f.z) < 220 ? 'touchdown zone' : Math.abs(f.z) <= WORLD.runwayHalfLength ? 'long' : 'off the end',
    };
  }
}

// Ring pass test: the aircraft crosses the ring's disc this step.
export function ringPassed(prev, f, ring) {
  const [rx, ry, rz] = ring;
  const d0 = Math.hypot(prev.x - rx, prev.y - ry, prev.z - rz);
  const d1 = Math.hypot(f.x - rx, f.y - ry, f.z - rz);
  return d1 < 30 && d1 <= d0 + 0.001 && d0 < 90;
}

export function scoreMission(f, mission) {
  const rings = f.ringsHit;
  const ringPoints = rings * 100;
  let landing = 0, grade = '—';
  if (f.touchdown) {
    const t = f.touchdown;
    let s = 100;
    s -= clamp((t.sink - 0.6) * 13, 0, 55);
    s -= clamp(t.centreline * 1.5, 0, 30);
    s -= clamp(Math.abs(t.speedKnots - 62) * 0.55, 0, 22);
    s -= clamp(t.headingError * 1.1, 0, 20);
    if (!t.onRunway) s -= 34;
    if (t.zone === 'long') s -= 8;
    if (t.zone === 'off the end') s -= 18;
    landing = Math.round(clamp(s, 0, 100)) * 4;
    grade = GRADE_BANDS.find((b) => clamp(s, 0, 100) >= b.min).grade;
  }
  const timeBonus = Math.max(0, Math.round((mission.par - f.elapsed) * 1.5));
  const stallPenalty = Math.round(f.stallTime * 12);
  return {
    rings, ringTotal: mission.rings.length, ringPoints,
    landing, grade, timeBonus, stallPenalty,
    total: ringPoints + landing + timeBonus - stallPenalty,
    time: f.elapsed,
  };
}

export const knots = (ms) => ms * 1.944;
export const feet = (m) => m * 3.281;
export const headingDeg = (rad) => ((rad * 57.2958) % 360 + 360) % 360;
