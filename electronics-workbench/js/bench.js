// The Workbench: a free-build 3D electronics bench. Place parts, wire pin to pin, press Run.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as B from './builders.js';
import { PARTS, PART_BY_ID, CATEGORIES, kindOf, KIND_NAME, fmtV, fmtI, fmt } from './parts.js';
import * as SIM from './sim.js';

const WIRE = { red: '#d3302b', black: '#1c1c1e', yellow: '#f1c21b', green: '#2e9e4f', blue: '#1f6fd6', orange: '#ee7a1c', white: '#ecebe6', purple: '#8a48b8' };
const SIGNAL = ['yellow', 'green', 'blue', 'orange', 'white', 'purple'];
const KIND_COLOR = { pwr: '#e0392f', gnd: '#222', dig: '#2b7fe0', ana: '#2fa457', com: '#9050c8', ctl: '#ee8a1e', nc: '#8a8a8a', pas: '#a08a60', hole: '#8a8a8a' };
const CAT_COLOR = { Boards: '#0d7d8a', Breadboarding: '#b9ad94', Power: '#c8402f', Passive: '#b08a4a', Semiconductors: '#2b2823', Chips: '#3a3a3e', Input: '#d9822b', Sensors: '#2f6fb5', 'Displays & light': '#2e8b57', Sound: '#5a5a62', Motion: '#7a4fb3', Drivers: '#c8302a', Communication: '#1a52ad', Instruments: '#e8b020' };
const DRIVES = [['off', 'Off'], ['high', 'HIGH'], ['low', 'LOW'], ['blink', 'Blink'], ['pwm', 'PWM'], ['tone', 'Tone'], ['servo', 'Servo'], ['pullup', 'Pull-up in']];
const STORE = 'ewb-bench-v1';
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Bench {
  constructor(root) {
    this.root = root; this.items = []; this.wires = []; this.uid = 1; this.wid = 1;
    this.drive = new Map(); this.running = false; this.serial = []; this.tab = 'bench'; this.sound = true;
    this.diag = new Map(); this.erc = []; this.hist = []; this.hpos = -1; this.sel = null; this.selPin = null;
    this.tags = new Map(); this.nextTags = new Map(); this.colorIdx = 0; this.speed = 1;
    this._dom(); this._three(); this._events(); this._renderPalette(); this._renderSide(); this._renderControls(); this._bar();
    this._restore();
    requestAnimationFrame((t) => this._frame(t));
    setTimeout(() => this._thumbs(), 300);
  }

  // ───────────────────────── DOM ─────────────────────────
  _dom() {
    this.root.innerHTML = `
<div class="lab">
  <div class="lab-bar">
    <div class="lab-bar-l"><span class="lab-title"><b>Free build</b><span class="lab-stat"></span></span></div>
    <div class="lab-bar-r">
      <button class="lab-btn lab-primary" data-lab="run">Run</button>
      <button class="lab-btn" data-lab="undo" title="Undo (⌘Z)">Undo</button>
      <button class="lab-btn" data-lab="redo" title="Redo (⇧⌘Z)">Redo</button>
      <button class="lab-btn" data-lab="unwire">Remove wires</button>
      <button class="lab-btn" data-lab="view">Top view</button>
      <button class="lab-btn" data-lab="sound" aria-pressed="true">Sound on</button>
      <button class="lab-btn lab-full" data-lab="full" aria-pressed="false"><svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Full screen</span></button>
    </div>
  </div>
  <div class="lab-main">
    <aside class="lab-palette" aria-label="Parts"></aside>
    <div class="lab-stage">
      <div class="lab-canvas"></div>
      <div class="lab-hint"></div>
      <div class="lab-tip" hidden></div>
      <div class="lab-seltools" hidden></div>
      <div class="lab-controls" hidden></div>
      <div class="lab-loading">Setting up the bench…</div>
      <div class="lab-zoom"><button data-lab="zin" aria-label="Zoom in">+</button><button data-lab="zout" aria-label="Zoom out">−</button><button data-lab="home" aria-label="Fit everything">⤢</button></div>
    </div>
    <aside class="lab-side"></aside>
  </div>
</div>`;
    const q = (s) => this.root.querySelector(s);
    this.el = { lab: q('.lab'), stat: q('.lab-stat'), palette: q('.lab-palette'), stage: q('.lab-stage'), canvas: q('.lab-canvas'), hint: q('.lab-hint'), tip: q('.lab-tip'), sel: q('.lab-seltools'), controls: q('.lab-controls'), loading: q('.lab-loading'), side: q('.lab-side'),
      run: q('[data-lab="run"]'), view: q('[data-lab="view"]'), sound: q('[data-lab="sound"]'), full: q('[data-lab="full"]'), undo: q('[data-lab="undo"]'), redo: q('[data-lab="redo"]') };
    this.root.addEventListener('click', (e) => this._onClick(e));
    this.root.addEventListener('input', (e) => this._onInput(e));
    this.root.addEventListener('change', (e) => this._onInput(e, true));
    this.root.addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-press]'); if (!b) return; e.preventDefault(); b.setPointerCapture?.(e.pointerId); this._press(b, true); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) this.root.addEventListener(ev, (e) => { const b = e.target.closest?.('[data-press]'); if (b) this._press(b, false); });
  }
  _press(b, down) {
    const it = this._item(+b.dataset.press); if (!it) return; const key = b.dataset.key || 'pressed', val = b.dataset.val;
    if (val != null) it.state[key] = down ? val : null; else it.state[key] = down;
    b.classList.toggle('is-down', down);
  }
  _onClick(e) {
    const b = e.target.closest('[data-lab]'); if (!b || !this.root.contains(b)) return;
    const a = b.dataset.lab, v = b.dataset.v;
    switch (a) {
      case 'run': this.running ? this.stop() : this.run(); break;
      case 'undo': this.undo(); break;
      case 'redo': this.redo(); break;
      case 'unwire': if (this.wires.length) { [...this.wires].forEach(w => this.removeWire(w, true)); this._changed(true); this._hint('All wires removed. Undo brings them back.'); } break;
      case 'view': this.topView = !this.topView; this.el.view.textContent = this.topView ? '3D view' : 'Top view'; this._frameAll(true); break;
      case 'sound': this.sound = !this.sound; b.textContent = this.sound ? 'Sound on' : 'Sound off'; b.setAttribute('aria-pressed', this.sound); if (!this.sound) this._silence(); break;
      case 'full': this._toggleFull(); break;
      case 'zin': this._zoom(0.8); break;
      case 'zout': this._zoom(1.25); break;
      case 'home': this._frameAll(true); break;
      case 'add': { const it = this.addItem(v, {}, true); if (it) { this._select(it); this._hint(`${it.name} added. Drag it to move; click one of its pins to start a wire.`); if (!this._inView(it)) this._frameAll(true); } break; }
      case 'clear': if (this.items.length) { this.stop(); [...this.items].forEach(i => this.removeItem(i, true)); this._changed(true); this._hint('Bench cleared. Undo brings everything back.'); } break;
      case 'save': this._exportFile(); break;
      case 'open': this.root.querySelector('.lab-file').click(); break;
      case 'tab': this.tab = v; this._renderSide(); break;
      case 'rot': if (this.sel?.item) this.rotateItem(this.sel.item); break;
      case 'dup': if (this.sel?.item) this.duplicateItem(this.sel.item); break;
      case 'del': this._deleteSel(); break;
      case 'wcolor': if (this.sel?.wire) { this.sel.wire.color = v; this._buildWire(this.sel.wire); this._selTools(); this._commit(); } break;
      case 'drive': this._setDrive(b.dataset.key, v); break;
      case 'btn': { const it = this._item(+b.dataset.id); if (it?.def.onButton) { it.def.onButton(it, v); } break; }
      case 'cat': { const s = b.closest('section'); s.classList.toggle('shut'); break; }
      case 'pin-go': { const [id, idx] = v.split(':').map(Number); const it = this._item(id); if (it) { this.selPin = it.pins[idx]; this._renderSide(); } break; }
      case 'copy-bom': navigator.clipboard?.writeText(this._bomText()).then(() => this._hint('Parts list copied.')); break;
      case 'clear-serial': this.serial = []; this._renderSide(); break;
      case 'ctl-collapse': this.ctlShut = !this.ctlShut; this._renderControls(); break;
    }
  }
  _onInput(e, commit) {
    const t = e.target;
    if (t.matches('.lab-search')) { this._filterPalette(t.value); return; }
    if (t.matches('.lab-file') && commit) { const f = t.files?.[0]; if (f) f.text().then(s => { try { this.load(JSON.parse(s)); this._commit(); this._hint(`Loaded ${f.name}.`); } catch { this._hint('That file is not a saved bench.', true); } }); t.value = ''; return; }
    if (t.dataset.ctl) { const it = this._item(+t.dataset.ctl); if (!it) return; const k = t.dataset.key; it.state[k] = t.type === 'range' ? +t.value : t.type === 'checkbox' ? t.checked : t.value; const o = t.parentElement.querySelector('output'); if (o) o.textContent = this._fmtCtl(it, k); if (commit) this._save(); return; }
    if (t.dataset.opt) { const it = this._item(+t.dataset.opt); if (!it) return; const k = t.dataset.key, d = it.def.opts.find(o => o.key === k); let val = t.value; if (typeof d.def === 'number') val = +val; it.opts[k] = val; this._rebuildItem(it); this._changed(true); return; }
    if (t.dataset.dparam) { const d = this.drive.get(t.dataset.key); if (d) { d[t.dataset.dparam] = +t.value; const o = t.parentElement.querySelector(`output[data-for="${t.dataset.dparam}"]`); if (o) o.textContent = this._fmtDrive(d, t.dataset.dparam); this._save(); } return; }
  }
  _fmtCtl(it, k) { const c = it.def.controls.find(c => c.key === k), v = it.state[k] ?? c.def; if (c.type === 'select' || c.type === 'text') return ''; if (c.unit === '%') return Math.round(v * 100) + '%'; return (c.unit ? (+v).toFixed(c.step && c.step < 1 ? (c.step < 0.1 ? 2 : 1) : 0) + ' ' + c.unit : Math.round(v * 100) + '%'); }
  _fmtDrive(d, k) { return k === 'duty' ? Math.round((d.duty ?? 0.5) * 100) + '%' : k === 'hz' ? Math.round(d.hz ?? 440) + ' Hz' : k === 'rate' ? (d.rate ?? 1).toFixed(1) + ' Hz' : k === 'angle' ? Math.round(d.angle ?? 90) + '°' : ''; }

  // ───────────────────────── three.js ─────────────────────────
  _three() {
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    r.setPixelRatio(Math.min(2, window.devicePixelRatio)); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.el.canvas.appendChild(r.domElement);
    const scene = this.scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(r); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.camera = new THREE.PerspectiveCamera(32, 1, 2, 6000);
    this.camera.position.set(0, 360, 400);
    scene.add(new THREE.HemisphereLight('#fff8ec', '#8a8378', 0.55));
    const sun = new THREE.DirectionalLight('#ffffff', 1.5); sun.position.set(-160, 420, 240); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -380, right: 380, top: 280, bottom: -280, near: 10, far: 1200 }); sun.shadow.bias = -0.0004; sun.shadow.radius = 3; scene.add(sun);
    // desk + mat
    const W = 640, D = 420;
    const desk = new THREE.Mesh(new THREE.BoxGeometry(W + 380, 24, D + 260), new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.75 }));
    desk.position.y = -12.6; desk.receiveShadow = true; scene.add(desk);
    const mat = new THREE.Mesh(new THREE.BoxGeometry(W, 1.2, D), [B.mat('#4f6370'), B.mat('#4f6370'), new THREE.MeshStandardMaterial({ map: matTexture(W, D), roughness: 0.9 }), B.mat('#4f6370'), B.mat('#4f6370'), B.mat('#4f6370')]);
    mat.position.y = -0.6; mat.receiveShadow = true; scene.add(mat); this.matSize = [W, D];
    this.itemLayer = new THREE.Group(); this.wireLayer = new THREE.Group(); this.fxLayer = new THREE.Group(); scene.add(this.itemLayer, this.wireLayer, this.fxLayer);
    // pin marker + rubber band
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.35, 8, 28), new THREE.MeshBasicMaterial({ color: '#ffb020', depthTest: false, transparent: true }));
    this.ring.rotation.x = -Math.PI / 2; this.ring.renderOrder = 10; this.ring.visible = false; scene.add(this.ring);
    this.ring2 = this.ring.clone(); this.ring2.material = this.ring.material.clone(); this.ring2.material.color.set('#ffffff'); scene.add(this.ring2);
    this.rubber = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: WIRE.yellow, transparent: true, opacity: 0.75 })); this.rubber.visible = false; scene.add(this.rubber);
    this.ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.ray = new THREE.Raycaster(); this.ptr = new THREE.Vector2();
    // controls — our pointer handler is registered first so it can veto orbiting
    r.domElement.addEventListener('pointerdown', (e) => this._down(e));
    this.controls = new OrbitControls(this.camera, r.domElement);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.12, maxPolarAngle: 1.47, minDistance: 30, maxDistance: 1500, screenSpacePanning: true, zoomToCursor: true });
    this.controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    this.controls.target.set(0, 0, 10);
    r.domElement.addEventListener('pointermove', (e) => this._move(e));
    window.addEventListener('pointerup', (e) => this._up(e));
    r.domElement.addEventListener('dblclick', (e) => { this._setPtr(e); const h = this._hit(); if (h.item && !h.pin) this.rotateItem(h.item); });
    r.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
    new ResizeObserver(() => this._resize()).observe(this.el.stage); this._resize();
    this.el.loading.hidden = true;
  }
  _resize() { const w = this.el.stage.clientWidth, h = this.el.stage.clientHeight; if (!w || !h) return; this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  _toggleFull(force) {
    const on = force ?? !this.el.lab.classList.contains('lab-max'); this.el.lab.classList.toggle('lab-max', on); document.documentElement.classList.toggle('lab-noscroll', on);
    this.el.full.setAttribute('aria-pressed', on); this.el.full.querySelector('span').textContent = on ? 'Exit full screen' : 'Full screen'; setTimeout(() => this._resize(), 30);
  }
  /** Is the item fully on screen and big enough to work with? */
  _inView(it) {
    const b = this._bbox(it), pts = [[b.min.x, b.min.z], [b.max.x, b.min.z], [b.min.x, b.max.z], [b.max.x, b.max.z]].map(([x, z]) => new THREE.Vector3(x, b.max.y, z).project(this.camera));
    if (pts.some(p => Math.abs(p.x) > 0.92 || Math.abs(p.y) > 0.88 || p.z > 1)) return false;
    const w = (Math.max(...pts.map(p => p.x)) - Math.min(...pts.map(p => p.x))) / 2 * this.el.stage.clientWidth;
    return w > 40 || this.items.length > 6;
  }
  _zoom(k) { const c = this.controls, off = this.camera.position.clone().sub(c.target).multiplyScalar(k); this.camera.position.copy(c.target).add(off); }
  _frameAll(animate) {
    const box = new THREE.Box3(); for (const it of this.items) box.expandByObject(it.group);
    if (box.isEmpty()) box.set(new THREE.Vector3(-150, 0, -100), new THREE.Vector3(150, 30, 100));
    const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()); const r = Math.max(60, Math.max(s.x / this.camera.aspect * 0.55, s.z * (this.topView ? 0.55 : 0.45)) + 12);
    const dist = r / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const to = this.topView ? new THREE.Vector3(c.x, dist, c.z + 0.01) : new THREE.Vector3(c.x, dist * 0.72, c.z + dist * 0.74);
    c.y = 0; if (animate) this.camAnim = { from: this.camera.position.clone(), to, t0: this.controls.target.clone(), t1: c, k: 0 }; else { this.camera.position.copy(to); this.controls.target.copy(c); }
  }

  // ───────────────────────── items ─────────────────────────
  _item(id) { return this.items.find(i => i.id === id); }
  _defaults(def) { const o = {}; for (const p of def.opts || []) o[p.key] = p.def; return o; }
  _stateDefaults(def) { const s = {}; for (const c of def.controls || []) if (c.def != null) s[c.key] = c.def; return s; }
  addItem(type, o = {}, user) {
    const def = PART_BY_ID[type]; if (!def) return null;
    const it = { id: o.id ?? this.uid++, type, def, x: o.x ?? 0, z: o.z ?? 0, y: 0, rot: o.rot ?? 0, opts: { ...this._defaults(def), ...(o.opts || {}) }, state: { ...this._stateDefaults(def), ...(o.state || {}) }, plugs: new Map() };
    this.uid = Math.max(this.uid, it.id + 1);
    this._build(it); this.items.push(it); this.itemLayer.add(it.group);
    if (o.x == null) { const p = this._freeSpot(it); it.x = p[0]; it.z = p[1]; }
    this._place(it, it.x, it.z, it.rot); this._plug(it);
    this._names();
    if (user) this._changed(true);
    return it;
  }
  _build(it) {
    const def = it.def; let built;
    try { built = def.build ? def.build(it) : B.buildModule(def.look); } catch (e) { console.error('build failed', def.id, e); built = B.buildModule({ w: 20, d: 15, pcb: '#b02020', label: def.id, rows: [] }); }
    it.group = built.group; it.parts = built.parts || {}; it.top = built.top ?? 10;
    it.group.userData.item = it; it.group.traverse(o => { o.userData.item = it; if (o.isMesh) { o.castShadow = true; } });
    const info = def.pinInfo || {};
    it.pins = built.pins.map((p, idx) => {
      const nfo = info[p.n];
      const kind = p.hole ? 'hole' : nfo?.[0] ?? (def.pk && !def.board ? def.pk : kindOf(p.n));
      return { n: p.n, kind: p.hole ? p.kind : kind, fn: nfo?.[1], local: new THREE.Vector3(p.x, p.y, p.z), plug: !!p.plug, hole: !!p.hole, bus: p.bus, item: it, idx, key: `${it.id}:${idx}` };
    });
    it.pinByName = {}; for (const p of it.pins) if (!(p.n in it.pinByName)) it.pinByName[p.n] = p;
    if (def.breadboard) it.holes = it.pins;
  }
  _rebuildItem(it) {
    this.itemLayer.remove(it.group); disposeGroup(it.group); this._build(it); this.itemLayer.add(it.group); this._place(it, it.x, it.z, it.rot); it.group.position.y = it.y;
    for (const w of this.wires) if (w.a.item === it || w.b.item === it) { w.a = w.a.item === it ? it.pins[w.a.idx] : w.a; w.b = w.b.item === it ? it.pins[w.b.idx] : w.b; this._buildWire(w); }
    this._names(); if (this.sel?.item === it) this._select(it);
  }
  _names() {
    const seen = {}; for (const it of this.items) { const base = it.def.title?.(it) ?? it.def.name; seen[base] = (seen[base] || 0) + 1; it.name = base; it._n = seen[base]; }
    for (const it of this.items) { const base = it.name; if (seen[base] > 1) it.name = `${base} #${it._n}`; }
  }
  _bbox(it) { it.group.updateMatrixWorld(true); return new THREE.Box3().setFromObject(it.group); }
  _freeSpot(it) {
    const size = this._bbox(it).getSize(new THREE.Vector3()), boxes = this.items.filter(o => o !== it).map(o => this._bbox(o));
    for (let r = 0; r < 40; r++) for (let k = 0; k < Math.max(1, r * 8); k++) {
      const a = k / Math.max(1, r * 8) * Math.PI * 2, x = Math.round(Math.cos(a) * r * 22), z = Math.round(Math.sin(a) * r * 16);
      if (Math.abs(x) + size.x / 2 > this.matSize[0] / 2 + 60 || Math.abs(z) + size.z / 2 > this.matSize[1] / 2 + 40) continue;
      const b = new THREE.Box3(new THREE.Vector3(x - size.x / 2 - 4, -1, z - size.z / 2 - 4), new THREE.Vector3(x + size.x / 2 + 4, 50, z + size.z / 2 + 4));
      if (!boxes.some(o => o.intersectsBox(b))) return [x, z];
    }
    return [0, 0];
  }
  _place(it, x, z, rot = it.rot) { it.x = x; it.z = z; it.rot = rot; it.group.position.set(x, it.y, z); it.group.rotation.y = -rot * Math.PI / 2; it.group.updateMatrixWorld(true); }
  pinWorld(p) { p.item.group.updateMatrixWorld(); return p.item.group.localToWorld(p.local.clone()); }
  /** Plug an item's legs into a breadboard if they line up with its holes. */
  _plug(it) {
    it.plugs.clear(); const legs = it.pins.filter(p => p.plug);
    if (!legs.length || it.def.breadboard) { it.y = 0; it.group.position.y = 0; return false; }
    it.y = 0; it.group.position.y = 0; it.group.updateMatrixWorld(true);
    const bbs = this.items.filter(b => b.def.breadboard && b !== it);
    let best = null;
    for (const bb of bbs) {
      const w0 = this.pinWorld(legs[0]);
      for (const h of bb.holes) { const hw = this.pinWorld(h), d = Math.hypot(hw.x - w0.x, hw.z - w0.z); if (d < 3.2 && (!best || d < best.d)) best = { bb, d, dx: hw.x - w0.x, dz: hw.z - w0.z }; }
    }
    if (!best) return false;
    const nx = it.x + best.dx, nz = it.z + best.dz; this._place(it, nx, nz);
    const map = new Map(); const holesW = best.bb.holes.map(h => [h, this.pinWorld(h)]);
    for (const leg of legs) { const lw = this.pinWorld(leg); let hit = null; for (const [h, hw] of holesW) if (Math.hypot(hw.x - lw.x, hw.z - lw.z) < 0.6) { hit = h; break; } if (!hit) { this._place(it, it.x - best.dx, it.z - best.dz); return false; } map.set(leg.idx, hit); }
    it.plugs = map; it.y = best.bb.y + 8.5 - 2.4; it.group.position.y = it.y; it.plugBB = best.bb; return true;
  }
  removeItem(it, silent) {
    for (const w of [...this.wires]) if (w.a.item === it || w.b.item === it) this.removeWire(w, true);
    for (const o of this.items) if (o.plugBB === it) { o.plugs.clear(); o.plugBB = null; o.y = 0; o.group.position.y = 0; }
    for (const k of [...this.drive.keys()]) if (k.startsWith(it.id + ':')) this.drive.delete(k);
    this.items = this.items.filter(i => i !== it); this.itemLayer.remove(it.group); disposeGroup(it.group); this._tone(it.id, 0); this._hum(it.id, 0);
    if (this.sel?.item === it) this._select(null); if (this.selPin?.item === it) this.selPin = null;
    this._names(); if (!silent) this._changed(true);
  }
  rotateItem(it) {
    const kids = this.items.filter(o => o.plugBB === it);
    this._place(it, it.x, it.z, (it.rot + 1) % 4);
    if (it.def.breadboard) for (const k of kids) { const dx = k.x - it.x, dz = k.z - it.z; this._place(k, it.x - dz, it.z + dx, (k.rot + 1) % 4); this._plug(k); }
    else this._plug(it);
    this._wiresOf(it); for (const k of kids) this._wiresOf(k); this._changed(true); this._selTools();
  }
  duplicateItem(it) {
    const n = this.addItem(it.type, { opts: { ...it.opts }, state: JSON.parse(JSON.stringify(it.state)), rot: it.rot }, false);
    if (n) { const p = this._freeSpot(n); this._place(n, p[0], p[1]); this._plug(n); this._changed(true); this._select(n); }
  }
  _wiresOf(it) { for (const w of this.wires) if (w.a.item === it || w.b.item === it) this._buildWire(w); }

  // ───────────────────────── wires ─────────────────────────
  addWire(a, b, color, silent) {
    if (a === b || this.wires.some(w => (w.a === a && w.b === b) || (w.a === b && w.b === a))) return null;
    if (!color) color = this._autoColor(a, b);
    const w = { id: this.wid++, a, b, color }; this._buildWire(w); this.wires.push(w);
    if (!silent) this._changed(true); return w;
  }
  _autoColor(a, b) {
    const ks = [a.kind, b.kind];
    if (ks.some(k => k === 'pwr' || k === 'rail+')) return 'red';
    if (ks.some(k => k === 'gnd' || k === 'rail-')) return 'black';
    return SIGNAL[this.colorIdx++ % SIGNAL.length];
  }
  _buildWire(w) {
    if (w.mesh) { this.wireLayer.remove(w.mesh); disposeGroup(w.mesh); }
    const a = this.pinWorld(w.a), b = this.pinWorld(w.b);
    const g = new THREE.Group(); g.userData.wire = w;
    const dist = a.distanceTo(b), h = clamp(8 + dist * 0.22, 10, 60);
    const curve = new THREE.CubicBezierCurve3(a.clone().add(new THREE.Vector3(0, 6, 0)), a.clone().add(new THREE.Vector3(0, 6 + h, 0)), b.clone().add(new THREE.Vector3(0, 6 + h, 0)), b.clone().add(new THREE.Vector3(0, 6, 0)));
    const m = new THREE.MeshStandardMaterial({ color: WIRE[w.color] ?? w.color, roughness: 0.45 });
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(24, Math.round(dist / 4)), 0.62, 8), m); tube.castShadow = true; g.add(tube);
    for (const [p, pin] of [[a, w.a], [b, w.b]]) {
      const hous = new THREE.Mesh(new THREE.BoxGeometry(2.6, 7, 2.6), B.mat('#1a1a1c', { r: 0.5 })); hous.position.copy(p).add(new THREE.Vector3(0, pin.hole || pin.kind === 'rail+' || pin.kind === 'rail-' ? 3.6 : 2.6, 0)); hous.castShadow = true; g.add(hous);
      if (pin.hole || pin.kind === 'rail+' || pin.kind === 'rail-') { const pinM = new THREE.Mesh(new THREE.BoxGeometry(0.64, 3, 0.64), B.mat('#d4b25a', { m: 0.9, r: 0.3 })); pinM.position.copy(p).add(new THREE.Vector3(0, -0.5, 0)); g.add(pinM); }
    }
    w.mesh = g; w.tube = tube; this.wireLayer.add(g);
  }
  removeWire(w, silent) { this.wireLayer.remove(w.mesh); disposeGroup(w.mesh); this.wires = this.wires.filter(x => x !== w); if (this.sel?.wire === w) this._select(null); if (!silent) this._changed(true); }

  // ───────────────────────── nets ─────────────────────────
  _nets() {
    const parent = new Map(); const find = (k) => { let r = k; while (parent.has(r) && parent.get(r) !== r) r = parent.get(r); let c = k; while (parent.get(c) !== r && parent.has(c)) { const n = parent.get(c); parent.set(c, r); c = n; } return r; };
    const add = (k) => { if (!parent.has(k)) parent.set(k, k); }; const join = (a, b) => { add(a); add(b); const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra, rb); };
    for (const it of this.items) {
      const byName = {}, byBus = {};
      for (const p of it.pins) { add(p.key);
        if (p.bus != null) { if (byBus[p.bus]) join(byBus[p.bus], p.key); else byBus[p.bus] = p.key; }
        else if (byName[p.n] && !it.def.noSameName) join(byName[p.n], p.key); else byName[p.n] = p.key; }
      for (const [x, y] of it.def.bus || []) { const ps = it.pins.filter(p => p.n === x || p.n === y); for (let i = 1; i < ps.length; i++) join(ps[0].key, ps[i].key); }
      for (const [idx, hole] of it.plugs) join(it.pins[idx].key, hole.key);
    }
    for (const w of this.wires) join(w.a.key, w.b.key);
    this.netOfKey = new Map(); this.nets = new Map();
    for (const it of this.items) for (const p of it.pins) { const r = find(p.key); this.netOfKey.set(p.key, r); if (!this.nets.has(r)) this.nets.set(r, []); this.nets.get(r).push(p); }
  }
  netOf(p) { return this.netOfKey?.get(p.key); }
  netPins(p) { return this.nets?.get(this.netOf(p)) || [p]; }
  _changed(user) {
    this._nets(); this._erc();
    if (this.running) this._buildSim();
    this._renderSide(); this._renderControls(); this._bar(); this._selTools();
    if (user) this._commit();
  }

  // ───────────────────────── static electrical checks ─────────────────────────
  _srcPins() {
    const out = [];
    for (const it of this.items) {
      const b = it.def.board;
      if (b && b.power === 'usb') for (const p of it.pins) { const n = p.n.toUpperCase(); if (p.kind === 'pwr' && /^(5V|VBUS|IOREF|E5V)$/.test(n)) out.push({ p, V: 5, it }); else if (p.kind === 'pwr' && /^(3V3|3\.3V)$/.test(n)) out.push({ p, V: 3.3, it }); else if (p.kind === 'gnd') out.push({ p, V: 0, it }); }
      if (['bat9', 'aa4', 'aa2', 'coin', 'li18650', 'lipo', 'wall12', 'usb5'].includes(it.type)) for (const p of it.pins) out.push({ p, V: p.kind === 'gnd' || p.n === '−' ? 0 : ({ bat9: 9, aa4: 6, aa2: 3, coin: 3, li18650: 3.7, lipo: 3.7, wall12: 12, usb5: 5 })[it.type], it });
    }
    return out;
  }
  _erc() {
    const out = [], L = (p) => `${p.item.name} ${p.n}`;
    const srcs = this._srcPins(), byNet = new Map();
    for (const s of srcs) { const n = this.netOf(s.p); if (!byNet.has(n)) byNet.set(n, []); byNet.get(n).push(s); }
    for (const [n, ss] of byNet) {
      const wired = this.nets.get(n).some(p => this.netPins(p).length > 1 && this.wires.some(w => this.netOf(w.a) === n));
      if (!wired && !this.items.some(it => it.plugs.size && [...it.plugs.values()].some(h => this.netOf(h) === n))) continue;
      const hot = ss.filter(s => s.V > 0), gnd = ss.filter(s => s.V === 0);
      const sameItemShort = hot.find(h => gnd.some(g => g.it === h.it));
      if (sameItemShort) { out.push({ sev: 'err', msg: `Short circuit: ${L(sameItemShort.p)} is wired straight to ${L(gnd.find(g => g.it === sameItemShort.it).p)}. Remove that wire before powering up.` }); continue; }
      const vs = [...new Set(hot.map(h => h.V))];
      if (vs.length > 1) out.push({ sev: 'err', msg: `Two different supplies are joined (${vs.join(' V and ')} V): ${hot.map(h => L(h.p)).join(' + ')}. They will fight each other.` });
    }
    for (const pins of this.nets.values()) {
      if (pins.length < 2) continue;
      const v5 = pins.some(p => srcs.some(s => s.p === p && s.V >= 5));
      const g33 = pins.find(p => p.item.def.board?.logic === 3.3 && !['pwr', 'gnd', 'nc'].includes(p.kind));
      if (v5 && g33) out.push({ sev: 'err', msg: `${L(g33)} is a 3.3 V pin but is wired to a 5 V supply. That can destroy it.` });
      if (g33) { const g5 = pins.find(p => p.item.def.board?.logic === 5 && !['pwr', 'gnd', 'nc'].includes(p.kind) && p.item !== g33.item); if (g5) out.push({ sev: 'warn', msg: `${L(g5)} (5 V logic) is joined to ${L(g33)} (3.3 V logic). If the 5 V side outputs HIGH, use a level shifter or divider.` }); }
      const al = (p) => `${p.n} ${p.item.def.alias?.[p.n] ?? ''}`.toUpperCase();
      const tx = pins.filter(p => p.item.def.board && /\bTX|TXD/.test(al(p)) && !/RX/.test(p.n.toUpperCase()));
      if (tx.length > 1 && new Set(tx.map(p => p.item)).size > 1) out.push({ sev: 'warn', msg: `Two TX pins are tied together (${tx.map(L).join(' and ')}). TX must go to the other side’s RX.` });
    }
    for (const it of this.items) {
      if (!it.plugs.size || it.pins.length < 2 || it.def.breadboard) continue;
      const nets = new Set(it.pins.map(p => this.netOf(p)));
      if (nets.size === 1) out.push({ sev: 'warn', msg: `${it.name}: all its legs sit in the same breadboard strip, so it is shorted out and does nothing. Turn it so the legs land in different columns.` });
      else if (it.pins.length === 2 || ['npn', 'pnp', 'tip120', 'nmos', 'pmos', 'lm7805', 'lm317'].includes(it.type)) {
        const byNet = new Map(); for (const p of it.pins) { const n = this.netOf(p); byNet.set(n, [...(byNet.get(n) || []), p]); }
        const twin = [...byNet.values()].find(ps => ps.length > 1 && ps.every(p => it.plugs.has(p.idx)));
        if (twin && it.pins.length > 2) out.push({ sev: 'warn', msg: `${it.name}: legs ${twin.map(p => p.n).join(' and ')} are in the same breadboard strip, so they are shorted together.` });
      }
    }
    const boards = this.items.filter(i => i.def.board && i.pins.some(p => p.kind === 'gnd'));
    for (let i = 0; i < boards.length; i++) for (let j = i + 1; j < boards.length; j++) {
      const A = boards[i], Bb = boards[j];
      const sig = [...this.nets.values()].some(ps => ps.some(p => p.item === A && !['gnd', 'pwr'].includes(p.kind)) && ps.some(p => p.item === Bb && !['gnd', 'pwr'].includes(p.kind)));
      const ga = A.pins.find(p => p.kind === 'gnd'), gb = Bb.pins.find(p => p.kind === 'gnd');
      if (sig && this.netOf(ga) !== this.netOf(gb)) out.push({ sev: 'warn', msg: `${A.name} and ${Bb.name} share a signal but not a ground. Join GND to GND so they agree on what 0 V is.` });
    }
    this.erc = out;
  }

  // ───────────────────────── simulation ─────────────────────────
  run() {
    if (this.running) return; if (!this.items.length) { this._hint('Add some parts first.', true); return; }
    this.running = true; this.simT = 0; this.serial = []; this.diag.clear(); this._cancelWire();
    try { if (this.sound) this._ac().resume?.(); } catch {}   // browsers only allow sound after a click — Run is that click
    for (const it of this.items) { it.damaged = null; it.over = 0; it._every = {}; it._once = {}; it.wasOn = false; it.tripped = false; }
    this._buildSim(); this._log('bench', `Power on. ${this.items.filter(i => i.def.board).map(b => `${b.name} powered${b.def.board.power === 'usb' ? ' over USB' : ''}`).join(', ') || 'No boards on the bench.'}`);
    for (const [k, d] of this.drive) { const [id, idx] = k.split(':'); const it = this._item(+id); const p = idx === 'led' ? null : it?.pins[+idx]; if (it) this._log(it.name, `${p ? p.n : 'built-in LED'} → ${this._driveText(d)}`); }
    this._bar(); this._renderSide(); this._hint('Running. Click a board pin to drive it — and use Try it for buttons, knobs and sensors.');
  }
  stop() {
    if (!this.running) return; this.running = false; this.sim = null; this._silence();
    for (const it of this.items) { it.damaged = null; it.over = 0; if (it.flag) { it.group.remove(it.flag); it.flag = null; } }
    this.diag.clear(); this._bar(); this._renderSide(); this._hint('Stopped. Edit the circuit, then press Run again.');
  }
  _buildSim() {
    const nodeOfNet = new Map(); let n = 0; const els = [];
    const node = (it, pin) => {
      if (typeof pin === 'number') return pin;
      const p = it.pinByName[pin]; if (!p) { console.warn(`[${it.def.id}] no pin “${pin}”`); return ++n; }
      const net = this.netOf(p); if (!nodeOfNet.has(net)) nodeOfNet.set(net, ++n); return nodeOfNet.get(net);
    };
    const S = { vp: () => 0 }; let simRef = null;
    const ctxFor = (it) => {
      const nd = (x) => node(it, x), push = (e) => { els.push(e); (it.els ||= []).push(e); return e; };
      return {
        n: nd, in: () => ++n,
        vp: (pin) => (simRef ? simRef.vp(nd(pin)) : 0),
        sup: (a, b) => { const na = nd(a), nb = nd(b); return () => (simRef ? simRef.vp(na) - simRef.vp(nb) : 0); },
        isWired: (pin) => { const p = it.pinByName[pin]; return !!p && this.netPins(p).some(q => q.item !== it); },
        R: (a, b, r) => push(new SIM.Resistor(nd(a), nd(b), r)),
        C: (a, b, f) => push(new SIM.Capacitor(nd(a), nd(b), f)),
        L: (a, b, h) => push(new SIM.Inductor(nd(a), nd(b), h)),
        D: (a, k, m) => push(new SIM.Diode(nd(a), nd(k), m)),
        Q: (c, b, e, pol, p) => push(new SIM.BJT(nd(c), nd(b), nd(e), pol, p)),
        M: (d, g, s, pol, p) => push(new SIM.MOSFET(nd(d), nd(g), nd(s), pol, p)),
        V: (p, q, v, r) => push(new SIM.Source(nd(p), nd(q), v, r)),
        I: (a, b, i) => push(new SIM.CurrentSource(nd(a), nd(b), i)),
        SW: (a, b, fn, ron) => push(new SIM.Switch(nd(a), nd(b), fn, ron)),
        OA: (p, m, o, vcc, vee, opt) => push(new SIM.OpAmp(nd(p), nd(m), nd(o), nd(vcc), nd(vee), opt)),
        step: (fn) => push({ pre: (S2) => fn(S2), stamp() {}, i: 0 }),
        dynamic: () => push({ dyn: true, stamp() {}, i: 0 }),
      };
    };
    for (const it of this.items) {
      it.els = []; const c = ctxFor(it);
      if (it.def.board) this._boardElements(it, c);
      try { it.def.elements?.(c, it); } catch (e) { console.error('elements failed', it.def.id, e); }
    }
    const sim = new SIM.Sim(n); for (const e of els) sim.add(e); simRef = sim; void S;
    sim.k = 0; sim.t = this.sim?.t ?? 0; this.sim = sim; this.nodeOfNet = nodeOfNet; this.nNodes = n;
    this.vAvg = new Float64Array(n + 1); this.vMin = new Float64Array(n + 1); this.vMax = new Float64Array(n + 1); this.edgeRate = new Float64Array(n + 1); this.edgeState = new Int8Array(n + 1);
    this.needPWM = [...this.drive.values()].some(d => ['pwm', 'tone', 'servo'].includes(d.mode));
  }
  _boardElements(it, c) {
    const b = it.def.board, gnd = it.pins.find(p => p.kind === 'gnd'); if (!gnd) return;
    const G = gnd.n; const logic = () => (b.power === 'usb' ? b.logic : Math.max(0, c.vp('VCC') - c.vp(G)));
    it.srcEls = [];
    if (b.power === 'usb') {
      const done = new Set();
      for (const p of it.pins) { if (p.kind !== 'pwr' || done.has(p.n)) continue; const n = p.n.toUpperCase(); let V = null, r = 0.3;
        if (/^(5V|VBUS|IOREF|E5V)$/.test(n) || (n === 'VCC' && b.logic === 5)) V = 5; else if (/^(3V3|3\.3V)$/.test(n) || (n === 'VCC' && b.logic === 3.3)) { V = 3.3; r = 0.8; }
        if (V != null) { done.add(p.n); const e = c.V(p.n, G, V, r); e.pinName = p.n; it.srcEls.push(e); } }
    } else c.R('VCC', G, 2e3);
    it.gpio = [];
    for (const p of it.pins) {
      if (['pwr', 'gnd', 'nc', 'ctl', 'hole'].includes(p.kind)) continue;
      const key = p.key; const e = c.V(p.n, G, (S) => this._driveV(this.drive.get(key), S, logic()), (S) => (this.drive.get(key)?.mode === 'pullup' ? 35e3 : b.r));
      e.pin = p; it.gpio.push(e); e.n0 = c.n(p.n);
    }
    // the same-name duplicate pins already share a net; above created one source per pin object, so dedupe by node
    const seen = new Set(); it.gpio = it.gpio.filter(e => { const k = e.n0; if (seen.has(k)) { e.V = () => null; return false; } seen.add(k); return true; });
  }
  _driveV(d, S, L) {
    if (!d || d.mode === 'off') return null;
    switch (d.mode) {
      case 'high': case 'pullup': return L;
      case 'low': return 0;
      case 'blink': return (S.t * (d.rate ?? 1)) % 1 < 0.5 ? L : 0;
      case 'pwm': return (S.k % 20) < Math.round((d.duty ?? 0.5) * 20) ? L : 0;
      case 'tone': return S.k % 2 ? L : 0;
      case 'servo': return (S.k % 20) < Math.max(1, Math.round((0.5 + (d.angle ?? 90) / 180 * 2) / 20 * 20)) ? L : 0;
    }
    return null;
  }
  _driveText(d) { return d.mode === 'pwm' ? `PWM ${Math.round((d.duty ?? 0.5) * 100)}%` : d.mode === 'tone' ? `tone ${Math.round(d.hz ?? 440)} Hz` : d.mode === 'servo' ? `servo pulses, ${Math.round(d.angle ?? 90)}°` : d.mode === 'blink' ? `blinking at ${(d.rate ?? 1).toFixed(1)} Hz` : d.mode === 'pullup' ? 'input with pull-up' : d.mode.toUpperCase(); }
  _simFrame(dt) {
    const sim = this.sim; if (!sim) return;
    const n = this.nNodes, x = sim.x;
    const dyn = sim.dynamic; let steps, h;
    if (dyn) { h = 5e-4; const f = this.items.find(i => i.type === 'fgen'); if (f) h = Math.min(h, 1 / ((f.state.hz ?? 2) * 60)); steps = Math.max(1, Math.round(dt / h)); }
    else if (this.needPWM) { steps = 20; h = dt / 20; } else { steps = 1; h = dt; }
    for (const e of sim.els) { e.iSum = 0; }
    this.vAvg.fill(0); this.vMin.fill(Infinity); this.vMax.fill(-Infinity);
    const t0 = performance.now(); let done = 0;
    for (; done < steps; done++) {
      sim.step(h); sim.k++;
      for (const e of sim.els) e.iSum += e.i || 0;
      for (let k = 1; k <= n; k++) { const v = x[k]; this.vAvg[k] += v; if (v < this.vMin[k]) this.vMin[k] = v; if (v > this.vMax[k]) this.vMax[k] = v;
        const lo = this.lastMin?.[k] ?? 0, hi = this.lastMax?.[k] ?? 0, sw = hi - lo;
        if (sw > 0.6) { const mid = (hi + lo) / 2, st = this.edgeState[k]; if (st <= 0 && v > mid + sw * 0.15) { this.edgeState[k] = 1; this.edgeCount[k]++; } else if (st >= 0 && v < mid - sw * 0.15) this.edgeState[k] = -1; } }
      if (performance.now() - t0 > 12) { done++; break; }
    }
    const cnt = Math.max(1, done);
    for (const e of sim.els) e.iAvg = e.iSum / cnt;
    for (let k = 1; k <= n; k++) this.vAvg[k] /= cnt;
    this.lastMin = Float64Array.from(this.vMin); this.lastMax = Float64Array.from(this.vMax);
    const simDt = done * h; this.speed = this.speed * 0.9 + 0.1 * (simDt / dt); this.simT = sim.t;
    const a = Math.min(1, simDt / 1.0); for (let k = 1; k <= n; k++) { this.edgeRate[k] = this.edgeRate[k] * (1 - a) + (this.edgeCount[k] / Math.max(simDt, 1e-6)) * a; this.edgeCount[k] = 0; }
    this.frameSimDt = simDt;
  }
  set edgeState(v) { this._es = v; this.edgeCount = new Float64Array(v.length); } get edgeState() { return this._es; }

  // ───────────────────────── per-frame part behaviour ─────────────────────────
  _frameItems(dt) {
    const run = this.running && this.sim, bench = this, F = this._F ||= makeFrameCtx(this);
    const tags = new Map();
    if (run) {
      for (const [k, d] of this.drive) { const [id, idx] = k.split(':'); const it = this._item(+id); if (!it || idx === 'led') continue; const p = it.pins[+idx]; if (!p) continue; const net = this.netOf(p); const t = tags.get(net) || {}; if (d.mode === 'tone') { t.tone = d.hz ?? 440; t.freq = t.tone; } if (d.mode === 'pwm') { t.freq = 490; t.pwm = d.duty ?? 0.5; } if (d.mode === 'servo') { t.servo = d.angle ?? 90; t.freq = 50; } if (d.mode === 'blink') t.freq = d.rate ?? 1; tags.set(net, t); }
      for (const [net, t] of this.nextTags) tags.set(net, { ...(tags.get(net) || {}), ...t });
    }
    this.tags = tags; this.nextTags = new Map(); this.diagNow = new Map(); this.noise = this._noiseLevel || 0; let noise = 0;
    for (const it of this.items) {
      F.set(it, dt, !!run);
      if (it.def.board) this._boardFrame(it, F);
      try { it.def.frame?.(it, F); } catch (e) { if (!it._ferr) { console.error('frame failed', it.def.id, e); it._ferr = true; } }
      if (it._tone > 0) noise += 0.6;
    }
    this._noiseLevel = Math.min(1, noise);
    if (run) {
      const sig = [...this.diagNow.values()].map(d => d.sev + d.msg).join('|');
      if (sig !== this._diagSig) { this._diagSig = sig; this.diag = this.diagNow; this._sideDirty = true; }
      this.el.stat.textContent = ` · ${this.simT.toFixed(1)} s${this.speed < 0.95 ? ` · slow-motion ${this.speed.toFixed(2)}×` : ''}`;
    }
  }
  _boardFrame(it, f) {
    const b = it.def.board, run = f.running;
    f.lamp('on', run && (b.power === 'usb' || f.vd('VCC', it.pins.find(p => p.kind === 'gnd').n) > 2.5) ? 0.9 : 0);
    if (b.led) { const key = b.led.internal ? `${it.id}:led` : it.pinByName[b.led.pin]?.key; const d = this.drive.get(key); let on = false;
      if (run && d) { const L = b.logic; const v = b.led.internal ? this._driveV(d, { t: this.simT, k: Math.floor(this.simT * 1000) }, L) : f.vd(b.led.pin, it.pins.find(p => p.kind === 'gnd').n); const lvl = d.mode === 'pwm' ? (b.led.activeLow ? 1 - d.duty : d.duty) : v == null ? 0 : (b.led.activeLow ? v < L * 0.3 : v > L * 0.6) ? 1 : 0; on = lvl; }
      else if (run && !b.led.internal) { const v = f.vd(b.led.pin, it.pins.find(p => p.kind === 'gnd').n); on = b.led.activeLow ? 0 : v > b.logic * 0.6 ? 1 : 0; }
      f.lamp(b.led.lamp, +on); }
    if (!run) return;
    for (const e of it.gpio || []) {
      const i = Math.abs(e.iAvg || 0), d = this.drive.get(e.pin.key);
      if (d && d.mode !== 'pullup' && i > b.imax / 1000) f.err('pin' + e.pin.n, `${e.pin.n} is supplying ${fmtI(i)} — over the ${b.imax} mA limit for this pin. A real pin would be damaged. Add a resistor (≈220 Ω for an LED) or use a transistor.`);
      else if (d && d.mode !== 'pullup' && i > b.imax / 2000) f.warn('pinw' + e.pin.n, `${e.pin.n} is supplying ${fmtI(i)} — above the safe ${b.imax / 2} mA. It works, but it is pushing the pin.`);
      const v = this.vAvg[e.n0] - (this.vAvg[this.nodeOfNet.get(this.netOf(it.pins.find(p => p.kind === 'gnd')))] || 0);
      if (b.logic === 3.3 && v > 3.8) f.err('ov' + e.pin.n, `${e.pin.n} sees ${v.toFixed(1)} V, but ${it.name} is a 3.3 V board. That will damage the pin — use a level shifter or a voltage divider.`);
      if (v < -0.6) f.err('neg' + e.pin.n, `${e.pin.n} is ${v.toFixed(1)} V below GND — negative voltages damage GPIO pins.`);
    }
    for (const e of it.srcEls || []) { const i = e.iAvg || 0; if (i > 2) f.err('short' + e.pinName, `Short circuit! ${it.name} ${e.pinName} is delivering ${fmtI(i)}. The USB port would shut down.`); else if (e.pinName.toUpperCase().includes('3') && i > (b.logic === 5 ? 0.05 : 0.3)) f.warn('3v3', `${it.name} 3V3 pin supplies ${fmtI(i)} — more than its ${b.logic === 5 ? '50 mA' : '300 mA'} regulator likes.`); else if (i > 0.5) f.warn('usb', `${it.name} ${e.pinName} supplies ${fmtI(i)} — USB gives about 500 mA. Use a separate supply for motors and servos.`); }
  }

  // ───────────────────────── sound ─────────────────────────
  _ac() { return this.ac ||= new (window.AudioContext || window.webkitAudioContext)(); }
  _tone(id, hz, type = 'square', vol = 0.03) {
    this.tones ||= {}; const o = this.tones[id];
    if (!hz || !this.sound || !this.running) { if (o) { try { o.g.gain.setTargetAtTime(0, this.ac.currentTime, 0.01); o.osc.stop(this.ac.currentTime + 0.08); } catch {} delete this.tones[id]; } return; }
    try { const ac = this._ac(); let t = o; if (!t) { const osc = ac.createOscillator(), g = ac.createGain(); osc.type = type; g.gain.value = 0; osc.connect(g).connect(ac.destination); osc.start(); g.gain.setTargetAtTime(vol, ac.currentTime, 0.01); t = this.tones[id] = { osc, g }; } t.osc.frequency.setTargetAtTime(hz, ac.currentTime, 0.005); } catch {}
  }
  _hum(id, hz, vol) { this._tone('hum' + id, hz, 'sawtooth', vol ?? 0.012); }
  _click() { if (!this.sound) return; try { const ac = this._ac(), b = ac.createBuffer(1, 800, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / 90); const s = ac.createBufferSource(), g = ac.createGain(); g.gain.value = 0.25; s.buffer = b; s.connect(g).connect(ac.destination); s.start(); } catch {} }
  _silence() { for (const k of Object.keys(this.tones || {})) { const o = this.tones[k]; try { o.g.gain.value = 0; o.osc.stop(); } catch {} delete this.tones[k]; } }
  _smoke(it) {
    if (this.fxLayer.children.length > 60) return; const s = B.glowSprite('#9a9590', 10); s.material.blending = THREE.NormalBlending; s.material.opacity = 0.5;
    const p = new THREE.Box3().setFromObject(it.group).getCenter(new THREE.Vector3()); s.position.set(p.x + (Math.random() - 0.5) * 6, it.top + 4, p.z + (Math.random() - 0.5) * 6); s.userData.v = 10 + Math.random() * 8; s.userData.life = 1.6; this.fxLayer.add(s);
  }
  _log(who, text) { this.serial.push({ t: this.simT ?? 0, who, text: String(text) }); if (this.serial.length > 300) this.serial.shift(); if (this.tab === 'serial') this._sideDirty = true; this._serialNew = true; this._bar(); }

  // ───────────────────────── pointer ─────────────────────────
  _setPtr(e) { const b = this.renderer.domElement.getBoundingClientRect(); this.px = e.clientX - b.left; this.py = e.clientY - b.top; this.ptr.set(this.px / b.width * 2 - 1, -(this.py / b.height) * 2 + 1); this.ray.setFromCamera(this.ptr, this.camera); }
  _hit() {
    const hi = this.ray.intersectObject(this.itemLayer, true)[0], hw = this.ray.intersectObject(this.wireLayer, true)[0];
    const res = { point: null };
    if (hw && (!hi || hw.distance < hi.distance + 1)) { let o = hw.object; while (o && !o.userData.wire) o = o.parent; if (o) { res.wire = o.userData.wire; res.point = hw.point; return res; } }
    if (hi) {
      let o = hi.object; while (o && !o.userData.item) o = o.parent; const it = o?.userData.item; if (!it) return res;
      res.item = it; res.point = hi.point;
      const local = it.group.worldToLocal(hi.point.clone());
      let best = null, bd = 1e9;
      const rad = it.def.breadboard ? 1.6 : it.def.cat === 'Instruments' ? 5 : 2.3;
      for (const p of it.pins) { const d = Math.hypot(p.local.x - local.x, p.local.z - local.z); if (d < rad && Math.abs(p.local.y - local.y) < 13 && d < bd) { bd = d; best = p; } }
      // a part plugged on top of a breadboard hides the hole: let its own pin win
      if (best) res.pin = best;
    }
    return res;
  }
  _down(e) {
    if (e.button !== 0) return;
    this._setPtr(e); const h = this._hit(); this.downAt = { x: e.clientX, y: e.clientY, h };
    if (h.item) {
      // a click on a pin starts a wire; pressing and dragging (even from a pin) moves the part
      this.controls.enabled = false;
      const gp = this.ray.ray.intersectPlane(this.ground, new THREE.Vector3());
      const kids = h.item.def.breadboard ? this.items.filter(o => o.plugBB === h.item).map(o => ({ it: o, dx: o.x - h.item.x, dz: o.z - h.item.z })) : [];
      this.drag = { item: h.item, off: gp ? new THREE.Vector3(h.item.x - gp.x, 0, h.item.z - gp.z) : new THREE.Vector3(), moved: false, kids };
    }
  }
  _move(e) {
    this._setPtr(e);
    if (this.drag) {
      const d = this.drag; if (!d.moved && Math.hypot(e.clientX - this.downAt.x, e.clientY - this.downAt.y) < 4) return;
      if (!d.moved) { d.moved = true; d.item.plugs.clear(); d.item.plugBB = null; this.el.tip.hidden = true; }
      const gp = this.ray.ray.intersectPlane(this.ground, new THREE.Vector3()); if (!gp) return;
      const snap = (v) => Math.round(v / 1.27) * 1.27; const it = d.item;
      it.y = it.def.breadboard ? 0 : 3; this._place(it, snap(gp.x + d.off.x), snap(gp.z + d.off.z));
      for (const k of d.kids) { k.it.y = it.y + 8.5 - 2.4; k.it.group.position.y = k.it.y; this._place(k.it, it.x + k.dx, it.z + k.dz); this._wiresOf(k.it); }
      this._wiresOf(it); this._selTools(); return;
    }
    const h = this._hit(); this.hover = h;
    if (h.pin) { const w = this.pinWorld(h.pin); this.ring.position.set(w.x, w.y + 0.4, w.z); this.ring.material.color.set(KIND_COLOR[h.pin.kind] ?? '#ffb020'); this.ring.visible = true; this._tipPin(h.pin); this.renderer.domElement.style.cursor = 'crosshair'; }
    else { this.ring.visible = false; this.el.tip.hidden = true; this.renderer.domElement.style.cursor = h.item ? 'grab' : h.wire ? 'pointer' : ''; }
    if (this.pending) this._rubber(h.pin);
  }
  _up(e) {
    if (!this.downAt) return; const d = this.drag, h0 = this.downAt.h; this.downAt = null; this.controls.enabled = true;
    if (d) {
      this.drag = null;
      if (d.moved) { const it = d.item; it.y = 0; it.group.position.y = 0; const ok = this._plug(it); for (const k of d.kids) { this._plug(k.it); this._wiresOf(k.it); } this._wiresOf(it); this._changed(true); if (ok) this._hint(`${it.name} plugged into the breadboard.`); this._select(it); return; }
    }
    if (h0.pin) { this._pinClick(h0.pin); return; }
    if (h0.item) { this._select(h0.item); if (this.pending) this._cancelWire(); return; }
    if (h0.wire) { this._select(null, h0.wire); return; }
    if (this.pending) this._cancelWire(); else this._select(null);
  }
  _pinClick(p) {
    this.selPin = p; this._select(null, null, true);
    if (!this.pending) { this.pending = p; const w = this.pinWorld(p); this.ring2.position.set(w.x, w.y + 0.4, w.z); this.ring2.visible = true; this._hint(`Wiring from ${p.item.name} ${p.n} — now click the pin it should connect to. Esc cancels.`); }
    else if (this.pending === p) this._cancelWire();
    else { const a = this.pending; this._cancelWire(true); const w = this.addWire(a, p); if (w) this._hint(`Wired ${a.item.name} ${a.n} → ${p.item.name} ${p.n}.`); }
    this._renderSide();
  }
  _cancelWire(quiet) { this.pending = null; this.rubber.visible = false; this.ring2.visible = false; if (!quiet) this._hint(''); }
  _rubber(toPin) {
    const a = this.pinWorld(this.pending); let b;
    if (toPin) b = this.pinWorld(toPin); else { b = this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -a.y), new THREE.Vector3()); if (!b) return; }
    const h = clamp(8 + a.distanceTo(b) * 0.22, 10, 60);
    const c = new THREE.CubicBezierCurve3(a.clone().setY(a.y + 6), a.clone().setY(a.y + 6 + h), b.clone().setY(b.y + 6 + h), b.clone().setY(b.y + 6));
    this.rubber.geometry.dispose(); this.rubber.geometry = new THREE.TubeGeometry(c, 32, 0.55, 6); this.rubber.material.color.set(WIRE[this._autoColorPreview(this.pending, toPin)]); this.rubber.visible = true;
  }
  _autoColorPreview(a, b) { const ks = [a.kind, b?.kind]; return ks.some(k => k === 'pwr' || k === 'rail+') ? 'red' : ks.some(k => k === 'gnd' || k === 'rail-') ? 'black' : SIGNAL[this.colorIdx % SIGNAL.length]; }
  _select(item, wire = null, keepPin) {
    if (!keepPin) this.selPin = null;
    this.sel = item ? { item } : wire ? { wire } : null;
    for (const w of this.wires) if (w.tube) w.tube.material.emissive?.set(this.sel?.wire === w ? '#553300' : '#000000');
    this._selTools(); this._renderSide();
  }
  _deleteSel() { if (this.sel?.item) this.removeItem(this.sel.item); else if (this.sel?.wire) this.removeWire(this.sel.wire); }
  _selTools() {
    const s = this.sel, el = this.el.sel;
    if (!s || (s.item && !this.items.includes(s.item)) || (s.wire && !this.wires.includes(s.wire))) { el.hidden = true; return; }
    let p;
    if (s.item) { const bx = this._bbox(s.item); p = new THREE.Vector3((bx.min.x + bx.max.x) / 2, bx.max.y + 4, bx.min.z); el.innerHTML = `<span>${esc(s.item.name)}</span><button data-lab="rot">Rotate</button><button data-lab="dup">Duplicate</button><button data-lab="del">Remove</button>`; }
    else { const a = this.pinWorld(s.wire.a), b = this.pinWorld(s.wire.b); p = a.clone().lerp(b, 0.5); p.y += 30; el.innerHTML = `<span>Wire</span>${Object.entries(WIRE).map(([k, c]) => `<button class="lab-sw${s.wire.color === k ? ' on' : ''}" data-lab="wcolor" data-v="${k}" style="--c:${c}" aria-label="${k}"></button>`).join('')}<button data-lab="del">Remove</button>`; }
    this._selAnchor = p; this._placeSel(); el.hidden = false;
  }
  _placeSel() {
    if (!this._selAnchor || this.el.sel.hidden && !this.sel) return; const v = this._selAnchor.clone().project(this.camera), w = this.el.stage.clientWidth, h = this.el.stage.clientHeight;
    const x = clamp((v.x + 1) / 2 * w, 140, w - 140), y = clamp((1 - v.y) / 2 * h - 46, 8, h - 50); this.el.sel.style.left = x + 'px'; this.el.sel.style.top = y + 'px';
  }
  _tipPin(p) {
    const el = this.el.tip; const name = p.item.def.alias?.[p.n] ? `${p.n} (${p.item.def.alias[p.n]})` : p.n;
    let live = '';
    if (this.running) { const v = this._pinV(p); live = `<i>${fmtV(v.rel)}${v.refName ? ' vs ' + esc(v.refName) : ''}</i>`; }
    const others = this.netPins(p).filter(q => q.item !== p.item).length;
    el.innerHTML = `<b class="k-${p.kind === 'rail+' ? 'pwr' : p.kind === 'rail-' ? 'gnd' : p.kind}">${esc(name)}</b><span>${esc(p.item.name)}</span><i>${esc(this._pinFn(p))}</i>${live}${others ? `<i>Connected to ${others} other pin${others > 1 ? 's' : ''}</i>` : ''}`;
    el.hidden = false; const w = this.el.stage.clientWidth; el.style.left = Math.min(w - 240, this.px + 16) + 'px'; el.style.top = Math.max(6, this.py - 10) + 'px';
  }
  _pinFn(p) {
    if (p.fn) return p.fn;
    if (p.hole) { const m = /^([A-J])(\d+)$/.exec(p.n); return m ? `Column ${m[2]}: joined to holes ${'ABCDE'.includes(m[1]) ? 'A–E' : 'F–J'} of the same column.` : 'Power rail: every hole along this line is joined.'; }
    const b = p.item.def.board, n = p.n.toUpperCase(), al = p.item.def.alias?.[p.n];
    if (b) {
      if (p.kind === 'gnd') return 'Ground — the 0 V reference every part must share.';
      if (/^(5V|VBUS|IOREF)$/.test(n)) return '5 V out (from USB). For 5 V sensors and modules.';
      if (/3V3|3\.3/.test(n)) return '3.3 V out from the on-board regulator.';
      if (/VIN|RAW|VSYS/.test(n)) return 'Raw power input (7–12 V on most boards) to run without USB.';
      if (/RST|RESET|^R$|RUN|^EN$/.test(n)) return 'Reset / enable: pull LOW to restart the chip.';
      if (b.inputOnly.includes(p.n)) return 'Input only (no output driver).';
      const pwm = b.pwm.length ? b.pwm.includes(p.n) : true;
      const kind = p.kind === 'ana' ? `Analog input (${b.bits}-bit, 0–${b.logic} V) or digital I/O` : `Digital I/O at ${b.logic} V`;
      return `${kind}${pwm && p.kind !== 'ana' ? ' · PWM ~' : ''}${al ? ` · ${al}` : ''}. Click to drive it.`;
    }
    return `${KIND_NAME[p.kind] ?? 'Pin'}${al ? ` · ${al}` : ''}`;
  }
  _pinV(p) {
    if (!this.sim) return { rel: 0 };
    const nv = (q) => { const n = this.nodeOfNet?.get(this.netOf(q)); return n ? this.vAvg[n] : 0; };
    const g = p.item.pins.find(q => q.kind === 'gnd') || this.items.find(i => i.def.board)?.pins.find(q => q.kind === 'gnd');
    return { rel: nv(p) - (g ? nv(g) : 0), refName: g ? `${g.item === p.item ? '' : g.item.name + ' '}${g.n}` : null };
  }
  _setDrive(key, mode) {
    if (mode === 'off') this.drive.delete(key); else { const d = this.drive.get(key) || {}; d.mode = mode; this.drive.set(key, d); }
    this.needPWM = [...this.drive.values()].some(d => ['pwm', 'tone', 'servo'].includes(d.mode));
    if (this.running) { const [id, idx] = key.split(':'); const it = this._item(+id); if (it) this._log(it.name, `${idx === 'led' ? 'built-in LED' : it.pins[+idx].n} → ${mode === 'off' ? 'released (input)' : this._driveText(this.drive.get(key))}`); }
    this._renderSide(); this._commit();
  }

  // ───────────────────────── side panel / palette / controls ─────────────────────────
  _renderPalette() {
    const cats = CATEGORIES.map(([c, sub]) => {
      const ps = PARTS.filter(p => p.cat === c); if (!ps.length) return '';
      return `<section data-cat="${esc(c)}"><h4><button data-lab="cat"><span>${esc(c)}</span><small>${ps.length}</small></button></h4><p class="lab-catsub">${esc(sub)}</p>${ps.map(p => `<button class="lab-part" data-lab="add" data-v="${p.id}" data-q="${esc((p.name + ' ' + p.blurb + ' ' + p.cat + ' ' + (p.about || '')).toLowerCase())}" title="${esc(p.about || '')}"><i data-thumb="${p.id}" style="--c:${CAT_COLOR[p.cat]}"></i><span><b>${esc(p.name)}</b><small>${esc(p.blurb || '')}</small></span></button>`).join('')}</section>`;
    }).join('');
    this.el.palette.innerHTML = `<div class="lab-search-wrap"><input class="lab-search" type="search" placeholder="Search ${PARTS.length} parts…" aria-label="Search parts"></div>${cats}
      <div class="lab-pal-foot"><button class="lab-btn lab-clear" data-lab="clear">Clear the bench</button><div class="lab-row"><button class="lab-btn" data-lab="save">Save file</button><button class="lab-btn" data-lab="open">Open file</button></div><input class="lab-file" type="file" accept=".json,application/json" hidden></div>`;
  }
  _filterPalette(q) {
    q = q.trim().toLowerCase();
    for (const s of this.el.palette.querySelectorAll('section')) { let any = 0; for (const b of s.querySelectorAll('.lab-part')) { const on = !q || q.split(/\s+/).every(w => b.dataset.q.includes(w)); b.hidden = !on; any += on; } s.hidden = !any; if (q) s.classList.remove('shut'); }
  }
  _renderControls() {
    const rows = [];
    for (const it of this.items) {
      for (const c of it.def.controls || []) {
        const v = it.state[c.key] ?? c.def, id = it.id, lab = `${esc(it.name)} · ${esc(c.label)}`;
        if (c.type === 'press') rows.push(`<label><span>${lab}</span><button class="lab-press" data-press="${id}" data-key="${c.key}">Hold</button></label>`);
        else if (c.type === 'toggle') rows.push(`<label class="lab-check"><input type="checkbox" data-ctl="${id}" data-key="${c.key}" ${v ? 'checked' : ''}><span>${lab}</span></label>`);
        else if (c.type === 'select') rows.push(`<label><span>${lab}</span><select data-ctl="${id}" data-key="${c.key}">${c.options.map(([k, t]) => `<option value="${k}" ${String(k) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`);
        else if (c.type === 'text') rows.push(`<label><span>${lab}</span><input type="text" maxlength="24" data-ctl="${id}" data-key="${c.key}" value="${esc(v ?? '')}"></label>`);
        else if (c.type === 'buttons') rows.push(`<label><span>${lab}</span><div class="lab-btnrow">${c.buttons.map(([k, t]) => `<button data-lab="btn" data-id="${id}" data-v="${k}">${esc(t)}</button>`).join('')}</div></label>`);
        else if (c.type === 'keypad') rows.push(`<label><span>${lab}</span><div class="lab-keypad">${c.keys.map(k => `<button class="lab-press" data-press="${id}" data-key="${c.key}" data-val="${esc(k)}">${esc(k)}</button>`).join('')}</div></label>`);
        else { const step = c.step ?? (c.max - c.min) / 200; rows.push(`<label><span>${lab}</span><input type="range" min="${c.min}" max="${c.max}" step="${step}" value="${v}" data-ctl="${id}" data-key="${c.key}"><output>${this._fmtCtl(it, c.key)}</output></label>`); }
      }
    }
    const el = this.el.controls; el.hidden = !rows.length;
    el.innerHTML = rows.length ? `<h5><button data-lab="ctl-collapse">Try it <small>${rows.length}</small><em>${this.ctlShut ? 'show' : 'hide'}</em></button></h5>${this.ctlShut ? '' : `<div class="lab-ctl-body">${rows.join('')}</div>`}` : '';
  }
  _bar() {
    const r = this.el.run; r.textContent = this.running ? 'Stop' : 'Run'; r.classList.toggle('is-stop', this.running); r.classList.toggle('is-ready', !this.running && this.items.length > 0);
    this.el.undo.disabled = this.hpos <= 0; this.el.redo.disabled = this.hpos >= this.hist.length - 1;
    if (!this.running) this.el.stat.textContent = this.items.length ? ` · ${this.items.length} part${this.items.length > 1 ? 's' : ''}, ${this.wires.length} wire${this.wires.length !== 1 ? 's' : ''}` : '';
  }
  _renderSide() {
    const tabs = [['bench', 'Bench'], ['serial', 'Serial' + (this.serial.length ? ` <small>${this.serial.length}</small>` : '')], ['bom', 'Parts list']];
    let h = `<div class="lab-tabs">${tabs.map(t => `<button data-lab="tab" data-v="${t[0]}" class="${this.tab === t[0] ? 'on' : ''}">${t[1]}</button>`).join('')}</div><div class="lab-pane">`;
    if (this.tab === 'bench') h += this._benchPane();
    else if (this.tab === 'serial') h += `<div class="lab-serial-head"><h6>Serial monitor</h6><button class="lab-link" data-lab="clear-serial">Clear</button></div><div class="lab-serial">${this.serial.length ? this.serial.map(l => `<div><i>${l.t.toFixed(1)}s</i><b>${esc(l.who)}</b><span>${esc(l.text)}</span></div>`).join('') : `<p class="lab-muted">${this.running ? 'Waiting for output…' : 'Press Run to see what the boards and modules report.'}</p>`}</div>`;
    else h += this._bomPane();
    this.el.side.innerHTML = h + '</div>';
    if (this.tab === 'serial') { const s = this.el.side.querySelector('.lab-serial'); if (s) s.scrollTop = s.scrollHeight; }
    this._sideDirty = false;
  }
  _benchPane() {
    let h = '';
    const pin = this.selPin && this.items.includes(this.selPin.item) ? this.selPin : null, it = this.sel?.item;
    if (!pin && !it) h += `<p class="lab-goal">Free build</p><p class="lab-intro">Add any parts from the left, wire pin to pin, then press Run. Click a board pin to drive it HIGH, LOW, blinking, PWM, a tone or servo pulses — and watch everything connected react. Drop parts onto a breadboard and their legs plug in.</p>`;
    const msgs = [...this.erc.map(e => ({ ...e, static: true })), ...(this.running ? [...this.diag.values()] : [])];
    if (msgs.length) h += msgs.map(e => `<p class="lab-erc ${e.sev}">${e.item ? `<b>${esc(e.item)}</b> ` : ''}${esc(e.msg)}</p>`).join('');
    else if (this.wires.length || this.items.some(i => i.plugs.size)) h += `<p class="lab-erc ok">${this.running ? 'Running — no electrical problems found.' : 'No wiring problems found. Press Run to power it up.'}</p>`;
    if (pin) h += this._pinCard(pin);
    if (it) h += this._itemCard(it);
    if (!pin && !it) h += `<h6>How to use the bench</h6><ul class="lab-learn"><li><b>Add</b> a part: click it in the list (search at the top).</li><li><b>Move</b>: drag it. <b>Rotate</b>: R or double-click. <b>Delete</b>: ⌫.</li><li><b>Wire</b>: click a pin, then another pin. Click a wire to recolour or remove it.</li><li><b>Breadboard</b>: drop parts so their legs line up with holes — they plug in.</li><li><b>Camera</b>: drag empty space to orbit, right-drag to pan, scroll to zoom.</li><li><b>Run</b> powers everything. Boards are powered over USB.</li><li><b>Undo</b>: ⌘Z / Ctrl+Z. Your bench is saved in this browser automatically.</li></ul>`;
    h += `<p class="lab-muted">${this.items.length} part(s) · ${this.wires.length} wire(s)</p>`;
    return h;
  }
  _pinCard(pin) {
    const it = pin.item, b = it.def.board, d = this.drive.get(pin.key);
    const gp = b && !['pwr', 'gnd', 'nc', 'ctl'].includes(pin.kind) && !b.inputOnly.includes(pin.n);
    let live = '';
    if (this.running) { const v = this._pinV(pin), L = b?.logic ?? 5; live = `<p class="lab-live"><b>${fmtV(v.rel)}</b>${v.refName ? ` vs ${esc(v.refName)}` : ''}${b ? ` · digitalRead <b>${v.rel > L * 0.6 ? 'HIGH' : v.rel < L * 0.3 ? 'LOW' : '??'}</b>${pin.kind === 'ana' ? ` · analogRead <b>${Math.round(clamp(v.rel / L, 0, 1) * (2 ** b.bits - 1))}</b>` : ''}` : ''}</p>`;
      const e = it.gpio?.find(g => g.pin.key === pin.key); if (e && d) live += `<p class="lab-muted">Pin current: ${fmtI(Math.abs(e.iAvg || 0))}</p>`; }
    const conn = this.netPins(pin).filter(q => q.item !== it);
    const name = it.def.alias?.[pin.n] ? `${pin.n} · ${it.def.alias[pin.n]}` : pin.n;
    return `<div class="lab-pin"><b class="k-${pin.kind === 'rail+' ? 'pwr' : pin.kind === 'rail-' ? 'gnd' : pin.kind}">${esc(name)}</b><span>${esc(it.name)}</span><p>${esc(this._pinFn(pin))}</p>${live}
      ${gp ? this._driveUI(pin.key, d) : ''}
      ${conn.length ? `<p class="lab-conn"><small>Connected to</small>${conn.slice(0, 12).map(q => `<button class="lab-chip" data-lab="pin-go" data-v="${q.item.id}:${q.idx}">${esc(q.item.name)} <em>${esc(q.n)}</em></button>`).join('')}${conn.length > 12 ? ` <small>+${conn.length - 12} more</small>` : ''}</p>` : '<p class="lab-muted">Not connected to anything yet.</p>'}</div>`;
  }
  _driveUI(key, d) {
    const m = d?.mode || 'off';
    const sl = (k, min, max, step, def) => `<label class="lab-dsl"><input type="range" min="${min}" max="${max}" step="${step}" value="${d?.[k] ?? def}" data-key="${key}" data-dparam="${k}"><output data-for="${k}">${this._fmtDrive({ ...d, [k]: d?.[k] ?? def }, k)}</output></label>`;
    return `<div class="lab-drive"><small>Drive this pin</small>${DRIVES.map(([k, t]) => `<button data-lab="drive" data-key="${key}" data-v="${k}" class="${m === k ? 'on' : ''}">${t}</button>`).join('')}
      ${m === 'pwm' ? sl('duty', 0, 1, 0.01, 0.5) : m === 'tone' ? sl('hz', 50, 4000, 1, 440) : m === 'servo' ? sl('angle', 0, 180, 1, 90) : m === 'blink' ? sl('rate', 0.2, 10, 0.1, 1) : ''}</div>`;
  }
  _itemCard(it) {
    const d = it.def, b = d.board;
    let h = `<div class="lab-pin lab-item"><b class="lab-iname">${esc(it.name)}</b><p>${esc(d.about || d.blurb || '')}</p>`;
    if (b) h += `<p class="lab-muted">${esc(b.chip || '')}${b.mhz ? ` · ${b.mhz >= 1000 ? b.mhz / 1000 + ' GHz' : b.mhz + ' MHz'}` : ''} · ${b.logic} V logic · ${b.imax} mA per pin max${b.power === 'usb' ? ' · powered over USB' : ' · powered from its VCC pin'}</p>`;
    if (b?.led) h += `<h6>Built-in LED (${esc(b.led.pin)})</h6>${this._driveUI(b.led.internal ? `${it.id}:led` : it.pinByName[b.led.pin].key, this.drive.get(b.led.internal ? `${it.id}:led` : it.pinByName[b.led.pin]?.key))}`;
    for (const o of d.opts || []) h += `<label class="lab-prop"><span>${esc(o.label)}</span><select data-opt="${it.id}" data-key="${o.key}">${o.options.map(([k, t]) => `<option value="${k}" ${String(k) === String(it.opts[o.key]) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
    if (it.damaged) h += `<p class="lab-erc err">${esc(it.damaged)}</p>`;
    if (it.plugs.size) h += `<p class="lab-muted">Plugged into ${esc(it.plugBB?.name || 'a breadboard')} (${it.plugs.size} legs).</p>`;
    const pins = it.def.breadboard ? [] : it.pins;
    if (pins.length && pins.length <= 48) h += `<h6>Pins</h6><p class="lab-conn">${pins.map(p => { const c = this.netPins(p).some(q => q.item !== it); return `<button class="lab-chip${c ? ' is-on' : ''}" data-lab="pin-go" data-v="${it.id}:${p.idx}"><span class="k-${p.kind}"></span>${esc(p.n)}</button>`; }).join('')}</p>`;
    h += `<p class="lab-muted">≈ $${d.price ?? '—'} · <kbd>R</kbd> rotate · <kbd>⌫</kbd> remove</p></div>`;
    return h;
  }
  _bomPane() {
    const groups = new Map(); for (const it of this.items) { const k = it.def.title?.(it) ?? it.def.name; const g = groups.get(k) || { n: 0, def: it.def }; g.n++; groups.set(k, g); }
    if (!groups.size) return '<p class="lab-goal">Parts list</p><p class="lab-muted">Nothing on the bench yet. Everything you add shows up here as a shopping list.</p>';
    let total = 0; const rows = [...groups].sort((a, b) => CATEGORIES.findIndex(c => c[0] === a[1].def.cat) - CATEGORIES.findIndex(c => c[0] === b[1].def.cat)).map(([name, g]) => { const p = (g.def.price || 0) * g.n; total += g.def.cat === 'Instruments' ? 0 : p; return `<tr><td>${g.n}×</td><td>${esc(name)}<small>${esc(g.def.cat)}</small></td><td>${g.def.price ? '$' + p.toFixed(2) : '—'}</td></tr>`; }).join('');
    return `<p class="lab-goal">Parts list</p><p class="lab-muted">What you’d need to build this for real (typical street prices).</p><table class="lab-bom">${rows}<tr><td></td><td>Jumper wires</td><td>${this.wires.length}</td></tr><tr class="tot"><td></td><td>Parts total (excl. instruments)</td><td>$${total.toFixed(2)}</td></tr></table><button class="lab-btn" data-lab="copy-bom">Copy list</button>`;
  }
  _bomText() { const m = new Map(); for (const it of this.items) { const k = it.def.title?.(it) ?? it.def.name; m.set(k, (m.get(k) || 0) + 1); } return [...m].map(([k, n]) => `${n} × ${k}`).join('\n') + `\n${this.wires.length} × jumper wire`; }
  _hint(t, warn) { this.el.hint.textContent = t; this.el.hint.classList.toggle('warn', !!warn); clearTimeout(this._ht); if (t) this._ht = setTimeout(() => { if (this.el.hint.textContent === t) this.el.hint.textContent = this.pending ? this.el.hint.textContent : ''; }, 7000); }

  // ───────────────────────── persistence + undo ─────────────────────────
  serialize() {
    return { v: 1, items: this.items.map(i => ({ id: i.id, type: i.type, x: +i.x.toFixed(2), z: +i.z.toFixed(2), rot: i.rot, opts: i.opts, state: pickState(i) })),
      wires: this.wires.map(w => ({ a: [w.a.item.id, w.a.idx], b: [w.b.item.id, w.b.idx], c: w.color })), drive: [...this.drive] };
  }
  _snapshotJSON() { return JSON.stringify(this.serialize()); }
  load(data, keepHistory) {
    if (!data || !Array.isArray(data.items)) throw new Error('bad file');
    const wasRunning = this.running; this.stop();
    for (const it of [...this.items]) this.removeItem(it, true);
    this.drive = new Map(data.drive || []);
    const bbFirst = [...data.items].sort((a, b) => (PART_BY_ID[b.type]?.breadboard ? 1 : 0) - (PART_BY_ID[a.type]?.breadboard ? 1 : 0));
    for (const s of bbFirst) this.addItem(s.type, s, false);
    for (const w of data.wires || []) { const A = this._item(w.a[0])?.pins[w.a[1]], Bp = this._item(w.b[0])?.pins[w.b[1]]; if (A && Bp) this.addWire(A, Bp, w.c, true); }
    this._changed(false); if (!keepHistory) this._frameAll(false); if (wasRunning && keepHistory) this.run();
  }
  _commit() {
    const s = this._snapshotJSON(); if (this.hist[this.hpos] === s) return;
    this.hist = this.hist.slice(0, this.hpos + 1); this.hist.push(s); if (this.hist.length > 100) this.hist.shift(); this.hpos = this.hist.length - 1; this._save(); this._bar();
  }
  undo() { if (this.hpos <= 0) return; this.hpos--; this.load(JSON.parse(this.hist[this.hpos]), true); this._save(); this._bar(); this._hint('Undone.'); }
  redo() { if (this.hpos >= this.hist.length - 1) return; this.hpos++; this.load(JSON.parse(this.hist[this.hpos]), true); this._save(); this._bar(); this._hint('Redone.'); }
  _save() { clearTimeout(this._st); this._st = setTimeout(() => { try { localStorage.setItem(STORE, this._snapshotJSON()); } catch {} }, 250); }
  _restore() {
    let data = null; try { data = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch {}
    if (data?.items?.length) { try { this.load(data); this._hint('Welcome back — your bench is as you left it.'); } catch (e) { console.warn(e); } }
    else { this._frameAll(false); this._hint('Pick parts on the left, then click a pin to start a wire.'); }
    this.hist = [this._snapshotJSON()]; this.hpos = 0; this._bar();
  }
  _exportFile() {
    const json = JSON.stringify(this.serialize(), null, 1); let framed = true; try { framed = window.top !== window; } catch {}
    if (framed) { // embedded pages can't start downloads, so hand the bench over as text instead
      const done = () => this._hint('Bench copied as text. Paste it into a file named bench.json; Open file loads it back.');
      try { navigator.clipboard.writeText(json).then(done, () => this._hint('Copying was blocked here. Use the downloaded copy of the workbench to save files.', true)); } catch { this._hint('Copying was blocked here.', true); }
      return;
    }
    const blob = new Blob([json], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `bench-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ───────────────────────── keyboard ─────────────────────────
  _events() {
    window.addEventListener('keydown', (e) => {
      if (e.target.closest('input, textarea, select')) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? this.redo() : this.undo(); return; }
      if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); this.redo(); return; }
      if (mod) return;
      if (e.key === 'Escape') { if (this.pending) this._cancelWire(); else if (this.el.lab.classList.contains('lab-max') && !this.sel) this._toggleFull(false); else this._select(null); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && this.sel) { e.preventDefault(); this._deleteSel(); }
      else if (e.key.toLowerCase() === 'r' && this.sel?.item) this.rotateItem(this.sel.item);
      else if (e.key.toLowerCase() === 'd' && this.sel?.item) this.duplicateItem(this.sel.item);
      else if (e.key === ' ' && e.target === document.body && this.el.lab.classList.contains('lab-max')) { e.preventDefault(); this.running ? this.stop() : this.run(); }
    });
  }

  // ───────────────────────── thumbnails ─────────────────────────
  _thumbs() {
    const W = 116, H = 84; let r;
    try { r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); } catch { return; }
    r.setSize(W, H); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping;
    const scene = new THREE.Scene(); scene.environment = this.scene.environment; scene.add(new THREE.HemisphereLight('#fff', '#888', 0.9)); const dl = new THREE.DirectionalLight('#fff', 1.4); dl.position.set(-1, 3, 2); scene.add(dl);
    const cam = new THREE.PerspectiveCamera(28, W / H, 1, 5000);
    const queue = [...PARTS]; const cache = {};
    const next = () => {
      for (let n = 0; n < 3 && queue.length; n++) {
        const def = queue.shift();
        try {
          const it = { opts: this._defaults(def), state: this._stateDefaults(def) };
          const built = def.build ? def.build(it) : B.buildModule(def.look); const g = built.group; scene.add(g);
          const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()), rad = Math.max(s.x, s.y * 1.2, s.z) * 0.62 + 2;
          const dist = rad / Math.tan(THREE.MathUtils.degToRad(14)); cam.position.set(c.x + dist * 0.15, c.y + dist * 0.62, c.z + dist * 0.78); cam.lookAt(c);
          r.render(scene, cam); cache[def.id] = r.domElement.toDataURL('image/png'); scene.remove(g); disposeGroup(g);
          for (const i of this.root.querySelectorAll(`[data-thumb="${def.id}"]`)) { i.style.backgroundImage = `url(${cache[def.id]})`; i.classList.add('has-img'); }
        } catch (e) { console.warn('thumb', def.id, e); }
      }
      if (queue.length) setTimeout(next, 16); else { r.dispose(); r.forceContextLoss?.(); }
    };
    next();
  }

  // ───────────────────────── frame ─────────────────────────
  _frame(now) {
    requestAnimationFrame((t) => this._frame(t));
    const dt = Math.min(0.05, ((now - (this._last ?? now)) / 1000) || 0.016); this._last = now;
    if (this.camAnim) { const a = this.camAnim; a.k = Math.min(1, a.k + dt * 2.4); const e = 1 - Math.pow(1 - a.k, 3); this.camera.position.lerpVectors(a.from, a.to, e); this.controls.target.lerpVectors(a.t0, a.t1, e); if (a.k >= 1) this.camAnim = null; }
    this.controls.update();
    if (this.running && this.sim) { try { this._simFrame(dt); } catch (e) { console.error(e); this._log('bench', 'Simulation error: ' + e.message); this.stop(); } }
    this._frameItems(dt);
    for (const s of [...this.fxLayer.children]) { s.userData.life -= dt; s.position.y += s.userData.v * dt; s.material.opacity = Math.max(0, s.userData.life / 1.6 * 0.5); const k = 10 + (1.6 - s.userData.life) * 14; s.scale.set(k, k, 1); if (s.userData.life <= 0) { this.fxLayer.remove(s); s.material.dispose(); } }
    if (this.sel) this._placeSel();
    if (this._sideDirty && (now - (this._sideAt || 0) > 350)) { this._sideAt = now; const act = document.activeElement; if (!(act && this.el.side.contains(act) && act.matches('input,select'))) this._renderSide(); }
    if (this.running && this.selPin && now - (this._pinAt || 0) > 300 && !this._sideDirty) { this._pinAt = now; const live = this.el.side.querySelector('.lab-live'); if (live) { const tmp = document.createElement('div'); tmp.innerHTML = this._pinCard(this.selPin); const nl = tmp.querySelector('.lab-live'); if (nl) live.innerHTML = nl.innerHTML; } }
    if (this.running && this.hover?.pin && !this.drag && now - (this._tipAt || 0) > 250) { this._tipAt = now; this._tipPin(this.hover.pin); }
    this.renderer.render(this.scene, this.camera);
  }
}

// ───────────────────────── frame context handed to each part ─────────────────────────
function makeFrameCtx(bench) {
  const F = {
    set(it, dt, running) { this.it = it; this.dt = dt; this.running = running; this.t = bench.simT ?? 0; it._every ||= {}; it._once ||= {}; it._tone = 0; },
    _node(pin) { const p = typeof pin === 'string' ? this.it.pinByName[pin] : pin; if (!p || !bench.nodeOfNet) return 0; return bench.nodeOfNet.get(bench.netOf(p)) || 0; },
    v(pin) { if (!this.running) return 0; const n = this._node(pin); return n ? bench.vAvg[n] : 0; },
    vd(a, b) { return this.v(a) - this.v(b); },
    i(el) { return this.running && el ? el.iAvg || 0 : 0; },
    iq(el) { return Math.abs(this.i(el)); },
    iOf(k) { const els = this.it.els || []; const e = typeof k === 'number' ? els[k] : els.find(x => x instanceof SIM.Source); return this.i(e); },
    net(pin) { const p = this.it.pinByName[pin]; return p ? bench.netPins(p) : []; },
    wired(pin) { const p = this.it.pinByName[pin]; return !!p && bench.netPins(p).some(q => q.item !== this.it); },
    sameNet(a, b) { const pa = this.it.pinByName[a], pb = this.it.pinByName[b]; return !!pa && !!pb && bench.netOf(pa) === bench.netOf(pb); },
    toBoard(pin) { const ps = this.net(pin).filter(q => q.item !== this.it && q.item.def.board); const g = ps.find(q => !['pwr', 'gnd'].includes(q.kind)) || ps[0]; return g ? { item: g.item, pin: g } : null; },
    toBoardDirect(pin) { return this.toBoard(pin); },
    busCheck(p, bp) {
      if (!this.running) return; const al = `${bp.pin.n} ${bp.item.def.alias?.[bp.pin.n] ?? ''}`.toUpperCase(), P = p.toUpperCase();
      if (P === 'SDA' || P === 'SCL') { if (!al.includes(P)) { const want = bp.item.pins.find(q => `${q.n} ${bp.item.def.alias?.[q.n] ?? ''}`.toUpperCase().includes(P)); if (want) this.warn('bus' + P, `${P} goes to ${bp.pin.n}, but the hardware I²C ${P} pin on ${bp.item.name} is ${want.n}.`); } }
      if (/^TXD?$/.test(P) && /\bTX|TXD/.test(al) && !/RX/.test(al)) this.warn('uart' + P, `${this.it.name} ${p} is wired to ${bp.pin.n} — TX must go to RX (cross the wires).`);
      if (/^RXD?$/.test(P) && /\bRX|RXD/.test(al) && !/TX/.test(al)) this.warn('uart' + P, `${this.it.name} ${p} is wired to ${bp.pin.n} — RX must come from the other side’s TX.`);
      if (bp.item.def.board?.logic === 5 && this.it.def.vspec && this.it.def.vspec.vmax < 4 && !this._lvlWarned) this.warn('lvl', `${this.it.name} is a 3.3 V part with signals from a 5 V board — most need a level shifter on the data lines.`);
    },
    tag(pin) { const p = this.it.pinByName[pin]; return (p && bench.tags.get(bench.netOf(p))) || {}; },
    setTagOn(pin, t) { const p = this.it.pinByName[pin]; if (!p || !this.running) return; const n = bench.netOf(p); bench.nextTags.set(n, { ...(bench.nextTags.get(n) || {}), ...t }); },
    freqOf(pin) { const t = this.tag(pin); if (t.freq != null && !(t.pwm != null && (t.pwm <= 0 || t.pwm >= 1))) return t.freq; const n = this._node(pin); return n && this.running ? bench.edgeRate[n] || 0 : 0; },
    toneAcross(a, b) { if (!this.running) return 0; const ta = this.tag(a), tb = this.tag(b); if (ta.tone) return ta.tone; if (tb.tone) return tb.tone; const f = this.freqOf(a) || this.freqOf(b); return f > 15 ? f : 0; },
    benchNoise() { return bench._noiseLevel || 0; },
    pullup(pin, vccPin) { const n1 = bench.netOf(this.it.pinByName[pin]), n2 = bench.netOf(this.it.pinByName[vccPin]); return bench.items.some(o => o.type === 'res' && o.opts.ohms >= 1e3 && o.opts.ohms <= 22e3 && o.pins.some(p => bench.netOf(p) === n1) && o.pins.some(p => bench.netOf(p) === n2)) || this.net(pin).some(q => q.item !== this.it && q.item.def.vspec); },
    countOf(type) { return bench.items.filter(i => i.type === type).length; },
    sharesGround(gpin) { const boards = bench.items.filter(i => i.def.board); if (!boards.length) return true; const n = bench.netOf(this.it.pinByName[gpin]); return boards.some(b => b.pins.some(p => p.kind === 'gnd' && bench.netOf(p) === n)); },
    hasFlyback(a, b) { const na = bench.netOf(this.it.pinByName[a]), nb = bench.netOf(this.it.pinByName[b]); return bench.items.some(o => ['d4007', 'd5819'].includes(o.type) && bench.netOf(o.pinByName.K) === na && bench.netOf(o.pinByName.A) === nb); },
    circuitPowered(a, b) { return [a, b].some(p => this.net(p).some(q => q.item !== this.it && (q.item.def.board || /^(bat9|aa4|aa2|coin|li18650|lipo|wall12|usb5|psu)$/.test(q.item.type)) && q.kind === 'pwr')); },
    sameNetAsPower(a, b) { const src = (q) => q.item !== this.it && (q.item.def.board || /^(bat9|aa4|aa2|coin|li18650|lipo|wall12|usb5|psu)$/.test(q.item.type)); return this.net(a).some(q => src(q) && (q.kind === 'pwr' || q.n === '+')) && this.net(b).some(q => src(q) && (q.kind === 'gnd' || q.n === '−')); },
    lamp(name, level, color) { B.setLamp(this.it.parts.lamps?.[name], this.running ? level : 0, color); },
    knob(name, v) { const k = this.it.parts.knobs?.[name]; if (k) k.rotation.y = (0.5 - v) * 4.7; },
    press(name, down) { const b = this.it.parts.buttons?.[name]; if (b) b.mesh.position.y = b.y - (down ? 0.9 : 0); },
    lever(name, on) { const l = this.it.parts.levers?.[name]; if (l) { if (l.toggle) l.mesh.rotation.z = on ? -0.35 : 0.35; else if (l.mesh.geometry.parameters?.width > 10) l.mesh.rotation.z = on ? 0.02 : 0.12; else l.mesh.position.x = on ? 1.6 : -1.6; } },
    spin(name, axis, speed) { const o = this.it.parts[name] || this.it.parts.named?.[name]; if (o && this.running) o.rotation[axis] += speed * this.dt; },
    screen() { return this.it.parts.screen || null; },
    tone(hz) { this.it._tone = this.running ? hz : 0; bench._tone(this.it.id, this.running ? hz : 0); },
    hum(hz, vol) { bench._hum(this.it.id, this.running ? hz : 0, vol); },
    click() { if (this.running) bench._click(); },
    smoke() { if (this.running && Math.random() < this.dt * 6) bench._smoke(this.it); },
    log(text) { if (this.running) bench._log(this.it.name, text); },
    every(sec) { if (!this.running) return false; const k = 'e' + sec, last = this.it._every[k] ?? -1e9; if (this.t - last >= sec) { this.it._every[k] = this.t; return true; } return false; },
    once(key) { if (!this.running || this.it._once[key]) return false; this.it._once[key] = true; return true; },
    warn(key, msg) { if (this.running) bench.diagNow.set(this.it.id + ':' + key, { sev: 'warn', msg, item: this.it.name }); },
    err(key, msg) { if (this.running) bench.diagNow.set(this.it.id + ':' + key, { sev: 'err', msg, item: this.it.name }); },
    damage(msg) {
      if (!this.running) return; const it = this.it;
      if (!it.damaged) { it.damaged = msg; bench._log(it.name, '✕ ' + msg); bench._click(); for (let k = 0; k < 6; k++) bench._smoke(it); flagItem(it); bench._sideDirty = true; }
      this.err('dmg', msg);
    },
    overload(i, max, msg) { const it = this.it; if (!this.running) return; if (i > max) { it.over = (it.over || 0) + this.dt; this.warn('ovl', msg); this.smoke(); if (it.over > 0.6) this.damage(msg.replace(/It will burn out\.?/, 'It burnt out.')); } else it.over = Math.max(0, (it.over || 0) - this.dt); },
  };
  return F;
}
function flagItem(it) {
  if (it.flag) return; const c = document.createElement('canvas'); c.width = 128; c.height = 48; const g = c.getContext('2d');
  g.fillStyle = '#d93c2a'; g.beginPath(); g.roundRect(4, 4, 120, 40, 20); g.fill(); g.fillStyle = '#fff'; g.font = '700 22px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('✕ damaged', 64, 25);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false })); s.scale.set(26, 9.75, 1); s.position.y = (it.top ?? 10) + 10; s.renderOrder = 20; s.raycast = () => {}; it.group.add(s); it.flag = s;
}
function pickState(it) { const s = {}; for (const c of it.def.controls || []) if (c.type !== 'press' && c.type !== 'keypad' && it.state[c.key] != null) s[c.key] = it.state[c.key]; if (it.state.pos != null) s.pos = it.state.pos; return s; }
function disposeGroup(g) { g?.traverse?.(o => { if (o.geometry) o.geometry.dispose(); const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach(mm => { if (mm.map && mm.map.isCanvasTexture) mm.map.dispose(); if (!mm.userData?.shared && mm !== undefined) {} }); }); }

function matTexture(w, h) {
  const s = 4, c = document.createElement('canvas'); c.width = w * s; c.height = h * s; const g = c.getContext('2d');
  g.fillStyle = '#5b707e'; g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 14000; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '10,20,30'},${Math.random() * 0.05})`; g.fillRect(Math.random() * c.width, Math.random() * c.height, 2, 2); }
  for (let x = 0; x <= w; x += 10) { g.fillStyle = x % 50 === 0 ? 'rgba(235,242,246,0.38)' : 'rgba(235,242,246,0.14)'; g.fillRect(x * s - 0.5, 0, x % 50 === 0 ? 1.6 : 1, c.height); }
  for (let y = 0; y <= h; y += 10) { g.fillStyle = y % 50 === 0 ? 'rgba(235,242,246,0.38)' : 'rgba(235,242,246,0.14)'; g.fillRect(0, y * s - 0.5, c.width, y % 50 === 0 ? 1.6 : 1); }
  g.fillStyle = 'rgba(235,242,246,0.55)'; g.font = `600 ${s * 3}px ui-monospace, Consolas, monospace`;
  for (let x = 50; x < w; x += 50) g.fillText(String(x / 10) + ' cm', x * s + 3, c.height - 6);
  g.font = `600 ${s * 4}px ui-monospace, Consolas, monospace`; g.fillText('ANTI-STATIC WORK MAT · GRID 10 MM', 14, 5 * s);
  g.fillStyle = 'rgba(235,242,246,0.5)'; g.font = `700 ${s * 3.4}px system-ui`; g.fillText('⏚ ESD', c.width - 30 * s, 5 * s);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function woodTexture() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d');
  g.fillStyle = '#b98b5e'; g.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 260; i++) { const y = Math.random() * 512; g.strokeStyle = `rgba(${Math.random() < 0.5 ? '90,55,25' : '230,190,140'},${0.05 + Math.random() * 0.08})`; g.lineWidth = 1 + Math.random() * 3; g.beginPath(); g.moveTo(0, y); for (let x = 0; x <= 1024; x += 64) g.lineTo(x, y + Math.sin(x / 140 + i) * 6); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1.5, 1); return t;
}
void fmt;
