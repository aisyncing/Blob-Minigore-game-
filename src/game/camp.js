// Standing still is punished. Pure.
// While the hero stays inside a circle (`radius`) for `after` seconds, the camp is "active": the spawner brings critters in closer and from behind, and a fast
// "hot" critter joins every `hotEvery` seconds. Leaving the circle resets it.
import { RULES } from './rules.js';

export function createCamp(R = RULES.camp) {
  const st = { x: null, y: null, t: 0, active: false, hotT: 0 };
  return {
    state: st,
    get active() { return st.active; },
    /** @returns { hot: boolean } hot = a fast critter is due now */
    update(dt, p) {
      if (st.x === null || Math.hypot(p.x - st.x, p.y - st.y) > R.radius) { st.x = p.x; st.y = p.y; st.t = 0; st.active = false; st.hotT = R.hotEvery * 0.5; return { hot: false }; }
      st.t += dt; st.active = st.t >= R.after;
      if (!st.active) return { hot: false };
      st.hotT -= dt; if (st.hotT <= 0) { st.hotT = R.hotEvery; return { hot: true }; }
      return { hot: false };
    },
    reset() { st.x = null; st.y = null; st.t = 0; st.active = false; st.hotT = 0; },
  };
}
