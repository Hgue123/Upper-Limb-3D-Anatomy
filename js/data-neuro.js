/* Nerves and vessels (simplified courses) + bone descriptions. */
(function () {
  const N = [];
  const add = (o) => N.push(o);
  const roots = [['C5', 10.8], ['C6', 9.3], ['C7', 7.6], ['C8', 6.5], ['T1', 5.5]];

  add({ id: 'plexus', kind: 'nerve', name: 'Brachial plexus (roots C5–T1)', r: 0.22,
    info: 'Formed by the ventral rami of C5–T1 → trunks (upper, middle, lower) → divisions → cords (lateral, posterior, medial) named for their relation to the axillary artery → terminal branches. Passes between anterior and middle scalenes, then under the clavicle into the axilla.',
    clinical: 'Erb palsy (C5–C6, e.g. shoulder dystocia) → "waiter\'s tip"; Klumpke palsy (C8–T1) → claw hand ± Horner syndrome.',
    paths: roots.map(([, y], i) => [['th', 2.4, y, -4.8], ['th', 6.5, y - 1.6 - i * 0.2, -2.6], ['th', 11.0, 1.8 - i * 0.25, -1.4], ['th', 13.6, 0.4, -1.0]]) });
  add({ id: 'musculocut', kind: 'nerve', name: 'Musculocutaneous nerve (C5–C7)', r: 0.16,
    info: 'Terminal branch of the lateral cord. Pierces coracobrachialis, runs between biceps and brachialis (supplying both), then emerges lateral to the biceps tendon as the lateral cutaneous nerve of the forearm.',
    clinical: 'Injury weakens elbow flexion and supination and numbs the lateral forearm.',
    paths: [[['th', 13.6, 0.4, -1.0], ['hu', 17.3, -5.5, 0.4], ['hu', 18.9, -14, 0.9], ['hu', 20.2, -24, 0.9], ['hu', 21.3, -29.5, 0.7], ['ra', 23.3, -40, 0.9], ['ra', 24.6, -50, 0.5]]] });
  add({ id: 'median', kind: 'nerve', name: 'Median nerve (C6–T1)', r: 0.2,
    info: 'From lateral + medial cords. Runs with the brachial artery down the medial arm, enters the cubital fossa medial to the artery, passes between the heads of pronator teres, runs between FDS and FDP, then through the carpal tunnel. Supplies most anterior forearm flexors, the thenar muscles (LOAF: lateral 2 lumbricals, opponens, abductor & flexor pollicis brevis) and the skin of the lateral 3½ digits.',
    clinical: 'Carpal tunnel syndrome (wrist), pronator syndrome (forearm), supracondylar fracture (elbow). "Hand of benediction" with proximal lesions.',
    paths: [[['th', 13.6, 0.4, -1.0], ['hu', 17.3, -8, -0.6], ['hu', 18.0, -20, 0.2], ['hu', 18.6, -29.5, 0.7], ['ul', 19.4, -35, 0.9], ['ul', 20.0, -43, 0.55], ['ra', 22.6, -51, 0.6], ['ca', 0.5, 2.6, 1.2], ['ca', 0.6, 4.4, 1.3]],
      ...[[1, 0], [2, 0.3], [2, -0.3], [3, 0.3], [3, -0.3], [4, 0.35]].map(([n, s]) => n === 1
        ? [['ca', 0.6, 4.4, 1.3], ['f', 1, 0, 0.6, -0.2, 0.75], ['f', 1, 1, 0.6, -0.2, 0.45], ['f', 1, 2, 0.6, 0, 0.32]]
        : [['ca', 0.6, 4.4, 1.3], ['f', n, 0, 0.8, s, 0.75], ['f', n, 1, 0.5, s * 1.4, 0.42], ['f', n, 2, 0.5, s * 1.1, 0.33], ['f', n, 3, 0.5, s, 0.25]])] });
  add({ id: 'ulnarN', kind: 'nerve', name: 'Ulnar nerve (C8–T1)', r: 0.2,
    info: 'Continuation of the medial cord. Descends the medial arm, passes behind the medial epicondyle (the "funny bone"), enters the forearm between the heads of FCU, runs under FCU with the ulnar artery and enters the hand through Guyon\'s canal. Supplies FCU, the medial half of FDP and most intrinsic hand muscles; skin of the medial 1½ digits.',
    clinical: 'Lesions cause the ulnar claw (ring & little), Froment\'s sign and wasting of the interossei. Paradox: the more proximal the lesion, the less clawing (FDP is also paralysed).',
    paths: [[['th', 13.6, 0.2, -1.4], ['hu', 17.0, -10, -1.6], ['hu', 16.4, -22, -3.0], ['hu', 16.3, -29.6, -3.9], ['ul', 17.7, -34.5, -1.2], ['ul', 19.2, -44, -0.6], ['ul', 20.6, -52, -0.3], ['ca', -1.1, 2.2, 1.45], ['ca', -1.5, 4.2, 1.2]],
      [['ca', -1.5, 4.2, 1.2], ['f', 5, 0, 0.8, -0.3, 0.7], ['f', 5, 1, 0.5, -0.4, 0.4], ['f', 5, 3, 0.5, -0.2, 0.22]],
      [['ca', -1.5, 4.2, 1.2], ['f', 4, 0, 0.85, -0.35, 0.75], ['f', 4, 1, 0.5, -0.45, 0.42], ['f', 4, 3, 0.5, -0.25, 0.25]]] });
  add({ id: 'radialN', kind: 'nerve', name: 'Radial nerve (C5–T1)', r: 0.2,
    info: 'Largest branch of the posterior cord. Winds around the back of the humerus in the radial (spiral) groove with the profunda brachii artery, pierces the lateral intermuscular septum, and divides anterior to the lateral epicondyle into a superficial (sensory) branch and a deep branch that becomes the posterior interosseous nerve. Supplies all extensors of the arm and forearm.',
    clinical: 'Mid-shaft humeral fracture or "Saturday-night palsy" → wrist drop. PIN syndrome → finger drop without sensory loss.',
    paths: [[['th', 13.6, 0.0, -1.8], ['hu', 17.6, -6, -3.8], ['hu', 19.4, -12, -4.2], ['hu', 21.0, -18, -3.0], ['hu', 21.9, -24, -1.6], ['hu', 21.9, -29.2, -0.5], ['ra', 23.6, -40, 0.4], ['ra', 25.2, -50, -0.5], ['ca', 2.5, 2.4, -0.6], ['ca', 1.6, 4.8, -1.2]],
      [['hu', 21.9, -29.2, -0.5], ['ra', 21.9, -35.5, -2.6], ['ra', 22.6, -42, -2.6], ['ra', 22.8, -50, -2.5]]] });
  add({ id: 'axillaryN', kind: 'nerve', name: 'Axillary nerve (C5–C6)', r: 0.17,
    info: 'Branch of the posterior cord. Passes through the quadrangular space with the posterior circumflex humeral artery and winds around the surgical neck of the humerus to supply deltoid and teres minor, plus skin over the lower deltoid ("regimental badge").',
    clinical: 'Injured in surgical-neck fractures and anterior shoulder dislocations.',
    paths: [[['th', 13.6, 0.1, -1.6], ['hu', 17.4, -3.0, -3.6], ['hu', 19.2, -3.8, -4.4], ['hu', 21.0, -3.6, -3.0], ['hu', 21.2, -3.8, -0.8]]] });

  add({ id: 'axArt', kind: 'artery', name: 'Subclavian → axillary → brachial artery', r: 0.3,
    info: 'The subclavian artery becomes the axillary artery at the lateral border of rib 1, and the brachial artery at the inferior border of teres major. The brachial artery runs medially in the arm with the median nerve and ends in the cubital fossa (medial to the biceps tendon) by dividing into radial and ulnar arteries.',
    clinical: 'Blood pressure is measured over the brachial artery. Supracondylar fractures in children can compress it (Volkmann ischaemic contracture).',
    paths: [[['th', 3.0, 3.5, 2.5], ['th', 8.0, 4.2, 1.2], ['th', 12.0, 1.2, 0.0], ['hu', 16.6, -4, -0.6], ['hu', 17.6, -12, 0.0], ['hu', 18.4, -22, 0.6], ['hu', 19.3, -29.5, 1.2], ['ul', 19.9, -33.8, 0.9]]] });
  add({ id: 'radArt', kind: 'artery', name: 'Radial artery', r: 0.22,
    info: 'Smaller terminal branch of the brachial artery. Runs under brachioradialis to the wrist, where it is palpable lateral to the FCR tendon (radial pulse), then passes through the anatomical snuffbox to the dorsum and pierces the 1st dorsal interosseous to form the deep palmar arch.',
    clinical: 'Site of the radial pulse and arterial blood gases; the Allen test checks collateral flow through the palmar arches.',
    paths: [[['ul', 19.9, -33.8, 0.9], ['ra', 21.8, -38, 0.9], ['ra', 23.4, -46, 0.75], ['ra', 24.6, -54, 0.4], ['ca', 2.6, 1.8, -0.4], ['ca', 2.0, 3.8, -0.6], ['ca', 1.0, 4.6, 0.7], ['ca', -1.5, 4.4, 0.75]]] });
  add({ id: 'ulnArt', kind: 'artery', name: 'Ulnar artery & superficial palmar arch', r: 0.22,
    info: 'Larger terminal branch of the brachial artery. Passes deep to pronator teres, runs with the ulnar nerve under FCU, enters the hand through Guyon\'s canal and forms the superficial palmar arch (completed by the radial artery), from which the common palmar digital arteries arise.',
    clinical: 'Hypothenar hammer syndrome: repetitive trauma to the ulnar artery at the hook of the hamate.',
    paths: [[['ul', 19.9, -33.8, 0.9], ['ul', 18.9, -39, 0.6], ['ul', 20.3, -48, 0.15], ['ul', 21.2, -54, 0.1], ['ca', -1.0, 2.2, 1.55], ['ca', -0.9, 5.2, 1.4], ['ca', 0.6, 5.7, 1.4], ['ca', 2.0, 5.1, 1.3]],
      ...[2, 3, 4].map((n) => [['ca', -0.4 + (n - 2) * -0.6 + 1.2, 5.5, 1.4], ['f', n, 0, 0.9, -0.5, 0.65], ['f', n, 1, 0.5, -0.5, 0.35]])] });
  add({ id: 'cephalic', kind: 'vein', name: 'Cephalic vein', r: 0.24,
    info: 'Superficial vein arising from the radial side of the dorsal venous network. Ascends the lateral forearm and arm, runs in the deltopectoral groove and pierces the clavipectoral fascia to drain into the axillary vein.',
    clinical: 'Used for cannulation ("intern\'s vein" at the wrist) and for pacemaker lead insertion in the deltopectoral groove.',
    paths: [[['ca', 2.3, 3.4, -1.25], ['ca', 2.9, 1.0, -0.8], ['ra', 25.6, -50, -0.4], ['ra', 24.8, -40, 1.0], ['hu', 22.4, -29.5, 1.2], ['hu', 21.6, -18, 0.9], ['hu', 20.6, -7, 2.0], ['hu', 19.0, -1, 3.0], ['th', 15.0, 2.0, 3.0], ['th', 12.5, 1.0, 1.0]]] });
  add({ id: 'basilic', kind: 'vein', name: 'Basilic vein', r: 0.24,
    info: 'Superficial vein from the ulnar side of the dorsal venous network. Ascends the medial forearm, passes anterior to the medial epicondyle, pierces the deep fascia mid-arm and joins the brachial veins to form the axillary vein.',
    clinical: 'Preferred vein for PICC lines and for brachiobasilic dialysis fistulas.',
    paths: [[['ca', -1.9, 3.2, -1.1], ['ca', -2.2, 1.2, -0.6], ['ul', 20.6, -50, -1.2], ['ul', 18.6, -40, 0.0], ['hu', 17.4, -29.0, 0.6], ['hu', 17.0, -20, -0.4], ['hu', 17.0, -10, -1.0], ['th', 13.5, -2, -0.6], ['th', 12.0, 0.6, 0.0]]] });
  add({ id: 'medianCub', kind: 'vein', name: 'Median cubital vein', r: 0.2,
    info: 'Oblique communication between the cephalic and basilic veins across the cubital fossa, superficial to the bicipital aponeurosis (which protects the brachial artery and median nerve beneath).',
    clinical: 'The usual site for venepuncture (drawing blood).',
    paths: [[['ra', 22.6, -34.5, 1.6], ['hu', 20.0, -30.0, 1.8], ['hu', 17.8, -28.0, 0.9]]] });
  add({ id: 'flexRet', kind: 'ligament', name: 'Flexor retinaculum (transverse carpal ligament)', r: 0.28,
    info: 'Strong fibrous band attached to the scaphoid tubercle & trapezium laterally and the pisiform & hook of hamate medially. Converts the carpal arch into the carpal tunnel, which carries the median nerve and the 9 long flexor tendons (4 FDS, 4 FDP, FPL).',
    clinical: 'Divided surgically in carpal-tunnel release.',
    paths: [[['ca', -1.6, 2.3, 1.35], ['ca', 0.2, 2.7, 1.55], ['ca', 2.2, 2.7, 1.35]], [['ca', -1.5, 3.1, 1.3], ['ca', 0.2, 3.2, 1.5], ['ca', 2.1, 3.2, 1.3]]] });
  add({ id: 'extRet', kind: 'ligament', name: 'Extensor retinaculum', r: 0.26,
    info: 'Band of deep fascia across the back of the wrist, divided by septa into 6 compartments: (1) APL, EPB; (2) ECRL, ECRB; (3) EPL; (4) ED, EI; (5) EDM; (6) ECU.',
    clinical: 'Compartment 1 → De Quervain tenosynovitis; compartment 3 → EPL rupture after Colles fracture.',
    paths: [[['ra', 25.8, -54.3, -1.2], ['ra', 24.5, -54.8, -3.2], ['ra', 22.5, -54.9, -3.3]], [['ul', 22.3, -54.6, -3.1], ['ul', 21.4, -54.4, -3.0], ['ul', 20.8, -54.2, -2.2]]] });

  window.NEURO = N;

  window.BONE_INFO = {
    clavicle: { name: 'Clavicle', type: 'Long bone (S-shaped)', desc: 'The only bony attachment of the upper limb to the trunk — a strut that holds the shoulder away from the chest. Medial two-thirds convex anteriorly, lateral third concave.', joints: 'Sternoclavicular (saddle) and acromioclavicular (plane) joints', attach: 'Deltoid, trapezius, pectoralis major, subclavius, sternocleidomastoid', clinical: 'Most commonly fractured bone, usually at the junction of the middle and lateral thirds.' },
    scapula: { name: 'Scapula', type: 'Flat bone', desc: 'Triangular bone gliding on the posterior thoracic wall (ribs 2–7). Key landmarks: spine & acromion, coracoid process, glenoid cavity, supraspinous / infraspinous / subscapular fossae, superior & inferior angles.', joints: 'Glenohumeral, acromioclavicular; scapulothoracic "joint" (functional)', attach: '17 muscles — including the whole rotator cuff, deltoid, trapezius, serratus anterior, rhomboids, biceps & triceps long heads', clinical: 'A shallow glenoid (only ~⅓ of the humeral head) makes the shoulder the most mobile — and most often dislocated — joint.' },
    humerus: { name: 'Humerus', type: 'Long bone', desc: 'Bone of the arm. Proximally: head, anatomical & surgical necks, greater & lesser tubercles with the intertubercular sulcus. Shaft: deltoid tuberosity, radial groove. Distally: medial & lateral epicondyles, trochlea (ulna), capitulum (radius).', joints: 'Glenohumeral (ball & socket), elbow (hinge)', attach: 'Rotator cuff, deltoid, pec major, lat dorsi, teres major, coracobrachialis, brachialis, triceps, common flexor & extensor origins', clinical: 'Nerves at risk: axillary (surgical neck), radial (mid-shaft), ulnar (medial epicondyle), median (supracondylar).' },
    ulna: { name: 'Ulna', type: 'Long bone', desc: 'Medial forearm bone; large proximally (olecranon, coronoid process, trochlear notch) and small distally (head, styloid). It is the stable bone of the forearm — the radius rotates around it.', joints: 'Humero-ulnar (hinge), proximal & distal radio-ulnar (pivot)', attach: 'Triceps, brachialis, anconeus, FCU, FDP, pronator quadratus, supinator, APL, EPL, EI', clinical: 'Olecranon bursitis ("student\'s elbow"); Monteggia fracture = proximal ulna fracture + radial head dislocation.' },
    radius: { name: 'Radius', type: 'Long bone', desc: 'Lateral forearm bone; small proximally (disc-shaped head) and wide distally where it forms most of the wrist joint. Its lateral bow lets it swing around the ulna in pronation.', joints: 'Humeroradial, proximal & distal radio-ulnar, radiocarpal (wrist)', attach: 'Biceps (radial tuberosity), supinator, pronator teres, pronator quadratus, FPL, brachioradialis, APL, EPB', clinical: 'Distal-radius (Colles) fracture after a fall on an outstretched hand — "dinner-fork" deformity. "Nursemaid\'s elbow" = radial head pulled out of the annular ligament in toddlers.' },
    sternum: { name: 'Sternum', type: 'Flat bone', desc: 'Manubrium, body and xiphoid process. The sternal angle (manubriosternal joint) marks the 2nd costal cartilage and the T4/T5 level.', joints: 'Sternoclavicular, sternocostal', attach: 'Pectoralis major, sternocleidomastoid, rectus abdominis', clinical: 'Sternal angle is the landmark for counting ribs.' },
    rib: { type: 'Flat bone', desc: 'Curved bone of the thoracic cage, articulating posteriorly with the vertebrae and anteriorly with costal cartilage.', attach: 'Serratus anterior (1–8), pectoralis minor (3–5), latissimus dorsi (lower ribs), intercostals', clinical: '' },
    cartilage: { type: 'Hyaline cartilage', desc: 'Costal cartilage — connects the ribs to the sternum and gives the chest wall elasticity for breathing.' },
    cervical: { type: 'Irregular bone', desc: 'Cervical vertebra — small body, transverse foramina, bifid spinous process. C7 (vertebra prominens) has the first easily palpable spinous process.', attach: 'Levator scapulae (C1–C4), trapezius, rhomboid minor (C7)' },
    thoracic: { type: 'Irregular bone', desc: 'Thoracic vertebra — heart-shaped body with costal facets for the ribs; long, downward-sloping spinous process.', attach: 'Trapezius, rhomboids, latissimus dorsi (T7–T12)' },
    lumbar: { type: 'Irregular bone', desc: 'Lumbar vertebra — large kidney-shaped body for weight-bearing.', attach: 'Latissimus dorsi via the thoracolumbar fascia' },
    scaphoid: { type: 'Short bone (proximal row)', desc: 'Boat-shaped; bridges the proximal and distal carpal rows. Floor of the anatomical snuffbox.', clinical: 'Most commonly fractured carpal bone; blood enters distally, so the proximal pole can undergo avascular necrosis.' },
    lunate: { type: 'Short bone (proximal row)', desc: 'Moon-shaped; sits in the middle of the proximal row against the radius.', clinical: 'Most commonly dislocated carpal bone (can compress the median nerve); Kienböck disease = avascular necrosis.' },
    triquetrum: { type: 'Short bone (proximal row)', desc: 'Pyramidal; articulates with the pisiform on its palmar surface.' },
    pisiform: { type: 'Sesamoid bone', desc: 'Pea-shaped sesamoid within the tendon of flexor carpi ulnaris. Origin of abductor digiti minimi.', clinical: 'Palpable landmark at the base of the hypothenar eminence; Guyon\'s canal lies just radial to it.' },
    trapezium: { type: 'Short bone (distal row)', desc: 'Forms the saddle-shaped carpometacarpal joint of the thumb, allowing opposition. Has a groove for the FCR tendon.', clinical: 'Thumb-base (CMC) arthritis is very common in older adults.' },
    trapezoid: { type: 'Short bone (distal row)', desc: 'Small wedge-shaped bone articulating with the 2nd metacarpal.' },
    capitate: { type: 'Short bone (distal row)', desc: 'Largest carpal bone, at the centre of the wrist; articulates with the 3rd metacarpal. Origin of adductor pollicis (oblique head).' },
    hamate: { type: 'Short bone (distal row)', desc: 'Wedge-shaped with a hook (hamulus) projecting into the palm. Articulates with the 4th and 5th metacarpals.', clinical: 'Hook-of-hamate fractures occur in golfers and batters; the ulnar nerve runs beside it.' },
    metacarpal: { type: 'Long bone', desc: 'Bone of the palm: base (proximal), shaft and head (knuckle). Gives origin to the interossei.', clinical: 'A "boxer\'s fracture" is a fracture of the 5th metacarpal neck.' },
    metacarpal1: { type: 'Long bone', desc: 'Shortest, thickest metacarpal. Its saddle joint with the trapezium allows flexion/extension, abduction/adduction and rotation (opposition).', attach: 'Opponens pollicis, APL, 1st dorsal interosseous', clinical: 'Bennett fracture = intra-articular fracture-dislocation of its base.' },
    phalanx: { type: 'Long bone', desc: 'Finger bone. Each finger has proximal, middle and distal phalanges; the thumb has only proximal and distal.', attach: 'FDS (middle phalanx), FDP (distal phalanx), extensor expansion, interossei & lumbricals (via the expansion)' },
  };
})();
