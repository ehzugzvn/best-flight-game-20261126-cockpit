// terrain.js — deterministic island terrain + perspective projection + rendering.
// One style throughout: flat-shaded low-poly heightfield, painted sky, drifting
// cloud puffs. All noise is seeded so every run (and every screenshot) matches.

export const WORLD = {
  homeRunway: { id: 'MERIDIAN FIELD', x: 0, z: 0, heading: 0, len: 640, width: 26 },
  farRunway: { id: 'NORTH COVE', x: 4200, z: 900, heading: 0, len: 640, width: 26 },
  seaLevel: -2,
};

// --- deterministic value noise ---
function hash(ix, iz) {
  let h = (ix * 374761393 + iz * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}
function smooth(t) { return t * t * (3 - 2 * t); }
function noise2(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const a = hash(ix, iz), b = hash(ix + 1, iz);
  const c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  const u = smooth(fx), v = smooth(fz);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, z) {
  return noise2(x, z) * 0.55 + noise2(x * 2.1 + 7, z * 2.1 + 3) * 0.3
    + noise2(x * 4.3 + 13, z * 4.3 + 9) * 0.15;
}

// distance from a point to a runway strip (centre-line coords)
function runwayFrame(rw, x, z) {
  const dx = x - rw.x, dz = z - rw.z;
  const ch = Math.cos(rw.heading), sh = Math.sin(rw.heading);
  const along = dx * ch + dz * sh;
  const centre = -dx * sh + dz * ch;
  return { along, centre };
}

export function terrainHeight(x, z) {
  // rolling hills, a lake basin to the south-west, mountains far north,
  // and an island falloff: height sinks below sea level far from the centre
  let h = (fbm(x / 900, z / 900) - 0.5) * 90;
  h += (fbm(x / 260 + 40, z / 260 + 40) - 0.5) * 26;
  h += 14; // lift the island so most of it sits above the sea
  const rNorth = Math.max(0, -z - 1600) / 900; // mountains to the north
  h += rNorth * rNorth * 160;
  const lake = 1 - Math.min(1, Math.hypot(x + 1500, z - 1400) / 900);
  h -= lake * lake * 42; // lake dips below sea level
  const dist = Math.hypot(x, z);
  const fall = Math.max(0, (dist - 3800) / 1600);
  h -= fall * fall * 90; // island edge sinks into the sea
  // flatten a pad around each runway so strips sit on level ground
  for (const rw of [WORLD.homeRunway, WORLD.farRunway]) {
    const f = runwayFrame(rw, x, z);
    const d = Math.max(Math.abs(f.along) - rw.len / 2, Math.abs(f.centre) - rw.width / 2);
    const blend = Math.min(1, Math.max(0, d / 420));
    h *= blend;
  }
  return h;
}

export function isWater(x, z) {
  return terrainHeight(x, z) < WORLD.seaLevel;
}

export function runwayAt(x, z) {
  for (const rw of [WORLD.homeRunway, WORLD.farRunway]) {
    const f = runwayFrame(rw, x, z);
    if (Math.abs(f.along) <= rw.len / 2 + 30 && Math.abs(f.centre) <= rw.width / 2 + 4) {
      return { id: rw.id, centre: f.centre, along: f.along };
    }
  }
  return null;
}

// --- camera: cockpit position, looking along heading/pitch, rolled ---
export function makeCamera(plane) {
  const th = plane.heading, ph = plane.pitch, ro = plane.roll;
  const f = [Math.cos(th) * Math.cos(ph), Math.sin(ph), Math.sin(th) * Math.cos(ph)];
  let r = [-f[2], 0, f[0]]; // right = (-fz, 0, fx)
  const rl = Math.hypot(r[0], r[2]) || 1;
  r = [r[0] / rl, 0, r[2] / rl];
  let u = cross(r, f);
  // apply roll around forward axis
  const cr = Math.cos(ro), sr = Math.sin(ro);
  const r2 = [r[0] * cr + u[0] * sr, r[1] * cr + u[1] * sr, r[2] * cr + u[2] * sr];
  const u2 = [u[0] * cr - r[0] * sr, u[1] * cr - r[1] * sr, u[2] * cr - r[2] * sr];
  return { pos: [plane.x, plane.y + 2.2, plane.z], f, r: r2, u: u2 };
}
function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

// project a world point; returns null behind the camera
export function project(cam, px, py, pz, focal, cx, cy) {
  const dx = px - cam.pos[0], dy = py - cam.pos[1], dz = pz - cam.pos[2];
  const vx = dx * cam.r[0] + dy * cam.r[1] + dz * cam.r[2];
  const vy = dx * cam.u[0] + dy * cam.u[1] + dz * cam.u[2];
  const vz = dx * cam.f[0] + dy * cam.f[1] + dz * cam.f[2];
  if (vz < 2) return null;
  return { x: cx + (vx / vz) * focal, y: cy - (vy / vz) * focal, d: vz, vx, vy };
}

// --- clouds: fixed puffs, deterministic ---
const CLOUDS = [];
for (let i = 0; i < 16; i++) {
  const a = hash(i, 77) * Math.PI * 2, r = 700 + hash(i, 78) * 4200;
  CLOUDS.push({
    x: Math.cos(a) * r, z: Math.sin(a) * r,
    y: 300 + hash(i, 79) * 220, s: 55 + hash(i, 80) * 95,
  });
}

function heightColor(h, slope, dist) {
  let c;
  if (h < WORLD.seaLevel) c = [36, 110, 150]; // sea
  else if (h < 4) c = [198, 178, 110]; // beach
  else if (h < 34) c = [104, 160, 78]; // meadow
  else if (h < 70) c = [58, 122, 66]; // forest
  else if (h < 110) c = [112, 104, 92]; // rock
  else c = [235, 238, 242]; // snow
  const shade = 1 - Math.min(0.35, slope * 0.5);
  const fog = Math.min(0.75, dist / 5200);
  const sky = [168, 205, 232];
  return c.map((v, i) => Math.round((v * shade) * (1 - fog) + sky[i] * fog));
}

export function renderScene(ctx, w, h, cam, plane, rings, nextRing, time) {
  const focal = 720, cx = w / 2, cy = h * 0.46;
  // sky
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#7fb6e4');
  sky.addColorStop(0.55, '#a8cde8');
  sky.addColorStop(0.72, '#d8e6ee');
  sky.addColorStop(1, '#c9d6cf');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  // sun
  const sun = project(cam, cam.pos[0] + 8000, cam.pos[1] + 2600, cam.pos[2] - 4000, focal, cx, cy);
  if (sun) {
    ctx.fillStyle = 'rgba(255, 244, 200, 0.95)';
    ctx.beginPath(); ctx.arc(sun.x, sun.y, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255, 244, 200, 0.25)';
    ctx.beginPath(); ctx.arc(sun.x, sun.y, 52, 0, Math.PI * 2); ctx.fill();
  }

  // terrain grid, painter order: far rows first
  const step = 170;
  const rows = 30, cols = 30;
  const fwd = cam.f;
  const right = cam.r;
  const grid = [];
  for (let ri = 0; ri <= rows; ri++) {
    const ahead = 120 + ri * step;
    const row = [];
    for (let ci = 0; ci <= cols; ci++) {
      const side = (ci - cols / 2) * step;
      const px = cam.pos[0] + fwd[0] * ahead + right[0] * side;
      const pz = cam.pos[2] + fwd[2] * ahead + right[2] * side;
      const py = terrainHeight(px, pz);
      row.push({ px, py, pz, s: project(cam, px, py, pz, focal, cx, cy), h: py });
    }
    grid.push(row);
  }
  for (let ri = rows - 1; ri >= 0; ri--) {
    for (let ci = 0; ci < cols; ci++) {
      const a = grid[ri][ci], b = grid[ri][ci + 1];
      const c = grid[ri + 1][ci + 1], d = grid[ri + 1][ci];
      if (!a.s || !b.s || !c.s || !d.s) continue;
      const slope = Math.abs((grid[ri + 1][ci].h - a.h) / step);
      const col = heightColor((a.h + b.h + c.h + d.h) / 4, slope, a.s.d);
      ctx.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`;
      ctx.strokeStyle = ctx.fillStyle; // same-colour stroke closes hairline seams
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(a.s.x, a.s.y); ctx.lineTo(b.s.x, b.s.y);
      ctx.lineTo(c.s.x, c.s.y); ctx.lineTo(d.s.x, d.s.y);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }

  // runways
  for (const rw of [WORLD.homeRunway, WORLD.farRunway]) {
    drawRunway(ctx, cam, rw, focal, cx, cy);
  }

  // target rings (next ring gets a beacon column)
  rings.forEach((ring, i) => {
    const passed = ring.passed;
    const isNext = ring === nextRing;
    drawRing(ctx, cam, ring, isNext, passed, focal, cx, cy, time);
  });

  // clouds (billboard puffs)
  for (const cl of CLOUDS) {
    const p = project(cam, cl.x, cl.y, cl.z, focal, cx, cy);
    if (!p || p.d > 6000) continue;
    const s = (cl.s / p.d) * focal;
    const alpha = Math.max(0, 0.85 - p.d / 7000);
    ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(2)})`;
    for (let k = 0; k < 4; k++) {
      const ox = (hash(k, 5) - 0.5) * s * 1.1, oy = (hash(k, 6) - 0.5) * s * 0.35;
      ctx.beginPath();
      ctx.ellipse(p.x + ox, p.y + oy, s * 0.42, s * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawRunway(ctx, cam, rw, focal, cx, cy) {
  const ch = Math.cos(rw.heading), sh = Math.sin(rw.heading);
  const hw = rw.width / 2, hl = rw.len / 2;
  const corners = [
    [rw.x - ch * hl - -sh * hw, rw.z - sh * hl - ch * hw],
    [rw.x + ch * hl - -sh * hw, rw.z + sh * hl - ch * hw],
    [rw.x + ch * hl + -sh * hw, rw.z + sh * hl + ch * hw],
    [rw.x - ch * hl + -sh * hw, rw.z - sh * hl + ch * hw],
  ];
  const pts = corners.map(([x, z]) => project(cam, x, 1.2, z, focal, cx, cy));
  if (pts.some((p) => !p)) return;
  ctx.fillStyle = '#3d4148';
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath(); ctx.fill();
  // centreline dashes
  ctx.strokeStyle = '#f2f2e8'; ctx.lineWidth = Math.max(1, 900 / pts[0].d);
  ctx.setLineDash([14, 18]);
  ctx.beginPath();
  const a = project(cam, rw.x - ch * (hl - 20), 1.4, rw.z - sh * (hl - 20), focal, cx, cy);
  const b = project(cam, rw.x + ch * (hl - 20), 1.4, rw.z + sh * (hl - 20), focal, cx, cy);
  if (a && b) { ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); }
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawRing(ctx, cam, ring, isNext, passed, focal, cx, cy, time) {
  const p = project(cam, ring.x, ring.y, ring.z, focal, cx, cy);
  if (!p) return;
  const r = (ring.r / p.d) * focal;
  if (r < 2 || r > 2000) return;
  if (isNext) {
    // beacon column of light
    const base = project(cam, ring.x, terrainHeight(ring.x, ring.z), ring.z, focal, cx, cy);
    if (base) {
      const pulse = 0.25 + 0.15 * Math.sin(time * 4);
      ctx.strokeStyle = `rgba(255, 190, 60, ${pulse.toFixed(2)})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(p.x, p.y); ctx.stroke();
    }
  }
  ctx.lineWidth = Math.max(2, r * 0.07);
  ctx.strokeStyle = passed ? 'rgba(90, 200, 110, 0.9)' : isNext ? '#ffb43c' : 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = passed ? 'rgba(90,200,110,0.85)' : isNext ? '#ffb43c' : 'rgba(255,255,255,0.8)';
  ctx.font = `bold ${Math.max(11, Math.min(28, r * 0.35))}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(String(ring.n), p.x, p.y + r + 22);
}
