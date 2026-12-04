// Synthesised sound, so there are no files to download. Starts after the first click (browsers require it).
let ctx = null, master = null, noise = null, volume = 0.6;

export function unlock() {
  if (!ctx) {
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = volume; master.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
}
export const setVolume = v => { volume = v; if (master) master.gain.value = v; };

function tone(f0, f1, dur, vol, type = 'sine', delay = 0) {
  if (!ctx) return; const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
}
function burst(dur, vol, f0, f1, q = 0.8, delay = 0, type = 'lowpass') {
  if (!ctx) return; const t = ctx.currentTime + delay, src = ctx.createBufferSource(), flt = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = noise; src.playbackRate.value = 0.8 + Math.random() * 0.4; flt.type = type; flt.Q.value = q;
  flt.frequency.setValueAtTime(f0, t); flt.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(flt).connect(g).connect(master); src.start(t, Math.random() * 0.3); src.stop(t + dur + 0.05);
}

export const sfx = {
  blast(barrel = 0) { const p = barrel ? 0.92 : 1; burst(0.32, 0.9, 5200 * p, 260, 0.7); burst(0.05, 0.6, 9000, 3000, 0.5, 0, 'highpass'); tone(150 * p, 38, 0.24, 0.85); tone(300, 90, 0.08, 0.3, 'square'); },
  mg() { burst(0.07, 0.5, 4200, 600, 0.8); burst(0.025, 0.35, 8500, 3200, 0.5, 0, 'highpass'); tone(190, 80, 0.06, 0.38); },
  shotgun() { burst(0.3, 0.95, 5200, 240, 0.7); burst(0.05, 0.6, 9000, 3000, 0.5, 0, 'highpass'); tone(140, 36, 0.24, 0.9); tone(300, 90, 0.08, 0.3, 'square'); },
  launcher() { burst(0.2, 0.6, 1800, 250, 0.6); tone(110, 50, 0.18, 0.7); tone(520, 200, 0.1, 0.25, 'square'); },
  alarm() { tone(440, 440, 0.12, 0.25, 'square'); tone(330, 330, 0.18, 0.25, 'square', 0.14); },
  boom() { burst(0.55, 1.0, 2600, 120, 0.6); tone(90, 28, 0.5, 1.0); tone(160, 50, 0.3, 0.5, 'sawtooth'); },
  pistol() { burst(0.16, 0.8, 4600, 380, 0.9); burst(0.04, 0.5, 9000, 3000, 0.5, 0, 'highpass'); tone(260, 70, 0.11, 0.6); tone(520, 140, 0.05, 0.2, 'square'); },
  dry() { tone(1500, 900, 0.025, 0.1, 'square'); },
  smg() { burst(0.09, 0.55, 4800, 700, 0.8); burst(0.03, 0.4, 9000, 3500, 0.5, 0, 'highpass'); tone(210, 70, 0.07, 0.4); },
  flame() { burst(0.14, 0.28, 1800, 500, 0.5); },
  open() { tone(900, 420, 0.04, 0.12, 'square'); burst(0.05, 0.12, 3000, 1200, 1, 0.01); },
  grab() { tone(1400, 900, 0.03, 0.07, 'triangle'); },
  insert() { tone(700, 380, 0.05, 0.14, 'square'); burst(0.04, 0.1, 2600, 1000, 1); },
  eject() { tone(2600, 1900, 0.05, 0.06, 'triangle', 0.05); tone(2400, 1700, 0.05, 0.05, 'triangle', 0.13); },
  close() { tone(520, 260, 0.07, 0.2, 'square', 0.05); burst(0.05, 0.16, 2200, 800, 1, 0.05); },
  hit(k = 1) { tone(220 * (0.8 + Math.random() * 0.3), 90, 0.07, 0.18 * k, 'sine'); burst(0.05, 0.1 * k, 2400, 700, 1.2); },
  /** A kill. tier makes it heavier (a squelch for a mid, a thud and a rumble for a big); chain (kills in a row) lifts the pitch a little each time, so a streak sounds like it is building. */
  pop(tier = 'small', chain = 0, killer = 'bullet') {
    const k = 1 + Math.min(0.7, chain * 0.04);
    tone(420 * k, 1000 * k, 0.14, 0.22, 'triangle'); burst(0.12, 0.25, 4000, 500); tone(800 * k, 1500 * k, 0.08, 0.12, 'triangle', 0.06);
    if (tier !== 'small') { burst(0.2, 0.4, 1800, 160, 0.8, 0.02); tone(150, 60, 0.16, 0.42, 'sine', 0.01); }                          // wet squelch and a low thump
    if (killer === 'shotgun') { burst(0.14, 0.7, 3000, 200, 0.7); tone(110, 45, 0.16, 0.6, 'sine'); }                                            // a heavier thump
    if (killer === 'flame') { burst(0.5, 0.35, 9000, 2500, 0.6, 0.02, 'highpass'); tone(300, 120, 0.3, 0.12, 'sawtooth', 0.05); }                  // a sizzle
    if (killer === 'chomp') { tone(520, 140, 0.18, 0.32, 'sine'); tone(300, 90, 0.14, 0.25, 'triangle', 0.09); }                                       // a gulp
    if (killer === 'roots') { burst(0.22, 0.55, 900, 120, 0.9); tone(70, 40, 0.2, 0.5, 'sine'); }                                                    // a crunch of earth
    if (tier === 'big') { tone(80, 32, 0.4, 0.8, 'sine'); burst(0.35, 0.5, 2600, 90, 0.7, 0.03); tone(220, 70, 0.25, 0.3, 'sawtooth', 0.04); }     // the giant goes down with a boom
  },
  hurt() { tone(160, 50, 0.25, 0.5, 'sawtooth'); burst(0.2, 0.35, 1800, 200, 0.8); tone(90, 40, 0.3, 0.4); },
  wave() { tone(330, 330, 0.12, 0.16, 'triangle'); tone(440, 440, 0.12, 0.16, 'triangle', 0.13); tone(660, 660, 0.22, 0.2, 'triangle', 0.26); },
  clear() { tone(520, 780, 0.16, 0.18, 'triangle'); tone(780, 1170, 0.22, 0.18, 'triangle', 0.14); },
  over() { tone(300, 70, 0.9, 0.3, 'sawtooth'); tone(150, 40, 1.0, 0.3, 'sine', 0.1); },
};
