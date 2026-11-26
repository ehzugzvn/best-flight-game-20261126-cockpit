// flight-model.js — pure flight physics for Meridian Courier.
// No DOM, no rendering: given pilot input + environment it steps the plane
// one tick. Units: metres, seconds, m/s, radians. Heading 0 = east (+x),
// heading grows toward south (+z). Pitch + = nose up. Roll + = right wing down.

export const FLIGHT = {
  maxSpeed: 88, // m/s, Vne — past this the airframe takes damage
  stallSpeed: 30, // clean stall; flaps lower it
  stallFlaps: 23,
  liftOff: 32,
  cruiseFuelBurn: 0.11, // fuel points per second at full throttle
  tank: 100,
};

export function createPlane(spawn) {
  return {
    x: spawn.x, z: spawn.z, y: spawn.y,
    heading: spawn.heading, pitch: 0, roll: 0,
    speed: 0, throttle: 0,
    fuel: spawn.fuel ?? FLIGHT.tank,
    damage: 0,
    flaps: false, gear: true,
    onGround: true, airborne: false,
    crashed: false, landed: false,
    crashReason: '',
    landing: null, // filled on touchdown: { vspeed, centre, score }
    vspeed: 0, // vertical speed, m/s (+ up)
    gForce: 1,
    windX: 0, windZ: 0,
  };
}

// input: { pitch: -1..1 (pull = +), roll: -1..1 (right = +),
//          throttleUp, throttleDown, flaps, gear (edge-triggered booleans) }
// env: { terrainHeight(x, z), runwayAt(x, z) -> {id, centre, along} | null,
//        wind: { x, z }, dt }
export function stepPlane(p, input, env, dt) {
  if (p.crashed || p.landed) return p;

  // --- toggles (edge triggered by caller) ---
  if (input.flaps) p.flaps = !p.flaps;
  if (input.gear) p.gear = !p.gear;

  // --- throttle ---
  const tRate = 0.55;
  if (input.throttleUp) p.throttle = Math.min(1, p.throttle + tRate * dt);
  if (input.throttleDown) p.throttle = Math.max(0, p.throttle - tRate * dt);
  if (p.fuel <= 0) p.throttle = 0; // flame-out

  const stall = p.flaps ? FLIGHT.stallFlaps : FLIGHT.stallSpeed;
  const stalled = p.speed < stall && !p.onGround;

  // --- speed toward throttle target, with flap drag ---
  // Full-throttle cruise (~82 m/s) sits below Vne (88): overspeed only
  // happens in a dive, which is where the damage belongs.
  const target = p.throttle * (FLIGHT.maxSpeed - 14) + 8 - (p.flaps ? 9 : 0);
  const accel = p.onGround ? 0.55 : 0.28;
  p.speed += (target - p.speed) * Math.min(1, accel * dt);
  // energy exchange: diving gains speed, climbing bleeds it
  if (!p.onGround) p.speed += -Math.sin(p.pitch) * 9.81 * 0.45 * dt;
  if (p.speed < 0) p.speed = 0;

  // --- attitude ---
  const authority = p.onGround ? 0.35 : Math.min(1, p.speed / 45);
  p.pitch += input.pitch * 0.55 * authority * dt;
  p.pitch = clamp(p.pitch, -0.55, 0.6);
  p.roll += input.roll * 1.5 * authority * dt;
  p.roll = clamp(p.roll, -1.15, 1.15);
  // roll damps back toward level hands-off; pitch eases toward level slowly
  if (input.roll === 0) p.roll *= Math.max(0, 1 - 0.9 * dt);
  if (input.pitch === 0 && !p.onGround) p.pitch *= Math.max(0, 1 - 0.12 * dt);

  // --- turn: banked turn, coordinated ---
  const turnRate = (9.81 * Math.tan(p.roll)) / Math.max(24, p.speed);
  p.heading += turnRate * dt;

  // --- vertical speed ---
  let vy = p.speed * Math.sin(p.pitch);
  if (stalled) {
    vy -= 7.5; // wing drops: sink hard
    p.pitch -= 0.35 * dt; // nose drops
  }
  if (p.onGround) vy = 0;
  p.vspeed = vy;
  p.gForce = 1 + Math.abs(Math.sin(p.roll)) * 0.9;

  // --- position (wind drifts the ground track) ---
  const wx = env.wind ? env.wind.x : 0;
  const wz = env.wind ? env.wind.z : 0;
  p.x += (Math.cos(p.heading) * p.speed + wx) * dt;
  p.z += (Math.sin(p.heading) * p.speed + wz) * dt;
  p.y += vy * dt;

  // --- fuel: full throttle burns ~0.11 pts/s, so a full tank lasts ~15 min ---
  p.fuel = Math.max(0, p.fuel - p.throttle * FLIGHT.cruiseFuelBurn * dt);

  // --- discipline penalties ---
  if (p.speed > FLIGHT.maxSpeed) p.damage += 7 * dt; // overspeed shakes the airframe
  if (Math.abs(p.roll) > 1.05) p.damage += 0.8 * dt; // sustained hard bank
  if (p.damage >= 100) {
    p.damage = 100;
    return crash(p, 'airframe failure');
  }

  // --- liftoff ---
  if (p.onGround && p.speed > FLIGHT.liftOff && p.pitch > 0.06) {
    p.onGround = false;
    p.airborne = true;
    p.y = Math.max(p.y, env.terrainHeight(p.x, p.z) + 1.5);
  }

  // --- ground contact (surface = terrain, or the sea surface over water) ---
  const ground = surface(env, p.x, p.z);
  if (p.y <= ground) {
    p.y = ground;
    return touchdown(p, env, vy, stalled);
  }
  return p;
}

// ground level for flight: the terrain, or sea level where the ground is water
function surface(env, x, z) {
  if (env.surfaceHeight) return env.surfaceHeight(x, z);
  return env.terrainHeight(x, z);
}

function touchdown(p, env, vy, stalled) {
  const rw = env.runwayAt ? env.runwayAt(p.x, p.z) : null;
  const onRunway = !!rw;
  const vs = Math.abs(vy);
  const slow = p.speed < 46;
  const gentle = vs < 4.5;
  const aligned = !rw || Math.abs(rw.centre) < 13;

  if (p.onGround) return p; // already rolling; nothing to judge

  if (onRunway && p.gear && slow && gentle && aligned && !stalled) {
    p.landed = true;
    p.onGround = true;
    const centreScore = Math.max(0, 1 - Math.abs(rw.centre) / 13);
    const softScore = Math.max(0, 1 - vs / 4.5);
    const speedScore = Math.max(0, 1 - Math.max(0, p.speed - 30) / 16);
    p.landing = {
      runway: rw.id,
      vspeed: vy,
      centre: rw.centre,
      score: Math.round(100 * (0.45 * softScore + 0.35 * centreScore + 0.2 * speedScore)),
    };
    return p;
  }

  // anything else that touches down hard is a crash
  if (!onRunway && p.y <= surface(env, p.x, p.z)) {
    if (env.isWater && env.isWater(p.x, p.z)) return crash(p, 'ditched in the sea');
    return crash(p, 'crashed into terrain');
  }
  if (!p.gear) return crash(p, 'belly landing — gear was up');
  if (!slow) return crash(p, 'too fast to land');
  if (!gentle) return crash(p, 'landing impact too hard');
  if (!aligned) return crash(p, 'ran off the runway');
  return crash(p, 'crashed on landing');
}

function crash(p, reason) {
  p.crashed = true;
  p.crashReason = reason;
  p.damage = 100;
  p.speed = 0;
  return p;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
