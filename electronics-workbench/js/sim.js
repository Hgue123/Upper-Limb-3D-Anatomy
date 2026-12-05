// Circuit simulator: modified nodal analysis with Newton–Raphson for non-linear parts
// and backward-Euler companion models for capacitors and inductors.
// Node 0 is the reference; every other node gets a tiny leak to it so floating circuits stay solvable.

export const VT = 0.025852;
const GMIN = 1e-12, LEAK = 1e-9, ZK = 5e-3;   // ZK: zener current at exactly its breakdown voltage

function pnjlim(vnew, vold, vt, vcrit) {
  if (vnew > vcrit && Math.abs(vnew - vold) > 2 * vt) {
    if (vold > 0) { const arg = 1 + (vnew - vold) / vt; vnew = arg > 0 ? vold + vt * Math.log(arg) : vcrit; }
    else vnew = vt * Math.log(Math.max(vnew / vt, 1e-30));
  }
  return vnew;
}
const clampStep = (vnew, vold, max) => vnew - vold > max ? vold + max : vold - vnew > max ? vold - max : vnew;

export class Sim {
  constructor(n) {
    this.n = n; this.x = new Float64Array(n + 1); this.prev = new Float64Array(n + 1);
    this.els = []; this.t = 0; this.dt = 1e-3; this.nonlinear = false; this.dynamic = false; this.converged = true; this.comps = null;
  }
  add(el) { this.els.push(el); if (el.nl) this.nonlinear = true; if (el.dyn) this.dynamic = true; this.comps = null; return el; }
  v(a) { return a > 0 ? this.x[a] : 0; }
  vp(a) { return a > 0 ? this.prev[a] : 0; }
  /** Split the circuit into independent pieces and order each piece's nodes so busy rails are eliminated last. */
  _prepare() {
    const n = this.n, parent = Int32Array.from({ length: n + 1 }, (_, i) => i), deg = new Int32Array(n + 1);
    const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
    for (const e of this.els) { const ns = (e.nodes?.() || []).filter(Boolean); for (const a of ns) deg[a] += ns.length; for (let i = 1; i < ns.length; i++) { const ra = find(ns[0]), rb = find(ns[i]); if (ra !== rb) parent[ra] = rb; } }
    const groups = new Map();
    for (let a = 1; a <= n; a++) { const r = find(a); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(a); }
    this.comps = [];
    for (const nodes of groups.values()) {
      nodes.sort((a, b) => deg[a] - deg[b]);
      const m = nodes.length, ix = new Int32Array(n + 1); nodes.forEach((a, i) => (ix[a] = i + 1));
      this.comps.push({ nodes, m, ix, A: new Float64Array(m * m), z: new Float64Array(m), els: [], nl: false });
    }
    const compOf = new Map(this.comps.flatMap(c => c.nodes.map(a => [a, c])));
    for (const e of this.els) { const a = (e.nodes?.() || []).find(Boolean); const c = a ? compOf.get(a) : null; if (c) { c.els.push(e); if (e.nl) c.nl = true; } }
    this.comps = this.comps.filter(c => c.els.length);
  }
  // stamps (into the component being solved)
  G(a, b, g) { const C = this.cur, m = C.m, A = C.A; a = C.ix[a]; b = C.ix[b]; if (a) A[(a - 1) * m + a - 1] += g; if (b) A[(b - 1) * m + b - 1] += g; if (a && b) { A[(a - 1) * m + b - 1] -= g; A[(b - 1) * m + a - 1] -= g; } }
  /** Current i flows out of node a, through the source, into node b. */
  I(a, b, i) { const C = this.cur; a = C.ix[a]; b = C.ix[b]; if (a) C.z[a - 1] -= i; if (b) C.z[b - 1] += i; }
  /** Linearised terminal current: I(t) ≈ I0 + Σ g·(v(np) − v(nn) − v0). */
  NL(t, I0, terms) {
    const C = this.cur; t = C.ix[t]; if (!t) return; const m = C.m, row = (t - 1) * m; let rhs = I0;
    for (const [g, np, nn, v0] of terms) { const p = C.ix[np], q = C.ix[nn]; if (p) C.A[row + p - 1] += g; if (q) C.A[row + q - 1] -= g; rhs -= g * v0; }
    C.z[t - 1] -= rhs;
  }
  step(dt) {
    this.dt = dt; if (!this.n) { this.t += dt; return; }
    if (!this.comps) this._prepare();
    for (const e of this.els) e.pre?.(this);
    let allOk = true;
    for (const C of this.comps) {
      this.cur = C; const m = C.m, maxIt = C.nl ? 80 : 1; let ok = false;
      for (let it = 0; it < maxIt; it++) {
        C.A.fill(0); C.z.fill(0); this.limited = false;
        for (let i = 0; i < m; i++) C.A[i * m + i] += LEAK;
        for (const e of C.els) e.stamp(this);
        const sol = solve(C.A, C.z, m);
        if (!sol) break;
        let diff = 0;
        for (let i = 0; i < m; i++) { const a = C.nodes[i], d = Math.abs(sol[i] - this.x[a]); if (d > diff) diff = d; this.x[a] = sol[i]; }
        if (!C.nl || (it > 0 && diff < 1.1e-5 && !this.limited)) { ok = true; break; }
      }
      if (!ok) allOk = false;
    }
    this.converged = allOk;
    for (const e of this.els) e.post?.(this);
    this.prev.set(this.x); this.t += dt;
  }
}

/** Gaussian elimination on a sparse-ish matrix: threshold pivoting that prefers the diagonal, and row updates that only touch non-zeros. */
function solve(M, b, n) {
  const x = Float64Array.from(b), nz = new Int32Array(n);
  for (let c = 0; c < n; c++) {
    let p = c, diag = Math.abs(M[c * n + c]), best = diag;
    for (let r = c + 1; r < n; r++) { const v = Math.abs(M[r * n + c]); if (v > best) { best = v; p = r; } }
    if (best < 1e-300) continue;
    if (diag >= 0.01 * best) p = c;
    if (p !== c) { for (let k = c; k < n; k++) { const t = M[c * n + k]; M[c * n + k] = M[p * n + k]; M[p * n + k] = t; } const t = x[c]; x[c] = x[p]; x[p] = t; }
    const piv = M[c * n + c], rc = c * n; let cnt = 0;
    for (let k = c + 1; k < n; k++) if (M[rc + k] !== 0) nz[cnt++] = k;
    for (let r = c + 1; r < n; r++) {
      const rr = r * n, f = M[rr + c] / piv; if (f === 0) continue;
      M[rr + c] = 0; for (let j = 0; j < cnt; j++) { const k = nz[j]; M[rr + k] -= f * M[rc + k]; }
      x[r] -= f * x[c];
    }
  }
  for (let r = n - 1; r >= 0; r--) {
    let s = x[r]; const rr = r * n; for (let k = r + 1; k < n; k++) { const a = M[rr + k]; if (a !== 0) s -= a * x[k]; }
    const d = M[rr + r]; x[r] = Math.abs(d) < 1e-300 ? 0 : s / d;
    if (!Number.isFinite(x[r])) return null;
  }
  return x;
}

// ───────────────────────── elements ─────────────────────────
// Every element reports `i` (current from its first to its second terminal) after each step.

export class Resistor {
  nodes() { return [this.a, this.b]; }

  constructor(a, b, r) { this.a = a; this.b = b; this.r = r; this.i = 0; }
  get g() { const r = typeof this.r === 'function' ? this.r() : this.r; return 1 / Math.max(1e-4, r); }
  pre() { this._g = this.g; }
  stamp(S) { S.G(this.a, this.b, this._g); }
  post(S) { this.i = (S.v(this.a) - S.v(this.b)) * this._g; }
}
/** Switch: closed() decides each step. */
export class Switch {
  nodes() { return [this.a, this.b]; }

  constructor(a, b, closed, ron = 0.03) { this.a = a; this.b = b; this.closed = closed; this.ron = ron; this.i = 0; }
  pre() { this._g = this.closed() ? 1 / this.ron : 1e-10; }
  stamp(S) { S.G(this.a, this.b, this._g); }
  post(S) { this.i = (S.v(this.a) - S.v(this.b)) * this._g; }
}
/** Source with internal resistance (Norton form). V() may return null for "off" (high impedance). */
export class Source {
  nodes() { return [this.p, this.n]; }

  constructor(p, n, V, r = 0.05) { this.p = p; this.n = n; this.V = V; this.r = r; this.i = 0; }
  pre(S) { const V = typeof this.V === 'function' ? this.V(S) : this.V; this._v = V; this._r = typeof this.r === 'function' ? this.r(S) : this.r; }
  stamp(S) { if (this._v == null) return; const g = 1 / this._r; S.G(this.p, this.n, g); S.I(this.n, this.p, this._v * g); }
  post(S) { this.i = this._v == null ? 0 : (this._v - (S.v(this.p) - S.v(this.n))) / this._r; }   // current delivered out of p
}
/** Ideal-ish current source: pushes I() out of node a into node b through the external circuit (i.e. out of b). */
export class CurrentSource {
  nodes() { return [this.a, this.b]; }

  constructor(a, b, I) { this.a = a; this.b = b; this.Ifn = I; this.i = 0; }
  pre(S) { this._i = typeof this.Ifn === 'function' ? this.Ifn(S) : this.Ifn; }
  stamp(S) { if (this._i) S.I(this.a, this.b, this._i); }
  post() { this.i = this._i || 0; }
}
export class Capacitor {
  nodes() { return [this.a, this.b]; }

  constructor(a, b, C) { this.a = a; this.b = b; this.C = C; this.vc = 0; this.i = 0; this.dyn = true; }
  stamp(S) { const g = this.C / S.dt; S.G(this.a, this.b, g); S.I(this.b, this.a, g * this.vc); }
  post(S) { const v = S.v(this.a) - S.v(this.b); this.i = this.C * (v - this.vc) / S.dt; this.vc = v; }
}
export class Inductor {
  nodes() { return [this.a, this.b]; }

  constructor(a, b, L) { this.a = a; this.b = b; this.L = L; this.il = 0; this.i = 0; this.dyn = true; }
  stamp(S) { const g = S.dt / this.L; S.G(this.a, this.b, g); S.I(this.a, this.b, this.il); }
  post(S) { const v = S.v(this.a) - S.v(this.b); this.il += S.dt / this.L * v; this.i = this.il; }
}

/** Diode (LEDs too). p = { is, n, bv (zener breakdown), off() } */
export class Diode {
  nodes() { return [this.a, this.k]; }

  constructor(a, k, p = {}) {
    this.a = a; this.k = k; this.is = p.is ?? 1e-14; this.nvt = (p.n ?? 1) * VT; this.bv = p.bv; this.off = p.off;
    this.vcrit = this.nvt * Math.log(this.nvt / (Math.SQRT2 * this.is)); this.vd = 0; this.i = 0; this.nl = true; this._id = 0; this._gd = 0;
  }
  stamp(S) {
    if (this.off?.()) { S.G(this.a, this.k, 1e-10); return; }
    const raw = S.v(this.a) - S.v(this.k); let vd = pnjlim(raw, this.vd, this.nvt, this.vcrit);
    if (this.bv && vd < -this.bv + 0.5) { const vr = -vd - this.bv; const lim = pnjlim(vr, -this.vd - this.bv, this.nvt, this.vcrit); vd = -(lim + this.bv); }
    if (Math.abs(vd - raw) > 1e-9) S.limited = true;
    this.vd = vd;
    const e = Math.exp(Math.min(vd / this.nvt, 90));
    let id = this.is * (e - 1), gd = this.is * e / this.nvt + GMIN;
    if (this.bv) { const er = Math.exp(Math.min((-vd - this.bv) / this.nvt, 90)); id -= ZK * er; gd += ZK * er / this.nvt; }
    S.NL(this.a, id, [[gd, this.a, this.k, vd]]); S.NL(this.k, -id, [[-gd, this.a, this.k, vd]]);
    this._id = id; this._gd = gd;
  }
  post(S) {
    if (this.off?.()) { this.i = 0; return; }
    // current of the last linearised model — equal to the real one once Newton has converged, and never explodes if it hasn't
    this.i = this._id + this._gd * (S.v(this.a) - S.v(this.k) - this.vd);
  }
}
/** LED: a diode whose model gives ~20 mA at its forward voltage. */
export const ledModel = (vf) => ({ is: 0.02 / Math.exp(vf / (2 * VT)), n: 2 });

/** Bipolar transistor (Ebers–Moll). pol = +1 NPN, −1 PNP. */
export class BJT {
  nodes() { return [this.c, this.b, this.e]; }

  constructor(c, b, e, pol = 1, p = {}) {
    this.c = c; this.b = b; this.e = e; this.pol = pol; this.is = p.is ?? 1e-14; this.bf = p.bf ?? 150; this.br = p.br ?? 2; this.nvt = (p.n ?? 1) * VT;
    this.vcrit = this.nvt * Math.log(this.nvt / (Math.SQRT2 * this.is)); this.vbe = 0; this.vbc = 0; this.nl = true; this.ic = 0; this.ib = 0; this.i = 0;
  }
  _calc(vbe, vbc) {
    const ef = Math.exp(Math.min(vbe / this.nvt, 90)), er = Math.exp(Math.min(vbc / this.nvt, 90));
    const If = this.is * (ef - 1), Ir = this.is * (er - 1), gf = this.is * ef / this.nvt + GMIN, gr = this.is * er / this.nvt + GMIN;
    return { Ic: If - Ir - Ir / this.br, Ib: If / this.bf + Ir / this.br, gf, gr };
  }
  stamp(S) {
    const p = this.pol, { b, c, e } = this;
    let vbe = p * (S.v(b) - S.v(e)), vbc = p * (S.v(b) - S.v(c));
    const rbe = vbe, rbc = vbc; vbe = pnjlim(vbe, this.vbe, this.nvt, this.vcrit); vbc = pnjlim(vbc, this.vbc, this.nvt, this.vcrit);
    if (Math.abs(vbe - rbe) > 1e-9 || Math.abs(vbc - rbc) > 1e-9) S.limited = true;
    this.vbe = vbe; this.vbc = vbc;
    const { Ic, Ib, gf, gr } = this._calc(vbe, vbc);
    const dIc_be = gf, dIc_bc = -gr - gr / this.br, dIb_be = gf / this.bf, dIb_bc = gr / this.br;
    // junction node pairs (with polarity folded in)
    const BE = p > 0 ? [b, e] : [e, b], BC = p > 0 ? [b, c] : [c, b];
    const term = (dbe, dbc, s) => [[s * dbe, BE[0], BE[1], vbe], [s * dbc, BC[0], BC[1], vbc]];
    S.NL(c, p * Ic, term(dIc_be, dIc_bc, p));
    S.NL(b, p * Ib, term(dIb_be, dIb_bc, p));
    S.NL(e, -p * (Ic + Ib), term(-(dIc_be + dIb_be), -(dIc_bc + dIb_bc), p));
  }
  post() { const r = this._calc(this.vbe, this.vbc); this.ic = r.Ic; this.ib = r.Ib; this.i = r.Ic; }
}

/** MOSFET (square law) with body diode. pol = +1 N-channel, −1 P-channel. */
export class MOSFET {
  nodes() { return [this.d, this.g, this.s]; }

  constructor(d, g, s, pol = 1, p = {}) {
    this.d = d; this.g = g; this.s = s; this.pol = pol; this.vth = p.vth ?? 1.5; this.k = p.k ?? 10; this.lambda = p.lambda ?? 0.01;
    this.vgs = 0; this.vds = 0; this.nl = true; this.i = 0;
    this.body = pol > 0 ? new Diode(s, d, { is: 1e-12 }) : new Diode(d, s, { is: 1e-12 });
  }
  _f(vgs, vds) {
    const vov = vgs - this.vth;
    if (vov <= 0) return { id: 1e-9 * vds, gm: 0, gds: 1e-9 };
    const lam = 1 + this.lambda * vds;
    if (vds < vov) return { id: this.k * (vov * vds - vds * vds / 2) * lam, gm: this.k * vds * lam, gds: this.k * (vov - vds) * lam + this.k * (vov * vds - vds * vds / 2) * this.lambda };
    return { id: this.k / 2 * vov * vov * lam, gm: this.k * vov * lam, gds: this.k / 2 * vov * vov * this.lambda };
  }
  stamp(S) {
    const p = this.pol, { d, g, s } = this;
    let vgs = p * (S.v(g) - S.v(s)), vds = p * (S.v(d) - S.v(s));
    const rg = vgs, rd = vds; vgs = clampStep(vgs, this.vgs, 0.6); vds = clampStep(vds, this.vds, 3);
    if (rg !== vgs || rd !== vds) S.limited = true;
    this.vgs = vgs; this.vds = vds;
    let id, dg, dd;   // derivatives wrt vgs and vds
    if (vds >= 0) { const r = this._f(vgs, vds); id = r.id; dg = r.gm; dd = r.gds; }
    else { const r = this._f(vgs - vds, -vds); id = -r.id; dg = -r.gm; dd = r.gm + r.gds; }
    const GS = p > 0 ? [g, s] : [s, g], DS = p > 0 ? [d, s] : [s, d];
    S.NL(d, p * id, [[p * dg, GS[0], GS[1], vgs], [p * dd, DS[0], DS[1], vds]]);
    S.NL(s, -p * id, [[-p * dg, GS[0], GS[1], vgs], [-p * dd, DS[0], DS[1], vds]]);
    this.body.stamp(S);
  }
  post(S) { const p = this.pol; const vgs = p * (S.v(this.g) - S.v(this.s)), vds = p * (S.v(this.d) - S.v(this.s)); this.i = vds >= 0 ? this._f(vgs, vds).id : -this._f(vgs - vds, -vds).id; this.body.post(S); }
}

/** Op-amp / comparator stage: output follows A·(v+ − v−) between its rails. */
export class OpAmp {
  nodes() { return [this.p, this.m, this.o]; }

  constructor(p, m, o, vcc, vee, opt = {}) {
    this.p = p; this.m = m; this.o = o; this.vcc = vcc; this.vee = vee; this.A = opt.gain ?? 2e4; this.rout = opt.rout ?? 15; this.hiDrop = opt.hiDrop ?? 1.5; this.loDrop = opt.loDrop ?? 0.02;
    this.openCollector = !!opt.oc; this.nl = true; this.i = 0;
  }
  pre(S) { this.hi = S.vp(this.vcc) - this.hiDrop; this.lo = S.vp(this.vee) + this.loDrop; this.on = S.vp(this.vcc) - S.vp(this.vee) > 2.5; }
  stamp(S) {
    if (!this.on) return;
    const mid = (this.hi + this.lo) / 2, half = Math.max(0.05, (this.hi - this.lo) / 2), k = this.A / half;
    // limit the linearisation point so Newton never jumps straight across the high-gain region
    let x = (S.v(this.p) - S.v(this.m)) * k; const xo = this.xo ?? 0;
    const lim = Math.max(0.5, Math.abs(xo) * 0.5);
    if (Math.abs(x - xo) > lim) { x = xo + Math.sign(x - xo) * lim; if (Math.abs(Math.tanh(x) - Math.tanh(xo)) > 1e-6) S.limited = true; }
    this.xo = x; const vd = x / k;
    const th = Math.tanh(x), vt = mid + half * th, dvt = this.A * (1 - th * th) + 1e-3;
    if (this.openCollector) { // sinks to vee when output wants low, otherwise open
      const g = (1 - (th + 1) / 2) / this.rout + 1e-10; S.G(this.o, this.vee, g); return;
    }
    const g = 1 / this.rout, vo = S.v(this.o);
    S.NL(this.o, (vo - vt) * g, [[g, this.o, 0, vo], [-dvt * g, this.p, this.m, vd]]);
  }
  post(S) { this.i = 0; void S; }
}
