// Lit instruments: speed and altitude tapes, heading compass, horizon, gauges, minimap.
import { MISSIONS, PLANE, WORLD } from './config.js';
import { altitudeFt, currentRing, headingDeg, radioAltFt, ringBearingDeg } from './flight.js';
import { ISLANDS } from './world.js';

const clampHud = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function panel(ctx, x, y, w, h, alpha = 0.62) {
  ctx.fillStyle = `rgba(8,24,40,${alpha})`;
  ctx.strokeStyle = 'rgba(140,220,255,0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill(); ctx.stroke();
}

function tape(ctx, x, y, w, h, value, step, label, unit, dangerBelow) {
  panel(ctx, x, y, w, h);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.clip();
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const pxPer = h / (step * 6);
  const base = Math.round(value / step) * step;
  for (let v = base - step * 4; v <= base + step * 4; v += step) {
    if (v < 0) continue;
    const yy = y + h / 2 - (v - value) * pxPer;
    if (yy < y + 8 || yy > y + h - 8) continue;
    ctx.strokeStyle = 'rgba(190,235,255,0.8)';
    ctx.beginPath(); ctx.moveTo(x + w - 16, yy); ctx.lineTo(x + w - 5, yy); ctx.stroke();
    ctx.fillStyle = dangerBelow !== null && v <= dangerBelow ? '#ff9a7a' : '#dff4ff';
    ctx.fillText(String(Math.round(v)), x + w / 2 - 6, yy + 4);
  }
  ctx.restore();
  // Current-value window with pointer.
  ctx.fillStyle = '#ffb52e';
  ctx.beginPath();
  ctx.moveTo(x + w, y + h / 2 - 11); ctx.lineTo(x + w + 13, y + h / 2); ctx.lineTo(x + w, y + h / 2 + 11);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(6,18,30,0.92)';
  ctx.beginPath(); ctx.roundRect(x + 6, y + h / 2 - 17, w - 12, 34, 7); ctx.fill();
  ctx.strokeStyle = '#ffb52e'; ctx.stroke();
  ctx.font = '800 21px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff3d6';
  ctx.fillText(String(Math.round(value)), x + w / 2, y + h / 2 + 7);
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.fillStyle = '#9fd8f5';
  ctx.fillText(`${label} ${unit}`, x + w / 2, y - 8);
}

function compass(ctx, cx, y, w, heading, targetBearing) {
  panel(ctx, cx - w / 2, y, w, 52);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(cx - w / 2, y, w, 52, 12); ctx.clip();
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  for (let d = -70; d <= 70; d += 5) {
    const deg = ((Math.round(heading / 5) * 5 + d) % 360 + 360) % 360;
    const x = cx + (d - (heading - Math.round(heading / 5) * 5)) * (w / 150);
    const major = deg % 45 === 0;
    ctx.strokeStyle = major ? '#ffe9b0' : 'rgba(190,235,255,0.65)';
    ctx.beginPath(); ctx.moveTo(x, y + 34); ctx.lineTo(x, y + (major ? 20 : 27)); ctx.stroke();
    if (major) { ctx.fillStyle = '#ffe9b0'; ctx.fillText(names[deg], x, y + 16); }
    else if (deg % 30 === 0) { ctx.fillStyle = '#dff4ff'; ctx.font = '600 11px system-ui, sans-serif'; ctx.fillText(String(deg / 10).padStart(2, '0'), x, y + 16); ctx.font = '700 15px system-ui, sans-serif'; }
  }
  // Target bug: where the next ring (or home) sits relative to the nose.
  let rel = targetBearing - heading;
  rel = ((rel + 540) % 360) - 180;
  const bugX = cx + clampHud(rel, -72, 72) * (w / 150);
  ctx.fillStyle = '#ffb52e';
  ctx.beginPath();
  ctx.moveTo(bugX, y + 40); ctx.lineTo(bugX - 7, y + 50); ctx.lineTo(bugX + 7, y + 50);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ffb52e';
  ctx.beginPath();
  ctx.moveTo(cx - 9, y - 2); ctx.lineTo(cx + 9, y - 2); ctx.lineTo(cx, y + 10);
  ctx.closePath(); ctx.fill();
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff3d6';
  ctx.fillText(`${String(Math.round(heading)).padStart(3, '0')}°`, cx, y + 72);
}

function horizon(ctx, cx, cy, r, pitch, roll) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-roll);
  const off = pitch * r * 1.7;
  ctx.fillStyle = '#3f8fd2'; ctx.fillRect(-r * 1.6, -r * 1.6 + off, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a6a44'; ctx.fillRect(-r * 1.6, off, r * 3.2, r * 1.6);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r * 1.6, off); ctx.lineTo(r * 1.6, off); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.5;
  for (const deg of [-20, -10, 10, 20]) {
    const yy = off - deg * r * 0.045;
    const half = deg % 20 === 0 ? r * 0.42 : r * 0.26;
    ctx.beginPath(); ctx.moveTo(-half, yy); ctx.lineTo(half, yy); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(140,220,255,0.8)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = '#ffb52e'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.2, cy); ctx.lineTo(cx - r * 0.2, cy + r * 0.14);
  ctx.moveTo(cx + r * 0.62, cy); ctx.lineTo(cx + r * 0.2, cy); ctx.lineTo(cx + r * 0.2, cy + r * 0.14);
  ctx.stroke();
  ctx.fillStyle = '#ffb52e';
  ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
}

function gauge(ctx, x, y, w, label, frac, color, text) {
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fd8f5';
  ctx.fillText(label, x, y - 5);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 13, 6); ctx.fill();
  ctx.fillStyle = color;
  if (frac > 0.01) { ctx.beginPath(); ctx.roundRect(x, y, Math.max(10, w * clampHud(frac, 0, 1)), 13, 6); ctx.fill(); }
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#fff3d6';
  ctx.fillText(text, x + w, y - 5);
}

function minimap(ctx, state, x, y, size) {
  panel(ctx, x, y, size, size, 0.55);
  const scale = size / 7600;
  const mx = (wx) => x + size / 2 + (wx - state.x) * scale;
  const mz = (wz) => y + size / 2 - (wz - state.z) * scale;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, size, size, 12); ctx.clip();
  ctx.fillStyle = 'rgba(23,90,140,0.85)';
  ctx.fillRect(x, y, size, size);
  for (const isle of ISLANDS) {
    ctx.fillStyle = '#4e9b4f';
    ctx.beginPath();
    ctx.arc(mx(isle.x), mz(isle.z), isle.r * scale * 0.92, 0, Math.PI * 2);
    ctx.fill();
  }
  // Runway tick and home marker.
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(mx(-WORLD.runway.length / 2), mz(0));
  ctx.lineTo(mx(WORLD.runway.length / 2), mz(0));
  ctx.stroke();
  const mission = MISSIONS[state.missionIndex];
  mission.rings.forEach((ring, i) => {
    if (i < state.ringIndex) return;
    ctx.strokeStyle = i === state.ringIndex ? '#ffb52e' : 'rgba(255,205,110,0.55)';
    ctx.lineWidth = i === state.ringIndex ? 3 : 2;
    ctx.beginPath(); ctx.arc(mx(ring.x), mz(ring.z), 8, 0, Math.PI * 2); ctx.stroke();
  });
  // Aircraft arrow, rotated to heading (north up).
  ctx.save();
  ctx.translate(x + size / 2, y + size / 2);
  ctx.rotate(state.heading);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -11); ctx.lineTo(7, 9); ctx.lineTo(0, 4); ctx.lineTo(-7, 9);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.restore();
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fd8f5';
  ctx.fillText('MAP · N↑', x + 9, y + 17);
}

export function drawHud(ctx, state, w, h, time) {
  const heading = headingDeg(state);
  compass(ctx, w / 2, 16, Math.min(560, w * 0.52), heading, ringBearingDeg(state));
  tape(ctx, 26, h * 0.30, 92, h * 0.42, state.speedKt, 20, 'SPEED', 'KT', PLANE.stallKt);
  tape(ctx, w - 118, h * 0.30, 92, h * 0.42, altitudeFt(state), 200, 'ALT', 'FT', null);

  // Vertical speed and radio altitude readouts beside the altimeter.
  panel(ctx, w - 118, h - 286, 92, 58);
  ctx.font = '700 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#9fd8f5';
  ctx.fillText('V/S FT/MIN', w - 72, h - 268);
  ctx.font = '800 19px system-ui, sans-serif'; ctx.fillStyle = '#fff3d6';
  const vs = Math.round(state.verticalMs * 196.85 / 10) * 10;
  ctx.fillText(`${vs > 0 ? '+' : ''}${vs}`, w - 72, h - 244);
  ctx.font = '700 11px system-ui, sans-serif'; ctx.fillStyle = '#9fd8f5';
  ctx.fillText(`RADIO ${Math.round(radioAltFt(state))} FT`, w - 72, h - 214);

  horizon(ctx, 128, h - 118, 72, state.pitch, state.roll);
  minimap(ctx, state, w - 196, h - 196, 170);

  // Throttle, fuel and hull cluster, bottom centre-left.
  const gx = w / 2 - 300, gy = h - 92;
  panel(ctx, gx - 16, gy - 34, 332, 104);
  gauge(ctx, gx, gy, 300, 'THROTTLE', state.throttle, '#57c7ff', `${Math.round(state.throttle * 100)}%`);
  gauge(ctx, gx, gy + 34, 300, 'FUEL', state.fuel / PLANE.fuelCapacity,
    state.lowFuel ? '#ff6b4a' : '#ffb52e', `${Math.round(state.fuel)}`);
  gauge(ctx, gx, gy + 68, 300, 'HULL', state.hull / PLANE.hullMax,
    state.hull < 35 ? '#ff6b4a' : '#37e08b', `${Math.round(state.hull)}`);

  // Mission card, top left.
  const mission = MISSIONS[state.missionIndex];
  panel(ctx, 20, 16, 330, 104);
  ctx.textAlign = 'left';
  ctx.font = '800 17px system-ui, sans-serif'; ctx.fillStyle = '#ffe9b0';
  ctx.fillText(mission.name, 36, 42);
  ctx.font = '600 14px system-ui, sans-serif'; ctx.fillStyle = '#dff4ff';
  const ring = currentRing(state);
  ctx.fillText(ring ? `Rings ${state.ringIndex} / ${mission.rings.length} — next ring ${Math.round(Math.hypot(state.x - ring.x, state.z - ring.z))} m`
                    : 'All rings clear — land on runway 09', 36, 66);
  const mm = String(Math.floor(state.sortieTime / 60)).padStart(2, '0');
  const ss = String(Math.floor(state.sortieTime % 60)).padStart(2, '0');
  ctx.fillText(`Score ${state.score}   Time ${mm}:${ss}   Par ${mission.parSeconds}s`, 36, 90);
  ctx.fillStyle = state.airborne ? '#37e08b' : '#ffb52e';
  ctx.fillText(state.airborne ? '● AIRBORNE' : '● ON GROUND', 36, 110);

  // Warnings that demand action, flashing over the nose.
  const warnings = [];
  if (state.stallWarning) warnings.push('STALL — NOSE DOWN, ADD POWER');
  if (state.fuel <= 0 && state.phase === 'flying') warnings.push('ENGINE OUT — GLIDE TO THE STRIP');
  else if (state.lowFuel && state.phase === 'flying') warnings.push('LOW FUEL — LAND AND REFUEL');
  if (state.hull < 35 && state.phase === 'flying') warnings.push('HULL CRITICAL');
  if (warnings.length && Math.sin(time * 7) > -0.35) {
    ctx.font = '900 27px system-ui, sans-serif';
    ctx.textAlign = 'center';
    warnings.forEach((text, i) => {
      const yy = h * 0.24 + i * 36;
      ctx.fillStyle = 'rgba(90,10,5,0.72)';
      const tw = ctx.measureText(text).width;
      ctx.beginPath(); ctx.roundRect(w / 2 - tw / 2 - 16, yy - 27, tw + 32, 38, 9); ctx.fill();
      ctx.fillStyle = '#ffd9cf';
      ctx.fillText(text, w / 2, yy);
    });
  }

  // Centre reticle and off-screen target arrow.
  ctx.strokeStyle = 'rgba(255,243,214,0.85)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(w / 2, h * 0.46, 17, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(w / 2 - 30, h * 0.46); ctx.lineTo(w / 2 - 20, h * 0.46);
  ctx.moveTo(w / 2 + 20, h * 0.46); ctx.lineTo(w / 2 + 30, h * 0.46);
  ctx.stroke();

  if (state.messageTimer > 0 && state.message) {
    ctx.font = '700 19px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const tw = Math.min(w - 80, ctx.measureText(state.message).width);
    panel(ctx, w / 2 - tw / 2 - 18, h - 196, tw + 36, 44, 0.72);
    ctx.fillStyle = '#fff3d6';
    ctx.fillText(state.message, w / 2, h - 168, w - 90);
  }
}

export function drawTitle(ctx, state, w, h, time) {
  ctx.fillStyle = 'rgba(6,20,36,0.45)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.font = '900 84px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillText('RING RUNNER', w / 2 + 4, h * 0.30 + 4);
  const grad = ctx.createLinearGradient(0, h * 0.30 - 80, 0, h * 0.30 + 10);
  grad.addColorStop(0, '#fff7d6'); grad.addColorStop(1, '#ffb52e');
  ctx.fillStyle = grad;
  ctx.fillText('RING RUNNER', w / 2, h * 0.30);
  ctx.font = '700 25px system-ui, sans-serif';
  ctx.fillStyle = '#dff4ff';
  ctx.fillText('Archipelago Air — three sorties, twelve rings, one runway home', w / 2, h * 0.30 + 44);
  const lines = [
    'W / S — throttle        ↑ ↓ — pitch        A D or ← → — bank and turn',
    'Hold mouse — steer with the pointer        Wheel — throttle trim',
    'B / Space — brake        R — restart sortie        M — mute',
    'Thread the glowing ring, watch fuel and hull, land gently on runway 09.',
  ];
  ctx.font = '600 20px system-ui, sans-serif';
  lines.forEach((text, i) => ctx.fillText(text, w / 2, h * 0.52 + i * 34));
  if (Math.sin(time * 3.4) > -0.4) {
    ctx.font = '900 31px system-ui, sans-serif';
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText('PRESS ENTER OR CLICK TO FLY', w / 2, h * 0.52 + 4 * 34 + 58);
  }
}

export function drawEndCard(ctx, state, w, h) {
  ctx.fillStyle = 'rgba(6,20,36,0.52)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  const title = state.phase === 'crashed' ? 'SORTIE LOST' : state.phase === 'complete' ? 'TOUR COMPLETE' : 'SORTIE COMPLETE';
  ctx.font = '900 62px system-ui, sans-serif';
  ctx.fillStyle = state.phase === 'crashed' ? '#ff9a7a' : '#ffe9b0';
  ctx.fillText(title, w / 2, h * 0.34);
  ctx.font = '700 24px system-ui, sans-serif';
  ctx.fillStyle = '#dff4ff';
  ctx.fillText(state.message, w / 2, h * 0.34 + 48, w - 120);
  ctx.font = '800 30px system-ui, sans-serif';
  ctx.fillStyle = '#fff3d6';
  ctx.fillText(`Score ${state.score} · Rings ${state.ringsHit} · Fuel left ${Math.round(state.fuel)}`, w / 2, h * 0.34 + 104);
  ctx.font = '700 21px system-ui, sans-serif';
  ctx.fillStyle = '#9fd8f5';
  ctx.fillText(state.phase === 'landed' ? 'Press Enter for the next sortie' : 'Press R to fly again', w / 2, h * 0.34 + 152);
}
