// The parts catalogue. Every part says how it looks (3D), what its pins are, and how it behaves in the simulator.
import * as B from './builders.js';
import { ledModel } from './sim.js';

export const CATEGORIES = [
  ['Boards', 'Microcontroller boards and computers'],
  ['Breadboarding', 'Breadboards and connectors'],
  ['Power', 'Batteries, supplies and regulators'],
  ['Passive', 'Resistors, capacitors, inductors'],
  ['Semiconductors', 'Diodes, LEDs, transistors, MOSFETs'],
  ['Chips', 'Timers, op-amps, logic and driver ICs'],
  ['Input', 'Buttons, switches, knobs, keypads'],
  ['Sensors', 'Measure light, sound, motion, heat, air…'],
  ['Displays & light', 'LEDs, segment displays, screens'],
  ['Sound', 'Buzzers and speakers'],
  ['Motion', 'Servos, motors, steppers, relays'],
  ['Drivers', 'Motor drivers, level shifters, expanders'],
  ['Communication', 'Bluetooth, Wi-Fi, radio, RFID, storage'],
  ['Instruments', 'Meters, scopes and bench supplies'],
];

// ───────────────────────── pin kinds ─────────────────────────
export function kindOf(name) {
  const u = String(name).toUpperCase();
  if (/GND|^G$|^VSS$|^−$|^-$|BAT-|IN-|OUT-|^V-$|^K$|^COM-$|^VEE$/.test(u)) return 'gnd';
  if (/^(5V|3V3|3\.3V|VIN|VCC\d?|VDD|V\+|\+|VBUS|VSYS|VBAT|BAT\+|IN\+|OUT\+|VMOT|12V|VS|HV|LV|VM|IOREF|RAW|E5V|AREF|ADC_VREF|VDD5|POWER|VCC_IN)$/.test(u)) return 'pwr';
  if (/(SDA|SCL|TXD?\d?$|^TX|RXD?\d?$|^RX|MOSI|MISO|SCK|SCLK|^CS$|^SS$|^CE|CSN|IRQ|DIN|DOUT|DIO|CLK|^DQ$|DATA|NSS|^DT$|^A0\/|DE|^RE$|CANH|CANL|^A$|^B$)/.test(u) && !/^A\d+$/.test(u)) return 'com';
  if (/^(A\d+|ADC\d?|AO|A0\/.*|VRX|VRY|AIN\d?|S|SIG|OUT|VP|VN|GP2[678]|VIOUT|AOUT)$/.test(u)) return /^(SIG|OUT|S)$/.test(u) ? 'dig' : 'ana';
  if (/^(RST|RESET|EN|BOOT|RUN|NRST|SLEEP|ENABLE|OE|MR|ENA|ENB|3V3_EN|R)$/.test(u)) return 'ctl';
  if (/^(NC|RSV)$/.test(u)) return 'nc';
  return 'dig';
}
export const KIND_NAME = { pwr: 'Power', gnd: 'Ground', dig: 'Digital', ana: 'Analog', com: 'Bus / data', ctl: 'Control', nc: 'Not connected', pas: 'Lead', hole: 'Breadboard hole' };

// ───────────────────────── helpers ─────────────────────────
const fmt = (v, u, d = 3) => {
  const a = Math.abs(v); const pre = [[1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p']];
  for (const [m, p] of pre) if (a >= m * 0.9999 || m === 1e-12) return `${+(v / m).toPrecision(d)} ${p}${u}`;
  return `${v} ${u}`;
};
export const fmtV = (v) => `${(Math.abs(v) < 0.005 ? 0 : v).toFixed(2)} V`;
export const fmtI = (i) => fmt(i, 'A');
export const fmtR = (r) => fmt(r, 'Ω');
const E = [10, 22, 47, 100, 150, 220, 330, 470, 680, 1e3, 1.5e3, 2.2e3, 3.3e3, 4.7e3, 6.8e3, 10e3, 22e3, 47e3, 100e3, 220e3, 470e3, 1e6];
const BAND = ['#1a1a1a', '#7a4a20', '#d62d20', '#f07a1a', '#f2d21b', '#2f9e44', '#2563eb', '#8b3fd1', '#8a8a8a', '#f5f5f5'];
function bands(r) { const e = Math.floor(Math.log10(r)) - 1; const s = Math.round(r / 10 ** e); return [BAND[Math.floor(s / 10)], BAND[s % 10], e >= 0 ? BAND[e] : '#c9a227', '#c9a227']; }
const LEDC = { red: ['#ff2a1a', 1.9], green: ['#19d34a', 2.1], yellow: ['#ffd000', 2.0], orange: ['#ff7a00', 2.0], blue: ['#2f6bff', 3.0], white: ['#f2f4ff', 3.0] };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ledLevel = (i) => clamp(Math.pow(Math.max(0, i) / 0.018, 0.55), 0, 1.3);

/** Generic module: power pins, outputs that swing between GND and VCC, bus checks, logs, screens. */
function M(spec) {
  const noPower = spec.vcc === null;
  const [VP, GP, vmin, vmax, mA] = spec.vcc ?? ['VCC', 'GND', 3, 5.5, 5];
  const def = { ...spec, vspec: noPower ? null : { VP, GP, vmin, vmax } };
  if (noPower) {
    def.elements = (c, it) => spec.el?.(c, it, () => 5);
    def.frame = (it, f) => spec.frame?.(it, f, { on: true, v: 5, bus: true });
    return def;
  }
  def.elements = (c, it) => {
    const sup = c.sup(VP, GP);
    if (mA) c.R(VP, GP, () => (it.damaged ? 1e8 : Math.max(2, (spec.vnom ?? 5) / (mA / 1000))));
    for (const [pin, fn] of Object.entries(spec.outs || {})) c.V(pin, GP, () => { const v = sup(); if (it.damaged || v < vmin * 0.8) return null; const lv = fn(it.state, it, c); return lv == null ? null : lv * v; }, spec.rOut ?? 120);
    spec.el?.(c, it, sup);
  };
  def.frame = (it, f) => {
    const v = f.vd(VP, GP);
    if (v > vmax + 0.3) f.damage(`${it.name} sees ${v.toFixed(1)} V on ${VP} but is rated for ${vmax} V max. In real life it would be destroyed.`);
    if (v < -0.6) f.damage(`${it.name} is wired backwards: ${VP} is ${(-v).toFixed(1)} V below ${GP}.`);
    const on = !it.damaged && v >= vmin * 0.9;
    if (!it.damaged && v > 0.4 && v < vmin * 0.9) f.warn('low', `${it.name} only gets ${v.toFixed(2)} V — it needs ${vmin}–${vmax} V.`);
    f.lamp('pwr', on ? 0.8 : 0);
    let bus = true;
    if (spec.bus) for (const p of spec.bus) { const bp = f.toBoard(p); if (!bp) { bus = false; continue; } f.busCheck(p, bp); }
    const info = { on, v, bus };
    if (spec.screen) { const sc = f.screen(); if (sc) { const g = sc.g, W = sc.c.width, H = sc.c.height; g.save(); g.fillStyle = sc.bg; g.fillRect(0, 0, W, H); if (on) spec.screen(g, W, H, it.state, f, info); g.restore(); sc.t.needsUpdate = true; } }
    if (on && spec.log && f.running && bus && f.every(spec.every ?? 1.5)) { const m = spec.log(it.state, f, info); if (m) f.log(m); }
    if (on && spec.bus && !bus && f.running && f.once('nobus')) f.log(`powered, but ${spec.bus.filter(p => !f.toBoard(p)).join(', ')} not wired to a board yet.`);
    spec.frame?.(it, f, info);
  };
  return def;
}
const mod = (w, d, pcb, label, rows, feats = [], extra = {}) => ({ w, d, pcb, label, rows, feats, ...extra });
const pwrLed = (x, z, color = '#ff3020') => ({ t: 'led', x, z, color, name: 'pwr' });
const i2cLog = (name, addr, fn) => (st, f) => `${name} @ ${addr}: ${fn(st, f)}`;
const dataPin = (f, p) => { const b = f.toBoard(p); return b ? b.pin.n : '—'; };

/** Board factory: common sources and GPIO drive come from main.js via def.board. */
function board(id, name, o) {
  return { id, name, cat: 'Boards', blurb: o.blurb, about: o.about, price: o.price, look: o.look, build: o.build, alias: o.alias || {}, pinInfo: o.pinInfo,
    board: { logic: o.logic, r: o.r ?? 25, imax: o.imax ?? 40, pwm: o.pwm || [], led: o.led, inputOnly: o.inputOnly || [], bits: o.bits ?? 10, chip: o.chip, power: o.power ?? 'usb', mhz: o.mhz } };
}
const range = (a, b, p = '') => Array.from({ length: Math.abs(b - a) + 1 }, (_, i) => p + (a < b ? a + i : a - i));

// ───────────────────────── catalogue ─────────────────────────
export const PARTS = [];
const add = (...d) => PARTS.push(...d);

// ═════ Boards ═════
add(
  board('uno', 'Arduino Uno R3', { blurb: '5 V logic · ATmega328P', price: 25, logic: 5, chip: 'ATmega328P', mhz: 16, pwm: ['D3', 'D5', 'D6', 'D9', 'D10', 'D11'], led: { pin: 'D13', lamp: 'L' },
    alias: { A4: 'SDA', A5: 'SCL', D0: 'RX', D1: 'TX', D11: 'MOSI', D12: 'MISO', D13: 'SCK', D10: 'SS' },
    about: 'The classic learning board. 14 digital pins (6 with PWM ~), 6 analog inputs, forgiving 5 V logic and 20 mA per pin (40 mA absolute max). USB gives the 5V pin; the 3V3 pin supplies up to 50 mA.',
    look: mod(68.6, 53.3, '#0f7a8a', 'UNO', [
      { p: 'SCL SDA AREF GND D13 D12 D11 D10 D9 D8', at: [-16.3, -24.1], style: 'female' }, { p: 'D7 D6 D5 D4 D3 D2 D1 D0', at: [10.6, -24.1], style: 'female' },
      { p: 'NC IOREF RESET 3V3 5V GND GND VIN', at: [-6.4, 24.1], style: 'female' }, { p: 'A0 A1 A2 A3 A4 A5', at: [15.5, 24.1], style: 'female' }],
      [{ t: 'usb', kind: 'b', x: -27, z: -10, rot: Math.PI / 2 }, { t: 'jack', x: -28, z: 16, rot: Math.PI / 2 }, { t: 'chip', x: 10, z: 10, w: 35, d: 9.5, h: 3.4, label: 'ATMEGA328P-PU', legs: 14 },
       { t: 'chip', x: -14, z: -12, w: 5.5, d: 5.5, label: '16U2' }, { t: 'crystal', x: -12, z: 4 }, { t: 'led', x: -2, z: -15, color: '#ffa020', name: 'L' }, { t: 'led', x: 20, z: -12, color: '#30e060', name: 'on' },
       { t: 'button', x: -26, z: -21, s: 6, color: '#b02020' }, { t: 'cap', x: -18, z: 18, r: 3, h: 6 }, { t: 'cap', x: -11, z: 18, r: 3, h: 6 }], { labelAt: [6, -6], labelSize: 7, sub: 'ARDUINO' }) }),
  board('nano', 'Arduino Nano', { blurb: '5 V · fits a breadboard', price: 6, logic: 5, chip: 'ATmega328P', mhz: 16, pwm: ['D3', 'D5', 'D6', 'D9', 'D10', 'D11'], led: { pin: 'D13', lamp: 'L' },
    alias: { A4: 'SDA', A5: 'SCL', RX0: 'RX', TX1: 'TX', D11: 'MOSI', D12: 'MISO', D13: 'SCK', D10: 'SS' },
    about: 'The Uno’s brain on a stick of gum. Same ATmega328P and pins, plus A6/A7 (analog only). Its pins point down so it straddles the middle of a breadboard.',
    look: mod(45, 18, '#1a4fb0', 'NANO', [{ p: 'D13 3V3 AREF A0 A1 A2 A3 A4 A5 A6 A7 5V RST GND VIN', side: 'n', style: 'down', inset: 1.38 }, { p: 'D12 D11 D10 D9 D8 D7 D6 D5 D4 D3 D2 GND RST RX0 TX1', side: 's', style: 'down', inset: 1.38 }],
      [{ t: 'usb', kind: 'micro', x: -21, z: 0, rot: Math.PI / 2 }, { t: 'chip', x: 6, z: 0, w: 7, d: 7, label: '328P', legs: 8 }, { t: 'led', x: -12, z: -3, color: '#ffa020', name: 'L' }, { t: 'led', x: -12, z: 3, color: '#30e060', name: 'on' }, { t: 'button', x: -5, z: 0, s: 4 }], { labelAt: [14, 0], labelSize: 2.6 }) }),
  board('mega', 'Arduino Mega 2560', { blurb: '5 V · 54 I/O pins', price: 45, logic: 5, chip: 'ATmega2560', mhz: 16, pwm: [...range(2, 13, 'D'), 'D44', 'D45', 'D46'], led: { pin: 'D13', lamp: 'L' },
    alias: { D20: 'SDA', D21: 'SCL', D0: 'RX', D1: 'TX', D51: 'MOSI', D50: 'MISO', D52: 'SCK', D53: 'SS', D19: 'RX', D18: 'TX', D17: 'RX', D16: 'TX', D15: 'RX', D14: 'TX' },
    about: 'For big builds: 54 digital pins (15 PWM), 16 analog inputs and 4 hardware serial ports. Same 5 V logic and shield layout as the Uno.',
    look: mod(101.6, 53.3, '#0f7a8a', 'MEGA 2560', [
      { p: 'SCL SDA AREF GND D13 D12 D11 D10 D9 D8', at: [-32.8, -24.1], style: 'female' }, { p: 'D7 D6 D5 D4 D3 D2 D1 D0', at: [-5.9, -24.1], style: 'female' }, { p: 'D14 D15 D16 D17 D18 D19 D20 D21', at: [15.9, -24.1], style: 'female' },
      { p: 'NC IOREF RESET 3V3 5V GND GND VIN', at: [-22.9, 24.1], style: 'female' }, { p: range(0, 7, 'A').join(' '), at: [-1, 24.1], style: 'female' }, { p: range(8, 15, 'A').join(' '), at: [20.8, 24.1], style: 'female' },
      { p: ['5V', ...range(22, 52).filter((_, i) => i % 2 === 0).map(n => 'D' + n), 'GND'], at: [44.6, -21.6], dir: 'z', style: 'female', labels: false },
      { p: ['5V', ...range(23, 53).filter((_, i) => i % 2 === 0).map(n => 'D' + n), 'GND'], at: [47.2, -21.6], dir: 'z', style: 'female', labels: false }],
      [{ t: 'usb', kind: 'b', x: -44, z: -10, rot: Math.PI / 2 }, { t: 'jack', x: -45, z: 16, rot: Math.PI / 2 }, { t: 'chip', x: 8, z: 4, w: 14, d: 14, label: 'ATMEGA2560', legs: 16 },
       { t: 'led', x: -18, z: -15, color: '#ffa020', name: 'L' }, { t: 'led', x: 28, z: -12, color: '#30e060', name: 'on' }, { t: 'crystal', x: -10, z: 6 }], { labelAt: [10, 13], labelSize: 5 }) }),
  board('promicro', 'Pro Micro (ATmega32U4)', { blurb: '5 V · native USB keyboard/mouse', price: 8, logic: 5, chip: 'ATmega32U4', mhz: 16, pwm: ['D3', 'D5', 'D6', 'D9', 'D10'], led: { pin: 'RX1', lamp: 'L', activeLow: true },
    alias: { D2: 'SDA', D3: 'SCL', RX1: 'RX', TX0: 'TX', D16: 'MOSI', D14: 'MISO', D15: 'SCK' },
    about: 'Tiny board whose chip speaks USB itself, so it can pretend to be a keyboard, mouse or game controller. Note: RAW takes up to 12 V; VCC is the regulated 5 V.',
    look: mod(33, 18, '#1d1d1f', 'PRO MICRO', [{ p: 'TX0 RX1 GND GND D2 D3 D4 D5 D6 D7 D8 D9', side: 'n', style: 'down', inset: 1.38 }, { p: 'RAW GND RST VCC A3 A2 A1 A0 D15 D14 D16 D10', side: 's', style: 'down', inset: 1.38 }],
      [{ t: 'usb', kind: 'micro', x: -15, z: 0, rot: Math.PI / 2 }, { t: 'chip', x: 4, z: 0, w: 7, d: 7, label: '32U4', legs: 8 }, { t: 'led', x: -8, z: 3, color: '#ffa020', name: 'L' }, { t: 'led', x: -8, z: -3, color: '#ff3020', name: 'on' }], { labelSize: 2 }) }),
  board('esp32', 'ESP32 DevKit V1', { blurb: '3.3 V · Wi-Fi + Bluetooth', price: 6, logic: 3.3, r: 30, imax: 40, bits: 12, chip: 'ESP32 (2 × 240 MHz)', mhz: 240, pwm: [], led: { pin: 'D2', lamp: 'L' }, inputOnly: ['D34', 'D35', 'VP', 'VN'],
    alias: { D21: 'SDA', D22: 'SCL', RX0: 'RX', TX0: 'TX', D23: 'MOSI', D19: 'MISO', D18: 'SCK', D5: 'SS', D16: 'RX', D17: 'TX' },
    about: 'Fast dual-core chip with Wi-Fi and Bluetooth built in. Any output pin can do PWM. 3.3 V logic — never feed 5 V into a GPIO. Pins 34, 35, VP and VN are input only.',
    look: mod(51.5, 28, '#1d1f24', 'ESP32 DEVKIT', [{ p: 'EN VP VN D34 D35 D32 D33 D25 D26 D27 D14 D12 D13 GND VIN', side: 'n', style: 'down', inset: 1.3, rev: true }, { p: 'D23 D22 TX0 RX0 D21 D19 D18 D5 D17 D16 D4 D2 D15 GND 3V3', side: 's', style: 'down', inset: 1.3, rev: true }],
      [{ t: 'box', x: 13, z: 0, w: 25, h: 3, d: 18, color: '#c7cad0', metal: 0.8, rough: 0.3, label: 'ESP-WROOM-32', ink: '#444' }, { t: 'usb', kind: 'micro', x: -24, z: 0, rot: Math.PI / 2 }, { t: 'button', x: -18, z: -8, s: 4, name: 'en' }, { t: 'button', x: -18, z: 8, s: 4, name: 'boot' },
       { t: 'led', x: -12, z: 3, color: '#2f7bff', name: 'L' }, { t: 'led', x: -12, z: -3, color: '#ff3020', name: 'on' }, { t: 'chip', x: -9, z: 0, w: 4, d: 4, label: 'CP2102' }], { labelAt: [-6, 7], labelSize: 2 }) }),
  board('nodemcu', 'NodeMCU (ESP8266)', { blurb: '3.3 V · Wi-Fi', price: 4, logic: 3.3, r: 35, imax: 12, chip: 'ESP8266', mhz: 80, pwm: ['D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'D8'], led: { pin: 'D4', lamp: 'L', activeLow: true },
    alias: { D2: 'SDA', D1: 'SCL', RX: 'RX', TX: 'TX', D7: 'MOSI', D6: 'MISO', D5: 'SCK', D8: 'SS' },
    about: 'Cheap Wi-Fi board. Only one analog input (A0, 0–3.3 V on this board). Its blue LED on D4 is active-low: it lights when the pin is LOW.',
    look: mod(48, 26, '#1d1f24', 'NodeMCU', [{ p: 'A0 RSV RSV SD3 SD2 SD1 CMD SD0 CLK GND 3V3 EN RST GND VIN', side: 'n', style: 'down', inset: 1.57, rev: true }, { p: 'D0 D1 D2 D3 D4 3V3 GND D5 D6 D7 D8 RX TX GND 3V3', side: 's', style: 'down', inset: 1.57, rev: true }],
      [{ t: 'box', x: 12, z: 0, w: 24, h: 3, d: 16, color: '#c7cad0', metal: 0.8, rough: 0.3, label: 'ESP-12E', ink: '#444' }, { t: 'usb', kind: 'micro', x: -22, z: 0, rot: Math.PI / 2 }, { t: 'led', x: 20, z: 6, color: '#2f7bff', name: 'L' }, { t: 'button', x: -16, z: -7, s: 4 }, { t: 'button', x: -16, z: 7, s: 4 }], { labelAt: [-6, 0], labelSize: 2.4 }) }),
  board('d1mini', 'Wemos D1 Mini (ESP8266)', { blurb: '3.3 V · tiny Wi-Fi board', price: 4, logic: 3.3, r: 35, imax: 12, chip: 'ESP8266', mhz: 80, pwm: ['D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'D8'], led: { pin: 'D4', lamp: 'L', activeLow: true },
    alias: { D2: 'SDA', D1: 'SCL', D7: 'MOSI', D6: 'MISO', D5: 'SCK', D8: 'SS' },
    about: 'A NodeMCU shrunk to 34 × 26 mm with 11 I/O pins and stackable shields.',
    look: mod(34.2, 25.6, '#1d1f24', 'D1 mini', [{ p: 'RST A0 D0 D5 D6 D7 D8 3V3', side: 'n', style: 'down', inset: 1.37 }, { p: 'TX RX D1 D2 D3 D4 GND 5V', side: 's', style: 'down', inset: 1.37 }],
      [{ t: 'box', x: 4, z: 0, w: 15, h: 3, d: 12, color: '#c7cad0', metal: 0.8, rough: 0.3, label: 'ESP-12F', ink: '#444' }, { t: 'usb', kind: 'micro', x: -15, z: 0, rot: Math.PI / 2 }, { t: 'led', x: 13, z: 5, color: '#2f7bff', name: 'L' }], { labelAt: [0, 8], labelSize: 2 }) }),
  board('pico', 'Raspberry Pi Pico', { blurb: '3.3 V · RP2040 · MicroPython', price: 4, logic: 3.3, r: 40, imax: 12, bits: 12, chip: 'RP2040 (2 × 133 MHz)', mhz: 133, pwm: [], led: { pin: 'GP25', lamp: 'L', internal: true },
    alias: { GP4: 'SDA', GP5: 'SCL', GP0: 'TX', GP1: 'RX', GP19: 'MOSI', GP16: 'MISO', GP18: 'SCK', GP17: 'SS' },
    pinInfo: { GP26: ['ana', 'ADC0 — analog input (12-bit, 0–3.3 V) or GPIO.'], GP27: ['ana', 'ADC1 — analog input or GPIO.'], GP28: ['ana', 'ADC2 — analog input or GPIO.'], VSYS: ['pwr', 'System power in/out: 1.8–5.5 V.'], VBUS: ['pwr', '5 V straight from USB.'] },
    about: 'Raspberry Pi’s $4 microcontroller: 26 GPIO, 3 analog inputs, 8 PIO state machines. Every GPIO can do PWM. 3.3 V logic. The on-board LED is GP25 (use the item card to drive it).',
    look: mod(51, 21, '#1f7a3e', 'Raspberry Pi Pico', [
      { p: 'GP0 GP1 GND GP2 GP3 GP4 GP5 GND GP6 GP7 GP8 GP9 GND GP10 GP11 GP12 GP13 GND GP14 GP15', side: 's', style: 'down', inset: 1.61 },
      { p: 'VBUS VSYS GND 3V3_EN 3V3 ADC_VREF GP28 AGND GP27 GP26 RUN GP22 GND GP21 GP20 GP19 GP18 GND GP17 GP16', side: 'n', style: 'down', inset: 1.61 }],
      [{ t: 'usb', kind: 'micro', x: -23, z: 0, rot: Math.PI / 2 }, { t: 'chip', x: 4, z: 0, w: 7, d: 7, label: 'RP2040', legs: 10 }, { t: 'chip', x: -9, z: 0, w: 5, d: 6, label: 'W25Q' }, { t: 'button', x: -14, z: 4, s: 4, color: '#f4f4f4' }, { t: 'led', x: -18, z: -4, color: '#30e060', name: 'L' }], { labelAt: [14, 0], labelSize: 1.8 }) }),
  board('bluepill', 'STM32 Blue Pill', { blurb: '3.3 V · 72 MHz ARM', price: 3, logic: 3.3, r: 30, imax: 25, bits: 12, chip: 'STM32F103C8T6', mhz: 72, pwm: ['A0', 'A1', 'A2', 'A3', 'A6', 'A7', 'B0', 'B1', 'A8', 'A9', 'A10', 'B6', 'B7', 'B8', 'B9'], led: { pin: 'C13', lamp: 'L', internal: true, activeLow: true },
    alias: { B7: 'SDA', B6: 'SCL', A9: 'TX', A10: 'RX', A7: 'MOSI', A6: 'MISO', A5: 'SCK', A4: 'SS' },
    about: 'A 32-bit ARM Cortex-M3 board for a couple of dollars: 72 MHz, 10 analog inputs (12-bit), lots of timers. 3.3 V logic (most pins tolerate 5 V inputs). The LED on C13 is active-low.',
    look: mod(53, 22.5, '#1a52ad', 'STM32F103', [
      { p: 'B12 B13 B14 B15 A8 A9 A10 A11 A12 A15 B3 B4 B5 B6 B7 B8 B9 5V GND 3V3', side: 'n', style: 'down', inset: 3.63 },
      { p: 'VB C13 C14 C15 A0 A1 A2 A3 A4 A5 A6 A7 B0 B1 B10 B11 R 3V3 GND GND', side: 's', style: 'down', inset: 3.63 }],
      [{ t: 'usb', kind: 'micro', x: 24, z: 0, rot: Math.PI / 2 }, { t: 'chip', x: -2, z: 0, w: 7, d: 7, label: 'STM32', legs: 12 }, { t: 'led', x: 12, z: 3, color: '#30e060', name: 'L' }, { t: 'led', x: 12, z: -3, color: '#ff3020', name: 'on' }, { t: 'button', x: -15, z: 0, s: 4 }], { labelAt: [-6, 6], labelSize: 1.8 }) }),
  board('teensy40', 'Teensy 4.0', { blurb: '3.3 V · 600 MHz', price: 24, logic: 3.3, r: 30, imax: 10, bits: 12, chip: 'i.MX RT1062', mhz: 600, pwm: ['D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'D8', 'D9', 'D10', 'D11', 'D12', 'D13', 'D14', 'D15', 'D18', 'D19', 'D22', 'D23'], led: { pin: 'D13', lamp: 'L' },
    alias: { D18: 'SDA', D19: 'SCL', D0: 'RX', D1: 'TX', D11: 'MOSI', D12: 'MISO', D13: 'SCK', D10: 'SS' },
    about: 'A tiny 600 MHz ARM Cortex-M7 — fast enough for audio effects and big LED shows. 3.3 V logic, not 5 V tolerant.',
    look: mod(35.6, 17.8, '#2f8a3a', 'Teensy 4.0', [{ p: 'GND D0 D1 D2 D3 D4 D5 D6 D7 D8 D9 D10 D11 D12', side: 'n', style: 'down', inset: 1.28 }, { p: 'VIN GND 3V3 D23 D22 D21 D20 D19 D18 D17 D16 D15 D14 D13', side: 's', style: 'down', inset: 1.28 }],
      [{ t: 'usb', kind: 'micro', x: -16, z: 0, rot: Math.PI / 2 }, { t: 'chip', x: 4, z: 0, w: 10, d: 10, label: 'IMXRT1062' }, { t: 'led', x: 14, z: 3, color: '#ffa020', name: 'L' }], { labelSize: 1.6, labelAt: [0, 6] }) }),
  board('xiao', 'Seeed XIAO RP2040', { blurb: '3.3 V · thumb-sized', price: 6, logic: 3.3, r: 40, imax: 12, bits: 12, chip: 'RP2040', mhz: 133, pwm: [], led: { pin: 'D10/MOSI', lamp: 'L', internal: false },
    alias: { 'D4/SDA': 'SDA', 'D5/SCL': 'SCL', 'D6/TX': 'TX', 'D7/RX': 'RX' },
    about: 'A 21 × 17.5 mm RP2040 board with USB-C. 11 pins, 4 of them analog (D0–D3). Great for wearables.',
    look: mod(21, 17.5, '#1d1f24', 'XIAO', [{ p: 'D0 D1 D2 D3 D4/SDA D5/SCL D6/TX', side: 'n', style: 'down', inset: 1.13, labels: false }, { p: '5V GND 3V3 D10/MOSI D9/MISO D8/SCK D7/RX', side: 's', style: 'down', inset: 1.13, labels: false }],
      [{ t: 'usb', kind: 'c', x: -9, z: 0, rot: Math.PI / 2 }, { t: 'box', x: 3, z: 0, w: 11, h: 1.6, d: 11, color: '#c7cad0', metal: 0.8, label: 'XIAO', ink: '#333' }, { t: 'led', x: -3, z: 5, color: '#30e060', name: 'L' }]) ,
    pinInfo: { D0: ['ana', 'D0 / A0 — digital or analog input.'], D1: ['ana', 'D1 / A1.'], D2: ['ana', 'D2 / A2.'], D3: ['ana', 'D3 / A3.'] } }),
  board('rpi4', 'Raspberry Pi 4 Model B', { blurb: '3.3 V · Linux computer', price: 55, logic: 3.3, r: 45, imax: 16, chip: 'BCM2711, 4 × Cortex-A72', mhz: 1500, pwm: ['GPIO12', 'GPIO13', 'GPIO18', 'GPIO19'], led: { pin: 'GPIO42', lamp: 'act', internal: true },
    alias: {},
    about: 'A full Linux computer with a 40-pin GPIO header. 3.3 V logic with no analog inputs (use an ADS1115). Only 16 mA per pin and 50 mA total from 3V3. Never put 5 V on a GPIO pin.',
    look: mod(85, 56, '#1f7a3e', 'Raspberry Pi 4 Model B', [
      { p: ['3V3', 'SDA/GPIO2', 'SCL/GPIO3', 'GPIO4', 'GND', 'GPIO17', 'GPIO27', 'GPIO22', '3V3', 'MOSI/GPIO10', 'MISO/GPIO9', 'SCLK/GPIO11', 'GND', 'ID_SD', 'GPIO5', 'GPIO6', 'GPIO13', 'GPIO19', 'GPIO26', 'GND'], at: [-24.1, -21.6], style: 'male', labels: false },
      { p: ['5V', '5V', 'GND', 'TXD/GPIO14', 'RXD/GPIO15', 'GPIO18', 'GND', 'GPIO23', 'GPIO24', 'GND', 'GPIO25', 'CE0/GPIO8', 'CE1/GPIO7', 'ID_SC', 'GND', 'GPIO12', 'GND', 'GPIO16', 'GPIO20', 'GPIO21'], at: [-24.1, -24.14], style: 'male', labels: false }],
      [{ t: 'box', x: -8, z: 2, w: 15, h: 2.6, d: 15, color: '#c4c7cc', metal: 0.8, rough: 0.3, label: 'BCM2711', ink: '#555' }, { t: 'chip', x: 10, z: 2, w: 10, d: 14, label: 'LPDDR4' },
       { t: 'box', x: 33, z: 17, w: 21, h: 13.5, d: 16, color: '#c7cad0', metal: 0.8, rough: 0.3 }, { t: 'box', x: 34, z: -1, w: 17, h: 15.6, d: 13, color: '#c7cad0', metal: 0.8, rough: 0.3 }, { t: 'box', x: 34, z: -19, w: 17, h: 15.6, d: 13, color: '#c7cad0', metal: 0.8, rough: 0.3 },
       { t: 'usb', kind: 'c', x: -30, z: 24, rot: 0 }, { t: 'box', x: -14, z: 25, w: 7, h: 3, d: 6, color: '#c7cad0', metal: 0.8 }, { t: 'box', x: 0, z: 25, w: 7, h: 3, d: 6, color: '#c7cad0', metal: 0.8 }, { t: 'cyl', x: 14, z: 23, r: 3, h: 6, color: '#1b1b1d' },
       { t: 'led', x: -39, z: 14, color: '#30e060', name: 'act' }, { t: 'led', x: -39, z: 18, color: '#ff3020', name: 'on' }], { labelAt: [-10, 14], labelSize: 3 }) }),
);
// GPIO function text for the Pi header
for (const n of ['GPIO12', 'GPIO13', 'GPIO18', 'GPIO19']) void n;

// ═════ Breadboarding ═════
add(
  { id: 'bb-full', name: 'Breadboard, full (830)', cat: 'Breadboarding', blurb: '63 columns + power rails', price: 6, build: () => B.buildBreadboard(63, true), breadboard: true,
    about: 'Solderless prototyping board. In each column, holes a–e are joined, and f–j are joined; the gap in the middle separates them, so chips straddle it. The long red (+) and blue (−) rails run the whole length. Drop parts onto it and their legs plug in.' },
  { id: 'bb-half', name: 'Breadboard, half (400)', cat: 'Breadboarding', blurb: '30 columns + power rails', price: 3, build: () => B.buildBreadboard(30, true), breadboard: true,
    about: 'Half-size breadboard: 30 columns of 5-hole strips on each side of the centre gap, plus + and − rails top and bottom.' },
  { id: 'bb-mini', name: 'Breadboard, mini (170)', cat: 'Breadboarding', blurb: '17 columns, no rails', price: 1.5, build: () => B.buildBreadboard(17, false), breadboard: true,
    about: 'Small breadboard without power rails — handy for a single sensor or a tiny circuit next to a board.' },
  { id: 'term2', name: 'Screw terminal, 2-pin', cat: 'Breadboarding', blurb: 'Clamp thick wires', price: 0.3, pk: 'pas',
    build: () => { const r = B.buildModule(mod(10.6, 8, '#1f7a3e', '', [{ p: 'A B', side: 'n', style: 'down', inset: 4, labels: false }], [], { holes: false, lift: 2 })); const t = B.box(10, 8, 7.4, '#2f7fd0', { round: 0.4 }); t.position.set(0, 7.6, 0); r.group.add(t); return r; },
    about: 'Lets you clamp heavier wires (battery packs, motors) and plug them into a breadboard. Each screw is joined to the leg beneath it.' },
  { id: 'jack-dc', name: 'DC barrel jack breakout', cat: 'Breadboarding', blurb: '5.5 × 2.1 mm socket', price: 1, pk: 'pas',
    look: mod(14, 16, '#1d1f24', 'DC', [{ p: '+ −', side: 's', style: 'down', inset: 1.6 }], [{ t: 'jack', x: 0, z: -2 }], { holes: false }),
    about: 'A socket for a wall adapter plug, broken out to two breadboard pins. Centre pin is usually +. Pair it with the 12 V wall adapter.' },
);

// ═════ Power ═════
const cell = (id, name, kind, V, R, blurb, about, price) => ({ id, name, cat: 'Power', blurb, about, price, build: () => B.buildBattery(kind),
  elements: (c) => c.V('+', '−', V, R), frame: (it, f) => { const i = f.iOf('src'); if (i > 3 * (kind === 'coin' ? 0.01 : 1) && f.running) f.warn('short', `${it.name} is supplying ${fmtI(i)} — that’s close to a short circuit. It will get hot fast.`); } });
add(
  { id: 'usb5', name: 'USB-C power breakout', cat: 'Power', blurb: '5 V from a USB charger', price: 2,
    look: mod(16, 14, '#1d1f24', 'USB-C', [{ p: 'VBUS GND', side: 's', style: 'down', inset: 1.6 }], [{ t: 'usb', kind: 'c', x: 0, z: -3 }], { holes: false }),
    elements: (c) => c.V('VBUS', 'GND', 5, 0.15), about: 'Clean 5 V from any USB charger or power bank, up to ~2 A — the easiest way to power a project away from the computer.' },
  cell('bat9', '9 V battery', '9v', 9, 1.6, '9 V · ~500 mAh', 'The rectangular battery. Easy to snap on, but small capacity and high internal resistance: fine for a few LEDs or a 555 circuit, poor for motors.', 3),
  cell('aa4', '4 × AA battery holder', 'aa4', 6, 0.5, '6 V · motors & servos', 'Four AA cells in series: 6 V (4.8 V with rechargeables). A good separate supply for motors and servos — remember to join its − to your board’s GND.', 2),
  cell('aa2', '2 × AA battery holder', 'aa2', 3, 0.3, '3 V', 'Two AA cells: 3 V. Enough for a 3.3 V microcontroller (barely) or a few LEDs.', 1.5),
  cell('coin', 'CR2032 coin cell holder', 'coin', 3, 15, '3 V · tiny', 'A 3 V lithium coin cell. Very high internal resistance (≈15 Ω), so it can only give a few milliamps — perfect for a low-power sensor or an LED throwie.', 1),
  cell('li18650', '18650 Li-ion cell', '18650', 3.7, 0.08, '3.7 V · 2500 mAh', 'The rechargeable cell inside laptop packs and power tools: 4.2 V full, 3.7 V nominal, 3.0 V empty. Can deliver many amps — never short it. Charge with a TP4056.', 5),
  cell('lipo', 'LiPo battery 1S 1000 mAh', 'lipo', 3.7, 0.12, '3.7 V · flat pouch', 'A flat rechargeable lithium-polymer cell. Light and powerful; needs a proper charger and must never be punctured or over-discharged.', 8),
  { id: 'wall12', name: 'Wall adapter 12 V 2 A', cat: 'Power', blurb: '12 V DC', price: 8,
    build: () => { const g = B.box(46, 30, 32, '#202124', { round: 3 }); g.position.y = 15; const r = B.buildModule(mod(14, 10, '#202124', '', [{ p: '+ −', side: 's', style: 'male', inset: 2 }], [], { holes: false })); r.group.position.set(34, 0, 0); r.pins.forEach(p => (p.x += 34)); const grp = new THREE_GROUP(); grp.add(g, r.group, B.leadWire([23, 6, 0], [30, 2, 0], '#111')); return { group: grp, pins: r.pins, parts: {}, top: 30 }; },
    elements: (c) => c.V('+', '−', 12, 0.15), about: 'A “wall wart” that turns mains into 12 V DC. Use it for LED strips, 12 V motors, solenoids and pumps — through a regulator for anything 5 V.' },
  { id: 'solar', name: 'Solar panel 6 V 1 W', cat: 'Power', blurb: 'Output follows the light', price: 4, controls: [{ key: 'sun', label: 'Sunlight', min: 0, max: 1, def: 0.8, unit: '%' }],
    look: mod(110, 60, '#1b2233', 'SOLAR 6V 1W', [{ p: '+ −', side: 's', style: 'term', inset: 4 }], [], { holes: false, art: (g, w, d) => { g.strokeStyle = 'rgba(200,210,230,.35)'; g.lineWidth = 0.4; for (let x = 4; x < w - 3; x += 13) g.strokeRect(x, 3, 12, d - 15); }, labelAt: [0, 18], labelSize: 3 }),
    elements: (c, it) => c.V('+', '−', () => 6.5 * Math.min(1, (it.state.sun ?? 0.8) * 1.4), () => 32 / Math.max(0.05, it.state.sun ?? 0.8)),
    about: 'Photovoltaic panel: up to ~6.5 V open-circuit and ~170 mA in full sun. Its current drops with the light. Pair it with a TP4056 to charge a cell.' },
  { id: 'mb102', name: 'Breadboard power module (MB102)', cat: 'Power', blurb: '5 V and 3.3 V rails', price: 2,
    look: mod(53, 33, '#1d1f24', 'MB102', [{ p: '5V GND', at: [-20, -12.7], style: 'down', dir: 'x', pitch: 2.54 }, { p: '3V3 GND', at: [-20, 12.7], style: 'down', dir: 'x' }, { p: 'OUT5V GND', at: [15, -12.7], style: 'down' }, { p: 'OUT3V3 GND', at: [15, 12.7], style: 'down' }],
      [{ t: 'usb', kind: 'a', x: 10, z: 0 }, { t: 'jack', x: -10, z: 0, rot: Math.PI / 2 }, pwrLed(-2, -6, '#30e060'), { t: 'chip', x: 0, z: 7, w: 6, d: 4, label: 'AMS1117' }]),
    bus: [['GND', 'GND']], elements: (c) => { c.V('5V', 'GND', 5, 0.2); c.V('OUT5V', 'GND', 5, 0.2); c.V('3V3', 'GND', 3.3, 0.4); c.V('OUT3V3', 'GND', 3.3, 0.4); },
    frame: (it, f) => f.lamp('pwr', 0.9),
    about: 'Plugs across the end of a breadboard and feeds both rails from USB or a 6.5–12 V jack. Each side can be set to 5 V or 3.3 V (here: one side 5 V, the other 3.3 V).' },
  { id: 'lm7805', name: 'LM7805 regulator (5 V)', cat: 'Power', blurb: '7–35 V in → 5 V out', price: 0.5,
    build: () => B.buildRadial({ kind: 'to220', pins: ['IN', 'GND', 'OUT'], label: 'L7805CV\n5V 1.5A' }), pinInfo: { IN: ['pwr', 'Input: 7–35 V.'], GND: ['gnd', 'Ground (middle pin, also the tab).'], OUT: ['pwr', 'Regulated 5 V output, up to ~1.5 A with a heatsink.'] },
    elements: (c) => { c.R('IN', 'GND', 200e3); c.V('OUT', 'GND', (S) => { const vin = c.vp('IN') - c.vp('GND'); return vin < 1 ? null : Math.max(0, Math.min(5, vin - 2)); }, 0.08); },
    frame: (it, f) => { const vin = f.vd('IN', 'GND'), io = f.iOf(1); if (vin > 0.5 && vin < 7) f.warn('drop', `${it.name} needs about 7 V in to give a steady 5 V (it drops ~2 V). It sees ${vin.toFixed(1)} V.`); const p = (vin - 5) * io; if (p > 1.5) f.warn('hot', `${it.name} is burning ${p.toFixed(1)} W as heat — it needs a heatsink (or use a buck converter).`); if (vin > 35) f.damage(`${it.name}: ${vin.toFixed(0)} V is above its 35 V maximum.`); },
    about: 'A linear regulator: feeds a steady 5 V from 7–35 V. Simple and quiet, but wastes the extra voltage as heat. Put 0.33 µF on the input and 0.1 µF on the output.' },
  { id: 'lm317', name: 'LM317 adjustable regulator', cat: 'Power', blurb: '1.25–37 V, set by 2 resistors', price: 0.6,
    build: () => B.buildRadial({ kind: 'to220', pins: ['ADJ', 'OUT', 'IN'], label: 'LM317T\nADJ' }), pinInfo: { ADJ: ['ctl', 'Adjust: Vout = 1.25 × (1 + R2/R1). R1 (≈240 Ω) goes OUT→ADJ, R2 goes ADJ→GND.'], OUT: ['pwr', 'Output.'], IN: ['pwr', 'Input, at least 3 V above the output.'] },
    elements: (c) => { c.V('OUT', 'ADJ', () => { const head = c.vp('IN') - c.vp('OUT'); return c.vp('IN') - c.vp('ADJ') < 1 ? null : Math.max(0, Math.min(1.25, 1.25 * clamp(head / 2.5, 0, 1) + (head > 2.5 ? 0 : 0))); }, 0.05); c.I('IN', 'ADJ', 50e-6); },
    about: 'Adjustable linear regulator. It keeps exactly 1.25 V between OUT and ADJ, so two resistors set any output from 1.25 V up to the input minus ~3 V. Try R1 = 220 Ω (OUT→ADJ) and R2 = 680 Ω (ADJ→GND) for ≈5 V.' },
  M({ id: 'ams1117', name: 'AMS1117 3.3 V regulator module', cat: 'Power', blurb: '4.5–12 V in → 3.3 V out', price: 1, vcc: ['VIN', 'GND', 4.5, 15, 3],
    look: mod(22, 11, '#1a52ad', 'AMS1117-3.3', [{ p: 'VIN GND VOUT', side: 's', style: 'down', inset: 1.6 }], [{ t: 'chip', x: 0, z: -2, w: 6.5, d: 4, h: 1.6, label: '1117' }, pwrLed(8, -2)], { holes: false, labelSize: 1.6, labelAt: [0, -4] }),
    el: (c, it, sup) => c.V('VOUT', 'GND', () => { const v = sup(); return v < 1.5 ? null : Math.min(3.3, v - 1.1); }, 0.1),
    about: 'Small low-dropout regulator board: 3.3 V out at up to 800 mA from a 5 V rail. The usual way to feed 3.3 V radios and sensors from a 5 V supply.' }),
  M({ id: 'buck', name: 'LM2596 buck converter', cat: 'Power', blurb: 'Step down, ~90 % efficient', price: 2, vcc: ['IN+', 'IN-', 4.5, 40, 6], controls: [{ key: 'vset', label: 'Output voltage (trimmer)', min: 1.25, max: 24, def: 5, step: 0.05, unit: 'V' }],
    look: mod(43, 21, '#1a52ad', 'LM2596', [{ p: 'IN+ IN-', side: 'w', style: 'pad', inset: 2.2 }, { p: 'OUT+ OUT-', side: 'e', style: 'pad', inset: 2.2 }], [{ t: 'chip', x: -2, z: -4, w: 10, d: 9, h: 4, label: 'LM2596S' }, { t: 'box', x: 8, z: 4, w: 10, h: 7, d: 10, color: '#2b2b2b' }, { t: 'cap', x: -12, z: 4, r: 3.5, h: 9 }, { t: 'cap', x: 15, z: -4, r: 3.5, h: 9 }, { t: 'trim', x: 0, z: 6, color: '#2a6fd0' }, pwrLed(-15, -7)], { holes: false }),
    bus: [['IN-', 'OUT-']],
    el: (c, it, sup) => c.V('OUT+', 'OUT-', () => { const v = sup(); return v < 4 ? null : Math.min(it.state.vset ?? 5, v - 1.5); }, 0.04),
    frame: (it, f, info) => { const k = f.it.parts?.knobs?.knob; if (k) k.rotation.y = -(it.state.vset ?? 5) / 24 * 5; },
    about: 'A switching regulator that steps a higher voltage down (e.g. 12 V → 5 V at 2–3 A) while wasting little heat. Turn the blue trimmer to set the output.' }),
  M({ id: 'boost', name: 'MT3608 boost converter', cat: 'Power', blurb: 'Step up 2–24 V → up to 28 V', price: 1, vcc: ['VIN+', 'VIN-', 2, 24, 4], controls: [{ key: 'vset', label: 'Output voltage (trimmer)', min: 5, max: 28, def: 9, step: 0.1, unit: 'V' }],
    look: mod(37, 17, '#1a52ad', 'MT3608', [{ p: 'VIN+ VIN-', side: 'w', style: 'pad', inset: 2 }, { p: 'VOUT+ VOUT-', side: 'e', style: 'pad', inset: 2 }], [{ t: 'chip', x: -4, z: 2, w: 3, d: 3, label: '' }, { t: 'box', x: 4, z: 2, w: 7, h: 4, d: 7, color: '#2b2b2b' }, { t: 'trim', x: -8, z: -3 }], { holes: false }),
    bus: [['VIN-', 'VOUT-']],
    el: (c, it, sup) => c.V('VOUT+', 'VOUT-', () => { const v = sup(); return v < 1.8 ? null : Math.max(v, it.state.vset ?? 9); }, 0.3),
    about: 'Steps a low voltage up — for example one lithium cell (3.7 V) to 5 V, 9 V or 12 V. Output current is limited (≈1 A in, less out).' }),
  M({ id: 'tp4056', name: 'TP4056 Li-ion charger', cat: 'Power', blurb: 'Charges 1 cell from USB', price: 1, vcc: ['IN+', 'IN-', 4.3, 8, 2],
    look: mod(26, 17, '#1a52ad', 'TP4056', [{ p: 'IN+ IN-', side: 'w', style: 'pad', inset: 2, labels: true }, { p: 'BAT+ BAT- OUT+ OUT-', at: [10.5, -6], dir: 'z', style: 'pad', pitch: 4 }], [{ t: 'usb', kind: 'c', x: -11, z: 0, rot: Math.PI / 2 }, { t: 'chip', x: -1, z: 0, w: 5, d: 4, label: '4056' }, { t: 'led', x: 4, z: -5, color: '#ff3020', name: 'chg' }, { t: 'led', x: 4, z: 5, color: '#2f7bff', name: 'full' }], { holes: false }),
    bus: [['BAT+', 'OUT+'], ['BAT-', 'OUT-'], ['IN-', 'BAT-']],
    el: (c, it, sup) => { it.chg = c.V('BAT+', 'BAT-', () => sup() > 4.3 ? 4.2 : null, 0.25); },
    frame: (it, f, info) => { const i = f.i(it.chg); f.lamp('chg', info.on && i > 0.03 ? 1 : 0); f.lamp('full', info.on && i <= 0.03 ? 1 : 0); if (info.on && i > 1.05) f.warn('cc', `${it.name} would limit charging to 1 A (set by its R-prog resistor).`); },
    about: 'Charges a single Li-ion/LiPo cell to 4.2 V at up to 1 A from USB. Red LED = charging, blue = full. OUT± follow the battery and (on protected versions) cut off when it runs flat.' }),
);
// small helper so the wall-adapter builder can make a Group without importing three here
import * as THREE from 'three';
function THREE_GROUP() { return new THREE.Group(); }

// ═════ Passive ═════
const ohmOptions = E.map(v => [v, fmtR(v)]);
add(
  { id: 'res', name: 'Resistor', cat: 'Passive', blurb: '10 Ω – 1 MΩ · ¼ W', price: 0.02, pk: 'pas', opts: [{ key: 'ohms', label: 'Resistance', type: 'select', options: ohmOptions, def: 220, rebuild: true }],
    build: (it) => B.buildAxial({ bands: bands(it.opts.ohms), pins: ['1', '2'] }), title: (it) => `Resistor ${fmtR(it.opts.ohms)}`,
    elements: (c, it) => c.R('1', '2', it.opts.ohms),
    frame: (it, f) => { const i = f.iOf(0), p = i * i * it.opts.ohms; if (p > 0.25) { f.warn('hot', `${fmtR(it.opts.ohms)} resistor is dissipating ${p.toFixed(2)} W — more than its ¼ W rating. It will scorch.`); if (p > 1) f.smoke(); } },
    about: 'Limits current and divides voltage (Ohm’s law: I = V / R). Bands read value: e.g. red-red-brown = 220 Ω. Every LED needs one in series: (supply − LED voltage) / 0.015 A.' },
  { id: 'pot', name: 'Potentiometer 10 kΩ', cat: 'Passive', blurb: 'Rotary knob, 3 legs', price: 0.5, pk: 'pas', controls: [{ key: 'value', label: 'Knob', min: 0, max: 1, def: 0.5 }], opts: [{ key: 'ohms', label: 'Total resistance', type: 'select', options: [[1e3, '1 kΩ'], [10e3, '10 kΩ'], [100e3, '100 kΩ']], def: 10e3 }],
    build: () => B.buildRadial({ kind: 'pot', pins: ['1', 'W', '3'], pitch: 5.08 }), pinInfo: { W: ['ana', 'Wiper — its voltage moves between leg 1 and leg 3 as you turn.'] },
    elements: (c, it) => { const R = () => it.opts.ohms; c.R('1', 'W', () => Math.max(1, R() * (it.state.value ?? 0.5))); c.R('W', '3', () => Math.max(1, R() * (1 - (it.state.value ?? 0.5)))); },
    frame: (it, f) => f.knob('knob', it.state.value ?? 0.5),
    about: 'A variable voltage divider. Put the outer legs on 5V and GND, and the middle leg (wiper) gives 0–5 V as you turn — perfect for an analog input.' },
  { id: 'trim', name: 'Trimmer pot 10 kΩ', cat: 'Passive', blurb: 'Set-and-forget adjustment', price: 0.2, pk: 'pas', controls: [{ key: 'value', label: 'Screw position', min: 0, max: 1, def: 0.5 }],
    build: () => B.buildRadial({ kind: 'trim', pins: ['1', 'W', '3'] }),
    elements: (c, it) => { c.R('1', 'W', () => Math.max(1, 1e4 * (it.state.value ?? 0.5))); c.R('W', '3', () => Math.max(1, 1e4 * (1 - (it.state.value ?? 0.5)))); },
    frame: (it, f) => f.knob('knob', it.state.value ?? 0.5), about: 'A small screwdriver-adjusted potentiometer for calibration (LCD contrast, sensor thresholds, regulator output).' },
  { id: 'ccap', name: 'Ceramic capacitor', cat: 'Passive', blurb: 'pF – µF · not polarised', price: 0.03, pk: 'pas', opts: [{ key: 'farads', label: 'Capacitance', type: 'select', options: [[22e-12, '22 pF'], [1e-9, '1 nF'], [10e-9, '10 nF'], [100e-9, '100 nF (104)'], [1e-6, '1 µF'], [10e-6, '10 µF']], def: 100e-9 }],
    build: () => B.buildRadial({ kind: 'disc', pins: ['1', '2'] }), title: (it) => `Ceramic cap ${fmt(it.opts.farads, 'F')}`, elements: (c, it) => c.C('1', '2', it.opts.farads),
    about: 'Small non-polarised capacitor. 100 nF (marked 104) across every chip’s power pins is the classic “decoupling” cap that keeps noise away.' },
  { id: 'ecap', name: 'Electrolytic capacitor', cat: 'Passive', blurb: '1–1000 µF · polarised', price: 0.1, pk: 'pas', opts: [{ key: 'farads', label: 'Capacitance', type: 'select', options: [[1e-6, '1 µF'], [10e-6, '10 µF'], [47e-6, '47 µF'], [100e-6, '100 µF'], [220e-6, '220 µF'], [470e-6, '470 µF'], [1000e-6, '1000 µF']], def: 100e-6 }, { key: 'rating', label: 'Voltage rating', type: 'select', options: [[16, '16 V'], [25, '25 V'], [50, '50 V']], def: 25 }],
    build: () => B.buildRadial({ kind: 'ecap', pins: ['+', '−'] }), title: (it) => `Electrolytic ${fmt(it.opts.farads, 'F')}`, pinInfo: { '+': ['pas', 'Positive (longer leg).'], '−': ['pas', 'Negative — the stripe side.'] },
    elements: (c, it) => c.C('+', '−', it.opts.farads),
    frame: (it, f) => { const v = f.vd('+', '−'); if (v < -1) f.warn('rev', `Electrolytic capacitor is reversed (${v.toFixed(1)} V). Real ones bulge and can pop — the stripe goes to the lower voltage.`); if (v > it.opts.rating) f.warn('ov', `Capacitor sees ${v.toFixed(1)} V but is rated ${it.opts.rating} V.`); },
    about: 'Stores lots of charge for its size: smooths power rails and makes slow RC timings. It is polarised — the striped leg is negative.' },
  { id: 'supercap', name: 'Supercapacitor 1 F 5.5 V', cat: 'Passive', blurb: 'Tiny rechargeable reservoir', price: 1.5, pk: 'pas',
    build: () => B.buildRadial({ kind: 'ecap', pins: ['+', '−'], r: 6, h: 6, color: '#2a2a2e', pitch: 5.08 }), elements: (c) => c.C('+', '−', 1),
    frame: (it, f) => { if (f.vd('+', '−') > 5.6) f.warn('ov', 'Supercap above 5.5 V — it will be damaged.'); }, about: 'Holds a full farad: it can keep a clock or sensor alive for minutes after power is removed. Charge it through a resistor.' },
  { id: 'ind', name: 'Inductor', cat: 'Passive', blurb: '100 µH – 10 mH', price: 0.2, pk: 'pas', opts: [{ key: 'henry', label: 'Inductance', type: 'select', options: [[100e-6, '100 µH'], [1e-3, '1 mH'], [10e-3, '10 mH']], def: 1e-3 }],
    build: () => B.buildRadial({ kind: 'coil', pins: ['1', '2'], pitch: 5.08 }), elements: (c, it) => { c.L('1', '2', it.opts.henry); c.R('1', '2', 1e6); },
    about: 'A coil that resists changes in current. Found in switching regulators and filters. Switching an inductor off makes a voltage spike — which is why motors and relays need a flyback diode.' },
  { id: 'xtal', name: 'Crystal 16 MHz', cat: 'Passive', blurb: 'Clock for microcontrollers', price: 0.2, pk: 'pas', build: () => B.buildRadial({ kind: 'box', pins: ['1', '2'], w: 10.5, h: 3.6, d: 4.4, color: '#c9ccd1', label: '16.000', ls: 1.2, ink: '#444', pitch: 5.08 }),
    elements: (c) => c.R('1', '2', 1e9), about: 'A quartz resonator that sets a precise clock. A bare ATmega328P needs one between XTAL1/XTAL2 with two 22 pF caps to ground.' },
  { id: 'fuse', name: 'Resettable fuse 500 mA', cat: 'Passive', blurb: 'PTC polyfuse', price: 0.2, pk: 'pas', build: () => B.buildRadial({ kind: 'disc', pins: ['1', '2'], color: '#e0a822', r: 3.6, pitch: 5.08 }),
    elements: (c, it) => c.R('1', '2', () => (it.tripped ? 300 : 0.4)),
    frame: (it, f) => { const i = Math.abs(f.iOf(0)); if (!it.tripped && i > 1.0) { it.tripT = (it.tripT || 0) + f.dt; if (it.tripT > 0.3) { it.tripped = true; f.warn('trip', `Polyfuse tripped at ${fmtI(i)} — it heats up and blocks current until the fault is removed.`); } } else if (it.tripped && i < 0.01) { it.tripped = false; it.tripT = 0; } },
    about: 'Protects a circuit: above ~1 A it heats up and its resistance jumps, cutting the current. When the short is removed it cools and resets.' },
  { id: 'ntc', name: 'Thermistor NTC 10 kΩ', cat: 'Passive', blurb: 'Resistance falls as it warms', price: 0.2, pk: 'pas', controls: [{ key: 'temp', label: 'Temperature', min: -10, max: 100, def: 25, unit: '°C' }],
    build: () => B.buildRadial({ kind: 'bead', pins: ['1', '2'], leg: 6 }), elements: (c, it) => c.R('1', '2', () => 1e4 * Math.exp(3950 * (1 / (273.15 + (it.state.temp ?? 25)) - 1 / 298.15))),
    title: (it) => 'Thermistor NTC 10 kΩ', about: 'A temperature-dependent resistor: 10 kΩ at 25 °C, less when hot (β = 3950). Pair it with a 10 kΩ resistor as a divider and read it on an analog pin.' },
  { id: 'ldr', name: 'Photoresistor (LDR)', cat: 'Passive', blurb: 'Resistance falls in light', price: 0.1, pk: 'pas', controls: [{ key: 'light', label: 'Light', min: 0, max: 1, def: 0.5 }],
    build: () => B.buildRadial({ kind: 'ldr', pins: ['1', '2'], leg: 6 }), elements: (c, it) => c.R('1', '2', () => 1e3 * Math.pow(200, 1 - (it.state.light ?? 0.5))),
    about: 'About 1 kΩ in bright light, 200 kΩ in the dark. Use it in a voltage divider with a 10 kΩ resistor to sense light levels.' },
  { id: 'fsr', name: 'Force sensor (FSR 402)', cat: 'Passive', blurb: 'Press harder, less resistance', price: 6, pk: 'pas', controls: [{ key: 'force', label: 'Press force', min: 0, max: 1, def: 0 }],
    build: () => { const r = B.buildRadial({ kind: 'box', pins: ['1', '2'], w: 8, h: 0.4, d: 30, color: '#e6c84c', bz: -18 }); const disc = B.cyl(9, 0.5, '#1d1d1d'); disc.position.set(0, 3.8, -38); r.group.add(disc); return r; },
    elements: (c, it) => c.R('1', '2', () => (it.state.force ?? 0) < 0.02 ? 1e7 : 300 / Math.pow(it.state.force, 1.3)),
    about: 'A pad whose resistance drops from >1 MΩ (untouched) to a few hundred Ω (squeezed). Great for pressure-sensitive buttons and scales.' },
);

// ═════ Semiconductors ═════
const diode = (id, name, blurb, price, model, look, about) => ({ id, name, cat: 'Semiconductors', blurb, price, pk: 'pas', build: () => B.buildAxial(look), pinInfo: { A: ['pas', 'Anode (+): current flows in here…'], K: ['pas', '…and out of the cathode (−), the striped end.'] },
  elements: (c) => c.D('A', 'K', model), about, frame: (it, f) => { const i = f.iOf(0); if (i > (model.imax ?? 1)) f.warn('hot', `${it.name} carries ${fmtI(i)} — above its ${model.imax} A rating.`); } });
add(
  diode('d4007', 'Diode 1N4007', '1 A rectifier', 0.05, { is: 7e-9, n: 1.9, imax: 1 }, { color: '#1a1a1a', bands: ['#cfcfcf'], pins: ['A', 'K'] }, 'Lets current flow one way only (drops ~0.7 V). Use it for reverse-polarity protection and as a flyback diode across motors and relay coils.'),
  diode('d5819', 'Schottky diode 1N5819', '1 A, low drop', 0.1, { is: 1e-6, n: 1.1, imax: 1 }, { color: '#1a1a1a', bands: ['#cfcfcf'], pins: ['A', 'K'], len: 5 }, 'A fast diode with only ~0.3 V drop — less wasted power than a 1N4007. Common in power paths and switching regulators.'),
  diode('dz51', 'Zener diode 5.1 V', 'Clamps at 5.1 V', 0.05, { is: 1e-14, bv: 5.1, imax: 0.2 }, { color: '#d06040', glass: true, bands: ['#1a1a1a'], pins: ['A', 'K'], len: 3.6, r: 0.9 }, 'Conducts backwards once the voltage reaches 5.1 V. With a series resistor it makes a simple voltage reference or protects an input from over-voltage.'),
  { id: 'led', name: 'LED 5 mm', cat: 'Semiconductors', blurb: 'Red, green, blue, white…', price: 0.05, pk: 'pas', opts: [{ key: 'color', label: 'Colour', type: 'select', options: Object.keys(LEDC).map(k => [k, k[0].toUpperCase() + k.slice(1)]), def: 'red', rebuild: true }],
    build: (it) => B.buildRadial({ kind: 'led', pins: ['A', 'K'], color: LEDC[it.opts.color][0] }), title: (it) => `LED (${it.opts.color})`,
    pinInfo: { A: ['pas', 'Anode (+), the longer leg. Connect toward the supply through a resistor.'], K: ['pas', 'Cathode (−), the shorter leg / flat side. Goes toward GND.'] },
    elements: (c, it) => { it.d = c.D('A', 'K', { ...ledModel(LEDC[it.opts.color][1]), off: () => it.damaged }); },
    frame: (it, f) => { const i = f.i(it.d); f.lamp('led', ledLevel(i)); if (i > 0.045) f.overload(i, 0.045, `LED is carrying ${fmtI(i)} — far above its 20 mA rating. It will burn out. Add a resistor (e.g. 220 Ω at 5 V).`); },
    about: 'A light-emitting diode. Current must flow from the long leg (anode) to the short leg (cathode), and must be limited by a resistor: about 220 Ω from 5 V or 100 Ω from 3.3 V.' },
  { id: 'rgbled', name: 'RGB LED (common cathode)', cat: 'Semiconductors', blurb: 'Mix any colour', price: 0.3, pk: 'pas',
    build: () => { const r = B.buildRadial({ kind: 'led', pins: ['R', 'K', 'G', 'B'], color: '#f4f4f4', clear: true }); return r; }, pinInfo: { K: ['pas', 'Common cathode (longest leg) → GND.'], R: ['pas', 'Red anode (via resistor).'], G: ['pas', 'Green anode (via resistor).'], B: ['pas', 'Blue anode (via resistor).'] },
    elements: (c, it) => { it.dr = c.D('R', 'K', ledModel(1.9)); it.dg = c.D('G', 'K', ledModel(2.8)); it.db = c.D('B', 'K', ledModel(2.9)); },
    frame: (it, f) => { const r = ledLevel(f.i(it.dr)), g = ledLevel(f.i(it.dg)), b = ledLevel(f.i(it.db)); const m = Math.max(r, g, b); f.lamp('led', m, m > 0 ? `rgb(${Math.round(255 * r / m)},${Math.round(255 * g / m)},${Math.round(255 * b / m)})` : null);
      for (const [k, d] of [['R', it.dr], ['G', it.dg], ['B', it.db]]) if (f.i(d) > 0.045) f.warn('oc' + k, `RGB LED ${k} channel carries ${fmtI(f.i(d))} — add a resistor on every colour leg.`); },
    about: 'Three LEDs in one package sharing a cathode. Drive R, G and B each through its own resistor; PWM on each mixes colours.' },
  { id: 'irled', name: 'IR LED 940 nm', cat: 'Semiconductors', blurb: 'Invisible light for remotes', price: 0.1, pk: 'pas', build: () => B.buildRadial({ kind: 'led', pins: ['A', 'K'], color: '#9aa6ff', clear: true, glow: '#7a3cff' }),
    elements: (c, it) => { it.d = c.D('A', 'K', ledModel(1.3)); }, frame: (it, f) => { const i = f.i(it.d); f.lamp('led', ledLevel(i) * 0.35); if (i > 0.1) f.warn('oc', `IR LED at ${fmtI(i)} — over its 100 mA pulse rating.`); if (i > 0.002) f.setTagOn('A', { ir: true }); },
    about: 'Shines infrared you cannot see (a phone camera can). Used to send TV-remote codes; pairs with the VS1838B receiver.' },
  { id: 'npn', name: 'NPN transistor 2N2222', cat: 'Semiconductors', blurb: 'Small switch / amplifier', price: 0.05, pk: 'pas',
    build: () => B.buildRadial({ kind: 'to92', pins: ['E', 'B', 'C'], label: 'P2N\n2222A' }), pinInfo: { E: ['gnd', 'Emitter → usually GND.'], B: ['ctl', 'Base — a small current here (through ~1 kΩ) turns it on.'], C: ['pas', 'Collector → the load (LED, relay, motor…).'] },
    elements: (c, it) => { it.q = c.Q('C', 'B', 'E', 1, { bf: 150 }); }, frame: (it, f) => { const ic = f.iq(it.q); if (ic > 0.6) f.warn('oc', `2N2222 collector current ${fmtI(ic)} is above its 600 mA max.`); if (ic * f.vd('C', 'E') > 0.6) f.smoke(); },
    about: 'A current-controlled switch: a few mA into the base (through a resistor!) lets up to 600 mA flow collector→emitter. Use it to switch loads a GPIO pin cannot power.' },
  { id: 'pnp', name: 'PNP transistor 2N3906', cat: 'Semiconductors', blurb: 'High-side switch', price: 0.05, pk: 'pas',
    build: () => B.buildRadial({ kind: 'to92', pins: ['E', 'B', 'C'], label: '2N\n3906' }), pinInfo: { E: ['pwr', 'Emitter → the positive supply.'], B: ['ctl', 'Base — pull it LOW (through a resistor) to turn on.'], C: ['pas', 'Collector → the load.'] },
    elements: (c, it) => { it.q = c.Q('C', 'B', 'E', -1, { bf: 150 }); }, about: 'The mirror image of an NPN: it turns on when its base is pulled below the emitter. Used to switch the positive side of a load.' },
  { id: 'tip120', name: 'Darlington TIP120', cat: 'Semiconductors', blurb: '5 A, gain ≈ 1000', price: 0.5, pk: 'pas',
    build: () => B.buildRadial({ kind: 'to220', pins: ['B', 'C', 'E'], label: 'TIP120' }), pinInfo: { B: ['ctl', 'Base (via 1 kΩ from a GPIO).'], C: ['pas', 'Collector → load.'], E: ['gnd', 'Emitter → GND.'] },
    elements: (c, it) => { const mid = c.in(); it.q1 = c.Q('C', 'B', mid, 1, { bf: 30 }); it.q = c.Q('C', mid, 'E', 1, { bf: 40 }); c.R(mid, 'E', 8e3); },
    about: 'Two transistors in one, so a tiny base current switches several amps — motors, solenoids, LED strips. Drops ~1 V when on (gets warm).' },
  { id: 'nmos', name: 'N-MOSFET IRLZ44N', cat: 'Semiconductors', blurb: 'Logic-level, 47 A', price: 1, pk: 'pas',
    build: () => B.buildRadial({ kind: 'to220', pins: ['G', 'D', 'S'], label: 'IRLZ44N' }), pinInfo: { G: ['ctl', 'Gate — voltage (not current) turns it on. Add a 10 kΩ pull-down to GND.'], D: ['pas', 'Drain → load.'], S: ['gnd', 'Source → GND.'] },
    elements: (c, it) => { it.m = c.M('D', 'G', 'S', 1, { vth: 1.5, k: 30 }); },
    frame: (it, f) => { if (!f.wired('G') && f.wired('D')) f.warn('float', 'MOSFET gate is floating — it may switch randomly. Tie it to a pin and add a 10 kΩ pull-down.'); },
    about: 'A voltage-controlled switch with almost no loss when fully on. “Logic-level” means 3.3–5 V on the gate turns it fully on — ideal for driving motors and LED strips from a microcontroller.' },
  { id: 'pmos', name: 'P-MOSFET IRF9540', cat: 'Semiconductors', blurb: 'High-side switch', price: 1, pk: 'pas',
    build: () => B.buildRadial({ kind: 'to220', pins: ['G', 'D', 'S'], label: 'IRF9540N' }), pinInfo: { G: ['ctl', 'Gate — pull it ~10 V below the source to turn on.'], D: ['pas', 'Drain → load.'], S: ['pwr', 'Source → positive supply.'] },
    elements: (c, it) => { it.m = c.M('D', 'G', 'S', -1, { vth: 3, k: 8 }); }, about: 'Switches the positive side of a load. It turns on when the gate is pulled well below the source; often driven by an NPN transistor.' },
  { id: 'pc817', name: 'Optocoupler PC817', cat: 'Semiconductors', blurb: 'Isolated switch', price: 0.2, pk: 'pas',
    build: () => B.buildDIP({ names: ['A', 'K', 'E', 'C'], label: 'PC817' }), pinInfo: { A: ['pas', 'LED anode (through a resistor).'], K: ['pas', 'LED cathode.'], E: ['pas', 'Phototransistor emitter.'], C: ['pas', 'Phototransistor collector.'] },
    elements: (c, it) => { it.d = c.D('A', 'K', ledModel(1.2)); c.SW('C', 'E', () => (it.d.i > 0.001), 80); },
    about: 'An LED and a light-sensitive transistor sealed in one chip: one circuit can switch another with no electrical connection between them.' },
  { id: 'bridge', name: 'Bridge rectifier DB107', cat: 'Semiconductors', blurb: 'AC → DC', price: 0.2, pk: 'pas',
    build: () => B.buildDIP({ names: ['+', '~1', '~2', '−'], label: 'DB107' }), elements: (c) => { const m = { is: 7e-9, n: 1.9 }; c.D('~1', '+', m); c.D('~2', '+', m); c.D('−', '~1', m); c.D('−', '~2', m); },
    about: 'Four diodes in a ring that turn alternating current into pulsing DC. Try it with the function generator’s sine wave and the oscilloscope.' },
);

// ═════ Chips ═════
const dig = (s, pin, ref) => s.v(pin) - s.v(ref);
function logic(id, name, label, names, gates, about, price = 0.3) {
  return { id, name, cat: 'Chips', blurb: label, price, build: () => B.buildDIP({ names, label: id.toUpperCase().replace('HC', 'HC'), sub: label }),
    elements: (c, it) => { for (const [ins, out, fn] of gates) c.V(out, 'GND', () => { const vcc = c.vp('VCC') - c.vp('GND'); if (vcc < 2) return null; const lv = ins.map(p => c.vp(p) - c.vp('GND') > vcc / 2); return fn(...lv) ? vcc : 0; }, 50); c.R('VCC', 'GND', 50e3); },
    frame: (it, f) => { const v = f.vd('VCC', 'GND'); if (v > 6.5) f.damage(`${it.name} is a 2–6 V chip; it sees ${v.toFixed(1)} V.`); if (f.running && v < 1 && f.wired('VCC') === false) f.warn('pwr', `${it.name} needs power: pin 14 VCC and pin 7 GND.`); }, about };
}
const Q4 = (fn) => [[['1A', '1B'], '1Y', fn], [['2A', '2B'], '2Y', fn], [['3A', '3B'], '3Y', fn], [['4A', '4B'], '4Y', fn]];
const QUAD = ['1A', '1B', '1Y', '2A', '2B', '2Y', 'GND', '3Y', '3A', '3B', '4Y', '4A', '4B', 'VCC'];
add(
  { id: 'ne555', name: 'NE555 timer', cat: 'Chips', blurb: 'Blink, beep, time', price: 0.3, build: () => B.buildDIP({ names: ['GND', 'TRIG', 'OUT', 'RESET', 'CTRL', 'THR', 'DIS', 'VCC'], label: 'NE555P' }),
    pinInfo: { TRIG: ['ctl', 'Trigger: below ⅓ VCC starts a cycle (output HIGH).'], THR: ['ctl', 'Threshold: above ⅔ VCC ends it (output LOW).'], DIS: ['pas', 'Discharge: shorted to GND while the output is LOW.'], CTRL: ['ana', 'Control voltage (⅔ VCC) — put 10 nF to GND.'], RESET: ['ctl', 'Pull LOW to reset; tie to VCC normally.'], OUT: ['dig', 'Output (sources/sinks 200 mA).'] },
    elements: (c, it) => { const mid = c.in(); c.R('VCC', 'CTRL', 5e3); c.R('CTRL', mid, 5e3); c.R(mid, 'GND', 5e3); it.q = false;
      c.step(() => { const g = c.vp('GND'), vcc = c.vp('VCC') - g; if (vcc < 3) { it.q = false; return; } if (c.vp('RESET') - g < 0.7) { it.q = false; return; } const thr = c.vp('THR') - g, ctrl = c.vp('CTRL') - g, trig = c.vp('TRIG') - g; if (trig < ctrl / 2) it.q = true; else if (thr > ctrl) it.q = false; });
      c.V('OUT', 'GND', () => (c.vp('VCC') - c.vp('GND') < 3 ? null : it.q ? c.vp('VCC') - c.vp('GND') - 1.4 : 0.05), 8); c.SW('DIS', 'GND', () => !it.q, 8); },
    frame: (it, f) => { const v = f.vd('VCC', 'GND'); if (v > 16) f.damage(`NE555 maximum is 16 V; it sees ${v.toFixed(1)} V.`); },
    about: 'The most famous chip ever. Astable (blinker): VCC→R1→DIS, DIS→R2→THR, THR=TRIG→C→GND. f ≈ 1.44 / ((R1 + 2R2)·C). Try R1 = 1 kΩ, R2 = 10 kΩ, C = 47 µF → ~1.5 Hz.' },
  { id: 'lm358', name: 'LM358 dual op-amp', cat: 'Chips', blurb: 'Amplify, compare, buffer', price: 0.2, build: () => B.buildDIP({ names: ['1OUT', '1IN-', '1IN+', 'GND', '2IN+', '2IN-', '2OUT', 'VCC'], label: 'LM358P' }),
    pinInfo: { '1IN+': ['ana', 'Non-inverting input A.'], '1IN-': ['ana', 'Inverting input A.'], '1OUT': ['ana', 'Output A (swings 0 … VCC−1.5 V).'], '2IN+': ['ana', 'Non-inverting input B.'], '2IN-': ['ana', 'Inverting input B.'], '2OUT': ['ana', 'Output B.'] },
    elements: (c) => { c.OA('1IN+', '1IN-', '1OUT', 'VCC', 'GND'); c.OA('2IN+', '2IN-', '2OUT', 'VCC', 'GND'); c.R('VCC', 'GND', 10e3); },
    about: 'Two operational amplifiers that run from a single 3–32 V supply. Use one as a comparator (light-activated switch), a voltage follower, or an amplifier for small sensor signals.' },
  { id: 'hc595', name: '74HC595 shift register', cat: 'Chips', blurb: '3 pins → 8 outputs', price: 0.3, build: () => B.buildDIP({ names: ['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7', 'GND', "Q7'", 'MR', 'SHCP', 'STCP', 'OE', 'DS', 'Q0', 'VCC'], label: '74HC595N' }),
    pinInfo: { DS: ['com', 'Serial data in.'], SHCP: ['com', 'Shift clock: each rising edge shifts DS in.'], STCP: ['com', 'Latch clock: rising edge copies the shift register to Q0–Q7.'], OE: ['ctl', 'Output enable, active LOW (tie to GND).'], MR: ['ctl', 'Master reset, active LOW (tie to VCC).'], "Q7'": ['com', 'Serial out → DS of the next chip to chain them.'] },
    elements: (c, it) => { it.sr = 0; it.lat = 0; it.pc = false; it.pl = false; c.R('VCC', 'GND', 40e3);
      c.step(() => { const g = c.vp('GND'), vcc = c.vp('VCC') - g, H = (p) => c.vp(p) - g > vcc / 2; if (vcc < 2) return; if (!H('MR')) it.sr = 0; const ck = H('SHCP'), lk = H('STCP'); if (ck && !it.pc) it.sr = ((it.sr << 1) | (H('DS') ? 1 : 0)) & 255; if (lk && !it.pl) it.lat = it.sr; it.pc = ck; it.pl = lk; });
      ['Q0', 'Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7'].forEach((q, i) => c.V(q, 'GND', () => { const vcc = c.vp('VCC') - c.vp('GND'); if (vcc < 2 || c.vp('OE') - c.vp('GND') > vcc / 2) return null; return (it.lat >> i) & 1 ? vcc : 0; }, 50));
      c.V("Q7'", 'GND', () => { const vcc = c.vp('VCC') - c.vp('GND'); return vcc < 2 ? null : (it.sr >> 7) & 1 ? vcc : 0; }, 50); },
    about: 'Turns three microcontroller pins into eight outputs (and chains for more). Clock bits in on DS/SHCP, then pulse STCP to show them on Q0–Q7.' },
  logic('74hc00', '74HC00 quad NAND', 'NAND ×4', QUAD, Q4((a, b) => !(a && b)), 'Four 2-input NAND gates. NAND is “universal”: any logic can be built from it.'),
  logic('74hc08', '74HC08 quad AND', 'AND ×4', QUAD, Q4((a, b) => a && b), 'Four AND gates: output HIGH only when both inputs are HIGH.'),
  logic('74hc32', '74HC32 quad OR', 'OR ×4', QUAD, Q4((a, b) => a || b), 'Four OR gates: output HIGH when either input is HIGH.'),
  logic('74hc86', '74HC86 quad XOR', 'XOR ×4', QUAD, Q4((a, b) => a !== b), 'Four XOR gates: HIGH when the inputs differ. The heart of binary adders.'),
  logic('74hc04', '74HC04 hex inverter', 'NOT ×6', ['1A', '1Y', '2A', '2Y', '3A', '3Y', 'GND', '4Y', '4A', '5Y', '5A', '6Y', '6A', 'VCC'], [1, 2, 3, 4, 5, 6].map(n => [[n + 'A'], n + 'Y', (a) => !a]), 'Six NOT gates: each output is the opposite of its input. Two in a ring with an RC make an oscillator.'),
  { id: 'cd4017', name: 'CD4017 decade counter', cat: 'Chips', blurb: '10 outputs in turn', price: 0.4, build: () => B.buildDIP({ names: ['Q5', 'Q1', 'Q0', 'Q2', 'Q6', 'Q7', 'Q3', 'VSS', 'Q8', 'Q4', 'Q9', 'CO', 'EN', 'CLK', 'RST', 'VDD'], label: 'CD4017BE' }),
    pinInfo: { CLK: ['com', 'Clock: each rising edge moves to the next output.'], EN: ['ctl', 'Clock inhibit, active HIGH — tie to VSS.'], RST: ['ctl', 'Reset to Q0 when HIGH — tie to VSS.'], VDD: ['pwr', '3–15 V.'], VSS: ['gnd', 'Ground.'] },
    elements: (c, it) => { it.n = 0; it.pc = false; c.R('VDD', 'VSS', 50e3);
      c.step(() => { const g = c.vp('VSS'), v = c.vp('VDD') - g, H = (p) => c.vp(p) - g > v / 2; if (v < 3) return; if (H('RST')) it.n = 0; const k = H('CLK'); if (k && !it.pc && !H('EN')) it.n = (it.n + 1) % 10; it.pc = k; });
      for (let i = 0; i < 10; i++) c.V('Q' + i, 'VSS', () => { const v = c.vp('VDD') - c.vp('VSS'); return v < 3 ? null : it.n === i ? v : 0; }, 300);
      c.V('CO', 'VSS', () => { const v = c.vp('VDD') - c.vp('VSS'); return v < 3 ? null : it.n < 5 ? v : 0; }, 300); },
    about: 'Each clock pulse moves a single HIGH output along Q0 → Q9. Feed it from a 555 for the classic LED chaser.' },
  { id: 'uln2003', name: 'ULN2003 Darlington array', cat: 'Chips', blurb: '7 × 500 mA sinks', price: 0.3, build: () => B.buildDIP({ names: ['1B', '2B', '3B', '4B', '5B', '6B', '7B', 'GND', 'COM', '7C', '6C', '5C', '4C', '3C', '2C', '1C'], label: 'ULN2003A' }),
    pinInfo: { COM: ['pwr', 'Connect to the load supply: built-in flyback diodes clamp spikes to it.'] },
    elements: (c) => { for (let k = 1; k <= 7; k++) { c.R(k + 'B', 'GND', 10e3); c.SW(k + 'C', 'GND', () => c.vp(k + 'B') - c.vp('GND') > 1.6, 2); c.D(k + 'C', 'COM', { is: 1e-9, n: 1.8 }); } },
    about: 'Seven transistor switches with flyback diodes. A HIGH on input nB pulls output nC to ground — drive relays, solenoids, steppers and lamps from logic pins.' },
  { id: 'l293d', name: 'L293D motor driver chip', cat: 'Chips', blurb: '2 DC motors, 600 mA', price: 1.5, build: () => B.buildDIP({ names: ['EN1,2', '1A', '1Y', 'GND', 'GND', '2Y', '2A', 'VCC2', 'EN3,4', '3A', '3Y', 'GND', 'GND', '4Y', '4A', 'VCC1'], label: 'L293D' }),
    pinInfo: { VCC1: ['pwr', 'Logic supply 5 V.'], VCC2: ['pwr', 'Motor supply 4.5–36 V.'], 'EN1,2': ['ctl', 'Enable outputs 1–2 (PWM for speed).'], 'EN3,4': ['ctl', 'Enable outputs 3–4.'] },
    elements: (c) => { for (const [a, y, en] of [['1A', '1Y', 'EN1,2'], ['2A', '2Y', 'EN1,2'], ['3A', '3Y', 'EN3,4'], ['4A', '4Y', 'EN3,4']]) c.V(y, 'GND', () => { const g = c.vp('GND'), vs = c.vp('VCC2') - g, vl = c.vp('VCC1') - g; if (vl < 4 || vs < 2 || c.vp(en) - g < 2) return null; return c.vp(a) - g > 2.3 ? Math.max(0, vs - 1.4) : 0.2; }, 1.5); c.R('VCC1', 'GND', 2e3); },
    about: 'Two H-bridges in a 16-pin chip with built-in diodes: drive two DC motors forward/backward, or one stepper. 1A/2A choose direction, EN sets speed.' },
  { id: 'attiny85', name: 'ATtiny85 microcontroller', cat: 'Chips', blurb: '8-pin Arduino-compatible', price: 1.5, build: () => B.buildDIP({ names: ['PB5', 'PB3', 'PB4', 'GND', 'PB0', 'PB1', 'PB2', 'VCC'], label: 'ATTINY85', sub: '20PU' }),
    alias: { PB0: 'SDA', PB2: 'SCL' }, pinInfo: { PB5: ['ctl', 'PB5 / RESET (A0) — usually left as reset.'], PB3: ['ana', 'PB3 / A3.'], PB4: ['ana', 'PB4 / A2 · PWM.'], PB0: ['dig', 'PB0 · PWM · SDA.'], PB1: ['dig', 'PB1 · PWM.'], PB2: ['ana', 'PB2 / A1 · SCL.'], VCC: ['pwr', '1.8–5.5 V.'] },
    board: { logic: 5, r: 30, imax: 40, pwm: ['PB0', 'PB1', 'PB4'], power: 'pins', bits: 10, chip: 'ATtiny85', mhz: 8 },
    about: 'A whole Arduino-compatible computer in 8 pins: 5 I/O, 8 KB flash, internal 8 MHz clock. Power it from VCC/GND (2.7–5.5 V); then click its pins to drive them.' },
);

// ═════ Input ═════
const press = { key: 'pressed', label: 'Hold to press', type: 'press' };
add(
  { id: 'tact', name: 'Push button (tactile 6 mm)', cat: 'Input', blurb: '4 legs, momentary', price: 0.05, pk: 'pas', controls: [press],
    build: () => B.buildRadial({ kind: 'tact', pins: ['1a', '2a', '1b', '2b'], xs: [-3.81, 3.81, -3.81, 3.81], zs: [-3.81, -3.81, 3.81, 3.81] }),
    bus: [['1a', '1b'], ['2a', '2b']], pinInfo: { '1a': ['pas', 'Side 1 (joined to 1b).'], '1b': ['pas', 'Side 1 (joined to 1a).'], '2a': ['pas', 'Side 2 (joined to 2b).'], '2b': ['pas', 'Side 2 (joined to 2a).'] },
    elements: (c, it) => c.SW('1a', '2a', () => !!it.state.pressed), frame: (it, f) => f.press('btn', it.state.pressed),
    about: 'Connects side 1 to side 2 while pressed. Straddle the breadboard gap. With INPUT_PULLUP: one side to the pin, the other to GND — reads LOW when pressed.' },
  M({ id: 'btnmod', name: 'Push-button module', cat: 'Input', blurb: 'OUT goes HIGH when pressed', price: 0.5, controls: [press], vcc: ['VCC', 'GND', 2.5, 5.5, 0],
    look: mod(24, 18, '#1d1f24', 'KEY', [{ p: 'OUT VCC GND', side: 's', style: 'male' }], [{ t: 'button', x: 0, z: -2, s: 8, color: '#e0b020' }]),
    el: (c, it) => { c.R('OUT', 'GND', 10e3); c.SW('VCC', 'OUT', () => !!it.state.pressed, 1); }, frame: (it, f) => f.press('btn', it.state.pressed),
    about: 'A button with its pull-down resistor already on board: OUT reads LOW normally and HIGH while pressed.' }),
  { id: 'toggle', name: 'Toggle switch SPDT', cat: 'Input', blurb: 'On–on lever', price: 0.4, pk: 'pas', controls: [{ key: 'on', label: 'Flip', type: 'toggle' }],
    build: () => B.buildRadial({ kind: 'switch', pins: ['A', 'COM', 'B'], toggle: true, pitch: 4.7 }), pinInfo: { COM: ['pas', 'Common: joined to A or B depending on the lever.'] },
    elements: (c, it) => { c.SW('COM', 'A', () => !it.state.on); c.SW('COM', 'B', () => !!it.state.on); }, frame: (it, f) => f.lever('lever', it.state.on),
    about: 'A lever switch: COM connects to A in one position and to B in the other. Use COM + one side as a simple on/off power switch.' },
  { id: 'slide', name: 'Slide switch SPDT', cat: 'Input', blurb: 'Tiny on/off', price: 0.1, pk: 'pas', controls: [{ key: 'on', label: 'Slide', type: 'toggle' }],
    build: () => B.buildRadial({ kind: 'switch', pins: ['A', 'COM', 'B'], color: '#2c2c30' }), elements: (c, it) => { c.SW('COM', 'A', () => !it.state.on); c.SW('COM', 'B', () => !!it.state.on); }, frame: (it, f) => f.lever('lever', it.state.on),
    about: 'Small breadboard-friendly slide switch. The middle pin connects to whichever side the slider points to.' },
  { id: 'dip4', name: 'DIP switch, 4 positions', cat: 'Input', blurb: 'Set bits by hand', price: 0.3, pk: 'pas', controls: [1, 2, 3, 4].map(k => ({ key: 's' + k, label: 'Switch ' + k, type: 'toggle' })),
    build: () => B.buildDIP({ names: ['1', '2', '3', '4', '4\'', '3\'', '2\'', '1\''], label: 'ON  1 2 3 4', color: '#c8302a' }), elements: (c, it) => [1, 2, 3, 4].forEach(k => c.SW(String(k), k + "'", () => !!it.state['s' + k])),
    about: 'Four tiny switches in a chip-shaped package, each joining pin n to the pin across from it. Used to set addresses and options.' },
  { id: 'limit', name: 'Limit switch (micro switch)', cat: 'Input', blurb: 'COM / NO / NC lever', price: 0.4, pk: 'pas', controls: [{ key: 'pressed', label: 'Hold lever down', type: 'press' }],
    build: () => { const r = B.buildRadial({ kind: 'box', pins: ['COM', 'NO', 'NC'], w: 20, h: 10, d: 6.4, color: '#1d1d1f', label: 'KW12', pitch: 7.6 }); const lv = B.box(22, 0.6, 4, '#c9ccd1', { m: 0.8 }); lv.position.set(1, 14.5, 0); lv.rotation.z = 0.12; r.group.add(lv); r.parts.levers = { lever: { mesh: lv, toggle: false } }; return r; },
    elements: (c, it) => { c.SW('COM', 'NO', () => !!it.state.pressed); c.SW('COM', 'NC', () => !it.state.pressed); }, frame: (it, f) => f.lever('lever', it.state.pressed),
    about: 'Clicks when something presses its lever — end-stops on 3D printers and robot arms. NO closes when pressed, NC opens.' },
  { id: 'tilt', name: 'Tilt switch SW-520D', cat: 'Input', blurb: 'Closes when upright', price: 0.2, pk: 'pas', controls: [{ key: 'tilt', label: 'Tilted over', type: 'toggle' }],
    build: () => B.buildRadial({ kind: 'box', pins: ['1', '2'], w: 6, h: 11, d: 6, color: '#3a3d44', round: 2.8 }), elements: (c, it) => c.SW('1', '2', () => !it.state.tilt),
    about: 'A metal ball inside a can: upright it connects the two legs, tilted it rolls away and opens the circuit.' },
  { id: 'reed', name: 'Reed switch', cat: 'Input', blurb: 'Closes near a magnet', price: 0.3, pk: 'pas', controls: [{ key: 'magnet', label: 'Magnet nearby', type: 'toggle' }],
    build: () => B.buildRadial({ kind: 'reed', pins: ['1', '2'], pitch: 15.24 }), elements: (c, it) => c.SW('1', '2', () => !!it.state.magnet),
    about: 'Two springy contacts in a glass tube that touch when a magnet comes close. Door and window sensors use them.' },
  M({ id: 'touch', name: 'Touch sensor TTP223', cat: 'Input', blurb: 'Capacitive pad', price: 0.4, vcc: ['VCC', 'GND', 2, 5.5, 1], controls: [{ key: 'pressed', label: 'Touch the pad', type: 'press' }],
    look: mod(24, 15, '#c8302a', '', [{ p: 'GND I/O VCC', side: 'e', style: 'male' }], [{ t: 'chip', x: 4, z: 0, w: 3, d: 3, label: '' }, pwrLed(4, -5)], { holes: false, art: (g) => { g.fillStyle = '#e0e0d0'; g.beginPath(); g.arc(8, 7.5, 5.4, 0, 7); g.fill(); g.fillStyle = '#c8302a'; g.beginPath(); g.arc(8, 7.5, 4.6, 0, 7); g.fill(); } }),
    outs: { 'I/O': (st) => (st.pressed ? 1 : 0) }, frame: (it, f) => f.lamp('pwr', it.state.pressed ? 1 : 0),
    about: 'Touch the pad (even through thin plastic) and I/O goes HIGH. No moving parts.' }),
  M({ id: 'joystick', name: 'Joystick module (KY-023)', cat: 'Input', blurb: '2 axes + click', price: 1.5, vcc: ['+5V', 'GND', 3, 5.5, 0], controls: [{ key: 'x', label: 'X axis', min: 0, max: 1, def: 0.5 }, { key: 'y', label: 'Y axis', min: 0, max: 1, def: 0.5 }, { key: 'pressed', label: 'Press stick', type: 'press' }],
    look: mod(34, 26, '#1d1f24', '', [{ p: 'GND +5V VRX VRY SW', side: 'w', style: 'male' }], [{ t: 'box', x: 4, z: 0, w: 22, h: 10, d: 22, color: '#2a2a2c', round: 3 }, { t: 'cyl', x: 4, z: 0, r: 7, h: 16, color: '#1d1d1f', name: 'stick' }]),
    el: (c, it) => { c.R('+5V', 'VRX', () => 1e4 * Math.max(0.01, 1 - (it.state.x ?? 0.5))); c.R('VRX', 'GND', () => 1e4 * Math.max(0.01, it.state.x ?? 0.5)); c.R('+5V', 'VRY', () => 1e4 * Math.max(0.01, 1 - (it.state.y ?? 0.5))); c.R('VRY', 'GND', () => 1e4 * Math.max(0.01, it.state.y ?? 0.5)); c.SW('SW', 'GND', () => !!it.state.pressed, 5); },
    frame: (it, f) => { const s = f.it.parts?.named?.stick; if (s) { s.rotation.z = -((it.state.x ?? 0.5) - 0.5) * 0.7; s.rotation.x = ((it.state.y ?? 0.5) - 0.5) * 0.7; } },
    about: 'Two potentiometers and a button under a thumb stick. VRX/VRY give 0–VCC (centre ≈ half). SW connects to GND when pressed — use INPUT_PULLUP.' }),
  M({ id: 'encoder', name: 'Rotary encoder (KY-040)', cat: 'Input', blurb: 'Endless knob with clicks', price: 1, vcc: ['+', 'GND', 3, 5.5, 0], controls: [{ key: 'turn', label: 'Turn the knob', type: 'buttons', buttons: [['ccw', '⟲ step'], ['cw', 'step ⟳']] }, { key: 'pressed', label: 'Push knob', type: 'press' }],
    look: mod(26, 19, '#1d1f24', '', [{ p: 'GND + SW DT CLK', side: 'w', style: 'male' }], [{ t: 'knob', x: 4, z: 0, s: 12, r: 3, h: 14, color: '#c9ccd1', knob: '#2a2a2c', name: 'knob' }]),
    el: (c, it) => { for (const p of ['CLK', 'DT', 'SW']) c.R('+', p, 10e3); const ph = () => ((it.state.pos ?? 0) % 4 + 4) % 4; c.SW('CLK', 'GND', () => [1, 2].includes(ph()), 5); c.SW('DT', 'GND', () => [2, 3].includes(ph()), 5); c.SW('SW', 'GND', () => !!it.state.pressed, 5); },
    onButton: (it, k) => { it.state.pos = (it.state.pos ?? 0) + (k === 'cw' ? 1 : -1); it.state.count = (it.state.count ?? 0) + (k === 'cw' ? 1 : -1); },
    frame: (it, f) => f.knob('knob', ((it.state.pos ?? 0) / 20) % 1),
    about: 'Gives out two square waves (CLK, DT) a quarter-step apart as you turn it. Which one changes first tells you the direction. Also a push button on SW.' }),
  { id: 'keypad', name: 'Membrane keypad 4 × 4', cat: 'Input', blurb: '16 keys, 8 wires', price: 1.5, pk: 'pas', controls: [{ key: 'key', label: 'Hold a key', type: 'keypad', keys: ['1', '2', '3', 'A', '4', '5', '6', 'B', '7', '8', '9', 'C', '*', '0', '#', 'D'] }],
    build: () => { const g = new THREE.Group(); const pad = B.buildModule(mod(69, 76, '#202125', '', [], [], { holes: false, t: 0.8, art: (cg) => { const K = ['1', '2', '3', 'A', '4', '5', '6', 'B', '7', '8', '9', 'C', '*', '0', '#', 'D']; K.forEach((k, i) => { const x = 4 + (i % 4) * 16.2, y = 4 + Math.floor(i / 4) * 17.5; cg.fillStyle = i % 4 === 3 ? '#c8302a' : '#f0eee8'; cg.fillRect(x, y, 13.5, 14); cg.fillStyle = i % 4 === 3 ? '#fff' : '#222'; cg.font = '700 7px system-ui'; cg.textAlign = 'center'; cg.textBaseline = 'middle'; cg.fillText(k, x + 6.75, y + 7.4); }); } }));
      g.add(pad.group); const con = B.connector(['R1', 'R2', 'R3', 'R4', 'C1', 'C2', 'C3', 'C4'], 0, 52, '#111'); g.add(con.group); const tail = B.box(20, 0.3, 14, '#1d1d1f'); tail.position.set(0, 0.3, 43); g.add(tail); return { group: g, pins: con.pins, parts: {}, top: 9 }; },
    elements: (c, it) => { const K = ['1', '2', '3', 'A', '4', '5', '6', 'B', '7', '8', '9', 'C', '*', '0', '#', 'D']; K.forEach((k, i) => c.SW('R' + (Math.floor(i / 4) + 1), 'C' + (i % 4 + 1), () => it.state.key === k, 20)); },
    about: 'Sixteen buttons wired as a grid: pressing a key connects one row wire to one column wire. Scan it with 8 pins (the Keypad library does this).' },
);

// ═════ Sensors ═════
const lvl = (st, k, d = 0.5) => st[k] ?? d;
add(
  M({ id: 'hcsr04', name: 'HC-SR04 ultrasonic sensor', cat: 'Sensors', blurb: 'Distance 2–400 cm', price: 1.5, vcc: ['VCC', 'GND', 4.5, 5.5, 15], controls: [{ key: 'cm', label: 'Distance to object', min: 2, max: 400, def: 30, unit: 'cm' }], bus: ['TRIG', 'ECHO'],
    look: mod(45, 20, '#1a52ad', 'HC-SR04', [{ p: 'VCC TRIG ECHO GND', side: 's', style: 'male' }], [{ t: 'eye', x: -13, z: -2 }, { t: 'eye', x: 13, z: -2 }, { t: 'crystal', x: 0, z: -5 }], { labelAt: [0, -2], labelSize: 2.2 }),
    log: (st, f) => `distance ${Math.round(st.cm ?? 30)} cm  (echo ${Math.round((st.cm ?? 30) * 58)} µs, TRIG on ${dataPin(f, 'TRIG')}, ECHO on ${dataPin(f, 'ECHO')})`,
    frame: (it, f, info) => { const b = f.toBoard('ECHO'); if (b && b.item.def.board?.logic === 3.3 && info.on) f.warn('echo33', `HC-SR04 ECHO outputs 5 V into ${b.pin.n} on a 3.3 V board — use a divider (1 kΩ + 2 kΩ) or level shifter.`); },
    about: 'Sends a 40 kHz chirp and times the echo: distance (cm) = echo µs / 58. Needs 5 V. On 3.3 V boards divide the ECHO signal down.' }),
  M({ id: 'vl53', name: 'VL53L0X laser distance (ToF)', cat: 'Sensors', blurb: 'I²C · up to 2 m', price: 4, vcc: ['VIN', 'GND', 2.6, 5.5, 19], controls: [{ key: 'mm', label: 'Distance', min: 30, max: 2000, def: 250, unit: 'mm' }], bus: ['SDA', 'SCL'],
    look: mod(25, 13, '#5a2ea0', 'VL53L0X', [{ p: 'VIN GND SCL SDA GPIO1 XSHUT', side: 's', style: 'male' }], [{ t: 'chip', x: 0, z: -2, w: 4.4, d: 2.4, h: 1, label: '' }], { labelAt: [7, -3], labelSize: 1.5 }),
    log: i2cLog('VL53L0X', '0x29', (st) => `range ${Math.round(st.mm ?? 250)} mm`), about: 'Times how long invisible laser light takes to bounce back. Narrow beam, works on most surfaces, I²C address 0x29.' }),
  M({ id: 'pir', name: 'PIR motion sensor HC-SR501', cat: 'Sensors', blurb: 'Detects people moving', price: 1.5, vcc: ['VCC', 'GND', 4.5, 20, 0.1], controls: [{ key: 'motion', label: 'Wave a hand', type: 'press' }],
    look: mod(32, 24, '#1f7a3e', '', [{ p: 'VCC OUT GND', side: 's', style: 'male' }], [{ t: 'pir', x: 0, z: -1, r: 11 }]),
    outs: { OUT: (st) => (st.motion || (st.hold ?? 0) > 0 ? 0.66 : 0) }, frame: (it, f) => { if (it.state.motion) it.state.hold = 2.5; else it.state.hold = Math.max(0, (it.state.hold ?? 0) - f.dt); if (f.running && it.state.motion && f.every(0.8)) f.log('motion detected → OUT HIGH (3.3 V) for 2.5 s'); },
    about: 'Senses the body heat of something moving. OUT goes HIGH (3.3 V, safe for any board) for a few seconds. Two trimmers set sensitivity and hold time.' }),
  M({ id: 'irobs', name: 'IR obstacle sensor', cat: 'Sensors', blurb: 'DO goes LOW near an object', price: 0.5, vcc: ['VCC', 'GND', 3.3, 5.5, 20], controls: [{ key: 'near', label: 'Object in front', type: 'toggle' }],
    look: mod(31, 14, '#1d1f24', '', [{ p: 'VCC GND OUT', side: 'w', style: 'male' }], [{ t: 'dome', x: 13, z: -3, r: 2.4, color: '#e8e8ff', name: 'tx' }, { t: 'dome', x: 13, z: 3, r: 2.4, color: '#1d1d1f', name: 'rx' }, { t: 'trim', x: 0, z: 0 }, pwrLed(-6, -4), { t: 'led', x: -6, z: 4, color: '#30e060', name: 'sig' }]),
    outs: { OUT: (st) => (st.near ? 0 : 1) }, frame: (it, f, i) => f.lamp('sig', i.on && it.state.near ? 1 : 0),
    about: 'An IR LED and receiver side by side. When something reflects the light back, OUT goes LOW (active-low) and the green LED lights. The trimmer sets the range (2–30 cm).' }),
  M({ id: 'tcrt', name: 'Line tracker TCRT5000', cat: 'Sensors', blurb: 'Black vs white surface', price: 0.6, vcc: ['VCC', 'GND', 3.3, 5.5, 20], controls: [{ key: 'black', label: 'Over a black line', type: 'toggle' }],
    look: mod(32, 14, '#1d1f24', '', [{ p: 'VCC GND D0 A0', side: 'w', style: 'male' }], [{ t: 'box', x: 12, z: 0, w: 6, h: 6, d: 10, color: '#1d1d1f' }, { t: 'trim', x: 0, z: 0 }, pwrLed(-6, -4), { t: 'led', x: -6, z: 4, color: '#30e060', name: 'sig' }]),
    outs: { D0: (st) => (st.black ? 1 : 0), A0: (st) => (st.black ? 0.85 : 0.15) }, frame: (it, f, i) => f.lamp('sig', i.on && !it.state.black ? 1 : 0),
    about: 'Shines IR at the floor: white reflects (D0 LOW), black absorbs (D0 HIGH). Several in a row make a line-following robot.' }),
  M({ id: 'ldrmod', name: 'Light sensor module (LDR)', cat: 'Sensors', blurb: 'AO + DO with threshold', price: 0.5, vcc: ['VCC', 'GND', 3.3, 5.5, 3], controls: [{ key: 'light', label: 'Light level', min: 0, max: 1, def: 0.6 }, { key: 'thr', label: 'Threshold trimmer', min: 0, max: 1, def: 0.5 }],
    look: mod(32, 14, '#1d1f24', '', [{ p: 'VCC GND DO AO', side: 'w', style: 'male' }], [{ t: 'cyl', x: 12, z: 0, r: 2.6, h: 2, color: '#c43c2a' }, { t: 'trim', x: 2, z: 0 }, pwrLed(-6, -4), { t: 'led', x: -6, z: 4, color: '#30e060', name: 'sig' }]),
    outs: { AO: (st) => 1 - lvl(st, 'light', 0.6), DO: (st) => (lvl(st, 'light', 0.6) < lvl(st, 'thr') ? 1 : 0) }, frame: (it, f, i) => f.lamp('sig', i.on && lvl(it.state, 'light', 0.6) >= lvl(it.state, 'thr') ? 1 : 0),
    about: 'Photoresistor + comparator. AO gives an analog voltage (higher = darker); DO switches when the light crosses the trimmer setting.' }),
  M({ id: 'sound', name: 'Sound sensor (KY-038)', cat: 'Sensors', blurb: 'Microphone + comparator', price: 0.6, vcc: ['+', 'G', 3.3, 5.5, 4], controls: [{ key: 'loud', label: 'Loudness', min: 0, max: 1, def: 0.1 }],
    look: mod(36, 15, '#1a52ad', '', [{ p: 'AO G + DO', side: 'w', style: 'male' }], [{ t: 'cyl', x: 13, z: 0, r: 5, h: 6, color: '#202020' }, { t: 'trim', x: 2, z: 0 }, pwrLed(-6, -4), { t: 'led', x: -6, z: 4, color: '#30e060', name: 'sig' }]),
    outs: { AO: (st, it) => 0.5 + 0.45 * Math.min(1, (st.loud ?? 0.1) + (it.heard ?? 0)) * Math.sin(Date.now() / 3), DO: (st, it) => ((st.loud ?? 0.1) + (it.heard ?? 0) > 0.5 ? 1 : 0) },
    frame: (it, f, i) => { it.heard = f.benchNoise(); f.lamp('sig', i.on && (it.state.loud ?? 0.1) + it.heard > 0.5 ? 1 : 0); },
    about: 'An electret microphone with an amplifier. AO wiggles with sound, DO flips HIGH when it’s louder than the trimmer setting — try it next to a buzzer.' }),
  M({ id: 'dht11', name: 'DHT11 temperature & humidity', cat: 'Sensors', blurb: '0–50 °C, ±2 °C', price: 1, vcc: ['VCC', 'GND', 3, 5.5, 1], controls: [{ key: 't', label: 'Temperature', min: 0, max: 50, def: 22, unit: '°C' }, { key: 'h', label: 'Humidity', min: 20, max: 90, def: 45, unit: '%' }], bus: ['DATA'],
    look: mod(15, 26, '#1a52ad', '', [{ p: 'DATA VCC GND', side: 's', style: 'male' }], [{ t: 'box', x: 0, z: -3, w: 12, h: 6, d: 15.5, color: '#2a7fd6', round: 0.6, label: 'DHT11', ls: 1.6 }]),
    log: (st, f) => `DHT11 on ${dataPin(f, 'DATA')}: ${Math.round(st.t ?? 22)} °C, ${Math.round(st.h ?? 45)} %RH`, about: 'A cheap one-wire temperature + humidity sensor. Reads at most once per second. Module version already has the 10 kΩ pull-up.' }),
  M({ id: 'dht22', name: 'DHT22 / AM2302', cat: 'Sensors', blurb: '−40–80 °C, ±0.5 °C', price: 4, vcc: ['VCC', 'GND', 3.3, 6, 1.5], controls: [{ key: 't', label: 'Temperature', min: -40, max: 80, def: 22.4, step: 0.1, unit: '°C' }, { key: 'h', label: 'Humidity', min: 0, max: 100, def: 48, unit: '%' }], bus: ['DATA'],
    look: mod(15, 30, '#f2efe6', '', [{ p: 'VCC DATA NC GND', side: 's', style: 'male' }], [{ t: 'box', x: 0, z: -3, w: 14, h: 7, d: 20, color: '#f5f3ee', round: 0.6, label: 'DHT22', ls: 1.8, ink: '#333' }], { ink: '#333' }),
    log: (st, f) => `DHT22 on ${dataPin(f, 'DATA')}: ${(st.t ?? 22.4).toFixed(1)} °C, ${(st.h ?? 48).toFixed(1)} %RH`, about: 'The more accurate sibling of the DHT11 (0.1° resolution, wider range). Needs a 10 kΩ pull-up on DATA if it is a bare sensor.' }),
  M({ id: 'ds18b20', name: 'DS18B20 temperature probe', cat: 'Sensors', blurb: '1-Wire, ±0.5 °C', price: 1.5, vcc: ['VDD', 'GND', 3, 5.5, 1], controls: [{ key: 't', label: 'Temperature', min: -55, max: 125, def: 21.5, step: 0.1, unit: '°C' }], bus: ['DQ'],
    build: () => B.buildRadial({ kind: 'to92', pins: ['GND', 'DQ', 'VDD'], label: 'DS18\nB20' }),
    frame: (it, f, info) => { if (info.on && !f.pullup('DQ', 'VDD')) f.warn('pull', 'DS18B20 needs a 4.7 kΩ pull-up resistor from DQ to VDD, or the bus never goes HIGH.'); },
    log: (st, f) => (f.pullup('DQ', 'VDD') ? `DS18B20 #28-0316 on ${dataPin(f, 'DQ')}: ${(st.t ?? 21.5).toFixed(2)} °C` : `DS18B20: no response (missing 4.7 kΩ pull-up)`),
    about: 'Digital thermometer on a one-wire bus: many can share one pin, each with its own 64-bit address. Remember the 4.7 kΩ pull-up resistor between DQ and VDD.' }),
  M({ id: 'bmp280', name: 'BMP280 pressure & temperature', cat: 'Sensors', blurb: 'I²C · altitude', price: 2, vcc: ['VCC', 'GND', 1.7, 3.6, 0.5], controls: [{ key: 'p', label: 'Pressure', min: 950, max: 1050, def: 1013, unit: 'hPa' }, { key: 't', label: 'Temperature', min: -10, max: 50, def: 23, unit: '°C' }], bus: ['SDA', 'SCL'],
    look: mod(15, 11.5, '#5a2ea0', '', [{ p: 'VCC GND SCL SDA CSB SDO', side: 's', style: 'male' }], [{ t: 'box', x: 0, z: -2, w: 2.5, h: 1, d: 2, color: '#c9ccd1', metal: 0.8 }]),
    log: i2cLog('BMP280', '0x76', (st) => `${(st.p ?? 1013).toFixed(1)} hPa, ${(st.t ?? 23).toFixed(1)} °C, altitude ${Math.round(44330 * (1 - Math.pow((st.p ?? 1013) / 1013.25, 0.1903)))} m`),
    about: 'Measures air pressure precisely enough to sense one floor of height change. 3.3 V only (many purple boards have no regulator!).' }),
  M({ id: 'mpu6050', name: 'MPU-6050 accelerometer + gyro', cat: 'Sensors', blurb: 'I²C · 6-axis motion', price: 2, vcc: ['VCC', 'GND', 3, 5.5, 4], controls: [{ key: 'pitch', label: 'Tilt forward/back', min: -90, max: 90, def: 0, unit: '°' }, { key: 'roll', label: 'Tilt left/right', min: -90, max: 90, def: 0, unit: '°' }], bus: ['SDA', 'SCL'],
    look: mod(21, 16, '#1a52ad', 'GY-521', [{ p: 'VCC GND SCL SDA XDA XCL AD0 INT', side: 's', style: 'male' }], [{ t: 'chip', x: 0, z: -2, w: 4, d: 4, label: 'MPU' }, pwrLed(6, -4)], { labelAt: [0, -5.5], labelSize: 1.4 }),
    log: i2cLog('MPU6050', '0x68', (st) => { const p = (st.pitch ?? 0) * Math.PI / 180, r = (st.roll ?? 0) * Math.PI / 180; return `ax ${(Math.sin(r)).toFixed(2)} g  ay ${(-Math.sin(p)).toFixed(2)} g  az ${(Math.cos(p) * Math.cos(r)).toFixed(2)} g`; }),
    frame: (it, f) => { const g = f.it.group; if (g) { g.children[0]; } },
    about: 'Accelerometer + gyroscope in one chip: tilt, shake, rotation. The heart of self-balancing robots and gesture controllers. I²C address 0x68.' }),
  M({ id: 'soil', name: 'Soil moisture sensor', cat: 'Sensors', blurb: 'Analog wetness', price: 0.8, vcc: ['VCC', 'GND', 3.3, 5.5, 5], controls: [{ key: 'wet', label: 'Soil wetness', min: 0, max: 1, def: 0.4 }],
    look: mod(20, 60, '#1a52ad', '', [{ p: 'VCC GND AO', side: 'n', style: 'male' }], [], { art: (g, w, d) => { g.fillStyle = '#d8c070'; g.fillRect(3, 14, 5, d - 16); g.fillRect(w - 8, 14, 5, d - 16); }, holes: false }),
    outs: { AO: (st) => 0.85 - 0.6 * lvl(st, 'wet', 0.4) }, about: 'Two probes in the soil: the wetter it is, the lower AO reads (≈0.85·VCC dry → 0.25·VCC in water). Power it only when reading to slow corrosion.' }),
  M({ id: 'rain', name: 'Rain / water drop sensor', cat: 'Sensors', blurb: 'AO + DO', price: 0.8, vcc: ['VCC', 'GND', 3.3, 5.5, 4], controls: [{ key: 'wet', label: 'Water on the plate', min: 0, max: 1, def: 0 }],
    look: mod(40, 54, '#1f2329', '', [{ p: 'VCC GND DO AO', side: 's', style: 'male' }], [{ t: 'trim', x: 0, z: 16 }], { art: (g, w) => { g.strokeStyle = '#d8c070'; g.lineWidth = 1; for (let y = 4; y < 38; y += 3) { g.beginPath(); g.moveTo(4, y); g.lineTo(w - 4, y); g.stroke(); } }, holes: false }),
    outs: { AO: (st) => 1 - 0.8 * lvl(st, 'wet', 0), DO: (st) => (lvl(st, 'wet', 0) > 0.3 ? 0 : 1) }, about: 'A comb of copper traces: water bridges them and AO drops. DO goes LOW when it’s wet (adjust with the trimmer).' }),
  M({ id: 'waterlvl', name: 'Water level sensor', cat: 'Sensors', blurb: 'How deep is it?', price: 0.5, vcc: ['+', '-', 3, 5.5, 20], controls: [{ key: 'depth', label: 'Water depth', min: 0, max: 40, def: 10, unit: 'mm' }],
    look: mod(20, 62, '#c8302a', '', [{ p: 'S + -', side: 'n', style: 'male' }], [pwrLed(0, -18)], { art: (g, w, d) => { g.fillStyle = '#d8c070'; for (let x = 3; x < w - 2; x += 2.6) g.fillRect(x, 24, 1.2, d - 26); }, holes: false }),
    outs: { S: (st) => 0.7 * (st.depth ?? 10) / 40 }, about: 'Exposed traces that conduct more the deeper they sit in water. S rises with the level (roughly 0–0.7·VCC).' }),
  M({ id: 'mq2', name: 'Gas sensor MQ-2', cat: 'Sensors', blurb: 'Smoke, LPG, methane', price: 2, vcc: ['VCC', 'GND', 4.8, 5.3, 150], controls: [{ key: 'ppm', label: 'Gas concentration', min: 0, max: 1, def: 0.05 }],
    look: mod(32, 22, '#1d1f24', '', [{ p: 'VCC GND DO AO', side: 'w', style: 'male' }], [{ t: 'cyl', x: 6, z: 0, r: 9, h: 12, color: '#c9ccd1', metal: 0.7 }, { t: 'trim', x: -8, z: 6 }, pwrLed(-8, -5)]),
    outs: { AO: (st) => 0.1 + 0.85 * lvl(st, 'ppm', 0.05), DO: (st) => (lvl(st, 'ppm', 0.05) > 0.4 ? 0 : 1) },
    frame: (it, f, i) => { if (i.on && f.running && f.once('heat')) f.log('heater warming up (needs ~20 s and ~150 mA)…'); },
    about: 'A heated sensing element whose resistance drops in smoke and flammable gas. The heater draws ~150 mA, so feed it real 5 V. AO rises with gas; DO goes LOW past the threshold.' }),
  M({ id: 'flame', name: 'Flame sensor', cat: 'Sensors', blurb: 'IR from fire', price: 0.6, vcc: ['VCC', 'GND', 3.3, 5.5, 3], controls: [{ key: 'flame', label: 'Flame nearby', min: 0, max: 1, def: 0 }],
    look: mod(32, 14, '#1d1f24', '', [{ p: 'VCC GND DO AO', side: 'w', style: 'male' }], [{ t: 'dome', x: 12, z: 0, r: 2.5, color: '#1d1d1f', name: 'eye' }, { t: 'trim', x: 0, z: 0 }, pwrLed(-6, -4), { t: 'led', x: -6, z: 4, color: '#30e060', name: 'sig' }]),
    outs: { AO: (st) => 1 - 0.9 * lvl(st, 'flame', 0), DO: (st) => (lvl(st, 'flame', 0) > 0.4 ? 0 : 1) }, frame: (it, f, i) => f.lamp('sig', i.on && lvl(it.state, 'flame', 0) > 0.4 ? 1 : 0),
    about: 'An IR photodiode tuned to the flicker of flames. DO goes LOW when it sees fire; AO falls the closer the flame is.' }),
  M({ id: 'hall', name: 'Hall sensor A3144 module', cat: 'Sensors', blurb: 'Senses magnets', price: 0.5, vcc: ['VCC', 'G', 4.5, 24, 4], controls: [{ key: 'magnet', label: 'Magnet nearby', type: 'toggle' }],
    look: mod(24, 15, '#1d1f24', '', [{ p: 'G VCC S', side: 'w', style: 'male', labels: true }], [{ t: 'box', x: 8, z: 0, w: 4, h: 3, d: 1.6, color: '#1d1d1f' }, { t: 'led', x: 0, z: 4, color: '#ff3020', name: 'sig' }]),
    el: (c, it, sup) => { c.R('VCC', 'S', 10e3); c.SW('S', 'G', () => !!it.state.magnet && sup() > 4, 20); }, frame: (it, f, i) => f.lamp('sig', i.on && it.state.magnet ? 1 : 0),
    about: 'A Hall-effect switch: S is pulled LOW when a magnet’s south pole comes close. Used for wheel speed, door sensors and brushless motor commutation.' }),
  M({ id: 'acs712', name: 'Current sensor ACS712 5 A', cat: 'Sensors', blurb: 'Measures real current', price: 2, vcc: ['VCC', 'GND', 4.5, 5.5, 10],
    look: mod(31, 13, '#c8302a', 'ACS712', [{ p: 'IP+ IP-', side: 'e', style: 'term', inset: 4.5 }, { p: 'VCC OUT GND', side: 'w', style: 'male' }], [{ t: 'chip', x: 0, z: 0, w: 5, d: 4, label: '712' }], { labelAt: [0, -4.5], labelSize: 1.6 }),
    pinInfo: { 'IP+': ['pas', 'Current path in (put it in series with the load).'], 'IP-': ['pas', 'Current path out.'], OUT: ['ana', 'VCC/2 + 185 mV per amp.'] },
    el: (c, it, sup) => { it.shunt = c.R('IP+', 'IP-', 0.0012); c.V('OUT', 'GND', () => { const v = sup(); return v < 4 ? null : v / 2 + 0.185 * it.shunt.i; }, 100); },
    frame: (it, f, info) => { const i = f.i(it.shunt); if (info.on && f.running && f.every(1.5)) f.log(`ACS712: ${fmtI(i)} → OUT ${(info.v / 2 + 0.185 * i).toFixed(3)} V`); if (Math.abs(i) > 5) f.warn('oc', `ACS712-05B is measuring ${fmtI(i)} — beyond its ±5 A range.`); },
    about: 'Put IP+/IP− in series with a load and OUT gives VCC/2 plus 185 mV per amp (negative current lowers it). The two sides are isolated.' }),
  M({ id: 'ina219', name: 'INA219 current/power monitor', cat: 'Sensors', blurb: 'I²C · volts, amps, watts', price: 3, vcc: ['VCC', 'GND', 3, 5.5, 1], bus: ['SDA', 'SCL'],
    look: mod(23, 20, '#5a2ea0', 'INA219', [{ p: 'VIN+ VIN-', side: 'n', style: 'term', inset: 4 }, { p: 'VCC GND SCL SDA VIN- VIN+', side: 's', style: 'male' }], [{ t: 'box', x: 7, z: 0, w: 6, h: 0.6, d: 3, color: '#1d1d1f' }], { labelAt: [-4, 0], labelSize: 1.6 }),
    el: (c, it) => { it.shunt = c.R('VIN+', 'VIN-', 0.1); },
    log: (st, f) => { const i = f.i(f.it.shunt), v = f.vd('VIN-', 'GND'); return `INA219 @ 0x40: bus ${v.toFixed(2)} V, ${fmtI(i)}, ${fmt(v * i, 'W')}`; },
    about: 'Measures the voltage and current (through a 0.1 Ω shunt) of whatever you feed through VIN+ → VIN−, and reports power over I²C.' }),
  M({ id: 'hx711', name: 'Load cell + HX711 amplifier', cat: 'Sensors', blurb: 'Kitchen-scale weighing', price: 3, vcc: ['VCC', 'GND', 2.6, 5.5, 2], controls: [{ key: 'g', label: 'Weight on the scale', min: 0, max: 5000, def: 250, unit: 'g' }], bus: ['DT', 'SCK'],
    build: () => { const r = B.buildModule(mod(34, 21, '#1f7a3e', 'HX711', [{ p: 'GND DT SCK VCC', side: 'e', style: 'male' }, { p: 'E+ E- A- A+ B- B+', side: 'w', style: 'pad' }], [{ t: 'chip', x: 0, z: 0, w: 6, d: 4, label: 'HX711' }])); const bar = B.box(80, 12.7, 12.7, '#c9ccd1', { m: 0.7, r: 0.35 }); bar.position.set(-64, 6.35, 0); r.group.add(bar); return r; },
    log: (st, f) => `HX711 on ${dataPin(f, 'DT')}/${dataPin(f, 'SCK')}: ${Math.round(st.g ?? 250)} g (raw ${Math.round(8388 + (st.g ?? 250) * 420)})`,
    about: 'A metal bar with strain gauges bends a tiny bit under load; the HX711 is a 24-bit amplifier that reads it. Calibrate once with a known weight.' }),
  M({ id: 'tcs34725', name: 'Colour sensor TCS34725', cat: 'Sensors', blurb: 'I²C · RGB + clear', price: 4, vcc: ['VIN', 'GND', 3.3, 5.5, 2], controls: [{ key: 'hue', label: 'Colour of the object (hue)', min: 0, max: 360, def: 120, unit: '°' }], bus: ['SDA', 'SCL'],
    look: mod(20, 20, '#1a52ad', '', [{ p: 'LED INT SDA SCL 3V3 GND VIN', side: 's', style: 'male' }], [{ t: 'chip', x: 0, z: -2, w: 2.5, d: 2.5, label: '' }, { t: 'smd5050', x: 0, z: -7, name: 'w' }]),
    log: i2cLog('TCS34725', '0x29', (st) => { const h = (st.hue ?? 120) / 60, x = 1 - Math.abs(h % 2 - 1), rgb = [[1, x, 0], [x, 1, 0], [0, 1, x], [0, x, 1], [x, 0, 1], [1, 0, x]][Math.floor(h) % 6].map(v => Math.round(v * 255)); return `R ${rgb[0]}  G ${rgb[1]}  B ${rgb[2]}`; }),
    frame: (it, f, i) => f.lamp('w', i.on ? 0.8 : 0), about: 'Reads the red, green, blue and clear light reflected from an object, with a white LED to light it. Sorting machines and colour pickers use it.' }),
  M({ id: 'max30102', name: 'Pulse oximeter MAX30102', cat: 'Sensors', blurb: 'I²C · heart rate, SpO₂', price: 3, vcc: ['VIN', 'GND', 1.8, 5.5, 1], controls: [{ key: 'bpm', label: 'Heart rate', min: 40, max: 180, def: 72, unit: 'bpm' }, { key: 'finger', label: 'Finger on sensor', type: 'toggle' }], bus: ['SDA', 'SCL'],
    look: mod(14, 14, '#5a2ea0', '', [{ p: 'VIN SCL SDA INT GND', side: 's', style: 'male' }], [{ t: 'box', x: 0, z: -2, w: 5.6, h: 1.5, d: 3.3, color: '#1d1d1f' }, { t: 'led', x: -1, z: -2, color: '#ff2020', name: 'r' }]),
    log: i2cLog('MAX30102', '0x57', (st) => (st.finger ? `♥ ${Math.round(st.bpm ?? 72)} bpm, SpO₂ 98 %` : 'no finger detected')), frame: (it, f, i) => f.lamp('r', i.on ? 0.6 : 0),
    about: 'Red and IR LEDs plus a light sensor: blood absorbs light differently with each heartbeat and oxygen level.' }),
  M({ id: 'ds3231', name: 'Real-time clock DS3231', cat: 'Sensors', blurb: 'I²C · keeps time', price: 2, vcc: ['VCC', 'GND', 2.3, 5.5, 0.2], bus: ['SDA', 'SCL'],
    look: mod(38, 22, '#1a52ad', 'DS3231', [{ p: '32K SQW SCL SDA VCC GND', side: 'w', style: 'male' }], [{ t: 'chip', x: -4, z: 0, w: 10, d: 7.5, label: 'DS3231' }, { t: 'cyl', x: 10, z: 0, r: 8, h: 3.2, color: '#c9ccd1', metal: 0.8 }]),
    log: i2cLog('DS3231', '0x68', () => new Date().toLocaleTimeString()), about: 'A very accurate clock chip (±2 minutes a year) with a coin-cell backup so it keeps time when the power is off.' }),
  M({ id: 'gps', name: 'GPS module NEO-6M', cat: 'Sensors', blurb: 'UART · position & time', price: 8, vcc: ['VCC', 'GND', 3, 5.5, 45], bus: ['TX', 'RX'],
    look: mod(36, 26, '#1a52ad', 'NEO-6M', [{ p: 'VCC RX TX GND', side: 's', style: 'male' }], [{ t: 'box', x: -6, z: -2, w: 16, h: 2.5, d: 12, color: '#c9ccd1', metal: 0.7, label: 'u-blox', ink: '#333' }, { t: 'cyl', x: 11, z: -3, r: 3.2, h: 2.4, color: '#e8d27a' }, { t: 'led', x: 12, z: 6, color: '#2f7bff', name: 'fix' }]),
    log: (st, f) => `$GPGGA,${new Date().toISOString().slice(11, 19).replace(/:/g, '')},4807.038,N,01131.000,E,1,08,0.9,545.4,M,,,,*47`, every: 1,
    frame: (it, f, i) => f.lamp('fix', i.on && Math.floor(f.t) % 2 === 0 ? 0.9 : 0),
    about: 'Listens to satellites and prints position, altitude and exact time as NMEA text over serial (9600 baud). Needs a view of the sky; the blue LED blinks once it has a fix.' }),
);

// ═════ Displays & light ═════
const lcdScreen = (lines, fg, bg) => (g, W, H, st) => { const cw = W / 16, ch = H / 2; g.fillStyle = bg; g.fillRect(0, 0, W, H); g.font = `600 ${ch * 0.78}px ui-monospace, Menlo, monospace`; g.textBaseline = 'middle'; g.fillStyle = fg;
  const txt = [(st.l1 ?? lines[0]).padEnd(16).slice(0, 16), (st.l2 ?? lines[1]).padEnd(16).slice(0, 16)]; txt.forEach((t, r) => [...t].forEach((c, i) => { g.fillStyle = 'rgba(0,0,0,.06)'; g.fillRect(i * cw + 1, r * ch + 2, cw - 2, ch - 4); g.fillStyle = fg; g.fillText(c, i * cw + cw * 0.18, r * ch + ch / 2); })); };
add(
  M({ id: 'ledmod', name: 'LED module', cat: 'Displays & light', blurb: 'Resistor built in', price: 0.4, vcc: null,
    look: mod(20, 15, '#1d1f24', '', [{ p: 'SIG GND', side: 's', style: 'male' }], [{ t: 'dome', x: 0, z: -2, color: '#ff3020', name: 'led' }]),
    el: (c, it) => { const m = c.in(); c.R('SIG', m, 220); it.d = c.D(m, 'GND', ledModel(1.9)); }, frame: (it, f) => f.lamp('led', ledLevel(f.i(it.d))),
    about: 'A 5 mm LED with its 220 Ω resistor already on the board — wire SIG straight to a GPIO and GND to ground. A PWM pin dims it.' }),
  M({ id: 'rgbmod', name: 'RGB LED module', cat: 'Displays & light', blurb: 'Resistors built in', price: 0.6, vcc: null,
    look: mod(20, 15, '#1d1f24', '', [{ p: 'R G B GND', side: 's', style: 'male' }], [{ t: 'dome', x: 0, z: -2, color: '#f4f4f4', name: 'led' }]),
    el: (c, it) => { it.ds = ['R', 'G', 'B'].map((p, k) => { const m = c.in(); c.R(p, m, 150); return c.D(m, 'GND', ledModel([1.9, 2.8, 2.9][k])); }); },
    frame: (it, f) => { const [r, g, b] = it.ds.map(d => ledLevel(f.i(d))); const m = Math.max(r, g, b); f.lamp('led', m, m > 0 ? `rgb(${Math.round(255 * r / m)},${Math.round(255 * g / m)},${Math.round(255 * b / m)})` : null); },
    about: 'Common-cathode RGB LED with current-limiting resistors on board. PWM each colour pin to mix any colour.' }),
  { id: 'laser', name: 'Laser module KY-008', cat: 'Displays & light', blurb: '650 nm red dot', price: 0.6,
    look: mod(18, 15, '#1d1f24', '', [{ p: 'S NC -', side: 'w', style: 'male' }], [{ t: 'cyl', x: 4, z: 0, r: 3, h: 10, color: '#c9a24a', metal: 0.8, axis: 'x', y: 3.2 }, { t: 'beam', x: 9, z: 0, y: 3.2, len: 90 }]),
    elements: (c, it) => { const m = c.in(); c.R('S', m, 80); it.d = c.D(m, '-', ledModel(2.2)); },
    frame: (it, f) => { const on = clamp(f.i(it.d) / 0.02, 0, 1); const b = f.it.parts.beam, d = f.it.parts.beamDot; if (b) b.material.opacity = on * 0.55; if (d) d.material.opacity = on; },
    about: 'A low-power (<5 mW) red laser. Drive S HIGH to switch it on. Never point it at eyes.' },
  { id: 'seg7', name: '7-segment display (1 digit)', cat: 'Displays & light', blurb: 'Common cathode', price: 0.3, pk: 'pas',
    build: () => { const r = B.buildModule(mod(12.7, 19, '#222', '', [{ p: 'G F COM A B', at: [-5.08, -7.62], style: 'down', labels: false }, { p: 'E D COM C DP', at: [-5.08, 7.62], style: 'down', labels: false }], [{ t: 'screen', x: 0, z: 0, w: 11, d: 17, res: [44, 68], bg: '#1a1a1a', h: 0.4 }], { holes: false, lift: 6 })); return r; },
    bus: [['COM', 'COM']], pinInfo: { COM: ['gnd', 'Common cathode → GND.'] },
    elements: (c, it) => { it.seg = {}; for (const s of ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'DP']) it.seg[s] = c.D(s, 'COM', ledModel(2.0)); },
    frame: (it, f) => { const sc = f.screen(); if (!sc) return; const g = sc.g, W = sc.c.width, H = sc.c.height; g.fillStyle = '#1a1a1a'; g.fillRect(0, 0, W, H); const L = (s) => ledLevel(f.i(it.seg[s]));
      const segs = { A: [0.22, 0.08, 0.56, 0.08], G: [0.22, 0.46, 0.56, 0.08], D: [0.22, 0.84, 0.56, 0.08], F: [0.14, 0.12, 0.1, 0.35], B: [0.76, 0.12, 0.1, 0.35], E: [0.14, 0.5, 0.1, 0.35], C: [0.76, 0.5, 0.1, 0.35] };
      for (const [s, [x, y, w, h]] of Object.entries(segs)) { const l = L(s); g.fillStyle = l > 0.02 ? `rgba(255,${40 + 40 * Math.min(1, l)},30,${0.35 + 0.65 * Math.min(1, l)})` : '#3a2a28'; g.fillRect(x * W, y * H, w * W, h * H); }
      const dl = L('DP'); g.fillStyle = dl > 0.02 ? '#ff4830' : '#3a2a28'; g.beginPath(); g.arc(0.9 * W, 0.9 * H, 0.05 * W, 0, 7); g.fill(); sc.t.needsUpdate = true;
      for (const s in it.seg) if (f.i(it.seg[s]) > 0.04) f.warn('oc' + s, `Segment ${s} draws ${fmtI(f.i(it.seg[s]))} — every segment needs its own resistor.`); },
    about: 'Eight LEDs (seven bars + dot) sharing a common cathode. Each segment pin needs its own resistor to a GPIO; COM goes to GND. Straddles a breadboard.' },
  { id: 'bargraph', name: 'LED bar graph (10)', cat: 'Displays & light', blurb: '10 LEDs in a row', price: 0.6, pk: 'pas',
    build: () => B.buildModule(mod(25.4, 10, '#222', '', [{ p: range(1, 10, 'A').join(' '), at: [-11.43, 3.81], style: 'down', labels: false }, { p: range(10, 1, 'K').join(' '), at: [-11.43, -3.81], style: 'down', labels: false }], [{ t: 'screen', x: 0, z: 0, w: 24, d: 8, res: [100, 30], bg: '#1a1a1a', h: 0.4 }], { holes: false, lift: 6 })),
    elements: (c, it) => { it.ds = range(1, 10).map(n => c.D('A' + n, 'K' + n, ledModel(2.0))); },
    frame: (it, f) => { const sc = f.screen(); if (!sc) return; const g = sc.g, W = sc.c.width, H = sc.c.height; g.fillStyle = '#1a1a1a'; g.fillRect(0, 0, W, H); it.ds.forEach((d, k) => { const l = ledLevel(f.i(d)); g.fillStyle = l > 0.02 ? `rgba(${k < 7 ? 40 : 255},${k < 7 ? 255 : k < 9 ? 200 : 40},40,${0.35 + 0.65 * Math.min(1, l)})` : '#2c3329'; g.fillRect(k * W / 10 + 2, 4, W / 10 - 4, H - 8); }); sc.t.needsUpdate = true; },
    about: 'Ten separate LEDs in one package (anodes on one side, cathodes on the other). Great for VU meters and battery gauges — each LED needs a resistor.' },
  M({ id: 'tm1637', name: '4-digit display TM1637', cat: 'Displays & light', blurb: '2-wire clock display', price: 1.5, vcc: ['VCC', 'GND', 3.3, 5.5, 30], bus: ['CLK', 'DIO'], controls: [{ key: 'num', label: 'Number to show', type: 'text', def: '12:34' }],
    look: mod(42, 24, '#1a52ad', '', [{ p: 'CLK DIO VCC GND', side: 'e', style: 'male' }], [{ t: 'screen', x: -3, z: 0, w: 30, d: 14, res: [150, 70], bg: '#111', h: 6, bezel: '#f2f2f2' }]),
    screen: (g, W, H, st, f, info) => { const txt = info.bus ? String(st.num ?? '12:34') : '----'; g.fillStyle = '#ff3a20'; g.font = `700 ${H * 0.86}px "DSEG7 Classic", ui-monospace, monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = '#ff3a20'; g.shadowBlur = 8; g.fillText(txt.replace(':', Math.floor(f.t * 2) % 2 ? ':' : ' '), W / 2, H / 2 + 2); },
    about: 'Four 7-segment digits with a colon and a driver chip — only two data pins (CLK, DIO). The TM1637Display library does the work.' }),
  M({ id: 'max7219', name: '8 × 8 LED matrix MAX7219', cat: 'Displays & light', blurb: 'SPI · 64 red LEDs', price: 2, vcc: ['VCC', 'GND', 4.5, 5.5, 120], bus: ['DIN', 'CS', 'CLK'],
    look: mod(32, 50, '#1a52ad', '', [{ p: 'VCC GND DIN CS CLK', side: 's', style: 'male' }], [{ t: 'screen', x: 0, z: -5, w: 32, d: 32, res: [128, 128], bg: '#141414', h: 8, bezel: '#202020' }, { t: 'chip', x: 0, z: 15, w: 12, d: 5, label: 'MAX7219' }], { holes: false }),
    screen: (g, W, H, st, f, info) => { const HEART = ['01100110', '11111111', '11111111', '11111111', '01111110', '00111100', '00011000', '00000000']; const c = W / 8; const on = info.bus; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const lit = on && (Math.floor(f.t * 2) % 2 ? HEART[y][x] === '1' : HEART[y][(x + Math.floor(f.t * 4)) % 8] === '1'); g.fillStyle = lit ? '#ff3020' : '#3a1a18'; g.shadowColor = '#ff3020'; g.shadowBlur = lit ? 10 : 0; g.beginPath(); g.arc(x * c + c / 2, y * c + c / 2, c * 0.36, 0, 7); g.fill(); } },
    about: 'Sixty-four LEDs driven by one chip over SPI (DIN, CS, CLK). Modules chain end-to-end for scrolling signs. Draws up to ~300 mA at full brightness.' }),
  M({ id: 'lcd1602', name: 'LCD 16 × 2 with I²C backpack', cat: 'Displays & light', blurb: 'Text display, 4 wires', price: 4, vcc: ['VCC', 'GND', 4.5, 5.5, 25], bus: ['SDA', 'SCL'], controls: [{ key: 'l1', label: 'Line 1', type: 'text', def: 'Hello, bench!' }, { key: 'l2', label: 'Line 2', type: 'text', def: 'I2C addr 0x27' }],
    look: mod(80, 36, '#1f7a3e', '', [{ p: 'GND VCC SDA SCL', side: 'w', style: 'male', inset: 3 }], [{ t: 'screen', x: 3, z: 0, w: 64, d: 14, res: [320, 70], bg: '#1a3a10', h: 7, bw: 71, bd: 24, bezel: '#16181b' }, { t: 'trim', x: -33, z: 12 }], {}),
    screen: (g, W, H, st, f, info) => (info.bus ? lcdScreen(['Hello, bench!', 'I2C addr 0x27'], '#0d1f6a', '#7ec4ff')(g, W, H, st) : (g.fillStyle = '#7ec4ff', g.fillRect(0, 0, W, H), g.fillStyle = 'rgba(13,31,106,.55)', [...Array(16)].forEach((_, i) => g.fillRect(i * W / 16 + 2, 4, W / 16 - 4, H / 2 - 8)))),
    log: (st) => `LCD @ 0x27: "${st.l1 ?? 'Hello, bench!'}" / "${st.l2 ?? 'I2C addr 0x27'}"`, every: 4,
    about: 'Shows two lines of 16 characters. The I²C “backpack” cuts the wiring from 16 pins to 4. If you see only blocks, turn the contrast trimmer. Address 0x27 or 0x3F.' }),
  M({ id: 'oled', name: 'OLED 0.96" SSD1306', cat: 'Displays & light', blurb: 'I²C · 128 × 64 pixels', price: 3, vcc: ['VCC', 'GND', 3, 5.5, 15], bus: ['SDA', 'SCL'], controls: [{ key: 'msg', label: 'Text', type: 'text', def: 'Hello!' }],
    look: mod(27, 27, '#1a52ad', '', [{ p: 'GND VCC SCL SDA', side: 'n', style: 'male' }], [{ t: 'screen', x: 0, z: 3, w: 22, d: 11, res: [128, 64], bg: '#000', h: 1.4, bw: 26, bd: 16 }]),
    screen: (g, W, H, st, f, info) => { g.fillStyle = '#9fe3ff'; g.font = `700 ${H * 0.2}px ui-monospace, monospace`; g.textBaseline = 'top';
      if (!info.bus) { g.fillText('no I2C bus', W * 0.05, H * 0.4); return; }
      g.fillText(String(st.msg ?? 'Hello!').slice(0, 14), W * 0.05, H * 0.05); g.font = `500 ${H * 0.13}px ui-monospace, monospace`; g.fillText(`t = ${f.t.toFixed(1)} s`, W * 0.05, H * 0.32);
      g.strokeStyle = '#9fe3ff'; g.lineWidth = 2; g.beginPath(); for (let x = 0; x < W; x += 3) { const y = H * 0.75 + Math.sin(x / 18 + f.t * 4) * H * 0.15; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); },
    about: 'A crisp self-lit screen: each of its 8192 pixels glows on its own. I²C address 0x3C. Draw text and graphics with the Adafruit SSD1306 or U8g2 library.' }),
  M({ id: 'tft', name: 'TFT 1.8" ST7735', cat: 'Displays & light', blurb: 'SPI · 128 × 160 colour', price: 5, vcc: ['VCC', 'GND', 3.3, 5.5, 50], bus: ['SCK', 'SDA', 'CS', 'A0'],
    look: mod(35, 57, '#c8302a', '', [{ p: 'LED SCK SDA A0 RESET CS GND VCC', side: 'n', style: 'male' }], [{ t: 'screen', x: 0, z: 4, w: 30, d: 38, res: [128, 160], bg: '#000', h: 2, bw: 34, bd: 46 }]),
    screen: (g, W, H, st, f, info) => { if (!info.bus) { g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); return; } const cols = ['#ff3030', '#ff9a20', '#ffe020', '#30d050', '#2f8bff', '#8a4bff']; cols.forEach((c, i) => { g.fillStyle = c; g.fillRect(0, i * H / 6 * 0.6, W, H / 6 * 0.6 + 1); }); g.fillStyle = '#111'; g.fillRect(0, H * 0.6, W, H * 0.4); g.fillStyle = '#fff'; g.font = `700 ${W * 0.11}px system-ui`; g.fillText('ST7735', W * 0.08, H * 0.72); g.font = `500 ${W * 0.08}px ui-monospace`; g.fillText(`${f.t.toFixed(1)} s`, W * 0.08, H * 0.88); },
    about: 'A small colour screen over SPI (here SDA = MOSI and A0 = data/command). Shows images, graphs and menus. Logic is 3.3 V; most modules have a 5 V regulator for VCC.' }),
  M({ id: 'ws2812', name: 'NeoPixel strip WS2812B (8)', cat: 'Displays & light', blurb: 'Addressable RGB', price: 3, vcc: ['5V', 'GND', 3.5, 5.5, 2], bus: ['DIN'],
    look: mod(80, 10, '#f2efe6', '', [{ p: '5V DIN GND', side: 'w', style: 'pad', inset: 2.4, labels: false }], range(0, 7).map(i => ({ t: 'smd5050', x: -32 + i * 10 + 4, z: 0, name: 'p' + i })), { holes: false, ink: '#333' }),
    frame: (it, f, info) => { for (let i = 0; i < 8; i++) { const h = ((i / 8 + f.t * 0.25) % 1) * 360; f.lamp('p' + i, info.on && info.bus ? 0.9 : 0, `hsl(${h},100%,55%)`); } if (info.on && info.bus) { const b = f.toBoard('DIN'); if (b && b.item.def.board?.logic === 3.3 && f.once('lvl')) f.log('note: 3.3 V data into 5 V pixels usually works for short wires; a 74AHCT125 makes it reliable.'); } },
    about: 'Eight RGB LEDs, each with its own chip, chained on one data wire (DIN). Every pixel can be any colour. Budget 60 mA per pixel at full white from a real 5 V supply.' }),
  M({ id: 'ring12', name: 'NeoPixel ring (12)', cat: 'Displays & light', blurb: 'Addressable RGB ring', price: 4, vcc: ['5V', 'GND', 3.5, 5.5, 2], bus: ['DIN'],
    build: () => { const g = new THREE.Group(); const ring = new THREE.Mesh(new THREE.RingGeometry(14, 23, 48), B.mat('#1d1d1f')); ring.rotation.x = -Math.PI / 2; ring.position.y = 1.6; g.add(ring); const base = new THREE.Mesh(new THREE.CylinderGeometry(23, 23, 1.6, 48, 1, true), B.mat('#1d1d1f')); base.position.y = 0.8; g.add(base);
      const r = B.buildModule(mod(1, 1, '#1d1d1f', '', [], range(0, 11).map(i => ({ t: 'smd5050', x: Math.cos(i / 12 * Math.PI * 2) * 18.5, z: Math.sin(i / 12 * Math.PI * 2) * 18.5, name: 'p' + i })), { holes: false })); r.group.children[0].visible = false; r.group.children[1].visible = false; g.add(r.group);
      const con = B.connector(['5V', 'DIN', 'GND'], 0, 30, '#111'); g.add(con.group); return { group: g, pins: con.pins, parts: r.parts, top: 9 }; },
    frame: (it, f, info) => { for (let i = 0; i < 12; i++) { const on = info.on && info.bus, h = (i * 30 + f.t * 120) % 360; f.lamp('p' + i, on ? (i === Math.floor(f.t * 8) % 12 ? 1.2 : 0.35) : 0, `hsl(${h},100%,55%)`); } },
    about: 'Twelve WS2812B pixels in a circle — clocks, spinners, compasses. Same single-wire DIN protocol as the strip.' }),
);

// ═════ Sound ═════
add(
  { id: 'buzzA', name: 'Active buzzer', cat: 'Sound', blurb: 'Beeps on DC', price: 0.3, pk: 'pas', build: () => B.buildRadial({ kind: 'buzzer', pins: ['+', '−'], sticker: true }),
    elements: (c, it) => { it.r = c.R('+', '−', 180); }, frame: (it, f) => { const v = f.vd('+', '−'); f.tone(v > 2.3 ? 2300 : 0); if (v < -1) f.warn('rev', 'Active buzzer is reversed: its + leg (marked) must be the higher voltage.'); },
    about: 'Has its own oscillator: give it 3–5 V and it beeps at ~2.3 kHz. Just switch it on and off. It draws ~25 mA (OK from a GPIO pin).' },
  { id: 'buzzP', name: 'Passive buzzer', cat: 'Sound', blurb: 'Plays any note', price: 0.3, pk: 'pas', build: () => B.buildRadial({ kind: 'buzzer', pins: ['+', '−'] }),
    elements: (c, it) => { it.r = c.R('+', '−', 16); }, frame: (it, f) => f.tone(f.toneAcross('+', '−')),
    about: 'A bare piezo element: it only sounds when you feed it a changing signal. Use tone(pin, frequency) — or set a pin to Tone mode here.' },
  { id: 'speaker', name: 'Speaker 8 Ω 0.5 W', cat: 'Sound', blurb: 'Music and voices', price: 1, pk: 'pas',
    build: () => { const g = new THREE.Group(); const frame = B.cyl(20, 6, '#1d1d1f', { r: 0.5, seg: 40 }); frame.position.y = 3; g.add(frame); const cone = new THREE.Mesh(new THREE.ConeGeometry(17, 4, 40, 1, true), B.mat('#2a2a2c', { r: 0.9 })); cone.rotation.x = Math.PI; cone.position.y = 5; g.add(cone); const cap = B.cyl(5, 1, '#3a3a3e'); cap.position.y = 4; g.add(cap); const con = B.connector(['+', '−'], 26, 0, '#111'); g.add(con.group); return { group: g, pins: con.pins, parts: {}, top: 9 }; },
    elements: (c, it) => { it.r = c.R('+', '−', 8); }, frame: (it, f) => { f.tone(f.toneAcross('+', '−')); const i = f.iOf(0); if (i > 0.04 && f.toBoardDirect('+')) f.warn('oc', `Speaker draws ${fmtI(i)} straight from a pin — put a 100 Ω resistor or a transistor in between.`); },
    about: 'A real speaker coil (8 Ω). Driving it straight from a pin draws too much current — use a series resistor, a transistor, or an amplifier like the PAM8403.' },
);

// ═════ Motion ═════
const servo = (id, name, color, big, price, about) => ({ id, name, cat: 'Motion', blurb: big ? 'Metal gears, 10 kg·cm' : '180°, 1.8 kg·cm', price, about,
  build: () => { const g = new THREE.Group(); const s = big ? 1.75 : 1; const body = B.box(23 * s, 22 * s, 12.5 * s, color, { round: 1 }); body.position.y = 11 * s; g.add(body); const tabs = B.box(32 * s, 2.5, 12.5 * s, color); tabs.position.y = 16 * s; g.add(tabs);
    const top = B.cyl(5.8 * s, 4, color); top.position.set(-5.5 * s, 22 * s + 2, 0); g.add(top); const horn = new THREE.Group(); const arm = B.box(20 * s, 1.6, 4.5, '#f4f2ec', { round: 0.8 }); arm.position.x = 6 * s; horn.add(arm); const hub = B.cyl(3.5, 2.5, '#f4f2ec'); horn.add(hub); horn.position.set(-5.5 * s, 22 * s + 5, 0); g.add(horn);
    const con = B.connector(['GND', 'V+', 'SIG'], 28 * s, 0, '#111', ['#7a4a20', '#d62d20', '#f07a1a']); g.add(con.group); return { group: g, pins: con.pins, parts: { horn }, top: 22 * s + 6 }; },
  pinInfo: { GND: ['gnd', 'Brown wire: ground.'], 'V+': ['pwr', 'Red wire: 4.8–6 V.'], SIG: ['dig', 'Orange wire: 50 Hz pulses (1–2 ms) set the angle. Use Servo mode on the pin.'] },
  elements: (c, it) => { it.r = c.R('V+', 'GND', () => (big ? 25 : 60)); },
  frame: (it, f) => { const v = f.vd('V+', 'GND'), tag = f.tag('SIG'); const ok = v > 4 && v < 7.5; if (v > 7.5) f.damage(`${it.name} gets ${v.toFixed(1)} V; servos want 4.8–6 V.`);
    if (ok && tag.servo != null) it.state.angle = tag.servo; else if (ok && f.running && f.wired('SIG') && f.once('pulse')) f.log('needs 50 Hz pulses on SIG — set the board pin to “Servo” mode.');
    if (v > 0.5 && v < 4 && f.running) f.warn('lowv', `${it.name} gets only ${v.toFixed(1)} V — it will twitch or not move.`);
    const a = it.state.cur = (it.state.cur ?? 90) + clamp((it.state.angle ?? 90) - (it.state.cur ?? 90), -400 * f.dt, 400 * f.dt); const h = f.it.parts.horn; if (h) h.rotation.y = (a - 90) * Math.PI / 180;
    const b = f.toBoardDirect('V+'); if (ok && b && /5V|3V3/.test(b.pin.n) && big) f.warn('pwr', `${it.name} can pull 1–2 A — powering it from the board’s 5V pin will brown-out the board. Use a separate supply and join the grounds.`); } });
add(
  servo('sg90', 'Servo SG90 (micro)', '#2b6fd6', false, 2.5, 'Turns its arm to any angle 0–180° and holds it. Brown = GND, red = 5 V, orange = signal. Small ones can run from the board’s 5V for testing; bigger loads need their own supply.'),
  servo('mg996r', 'Servo MG996R (metal gear)', '#1d1d1f', true, 6, 'A strong servo for robot arms and steering. Stall current is ~2.5 A, so feed it from a separate 5–6 V supply and connect its ground to the board’s GND.'),
  { id: 'dcmotor', name: 'DC motor (130 size)', cat: 'Motion', blurb: '3–6 V hobby motor', price: 0.8, pk: 'pas',
    build: () => { const g = new THREE.Group(); const can = B.cyl(10, 25, '#c9ccd1', { m: 0.8, r: 0.3 }); can.rotation.z = Math.PI / 2; can.position.set(0, 10, 0); g.add(can); const cap = B.cyl(9, 3, '#e8e2d0'); cap.rotation.z = Math.PI / 2; cap.position.set(-13.5, 10, 0); g.add(cap);
      const shaft = new THREE.Group(); const sh = B.cyl(1, 10, '#ddd', { m: 0.9 }); sh.rotation.z = Math.PI / 2; shaft.add(sh); const fan = B.box(1.4, 16, 3, '#e8b020'); fan.position.x = 4; shaft.add(fan); shaft.position.set(17, 10, 0); g.add(shaft);
      const con = B.connector(['+', '−'], -24, 0, '#111'); g.add(con.group); return { group: g, pins: con.pins, parts: { shaft }, top: 20 }; },
    elements: (c, it) => { it.r = c.R('+', '−', 6); },
    frame: (it, f) => { const i = f.i(it.r), v = f.vd('+', '−'); it.state.rpm = v * 2500 / 3; f.spin('shaft', 'x', v * 4); f.hum(Math.abs(v) > 0.7 ? 80 + Math.abs(v) * 40 : 0, 0.015); const b = f.toBoardDirect('+'); if (Math.abs(i) > 0.05 && b && b.item.def.board) f.warn('pin', `A motor on ${b.pin.n} draws ${fmtI(i)} — a GPIO can give 20–40 mA. Use a transistor, MOSFET or motor driver.`); },
    about: 'A small brushed motor: swap the wires to reverse it. It pulls 100–500 mA (much more when stalled), so drive it through a transistor or motor driver, never straight from a pin. Add a diode across it.' },
  { id: 'n20', name: 'N20 micro gear motor', cat: 'Motion', blurb: '6 V, slow & strong', price: 4, pk: 'pas',
    build: () => { const g = new THREE.Group(); const gb = B.box(9, 10, 12, '#d4b25a', { m: 0.8, r: 0.3 }); gb.position.set(-2, 5, 0); g.add(gb); const can = B.cyl(5, 15, '#c9ccd1', { m: 0.8 }); can.rotation.z = Math.PI / 2; can.position.set(-14, 5, 0); g.add(can); const shaft = new THREE.Group(); const sh = B.box(9, 3, 3, '#ddd', { m: 0.9 }); sh.position.x = 4; shaft.add(sh); const flag = B.box(1, 10, 2, '#e8b020'); flag.position.x = 8; shaft.add(flag); shaft.position.set(3, 5, 0); g.add(shaft); const con = B.connector(['+', '−'], -30, 0); g.add(con.group); return { group: g, pins: con.pins, parts: { shaft }, top: 12 }; },
    elements: (c, it) => { it.r = c.R('+', '−', 30); }, frame: (it, f) => { const v = f.vd('+', '−'); f.spin('shaft', 'x', v * 0.6); },
    about: 'A tiny motor with a metal gearbox: low speed, lots of torque. Good for small mechanisms and mini robots.' },
  { id: 'vibe', name: 'Vibration motor (coin)', cat: 'Motion', blurb: 'Phone buzz', price: 0.5, pk: 'pas',
    build: () => { const g = new THREE.Group(); const c = B.cyl(5, 2.7, '#c9ccd1', { m: 0.8 }); c.position.y = 1.35; g.add(c); const con = B.connector(['+', '−'], 14, 0); g.add(con.group); g.add(B.leadWire([4, 1, 0], [14, 1, -1.27], '#d3302b', 0.3)); return { group: g, pins: con.pins, parts: { body: c }, top: 9 }; },
    elements: (c, it) => { it.r = c.R('+', '−', 40); }, frame: (it, f) => { const v = f.vd('+', '−'), b = f.it.parts.body; if (b) b.position.x = v > 1.5 ? Math.sin(f.t * 120) * 0.25 : 0; f.hum(v > 1.5 ? 170 : 0, 0.012); },
    about: 'A coin-sized motor with an off-centre weight — the buzz in phones and game controllers. ~70 mA at 3 V: switch it with a transistor.' },
  { id: 'fan', name: 'Fan 5 V 40 mm', cat: 'Motion', blurb: 'Cooling fan', price: 2, pk: 'pas',
    build: () => { const g = new THREE.Group(); const fr = B.box(40, 10, 40, '#1d1d1f', { round: 2 }); fr.position.y = 5; g.add(fr); const hole = B.cyl(19, 10.2, '#2a2a2c'); hole.position.y = 5; g.add(hole); const rotor = new THREE.Group(); rotor.add(B.cyl(7, 4, '#111')); for (let i = 0; i < 7; i++) { const bl = B.box(11, 0.8, 6, '#151517'); bl.position.x = 12; const p = new THREE.Group(); p.rotation.y = i * Math.PI * 2 / 7; bl.rotation.x = 0.4; p.add(bl); rotor.add(p); } rotor.position.y = 8; g.add(rotor); const con = B.connector(['+', '−'], 30, 0); g.add(con.group); return { group: g, pins: con.pins, parts: { rotor }, top: 10 }; },
    elements: (c, it) => { it.r = c.R('+', '−', 50); }, frame: (it, f) => { const v = f.vd('+', '−'); f.spin('rotor', 'y', v > 1.5 ? v * 6 : 0); f.hum(v > 1.5 ? 120 : 0, 0.01); },
    about: 'A small brushless fan for cooling enclosures. ~100 mA at 5 V — use a transistor to switch it, and PWM for speed.' },
  { id: 'solenoid', name: 'Solenoid 12 V push-pull', cat: 'Motion', blurb: 'Electromagnetic plunger', price: 4, pk: 'pas',
    build: () => { const g = new THREE.Group(); const fr = B.box(30, 16, 13, '#c9ccd1', { m: 0.7 }); fr.position.y = 8; g.add(fr); const coil = B.cyl(5.5, 20, '#c46a2c', { m: 0.5 }); coil.rotation.z = Math.PI / 2; coil.position.y = 8; g.add(coil); const pl = B.cyl(2.5, 14, '#d9dce0', { m: 0.9 }); pl.rotation.z = Math.PI / 2; pl.position.set(18, 8, 0); g.add(pl); const con = B.connector(['+', '−'], -26, 0); g.add(con.group); return { group: g, pins: con.pins, parts: { plunger: pl }, top: 16 }; },
    elements: (c, it) => { it.r = c.R('+', '−', 24); }, frame: (it, f) => { const i = f.i(it.r), p = f.it.parts.plunger; if (p) p.position.x = Math.abs(i) > 0.3 ? 12 : 18; if (Math.abs(i) > 0.3 && !it.wasOn) f.click(); it.wasOn = Math.abs(i) > 0.3; if (!f.hasFlyback('+', '−') && Math.abs(i) > 0.2) f.warn('fly', 'Solenoid has no flyback diode — the voltage spike when it switches off can kill your transistor. Put a 1N4007 across it (stripe to +).'); },
    about: 'An electromagnet that yanks a steel plunger: locks, valves, pinball flippers. ~0.5 A at 12 V — switch it with a MOSFET and add a flyback diode.' },
  { id: 'stepper28', name: 'Stepper 28BYJ-48 (5 V)', cat: 'Motion', blurb: 'Precise slow steps', price: 2, pk: 'pas',
    build: () => { const g = new THREE.Group(); const can = B.cyl(14, 19, '#c9ccd1', { m: 0.8 }); can.position.y = 9.5; g.add(can); const cap = B.box(15, 17, 9, '#2b6fd6'); cap.position.set(0, 8.5, 15); g.add(cap); const shaft = new THREE.Group(); const sh = B.cyl(2.5, 9, '#d9a94a', { m: 0.8 }); sh.position.y = 4.5; shaft.add(sh); const fl = B.box(14, 1.5, 3, '#f4f2ec'); fl.position.set(5, 8, 0); shaft.add(fl); shaft.position.set(0, 19, -8); g.add(shaft);
      const con = B.connector(['BLU', 'PNK', 'YEL', 'ORG', 'RED'], 0, 34, '#f2efe6', ['#2156b8', '#e88aa8', '#f2d21b', '#f07a1a', '#d62d20']); g.add(con.group); return { group: g, pins: con.pins, parts: { shaft }, top: 28 }; },
    pinInfo: { RED: ['pwr', 'Common +5 V for all four coils.'], BLU: ['pas', 'Coil 1 (sink it to step).'], PNK: ['pas', 'Coil 2.'], YEL: ['pas', 'Coil 3.'], ORG: ['pas', 'Coil 4.'] },
    elements: (c, it) => { it.coils = ['BLU', 'PNK', 'YEL', 'ORG'].map(p => c.R('RED', p, 50)); },
    frame: (it, f) => { const on = it.coils.map(r => f.i(r) > 0.03); const key = on.map(Number).join(''); const seq = ['1000', '1100', '0100', '0110', '0010', '0011', '0001', '1001']; const k = seq.indexOf(key); if (k >= 0 && it.lastK != null && k !== it.lastK) { const d = ((k - it.lastK + 8) % 8) <= 4 ? 1 : -1; it.state.deg = (it.state.deg ?? 0) + d * 360 / 4096 * 8 * ((k - it.lastK + 8) % 8 <= 4 ? (k - it.lastK + 8) % 8 : 8 - (k - it.lastK + 8) % 8) / 8; } if (k >= 0) it.lastK = k;
      const tag = f.tag('BLU'); if (tag.stepRate) it.state.deg = (it.state.deg ?? 0) + tag.stepRate * f.dt * 360 / 4096;
      const s = f.it.parts.shaft; if (s) s.rotation.y = -(it.state.deg ?? 0) * Math.PI / 180; },
    about: 'A geared stepper: 4096 half-steps per turn, so it moves in tiny exact increments. Drive its four coils in sequence through a ULN2003 board.' },
  { id: 'nema17', name: 'Stepper NEMA 17', cat: 'Motion', blurb: 'Bipolar, 1.8° steps', price: 10, pk: 'pas',
    build: () => { const g = new THREE.Group(); const b = B.box(42, 40, 42, '#1d1d1f', { round: 3 }); b.position.y = 20; g.add(b); const t = B.box(42.2, 6, 42.2, '#c9ccd1', { m: 0.8 }); t.position.y = 37; g.add(t); const shaft = new THREE.Group(); const sh = B.cyl(2.5, 22, '#ddd', { m: 0.9 }); sh.position.y = 11; shaft.add(sh); const fl = B.box(4, 3, 18, '#e8b020'); fl.position.set(0, 19, 6); shaft.add(fl); shaft.position.y = 40; g.add(shaft);
      const con = B.connector(['A+', 'A-', 'B+', 'B-'], 0, 34, '#f2efe6', ['#1c1c1e', '#2e9e4f', '#d3302b', '#1f6fd6']); g.add(con.group); return { group: g, pins: con.pins, parts: { shaft }, top: 62 }; },
    elements: (c, it) => { c.R('A+', 'A-', 2.4); c.R('B+', 'B-', 2.4); },
    frame: (it, f) => { const tag = f.tag('A+'); const rate = tag.stepRate ?? 0; it.state.deg = (it.state.deg ?? 0) + rate * f.dt * 1.8; const s = f.it.parts.shaft; if (s) s.rotation.y = -(it.state.deg ?? 0) * Math.PI / 180; f.hum(Math.abs(rate) > 0 ? Math.min(900, Math.abs(rate) * 2) : 0, 0.012);
      if (f.running && f.toBoardDirect('A+') && f.once('drv')) f.warn('drv', 'A NEMA 17 needs a stepper driver (A4988, DRV8825) — a board pin cannot drive a 1–2 A coil.'); },
    about: 'The motor in 3D printers: 200 steps per turn, strong holding torque. Two coils (A, B) driven by a bipolar driver such as the A4988.' },
);

// ═════ Drivers ═════
add(
  { id: 'l298n', name: 'L298N motor driver', cat: 'Drivers', blurb: '2 DC motors, up to 2 A', price: 3,
    look: mod(43, 43, '#c8302a', 'L298N', [{ p: 'OUT1 OUT2', side: 'w', style: 'term', inset: 4 }, { p: 'OUT3 OUT4', side: 'e', style: 'term', inset: 4 }, { p: '12V GND 5V', side: 's', style: 'term', inset: 4, shift: -8 }, { p: 'ENA IN1 IN2 IN3 IN4 ENB', side: 's', style: 'male', inset: 1.6, shift: 11, at: [5, 14] }],
      [{ t: 'heatsink', x: 0, z: -8, w: 23, d: 15, h: 16 }, { t: 'chip', x: 0, z: 5, w: 15, d: 6, h: 3, label: 'L298N' }, { t: 'cap', x: -12, z: 7, r: 3, h: 8 }, { t: 'cap', x: 12, z: 7, r: 3, h: 8 }, pwrLed(-14, -14)], { labelAt: [0, 16], labelSize: 2 }),
    pinInfo: { '12V': ['pwr', 'Motor supply 5–35 V (≥7 V if you also want the 5V output).'], '5V': ['pwr', 'With the 5 V jumper on: a 5 V output from the on-board regulator.'], ENA: ['ctl', 'Enable A (jumpered HIGH; remove the jumper and PWM it for speed).'], ENB: ['ctl', 'Enable B.'] },
    elements: (c, it) => { const g = 'GND', vs = () => c.vp('12V') - c.vp(g); const en = (p) => (c.isWired(p) ? c.vp(p) - c.vp(g) > 2.3 : true);
      for (const [o, i, e] of [['OUT1', 'IN1', 'ENA'], ['OUT2', 'IN2', 'ENA'], ['OUT3', 'IN3', 'ENB'], ['OUT4', 'IN4', 'ENB']]) c.V(o, g, () => { if (vs() < 4.5 || !en(e)) return null; return c.vp(i) - c.vp(g) > 2.3 ? Math.max(0, vs() - 2) : 0.3; }, 1.2);
      c.V('5V', g, () => (vs() > 7 ? 5 : null), 0.5); c.R('12V', g, 2e3); },
    frame: (it, f) => { const v = f.vd('12V', 'GND'); f.lamp('pwr', v > 4.5 ? 0.9 : 0); if (v > 4.5 && f.running && !f.sharesGround('GND')) f.warn('gnd', 'L298N GND is not joined to your board’s GND — the IN signals have no reference. Connect GND to GND.'); },
    about: 'Two H-bridges on a heatsink: IN1/IN2 set motor A’s direction, IN3/IN4 motor B’s; ENA/ENB control speed (PWM). It loses ~2 V, so a 6 V supply gives motors ~4 V.' },
  { id: 'tb6612', name: 'TB6612FNG motor driver', cat: 'Drivers', blurb: '2 motors, efficient', price: 4,
    look: mod(20, 20, '#c8302a', 'TB6612', [{ p: 'PWMA AIN2 AIN1 STBY BIN1 BIN2 PWMB GND', side: 'w', style: 'down', inset: 1.27 }, { p: 'VM VCC GND AO1 AO2 BO2 BO1 GND', side: 'e', style: 'down', inset: 1.27 }], [{ t: 'chip', x: 0, z: 0, w: 6, d: 7, label: '6612' }], { holes: false, labelAt: [0, 6], labelSize: 1.5 }),
    bus: [['GND', 'GND']],
    elements: (c) => { const g = 'GND', H = (p) => c.vp(p) - c.vp(g) > 1.5, vm = () => c.vp('VM') - c.vp(g), ok = () => vm() > 2.5 && c.vp('VCC') - c.vp(g) > 2.5 && H('STBY');
      for (const [o, i1, i2, pw, hi] of [['AO1', 'AIN1', 'AIN2', 'PWMA', true], ['AO2', 'AIN1', 'AIN2', 'PWMA', false], ['BO1', 'BIN1', 'BIN2', 'PWMB', true], ['BO2', 'BIN1', 'BIN2', 'PWMB', false]]) c.V(o, g, () => { if (!ok()) return null; const a = H(i1), b = H(i2); if (!H(pw)) return 0; if (a === b) return a ? 0 : null; return (hi ? a : b) ? vm() - 0.2 : 0; }, 0.5); c.R('VCC', g, 20e3); },
    about: 'A modern MOSFET dual H-bridge: barely any voltage loss, 1.2 A per channel, works with 3.3 V logic. STBY must be HIGH.' },
  { id: 'a4988', name: 'A4988 stepper driver', cat: 'Drivers', blurb: 'STEP + DIR, up to 2 A', price: 2,
    look: mod(15.2, 20.3, '#1f7a3e', 'A4988', [{ p: 'EN MS1 MS2 MS3 RST SLP STEP DIR', side: 'w', style: 'down', inset: 1.27 }, { p: 'VMOT GND 2B 2A 1A 1B VDD GND', side: 'e', style: 'down', inset: 1.27 }], [{ t: 'chip', x: 0, z: 0, w: 5, d: 5, label: '4988' }, { t: 'heatsink', x: 0, z: 0, w: 8, d: 8, h: 6, n: 5, color: '#a0a4aa' }], { holes: false, labelAt: [0, 7], labelSize: 1.4 }),
    bus: [['GND', 'GND']],
    elements: (c, it) => { c.R('VDD', 'GND', 20e3); c.R('VMOT', 'GND', 50e3); },
    frame: (it, f) => { const vm = f.vd('VMOT', 'GND'), vd = f.vd('VDD', 'GND'); const awake = (!f.wired('SLP') || f.vd('SLP', 'GND') > 2) && (!f.wired('RST') || f.vd('RST', 'GND') > 2 || f.sameNet('RST', 'SLP')); const ok = vm > 8 && vd > 3 && awake && !(f.wired('EN') && f.vd('EN', 'GND') > 2);
      if (vm > 0.5 && vm < 8) f.warn('vm', 'A4988 needs 8–35 V on VMOT.'); if (vm > 4 && vd > 3 && f.wired('SLP') === false && f.wired('RST') === false && f.once('slp')) f.warn('slp', 'Tip: join RST and SLP together so the A4988 is awake.');
      const rate = ok ? f.freqOf('STEP') : 0, dir = f.vd('DIR', 'GND') > 2 ? 1 : -1; for (const p of ['1A', '1B', '2A', '2B']) f.setTagOn(p, { stepRate: rate * dir });
      if (ok && rate && f.every(2)) f.log(`stepping at ${rate.toFixed(1)} steps/s, DIR ${dir > 0 ? 'HIGH' : 'LOW'}`); },
    about: 'Each pulse on STEP moves a bipolar stepper one step; DIR sets the direction. Join RST and SLP, set the current limit with the trimmer, and feed VMOT 8–35 V with a 100 µF cap.' },
  M({ id: 'uln2003b', name: 'ULN2003 stepper driver board', cat: 'Drivers', blurb: 'For the 28BYJ-48', price: 1.5, vcc: ['+', '-', 4.5, 12, 0], controls: [{ key: 'demo', label: 'Run stepper sequence on IN1–IN4 (like Stepper.step())', type: 'toggle' }, { key: 'rpm', label: 'Speed', min: 1, max: 15, def: 10, unit: 'rpm' }],
    look: mod(35, 32, '#1f7a3e', 'ULN2003', [{ p: 'IN1 IN2 IN3 IN4', side: 'w', style: 'male' }, { p: '+ -', side: 's', style: 'male', shift: 10 }, { p: 'BLU PNK YEL ORG RED', side: 'n', style: 'female', inset: 3 }], [{ t: 'chip', x: 0, z: 2, w: 20, d: 6.4, h: 3.4, label: 'ULN2003APG' }, { t: 'led', x: 10, z: 10, color: '#ff3020', name: 'a' }, { t: 'led', x: 13, z: 10, color: '#ff3020', name: 'b' }, { t: 'led', x: 10, z: 13, color: '#ff3020', name: 'c' }, { t: 'led', x: 13, z: 13, color: '#ff3020', name: 'd' }], { labelSize: 2, labelAt: [-6, 10] }),
    el: (c, it, sup) => { c.SW('RED', '+', () => true, 0.05); ['BLU', 'PNK', 'YEL', 'ORG'].forEach((o, k) => { c.R('IN' + (k + 1), '-', 5e3); c.SW(o, '-', () => (it.state.demo ? it.seqOn?.[k] : c.vp('IN' + (k + 1)) - c.vp('-') > 1.6), 2); }); },
    frame: (it, f, info) => { if (it.state.demo && info.on) { const sps = (it.state.rpm ?? 10) * 4096 / 60; it.phase = ((it.phase ?? 0) + sps * f.dt) % 8; } const seq = ['1000', '1100', '0100', '0110', '0010', '0011', '0001', '1001'][Math.floor(it.phase ?? 0)]; it.seqOn = [...seq].map(c => c === '1');
      ['a', 'b', 'c', 'd'].forEach((l, k) => f.lamp(l, info.on && (it.state.demo ? it.seqOn[k] : f.vd('IN' + (k + 1), '-') > 1.6) ? 0.9 : 0));
      if (it.state.demo && info.on) f.setTagOn('BLU', { stepRate: (it.state.rpm ?? 10) * 4096 / 60 }); },
    about: 'Carries a ULN2003 chip, four LEDs and the 5-pin socket the 28BYJ-48 plugs into. IN1–IN4 come from four GPIO pins; + and − from a 5 V supply.' }),
  M({ id: 'relay', name: 'Relay module 1-channel 5 V', cat: 'Drivers', blurb: 'Switch big loads safely', price: 1.5, vcc: ['VCC', 'GND', 4.5, 5.5, 0], opts: [{ key: 'trig', label: 'Trigger', type: 'select', options: [['high', 'HIGH level'], ['low', 'LOW level']], def: 'high' }],
    look: mod(26, 34, '#1a52ad', '', [{ p: 'VCC GND IN', side: 's', style: 'male' }, { p: 'NO COM NC', side: 'n', style: 'term', inset: 4, color: '#2f7fd0' }], [{ t: 'box', x: 0, z: 0, w: 19, h: 15.5, d: 15.5, color: '#2a6fd0', label: 'SRD-05VDC', ls: 1.6 }, pwrLed(-9, 11), { t: 'led', x: 9, z: 11, color: '#30e060', name: 'sig' }], { holes: false }),
    pinInfo: { COM: ['pas', 'Common contact.'], NO: ['pas', 'Normally open: joined to COM while the relay is on.'], NC: ['pas', 'Normally closed: joined to COM while the relay is off.'], IN: ['ctl', 'Control input from a GPIO pin.'] },
    el: (c, it, sup) => { const on = () => { const v = sup(); if (v < 3.5) return false; const lv = c.vp('IN') - c.vp('GND') > 2; return (it.opts.trig === 'low') ? (c.isWired('IN') && !lv) : lv; }; it.on = on; c.R('IN', it.opts.trig === 'low' ? 'VCC' : 'GND', 10e3); c.SW('COM', 'NO', on, 0.05); c.SW('COM', 'NC', () => !on(), 0.05); it.coil = c.R('VCC', 'GND', () => (on() ? 70 : 1e6)); },
    frame: (it, f, info) => { const on = info.on && f.i(it.coil) > 0.03; f.lamp('sig', on ? 1 : 0); if (on !== !!it.was) { f.click(); it.was = on; if (f.running) f.log(on ? 'click — COM ↔ NO closed' : 'clack — COM ↔ NC closed'); } },
    about: 'An electromagnet flips a heavy switch (up to 10 A) that is electrically separate from your circuit. The module includes the transistor and flyback diode, so IN can come straight from a GPIO. Mains wiring is dangerous — use low voltage while learning.' }),
  M({ id: 'mosmod', name: 'MOSFET module IRF520', cat: 'Drivers', blurb: 'PWM a 24 V load', price: 1, vcc: null,
    look: mod(33, 25, '#c8302a', 'IRF520', [{ p: 'SIG VCC GND', side: 'w', style: 'male' }, { p: 'V+ V-', side: 'e', style: 'term', inset: 4, shift: -6 }, { p: 'OUT+ OUT-', side: 's', style: 'term', inset: 4, shift: 6 }], [{ t: 'box', x: 0, z: -4, w: 10, h: 9, d: 4.4, color: '#1d1d1f', label: 'IRF520' }, { t: 'led', x: -6, z: 6, color: '#ff3020', name: 'sig' }]),
    bus: [['V+', 'OUT+'], ['V-', 'GND']], pinInfo: { SIG: ['ctl', 'Gate input (PWM). Note: the IRF520 needs ~10 V to turn fully on — at 3.3/5 V it stays half-on and gets hot.'] },
    el: (c, it) => { it.m = c.M('OUT-', 'SIG', 'V-', 1, { vth: 3.7, k: 1.2 }); c.R('SIG', 'GND', 10e3); },
    frame: (it, f) => { const vgs = f.vd('SIG', 'GND'); f.lamp('sig', vgs > 2 ? 0.9 : 0); const i = f.iq(it.m), vds = f.vd('OUT-', 'V-'); if (i * vds > 1) f.warn('hot', `IRF520 is only half-on (Vgs ${vgs.toFixed(1)} V) and burns ${(i * vds).toFixed(1)} W. A logic-level MOSFET (IRLZ44N) fixes this.`); },
    about: 'A ready-made low-side switch for LED strips, pumps and motors up to 24 V. SIG comes from a PWM pin; the load goes between OUT+ and OUT−.' }),
  { id: 'lvlshift', name: 'Logic level converter (4-ch)', cat: 'Drivers', blurb: '5 V ↔ 3.3 V, both ways', price: 1,
    look: mod(15.2, 13, '#c8302a', '', [{ p: 'HV1 HV2 HV GND HV3 HV4', side: 'e', style: 'down', inset: 1.27 }, { p: 'LV1 LV2 LV GND LV3 LV4', side: 'w', style: 'down', inset: 1.27 }], [1, 2, 3, 4].map((k) => ({ t: 'chip', x: 0, z: -5 + (k - 1) * 3.3, w: 2.8, d: 1.4, h: 0.9, label: '' })), { holes: false }),
    bus: [['GND', 'GND']], pinInfo: { HV: ['pwr', 'High-voltage reference (e.g. 5 V).'], LV: ['pwr', 'Low-voltage reference (e.g. 3.3 V).'] },
    elements: (c) => { for (let k = 1; k <= 4; k++) { c.R('LV', 'LV' + k, 10e3); c.R('HV', 'HV' + k, 10e3); c.M('HV' + k, 'LV', 'LV' + k, 1, { vth: 1.3, k: 2 }); } },
    about: 'Lets 5 V and 3.3 V devices talk safely. Four channels, each a BSS138 MOSFET with pull-ups on both sides (the real circuit is simulated here), so it works in both directions — fine for I²C.' },
  M({ id: 'pca9685', name: 'PCA9685 16-ch servo driver', cat: 'Drivers', blurb: 'I²C · 16 PWM outputs', price: 4, vcc: ['VCC', 'GND', 2.3, 5.5, 10], bus: ['SDA', 'SCL'], controls: [0, 1, 2, 3].map(k => ({ key: 'a' + k, label: `Servo angle, channel ${k}`, min: 0, max: 180, def: 90, unit: '°' })),
    look: mod(62, 25, '#5a2ea0', 'PCA9685', [{ p: 'GND OE SCL SDA VCC V+', side: 'w', style: 'male' }, { p: 'PWM0 PWM1 PWM2 PWM3', at: [-8, -8], style: 'male', pitch: 5.08 }, { p: 'V+ V+ V+ V+', at: [-8, -3], style: 'male', pitch: 5.08, labels: false }, { p: 'GND GND GND GND', at: [-8, 2], style: 'male', pitch: 5.08, labels: false }, { p: 'V+ GND', side: 'n', style: 'term', inset: 4, shift: 20 }], [{ t: 'chip', x: 18, z: 4, w: 8, d: 8, label: 'PCA9685' }, pwrLed(25, -6)], { labelAt: [14, 9], labelSize: 2 }),
    frame: (it, f, info) => { if (info.on && info.bus) for (let k = 0; k < 4; k++) f.setTagOn('PWM' + k, { servo: it.state['a' + k] ?? 90 }); if (info.on && info.bus && f.vd('V+', 'GND') < 4 && f.once('vplus')) f.warn('vplus', 'PCA9685: servos get their power from V+ (screw terminal) — connect a 5–6 V supply there.'); },
    log: i2cLog('PCA9685', '0x40', (st) => `50 Hz · ch0 ${Math.round(st.a0 ?? 90)}°  ch1 ${Math.round(st.a1 ?? 90)}°  ch2 ${Math.round(st.a2 ?? 90)}°  ch3 ${Math.round(st.a3 ?? 90)}°`), every: 3,
    about: 'Generates 16 independent PWM signals over I²C — drive 16 servos from two pins. Servo power comes in on the V+ terminal, separate from logic VCC. (4 of the 16 channels are shown.)' }),
  M({ id: 'ads1115', name: 'ADS1115 16-bit ADC', cat: 'Drivers', blurb: 'I²C · 4 analog inputs', price: 3, vcc: ['VDD', 'GND', 2, 5.5, 0.2], bus: ['SDA', 'SCL'],
    look: mod(28, 18, '#5a2ea0', 'ADS1115', [{ p: 'VDD GND SCL SDA ADDR ALRT A0 A1 A2 A3', side: 's', style: 'male' }], [{ t: 'chip', x: 0, z: -2, w: 3, d: 3, label: '' }], { labelAt: [0, -5], labelSize: 1.8 }),
    el: (c) => ['A0', 'A1', 'A2', 'A3'].forEach(p => c.R(p, 'GND', 10e6)),
    log: (st, f) => `ADS1115 @ 0x48: A0 ${f.vd('A0', 'GND').toFixed(4)} V  A1 ${f.vd('A1', 'GND').toFixed(4)} V  A2 ${f.vd('A2', 'GND').toFixed(4)} V  A3 ${f.vd('A3', 'GND').toFixed(4)} V`, every: 2,
    about: 'Adds four precise analog inputs (16-bit, programmable gain) over I²C — essential for a Raspberry Pi, which has no ADC. Here it really reads the voltages on A0–A3.' }),
  M({ id: 'mux4067', name: 'CD74HC4067 16-ch multiplexer', cat: 'Drivers', blurb: '1 analog pin → 16', price: 2, vcc: ['VCC', 'GND', 2, 6, 0.1],
    look: mod(40, 18, '#c8302a', '74HC4067', [{ p: 'SIG S3 S2 S1 S0 EN VCC GND', side: 's', style: 'male' }, { p: 'C0 C1 C2 C3 C4 C5 C6 C7', side: 'n', style: 'male' }], [{ t: 'chip', x: 0, z: 0, w: 15, d: 6, label: '74HC4067' }], { holes: false }),
    el: (c) => { const sel = () => { const g = c.vp('GND'), v = c.vp('VCC') - g, H = (p) => c.vp(p) - g > v / 2; return (H('S0') ? 1 : 0) + (H('S1') ? 2 : 0) + (H('S2') ? 4 : 0) + (H('S3') ? 8 : 0); }; for (let k = 0; k < 8; k++) c.SW('SIG', 'C' + k, () => sel() === k && !(c.vp('EN') - c.vp('GND') > 2), 70); },
    about: 'An electronic rotary switch: the 4-bit address on S0–S3 connects SIG to one of 16 channels (8 shown). Read 16 sensors with one analog pin. EN is active-low.' }),
);

// ═════ Communication ═════
const uartLog = (name, extra) => (st, f) => `${name}: TXD → ${dataPin(f, 'TXD') !== '—' ? dataPin(f, 'TXD') : dataPin(f, 'TX')}, RXD ← ${dataPin(f, 'RXD') !== '—' ? dataPin(f, 'RXD') : dataPin(f, 'RX')} · ${extra}`;
add(
  M({ id: 'hc05', name: 'Bluetooth HC-05', cat: 'Communication', blurb: 'Wireless serial to a phone', price: 4, vcc: ['VCC', 'GND', 3.6, 6, 30], bus: ['TXD', 'RXD'],
    look: mod(37, 16, '#1a52ad', 'HC-05', [{ p: 'STATE RXD TXD GND VCC EN', side: 'w', style: 'male' }], [{ t: 'box', x: 6, z: 0, w: 27, h: 2, d: 13, color: '#2a6fd0', label: 'BT 2.0', ls: 2 }, { t: 'led', x: -9, z: 5, color: '#ff3020', name: 'st' }]),
    log: uartLog('HC-05', 'paired with “Phone” at 9600 baud'), every: 4, frame: (it, f, i) => { f.lamp('st', i.on ? (Math.floor(f.t * (i.bus ? 1 : 4)) % 2 ? 1 : 0) : 0); const b = f.toBoard('RXD'); if (i.on && b && b.item.def.board?.logic === 5 && f.once('rxd')) f.warn('rxd', 'HC-05 RXD is 3.3 V logic: put a 1 kΩ / 2 kΩ divider between the Arduino TX and RXD.'); },
    about: 'A Bluetooth serial port: whatever your board prints to it appears on a phone app. Module TXD → board RX, RXD ← board TX (through a divider on 5 V boards).' }),
  M({ id: 'esp01', name: 'Wi-Fi ESP-01 (ESP8266)', cat: 'Communication', blurb: 'AT-command Wi-Fi', price: 2, vcc: ['3V3', 'GND', 3, 3.6, 80], bus: ['TX', 'RX'],
    look: mod(24.7, 14.3, '#1d1f24', 'ESP-01', [{ p: 'GND IO2 IO0 RX', at: [-9, 2.5], style: 'male' }, { p: 'TX EN RST 3V3', at: [-9, 5.04], style: 'male' }], [{ t: 'chip', x: 0, z: -3, w: 5, d: 5, label: '8266' }], { labelAt: [6, -4], labelSize: 1.8, art: (g) => { g.strokeStyle = '#d8c070'; g.lineWidth = 0.5; g.beginPath(); g.moveTo(16, 2); for (let i = 0; i < 6; i++) { g.lineTo(16 + (i % 2 ? 0 : 7), 2 + i * 1.2); } g.stroke(); } }),
    frame: (it, f, i) => { if (i.on && f.wired('EN') && f.vd('EN', 'GND') < 2 && f.once('en')) f.warn('en', 'ESP-01: EN (CH_PD) must be pulled HIGH to 3.3 V or the chip stays off.'); },
    log: uartLog('ESP-01', 'AT → OK · WIFI GOT IP 192.168.1.42'), every: 4,
    about: 'A complete Wi-Fi chip on a tiny board, controlled with AT commands over serial. 3.3 V only and power-hungry (up to 300 mA bursts) — the board’s 3V3 pin may not keep up.' }),
  M({ id: 'nrf24', name: 'Radio nRF24L01+', cat: 'Communication', blurb: '2.4 GHz · SPI', price: 1.5, vcc: ['VCC', 'GND', 1.9, 3.6, 12], bus: ['CE', 'CSN', 'SCK', 'MOSI', 'MISO'],
    look: mod(29, 15, '#1f7a3e', '', [{ p: 'GND VCC CE CSN SCK MOSI MISO IRQ', side: 'w', style: 'male', labels: false }], [{ t: 'chip', x: -3, z: 0, w: 4, d: 4, label: '24L01' }, { t: 'crystal', x: 3, z: 3 }], { art: (g) => { g.strokeStyle = '#d8c070'; g.lineWidth = 0.6; g.beginPath(); g.moveTo(20, 2); for (let i = 0; i < 8; i++) g.lineTo(i % 2 ? 26 : 20, 2 + i * 1.5); g.stroke(); } }),
    log: (st, f) => (f.countOf('nrf24') > 1 ? 'nRF24: link up on channel 76, 250 kbps — packet received' : 'nRF24: radio OK, channel 76 (add a second one to talk)'), every: 3,
    about: 'Cheap 2.4 GHz radio to link two boards (up to ~100 m). 3.3 V only — 5 V on VCC kills it — but its data pins tolerate 5 V. A 10 µF cap across VCC/GND stops flaky behaviour.' }),
  M({ id: 'lora', name: 'LoRa SX1278 (Ra-02)', cat: 'Communication', blurb: 'Long range, 433 MHz', price: 6, vcc: ['3.3V', 'GND', 1.8, 3.7, 12], bus: ['NSS', 'SCK', 'MOSI', 'MISO'],
    look: mod(28, 22, '#1d1f24', 'LoRa', [{ p: 'GND 3.3V RST DIO0 NSS MOSI MISO SCK', side: 'w', style: 'male', labels: false }], [{ t: 'box', x: 3, z: 0, w: 17, h: 2.5, d: 16, color: '#c9ccd1', metal: 0.7, label: 'Ra-02', ink: '#333' }]),
    log: () => 'LoRa: 433 MHz SF7 — RSSI −87 dBm, packet "hello"', every: 4, about: 'A low-power radio that reaches kilometres at low data rates. Weather stations, farm sensors, trackers. 3.3 V only.' }),
  M({ id: 'rc522', name: 'RFID reader RC522', cat: 'Communication', blurb: '13.56 MHz cards & tags', price: 2, vcc: ['3.3V', 'GND', 2.5, 3.6, 13], bus: ['SDA', 'SCK', 'MOSI', 'MISO'], controls: [{ key: 'tap', label: 'Tap a card', type: 'press' }],
    look: mod(40, 60, '#1a52ad', 'RFID-RC522', [{ p: 'SDA SCK MOSI MISO IRQ GND RST 3.3V', side: 's', style: 'male' }], [{ t: 'chip', x: 8, z: 16, w: 5, d: 5, label: 'RC522' }], { art: (g, w) => { g.strokeStyle = '#d8c070'; g.lineWidth = 0.8; for (let k = 0; k < 4; k++) g.strokeRect(4 + k * 1.6, 4 + k * 1.6, w - 8 - k * 3.2, 34 - k * 3.2); }, labelAt: [0, 4], labelSize: 2.4 }),
    frame: (it, f, i) => { if (i.on && i.bus && f.running && it.state.tap && !it.tapped) { f.log('card detected — UID: 4A 9F 12 C3  (MIFARE 1K)'); } it.tapped = !!it.state.tap; },
    about: 'Reads contactless cards and key fobs (like transit passes) over SPI. 3.3 V supply. The SDA pin here is SPI chip-select.' }),
  M({ id: 'irrx', name: 'IR receiver VS1838B', cat: 'Communication', blurb: 'Reads TV remotes', price: 0.4, vcc: ['VCC', 'GND', 2.7, 5.5, 1], bus: ['OUT'], controls: [{ key: 'btn', label: 'Press a remote button', type: 'buttons', buttons: [['power', 'Power'], ['up', 'Vol +'], ['down', 'Vol −'], ['ok', 'OK']] }],
    build: () => B.buildRadial({ kind: 'box', pins: ['OUT', 'GND', 'VCC'], w: 6, h: 7, d: 5, color: '#1d1d1f', round: 1.5 }),
    outs: { OUT: (st, it) => ((it.pulse ?? 0) > 0 && Math.floor((it.pulse ?? 0) * 40) % 2 ? 0 : 1) },
    onButton: (it, k, f) => { it.pulse = 0.25; it.code = { power: '0x00FF45BA', up: '0x00FF46B9', down: '0x00FF15EA', ok: '0x00FF1CE3' }[k]; it.pendingLog = true; },
    frame: (it, f, i) => { it.pulse = Math.max(0, (it.pulse ?? 0) - f.dt); if (it.pendingLog && i.on && i.bus && f.running) { f.log(`IR NEC code ${it.code} received`); } it.pendingLog = false; },
    about: 'Demodulates 38 kHz infrared from remotes: OUT idles HIGH and pulses LOW with the code. Use the IRremote library.' }),
  M({ id: 'rf433', name: '433 MHz transmitter + receiver', cat: 'Communication', blurb: 'Simple one-way radio', price: 1, vcc: ['VCC', 'GND', 3, 12, 8],
    look: mod(40, 14, '#1f7a3e', '', [{ p: 'DATA VCC GND', at: [-16, 4], style: 'male' }, { p: 'VCC DATA_OUT GND', at: [8, 4], style: 'male' }], [{ t: 'box', x: -12, z: -2, w: 13, h: 1.6, d: 8, color: '#1a52ad', label: 'TX' }, { t: 'box', x: 12, z: -2, w: 18, h: 1.6, d: 8, color: '#1a52ad', label: 'RX' }], { holes: false }),
    outs: { DATA_OUT: (st, it, c) => (c.vp('DATA') - c.vp('GND') > 1.5 ? 1 : 0) },
    about: 'A transmitter and receiver pair: whatever level you put on DATA appears on DATA_OUT, wirelessly (simulated here on one board). Doorbells and weather stations use these.' }),
  M({ id: 'sdcard', name: 'microSD card module', cat: 'Communication', blurb: 'SPI · save data', price: 1, vcc: ['VCC', 'GND', 4.5, 5.5, 30], bus: ['CS', 'SCK', 'MOSI', 'MISO'],
    look: mod(42, 24, '#1a52ad', '', [{ p: 'GND VCC MISO MOSI SCK CS', side: 'w', style: 'male' }], [{ t: 'box', x: 8, z: 0, w: 15, h: 2, d: 14, color: '#c9ccd1', metal: 0.7 }, { t: 'box', x: 10, z: 0, w: 11, h: 0.8, d: 11, color: '#1d1d1f', y: 2, label: '8GB', ls: 2 }]),
    log: () => 'SD: FAT32 card 8 GB — appended a line to log.csv', every: 4, about: 'Store sensor logs, images or sounds on a microSD card over SPI. The module has a 3.3 V regulator and level shifter, so use VCC = 5 V.' }),
  M({ id: 'max485', name: 'RS-485 transceiver MAX485', cat: 'Communication', blurb: 'Long wired serial', price: 1, vcc: ['VCC', 'GND', 4.5, 5.5, 1],
    look: mod(44, 14, '#1a52ad', 'MAX485', [{ p: 'RO RE DE DI', side: 'w', style: 'male' }, { p: 'VCC B A GND', side: 'e', style: 'male' }], [{ t: 'chip', x: 0, z: 0, w: 6, d: 5, label: 'MAX485' }, { t: 'term', x: 0, z: 0 }]),
    about: 'Turns a UART into a differential pair (A/B) that runs reliably over 1000 m of twisted cable. Industrial sensors (Modbus) and DMX lighting use it. DE/RE pick transmit or receive.' }),
  M({ id: 'mcp2515', name: 'CAN bus MCP2515', cat: 'Communication', blurb: 'SPI · car/robot networks', price: 3, vcc: ['VCC', 'GND', 4.5, 5.5, 5], bus: ['CS', 'SCK', 'SI', 'SO'],
    look: mod(40, 28, '#1a52ad', 'MCP2515', [{ p: 'INT SCK SI SO CS GND VCC', side: 'w', style: 'male' }, { p: 'CANH CANL', side: 'e', style: 'term', inset: 4 }], [{ t: 'chip', x: -2, z: -4, w: 7, d: 8, label: '2515' }, { t: 'chip', x: 8, z: 6, w: 5, d: 4, label: 'TJA' }, { t: 'crystal', x: -4, z: 7 }]),
    log: () => 'CAN 500 kbps: frame 0x123 [8] 11 22 33 44', every: 3, about: 'Adds a CAN bus interface — the robust two-wire network inside cars, e-bikes and robots. Needs 120 Ω termination at each end of the bus.' }),
  { id: 'cp2102', name: 'USB-to-serial CP2102', cat: 'Communication', blurb: 'Talk to the computer', price: 2,
    look: mod(26, 16, '#1d1f24', 'CP2102', [{ p: 'DTR RXD TXD 5V GND 3V3', side: 'e', style: 'male' }], [{ t: 'usb', kind: 'a', x: -9, z: 0, rot: Math.PI / 2 }, { t: 'chip', x: 2, z: 0, w: 5, d: 5, label: '2102' }, pwrLed(6, -5)]),
    bus: [], elements: (c) => { c.V('5V', 'GND', 5, 0.3); c.V('3V3', 'GND', 3.3, 1); c.V('TXD', 'GND', 3.3, 200); }, frame: (it, f) => f.lamp('pwr', 0.8),
    about: 'A USB serial adapter: programs boards without USB (ESP-01, Pro Mini) and powers small circuits from its 5V/3V3 pins. Cross the wires: TXD → RX, RXD ← TX.' },
  M({ id: 'sim800', name: 'GSM SIM800L', cat: 'Communication', blurb: 'SMS and calls', price: 6, vcc: ['VCC', 'GND', 3.4, 4.4, 30], bus: ['TXD', 'RXD'],
    look: mod(25, 23, '#1d1f24', 'SIM800L', [{ p: 'NET VCC RST RXD TXD GND', side: 'w', style: 'male' }], [{ t: 'box', x: 3, z: 0, w: 16, h: 2.5, d: 16, color: '#c9ccd1', metal: 0.7 }, { t: 'led', x: 10, z: -9, color: '#ff3020', name: 'net' }]),
    frame: (it, f, i) => { f.lamp('net', i.on && Math.floor(f.t * 1.2) % 3 === 0 ? 1 : 0); if (f.running && i.v > 4.5 && i.v < 5.6) f.damage('SIM800L needs 3.4–4.4 V (a Li-ion cell is perfect). 5 V destroys it.'); },
    log: uartLog('SIM800L', 'AT+CSQ → +CSQ: 18,0 · ready for SMS'), every: 5, about: 'A cellular modem for SMS, calls and 2G data. Needs 3.4–4.4 V and can pull 2 A bursts — power it from a Li-ion cell, not the board. (2G networks are shutting down in many countries.)' }),
);

// ═════ Instruments ═════
const DMM_MODES = [['V', 'DC volts'], ['A', 'DC amps'], ['R', 'Resistance'], ['C', 'Continuity']];
add(
  { id: 'dmm', name: 'Digital multimeter', cat: 'Instruments', blurb: 'Volts, amps, ohms, beep', price: 20, controls: [{ key: 'mode', label: 'Dial', type: 'select', options: DMM_MODES, def: 'V' }],
    build: () => { const r = B.buildInstrument({ w: 76, h: 22, d: 150, color: '#e8b020', screen: { x: 0, z: -45, w: 56, d: 30, res: [280, 150], bg: '#b9c7a8' }, knobs: [{ x: 0, z: 5, r: 18, color: '#2a2a2c' }],
      jacks: [{ n: 'A', x: -24, z: 55, color: '#d3302b' }, { n: 'COM', x: 0, z: 55, color: '#1c1c1e' }, { n: 'VΩ', x: 24, z: 55, color: '#d3302b' }],
      face: (g, w, d) => { g.fillStyle = '#26282c'; g.fillRect(6, 20, w - 12, d - 26); g.fillStyle = '#ddd'; g.font = '600 4px system-ui'; g.textAlign = 'center'; g.fillText('V⎓', w / 2 - 22, d / 2 + 2); g.fillText('A⎓', w / 2 + 22, d / 2 + 2); g.fillText('Ω', w / 2, d / 2 - 22); g.fillText('•))) ', w / 2, d / 2 + 27); g.fillText('10A', 14, d - 22); g.fillText('COM', w / 2, d - 22); g.fillText('VΩ', w - 14, d - 22); } }); return r; },
    pinInfo: { COM: ['gnd', 'Common (black lead).'], 'VΩ': ['ana', 'Red lead for volts, ohms and continuity.'], A: ['ana', 'Red lead for current (the meter goes IN SERIES with the circuit).'] },
    elements: (c, it) => { const m = () => it.state.mode ?? 'V'; c.R('VΩ', 'COM', () => (m() === 'V' ? 10e6 : 1e9)); it.shunt = c.R('A', 'COM', () => (m() === 'A' ? 0.05 : 1e9)); it.isrc = c.I('COM', 'VΩ', () => (m() === 'R' || m() === 'C' ? 1e-3 : 0)); },
    frame: (it, f) => { const m = it.state.mode ?? 'V'; let txt = '', unit = ''; const v = f.vd('VΩ', 'COM');
      if (!f.running) { txt = 'OFF'; } else if (m === 'V') { txt = (Math.abs(v) < 0.0005 ? 0 : v).toFixed(Math.abs(v) >= 100 ? 1 : Math.abs(v) >= 10 ? 2 : 3); unit = 'V DC'; }
      else if (m === 'A') { const i = f.i(it.shunt); txt = Math.abs(i) < 1 ? (i * 1000).toFixed(1) : i.toFixed(3); unit = Math.abs(i) < 1 ? 'mA' : 'A'; if (Math.abs(i) > 10) f.warn('fuse', 'Multimeter: over 10 A — its fuse would blow.'); if (Math.abs(v) > 0.5 && f.wired('VΩ')) {} }
      else { const r = v / 1e-3; txt = r > 2e7 || r < 0 ? 'OL' : r >= 1e6 ? (r / 1e6).toFixed(2) : r >= 1e3 ? (r / 1e3).toFixed(2) : r.toFixed(1); unit = r > 2e7 || r < 0 ? '' : r >= 1e6 ? 'MΩ' : r >= 1e3 ? 'kΩ' : 'Ω'; if (m === 'C') f.tone(r >= 0 && r < 30 ? 2700 : 0); if (f.circuitPowered('VΩ', 'COM')) f.warn('rpow', 'Measuring resistance on a powered circuit gives wrong readings — switch the power off first.'); }
      if (m === 'A' && f.running && Math.abs(f.vd('A', 'COM')) < 0.01 && f.sameNetAsPower('A', 'COM')) f.warn('amode', 'In amps mode the meter is a short circuit — it must go in series, never across a supply.');
      const sc = f.screen(); if (sc) { const g = sc.g, W = sc.c.width, H = sc.c.height; g.fillStyle = '#b9c7a8'; g.fillRect(0, 0, W, H); g.fillStyle = '#1d2418'; g.font = `600 ${H * 0.55}px "DSEG7 Classic", ui-monospace, monospace`; g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillText(txt, W * 0.8, H * 0.52); g.font = `700 ${H * 0.16}px system-ui`; g.textAlign = 'left'; g.fillText(unit, W * 0.82, H * 0.62); g.fillText(DMM_MODES.find(d => d[0] === m)[1].toUpperCase(), W * 0.05, H * 0.14); sc.t.needsUpdate = true; } },
    about: 'The essential tool. Volts: red lead on VΩ, black on COM, touch them across a part. Amps: move the red lead to A and break the circuit so current flows THROUGH the meter. Ohms: only on unpowered parts.' },
  { id: 'scope', name: 'Oscilloscope (2-channel)', cat: 'Instruments', blurb: 'See signals over time', price: 350, controls: [{ key: 'tdiv', label: 'Time / division', type: 'select', options: [[0.001, '1 ms'], [0.005, '5 ms'], [0.02, '20 ms'], [0.1, '100 ms'], [0.5, '500 ms'], [1, '1 s']], def: 0.1 }, { key: 'vdiv', label: 'Volts / division', type: 'select', options: [[0.5, '0.5 V'], [1, '1 V'], [2, '2 V'], [5, '5 V']], def: 2 }],
    build: () => B.buildInstrument({ w: 150, h: 60, d: 80, color: '#e7e4dc', screen: { x: -18, z: -2, w: 92, d: 60, res: [400, 260], bg: '#050608' }, knobs: [{ x: 50, z: -25, r: 7 }, { x: 50, z: -5, r: 7 }, { x: 50, z: 15, r: 5 }],
      jacks: [{ n: 'CH1', x: 38, z: 32, color: '#e8c020' }, { n: 'CH2', x: 52, z: 32, color: '#2fb8e8' }, { n: 'GND', x: 66, z: 32, color: '#1c1c1e' }] }),
    pinInfo: { CH1: ['ana', 'Channel 1 probe tip (yellow trace).'], CH2: ['ana', 'Channel 2 probe tip (blue trace).'], GND: ['gnd', 'Probe ground clip — connect to the circuit’s ground.'] },
    elements: (c, it) => { c.R('CH1', 'GND', 1e6); c.R('CH2', 'GND', 1e6); it.buf = []; c.step((S) => { it.buf.push([S.t, c.vp('CH1') - c.vp('GND'), c.vp('CH2') - c.vp('GND')]); if (it.buf.length > 6000) it.buf.splice(0, it.buf.length - 6000); }); },
    frame: (it, f) => { const sc = f.screen(); if (!sc) return; const g = sc.g, W = sc.c.width, H = sc.c.height, td = +(it.state.tdiv ?? 0.1), vd = +(it.state.vdiv ?? 2); g.fillStyle = '#050608'; g.fillRect(0, 0, W, H);
      g.strokeStyle = 'rgba(120,140,160,.25)'; g.lineWidth = 1; for (let i = 0; i <= 10; i++) { g.beginPath(); g.moveTo(i * W / 10, 0); g.lineTo(i * W / 10, H); g.stroke(); } for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(0, i * H / 8); g.lineTo(W, i * H / 8); g.stroke(); }
      const buf = it.buf || [], tEnd = f.t, span = td * 10; for (const [ch, col] of [[1, '#ffd21a'], [2, '#36c6ff']]) { if (!f.wired('CH' + ch)) continue; g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); let first = true; for (const s of buf) { if (s[0] < tEnd - span) continue; const x = (s[0] - (tEnd - span)) / span * W, y = H * 0.75 - s[ch] / vd * (H / 8); if (first) { g.moveTo(x, y); first = false; } else g.lineTo(x, y); } g.stroke(); }
      g.strokeStyle = 'rgba(160,180,200,.55)'; g.setLineDash([6, 6]); g.beginPath(); g.moveTo(0, H * 0.75); g.lineTo(W, H * 0.75); g.stroke(); g.setLineDash([]); g.fillStyle = '#9fb0c0'; g.font = '600 13px ui-monospace, monospace'; g.fillText('0 V', W - 34, H * 0.75 - 6); g.fillText(`CH1 ${vd} V/div   CH2 ${vd} V/div   ${td >= 1 ? td + ' s' : td * 1000 + ' ms'}/div`, 8, 16); if (f.wired('CH1')) { g.fillStyle = '#ffd21a'; g.fillText(`CH1 avg ${f.vd('CH1', 'GND').toFixed(2)} V   f ≈ ${f.freqOf('CH1').toFixed(1)} Hz`, 8, H - 10); } if (!f.running) { g.fillStyle = '#9fb0c0'; g.fillText('Press Run to start acquiring', W / 2 - 110, H / 2); } sc.t.needsUpdate = true; },
    about: 'Draws voltage against time so you can see blinking, PWM, 555 timing, charging capacitors and AC. Clip GND to the circuit ground and touch the probe to the signal. Change time/div and volts/div in Try it.' },
  { id: 'psu', name: 'Bench power supply 0–30 V', cat: 'Instruments', blurb: 'Adjustable, current limit', price: 60, controls: [{ key: 'v', label: 'Voltage', min: 0, max: 30, step: 0.1, def: 5, unit: 'V' }, { key: 'ilim', label: 'Current limit', min: 0.01, max: 3, step: 0.01, def: 0.5, unit: 'A' }],
    build: () => B.buildInstrument({ w: 110, h: 70, d: 90, color: '#2d3036', screen: { x: -10, z: -18, w: 76, d: 30, res: [300, 118], bg: '#08090b' }, knobs: [{ x: -30, z: 18, r: 9 }, { x: 0, z: 18, r: 9 }],
      jacks: [{ n: '+', x: 26, z: 18, color: '#d3302b' }, { n: '−', x: 42, z: 18, color: '#1c1c1e' }] }),
    elements: (c, it) => { it.cc = false; it.src = c.V('+', '−', () => (it.cc ? null : it.state.v ?? 5), 0.01); it.isrc = c.I('−', '+', () => (it.cc ? it.state.ilim ?? 0.5 : 0)); c.R('+', '−', () => (it.cc ? Math.max(0.01, (it.state.v ?? 5) / (it.state.ilim ?? 0.5)) * 50 : 1e9));
      c.step(() => { const vout = c.vp('+') - c.vp('−'), lim = it.state.ilim ?? 0.5, set = it.state.v ?? 5; if (!it.cc && it.src.i > lim) it.cc = true; else if (it.cc && vout >= set) it.cc = false; }); },
    frame: (it, f) => { const v = f.vd('+', '−'), i = it.cc ? (it.state.ilim ?? 0.5) : Math.max(0, f.i(it.src)); const sc = f.screen(); if (sc) { const g = sc.g, W = sc.c.width, H = sc.c.height; g.fillStyle = '#08090b'; g.fillRect(0, 0, W, H); g.font = `600 ${H * 0.36}px "DSEG7 Classic", ui-monospace, monospace`; g.textBaseline = 'middle'; g.textAlign = 'right'; g.fillStyle = '#ff4b3a'; g.fillText(f.running ? v.toFixed(2) : (it.state.v ?? 5).toFixed(2), W * 0.44, H * 0.5); g.fillStyle = '#39d353'; g.fillText(f.running ? i.toFixed(3) : (it.state.ilim ?? 0.5).toFixed(3), W * 0.93, H * 0.5); g.font = `700 ${H * 0.14}px system-ui`; g.textAlign = 'left'; g.fillStyle = '#ff4b3a'; g.fillText('V', W * 0.455, H * 0.62); g.fillStyle = '#39d353'; g.fillText('A', W * 0.945, H * 0.62); g.fillStyle = it.cc && f.running ? '#ffb020' : '#333'; g.fillText(it.cc && f.running ? 'CC' : 'CV', W * 0.03, H * 0.16); sc.t.needsUpdate = true; } if (it.cc && f.running && f.once('cc')) f.log(`current limit reached (${fmtI(it.state.ilim ?? 0.5)}) — switched to constant-current mode. Check for a short or a hungry load.`); },
    about: 'The lab’s adjustable supply. Set the voltage, and set a current limit so a wiring mistake only makes the CC light come on instead of burning parts. Always start with a low limit.' },
  { id: 'fgen', name: 'Function generator', cat: 'Instruments', blurb: 'Square, sine, triangle', price: 120, controls: [{ key: 'wave', label: 'Waveform', type: 'select', options: [['square', 'Square'], ['sine', 'Sine'], ['tri', 'Triangle']], def: 'square' }, { key: 'hz', label: 'Frequency', min: 0.2, max: 200, step: 0.1, def: 2, unit: 'Hz' }, { key: 'amp', label: 'Amplitude (peak)', min: 0, max: 10, step: 0.1, def: 2.5, unit: 'V' }, { key: 'off', label: 'DC offset', min: -5, max: 5, step: 0.1, def: 2.5, unit: 'V' }],
    build: () => B.buildInstrument({ w: 120, h: 55, d: 70, color: '#e7e4dc', screen: { x: -22, z: -12, w: 60, d: 26, res: [260, 112], bg: '#0a1a24' }, knobs: [{ x: 32, z: -14, r: 9 }],
      jacks: [{ n: 'OUT', x: 30, z: 20, color: '#d3302b' }, { n: 'GND', x: 46, z: 20, color: '#1c1c1e' }] }),
    elements: (c, it) => { c.dynamic(); c.V('OUT', 'GND', (S) => { const t = S.t * (it.state.hz ?? 2), ph = t % 1, A = it.state.amp ?? 2.5, o = it.state.off ?? 2.5, w = it.state.wave ?? 'square'; return o + A * (w === 'square' ? (ph < 0.5 ? 1 : -1) : w === 'sine' ? Math.sin(2 * Math.PI * ph) : 1 - 4 * Math.abs(ph - 0.5)); }, 50); },
    frame: (it, f) => { const sc = f.screen(); if (sc) { const g = sc.g, W = sc.c.width, H = sc.c.height; g.fillStyle = '#0a1a24'; g.fillRect(0, 0, W, H); g.fillStyle = '#7fe0ff'; g.font = `600 ${H * 0.28}px ui-monospace, monospace`; g.fillText(`${(it.state.hz ?? 2).toFixed(1)} Hz`, 10, H * 0.38); g.font = `500 ${H * 0.16}px ui-monospace, monospace`; g.fillText(`${(it.state.wave ?? 'square').toUpperCase()}  ${(it.state.amp ?? 2.5).toFixed(1)} Vpk  off ${(it.state.off ?? 2.5).toFixed(1)} V`, 10, H * 0.78); sc.t.needsUpdate = true; } f.setTagOn('OUT', { freq: it.state.hz ?? 2 }); },
    about: 'Makes test signals — square, sine and triangle — with adjustable frequency, amplitude and offset. 50 Ω output. (Kept below 200 Hz here so the simulation can follow it in real time.)' },
  M({ id: 'logicprobe', name: 'Logic probe', cat: 'Instruments', blurb: 'HIGH / LOW / PULSE lights', price: 15, vcc: ['VCC', 'GND', 3, 15, 5],
    build: () => { const g = new THREE.Group(); const body = B.cyl(7, 120, '#d3302b', { r: 0.4 }); body.rotation.z = Math.PI / 2; body.position.y = 7; g.add(body); const tip = B.cyl(0.6, 18, '#c9ccd1', { m: 0.9 }); tip.rotation.z = Math.PI / 2; tip.position.set(68, 7, 0); g.add(tip);
      const r = B.buildModule(mod(1, 1, '#000', '', [], [{ t: 'led', x: 20, z: -3, color: '#ff3020', name: 'hi', size: 2 }, { t: 'led', x: 26, z: -3, color: '#30e060', name: 'lo', size: 2 }, { t: 'led', x: 32, z: -3, color: '#ffb020', name: 'pulse', size: 2 }], { holes: false, lift: 13.5 })); r.group.children[0].visible = false; r.group.children[1].visible = false; g.add(r.group);
      const con = B.connector(['VCC', 'GND', 'TIP'], -72, 0, '#111', ['#d3302b', '#1c1c1e', '#e8c020']); g.add(con.group); return { group: g, pins: con.pins, parts: r.parts, top: 14 }; },
    el: (c) => c.R('TIP', 'GND', 1e6),
    frame: (it, f, i) => { const v = f.vd('TIP', 'GND'), vc = i.v, fr = f.freqOf('TIP'); f.lamp('hi', i.on && v > 0.7 * vc ? 1 : 0); f.lamp('lo', i.on && f.wired('TIP') && v < 0.3 * vc ? 1 : 0); f.lamp('pulse', i.on && fr > 0.3 ? (Math.floor(f.t * 6) % 2 ? 1 : 0) : 0); },
    about: 'A pen-shaped tester: clip it to the circuit’s power and touch the tip to a pin. Red = HIGH, green = LOW, yellow blinks when the signal is switching. Faster than a meter for digital logic.' }),
);

export const PART_BY_ID = Object.fromEntries(PARTS.map(p => [p.id, p]));
export { fmt, LEDC, clamp };
