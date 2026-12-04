# Upper Limb 3D — Interactive Muscle Atlas

An interactive 3D atlas of the shoulder, arm, forearm and hand (left upper limb), built with three.js.

- **Click any muscle** for its origin, insertion, actions, innervation (with nerve roots), blood supply, a clinical correlation, a self-test, and automatically computed synergists and antagonists. Bones, nerves, arteries, veins and retinacula are clickable too.
- **Contract** any muscle (hold, pulse, or set the activation %) and watch the joints move. The muscle shortens, thickens and glows.
- **Movements**: 30+ movements (power grip, pinch, opposition, wrist and forearm motions, shoulder and scapula motions, throwing, drinking, push-ups, pull-ups). Uninvolved muscles fade out, and the active ones are labelled as prime movers, synergists, stabilisers or antagonists. Multi-phase movements step through each phase.
- **Pose**: drag any joint yourself and see which muscles would produce that pose.
- **Quiz**: name it, find it on the model, identify its action, or name its nerve supply.
- **Dissection depth**: peel away the superficial, intermediate and deep layers.
- **Forearm page** (`forearm.html`): only the 20 forearm muscles, with anterior/posterior compartment toggles, close-up views (anterior, posterior, radial, ulnar, elbow, wrist), auto-labels for the muscles you can see, and the hand/wrist/forearm/elbow movements.
- **Smart see-through menus**: panels turn see-through only where they overlap the arm or body, and stay solid over empty space. The strength is adjustable in Explore ("Menus see-through over the arm"). The arm also stays centred in whatever screen space the open panels leave free.
- **Full camera freedom** on both pages: drag to tumble the model in any direction (no fixed "up"), right-drag to pan, scroll to zoom toward the cursor (from whole-limb distance down to a few cm, close enough to see fibres). The *Head points ↑ ← → ↓* buttons lay the body out any way you like, ↺/↻ roll 90°, ⇄ Flip looks from the opposite side, and Q/E give a fine roll. The main light follows the camera, so every angle stays lit.

## Run locally

It's a static site. Serve the folder (ES modules need http://), for example:

```bash
python3 -m http.server 8765
```

Then open http://localhost:8765. It needs an internet connection to load three.js from the jsDelivr CDN.

## Accuracy note

The bones and muscles are procedural models laid out at real adult proportions (cm), with attachments placed on the correct bony landmarks. Muscle actions and innervations follow standard references (Moore's *Clinically Oriented Anatomy*, Gray's). The shapes are simplified: this is a learning tool, not a surgical reference.
