// missions.js — mission definitions, ring checks and scoring.
// Three sorties, three different decisions: a circuit, a cross-country hop
// with rings, and a gusty storm run with less fuel.

import { WORLD, terrainHeight } from './terrain.js';

export const MISSIONS = [
  {
    id: 'solo',
    name: 'First Solo',
    brief: 'Take off from Meridian Field, fly one circuit and land back home. Keep it smooth.',
    wind: { x: 1.5, z: 0.5 },
    fuel: 100,
    gust: 0,
    rings: [],
    start: { x: -260, z: 0, y: 0, heading: 0 },
    landRunway: 'MERIDIAN FIELD',
  },
  {
    id: 'hop',
    name: 'Island Hop',
    brief: 'Fly the ring line east to North Cove and land there. Rings pay 150 pts each.',
    wind: { x: 3, z: 1 },
    fuel: 100,
    gust: 0.6,
    rings: [
      { n: 1, x: 800, y: 260, z: 250, r: 55 },
      { n: 2, x: 1700, y: 320, z: 500, r: 55 },
      { n: 3, x: 2600, y: 300, z: 650, r: 55 },
      { n: 4, x: 3400, y: 260, z: 800, r: 55 },
      { n: 5, x: 4000, y: 220, z: 880, r: 55 },
    ],
    start: { x: -260, z: 0, y: 0, heading: 0 },
    landRunway: 'NORTH COVE',
  },
  {
    id: 'storm',
    name: 'Storm Courier',
    brief: 'A front is coming in. Gusts, low cloud, half a tank. Deliver through the rings and get down at North Cove.',
    wind: { x: 6, z: -3 },
    fuel: 55,
    gust: 2.6,
    rings: [
      { n: 1, x: 900, y: 240, z: 300, r: 60 },
      { n: 2, x: 2100, y: 280, z: 550, r: 60 },
      { n: 3, x: 3200, y: 240, z: 750, r: 60 },
      { n: 4, x: 4050, y: 200, z: 880, r: 60 },
    ],
    start: { x: -260, z: 0, y: 0, heading: 0 },
    landRunway: 'NORTH COVE',
  },
];

export function createMissionState(def) {
  return {
    def,
    name: def.name,
    elapsed: 0,
    score: 0,
    ringsPassed: 0,
    ringsTotal: def.rings.length,
    rings: def.rings.map((r) => ({ ...r, passed: false })),
    stage: 'ON THE RUNWAY',
    objective: def.rings.length ? 'Take off, then fly ring 1' : 'Take off and fly the circuit',
    done: false,
    result: null, // { kind: 'landed'|'crashed', text, score }
  };
}

export function nextRing(state) {
  return state.rings.find((r) => !r.passed) || null;
}

// Called every tick while flying. Returns event strings for the HUD/audio.
export function updateMission(state, plane, dt, time) {
  const events = [];
  if (state.done) return events;
  state.elapsed += dt;

  // gusts: slowly varying wind added on top of the base wind
  const gust = state.def.gust;
  if (gust > 0) {
    plane.windX = state.def.wind.x + Math.sin(time * 0.7) * gust + Math.sin(time * 1.9) * gust * 0.5;
    plane.windZ = state.def.wind.z + Math.cos(time * 0.55) * gust + Math.sin(time * 1.3) * gust * 0.5;
  } else {
    plane.windX = state.def.wind.x;
    plane.windZ = state.def.wind.z;
  }

  if (!plane.airborne && !plane.onGround) { /* taxiing after landing roll */ }

  // stage tracking
  if (plane.airborne && state.stage === 'ON THE RUNWAY') {
    state.stage = 'AIRBORNE';
    state.objective = state.rings.length ? 'Fly ring 1' : 'Climb to 250 m, then turn downwind';
    events.push('takeoff');
  }

  // rings
  const ring = nextRing(state);
  if (ring && plane.airborne) {
    const d = Math.hypot(plane.x - ring.x, plane.y - ring.y, plane.z - ring.z);
    if (d < ring.r) {
      ring.passed = true;
      state.ringsPassed += 1;
      state.score += 150;
      events.push('ring');
      const nxt = nextRing(state);
      if (nxt) {
        state.objective = `Fly ring ${nxt.n}`;
        state.stage = `RING ${state.ringsPassed}/${state.ringsTotal}`;
      } else {
        state.objective = `Land at ${state.def.landRunway}`;
        state.stage = 'FINAL — LAND';
      }
    }
  }

  // circuit mission: reaching height then landing home
  if (state.def.id === 'solo' && plane.airborne && plane.y > 250 && state.stage === 'AIRBORNE') {
    state.stage = 'CIRCUIT';
    state.objective = 'Turn downwind and land at Meridian Field';
  }

  // landing / crash resolution
  if (plane.landed && !state.done) {
    state.done = true;
    const landing = plane.landing;
    const onTarget = landing && landing.runway === state.def.landRunway;
    const landingBonus = landing ? landing.score * 3 : 0;
    const fuelBonus = Math.round(plane.fuel * 2);
    const damageCost = Math.round(plane.damage * 3);
    const timeBonus = Math.max(0, Math.round(600 - state.elapsed * 2));
    state.score += landingBonus + fuelBonus + timeBonus - damageCost;
    state.result = {
      kind: 'landed',
      text: onTarget
        ? `Landed at ${landing.runway} — landing ${landing.score}/100`
        : `Landed at ${landing.runway} — wrong field!`,
      score: Math.max(0, state.score),
    };
    events.push('landed');
  }
  if (plane.crashed && !state.done) {
    state.done = true;
    state.score = Math.max(0, state.score - 100);
    state.result = {
      kind: 'crashed',
      text: plane.crashReason || 'crashed',
      score: Math.max(0, state.score),
    };
    events.push('crashed');
  }
  return events;
}

export function spawnFor(def) {
  const s = def.start;
  return { x: s.x, z: s.z, y: terrainHeight(s.x, s.z), heading: s.heading, fuel: def.fuel };
}

export { WORLD };
