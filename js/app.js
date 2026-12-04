(async function () {
  const THREE = await import('three');
  const { TrackballControls } = await import('three/addons/controls/TrackballControls.js');
  const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
  const TK = window.makeTubeKit(THREE);
  const V3 = THREE.Vector3;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

  /* =============================== renderer =============================== */
  const host = $('#viewport');
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.1, 6000);
  // Trackball = completely free rotation: no fixed "up", the model can be turned any way (head left/right/down...)
  const controls = new TrackballControls(camera, renderer.domElement);
  controls.rotateSpeed = 2.4;
  controls.panSpeed = 0.9;
  controls.staticMoving = false;
  controls.dynamicDampingFactor = 0.14;
  controls.noZoom = true; // zoom toward the cursor is handled by our own wheel handler
  controls.minDistance = 1;
  controls.maxDistance = 2500;
  const CFG = window.PAGE_CONFIG || {};
  const FOREARM = CFG.focus === 'forearm';
  scene.add(new THREE.HemisphereLight(0xffffff, 0x3a2a2a, 0.55));
  // key light rides with the camera, so the model stays well lit from any angle (upside-down, from behind, below...)
  const key = new THREE.DirectionalLight(0xfff4ea, 1.55); key.position.set(0.45, 0.6, 1); key.target.position.set(0, 0, -1);
  camera.add(key); camera.add(key.target); scene.add(camera);
  const top = new THREE.DirectionalLight(0xfff4ea, 0.5); top.position.set(60, 90, 100); scene.add(top);
  const rim = new THREE.DirectionalLight(0xbfd8ff, 0.9); rim.position.set(-70, 40, -90); scene.add(rim);
  const fill = new THREE.DirectionalLight(0xffffff, 0.35); fill.position.set(80, -40, 20); scene.add(fill);
  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight; camera.clearViewOffset(); camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
    controls.handleResize();
  });

  /* =============================== textures =============================== */
  function canvasTex(w, h, draw, srgb) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }
  // muscle fibre striations: lines run along the tube (u axis)
  const fibre = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#d9d9d9'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y++) {
      const v = 175 + Math.random() * 80;
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.globalAlpha = 0.55;
      g.fillRect(0, y, w, 1);
      if (Math.random() < 0.22) { g.globalAlpha = 0.35; g.fillStyle = '#6a6a6a'; g.fillRect(0, y, w, 1); }
    }
    g.globalAlpha = 0.12;
    for (let i = 0; i < 260; i++) { g.fillStyle = Math.random() < 0.5 ? '#fff' : '#555'; g.fillRect(Math.random() * w, Math.random() * h, 10 + Math.random() * 60, 1); }
    g.globalAlpha = 1;
  }, true);
  const boneNoise = canvasTex(256, 256, (g, w, h) => {
    const img = g.createImageData(w, h);
    for (let i = 0; i < w * h; i++) { const v = 200 + Math.random() * 55; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0);
  });

  /* =============================== materials =============================== */
  const mats = {
    bone: new THREE.MeshStandardMaterial({ color: 0xe9ddc2, roughness: 0.62, metalness: 0, bumpMap: boneNoise, bumpScale: 0.35 }),
    cartilage: new THREE.MeshStandardMaterial({ color: 0xcfe2ea, roughness: 0.32, metalness: 0 }),
  };
  const kindMat = {
    nerve: () => new THREE.MeshStandardMaterial({ color: 0xf2cf55, roughness: 0.45, emissive: 0x332200, emissiveIntensity: 0.4 }),
    artery: () => new THREE.MeshStandardMaterial({ color: 0xd3262a, roughness: 0.35 }),
    vein: () => new THREE.MeshStandardMaterial({ color: 0x3355d0, roughness: 0.35 }),
    ligament: () => new THREE.MeshStandardMaterial({ color: 0xece6d6, roughness: 0.5, transparent: true, opacity: 0.85 }),
  };

  /* =============================== skeleton =============================== */
  const sk = window.buildSkeleton(THREE, TK, mats);
  scene.add(sk.root);
  const thoraxIds = (id) => /^(rib|cartilage|vertebra)|^sternum/.test(id);

  /* =============================== pose model =============================== */
  const DIG = [2, 3, 4, 5];
  const REST = { elFlex: 4, tCmcA: 8, tMcp: 6, tIp: 8 };
  DIG.forEach((n) => { REST['mcp' + n] = 8 + (n - 2) * 3; REST['pip' + n] = 12 + (n - 2) * 3; REST['dip' + n] = 6; });
  const LIMITS = {
    scElev: [-12, 40], scProt: [-25, 25], scUp: [-15, 60], shFlex: [-60, 180], shAbd: [-30, 180], shRot: [-90, 80],
    elFlex: [0, 145], pron: [0, 160], wrFlex: [-75, 80], wrDev: [-35, 22], tCmcF: [-20, 50], tCmcA: [-10, 60], tOpp: [0, 55], tMcp: [-10, 60], tIp: [-15, 80],
  };
  DIG.forEach((n) => { LIMITS['mcp' + n] = [-30, 90]; LIMITS['pip' + n] = [0, 110]; LIMITS['dip' + n] = [-10, 85]; LIMITS['abd' + n] = [-15, 30]; });
  LIMITS.abd3 = [-20, 20];
  const DOFS = Object.keys(LIMITS);
  const expand = (o) => {
    const r = {};
    Object.entries(o || {}).forEach(([k, v]) => {
      if (k.endsWith('*')) DIG.forEach((n) => (r[k.slice(0, -1) + n] = v)); else r[k] = v;
    });
    return r;
  };
  const withRest = (o) => Object.assign({}, REST, expand(o));
  const clampPose = (p) => { DOFS.forEach((k) => { p[k] = clamp(p[k] || 0, LIMITS[k][0], LIMITS[k][1]); }); return p; };

  const DOF_NAMES = {
    scElev: ['Scapular elevation', 'Scapular depression'], scProt: ['Scapular protraction', 'Scapular retraction'],
    scUp: ['Scapular upward rotation', 'Scapular downward rotation'], shFlex: ['Shoulder flexion', 'Shoulder extension'],
    shAbd: ['Shoulder abduction', 'Shoulder adduction'], shRot: ['Shoulder internal rotation', 'Shoulder external rotation'],
    elFlex: ['Elbow flexion', 'Elbow extension'], pron: ['Forearm pronation', 'Forearm supination'],
    wrFlex: ['Wrist flexion', 'Wrist extension'], wrDev: ['Radial deviation', 'Ulnar deviation'],
    mcp: ['MCP flexion', 'MCP extension'], pip: ['PIP flexion', 'PIP extension'], dip: ['DIP flexion', 'DIP extension'],
    abd: ['Finger abduction', 'Finger adduction'], tCmcF: ['Thumb CMC flexion', 'Thumb CMC extension'],
    tCmcA: ['Thumb palmar abduction', 'Thumb adduction'], tOpp: ['Thumb opposition', 'Thumb reposition'],
    tMcp: ['Thumb MCP flexion', 'Thumb MCP extension'], tIp: ['Thumb IP flexion', 'Thumb IP extension'],
  };
  const DIGNAME = { 2: 'index', 3: 'middle', 4: 'ring', 5: 'little' };
  function describe(act, withDeg = true) {
    const groups = {};
    Object.entries(act).forEach(([k, v]) => {
      if (!v || Math.abs(v) < 3) return;
      const m = k.match(/^(mcp|pip|dip|abd)(\d)$/);
      const base = m ? m[1] : k, dig = m ? +m[2] : null;
      const name = DOF_NAMES[base][v > 0 ? 0 : 1];
      const g = (groups[name] = groups[name] || { digits: [], val: 0 });
      if (dig) g.digits.push(dig);
      g.val = Math.max(g.val, Math.abs(v));
    });
    return Object.entries(groups).sort((a, b) => b[1].val - a[1].val).map(([n, g]) => {
      let s = n;
      if (g.digits.length) s += g.digits.length === 4 ? ' (fingers 2–5)' : ` (${g.digits.map((d) => DIGNAME[d]).join(', ')})`;
      return withDeg ? `${s} <span style="opacity:.6">≈${Math.round(g.val)}°</span>` : s;
    });
  }

  /* =============================== muscles =============================== */
  const isForearmMuscle = (m) => /^Forearm/.test(m.region);
  const MUS = FOREARM ? window.MUSCLES.filter(isForearmMuscle) : window.MUSCLES;
  if (FOREARM) {
    // only the forearm bones matter here; clear the shoulder girdle/thorax out of the way
    window.MOVEMENTS = window.MOVEMENTS.filter((mv) => ['Hand & fingers', 'Thumb', 'Wrist', 'Forearm', 'Elbow'].includes(mv.cat) &&
      mv.phases.some((ph) => Object.entries(ph.muscles).some(([id, r]) => r !== 'A' && window.MUSCLES.find((m) => m.id === id && isForearmMuscle(m)))));
  }
  const byId = {};
  const tendonCol = new THREE.Color(0xe4dccb);
  const allTubeMeshes = [];
  MUS.forEach((m, i) => {
    byId[m.id] = m;
    const h = 0.0 + ((i * 37) % 11) / 11 * 0.025;
    m.color = new THREE.Color().setHSL(h, 0.62 + ((i * 13) % 5) * 0.03, 0.36 + ((i * 7) % 6) * 0.012);
    m.colorLin = m.color.clone();
    m.mat = new THREE.MeshPhysicalMaterial({
      vertexColors: true, map: fibre, bumpMap: fibre, bumpScale: 0.6, roughness: 0.48, metalness: 0,
      clearcoat: 0.25, clearcoatRoughness: 0.45, sheen: 0.5, sheenColor: new THREE.Color(0xff9c8c), sheenRoughness: 0.5,
      transparent: true, opacity: 1, emissive: new THREE.Color(0x000000),
    });
    m.opacity = 1;
    m.act = expand(m.act);
    m.strandObjs = m.strands.map((s) => {
      const n = s.p.length;
      const tube = new TK.DynTube(clamp(10 * (n - 1) + 12, 18, 96), s.r < 0.35 ? 8 : 12);
      const mesh = new THREE.Mesh(tube.geometry, m.mat);
      mesh.userData = { kind: 'muscle', id: m.id };
      mesh.frustumCulled = false;
      scene.add(mesh);
      allTubeMeshes.push(mesh);
      return {
        tube, mesh, anchors: s.p.map((a) => sk.resolve(a)), pts: s.p.map(() => new V3()),
        r: s.r, tr: s.tr != null ? s.tr : Math.min(0.13, s.r * 0.25), bel: s.bel || [0, n - 1], sh: s.sh || 0.7, n, L0: 0,
      };
    });
  });

  /* =============================== nerves & vessels =============================== */
  const NEU = window.NEURO;
  const neuById = {};
  NEU.forEach((o) => {
    neuById[o.id] = o;
    o.mat = kindMat[o.kind]();
    o.objs = o.paths.map((p) => {
      const tube = new TK.DynTube(clamp(8 * p.length, 16, 80), 8);
      const mesh = new THREE.Mesh(tube.geometry, o.mat);
      mesh.userData = { kind: o.kind, id: o.id };
      mesh.frustumCulled = false;
      scene.add(mesh);
      return { tube, mesh, anchors: p.map((a) => sk.resolve(a)), pts: p.map(() => new V3()) };
    });
  });

  /* =============================== state =============================== */
  const state = {
    base: Object.assign({}, REST),   // manual pose (Pose tab)
    act: {}, target: {}, pulses: {},
    mode: 'explore', move: null, mt: 0, playing: true, speed: 1,
    sel: null, hover: null, isolate: false, hidden: new Set(),
    depth: 0, opacity: 1, layers: { muscles: true, bones: true, thorax: !FOREARM, nerve: false, artery: false, vein: false, ligament: true },
    head: 'up', labels: !!FOREARM, hiddenRegions: new Set(), quiz: null, fadeOthers: true, moveLabels: true,
  };
  MUS.forEach((m) => { state.act[m.id] = 0; state.target[m.id] = 0; });
  let pose = withRest({});

  /* =============================== geometry update =============================== */
  const tmpC = [1, 1, 1];
  const SHEETS = new Set(['trapU', 'trapM', 'trapL', 'rhomMaj', 'rhomMin', 'pecMajC', 'pecMajS', 'lat', 'deltA', 'deltM', 'deltP', 'infra', 'subscap', 'teresMaj', 'brachialis', 'pq', 'supinator', 'serratus', 'levator', 'supra', 'anconeus', 'op', 'odm', 'addp']);
  const spread = new V3(), tdir = new V3(), refV = new V3();
  function updateMuscle(m, a) {
    const so = m.strandObjs;
    so.forEach((s) => { for (let i = 0; i < s.n; i++) s.pts[i].copy(s.anchors[i].local).applyMatrix4(s.anchors[i].group.matrixWorld); });
    let sheet = SHEETS.has(m.id) && so.length > 1;
    if (sheet) {
      const f = so[0], l = so[so.length - 1];
      spread.subVectors(l.pts[0], f.pts[0]).add(tmpS.subVectors(l.pts[l.n - 1], f.pts[f.n - 1]));
    }
    so.forEach((s) => {
      let opts = null;
      if (sheet) {
        tdir.subVectors(s.pts[s.n - 1], s.pts[0]).normalize();
        refV.crossVectors(tdir, spread);
        if (refV.lengthSq() > 1e-6) opts = { ref: refV.normalize(), fx: 0.42, fy: 1.55 };
      }
      updateStrand(m, s, a, opts, sheet);
    });
  }
  const tmpS = new V3();
  function updateStrand(m, s, a, opts, sheet) {
    let L = 0;
    for (let i = 1; i < s.n; i++) L += s.pts[i].distanceTo(s.pts[i - 1]);
    if (!s.L0) s.L0 = L;
    const scale = clamp(Math.sqrt(s.L0 / Math.max(L, 0.1)), 0.78, 1.4) * (1 + 0.22 * a);
    const n1 = s.n - 1, b0 = s.bel[0] / n1, b1 = s.bel[1] / n1;
    const R = s.r * scale, tr = s.tr;
    const wAt = (t) => { if (t < b0 || t > b1) return 0; const x = (t - b0) / Math.max(b1 - b0, 1e-4); return sheet ? Math.pow(clamp(x / 0.06, 0, 1), 0.5) * Math.pow(clamp((1 - x) / 0.4, 0, 1), 0.8) : Math.pow(Math.sin(Math.PI * x), s.sh); };
    const col = m.color;
    s.tube.update(s.pts, (t) => tr + (R - tr) * wAt(t), (t, out) => {
      const w = wAt(t); const k = clamp((w - 0.04) / 0.3, 0, 1);
      out[0] = tendonCol.r + (col.r - tendonCol.r) * k;
      out[1] = tendonCol.g + (col.g - tendonCol.g) * k;
      out[2] = tendonCol.b + (col.b - tendonCol.b) * k;
    }, opts);
  }
  function updateGeometry() {
    MUS.forEach((m) => { if (m.visibleNow) updateMuscle(m, state.act[m.id]); });
    NEU.forEach((o) => {
      if (!o.visibleNow) return;
      o.objs.forEach((s) => {
        for (let i = 0; i < s.pts.length; i++) s.pts[i].copy(s.anchors[i].local).applyMatrix4(s.anchors[i].group.matrixWorld);
        s.tube.update(s.pts, (t) => o.r * (t > 0.92 ? 1 - (t - 0.92) * 5 : 1));
      });
    });
  }
  // compute rest lengths
  sk.applyPose(pose);
  MUS.forEach((m) => { m.visibleNow = true; updateMuscle(m, 0); });

  /* =============================== pose computation =============================== */
  function explorePose() {
    const p = Object.assign({}, state.base);
    MUS.forEach((m) => {
      const a = state.act[m.id];
      if (a > 0.001) Object.entries(m.act).forEach(([k, v]) => (p[k] = (p[k] || 0) + v * a));
    });
    return clampPose(p);
  }

  /* =============================== movements =============================== */
  const ROLE_LVL = { P: 1, S: 0.6, F: 0.45, A: 0 };
  const ROLE_COL = { P: new THREE.Color(0xff4a2a), S: new THREE.Color(0xffa31a), F: new THREE.Color(0x3a9bff), A: new THREE.Color(0x8f6bff) };
  function buildTimeline(mv) {
    const start = withRest(mv.start || {});
    const segs = [];
    let prev = start, t = 0;
    const involved = {};
    mv.phases.forEach((ph) => {
      const to = withRest(Object.assign({}, mv.start || {}, ph.to));
      clampPose(to);
      Object.entries(ph.muscles).forEach(([id, r]) => { if (!involved[id] || r === 'P') involved[id] = involved[id] && involved[id] !== 'A' && r === 'A' ? involved[id] : r; });
      const dur = 1.7;
      segs.push({ label: ph.label, from: prev, to, muscles: ph.muscles, t0: t, t1: t + dur, hold: 0.9 });
      t += dur + 0.9; prev = to;
    });
    const antag = {};
    mv.phases.forEach((ph) => Object.entries(ph.muscles).forEach(([id, r]) => { if (r === 'A') antag[id] = 'P'; }));
    segs.push({ label: 'Return to start', from: prev, to: clampPose(start), muscles: mv.phases.length > 1 ? {} : antag, ret: true, t0: t, t1: t + 1.5, hold: 0.6 });
    t += 2.1;
    return { segs, T: t, start: clampPose(start), involved };
  }
  function startMovement(mv) {
    stopQuiz();
    state.mode = 'move';
    state.move = mv;
    state.tl = buildTimeline(mv);
    state.mt = 0; state.playing = true;
    MUS.forEach((m) => (state.target[m.id] = 0));
    $('#hud').classList.remove('hidden');
    $('#hudTitle').textContent = mv.name;
    $('#hudPlay').textContent = '❚❚';
    $$('.mcard').forEach((c) => c.classList.toggle('on', c.dataset.id === mv.id));
    renderMoveDetail(mv);
    // camera
    sk.applyPose(state.tl.start);
    goView(mv.view, true);
    state.follow = mv.view;
  }
  function stopMovement() {
    if (state.mode !== 'move') return;
    state.mode = 'explore'; state.move = null; state.follow = null;
    $('#hud').classList.add('hidden');
    $('#moveDetail').classList.add('hidden');
    $$('.mcard').forEach((c) => c.classList.remove('on'));
    MUS.forEach((m) => { state.target[m.id] = 0; });
  }
  function movementFrame(dt) {
    const tl = state.tl;
    if (state.playing) state.mt = (state.mt + dt * state.speed) % tl.T;
    const t = state.mt;
    let seg = tl.segs[tl.segs.length - 1];
    for (const s of tl.segs) if (t < s.t1 + s.hold) { seg = s; break; }
    const k = ease(clamp((t - seg.t0) / (seg.t1 - seg.t0), 0, 1));
    const p = {};
    DOFS.forEach((d) => (p[d] = (seg.from[d] || 0) + ((seg.to[d] || 0) - (seg.from[d] || 0)) * k));
    // activations
    const rise = clamp((t - seg.t0) / 0.35, 0, 1);
    const relax = seg.ret ? 0.5 : 1;
    MUS.forEach((m) => {
      const r = seg.muscles[m.id];
      state.target[m.id] = r ? ROLE_LVL[r] * rise * relax : 0;
    });
    state.curSeg = seg;
    $('#hudPhase').textContent = seg.label;
    $('#hudBar').style.width = (100 * t / tl.T).toFixed(1) + '%';
    $$('#moveDetail .phase').forEach((el, i) => el.classList.toggle('cur', tl.segs[i] === seg));
    return clampPose(p);
  }

  /* =============================== visibility / materials =============================== */
  function muscleRoleNow(id) {
    if (state.mode !== 'move') return null;
    const seg = state.curSeg;
    if (seg && seg.muscles[id]) return seg.muscles[id];
    return state.tl.involved[id] ? 'I' : null;
  }
  function updateMaterials(time, dt) {
    const pulse = 0.82 + 0.18 * Math.sin(time * 6);
    MUS.forEach((m) => {
      let vis = state.layers.muscles && !state.hidden.has(m.id);
      let op = state.opacity;
      const inv = state.mode === 'move' ? state.tl.involved[m.id] : null;
      if (state.mode === 'move') {
        if (inv) { vis = state.layers.muscles; op = 1; }
        else { if (m.layer <= state.depth) vis = false; if (state.fadeOthers) op = 0.05; }
      } else if (m.layer <= state.depth && state.sel !== m.id) vis = false;
      if (state.mode !== 'move' && state.hiddenRegions.has(m.region) && state.sel !== m.id) vis = false;
      if (state.isolate && state.sel && state.sel !== m.id && state.mode !== 'move') op = 0.04;
      if (state.quiz && state.quiz.target) op = state.quiz.target === m.id ? 1 : Math.min(op, state.quiz.mode === 'find' ? op : 0.25);
      m.opacity += (op - m.opacity) * clamp(dt * 8, 0, 1);
      if (!vis) m.opacity = 0;
      m.visibleNow = vis && m.opacity > 0.01;
      const mat = m.mat;
      mat.opacity = m.opacity;
      const wantT = m.opacity < 0.995;
      if (mat.transparent !== wantT) { mat.transparent = wantT; mat.needsUpdate = true; }
      mat.depthWrite = m.opacity > 0.5;
      m.strandObjs.forEach((s) => (s.mesh.visible = m.visibleNow));
      // emissive
      const a = state.act[m.id];
      const e = mat.emissive.setRGB(0, 0, 0);
      let ei = 0;
      if (a > 0.01) {
        const role = state.mode === 'move' ? (state.curSeg && state.curSeg.muscles[m.id]) || 'P' : 'P';
        e.copy(ROLE_COL[role === 'A' ? 'P' : role] || ROLE_COL.P);
        ei = a * 0.55 * pulse;
      }
      if (state.quiz && state.quiz.target === m.id && state.quiz.mode !== 'find') { e.setRGB(1, 0.85, 0.2); ei = 0.35 * pulse; }
      if (state.sel === m.id) { if (ei < 0.2) { e.setRGB(1, 1, 1); ei = 0.16; } }
      else if (state.hover === m.id && ei < 0.1) { e.setRGB(1, 1, 1); ei = 0.1; }
      mat.emissiveIntensity = ei;
    });
    NEU.forEach((o) => {
      const vis = !!state.layers[o.kind];
      o.visibleNow = vis;
      o.objs.forEach((s) => (s.mesh.visible = vis));
      o.mat.emissiveIntensity = state.sel === o.id ? 0.6 : state.hover === o.id ? 0.35 : o.kind === 'nerve' ? 0.3 : 0;
      if (state.sel === o.id || state.hover === o.id) o.mat.emissive.setRGB(0.5, 0.5, 0.5); else o.mat.emissive.setHex(o.kind === 'nerve' ? 0x332200 : 0x000000);
    });
    Object.entries(sk.boneMeshes).forEach(([id, meshes]) => {
      const vis = thoraxIds(id) ? state.layers.thorax : FOREARM && (id === 'scapula' || id === 'clavicle') ? false : state.layers.bones;
      meshes.forEach((me) => (me.visible = vis));
    });
    mats.bone.emissive.setRGB(0, 0, 0);
  }
  // per-bone highlight: clone material on demand
  let boneHL = null;
  function setBoneHighlight(id) {
    if (boneHL) boneHL.meshes.forEach((me, i) => (me.material = boneHL.orig[i]));
    boneHL = null;
    if (!id || !sk.boneMeshes[id]) return;
    const meshes = sk.boneMeshes[id];
    boneHL = { meshes, orig: meshes.map((me) => me.material) };
    meshes.forEach((me) => { const mm = me.material.clone(); mm.emissive = new THREE.Color(0x5c8cff); mm.emissiveIntensity = 0.35; me.material = mm; });
  }

  /* =============================== camera =============================== */
  let camTween = null;
  function handCenter() { return new V3().copy(sk.frames.hand(0, 6, 0.5)).sub(sk.joints.wr.userData.pivot).applyMatrix4(sk.joints.wr.matrixWorld); }
  function wristPos() { return new V3().setFromMatrixPosition(sk.joints.wr.matrixWorld); }
  function elbowPos() { return new V3().setFromMatrixPosition(sk.joints.el.matrixWorld); }
  function shoulderPos() { return new V3().setFromMatrixPosition(sk.joints.gh.matrixWorld); }
  // the point of the arm a view is "about": followed during movements so the arm stays centred
  function followPoint(view) {
    switch (view) {
      case 'hand': return handCenter();
      case 'forearm': case 'faFront': case 'faBack': case 'faRadial': case 'faUlnar': return wristPos().lerp(elbowPos(), 0.45);
      case 'arm': return elbowPos().lerp(shoulderPos(), 0.25);
      case 'full': return shoulderPos().lerp(handCenter(), 0.42);
      case 'faWrist': return wristPos();
      case 'faElbow': return elbowPos();
      default: return null;
    }
  }
  function goView(name, keepDir) {
    let target, dir, dist;
    switch (name) {
      case 'back': target = new V3(14, -20, -4); dir = new V3(0.15, 0.05, -1); dist = 150; break;
      case 'side': target = new V3(16, -20, -2); dir = new V3(1, 0.08, 0.15); dist = 150; break;
      case 'top': target = new V3(14, -4, 0); dir = new V3(0.15, 1, 0.35); dist = 120; break;
      case 'hand': target = handCenter(); dir = new V3(0.8, 0.25, 1); dist = 46; break;
      case 'forearm': target = wristPos().lerp(elbowPos(), 0.45); dir = new V3(0.35, 0.15, 1); dist = 78; break;
      case 'arm': target = elbowPos().add(new V3(0, 4, 0)); dir = new V3(0.5, 0.15, 1); dist = 105; break;
      case 'shoulder': target = new V3(15, -2, -2); dir = new V3(0.7, 0.35, 1); dist = 70; break;
      case 'girdle': target = new V3(9, 0, -4); dir = new V3(0.25, 0.4, -1); dist = 95; break;
      case 'full': target = new V3(17, -2, -1); dir = new V3(0.35, 0.12, 1); dist = 240; break;
      case 'faFront': case 'faBack': case 'faRadial': case 'faUlnar': {
        target = wristPos().lerp(elbowPos(), 0.5);
        dir = { faFront: new V3(0.1, 0.05, 1), faBack: new V3(0.1, 0.05, -1), faRadial: new V3(1, 0.05, 0.15), faUlnar: new V3(-1, 0.05, 0.25) }[name];
        dist = 88; break;
      }
      case 'faElbow': target = elbowPos().add(new V3(0.5, -4, 0)); dir = new V3(0.5, 0.15, 1); dist = 38; break;
      case 'faWrist': target = wristPos().add(new V3(0, 2, 0)); dir = new V3(0.35, 0.1, 1); dist = 36; break;
      default: target = new V3(14, -30, -1); dir = new V3(0.12, 0.05, 1); dist = 200;
    }
    dir.normalize();
    camTween = { t: 0, p0: camera.position.clone(), t0: controls.target.clone(), p1: target.clone().add(dir.clone().multiplyScalar(dist)), t1: target,
      u0: camera.up.clone(), u1: headUp(dir, state.head || 'up') };
    $$('#views [data-view]').forEach((b) => b.classList.toggle('on', b.dataset.view === name));
  }
  function focusOn(objs) {
    const box = new THREE.Box3();
    objs.forEach((o) => { o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox); });
    if (box.isEmpty()) return;
    const c = box.getCenter(new V3()), sz = box.getSize(new V3()).length();
    const dir = camera.position.clone().sub(controls.target).normalize();
    camTween = { t: 0, p0: camera.position.clone(), t0: controls.target.clone(), p1: c.clone().add(dir.multiplyScalar(clamp(sz * 1.6, 28, 170))), t1: c };
  }
  /* ---- orientation: which way the head points on screen ---- */
  const HEAD_ANGLE = { up: 0, left: 90, right: -90, down: 180 };
  // camera up-vector, looking back along `dir`, that puts the body's head (+Y) toward `head` on screen
  function headUp(dir, head) {
    const F = dir.clone().negate().normalize();
    const H = new V3(0, 1, 0);
    if (Math.abs(F.dot(H)) > 0.95) H.set(0, 0, -Math.sign(F.y) || 1);
    H.addScaledVector(F, -H.dot(F)).normalize();
    return H.applyAxisAngle(F, (HEAD_ANGLE[head] || 0) * Math.PI / 180);
  }
  function viewDir() { return camera.position.clone().sub(controls.target).normalize(); }
  function setHead(head) {
    state.head = head;
    camTween = { t: 0, p0: camera.position.clone(), t0: controls.target.clone(), p1: camera.position.clone(), t1: controls.target.clone(), u0: camera.up.clone(), u1: headUp(viewDir(), head) };
    $$('[data-head]').forEach((b) => b.classList.toggle('on', b.dataset.head === head));
  }
  function roll(deg, animate = true) {
    const F = controls.target.clone().sub(camera.position).normalize();
    const u1 = camera.up.clone().applyAxisAngle(F, deg * Math.PI / 180);
    if (animate) camTween = { t: 0, p0: camera.position.clone(), t0: controls.target.clone(), p1: camera.position.clone(), t1: controls.target.clone(), u0: camera.up.clone(), u1 };
    else camera.up.copy(u1);
  }
  // scroll = zoom toward whatever is under the cursor, smooth and nearly unlimited
  const zoomPlane = new THREE.Plane(), zoomRay = new THREE.Raycaster(), zoomNdc = new THREE.Vector2();
  renderer.domElement.addEventListener('wheel', (e) => {
    e.preventDefault();
    camTween = null;
    const r = renderer.domElement.getBoundingClientRect();
    zoomNdc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    zoomRay.setFromCamera(zoomNdc, camera);
    const F = controls.target.clone().sub(camera.position).normalize();
    zoomPlane.setFromNormalAndCoplanarPoint(F, controls.target);
    const P = zoomRay.ray.intersectPlane(zoomPlane, new V3()) || controls.target.clone();
    const dy = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
    let f = Math.exp(clamp(dy, -200, 200) * 0.0016);
    const dist = camera.position.distanceTo(controls.target);
    f = clamp(f, controls.minDistance / dist, controls.maxDistance / dist);
    camera.position.sub(P).multiplyScalar(f).add(P);
    controls.target.sub(P).multiplyScalar(f).add(P);
  }, { passive: false });
  camera.position.set(28, -10, 175);
  controls.target.set(15, -22, 0);

  /* =============================== picking =============================== */
  const ray = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  let pointerDown = null, needPick = false, lastEvt = null;
  function pick(ev) {
    const r = renderer.domElement.getBoundingClientRect();
    mouse.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    const cands = [];
    MUS.forEach((m) => { if (m.visibleNow && m.opacity > 0.2) m.strandObjs.forEach((s) => cands.push(s.mesh)); });
    NEU.forEach((o) => { if (o.visibleNow) o.objs.forEach((s) => cands.push(s.mesh)); });
    sk.pickables.forEach((me) => { if (me.visible) cands.push(me); });
    const hit = ray.intersectObjects(cands, false)[0];
    return hit ? hit.object.userData : null;
  }
  renderer.domElement.addEventListener('pointermove', (e) => { lastEvt = e; needPick = true; });
  renderer.domElement.addEventListener('pointerleave', () => { state.hover = null; $('#tooltip').classList.add('hidden'); setHoverBone(null); });
  renderer.domElement.addEventListener('pointerdown', (e) => { pointerDown = { x: e.clientX, y: e.clientY }; });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!pointerDown || Math.hypot(e.clientX - pointerDown.x, e.clientY - pointerDown.y) > 5) return;
    const u = pick(e);
    if (state.quiz && state.quiz.mode === 'find' && !state.quiz.done) { quizFindClick(u); return; }
    if (!u) { select(null); return; }
    select(u.kind === 'muscle' ? u.id : u.kind === 'bone' ? 'bone:' + u.id : 'neuro:' + u.id);
  });
  let hoverBone = null;
  function setHoverBone(id) { if (hoverBone === id) return; hoverBone = id; if (!state.sel || !state.sel.startsWith('bone:')) setBoneHighlight(id); }
  function doHover() {
    if (!needPick || !lastEvt) return;
    needPick = false;
    const u = pick(lastEvt);
    const tt = $('#tooltip');
    if (!u) { state.hover = null; tt.classList.add('hidden'); setHoverBone(null); renderer.domElement.style.cursor = ''; return; }
    renderer.domElement.style.cursor = 'pointer';
    let name, sub;
    if (u.kind === 'muscle') { name = byId[u.id].name; sub = byId[u.id].region; state.hover = u.id; setHoverBone(null); }
    else if (u.kind === 'bone') { name = sk.boneInfo(u.id).name; sub = 'Bone'; state.hover = null; setHoverBone(u.id); }
    else { name = neuById[u.id].name; sub = u.kind[0].toUpperCase() + u.kind.slice(1); state.hover = u.id; setHoverBone(null); }
    if (state.quiz && state.quiz.mode === 'find' && !state.quiz.done) { name = '?'; sub = 'Click to answer'; }
    tt.innerHTML = `${name}<small>${sub}</small>`;
    tt.style.left = lastEvt.clientX + 'px'; tt.style.top = lastEvt.clientY + 'px';
    tt.classList.remove('hidden');
  }

  /* =============================== info card =============================== */
  const info = $('#info');
  const LAYER_NAMES = ['', 'Superficial', 'Intermediate', 'Deep', 'Deepest'];
  function relations(m) {
    const max = Math.max(...Object.values(m.act).map(Math.abs));
    const prim = Object.entries(m.act).filter(([, v]) => Math.abs(v) >= 0.5 * max);
    const syn = [], ant = [];
    MUS.forEach((o) => {
      if (o.id === m.id || o.group === m.group && o.group === 'Trapezius' && false) return;
      let s = 0, a = 0;
      prim.forEach(([k, v]) => { const w = o.act[k] || 0; if (Math.abs(w) >= 15) { if (Math.sign(w) === Math.sign(v)) s += Math.abs(w); else a += Math.abs(w); } });
      if (s > 0) syn.push([o, s]); if (a > 0) ant.push([o, a]);
    });
    const top = (l) => l.sort((x, y) => y[1] - x[1]).slice(0, 7).map((x) => x[0]);
    return { syn: top(syn), ant: top(ant) };
  }
  function select(id, opts = {}) {
    state.sel = id;
    setBoneHighlight(null);
    $$('.item').forEach((el) => el.classList.toggle('sel', el.dataset.id === id));
    if (!id) { info.classList.add('hidden'); state.isolate = false; return; }
    if (id.startsWith('bone:')) { const bid = id.slice(5); setBoneHighlight(bid); renderBone(bid); }
    else if (id.startsWith('neuro:')) renderNeuro(neuById[id.slice(6)]);
    else renderMuscle(byId[id]);
    info.classList.remove('hidden');
    info.scrollTop = 0;
    if (opts.focus) {
      if (byId[id]) focusOn(byId[id].strandObjs.map((s) => s.mesh));
    }
  }
  const esc = (s) => String(s || '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  function renderMuscle(m) {
    const rel = relations(m);
    const a = Math.round(state.target[m.id] * 100);
    const holding = state.target[m.id] > 0 && !state.pulses[m.id];
    info.innerHTML = `
      <button class="icon-btn close" title="Close">✕</button>
      <div class="kicker">${esc(m.region)}</div>
      <h2>${esc(m.name)}</h2>
      <div class="tags"><span class="tag">${LAYER_NAMES[m.layer]} layer</span>${m.group !== m.name ? `<span class="tag">${esc(m.group)}</span>` : ''}<span class="tag">${esc((m.innervation.match(/\(([CT]\d[^)]*)\)/) || [])[1] || '')}</span></div>
      <div class="contract">
        <div class="cbtns">
          <button class="btn ${holding ? 'on' : ''}" id="cHold">${holding ? '■ Relax' : '⚡ Contract'}</button>
          <button class="btn ghost" id="cPulse">↻ Contract & relax</button>
        </div>
        <div class="control"><label>Activation <span id="cVal">${a}%</span></label><input id="cSlider" type="range" min="0" max="100" value="${a}"></div>
        <div class="effect"><b>Contracting it produces:</b><br>${describe(m.act).join(' · ') || '—'}</div>
      </div>
      <div class="tools">
        <button class="btn ghost small" id="tIso">${state.isolate ? 'Show others' : 'Isolate'}</button>
        <button class="btn ghost small" id="tHide">Hide</button>
        <button class="btn ghost small" id="tFocus">Focus camera</button>
      </div>
      <dl>
        <dt>Origin</dt><dd>${esc(m.origin)}</dd>
        <dt>Insertion</dt><dd>${esc(m.insertion)}</dd>
        <dt>Actions</dt><dd><ul>${m.action.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></dd>
        <dt>Innervation</dt><dd>${esc(m.innervation)}</dd>
        <dt>Blood supply</dt><dd>${esc(m.artery)}</dd>
        <dt>Clinical correlation</dt><dd class="clinical">${esc(m.clinical)}</dd>
        <dt>Test it yourself</dt><dd>${esc(m.test)}</dd>
        <dt>Works with (synergists)</dt><dd>${rel.syn.map((o) => `<span class="mchip S" data-id="${o.id}">${esc(o.name)}</span>`).join('') || '—'}</dd>
        <dt>Opposed by (antagonists)</dt><dd>${rel.ant.map((o) => `<span class="mchip A" data-id="${o.id}">${esc(o.name)}</span>`).join('') || '—'}</dd>
      </dl>`;
    info.querySelector('.close').onclick = () => select(null);
    $('#cHold').onclick = () => { if (state.mode === 'move') stopMovement(); const on = state.target[m.id] > 0 && !state.pulses[m.id]; delete state.pulses[m.id]; state.target[m.id] = on ? 0 : 1; renderMuscle(m); refreshActive(); };
    $('#cPulse').onclick = () => { if (state.mode === 'move') stopMovement(); state.pulses[m.id] = 0; state.target[m.id] = 1; renderMuscle(m); refreshActive(); };
    $('#cSlider').oninput = (e) => { if (state.mode === 'move') stopMovement(); delete state.pulses[m.id]; state.target[m.id] = e.target.value / 100; $('#cVal').textContent = e.target.value + '%'; refreshActive(); };
    $('#tIso').onclick = () => { state.isolate = !state.isolate; renderMuscle(m); };
    $('#tHide').onclick = () => { state.hidden.add(m.id); select(null); refreshList(); };
    $('#tFocus').onclick = () => focusOn(m.strandObjs.map((s) => s.mesh));
    info.querySelectorAll('.mchip').forEach((c) => (c.onclick = () => select(c.dataset.id, { focus: false })));
  }
  function renderBone(id) {
    const b = sk.boneInfo(id);
    info.innerHTML = `<button class="icon-btn close">✕</button><div class="kicker">Bone · ${esc(b.type || '')}</div><h2>${esc(b.name)}</h2>
      <dl>${b.desc ? `<dt>Description</dt><dd>${esc(b.desc)}</dd>` : ''}${b.joints ? `<dt>Joints</dt><dd>${esc(b.joints)}</dd>` : ''}
      ${b.attach ? `<dt>Muscle attachments</dt><dd>${esc(b.attach)}</dd>` : ''}${b.clinical ? `<dt>Clinical correlation</dt><dd class="clinical">${esc(b.clinical)}</dd>` : ''}</dl>`;
    info.querySelector('.close').onclick = () => select(null);
  }
  function renderNeuro(o) {
    info.innerHTML = `<button class="icon-btn close">✕</button><div class="kicker">${o.kind}</div><h2>${esc(o.name)}</h2>
      <dl><dt>Course & distribution</dt><dd>${esc(o.info)}</dd><dt>Clinical correlation</dt><dd class="clinical">${esc(o.clinical)}</dd>
      ${o.kind === 'nerve' ? `<dt>Muscles supplied (in this model)</dt><dd>${MUS.filter((m) => nerveMatch(m, o)).map((m) => `<span class="mchip" data-id="${m.id}">${esc(m.name)}</span>`).join('') || '—'}</dd>` : ''}</dl>`;
    info.querySelector('.close').onclick = () => select(null);
    info.querySelectorAll('.mchip').forEach((c) => (c.onclick = () => select(c.dataset.id)));
  }
  function nerveMatch(m, o) {
    const s = m.innervation.toLowerCase();
    return { musculocut: /musculocutaneous/, median: /median|anterior interosseous|recurrent/, ulnarN: /ulnar/, radialN: /radial|posterior interosseous/, axillaryN: /axillary/, plexus: /dorsal scapular|long thoracic|pectoral|subscapular|suprascapular|thoracodorsal|subclavius/ }[o.id]?.test(s);
  }

  /* =============================== sidebar: explore =============================== */
  $$('.tabs button').forEach((b) => (b.onclick = () => {
    $$('.tabs button').forEach((x) => x.classList.toggle('active', x === b));
    $$('.tab').forEach((t) => t.classList.toggle('active', t.id === 'tab-' + b.dataset.tab));
    if (b.dataset.tab !== 'quiz') stopQuiz();
  }));
  $('#collapse').onclick = () => { $('#sidebar').classList.add('hidden'); $('#expand').classList.remove('hidden'); };
  $('#expand').onclick = () => { $('#sidebar').classList.remove('hidden'); $('#expand').classList.add('hidden'); };

  const LAYER_CHIPS = [['muscles', 'Muscles', '#c0392b'], ['bones', 'Bones', '#e9ddc2'], ...(FOREARM ? [] : [['thorax', 'Thorax & spine', '#d8ccb0']]), ['nerve', 'Nerves', '#f2cf55'], ['artery', 'Arteries', '#d3262a'], ['vein', 'Veins', '#3355d0'], ['ligament', 'Retinacula', '#ece6d6']];
  $('#layers').innerHTML = LAYER_CHIPS.map(([k, n, c]) => `<span class="chip ${state.layers[k] ? 'on' : ''}" data-k="${k}"><i style="background:${c}"></i>${n}</span>`).join('');
  $$('#layers .chip').forEach((c) => (c.onclick = () => { state.layers[c.dataset.k] = !state.layers[c.dataset.k]; c.classList.toggle('on'); refreshList(); }));
  if (FOREARM) {
    const R = window.MUSCLE_REGIONS;
    const comp = document.createElement('div');
    comp.className = 'chips';
    comp.innerHTML = `<span class="chip on" data-r="${R.fAnt}">Anterior (flexors)</span><span class="chip on" data-r="${R.fPost}">Posterior (extensors)</span>`;
    $('#layers').after(comp);
    comp.querySelectorAll('.chip').forEach((c) => (c.onclick = () => {
      const r = c.dataset.r;
      if (state.hiddenRegions.has(r)) state.hiddenRegions.delete(r); else state.hiddenRegions.add(r);
      c.classList.toggle('on');
      goView(state.hiddenRegions.has(R.fAnt) && !state.hiddenRegions.has(R.fPost) ? 'faBack' : 'faFront');
    }));
  }
  $('#depth').oninput = (e) => { state.depth = +e.target.value; $('#depthVal').textContent = ['Superficial (all)', 'Intermediate', 'Deep', 'Deepest'][state.depth]; };
  $('#depthVal').textContent = 'Superficial (all)';
  $('#opacity').oninput = (e) => { state.opacity = e.target.value / 100; $('#opVal').textContent = e.target.value + '%'; };
  $('#relaxAll').onclick = () => { MUS.forEach((m) => (state.target[m.id] = 0)); state.pulses = {}; stopMovement(); refreshActive(); if (state.sel && byId[state.sel]) renderMuscle(byId[state.sel]); };
  $('#showAll').onclick = () => { state.hidden.clear(); state.isolate = false; state.depth = 0; $('#depth').value = 0; $('#depthVal').textContent = 'Superficial (all)'; refreshList(); };
  $('#search').oninput = refreshList;

  function refreshList() {
    const q = $('#search').value.trim().toLowerCase();
    const groups = {};
    MUS.forEach((m) => {
      if (q && !(m.name + ' ' + m.group + ' ' + m.innervation + ' ' + m.region).toLowerCase().includes(q)) return;
      (groups[m.region] = groups[m.region] || []).push(m);
    });
    let html = '';
    Object.entries(groups).forEach(([r, list]) => {
      html += `<div class="group"><h4>${esc(r)}</h4>` + list.map((m) => `<div class="item ${state.sel === m.id ? 'sel' : ''}" data-id="${m.id}"><span class="sw" style="background:#${m.color.getHexString()}"></span>${esc(m.name)}${state.hidden.has(m.id) ? '<span class="meta">hidden</span>' : `<span class="meta">${LAYER_NAMES[m.layer][0]}</span>`}</div>`).join('') + '</div>';
    });
    if (q) {
      const nv = NEU.filter((o) => (o.name + o.info).toLowerCase().includes(q));
      if (nv.length) html += `<div class="group"><h4>Nerves, vessels & retinacula</h4>${nv.map((o) => `<div class="item" data-id="neuro:${o.id}"><span class="sw" style="background:${{ nerve: '#f2cf55', artery: '#d3262a', vein: '#3355d0', ligament: '#ece6d6' }[o.kind]}"></span>${esc(o.name)}</div>`).join('')}</div>`;
      const bones = Object.keys(sk.boneMeshes).filter((id) => sk.boneInfo(id).name.toLowerCase().includes(q)).slice(0, 12);
      if (bones.length) html += `<div class="group"><h4>Bones</h4>${bones.map((id) => `<div class="item" data-id="bone:${id}"><span class="sw" style="background:#e9ddc2"></span>${esc(sk.boneInfo(id).name)}</div>`).join('')}</div>`;
    } else {
      html += `<div class="group"><h4>Nerves, vessels & retinacula</h4>${NEU.map((o) => `<div class="item" data-id="neuro:${o.id}"><span class="sw" style="background:${{ nerve: '#f2cf55', artery: '#d3262a', vein: '#3355d0', ligament: '#ece6d6' }[o.kind]}"></span>${esc(o.name)}</div>`).join('')}</div>`;
    }
    $('#muscleList').innerHTML = html || '<p class="hint">No matches.</p>';
    $$('#muscleList .item').forEach((el) => {
      el.onclick = () => {
        const id = el.dataset.id;
        if (byId[id]) { state.hidden.delete(id); }
        if (id.startsWith('neuro:')) { const o = neuById[id.slice(6)]; if (!state.layers[o.kind]) { state.layers[o.kind] = true; $(`#layers [data-k="${o.kind}"]`).classList.add('on'); } }
        select(id, { focus: true });
        if (id.startsWith('neuro:')) focusOn(neuById[id.slice(6)].objs.map((s) => s.mesh));
        if (id.startsWith('bone:')) focusOn(sk.boneMeshes[id.slice(5)]);
      };
      el.onmouseenter = () => { if (byId[el.dataset.id]) state.hover = el.dataset.id; };
      el.onmouseleave = () => { state.hover = null; };
    });
  }
  function refreshActive() {
    const act = MUS.filter((m) => state.target[m.id] > 0.01);
    $('#activeList').innerHTML = act.length ? `<b style="color:var(--P)">⚡ Contracting:</b> ${act.map((m) => `<span class="mchip P" data-id="${m.id}">${esc(m.name)} ${Math.round(state.target[m.id] * 100)}%</span>`).join('')}` : '';
    $$('#activeList .mchip').forEach((c) => (c.onclick = () => select(c.dataset.id)));
  }

  /* =============================== sidebar: movements =============================== */
  function renderMoveList() {
    const cats = {};
    window.MOVEMENTS.forEach((m) => (cats[m.cat] = cats[m.cat] || []).push(m));
    $('#moveList').innerHTML = Object.entries(cats).map(([c, l]) => `<div class="mcat"><h4>${c}</h4>${l.map((m) => `<div class="mcard" data-id="${m.id}">${esc(m.name)}<span class="play">▶</span></div>`).join('')}</div>`).join('');
    $$('.mcard').forEach((el) => (el.onclick = () => {
      const mv = window.MOVEMENTS.find((x) => x.id === el.dataset.id);
      if (state.move === mv) { stopMovement(); return; }
      startMovement(mv);
    }));
  }
  function renderMoveDetail(mv) {
    const roleNames = { P: 'Prime movers', S: 'Synergists', F: 'Stabilisers / fixators', A: 'Antagonists (lengthening)' };
    const phaseHtml = (ph) => ['P', 'S', 'F', 'A'].map((r) => {
      const ids = Object.entries(ph.muscles).filter(([, x]) => x === r).map(([id]) => id).filter((id) => byId[id]);
      return ids.length ? `<div class="role"><h5 class="${r}">${roleNames[r]}</h5>${ids.map((id) => `<span class="mchip ${r}" data-id="${id}">${esc(byId[id].name)}</span>`).join('')}</div>` : '';
    }).join('');
    const multi = mv.phases.length > 1;
    $('#moveDetail').innerHTML = `<h3>${esc(mv.name)}</h3><p>${esc(mv.desc)}</p>
      ${mv.phases.map((ph, i) => `<div class="phase" style="${multi ? 'margin-top:10px' : ''}">${multi ? `<b style="font-size:12.5px">${i + 1}. ${esc(ph.label)}</b>` : ''}${phaseHtml(ph)}</div>`).join('')}
      <div class="phase"></div>
      <p style="margin-top:10px">Joint motion: ${describe(diffPose(state.tl.start, withRest(Object.assign({}, mv.start || {}, mv.phases[mv.phases.length - 1].to))), false).join(', ') || '—'}</p>`;
    $('#moveDetail').classList.remove('hidden');
    $$('#moveDetail .mchip').forEach((c) => (c.onclick = () => select(c.dataset.id)));
  }
  function diffPose(a, b) { const d = {}; DOFS.forEach((k) => (d[k] = (b[k] || 0) - (a[k] || 0))); return d; }
  $('#hudPlay').onclick = () => { state.playing = !state.playing; $('#hudPlay').textContent = state.playing ? '❚❚' : '▶'; };
  $('#hudSpeed').onclick = () => { state.speed = state.speed === 1 ? 0.5 : state.speed === 0.5 ? 2 : 1; $('#hudSpeed').textContent = state.speed + '×'; };
  $('#hudExit').onclick = stopMovement;
  $('#hudFade').onchange = (e) => (state.fadeOthers = e.target.checked);
  $('#hudLabels').onchange = (e) => (state.moveLabels = e.target.checked);

  /* =============================== sidebar: pose =============================== */
  let POSE_UI = [
    ['Shoulder blade', [['scElev', 'Elevation (+) / depression (−)'], ['scProt', 'Protraction (+) / retraction (−)']]],
    ['Shoulder', [['shFlex', 'Flexion (+) / extension (−)'], ['shAbd', 'Abduction (+) / adduction (−)'], ['shRot', 'Internal (+) / external (−) rotation']]],
    ['Elbow & forearm', [['elFlex', 'Elbow flexion'], ['pron', 'Pronation (0 = fully supinated)']]],
    ['Wrist', [['wrFlex', 'Flexion (+) / extension (−)'], ['wrDev', 'Radial (+) / ulnar (−) deviation']]],
    ['Fingers (all)', [['mcp*', 'Knuckles (MCP) flexion'], ['pip*', 'Middle joints (PIP) flexion'], ['dip*', 'Fingertips (DIP) flexion'], ['spread', 'Spread (abduction)']]],
    ['Thumb', [['tCmcF', 'CMC flexion (across palm)'], ['tCmcA', 'Palmar abduction'], ['tOpp', 'Opposition (rotation)'], ['tMcp', 'MCP flexion'], ['tIp', 'IP flexion']]],
  ];
  if (FOREARM) POSE_UI = POSE_UI.filter(([g]) => !/Shoulder/.test(g));
  function poseGet(k) { if (k === 'spread') return state.base.abd2 || 0; if (k.endsWith('*')) return state.base[k.slice(0, -1) + 2] || 0; return state.base[k] || 0; }
  function poseSet(k, v) {
    if (k === 'spread') { state.base.abd2 = v; state.base.abd3 = 0; state.base.abd4 = v; state.base.abd5 = v * 1.2; }
    else if (k.endsWith('*')) DIG.forEach((n) => (state.base[k.slice(0, -1) + n] = v));
    else state.base[k] = v;
  }
  function renderPose() {
    $('#poseSliders').innerHTML = POSE_UI.map(([g, list]) => `<div class="pgroup"><h4>${g}</h4>${list.map(([k, n]) => {
      const lk = k === 'spread' ? 'abd2' : k.endsWith('*') ? k.slice(0, -1) + 2 : k;
      const [lo, hi] = LIMITS[lk];
      return `<div class="pslider"><span>${n}</span><span class="v" id="pv-${k.replace('*', 's')}">${Math.round(poseGet(k))}°</span><input type="range" min="${lo}" max="${hi}" step="1" value="${poseGet(k)}" data-k="${k}"></div>`;
    }).join('')}</div>`).join('');
    $$('#poseSliders input').forEach((inp) => (inp.oninput = () => {
      stopMovement();
      poseSet(inp.dataset.k, +inp.value);
      $('#pv-' + inp.dataset.k.replace('*', 's')).textContent = inp.value + '°';
      renderPoseMuscles();
    }));
  }
  function renderPoseMuscles() {
    const d = diffPose(REST, state.base);
    const rows = [];
    Object.entries(d).forEach(([k, v]) => {
      if (Math.abs(v) < 5) return;
      if (/^(mcp|pip|dip|abd)[345]$/.test(k)) return; // digits summarised by the index finger
      const ms = MUS.filter((m) => (m.act[k] || 0) * v > 0 && Math.abs(m.act[k]) >= 10).sort((a, b) => Math.abs(b.act[k]) - Math.abs(a.act[k])).slice(0, 5);
      const base = k.replace(/\d$/, '');
      const label = DOF_NAMES[base][v > 0 ? 0 : 1] + (/\d$/.test(k) ? ' (fingers)' : '');
      rows.push(`<div class="pm-row"><b>${label} ${Math.round(Math.abs(v))}°</b>${ms.map((m) => `<span class="mchip P" data-id="${m.id}">${esc(m.name)}</span>`).join('') || '<span class="hint">passive / gravity</span>'}</div>`);
    });
    $('#poseMuscles').innerHTML = rows.join('') || 'Move a slider to see the muscles responsible.';
    $$('#poseMuscles .mchip').forEach((c) => (c.onclick = () => select(c.dataset.id)));
  }
  $('#poseReset').onclick = () => { state.base = Object.assign({}, REST); renderPose(); renderPoseMuscles(); };

  /* =============================== quiz =============================== */
  const score = { s: 0, t: 0, streak: 0 };
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const nerveOf = (m) => m.innervation.split(/[(;—]/)[0].replace(/^(Medial part.*?:|Superficial head:)/, '').trim();
  function setDepth(d) { state.depth = d; $('#depth').value = d; $('#depthVal').textContent = ['Superficial (all)', 'Intermediate', 'Deep', 'Deepest'][d]; }
  function stopQuiz() { if (state.quiz) { if (state.quiz.prevDepth != null) setDepth(state.quiz.prevDepth); state.quiz = null; } }
  function startQuiz(mode) {
    stopMovement();
    const m = MUS[Math.floor(Math.random() * MUS.length)];
    const prevDepth = state.quiz ? state.quiz.prevDepth : state.depth;
    state.quiz = { mode, target: m.id, done: false, prevDepth };
    state.hidden.delete(m.id);
    setDepth(Math.max(0, m.layer - 1));
    select(null);
    const box = $('#quizBox');
    const others = (fn) => shuffle(MUS.filter((o) => o.id !== m.id && fn(o) !== fn(m))).map(fn).filter((v, i, a) => a.indexOf(v) === i).slice(0, 3);
    let q, correct, opts;
    if (mode === 'name') { q = 'Which muscle is highlighted?'; correct = m.name; opts = others((o) => o.name); }
    if (mode === 'action') { q = `What is a main action of <b>${esc(m.name)}</b>?`; correct = m.action[0]; opts = others((o) => o.action[0]); }
    if (mode === 'nerve') { q = `Which nerve supplies <b>${esc(m.name)}</b>?`; correct = nerveOf(m); opts = others(nerveOf); }
    if (mode === 'find') {
      box.innerHTML = `<div class="q">Click on the <b>${esc(m.name)}</b> in the 3D model.</div><div class="fb">Tip: rotate the view (drag) — it's on the ${m.region.toLowerCase()}. Muscles above it have been peeled away.</div><button class="btn ghost small" id="qSkip">Reveal & skip</button>`;
      $('#qSkip').onclick = () => { finishFind(false); };
      goView(m.region.startsWith('Hand') ? 'hand' : m.region.startsWith('Forearm') ? 'forearm' : m.region === 'Arm' ? 'arm' : 'full');
      return;
    }
    focusOn(m.strandObjs.map((s) => s.mesh));
    const all = shuffle([correct, ...opts]);
    box.innerHTML = `<div class="q">${q}</div>${all.map((o) => `<button class="opt">${esc(o)}</button>`).join('')}<div class="fb"></div>`;
    box.querySelectorAll('.opt').forEach((b) => (b.onclick = () => {
      if (state.quiz.done) return;
      state.quiz.done = true;
      const ok = b.textContent === correct;
      b.classList.add(ok ? 'right' : 'wrong');
      box.querySelectorAll('.opt').forEach((x) => { if (x.textContent === correct) x.classList.add('right'); });
      grade(ok);
      box.querySelector('.fb').innerHTML = `${ok ? '✅ Correct!' : '❌ Not quite.'} <b>${esc(m.name)}</b>: ${esc(m.action[0])}. Innervation: ${esc(m.innervation)}.<br><button class="btn small" id="qNext" style="margin-top:8px">Next question →</button> <button class="btn ghost small" id="qInfo" style="margin-top:8px">Open card</button>`;
      $('#qNext').onclick = () => startQuiz(mode);
      $('#qInfo').onclick = () => select(m.id);
      state.pulses[m.id] = 0; state.target[m.id] = 1;
    }));
  }
  function grade(ok) {
    score.t++; if (ok) { score.s++; score.streak++; } else score.streak = 0;
    $('#qScore').textContent = score.s; $('#qTotal').textContent = score.t; $('#qStreak').textContent = score.streak;
  }
  function quizFindClick(u) {
    const q = state.quiz;
    if (u && u.kind === 'muscle' && u.id === q.target) finishFind(true);
    else {
      q.tries = (q.tries || 0) + 1;
      $('#quizBox .fb').innerHTML = u && u.kind === 'muscle' ? `That's <b>${esc(byId[u.id].name)}</b>. Try again (${q.tries}/3).` : 'Click directly on a muscle.';
      if (q.tries >= 3) finishFind(false);
    }
  }
  function finishFind(ok) {
    const m = byId[state.quiz.target];
    state.quiz.done = true;
    grade(ok);
    focusOn(m.strandObjs.map((s) => s.mesh));
    state.pulses[m.id] = 0; state.target[m.id] = 1;
    state.quiz.mode = 'reveal';
    $('#quizBox').innerHTML = `<div class="q">${ok ? '✅ Found it!' : '👀 Here it is:'} ${esc(m.name)}</div><div class="fb">${esc(m.action[0])}.</div><button class="btn small" id="qNext" style="margin-top:8px">Next →</button>`;
    $('#qNext').onclick = () => startQuiz('find');
  }
  $$('[data-quiz]').forEach((b) => (b.onclick = () => startQuiz(b.dataset.quiz)));

  /* =============================== views / theme / labels =============================== */
  $$('#views [data-view]').forEach((b) => (b.onclick = () => goView(b.dataset.view)));
  $$('[data-head]').forEach((b) => (b.onclick = () => setHead(b.dataset.head)));
  $('#rollL').onclick = () => roll(-90);
  $('#rollR').onclick = () => roll(90);
  $('#flipBtn').onclick = () => {
    const t = controls.target.clone();
    camTween = { t: 0, p0: camera.position.clone(), t0: t, p1: t.clone().multiplyScalar(2).sub(camera.position), t1: t, u0: camera.up.clone(), u1: camera.up.clone() };
  };
  $('#themeBtn').onclick = () => { document.body.classList.toggle('dark'); document.body.classList.toggle('light'); readPanelColor(); };
  $('#labelsBtn').onclick = () => { state.labels = !state.labels; $('#labelsBtn').classList.toggle('on', state.labels); };
  addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    if (e.key === 'Escape') { if (state.mode === 'move') stopMovement(); else select(null); }
    if (e.key === ' ' && state.mode === 'move') { e.preventDefault(); $('#hudPlay').click(); }
    if (e.key === 'c' && state.sel && byId[state.sel]) $('#cHold')?.click();
    if (e.key === 'q' || e.key === 'Q') roll(-15, false);
    if (e.key === 'e' || e.key === 'E') roll(15, false);
    if (e.key === '[') roll(-90);
    if (e.key === ']') roll(90);
  });

  const labelHost = $('#labels');
  const labelPool = {};
  const tmpV = new V3();
  function labelFor(id) {
    if (!labelPool[id]) {
      const el = document.createElement('div');
      el.className = 'lbl';
      el.textContent = byId[id].name.replace(' — ', ' · ');
      el.onclick = () => select(id);
      labelHost.appendChild(el);
      labelPool[id] = el;
    }
    return labelPool[id];
  }
  const occl = { frame: 0, hidden: new Set() };
  const occRay = new THREE.Raycaster();
  function labelPoint(m, out) {
    const s = m.strandObjs[Math.floor((m.strandObjs.length - 1) / 2)];
    return s.tube.pointAt((s.bel[0] + s.bel[1]) / 2 / (s.n - 1), out);
  }
  // a muscle gets an automatic label only if the camera can actually see its belly
  function refreshOcclusion() {
    occl.hidden.clear();
    const cands = [];
    MUS.forEach((m) => { if (m.visibleNow && m.opacity > 0.5) m.strandObjs.forEach((s) => cands.push(s.mesh)); });
    sk.pickables.forEach((me) => { if (me.visible) cands.push(me); });
    const p = new V3(), d = new V3();
    MUS.forEach((m) => {
      if (!m.visibleNow || m.opacity <= 0.5) return;
      labelPoint(m, p);
      d.subVectors(p, camera.position);
      const dist = d.length();
      occRay.set(camera.position, d.normalize());
      occRay.far = dist + 2;
      const hit = occRay.intersectObjects(cands, false)[0];
      if (hit && hit.object.userData.id !== m.id && hit.distance < dist - 1.2) occl.hidden.add(m.id);
    });
  }
  function updateLabels() {
    const want = new Map();
    if (state.mode === 'move' && state.moveLabels && state.curSeg) {
      Object.entries(state.curSeg.muscles).forEach(([id, r]) => { if (byId[id] && r !== 'A') want.set(id, r); });
    } else if (state.mode !== 'move') {
      if (state.labels) {
        if (!(occl.frame++ % 12)) refreshOcclusion();
        MUS.forEach((m) => { if (m.visibleNow && m.opacity > 0.5 && !occl.hidden.has(m.id)) want.set(m.id, 'P'); });
      }
      MUS.forEach((m) => { if (state.target[m.id] > 0.01) want.set(m.id, 'P'); });
      if (state.sel && byId[state.sel]) want.set(state.sel, 'sel');
    }
    if (state.quiz && state.quiz.mode !== 'reveal' && !state.quiz.done) want.clear();
    const rects = [];
    const W = innerWidth, H = innerHeight;
    Object.keys(labelPool).forEach((id) => { if (!want.has(id)) labelPool[id].style.display = 'none'; });
    // priority: selected, P, S, F
    const order = [...want.entries()].sort((a, b) => 'selPSF'.indexOf(a[1]) - 'selPSF'.indexOf(b[1]));
    order.forEach(([id, r]) => {
      const m = byId[id];
      if (!m.visibleNow) { if (labelPool[id]) labelPool[id].style.display = 'none'; return; }
      const s = m.strandObjs[Math.floor((m.strandObjs.length - 1) / 2)];
      const t = (s.bel[0] + s.bel[1]) / 2 / (s.n - 1);
      s.tube.pointAt(t, tmpV).project(camera);
      const el = labelFor(id);
      if (tmpV.z > 1) { el.style.display = 'none'; return; }
      const x = (tmpV.x * 0.5 + 0.5) * W, y = (-tmpV.y * 0.5 + 0.5) * H;
      const w = el.offsetWidth || 120, h = 22;
      let yy = y;
      for (let tries = 0; tries < 6; tries++) {
        const hitR = rects.find((q) => Math.abs(q.x - x) < (q.w + w) / 2 && Math.abs(q.y - yy) < h);
        if (!hitR) break;
        yy = hitR.y - h;
      }
      if (state.labels && r === 'P' && state.mode !== 'move' && rects.some((q) => Math.abs(q.x - x) < (q.w + w) / 2 && Math.abs(q.y - yy) < h) && state.sel !== id) { el.style.display = 'none'; return; }
      rects.push({ x, y: yy, w });
      el.style.display = '';
      el.className = 'lbl ' + (r === 'sel' ? 'sel' : r);
      el.style.left = x + 'px'; el.style.top = yy + 'px';
    });
  }

  /* =============================== keep the model centred in the empty space =============================== */
  // The panels (side menu, info card, movement bar) float over the canvas. We find the largest
  // uncovered rectangle and shift the camera's projection so the orbit target sits in its middle.
  const isShown = (el) => el && !el.classList.contains('hidden') && el.offsetWidth > 0 && getComputedStyle(el).display !== 'none';
  function freeRect() {
    const W = innerWidth, H = innerHeight, M = 12;
    let L = 0, R = W, T = 0, B = H;
    const side = (el, pref) => {
      if (!isShown(el)) return;
      const r = el.getBoundingClientRect();
      const wide = r.width > W * 0.6;
      if (pref === 'bottom' || (wide && r.top > H / 2)) B = Math.min(B, r.top - M);
      else if (wide) T = Math.max(T, r.bottom + M);
      else if (pref === 'left' || r.left + r.width / 2 < W / 2) L = Math.max(L, r.right + M);
      else R = Math.min(R, r.left - M);
    };
    side($('#sidebar'), 'left');
    side($('#info'), 'right');
    side($('#hud'), 'bottom');
    if (R - L < 160) { L = 0; R = W; }
    if (B - T < 160) { T = 0; B = H; }
    return { L, R, T, B };
  }
  const viewOff = { x: 0, y: 0, init: false };
  function updateViewOffset(dt) {
    const W = innerWidth, H = innerHeight;
    const f = freeRect();
    const tx = W / 2 - (f.L + f.R) / 2, ty = H / 2 - (f.T + f.B) / 2;
    const k = viewOff.init ? clamp(dt * 7, 0, 1) : 1;
    viewOff.init = true;
    const nx = viewOff.x + (tx - viewOff.x) * k, ny = viewOff.y + (ty - viewOff.y) * k;
    if (Math.abs(nx - viewOff.x) < 0.05 && Math.abs(ny - viewOff.y) < 0.05 && camera.view && camera.view.fullWidth === W && camera.view.fullHeight === H) return;
    viewOff.x = nx; viewOff.y = ny;
    camera.setViewOffset(W, H, viewOff.x, viewOff.y, W, H);
  }

  /* =============================== see-through menus =============================== */
  // Panel backgrounds are painted on a 2D canvas that sits between the 3D view and the panels.
  // Right after each render we "erase" that background wherever the arm/body was drawn (using the
  // WebGL canvas's alpha as a soft mask), so menus turn see-through only where they cover anatomy.
  const PANELS = ['#sidebar', '#info', '#hud', '#views', '#orient', '#expand'].map((q) => $(q));
  const bgCanvas = document.createElement('canvas');
  bgCanvas.id = 'panelBg';
  document.body.insertBefore(bgCanvas, $('#labels'));
  const bgCtx = bgCanvas.getContext('2d');
  const maskCanvas = document.createElement('canvas');
  const maskCtx = maskCanvas.getContext('2d', { willReadFrequently: false });
  let panelColor = '';
  const readPanelColor = () => { panelColor = getComputedStyle(document.body).getPropertyValue('--panel').trim() || 'rgba(18,21,27,0.86)'; };
  readPanelColor();
  state.seeThrough = 0.75;
  function drawPanelBackgrounds() {
    const W = innerWidth, H = innerHeight;
    if (bgCanvas.width !== W || bgCanvas.height !== H) { bgCanvas.width = W; bgCanvas.height = H; }
    bgCtx.globalCompositeOperation = 'source-over';
    bgCtx.globalAlpha = 1;
    bgCtx.clearRect(0, 0, W, H);
    bgCtx.fillStyle = panelColor;
    let any = false;
    PANELS.forEach((el) => {
      if (!isShown(el)) return;
      const r = el.getBoundingClientRect();
      const rad = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
      bgCtx.beginPath();
      bgCtx.roundRect(r.left, r.top, r.width, r.height, rad);
      bgCtx.fill();
      any = true;
    });
    if (!any || state.seeThrough <= 0) return;
    // low-res copy of the 3D frame = soft silhouette of everything visible
    const mw = Math.max(1, Math.round(W / 5)), mh = Math.max(1, Math.round(H / 5));
    if (maskCanvas.width !== mw || maskCanvas.height !== mh) { maskCanvas.width = mw; maskCanvas.height = mh; }
    maskCtx.clearRect(0, 0, mw, mh);
    maskCtx.drawImage(renderer.domElement, 0, 0, mw, mh);
    bgCtx.globalCompositeOperation = 'destination-out';
    bgCtx.globalAlpha = state.seeThrough;
    bgCtx.imageSmoothingEnabled = true;
    bgCtx.imageSmoothingQuality = 'high';
    bgCtx.drawImage(maskCanvas, 0, 0, W, H);
    bgCtx.globalCompositeOperation = 'source-over';
    bgCtx.globalAlpha = 1;
  }
  $('#seeThru').oninput = (e) => { state.seeThrough = e.target.value / 100; $('#stVal').textContent = e.target.value + '%'; };

  /* =============================== main loop =============================== */
  refreshList(); renderMoveList(); renderPose();
  if (FOREARM) { $('#labelsBtn').classList.add('on'); sk.applyPose(pose); }
  goView(FOREARM ? 'faFront' : 'front');
  camTween.t = 0.6;
  let last = performance.now(), lastPoseKey = '';
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const time = now / 1000;
    // pulses (contract & relax)
    Object.keys(state.pulses).forEach((id) => {
      state.pulses[id] += dt;
      if (state.pulses[id] > 1.8) { state.target[id] = 0; delete state.pulses[id]; refreshActive(); if (state.sel === id) renderMuscle(byId[id]); }
    });
    if (state.mode === 'move') pose = movementFrame(dt);
    let actChanged = false;
    MUS.forEach((m) => {
      const a = state.act[m.id], tg = state.target[m.id];
      if (Math.abs(a - tg) > 1e-4) { state.act[m.id] = a + (tg - a) * clamp(dt * (state.mode === 'move' ? 7 : 3.2), 0, 1); actChanged = true; }
    });
    if (state.mode !== 'move') {
      const tgt = explorePose();
      // smooth toward target pose
      DOFS.forEach((k) => (pose[k] = (pose[k] || 0) + (tgt[k] - (pose[k] || 0)) * clamp(dt * 6, 0, 1)));
    }
    const poseKey = DOFS.map((k) => (pose[k] || 0).toFixed(2)).join(',');
    updateMaterials(time, dt);
    const visKey = MUS.map((m) => (m.visibleNow ? 1 : 0)).join('') + NEU.map((o) => (o.visibleNow ? 1 : 0)).join('');
    if (poseKey !== lastPoseKey || actChanged || visKey !== frame.visKey) {
      sk.applyPose(pose);
      updateGeometry();
      lastPoseKey = poseKey; frame.visKey = visKey;
    }
    if (camTween) {
      camTween.t = Math.min(1, camTween.t + dt * 1.4);
      const k = ease(camTween.t);
      camera.position.lerpVectors(camTween.p0, camTween.p1, k);
      controls.target.lerpVectors(camTween.t0, camTween.t1, k);
      if (camTween.u1) camera.up.lerpVectors(camTween.u0, camTween.u1, k).normalize();
      if (camTween.t >= 1) camTween = null;
    }
    controls.update();
    updateViewOffset(dt);
    if (state.mode === 'move' && state.follow && !camTween) {
      const fp = followPoint(state.follow);
      if (fp) {
        const d = fp.sub(controls.target).multiplyScalar(clamp(dt * 3, 0, 1));
        controls.target.add(d); camera.position.add(d);
      }
    }
    doHover();
    renderer.render(scene, camera);
    drawPanelBackgrounds();
    updateLabels();
    requestAnimationFrame(frame);
  }
  controls.addEventListener('start', () => { camTween = null; });
  requestAnimationFrame(frame);
  setTimeout(() => { $('#loading').style.opacity = 0; setTimeout(() => $('#loading').remove(), 500); }, 200);
  window.__app = { THREE, scene, camera, controls, sk, state, byId, startMovement, select, goView };
})().catch((e) => {
  console.error(e);
  const l = document.getElementById('loading');
  if (l) l.innerHTML = `<p style="color:#ff8a7a;max-width:520px;text-align:center">Could not start the 3D viewer: ${e.message}<br><small>This page needs WebGL and an internet connection (it loads three.js from a CDN).</small></p>`;
});
