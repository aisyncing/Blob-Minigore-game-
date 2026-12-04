// The game page's markup: canvas, HUD, menus, the tuning panel and the controller setup screen. main.js mounts it; the modules
// that drive each part look their elements up by id.
export const PAGE = `
<canvas id="c" tabindex="0"></canvas><div id="vig"></div>
<div id="top">
  <button id="bMode" class="primary">Play</button>
  <button id="bPad">Controller</button>
  <button id="bPractice">Practice range</button>
  <span class="pill" id="chipSrc">Keyboard + mouse</span>
</div>
<div id="turntableNames"></div>
<div id="runLine" class="fscard"><div id="runBody"></div></div>
<button id="bPlayNow" class="primary big">Play Now</button>
<div id="hint"></div>
<div id="hudTop">
  <div id="hudL">
    <div id="hpbar" data-hero="gumdrop"><div class="portrait"><div class="pic"><img alt=""></div></div><div class="hpmain"><div class="name"></div><div class="bar"><div class="trough"><div class="trail"></div><div class="fill"></div><div class="notches"></div></div></div></div></div>
    <div id="smgBar"><div class="stub"><svg viewBox="0 0 24 24"><path d="M2 9h13l2-2h5v4h-3l-1 2h-5l-1 4H8l1-4H2z"/></svg></div><div class="g"><div class="lab"><span></span><em></em></div><div class="gauge"><i></i></div></div></div>
    <div id="idols"><b>Idols</b><div class="slots"></div></div>
  </div>
  <div id="hud"><div id="waveV"></div></div>
  <div id="hudR"><div id="scoreBox"><small>Score</small><b id="scoreV">0</b><span id="comboV"></span></div></div>
</div>
<div id="beastRing"><svg viewBox="-60 -60 120 120"><circle class="t" r="48"/><circle class="a" r="48"/></svg><b></b></div>
<div id="pins"></div>
<div id="banner"><b></b><small></small></div>
<div id="arrows"></div>
<div id="tutorial" data-step="move" data-dev="pad"><div class="card">
  <svg class="pad" viewBox="0 0 200 120" width="168" height="101">
    <g class="trig l2"><rect x="34" y="4" width="34" height="12" rx="6"/><text x="51" y="13.5">L2</text></g>
    <g class="trig r2"><rect x="132" y="4" width="34" height="12" rx="6"/><text x="149" y="13.5">R2</text></g>
    <g class="trig bump l1"><rect x="30" y="17" width="42" height="10" rx="5"/><text x="51" y="25">L1</text></g>
    <g class="trig bump r1"><rect x="128" y="17" width="42" height="10" rx="5"/><text x="149" y="25">R1</text></g>
    <rect class="hl r2ring" x="129" y="2" width="40" height="16" rx="8"/>
    <rect class="hl l1ring" x="26" y="15" width="50" height="14" rx="7"/><rect class="hl r1ring" x="124" y="15" width="50" height="14" rx="7"/>
    <path class="body" d="M54 26H146C170 26 186 46 193 84C196 104 186 114 174 111C163 108 157 96 148 90H52C43 96 37 108 26 111C14 114 4 104 7 84C14 46 30 26 54 26Z"/>
    <rect class="touch" x="80" y="31" width="40" height="22" rx="7"/><circle class="ps" cx="100" cy="72" r="4.5"/>
    <circle class="well" cx="70" cy="86" r="15"/><circle class="hl ring" cx="70" cy="86" r="21"/>
    <g class="orbit"><circle class="knob lknob" cx="77" cy="86" r="11"/></g>
    <circle class="well" cx="130" cy="86" r="15"/><circle class="hl rring" cx="130" cy="86" r="21"/><g class="orbit r"><circle class="knob dim rknob" cx="130" cy="86" r="10"/></g>
    <path class="dpad" d="M44 42h7v6h6v7h-6v6h-7v-6h-6v-7h6z"/>
    <g class="face"><path class="gt" d="M153 37l4.4 7.4h-8.8z"/><circle class="gc" cx="163" cy="52" r="3.4"/><path class="gx" d="M150.4 59.6l5.2 5.2m0-5.2l-5.2 5.2"/><rect class="gs" x="140" y="49.6" width="5.6" height="5.6"/></g>
  </svg>
  <div class="keys">
    <div class="kmove"><b class="k kw">W</b><div><b class="k ka">A</b><b class="k ks">S</b><b class="k kd">D</b></div></div>
    <div class="klob"><span><b class="k kq">Q</b><small>nearer</small></span><span><b class="k ke">E</b><small>farther</small></span></div>
    <svg class="kshoot" viewBox="0 0 40 56" width="46" height="64"><rect class="mbody" x="3" y="3" width="34" height="50" rx="16"/><path class="mbtn" d="M20 3A17 17 0 0 0 3 20V26H20Z"/><path class="mline" d="M3 26H37M20 3V26"/></svg>
  </div>
  <b class="cap">Move</b><small class="sub"></small>
</div></div>
<div id="over"><div class="box fscard"><div id="overStats"></div><div class="opts"><button id="bRetry" class="primary big opt sel">Play again</button><button id="bMenu" class="big opt">Main menu</button></div><small>◀ ▶ choose · <b>✕</b> or Enter to select · <b>○</b> main menu</small></div></div>
<div id="ammo"><div id="shells"></div><div id="reloadBar"><i></i></div></div>
<aside id="panel">
  <h2>Game feel</h2>
  <div id="sliders"></div>
  <div class="actions"><button id="bReset">Reset</button><button id="bHide">Hide</button></div>
  <details><summary>Advanced</summary>
    <div class="actions"><button id="bCopy">Copy my settings</button><button id="bRange">Reset range</button></div>
    <h2>Movement presets</h2><div class="actions" id="presets"></div><div class="stat" id="stats"></div>
    <h2>Last shot</h2><div class="stat" id="shotStat">Fire at a dummy.</div>
    <label class="chk"><input type="checkbox" id="dbg"> Show colliders and numbers</label>
    <textarea id="copyBox" readonly hidden></textarea>
    <h2>Diagnostics</h2><div class="diag" id="diag"></div>
  </details>
</aside>
<button id="panelBtn">Tuning</button>
<div id="focus"><div class="setup panel">
  <header class="band"><h1>Blob Shooter</h1></header><div class="body">
  <div class="conn" id="conn"><i class="dot"></i><div><b id="connName">No controller found</b><small id="connSub">Press any button on your controller so the browser can see it.</small></div></div>
  <div class="cols">
    <section>
      <h3>Vibration</h3>
      <div id="vibSliders"></div>
    </section>
    <section>
      <h3>PS5 adaptive triggers</h3>
      <div class="hint" id="dsStatus"></div>
      <div class="actions"><button id="bDs">Connect adaptive triggers</button></div>
      <details><summary>Bluetooth layout</summary><div class="actions"><select id="dsLayout" title="Only matters over Bluetooth"><option value="auto">Automatic</option><option value="usb">Force USB layout</option><option value="bt-a">Bluetooth layout A</option><option value="bt-b">Bluetooth layout B</option></select></div></details>
    </section>
  </div>
  <details id="feel"><summary>Try the feel</summary>
    <div class="hint" id="dsRumble"></div>
    <div class="actions"><button data-rt="barrel1">1st barrel</button><button data-rt="barrel2">2nd barrel</button><button data-rt="reload">Reload</button><button data-rt="dry">Empty click</button><button id="bRamp">Strength ramp</button></div>
    <div class="actions"><button data-tt="first">Trigger: 1st barrel</button><button data-tt="second">Trigger: 2nd barrel</button><button data-tt="locked">Locked</button><button data-tt="kick">Buzz</button><button data-tt="off">Normal</button></div>
  </details>
  <details><summary>Sticks and trigger</summary><div id="inputSliders"></div></details>
  <div class="go"><button id="bStart" class="primary big">Start game</button><span id="goHint">Press <b>✕</b> on the controller, or click. No controller? WASD moves, mouse aims and fires.</span></div>
</div></div></div>`;

export { $, fmt } from '../engine/dom.js';
