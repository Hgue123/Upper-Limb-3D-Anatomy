/* Movement library. Poses use joint keys (degrees); "mcp*" etc. apply to digits 2–5.
   Roles: P = prime mover (agonist), S = synergist, F = fixator / stabiliser, A = antagonist (lengthening). */
(function () {
  const fist = { 'mcp*': 85, 'pip*': 100, 'dip*': 65, tCmcF: 30, tCmcA: 12, tOpp: 18, tMcp: 45, tIp: 35 };
  const open = { 'mcp*': -5, 'pip*': 0, 'dip*': 0, tCmcF: -12, tCmcA: 12, tMcp: 0, tIp: 0, abd2: 6, abd4: 5, abd5: 8 };
  const elbow90 = { elFlex: 90, pron: 80 };
  const mv = [];
  const add = (m) => mv.push(m);

  /* ---------------- HAND & FINGERS ---------------- */
  add({ id: 'fist', cat: 'Hand & fingers', name: 'Make a fist (power grip)', view: 'hand',
    desc: 'Long finger flexors curl the fingers while the wrist extensors hold the wrist slightly extended. Without that wrist extension the flexors would be "actively insufficient" — try making a tight fist with your wrist fully flexed: you can\'t.',
    phases: [{ label: 'Close the hand', to: Object.assign({ wrFlex: -20 }, fist),
      muscles: { fds: 'P', fdp: 'P', fpl: 'S', fpb: 'S', addp: 'S', op: 'S', dorsalInt: 'S', palmarInt: 'S', fdmb: 'S', ecrb: 'F', ecrl: 'F', ecu: 'F', ed: 'A', ei: 'A', edm: 'A' } }] });
  add({ id: 'open', cat: 'Hand & fingers', name: 'Open the hand (extend fingers)', view: 'hand',
    start: Object.assign({}, fist, { 'mcp*': 60, 'pip*': 80, 'dip*': 50 }),
    desc: 'Extensor digitorum extends the knuckles (MCP); the lumbricals and interossei, pulling on the extensor expansion, are what fully straighten the PIP and DIP joints.',
    phases: [{ label: 'Extend the fingers', to: open,
      muscles: { ed: 'P', ei: 'P', edm: 'P', lumb: 'S', dorsalInt: 'S', palmarInt: 'S', epl: 'P', epb: 'S', apl: 'S', fds: 'A', fdp: 'A', fpl: 'A' } }] });
  add({ id: 'spread', cat: 'Hand & fingers', name: 'Spread the fingers (abduction)', view: 'hand',
    desc: 'Dorsal interossei ABduct (DAB) the index, middle and ring fingers away from the axis of the middle finger; abductor digiti minimi takes the little finger. The thumb is abducted by APL and APB.',
    phases: [{ label: 'Spread', to: { 'mcp*': 0, 'pip*': 4, 'dip*': 2, abd2: 20, abd3: 0, abd4: 16, abd5: 28, tCmcF: -18, tCmcA: 20, tMcp: 0, tIp: 0 },
      muscles: { dorsalInt: 'P', adm: 'P', apl: 'S', apb: 'S', ed: 'S', palmarInt: 'A', addp: 'A' } }] });
  add({ id: 'adduct', cat: 'Hand & fingers', name: 'Squeeze fingers together (adduction)', view: 'hand',
    start: { 'mcp*': 0, 'pip*': 4, 'dip*': 2, abd2: 20, abd4: 16, abd5: 28, tCmcF: -18, tCmcA: 20 },
    desc: 'Palmar interossei ADduct (PAD) the index, ring and little fingers toward the middle finger. Adductor pollicis brings the thumb in.',
    phases: [{ label: 'Adduct', to: { 'mcp*': 2, 'pip*': 4, 'dip*': 2, abd2: -4, abd4: -4, abd5: -5, tCmcF: 5, tCmcA: 0 },
      muscles: { palmarInt: 'P', addp: 'S', dorsalInt: 'A', adm: 'A' } }] });
  add({ id: 'point', cat: 'Hand & fingers', name: 'Point with the index finger', view: 'hand',
    desc: 'Extensor indicis (plus the index slip of extensor digitorum) gives the index finger its independent extension while the long flexors keep the other fingers curled.',
    phases: [{ label: 'Point', to: Object.assign({}, fist, { mcp2: -2, pip2: 0, dip2: 0, abd2: 4, tCmcF: 32, tMcp: 40, tIp: 25 }),
      muscles: { ei: 'P', ed: 'S', fds: 'P', fdp: 'P', lumb: 'S', fpl: 'S', ecrb: 'F' } }] });
  add({ id: 'tablet', cat: 'Hand & fingers', name: 'Table-top (lumbrical) position', view: 'hand',
    desc: 'Bending only at the knuckles with straight fingers is the signature action of the lumbricals and interossei: they flex the MCP joints and extend the IP joints at the same time.',
    phases: [{ label: 'Flex MCP, extend IP', to: { 'mcp*': 80, 'pip*': 0, 'dip*': 0, tCmcF: 10, tCmcA: 25, tMcp: 5, tIp: 0 },
      muscles: { lumb: 'P', dorsalInt: 'P', palmarInt: 'P', ed: 'S', fds: 'A', fdp: 'A' } }] });

  /* ---------------- THUMB ---------------- */
  add({ id: 'opposition', cat: 'Thumb', name: 'Thumb opposition (thumb to little finger)', view: 'hand',
    desc: 'Opponens pollicis flexes and medially rotates the 1st metacarpal so the pad of the thumb faces the fingertips. APB and FPB assist; on the other side opponens digiti minimi cups the palm.',
    phases: [{ label: 'Oppose', to: { tCmcF: 42, tCmcA: 42, tOpp: 50, tMcp: 22, tIp: 12, mcp5: 45, pip5: 35, dip5: 15, mcp4: 25, pip4: 25, 'dip*': 8, abd5: -5 },
      muscles: { op: 'P', apb: 'P', fpb: 'P', odm: 'S', fdmb: 'S', fdp: 'S', fpl: 'S', addp: 'S', epl: 'A' } }] });
  add({ id: 'pinch', cat: 'Thumb', name: 'Tip pinch / "OK" sign', view: 'hand',
    desc: 'FPL bends the tip of the thumb and FDP bends the tip of the index; the thenar muscles position the thumb and the 1st dorsal interosseous braces the index. Anterior-interosseous-nerve palsy makes a flat "pinch" instead of a circle because FPL and index FDP are lost.',
    phases: [{ label: 'Pinch', to: { mcp2: 48, pip2: 62, dip2: 45, mcp3: 5, 'pip*': 5, tCmcF: 26, tCmcA: 38, tOpp: 40, tMcp: 15, tIp: 30 },
      muscles: { fdp: 'P', fpl: 'P', op: 'P', fds: 'S', apb: 'S', fpb: 'S', dorsalInt: 'S', addp: 'S', ed: 'F', ecrb: 'F' } }] });
  add({ id: 'key', cat: 'Thumb', name: 'Key pinch (lateral pinch)', view: 'hand',
    desc: 'The pad of the thumb presses on the side of the index finger, as when turning a key. Adductor pollicis and the 1st dorsal interosseous are the power; Froment\'s sign appears when the ulnar nerve that supplies them is damaged.',
    phases: [{ label: 'Pinch against the index', to: { 'mcp*': 55, 'pip*': 75, 'dip*': 35, tCmcF: 28, tCmcA: -2, tOpp: 10, tMcp: 20, tIp: 15 },
      muscles: { addp: 'P', dorsalInt: 'P', fpl: 'S', fpb: 'S', fds: 'S', fdp: 'S', ecrb: 'F', apb: 'A' } }] });
  add({ id: 'thumbsup', cat: 'Thumb', name: 'Thumbs up', view: 'hand',
    desc: 'The three "outcropping" thumb muscles — EPL, EPB and APL — extend and abduct the thumb while the long flexors hold the fingers in a fist. EPL and EPB tendons outline the anatomical snuffbox.',
    phases: [{ label: 'Thumb up', to: Object.assign({}, fist, { tCmcF: -12, tCmcA: 22, tOpp: 0, tMcp: -5, tIp: -10 }),
      muscles: { epl: 'P', epb: 'P', apl: 'P', fds: 'S', fdp: 'S', ecrb: 'F', fpl: 'A' } }] });
  add({ id: 'thumbflex', cat: 'Thumb', name: 'Bend the thumb tip', view: 'hand',
    desc: 'Flexor pollicis longus is the only muscle that flexes the interphalangeal joint of the thumb.',
    phases: [{ label: 'Flex thumb IP', to: { tIp: 70, tMcp: 30, tCmcF: 10 }, muscles: { fpl: 'P', fpb: 'S', epl: 'A' } }] });

  /* ---------------- WRIST ---------------- */
  add({ id: 'wflex', cat: 'Wrist', name: 'Wrist flexion', view: 'forearm',
    desc: 'FCR and FCU flex the wrist; because one pulls radially and the other ulnarly, together they produce pure flexion. Palmaris longus and the long finger flexors help.',
    phases: [{ label: 'Flex', to: { wrFlex: 70, 'mcp*': 0, 'pip*': 5 }, muscles: { fcr: 'P', fcu: 'P', palmaris: 'S', fds: 'S', fdp: 'S', ecrl: 'A', ecrb: 'A', ecu: 'A' } }] });
  add({ id: 'wext', cat: 'Wrist', name: 'Wrist extension', view: 'forearm',
    desc: 'ECRL, ECRB and ECU extend the wrist. Notice the fingers passively curl as the wrist extends — the tenodesis effect of the long flexor tendons.',
    phases: [{ label: 'Extend', to: { wrFlex: -65, 'mcp*': 25, 'pip*': 35, 'dip*': 20 }, muscles: { ecrl: 'P', ecrb: 'P', ecu: 'P', ed: 'S', fcr: 'A', fcu: 'A', palmaris: 'A' } }] });
  add({ id: 'raddev', cat: 'Wrist', name: 'Radial deviation (abduction)', view: 'forearm',
    desc: 'Muscles on the radial side of the wrist — one flexor (FCR) and two extensors (ECRL, ECRB) — combine so that their flexion/extension effects cancel and only the side-bend remains.',
    phases: [{ label: 'Deviate radially', to: { wrDev: 20 }, muscles: { ecrl: 'P', fcr: 'P', ecrb: 'S', apl: 'S', epb: 'S', ecu: 'A', fcu: 'A' } }] });
  add({ id: 'ulndev', cat: 'Wrist', name: 'Ulnar deviation (adduction)', view: 'forearm',
    desc: 'FCU and ECU act as a pair on the ulnar side of the wrist. Ulnar deviation has roughly twice the range of radial deviation.',
    phases: [{ label: 'Deviate ulnarly', to: { wrDev: -32 }, muscles: { ecu: 'P', fcu: 'P', ecrl: 'A', fcr: 'A' } }] });

  /* ---------------- FOREARM ---------------- */
  add({ id: 'pronation', cat: 'Forearm', name: 'Pronation (palm down)', view: 'forearm',
    start: { elFlex: 90, pron: 0 },
    desc: 'The radius rotates across the ulna around an axis from the radial head to the ulnar head. Pronator quadratus starts every pronation; pronator teres adds power for fast or resisted movements. Tested with the elbow at 90° so the shoulder can\'t cheat.',
    phases: [{ label: 'Pronate', to: { elFlex: 90, pron: 155 }, muscles: { pq: 'P', pronTeres: 'P', fcr: 'S', br: 'S', supinator: 'A', biceps: 'A' } }] });
  add({ id: 'supination', cat: 'Forearm', name: 'Supination (palm up)', view: 'forearm',
    start: { elFlex: 90, pron: 155 },
    desc: 'Supinator acts alone for slow, unresisted supination; biceps joins in for powerful supination when the elbow is bent — which is why screws are threaded for right-handers to tighten with supination.',
    phases: [{ label: 'Supinate', to: { elFlex: 90, pron: 0 }, muscles: { supinator: 'P', biceps: 'P', br: 'S', apl: 'S', epl: 'S', pq: 'A', pronTeres: 'A' } }] });

  /* ---------------- ELBOW ---------------- */
  add({ id: 'eflex', cat: 'Elbow', name: 'Elbow flexion', view: 'arm',
    start: { pron: 40 },
    desc: 'Brachialis is the workhorse (it flexes in any forearm position), biceps is strongest when the forearm is supinated, and brachioradialis is strongest in mid-pronation (thumb up).',
    phases: [{ label: 'Flex', to: { elFlex: 135, pron: 40 }, muscles: { brachialis: 'P', biceps: 'P', br: 'P', pronTeres: 'S', ecrl: 'S', fcr: 'S', triceps: 'A', anconeus: 'A' } }] });
  add({ id: 'eext', cat: 'Elbow', name: 'Elbow extension', view: 'arm',
    start: { elFlex: 135, pron: 40 },
    desc: 'Triceps is the only major elbow extensor; anconeus helps and stabilises the joint. Gravity usually does this job when the arm hangs down — triceps then works eccentrically to control the descent.',
    phases: [{ label: 'Extend', to: { elFlex: 0, pron: 40 }, muscles: { triceps: 'P', anconeus: 'S', biceps: 'A', brachialis: 'A', br: 'A' } }] });

  /* ---------------- SHOULDER ---------------- */
  const scap = { serratus: 'S', trapU: 'S', trapL: 'S' };
  add({ id: 'sflex', cat: 'Shoulder', name: 'Shoulder flexion (raise arm forward)', view: 'full',
    desc: 'Anterior deltoid and the clavicular head of pectoralis major raise the arm; past ~60° the scapula must upwardly rotate (trapezius + serratus anterior) — about 1° of scapular rotation for every 2° at the glenohumeral joint.',
    phases: [{ label: 'Flex', to: { shFlex: 170, pron: 30 }, muscles: Object.assign({ deltA: 'P', pecMajC: 'P', coraco: 'S', biceps: 'S', supra: 'F', infra: 'F', subscap: 'F' }, scap, { lat: 'A', teresMaj: 'A', deltP: 'A' }) }] });
  add({ id: 'sext', cat: 'Shoulder', name: 'Shoulder extension (arm backward)', view: 'full',
    desc: 'Latissimus dorsi, teres major and posterior deltoid swing the arm back; the long head of triceps helps. Rhomboids fix the scapula so the humerus, not the scapula, moves.',
    phases: [{ label: 'Extend', to: { shFlex: -50 }, muscles: { lat: 'P', teresMaj: 'P', deltP: 'P', triceps: 'S', rhomMaj: 'F', rhomMin: 'F', deltA: 'A', pecMajC: 'A' } }] });
  add({ id: 'sabd', cat: 'Shoulder', name: 'Shoulder abduction (raise arm sideways)', view: 'full',
    desc: 'Supraspinatus initiates the first ~15°, the middle deltoid takes over, and above ~90° the humerus must externally rotate so the greater tubercle clears the acromion. Trapezius and serratus anterior upwardly rotate the scapula throughout (scapulohumeral rhythm).',
    phases: [{ label: 'Abduct', to: { shAbd: 170, shRot: -35, pron: 20 }, muscles: Object.assign({ deltM: 'P', supra: 'P', infra: 'F', teresMin: 'F', subscap: 'F' }, { serratus: 'S', trapU: 'S', trapL: 'S' }, { pecMajS: 'A', lat: 'A', teresMaj: 'A' }) }] });
  add({ id: 'sadd', cat: 'Shoulder', name: 'Shoulder adduction (arm to side)', view: 'full',
    start: { shAbd: 95 },
    desc: 'Pectoralis major (front) and latissimus dorsi with teres major (back) are the big adductors — the two axillary folds you can grab.',
    phases: [{ label: 'Adduct', to: { shAbd: 0 }, muscles: { pecMajS: 'P', lat: 'P', teresMaj: 'P', coraco: 'S', triceps: 'S', pecMajC: 'S', rhomMaj: 'F', deltM: 'A', supra: 'A' } }] });
  add({ id: 'extrot', cat: 'Shoulder', name: 'External (lateral) rotation', view: 'full',
    start: Object.assign({ shRot: 30 }, elbow90),
    desc: 'Infraspinatus and teres minor are the only significant external rotators, helped by posterior deltoid — a small group compared with the internal rotators, which is why external-rotation strength is trained in throwers.',
    phases: [{ label: 'Rotate outward', to: Object.assign({ shRot: -80 }, elbow90), muscles: { infra: 'P', teresMin: 'P', deltP: 'S', supra: 'F', subscap: 'A', pecMajS: 'A', lat: 'A', teresMaj: 'A' } }] });
  add({ id: 'introt', cat: 'Shoulder', name: 'Internal (medial) rotation', view: 'full',
    start: Object.assign({ shRot: -60 }, elbow90),
    desc: 'Subscapularis, pectoralis major, latissimus dorsi, teres major and anterior deltoid — a powerful group that drives throwing and punching.',
    phases: [{ label: 'Rotate inward', to: Object.assign({ shRot: 75 }, elbow90), muscles: { subscap: 'P', pecMajS: 'P', lat: 'P', teresMaj: 'P', deltA: 'S', pecMajC: 'S', infra: 'A', teresMin: 'A' } }] });

  /* ---------------- SCAPULA ---------------- */
  add({ id: 'shrug', cat: 'Shoulder blade', name: 'Shrug (elevation)', view: 'girdle',
    desc: 'Upper trapezius and levator scapulae lift the scapula. Trapezius also upwardly rotates and levator downwardly rotates — these rotations cancel, leaving pure elevation.',
    phases: [{ label: 'Elevate', to: { scElev: 30 }, muscles: { trapU: 'P', levator: 'P', rhomMaj: 'S', rhomMin: 'S', trapL: 'A', pecMin: 'A', lat: 'A' } }] });
  add({ id: 'depress', cat: 'Shoulder blade', name: 'Depression (shoulders down)', view: 'girdle',
    start: { scElev: 20 },
    desc: 'Lower trapezius and pectoralis minor pull the scapula down; latissimus dorsi depresses it through the humerus (e.g. pushing up from a chair).',
    phases: [{ label: 'Depress', to: { scElev: -8 }, muscles: { trapL: 'P', pecMin: 'P', lat: 'S', subclavius: 'S', trapU: 'A', levator: 'A' } }] });
  add({ id: 'retract', cat: 'Shoulder blade', name: 'Retraction (squeeze shoulder blades)', view: 'girdle',
    desc: 'Rhomboids and middle trapezius pull the medial borders of the scapulae toward the spine — the "posture" muscles.',
    phases: [{ label: 'Retract', to: { scProt: -22 }, muscles: { rhomMaj: 'P', rhomMin: 'P', trapM: 'P', trapU: 'S', trapL: 'S', serratus: 'A', pecMin: 'A' } }] });
  add({ id: 'protract', cat: 'Shoulder blade', name: 'Protraction (reach / punch)', view: 'girdle',
    start: { shFlex: 90, scProt: -10 },
    desc: 'Serratus anterior slides the scapula forward around the chest wall, extending your reach at the end of a punch or push. A weak serratus produces a winged scapula.',
    phases: [{ label: 'Protract', to: { shFlex: 90, scProt: 22 }, muscles: { serratus: 'P', pecMin: 'S', pecMajC: 'S', pecMajS: 'S', rhomMaj: 'A', rhomMin: 'A', trapM: 'A' } }] });

  /* ---------------- EVERYDAY / SPORT ---------------- */
  add({ id: 'curl', cat: 'Everyday actions', name: 'Bicep curl (dumbbell)', view: 'arm',
    start: Object.assign({ elFlex: 5, pron: 0, wrFlex: -10 }, fist),
    desc: 'Concentric lift then a controlled (eccentric) lowering. The shoulder stabilisers stop the arm swinging forward.',
    phases: [
      { label: 'Lift (concentric)', to: Object.assign({ elFlex: 130, pron: 0, wrFlex: -10 }, fist), muscles: { biceps: 'P', brachialis: 'P', br: 'S', fds: 'S', fdp: 'S', deltA: 'F', ecrb: 'F', triceps: 'A' } },
      { label: 'Lower (eccentric)', to: Object.assign({ elFlex: 5, pron: 0, wrFlex: -10 }, fist), muscles: { biceps: 'P', brachialis: 'P', br: 'S', fds: 'S', fdp: 'S', deltA: 'F', ecrb: 'F' } },
    ] });
  add({ id: 'drink', cat: 'Everyday actions', name: 'Drink from a cup', view: 'full',
    desc: 'A sequence of reach → grasp → lift to mouth. Notice how many muscles stabilise while a few move.',
    phases: [
      { label: 'Reach & open hand', to: Object.assign({ shFlex: 45, elFlex: 40, pron: 80, scProt: 8 }, open), muscles: { deltA: 'P', pecMajC: 'S', serratus: 'S', triceps: 'P', ed: 'P', apl: 'S', epb: 'S', supra: 'F' } },
      { label: 'Grasp (cylindrical grip)', to: { shFlex: 45, elFlex: 40, pron: 80, scProt: 8, 'mcp*': 45, 'pip*': 55, 'dip*': 30, tCmcF: 25, tCmcA: 35, tOpp: 35, tMcp: 15, tIp: 10 }, muscles: { fds: 'P', fdp: 'P', op: 'P', apb: 'S', fpl: 'S', ecrb: 'F', ecrl: 'F', deltA: 'F' } },
      { label: 'Lift to the mouth', to: { shFlex: 30, shAbd: 10, elFlex: 135, pron: 70, wrFlex: -10, 'mcp*': 45, 'pip*': 55, 'dip*': 30, tCmcF: 25, tCmcA: 35, tOpp: 35, tMcp: 15, tIp: 10 }, muscles: { biceps: 'P', brachialis: 'P', br: 'P', deltA: 'S', fds: 'F', fdp: 'F', op: 'F', ecrb: 'F' } },
    ] });
  add({ id: 'throw', cat: 'Everyday actions', name: 'Overhand throw', view: 'full',
    start: { shAbd: 20 },
    desc: 'Late cocking stretches the internal rotators; acceleration is one of the fastest movements in sport (>7000°/s at the shoulder); follow-through relies on the posterior cuff working eccentrically as brakes.',
    phases: [
      { label: 'Cocking', to: Object.assign({ shAbd: 90, shRot: -90, elFlex: 95, pron: 60, wrFlex: -40, scProt: -12 }, { 'mcp*': 40, 'pip*': 50, 'dip*': 30, tCmcF: 20, tCmcA: 30, tOpp: 30 }), muscles: { deltM: 'P', supra: 'P', infra: 'P', teresMin: 'P', deltP: 'S', trapM: 'S', rhomMaj: 'S', ecrb: 'S', ecrl: 'S', subscap: 'A', pecMajS: 'A' } },
      { label: 'Acceleration', to: { shAbd: 90, shRot: 30, shFlex: 25, elFlex: 20, pron: 120, wrFlex: 30, scProt: 15, 'mcp*': 10, 'pip*': 15, 'dip*': 10 }, muscles: { subscap: 'P', pecMajS: 'P', lat: 'P', triceps: 'P', serratus: 'S', teresMaj: 'S', pronTeres: 'S', fcr: 'S', fcu: 'S', deltA: 'S' } },
      { label: 'Follow-through (deceleration)', to: { shAbd: 50, shFlex: 50, shRot: 60, elFlex: 30, pron: 150, wrFlex: 40, scProt: 20 }, muscles: { infra: 'P', teresMin: 'P', deltP: 'P', rhomMaj: 'S', trapM: 'S', trapL: 'S', biceps: 'S', brachialis: 'S' } },
    ] });
  add({ id: 'pushup', cat: 'Everyday actions', name: 'Push-up (pressing)', view: 'full',
    start: { shFlex: 25, elFlex: 110, shAbd: 15, scProt: -15, wrFlex: -80, 'mcp*': -10, 'pip*': 0, 'dip*': 0 },
    desc: 'Shown as a press with the hand fixed: triceps extends the elbow, pectoralis major and anterior deltoid flex/adduct the shoulder, and serratus anterior protracts the scapula at the top ("push-up plus").',
    phases: [{ label: 'Press', to: { shFlex: 85, elFlex: 0, shAbd: 0, scProt: 18, wrFlex: -80, 'mcp*': -10, 'pip*': 0, 'dip*': 0 }, muscles: { triceps: 'P', pecMajS: 'P', pecMajC: 'P', deltA: 'P', serratus: 'P', anconeus: 'S', coraco: 'S', ecrb: 'F', ecrl: 'F', rhomMaj: 'A' } }] });
  add({ id: 'pullup', cat: 'Everyday actions', name: 'Pull-up', view: 'full',
    start: Object.assign({ shAbd: 165, shRot: -20, elFlex: 5, pron: 150 }, fist),
    desc: 'Latissimus dorsi and teres major drive the humerus down, the elbow flexors bend the arm, and lower trapezius + rhomboids pull the scapulae down and back. The grip is held by the long finger flexors throughout.',
    phases: [{ label: 'Pull', to: Object.assign({ shAbd: 25, shRot: 0, elFlex: 135, pron: 150, scElev: -8, scProt: -12 }, fist), muscles: { lat: 'P', teresMaj: 'P', brachialis: 'P', biceps: 'P', br: 'P', pecMajS: 'S', trapL: 'S', rhomMaj: 'S', rhomMin: 'S', deltP: 'S', fds: 'F', fdp: 'F', deltM: 'A' } }] });

  window.MOVEMENTS = mv;
})();
