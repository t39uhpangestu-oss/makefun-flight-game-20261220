// Keyboard and mouse controls: arrows/WASD pitch and roll, throttle, brake, restart.
export function createInput(canvas, hooks) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, active: false, down: false };

  addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    keys.add(e.code);
    if (e.code === 'Enter') hooks.onConfirm();
    if (e.code === 'KeyR') hooks.onRestart();
    if (e.code === 'KeyM') hooks.onMute();
    if (e.code === 'KeyP' || e.code === 'Escape') hooks.onPause();
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointermove', (e) => {
    mouse.x = (e.clientX / innerWidth) * 2 - 1;
    mouse.y = (e.clientY / innerHeight) * 2 - 1;
    mouse.active = true;
  });
  canvas.addEventListener('pointerdown', () => { mouse.down = true; hooks.onConfirm(); });
  addEventListener('pointerup', () => { mouse.down = false; });
  canvas.addEventListener('wheel', (e) => { hooks.onWheel(Math.sign(e.deltaY)); }, { passive: true });

  const axis = (neg, pos) => (keys.has(pos) ? 1 : 0) - (keys.has(neg) ? 1 : 0);

  return {
    /** Polled each frame; mouse steers only while held, so keys stay primary. */
    poll() {
      let pitch = axis('ArrowDown', 'ArrowUp'); // W/S are throttle below
      let roll = axis('ArrowLeft', 'ArrowRight') + axis('KeyA', 'KeyD');
      if (mouse.down && mouse.active) {
        roll += Math.max(-1, Math.min(1, mouse.x * 1.6));
        pitch += Math.max(-1, Math.min(1, -mouse.y * 1.6));
      }
      const throttleDelta =
        (keys.has('KeyW') || keys.has('ShiftLeft') || keys.has('ShiftRight') ? 1 : 0) -
        (keys.has('KeyS') || keys.has('ControlLeft') ? 1 : 0);
      return {
        pitch: Math.max(-1, Math.min(1, pitch)),
        roll: Math.max(-1, Math.min(1, roll)),
        throttleDelta,
        brake: keys.has('KeyB') || keys.has('Space'),
      };
    },
  };
}
