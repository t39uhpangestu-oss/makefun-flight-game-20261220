// Pseudo-3D chase view: projected island terrain, sea, runway, rings, clouds, aircraft.
import { MISSIONS, WORLD } from './config.js';
import { currentRing } from './flight.js';
import { cloudsAt, scatterProps, terrainHeight } from './world.js';

const clampRender = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerpRender = (a, b, t) => a + (b - a) * t;

function mix(c1, c2, t) {
  return `rgb(${Math.round(lerpRender(c1[0], c2[0], t))},${Math.round(lerpRender(c1[1], c2[1], t))},${Math.round(lerpRender(c1[2], c2[2], t))})`;
}

function terrainColor(h, checker) {
  if (h < 1.5) return checker ? '#e8d9a0' : '#dfcb8d';           // sand
  if (h < 42) return checker ? '#4e9b4f' : '#459145';            // grass
  if (h < 95) return checker ? '#357a3d' : '#2f6e37';            // forest
  if (h < 165) return checker ? '#7d7a5e' : '#716e54';           // scrub rock
  return checker ? '#9a938a' : '#8d867d';                        // peaks
}

/** Camera sits behind and above the aircraft, easing with bank and pitch. */
export function makeCamera(state, width, height) {
  const back = 46, up = 15;
  const fx = Math.sin(state.heading), fz = Math.cos(state.heading);
  const cam = {
    x: state.x - fx * back, y: state.y + up - state.pitch * 22, z: state.z - fz * back,
    heading: state.heading, pitch: state.pitch * 0.72 - 0.055, roll: state.roll * 0.42,
    focal: height * 1.18, cx: width / 2, cy: height * 0.52,
  };
  const shake = state.shake * 7;
  cam.cx += (Math.random() - 0.5) * shake;
  cam.cy += (Math.random() - 0.5) * shake;
  return cam;
}

/** Project a world point; returns null when behind the camera. */
export function project(cam, x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  const sinH = Math.sin(cam.heading), cosH = Math.cos(cam.heading);
  const right = dx * cosH - dz * sinH;
  let fwd = dx * sinH + dz * cosH;
  if (fwd < 4) return null;
  const sinP = Math.sin(cam.pitch), cosP = Math.cos(cam.pitch);
  const up = dy * cosP - fwd * sinP;
  fwd = dy * sinP + fwd * cosP;
  if (fwd < 4) return null;
  let sx = cam.cx + (right / fwd) * cam.focal;
  let sy = cam.cy - (up / fwd) * cam.focal;
  // Roll the whole frame a little with the bank.
  const ox = sx - cam.cx, oy = sy - cam.cy;
  const cosR = Math.cos(cam.roll), sinR = Math.sin(cam.roll);
  sx = cam.cx + ox * cosR - oy * sinR;
  sy = cam.cy + ox * sinR + oy * cosR;
  return { x: sx, y: sy, depth: fwd, scale: cam.focal / fwd };
}

function poly(ctx, points, fill) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export function drawSky(ctx, w, h, cam, time) {
  const horizon = cam.cy + Math.tan(cam.pitch) * cam.focal * 0.55;
  const grad = ctx.createLinearGradient(0, 0, 0, Math.max(horizon, 1));
  grad.addColorStop(0, '#2a6db4');
  grad.addColorStop(0.55, '#6db3e8');
  grad.addColorStop(1, '#cfeaf7');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  // Sun with a warm halo, fixed in the east.
  const sun = project(cam, cam.x + 4200, 1500, cam.z + 2600);
  if (sun) {
    const halo = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, 190);
    halo.addColorStop(0, 'rgba(255,244,190,0.95)');
    halo.addColorStop(0.25, 'rgba(255,230,150,0.45)');
    halo.addColorStop(1, 'rgba(255,230,150,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sun.x - 200, sun.y - 200, 400, 400);
    ctx.fillStyle = '#fff7d6';
    ctx.beginPath(); ctx.arc(sun.x, sun.y, 30, 0, Math.PI * 2); ctx.fill();
  }
  // Sea fills everything below the horizon; terrain draws over it.
  const sea = ctx.createLinearGradient(0, horizon, 0, h);
  sea.addColorStop(0, '#2e7fb8');
  sea.addColorStop(1, '#155e8f');
  ctx.fillStyle = sea;
  ctx.fillRect(0, Math.max(0, horizon), w, h);
  // Sun glitter path on the water.
  ctx.fillStyle = 'rgba(255,240,180,0.10)';
  for (let i = 0; i < 26; i++) {
    const yy = horizon + 14 + i * i * 0.55;
    if (yy > h) break;
    const ww = 30 + i * 16;
    ctx.fillRect(w * 0.66 - ww / 2 + Math.sin(time * 2 + i) * 9, yy, ww, 3);
  }
  return horizon;
}

export function drawTerrain(ctx, state, cam, w, h) {
  const step = 120, radius = 3000;
  const gx0 = Math.floor((state.x - radius) / step), gx1 = Math.ceil((state.x + radius) / step);
  const gz0 = Math.floor((state.z - radius) / step), gz1 = Math.ceil((state.z + radius) / step);
  const cells = [];
  for (let gx = gx0; gx < gx1; gx++) {
    for (let gz = gz0; gz < gz1; gz++) {
      const x = gx * step, z = gz * step;
      const corners = [
        [x, z], [x + step, z], [x + step, z + step], [x, z + step],
      ].map(([px, pz]) => ({ px, pz, ph: terrainHeight(px, pz) }));
      const avgH = corners.reduce((s, c) => s + c.ph, 0) / 4;
      if (avgH < -3) continue; // open sea already painted
      const pts = corners.map((c) => project(cam, c.px, Math.max(0, c.ph), c.pz));
      if (pts.some((p) => !p)) continue;
      if (pts.every((p) => p.x < -80 || p.x > w + 80 || p.y < -80 || p.y > h + 80)) continue;
      const depth = pts.reduce((s, p) => s + p.depth, 0) / 4;
      cells.push({ pts, avgH, depth, checker: (gx + gz) % 2 === 0 });
    }
  }
  cells.sort((a, b) => b.depth - a.depth);
  for (const cell of cells) {
    const fog = clampRender(cell.depth / 3400, 0, 0.72);
    const base = terrainColor(cell.avgH, cell.checker);
    poly(ctx, cell.pts, fog > 0.03 ? mix(hex(base), [178, 216, 238], fog) : base);
  }
}

function hex(css) {
  return [parseInt(css.slice(1, 3), 16), parseInt(css.slice(3, 5), 16), parseInt(css.slice(5, 7), 16)];
}

export function drawRunway(ctx, cam, time) {
  const rw = WORLD.runway;
  const hl = rw.length / 2, hw = rw.width / 2, y = rw.elevation + 0.4;
  const corners = [[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw]]
    .map(([x, z]) => project(cam, rw.x + x, y, rw.z + z));
  if (corners.some((p) => !p)) return;
  poly(ctx, corners, '#3c4148');
  // Threshold stripes, centreline dashes and edge lights.
  for (let i = 0; i < 6; i++) {
    const z = -hw + 5 + i * ((rw.width - 10) / 5);
    const a = project(cam, rw.x - hl + 14, y + 0.2, rw.z + z - 2.2);
    const b = project(cam, rw.x - hl + 62, y + 0.2, rw.z + z + 2.2);
    if (a && b) { ctx.strokeStyle = '#f2f4f6'; ctx.lineWidth = Math.max(1, a.scale * 3.4); line(ctx, a, b); }
  }
  for (let x = -hl + 110; x < hl - 60; x += 95) {
    const a = project(cam, rw.x + x, y + 0.2, rw.z);
    const b = project(cam, rw.x + x + 48, y + 0.2, rw.z);
    if (a && b) { ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = Math.max(1, a.scale * 2.4); line(ctx, a, b); }
  }
  const blink = Math.sin(time * 4) > 0;
  for (let x = -hl; x <= hl; x += 90) {
    for (const side of [-hw - 4, hw + 4]) {
      const p = project(cam, rw.x + x, y + 1.2, rw.z + side);
      if (!p) continue;
      ctx.fillStyle = blink ? '#ffe27a' : '#c9a83c';
      ctx.beginPath(); ctx.arc(p.x, p.y, clampRender(p.scale * 1.7, 1, 5), 0, Math.PI * 2); ctx.fill();
    }
  }
  // Small terminal block and windsock beside the strip.
  drawBuilding(ctx, cam, rw.x - 120, rw.z - 150, 90, 34, 26, '#e8e2d4', '#b5533c');
  drawBuilding(ctx, cam, rw.x + 60, rw.z - 165, 60, 26, 18, '#d9e4ea', '#3c6e91');
  const sockBase = project(cam, rw.x - 260, y, rw.z + 90);
  const sockTop = project(cam, rw.x - 260, y + 17, rw.z + 90);
  if (sockBase && sockTop) {
    ctx.strokeStyle = '#e8e8e8'; ctx.lineWidth = Math.max(1, sockBase.scale * 0.7); line(ctx, sockBase, sockTop);
    const tip = project(cam, rw.x - 260 + 15, y + 15.4, rw.z + 90);
    if (tip) { ctx.strokeStyle = '#ff7a2f'; ctx.lineWidth = Math.max(2, sockBase.scale * 2.4); line(ctx, sockTop, tip); }
  }
}

function line(ctx, a, b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }

function drawBuilding(ctx, cam, x, z, wdt, dep, hgt, wall, roof) {
  const y = Math.max(0, terrainHeight(x, z));
  const c = [[-wdt/2, -dep/2], [wdt/2, -dep/2], [wdt/2, dep/2], [-wdt/2, dep/2]];
  const base = c.map(([dx, dz]) => project(cam, x + dx, y, z + dz));
  const top = c.map(([dx, dz]) => project(cam, x + dx, y + hgt, z + dz));
  if (base.some((p) => !p) || top.some((p) => !p)) return;
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    poly(ctx, [base[i], base[j], top[j], top[i]], i % 2 ? wall : mix(hex(wall), [0, 0, 0], 0.16));
  }
  poly(ctx, top, roof);
}

export function drawProps(ctx, state, cam) {
  const props = scatterProps(state.x, state.z, 1500)
    .map((p) => ({ ...p, s: project(cam, p.x, p.h, p.z) }))
    .filter((p) => p.s && p.s.depth < 1600)
    .sort((a, b) => b.s.depth - a.s.depth);
  for (const p of props) {
    const size = clampRender(p.s.scale * 15 * p.s, 1, 90) * (p.s ? 1 : 1);
    const treeH = clampRender(p.s.scale * 17, 2, 110);
    if (p.kind === 'rock') {
      ctx.fillStyle = '#8d867d';
      ctx.beginPath();
      ctx.moveTo(p.s.x - size * 0.4, p.s.y);
      ctx.lineTo(p.s.x, p.s.y - treeH * 0.55);
      ctx.lineTo(p.s.x + size * 0.45, p.s.y);
      ctx.closePath(); ctx.fill();
    } else {
      ctx.strokeStyle = '#6b4a2b';
      ctx.lineWidth = Math.max(1, p.s.scale * 1.1);
      line(ctx, p.s, { x: p.s.x, y: p.s.y - treeH * 0.55 });
      ctx.fillStyle = '#2e7d3b';
      ctx.beginPath();
      ctx.moveTo(p.s.x - treeH * 0.34, p.s.y - treeH * 0.42);
      ctx.lineTo(p.s.x, p.s.y - treeH);
      ctx.lineTo(p.s.x + treeH * 0.34, p.s.y - treeH * 0.42);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(70,160,80,0.85)';
      ctx.beginPath();
      ctx.moveTo(p.s.x - treeH * 0.24, p.s.y - treeH * 0.62);
      ctx.lineTo(p.s.x, p.s.y - treeH * 1.08);
      ctx.lineTo(p.s.x + treeH * 0.24, p.s.y - treeH * 0.62);
      ctx.closePath(); ctx.fill();
    }
  }
}

export function drawClouds(ctx, cam, time) {
  const clouds = cloudsAt(time)
    .map((c) => ({ ...c, p: project(cam, c.x, c.y, c.z) }))
    .filter((c) => c.p && c.p.depth > 420)
    .sort((a, b) => b.p.depth - a.p.depth);
  for (const c of clouds) {
    const r = clampRender(c.p.scale * c.s, 6, 150);
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    for (const [dx, dy, rr] of [[0, 0, 1], [-0.7, 0.16, 0.66], [0.72, 0.14, 0.7], [0.1, -0.3, 0.62]]) {
      ctx.beginPath();
      ctx.ellipse(c.p.x + dx * r, c.p.y + dy * r * 0.5, r * rr, r * rr * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(190,215,235,0.5)';
    ctx.beginPath();
    ctx.ellipse(c.p.x, c.p.y + r * 0.24, r * 0.92, r * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawRings(ctx, state, cam, time) {
  const mission = MISSIONS[state.missionIndex];
  mission.rings.forEach((ring, i) => {
    if (i < state.ringIndex) return;
    const active = i === state.ringIndex;
    const p = project(cam, ring.x, ring.y, ring.z);
    if (!p) return;
    const r = clampRender(p.scale * ring.r, 3, 900);
    const pulse = active ? 1 + Math.sin(time * 5) * 0.035 : 1;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(cam.roll * 0.4);
    ctx.lineWidth = clampRender(r * 0.085, 2, 26);
    ctx.strokeStyle = active ? '#ffb52e' : 'rgba(255,205,110,0.45)';
    ctx.shadowColor = active ? 'rgba(255,170,40,0.85)' : 'transparent';
    ctx.shadowBlur = active ? 24 : 0;
    ctx.beginPath(); ctx.arc(0, 0, r * pulse, 0, Math.PI * 2); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.lineWidth = clampRender(r * 0.03, 1, 8);
    ctx.strokeStyle = active ? '#fff3d6' : 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.arc(0, 0, r * pulse * 0.9, 0, Math.PI * 2); ctx.stroke();
    // Cardinal lights so the hoop reads as built, not drawn.
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4 + time * (active ? 0.7 : 0);
      ctx.fillStyle = active ? '#fff7d6' : 'rgba(255,240,200,0.5)';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r * pulse, Math.sin(a) * r * pulse, clampRender(r * 0.045, 1.5, 9), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    if (active) {
      const dist = Math.round(Math.hypot(state.x - ring.x, state.z - ring.z));
      ctx.font = `700 ${clampRender(r * 0.22, 12, 30)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(10,30,50,0.55)';
      const label = `RING ${i + 1} · ${dist} m`;
      const tw = ctx.measureText(label).width;
      ctx.fillRect(p.x - tw / 2 - 8, p.y - r - 40, tw + 16, 30);
      ctx.fillStyle = '#ffe9b0';
      ctx.fillText(label, p.x, p.y - r - 18);
    }
  });
}

/** The aircraft, drawn from behind-above, banking and pitching with the state. */
export function drawAircraft(ctx, state, w, h, time) {
  const cx = w / 2, cy = h * 0.60 + state.pitch * -46;
  const s = Math.min(w, h) / 980;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(state.roll * 0.55);
  ctx.scale(s, s);
  // Soft shadow blob is drawn on the ground pass; here: exhaust shimmer.
  if (state.throttle > 0.15 && state.fuel > 0) {
    ctx.fillStyle = 'rgba(255,190,90,0.20)';
    ctx.beginPath(); ctx.ellipse(0, 118, 13, 30 + state.throttle * 26, 0, 0, Math.PI * 2); ctx.fill();
  }
  // Main wing with dihedral, painted tips and aileron lines.
  const wing = (side) => {
    ctx.beginPath();
    ctx.moveTo(side * 18, 6);
    ctx.lineTo(side * 238, 44);
    ctx.lineTo(side * 244, 66);
    ctx.lineTo(side * 30, 44);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, 0, 0, 70);
    g.addColorStop(0, '#f4f7fa'); g.addColorStop(1, '#b9c7d4');
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = 'rgba(40,60,80,0.35)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#e4572e';
    ctx.beginPath();
    ctx.moveTo(side * 196, 36); ctx.lineTo(side * 238, 44); ctx.lineTo(side * 244, 66); ctx.lineTo(side * 202, 58);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(40,60,80,0.28)';
    ctx.beginPath(); ctx.moveTo(side * 60, 16); ctx.lineTo(side * 64, 46); ctx.stroke();
  };
  wing(-1); wing(1);
  // Tailplane and fin.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 10, 104); ctx.lineTo(side * 92, 126); ctx.lineTo(side * 94, 140); ctx.lineTo(side * 12, 126);
    ctx.closePath(); ctx.fillStyle = '#dfe8f0'; ctx.fill();
    ctx.strokeStyle = 'rgba(40,60,80,0.3)'; ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(-4, 128); ctx.lineTo(0, 58); ctx.lineTo(10, 58); ctx.lineTo(8, 128);
  ctx.closePath(); ctx.fillStyle = '#e4572e'; ctx.fill();
  // Fuselage: tapered body, cheatline, canopy glass, spinner and prop blur.
  const body = ctx.createLinearGradient(-34, 0, 34, 0);
  body.addColorStop(0, '#9fb4c6'); body.addColorStop(0.45, '#ffffff'); body.addColorStop(1, '#8fa6ba');
  ctx.beginPath();
  ctx.moveTo(0, -128);
  ctx.bezierCurveTo(30, -96, 36, -30, 30, 46);
  ctx.bezierCurveTo(26, 96, 14, 126, 0, 134);
  ctx.bezierCurveTo(-14, 126, -26, 96, -30, 46);
  ctx.bezierCurveTo(-36, -30, -30, -96, 0, -128);
  ctx.fillStyle = body; ctx.fill();
  ctx.strokeStyle = 'rgba(40,60,80,0.4)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#e4572e';
  ctx.fillRect(-31, 34, 62, 11);
  const glass = ctx.createLinearGradient(0, -92, 0, -18);
  glass.addColorStop(0, '#bfe6ff'); glass.addColorStop(0.5, '#3d7ca8'); glass.addColorStop(1, '#173d5c');
  ctx.beginPath();
  ctx.ellipse(0, -52, 21, 42, 0, 0, Math.PI * 2);
  ctx.fillStyle = glass; ctx.fill();
  ctx.strokeStyle = 'rgba(20,40,60,0.6)'; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.ellipse(-8, -72, 6, 20, -0.25, 0, Math.PI * 2); ctx.fill();
  // Propeller disc at the nose (top of frame from chase view).
  const propR = 58;
  ctx.save();
  ctx.translate(0, -124);
  ctx.fillStyle = 'rgba(30,40,55,0.16)';
  ctx.beginPath(); ctx.ellipse(0, 0, propR, 13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(Math.sin(state.propAngle) * 0.12);
  ctx.fillStyle = 'rgba(25,32,42,0.75)';
  ctx.beginPath(); ctx.ellipse(0, 0, propR, 5.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#22303f';
  ctx.beginPath(); ctx.arc(0, -124, 9, 0, Math.PI * 2); ctx.fill();
  // Wingtip nav lights.
  const blink = Math.sin(time * 6) > 0.2;
  ctx.fillStyle = blink ? '#ff4040' : '#8f2020';
  ctx.beginPath(); ctx.arc(-242, 56, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = blink ? '#37e08b' : '#1c7a4c';
  ctx.beginPath(); ctx.arc(242, 56, 6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export function drawGroundShadow(ctx, state, cam) {
  const ground = Math.max(0, terrainHeight(state.x, state.z));
  const p = project(cam, state.x, ground + 0.5, state.z);
  if (!p) return;
  const alt = clampRender(state.y - ground, 0, 320);
  const r = clampRender(p.scale * 26 * (1 - alt / 520), 4, 190);
  ctx.fillStyle = `rgba(8,24,36,${clampRender(0.34 - alt / 900, 0.05, 0.34)})`;
  ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
}

export function renderScene(ctx, state, w, h, time) {
  const cam = makeCamera(state, w, h);
  drawSky(ctx, w, h, cam, time);
  drawTerrain(ctx, state, cam, w, h);
  drawRunway(ctx, cam, time);
  drawProps(ctx, state, cam);
  drawGroundShadow(ctx, state, cam);
  drawRings(ctx, state, cam, time);
  drawClouds(ctx, cam, time);
  drawAircraft(ctx, state, w, h, time);
  return cam;
}
