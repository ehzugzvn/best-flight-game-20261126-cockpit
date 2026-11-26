// instruments.js — cockpit panel, gauges and HUD, all canvas-drawn.
// The panel is the "aircraft in frame": nose cone + prop spinner at the
// bottom centre, lit gauges below, compass tape and digital HUD on top.

export function drawCockpit(ctx, w, h, plane, mission, time) {
  drawCompassTape(ctx, w, plane.heading);
  drawHudNumbers(ctx, w, plane, mission);
  drawPanel(ctx, w, h, plane, mission, time);
  drawNose(ctx, w, h, plane, time);
  drawWarnings(ctx, w, h, plane, time);
}

function drawCompassTape(ctx, w, heading) {
  const y = 26, cx = w / 2;
  ctx.fillStyle = 'rgba(10, 18, 28, 0.55)';
  ctx.fillRect(cx - 260, 6, 520, 40);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.strokeRect(cx - 260, 6, 520, 40);
  const deg = ((heading * 180) / Math.PI % 360 + 360) % 360;
  ctx.save();
  ctx.beginPath(); ctx.rect(cx - 260, 6, 520, 40); ctx.clip();
  ctx.fillStyle = '#e8f2fa';
  ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
  const first = Math.floor((deg - 80) / 15) * 15;
  for (let abs = first; abs <= deg + 80; abs += 15) {
    const dd = ((abs % 360) + 360) % 360;
    const rel = ((abs - deg + 540) % 360) - 180;
    const x = cx + rel * 2.4;
    const major = dd % 45 === 0;
    ctx.fillRect(x, major ? 12 : 18, 1, major ? 12 : 6);
    if (major) {
      const label = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }[dd] || String(dd).padStart(3, '0');
      ctx.fillText(label, x, 40);
    }
  }
  ctx.restore();
  // lubber line
  ctx.fillStyle = '#ffb43c';
  ctx.beginPath(); ctx.moveTo(cx, 6); ctx.lineTo(cx - 6, 16); ctx.lineTo(cx + 6, 16); ctx.closePath(); ctx.fill();
}

function drawHudNumbers(ctx, w, plane, mission) {
  ctx.textAlign = 'left';
  ctx.font = 'bold 15px monospace';
  ctx.fillStyle = 'rgba(10, 18, 28, 0.55)';
  ctx.fillRect(12, 8, 250, 84);
  ctx.fillStyle = '#9fe8ff';
  ctx.fillText(`ALT ${Math.max(0, Math.round(plane.y))} m`, 22, 30);
  ctx.fillText(`SPD ${Math.round(plane.speed * 3.6)} km/h`, 22, 52);
  ctx.fillText(`HDG ${String(Math.round(((plane.heading * 180) / Math.PI % 360 + 360) % 360)).padStart(3, '0')}°`, 22, 74);
  // mission block, top right
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(10, 18, 28, 0.55)';
  ctx.fillRect(w - 312, 8, 300, 84);
  ctx.fillStyle = '#ffd98a';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText(mission.name.toUpperCase(), w - 22, 30);
  ctx.fillStyle = '#e8f2fa';
  ctx.font = '13px sans-serif';
  ctx.fillText(mission.objective, w - 22, 52);
  ctx.fillStyle = '#9fe8ff';
  ctx.font = 'bold 13px monospace';
  ctx.fillText(`T ${fmtTime(mission.elapsed)}   FUEL ${Math.round(plane.fuel)}%`, w - 22, 74);
  ctx.textAlign = 'left';
}

function drawPanel(ctx, w, h, plane, mission, time) {
  const ph = 168, py = h - ph;
  // panel body
  const grad = ctx.createLinearGradient(0, py, 0, h);
  grad.addColorStop(0, '#2a2f38'); grad.addColorStop(1, '#171a20');
  ctx.fillStyle = grad;
  ctx.fillRect(0, py, w, ph);
  ctx.fillStyle = '#3a4150'; ctx.fillRect(0, py, w, 3);
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.strokeRect(0.5, py + 0.5, w - 1, ph - 1);

  const cy = py + 84;
  drawAttitude(ctx, 110, cy, 62, plane);
  drawDial(ctx, 285, cy, 62, plane.speed * 3.6, 0, 320, 'AIRSPEED', 'km/h', plane.speed * 3.6, 'km/h');
  drawAltimeter(ctx, 460, cy, 62, plane.y);
  drawFuelDamage(ctx, 700, py, ph, plane);
  drawThrottle(ctx, 860, py, ph, plane);
  drawLights(ctx, 990, py, ph, plane, time);
  drawScore(ctx, w - 150, py, ph, mission, plane);
}

function drawAttitude(ctx, x, y, r, plane) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(-plane.roll);
  const pitchPx = plane.pitch * r * 1.4;
  ctx.fillStyle = '#5fa8dd'; ctx.fillRect(-r, -r - pitchPx, r * 2, r + pitchPx);
  ctx.fillStyle = '#8a6b46'; ctx.fillRect(-r, -pitchPx, r * 2, r + pitchPx);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r, -pitchPx); ctx.lineTo(r, -pitchPx); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1;
  for (const off of [-30, 30]) {
    ctx.beginPath(); ctx.moveTo(-28, -pitchPx + off); ctx.lineTo(28, -pitchPx + off); ctx.stroke();
  }
  ctx.restore();
  // fixed aircraft symbol
  ctx.strokeStyle = '#ffb43c'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - 34, y); ctx.lineTo(x - 10, y); ctx.moveTo(x + 10, y); ctx.lineTo(x + 34, y);
  ctx.moveTo(x, y); ctx.lineTo(x, y + 8);
  ctx.stroke();
  ctx.strokeStyle = '#dfe7ee'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  gaugeLabel(ctx, x, y + r + 14, 'ATTITUDE');
}

function drawDial(ctx, x, y, r, value, min, max, label, unit, display, unit2) {
  ctx.fillStyle = '#10141a';
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#4a5568'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#c7d3de'; ctx.font = '10px sans-serif'; ctx.textAlign = 'center';
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    const v = min + (max - min) * (i / 10);
    const tx = x + Math.cos(a) * (r - 12), ty = y + Math.sin(a) * (r - 12);
    ctx.fillText(String(Math.round(v)), tx, ty + 3);
  }
  const frac = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const a = Math.PI * 0.75 + frac * Math.PI * 1.5;
  ctx.strokeStyle = '#ff5d5d'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * (r - 8), y + Math.sin(a) * (r - 8)); ctx.stroke();
  ctx.fillStyle = '#e8f2fa'; ctx.font = 'bold 15px monospace';
  ctx.fillText(String(Math.round(display)), x, y + 22);
  ctx.fillStyle = '#8fa3b3'; ctx.font = '10px sans-serif';
  ctx.fillText(unit2 || unit, x, y + 36);
  gaugeLabel(ctx, x, y + r + 14, label);
}

function drawAltimeter(ctx, x, y, r, alt) {
  drawDial(ctx, x, y, r, Math.max(0, alt), 0, 1000, 'ALTIMETER', 'm', Math.max(0, alt), 'm');
  ctx.fillStyle = '#9fe8ff'; ctx.font = 'bold 12px monospace'; ctx.textAlign = 'center';
  ctx.fillText(`${Math.max(0, Math.round(alt))} m`, x, y - r - 8);
}

function drawFuelDamage(ctx, x, py, ph, plane) {
  ctx.fillStyle = '#c7d3de'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('FUEL', x, py + 22);
  bar(ctx, x, py + 30, 100, 16, plane.fuel / 100, plane.fuel < 20 ? '#ff5d5d' : '#5dc878');
  ctx.fillStyle = '#e8f2fa'; ctx.font = 'bold 12px monospace';
  ctx.fillText(`${Math.round(plane.fuel)}%`, x + 108, py + 43);
  ctx.fillStyle = '#c7d3de'; ctx.font = 'bold 11px sans-serif';
  ctx.fillText('DAMAGE', x, py + 70);
  bar(ctx, x, py + 78, 100, 16, plane.damage / 100, '#ff9a3c');
  ctx.fillStyle = '#e8f2fa'; ctx.font = 'bold 12px monospace';
  ctx.fillText(`${Math.round(plane.damage)}%`, x + 108, py + 91);
  ctx.fillStyle = '#8fa3b3'; ctx.font = '11px sans-serif';
  ctx.fillText(`FLAPS ${plane.flaps ? 'DOWN' : 'UP'}`, x + 30, py + 122);
  ctx.fillText(`GEAR ${plane.gear ? 'DOWN' : 'UP'}`, x + 30, py + 140);
}

function bar(ctx, x, y, w, h, frac, color) {
  ctx.fillStyle = '#10141a'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color; ctx.fillRect(x + 1, y + 1, Math.max(0, (w - 2) * Math.min(1, frac)), h - 2);
  ctx.strokeStyle = '#4a5568'; ctx.strokeRect(x + 0.5, y + 0.5, w, h);
}

function drawThrottle(ctx, x, py, ph, plane) {
  ctx.fillStyle = '#c7d3de'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('THROTTLE', x, py + 22);
  const slotX = x + 24, slotY = py + 34, slotH = 96;
  ctx.fillStyle = '#10141a'; ctx.fillRect(slotX, slotY, 10, slotH);
  ctx.strokeStyle = '#4a5568'; ctx.strokeRect(slotX + 0.5, slotY + 0.5, 10, slotH);
  const hy = slotY + slotH - plane.throttle * slotH;
  ctx.fillStyle = plane.fuel <= 0 ? '#ff5d5d' : '#ffb43c';
  ctx.fillRect(slotX - 8, hy - 6, 26, 12);
  ctx.fillStyle = '#e8f2fa'; ctx.font = 'bold 12px monospace';
  ctx.fillText(`${Math.round(plane.throttle * 100)}%`, x + 44, hy + 4);
  ctx.fillStyle = '#8fa3b3'; ctx.font = '10px sans-serif';
  ctx.fillText('W / S', x + 44, py + 122);
  ctx.fillText('throttle', x + 44, py + 136);
}

function drawLights(ctx, x, py, ph, plane, time) {
  ctx.fillStyle = '#c7d3de'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('ANNUNCIATOR', x, py + 22);
  const lamps = [
    ['STALL', plane.speed < 34 && !plane.onGround, '#ff3b30'],
    ['OVERSPEED', plane.speed > 88, '#ff3b30'],
    ['LOW FUEL', plane.fuel < 20, '#ffb43c'],
    ['GEAR UP', !plane.gear && plane.y < 120 && !plane.onGround, '#ffb43c'],
    ['ENGINE', plane.fuel <= 0, '#ff3b30'],
  ];
  lamps.forEach(([label, on, color], i) => {
    const ly = py + 40 + i * 22;
    const blink = on && (label === 'STALL' || label === 'OVERSPEED') ? Math.sin(time * 10) > 0 : true;
    ctx.fillStyle = on && blink ? color : '#2a2f38';
    ctx.beginPath(); ctx.arc(x + 8, ly, 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#4a5568'; ctx.stroke();
    ctx.fillStyle = on ? '#e8f2fa' : '#5a6673';
    ctx.font = '11px sans-serif';
    ctx.fillText(label, x + 22, ly + 4);
  });
}

function drawScore(ctx, x, py, ph, mission, plane) {
  ctx.fillStyle = '#c7d3de'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('SCORE', x, py + 22);
  ctx.fillStyle = '#ffd98a'; ctx.font = 'bold 22px monospace';
  ctx.fillText(String(mission.score), x, py + 52);
  ctx.fillStyle = '#8fa3b3'; ctx.font = '11px sans-serif';
  ctx.fillText(`RINGS ${mission.ringsPassed}/${mission.ringsTotal}`, x, py + 74);
  ctx.fillText(mission.stage, x, py + 92);
}

function drawNose(ctx, w, h, plane, time) {
  // nose cone + spinning prop disc at bottom centre, in front of the panel
  // kept narrow so it never covers the gauges on either side
  const py = h - 168;
  const nx = w / 2, ny = py + 26;
  ctx.fillStyle = '#c8ccd2';
  ctx.beginPath();
  ctx.moveTo(nx - 82, py + 168); ctx.lineTo(nx - 38, ny + 24);
  ctx.quadraticCurveTo(nx, ny - 6, nx + 38, ny + 24);
  ctx.lineTo(nx + 82, py + 168); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#9aa0a8';
  ctx.beginPath(); ctx.moveTo(nx - 82, py + 168); ctx.lineTo(nx - 38, ny + 24); ctx.lineTo(nx - 26, ny + 36); ctx.lineTo(nx - 70, py + 168); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(nx + 82, py + 168); ctx.lineTo(nx + 38, ny + 24); ctx.lineTo(nx + 26, ny + 36); ctx.lineTo(nx + 70, py + 168); ctx.closePath(); ctx.fill();
  // prop blur disc + spinner
  const spin = plane.speed > 5 && plane.fuel > 0;
  ctx.fillStyle = 'rgba(40,44,52,0.35)';
  ctx.beginPath(); ctx.ellipse(nx, ny + 4, 52, 52, 0, 0, Math.PI * 2); ctx.fill();
  if (spin) {
    const a = time * 22;
    ctx.strokeStyle = 'rgba(230,235,240,0.55)'; ctx.lineWidth = 5;
    for (let k = 0; k < 3; k++) {
      const ang = a + (k * Math.PI * 2) / 3;
      ctx.beginPath(); ctx.moveTo(nx, ny + 4);
      ctx.lineTo(nx + Math.cos(ang) * 48, ny + 4 + Math.sin(ang) * 48); ctx.stroke();
    }
  }
  ctx.fillStyle = '#2a2f38';
  ctx.beginPath(); ctx.arc(nx, ny + 4, 12, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffb43c';
  ctx.beginPath(); ctx.arc(nx, ny + 4, 5, 0, Math.PI * 2); ctx.fill();
}

function drawWarnings(ctx, w, h, plane, time) {
  const msgs = [];
  if (plane.speed < 34 && !plane.onGround) msgs.push('STALL — NOSE DOWN, FULL THROTTLE');
  if (plane.speed > 88) msgs.push('OVERSPEED — THROTTLE BACK');
  if (plane.fuel < 20 && plane.fuel > 0) msgs.push('LOW FUEL — LAND SOON');
  if (plane.fuel <= 0) msgs.push('ENGINE OUT — GLIDE TO A RUNWAY');
  if (msgs.length === 0) return;
  ctx.textAlign = 'center';
  ctx.font = 'bold 20px sans-serif';
  const y = h - 210;
  const blink = Math.sin(time * 6) > -0.2;
  if (blink) {
    ctx.fillStyle = 'rgba(120, 10, 10, 0.7)';
    const tw = ctx.measureText(msgs[0]).width + 30;
    ctx.fillRect(w / 2 - tw / 2, y - 26, tw, 34);
    ctx.fillStyle = '#ffd7d7';
    ctx.fillText(msgs[0], w / 2, y);
  }
}

function gaugeLabel(ctx, x, y, text) {
  ctx.fillStyle = '#8fa3b3'; ctx.font = '10px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(text, x, y);
}

function fmtTime(s) {
  const m = Math.floor(s / 60), ss = Math.floor(s % 60);
  return `${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}
