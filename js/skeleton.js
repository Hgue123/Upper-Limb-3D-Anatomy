/* Procedural skeleton of the LEFT upper limb + left hemithorax, built in
   anatomical position (palm forward). Units: cm. Axes: +X lateral (subject's
   left), +Y superior, +Z anterior. Every joint group has identity rotation at
   rest, so "local = world - pivot" for anything attached to a joint. */
window.buildSkeleton = function (THREE, TubeKit, mats) {
  const V = THREE.Vector3;
  const v = (x, y, z) => new V(x, y, z);
  const D2R = Math.PI / 180;

  const root = new THREE.Group();
  root.name = 'skeleton-root';
  root.userData.pivot = v(0, 0, 0);
  const pickables = [];
  const boneMeshes = {}; // id -> [meshes]

  /* ------------------------------------------------------------------ */
  /* Key landmarks (world, rest)                                         */
  /* ------------------------------------------------------------------ */
  const SC = v(2.6, 1.6, 6.2);
  const AC = v(16.0, 4.2, -1.6);
  const GH = v(18.2, 0.2, -2.5);
  const E = v(19.4, -31.0, -1.9);
  const RH = v(20.9, -32.6, -1.5);
  const UH = v(21.4, -55.6, -2.0);
  const W = v(23.2, -56.4, -1.2);

  // hand frame
  const dH = W.clone().sub(E).normalize();
  const pH = v(0, 0, 1).addScaledVector(dH, -dH.z).normalize();
  const aH = new V().crossVectors(pH, dH).normalize(); // radial (+X-ish)
  const hand = (a, d, p) => W.clone().addScaledVector(aH, a).addScaledVector(dH, d).addScaledVector(pH, p);
  const hdir = (a, d, p) => new V().addScaledVector(aH, a).addScaledVector(dH, d).addScaledVector(pH, p).normalize();

  /* ------------------------------------------------------------------ */
  /* Joint hierarchy                                                     */
  /* ------------------------------------------------------------------ */
  const joints = {};
  function joint(name, parent, pivot) {
    const g = new THREE.Group();
    g.name = name;
    g.userData.pivot = pivot.clone();
    g.userData.dofs = [];
    g.position.copy(pivot).sub(parent.userData.pivot);
    parent.add(g);
    joints[name] = g;
    return g;
  }
  // swing dof: rotate bone direction `dir` toward `target`
  function swing(j, key, dir, target, scale = 1) {
    const axis = new V().crossVectors(dir, target).normalize();
    j.userData.dofs.push({ key, axis, scale });
  }
  function axial(j, key, axis, scale = 1) {
    j.userData.dofs.push({ key, axis: axis.clone().normalize(), scale });
  }

  /* ------------------------------------------------------------------ */
  /* Geometry helpers                                                    */
  /* ------------------------------------------------------------------ */
  function addMesh(group, geom, mat, id, kind = 'bone') {
    const m = new THREE.Mesh(geom, mat);
    m.position.copy(group.userData.pivot).multiplyScalar(-1);
    m.userData = { kind, id };
    group.add(m);
    if (id) {
      (boneMeshes[id] = boneMeshes[id] || []).push(m);
      pickables.push(m);
    }
    return m;
  }
  function basisFrom(dirDown, front) {
    const Y = dirDown.clone().multiplyScalar(-1).normalize();
    const Z = front.clone().addScaledVector(Y, -front.dot(Y)).normalize();
    const X = new V().crossVectors(Y, Z).normalize();
    return new THREE.Matrix4().makeBasis(X, Y, Z);
  }
  // Lathe long bone from p0 (proximal) to p1 (distal). profile: [[t, r], ...]
  function longBone(p0, p1, profile, opts = {}) {
    const L = p0.distanceTo(p1);
    const pts = [new THREE.Vector2(0.001, 0)];
    profile.forEach(([t, r]) => pts.push(new THREE.Vector2(r, -t * L)));
    pts.push(new THREE.Vector2(0.001, -L));
    const g = new THREE.LatheGeometry(pts, opts.radial || 22);
    g.scale(opts.sx || 1, 1, opts.sz || 1);
    const dir = p1.clone().sub(p0).normalize();
    const m = basisFrom(dir, opts.front || v(0, 0, 1));
    m.setPosition(p0);
    g.applyMatrix4(m);
    g.computeVertexNormals();
    return g;
  }
  function ellipsoid(c, rx, ry, rz, dirDown, front) {
    const g = new THREE.SphereGeometry(1, 24, 16);
    g.scale(rx, ry, rz);
    if (dirDown) {
      const m = basisFrom(dirDown, front || v(0, 0, 1));
      g.applyMatrix4(m);
    }
    g.translate(c.x, c.y, c.z);
    return g;
  }
  function tubeGeom(points, rfn, opts = {}) {
    const t = new TubeKit.DynTube(opts.segs || 32, opts.radial || 10);
    t.update(points, typeof rfn === 'number' ? () => rfn : rfn, null, opts);
    t.geometry.computeBoundingSphere();
    return t.geometry;
  }
  const lerpR = (stops) => (t) => {
    // stops: [[t, r], ...]
    for (let i = 1; i < stops.length; i++) {
      if (t <= stops[i][0]) {
        const [t0, r0] = stops[i - 1], [t1, r1] = stops[i];
        const k = (t - t0) / Math.max(t1 - t0, 1e-6);
        return r0 + (r1 - r0) * (k * k * (3 - 2 * k));
      }
    }
    return stops[stops.length - 1][1];
  };
  function merge(geoms) {
    // simple merge (non-indexed -> indexed) for static bone parts
    const list = geoms.map(g => (g.index ? g.toNonIndexed() : g));
    let n = 0;
    list.forEach(g => (n += g.attributes.position.count));
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    let o = 0;
    list.forEach(g => {
      pos.set(g.attributes.position.array, o * 3);
      if (!g.attributes.normal) g.computeVertexNormals();
      nor.set(g.attributes.normal.array, o * 3);
      if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
      o += g.attributes.position.count;
    });
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    out.computeBoundingSphere();
    return out;
  }

  /* ------------------------------------------------------------------ */
  /* THORAX (fixed)                                                      */
  /* ------------------------------------------------------------------ */
  const levels = {
    C3: 13.8, C4: 12.3, C5: 10.8, C6: 9.3, C7: 7.6,
  };
  for (let i = 1; i <= 12; i++) levels['T' + i] = 5.5 - 2.4 * (i - 1);
  levels.L1 = -23.6; levels.L2 = -26.4; levels.L3 = -29.2;

  const vertNames = Object.keys(levels);
  vertNames.forEach((name) => {
    const y = levels[name];
    const cerv = name[0] === 'C', lum = name[0] === 'L';
    const r = cerv ? 1.2 : lum ? 2.2 : 1.45 + (parseInt(name.slice(1)) / 12) * 0.5;
    const h = cerv ? 1.05 : lum ? 2.0 : 1.75;
    const zb = -4.5;
    const parts = [];
    const body = new THREE.CylinderGeometry(r, r * 1.04, h, 20, 1);
    body.translate(0, y, zb);
    parts.push(body);
    const tipZ = cerv ? -8.6 - (13.8 - y) * 0.25 : lum ? -9.6 : -10.6;
    const tipY = cerv ? y - 0.4 : lum ? y - 0.3 : y - 1.6;
    parts.push(tubeGeom([v(0, y, zb - r * 0.9), v(0, y - 0.1, -7.4), v(0, tipY, tipZ)], lerpR([[0, 0.55], [0.6, 0.4], [1, 0.32]]), { segs: 12, radial: 8 }));
    // lamina / arch
    parts.push(tubeGeom([v(-r * 0.8, y, zb - r * 0.6), v(-0.9, y, -7.0), v(0, y, -7.5), v(0.9, y, -7.0), v(r * 0.8, y, zb - r * 0.6)], 0.38, { segs: 16, radial: 8 }));
    const tx = cerv ? 2.4 : lum ? 3.6 : 3.1;
    [-1, 1].forEach((s) => parts.push(tubeGeom([v(s * 0.8, y, -6.4), v(s * tx, y + (cerv ? 0 : 0.1), cerv ? -5.4 : -6.9)], 0.32, { segs: 8, radial: 8 })));
    addMesh(root, merge(parts), mats.bone, 'vertebra:' + name);
  });
  // intervertebral discs
  for (let i = 0; i < vertNames.length - 1; i++) {
    const y0 = levels[vertNames[i]], y1 = levels[vertNames[i + 1]];
    const cerv = vertNames[i][0] === 'C';
    const r = cerv ? 1.15 : 1.6;
    const g = new THREE.CylinderGeometry(r, r, Math.max(0.25, (y0 - y1) * 0.22), 18);
    g.translate(0, (y0 + y1) / 2, -4.5);
    const disc = addMesh(root, g, mats.cartilage, null);
    (boneMeshes['vertebra:discs'] = boneMeshes['vertebra:discs'] || []).push(disc);
  }

  // ribs
  const R = [6.0, 8.6, 10.4, 11.8, 12.8, 13.4, 13.7, 13.7, 13.4, 12.8, 11.8, 10.0];
  const Dp = [6.5, 8.0, 9.0, 9.6, 10.0, 10.2, 10.3, 10.3, 10.1, 9.8, 9.3, 8.6];
  const Da = [7.5, 7.8, 8.0, 8.2, 8.4, 8.6, 8.6, 8.5, 8.3, 8.0, 7.5, 7.0];
  const CZ = [-2.5, -2.0, -1.6, -1.3, -1.0, -0.8, -0.6, -0.4, -0.3, -0.2, -0.3, -0.5];
  const PHI_END = [150, 150, 148, 146, 144, 142, 140, 138, 134, 128, 105, 90];
  const Y_END = [3.2, -1.8, -5.6, -8.8, -11.8, -14.6, -17.2, -19.8, -22.5, -25.0, -25.5, -26.5];
  const STERN_Y = [2.0, -3.0, -6.0, -9.0, -12.0, -14.5, -16.5];
  const sternZ = (y) => 6.4 + (2 - y) * 0.11;
  function ribPoint(k, phiDeg, out = 0) {
    const i = k - 1;
    const phi = phiDeg * D2R;
    const yPost = levels['T' + k];
    const e = Math.min(phiDeg / PHI_END[i], 1.15);
    const y = yPost + (Y_END[i] - yPost) * (1 - Math.cos(Math.PI * Math.min(e, 1))) / 2 + (e > 1 ? (Y_END[i] - yPost) * 0.0 : 0);
    const Dz = Math.cos(phi) > 0 ? Dp[i] : Da[i];
    const x = R[i] * Math.sin(phi);
    const z = CZ[i] - Dz * Math.cos(phi);
    const n = v(Math.sin(phi) / R[i], 0, -Math.cos(phi) / Dz).normalize();
    return v(x, y, z).addScaledVector(n, out);
  }
  for (let k = 1; k <= 12; k++) {
    const i = k - 1, yPost = levels['T' + k];
    const pts = [v(1.4, yPost, -5.4), v(3.0, yPost - 0.1, -7.0)];
    for (let ph = 20; ph <= PHI_END[i] + 0.1; ph += 8) pts.push(ribPoint(k, ph));
    const g = tubeGeom(pts, lerpR([[0, 0.38], [0.1, 0.5], [0.85, 0.62], [1, 0.55]]), { segs: 48, radial: 10, ref: v(0, 1, 0), fx: 1.0, fy: 0.5 });
    addMesh(root, g, mats.bone, 'rib:' + k);
    // costal cartilage
    if (k <= 10) {
      const end = ribPoint(k, PHI_END[i]);
      let target;
      if (k <= 7) target = v(1.7, STERN_Y[i], sternZ(STERN_Y[i]));
      else target = [v(3.6, -18.2, 8.0), v(5.8, -20.6, 6.6), v(7.8, -23.0, 4.8)][k - 8];
      const mid = end.clone().lerp(target, 0.5).add(v(0, k > 6 ? 0.8 : 0, 0.5));
      addMesh(root, tubeGeom([end, mid, target], 0.5, { segs: 14, radial: 8, ref: v(0, 1, 0), fy: 0.6 }), mats.cartilage, 'cartilage:' + k);
    }
  }
  // sternum
  {
    const parts = [];
    parts.push(ellipsoid(v(0, -0.6, sternZ(-0.6)), 2.6, 2.4, 0.75));
    parts.push(longBone(v(0, -3.2, sternZ(-3.2)), v(0, -17.8, sternZ(-17.8)), [[0, 1.4], [0.15, 1.5], [0.6, 1.75], [0.9, 1.5], [1, 1.0]], { sz: 0.42 }));
    parts.push(ellipsoid(v(0, -19.6, sternZ(-19.6) - 0.3), 0.8, 1.8, 0.35));
    addMesh(root, merge(parts), mats.bone, 'sternum');
  }

  /* ------------------------------------------------------------------ */
  /* SHOULDER GIRDLE                                                     */
  /* ------------------------------------------------------------------ */
  const J_sc = joint('sc', root, SC);
  const clavDir = AC.clone().sub(SC).normalize();
  swing(J_sc, 'scElev', clavDir, v(0, 1, 0));
  swing(J_sc, 'scProt', clavDir, v(0, 0, 1));
  addMesh(J_sc, tubeGeom([SC, v(6.5, 2.6, 6.6), v(11, 3.4, 4.8), v(14.5, 4.0, 1.0), AC],
    lerpR([[0, 0.95], [0.12, 0.78], [0.5, 0.55], [0.85, 0.62], [1, 0.7]]), { segs: 36, radial: 12, ref: v(0, 1, 0), fx: 0.8, fy: 1.15 }), mats.bone, 'clavicle');

  const J_ac = joint('ac', J_sc, AC);
  // scapula
  const SA = v(8.6, 3.6, -9.9), IA = v(10.2, -10.6, -10.0), LA = v(15.6, 0.0, -3.9);
  const scN = new V().crossVectors(IA.clone().sub(SA), LA.clone().sub(SA)).normalize();
  if (scN.z < 0) scN.multiplyScalar(-1); // anterior (costal) face normal
  axial(J_ac, 'scUp', scN);
  {
    const outline = [SA, v(11, 3.4, -7.8), v(12.5, 2.9, -6.3), v(13.8, 2.6, -4.8), v(15.2, 1.6, -4.0), v(15.6, 0, -3.9),
      v(15.3, -1.6, -4.2), v(14.0, -5, -6.0), v(12.2, -8.4, -8.4), IA, v(9.2, -7, -10.6), v(8.0, -3, -10.7),
      v(7.6, -0.6, -10.6), v(7.9, 1.8, -10.4)];
    const cen = outline.reduce((a, p) => a.add(p), new V()).multiplyScalar(1 / outline.length);
    const e1 = LA.clone().sub(cen); e1.addScaledVector(scN, -e1.dot(scN)).normalize();
    const e2 = new V().crossVectors(scN, e1).normalize();
    const shape = new THREE.Shape(outline.map(p => { const d = p.clone().sub(cen); return new THREE.Vector2(d.dot(e1), d.dot(e2)); }));
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.18, bevelSize: 0.22, bevelSegments: 3, curveSegments: 4 });
    g.translate(0, 0, -0.15);
    const m = new THREE.Matrix4().makeBasis(e1, e2, scN); m.setPosition(cen);
    g.applyMatrix4(m);
    g.computeVertexNormals();
    const parts = [g];
    // thick lateral border & medial border
    parts.push(tubeGeom([v(15.3, -1.6, -4.2), v(14.0, -5, -6.0), v(12.2, -8.4, -8.4), IA], lerpR([[0, 0.6], [1, 0.35]]), { segs: 20, radial: 8 }));
    parts.push(tubeGeom([IA, v(9.2, -7, -10.6), v(8.0, -3, -10.7), v(7.6, -0.6, -10.6), v(7.9, 1.8, -10.4), SA], 0.26, { segs: 24, radial: 8 }));
    // spine of scapula: ribbon from base to crest + crest tube
    const post = scN.clone().multiplyScalar(-1);
    const base = [v(7.7, -0.4, -10.8), v(10, 0.6, -9.6), v(12.4, 1.7, -7.8), v(14.6, 2.7, -5.9)];
    const crest = base.map((p, i) => p.clone().addScaledVector(post, 0.6 + i * 0.45).add(v(0, 0.15 * i, 0)));
    const rib = new THREE.BufferGeometry();
    const rp = [];
    for (let i = 0; i < base.length - 1; i++) {
      const a = base[i], b = base[i + 1], c = crest[i + 1], d = crest[i];
      rp.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z, a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z);
      rp.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z, a.x, a.y, a.z, d.x, d.y, d.z, c.x, c.y, c.z);
    }
    rib.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3));
    rib.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(rp.length / 3 * 2).fill(0), 2));
    rib.computeVertexNormals();
    parts.push(rib);
    parts.push(tubeGeom([...crest, v(16.0, 3.7, -5.0)], lerpR([[0, 0.3], [1, 0.55]]), { segs: 20, radial: 8 }));
    // acromion
    parts.push(tubeGeom([v(15.4, 3.4, -5.2), v(17.2, 4.1, -4.3), v(18.8, 4.4, -2.7), v(18.6, 4.5, -0.9), v(16.9, 4.4, -0.7)],
      lerpR([[0, 0.8], [0.5, 1.0], [1, 0.6]]), { segs: 24, radial: 10, ref: v(0, 1, 0), fx: 0.38, fy: 1.3 }));
    // coracoid
    parts.push(tubeGeom([v(13.8, 2.6, -4.6), v(14.5, 3.3, -2.6), v(15.1, 2.8, 0.4), v(15.5, 1.7, 2.4)], lerpR([[0, 0.75], [0.6, 0.5], [1, 0.45]]), { segs: 20, radial: 10 }));
    parts.push(ellipsoid(v(15.5, 1.6, 2.5), 0.55, 0.45, 0.6));
    addMesh(J_ac, merge(parts), mats.bone, 'scapula');
    // glenoid (articular cartilage)
    const G = v(16.1, 0.0, -3.7);
    const gn = GH.clone().sub(G).normalize();
    addMesh(J_ac, ellipsoid(G, 1.35, 0.42, 1.9, gn.clone().multiplyScalar(-1), v(0, 1, 0)), mats.cartilage, 'scapula');
  }

  /* ------------------------------------------------------------------ */
  /* HUMERUS                                                             */
  /* ------------------------------------------------------------------ */
  const J_gh = joint('gh', J_ac, GH);
  const huDir = E.clone().sub(GH).normalize();
  swing(J_gh, 'shAbd', huDir, v(1, 0, 0));
  swing(J_gh, 'shFlex', huDir, v(0, 0, 1));
  axial(J_gh, 'shRot', huDir);
  {
    const parts = [];
    parts.push(longBone(v(19.2, -2.2, -2.6), v(19.4, -29.0, -2.1), [[0, 1.45], [0.08, 1.25], [0.3, 1.05], [0.62, 1.0], [0.8, 1.2], [0.92, 1.75], [1, 2.1]], { sz: 0.62 }));
    parts.push(ellipsoid(v(19.3, -1.0, -2.5), 1.75, 1.9, 1.7));
    parts.push(ellipsoid(v(20.3, 0.5, -2.7), 1.0, 1.5, 1.35));
    parts.push(ellipsoid(v(19.15, -0.1, -0.85), 0.75, 1.0, 0.6));
    parts.push(ellipsoid(v(20.35, -13, -2.3), 0.45, 1.7, 0.65));
    parts.push(ellipsoid(v(16.5, -29.5, -2.7), 1.0, 0.85, 0.75));
    parts.push(ellipsoid(v(22.2, -29.5, -2.2), 0.7, 0.75, 0.7));
    parts.push(ellipsoid(v(19.4, -29.7, -2.1), 3.0, 1.25, 1.0));
    addMesh(J_gh, merge(parts), mats.bone, 'humerus');
    // articular surfaces
    addMesh(J_gh, new THREE.SphereGeometry(2.3, 32, 24).translate(GH.x, GH.y, GH.z), mats.cartilage, 'humerus');
    const spool = new THREE.LatheGeometry([[0.001, 0], [1.2, 0], [1.25, 0.2], [0.95, 1.05], [1.22, 1.9], [1.15, 2.1], [0.001, 2.1]].map(p => new THREE.Vector2(p[0], p[1])), 24);
    spool.rotateZ(Math.PI / 2); // axis along -X
    spool.translate(19.5, -31.0, -1.8);
    addMesh(J_gh, spool, mats.cartilage, 'humerus');
    addMesh(J_gh, new THREE.SphereGeometry(1.02, 20, 16).translate(20.8, -31.0, -1.5), mats.cartilage, 'humerus');
  }

  /* ------------------------------------------------------------------ */
  /* ELBOW / FOREARM                                                     */
  /* ------------------------------------------------------------------ */
  const J_el = joint('el', J_gh, E);
  const faDir = W.clone().sub(E).normalize();
  swing(J_el, 'elFlex', faDir, v(0, 0, 1));
  {
    const parts = [];
    parts.push(ellipsoid(v(18.6, -30.3, -4.0), 0.95, 1.5, 1.0));
    parts.push(ellipsoid(v(18.6, -32.4, -1.2), 0.85, 0.6, 0.9));
    parts.push(ellipsoid(v(18.75, -32.4, -2.6), 0.9, 1.3, 1.25));
    parts.push(longBone(v(18.75, -31.5, -2.8), v(21.4, -55.0, -2.0), [[0, 1.15], [0.1, 1.0], [0.3, 0.78], [0.7, 0.6], [0.95, 0.56], [1, 0.5]], { sx: 0.85 }));
    parts.push(new THREE.SphereGeometry(0.85, 18, 14).translate(UH.x, UH.y, UH.z));
    parts.push(ellipsoid(v(21.0, -56.7, -2.6), 0.28, 0.6, 0.28));
    addMesh(J_el, merge(parts), mats.bone, 'ulna');
  }
  const J_pr = joint('pr', J_el, RH);
  const prAxis = UH.clone().sub(RH).normalize();
  axial(J_pr, 'pron', prAxis);
  {
    const parts = [];
    const hd = new THREE.CylinderGeometry(1.08, 1.02, 0.9, 26);
    hd.applyMatrix4(basisFrom(prAxis, v(0, 0, 1)));
    hd.translate(RH.x, RH.y, RH.z);
    parts.push(hd);
    parts.push(tubeGeom([v(20.9, -32.9, -1.5), v(21.2, -36.5, -1.3), v(22.6, -43.5, -1.2), v(23.8, -50, -1.1), v(24.2, -55.2, -1.2)],
      lerpR([[0, 0.75], [0.06, 0.58], [0.15, 0.68], [0.5, 0.7], [0.8, 0.95], [0.93, 1.35], [1, 1.5]]), { segs: 40, radial: 14, ref: v(1, 0, 0), fx: 1.0, fy: 0.62 }));
    parts.push(ellipsoid(v(24.2, -55.4, -1.2), 1.55, 0.55, 0.95));
    parts.push(ellipsoid(v(25.7, -56.6, -1.2), 0.35, 0.75, 0.38));
    parts.push(ellipsoid(v(20.45, -35.0, -1.0), 0.5, 0.85, 0.45));
    parts.push(ellipsoid(v(24.0, -55.3, -2.4), 0.3, 0.6, 0.25)); // Lister's tubercle
    addMesh(J_pr, merge(parts), mats.bone, 'radius');
  }

  /* ------------------------------------------------------------------ */
  /* WRIST & HAND                                                        */
  /* ------------------------------------------------------------------ */
  const J_wr = joint('wr', J_pr, W);
  swing(J_wr, 'wrDev', dH, aH);
  swing(J_wr, 'wrFlex', dH, pH);
  const carpals = {
    scaphoid: [[1.5, 1.2, 0.3], [0.85, 1.25, 0.7]],
    lunate: [[0.1, 1.0, 0.0], [0.8, 0.8, 0.8]],
    triquetrum: [[-1.3, 1.3, -0.2], [0.7, 0.7, 0.7]],
    pisiform: [[-1.5, 1.5, 0.95], [0.45, 0.5, 0.45]],
    trapezium: [[2.1, 2.8, 0.5], [0.8, 0.75, 0.7]],
    trapezoid: [[1.0, 3.0, 0.1], [0.6, 0.7, 0.6]],
    capitate: [[-0.2, 2.8, 0.0], [0.75, 1.2, 0.8]],
    hamate: [[-1.5, 2.8, 0.0], [0.75, 1.0, 0.75]],
  };
  Object.entries(carpals).forEach(([name, [c, r]]) => {
    const g = ellipsoid(hand(...c), r[0], r[1], r[2], name === 'scaphoid' ? hdir(0.5, 1, 0) : dH, pH);
    addMesh(J_wr, g, mats.bone, 'carpal:' + name);
  });
  addMesh(J_wr, ellipsoid(hand(-1.3, 3.2, 1.05), 0.3, 0.5, 0.4, dH, pH), mats.bone, 'carpal:hamate');

  // digits
  const MC = {
    2: [[1.3, 3.9, 0.0], [2.3, 10.6, 0.3]],
    3: [[0.0, 3.9, -0.1], [0.4, 10.3, 0.0]],
    4: [[-1.3, 3.8, -0.1], [-1.6, 9.5, 0.1]],
    5: [[-2.4, 3.6, 0.1], [-3.4, 8.7, 0.5]],
  };
  const FDIR = { 2: [0.12, 1, 0], 3: [0.02, 1, 0], 4: [-0.08, 1, 0], 5: [-0.2, 1, 0.05] };
  const PH = { 2: [4.0, 2.4, 1.8], 3: [4.5, 2.8, 1.9], 4: [4.2, 2.7, 1.9], 5: [3.3, 1.9, 1.6] };
  const digit = {}; // n -> {segs:[{p0,p1,L,P,group}], ...}
  const boneProfile = {
    mc: [[0, 0.55], [0.08, 0.5], [0.2, 0.36], [0.7, 0.32], [0.88, 0.45], [0.96, 0.5], [1, 0.35]],
    pp: [[0, 0.5], [0.12, 0.45], [0.3, 0.33], [0.8, 0.3], [0.93, 0.38], [1, 0.3]],
    mp: [[0, 0.42], [0.15, 0.36], [0.4, 0.27], [0.8, 0.26], [0.95, 0.32], [1, 0.25]],
    dp: [[0, 0.36], [0.2, 0.28], [0.6, 0.2], [0.85, 0.3], [0.97, 0.26], [1, 0.12]],
  };
  const segIds = ['metacarpal', 'proximal phalanx', 'middle phalanx', 'distal phalanx'];
  const digitNames = { 1: 'thumb', 2: 'index', 3: 'middle', 4: 'ring', 5: 'little' };
  for (let n = 2; n <= 5; n++) {
    const base = hand(...MC[n][0]), head = hand(...MC[n][1]);
    const fd = hdir(...FDIR[n]);
    const segs = [];
    addMesh(J_wr, longBone(base, head, boneProfile.mc, { sz: 0.8, front: pH }), mats.bone, `bone:${n}:0`);
    addMesh(J_wr, new THREE.SphereGeometry(0.5, 16, 12).translate(head.x, head.y, head.z), mats.bone, `bone:${n}:0`);
    segs.push({ p0: base, p1: head, group: J_wr, L: aH.clone(), P: pH.clone() });
    let parent = J_wr, p = head.clone();
    const names = ['mcp', 'pip', 'dip'];
    const prof = [boneProfile.pp, boneProfile.mp, boneProfile.dp];
    for (let s = 0; s < 3; s++) {
      const j = joint(names[s] + n, parent, p);
      if (s === 0) {
        const away = n === 2 || n === 3 ? aH : aH.clone().multiplyScalar(-1);
        swing(j, 'abd' + n, fd, away);
      }
      swing(j, names[s] + n, fd, pH);
      const p1 = p.clone().addScaledVector(fd, PH[n][s]);
      addMesh(j, longBone(p.clone().addScaledVector(fd, 0.15), p1, prof[s], { sz: 0.78, front: pH }), mats.bone, `bone:${n}:${s + 1}`);
      segs.push({ p0: p.clone(), p1: p1.clone(), group: j, L: aH.clone(), P: pH.clone() });
      parent = j; p = p1;
    }
    digit[n] = segs;
  }
  // thumb
  {
    const CMC = hand(2.7, 3.3, 0.9);
    const tD = hdir(0.62, 0.70, 0.36);
    const q = hdir(-1, 0, 0.25); q.addScaledVector(tD, -q.dot(tD)).normalize(); // pulp direction
    const Lt = pH.clone().addScaledVector(tD, -pH.dot(tD)).addScaledVector(q, -pH.dot(q)).normalize(); // radial side of thumb
    const lens = [4.6, 3.2, 2.6];
    const J_cmc = joint('cmc1', J_wr, CMC);
    swing(J_cmc, 'tCmcA', tD, Lt);
    swing(J_cmc, 'tCmcF', tD, q);
    axial(J_cmc, 'tOpp', tD);
    const segs = [];
    let p = CMC.clone(), parent = J_cmc;
    const prof = [boneProfile.mc, boneProfile.pp, boneProfile.dp];
    for (let s = 0; s < 3; s++) {
      let j = parent;
      if (s === 1) { j = joint('mcp1', parent, p); swing(j, 'tMcp', tD, q); }
      if (s === 2) { j = joint('ip1', parent, p); swing(j, 'tIp', tD, q); }
      const p1 = p.clone().addScaledVector(tD, lens[s]);
      addMesh(j, longBone(p.clone().addScaledVector(tD, s ? 0.15 : 0), p1, prof[s], { sz: 0.8, front: q, sx: s === 0 ? 1.1 : 1 }), mats.bone, `bone:1:${s}`);
      if (s === 0) addMesh(j, new THREE.SphereGeometry(0.52, 16, 12).translate(p1.x, p1.y, p1.z), mats.bone, 'bone:1:0');
      segs.push({ p0: p.clone(), p1: p1.clone(), group: j, L: Lt.clone(), P: q.clone() });
      parent = j; p = p1;
    }
    digit[1] = segs;
  }

  /* ------------------------------------------------------------------ */
  /* Anchors                                                             */
  /* ------------------------------------------------------------------ */
  const boneGroup = { th: root, rib: root, cl: J_sc, sc: J_ac, hu: J_gh, ul: J_el, ra: J_pr, ca: J_wr };
  // returns {group, local: Vector3}
  function resolve(a) {
    const tag = a[0];
    let world, group;
    if (tag === 'f') {
      const [, n, s, t, la, pa] = a;
      const seg = digit[n][s];
      world = seg.p0.clone().lerp(seg.p1, t).addScaledVector(seg.L, la || 0).addScaledVector(seg.P, pa || 0);
      group = seg.group;
    } else if (tag === 'ca') {
      world = hand(a[1], a[2], a[3]); group = J_wr;
    } else if (tag === 'rib') {
      world = ribPoint(a[1], a[2], a[3] || 0); group = root;
    } else {
      world = v(a[1], a[2], a[3]); group = boneGroup[tag];
      if (!group) throw new Error('Unknown anchor bone ' + tag);
    }
    return { group, local: world.clone().sub(group.userData.pivot), world };
  }

  /* ------------------------------------------------------------------ */
  /* Pose                                                                */
  /* ------------------------------------------------------------------ */
  const q = new THREE.Quaternion(), qd = new THREE.Quaternion();
  const tmp = new V();
  const down = v(0, -1, 0);
  function applyPose(pose) {
    // scapulohumeral rhythm: split humeral elevation between GH joint and scapula (~2:1)
    const gh = J_gh.userData.dofs;
    q.identity();
    qd.setFromAxisAngle(gh[0].axis, (pose.shAbd || 0) * D2R); q.multiply(qd);
    qd.setFromAxisAngle(gh[1].axis, (pose.shFlex || 0) * D2R); q.multiply(qd);
    tmp.copy(huDir).applyQuaternion(q);
    const elev = Math.acos(Math.max(-1, Math.min(1, tmp.dot(down)))) / D2R;
    const s = Math.max(0, Math.min(55, (elev - 25) * 0.38));
    const k = elev > 1 ? (elev - s) / elev : 1;
    const eff = Object.assign({}, pose);
    eff.shAbd = (pose.shAbd || 0) * k;
    eff.shFlex = (pose.shFlex || 0) * k;
    eff.scUp = (pose.scUp || 0) + s;
    eff.scElev = (pose.scElev || 0) + s * 0.22;
    eff.scProt = (pose.scProt || 0) + Math.max(0, (pose.shFlex || 0) - 60) * 0.06;
    Object.values(joints).forEach((j) => {
      q.identity();
      j.userData.dofs.forEach((d) => {
        const ang = (eff[d.key] || 0) * d.scale * D2R;
        if (ang) { qd.setFromAxisAngle(d.axis, ang); q.multiply(qd); }
      });
      j.quaternion.copy(q);
    });
    root.updateMatrixWorld(true);
    return eff;
  }

  /* ------------------------------------------------------------------ */
  /* Bone info                                                           */
  /* ------------------------------------------------------------------ */
  const boneInfo = (id) => {
    const [type, a, b] = id.split(':');
    const I = window.BONE_INFO || {};
    if (type === 'bone') {
      const n = +a, s = +b;
      const segName = n === 1 && s === 2 ? 'distal phalanx' : segIds[s];
      const key = s === 0 ? (n === 1 ? 'metacarpal1' : 'metacarpal') : 'phalanx';
      return Object.assign({}, I[key] || {}, { name: `${segName[0].toUpperCase() + segName.slice(1)} — ${digitNames[n]}${s === 0 ? ` (${['', 'first', 'second', 'third', 'fourth', 'fifth'][n]} metacarpal)` : ''}` });
    }
    if (type === 'carpal') return Object.assign({ name: a[0].toUpperCase() + a.slice(1) }, I[a] || {});
    if (type === 'rib') return Object.assign({}, I.rib, { name: `Rib ${a} (left)` });
    if (type === 'cartilage') return Object.assign({}, I.cartilage, { name: `Costal cartilage ${a}` });
    if (type === 'vertebra') return Object.assign({}, I[a[0] === 'C' ? 'cervical' : a[0] === 'T' ? 'thoracic' : 'lumbar'], { name: `Vertebra ${a}` });
    return Object.assign({ name: id }, I[id] || {});
  };

  return {
    root, joints, pickables, boneMeshes, resolve, applyPose, ribPoint, boneInfo,
    frames: { W, E, GH, AC, SC, aH, pH, dH, hand },
  };
};
