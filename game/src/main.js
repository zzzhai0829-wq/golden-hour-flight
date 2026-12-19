// Golden Hour Flight — game loop and screens. Three missions over one golden
// coastline: take off, thread the target rings, mind the stall and the
// crosswind, drop the gear, and land on runway 36 for a graded touchdown.

import { MISSIONS, WORLD } from './config.js';
import { newFlight, stepFlight, ringPassed, scoreMission } from './flight.js';
import { renderScene, drawHud, drawTitle, drawComplete, drawPause } from './render.js';
import { createInput } from './input.js';
import {
  initAudio, updateAudio, ringChime, touchdownThump, gearClunk, fanfare, toggleMute,
} from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const state = {
  screen: 'title',           // title | flying | paused | complete
  missionIndex: 0,
  mission: MISSIONS[0],
  flight: null,
  view: 'chase',             // chase | cockpit
  message: '', messageUntil: 0,
  time: 0,
  score: null,
  finishTimer: 0,
};

// Title backdrop: the little plane cruising the coast at dawn on autopilot.
function titleFlight() {
  const f = newFlight(MISSIONS[0]);
  Object.assign(f, {
    x: -1050, y: 260, z: -500, heading: 0.18, pitch: 0.03, roll: -0.16,
    speed: 52, throttle: 0.78, gear: false, gearAnim: 0, airborne: true, ringsHit: 0,
  });
  return f;
}
state.flight = titleFlight();

function startMission(index) {
  state.missionIndex = index;
  state.mission = MISSIONS[index];
  state.flight = newFlight(state.mission);
  state.view = 'chase';
  state.screen = 'flying';
  state.score = null;
  state.finishTimer = 0;
  say(state.mission.start.airborne
    ? `${state.mission.name} — you have the controls`
    : `${state.mission.name} — full throttle, rotate at 58 kt`, 3.4);
}

function say(text, seconds = 2.2) {
  state.message = text;
  state.messageUntil = state.time + seconds;
}

const input = createInput(canvas, (action) => {
  initAudio();
  const f = state.flight;
  if (action.startsWith('mission')) {
    const i = Number(action.slice(-1)) - 1;
    if (state.screen === 'title') state.missionIndex = i, state.mission = MISSIONS[i];
    else startMission(i);
    return;
  }
  switch (action) {
    case 'confirm':
      if (state.screen === 'title') startMission(state.missionIndex);
      else if (state.screen === 'complete') startMission(state.missionIndex);
      break;
    case 'pointer':
      if (state.screen === 'title') startMission(state.missionIndex);
      break;
    case 'gear':
      if (state.screen === 'flying' && f.airborne) {
        f.gear = !f.gear;
        gearClunk();
        say(f.gear ? 'Gear coming down ▼' : 'Gear up ▲ — mind the landing', 1.8);
      } else if (state.screen === 'flying') say('Gear stays down on the ground', 1.6);
      break;
    case 'camera':
      state.view = state.view === 'chase' ? 'cockpit' : 'chase';
      say(state.view === 'cockpit' ? 'Cockpit view' : 'Chase view', 1.2);
      break;
    case 'pause':
      if (state.screen === 'flying') state.screen = 'paused';
      else if (state.screen === 'paused') state.screen = 'flying';
      break;
    case 'mute': say(toggleMute() ? 'Sound off' : 'Sound on', 1.2); break;
    case 'restart':
      if (state.screen !== 'title') startMission(state.missionIndex);
      break;
    case 'menu':
      state.screen = 'title';
      state.mission = MISSIONS[state.missionIndex];
      state.flight = titleFlight();
      state.view = 'chase';
      break;
  }
});

function update(dt) {
  state.time += dt;
  const f = state.flight;
  if (state.screen === 'title') {
    // Gentle autopilot circuit behind the title cards.
    f.heading += Math.sin(state.time * 0.11) * dt * 0.05;
    f.roll = Math.sin(state.time * 0.11 + 0.6) * 0.22;
    f.x += Math.sin(f.heading) * f.speed * dt;
    f.z += Math.cos(f.heading) * f.speed * dt;
    f.y = 260 + Math.sin(state.time * 0.23) * 26;
    f.propAngle += dt * 42;
    if (Math.hypot(f.x, f.z) > 2600) f.heading += dt * 0.35;
    return;
  }
  if (state.screen !== 'flying') return;

  const controls = input.poll(dt);
  const prev = { x: f.x, y: f.y, z: f.z };
  const wasAirborne = f.airborne;
  stepFlight(f, state.mission, controls, dt, state.time);

  // Ring threading.
  const ring = state.mission.rings[f.ringsHit];
  if (ring && f.airborne && ringPassed(prev, f, ring)) {
    f.ringsHit += 1;
    ringChime(f.ringsHit);
    say(f.ringsHit === state.mission.rings.length
      ? 'All rings clear — bring her home to runway 36'
      : `Ring ${f.ringsHit} clear! ${state.mission.rings.length - f.ringsHit} to go`, 2.4);
  }

  if (wasAirborne && !f.airborne && f.touchdown && !f.crashed) {
    touchdownThump();
    say(f.ringsHit === state.mission.rings.length
      ? 'Touchdown! Roll out and brake (Space)'
      : 'Touchdown — rings still out there; power up and go again', 3);
  }

  // Finish: crashed, or stopped on the ground after a touchdown.
  if (f.crashed || (f.touchdown && !f.airborne && f.speed < 2.5 && f.elapsed > 5)) {
    state.finishTimer += dt;
    if (state.finishTimer > (f.crashed ? 0.9 : 0.4)) {
      state.score = scoreMission(f, state.mission);
      state.screen = 'complete';
      if (!f.crashed) fanfare();
    }
  } else state.finishTimer = 0;

  updateAudio(f.throttle, f.speed, f.stall > 0.35);
}

function draw() {
  renderScene(ctx, state);
  if (state.screen === 'title') drawTitle(ctx, MISSIONS, state.missionIndex, state.time);
  else {
    drawHud(ctx, state);
    if (state.screen === 'paused') drawPause(ctx);
    if (state.screen === 'complete') drawComplete(ctx, state, state.score);
  }
}

// --- Deterministic screenshot scenes (?shot=takeoff|rings|cockpit|landing) --
function setupShot(name) {
  const scenes = {
    takeoff() {
      startMission(0);
      Object.assign(state.flight, {
        x: 0, y: WORLD.fieldElevation + 1.6, z: -150, heading: 0.01,
        pitch: 0.07, roll: 0, speed: 29, throttle: 1, gear: true, gearAnim: 1,
        airborne: false, elapsed: 14, ringsHit: 0,
      });
      say('Rotate… gently does it', 99);
    },
    rings() {
      startMission(1);
      Object.assign(state.flight, {
        x: -1060, y: 196, z: 920, heading: 0.42, pitch: 0.01, roll: 0.42,
        speed: 53, throttle: 0.8, gear: false, gearAnim: 0, airborne: true,
        elapsed: 132, ringsHit: 5, vs: 1.8,
      });
      say('Ring 5 clear! 5 to go', 99);
    },
    cockpit() {
      startMission(2);
      state.view = 'cockpit';
      Object.assign(state.flight, {
        x: 7, y: 92, z: -745, heading: 0.005, pitch: -0.055, roll: 0.03,
        speed: 34, throttle: 0.36, gear: true, gearAnim: 1, airborne: true,
        elapsed: 124, ringsHit: 3, vs: -2.4,
      });
      say('Final approach — gear down, three greens', 99);
    },
    landing() {
      startMission(0);
      Object.assign(state.flight, {
        x: 1.2, y: WORLD.fieldElevation + 1.6, z: 90, heading: 0.01,
        pitch: 0, roll: 0, speed: 7, throttle: 0.08, gear: true, gearAnim: 1,
        airborne: false, elapsed: 201, ringsHit: 8,
        touchdown: {
          sink: 0.7, centreline: 1.2, speedKnots: 61,
          onRunway: true, headingError: 1.1, zone: 'touchdown zone',
        },
      });
      state.score = scoreMission(state.flight, state.mission);
      state.screen = 'complete';
      state.message = ''; state.messageUntil = 0;
    },
  };
  if (scenes[name]) {
    state.time = 12.34;
    scenes[name]();
    state.flight.propAngle = 0.7;
    state.flight.windKnots = state.mission.wind.knots;
    draw();
    window.__shotReady = true;
    return true;
  }
  return false;
}

if (!setupShot(shot)) {
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
