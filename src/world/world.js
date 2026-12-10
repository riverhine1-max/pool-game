// The world: renderer, lighting, post-processing and the camera director.
// One persistent room; the five named cameras are just positions inside it.

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { TABLE } from '../physics/table.js';
import { R } from '../physics/constants.js';
import { buildTable, planToThree } from './table3d.js';
import { BORDER } from './dims.js';
import { buildRoom, buildSignBoard, buildLamp, buildPickerProps } from './room.js';
import { buildVenue, applyTableTheme } from './venues.js';
import { arenaById, ARENAS } from './arenas.js';
import { newRack, newRack9, mulberry32, RACK_SEED_8, RACK_SEED_9 } from '../rules/rack.js';
import { Balls3D, Cue3D, CUE_LEN } from './balls3d.js';
import { ballTexture, setBallSet } from './textures.js';
import { VIEWS } from './views.js';
import { buildCampaignWall } from './campaignwall.js';
import { buildMidnightRail, GRAND } from './midnightrail.js';
import { buildTrophyRoom } from './trophyroom.js';
import { PORTRAITS } from '../campaign/portraits.js';


/** A small imaginary room (warm lamp panels on a dark shell) baked to a PMREM for reflections. */
export function buildEnvironment(renderer) {
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x0a1210);
  env.add(new THREE.Mesh(new THREE.BoxGeometry(14, 6, 14), new THREE.MeshBasicMaterial({ color: 0x0b1614, side: THREE.BackSide })));
  const panel = (w, h, x, y, z, ry, rx, c) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c) })); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); env.add(m); };
  panel(3.2, 1.6, -1.6, 2.9, -1.2, 0, Math.PI / 2, [14, 9.5, 5]);
  panel(3.2, 1.6, 1.6, 2.9, -1.2, 0, Math.PI / 2, [14, 9.5, 5]);
  panel(2.5, 1.2, 0, 2.9, 2.6, 0, Math.PI / 2, [6, 4.2, 2.4]);
  panel(5, 2.2, 6.8, 1.4, 0, -Math.PI / 2, 0, [2.2, 1.7, 1.0]);
  panel(4, 1.5, -6.8, 1.4, 1, Math.PI / 2, 0, [1.4, 1.1, 0.6]);
  const pm = new THREE.PMREMGenerator(renderer);
  const tex = pm.fromScene(env, 0.03).texture;
  pm.dispose();
  return tex;
}

/** Camera views inside the Trophy Room (the hall is its own space, so the billiards room is hidden while one is on). */
export const inTrophy = (n) => typeof n === 'string' && n.startsWith('troom');
/** The hall is drawn from the door in the west wall onward (it is joined to the billiards room, so the room stays drawn too). */
export const inClub = (n) => typeof n === 'string' && n.startsWith('mr');
const showHall = (n) => inTrophy(n) || n === 'trophyDoor';
/** Other easings for moves that are chained into one: 'in' only speeds up (no stop at the end), 'out' only slows down (no stop at the start). */
const EASES = { in: (t) => Math.pow(t, 1.7), out: (t) => 1 - Math.pow(1 - t, 1.7) };
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);   // gentle in and out
const V3 = (a) => new THREE.Vector3(...a);

export class World {
  constructor() {
    this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.lowFx = new URLSearchParams(location.search).get('fx') === 'low';
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = !this.lowFx;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.canvas = this.renderer.domElement;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050807);

    this._environment();
    this._lights();

    this.venues = { walnut: buildRoom() };
    this.scene.add(this.venues.walnut.group);
    this.room = this.venues.walnut; this.arena = arenaById('walnut');
    this.table = buildTable(); this.scene.add(this.table);
    this.calm = { lights: false, crowd: false, flash: 1 };       // Settings > Display > Calm Mode
    this.balls = new Balls3D(); this.scene.add(this.balls.group);
    this.cue = new Cue3D('maple'); this.scene.add(this.cue.group); this.cue.group.visible = false;
    this._props();

    this.persp = new THREE.PerspectiveCamera(40, 16 / 9, 0.02, 80);
    this.ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 40);
    this.camera = this.persp;
    this.overhead = { halfW: 1.5, halfH: 0.85, cx: 0, cz: 0 };   // set by setOverheadFrame()

    this.quality = this._initialQuality();
    this.state = { view: 'menu', cur: this._viewState('menu'), anim: null };
    this._applyCamera(this.state.cur);

    this.composer = null;
    this.bokeh = null;
    this.dofOn = true;
  }

  /** Build a venue the first time it is needed (they are all built while the loading screen shows). */
  ensureVenue(id) {
    if (!this.venues[id]) { const v = buildVenue(id); v.emit = (k) => { if (this.room === v && this.onVenueEvent) this.onVenueEvent(k); }; v.group.visible = false; this.venues[id] = v; this.scene.add(v.group); this._fitArt(v); }
    return this.venues[id];
  }

  /** Move the game into one of the four rooms: its table skin, its walls, its floor painting. */
  setArena(id) {
    const arena = arenaById(id); const v = this.ensureVenue(arena.id);
    for (const [k, venue] of Object.entries(this.venues)) venue.group.visible = k === arena.id;
    this.room = v; this.arena = arena;
    applyTableTheme(this.table, arena, this.clothOverride, this.tableLook);
    this.lightPresets.room.color = this.lightPresets.gameplay.color = arena.keyColor;
    if (this.state && !this.state.anim) this._stage(this.state.view);
    else if (this.state && this.state.anim) this.state.anim.lb = this._lightFor(this.state.view);      // swapped mid-move: the move now ends in this room's light
    this._syncFloor();
  }

  /** Put an earned table cloth ([r, g, b]) on the table in every room, or null to go back to each room's own. */
  setCloth(rgb) { this.clothOverride = rgb || null; if (this.arena) applyTableTheme(this.table, this.arena, this.clothOverride, this.tableLook); }
  /** Earned rail and hardware looks ({ rail, hardware } as the arena fields, either may be null for the room's own). */
  setTableLook(look) { this.tableLook = look || null; if (this.arena) applyTableTheme(this.table, this.arena, this.clothOverride, this.tableLook); }
  /** An earned object-ball set ('classic' | 'neon' | 'jewel' | 'pastel'), applied to the match balls and the menu and results balls. */
  setBallSet(name, style = 'off') {
    if (!setBallSet(name)) return;
    this.balls.setStyle(style);
    for (const [m, id] of [[this.menuBalls.one, 1], [this.menuBalls.nine, 9], [this.resultBalls.eight, 8], [this.resultBalls.nine, 9], [this.menuEight, 8], [this.loadBall, 8]]) { m.material.map = ballTexture(id, style); m.material.needsUpdate = true; }
  }
  /** The chalk colour (a hex) shows on the cue tip. */
  setChalk(hex) { for (const c of [this.cue, this.displayCue, this.resultCue]) c.setTipColor(hex); }

  /** Render each arena's entrance shot once, as card art for the Choose Difficulty screen. */
  snapshotArenas({ mode = '8ball', view = 'entrance', w = window.innerWidth, h = window.innerHeight } = {}) {
    const out = {}, keep = { arena: this.arena.id, view: this.state.view, w: this.width, h: this.height, dpr: this._baseDpr };
    const keepAnim = this.state.anim; this.state.anim = null;
    const rack = mode === '9ball' ? newRack9(TABLE, mulberry32(RACK_SEED_9), { trackOrientation: true }) : newRack(TABLE, mulberry32(RACK_SEED_8), { trackOrientation: true });
    for (const a of ARENAS) {
      this.setArena(a.id); this.cut(view); this.setSize(w, h, 1);
      this.balls.sync(rack, {}); this.balls.group.visible = true; this.room.dress.visible = true;
      this.render();
      const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(this.canvas, 0, 0, w, h);
      out[a.id] = c.toDataURL('image/jpeg', 0.9);
    }
    this.setArena(keep.arena); this.cut(keep.view); this.state.anim = keepAnim;
    if (keep.w) this.setSize(keep.w, keep.h, keep.dpr);
    return out;
  }

  /** Cinematic views show the real floor; the overhead shows the painted strip (faded in on landing). */
  _syncFloor(artOpacity) {
    const v = this.room; if (!v) return;
    const gp = this.state && this.state.view === 'gameplay';
    const op = artOpacity != null ? artOpacity : (gp && !this.state.anim ? 1 : 0);
    v.art.visible = op > 0.001; v.art.material.opacity = op;
    v.floorBase.visible = op < 0.999;
  }

  /** Compile every shader up front so no view hitches the first time it is shown. */
  warmUp() {
    const was = [];
    this.scene.traverse((o) => { if (o.visible === false) { was.push(o); o.visible = true; } });
    try { this.renderer.compile(this.scene, this.persp); } catch (e) { /* ignore */ }
    for (const o of was) o.visible = false;
    this._stage(this.state.view);
  }

  // -------------------------------------------------------------------------------- quality

  /**
   * 3 = full (MSAA, bloom, depth of field, 2x pixels), 2 = no bloom / lighter shadows / 1.5x pixels,
   * 1 = straight render, 1x pixels. ?q=1..3 forces a tier; otherwise the game steps down by itself
   * if frames run slow.
   */
  _initialQuality() {
    const q = Number(new URLSearchParams(location.search).get('q'));
    if (this.lowFx) return 1;
    if (q >= 1 && q <= 3) { this.auto = false; return q; }
    this.auto = true;
    // weaker devices start one step down (phones and small laptops) instead of discovering it by stuttering first
    const cores = navigator.hardwareConcurrency || 8, mem = navigator.deviceMemory || 8;
    const touch = matchMedia && matchMedia('(pointer: coarse)').matches;
    return cores <= 4 || mem <= 4 || (touch && cores <= 6) ? 2 : 3;
  }
  get tier() { return { 3: { dpr: 2, msaa: 4, shadow: 2048, bloom: true }, 2: { dpr: 1.5, msaa: 4, shadow: 1024, bloom: false }, 1: { dpr: 1, msaa: 0, shadow: 1024, bloom: false } }[this.quality]; }
  setQuality(q) {
    if (q === this.quality) return;
    this.quality = q;
    const key = this.lights.key;
    key.shadow.mapSize.set(this.tier.shadow, this.tier.shadow);
    if (key.shadow.map) { key.shadow.map.dispose(); key.shadow.map = null; }
    if (this.width) this.setSize(this.width, this.height, this._baseDpr);
    this.onQuality && this.onQuality(q);
  }

  // -------------------------------------------------------------------------------- set-up

  _environment() {
    this.scene.environment = buildEnvironment(this.renderer);
    this.scene.environmentIntensity = 0.22;
  }

  _lights() {
    const key = new THREE.SpotLight(0xffe2c0, 6, 12, Math.PI / 3.4, 0.85, 1.6);
    key.position.set(-0.55, 1.7, -0.4); key.target.position.set(0.1, 0, 0);
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.01; key.shadow.radius = 5; key.shadow.camera.near = 0.5; key.shadow.camera.far = 6;
    this.scene.add(key, key.target);
    const fill = new THREE.PointLight(0xffe0b0, 0.9, 9, 1.3); fill.position.set(0, 2.4, 0.2);
    const hemi = new THREE.HemisphereLight(0x6a7a84, 0x1c0f08, 0.14);
    this.scene.add(fill, hemi);
    this.lights = { key, fill, hemi };
    // one coloured point light that powers flash (an explosion lights the whole table orange); it always exists, at zero, so no shader ever recompiles when it fires
    this.fxLight = new THREE.PointLight(0xffa040, 0, 2.6, 1.4); this.fxLight.position.set(0, 0.35, 0); this.scene.add(this.fxLight); this._pulse = null;
    this.lightPresets = {
      room: { key: 4, fill: 0.5, hemi: 0.12, env: 0.2, color: 0xfff1e6 },
      gameplay: { key: 5, fill: 2.8, hemi: 0.22, env: 0.35, color: 0xfff6ec },
    };
    this.lightNow = { ...this.lightPresets.room };
  }

  /** Props that exist only for the cinematic views (menu balls, display cue, results ball). */
  _props() {
    this.props = new THREE.Group(); this.props.name = 'props'; this.scene.add(this.props);
    const geo = new THREE.SphereGeometry(R, 96, 72); geo.rotateY(Math.PI / 2);
    const ball = (id) => { const m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ map: ballTexture(id), roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.25 })); m.castShadow = true; m.receiveShadow = true; return m; };
    this.menuBalls = { one: ball(1), nine: ball(9) };
    this.resultBalls = { eight: ball(8), nine: ball(9) };
    this.menuEight = ball(8);                      // the black 8 resting in the pocket nearest the menu camera: always there on the menu screens, whatever the last match was
    this.resultKind = 8; this._resultsShown = true; this.resultsFlip = true;      // the black 8 always rests at the pocket nearest the menu camera from the first launch (a match result moves it to the pocket that ended the match)
    this.displayCue = new Cue3D('maple');
    this.resultCue = new Cue3D('maple');
    this.props.add(this.menuBalls.one, this.menuBalls.nine, this.menuEight, this.resultBalls.eight, this.resultBalls.nine, this.displayCue.group, this.resultCue.group);
    this.loadBall = ball(8); this.loadBall.visible = false; this.props.add(this.loadBall);
    this.loadLamp = buildLamp({ radius: 0.25, height: 0.2, drop: 2.7, glow: 1.0 }); this.loadLamp.visible = false; this.props.add(this.loadLamp);
    this.loadLamp.userData.glow[0].material.color.setRGB(1.0, 0.66, 0.26);       // a warm amber glow inside the shade
    this.pickerProps = buildPickerProps(); this.pickerProps.visible = false; this.props.add(this.pickerProps);
    this.board = buildSignBoard(); this.board.visible = false; this.scene.add(this.board);
    this.dailyBoard = buildSignBoard(); this.dailyBoard.visible = false; this.dailyBoard.position.set(4.2, 0.93, -2.65); this.scene.add(this.dailyBoard);
    this.dailyBoard.traverse((o) => { if (o.material && o.material.clearcoat !== undefined) { o.material.clearcoat = 0.04; o.material.roughness = 0.7; } });       // no hot reflections of the sconces on this board
    this.campaign = buildCampaignWall(PORTRAITS); this.venues.walnut.dress.add(this.campaign.group);       // the campaign wall belongs to the walnut room (the room behind every menu)
    this.careerBoard = buildSignBoard(); this.careerBoard.visible = false; this.careerBoard.rotation.y = Math.PI / 2; this.careerBoard.position.set(-5.165, 0.93, 0); this.careerBoard.userData.facing = 'east'; this.scene.add(this.careerBoard);
    this.careerBoard.traverse((o) => { if (o.material && o.material.clearcoat !== undefined) { o.material.clearcoat = 0.04; o.material.roughness = 0.7; } });
    this._placeProps();
  }

  /**
   * Light on the cloth: a warm pool in the middle falling away to soft darkness at the cushions, as if the lamps hung over the middle of the table.
   * One transparent plane painted from a small gradient, so it costs nothing, and it is part of the table in every view.
   */
  _feltLight() {
    const W = 256, H = 128, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), img = g.createImageData(W, H);
    const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const nx = (x / (W - 1) - 0.5) * 2, ny = (y / (H - 1) - 0.5) * 2, d = Math.hypot(nx, ny * 1.05);
      const dark = 0.28 * sm(0.45, 1.15, d), warm = 0.075 * (1 - sm(0.0, 0.7, d));
      const i = (y * W + x) * 4, useDark = dark > warm;
      img.data[i] = useDark ? 0 : 255; img.data[i + 1] = useDark ? 0 : 236; img.data[i + 2] = useDark ? 0 : 190; img.data[i + 3] = Math.round(255 * Math.max(dark, warm) + (Math.random() - 0.5) * 1.5);
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(TABLE.L - 0.1, TABLE.W - 0.1), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false }));
    m.rotation.x = -Math.PI / 2; m.position.y = 0.0016; m.renderOrder = 1; m.name = 'felt-light';
    this.scene.add(m);
  }

  _placeProps() {
    const P = VIEWS.props;
    this.menuBalls.one.scale.setScalar(P.menuBallScale); this.menuBalls.nine.scale.setScalar(P.menuBallScale);
    this.menuBalls.one.position.set(...P.menuOne); this.menuBalls.one.quaternion.setFromEuler(new THREE.Euler(...P.menuOneRot));
    this.menuBalls.nine.position.set(...P.menuNine); this.menuBalls.nine.quaternion.setFromEuler(new THREE.Euler(...P.menuNineRot));
    this.board.position.set(...P.board);
    this.loadBall.scale.setScalar(P.loadBallScale); this.loadBall.position.set(...P.loadBall); this.loadBall.quaternion.setFromEuler(new THREE.Euler(0.1, 0.18, 0.04, 'YXZ'));
    this.loadLamp.position.set(...P.loadLamp);
    this._placeCue();
    this.resultBalls.eight.scale.setScalar(P.resultBallScale || 1); this.resultBalls.nine.scale.setScalar(P.resultBallScale || 1);
    const flip = this.resultsFlip ? -1 : 1;                 // 180 degrees about Y
    const rot = (a) => [a[0] * flip, a[1], a[2] * flip];
    const yaw = this.resultsFlip ? Math.PI : 0;
    for (const b of [this.resultBalls.eight, this.resultBalls.nine]) {
      b.position.set(...rot(P.resultBall));
      if (P.resultBallFace) b.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), V3(rot(P.resultBallFace)).normalize());   // number toward the lens
      else b.quaternion.setFromEuler(new THREE.Euler(P.resultBallRot[0], P.resultBallRot[1] + yaw, P.resultBallRot[2], 'YXZ'));
    }
    { const m8 = this.menuEight, F = -1, rr = (a) => [a[0] * F, a[1], a[2] * F];                         // the menu 8 sits where the results 8 does when the match ends at the near pocket, fixed
      m8.scale.setScalar(P.resultBallScale || 1); m8.position.set(...rr(P.resultBall));
      if (P.resultBallFace) m8.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), V3(rr(P.resultBallFace)).normalize()); else m8.quaternion.setFromEuler(new THREE.Euler(P.resultBallRot[0], P.resultBallRot[1] + Math.PI, P.resultBallRot[2], 'YXZ')); }
    const rc = this.resultCue.group;
    rc.position.set(...rot(P.resultCueTip)); rc.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), V3(rot(P.resultCueDir)).normalize());
  }

  /** The display cue lies on the table at one fixed pose for the menu, the names screen, the career screen and the collection. Only the camera moves. */
  _placeCue() {
    const P = VIEWS.props, c = this.displayCue.group;
    c.position.set(...P.cueTip); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), V3(P.cueDir).normalize());
  }

  /** Equip a cue: used in play and in the results shot (the collection screen previews separately). */
  setCueFinish(id) { this.cue.setFinish(id); this.resultCue.setFinish(id); this.displayCue.setFinish(id); }

  /** Dress the results shot: the 8 or the 9, beside the pocket the match was won in. */
  setResults({ kind = 8, pocket = 4 } = {}) {
    this.resultKind = kind; this._resultsShown = true;
    const p = TABLE.pockets[pocket == null ? 4 : pocket];
    this.resultsFlip = p && p.x < TABLE.L / 2;           // the far end of the table is a half-turn round the room
    this._placeProps();
  }

  // -------------------------------------------------------------------------------- sizing

  setSize(width, height, baseDpr) {
    this._baseDpr = baseDpr;
    const dpr = Math.min(baseDpr, this.tier.dpr);
    this.width = width; this.height = height; this.dpr = dpr;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    this.canvas.style.width = width + 'px'; this.canvas.style.height = height + 'px';
    this.persp.aspect = width / height; this.persp.updateProjectionMatrix();
    if (this.composer) this.composer.dispose();
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    if (this.quality === 1) { this.composer = null; this.renderPass = null; this.bokeh = null; return; }
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: this.tier.msaa });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.setPixelRatio(dpr); this.composer.setSize(width, height);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.bokeh = new BokehPass(this.scene, this.camera, { focus: 1, aperture: 0.0002, maxblur: 0.01 });
    this.bloom = new UnrealBloomPass(new THREE.Vector2(width, height), 0.22, 0.4, 1.05);
    this.output = new OutputPass();
    this.composer.addPass(this.renderPass); this.composer.addPass(this.bokeh); this.composer.addPass(this.bloom); this.composer.addPass(this.output);
    this._syncPasses();
  }

  /**
   * The overhead gameplay frame, in table metres: where the table sits inside the screen.
   * `view` is the 2D mapping (px per metre and the pixel position of the table origin) so the
   * orthographic camera and the 2D overlay agree to the pixel.
   */
  /** Size and place a venue's background picture: the table sits on its marked spot, and the picture is scaled up if needed to cover the whole screen. */
  _fitArt(v) {
    const o = this.overhead, m = v && v.bgMeta; if (!m || !o || o.left === undefined) return;
    const pxm = m.tw / (TABLE.L + 2 * BORDER);                        // picture pixels per metre
    const Wm = 1536 / pxm, Hm = 1024 / pxm;
    const cE = (768 - m.cx) / pxm, cN = (m.cy - 512) / pxm;           // plane centre, table-centred metres (east, north)
    const edges = [[o.left, cE - Wm / 2], [o.right, cE + Wm / 2], [o.top, cN + Hm / 2], [o.bottom, cN - Hm / 2]];
    let f = 1; for (const [need, have] of edges) if (Math.abs(have) > 1e-6 && need / have > f) f = need / have;
    f *= 1.01;
    v.art.scale.set(Wm * f, Hm * f, 1); v.art.position.set(cE * f, v.art.position.y, -cN * f);
  }

  setOverheadFrame(view) {
    const { s, width, height } = view;
    const L = TABLE.L, W = TABLE.W;
    const wx = (px) => view.worldX(px) - L / 2, wy = (py) => view.worldY(py) - W / 2;   // table-centred metres (y = north)
    this.overhead = { left: wx(0), right: wx(width), top: wy(0), bottom: wy(height), s };
    for (const v of Object.values(this.venues)) this._fitArt(v);
    if (this.state && this.state.view === 'gameplay' && !this.state.anim) this._applyCamera(this._viewState('gameplay'));
  }

  // -------------------------------------------------------------------------------- views

  _viewState(name) {
    const v = VIEWS[name];
    if (name === 'gameplay') {
      const o = this.overhead;
      const H = o ? (o.top - o.bottom) : 1.6;
      const cx = o ? (o.left + o.right) / 2 : 0, cz = o ? -(o.top + o.bottom) / 2 : 0;   // three Z = -north
      const fov = 3, D = H / (2 * Math.tan((fov * Math.PI) / 360));
      return { pos: new THREE.Vector3(cx, D, cz), target: new THREE.Vector3(cx, 0, cz), fov, up: new THREE.Vector3(0, 0, -1), focus: 5, aperture: 0, maxblur: 0, dof: false, ortho: true };
    }
    if (name === 'aim3d') {
      // behind the cue ball, a little above the cloth, looking down the aim line: the ball and the cue stay in the bottom of the frame
      const p = this._aimPose || { x: TABLE.L * 0.25, y: TABLE.W / 2, angle: 0 };
      const c = planToThree(p.x, p.y, R), ahead = planToThree(p.x + Math.cos(p.angle), p.y + Math.sin(p.angle), R).sub(c).setY(0).normalize();
      const tune = this._aim3dTune || (this._aim3dTune = { h: 0.215, d: 0.52 });
      const pos = c.clone().addScaledVector(ahead, -tune.d).add(new THREE.Vector3(0, tune.h, 0));
      const target = c.clone().addScaledVector(ahead, 0.95); target.y = R * 0.4;
      return { pos, target, fov: 44, up: new THREE.Vector3(0, 1, 0), focus: 1.2, aperture: 0, maxblur: 0, dof: false, ortho: false, roll: 0 };
    }
    const flip = name === 'results' && this.resultsFlip ? -1 : 1;
    const fl = (a) => [a[0] * flip, a[1], a[2] * flip];
    let fov = v.fov;
    if (name === 'campaign' && this.width && this.height) fov = Math.max(fov, (2 * Math.atan(Math.tan(48 * Math.PI / 180) / (this.width / this.height)) * 180) / Math.PI);       // the whole wall stays in the picture on squarer screens: the horizontal view never narrows below what 16:9 gives
    return { pos: V3(fl(v.pos)), target: V3(fl(v.target)), fov, up: new THREE.Vector3(0, 1, 0), focus: v.focus, aperture: v.aperture, maxblur: v.maxblur, dof: true, ortho: false, roll: v.roll || 0 };
  }

  /** The pendant lamps over the main table melt away while the camera is on the campaign wall (they would hang in front of it) and come back after. */
  _tickLamps(dt) {
    const hang = this.venues.walnut && this.venues.walnut.hanging; if (!hang) return;
    const to = this.state.anim && this.state.anim.to, onWall = (this.state.view || '').startsWith('campaign') || (!!to && to.startsWith('campaign'));
    const want = onWall ? 0 : 1; if (this._lampA == null) this._lampA = 1;
    this._lampA += (want - this._lampA) * (1 - Math.exp(-Math.min(dt, 0.2) * 2.6));
    const a = Math.abs(this._lampA - want) < 0.004 ? want : this._lampA;
    if (a === this._lampApplied) return; this._lampApplied = a;
    for (const l of hang) l.traverse((m) => { if (m.material && !m.isLight) { const mats = Array.isArray(m.material) ? m.material : [m.material]; for (const mt of mats) { if (mt.userData.baseOp == null) mt.userData.baseOp = mt.opacity; mt.transparent = a < 0.999 || mt.userData.baseOp < 1; mt.opacity = mt.userData.baseOp * a; } } });
    for (const l of hang) l.visible = a > 0.01;
  }

  _applyCamera(st) {
    const useOrtho = st.ortho && !st.anim;
    if (useOrtho) {
      const o = this.overhead;
      const hw = (o.right - o.left) / 2, hh = (o.top - o.bottom) / 2;
      this.ortho.left = -hw; this.ortho.right = hw; this.ortho.top = hh; this.ortho.bottom = -hh;
      this.ortho.position.set((o.left + o.right) / 2, 12, -(o.top + o.bottom) / 2);
      this.ortho.up.set(0, 0, -1);
      this.ortho.lookAt((o.left + o.right) / 2, 0, -(o.top + o.bottom) / 2);
      this.ortho.updateProjectionMatrix(); this.ortho.updateMatrixWorld();
      this.camera = this.ortho;
    } else {
      this.persp.near = 0.02; this.persp.position.copy(st.pos); this.persp.up.copy(st.up); this.persp.fov = st.fov; this.persp.lookAt(st.target);
      if (st.roll) this.persp.rotateZ(st.roll);
      this.persp.updateProjectionMatrix(); this.persp.updateMatrixWorld();
      this.camera = this.persp;
    }
    this._syncPasses(st);
  }

  _syncPasses(st = this.state && this.state.cur) {
    if (!this.renderPass) return;
    this.renderPass.camera = this.camera;
    this.bokeh.camera = this.camera;
    const on = st && st.dof && !this.camera.isOrthographicCamera;
    this.bokeh.enabled = !!on;
    this.bloom.enabled = this.tier.bloom && !(st && st.ortho && !this.state.anim);   // the playing surface stays crisp
    if (on) {
      this.bokeh.uniforms['focus'].value = st.focus;
      this.bokeh.uniforms['aperture'].value = st.aperture;
      this.bokeh.uniforms['maxblur'].value = st.maxblur;
    }
  }

  /** Show only what belongs to the current view. */
  /** Light settings for a view: the shared preset plus any `light` override in views.js. */
  _lightFor(name) {
    const base = { kp: [-0.55, 1.7, -0.4], kt: [0.1, 0, 0], ...this.lightPresets[name === 'gameplay' ? 'gameplay' : 'room'] };
    const o = VIEWS[name] && VIEWS[name].light;
    return o ? { ...base, ...o } : base;
  }

  /** Ease between two light settings (intensities, colour and where the key light sits), so lighting never jumps during a move. */
  _lerpLights(la, lb, e) {
    const m = (x, y) => x + (y - x) * e, v = (a, b) => a.map((q, i) => m(q, b[i]));
    const c = new THREE.Color(la.color).lerp(new THREE.Color(lb.color), e);
    return { key: m(la.key, lb.key), fill: m(la.fill, lb.fill), hemi: m(la.hemi, lb.hemi), env: m(la.env, lb.env), color: c.getHex(), kp: v(la.kp || lb.kp, lb.kp), kt: v(la.kt || lb.kt, lb.kt) };
  }

  _applyLights(l) {
    this.lightNow = l;
    if (l.kp) { this.lights.key.position.set(...l.kp); this.lights.key.target.position.set(...l.kt); this.lights.key.target.updateMatrixWorld(); }
    this.lights.key.intensity = l.key; this.lights.fill.intensity = l.fill; this.lights.hemi.intensity = l.hemi;
    this.scene.environmentIntensity = l.env; this.lights.key.color.setHex(l.color);
  }

  /** Show what belongs to the view; during a camera move, the props of both the view being left and the one being entered. */
  _stage(name, from = null) {
    const has = (...n) => n.includes(name) || (from != null && n.includes(from));
    if (this.trophyRoom) this.trophyRoom.group.visible = showHall(name) || (from != null && showHall(from));
    if (this.club) this.club.group.visible = inClub(name) || (from != null && inClub(from)) || !!this._clubForce || !!this._clubMatch;
    if (this._clubMatch) this.room.group.visible = false;          // a match in the club is played in the club: the upstairs hall is out of the picture
    this.balls.group.visible = has('gameplay', 'entrance', 'card', 'aim3d');
    this.cue.group.visible = has('gameplay', 'aim3d') && !!this._cueWanted;
    if (this.aimGuide) this.aimGuide.visible = has('aim3d');
    this.menuBalls.one.visible = this.menuBalls.nine.visible = has('menu', 'menuStart', 'players', 'career', 'cues');
    this.loadBall.visible = this.loadLamp.visible = has('loading');
    this.pickerProps.visible = has('picker');
    this.displayCue.group.visible = has('cues', 'menu', 'menuStart', 'players', 'career');
    // the menu screens always show the same black 8 in the same pocket; the ball that ended a match (the 8 or the 9) belongs to the results shot only
    this.menuEight.visible = has('menu', 'menuStart', 'players', 'career', 'cues');
    this.resultBalls.eight.visible = has('results') && this.resultKind !== 9;
    this.resultBalls.nine.visible = has('results') && this.resultKind === 9;
    this.resultCue.group.visible = has('results');
    this.board.visible = has('select');
    this.dailyBoard.visible = has('daily');
    this.careerBoard.visible = has('career');
  }

  /** Snap straight to a view. */
  cut(name) {
    this._setCeilings(true);
    for (const v of Object.values(this.venues)) if (v.fades) for (const f of v.fades) f.traverse((m) => { if (m.material) m.material.opacity = m.userData.baseOpacity == null ? 1 : m.userData.baseOpacity; });
    this._restoreFade();
    this.room.dress.visible = name !== 'gameplay';
    this.state = { view: name, cur: this._viewState(name), anim: null };
    this._stage(name);
    this._applyLights(this._lightFor(name));
    this._applyCamera(this.state.cur);
    this._syncFloor();
  }

  /**
   * Glide to a named view. Resolves when the camera has settled. Moving into the overhead
   * gameplay view is a dolly-zoom: the lens narrows while the camera rises, so by the end the
   * perspective frame is indistinguishable from the orthographic one, and the hand-over is exact.
   */
  goTo(name, { duration = 0.8, orbit = false, via = null, viaTarget = null, ease: easeKind = null } = {}) {
    return new Promise((resolve) => {
      const from = { pos: this.camera === this.ortho ? this._viewState('gameplay').pos.clone() : this.persp.position.clone(), target: null, st: this.state.cur };
      const a = this.state.cur, b = this._viewState(name);
      const d = Math.max(0.001, duration);
      const out = orbit && a.ortho && !b.ortho;      // leaving the overhead on a reverse orbit (the win / lose shot)
      if (!out) { this._dressFade(1); this.room.dress.visible = true; }       // keep the room until the overhead camera has landed
      this._stage(name, this.state.view);
      this._leaving = null;
      if (!out && !(b.ortho && !a.ortho)) {
        // props that belong only to the view being left (the winning ball and cue, the menu balls...) dissolve during the move instead of vanishing when it ends
        const pr = [this.menuBalls.one, this.menuBalls.nine, this.menuEight, this.displayCue.group, this.resultBalls.eight, this.resultBalls.nine, this.resultCue.group];
        const during = pr.filter((o) => o.visible); this._stage(name); const stays = new Set(pr.filter((o) => o.visible)); this._stage(name, this.state.view);
        this._leaving = during.filter((o) => !stays.has(o));
      }
      if (out) {
        // the view's own props (menu balls, display cue, the winning ball and cue) arrive late in the move, so none of them sits on the overhead table
        const pr = [this.menuBalls.one, this.menuBalls.nine, this.menuEight, this.displayCue.group, this.resultBalls.eight, this.resultBalls.nine, this.resultCue.group];
        this._outProps = pr.filter((o) => o.visible).map((o) => ({ o, s: o.scale.clone() }));
        for (const o of pr) o.visible = false;
        this._setCeilings(false);
      }
      this.state = { view: name, cur: a, anim: { from: this.state.view, to: name, a: this._snapshot(a), b, t: 0, d, start: performance.now(), resolve, la: { ...this.lightNow, kp: this.lights.key.position.toArray(), kt: this.lights.key.target.position.toArray() }, lb: this._lightFor(name) } };
      // `via` / `viaTarget` is either one point (a quadratic bend) or a list of points: the camera (or its look-at) then runs along one smooth
      // curve through all of them, so a long move with several turns is a single unbroken motion
      const multi = (v) => Array.isArray(v) && Array.isArray(v[0]);
      const an0 = this.state.anim;
      if (via && multi(via)) an0.pathP = new THREE.CatmullRomCurve3([an0.a.pos.clone(), ...via.map((q) => new THREE.Vector3(...q)), b.pos.clone()], false, 'centripetal');
      else if (via) an0.via = new THREE.Vector3(...via);
      if (viaTarget && multi(viaTarget)) an0.pathT = new THREE.CatmullRomCurve3([an0.a.target.clone(), ...viaTarget.map((q) => new THREE.Vector3(...q)), b.target.clone()], false, 'centripetal');
      else if (viaTarget) an0.viaT = new THREE.Vector3(...viaTarget);                 // the look-at point swings through this one too, so the camera turns round smoothly
      if (easeKind) this.state.anim.easeFn = EASES[easeKind];        // the camera curves through this point instead of cutting straight across
      if (b.ortho && !a.ortho) {
        // Into the overhead: orbit up over the table while the lens narrows, keeping the table framed the whole way,
        // so the perspective view converges on the orthographic one with no jump (and never leaves the room's walls).
        const Ta = a.target.clone(), A = a.pos.clone(), da = A.distanceTo(Ta);
        this.state.anim.orbit = { Ta, Tb: b.target.clone(), dirA: A.sub(Ta).normalize(), da, fa: a.fov, fb: b.fov, ha: 2 * da * Math.tan((a.fov * Math.PI) / 360), H: (this.overhead.top - this.overhead.bottom) || 1.6, upA: a.up.clone(), upB: b.up.clone() };
        this._setCeilings(false);
      } else if (out) {
        // Out of the overhead: the same orbit run backwards. The camera starts straight above the table and swings down to the shot
        // while the lens opens from the flat overhead frame, so the 2D game becomes the 3D room in one continuous move.
        const Tb = b.target.clone(), Bp = b.pos.clone(), db = Bp.distanceTo(Tb);
        this.state.anim.orbit = { rev: true, Ta: Tb, Tb: a.target.clone(), dirA: Bp.sub(Tb).normalize(), da: db, fa: b.fov, fb: a.fov, ha: 2 * db * Math.tan((b.fov * Math.PI) / 360), H: (this.overhead.top - this.overhead.bottom) || 1.6, upA: b.up.clone(), upB: a.up.clone(), roll: b.roll || 0 };
      }
    });
  }

  /** Back to fully opaque (dressing, balls, cue) without changing what is shown. */
  /** Fade a prop group (or a single mesh) to `f`, remembering each material's own transparency so it can be put back exactly. */
  _propOpacity(o, f) {
    o.traverse((m) => {
      const mats = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : []; 
      for (const mt of mats) {
        if (mt.userData.po == null) mt.userData.po = { t: mt.transparent, o: mt.opacity, w: mt.depthWrite };
        if (f >= 0.999) { mt.transparent = mt.userData.po.t; mt.opacity = mt.userData.po.o; mt.depthWrite = mt.userData.po.w; delete mt.userData.po; }
        else { if (!mt.transparent) { mt.transparent = true; mt.needsUpdate = true; } mt.opacity = mt.userData.po.o * f; mt.depthWrite = f > 0.95 ? mt.userData.po.w : false; }
      }
    });
  }
  _restoreFade() { if (this._leaving) { for (const o of this._leaving) this._propOpacity(o, 1); this._leaving = null; }
    this._dressFade(1); this.balls.setFade(1); const v = this.cue.group.visible; this.cue.setOpacity(1); this.cue.group.visible = v; }

  /** Fade the room's dressing as one (so it dissolves into the overhead painting instead of switching off). a = 1 restores it. */
  _dressFade(a, venue = this.room) {
    if (!venue || venue._dfA === a) return; venue._dfA = a; venue.dfa = a;
    if (!venue._dfList) {
      const skip = new Set(), grab = (g) => g.traverse((o) => skip.add(o));
      (venue.fades || []).forEach(grab); (venue.hanging || []).forEach(grab);
      if (this.campaign && venue === this.venues.walnut) grab(this.campaign.group);
      const set = new Set();
      venue.dress.traverse((o) => { if (skip.has(o) || !o.material || o.isLight) return; for (const m of (Array.isArray(o.material) ? o.material : [o.material])) set.add(m); });
      venue._dfList = [...set].map((m) => { m.userData.dfBase = m.opacity; m.userData.dfT = m.transparent; return m; });
    }
    for (const m of venue._dfList) { m.opacity = m.userData.dfBase * a; m.transparent = a < 0.999 ? true : m.userData.dfT; }
  }

  /** The ceiling is hidden whenever the camera can rise above it (during the move to the overhead). */
  /**
   * Play a match on the club's own table. The club hall is slid so its Grand Table lands exactly where the match table is, and the camera is carried
   * along by the same amount, so the picture does not change at all: the scenery table simply becomes the real one. Call it with the camera at rest.
   */
  setClubMatch(on) {
    if (!this.club || !!this._clubMatch === !!on) return;
    const d = new THREE.Vector3(-GRAND.x, -GRAND.y, -GRAND.z); if (!on) d.negate();
    this._clubMatch = !!on; this.club.group.position.set(on ? -GRAND.x : 0, on ? -GRAND.y : 0, on ? -GRAND.z : 0);
    this.club.table.visible = !on; this.club.group.traverse((o) => { if (o.userData.clubCeiling) o.userData.hideInMatch = true; });
    const cur = this.state.cur; if (cur && !this.state.anim) { cur.pos.add(d); cur.target.add(d); this._applyCamera(cur); }
    if (!on) this.room.group.visible = true;                         // the upstairs hall comes back (it was hidden for the match)
    this._setCeilings(true); this._stage(this.state.view);
  }

  _setCeilings(on) {
    if (this.club) this.club.group.traverse((o) => { if (o.userData.clubCeiling) o.visible = on || !this._clubMatch; });
    for (const v of Object.values(this.venues)) v.group.traverse((o) => { if (o.userData.ceiling) o.visible = on; });
  }

  _snapshot(st) { return { pos: st.pos.clone(), target: st.target.clone(), fov: st.fov, up: st.up.clone(), focus: st.focus, aperture: st.aperture, maxblur: st.maxblur, dof: st.dof, ortho: st.ortho }; }

  /** Flash the table with a coloured light at plan position (x, y): peak intensity, decaying over `dur` seconds. */
  pulseLight(x, y, color = 0xffa040, peak = 9, dur = 0.7) {
    peak *= this.calm.flash;
    this.fxLight.color.setHex(color); this.fxLight.position.copy(planToThree(x, y, 0.32));
    this._pulse = { t0: performance.now(), dur: dur * 1000, peak };
  }
  _tickPulse() {
    const p = this._pulse; if (!p) return;
    const k = (performance.now() - p.t0) / p.dur;
    if (k >= 1) { this.fxLight.intensity = 0; this._pulse = null; return; }
    this.fxLight.intensity = p.peak * (1 - k) * (1 - k);
  }

  // -------------------------------------------------------------------------------- the 3D aim view
  /** Where the cue ball is and which way it is aimed (plan coordinates): the 3D aim camera sits behind it. */
  setAimPose(x, y, angle) { this._aimPose = { x, y, angle }; }
  /** The 3D aim camera orbits the cue ball: `dh` raises or lowers it, `dd` moves it nearer or farther (both clamped; the follow-smoothing eases them). */
  tuneAim3D(dh = 0, dd = 0) { const t = this._aim3dTune || (this._aim3dTune = { h: 0.215, d: 0.52 }); t.h = Math.min(0.95, Math.max(0.09, t.h + dh)); t.d = Math.min(1.4, Math.max(0.3, t.d + dd)); }
  resetAim3D() { this._aim3dTune = { h: 0.215, d: 0.52 }; }

  _buildAimGuide() {
    const g = new THREE.Group(); g.name = 'aim-guide'; g.visible = false; g.renderOrder = 5;
    const mat = (color, op) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, toneMapped: false });
    const box = (m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), m); o.visible = false; o.renderOrder = 5; g.add(o); return o; };
    this._ag = {
      line: box(mat(0xffffff, 0.88)), obj: box(mat(0xffe19a, 0.95)), cueDef: box(mat(0xffffff, 0.55)),
      ghost: new THREE.Mesh(new THREE.SphereGeometry(R * 0.99, 28, 18), mat(0xffffff, 0.2)), ring: new THREE.Mesh(new THREE.RingGeometry(R * 0.55, R * 0.75, 40), mat(0xffffff, 0.75)),
      spin: Array.from({ length: 64 }, () => box(mat(0x7ae8ff, 0.95))),
      spinEnd: new THREE.Mesh(new THREE.SphereGeometry(R * 0.96, 24, 16), mat(0xffffff, 0.35)),
    };
    this._ag.ghost.visible = false; this._ag.ring.visible = false; this._ag.spinEnd.visible = false; g.add(this._ag.spinEnd); this._ag.ring.rotation.x = -Math.PI / 2;
    g.add(this._ag.ghost, this._ag.ring);
    this.scene.add(g); this.aimGuide = g;
  }

  /** A thin bar between two world points. */
  _bar(mesh, a, b, thick) {
    const len = a.distanceTo(b); if (len < 1e-4) { mesh.visible = false; return; }
    mesh.visible = true; mesh.position.copy(a).add(b).multiplyScalar(0.5); mesh.scale.set(thick, thick, len); mesh.lookAt(b);
  }

  /** The exact aim, drawn in the 3D scene: the line to the first contact, the ghost ball, where the object ball will go, and the spin path. */
  setAimGuide(gd, eng, spinPath, hi = false, english = null) {
    if (!this.aimGuide) this._buildAimGuide();
    const A = this._ag, th = hi ? 0.0075 : 0.0042;
    if (!gd || !eng) { for (const k of ['line', 'obj', 'cueDef', 'ghost', 'ring']) A[k].visible = false; for (const s of A.spin) s.visible = false; A.spinEnd.visible = false; return; }
    const c = eng.cue, a = planToThree(c.x, c.y, R * 0.9), e = planToThree(gd.end.x, gd.end.y, R * 0.9);
    this._bar(A.line, a, e, th);
    if (gd.type === 'ball') {
      A.ghost.visible = true; A.ghost.position.copy(planToThree(gd.ghost.x, gd.ghost.y, R));
      A.ring.visible = false;
      const ob = eng.byId[gd.ballId];
      if (ob && gd.objDir) { const o0 = planToThree(ob.x, ob.y, R * 0.9), o1 = planToThree(ob.x + gd.objDir.x * 0.42, ob.y + gd.objDir.y * 0.42, R * 0.9); this._bar(A.obj, o0, o1, th * 1.2); } else A.obj.visible = false;
      if (gd.cueDir && gd.cueLen > 0.04) { const g0 = planToThree(gd.ghost.x, gd.ghost.y, R * 0.9), g1 = planToThree(gd.ghost.x + gd.cueDir.x * 0.26 * Math.min(1, gd.cueLen * 1.3), gd.ghost.y + gd.cueDir.y * 0.26 * Math.min(1, gd.cueLen * 1.3), R * 0.9); this._bar(A.cueDef, g0, g1, th * 0.8); } else A.cueDef.visible = false;
    } else {
      A.ghost.visible = false; A.obj.visible = false; A.cueDef.visible = false;
      A.ring.visible = true; A.ring.position.copy(planToThree(gd.end.x, gd.end.y, 0.002));
    }
    // where the cue ball goes after it hits: one continuous ribbon (green = follow through, orange = draw back, blue = side), ending in a ghost ball
    const sp = spinPath || [], ey = english ? english.y : 0, ex = english ? english.x : 0;
    const col = Math.abs(ey) >= Math.abs(ex) * 0.8 ? (ey < 0 ? 0x7dffa8 : 0xffb347) : 0x7ae8ff;
    for (let i = 0; i < A.spin.length; i++) {
      const p0 = sp[i], p1 = sp[i + 1];
      if (p0 && p1) { A.spin[i].material.color.setHex(col); this._bar(A.spin[i], planToThree(p0.x, p0.y, R * 0.9), planToThree(p1.x, p1.y, R * 0.9), th * 1.9); } else A.spin[i].visible = false;
    }
    const last = sp.length > 1 ? sp[Math.min(sp.length, A.spin.length + 1) - 1] : null;
    if (last) { A.spinEnd.visible = true; A.spinEnd.material.color.setHex(col); A.spinEnd.position.copy(planToThree(last.x, last.y, R)); } else A.spinEnd.visible = false;
  }

  /** The Trophy Room is built the first time it is needed (it is a lot of geometry). */
  ensureTrophyRoom() { if (!this.trophyRoom) { this.trophyRoom = buildTrophyRoom(PORTRAITS); this.scene.add(this.trophyRoom.group); } return this.trophyRoom; }
  /** The Midnight Rail is built the first time it is needed (a lot of geometry), then stays in the one scene. */
  ensureMidnightRail(portraits) { if (!this.club) { this.club = buildMidnightRail(portraits); this.scene.add(this.club.group); } return this.club; }
  get clubEntrance() { return this.venues.walnut.clubEntrance; }
  /** Slide the rug and open (1) or shut (0) the hatch over `dur` seconds. */
  animateHatch(to, dur = 2.2) { return new Promise((resolve) => { this._hatchAnim = { from: this.clubEntrance.open, to, t: 0, dur: Math.max(0.01, dur), resolve }; }); }
  get trophyDoor() { return this.venues.walnut.trophyDoor; }
  /** Swing the trophy-room doors to `to` (0 shut, 1 open) over `dur` seconds. */
  animateDoor(to, dur = 1.3) { return new Promise((resolve) => { this._doorAnim = { from: this.trophyDoor.open, to, t: 0, dur: Math.max(0.01, dur), resolve }; }); }

  /** Cheer in the stands (only the World Championship Arena has a crowd). */
  cheer(fraction, dur) { if (this.calm.crowd) return; if (this.room && this.room.life) this.room.life.cheer(fraction, dur); }
  get crowdCheering() { return !!(this.room && this.room.life && this.room.life.cheering); }
  get hasCrowd() { return !!(this.room && this.room.life && this.room.life.hasCrowd); }

  update(dt) {
    this._tickPulse();
    if (this.trophyRoom && this.trophyRoom.group.visible) this.trophyRoom.update(dt);
    if (this._hatchAnim) { const h = this._hatchAnim; h.t += Math.min(dt, 0.1); const u = Math.min(1, h.t / h.dur); this.clubEntrance.setOpen(h.from + (h.to - h.from) * (u * u * (3 - 2 * u))); if (u >= 1) { this._hatchAnim = null; h.resolve(); } }
    if (this._doorAnim) { const d = this._doorAnim; d.t += Math.min(dt, 0.1); const u = Math.min(1, d.t / d.dur), e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; this.trophyDoor.setOpen(d.from + (d.to - d.from) * e); if (u >= 1) { this._doorAnim = null; d.resolve(); } }
    if (this.campaign && this.room === this.venues.walnut && this.room.dress.visible) this.campaign.update(dt);
    this._tickLamps(dt);
    if (this.room && this.room.tick && this.room.dress.visible) this.room.tick(Math.min(dt, 0.1), this.calm);        // a venue's own idle life (candles, bulbs, rain, the rolling ball)
    if (this.room && this.room.life) { this._ck = (this._ck || 0) + ((this.calm.lights ? 1 : 0) - (this._ck || 0)) * (1 - Math.exp(-Math.min(dt, 0.2) * 3)); this.room.life.update(dt, this.room.art.visible ? this.room.art.material.opacity * (1 - 0.7 * this._ck) : 0); }
    if (!this.state.anim && this.state.view === 'aim3d' && this._aimPose) {            // the camera follows the aim line as it is turned
      const goal = this._viewState('aim3d'), cur = this.state.cur, k = 1 - Math.exp(-Math.min(dt, 0.05) * 14);
      cur.pos.lerp(goal.pos, k); cur.target.lerp(goal.target, k);
      this._applyCamera(cur);
    }
    if (!this.state.anim && this.state.view.startsWith('campaign')) {                 // the camera is never quite still: a slow drift of a centimetre or two
      const t = performance.now() / 1000, cur = this.state.cur;
      this._applyCamera({ ...cur, pos: cur.pos.clone().add(new THREE.Vector3(Math.sin(t * 0.31) * 0.02, Math.sin(t * 0.23) * 0.009, Math.sin(t * 0.17) * 0.014)), target: cur.target.clone().add(new THREE.Vector3(Math.sin(t * 0.27) * 0.012, Math.sin(t * 0.19) * 0.006, 0)) });
    }
    const an = this.state.anim;
    if (!an) return;
    an.t = (performance.now() - an.start) / 1000;      // wall clock: a 0.8 s move is 0.8 s at any frame rate
    const k = Math.min(1, an.t / an.d), e = (an.easeFn || ease)(k);
    const { a, b } = an;
    if (an.orbit) { this._orbit(an, e, k); return; }
    const cur = {
      pos: an.pathP ? an.pathP.getPoint(e) : an.via ? new THREE.Vector3().addScaledVector(a.pos, (1 - e) * (1 - e)).addScaledVector(an.via, 2 * (1 - e) * e).addScaledVector(b.pos, e * e) : a.pos.clone().lerp(b.pos, e), target: an.pathT ? an.pathT.getPoint(e) : an.viaT ? new THREE.Vector3().addScaledVector(a.target, (1 - e) * (1 - e)).addScaledVector(an.viaT, 2 * (1 - e) * e).addScaledVector(b.target, e * e) : a.target.clone().lerp(b.target, e),
      fov: THREE.MathUtils.lerp(a.fov, b.fov, e), up: a.up.clone().lerp(b.up, e * e).normalize(),
      focus: THREE.MathUtils.lerp(a.focus, b.focus, e), aperture: THREE.MathUtils.lerp(a.aperture, b.aperture, e), maxblur: THREE.MathUtils.lerp(a.maxblur, b.maxblur, e),
      dof: (a.dof || b.dof) && !(b.ortho && k > 0.92), ortho: false,
    };
    if (a.ortho) { cur.fov = THREE.MathUtils.lerp(a.fov, b.fov, e); }
    this.state.cur = cur;
    // the painted floor comes in over the last quarter of the move into the overhead (and leaves at the start of a move out)
    this._syncFloor(b.ortho ? Math.max(0, (k - 0.7) / 0.3) : (a.ortho ? Math.max(0, 1 - k / 0.3) : 0));
    const la = an.la, lb = an.lb;
    this._applyLights(this._lerpLights(la, lb, e));
    this.persp.position.copy(cur.pos); this.persp.up.copy(cur.up); this.persp.fov = cur.fov; this.persp.lookAt(cur.target);
    this.persp.updateProjectionMatrix(); this.persp.updateMatrixWorld();
    this.camera = this.persp;
    this._syncPasses(cur);
    if (this._leaving && this._leaving.length) { const g = Math.min(1, Math.max(0, (k - 0.25) / 0.6)), f = 1 - g * g * (3 - 2 * g); for (const o of this._leaving) this._propOpacity(o, f); }
    if (k >= 1) {
      const done = an.resolve;
      this.state = { view: this.state.view, cur: b, anim: null };
      for (const o of this._leaving || []) this._propOpacity(o, 1);
      this._leaving = null;
      this._stage(this.state.view); this._restoreFade();
      this.room.dress.visible = this.state.view !== 'gameplay';
      this._applyCamera(b);                       // hand over (to the ortho camera when the view is overhead)
      this._syncFloor();
      done();
    }
  }

  /** One frame of the orbit-style dolly-zoom into the overhead view (or, with `rev`, out of it to a close view). */
  _orbit(an, p, k) {
    const o = an.orbit, { a, b } = an, rev = !!o.rev;
    const s = rev ? 1 - p : p;                       // 0 = the orbit's first view (the close one), 1 = the overhead
    const T = o.Ta.clone().lerp(o.Tb, s);
    const tA = Math.log(Math.tan((o.fa * Math.PI) / 360)), tB = Math.log(Math.tan((o.fb * Math.PI) / 360));
    const tanH = Math.exp(tA + (tB - tA) * s), fov = (2 * Math.atan(tanH) * 180) / Math.PI;
    const h = Math.exp(Math.log(o.ha) + (Math.log(o.H) - Math.log(o.ha)) * s);
    const d = h / (2 * tanH);
    const dirB = new THREE.Vector3(0, 1, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(o.dirA, dirB), qs = new THREE.Quaternion().slerp(q, s);
    const dir = o.dirA.clone().applyQuaternion(qs);
    const up = o.upA.clone().lerp(o.upB, s).normalize();
    const near = rev ? b : a;
    const cur = { pos: T.clone().addScaledVector(dir, d), target: T, fov, up, focus: d, aperture: near.aperture * (1 - s), maxblur: near.maxblur * (1 - s), dof: near.dof && s < 0.85, ortho: false };
    this.state.cur = cur;
    const la = an.la, lb = an.lb;
    this._applyLights(this._lerpLights(la, lb, p));
    if (!rev) {
      this._syncFloor(Math.max(0, (k - 0.7) / 0.3));
      // props hanging over the table fade out, and the room's dressing goes just before the painted floor is fully in
      const fade = 1 - Math.min(1, Math.max(0, (k - 0.55) / 0.3));
      const fadeE = 1 - Math.min(1, Math.max(0, (k - 0.3) / 0.3));          // big overhead structure (a canopy's beams) clears the table sooner
      for (const v of Object.values(this.venues)) if (v.fades) for (const f of v.fades) f.traverse((m) => { if (m.material) m.material.opacity = (m.userData.baseOpacity == null ? 1 : m.userData.baseOpacity) * (f.userData.fadeEarly ? fadeE : fade); });
      { const g = Math.min(1, Math.max(0, (k - 0.55) / 0.33)); this._dressFade(1 - g * g * (3 - 2 * g)); this.room.dress.visible = k < 0.9; }       // the dressing dissolves into the painted floor, gone before it is hidden
    } else {
      this._syncFloor(Math.max(0, 1 - k / 0.3));       // the painted floor lifts away as the camera drops
      const fade = Math.min(1, Math.max(0, (k - 0.45) / 0.3));
      const fadeE = Math.min(1, Math.max(0, (k - 0.7) / 0.3));
      for (const v of Object.values(this.venues)) if (v.fades) for (const f of v.fades) f.traverse((m) => { if (m.material) m.material.opacity = (m.userData.baseOpacity == null ? 1 : m.userData.baseOpacity) * (f.userData.fadeEarly ? fadeE : fade); });
      { const g = Math.min(1, Math.max(0, (k - 0.1) / 0.3)); this._dressFade(g * g * (3 - 2 * g)); this.room.dress.visible = k > 0.1; }
      // the view's props arrive last, growing into place as the camera settles, while the match balls leave the table
      const g = Math.min(1, Math.max(0, (k - 0.5) / 0.3)), eb = g * g * (3 - 2 * g);
      for (const r of this._outProps || []) { r.o.visible = g > 0; r.o.scale.copy(r.s).multiplyScalar(Math.max(0.0001, eb)); }
      if (this.state.view !== 'aim3d') { const g2 = Math.min(1, Math.max(0, (k - 0.4) / 0.25)), fb = 1 - g2 * g2 * (3 - 2 * g2); { const cv = this.cue.group.visible; this.balls.setFade(fb); this.cue.setOpacity(fb); this.cue.group.visible = cv && fb > 0.02; this.balls.group.visible = this.balls.group.visible && fb > 0.01; } }       // the match balls and cue melt away as the winning pair arrives
      this._setCeilings(k > 0.85);
    }
    this.persp.near = d > 6 ? d - 4 : 0.02;
    this.persp.position.copy(cur.pos); this.persp.up.copy(cur.up); this.persp.fov = cur.fov;
    // Orientation: the view swings along the arc (so the target stays centred) and any twist between the close view's "up" and the overhead's
    // is spread smoothly over the move. (A plain lookAt with a blended up vector flips through ~180 degrees in one frame when
    // that blend lines up with the view direction, which is what made the win / lose swing "flip" instead of flowing.)
    if (!o.q0) {
      const m = new THREE.Matrix4(), Z = new THREE.Vector3(), top = new THREE.Vector3(0, 1, 0);
      o.q0 = new THREE.Quaternion().setFromRotationMatrix(m.lookAt(o.dirA, Z, o.upA));
      o.q1 = new THREE.Quaternion().setFromRotationMatrix(m.lookAt(top, Z, o.upB));
      o.V0 = o.dirA.clone().negate(); o.V1 = new THREE.Vector3(0, -1, 0);
      o.qArc = new THREE.Quaternion().setFromUnitVectors(o.V0, o.V1);
      const rel = o.q1.clone().multiply(o.qArc.clone().multiply(o.q0).invert());                 // a rotation about the overhead view axis
      let psi = 2 * Math.atan2(rel.x * o.V1.x + rel.y * o.V1.y + rel.z * o.V1.z, rel.w); if (psi > Math.PI) psi -= 2 * Math.PI; if (psi < -Math.PI) psi += 2 * Math.PI;
      o.psi = psi;
    }
    { const part = new THREE.Quaternion().slerp(o.qArc, s), Vs = o.V0.clone().applyQuaternion(part), wt = Math.min(1, Math.max(0, (s - 0.1) / 0.9)), sw = wt * wt * (3 - 2 * wt);
      const roll = new THREE.Quaternion().setFromAxisAngle(Vs, o.psi * sw);
      this.persp.quaternion.copy(roll.multiply(part.multiply(o.q0))); }
    if (rev && o.roll) this.persp.rotateZ(o.roll * p);
    this.persp.updateProjectionMatrix(); this.persp.updateMatrixWorld();
    this.camera = this.persp; this._syncPasses(cur);
    if (k >= 1) {
      const done = an.resolve;
      this.state = { view: this.state.view, cur: b, anim: null };
      this._restoreFade();
      this._stage(this.state.view); this.persp.near = 0.02;
      if (rev) { this.room.dress.visible = true; this._setCeilings(true); for (const r of this._outProps || []) r.o.scale.copy(r.s); this._outProps = null; for (const v of Object.values(this.venues)) if (v.fades) for (const f of v.fades) f.traverse((m) => { if (m.material) m.material.opacity = m.userData.baseOpacity == null ? 1 : m.userData.baseOpacity; }); }
      else this.room.dress.visible = false;
      this._applyCamera(b); this._syncFloor();
      done();
    }
  }

  /** Project a world point to CSS pixels with the current camera. */
  project(v3) {
    const p = v3.clone().project(this.camera);
    return { x: ((p.x + 1) / 2) * this.width, y: ((1 - p.y) / 2) * this.height };
  }

  render() {
    this.camera.updateMatrixWorld();
    // The overhead gameplay view has no depth of field or bloom, so it skips the post-processing chain
    // entirely: one forward pass straight to the screen with hardware antialiasing. Only the cinematic
    // views pay for the HDR targets and passes.
    const direct = this.lowFx || !this.composer || (this.state.view === 'gameplay' && !this.state.anim);
    if (direct) { this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.render(this.scene, this.camera); return; }
    this.composer.render();
  }

  /** Water layer for Pool Pool / Wavepool: a translucent plane textured from the wave simulation. */
  setWater(canvas) {
    if (!canvas) { if (this.waterMesh) this.waterMesh.visible = false; return; }
    if (!this.waterMesh) {
      this.waterTex = new THREE.CanvasTexture(canvas); this.waterTex.colorSpace = THREE.SRGBColorSpace;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(TABLE.L, TABLE.W), new THREE.MeshBasicMaterial({ map: this.waterTex, transparent: true, depthWrite: false, toneMapped: false }));
      m.rotation.x = -Math.PI / 2; m.position.y = 0.0016; m.renderOrder = 2;
      this.scene.add(m); this.waterMesh = m;
      const tint = new THREE.Mesh(new THREE.PlaneGeometry(TABLE.L, TABLE.W), new THREE.MeshBasicMaterial({ color: 0x1e78aa, transparent: true, opacity: 0.16, depthWrite: false }));
      tint.rotation.x = -Math.PI / 2; tint.position.y = 0.0014; m.add(tint); tint.position.set(0, 0, -0.0002); tint.rotation.set(0, 0, 0);
    }
    this.waterMesh.visible = true; this.waterTex.needsUpdate = true;
  }
}
