// The weapon you pick up from a crate. Pure. It replaces the shotgun until the ammo runs out; no reload.
import { RULES } from './rules.js';

export function createSpecial(rules = RULES.smg) {
  const R = rules, st = { id: null, ammo: 0, t: 0 };
  return {
    state: st,
    get active() { return st.id !== null && st.ammo > 0; },
    give(id = 'smg') { st.id = id; st.ammo = R.ammo; st.t = 0; },
    /** Returns how many shots left the gun this step (0 or 1; the interval is longer than a simulation step). */
    update(dt, fire) {
      st.t = Math.max(0, st.t - dt);
      if (st.id !== null && st.ammo <= 0) { st.id = null; return 0; }
      if (!this.active || !fire || st.t > 0) return 0;
      st.ammo--; st.t = R.interval; if (st.ammo <= 0) st.id = null; return 1;
    },
    reset() { st.id = null; st.ammo = 0; st.t = 0; },
  };
}
