/* Dynamic tube geometry: a swept circle/ellipse along a Catmull-Rom spline,
   with a per-sample radius. Used for muscles, tendons, nerves, vessels and
   for several bones (ribs, clavicle, radius...). Rebuilt in place each frame. */
window.makeTubeKit = function (THREE) {
  const V = THREE.Vector3;
  const tmpA = new V(), tmpB = new V();

  class DynTube {
    constructor(segs = 40, radial = 10) {
      this.segs = segs;
      this.radial = radial;
      const nv = (segs + 1) * (radial + 1);
      this.pos = new Float32Array(nv * 3);
      this.nor = new Float32Array(nv * 3);
      this.uv = new Float32Array(nv * 2);
      this.col = new Float32Array(nv * 3).fill(1);
      const idx = [];
      for (let i = 0; i < segs; i++) {
        for (let j = 0; j < radial; j++) {
          const a = i * (radial + 1) + j;
          const b = (i + 1) * (radial + 1) + j;
          idx.push(a, a + 1, b, b, a + 1, b + 1);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setIndex(idx);
      g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2).setUsage(THREE.DynamicDrawUsage));
      g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
      this.geometry = g;
      this.curve = new THREE.CatmullRomCurve3([new V(), new V(0, 1, 0)], false, 'centripetal', 0.5);
      this.P = []; this.T = []; this.N = []; this.B = [];
      for (let i = 0; i <= segs; i++) {
        this.P.push(new V()); this.T.push(new V()); this.N.push(new V()); this.B.push(new V());
      }
      this.len = 0;
    }

    /* points: Vector3[] (>=2). radiusFn(t) -> radius. colorFn(t, out[3]) optional.
       opts.ref: Vector3 orienting the ellipse's first axis; opts.fx / opts.fy: ellipse scale. */
    update(points, radiusFn, colorFn, opts) {
      const { segs, radial, P, T, N, B } = this;
      const c = this.curve;
      c.points = points.length >= 2 ? points : [points[0], points[0].clone().add(new V(0, 0.01, 0))];
      for (let i = 0; i <= segs; i++) c.getPoint(i / segs, P[i]);
      for (let i = 0; i <= segs; i++) {
        const a = P[Math.max(i - 1, 0)], b = P[Math.min(i + 1, segs)];
        T[i].subVectors(b, a);
        if (T[i].lengthSq() < 1e-10) T[i].set(0, -1, 0);
        T[i].normalize();
      }
      const ref = opts && opts.ref;
      if (ref) {
        for (let i = 0; i <= segs; i++) {
          N[i].copy(ref).addScaledVector(T[i], -ref.dot(T[i]));
          if (N[i].lengthSq() < 1e-6) N[i].set(1, 0, 0).addScaledVector(T[i], -T[i].x);
          N[i].normalize();
          B[i].crossVectors(T[i], N[i]).normalize();
        }
      } else {
        // initial normal from a stable world axis, then parallel transport
        const t0 = T[0];
        tmpA.set(0, 0, 1);
        if (Math.abs(t0.z) > 0.9) tmpA.set(1, 0, 0);
        N[0].copy(tmpA).addScaledVector(t0, -tmpA.dot(t0)).normalize();
        for (let i = 1; i <= segs; i++) {
          N[i].copy(N[i - 1]).addScaledVector(T[i], -N[i - 1].dot(T[i]));
          if (N[i].lengthSq() < 1e-8) N[i].copy(N[i - 1]);
          N[i].normalize();
        }
        for (let i = 0; i <= segs; i++) B[i].crossVectors(T[i], N[i]).normalize();
      }
      const fx = (opts && opts.fx) || 1, fy = (opts && opts.fy) || 1;
      let L = 0;
      const pos = this.pos, nor = this.nor, uv = this.uv, col = this.col;
      const rgb = [1, 1, 1];
      let k = 0, ku = 0;
      for (let i = 0; i <= segs; i++) {
        if (i > 0) L += P[i].distanceTo(P[i - 1]);
        const t = i / segs;
        const r = radiusFn(t);
        if (colorFn) colorFn(t, rgb);
        for (let j = 0; j <= radial; j++) {
          const th = (j / radial) * Math.PI * 2;
          const cs = Math.cos(th), sn = Math.sin(th);
          const nx = cs * N[i].x * fx + sn * B[i].x * fy;
          const ny = cs * N[i].y * fx + sn * B[i].y * fy;
          const nz = cs * N[i].z * fx + sn * B[i].z * fy;
          pos[k] = P[i].x + nx * r; pos[k + 1] = P[i].y + ny * r; pos[k + 2] = P[i].z + nz * r;
          // normal of an ellipse: swap scales
          tmpB.set(cs * N[i].x * fy + sn * B[i].x * fx, cs * N[i].y * fy + sn * B[i].y * fx, cs * N[i].z * fy + sn * B[i].z * fx).normalize();
          nor[k] = tmpB.x; nor[k + 1] = tmpB.y; nor[k + 2] = tmpB.z;
          col[k] = rgb[0]; col[k + 1] = rgb[1]; col[k + 2] = rgb[2];
          uv[ku] = L / 3.0; uv[ku + 1] = j / radial;
          k += 3; ku += 2;
        }
      }
      this.len = L;
      const g = this.geometry;
      g.attributes.position.needsUpdate = true;
      g.attributes.normal.needsUpdate = true;
      g.attributes.uv.needsUpdate = true;
      g.attributes.color.needsUpdate = true;
      g.boundingSphere = null;
      g.boundingBox = null;
      return this;
    }

    pointAt(t, out) { return this.curve.getPoint(t, out); }
  }

  return { DynTube };
};
