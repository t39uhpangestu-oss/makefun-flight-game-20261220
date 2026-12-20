// Flight model and sortie rules: throttle, turn, stall, fuel, damage, rings, landing.
import { MISSIONS, PLANE, SCORE, WORLD } from './config.js';
import { isOnRunway, terrainHeight } from './world.js';

export function newFlight() {
  return {
    phase: 'title', // title | flying | landed | crashed | complete
    missionIndex: 0,
    x: -330, y: WORLD.runway.elevation + 2.2, z: 0,
    heading: Math.PI / 2, // east, down runway 09
    pitch: 0, roll: 0,
    speedKt: 0, throttle: 0, verticalMs: 0,
    fuel: PLANE.fuelCapacity, hull: PLANE.hullMax,
    airborne: false, gearDown: true, brake: false,
    ringIndex: 0, ringsHit: 0, score: 0, sortieTime: 0, totalTime: 0,
    message: '', messageTimer: 0, stallWarning: false, lowFuel: false,
    lastLandingRate: 0, shake: 0, propAngle: 0,
  };
}

export function startSortie(state, missionIndex) {
  const keepScore = state.score, keepTime = state.totalTime;
  Object.assign(state, newFlight());
  state.score = keepScore; state.totalTime = keepTime;
  state.missionIndex = missionIndex;
  state.phase = 'flying';
  state.message = MISSIONS[missionIndex].brief;
  state.messageTimer = 6;
}

const clampFlight = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export function headingDeg(state) {
  return ((state.heading * 180 / Math.PI) % 360 + 360) % 360;
}
export function altitudeFt(state) { return Math.max(0, state.y * 3.28084); }
export function groundHeight(state) { return Math.max(0, terrainHeight(state.x, state.z)); }
export function radioAltFt(state) { return Math.max(0, (state.y - groundHeight(state)) * 3.28084); }

export function currentRing(state) {
  const mission = MISSIONS[state.missionIndex];
  return state.ringIndex < mission.rings.length ? mission.rings[state.ringIndex] : null;
}

export function ringBearingDeg(state) {
  const ring = currentRing(state);
  const tx = ring ? ring.x : WORLD.runway.x;
  const tz = ring ? ring.z : WORLD.runway.z;
  const bearing = Math.atan2(tx - state.x, tz - state.z) * 180 / Math.PI;
  return ((bearing % 360) + 360) % 360;
}

/** Advance the simulation. input: {pitch, roll, throttleDelta, brake} each -1..1. */
export function updateFlight(state, input, dt, events) {
  if (state.phase !== 'flying') return;
  state.sortieTime += dt; state.totalTime += dt;
  state.messageTimer = Math.max(0, state.messageTimer - dt);
  state.shake = Math.max(0, state.shake - dt * 2.2);
  state.propAngle += dt * (4 + state.throttle * 55);

  // Throttle and engine: no fuel, no thrust — glide home or ditch.
  state.throttle = clampFlight(state.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  const engineOn = state.fuel > 0;
  if (engineOn) state.fuel = Math.max(0, state.fuel - PLANE.fuelBurnPerSec * (0.25 + state.throttle) * dt);
  state.lowFuel = state.fuel < 22;

  // Airspeed: thrust vs drag, gravity trades speed for height.
  const thrust = engineOn ? state.throttle * 26 : 0;
  const drag = 0.0016 * state.speedKt * state.speedKt + (state.brake ? 7 : 0) + (state.airborne ? 0 : 2.2);
  state.speedKt = clampFlight(state.speedKt + (thrust - drag - Math.sin(state.pitch) * 21) * dt, 0, PLANE.maxSpeedKt + 30);
  if (!state.airborne && state.brake) state.speedKt = Math.max(0, state.speedKt - 16 * dt);

  // Controls bite harder with airflow; a stalled wing drops the nose.
  const authority = clampFlight(state.speedKt / 95, 0.15, 1.25);
  state.stallWarning = state.airborne && state.speedKt < PLANE.stallKt + 6;
  const targetRoll = input.roll * 1.05;
  state.roll += (targetRoll - state.roll) * Math.min(1, dt * 3.4);
  if (state.airborne) {
    state.heading = wrapAngle(state.heading + Math.sin(state.roll) * 0.62 * authority * dt);
    const pitchRate = input.pitch * 0.55 * authority - (state.stallWarning ? 0.5 : 0);
    state.pitch = clampFlight(state.pitch + pitchRate * dt, -0.62, 0.55);
    if (Math.abs(input.pitch) < 0.05) state.pitch += (0.02 - state.pitch) * dt * 0.7; // trim to level
  } else {
    state.pitch += (0 - state.pitch) * dt * 4;
    state.roll += (0 - state.roll) * dt * 4;
    state.heading = wrapAngle(state.heading + input.roll * clampFlight(state.speedKt / 60, 0, 1) * 0.35 * dt);
  }

  // Velocity from heading, pitch and speed; sink grows when slow or banked hard.
  const speedMs = state.speedKt * 0.514444;
  const sink = state.airborne ? Math.max(0, (PLANE.stallKt + 14 - state.speedKt)) * 0.16 + Math.abs(Math.sin(state.roll)) * 1.6 : 0;
  state.verticalMs = Math.sin(state.pitch) * speedMs - sink;
  state.x += Math.sin(state.heading) * Math.cos(state.pitch) * speedMs * dt;
  state.z += Math.cos(state.heading) * Math.cos(state.pitch) * speedMs * dt;
  state.y += state.verticalMs * dt;
  state.y = Math.min(state.y, WORLD.ceilingFt / 3.28084);

  const ground = groundHeight(state);
  const gearHeight = 2.2;

  // Takeoff: rotate once the wing is flying.
  if (!state.airborne && state.speedKt > PLANE.rotateKt && input.pitch > 0.25) {
    state.airborne = true;
    state.y = ground + gearHeight + 0.5;
    events.push('takeoff');
    state.message = 'Airborne! Climb out and follow the ring marker.';
    state.messageTimer = 4;
  }

  // Ground contact: landing, rolling, scraping or crashing.
  if (state.y <= ground + gearHeight) {
    const onStrip = isOnRunway(state.x, state.z);
    const aligned = Math.abs(wrapAngle(state.heading - Math.PI / 2)) < 0.35 ||
                    Math.abs(wrapAngle(state.heading + Math.PI / 2)) < 0.35;
    if (state.airborne) {
      state.lastLandingRate = state.verticalMs;
      const hard = state.verticalMs < -5.2 || Math.abs(state.roll) > 0.5;
      const fatal = state.verticalMs < -9 || state.speedKt > 150 || (!onStrip && terrainHeight(state.x, state.z) < 1);
      if (fatal) return crash(state, events, terrainHeight(state.x, state.z) < 1 ? 'You ditched in the sea.' : 'The airframe broke up on impact.');
      if (hard) {
        state.hull -= 26; state.shake = 1;
        events.push('hard-landing');
        state.message = 'Hard landing! The hull took damage.';
        state.messageTimer = 4;
        if (state.hull <= 0) return crash(state, events, 'The damaged hull gave up on touchdown.');
      }
      state.airborne = false;
      state.y = ground + gearHeight;
      state.pitch = 0;
      if (onStrip && aligned && state.speedKt < 105) {
        events.push('touchdown');
        if (!currentRing(state)) return finishSortie(state, events);
        state.message = 'Touchdown! Roll out, refuel happens at a full stop.';
        state.messageTimer = 4;
      } else if (!onStrip) {
        state.hull -= 12; state.shake = 0.7;
        events.push('offstrip');
        state.message = 'Off-strip landing — rough ground is chewing the gear.';
        state.messageTimer = 4;
        if (state.hull <= 0) return crash(state, events, 'The gear collapsed in the rough.');
      }
    } else {
      state.y = ground + gearHeight;
      state.verticalMs = 0;
      // Full stop on the strip: refuel and repair, the sortie decision point.
      if (onStrip && state.speedKt < 2 && (state.fuel < 99 || state.hull < 99)) {
        state.fuel = PLANE.fuelCapacity; state.hull = PLANE.hullMax;
        events.push('refuel');
        state.message = 'Refuelled and patched up. Throttle up when ready.';
        state.messageTimer = 4;
      }
      if (!onStrip && state.speedKt > 55) {
        state.hull -= dt * 9; state.shake = Math.max(state.shake, 0.4);
        if (state.hull <= 0) return crash(state, events, 'Rough ground tore the gear off.');
      }
    }
  }

  // Ring capture: pass through the hoop volume near its centre plane.
  const ring = currentRing(state);
  if (ring && state.airborne) {
    const dx = state.x - ring.x, dy = state.y - ring.y, dz = state.z - ring.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist < ring.r) {
      const centered = dist < ring.r * 0.38;
      state.score += SCORE.ring + (centered ? SCORE.ringCenterBonus : 0);
      state.ringsHit++; state.ringIndex++;
      events.push(centered ? 'ring-center' : 'ring');
      const next = currentRing(state);
      state.message = next
        ? `${centered ? 'Dead centre! ' : 'Ring clear! '}${state.ringIndex} of ${MISSIONS[state.missionIndex].rings.length} — next ring on the marker.`
        : 'All rings clear! Bring her home to runway 09 and land.';
      state.messageTimer = 4.5;
    }
  }
}

function finishSortie(state, events) {
  const greaser = state.lastLandingRate > -2.2;
  state.score += SCORE.landing + (greaser ? SCORE.greaserBonus : 0) + Math.round(state.fuel * SCORE.fuelLeftPerPoint);
  events.push('sortie-complete');
  if (state.missionIndex >= MISSIONS.length - 1) {
    state.phase = 'complete';
    state.message = 'Tour complete. The archipelago is yours, pilot.';
  } else {
    state.phase = 'landed';
    state.message = `${greaser ? 'Greaser! ' : 'Landed. '}Sortie complete — press Enter for the next one.`;
  }
  state.messageTimer = 99;
}

function crash(state, events, why) {
  state.phase = 'crashed';
  state.hull = 0; state.shake = 1.4; state.throttle = 0;
  state.message = why + ' Press R to fly the sortie again.';
  state.messageTimer = 99;
  events.push('crash');
}
