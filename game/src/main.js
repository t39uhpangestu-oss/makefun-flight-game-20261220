// Ring Runner entry point: canvas, fixed-step loop, phase flow, event sounds.
import { createAudio } from './audio.js';
import { newFlight, startSortie, updateFlight } from './flight.js';
import { drawEndCard, drawHud, drawTitle } from './hud.js';
import { createInput } from './input.js';
import { renderScene } from './render.js';
import { applyShotPreset } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const state = newFlight();
const audio = createAudio();
let paused = false;
let wheelTrim = 0;

const shotMode = applyShotPreset(state, new URLSearchParams(location.search));

const input = createInput(canvas, {
  onConfirm() {
    audio.unlock();
    if (state.phase === 'title') startSortie(state, 0);
    else if (state.phase === 'landed') startSortie(state, state.missionIndex + 1);
    else if (state.phase === 'complete') { state.score = 0; state.totalTime = 0; startSortie(state, 0); }
  },
  onRestart() {
    audio.unlock();
    if (state.phase !== 'title') startSortie(state, state.missionIndex);
  },
  onMute() { status.textContent = audio.toggleMute() ? 'Sound muted' : 'Sound on'; },
  onPause() { if (state.phase === 'flying') paused = !paused; },
  onWheel(dir) { wheelTrim -= dir * 0.06; },
});

function resize() {
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', resize);
resize();

let last = performance.now();
let accumulator = 0;
const STEP = 1 / 120;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const time = now / 1000;

  if (!paused && !shotMode) {
    accumulator += dt;
    const controls = input.poll();
    controls.brake = controls.brake || false;
    state.brake = controls.brake;
    if (wheelTrim !== 0) {
      state.throttle = Math.max(0, Math.min(1, state.throttle + wheelTrim));
      wheelTrim = 0;
    }
    while (accumulator >= STEP) {
      const events = [];
      updateFlight(state, controls, STEP, events);
      for (const name of events) {
        audio.event(name);
        status.textContent = state.message;
      }
      accumulator -= STEP;
    }
  } else if (shotMode) {
    // Screenshot presets hold the pose; only the prop and lights animate.
    state.propAngle += dt * 30;
  }

  audio.engine(state.throttle, state.speedKt, state.phase === 'flying');
  renderScene(ctx, state, innerWidth, innerHeight, time);
  if (state.phase === 'title') {
    drawHud(ctx, state, innerWidth, innerHeight, time);
    drawTitle(ctx, state, innerWidth, innerHeight, time);
  } else {
    drawHud(ctx, state, innerWidth, innerHeight, time);
    if (state.phase !== 'flying') drawEndCard(ctx, state, innerWidth, innerHeight);
  }
  if (paused) {
    ctx.font = '900 44px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText('PAUSED — P to resume', innerWidth / 2, innerHeight * 0.4);
  }
}
requestAnimationFrame(frame);
