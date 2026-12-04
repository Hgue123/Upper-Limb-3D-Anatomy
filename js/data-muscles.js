/* Muscle definitions for the left upper limb (symmetrical with the right).
   Anchors: ['th'|'cl'|'sc'|'hu'|'ul'|'ra', x, y, z]  world rest coordinates (cm) on that bone
            ['ca', a, d, p]   hand coords from the wrist centre: a = radial, d = distal, p = palmar
            ['f', digit, seg, t, lateral, palmar]   point on a digit bone (seg 0 = metacarpal)
            ['rib', k, phiDeg, outward]
   Strand opts: r = belly radius, tr = tendon radius, bel = [start, end] belly span in
   control-point index units, sh = belly shape exponent (low = flat/broad).
   act: joint motion (degrees) produced at 100% activation from the anatomical position. */
(function () {
  const lerpA = (a, b, t) => {
    if (a[0] !== b[0]) {
      // world-coordinate anchors on neighbouring bones (e.g. clavicle -> acromion): interpolate, attach to the nearer bone
      if (['f', 'rib', 'ca'].includes(a[0]) || ['f', 'rib', 'ca'].includes(b[0])) throw new Error('lerp across bones ' + a[0] + '/' + b[0]);
      return [t < 0.5 ? a[0] : b[0], ...a.slice(1).map((x, i) => x + (b[i + 1] - x) * t)];
    }
    const s = a[0] === 'f' ? 3 : 1;
    return a.map((x, i) => (i >= s && typeof x === 'number' ? (a[0] === 'rib' && i === 1 ? Math.round(x + (b[i] - x) * t) : x + (b[i] - x) * t) : x));
  };
  const fan = (n, o1, o2, vias, i1, i2, opt) =>
    Array.from({ length: n }, (_, k) => {
      const t = n === 1 ? 0.5 : k / (n - 1);
      const pts = [lerpA(o1, o2, t)];
      (vias || []).forEach((v) => pts.push(Array.isArray(v[0]) ? lerpA(v[0], v[1], t) : v));
      pts.push(lerpA(i1, i2, t));
      return Object.assign({ p: pts }, typeof opt === 'function' ? opt(k, t) : opt);
    });
  const digits = [2, 3, 4, 5];
  const fingers = (o) => { const r = {}; digits.forEach((n) => Object.entries(o).forEach(([k, v]) => (r[k + n] = v))); return r; };
  const ca = (n) => ({ 2: 1.1, 3: 0.2, 4: -0.7, 5: -1.5 }[n]);

  const R = {
    girdle: 'Shoulder girdle (axioscapular)',
    pect: 'Pectoral & back (axiohumeral)',
    cuff: 'Shoulder & rotator cuff',
    arm: 'Arm',
    fAnt: 'Forearm — anterior (flexor-pronator)',
    fPost: 'Forearm — posterior (extensor-supinator)',
    thenar: 'Hand — thenar (thumb)',
    hypo: 'Hand — hypothenar (little finger)',
    deep: 'Hand — lumbricals & interossei',
  };

  const M = [];
  const add = (m) => M.push(m);

  /* ============================ SHOULDER GIRDLE ============================ */
  add({
    id: 'trapU', name: 'Trapezius — descending (upper) fibres', group: 'Trapezius', region: R.girdle, layer: 1,
    origin: 'Medial third of the superior nuchal line, external occipital protuberance, ligamentum nuchae (spinous processes C1–C6)',
    insertion: 'Posterior border of the lateral third of the clavicle',
    innervation: 'Spinal accessory nerve (CN XI) — motor; C3–C4 ventral rami — proprioception',
    artery: 'Transverse cervical artery (superficial branch); occipital artery',
    action: ['Elevates the scapula (shrugging)', 'Upwardly rotates the scapula with the lower fibres (glenoid faces up during overhead reach)', 'Extends / laterally flexes the neck when the shoulder is fixed'],
    clinical: 'CN XI injury (e.g. posterior-triangle lymph-node biopsy) gives a drooping shoulder and difficulty abducting above 90°, because the scapula can no longer upwardly rotate.',
    test: 'Shrug against resistance (examiner presses down on both shoulders).',
    act: { scElev: 30, scUp: 14 },
    strands: fan(5, ['th', 0.4, 16.2, -7.0], ['th', 0.3, 7.9, -9.9],
      [[['th', 5.2, 11.0, -6.6], ['th', 7.2, 8.0, -8.6]]],
      ['cl', 12.2, 4.1, 4.2], ['sc', 16.8, 5.0, -2.6], { r: 0.75, bel: [0.3, 1.9], sh: 0.45 }),
  });
  add({
    id: 'trapM', name: 'Trapezius — transverse (middle) fibres', group: 'Trapezius', region: R.girdle, layer: 1,
    origin: 'Spinous processes and supraspinous ligament of C7–T3',
    insertion: 'Medial margin of the acromion and superior lip of the spine of the scapula',
    innervation: 'Spinal accessory nerve (CN XI); C3–C4 (proprioception)',
    artery: 'Transverse cervical artery; dorsal scapular artery',
    action: ['Retracts (adducts) the scapula toward the spine', 'Stabilises the scapula during arm movement'],
    clinical: 'Weakness causes lateral scapular displacement and "protracted" rounded shoulders.',
    test: 'Prone, arm abducted 90° with thumb up — hold the arm horizontal against downward pressure.',
    act: { scProt: -22 },
    strands: fan(5, ['th', 0.0, 7.4, -10.4], ['th', 0.0, 0.0, -11.0],
      [[['th', 8.5, 5.6, -10.0], ['th', 6.0, 0.2, -12.0]]],
      ['sc', 16.0, 4.9, -3.8], ['sc', 10.5, 0.9, -11.8], { r: 0.6, bel: [0.2, 1.8], sh: 0.45 }),
  });
  add({
    id: 'trapL', name: 'Trapezius — ascending (lower) fibres', group: 'Trapezius', region: R.girdle, layer: 1,
    origin: 'Spinous processes and supraspinous ligament of T4–T12',
    insertion: 'Tubercle at the medial end of the spine of the scapula (via an aponeurosis)',
    innervation: 'Spinal accessory nerve (CN XI); C3–C4 (proprioception)',
    artery: 'Dorsal scapular artery; posterior intercostal arteries',
    action: ['Depresses the scapula', 'Upwardly rotates the scapula (force couple with upper trapezius and serratus anterior)', 'Assists retraction'],
    clinical: 'Lower-trapezius weakness is common in shoulder impingement: the scapula fails to rotate and tilt posteriorly during elevation.',
    test: 'Prone "Y" raise — arm overhead at ~140° abduction, lift against resistance.',
    act: { scElev: -12, scUp: 20, scProt: -6 },
    strands: fan(5, ['th', 0.0, -3.4, -11.0], ['th', 0.0, -22.4, -10.0],
      [[['th', 5.0, -1.6, -11.8], ['th', 6.4, -14.0, -11.0]]],
      ['sc', 8.6, -0.2, -11.6], ['sc', 9.8, 0.3, -11.4], { r: 0.55, bel: [0.1, 1.6], sh: 0.45 }),
  });
  add({
    id: 'levator', name: 'Levator scapulae', group: 'Levator scapulae', region: R.girdle, layer: 2,
    origin: 'Posterior tubercles of the transverse processes of C1–C4',
    insertion: 'Medial border of the scapula from the superior angle to the root of the spine',
    innervation: 'Dorsal scapular nerve (C5) and cervical nerves C3–C4',
    artery: 'Dorsal scapular, transverse cervical and ascending cervical arteries',
    action: ['Elevates the scapula', 'Downwardly rotates the scapula (tilts the glenoid inferiorly)', 'Laterally flexes the neck when the scapula is fixed'],
    clinical: 'A classic site of "stiff neck" trigger points; tight levator limits neck rotation toward the same side.',
    test: 'Shrug with the neck side-flexed toward the tested side.',
    act: { scElev: 24, scUp: -12 },
    strands: fan(3, ['th', 2.5, 16.0, -5.5], ['th', 2.6, 12.3, -6.0], [[['th', 5.6, 10.5, -7.6], ['th', 6.4, 7.6, -8.6]]],
      ['sc', 8.7, 3.7, -10.4], ['sc', 7.8, 0.6, -10.9], { r: 0.55, bel: [0.3, 1.8] }),
  });
  add({
    id: 'rhomMin', name: 'Rhomboid minor', group: 'Rhomboids', region: R.girdle, layer: 2,
    origin: 'Ligamentum nuchae and spinous processes of C7 and T1',
    insertion: 'Medial border of the scapula at the level of the root of the spine',
    innervation: 'Dorsal scapular nerve (C4–C5)',
    artery: 'Dorsal scapular artery',
    action: ['Retracts the scapula', 'Downwardly rotates the scapula', 'Fixes the scapula to the thoracic wall'],
    clinical: 'Dorsal scapular nerve entrapment (in the scalenus medius) causes vague interscapular pain and mild winging of the medial border.',
    test: 'Hand on the hip, push the elbow backward against resistance — palpate medial to the scapula.',
    act: { scProt: -18, scElev: 8, scUp: -10 },
    strands: fan(2, ['th', 0.0, 6.4, -10.5], ['th', 0.0, 4.4, -10.8], [], ['sc', 7.8, 1.2, -11.0], ['sc', 7.7, -0.3, -11.1], { r: 0.55, bel: [0.1, 0.9], sh: 0.5 }),
  });
  add({
    id: 'rhomMaj', name: 'Rhomboid major', group: 'Rhomboids', region: R.girdle, layer: 2,
    origin: 'Spinous processes of T2–T5 and supraspinous ligaments',
    insertion: 'Medial border of the scapula from the root of the spine to the inferior angle',
    innervation: 'Dorsal scapular nerve (C4–C5)',
    artery: 'Dorsal scapular artery; dorsal branches of upper posterior intercostal arteries',
    action: ['Retracts the scapula ("squeeze the shoulder blades")', 'Downwardly rotates the scapula', 'Elevates the medial border slightly'],
    clinical: 'Weak rhomboids are a feature of upper-crossed / "rounded shoulder" posture.',
    test: 'Prone, hand on the low back — lift the hand off the back (scapula retracts).',
    act: { scProt: -20, scElev: 6, scUp: -14 },
    strands: fan(5, ['th', 0.0, 2.0, -10.9], ['th', 0.0, -5.6, -10.9], [], ['sc', 7.8, -1.2, -11.1], ['sc', 10.0, -10.2, -10.6], { r: 0.55, bel: [0.05, 0.95], sh: 0.4 }),
  });
  add({
    id: 'serratus', name: 'Serratus anterior', group: 'Serratus anterior', region: R.girdle, layer: 2,
    origin: 'External surfaces of the lateral parts of ribs 1–8 (fleshy digitations)',
    insertion: 'Anterior (costal) surface of the medial border of the scapula, concentrated at the inferior angle',
    innervation: 'Long thoracic nerve (C5–C7)',
    artery: 'Lateral thoracic artery; thoracodorsal artery',
    action: ['Protracts the scapula (punching, reaching — the "boxer\'s muscle")', 'Upwardly rotates the scapula (lower digitations) — essential for raising the arm above 90°', 'Holds the scapula against the thoracic wall'],
    clinical: 'Long thoracic nerve injury (e.g. axillary node dissection) → "winged scapula": the medial border lifts off the chest when pushing against a wall, and overhead abduction is lost.',
    test: 'Wall push-up — watch the medial border of the scapula for winging.',
    act: { scProt: 22, scUp: 34 },
    strands: [1, 2, 3, 4, 5, 6, 7, 8].map((k, i) => ({
      p: [['rib', k, k < 3 ? 85 : 98 - k, 0.4], ['rib', Math.min(k + 0, 8), 62 - i, 0.8],
        ['sc', 8.4 + (i > 3 ? 1.6 * (i - 3) / 4 : 0.1 * i), 3.2 - i * (i < 4 ? 1.9 : 1.75), -9.3 + (i > 4 ? 0.1 : 0)]],
      r: 0.55, bel: [0.0, 2], sh: 0.45,
    })),
  });
  add({
    id: 'pecMin', name: 'Pectoralis minor', group: 'Pectoralis minor', region: R.girdle, layer: 2,
    origin: 'Ribs 3–5 near their costal cartilages',
    insertion: 'Medial border and superior surface of the coracoid process',
    innervation: 'Medial pectoral nerve (C8–T1)',
    artery: 'Pectoral branch of the thoracoacromial artery; lateral thoracic artery',
    action: ['Stabilises the scapula by pulling it anteriorly and inferiorly against the thorax', 'Depresses, protracts and downwardly rotates the scapula', 'Accessory muscle of forced inspiration (when the scapula is fixed)'],
    clinical: 'Divides the axillary artery into 3 parts. A tight pec minor tilts the scapula anteriorly and can compress the brachial plexus (pec-minor syndrome).',
    test: 'Supine, push the shoulder forward/down off the table against resistance.',
    act: { scProt: 12, scElev: -12, scUp: -14 },
    strands: [3, 4, 5].map((k) => ({ p: [['rib', k, 132, 0.6], ['sc', 15.0 + (k - 4) * 0.25, 1.2 - (k - 3) * 0.2, 2.2]], r: 0.7, bel: [0, 0.85], sh: 0.5 })),
  });
  add({
    id: 'subclavius', name: 'Subclavius', group: 'Subclavius', region: R.girdle, layer: 2,
    origin: 'Junction of rib 1 and its costal cartilage',
    insertion: 'Inferior surface of the middle third of the clavicle (subclavian groove)',
    innervation: 'Nerve to subclavius (C5–C6)',
    artery: 'Clavicular branch of the thoracoacromial artery',
    action: ['Anchors and depresses the clavicle', 'Protects the subclavian vessels when the clavicle fractures'],
    clinical: 'Cushions the brachial plexus and subclavian vessels from bone fragments in a mid-clavicular fracture.',
    test: 'Not testable in isolation.',
    act: { scElev: -8 },
    strands: [{ p: [['rib', 1, 148, 0.3], ['cl', 6.5, 2.0, 5.9], ['cl', 10.5, 2.7, 4.6]], r: 0.38, bel: [0.3, 2] }],
  });

  /* ============================ AXIOHUMERAL ============================ */
  add({
    id: 'pecMajC', name: 'Pectoralis major — clavicular head', group: 'Pectoralis major', region: R.pect, layer: 1,
    origin: 'Anterior surface of the medial half of the clavicle',
    insertion: 'Lateral lip of the intertubercular sulcus (crest of the greater tubercle) of the humerus',
    innervation: 'Lateral pectoral nerve (C5–C7) (and medial pectoral)',
    artery: 'Deltoid and pectoral branches of the thoracoacromial artery',
    action: ['Flexes the arm (raises it forward, up to ~90°)', 'Adducts and medially rotates the humerus'],
    clinical: 'The clavicular head is spared when the sternal head is torn (weight-lifting bench-press rupture).',
    test: 'Arm flexed ~45°–90°, push the arm upward and medially against resistance.',
    act: { shFlex: 60, shAbd: -25, shRot: 30 },
    strands: fan(4, ['cl', 3.6, 2.2, 7.3], ['cl', 9.2, 3.3, 6.6],
      [[['th', 6.2, -1.2, 9.2], ['th', 12.0, -0.4, 7.4]], [['hu', 18.4, -3.8, 2.4], ['hu', 19.6, -2.8, 1.8]]],
      ['hu', 20.4, -7.2, -0.3], ['hu', 20.4, -4.6, -0.4], { r: 0.95, bel: [0.2, 2.2], sh: 0.45 }),
  });
  add({
    id: 'pecMajS', name: 'Pectoralis major — sternocostal head', group: 'Pectoralis major', region: R.pect, layer: 1,
    origin: 'Anterior surface of the sternum, costal cartilages 1–6, aponeurosis of the external oblique',
    insertion: 'Lateral lip of the intertubercular sulcus (fibres twist: the lowest fibres insert highest)',
    innervation: 'Medial (C8–T1) and lateral (C5–C7) pectoral nerves',
    artery: 'Pectoral branch of the thoracoacromial artery; perforators of the internal thoracic artery',
    action: ['Adducts the humerus (strongest adductor with latissimus dorsi)', 'Medially rotates the humerus', 'Extends the arm from a flexed position (climbing, rowing)'],
    clinical: 'Poland syndrome is congenital absence of the sternocostal head. Ruptures usually happen during eccentric bench-pressing.',
    test: 'Arm abducted ~60°, adduct it across the body against resistance.',
    act: { shAbd: -50, shRot: 35, shFlex: -8 },
    strands: fan(7, ['th', 2.0, -0.6, 8.0], ['th', 4.2, -19.0, 9.4],
      [[['rib', 2, 128, 1.8], ['rib', 6, 122, 2.0]], [['hu', 19.0, -2.8, 2.0], ['hu', 18.0, -5.4, 2.0]]],
      ['hu', 20.4, -4.0, -0.3], ['hu', 20.3, -0.8, -0.4], (k) => ({ r: 0.9 + 0.05 * k, bel: [0.15, 2.4], sh: 0.45 })),
  });
  add({
    id: 'lat', name: 'Latissimus dorsi', group: 'Latissimus dorsi', region: R.pect, layer: 1,
    origin: 'Spinous processes of T7–T12, thoracolumbar fascia, iliac crest, inferior 3–4 ribs (and often the inferior angle of the scapula)',
    insertion: 'Floor of the intertubercular sulcus of the humerus (anterior to teres major)',
    innervation: 'Thoracodorsal nerve (C6–C8)',
    artery: 'Thoracodorsal artery; dorsal perforators of posterior intercostal and lumbar arteries',
    action: ['Extends the humerus (pulling the arm down & back)', 'Adducts the humerus', 'Medially rotates the humerus', 'Depresses the shoulder girdle; raises the trunk toward the arm (pull-ups, climbing)'],
    clinical: 'Used as a pedicled flap in breast reconstruction. Its tendon spirals 180° around teres major.',
    test: 'Arm abducted, pull it down to the side against resistance — palpate the posterior axillary fold; cough to feel it tense.',
    act: { shFlex: -45, shAbd: -40, shRot: 35, scElev: -6 },
    strands: fan(8, ['th', 0.0, -9.8, -10.6], ['th', 3.0, -30.0, -8.5],
      [[['rib', 7, 30, 1.4], ['rib', 11, 55, 1.6]], [['th', 13.2, -8.2, -9.4], ['th', 14.8, -12.0, -6.0]], [['hu', 16.6, -6.2, -4.6], ['hu', 17.4, -8.0, -2.6]], ['hu', 18.3, -5.8, -1.6]],
      ['hu', 19.6, -3.2, -0.8], ['hu', 19.5, -5.4, -0.8], (k) => ({ r: 0.8 + 0.02 * k, bel: [0.1, 3.2], sh: 0.42 })),
  });

  /* ============================ SCAPULOHUMERAL ============================ */
  add({
    id: 'deltA', name: 'Deltoid — anterior (clavicular) part', group: 'Deltoid', region: R.cuff, layer: 1,
    origin: 'Anterior border and superior surface of the lateral third of the clavicle',
    insertion: 'Deltoid tuberosity of the humerus',
    innervation: 'Axillary nerve (C5–C6)',
    artery: 'Posterior circumflex humeral artery; deltoid branch of the thoracoacromial artery',
    action: ['Flexes the arm', 'Medially rotates the arm', 'Assists abduction beyond 15°'],
    clinical: 'Surgical-neck fractures and anterior shoulder dislocations stretch the axillary nerve → flat shoulder contour, weak abduction, numb "regimental badge" patch.',
    test: 'Arm flexed ~90°, resist further flexion.',
    act: { shFlex: 80, shRot: 20 },
    strands: fan(4, ['cl', 12.4, 3.9, 4.4], ['cl', 15.6, 4.4, 0.6],
      [[['hu', 18.0, 0.8, 1.8], ['hu', 20.4, 0.6, 1.2]], [['hu', 19.6, -6.0, 0.9], ['hu', 20.9, -6.0, 0.2]]],
      ['hu', 20.3, -12.8, -1.3], ['hu', 20.7, -12.6, -1.6], { r: 1.0, bel: [0.2, 2.6], sh: 0.45 }),
  });
  add({
    id: 'deltM', name: 'Deltoid — middle (acromial) part', group: 'Deltoid', region: R.cuff, layer: 1,
    origin: 'Lateral margin and superior surface of the acromion',
    insertion: 'Deltoid tuberosity of the humerus',
    innervation: 'Axillary nerve (C5–C6)',
    artery: 'Posterior circumflex humeral artery; acromial branch of the thoracoacromial artery',
    action: ['Abducts the arm from ~15° to 90° and beyond (multipennate — very strong)', 'Supraspinatus initiates the first ~15°'],
    clinical: 'Common intramuscular injection site — stay 2–3 finger-breadths below the acromion to avoid the axillary nerve.',
    test: 'Arm abducted 90°, press down at the elbow.',
    act: { shAbd: 90 },
    strands: fan(4, ['sc', 18.4, 4.9, -0.5], ['sc', 19.3, 4.8, -3.1],
      [[['hu', 21.6, 1.4, -0.9], ['hu', 21.6, 1.2, -3.5]], [['hu', 21.6, -6.0, -1.5], ['hu', 21.5, -6.0, -2.9]]],
      ['hu', 20.9, -12.8, -1.8], ['hu', 20.9, -12.8, -2.3], { r: 1.0, bel: [0.2, 2.6], sh: 0.45 }),
  });
  add({
    id: 'deltP', name: 'Deltoid — posterior (spinal) part', group: 'Deltoid', region: R.cuff, layer: 1,
    origin: 'Inferior lip of the spine of the scapula',
    insertion: 'Deltoid tuberosity of the humerus',
    innervation: 'Axillary nerve (C5–C6)',
    artery: 'Posterior circumflex humeral artery',
    action: ['Extends the arm', 'Laterally rotates the arm', 'Horizontal abduction (rowing, pulling back)'],
    clinical: 'Weakness is easy to miss — test horizontal extension specifically after axillary-nerve injury.',
    test: 'Arm abducted 90°, pull the elbow backward against resistance.',
    act: { shFlex: -45, shRot: -25 },
    strands: fan(5, ['sc', 11.0, 0.6, -11.4], ['sc', 17.6, 3.6, -5.0],
      [[['hu', 17.4, -2.4, -6.8], ['hu', 20.4, 0.4, -5.2]], [['hu', 19.6, -6.0, -4.9], ['hu', 21.0, -6.0, -3.9]]],
      ['hu', 20.3, -12.6, -2.9], ['hu', 20.7, -12.6, -2.6], { r: 0.95, bel: [0.2, 2.6], sh: 0.45 }),
  });
  add({
    id: 'supra', name: 'Supraspinatus', group: 'Rotator cuff', region: R.cuff, layer: 2,
    origin: 'Supraspinous fossa of the scapula',
    insertion: 'Superior facet of the greater tubercle of the humerus',
    innervation: 'Suprascapular nerve (C5–C6)',
    artery: 'Suprascapular artery',
    action: ['Initiates abduction (first ~15°) and then assists the deltoid', 'Compresses the humeral head into the glenoid — rotator-cuff stabiliser'],
    clinical: 'Most frequently torn rotator-cuff tendon; impinged under the acromion → "painful arc" between 60° and 120° abduction.',
    test: '"Empty can" (Jobe) test: arm at 90° in the scapular plane, thumb down, resist elevation.',
    act: { shAbd: 30, shRot: -5 },
    strands: fan(3, ['sc', 9.6, 2.7, -9.4], ['sc', 12.6, 3.0, -6.7],
      [[['sc', 14.5, 3.6, -5.2], ['sc', 15.0, 3.7, -4.2]], [['sc', 16.6, 3.5, -3.9], ['sc', 16.8, 3.4, -2.8]], ['hu', 18.8, 2.65, -2.6]],
      ['hu', 20.0, 1.9, -2.6], ['hu', 20.0, 1.8, -1.9], { r: 0.75, bel: [0.0, 1.7] }),
  });
  add({
    id: 'infra', name: 'Infraspinatus', group: 'Rotator cuff', region: R.cuff, layer: 2,
    origin: 'Infraspinous fossa of the scapula and deep fascia',
    insertion: 'Middle facet of the greater tubercle of the humerus',
    innervation: 'Suprascapular nerve (C5–C6)',
    artery: 'Suprascapular and circumflex scapular arteries',
    action: ['Laterally (externally) rotates the arm — main lateral rotator', 'Holds the humeral head in the glenoid; resists posterior subluxation'],
    clinical: 'Suprascapular-nerve entrapment at the spinoglenoid notch (e.g. volleyball players) causes isolated infraspinatus wasting.',
    test: 'Elbow at the side flexed 90°, rotate the forearm outward against resistance.',
    act: { shRot: -55 },
    strands: fan(5, ['sc', 9.0, -1.4, -11.3], ['sc', 11.0, -8.6, -10.9],
      [[['sc', 13.4, 0.2, -8.2], ['sc', 13.8, -3.0, -8.6]], [['hu', 18.4, 0.4, -5.5], ['hu', 18.9, -0.9, -5.3]]],
      ['hu', 20.5, 0.9, -3.8], ['hu', 20.5, 0.4, -4.1], { r: 0.95, bel: [0.0, 1.8], sh: 0.5 }),
  });
  add({
    id: 'teresMin', name: 'Teres minor', group: 'Rotator cuff', region: R.cuff, layer: 2,
    origin: 'Middle part of the lateral (axillary) border of the scapula',
    insertion: 'Inferior facet of the greater tubercle of the humerus',
    innervation: 'Axillary nerve (C5–C6)',
    artery: 'Circumflex scapular and posterior circumflex humeral arteries',
    action: ['Laterally rotates the arm', 'Stabilises the humeral head (rotator cuff)', 'Weakly adducts'],
    clinical: 'Forms the upper border of the quadrangular and triangular spaces.',
    test: 'Hornblower\'s sign: arm abducted 90°, resist external rotation.',
    act: { shRot: -45, shAbd: -5 },
    strands: fan(2, ['sc', 13.4, -6.4, -7.9], ['sc', 14.6, -3.4, -6.2],
      [[['hu', 18.6, -1.6, -5.4], ['hu', 18.8, -1.2, -5.2]]],
      ['hu', 20.2, -0.4, -4.4], ['hu', 20.2, -0.7, -4.3], { r: 0.7, bel: [0.0, 1.6] }),
  });
  add({
    id: 'subscap', name: 'Subscapularis', group: 'Rotator cuff', region: R.cuff, layer: 3,
    origin: 'Subscapular fossa (anterior/costal surface of the scapula)',
    insertion: 'Lesser tubercle of the humerus',
    innervation: 'Upper and lower subscapular nerves (C5–C7)',
    artery: 'Subscapular artery; suprascapular artery',
    action: ['Medially (internally) rotates the arm — strongest rotator-cuff muscle', 'Adducts the arm', 'Prevents anterior dislocation of the humeral head'],
    clinical: 'Tested with the lift-off and belly-press tests; tears often accompany anterior dislocations in older patients.',
    test: 'Gerber lift-off: hand behind the low back — lift it away from the back.',
    act: { shRot: 60, shAbd: -10 },
    strands: fan(5, ['sc', 9.2, 2.2, -8.8], ['sc', 10.6, -8.8, -8.8],
      [[['sc', 13.2, 1.8, -5.6], ['sc', 13.2, -3.4, -6.6]], [['sc', 16.0, 1.2, -1.8], ['sc', 16.0, -1.2, -2.0]]],
      ['hu', 19.2, 0.4, -0.3], ['hu', 19.2, -0.6, -0.4], { r: 0.85, bel: [0.0, 1.8], sh: 0.5 }),
  });
  add({
    id: 'teresMaj', name: 'Teres major', group: 'Teres major', region: R.cuff, layer: 2,
    origin: 'Posterior surface of the inferior angle of the scapula',
    insertion: 'Medial lip (crest of the lesser tubercle) of the intertubercular sulcus',
    innervation: 'Lower subscapular nerve (C5–C7)',
    artery: 'Circumflex scapular and thoracodorsal arteries',
    action: ['Adducts the arm', 'Medially rotates the arm', 'Extends the arm ("lat\'s little helper")'],
    clinical: 'Lower border of the quadrangular & triangular spaces and of the axilla — the axillary artery becomes the brachial artery at its inferior border.',
    test: 'Hand on the hip, push the elbow backward and medially against resistance.',
    act: { shRot: 30, shAbd: -30, shFlex: -30 },
    strands: fan(3, ['sc', 10.2, -10.2, -10.8], ['sc', 12.0, -7.6, -9.4],
      [[['hu', 16.8, -6.0, -4.2], ['hu', 17.4, -4.6, -3.6]], ['hu', 18.2, -5.0, -1.4]],
      ['hu', 19.0, -6.2, -0.9], ['hu', 19.0, -3.8, -0.9], { r: 1.0, bel: [0.0, 1.6], sh: 0.55 }),
  });

  /* ============================ ARM ============================ */
  add({
    id: 'coraco', name: 'Coracobrachialis', group: 'Coracobrachialis', region: R.arm, layer: 2,
    origin: 'Tip of the coracoid process (with the short head of biceps)',
    insertion: 'Middle third of the medial surface of the humerus',
    innervation: 'Musculocutaneous nerve (C5–C7) — which pierces the muscle',
    artery: 'Muscular branches of the brachial artery',
    action: ['Flexes the arm', 'Adducts the arm', 'Resists downward dislocation of the shoulder'],
    clinical: 'The musculocutaneous nerve pierces it ~5–8 cm below the coracoid — a landmark in axillary surgery.',
    test: 'Flex and adduct the arm against resistance.',
    act: { shFlex: 35, shAbd: -15 },
    strands: fan(2, ['sc', 15.3, 1.3, 2.4], ['sc', 15.6, 1.5, 2.2],
      [[['hu', 17.2, -4.0, 0.6], ['hu', 17.5, -4.0, 0.9]]],
      ['hu', 18.0, -13.8, -1.6], ['hu', 18.2, -15.0, -1.4], { r: 0.75, bel: [0.3, 2] }),
  });
  add({
    id: 'biceps', name: 'Biceps brachii', group: 'Biceps brachii', region: R.arm, layer: 1,
    origin: 'Long head: supraglenoid tubercle of the scapula (tendon runs through the joint and the intertubercular sulcus). Short head: tip of the coracoid process',
    insertion: 'Radial tuberosity and, via the bicipital aponeurosis, the deep fascia of the medial forearm',
    innervation: 'Musculocutaneous nerve (C5–C6)',
    artery: 'Muscular branches of the brachial artery',
    action: ['Supinates the forearm — most powerful supinator when the elbow is flexed', 'Flexes the elbow (strongest when the forearm is supinated)', 'Weakly flexes the shoulder; long head stabilises the humeral head'],
    clinical: 'Long-head rupture gives the "Popeye" bulge. The biceps reflex tests C5–C6. The tendon is the lateral landmark of the cubital fossa (brachial artery and median nerve lie medial to it).',
    test: 'Forearm supinated, elbow at 90°, flex against resistance.',
    act: { elFlex: 120, pron: -80, shFlex: 18 },
    strands: [
      { p: [['sc', 16.0, 1.5, -3.3], ['hu', 18.4, 2.5, -1.5], ['hu', 19.75, -1.4, -0.3], ['hu', 19.9, -7.5, 1.4], ['hu', 19.8, -18, 2.4], ['hu', 19.7, -26.8, 1.3], ['ra', 20.3, -35.0, -0.5]], r: 1.15, tr: 0.18, bel: [2.6, 5.4] },
      { p: [['sc', 15.5, 1.2, 2.5], ['hu', 17.4, -5.0, 1.6], ['hu', 18.6, -14, 2.4], ['hu', 19.2, -24, 1.8], ['ra', 20.4, -35.1, -0.6]], r: 1.15, tr: 0.18, bel: [0.6, 3.4] },
      { p: [['hu', 19.0, -28.0, 1.2], ['ul', 18.0, -33.0, 0.6], ['ul', 17.4, -35.5, -0.5]], r: 0.12, tr: 0.1, sh: 0.2 },
    ],
  });
  add({
    id: 'brachialis', name: 'Brachialis', group: 'Brachialis', region: R.arm, layer: 2,
    origin: 'Distal half of the anterior surface of the humerus',
    insertion: 'Coronoid process and tuberosity of the ulna',
    innervation: 'Musculocutaneous nerve (C5–C6); small lateral part by the radial nerve (C7)',
    artery: 'Brachial artery; radial recurrent artery',
    action: ['Flexes the elbow in all forearm positions — the "workhorse" of elbow flexion'],
    clinical: 'Because it inserts on the ulna it is unaffected by pronation/supination. Can ossify after elbow trauma (myositis ossificans).',
    test: 'Flex the elbow with the forearm pronated (reduces biceps contribution).',
    act: { elFlex: 130 },
    strands: fan(4, ['hu', 18.6, -15.5, -1.0], ['hu', 20.3, -16.0, -1.4],
      [[['hu', 18.8, -24.0, 0.6], ['hu', 20.0, -24.0, 0.2]], [['hu', 19.1, -29.3, 0.7], ['hu', 19.5, -29.3, 0.4]]],
      ['ul', 18.7, -33.2, -0.6], ['ul', 18.8, -33.6, -0.7], { r: 1.0, bel: [0.0, 2.1], sh: 0.55 }),
  });
  add({
    id: 'triceps', name: 'Triceps brachii', group: 'Triceps brachii', region: R.arm, layer: 1,
    origin: 'Long head: infraglenoid tubercle of the scapula. Lateral head: posterior humerus above the radial groove. Medial head: posterior humerus below the radial groove',
    insertion: 'Proximal surface of the olecranon of the ulna and the antebrachial fascia',
    innervation: 'Radial nerve (C6–C8) — long head sometimes by the axillary nerve',
    artery: 'Profunda brachii (deep brachial) artery',
    action: ['Extends the elbow — chief extensor', 'Long head extends and adducts the arm at the shoulder and steadies the humeral head'],
    clinical: 'Triceps reflex tests C7. Mid-shaft humeral fractures can injure the radial nerve in the radial groove — triceps is usually spared because its branches arise higher.',
    test: 'Elbow flexed, extend against resistance.',
    act: { elFlex: -150, shFlex: -14, shAbd: -8 },
    strands: [
      { p: [['sc', 15.3, -1.6, -4.6], ['hu', 17.5, -8, -5.6], ['hu', 18.3, -18, -6.1], ['hu', 18.7, -26.5, -5.4], ['ul', 18.6, -29.4, -5.0]], r: 1.25, tr: 0.25, bel: [0.5, 3.2] },
      { p: [['hu', 20.4, -4.0, -3.7], ['hu', 21.0, -12, -4.6], ['hu', 20.3, -21, -5.8], ['hu', 19.2, -27, -5.5], ['ul', 18.8, -29.5, -5.0]], r: 1.15, tr: 0.25, bel: [0.0, 3.0], sh: 0.6 },
      { p: [['hu', 18.6, -14.5, -3.3], ['hu', 18.9, -21, -4.5], ['hu', 18.9, -27.5, -4.6], ['ul', 18.7, -29.6, -4.9]], r: 0.95, tr: 0.25, bel: [0.0, 2.4], sh: 0.6 },
    ],
  });
  add({
    id: 'anconeus', name: 'Anconeus', group: 'Anconeus', region: R.fPost, layer: 1,
    origin: 'Posterior surface of the lateral epicondyle of the humerus',
    insertion: 'Lateral surface of the olecranon and upper posterior ulna',
    innervation: 'Radial nerve (C7–C8)',
    artery: 'Recurrent interosseous artery (middle collateral branch of profunda brachii)',
    action: ['Assists the triceps in elbow extension', 'Stabilises the elbow; abducts the ulna during pronation', 'Tenses the joint capsule'],
    clinical: 'Can be used as a small local flap for elbow soft-tissue defects.',
    test: 'Palpate lateral to the olecranon during resisted extension.',
    act: { elFlex: -30 },
    strands: fan(3, ['hu', 22.2, -29.8, -3.1], ['hu', 22.0, -30.3, -3.3], [], ['ul', 19.5, -31.6, -4.8], ['ul', 20.0, -36.0, -3.4], { r: 0.55, bel: [0, 1], sh: 0.45 }),
  });

  /* ============================ FOREARM — ANTERIOR ============================ */
  add({
    id: 'pronTeres', name: 'Pronator teres', group: 'Pronator teres', region: R.fAnt, layer: 1,
    origin: 'Humeral head: medial epicondyle (common flexor origin) and supracondylar ridge. Ulnar head: coronoid process',
    insertion: 'Middle of the lateral surface of the radius (pronator tuberosity — the point of maximum convexity)',
    innervation: 'Median nerve (C6–C7)',
    artery: 'Anterior ulnar recurrent artery; muscular branches of the radial artery',
    action: ['Pronates the forearm (with pronator quadratus)', 'Weakly flexes the elbow'],
    clinical: 'The median nerve passes between its two heads — pronator syndrome causes forearm pain and numbness in the median distribution, including the palm (unlike carpal tunnel).',
    test: 'Elbow extended, resist pronation.',
    act: { pron: 90, elFlex: 30 },
    strands: [
      { p: [['hu', 16.7, -28.4, -1.6], ['ul', 18.6, -34.5, 1.2], ['ra', 21.4, -40.0, 1.0], ['ra', 22.9, -43.2, 0.0], ['ra', 23.5, -44.2, -1.0]], r: 0.9, tr: 0.2, bel: [0.2, 3.1] },
      { p: [['ul', 18.4, -32.8, -0.3], ['ul', 19.4, -35.6, 0.6], ['ra', 22.6, -42.6, 0.0], ['ra', 23.4, -44.0, -1.0]], r: 0.45, tr: 0.18, bel: [0.2, 2.2] },
    ],
  });
  add({
    id: 'fcr', name: 'Flexor carpi radialis', group: 'Flexor carpi radialis', region: R.fAnt, layer: 1,
    origin: 'Medial epicondyle of the humerus (common flexor origin)',
    insertion: 'Base of the 2nd metacarpal (and 3rd); tendon runs in the groove of the trapezium',
    innervation: 'Median nerve (C6–C7)',
    artery: 'Anterior ulnar recurrent and radial arteries',
    action: ['Flexes the wrist', 'Abducts (radially deviates) the wrist with ECRL', 'Weak pronator and elbow flexor'],
    clinical: 'Its tendon is the landmark for the radial artery pulse (just lateral) and for the median nerve (just ulnar, deep to palmaris longus).',
    test: 'Flex the wrist toward the radial side against resistance.',
    act: { wrFlex: 60, wrDev: 15, elFlex: 5, pron: 10 },
    strands: [{ p: [['hu', 16.4, -29.9, -1.6], ['ul', 18.8, -37.5, 1.2], ['ra', 21.6, -46.5, 0.9], ['ra', 23.4, -54.0, 0.3], ['ca', 1.9, 2.2, 1.5], ['f', 2, 0, 0.06, -0.1, 0.55]], r: 0.75, bel: [0.2, 2.6] }],
  });
  add({
    id: 'palmaris', name: 'Palmaris longus', group: 'Palmaris longus', region: R.fAnt, layer: 1,
    origin: 'Medial epicondyle of the humerus',
    insertion: 'Distal half of the flexor retinaculum and the apex of the palmar aponeurosis',
    innervation: 'Median nerve (C7–C8)',
    artery: 'Posterior ulnar recurrent artery',
    action: ['Weakly flexes the wrist', 'Tenses the palmar aponeurosis (cupping the palm)'],
    clinical: 'Absent in ~14% of people (on one or both sides). Its tendon is a favourite graft for tendon reconstruction.',
    test: 'Touch thumb and little-finger tips together and flex the wrist — the tendon stands out in the midline.',
    act: { wrFlex: 40 },
    strands: [
      { p: [['hu', 16.7, -29.6, -1.4], ['ul', 19.0, -37.0, 1.8], ['ra', 21.0, -47.0, 1.9], ['ra', 22.6, -55.0, 1.2], ['ca', 0.1, 2.8, 1.75], ['ca', 0.1, 4.6, 1.55]], r: 0.55, bel: [0.15, 1.6], tr: 0.12 },
      ...[2, 3, 4, 5].map((n) => ({ p: [['ca', 0.1, 4.5, 1.55], ['f', n, 0, 0.6, 0, 0.9], ['f', n, 0, 0.92, 0, 0.75]], r: 0.09, tr: 0.09, sh: 0.2 })),
    ],
  });
  add({
    id: 'fcu', name: 'Flexor carpi ulnaris', group: 'Flexor carpi ulnaris', region: R.fAnt, layer: 1,
    origin: 'Humeral head: medial epicondyle. Ulnar head: olecranon and posterior border of the ulna',
    insertion: 'Pisiform, hook of the hamate (pisohamate ligament) and base of the 5th metacarpal',
    innervation: 'Ulnar nerve (C7–T1)',
    artery: 'Posterior ulnar recurrent artery; ulnar artery',
    action: ['Flexes the wrist', 'Adducts (ulnarly deviates) the wrist with ECU', 'Stabilises the pisiform for abductor digiti minimi'],
    clinical: 'The ulnar nerve enters the forearm between its two heads (cubital tunnel) — a common entrapment site.',
    test: 'Flex the wrist toward the ulnar side against resistance; the tendon is palpable proximal to the pisiform.',
    act: { wrFlex: 55, wrDev: -30 },
    strands: [
      { p: [['hu', 16.1, -29.9, -2.2], ['ul', 17.6, -37.0, -0.4], ['ul', 19.7, -48.0, -0.7], ['ul', 20.8, -54.0, -0.4], ['ca', -1.5, 1.6, 1.45], ['f', 5, 0, 0.04, 0, 0.55]], r: 0.8, bel: [0.1, 2.7] },
      { p: [['ul', 17.9, -31.5, -4.2], ['ul', 17.7, -38.0, -1.8], ['ul', 19.9, -48.5, -0.9]], r: 0.5, bel: [0.1, 2], sh: 0.5 },
    ],
  });
  add({
    id: 'fds', name: 'Flexor digitorum superficialis', group: 'Flexor digitorum superficialis', region: R.fAnt, layer: 2,
    origin: 'Humero-ulnar head: medial epicondyle, ulnar collateral ligament, coronoid process. Radial head: superior half of the anterior border of the radius',
    insertion: 'Sides of the bodies of the middle phalanges of digits 2–5 (each tendon splits around the FDP tendon — Camper\'s chiasm)',
    innervation: 'Median nerve (C7–T1)',
    artery: 'Ulnar and radial arteries',
    action: ['Flexes the proximal interphalangeal (PIP) joints of digits 2–5', 'Also flexes the MCP joints and the wrist'],
    clinical: 'Test FDS independently by holding the other fingers straight (this "blocks" FDP of the other digits).',
    test: 'Hold the other fingers extended; flex the free finger at the PIP joint.',
    act: Object.assign(fingers({ pip: 90, mcp: 45 }), { wrFlex: 20 }),
    strands: digits.map((n, i) => ({
      p: [i % 3 === 0 ? ['hu', 16.6, -30.1, -1.6] : ['ra', 21.3, -38.0, 0.0], ['ul', 19.4, -40.5, 1.0], ['ra', 21.9, -48.5, 0.9],
        ['ra', 23.0, -54.0, 0.4], ['ca', ca(n), 2.6, 1.05], ['f', n, 0, 0.5, 0, 0.85], ['f', n, 0, 0.98, 0, 0.82], ['f', n, 1, 0.2, 0, 0.55], ['f', n, 1, 0.85, 0, 0.5], ['f', n, 2, 0.4, 0, 0.35]],
      r: 0.6, tr: 0.15, bel: [0.3, 2.6],
    })),
  });
  add({
    id: 'fdp', name: 'Flexor digitorum profundus', group: 'Flexor digitorum profundus', region: R.fAnt, layer: 3,
    origin: 'Proximal three-quarters of the medial and anterior surfaces of the ulna and the interosseous membrane',
    insertion: 'Bases of the distal phalanges of digits 2–5 (palmar surface)',
    innervation: 'Medial part (digits 4–5): ulnar nerve (C8–T1). Lateral part (digits 2–3): anterior interosseous nerve, branch of the median (C8–T1)',
    artery: 'Ulnar and anterior interosseous arteries',
    action: ['Flexes the distal interphalangeal (DIP) joints — the only muscle that can', 'Assists flexion of the PIP, MCP and wrist joints', 'Gives origin to the lumbricals in the palm'],
    clinical: '"Jersey finger" = avulsion of the FDP tendon (usually the ring finger) when grabbing a jersey. Dual nerve supply explains the "claw" pattern of ulnar vs median lesions.',
    test: 'Hold the middle phalanx still and flex the fingertip (DIP).',
    act: Object.assign(fingers({ dip: 70, pip: 75, mcp: 45 }), { wrFlex: 15 }),
    strands: digits.map((n) => ({
      p: [['ul', 18.9, -35.0, -0.8], ['ul', 19.6, -43.0, 0.2], ['ul', 20.7, -51.5, 0.25], ['ca', ca(n) * 0.9, 2.5, 0.75],
        ['f', n, 0, 0.5, 0, 0.62], ['f', n, 0, 0.98, 0, 0.66], ['f', n, 1, 0.2, 0, 0.47], ['f', n, 1, 0.85, 0, 0.42], ['f', n, 2, 0.2, 0, 0.38], ['f', n, 2, 0.85, 0, 0.33], ['f', n, 3, 0.18, 0, 0.27]],
      r: 0.65, tr: 0.14, bel: [0, 2.2],
    })),
  });
  add({
    id: 'fpl', name: 'Flexor pollicis longus', group: 'Flexor pollicis longus', region: R.fAnt, layer: 3,
    origin: 'Anterior surface of the radius and adjacent interosseous membrane',
    insertion: 'Base of the distal phalanx of the thumb (palmar surface)',
    innervation: 'Anterior interosseous nerve (median) (C8–T1)',
    artery: 'Anterior interosseous artery',
    action: ['Flexes the interphalangeal joint of the thumb — the only muscle that can', 'Assists flexion of the thumb MCP and CMC joints'],
    clinical: 'Anterior interosseous nerve palsy: patient can\'t make an "OK" sign — the thumb IP and index DIP stay straight (a "pinch" instead of a circle).',
    test: 'Stabilise the proximal phalanx and flex the thumb tip.',
    act: { tIp: 70, tMcp: 30, tCmcF: 12 },
    strands: [{ p: [['ra', 21.8, -39.5, -0.3], ['ra', 22.8, -47.5, 0.15], ['ra', 23.8, -53.6, 0.25], ['ca', 1.4, 2.4, 0.9], ['f', 1, 0, 0.5, 0, 0.62], ['f', 1, 0, 0.98, 0, 0.6], ['f', 1, 1, 0.2, 0, 0.45], ['f', 1, 1, 0.85, 0, 0.4], ['f', 1, 2, 0.2, 0, 0.28]], r: 0.6, tr: 0.15, bel: [0, 2.0] }],
  });
  add({
    id: 'pq', name: 'Pronator quadratus', group: 'Pronator quadratus', region: R.fAnt, layer: 3,
    origin: 'Distal quarter of the anterior surface of the ulna',
    insertion: 'Distal quarter of the anterior surface of the radius',
    innervation: 'Anterior interosseous nerve (median) (C8–T1)',
    artery: 'Anterior interosseous artery',
    action: ['Pronates the forearm — prime mover, active in every pronation', 'Holds the radius and ulna together (resists separation of the distal radio-ulnar joint)'],
    clinical: 'Isolated by testing pronation with the elbow fully flexed (pronator teres is then slack).',
    test: 'Elbow fully flexed, resist pronation.',
    act: { pron: 100 },
    strands: fan(4, ['ul', 20.6, -50.2, -0.9], ['ul', 21.1, -54.2, -1.0], [[['ul', 22.0, -50.2, 0.2], ['ul', 22.4, -54.2, 0.1]]], ['ra', 23.6, -50.0, -0.1], ['ra', 24.1, -54.2, -0.2], { r: 0.45, bel: [0, 2], sh: 0.4 }),
  });

  /* ============================ FOREARM — POSTERIOR ============================ */
  add({
    id: 'br', name: 'Brachioradialis', group: 'Brachioradialis', region: R.fPost, layer: 1,
    origin: 'Proximal two-thirds of the lateral supracondylar ridge of the humerus',
    insertion: 'Lateral surface of the distal radius, just proximal to the styloid process',
    innervation: 'Radial nerve (C5–C6) — a "posterior compartment" muscle that flexes!',
    artery: 'Radial recurrent artery',
    action: ['Flexes the elbow — strongest with the forearm in mid-pronation (hammer curl)', 'Brings the forearm toward the neutral (thumb-up) position from either full pronation or supination'],
    clinical: 'Brachioradialis reflex tests C6. Forms the lateral border of the cubital fossa.',
    test: 'Thumb up (mid-prone), flex the elbow against resistance — the muscle belly pops up on the lateral forearm.',
    act: { elFlex: 90, pron: 45 },
    strands: [{ p: [['hu', 21.4, -20.5, -2.0], ['hu', 22.6, -25.5, -1.4], ['hu', 23.2, -29.5, -0.4], ['ra', 24.3, -39.0, 0.4], ['ra', 25.1, -48.0, -0.3], ['ra', 25.6, -55.0, -0.9]], r: 1.0, bel: [0, 3.6] }],
  });
  add({
    id: 'ecrl', name: 'Extensor carpi radialis longus', group: 'Extensor carpi radialis longus', region: R.fPost, layer: 1,
    origin: 'Distal lateral supracondylar ridge of the humerus',
    insertion: 'Dorsal surface of the base of the 2nd metacarpal',
    innervation: 'Radial nerve (C6–C7)',
    artery: 'Radial and radial recurrent arteries',
    action: ['Extends the wrist', 'Abducts (radially deviates) the wrist', 'Synergist for a strong fist — keeps the wrist extended while the fingers flex'],
    clinical: 'Wrist drop after radial-nerve injury is due to loss of ECRL, ECRB and ECU.',
    test: 'Extend the wrist toward the radial side against resistance.',
    act: { wrFlex: -55, wrDev: 20, elFlex: 5 },
    strands: [{ p: [['hu', 22.2, -25.5, -2.4], ['hu', 23.2, -29.3, -1.8], ['ra', 24.4, -39.5, -1.6], ['ra', 25.0, -48.0, -2.1], ['ra', 24.8, -55.0, -2.6], ['ca', 1.6, 2.8, -1.0], ['f', 2, 0, 0.06, 0.1, -0.55]], r: 0.8, bel: [0, 2.7] }],
  });
  add({
    id: 'ecrb', name: 'Extensor carpi radialis brevis', group: 'Extensor carpi radialis brevis', region: R.fPost, layer: 1,
    origin: 'Lateral epicondyle of the humerus (common extensor origin)',
    insertion: 'Dorsal surface of the base of the 3rd metacarpal',
    innervation: 'Deep branch of the radial nerve (C7–C8)',
    artery: 'Radial artery',
    action: ['Extends the wrist (key wrist stabiliser during gripping)', 'Abducts the wrist'],
    clinical: 'Origin of the ECRB tendon is the usual site of degeneration in lateral epicondylitis ("tennis elbow").',
    test: 'Extend the wrist against resistance with the fist clenched.',
    act: { wrFlex: -60, wrDev: 8 },
    strands: [{ p: [['hu', 22.6, -29.7, -2.7], ['ra', 23.9, -39.5, -2.2], ['ra', 24.4, -48.5, -2.6], ['ra', 24.2, -55.2, -2.9], ['ca', 0.4, 2.9, -1.05], ['f', 3, 0, 0.06, 0.1, -0.55]], r: 0.75, bel: [0, 2.5] }],
  });
  add({
    id: 'ed', name: 'Extensor digitorum', group: 'Extensor digitorum', region: R.fPost, layer: 1,
    origin: 'Lateral epicondyle of the humerus (common extensor origin)',
    insertion: 'Extensor expansions of digits 2–5 → central slip to the middle phalanx base, lateral bands to the distal phalanx base',
    innervation: 'Posterior interosseous nerve (deep radial) (C7–C8)',
    artery: 'Posterior interosseous artery',
    action: ['Extends the MCP joints of digits 2–5', 'Extends the IP joints (together with lumbricals & interossei)', 'Assists wrist extension'],
    clinical: 'Rupture of the terminal slip → mallet finger; of the central slip → boutonnière deformity. Juncturae tendinum link the tendons on the dorsum.',
    test: 'Extend the MCP joints with the IP joints flexed, against resistance on the proximal phalanges.',
    act: Object.assign(fingers({ mcp: -28, pip: -8, dip: -6 }), { wrFlex: -30, abd2: 4, abd4: 4, abd5: 6 }),
    strands: digits.map((n) => ({
      p: [['hu', 22.5, -30.0, -3.0], ['ra', 23.1, -40.0, -2.95], ['ra', 22.9, -48.5, -2.95], ['ra', 23.2, -55.5, -3.1], ['ca', ca(n) * 0.6, 2.6, -1.15],
        ['f', n, 0, 0.5, 0, -0.62], ['f', n, 0, 0.98, 0, -0.75], ['f', n, 1, 0.5, 0, -0.45], ['f', n, 2, 0.08, 0, -0.38], ['f', n, 2, 0.8, 0, -0.3], ['f', n, 3, 0.12, 0, -0.27]],
      r: 0.45, tr: 0.12, bel: [0, 2.3],
    })),
  });
  add({
    id: 'edm', name: 'Extensor digiti minimi', group: 'Extensor digiti minimi', region: R.fPost, layer: 1,
    origin: 'Lateral epicondyle of the humerus (common extensor origin)',
    insertion: 'Extensor expansion of the little finger',
    innervation: 'Posterior interosseous nerve (C7–C8)',
    artery: 'Posterior interosseous artery',
    action: ['Extends the little finger at the MCP and IP joints', 'Allows independent little-finger extension'],
    clinical: 'Runs in the 5th extensor compartment over the distal radio-ulnar joint — an early tendon to rupture in rheumatoid arthritis (Vaughan-Jackson lesion).',
    test: 'Extend the little finger alone against resistance.',
    act: { mcp5: -28, pip5: -6, dip5: -5, abd5: 6 },
    strands: [{ p: [['hu', 22.3, -30.4, -3.4], ['ra', 22.3, -40.0, -3.25], ['ra', 22.3, -48.5, -3.1], ['ra', 22.5, -55.4, -3.0], ['ca', -1.6, 2.6, -1.1],
      ['f', 5, 0, 0.5, -0.1, -0.6], ['f', 5, 0, 0.98, -0.1, -0.72], ['f', 5, 1, 0.5, 0, -0.42], ['f', 5, 2, 0.1, 0, -0.35]], r: 0.38, tr: 0.1, bel: [0, 2.2] }],
  });
  add({
    id: 'ecu', name: 'Extensor carpi ulnaris', group: 'Extensor carpi ulnaris', region: R.fPost, layer: 1,
    origin: 'Lateral epicondyle of the humerus and posterior border of the ulna',
    insertion: 'Dorsal tubercle on the medial side of the base of the 5th metacarpal',
    innervation: 'Posterior interosseous nerve (C7–C8)',
    artery: 'Posterior interosseous and ulnar arteries',
    action: ['Extends the wrist', 'Adducts (ulnarly deviates) the wrist with FCU'],
    clinical: 'Runs in the groove beside the ulnar styloid; subluxation of the tendon causes a painful "snap" with supination.',
    test: 'Extend and ulnarly deviate the wrist against resistance.',
    act: { wrFlex: -40, wrDev: -30 },
    strands: [{ p: [['hu', 22.2, -30.6, -3.4], ['ul', 20.0, -39.0, -3.6], ['ul', 20.9, -49.0, -3.1], ['ul', 21.4, -55.5, -3.0], ['ca', -1.6, 2.5, -0.95], ['f', 5, 0, 0.04, -0.45, -0.25]], r: 0.7, bel: [0, 2.6] }],
  });
  add({
    id: 'supinator', name: 'Supinator', group: 'Supinator', region: R.fPost, layer: 3,
    origin: 'Lateral epicondyle, radial collateral and anular ligaments, supinator fossa and crest of the ulna',
    insertion: 'Lateral, posterior and anterior surfaces of the proximal third of the radius (wraps around the radius)',
    innervation: 'Deep branch of the radial nerve (C7–C8) — which passes through it',
    artery: 'Recurrent interosseous artery',
    action: ['Supinates the forearm — the main supinator when the elbow is extended or when speed rather than power is needed'],
    clinical: 'The posterior interosseous nerve can be compressed at the arcade of Frohse (proximal edge of supinator) → finger drop without sensory loss.',
    test: 'Elbow extended (biceps less effective), resist supination.',
    act: { pron: -100 },
    strands: [0, 1, 2].map((k) => ({
      p: [k === 0 ? ['hu', 22.6, -30.2, -2.4] : ['ul', 19.6, -34.0 - k * 1.3, -2.9], ['ra', 21.0, -34.4 - k * 0.9, -2.9], ['ra', 22.4, -35.8 - k * 1.2, -1.8], ['ra', 21.9, -37.2 - k * 1.4, 0.0], ['ra', 21.0, -37.6 - k * 1.5, 0.15]],
      r: 0.55, bel: [0, 4], sh: 0.45,
    })),
  });
  add({
    id: 'apl', name: 'Abductor pollicis longus', group: 'Abductor pollicis longus', region: R.fPost, layer: 2,
    origin: 'Posterior surfaces of the proximal halves of the ulna, radius and interosseous membrane',
    insertion: 'Base of the 1st metacarpal (lateral/radial side)',
    innervation: 'Posterior interosseous nerve (C7–C8)',
    artery: 'Posterior interosseous artery',
    action: ['Abducts the thumb (radial abduction) and extends it at the CMC joint', 'Assists radial deviation of the wrist'],
    clinical: 'With EPB it forms the 1st extensor compartment — inflamed in De Quervain tenosynovitis (positive Finkelstein test).',
    test: 'Move the thumb away from the palm in the plane of the palm against resistance.',
    act: { tCmcF: -18, tCmcA: 18, wrDev: 10 },
    strands: [{ p: [['ul', 20.0, -40.0, -2.9], ['ra', 22.6, -44.5, -2.7], ['ra', 24.5, -50.0, -2.1], ['ra', 25.7, -54.6, -1.0], ['ca', 2.7, 2.2, 0.0], ['f', 1, 0, 0.06, 0.35, -0.2]], r: 0.6, bel: [0, 2.4] }],
  });
  add({
    id: 'epb', name: 'Extensor pollicis brevis', group: 'Extensor pollicis brevis', region: R.fPost, layer: 2,
    origin: 'Posterior surface of the distal third of the radius and interosseous membrane',
    insertion: 'Dorsal base of the proximal phalanx of the thumb',
    innervation: 'Posterior interosseous nerve (C7–C8)',
    artery: 'Posterior interosseous artery',
    action: ['Extends the thumb MCP joint', 'Extends the CMC joint'],
    clinical: 'Forms the radial (anterior) border of the anatomical snuffbox (with APL).',
    test: 'Extend the thumb MCP with the IP flexed.',
    act: { tMcp: -22, tCmcF: -14 },
    strands: [{ p: [['ra', 23.2, -45.5, -2.6], ['ra', 24.7, -50.5, -2.15], ['ra', 25.6, -54.8, -1.15], ['ca', 2.75, 2.4, -0.15], ['f', 1, 0, 0.5, 0.1, -0.5], ['f', 1, 1, 0.1, 0, -0.42]], r: 0.45, tr: 0.11, bel: [0, 1.7] }],
  });
  add({
    id: 'epl', name: 'Extensor pollicis longus', group: 'Extensor pollicis longus', region: R.fPost, layer: 2,
    origin: 'Posterior surface of the middle third of the ulna and interosseous membrane',
    insertion: 'Dorsal base of the distal phalanx of the thumb',
    innervation: 'Posterior interosseous nerve (C7–C8)',
    artery: 'Posterior interosseous artery',
    action: ['Extends the thumb IP joint (and MCP & CMC)', 'Adducts the extended thumb toward the index ("hitch-hiker")', 'Weak wrist extensor'],
    clinical: 'Hooks around Lister\'s tubercle — can rupture weeks after a distal-radius (Colles) fracture. Forms the ulnar (posterior) border of the anatomical snuffbox.',
    test: 'Hand flat on the table, lift the thumb off the table.',
    act: { tIp: -25, tMcp: -15, tCmcF: -20, tCmcA: -8, wrFlex: -5 },
    strands: [{ p: [['ul', 20.4, -43.0, -3.1], ['ra', 22.8, -50.0, -3.0], ['ra', 23.5, -55.4, -3.0], ['ca', 1.6, 2.6, -1.05], ['ca', 2.6, 3.5, -0.35],
      ['f', 1, 0, 0.6, -0.15, -0.55], ['f', 1, 0, 0.98, -0.1, -0.6], ['f', 1, 1, 0.5, 0, -0.42], ['f', 1, 2, 0.1, 0, -0.3]], r: 0.48, tr: 0.11, bel: [0, 1.8] }],
  });
  add({
    id: 'ei', name: 'Extensor indicis', group: 'Extensor indicis', region: R.fPost, layer: 2,
    origin: 'Posterior surface of the distal third of the ulna and interosseous membrane',
    insertion: 'Extensor expansion of the index finger (ulnar to the ED tendon)',
    innervation: 'Posterior interosseous nerve (C7–C8)',
    artery: 'Posterior interosseous artery',
    action: ['Extends the index finger independently (pointing)', 'Assists wrist extension'],
    clinical: 'Commonly transferred to restore thumb extension after EPL rupture.',
    test: 'Make a fist, then point the index finger against resistance.',
    act: { mcp2: -30, pip2: -6, dip2: -5, wrFlex: -4 },
    strands: [{ p: [['ul', 20.9, -47.5, -2.95], ['ra', 23.0, -54.0, -3.0], ['ca', 0.9, 2.6, -1.15], ['f', 2, 0, 0.5, -0.18, -0.62], ['f', 2, 0, 0.98, -0.15, -0.74], ['f', 2, 1, 0.5, -0.05, -0.45], ['f', 2, 2, 0.1, 0, -0.37]], r: 0.4, tr: 0.11, bel: [0, 1.3] }],
  });

  /* ============================ HAND ============================ */
  add({
    id: 'apb', name: 'Abductor pollicis brevis', group: 'Thenar eminence', region: R.thenar, layer: 1,
    origin: 'Flexor retinaculum and tubercles of the scaphoid and trapezium',
    insertion: 'Lateral (radial) side of the base of the proximal phalanx of the thumb',
    innervation: 'Recurrent (thenar) branch of the median nerve (C8–T1)',
    artery: 'Superficial palmar branch of the radial artery',
    action: ['Palmar abduction of the thumb (lifts it forward, away from the palm)', 'Assists opposition'],
    clinical: 'The first muscle to waste in carpal tunnel syndrome — flattened lateral thenar eminence.',
    test: 'Lift the thumb straight up toward the ceiling with the hand palm-up.',
    act: { tCmcA: 45, tOpp: 10, tMcp: 5 },
    strands: fan(3, ['ca', 1.5, 2.1, 1.5], ['ca', 2.2, 2.8, 1.5], [[['f', 1, 0, 0.5, 0.55, 0.55], ['f', 1, 0, 0.55, 0.65, 0.45]]], ['f', 1, 1, 0.08, 0.38, 0.12], ['f', 1, 1, 0.1, 0.42, 0.05], { r: 0.55, bel: [0, 1.7] }),
  });
  add({
    id: 'fpb', name: 'Flexor pollicis brevis', group: 'Thenar eminence', region: R.thenar, layer: 2,
    origin: 'Superficial head: flexor retinaculum and trapezium tubercle. Deep head: trapezoid and capitate',
    insertion: 'Lateral side of the base of the proximal phalanx of the thumb (via the radial sesamoid)',
    innervation: 'Superficial head: recurrent branch of the median nerve. Deep head: deep branch of the ulnar nerve (C8–T1)',
    artery: 'Superficial palmar branch of the radial artery',
    action: ['Flexes the thumb MCP joint', 'Flexes the CMC joint; assists opposition'],
    clinical: 'Dual innervation means thumb flexion can be preserved after median-nerve injury.',
    test: 'Flex the thumb MCP joint across the palm while keeping the IP joint straight.',
    act: { tMcp: 40, tCmcF: 20, tOpp: 10 },
    strands: fan(2, ['ca', 1.3, 2.8, 1.35], ['ca', 0.4, 3.2, 1.0], [[['f', 1, 0, 0.6, 0.2, 0.6], ['f', 1, 0, 0.6, 0.05, 0.62]]], ['f', 1, 1, 0.06, 0.25, 0.32], ['f', 1, 1, 0.06, 0.15, 0.35], { r: 0.5, bel: [0, 1.7] }),
  });
  add({
    id: 'op', name: 'Opponens pollicis', group: 'Thenar eminence', region: R.thenar, layer: 3,
    origin: 'Flexor retinaculum and tubercle of the trapezium',
    insertion: 'Entire lateral border of the 1st metacarpal',
    innervation: 'Recurrent branch of the median nerve (C8–T1)',
    artery: 'Superficial palmar branch of the radial artery',
    action: ['Opposes the thumb: flexes and medially rotates the 1st metacarpal so the pulp of the thumb faces the fingers'],
    clinical: 'Opposition is the defining movement of the human hand — lost in high median-nerve lesions ("ape hand").',
    test: 'Touch the pulp of the thumb to the pulp of the little finger (nail facing up).',
    act: { tOpp: 45, tCmcF: 20, tCmcA: 15 },
    strands: fan(3, ['ca', 1.8, 2.6, 1.1], ['ca', 2.3, 3.0, 1.1], [], ['f', 1, 0, 0.35, 0.45, 0.15], ['f', 1, 0, 0.92, 0.45, 0.15], { r: 0.45, bel: [0, 1], sh: 0.5 }),
  });
  add({
    id: 'addp', name: 'Adductor pollicis', group: 'Adductor pollicis', region: R.thenar, layer: 3,
    origin: 'Oblique head: bases of the 2nd–3rd metacarpals, capitate and adjacent carpals. Transverse head: anterior surface of the shaft of the 3rd metacarpal',
    insertion: 'Medial (ulnar) side of the base of the proximal phalanx of the thumb (via the ulnar sesamoid)',
    innervation: 'Deep branch of the ulnar nerve (C8–T1)',
    artery: 'Deep palmar arch',
    action: ['Adducts the thumb toward the palm/index finger', 'Provides power for key pinch and grip'],
    clinical: 'Froment\'s sign: with an ulnar-nerve lesion, the patient pinching paper flexes the thumb IP (using FPL) to compensate for a weak adductor.',
    test: 'Grip a sheet of paper between the thumb and the side of the index finger.',
    act: { tCmcA: -22, tCmcF: 25 },
    strands: [],
  });
  // fix adductor origins: oblique head from carpus, transverse head from MC3 shaft
  M[M.length - 1].strands = [
    ['ca', -0.2, 3.1, 0.85], ['ca', 0.6, 3.4, 0.75], ['f', 3, 0, 0.35, 0.05, 0.55], ['f', 3, 0, 0.6, 0.05, 0.55], ['f', 3, 0, 0.85, 0.05, 0.55],
  ].map((o) => ({ p: [o, ['f', 1, 1, 0.07, -0.35, 0.22]], r: 0.48, bel: [0, 1], sh: 0.5 }));

  add({
    id: 'adm', name: 'Abductor digiti minimi', group: 'Hypothenar eminence', region: R.hypo, layer: 1,
    origin: 'Pisiform and tendon of flexor carpi ulnaris',
    insertion: 'Medial (ulnar) side of the base of the proximal phalanx of the little finger',
    innervation: 'Deep branch of the ulnar nerve (C8–T1)',
    artery: 'Deep palmar branch of the ulnar artery',
    action: ['Abducts the little finger', 'Assists flexion of its proximal phalanx'],
    clinical: 'Wasting of the hypothenar eminence suggests ulnar-nerve compression (cubital tunnel or Guyon\'s canal).',
    test: 'Spread the little finger away from the ring finger against resistance.',
    act: { abd5: 25, mcp5: 12 },
    strands: [{ p: [['ca', -1.7, 1.9, 1.15], ['f', 5, 0, 0.5, -0.75, 0.2], ['f', 5, 1, 0.08, -0.5, 0.0]], r: 0.55, bel: [0, 1.6] }],
  });
  add({
    id: 'fdmb', name: 'Flexor digiti minimi brevis', group: 'Hypothenar eminence', region: R.hypo, layer: 2,
    origin: 'Hook of the hamate and flexor retinaculum',
    insertion: 'Medial side of the base of the proximal phalanx of the little finger',
    innervation: 'Deep branch of the ulnar nerve (C8–T1)',
    artery: 'Deep palmar branch of the ulnar artery',
    action: ['Flexes the MCP joint of the little finger'],
    clinical: 'Sometimes absent or fused with abductor digiti minimi.',
    test: 'Flex the little finger MCP with the IP joints straight.',
    act: { mcp5: 50 },
    strands: [{ p: [['ca', -1.3, 3.3, 1.35], ['f', 5, 0, 0.55, -0.4, 0.55], ['f', 5, 1, 0.08, -0.38, 0.3]], r: 0.42, bel: [0, 1.6] }],
  });
  add({
    id: 'odm', name: 'Opponens digiti minimi', group: 'Hypothenar eminence', region: R.hypo, layer: 3,
    origin: 'Hook of the hamate and flexor retinaculum',
    insertion: 'Medial (ulnar) border of the 5th metacarpal',
    innervation: 'Deep branch of the ulnar nerve (C8–T1)',
    artery: 'Deep palmar branch of the ulnar artery',
    action: ['Draws the 5th metacarpal anteriorly and rotates it laterally, deepening the palm to meet the thumb in opposition'],
    clinical: 'Cupping of the palm (e.g. scooping water) uses opponens digiti minimi with palmaris brevis.',
    test: 'Oppose little finger to thumb and observe cupping of the hypothenar side.',
    act: { mcp5: 15, abd5: -6 },
    strands: fan(3, ['ca', -1.3, 3.2, 1.05], ['ca', -1.4, 3.3, 1.0], [], ['f', 5, 0, 0.35, -0.5, 0.2], ['f', 5, 0, 0.9, -0.5, 0.2], { r: 0.38, bel: [0, 1], sh: 0.5 }),
  });
  add({
    id: 'lumb', name: 'Lumbricals (1–4)', group: 'Lumbricals', region: R.deep, layer: 3,
    origin: 'Tendons of flexor digitorum profundus in the palm (1st & 2nd: unipennate from the radial side; 3rd & 4th: bipennate)',
    insertion: 'Radial side of the extensor expansions of digits 2–5',
    innervation: '1st & 2nd: median nerve. 3rd & 4th: deep branch of the ulnar nerve (C8–T1)',
    artery: 'Superficial & deep palmar arches; dorsal digital arteries',
    action: ['Flex the MCP joints', 'Extend the PIP and DIP joints — the "lumbrical (table-top) position"'],
    clinical: 'Loss of the ulnar-supplied lumbricals (ring & little) produces the claw hand: MCP hyperextension with IP flexion.',
    test: 'Keep the fingers straight and bend only at the knuckles (table-top position) against resistance.',
    act: Object.assign(fingers({ mcp: 45, pip: -15, dip: -10 })),
    strands: digits.map((n) => ({ p: [['f', n, 0, 0.4, 0.15, 0.62], ['f', n, 0, 0.98, 0.5, 0.45], ['f', n, 1, 0.3, 0.42, -0.1], ['f', n, 1, 0.5, 0.28, -0.32]], r: 0.25, tr: 0.07, bel: [0, 1.6] })),
  });
  add({
    id: 'dorsalInt', name: 'Dorsal interossei (1–4)', group: 'Interossei', region: R.deep, layer: 4,
    origin: 'Adjacent sides of two metacarpals (bipennate): 1st between MC1 & MC2, 2nd MC2 & MC3, 3rd MC3 & MC4, 4th MC4 & MC5',
    insertion: 'Bases of the proximal phalanges and extensor expansions: index (radial side), middle (both sides), ring (ulnar side)',
    innervation: 'Deep branch of the ulnar nerve (C8–T1)',
    artery: 'Dorsal and palmar metacarpal arteries',
    action: ['ABduct the fingers away from the middle finger ("DAB")', 'Flex the MCP joints and extend the IP joints (with the lumbricals)'],
    clinical: 'Wasting of the 1st dorsal interosseous (the web between thumb and index) is an early sign of ulnar neuropathy. Card test: can\'t hold a card between spread fingers.',
    test: 'Spread the fingers apart against resistance.',
    act: { abd2: 20, abd4: 20, abd3: 0, mcp2: 25, mcp3: 25, mcp4: 25, pip2: -8, pip3: -8, pip4: -8 },
    strands: [
      { p: [['f', 2, 0, 0.45, 0.5, -0.15], ['f', 2, 0, 0.95, 0.58, 0.05], ['f', 2, 1, 0.08, 0.48, -0.05]], r: 0.5, bel: [0, 1.6] },
      { p: [['f', 1, 0, 0.45, -0.45, -0.1], ['f', 2, 0, 0.6, 0.65, -0.05], ['f', 2, 0, 0.95, 0.6, 0.05], ['f', 2, 1, 0.08, 0.48, -0.05]], r: 0.6, bel: [0, 2.6] },
      { p: [['f', 2, 0, 0.5, -0.45, -0.2], ['f', 3, 0, 0.95, 0.55, 0.05], ['f', 3, 1, 0.08, 0.45, -0.05]], r: 0.32, bel: [0, 1.6] },
      { p: [['f', 3, 0, 0.5, 0.45, -0.2], ['f', 3, 0, 0.95, 0.55, 0.05], ['f', 3, 1, 0.08, 0.45, -0.05]], r: 0.32, bel: [0, 1.6] },
      { p: [['f', 3, 0, 0.5, -0.45, -0.2], ['f', 3, 0, 0.95, -0.55, 0.05], ['f', 3, 1, 0.08, -0.45, -0.05]], r: 0.32, bel: [0, 1.6] },
      { p: [['f', 4, 0, 0.5, 0.45, -0.2], ['f', 3, 0, 0.95, -0.55, 0.05], ['f', 3, 1, 0.08, -0.45, -0.05]], r: 0.32, bel: [0, 1.6] },
      { p: [['f', 4, 0, 0.5, -0.45, -0.2], ['f', 4, 0, 0.95, -0.55, 0.05], ['f', 4, 1, 0.08, -0.45, -0.05]], r: 0.32, bel: [0, 1.6] },
      { p: [['f', 5, 0, 0.5, 0.45, -0.2], ['f', 4, 0, 0.95, -0.55, 0.05], ['f', 4, 1, 0.08, -0.45, -0.05]], r: 0.32, bel: [0, 1.6] },
    ],
  });
  add({
    id: 'palmarInt', name: 'Palmar interossei (1–3)', group: 'Interossei', region: R.deep, layer: 4,
    origin: 'Palmar surfaces of the 2nd (ulnar side), 4th and 5th (radial sides) metacarpals — unipennate',
    insertion: 'Bases of the proximal phalanges and extensor expansions of digits 2, 4 and 5 (toward the middle finger)',
    innervation: 'Deep branch of the ulnar nerve (C8–T1)',
    artery: 'Palmar metacarpal arteries (deep palmar arch)',
    action: ['ADduct the fingers toward the middle finger ("PAD")', 'Flex the MCP joints and extend the IP joints'],
    clinical: 'Wartenberg\'s sign: with ulnar palsy the little finger drifts into abduction because the 3rd palmar interosseous is weak.',
    test: 'Hold a sheet of paper between two straight fingers while the examiner pulls it out.',
    act: { abd2: -15, abd4: -15, abd5: -15, mcp2: 20, mcp4: 20, mcp5: 20, pip2: -6, pip4: -6, pip5: -6 },
    strands: [
      { p: [['f', 2, 0, 0.45, -0.4, 0.3], ['f', 2, 0, 0.95, -0.5, 0.2], ['f', 2, 1, 0.08, -0.45, 0.0]], r: 0.3, bel: [0, 1.6] },
      { p: [['f', 4, 0, 0.45, 0.4, 0.3], ['f', 4, 0, 0.95, 0.5, 0.2], ['f', 4, 1, 0.08, 0.45, 0.0]], r: 0.3, bel: [0, 1.6] },
      { p: [['f', 5, 0, 0.45, 0.4, 0.3], ['f', 5, 0, 0.95, 0.5, 0.2], ['f', 5, 1, 0.08, 0.45, 0.0]], r: 0.3, bel: [0, 1.6] },
    ],
  });

  window.MUSCLES = M;
  window.MUSCLE_REGIONS = R;
})();
