// Screenshot presets: ?shot=cover|rings|landing|title parks the aircraft in a real
// flying state so the maker's screenshots show the game itself, HUD and all.
import { startSortie } from './flight.js';

export function applyShotPreset(state, query) {
  const shot = query.get('shot');
  if (!shot) return false;
  if (shot === 'title') {
    startSortie(state, 0);
    Object.assign(state, {
      phase: 'title', x: 420, y: 230, z: -260, heading: Math.PI / 2 - 0.32,
      pitch: 0.06, roll: -0.34, speedKt: 122, throttle: 0.72, airborne: true,
      fuel: 86, hull: 100, score: 1250, ringIndex: 1, ringsHit: 1, sortieTime: 64,
      message: '', messageTimer: 0,
    });
  } else if (shot === 'cover') {
    // Banking toward the first ring with the home island and runway behind.
    startSortie(state, 0);
    Object.assign(state, {
      x: 430, y: 205, z: -330, heading: Math.PI / 2 - 0.42,
      pitch: 0.05, roll: -0.46, speedKt: 126, throttle: 0.78, airborne: true,
      fuel: 88, hull: 100, score: 0, ringIndex: 0, ringsHit: 0, sortieTime: 41,
      verticalMs: 3.2, message: 'Ring 1 ahead — line up the marker and thread it.', messageTimer: 99,
    });
  } else if (shot === 'rings') {
    // Low over the isles mid-sortie, second ring close, fuel decision showing.
    startSortie(state, 1);
    Object.assign(state, {
      x: 1180, y: 118, z: -820, heading: Math.PI / 2 + 0.55,
      pitch: -0.03, roll: 0.38, speedKt: 141, throttle: 0.86, airborne: true,
      fuel: 34, hull: 82, score: 2750, ringIndex: 1, ringsHit: 1, sortieTime: 96,
      verticalMs: -1.4, message: 'Low and fast — ring 2 over the water.', messageTimer: 99,
    });
  } else if (shot === 'landing') {
    // Final approach to runway 09, all rings clear, instruments settled.
    startSortie(state, 0);
    Object.assign(state, {
      x: -860, y: 78, z: 95, heading: Math.PI / 2 - 0.10,
      pitch: -0.055, roll: 0.06, speedKt: 84, throttle: 0.34, airborne: true,
      fuel: 47, hull: 100, score: 2400, ringIndex: 4, ringsHit: 4, sortieTime: 138,
      verticalMs: -2.6, message: 'All rings clear! Bring her home to runway 09 and land.', messageTimer: 99,
    });
  } else {
    return false;
  }
  return true;
}
