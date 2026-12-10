// The player's avatar: a small stylised figure built from primitives that wears what you have equipped at the Dressing Station
// (shirt, outer layer, hairstyle, accessories) and strikes the equipped pose. It stands in front of the vanity mirror in the club.
import * as THREE from 'three';

const SHIRT = { MR01: 0xefe9d8, MR02: 0x15151a, MR03: 0x6a1428, MR04: 0x4b5563 };
const OUTER = { MR05: 0x5a3a20, MR06: 0x0e5a40, MR07: 0x5a1020, MR08: 0x141c3a };
const SKIN = 0xd9a77e;

/** Arm joint angles per pose: [shoulder x, shoulder z, elbow x] for left and right (radians), plus what the right hand holds. */
const POSES = {
  default: { L: [0.05, 0.12, -0.15], R: [0.05, -0.12, -0.15], cue: null },
  MR15: { L: [0.1, 0.1, -0.25], R: [-0.25, -0.1, -0.9], cue: 'upright' },              // The Professional: composed, cue standing at the right hand
  MR16: { L: [-0.15, 0, -0.05, 1.0], R: [-0.15, 0, 0.05, -1.0], elbow: -1.35, cue: null },     // The Challenger: arms crossed (forearms level across the chest)
  MR17: { L: [0.35, -0.2, -1.2], R: [-0.3, -0.1, -0.6], cue: 'cane' },                    // The Gentleman: a hand in a pocket, the cue like a cane
  MR18: { L: [0.05, 0.12, -0.2], R: [-2.4, -0.3, -1.1], cue: 'shoulder' },                // The Showman: cue across the shoulders, arm up
};

export function buildAvatar() {
  const g = new THREE.Group(); g.name = 'avatar';
  const mat = (c, r = 0.7, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
  const mats = { shirt: mat(SHIRT.MR01), outer: mat(0x2a2430), skin: mat(SKIN, 0.6), hair: mat(0x2a1a10, 0.5), trousers: mat(0x14141a, 0.8), brass: mat(0xd4a94a, 0.3, 1), glove: mat(0x0c0c0c, 0.5), cue: mat(0x8a5a30, 0.4) };
  const add = (parent, geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); parent.add(o); return o; };
  // legs and shoes
  for (const s of [-1, 1]) { add(g, new THREE.CylinderGeometry(0.075, 0.065, 0.85, 14), mats.trousers, s * 0.1, 0.5, 0); add(g, new THREE.BoxGeometry(0.11, 0.07, 0.24), mat(0x0a0a0a, 0.4), s * 0.1, 0.04, 0.04); }
  // torso: shirt, with the outer layer as a slightly larger open front
  const torso = add(g, new THREE.CylinderGeometry(0.2, 0.15, 0.62, 20), mats.shirt, 0, 1.2, 0); torso.scale.z = 0.62;
  const outer = add(g, new THREE.CylinderGeometry(0.212, 0.162, 0.6, 20, 1, false, 0.5, Math.PI * 2 - 1.0), mats.outer, 0, 1.19, 0); outer.scale.z = 0.66; outer.rotation.y = Math.PI / 2 + 0.0;
  add(g, new THREE.BoxGeometry(0.04, 0.4, 0.02), mat(0x5a1428, 0.5), 0, 1.22, 0.135);             // tie
  add(g, new THREE.CylinderGeometry(0.045, 0.05, 0.1, 12), mats.skin, 0, 1.55, 0);                  // neck
  // head and hair
  const head = new THREE.Group(); head.position.set(0, 1.7, 0); g.add(head);
  add(head, new THREE.SphereGeometry(0.115, 24, 18), mats.skin, 0, 0, 0).scale.set(0.9, 1.08, 0.95);
  for (const s of [-1, 1]) add(head, new THREE.SphereGeometry(0.014, 8, 6), mat(0x1a1210), s * 0.04, 0.015, 0.105);
  const hairs = {
    swept: add(head, new THREE.SphereGeometry(0.122, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), mats.hair, 0, 0.02, -0.012),
    side: add(head, new THREE.SphereGeometry(0.124, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), mats.hair, 0.012, 0.03, -0.004),
    crop: add(head, new THREE.SphereGeometry(0.119, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.42), mats.hair, 0, 0.035, 0),
  };
  hairs.swept.rotation.x = -0.25; hairs.side.rotation.z = 0.18; hairs.side.scale.set(1, 0.95, 1.02);
  for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2, tuft = add(hairs.crop, new THREE.ConeGeometry(0.016, 0.04, 6), mats.hair, Math.cos(a) * 0.06, 0.1, Math.sin(a) * 0.06); tuft.rotation.set(Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3); }
  // arms: shoulder pivot, upper arm, elbow pivot, forearm and hand; accessories ride on the wrists
  const arms = {};
  for (const [side, sx] of [['L', -0.235], ['R', 0.235]]) {
    const sh = new THREE.Group(); sh.position.set(sx, 1.42, 0); g.add(sh);
    add(sh, new THREE.CylinderGeometry(0.048, 0.042, 0.3, 12), mats.shirt, 0, -0.15, 0);
    const el = new THREE.Group(); el.position.set(0, -0.3, 0); sh.add(el);
    add(el, new THREE.CylinderGeometry(0.042, 0.036, 0.28, 12), mats.shirt, 0, -0.14, 0);
    const hand = add(el, new THREE.SphereGeometry(0.04, 12, 10), mats.skin, 0, -0.3, 0);
    const cuff = add(el, new THREE.CylinderGeometry(0.044, 0.044, 0.025, 12), mats.shirt, 0, -0.27, 0);
    const link = add(el, new THREE.SphereGeometry(0.011, 8, 6), mats.brass, 0.044, -0.27, 0); const watch = add(el, new THREE.TorusGeometry(0.044, 0.007, 6, 16), mat(0xb8b8c0, 0.25, 1), 0, -0.24, 0); watch.rotation.x = Math.PI / 2;
    const glove = add(el, new THREE.SphereGeometry(0.044, 12, 10), mats.glove, 0, -0.3, 0);
    arms[side] = { sh, el, hand, link, watch, glove, cuff };
  }
  // the cue (held in the right hand in some poses)
  const cue = new THREE.Group(); g.add(cue); { const stick = add(cue, new THREE.CylinderGeometry(0.008, 0.014, 1.45, 10), mats.cue, 0, 0, 0); void stick; add(cue, new THREE.CylinderGeometry(0.0135, 0.0135, 0.18, 10), mat(0x1a1a1a, 0.6), 0, -0.64, 0); add(cue, new THREE.CylinderGeometry(0.0085, 0.0085, 0.012, 8), mat(0x3a78c0, 0.9), 0, 0.73, 0); }
  cue.visible = false;

  const api = {
    group: g,
    /** Wear what is equipped: { Shirt, 'Outer layer', Hairstyle, Accessory, Pose } (catalogue ids or null). */
    set(eq = {}) {
      mats.shirt.color.setHex(SHIRT[eq.Shirt] ?? SHIRT.MR01);
      const oc = OUTER[eq['Outer layer']]; outer.visible = true; mats.outer.color.setHex(oc ?? 0x2a2430);
      const hs = eq.Hairstyle === 'MR11' ? 'crop' : eq.Hairstyle === 'MR10' || !eq.Hairstyle ? 'side' : 'swept'; for (const [k, m] of Object.entries(hairs)) m.visible = k === hs;
      const acc = eq.Accessory;
      for (const a of Object.values(arms)) { a.link.visible = acc === 'MR12'; a.watch.visible = false; a.glove.visible = false; }
      if (acc === 'MR14') arms.L.watch.visible = true; if (acc === 'MR13') arms.L.glove.visible = true;
      api.pose(eq.Pose);
    },
    pose(id) {
      const p = POSES[id] || POSES.default;
      for (const side of ['L', 'R']) { const [sx, a, b, ey] = p[side]; arms[side].sh.rotation.set(sx, 0, p.elbow !== undefined ? a + b : a, 'YXZ'); arms[side].el.rotation.set(p.elbow !== undefined ? p.elbow : b, ey || 0, 0, 'YXZ'); }
      cue.visible = !!p.cue;
      if (p.cue === 'upright') { cue.position.set(0.3, 0.74, 0.12); cue.rotation.set(0, 0, 0); }
      else if (p.cue === 'cane') { cue.position.set(0.28, 0.74, 0.2); cue.rotation.set(0.08, 0, -0.04); }
      else if (p.cue === 'shoulder') { cue.position.set(0, 1.5, -0.08); cue.rotation.set(0, 0, Math.PI / 2 - 0.12); }
      g.rotation.z = id === 'MR16' ? 0 : 0; g.userData.pose = id || 'default';
    },
  };
  api.set({});
  return api;
}
