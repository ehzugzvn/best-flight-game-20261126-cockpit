// main.js — Meridian Courier game loop, screens and shot presets.
// States: menu -> flying -> paused / over (landed or crashed).
// ?shot=cover|takeoff|landing|rings renders one deterministic frame for
// screenshots and stops; no animation, no audio, no input needed.

import { createPlane, stepPlane } from './flight-model.js';
import { terrainHeight, runwayAt, isWater, makeCamera, renderScene } from './terrain.js';
import { drawCockpit } from './instruments.js';
import { MISSIONS, createMissionState, nextRing, updateMission, spawnFor } from './missions.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;

const audio = createAudio();
const input = createInput();
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

const game = {
  state: 'menu', // menu | flying | paused | over
  missionIndex: 0,
  mission: null,
  plane: null,
  time: 0,
  toast: '',
  toastUntil: 0,
  chase: false,
  menuPlane: null,
  clickZones: [],
};

function startMission(i) {
  const def = MISSIONS[i];
  game.missionIndex = i;
  game.mission = createMissionState(def);
  game.plane = createPlane(spawnFor(def));
  game.state = 'flying';
  game.chase = false;
  audio.ensure();
  audio.event('click');
}

function showToast(text, seconds) {
  game.toast = text;
  game.toastUntil = game.time + (seconds || 2.5);
}

// --- deterministic screenshot presets ---
const SHOTS = {
  cover: () => {
    startMission(1);
    const p = game.plane;
    p.x = 600; p.z = 180; p.y = 260;
    p.heading = Math.atan2(250 - 180, 800 - 600);
    p.speed = 55; p.throttle = 0.7; p.pitch = 0.02;
    p.onGround = false; p.airborne = true; p.fuel = 92;
    game.mission.elapsed = 95;
    game.mission.stage = 'AIRBORNE';
    game.mission.objective = 'Fly ring 1';
  },
  takeoff: () => {
    startMission(0);
    const p = game.plane;
    p.throttle = 0.9; p.speed = 28; p.pitch = 0.1;
    p.fuel = 98;
    game.mission.elapsed = 6;
    game.mission.stage = 'TAKEOFF ROLL';
    game.mission.objective = 'Rotate at 115 km/h';
  },
  landing: () => {
    startMission(0);
    const p = game.plane;
    p.x = -950; p.z = 55; p.y = 115;
    p.heading = 0.02; p.speed = 38; p.throttle = 0.35; p.pitch = -0.05;
    p.flaps = true; p.gear = true;
    p.onGround = false; p.airborne = true; p.fuel = 78;
    game.mission.elapsed = 240;
    game.mission.stage = 'FINAL — LAND';
    game.mission.objective = 'Land at Meridian Field';
  },
  rings: () => {
    startMission(1);
    const p = game.plane;
    p.x = 2400; p.z = 600; p.y = 300;
    p.heading = Math.atan2(650 - 600, 2600 - 2400);
    p.speed = 60; p.throttle = 0.75; p.pitch = 0.01;
    p.onGround = false; p.airborne = true; p.fuel = 71;
    game.mission.rings[0].passed = true;
    game.mission.rings[1].passed = true;
    game.mission.ringsPassed = 2;
    game.mission.score = 300;
    game.mission.elapsed = 150;
    game.mission.stage = 'RING 2/5';
    game.mission.objective = 'Fly ring 3';
  },
};

function envFor(plane) {
  return {
    terrainHeight, runwayAt, isWater,
    surfaceHeight: (x, z) => Math.max(terrainHeight(x, z), isWater(x, z) ? -2 : -Infinity),
    wind: { x: plane.windX || 0, z: plane.windZ || 0 },
  };
}

function render(time) {
  ctx.clearRect(0, 0, W, H);
  if (game.state === 'menu') {
    const cam = makeCamera(game.menuPlane);
    renderScene(ctx, W, H, cam, game.menuPlane, [], null, time);
    drawCockpit(ctx, W, H, game.menuPlane, { name: 'MERIDIAN COURIER', objective: 'Pick a sortie below', elapsed: 0, score: 0, ringsPassed: 0, ringsTotal: 0, stage: 'READY' }, time);
    drawMenu(ctx);
    return;
  }
  const plane = game.plane;
  const mission = game.mission;
  let cam;
  if (game.chase) {
    const back = 26, up = 7;
    const fake = {
      ...plane,
      x: plane.x - Math.cos(plane.heading) * back,
      z: plane.z - Math.sin(plane.heading) * back,
      y: plane.y + up,
      pitch: plane.pitch * 0.4, roll: plane.roll * 0.3,
    };
    cam = makeCamera(fake);
    renderScene(ctx, W, H, cam, plane, mission.rings, nextRing(mission), time);
    drawChasePlane(ctx, plane);
  } else {
    cam = makeCamera(plane);
    renderScene(ctx, W, H, cam, plane, mission.rings, nextRing(mission), time);
  }
  drawCockpit(ctx, W, H, plane, mission, time);
  if (game.state === 'paused') drawOverlay(ctx, 'PAUSED', 'P — resume    R — restart    M — sound');
  if (game.state === 'over') drawResult(ctx, mission);
  if (game.toast && time < game.toastUntil) drawToast(ctx, game.toast);
}

function drawChasePlane(ctx, plane) {
  // simple built-looking silhouette, banked with the plane
  const cx = W / 2, cy = H * 0.52;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.roll * 0.6);
  ctx.fillStyle = '#dfe5ea';
  ctx.strokeStyle = '#5a6673'; ctx.lineWidth = 2;
  // fuselage
  ctx.beginPath();
  ctx.ellipse(0, 0, 14, 52, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  // wings
  ctx.fillStyle = '#c8ccd2';
  ctx.beginPath(); ctx.moveTo(-78, 6); ctx.lineTo(78, 6); ctx.lineTo(70, 22); ctx.lineTo(-70, 22); ctx.closePath(); ctx.fill(); ctx.stroke();
  // tail
  ctx.beginPath(); ctx.moveTo(-26, -46); ctx.lineTo(26, -46); ctx.lineTo(20, -58); ctx.lineTo(-20, -58); ctx.closePath(); ctx.fill(); ctx.stroke();
  // cockpit windows
  ctx.fillStyle = '#7fb6e4';
  ctx.beginPath(); ctx.ellipse(0, -18, 8, 12, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawMenu(ctx) {
  ctx.fillStyle = 'rgba(8, 14, 22, 0.72)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd98a';
  ctx.font = 'bold 54px sans-serif';
  ctx.fillText('MERIDIAN COURIER', W / 2, 108);
  ctx.fillStyle = '#e8f2fa';
  ctx.font = '19px sans-serif';
  ctx.fillText('A cockpit flight sim — fly the rings, mind your fuel, bring her home.', W / 2, 142);
  ctx.font = '14px sans-serif';
  ctx.fillStyle = '#9fe8ff';
  ctx.fillText('Arrows pitch & roll · W/S throttle · F flaps · G gear · C camera · P pause · M sound', W / 2, 168);

  game.clickZones = [];
  const cardW = 330, cardH = 210, gap = 30;
  const x0 = (W - (cardW * 3 + gap * 2)) / 2;
  MISSIONS.forEach((m, i) => {
    const x = x0 + i * (cardW + gap), y = 210;
    ctx.fillStyle = i === game.missionIndex ? 'rgba(255, 180, 60, 0.22)' : 'rgba(255,255,255,0.07)';
    ctx.fillRect(x, y, cardW, cardH);
    ctx.strokeStyle = i === game.missionIndex ? '#ffb43c' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, cardW - 2, cardH - 2);
    ctx.fillStyle = '#ffd98a'; ctx.font = 'bold 22px sans-serif';
    ctx.fillText(`${i + 1}. ${m.name}`, W / 2 + (x + cardW / 2 - W / 2), y + 38);
    ctx.fillStyle = '#dfe7ee'; ctx.font = '14px sans-serif';
    wrapText(ctx, m.brief, x + 20, y + 66, cardW - 40, 20);
    ctx.fillStyle = '#9fe8ff'; ctx.font = 'bold 13px monospace';
    const wind = m.wind.x > 4 ? 'STRONG WIND' : m.wind.x > 2 ? 'BREEZE' : 'CALM';
    ctx.fillText(`FUEL ${m.fuel}%   ${wind}   ${m.rings.length} RINGS`, x + cardW / 2, y + 168);
    ctx.fillStyle = '#ffb43c'; ctx.font = 'bold 14px sans-serif';
    ctx.fillText(i === game.missionIndex ? '▶ PRESS ENTER TO FLY' : 'CLICK OR PRESS ' + (i + 1), x + cardW / 2, y + 196);
    game.clickZones.push({ x, y, w: cardW, h: cardH, mission: i });
  });

  ctx.fillStyle = '#8fa3b3'; ctx.font = '13px sans-serif';
  ctx.fillText('Landings count: gear down, slow, gentle, on the centreline. Overspeed and hard banks damage the airframe.', W / 2, 480);
  ctx.fillText('Meridian Courier is an original game — no real aircraft, places or brands.', W / 2, 504);
}

function wrapText(ctx, text, x, y, maxW, lh) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x + maxW / 2, yy);
      line = word; yy += lh;
    } else line = test;
  }
  ctx.fillText(line, x + maxW / 2, yy);
}

function drawOverlay(ctx, title, sub) {
  ctx.fillStyle = 'rgba(8, 14, 22, 0.6)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd98a'; ctx.font = 'bold 44px sans-serif';
  ctx.fillText(title, W / 2, H / 2 - 10);
  ctx.fillStyle = '#e8f2fa'; ctx.font = '17px sans-serif';
  ctx.fillText(sub, W / 2, H / 2 + 28);
}

function drawResult(ctx, mission) {
  const r = mission.result;
  ctx.fillStyle = 'rgba(8, 14, 22, 0.72)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = r.kind === 'landed' ? '#7be495' : '#ff7a6e';
  ctx.font = 'bold 46px sans-serif';
  ctx.fillText(r.kind === 'landed' ? 'LANDED' : 'CRASHED', W / 2, 190);
  ctx.fillStyle = '#e8f2fa'; ctx.font = '20px sans-serif';
  ctx.fillText(r.text, W / 2, 232);
  ctx.fillStyle = '#ffd98a'; ctx.font = 'bold 34px monospace';
  ctx.fillText(`SCORE ${r.score}`, W / 2, 292);
  ctx.fillStyle = '#9fe8ff'; ctx.font = '15px sans-serif';
  ctx.fillText(`Rings ${mission.ringsPassed}/${mission.ringsTotal}   Time ${fmtTime(mission.elapsed)}   Fuel ${Math.round(game.plane.fuel)}%   Damage ${Math.round(game.plane.damage)}%`, W / 2, 330);
  ctx.fillStyle = '#e8f2fa'; ctx.font = '17px sans-serif';
  ctx.fillText('R — fly again      Enter — back to menu', W / 2, 392);
}

function drawToast(ctx, text) {
  ctx.textAlign = 'center';
  ctx.font = 'bold 22px sans-serif';
  const tw = ctx.measureText(text).width + 36;
  ctx.fillStyle = 'rgba(10, 18, 28, 0.75)';
  ctx.fillRect(W / 2 - tw / 2, 96, tw, 40);
  ctx.fillStyle = '#7be495';
  ctx.fillText(text, W / 2, 123);
}

function fmtTime(s) {
  const m = Math.floor(s / 60), ss = Math.floor(s % 60);
  return `${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

// --- menu mouse ---
canvas.addEventListener('click', (e) => {
  if (game.state !== 'menu') return;
  const rect = canvas.getBoundingClientRect();
  const mx = (e.clientX - rect.left) * (W / rect.width);
  const my = (e.clientY - rect.top) * (H / rect.height);
  for (const z of game.clickZones) {
    if (mx >= z.x && mx <= z.x + z.w && my >= z.y && my <= z.y + z.h) {
      game.missionIndex = z.mission;
      startMission(z.mission);
      return;
    }
  }
});

// --- main loop ---
let last = 0;
function frame(ts) {
  const dt = Math.min(0.05, (ts - last) / 1000 || 0.016);
  last = ts;
  game.time += dt;
  const inp = input.poll();

  if (game.state === 'menu') {
    if (inp.missionKey) { game.missionIndex = inp.missionKey - 1; startMission(inp.missionKey - 1); }
    else if (inp.confirm) startMission(game.missionIndex);
    if (inp.mute) audio.setMuted(!audio.muted);
  } else if (game.state === 'flying') {
    if (inp.pause) { game.state = 'paused'; audio.event('click'); }
    else {
      if (inp.camera) game.chase = !game.chase;
      if (inp.mute) audio.setMuted(!audio.muted);
      stepPlane(game.plane, inp, envFor(game.plane), dt);
      const events = updateMission(game.mission, game.plane, dt, game.time);
      for (const ev of events) {
        audio.event(ev);
        if (ev === 'ring') showToast(`RING ${game.mission.ringsPassed} — +150 PTS`);
        if (ev === 'takeoff') showToast('AIRBORNE — GEAR UP WHEN CLEAR');
        if (ev === 'landed') { showToast('TOUCHDOWN'); game.state = 'over'; }
        if (ev === 'crashed') { game.state = 'over'; }
      }
      if ((game.plane.speed < 34 && !game.plane.onGround) || game.plane.speed > 88) {
        audio.warnBeep(game.time);
      }
      audio.update(game.plane);
    }
  } else if (game.state === 'paused') {
    if (inp.pause || inp.confirm) game.state = 'flying';
    if (inp.restart) startMission(game.missionIndex);
  } else if (game.state === 'over') {
    if (inp.restart) startMission(game.missionIndex);
    else if (inp.confirm) { game.state = 'menu'; }
  }

  render(game.time);
  requestAnimationFrame(frame);
}

// --- boot ---
game.menuPlane = createPlane(spawnFor(MISSIONS[0]));
game.menuPlane.fuel = 100;

// debug/testing handle (read-only state inspection, no gameplay effect)
window.__meridian = game;
window.__meridian.input = input;

if (shot && SHOTS[shot]) {
  // deterministic single frame for screenshots
  SHOTS[shot]();
  game.time = 8.0;
  render(game.time);
  document.title = `Meridian Courier — ${shot}`;
} else {
  requestAnimationFrame(frame);
}
