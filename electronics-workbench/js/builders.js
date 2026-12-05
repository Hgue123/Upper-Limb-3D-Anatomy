// 3D builders for every part on the bench. Units are millimetres; +y is up, +z points at the viewer.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const PITCH = 2.54;
const SRGB = THREE.SRGBColorSpace;
const MATS = new Map();

export function mat(color, o = {}) {
  const key = color + JSON.stringify(o);
  if (!o.unique && MATS.has(key)) return MATS.get(key);
  const m = new THREE.MeshStandardMaterial({ color, roughness: o.r ?? 0.6, metalness: o.m ?? 0, transparent: o.op != null, opacity: o.op ?? 1 });
  if (o.e) { m.emissive = new THREE.Color(o.e); m.emissiveIntensity = o.ei ?? 1; }
  if (!o.unique) MATS.set(key, m);
  return m;
}
const GOLD = () => mat('#d4b25a', { r: 0.3, m: 0.9 });
const STEEL = () => mat('#c9ccd1', { r: 0.3, m: 0.85 });
const BLACK = () => mat('#1d1d20', { r: 0.55 });

export function box(w, h, d, color, o = {}) {
  const geo = o.round ? new RoundedBoxGeometry(w, h, d, 2, Math.min(o.round, w / 2, h / 2, d / 2)) : new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Mesh(geo, color instanceof THREE.Material ? color : mat(color, o));
  m.castShadow = true; m.receiveShadow = true; return m;
}
export function cyl(r, h, color, o = {}) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(o.r2 ?? r, r, h, o.seg ?? 24, 1, !!o.open), color instanceof THREE.Material ? color : mat(color, o));
  m.castShadow = true; m.receiveShadow = true; return m;
}
const at = (m, x, y, z) => { m.position.set(x, y, z); return m; };

/** A canvas drawn in millimetre units (scale px per mm). */
export function canvasTex(wmm, dmm, draw, scale = 10) {
  const c = document.createElement('canvas');
  c.width = Math.max(4, Math.ceil(wmm * scale)); c.height = Math.max(4, Math.ceil(dmm * scale));
  const g = c.getContext('2d'); g.scale(scale, scale);
  draw?.(g, wmm, dmm);
  const t = new THREE.CanvasTexture(c); t.colorSpace = SRGB; t.anisotropy = 4;
  return { c, g, t, scale };
}
/** A flat textured plane lying on y = 0, facing up. */
export function topPlane(w, d, tex, o = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: tex, roughness: o.r ?? 0.55, metalness: 0, transparent: !!o.transparent }));
  m.rotation.x = -Math.PI / 2; m.receiveShadow = true; return m;
}
function label(g, text, x, y, size, o = {}) {
  g.save(); g.translate(x, y); if (o.rot) g.rotate(o.rot);
  g.font = `${o.weight ?? 600} ${size}px ${o.font ?? 'ui-monospace, Menlo, Consolas, monospace'}`;
  g.fillStyle = o.color ?? 'rgba(255,255,255,.92)'; g.textAlign = o.align ?? 'center'; g.textBaseline = 'middle';
  g.fillText(text, 0, 0); g.restore();
}

let GLOWTEX = null;
function glowTex() {
  if (GLOWTEX) return GLOWTEX;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  GLOWTEX = new THREE.CanvasTexture(c); return GLOWTEX;
}
export function glowSprite(color, size) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.set(size, size, 1); s.raycast = () => {}; s.userData.size = size; return s;
}
/** A light-emitting thing: a mesh whose material glows, plus a halo sprite. */
function lamp(mesh, color, size, parts, name) {
  mesh.material = mesh.material.clone();
  const s = glowSprite(color, size); s.position.copy(mesh.position); s.position.y += 1;
  const l = { mesh, sprite: s, color: new THREE.Color(color), base: mesh.material.color.clone() };
  (parts.lamps ||= {})[name] = l; return s;
}
export function setLamp(l, level, color) {
  if (!l) return;
  level = Math.max(0, Math.min(1.4, level || 0));
  const c = color ? new THREE.Color(color) : l.color;
  l.mesh.material.emissive = c; l.mesh.material.emissiveIntensity = level * 2.2;
  l.sprite.material.color = c; l.sprite.material.opacity = Math.min(1, level * 0.95);
  const s = l.sprite.userData.size * (0.6 + Math.min(level, 1) * 0.7); l.sprite.scale.set(s, s, 1);
}

// ───────────────────────── pins ─────────────────────────
const PIN_STYLE = {
  male: { up: 8.4 }, female: { up: 8.5 }, down: { up: 0.4 }, pad: { up: 0.15 }, term: { up: 7.6 }, jack: { up: 0 }, leg: { up: 0 }, wire: { up: 0 },
};
/** Lay out a row of pins; returns [{n, x, z, style}] relative to the PCB centre. */
function rowPins(row, w, d) {
  const names = Array.isArray(row.p) ? row.p : row.p.split(' ');
  const pitch = row.pitch ?? (row.style === 'term' ? 5.08 : PITCH), n = names.length, span = (n - 1) * pitch;
  let x0, z0, dx = 0, dz = 0;
  const inset = row.inset ?? (row.style === 'term' ? 4 : 1.6);
  if (row.at) { [x0, z0] = row.at; (row.dir === 'z' ? (dz = pitch) : (dx = pitch)); }
  else if (row.side === 's' || row.side === 'n') { x0 = -span / 2 + (row.shift ?? 0); z0 = row.side === 's' ? d / 2 - inset : -d / 2 + inset; dx = pitch; }
  else { z0 = -span / 2 + (row.shift ?? 0); x0 = row.side === 'e' ? w / 2 - inset : -w / 2 + inset; dz = pitch; }
  if (row.rev) { x0 += dx * (n - 1); z0 += dz * (n - 1); dx = -dx; dz = -dz; }
  return names.map((nm, i) => ({ n: nm, x: x0 + dx * i, z: z0 + dz * i, style: row.style ?? 'male', row }));
}

/**
 * Generic printed-circuit module: a PCB with header rows and features on top.
 * L = { w, d, pcb, label, sub, rows, feats, lift, t, holes, art(g,w,d), labelAt:[x,z], ink }
 */
export function buildModule(L) {
  const g = new THREE.Group(), parts = {};
  const w = L.w, d = L.d, T = L.t ?? 1.6;
  const anyDown = (L.rows || []).some(r => r.style === 'down');
  const base = L.lift ?? (anyDown ? 8.5 : 0);      // PCB bottom
  const top = base + T;
  const pins = (L.rows || []).flatMap(r => rowPins(r, w, d));
  const ink = L.ink ?? 'rgba(255,255,255,.93)';
  const pcbColor = L.pcb ?? '#1b5fa8';
  // PCB body
  const body = box(w, T, d, pcbColor, { round: L.round ?? 0.6, r: 0.5 });
  body.position.y = base + T / 2; g.add(body);
  // silkscreen
  const tex = canvasTex(w, d, (cg) => {
    cg.fillStyle = pcbColor; cg.fillRect(0, 0, w, d);
    cg.strokeStyle = 'rgba(255,255,255,.35)'; cg.lineWidth = 0.25; cg.strokeRect(0.8, 0.8, w - 1.6, d - 1.6);
    if (L.holes !== false && w > 18 && d > 14) for (const [hx, hy] of [[2.6, 2.6], [w - 2.6, 2.6], [2.6, d - 2.6], [w - 2.6, d - 2.6]]) {
      cg.fillStyle = '#c9b46a'; cg.beginPath(); cg.arc(hx, hy, 1.7, 0, 7); cg.fill(); cg.fillStyle = '#2a2a2a'; cg.beginPath(); cg.arc(hx, hy, 1.05, 0, 7); cg.fill();
    }
    L.art?.(cg, w, d);
    for (const p of pins) {
      const cx = p.x + w / 2, cy = p.z + d / 2;
      cg.fillStyle = '#d8c070'; cg.beginPath(); cg.arc(cx, cy, p.style === 'term' ? 0 : 0.95, 0, 7); cg.fill();
      if (p.row.labels === false) continue;
      const vertical = p.row.side === 'n' || p.row.side === 's' || (p.row.at && p.row.dir !== 'z');
      const towards = p.row.side === 'n' || (p.row.at && p.z < 0) ? 1 : -1;
      const sideX = p.row.side === 'w' || (p.row.at && p.row.dir === 'z' && p.x < 0) ? 1 : -1;
      const fs = Math.min(1.45, (p.row.pitch ?? PITCH) * 0.62);
      if (p.style === 'term') continue;
      if (vertical) label(cg, p.n, cx, cy + towards * (2.0 + p.n.length * fs * 0.3), fs, { rot: -Math.PI / 2, color: ink });
      else label(cg, p.n, cx + sideX * (1.8 + p.n.length * fs * 0.32), cy, fs, { color: ink });
    }
    if (L.label) label(cg, L.label, w / 2 + (L.labelAt?.[0] ?? 0), d / 2 + (L.labelAt?.[1] ?? 0), L.labelSize ?? Math.min(3.2, w / (L.label.length * 0.75)), { color: ink, weight: 700, font: 'system-ui, sans-serif' });
    if (L.sub) label(cg, L.sub, w / 2 + (L.labelAt?.[0] ?? 0), d / 2 + (L.labelAt?.[1] ?? 0) + (L.labelSize ?? 3) * 0.95, Math.min(1.8, (L.labelSize ?? 3) * 0.55), { color: ink, weight: 500, font: 'system-ui, sans-serif' });
  }, L.texScale ?? (w * d > 6000 ? 8 : 12));
  const plane = topPlane(w - 0.2, d - 0.2, tex.t); plane.position.y = top + 0.02; g.add(plane);
  parts.silk = tex;
  // header pins (merged)
  const gold = [], plastic = [];
  const outPins = [];
  for (const p of pins) {
    const st = p.style;
    if (st === 'male') {
      plastic.push(new THREE.BoxGeometry(2.4, 2.5, 2.4).translate(p.x, top + 1.25, p.z));
      gold.push(new THREE.BoxGeometry(0.64, 9.5, 0.64).translate(p.x, top + 3.6, p.z));
      outPins.push({ n: p.n, x: p.x, y: top + 8.4, z: p.z });
    } else if (st === 'female') {
      plastic.push(new THREE.BoxGeometry(2.5, 8.5, 2.5).translate(p.x, top + 4.25, p.z));
      outPins.push({ n: p.n, x: p.x, y: top + 8.5, z: p.z });
    } else if (st === 'down') {
      plastic.push(new THREE.BoxGeometry(2.4, 2.5, 2.4).translate(p.x, base - 1.25, p.z));
      gold.push(new THREE.BoxGeometry(0.64, base + T + 0.6, 0.64).translate(p.x, (base + T + 0.6) / 2, p.z));
      outPins.push({ n: p.n, x: p.x, y: top + 0.6, z: p.z, plug: true, by: 0 });
    } else if (st === 'pad') {
      outPins.push({ n: p.n, x: p.x, y: top + 0.15, z: p.z });
    } else if (st === 'term') {
      const tw = p.row.pitch ?? 5.08;
      const tb = box(tw - 0.1, 8, 7.4, p.row.color ?? '#2f7fd0', { round: 0.4 });
      if (p.row.dir === 'z' || p.row.side === 'e' || p.row.side === 'w') tb.rotation.y = Math.PI / 2;
      at(tb, p.x, top + 4, p.z); g.add(tb);
      const sc = cyl(1.5, 0.6, STEEL()); at(sc, p.x, top + 8.1, p.z); g.add(sc);
      outPins.push({ n: p.n, x: p.x, y: top + 8.3, z: p.z });
    }
  }
  if (plastic.length) { const m = new THREE.Mesh(mergeGeometries(plastic), BLACK()); m.castShadow = true; g.add(m); }
  if (gold.length) { const m = new THREE.Mesh(mergeGeometries(gold), GOLD()); g.add(m); }
  for (const f of L.feats || []) addFeat(g, f, top, parts);
  return { group: g, pins: outPins, parts, top };
}

/** Features that sit on top of a PCB. */
function addFeat(g, f, y, parts) {
  const x = f.x ?? 0, z = f.z ?? 0;
  switch (f.t) {
    case 'chip': {
      const h = f.h ?? 1.2, m = box(f.w, h, f.d, f.color ?? '#1c1c1f', { r: 0.4, round: 0.25 });
      at(m, x, y + h / 2, z); g.add(m);
      if (f.label) { const tx = canvasTex(f.w, f.d, (cg) => { cg.fillStyle = f.color ?? '#1c1c1f'; cg.fillRect(0, 0, f.w, f.d); label(cg, f.label, f.w / 2, f.d / 2, Math.min(1.6, f.w / (f.label.length * 0.68)), { color: '#bdbdbd', weight: 500 }); cg.fillStyle = '#555'; cg.beginPath(); cg.arc(1, f.d - 1, 0.45, 0, 7); cg.fill(); }, 14);
        const p = topPlane(f.w - 0.1, f.d - 0.1, tx.t); p.position.set(x, y + h + 0.02, z); g.add(p); }
      if (f.legs) { const geos = []; const n = f.legs; for (let i = 0; i < n; i++) { const px = -f.w / 2 + (i + 0.5) * f.w / n; geos.push(new THREE.BoxGeometry(0.35, 0.3, 1).translate(x + px, y + 0.15, z - f.d / 2 - 0.4), new THREE.BoxGeometry(0.35, 0.3, 1).translate(x + px, y + 0.15, z + f.d / 2 + 0.4)); }
        const m2 = new THREE.Mesh(mergeGeometries(geos), STEEL()); g.add(m2); }
      break;
    }
    case 'box': {
      const m = box(f.w, f.h, f.d, f.color ?? '#333', { round: f.round ?? 0.4, r: f.rough ?? 0.5, m: f.metal ?? 0 });
      at(m, x, y + (f.y ?? 0) + f.h / 2, z); g.add(m);
      if (f.label) { const tx = canvasTex(f.w, f.d, (cg) => { cg.fillStyle = f.color ?? '#333'; cg.fillRect(0, 0, f.w, f.d); label(cg, f.label, f.w / 2, f.d / 2, f.ls ?? Math.min(2.4, f.w / (f.label.length * 0.7)), { color: f.ink ?? '#fff', weight: 600, font: 'system-ui, sans-serif' }); }, 12);
        const p = topPlane(f.w - 0.3, f.d - 0.3, tx.t); p.position.set(x, y + (f.y ?? 0) + f.h + 0.03, z); g.add(p); }
      if (f.name) (parts.named ||= {})[f.name] = m;
      break;
    }
    case 'cyl': {
      const m = cyl(f.r, f.h, f.color ?? '#999', { r: f.rough ?? 0.4, m: f.metal ?? 0, seg: f.seg });
      if (f.axis === 'x') { m.rotation.z = Math.PI / 2; at(m, x, y + (f.y ?? f.r), z); }
      else if (f.axis === 'z') { m.rotation.x = Math.PI / 2; at(m, x, y + (f.y ?? f.r), z); }
      else at(m, x, y + (f.y ?? 0) + f.h / 2, z);
      g.add(m); if (f.name) (parts.named ||= {})[f.name] = m;
      break;
    }
    case 'led': {
      const s = f.size ?? 1;
      const m = box(1.7 * s, 0.7, 1 * s, f.off ?? '#e9e4d8', { r: 0.3, unique: true }); at(m, x, y + 0.35, z); g.add(m);
      g.add(lamp(m, f.color ?? '#ff3b2f', 6 * s, parts, f.name ?? 'led'));
      break;
    }
    case 'smd5050': {
      const m = box(5, 1.5, 5, '#f4f1ea', { r: 0.3 }); at(m, x, y + 0.75, z); g.add(m);
      const lens = cyl(1.9, 0.3, '#fffdf5', { unique: true, r: 0.2 }); at(lens, x, y + 1.6, z); g.add(lens);
      g.add(lamp(lens, '#ffffff', 12, parts, f.name));
      break;
    }
    case 'dome': {
      const r = f.r ?? 2.5, h = f.h ?? 4;
      const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, h - r, 6, 18), mat(f.color ?? '#ff4030', { op: 0.82, r: 0.15, unique: true }));
      at(m, x, y + h / 2 + 0.6, z); m.castShadow = true; g.add(m);
      const fl = cyl(r + 0.4, 1, f.color ?? '#ff4030', { op: 0.8 }); at(fl, x, y + 0.5, z); g.add(fl);
      g.add(lamp(m, f.glow ?? f.color ?? '#ff4030', r * 6, parts, f.name ?? 'led'));
      parts.lamps[f.name ?? 'led'].sprite.position.y = y + h * 0.7;
      break;
    }
    case 'usb': {
      const k = f.kind ?? 'micro', dims = { b: [12, 11, 16], micro: [7.6, 2.6, 5.6], c: [9, 3.2, 7.4], a: [13, 6, 14] }[k];
      const m = box(dims[0], dims[1], dims[2], STEEL(), { round: 0.6 });
      if (f.rot) m.rotation.y = f.rot;
      at(m, x, y + dims[1] / 2, z); g.add(m); break;
    }
    case 'jack': { const m = box(9, 11, 14, '#1b1b1d', { round: 0.8 }); if (f.rot) m.rotation.y = f.rot; at(m, x, y + 5.5, z); g.add(m); break; }
    case 'button': {
      const s = f.s ?? 6; const b = box(s, 3.4, s, STEEL(), { round: 0.4 }); at(b, x, y + 1.7, z); g.add(b);
      const c = cyl(s * 0.29, 1.4, f.color ?? '#1e1e1e'); at(c, x, y + 4.1, z); g.add(c); (parts.buttons ||= {})[f.name ?? 'btn'] = { mesh: c, y: y + 4.1 };
      break;
    }
    case 'knob': {
      const b = box(f.s ?? 9.5, 6.5, f.s ?? 9.5, f.color ?? '#2a6fd0', { round: 0.6 }); at(b, x, y + 3.25, z); g.add(b);
      const k = new THREE.Group(); const sh = cyl(f.r ?? 3.2, f.h ?? 9, f.knob ?? '#d9d4c7', { seg: 18 }); sh.position.y = (f.h ?? 9) / 2; k.add(sh);
      const notch = box(0.7, 0.4, (f.r ?? 3.2) * 1.4, '#3a3a3a'); notch.position.set(0, (f.h ?? 9) + 0.2, -(f.r ?? 3.2) * 0.4); k.add(notch);
      at(k, x, y + 6.5, z); g.add(k); (parts.knobs ||= {})[f.name ?? 'knob'] = k; break;
    }
    case 'trim': {
      const b = box(6.5, 4.5, 6.5, f.color ?? '#2a6fd0', { round: 0.5 }); at(b, x, y + 2.25, z); g.add(b);
      const k = new THREE.Group(); const c = cyl(2.3, 0.8, '#f3f0e6'); k.add(c); const s1 = box(3.6, 0.3, 0.6, '#555'); s1.position.y = 0.5; k.add(s1); const s2 = box(0.6, 0.3, 3.6, '#555'); s2.position.y = 0.5; k.add(s2);
      at(k, x, y + 4.8, z); g.add(k); (parts.knobs ||= {})[f.name ?? 'knob'] = k; break;
    }
    case 'screen': {
      const bz = box(f.bw ?? f.w + 2, f.h ?? 1.6, f.bd ?? f.d + 2, f.bezel ?? '#111', { round: 0.3 }); at(bz, x + (f.bx ?? 0), y + (f.h ?? 1.6) / 2, z + (f.bz ?? 0)); g.add(bz);
      const rx = f.res[0], ry = f.res[1], sc = Math.max(rx / f.w, ry / f.d);
      const c = document.createElement('canvas'); c.width = Math.round(f.w * sc * (f.ss ?? 2)); c.height = Math.round(f.d * sc * (f.ss ?? 2));
      const cg = c.getContext('2d'); const t = new THREE.CanvasTexture(c); t.colorSpace = SRGB; t.anisotropy = 4;
      const p = new THREE.Mesh(new THREE.PlaneGeometry(f.w, f.d), new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.9, roughness: 0.25 }));
      p.rotation.x = -Math.PI / 2; at(p, x, y + (f.h ?? 1.6) + 0.04, z); g.add(p);
      parts.screen = { c, g: cg, t, res: [rx, ry], bg: f.bg ?? '#050608', mesh: p };
      cg.fillStyle = f.bg ?? '#050608'; cg.fillRect(0, 0, c.width, c.height); t.needsUpdate = true;
      break;
    }
    case 'eye': {
      const c = cyl(f.r ?? 8, f.h ?? 12, STEEL()); at(c, x, y + (f.h ?? 12) / 2, z); g.add(c);
      const t = canvasTex(16, 16, (cg) => { cg.fillStyle = '#333'; cg.fillRect(0, 0, 16, 16); cg.strokeStyle = '#777'; cg.lineWidth = 0.3; for (let i = 0; i < 16; i += 0.9) { cg.beginPath(); cg.moveTo(i, 0); cg.lineTo(i, 16); cg.stroke(); cg.beginPath(); cg.moveTo(0, i); cg.lineTo(16, i); cg.stroke(); } }, 12);
      const disk = new THREE.Mesh(new THREE.CircleGeometry((f.r ?? 8) - 0.6, 24), new THREE.MeshStandardMaterial({ map: t.t, roughness: 0.8 }));
      disk.rotation.x = -Math.PI / 2; at(disk, x, y + (f.h ?? 12) + 0.03, z); g.add(disk); break;
    }
    case 'pir': {
      const d = new THREE.Mesh(new THREE.SphereGeometry(f.r ?? 11, 28, 16, 0, Math.PI * 2, 0, Math.PI / 2), mat('#f5f3ee', { op: 0.92, r: 0.4 }));
      at(d, x, y + 2, z); d.castShadow = true; g.add(d); const b = box(24, 2, 24, '#f0ede6'); at(b, x, y + 1, z); g.add(b); break;
    }
    case 'cap': {
      const c = cyl(f.r ?? 3, f.h ?? 7, f.color ?? '#1f3f8f', { r: 0.35 }); at(c, x, y + (f.h ?? 7) / 2, z); g.add(c);
      const t = cyl((f.r ?? 3) - 0.1, 0.15, STEEL()); at(t, x, y + (f.h ?? 7) + 0.05, z); g.add(t); break;
    }
    case 'crystal': { const c = box(11, 3.6, 4.6, STEEL(), { round: 1.6 }); at(c, x, y + 1.8, z); if (f.rot) c.rotation.y = f.rot; g.add(c); break; }
    case 'heatsink': {
      const geos = []; const n = f.n ?? 7;
      for (let i = 0; i < n; i++) geos.push(new THREE.BoxGeometry(0.9, f.h, f.d).translate(x - f.w / 2 + (i + 0.5) * f.w / n, y + f.h / 2, z));
      geos.push(new THREE.BoxGeometry(f.w, 1.5, f.d).translate(x, y + 0.75, z));
      const m = new THREE.Mesh(mergeGeometries(geos), mat(f.color ?? '#202226', { r: 0.4, m: 0.6 })); m.castShadow = true; g.add(m); break;
    }
    case 'beam': {   // laser beam pointing +x
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, f.len ?? 80, 8), new THREE.MeshBasicMaterial({ color: '#ff2a1a', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.rotation.z = Math.PI / 2; at(m, x + (f.len ?? 80) / 2, y + (f.y ?? 3), z); m.raycast = () => {}; g.add(m); parts.beam = m;
      const dot = glowSprite('#ff2a1a', 6); dot.position.set(x + (f.len ?? 80), y + (f.y ?? 3), z); g.add(dot); parts.beamDot = dot; break;
    }
  }
}

// ───────────────────────── through-hole components ─────────────────────────
function legs(xs, zs, len, color = '#b8bcc2') {
  const geos = xs.map((x, i) => new THREE.CylinderGeometry(0.3, 0.3, len, 6).translate(x, len / 2, zs[i] ?? 0));
  const m = new THREE.Mesh(mergeGeometries(geos), mat(color, { r: 0.3, m: 0.8 })); return m;
}
const legPins = (names, xs, zs = []) => names.map((n, i) => ({ n, x: xs[i], y: 0.2, z: zs[i] ?? 0, plug: true, by: 0 }));

/** Resistor / diode lying flat: body along x with leads bent down. */
export function buildAxial(o) {
  const g = new THREE.Group(), parts = {}; const span = o.span ?? 4 * PITCH, h = o.h ?? 3.2, len = o.len ?? 6.4, r = o.r ?? 1.25;
  const body = cyl(r, len, o.color ?? '#d9c49a', { r: 0.45, seg: 20 }); body.rotation.z = Math.PI / 2; at(body, 0, h, 0); g.add(body);
  if (o.glass) { body.material = mat(o.color, { op: 0.6, r: 0.1 }); }
  (o.bands || []).forEach((c, i, a) => { const b = cyl(r + 0.06, 0.55, c, { seg: 20 }); b.rotation.z = Math.PI / 2; at(b, -len / 2 + 1.1 + i * ((len - 2.4) / Math.max(1, a.length - 1)) * (i === a.length - 1 && a.length > 3 ? 1 : 0.85), h, 0); g.add(b); });
  const lead = new THREE.Mesh(mergeGeometries([
    new THREE.CylinderGeometry(0.28, 0.28, span, 6).rotateZ(Math.PI / 2).translate(0, h, 0),
    new THREE.CylinderGeometry(0.28, 0.28, h, 6).translate(-span / 2, h / 2, 0), new THREE.CylinderGeometry(0.28, 0.28, h, 6).translate(span / 2, h / 2, 0)]), mat('#b8bcc2', { r: 0.3, m: 0.8 }));
  g.add(lead);
  parts.body = body;
  return { group: g, pins: legPins(o.pins ?? ['1', '2'], [-span / 2, span / 2]), parts, top: h + r };
}

/** Upright parts with legs: LEDs, capacitors, TO-92, TO-220, buzzers, pots… */
export function buildRadial(o) {
  const g = new THREE.Group(), parts = {}; const k = o.kind;
  const names = o.pins, n = names.length;
  const xs = o.xs ?? names.map((_, i) => (i - (n - 1) / 2) * (o.pitch ?? PITCH));
  const zs = o.zs ?? [];
  const L = o.leg ?? 3;
  g.add(legs(xs, zs, L + 0.5));
  let topY = L;
  if (k === 'led') {
    const r = o.r ?? 2.5, h = 5.6;
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, h - r, 6, 20), mat(o.color, { op: o.clear ? 0.55 : 0.8, r: 0.12, unique: true }));
    at(m, 0, L + 1 + (h - r) / 2 + 0.2, 0); m.castShadow = true; g.add(m);
    const fl = cyl(r + 0.45, 1, o.color, { op: 0.8 }); at(fl, 0, L + 0.5, 0); g.add(fl);
    g.add(lamp(m, o.glow ?? o.color, 16, parts, 'led')); parts.lamps.led.sprite.position.y = L + 4;
    topY = L + h + 1;
  } else if (k === 'ecap') {
    const r = o.r ?? 3.2, h = o.h ?? 8;
    const c = cyl(r, h, o.color ?? '#20305c', { r: 0.35 }); at(c, 0, L + h / 2, 0); g.add(c);
    const stripe = cyl(r + 0.03, h - 0.4, '#d7dae0', { seg: 24 }); stripe.scale.set(0.35, 1, 0.35); at(stripe, xs[n - 1] * 0.9, L + h / 2, 0); stripe.scale.set(1, 1, 1);
    const s2 = box(1.2, h - 0.6, 0.6, '#d7dae0'); at(s2, r * 0.9, L + h / 2, 0); g.add(s2);
    const t = cyl(r - 0.1, 0.2, STEEL()); at(t, 0, L + h + 0.05, 0); g.add(t); topY = L + h;
  } else if (k === 'disc') {
    const d = cyl(o.r ?? 2.8, 1.6, o.color ?? '#d98b2a', { r: 0.6 }); d.rotation.x = Math.PI / 2; at(d, 0, L + 3, 0); g.add(d); topY = L + 6;
  } else if (k === 'to92') {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 5, 20, 1, false, -Math.PI / 2, Math.PI), mat(o.color ?? '#1d1d1f', { r: 0.5 }));
    b.rotation.y = Math.PI; at(b, 0, L + 2.5, 0); b.castShadow = true; g.add(b);
    const f = box(4.8, 5, 0.1, '#1d1d1f'); at(f, 0, L + 2.5, 0); g.add(f);
    if (o.label) { const t = canvasTex(4.8, 5, (cg) => { cg.fillStyle = '#1d1d1f'; cg.fillRect(0, 0, 4.8, 5); o.label.split('\n').forEach((s, i) => label(cg, s, 2.4, 1.6 + i * 1.3, 0.95, { color: '#bbb', weight: 500 })); }, 20);
      const p = new THREE.Mesh(new THREE.PlaneGeometry(4.7, 4.9), new THREE.MeshStandardMaterial({ map: t.t })); at(p, 0, L + 2.5, 0.06); g.add(p); }
    topY = L + 5;
  } else if (k === 'to220') {
    const b = box(10, 9, 4.4, o.color ?? '#1d1d1f', { round: 0.3 }); at(b, 0, L + 4.5, 0.6); g.add(b);
    const tab = box(10, 6.5, 1.3, STEEL()); at(tab, 0, L + 12, -1); g.add(tab);
    const hole = cyl(1.8, 1.4, '#222'); hole.rotation.x = Math.PI / 2; at(hole, 0, L + 12.3, -1); g.add(hole);
    if (o.label) { const t = canvasTex(10, 9, (cg) => { cg.fillStyle = o.color ?? '#1d1d1f'; cg.fillRect(0, 0, 10, 9); o.label.split('\n').forEach((s, i) => label(cg, s, 5, 3 + i * 1.8, 1.4, { color: '#c8c8c8', weight: 600 })); }, 16);
      const p = new THREE.Mesh(new THREE.PlaneGeometry(9.8, 8.8), new THREE.MeshStandardMaterial({ map: t.t })); at(p, 0, L + 4.5, 2.82); g.add(p); }
    topY = L + 15;
  } else if (k === 'buzzer') {
    const c = cyl(6, 8, '#141416', { r: 0.6 }); at(c, 0, L + 4, 0); g.add(c);
    const hole = cyl(1, 0.2, '#000'); at(hole, 0, L + 8.05, 0); g.add(hole);
    if (o.sticker) { const s = cyl(5.5, 0.1, '#f5f5f0'); at(s, 0, L + 8.1, 0); g.add(s); }
    topY = L + 8;
  } else if (k === 'pot') {
    const b = cyl(8, 6, '#2c66c8', { r: 0.5, seg: 28 }); at(b, 0, L + 3 + 0.5, -4); g.add(b);
    const kg = new THREE.Group(); const sh = cyl(3, 12, '#d6d0c2', { seg: 20 }); sh.position.y = 6; kg.add(sh);
    const notch = box(0.8, 0.4, 3.6, '#333'); notch.position.set(0, 12.2, -1.2); kg.add(notch);
    at(kg, 0, L + 6.5, -4); g.add(kg); (parts.knobs = {}).knob = kg; topY = L + 18;
  } else if (k === 'trim') {
    const b = box(6.8, 5, 6.8, '#2c66c8', { round: 0.4 }); at(b, 0, L + 2.5, 0); g.add(b);
    const kg = new THREE.Group(); kg.add(cyl(2.4, 0.8, '#f3efe4')); const s1 = box(3.8, 0.3, 0.6, '#444'); s1.position.y = 0.5; kg.add(s1);
    at(kg, 0, L + 5.3, 0); g.add(kg); (parts.knobs = {}).knob = kg; topY = L + 6;
  } else if (k === 'switch') {
    const b = box(o.w ?? 8.6, 3.8, 4.4, o.color ?? '#1f1f22', { round: 0.4 }); at(b, 0, L + 1.9, 0); g.add(b);
    const lever = o.toggle ? cyl(1.1, 8, STEEL()) : box(1.6, 3, 1.6, '#f2f2f2'); lever.position.set(0, L + (o.toggle ? 7 : 5), 0); if (o.toggle) lever.rotation.z = 0.35; g.add(lever);
    (parts.levers = {}).lever = { mesh: lever, toggle: !!o.toggle }; topY = L + 9;
  } else if (k === 'tact') {
    const b = box(6, 3.5, 6, '#1b1b1d', { round: 0.3 }); at(b, 0, L + 1.75, 0); g.add(b);
    const pl = box(6.2, 0.3, 6.2, STEEL()); at(pl, 0, L + 3.6, 0); g.add(pl);
    const c = cyl(1.8, 1.6, o.color ?? '#1e1e1e'); at(c, 0, L + 4.5, 0); g.add(c); (parts.buttons = {}).btn = { mesh: c, y: L + 4.5 }; topY = L + 5.3;
  } else if (k === 'ldr') {
    const d = cyl(2.6, 2, '#c43c2a', { r: 0.3 }); at(d, 0, L + 3, 0); g.add(d);
    const t = canvasTex(5, 5, (cg) => { cg.fillStyle = '#f0e3b0'; cg.beginPath(); cg.arc(2.5, 2.5, 2.4, 0, 7); cg.fill(); cg.strokeStyle = '#a2381e'; cg.lineWidth = 0.35; cg.beginPath(); for (let i = 0; i < 6; i++) { cg.moveTo(0.8, 0.9 + i * 0.65); cg.lineTo(4.2, 0.9 + i * 0.65); } cg.stroke(); }, 20);
    const p = topPlane(5, 5, t.t); p.position.y = L + 4.02; g.add(p); topY = L + 4;
  } else if (k === 'bead') {
    const c = new THREE.Mesh(new THREE.SphereGeometry(o.r ?? 1.8, 14, 10), mat(o.color ?? '#2a2a2a', { r: 0.3 })); at(c, 0, L + 1.8, 0); g.add(c); topY = L + 3.6;
  } else if (k === 'reed') {
    const c = cyl(1.2, 12, '#c9e6d6', { op: 0.45, r: 0.05 }); c.rotation.z = Math.PI / 2; at(c, 0, L + 2, 0); g.add(c);
    const r1 = box(5, 0.4, 0.5, '#b8862e'); at(r1, -1.8, L + 2, 0); g.add(r1); const r2 = box(5, 0.4, 0.5, '#b8862e'); at(r2, 1.8, L + 2.1, 0); g.add(r2); topY = L + 3.5;
  } else if (k === 'box') {
    const b = box(o.w, o.h, o.d, o.color, { round: o.round ?? 0.5 }); at(b, 0, L + o.h / 2, o.bz ?? 0); g.add(b);
    if (o.label) { const t = canvasTex(o.w, o.d, (cg) => { cg.fillStyle = o.color; cg.fillRect(0, 0, o.w, o.d); o.label.split('\n').forEach((s, i, a) => label(cg, s, o.w / 2, o.d / 2 + (i - (a.length - 1) / 2) * (o.ls ?? 1.4) * 1.3, o.ls ?? 1.4, { color: o.ink ?? '#ddd', weight: 600 })); }, 16);
      const p = topPlane(o.w - 0.3, o.d - 0.3, t.t); p.position.set(0, L + o.h + 0.03, o.bz ?? 0); g.add(p); }
    topY = L + o.h;
  } else if (k === 'coil') {
    const c = new THREE.Mesh(new THREE.TorusGeometry(3.2, 1.6, 10, 28), mat('#b56a2c', { r: 0.35, m: 0.6 })); c.rotation.y = Math.PI / 2; at(c, 0, L + 4.2, 0); g.add(c);
    const core = cyl(1.8, 3.6, '#333'); core.rotation.z = Math.PI / 2; at(core, 0, L + 4.2, 0); g.add(core); topY = L + 9;
  }
  return { group: g, pins: legPins(names, xs, zs), parts, top: topY };
}

/** DIP integrated circuit. names: pin 1…n counter-clockwise from bottom-left. */
export function buildDIP(o) {
  const n = o.names.length, half = n / 2, len = half * PITCH + 0.6, wid = 6.4, h = 3.4, y0 = 1.2;
  const g = new THREE.Group(), parts = {};
  const b = box(len, h, wid, o.color ?? '#1c1c1f', { round: 0.4, r: 0.55 }); at(b, 0, y0 + h / 2, 0); g.add(b);
  const t = canvasTex(len, wid, (cg) => {
    cg.fillStyle = o.color ?? '#1c1c1f'; cg.fillRect(0, 0, len, wid);
    cg.fillStyle = '#0c0c0d'; cg.beginPath(); cg.arc(0, wid / 2, 1, -Math.PI / 2, Math.PI / 2); cg.fill();
    cg.fillStyle = '#3a3a3c'; cg.beginPath(); cg.arc(1.4, wid - 1.3, 0.5, 0, 7); cg.fill();
    label(cg, o.label, len / 2, wid / 2 - (o.sub ? 0.7 : 0), Math.min(1.8, len / (o.label.length * 0.68)), { color: '#cfcfcf', weight: 600 });
    if (o.sub) label(cg, o.sub, len / 2, wid / 2 + 1.2, 0.95, { color: '#9a9a9a', weight: 500 });
  }, 18);
  const p = topPlane(len - 0.2, wid - 0.2, t.t); p.position.y = y0 + h + 0.02; g.add(p);
  const pins = [], geos = [];
  for (let i = 0; i < n; i++) {
    const front = i < half, k = front ? i : n - 1 - i, x = -((half - 1) * PITCH) / 2 + k * PITCH, z = front ? 3.81 : -3.81;
    geos.push(new THREE.BoxGeometry(0.5, y0 + 1.6, 0.3).translate(x, (y0 + 1.6) / 2, z), new THREE.BoxGeometry(1.4, 0.3, 1).translate(x, y0 + 1.4, z * 0.88));
    pins.push({ n: o.names[i], x, y: 0.2, z, plug: true, by: 0, num: i + 1 });
  }
  const m = new THREE.Mesh(mergeGeometries(geos), STEEL()); g.add(m);
  return { group: g, pins, parts, top: y0 + h };
}

/** Solderless breadboard. cols: 63 (full), 30 (half), 17 (mini). */
export function buildBreadboard(cols, rails) {
  const g = new THREE.Group(), parts = {};
  const P = PITCH, w = cols * P + 6.5, d = rails ? 54.6 : 35, h = 8.5;
  const rowZ = { a: -13.97, b: -11.43, c: -8.89, d: -6.35, e: -3.81, f: 3.81, g: 6.35, h: 8.89, i: 11.43, j: 13.97 };
  const railZ = rails ? { tn: -22.86, tp: -20.32, bp: 20.32, bn: 22.86 } : {};
  if (rails) { rowZ.a -= 0; }
  const x0 = -((cols - 1) * P) / 2;
  const holes = [];
  for (let c = 0; c < cols; c++) for (const [r, z] of Object.entries(rowZ)) holes.push({ n: `${r.toUpperCase()}${c + 1}`, x: x0 + c * P, z, bus: `${c}${'abcde'.includes(r) ? 'L' : 'H'}`, kind: 'hole' });
  if (rails) for (let c = 0; c < cols; c++) { if (c % 6 === 5 || c === 0 || c === cols - 1) continue; for (const [r, z] of Object.entries(railZ)) holes.push({ n: `${r[1] === 'p' ? '+' : '−'} rail (${r[0] === 't' ? 'top' : 'bottom'}) ${c + 1}`, x: x0 + c * P, z, bus: r, kind: r[1] === 'p' ? 'rail+' : 'rail-' }); }
  const body = box(w, h, d, '#f2efe6', { round: 1.2, r: 0.7 }); body.position.y = h / 2; g.add(body);
  const t = canvasTex(w, d, (cg) => {
    cg.fillStyle = '#f4f1e8'; cg.fillRect(0, 0, w, d);
    cg.fillStyle = '#e5e0d2'; cg.fillRect(0, d / 2 - 1.2, w, 2.4);
    if (rails) for (const [zz, col] of [[-24.6, '#2156b8'], [-18.6, '#d03128'], [18.6, '#d03128'], [24.6, '#2156b8']]) { cg.fillStyle = col; cg.fillRect(3, d / 2 + zz - 0.2, w - 6, 0.4); }
    if (rails) { label(cg, '−', 1.6, d / 2 - 22.86, 2.2, { color: '#2156b8' }); label(cg, '+', 1.6, d / 2 - 20.32, 2.2, { color: '#d03128' }); label(cg, '+', 1.6, d / 2 + 20.32, 2.2, { color: '#d03128' }); label(cg, '−', 1.6, d / 2 + 22.86, 2.2, { color: '#2156b8' }); }
    for (const hh of holes) { cg.fillStyle = '#2b2a27'; cg.fillRect(hh.x + w / 2 - 0.55, hh.z + d / 2 - 0.55, 1.1, 1.1); }
    for (const [r, z] of Object.entries(rowZ)) { label(cg, r, 1.6, z + d / 2, 1.4, { color: '#8b8574', weight: 500 }); label(cg, r, w - 1.6, z + d / 2, 1.4, { color: '#8b8574', weight: 500 }); }
    for (let c = 0; c < cols; c += (cols > 20 ? 5 : 1)) { const cc = c === 0 ? 0 : c - 1; if (c && cols > 20) { label(cg, String(c), x0 + (c - 1) * P + w / 2, d / 2 - 15.9, 1.1, { color: '#8b8574', weight: 500 }); label(cg, String(c), x0 + (c - 1) * P + w / 2, d / 2 + 15.9, 1.1, { color: '#8b8574', weight: 500 }); } else if (cols <= 20) label(cg, String(cc + 1 + (c ? 1 : 0) - 1), x0 + c * P + w / 2, d / 2 - 15.9, 1.1, { color: '#8b8574', weight: 500 }); }
  }, 9);
  const p = topPlane(w - 0.4, d - 0.4, t.t); p.position.y = h + 0.03; g.add(p);
  return { group: g, pins: holes.map(hh => ({ ...hh, y: h + 0.1, hole: true })), parts, top: h, bb: { h, w, d } };
}

/** Battery packs and cells. */
export function buildBattery(kind) {
  const g = new THREE.Group(), parts = {}; let pins;
  if (kind === '9v') {
    const b = box(48, 17, 26, '#2a2c33', { round: 2 }); at(b, 0, 8.5, 0); g.add(b);
    const t = canvasTex(48, 26, (cg) => { cg.fillStyle = '#2a2c33'; cg.fillRect(0, 0, 48, 26); cg.fillStyle = '#e0a52a'; cg.fillRect(0, 0, 12, 26); label(cg, '9V', 28, 10, 7, { color: '#fff', font: 'system-ui', weight: 800 }); label(cg, 'ALKALINE', 28, 18, 2.6, { color: '#ccc', font: 'system-ui' }); }, 8);
    const p = topPlane(47, 25, t.t); p.position.y = 17.03; g.add(p);
    const tp = cyl(3, 3, STEEL(), { seg: 6 }); at(tp, 21, 18.5, -6); g.add(tp); const tn = cyl(3.6, 3, STEEL(), { seg: 16 }); at(tn, 21, 18.5, 6); g.add(tn);
    pins = [{ n: '+', x: 21, y: 20, z: -6 }, { n: '−', x: 21, y: 20, z: 6 }];
  } else if (kind === 'aa4' || kind === 'aa2') {
    const n = kind === 'aa4' ? 4 : 2, w = 58, d = n * 15 + 3;
    const b = box(w, 4, d, '#18181a', { round: 1 }); at(b, 0, 2, 0); g.add(b);
    for (let i = 0; i < n; i++) { const c = cyl(7, 50, i % 2 ? '#2b5fb8' : '#c7a03a', { r: 0.35, m: 0.3 }); c.rotation.z = Math.PI / 2; at(c, 0, 9, -d / 2 + 9 + i * 15); g.add(c); }
    const hb = box(6, 3, 6, '#111'); at(hb, w / 2 + 6, 1.5, 0); g.add(hb);
    pins = [{ n: '+', x: w / 2 + 5, y: 8.5, z: -2.5 }, { n: '−', x: w / 2 + 5, y: 8.5, z: 2.5 }];
    const pg = new THREE.Mesh(mergeGeometries([new THREE.BoxGeometry(0.64, 8, 0.64).translate(w / 2 + 5, 4, -2.5), new THREE.BoxGeometry(0.64, 8, 0.64).translate(w / 2 + 5, 4, 2.5)]), GOLD()); g.add(pg);
    g.add(leadWire([w / 2 - 2, 3, -d / 2 + 4], [w / 2 + 5, 3, -2.5], '#d3302b')); g.add(leadWire([w / 2 - 2, 3, d / 2 - 4], [w / 2 + 5, 3, 2.5], '#1c1c1e'));
  } else if (kind === 'coin') {
    const b = box(24, 4, 22, '#18181a', { round: 1 }); at(b, 0, 2, 0); g.add(b);
    const c = cyl(10, 3.2, STEEL()); at(c, -1, 5.6, 0); g.add(c);
    const t = canvasTex(20, 20, (cg) => { cg.fillStyle = '#c9ccd1'; cg.beginPath(); cg.arc(10, 10, 10, 0, 7); cg.fill(); label(cg, 'CR2032', 10, 8, 3, { color: '#555', font: 'system-ui' }); label(cg, '3V  +', 10, 13, 2.4, { color: '#555', font: 'system-ui' }); }, 10);
    const p = topPlane(20, 20, t.t, { transparent: true }); p.position.set(-1, 7.25, 0); g.add(p);
    pins = [{ n: '+', x: 11, y: 8.4, z: -2.54 }, { n: '−', x: 11, y: 8.4, z: 2.54 }];
    g.add(new THREE.Mesh(mergeGeometries([new THREE.BoxGeometry(0.64, 9, 0.64).translate(11, 4.5, -2.54), new THREE.BoxGeometry(0.64, 9, 0.64).translate(11, 4.5, 2.54)]), GOLD()));
  } else if (kind === '18650' || kind === 'lipo') {
    if (kind === '18650') { const b = box(77, 4, 22, '#18181a', { round: 1 }); at(b, 0, 2, 0); g.add(b); const c = cyl(9.2, 65, '#2f9e6a', { r: 0.35 }); c.rotation.z = Math.PI / 2; at(c, 0, 11, 0); g.add(c); }
    else { const b = box(50, 6, 34, '#c8cbd0', { round: 1.5, m: 0.5, r: 0.35 }); at(b, 0, 3, 0); g.add(b);
      const t = canvasTex(50, 34, (cg) => { cg.fillStyle = '#c8cbd0'; cg.fillRect(0, 0, 50, 34); label(cg, 'LiPo 3.7V', 25, 14, 5, { color: '#333', font: 'system-ui', weight: 700 }); label(cg, '1000 mAh · 1S', 25, 21, 3, { color: '#555', font: 'system-ui' }); }, 8);
      const p = topPlane(49, 33, t.t); p.position.y = 6.03; g.add(p); }
    const X = kind === '18650' ? 46 : 33;
    const hb = box(6, 3, 6, '#f2efe6'); at(hb, X, 1.5, 0); g.add(hb);
    g.add(new THREE.Mesh(mergeGeometries([new THREE.BoxGeometry(0.64, 8, 0.64).translate(X, 4, -1.27), new THREE.BoxGeometry(0.64, 8, 0.64).translate(X, 4, 1.27)]), GOLD()));
    g.add(leadWire([X - 10, 3, -3], [X, 3, -1.27], '#d3302b')); g.add(leadWire([X - 10, 3, 3], [X, 3, 1.27], '#1c1c1e'));
    pins = [{ n: '+', x: X, y: 8.4, z: -1.27 }, { n: '−', x: X, y: 8.4, z: 1.27 }];
  }
  return { group: g, pins, parts, top: 20 };
}
export function leadWire(a, b, color, r = 0.55) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const mid = A.clone().lerp(B, 0.5); mid.y += 4;
  const curve = new THREE.QuadraticBezierCurve3(A, mid, B);
  const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, r, 6), mat(color, { r: 0.45 })); m.castShadow = true; return m;
}

/** A small connector block with pins sticking up (motor leads, servo plugs…). */
export function connector(names, x, z, color = '#111', colors) {
  const g = new THREE.Group(); const n = names.length;
  const b = box(n * PITCH + 0.4, 3, 3, color, { round: 0.3 }); at(b, x, 1.5, z); g.add(b);
  const geos = names.map((_, i) => new THREE.BoxGeometry(0.64, 9, 0.64).translate(x + (i - (n - 1) / 2) * PITCH, 4.5, z));
  g.add(new THREE.Mesh(mergeGeometries(geos), GOLD()));
  if (colors) colors.forEach((c, i) => g.add(leadWire([x - 14, 2.5, z - 2 + i * 0.8], [x + (i - (n - 1) / 2) * PITCH, 2.5, z], c, 0.45)));
  return { group: g, pins: names.map((nm, i) => ({ n: nm, x: x + (i - (n - 1) / 2) * PITCH, y: 8.5, z })) };
}

/** Bench instruments: boxes with screens, knobs and banana jacks. */
export function buildInstrument(o) {
  const g = new THREE.Group(), parts = {};
  const { w, h, d } = o;
  const b = box(w, h, d, o.color ?? '#2d3036', { round: 2.5, r: 0.55 }); at(b, 0, h / 2, 0); g.add(b);
  if (o.face) { const f = canvasTex(w, d, (cg) => { cg.fillStyle = o.color ?? '#2d3036'; cg.fillRect(0, 0, w, d); o.face(cg, w, d); }, 6); const p = topPlane(w - 2, d - 2, f.t); p.position.y = h + 0.04; g.add(p); }
  const sc = o.screen;
  if (sc) addFeat(g, { t: 'screen', x: sc.x, z: sc.z, w: sc.w, d: sc.d, res: sc.res, bg: sc.bg, h: 0.8, bezel: '#0e0f12' }, h, parts);
  for (const k of o.knobs || []) { const kn = cyl(k.r, 6, k.color ?? '#1a1b1e', { seg: 24 }); at(kn, k.x, h + 3, k.z); g.add(kn); const cap = cyl(k.r * 0.75, 0.4, '#5b5f68'); at(cap, k.x, h + 6.2, k.z); g.add(cap); }
  const pins = [];
  for (const j of o.jacks) {
    const ring = cyl(3.6, 3, j.color, { r: 0.35, seg: 24 }); at(ring, j.x, h + 1.5, j.z); g.add(ring);
    const hole = cyl(1.4, 0.2, '#0a0a0a'); at(hole, j.x, h + 3.05, j.z); g.add(hole);
    pins.push({ n: j.n, x: j.x, y: h + 3, z: j.z });
  }
  return { group: g, pins, parts, top: h + 6 };
}
