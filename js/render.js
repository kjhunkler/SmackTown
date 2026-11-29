// Canvas renderer: draws the stage, fighters, projectiles and juice
// (particles, screen shake, KO bursts) from interpolated view state.

import { MAPS, DEFAULT_MAP, platsAt, hazardsAt, expansePlats, expanseBiomeAt, bombLaunch, lightExtension, ENEMY_TYPES, BOSS_VARIANTS, BOSS_ATTACKS, HEART_LIFE } from './game.js';
import { ARENA_ART, arenaImage, drawArenaBackdrop, drawArenaStage } from './arena-art.js';
import { drawCity } from './city-art.js';
import { abilityColor, drawAbilityCast, drawBeacon, drawFireShot, drawHook, drawTrap } from './ability-art.js';
import { TEAMS } from './pvp.js';
import { CITY_ROOMS } from './city.js';
import { hatImage, BOX_X as HAT_X, BOX_Y as HAT_Y, BOX_W as HAT_BW, BOX_H as HAT_BH } from './hat.js';
import { SFX } from './sfx.js';

const F_W = 46, F_H = 64;
const LAND_SQUASH_T = 0.13;   // seconds a touchdown squash takes to recover
// Tap-combo hitboxes all flash clean white — the string reads as speed,
// distinguished by shape and timing rather than color.
const COMBO_WHITE = { fill: 'rgba(255, 255, 255, .32)', edge: 'rgba(255, 255, 255, .95)' };
const COMBO_TINTS = { jab: COMBO_WHITE, cross: COMBO_WHITE, knee: COMBO_WHITE, roundh: COMBO_WHITE };

// Per-map look: background gradient, celestial motif, star behavior, stage
// palette, and optional ambient weather. Geometry comes from MAPS in
// game.js; looks live here.
const THEMES = {
  battlefield: {
    sky: ['#191a4e', '#3c2a6a', '#7c4468'],
    motif: 'ringworld',
    stars: 0.9,
    ambient: 'cloudwisp',
    deck: '#3a3d6b', lip: '#585d9e', trim: '#e6c26a',
    plat: '#585d9e', platTop: '#7d82c4',
  },
  flatlands: {
    sky: ['#5fb0dc', '#a5d2e4', '#e8cf9a'],
    motif: 'noon',
    stars: 0,
    ambient: 'dust',
    deck: '#b5854f', lip: '#8f6238', trim: '#c0452e',
    plat: '#8f6238', platTop: '#a8794a',
  },
  skyline: {
    sky: ['#060a1c', '#101540', '#1c0e38'],
    motif: 'neonmoon',
    stars: 0.35,
    ambient: 'rain',
    deck: '#20263f', lip: '#303a63', trim: '#00e5ff',
    plat: '#303a63', platTop: '#48548c',
  },
  ruins: {
    sky: ['#241521', '#54222a', '#120c10'],
    motif: 'eclipse',
    stars: 0.45,
    ambient: 'embers',
    deck: '#3f3a42', lip: '#5a525c', trim: '#d0a35a',
    plat: '#5a525c', platTop: '#7a6f78',
  },
  foundry: {
    sky: ['#0d0508', '#38100e', '#1c0906'],
    motif: 'forgesun',
    stars: 0.1,
    ambient: 'ashspark',
    deck: '#33272b', lip: '#544047', trim: '#ff6a2a',
    plat: '#4a3a40', platTop: '#6d565c',
  },
  garden: {
    sky: ['#1a1440', '#3c2b5c', '#0e2418'],
    motif: 'duskmoth',
    stars: 0.8,
    ambient: 'fireflies',
    deck: '#2e4a2c', lip: '#476b40', trim: '#ffd7f0',
    plat: '#5c4632', platTop: '#7a5f44',
  },
  temple: {
    sky: ['#4f92cf', '#8fbede', '#d9d3b4'],
    motif: 'noon',
    stars: 0,
    ambient: 'cloudwisp',
    deck: '#8a8168', lip: '#a89f83', trim: '#d8b45a',
    plat: '#8f8670', platTop: '#9fb06a',
  },
  frostspire: {
    sky: ['#0a1626', '#16283c', '#1f3a44'],
    motif: 'aurora',
    stars: 0.6,
    ambient: 'cloudwisp',
    deck: '#3d4f5c', lip: '#5a7186', trim: '#8fe3ff',
    plat: '#4a6272', platTop: '#6a8fa0',
  },
  coliseum: {
    sky: ['#3a1f12', '#8a4a24', '#e8a24a'],
    motif: 'sun',
    stars: 0,
    ambient: 'dust',
    deck: '#8a6a42', lip: '#a8875a', trim: '#d94a2e',
    plat: '#8a6a42', platTop: '#c9985c',
  },
  docks: {
    sky: ['#0c1420', '#1c2c3a', '#2e4450'],
    motif: 'moon',
    stars: 0.4,
    ambient: 'rain',
    deck: '#3a4652', lip: '#54626e', trim: '#ffb347',
    plat: '#46545f', platTop: '#63737f',
  },
  canyon: {
    sky: ['#7a3620', '#c8703c', '#e8b46a'],
    motif: 'noon',
    stars: 0,
    ambient: 'dust',
    deck: '#8a4a2e', lip: '#a8623c', trim: '#d9a23e',
    plat: '#8a4a2e', platTop: '#c98a52',
  },
  market: {
    sky: ['#160f24', '#2c1c3a', '#4a2c3a'],
    motif: 'moon',
    stars: 0.5,
    ambient: 'lanternmotes',
    deck: '#4a3626', lip: '#6a4c34', trim: '#ffb84a',
    plat: '#5c4230', platTop: '#8a6440',
  },
  shrine: {
    sky: ['#2c1030', '#5c2a4a', '#e88aa0'],
    motif: 'duskmoth',
    stars: 0.4,
    ambient: 'cloudwisp',
    deck: '#4a2e34', lip: '#6e4650', trim: '#ff9ec0',
    plat: '#5c3a42', platTop: '#84545e',
  },
  galleon: {
    sky: ['#081020', '#122438', '#1c3a4a'],
    motif: 'moon',
    stars: 0.6,
    ambient: 'cloudwisp',
    deck: '#4a3220', lip: '#6a4a30', trim: '#ffd06a',
    plat: '#5c3e28', platTop: '#7e5838',
  },
  observatory: {
    sky: ['#0a0a24', '#16123c', '#241a4a'],
    motif: 'ringworld',
    stars: 1.0,
    deck: '#262a4a', lip: '#3e4472', trim: '#b48aff',
    plat: '#323764', platTop: '#4d5490',
  },
  citadel: {
    sky: ['#0b0d1c', '#1c2140', '#2c3050'],
    motif: 'moon',
    stars: 0.3,
    ambient: 'rain',
    deck: '#2e3248', lip: '#4a4f6e', trim: '#9fd0ff',
    plat: '#3c415e', platTop: '#5c6488',
  },
  reactor: {
    sky: ['#030a12', '#0a1e2c', '#123840'],
    motif: 'cagedstar',
    stars: 0.5,
    ambient: 'ionspark',
    deck: '#232833', lip: '#3c4454', trim: '#5ef2c0',
    plat: '#2e3442', platTop: '#4a5468',
  },
  roots: {
    sky: ['#101c14', '#1c3324', '#3a4a20'],
    motif: 'duskmoth',
    stars: 0.5,
    ambient: 'fireflies',
    deck: '#3a2e22', lip: '#57462f', trim: '#8fe37a',
    plat: '#4a3a28', platTop: '#6a5438',
  },
  training: {
    sky: ['#0d1126', '#1a2142', '#0e1524'],
    motif: 'moon',
    stars: 0.55,
    deck: '#2a3150', lip: '#3c466f', trim: '#5ee1b0',
    plat: '#3c466f', platTop: '#5a67a0',
  },
  expanse: {
    sky: ['#141d3a', '#2a2a5c', '#6a3b6e'],
    motif: 'moon',
    stars: 0.7,
    deck: '#2c2f4d', lip: '#464b78', trim: '#ffcf6a',
    plat: '#464b78', platTop: '#6a71ad',
  },
};

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cam = { x: 0, y: -120, zoom: 0.8 };
    this.expanseSeed = 0;            // run seed for the endless-map generator
    this.shake = 0;
    this.particles = [];
    this.dmgPops = [];               // floating damage numbers
    this.flash = new Map();          // fighter id -> hit-flash time left
    this.squash = new Map();         // fighter id -> landing squash {t, a}
    this.auras = new Map();          // fighter id -> {kind, t} bubble/counter overlays
    this.blasts = [];
    this.rings = [];                 // expanding shock rings {x,y,r0,r1,t,life,color,w}
    this.bolts = [];                 // boss signature: falling lightning flashes {x,y0,y1,t,life}
    this.beams = [];                 // boss signature: laser lane warn/fire bands {x0,x1,y,t,life,fire}
    this.sigFlash = null;            // boss signature: full-screen warning pulse {t,life}
    this.ambient = [];               // ambient weather: embers & ash (ruins), rain (neon heights)
    this.enemySprites = new Map();   // cached static common-creep silhouettes
    this.allyAges = new Map();       // summon eid -> seconds on screen (spawn materialize)
    this._allySeen = new Map();      // summon eid -> last drawn {x,y,kind,facing} (despawn detection)
    this._allyNow = new Map();       // scratch for this frame's summon set
    this.despawns = [];              // dissolving summon ghosts {eid,x,y,kind,facing,t}
    this.setMap(DEFAULT_MAP);
    this.stars = Array.from({ length: 90 }, () => ({
      x: Math.random() * 2900 - 1450,
      y: Math.random() * 1300 - 1050,
      s: Math.random() * 1.6 + 0.4,
      tw: Math.random() * Math.PI * 2,
    }));
    this._resize();
    addEventListener('resize', () => this._resize());
  }

  setMap(id) {
    this.casts = [];
    this.auras.clear();
    this.mapId = MAPS[id] ? id : DEFAULT_MAP;
    this.stage = MAPS[this.mapId];
    this.arenaArt = ARENA_ART[this.mapId];
    this.panorama = null;
    if (this.arenaArt) {
      this.panorama = new Image();
      this.panorama.src = arenaImage(this.mapId);
    }
    this.theme = this.arenaArt || THEMES[this.mapId] || THEMES[DEFAULT_MAP];
    this.ambient = [];
    this.city = this.mapId === 'ruins' ? buildCityScape('ruins')
      : this.mapId === 'skyline' ? buildCityScape('neon')
      : null;
    this.mesas = this.mapId === 'flatlands' ? buildMesas() : null;
    this.flora = this.mapId === 'garden' ? buildFlora() : null;
    this.isles = this.mapId === 'battlefield' ? buildSkyIsles()
      : this.mapId === 'temple' ? buildSkyIsles('day')
      : null;
    this.works = this.mapId === 'foundry' ? buildWorks() : null;
  }

  _resize() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.canvas.width = innerWidth * dpr;
    this.canvas.height = innerHeight * dpr;
    this.dpr = dpr;
  }

  onEvents(events) {
    for (const ev of events || []) {
      SFX.event(ev);   // every cosmetic event makes its sound exactly once
      switch (ev.e) {
        case 'hit':
          this.burst(ev.x, ev.y, ev.heavy ? 18 : 8, ev.heavy ? '#ffdd55' : '#ffffff', ev.heavy ? 420 : 220);
          this.shake = Math.max(this.shake, ev.heavy ? 10 : 2);
          this.flash.set(ev.vic, ev.heavy ? .15 : .075);
          this.dmgPops.push({
            x: ev.x + (Math.random() - 0.5) * 16, y: ev.y - F_H / 2 - 10,
            txt: String(ev.dmg), t: 0, life: ev.heavy ? 0.85 : 0.65,
            heavy: !!ev.heavy,
          });
          break;
        case 'patrol':
          this.dmgPops.push({ x: ev.x || 0, y: ev.y || -180, txt: `${ev.name} PATROL`, t: 0, life: 1.5, heavy: true, color: '#ffcf6a' });
          break;
        case 'recovery':
          this.dmgPops.push({ x: ev.x, y: ev.y - 70, txt: 'RECOVERY CACHE', t: 0, life: 1.3, heavy: false, color: '#3ddc84' });
          break;
        case 'ko':
          this.burst(ev.x, ev.y, 40, '#ff5470', 700);
          this.burst(ev.x, ev.y, 20, '#ffffff', 500);
          this.shake = 22;
          break;
        case 'enemyko':
          this.burst(ev.x, ev.y, 12, '#ffcf6a', 280);
          // downed summons pay no bounty — no CR pop for them
          if (ev.cr) this.dmgPops.push({ x: ev.x + 52, y: ev.y - 34, txt: `+${ev.cr} CR`, t: 0, life: 0.9, heavy: false, color: '#ffcf6a' });
          break;
        case 'summon':
          this.burst(ev.x, ev.y, 14, '#3ddc84', 260);
          this.rings.push({ x: ev.x, y: ev.y, r0: 10, r1: 70, t: 0, life: 0.35, color: '#3ddc84', w: 5 });
          break;
        case 'summonout':
          // a summon's time runs out: a soft fade-poof in its own color
          this.burst(ev.x, ev.y, 10, (ENEMY_TYPES[ev.kind] || ENEMY_TYPES.grunt).color, 180);
          break;
        case 'shockwave':
          this.casts.push({ ...ev, ability: 'shockwave', t: 0, life: .42 });
          this.burst(ev.x, ev.y, 16, abilityColor('shockwave', ev.variant), 440);
          this.rings.push({ x: ev.x, y: ev.y, r0: 30, r1: ev.variant ? 265 : 190, t: 0, life: 0.4, color: abilityColor('shockwave', ev.variant), w: 6 });
          this.shake = Math.max(this.shake, 10);
          break;
        case 'ability':
          this._abilityFx(ev);
          break;
        case 'augment':
          this._augmentFx(ev);
          break;
        case 'counter':
          this.burst(ev.x, ev.y, 14, '#38b6ff', 300);
          break;
        case 'gale':
          this.burst(ev.x, ev.y, 14, abilityColor('gale', ev.variant), 480);
          // show the actual windbox: an expanding gust ring out to its range
          this.rings.push({ x: ev.x, y: ev.y, r0: 30, r1: ev.variant ? 260 : 200, t: 0, life: 0.45, color: abilityColor('gale', ev.variant), w: 5 });
          this.rings.push({ x: ev.x, y: ev.y, r0: 10, r1: 160, t: 0, life: 0.35, color: '#eaf7ff', w: 4 });
          this.shake = Math.max(this.shake, 7);
          break;
        case 'mend':
          this.burst(ev.x, ev.y, 10, abilityColor('mend', ev.variant), 190);
          break;
        case 'fireskip':
          this.burst(ev.x, ev.y, 8, abilityColor('fireball', 'cinderskip'), 155);
          this.rings.push({ x: ev.x, y: ev.y, r0: 4, r1: 28, t: 0, life: .22, color: '#beffef', w: 3 });
          break;
        case 'snag': {
          const family = ev.kind === 'spring' ? 'springtrap' : ev.kind;
          const color = abilityColor(family, ev.variant);
          this.burst(ev.x, ev.y, 10, color, 250);
          this.rings.push({ x: ev.x, y: ev.y, r0: ev.kind === 'trap' ? 36 : 6, r1: ev.kind === 'trap' ? 4 : 44, t: 0, life: .23, color, w: 4 });
          break;
        }
        case 'land': {
          // touchdown feedback scales with impact: harder falls kick up more
          // dust and compress the body into a deeper squash
          const v = ev.v || 600;
          this.burst(ev.x, ev.y, v > 1200 ? 10 : v > 750 ? 6 : 4, '#8899cc', v > 1200 ? 170 : 90);
          this.squash.set(ev.id, { t: LAND_SQUASH_T, a: clamp(v / 6000, 0.06, 0.3) });
          break;
        }
        case 'jump':
          this.burst(ev.x, ev.y, 5, '#aabbee', 120);
          break;
        case 'spikebounce':
          this.burst(ev.x, ev.y, 10, '#ffdd55', 260);
          break;
        case 'ledge':
          this.burst(ev.x, ev.y, 6, '#8fd3ff', 150);
          break;
        case 'roll':
          this.burst(ev.x, ev.y, 5, '#aabbee', 110);
          break;
        case 'duck':
          this.burst(ev.x, ev.y, 4, '#8899cc', 90);
          break;
        case 'block':
          this.burst(ev.x, ev.y, 10, '#8fd3ff', 260);
          this.shake = Math.max(this.shake, 3);
          break;
        case 'crush':
          this.burst(ev.x, ev.y, 26, '#ffd23e', 480);
          this.burst(ev.x, ev.y, 12, '#ffffff', 320);
          this.shake = Math.max(this.shake, 12);
          break;
        case 'burstboom': {
          // a shell detonating: violet for magic bursts, fiery for fireballs
          const ring = ev.fire ? abilityColor('fireball', ev.variant) : '#c9a7ff';
          const spark = ev.fire ? (ev.variant ? ring : '#ffb35c') : '#b98cff';
          this.rings.push({ x: ev.x, y: ev.y, r0: 12, r1: ev.r || 90, t: 0, life: 0.28, color: ring, w: 5 });
          this.burst(ev.x, ev.y, 12, spark, 320);
          break;
        }
        case 'bombboom': {
          const r = ev.r || 58;
          this.blasts.push({ x: ev.x, y: ev.y, r, t: 0, life: .48 });
          this.rings.push({ x: ev.x, y: ev.y, r0: r * .2, r1: r, t: 0, life: .25, color: '#ffc46b', w: 3 });
          this.burst(ev.x, ev.y, Math.round(8 + r / 5), '#ffb02e', r * 3);
          this.shake = Math.max(this.shake, 3 + r / 15);
          break;
        }
        case 'fizzle':
          // a release with nothing to give — a dry mana tank, or a rang
          // still out on its flight: a sad little puff and the reason why
          this.burst(ev.x, ev.y, 6, '#8b7bb0', 120);
          this.dmgPops.push({
            x: ev.x, y: ev.y - F_H / 2 - 16,
            txt: ev.why === 'rang' ? 'NOT BACK YET' : 'NO MANA',
            t: 0, life: 0.6, heavy: false,
            color: ev.why === 'rang' ? '#8fd3ff' : '#b388ff',
          });
          break;
        case 'burn':
          this.burst(ev.x, ev.y, 20, '#ff8a2e', 520);
          this.burst(ev.x, ev.y, 10, '#ffd23e', 340);
          this.flash.set(ev.vic, 0.16);
          this.shake = Math.max(this.shake, 8);
          this.dmgPops.push({
            x: ev.x + (Math.random() - 0.5) * 16, y: ev.y - F_H / 2 - 10,
            txt: String(ev.dmg), t: 0, life: 0.7, heavy: false, color: '#ff8a2e',
          });
          break;
        case 'hexpop':
          // A lighter, poison-green pop for standing in a hammer hex — no
          // shake or flash, since this repeats several times a second.
          this.burst(ev.x, ev.y, 6, '#55e88d', 200);
          this.dmgPops.push({
            x: ev.x + (Math.random() - 0.5) * 14, y: ev.y,
            txt: String(ev.dmg), t: 0, life: 0.6, heavy: false, color: '#55e88d',
          });
          break;
      }
    }
  }

  // Cast flair per ability, so every ability visibly announces itself.
  // Bubble and counter get persistent auras (drawn each frame while their
  // sim effect lasts); the rest get bursts, rings, or directional streaks.
  _abilityFx(ev) {
    const color = abilityColor(ev.ability === 'anchortp' ? 'anchor' : ev.ability, ev.variant);
    if (color && ev.ability !== 'shockwave') this.casts.push({ ...ev, t: 0, life: .44 });
    switch (ev.ability) {
      case 'bubble':
      case 'counter':
        this.auras.set(ev.id, { kind: ev.ability, color, variant: ev.variant, t: ev.duration ?? (ev.ability === 'bubble' ? 1.8 : .6) });
        this.burst(ev.x, ev.y, 8, color, 170);
        if (ev.variant === 'repulse') this.rings.push({ x: ev.x, y: ev.y, r0: 18, r1: 135, t: 0, life: .32, color, w: 6 });
        break;
      case 'uppercut':
        this.shake = Math.max(this.shake, 5);
        break;
      case 'anchortp':
      case 'blink':
        this.burst(ev.x, ev.y, 12, color, 240);
        break;
      case 'shockwave':
        this.burst(ev.x, ev.y, 8, color, 180);
        break;
      case 'boomerang':
        this.burst(ev.x, ev.y, 8, '#8fd3ff', 200);
        break;
      case 'enemyko': {
        const col = (ENEMY_TYPES[ev.kind] || ENEMY_TYPES.grunt).color;
        this.burst(ev.x, ev.y, ev.kind === 'brute' ? 26 : 18, col, ev.kind === 'brute' ? 440 : 320);
        this.rings.push({ x: ev.x, y: ev.y, r0: 8, r1: 60, t: 0, life: 0.3, color: '#ff7a92', w: 5 });
        this.shake = Math.max(this.shake, ev.kind === 'brute' ? 8 : 4);
        break;
      }
      case 'foefire':
        this.burst(ev.x, ev.y, 6, '#d94fb0', 200);
        break;
      case 'telegraph':
        // a warning flare where a creep is winding up (shot or melee swing)
        this.rings.push({ x: ev.x, y: ev.y, r0: 40, r1: 12, t: 0, life: 0.55, color: '#ffcf4d', w: 4 });
        break;
      case 'strike':
        // the swing itself: a short slash flare across the strike box, so
        // whiffs read as a dodged attack rather than nothing happening
        this.burst(ev.x, ev.y, 6, '#ffd9a0', 200);
        break;
      case 'boss':
        // a boss bars the road: arrival flare + rumble
        this.rings.push({ x: ev.x, y: ev.y, r0: 30, r1: 170, t: 0, life: 0.9, color: '#ff5470', w: 6 });
        this.shake = Math.max(this.shake, 12);
        break;
      case 'bosswarn':
        // ground marker where a delayed boss attack will land
        this.rings.push({ x: ev.x, y: ev.y - 8, r0: 12, r1: ev.r || 150, t: 0, life: ev.life || 1, color: '#ff5470', w: 5 });
        break;
      case 'bosssig':
        // the signature set piece begins: hard sky flash, roar, the biggest
        // shake in the game — this is the "get moving" moment
        this.sigFlash = { t: 0, life: 0.5 };
        this.rings.push({ x: ev.x, y: ev.y, r0: 20, r1: 320, t: 0, life: 1.0, color: '#ff2e63', w: 8 });
        this.shake = Math.max(this.shake, 18);
        this.dmgPops.push({ x: ev.x, y: ev.y - 90, txt: (ev.atk || 'INCOMING').toUpperCase(), t: 0, life: 1.4, heavy: true, color: '#ff2e63' });
        break;
      case 'meteormark':
        // ground marker for one of the meteor slam's boulder impacts
        this.rings.push({ x: ev.x, y: ev.y - 8, r0: 14, r1: ev.r || 130, t: 0, life: ev.life || 1.4, color: '#e8663a', w: 6 });
        break;
      case 'lightningmark':
        // ground marker for one of the lightning storm's bolt strikes
        this.rings.push({ x: ev.x, y: ev.y - 8, r0: 10, r1: ev.r || 95, t: 0, life: ev.life || 1.4, color: '#bfe3ff', w: 5 });
        break;
      case 'meteor':
        // a boulder actually lands
        this.burst(ev.x, ev.y, 26, '#e8663a', 420);
        this.rings.push({ x: ev.x, y: ev.y, r0: 20, r1: (ev.r || 130) * 1.2, t: 0, life: 0.4, color: '#ffb02e', w: 7 });
        this.shake = Math.max(this.shake, 14);
        break;
      case 'lightning':
        // a bolt actually strikes
        this.bolts.push({ x: ev.x, y0: ev.y - 900, y1: ev.y, t: 0, life: 0.22 });
        this.burst(ev.x, ev.y, 22, '#eaf7ff', 400);
        this.rings.push({ x: ev.x, y: ev.y, r0: 12, r1: (ev.r || 95) * 1.3, t: 0, life: 0.3, color: '#bfe3ff', w: 6 });
        this.shake = Math.max(this.shake, 12);
        break;
      case 'laserwarn':
        // the arcane laser's full lane, marked for the entire windup
        this.beams.push({ x0: ev.x0, x1: ev.x1, y: ev.y, t: 0, life: ev.life || 1.6, fire: false });
        break;
      case 'laserfire':
        // the lane lights up solid while the beam actually sweeps it
        this.beams.push({ x0: ev.x0, x1: ev.x1, y: ev.y, t: 0, life: ev.life || 0.7, fire: true });
        this.shake = Math.max(this.shake, 16);
        break;
      case 'laserhit':
        // one segment of the sweep actually connects — a small spark, since
        // the beam itself already carries the big visual and sound
        this.burst(ev.x, ev.y, 8, '#eaf7ff', 260);
        break;
      case 'stomp':
        this.burst(ev.x, ev.y, 16, '#c9b49a', 300);
        this.shake = Math.max(this.shake, 14);
        break;
      case 'sweep':
        // spear haft sweep: a low dust ring whirled around the wielder
        this.rings.push({ x: ev.x, y: ev.y, r0: 16, r1: 120, t: 0, life: 0.3, color: '#d9c9a0', w: 5 });
        this.burst(ev.x, ev.y, 12, '#c9b49a', 280);
        this.shake = Math.max(this.shake, 6);
        break;
      case 'eruption':
        this.burst(ev.x, ev.y, 20, '#ff8a4f', 380);
        this.shake = Math.max(this.shake, 12);
        break;
      case 'bossdown':
        // defeat fireworks to match the heart shower
        this.burst(ev.x, ev.y, 40, '#ff9db3', 420);
        this.rings.push({ x: ev.x, y: ev.y, r0: 20, r1: 230, t: 0, life: 0.8, color: '#ff9db3', w: 6 });
        this.shake = Math.max(this.shake, 16);
        break;
      case 'heart':
        this.burst(ev.x, ev.y, 16, '#ff9db3', 240);
        this.rings.push({ x: ev.x, y: ev.y, r0: 10, r1: 90, t: 0, life: 0.45, color: '#ff5470', w: 5 });
        this.dmgPops.push({ x: ev.x, y: ev.y - 26, txt: '+HP', t: 0, life: 0.7, heavy: false, color: '#7dffa8' });
        break;
    }
  }

  _augmentFx(ev) {
    switch (ev.aug) {
      case 'vampiric':
        this.burst(ev.x, ev.y - 12, 8, '#ff5470', 180);
        this.dmgPops.push({ x: ev.x, y: ev.y - F_H / 2 - 24, txt: 'LEECH', t: 0, life: 0.55, heavy: false, color: '#ff5470' });
        break;
      case 'thorns':
        this.burst(ev.x, ev.y, 10, '#8dde59', 220);
        this.rings.push({ x: ev.x, y: ev.y, r0: 18, r1: 56, t: 0, life: 0.28, color: '#8dde59', w: 5 });
        break;
      case 'berserker':
        this.burst(ev.x, ev.y - F_H / 2, 6, '#ff3d3d', 170);
        this.rings.push({ x: ev.x, y: ev.y, r0: 30, r1: 62, t: 0, life: 0.22, color: '#ff3d3d', w: 4 });
        break;
      case 'acrobat':
        this.burst(ev.x, ev.y, 10, '#b388ff', 240);
        this.dmgPops.push({ x: ev.x, y: ev.y - F_H / 2 - 20, txt: 'JUMPS', t: 0, life: 0.5, heavy: false, color: '#b388ff' });
        break;
      case 'sniper':
        this.burst(ev.x, ev.y, 8, '#ffd23e', 260);
        this.rings.push({ x: ev.x, y: ev.y, r0: 8, r1: 44, t: 0, life: 0.24, color: '#ffd23e', w: 3 });
        break;
      case 'momentum':
        this.burst(ev.x, ev.y, 8, '#ff8a5c', 230);
        this.dmgPops.push({ x: ev.x, y: ev.y - F_H / 2 - 20, txt: 'MOMENTUM', t: 0, life: 0.55, heavy: false, color: '#ff8a5c' });
        break;
      case 'bulwark':
        this.rings.push({ x: ev.x, y: ev.y, r0: 20, r1: 50, t: 0, life: 0.26, color: '#8fd3ff', w: 5 });
        break;
      case 'executioner':
        this.burst(ev.x, ev.y, 12, '#ff2e63', 300);
        this.dmgPops.push({ x: ev.x, y: ev.y - F_H / 2 - 24, txt: 'DOOM', t: 0, life: 0.6, heavy: true, color: '#ff2e63' });
        break;
      case 'reaper':
        this.burst(ev.x, ev.y - 12, 12, '#b388ff', 240);
        this.dmgPops.push({ x: ev.x, y: ev.y - F_H / 2 - 24, txt: 'REAP', t: 0, life: 0.6, heavy: false, color: '#b388ff' });
        break;
    }
  }

  burst(x, y, n, color, speed) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.35 + Math.random() * 0.65);
      this.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.2,
        life: 0.35 + Math.random() * 0.4, t: 0, color,
        r: 2 + Math.random() * 3.5,
      });
    }
  }

  draw(view, dt, myId) {
    const { ctx, canvas } = this;
    const W = canvas.width, H = canvas.height;

    // --- camera: frame all live fighters ---
    const live = view.fighters.filter(f => !f.dead);
    if (view.city) {
      const room = CITY_ROOMS[view.city.room];
      const crew = live.filter(f => !f.parked);
      const local = crew.find(f => f.id === myId) || crew[0];
      const focus = room.limit > 1000 && local ? [local] : crew;
      const xs = focus.length ? focus.map(f => f.x) : [0];
      const lo = Math.min(...xs), hi = Math.max(...xs);
      const zoom = Math.min(W / Math.max(930, hi - lo + 210), H / 555);
      const k = this.cityVisit === view.city.visit ? 1 - Math.pow(.0001, dt) : 1;
      this.cityVisit = view.city.visit;
      const bound = Math.max(0, room.limit + 68 - W / (2 * zoom));
      this.cam.x += (clamp((lo + hi) / 2, -bound, bound) - this.cam.x) * k;
      this.cam.y += ((local ? clamp(local.y * .32 - 125, -245, -135) : -135) - this.cam.y) * k;
      this.cam.zoom += (zoom - this.cam.zoom) * k;
    } else if (live.length) {
      let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
      for (const f of live) {
        minX = Math.min(minX, f.x); maxX = Math.max(maxX, f.x);
        minY = Math.min(minY, f.y); maxY = Math.max(maxY, f.y);
      }
      const pad = 260;
      const tx = (minX + maxX) / 2;
      const ty = (minY + maxY) / 2 - 40;
      const zx = W / (maxX - minX + pad * 2);
      const zy = H / (maxY - minY + pad * 2);
      const tz = Math.max(0.30 * this.dpr, Math.min(1.05 * this.dpr, Math.min(zx, zy)));
      const k = 1 - Math.pow(0.001, dt);
      this.cam.x += (tx - this.cam.x) * k;
      this.cam.y += (ty - this.cam.y) * k;
      this.cam.zoom += (tz - this.cam.zoom) * k;
    }
    this.shake = Math.max(0, this.shake - dt * 60);
    const shx = (Math.random() - 0.5) * this.shake * this.dpr;
    const shy = (Math.random() - 0.5) * this.shake * this.dpr;

    // --- background (themed per map) ---
    const t = performance.now() / 1000;
    const biomeTheme = this.mapId === 'expanse' ? expanseBiomeAt(this.expanseSeed, this.cam.x) : null;
    const soundMap = view.city?.room ?? (biomeTheme?.blend > .5 ? biomeTheme.next : biomeTheme?.id) ?? this.mapId;
    SFX.setStage(soundMap, this.cam.x, W / (2 * this.cam.zoom));
    SFX.syncCharges(view.fighters);
    if (this.panorama) {
      drawArenaBackdrop(ctx, this.panorama, this.arenaArt, W, H, this.cam);
    } else if (!view.city) {
      const th = biomeTheme?.blend ? blendTheme(THEMES[biomeTheme.id], THEMES[biomeTheme.next], biomeTheme.blend)
        : biomeTheme ? THEMES[biomeTheme.id] : this.theme;
      const grd = ctx.createLinearGradient(0, 0, 0, H);
      grd.addColorStop(0, th.sky[0]);
      grd.addColorStop(0.6, th.sky[1]);
      grd.addColorStop(1, th.sky[2]);
      ctx.fillStyle = grd;
      ctx.fillRect(0, 0, W, H);

      this._motif(ctx, W, H, t);

      ctx.fillStyle = '#ffffff';
      for (const s of this.stars) {
        const px = W / 2 + (s.x - this.cam.x * 0.15) * this.dpr * 0.5;
        const py = H / 2 + (s.y - this.cam.y * 0.15) * this.dpr * 0.5;
        if (px < 0 || px > W || py < 0 || py > H) continue;
        ctx.globalAlpha = (0.3 + 0.3 * Math.sin(t * 2 + s.tw)) * th.stars;
        ctx.fillRect(px, py, s.s * this.dpr, s.s * this.dpr);
      }
      ctx.globalAlpha = 1;
    }

    ctx.save();
    ctx.translate(W / 2 + shx, H / 2 + shy);
    ctx.scale(this.cam.zoom, this.cam.zoom);
    ctx.translate(-this.cam.x, -this.cam.y);

    if (this.city) this._cityBackdrop(ctx, t);
    if (this.mesas) this._mesaBackdrop(ctx, t);
    if (this.flora) this._floraBackdrop(ctx, t);
    if (this.isles) this._isleBackdrop(ctx, t);
    if (this.works) this._worksBackdrop(ctx, t);
    this.cityRoom = view.city?.room;
    if (view.city) drawCity(ctx, view, this.cam, canvas, t);
    else this._stage(ctx, view.tick ?? 0, t);
    if (!view.city && this.theme.ambient) this._ambient(ctx, dt, t);

    // tick down hit flashes
    for (const [id, v] of this.flash) {
      if (v - dt <= 0) this.flash.delete(id);
      else this.flash.set(id, v - dt);
    }
    // tick down landing squashes
    for (const [id, s] of this.squash) {
      if ((s.t -= dt) <= 0) this.squash.delete(id);
    }

    // The prospective bomb arc is private information: only the thrower
    // sees it while charging. It uses the same launch equation as the sim.
    const thrower = (view.fighters || []).find(f => f.id === myId);
    if (thrower?.weapon === 'bombs' && thrower.state === 'charge' && thrower.atk === 'bomb') {
      this._bombTrajectory(ctx, thrower, view.tick ?? 0, t);
    }

    // projectiles
    for (const p of view.projectiles || []) {
      ctx.save();
      ctx.translate(p.x, p.y);
      if (p.kind === 'bomb') {
        const blast = p.bombR || 75;
        const pulse = .55 + .25 * Math.sin(t * 10 + p.eid);
        // Once released, the danger radius is public to every player.
        ctx.strokeStyle = `rgba(255,84,112,${pulse.toFixed(2)})`;
        ctx.lineWidth = 4; ctx.setLineDash([12, 8]); ctx.lineDashOffset = -t * 55;
        ctx.beginPath(); ctx.arc(0, 0, blast, 0, 7); ctx.stroke();
        ctx.setLineDash([]);
        // Forged shell and a bright fuse socket.
        const shell = ctx.createRadialGradient(-5, -6, 1, 0, 0, p.r || 13);
        shell.addColorStop(0, '#75869b'); shell.addColorStop(.5, '#303d52');
        shell.addColorStop(1, '#101724');
        ctx.fillStyle = shell;
        ctx.beginPath(); ctx.arc(0, 0, p.r || 13, 0, 7); ctx.fill();
        ctx.fillStyle = '#f4ba6a'; ctx.fillRect(2, -14, 7, 5);
        ctx.fillStyle = '#c9d9e8'; ctx.beginPath(); ctx.arc(-5, -6, 2, 0, 7); ctx.fill();
        ctx.strokeStyle = '#ffb02e'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(5, -10); ctx.quadraticCurveTo(12, -20, 16, -13); ctx.stroke();
        ctx.fillStyle = '#ffd23e'; ctx.beginPath(); ctx.arc(16, -13, 3 + pulse * 2, 0, 7); ctx.fill();
      } else if (p.kind === 'hammerwave') {
        const r = p.r || 40;
        const armed = !(p.arm > 0);
        const pulse = .65 + .35 * Math.sin(t * 18 + p.eid);
        // True, unsquashed hexagons in every direction.
        const hex = (rad) => {
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const a = Math.PI / 6 + i * Math.PI / 3;
            const x = Math.cos(a) * rad, y = Math.sin(a) * rad;
            if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
          }
          ctx.closePath();
        };
        if (armed) {
          const g = ctx.createRadialGradient(0, 0, r * .15, 0, 0, r);
          g.addColorStop(0, 'rgba(210,255,221,.88)');
          g.addColorStop(1, 'rgba(35,190,105,.12)');
          hex(r);
          ctx.fillStyle = g; ctx.fill();
          ctx.strokeStyle = '#55e88d'; ctx.lineWidth = 7; ctx.stroke();
          ctx.strokeStyle = 'rgba(174,255,201,.65)'; ctx.lineWidth = 3;
          hex(r * .62); ctx.stroke();
        } else {
          ctx.strokeStyle = `rgba(72,226,132,${(.55 + .4 * pulse).toFixed(2)})`;
          ctx.lineWidth = 5; ctx.setLineDash([9, 6]); ctx.lineDashOffset = -t * 70;
          hex(r);
          ctx.stroke();
        }
      } else if (p.kind === 'boomerang') {
        // spin-blur halo so the blade reads against light skies too
        ctx.strokeStyle = 'rgba(10, 24, 46, .35)';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, 19, 0, 7); ctx.stroke();
        ctx.rotate(t * 18 + p.eid);
        ctx.fillStyle = '#35a4e8';                    // deeper than any sky
        roundRect(ctx, -17, -5, 34, 10, 5); ctx.fill();
        roundRect(ctx, -5, -17, 10, 34, 5); ctx.fill();
        ctx.strokeStyle = 'rgba(8, 18, 40, .8)';      // dark rim on the blades
        ctx.lineWidth = 2.5;
        roundRect(ctx, -17, -5, 34, 10, 5); ctx.stroke();
        roundRect(ctx, -5, -17, 10, 34, 5); ctx.stroke();
        ctx.fillStyle = '#eaf7ff';
        ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, 7); ctx.fill();
      } else if (p.kind === 'hook') {
        drawHook(ctx, p, view.fighters.find(f => f.id === p.owner), t);
      } else if (p.kind === 'burst') {
        // arcane orb: white-hot core in a violet halo, throbbing as it
        // flies — its size is the actual hit radius from the sim
        const r = p.r || 14;
        const throb = 1 + Math.sin(t * 22 + p.eid) * 0.15;
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.9 * throb);
        g.addColorStop(0, 'rgba(255,255,255,.95)');
        g.addColorStop(0.35, 'rgba(179,136,255,.85)');
        g.addColorStop(1, 'rgba(56,182,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, r * 1.9 * throb, 0, 7); ctx.fill();
        ctx.fillStyle = '#f0e8ff';
        ctx.beginPath(); ctx.arc(0, 0, r * 0.55 * throb, 0, 7); ctx.fill();
      } else if (p.kind === 'trap' || p.kind === 'spring') {
        drawTrap(ctx, p, t);
      } else if (p.kind === 'anchor') {
        drawBeacon(ctx, p, t);
      } else if (p.kind === 'foeshot') {
        // creep spitball: a sickly violet orb with a little trailing wisp
        const throb = 1 + Math.sin(t * 24 + p.eid) * 0.18;
        ctx.rotate(Math.atan2(p.vy || 0, p.vx || 1));
        ctx.fillStyle = 'rgba(217,79,176,.35)';
        ctx.beginPath(); ctx.ellipse(-8, 0, 14, 6, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#d94fb0';
        ctx.beginPath(); ctx.arc(0, 0, 11 * throb, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffdff4';
        ctx.beginPath(); ctx.arc(0, 0, 5 * throb, 0, 7); ctx.fill();
      } else {
        drawFireShot(ctx, p, t);
      }
      ctx.restore();
    }

    // co-op creeps + heart drops, under the fighters
    const halfW = W / (this.cam.zoom * 2) + 80;
    const halfH = H / (this.cam.zoom * 2) + 80;
    const left = this.cam.x - halfW, right = this.cam.x + halfW;
    const top = this.cam.y - halfH, bottom = this.cam.y + halfH;
    for (const e of view.enemies || []) {
      const ty = ENEMY_TYPES[e.kind] || ENEMY_TYPES.grunt;
      // summons materialize in over a beat, and their disappearance is
      // watched so a ghost can dissolve out where they stood
      let appear = 1;
      if (e.ally) {
        const age = this.allyAges.get(e.eid) ?? 0;
        this.allyAges.set(e.eid, age + dt);
        appear = Math.min(1, age / 0.35);
        this._allyNow.set(e.eid, { x: e.x, y: e.y, kind: e.kind, facing: e.facing });
      }
      if (e.x + ty.w / 2 < left || e.x - ty.w / 2 > right || e.y + ty.h / 2 < top || e.y - ty.h / 2 > bottom) continue;
      if (ty.boss && e.windup > 0) this._bossTelegraph(ctx, e, ty, t);
      this._enemy(ctx, e, t, appear);
    }
    // a summon gone from the view dissolves out: the spawn animation run
    // backwards over the last spot it was drawn
    for (const [eid, last] of this._allySeen) {
      if (this._allyNow.has(eid)) continue;
      this.despawns.push({ eid, ...last, t: 0 });
      this.allyAges.delete(eid);
    }
    const swap = this._allySeen;
    this._allySeen = this._allyNow;
    this._allyNow = swap;
    this._allyNow.clear();
    for (const gst of this.despawns) {
      gst.t += dt;
      const k = gst.t / 0.4;
      if (k >= 1) continue;
      this._enemy(ctx, { ...gst, hp: 1, maxHp: 1, hurt: false, windup: 0, elite: false, ally: true }, t, 1 - k);
    }
    this.despawns = this.despawns.filter(g => g.t < 0.4);
    for (const h of view.hearts || []) {
      if (h.x < left || h.x > right || h.y < top || h.y > bottom) continue;
      this._heart(ctx, h, t);
    }
    if (view.beacon) this._beacon(ctx, view.beacon, t, view.fighters);

    for (const f of view.fighters) if (!f.dead) Renderer.drawFighter(ctx, f, f.id === myId, t, this.squash.get(f.id), this.flash.get(f.id));

    // attack hitboxes — the exact rects the sim tests, drawn in world space
    // so squash & stretch never distorts them
    for (const f of view.fighters) if (!f.dead && f.hb) this._hitbox(ctx, f, t);

    // expanding shock rings (gale gusts, shockwave blasts, blink pops)
    for (const ev of this.casts) {
      ev.t += dt;
      if (ev.t < ev.life) drawAbilityCast(ctx, ev, ev.t / ev.life);
    }
    this.casts = this.casts.filter(ev => ev.t < ev.life);
    for (const blast of this.blasts) {
      blast.t += dt;
      const k = Math.min(1, blast.t / blast.life);
      const radius = blast.r * Math.min(1, .35 + k * 4);
      ctx.save(); ctx.translate(blast.x, blast.y);
      ctx.globalAlpha = (1 - k) * .85;
      const fire = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
      fire.addColorStop(0, k < .25 ? '#fff6cf' : '#ffd06b');
      fire.addColorStop(.35, '#ffaf32'); fire.addColorStop(.7, '#ed5929');
      fire.addColorStop(1, 'rgba(105,47,42,0)');
      ctx.fillStyle = fire;
      ctx.beginPath(); ctx.arc(0, 0, radius, 0, 7); ctx.fill();
      // Soft smoke petals replace the oversized uniform spark shower.
      for (let i = 0; i < 7; i++) {
        const a = i * Math.PI * 2 / 7;
        ctx.fillStyle = `rgba(91,69,65,${k * .55})`;
        ctx.beginPath(); ctx.arc(Math.cos(a) * radius * .65,
          Math.sin(a) * radius * .65 - k * 12, radius * (.15 + k * .12), 0, 7); ctx.fill();
      }
      ctx.restore();
    }
    this.blasts = this.blasts.filter(b => b.t < b.life);
    for (const ring of this.rings) {
      ring.t += dt;
      const k = Math.min(1, ring.t / ring.life);
      if (k >= 1) continue;
      const ease = 1 - (1 - k) * (1 - k);      // fast out, soft landing
      ctx.globalAlpha = (1 - k) * 0.9;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = ring.w * (1 - k * 0.6);
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.r0 + (ring.r1 - ring.r0) * ease, 0, 7);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    this.rings = this.rings.filter(r => r.t < r.life);

    // boss signature: falling lightning — a jagged flash from off the top
    // of the screen down to the strike point
    for (const b of this.bolts) {
      b.t += dt;
      const k = b.t / b.life;
      if (k >= 1) continue;
      ctx.globalAlpha = (1 - k) * 0.95;
      let x = b.x, y = b.y0;
      ctx.beginPath();
      ctx.moveTo(x, y);
      const steps = 7;
      for (let i = 1; i <= steps; i++) {
        y = b.y0 + (b.y1 - b.y0) * (i / steps);
        x = b.x + (Math.random() - 0.5) * 26;
        ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(191,227,255,.5)';
      ctx.lineWidth = 14 * (1 - k * 0.5);
      ctx.stroke();
      ctx.strokeStyle = '#eaf7ff';
      ctx.lineWidth = 4 * (1 - k * 0.5);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    this.bolts = this.bolts.filter(b => b.t < b.life);

    // boss signature: arcane laser lane — a dashed warning band while it
    // charges, a blinding solid core the instant it actually fires
    for (const b of this.beams) {
      b.t += dt;
      const k = b.t / b.life;
      if (k >= 1) continue;
      const bx0 = Math.min(b.x0, b.x1), bx1 = Math.max(b.x0, b.x1);
      const y0 = b.y - 1400, y1 = b.y + 30;
      if (b.fire) {
        const flick = 0.75 + Math.random() * 0.25;
        ctx.globalAlpha = (1 - k * 0.6) * flick;
        const g = ctx.createLinearGradient(bx0, 0, bx1, 0);
        g.addColorStop(0, 'rgba(196,79,232,0)');
        g.addColorStop(0.5, 'rgba(255,255,255,.9)');
        g.addColorStop(1, 'rgba(196,79,232,0)');
        ctx.fillStyle = g;
        ctx.fillRect(bx0, y0, bx1 - bx0, y1 - y0);
      } else {
        const pulse = 0.35 + 0.25 * Math.sin(t * 14);
        ctx.globalAlpha = pulse * (1 - k * 0.3);
        ctx.fillStyle = 'rgba(196,79,232,.12)';
        ctx.fillRect(bx0, y0, bx1 - bx0, y1 - y0);
        ctx.strokeStyle = '#c44fe8';
        ctx.setLineDash([14, 8]);
        ctx.lineDashOffset = -t * 60;
        ctx.lineWidth = 4;
        ctx.strokeRect(bx0, y0, bx1 - bx0, y1 - y0);
        ctx.setLineDash([]);
      }
    }
    ctx.globalAlpha = 1;
    this.beams = this.beams.filter(b => b.t < b.life);

    // timed fighter auras: bubble shield dome & counter parry stance.
    // Timers tick for every entry (even fighters missing from this frame's
    // view) so auras can't outlive their owner; drawing is per-fighter.
    for (const [id, a] of this.auras) {
      if ((a.t -= dt) <= 0) this.auras.delete(id);
    }
    for (const f of view.fighters) {
      const a = this.auras.get(f.id);
      if (!a || f.dead) continue;
      ctx.save();
      ctx.translate(f.x, f.y);
      if (a.kind === 'bubble') {
        // shimmering soap-bubble dome, straining (flickering) as it expires
        const wob = 1 + Math.sin(t * 9) * 0.04;
        const dying = a.t < 0.4 ? 0.4 + 0.6 * Math.abs(Math.sin(t * 25)) : 1;
        const r = 52 * wob;
        const g = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r);
        g.addColorStop(0, 'rgba(127, 233, 255, 0)');
        g.addColorStop(0.8, 'rgba(127, 233, 255, .10)');
        g.addColorStop(1, 'rgba(127, 233, 255, .38)');
        ctx.globalAlpha = dying;
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
        ctx.strokeStyle = a.color;
        ctx.lineWidth = 2.5;
        ctx.stroke();
        // gliding highlight arc
        ctx.strokeStyle = 'rgba(255,255,255,.9)';
        ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.arc(0, 0, r - 6, t * 2.2, t * 2.2 + 0.9); ctx.stroke();
        if (a.variant === 'prism') {
          ctx.strokeStyle = a.color; ctx.lineWidth = 2;
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const angle = i * Math.PI / 3 + t * .65;
            const x = Math.cos(angle) * (r - 2), y = Math.sin(angle) * (r - 2);
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          }
          ctx.closePath(); ctx.stroke();
        }
      } else if (a.kind === 'counter') {
        // spinning parry brackets that tighten as the window closes
        const r = 44 + a.t * 26;
        ctx.strokeStyle = a.color;
        ctx.lineWidth = 5;
        ctx.globalAlpha = 0.55 + 0.45 * Math.sin(t * 22);
        for (const off of [0, Math.PI]) {
          ctx.beginPath(); ctx.arc(0, 0, r, t * 7 + off, t * 7 + off + 1.15); ctx.stroke();
        }
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = a.color;
        const eyeY = -F_H / 2 - 18;
        if (a.variant === 'foresight') {
          ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.moveTo(-14, eyeY);
          ctx.quadraticCurveTo(0, eyeY - 14, 14, eyeY);
          ctx.quadraticCurveTo(0, eyeY + 14, -14, eyeY); ctx.stroke();
          ctx.beginPath(); ctx.arc(Math.sin(t * 5) * 3, eyeY, 3, 0, 7); ctx.fill();
        } else {
          ctx.font = 'italic 900 17px system-ui, sans-serif';
          ctx.textAlign = 'center'; ctx.fillText('!', 0, eyeY);
        }
      }
      ctx.restore();
    }

    // particles
    for (const p of this.particles) {
      p.t += dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vy += 900 * dt;
      const a = 1 - p.t / p.life;
      if (a <= 0) continue;
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * a + 0.5, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    this.particles = this.particles.filter(p => p.t < p.life);

    // floating damage numbers
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const d of this.dmgPops) {
      d.t += dt;
      const k = d.t / d.life;
      if (k >= 1) continue;
      const pop = Math.min(1, d.t * 9);          // quick scale-in punch
      const size = (d.heavy ? 32 : 22) * (0.5 + 0.5 * pop);
      ctx.globalAlpha = 1 - k * k;
      ctx.font = `italic 900 ${size}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(10, 12, 25, .75)';
      ctx.fillStyle = d.color || (d.heavy ? '#ffdd55' : '#ffffff');
      const y = d.y - 46 * k;
      ctx.strokeText(d.txt, d.x, y);
      ctx.fillText(d.txt, d.x, y);
    }
    ctx.globalAlpha = 1;
    this.dmgPops = this.dmgPops.filter(d => d.t < d.life);

    ctx.restore();

    // boss signature: a hard red pulse across the whole screen the instant
    // one begins, on top of everything else — the unmissable "move now" cue
    if (this.sigFlash) {
      this.sigFlash.t += dt;
      const k = this.sigFlash.t / this.sigFlash.life;
      if (k < 1) {
        ctx.fillStyle = `rgba(255,45,72,${(0.35 * (1 - k)).toFixed(2)})`;
        ctx.fillRect(0, 0, W, H);
      } else this.sigFlash = null;
    }
  }

  // Sky centerpiece per theme: parallaxes gently with the camera.
  _motif(ctx, W, H, t) {
    const px = W * 0.72 - this.cam.x * 0.05 * this.dpr;
    const py = H * 0.26 - this.cam.y * 0.05 * this.dpr;
    const r = Math.min(W, H) * 0.09;
    if (this.theme.motif === 'ringworld') {
      // vast ringed gas giant looming over the cloud sea, twin moons circling
      const gy = H * 0.3 - this.cam.y * 0.05 * this.dpr;
      const R = r * 2.3;
      const g = ctx.createRadialGradient(px, gy, R * 0.3, px, gy, R * 2.6);
      g.addColorStop(0, 'rgba(255, 190, 150, .22)');
      g.addColorStop(1, 'rgba(255, 190, 150, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(px - R * 2.6, gy - R * 2.6, R * 5.2, R * 5.2);
      const body = ctx.createLinearGradient(px, gy - R, px, gy + R);
      body.addColorStop(0, '#f2b98e');
      body.addColorStop(0.45, '#d98a70');
      body.addColorStop(0.75, '#9c5e78');
      body.addColorStop(1, '#6b4a7c');
      ctx.fillStyle = body;
      ctx.globalAlpha = 0.95;
      ctx.beginPath(); ctx.arc(px, gy, R, 0, 7); ctx.fill();
      ctx.globalAlpha = 0.35;                          // banded weather stripes
      ctx.strokeStyle = '#7c4458';
      ctx.lineWidth = R * 0.09;
      for (const [dy, sw] of [[-0.42, 0.85], [-0.1, 0.98], [0.28, 0.92]]) {
        ctx.beginPath();
        ctx.ellipse(px, gy + R * dy, R * sw, R * 0.13, 0, 0, 7);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.save();                                      // ring plane, tilted
      ctx.translate(px, gy);
      ctx.rotate(-0.22);
      ctx.strokeStyle = 'rgba(240, 214, 170, .55)';
      ctx.lineWidth = R * 0.1;
      ctx.beginPath(); ctx.ellipse(0, 0, R * 1.75, R * 0.42, 0, 0, 7); ctx.stroke();
      ctx.strokeStyle = 'rgba(240, 214, 170, .25)';
      ctx.lineWidth = R * 0.05;
      ctx.beginPath(); ctx.ellipse(0, 0, R * 2.05, R * 0.5, 0, 0, 7); ctx.stroke();
      ctx.fillStyle = body;                            // planet hides the far ring arc
      ctx.beginPath(); ctx.arc(0, 0, R * 0.99, Math.PI, 0); ctx.fill();
      ctx.restore();
      for (let i = 0; i < 2; i++) {                    // twin moons on slow orbits
        const a = t * (0.1 + i * 0.06) + i * 2.6;
        const mx = px + Math.cos(a) * R * (2.3 + i * 0.5);
        const my = gy + Math.sin(a) * R * 0.35;
        ctx.fillStyle = i ? '#cfd6f2' : '#f2e6cf';
        ctx.globalAlpha = 0.9;
        ctx.beginPath(); ctx.arc(mx, my, r * (0.16 - i * 0.05), 0, 7); ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (this.theme.motif === 'cagedstar') {
      // caged star: a white-hot artificial sun seething inside slowly
      // precessing magnetic containment rings, arcing against its cage
      const sx = W * 0.7 - this.cam.x * 0.05 * this.dpr;
      const sy = H * 0.3 - this.cam.y * 0.05 * this.dpr;
      const R = r * 1.15;
      const seethe = 1 + Math.sin(t * 2.3) * 0.04 + Math.sin(t * 5.1) * 0.02;
      const halo = ctx.createRadialGradient(sx, sy, 0, sx, sy, R * 3.2 * seethe);
      halo.addColorStop(0, 'rgba(190, 255, 235, .55)');
      halo.addColorStop(0.3, 'rgba(94, 242, 192, .28)');
      halo.addColorStop(1, 'rgba(94, 242, 192, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(sx - R * 3.2, sy - R * 3.2, R * 6.4, R * 6.4);
      // three containment rings, each precessing at its own rate
      const rings = [
        { tilt: 0.5 + t * 0.05, squash: 0.34, rr: 1.9 },
        { tilt: -0.9 + t * 0.037, squash: 0.3, rr: 1.62 },
        { tilt: 0.15 - t * 0.043, squash: 0.42, rr: 2.18 },
      ];
      const ring = (rg, near) => {
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(rg.tilt);
        ctx.strokeStyle = near ? 'rgba(205, 255, 238, .75)' : 'rgba(94, 242, 192, .26)';
        ctx.lineWidth = R * (near ? 0.07 : 0.05);
        ctx.beginPath();
        // canvas y is down: 0..PI sweeps the lower (near) half of the ellipse
        ctx.ellipse(0, 0, R * rg.rr, R * rg.rr * rg.squash, 0, near ? 0 : Math.PI, near ? Math.PI : Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      };
      for (const rg of rings) ring(rg, false);         // far arcs behind the star
      const core = ctx.createRadialGradient(sx - R * 0.15, sy - R * 0.15, 0, sx, sy, R * 0.75 * seethe);
      core.addColorStop(0, '#ffffff');
      core.addColorStop(0.55, '#bffff0');
      core.addColorStop(1, '#3ee6b0');
      ctx.fillStyle = core;
      ctx.beginPath(); ctx.arc(sx, sy, R * 0.72 * seethe, 0, 7); ctx.fill();
      for (const rg of rings) ring(rg, true);          // near arcs over the star
      // plasma arcs: the star lashes out at a ring node now and then
      for (let i = 0; i < rings.length; i++) {
        if (Math.sin(t * (2.1 + i * 0.83) + i * 2.4) < 0.82) continue;
        const rg = rings[i];
        const a = t * (0.6 + i * 0.3) + i * 2.1;
        const lx = Math.cos(a) * R * rg.rr, ly = Math.sin(a) * R * rg.rr * rg.squash;
        const ex = sx + lx * Math.cos(rg.tilt) - ly * Math.sin(rg.tilt);
        const ey = sy + lx * Math.sin(rg.tilt) + ly * Math.cos(rg.tilt);
        const dx = ex - sx, dy = ey - sy, len = Math.hypot(dx, dy) || 1;
        const ux = dx / len, uy = dy / len;
        ctx.strokeStyle = 'rgba(215, 255, 242, .85)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(sx + ux * R * 0.72, sy + uy * R * 0.72);
        for (let s = 1; s <= 4; s++) {
          const d = R * 0.72 + (len - R * 0.72) * (s / 4);
          const jag = s === 4 ? 0 : Math.sin(t * 31 + i * 7 + s * 5) * R * 0.12;
          ctx.lineTo(sx + ux * d - uy * jag, sy + uy * d + ux * jag);
        }
        ctx.stroke();
        const spark = ctx.createRadialGradient(ex, ey, 0, ex, ey, R * 0.22);
        spark.addColorStop(0, 'rgba(235, 255, 248, .9)');
        spark.addColorStop(1, 'rgba(94, 242, 192, 0)');
        ctx.fillStyle = spark;
        ctx.fillRect(ex - R * 0.22, ey - R * 0.22, R * 0.44, R * 0.44);
      }
    } else if (this.theme.motif === 'moon') {
      ctx.fillStyle = '#e8ecff';
      ctx.globalAlpha = 0.9;
      ctx.beginPath(); ctx.arc(px, py, r, 0, 7); ctx.fill();
      ctx.fillStyle = this.theme.sky[0];               // bite = crescent
      ctx.beginPath(); ctx.arc(px + r * 0.45, py - r * 0.18, r * 0.85, 0, 7); ctx.fill();
      ctx.globalAlpha = 1;
    } else if (this.theme.motif === 'sun') {
      const sy = H * 0.52 - this.cam.y * 0.05 * this.dpr;
      const g = ctx.createRadialGradient(px, sy, 0, px, sy, r * 3);
      g.addColorStop(0, 'rgba(255, 210, 62, .95)');
      g.addColorStop(0.35, 'rgba(255, 138, 46, .55)');
      g.addColorStop(1, 'rgba(255, 138, 46, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(px - r * 3, sy - r * 3, r * 6, r * 6);
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath(); ctx.arc(px, sy, r * 1.15, 0, 7); ctx.fill();
    } else if (this.theme.motif === 'forgesun') {
      // a smoke-smothered sun sunk low behind the works, more furnace-glow
      // than daylight, its bloom pulsing like a breathing bellows
      const sx = W * 0.3 - this.cam.x * 0.04 * this.dpr;
      const sy = H * 0.42 - this.cam.y * 0.04 * this.dpr;
      const breathe = 1 + Math.sin(t * 0.8) * 0.06;
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 3.4 * breathe);
      g.addColorStop(0, 'rgba(255, 120, 40, .8)');
      g.addColorStop(0.4, 'rgba(200, 60, 24, .32)');
      g.addColorStop(1, 'rgba(200, 60, 24, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(sx - r * 3.4, sy - r * 3.4, r * 6.8, r * 6.8);
      ctx.fillStyle = '#ff7a30';
      ctx.globalAlpha = 0.9;
      ctx.beginPath(); ctx.arc(sx, sy, r * 0.95, 0, 7); ctx.fill();
      ctx.globalAlpha = 0.5;                           // smoke bands slicing the disc
      ctx.fillStyle = '#1c0906';
      for (const [dy, hh] of [[-0.25, 0.16], [0.15, 0.12], [0.45, 0.2]]) {
        ctx.fillRect(sx - r * 1.4, sy + r * dy - r * hh / 2
          + Math.sin(t * 0.3 + dy * 9) * r * 0.05, r * 2.8, r * hh);
      }
      ctx.globalAlpha = 1;
    } else if (this.theme.motif === 'aurora') {
      ctx.lineWidth = Math.max(8, H * 0.045);
      ctx.lineCap = 'round';
      for (let b = 0; b < 3; b++) {
        ctx.strokeStyle = b === 1 ? 'rgba(61, 220, 164, .16)' : 'rgba(56, 182, 255, .12)';
        ctx.beginPath();
        for (let i = 0; i <= 8; i++) {
          const x = (W / 8) * i;
          const y = H * (0.16 + b * 0.07)
            + Math.sin(t * 0.35 + i * 0.9 + b * 2.1) * H * 0.05
            - this.cam.y * 0.04 * this.dpr;
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.stroke();
      }
    } else if (this.theme.motif === 'noon') {
      // white-hot noon sun, high and merciless, buzzards riding the thermals
      const sx = W * 0.62 - this.cam.x * 0.04 * this.dpr;
      const sy = H * 0.13 - this.cam.y * 0.04 * this.dpr;
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 4);
      g.addColorStop(0, 'rgba(255, 252, 235, .95)');
      g.addColorStop(0.25, 'rgba(255, 244, 200, .45)');
      g.addColorStop(1, 'rgba(255, 244, 200, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(sx - r * 4, sy - r * 4, r * 8, r * 8);
      ctx.fillStyle = '#fffdf2';
      ctx.beginPath(); ctx.arc(sx, sy, r * 0.85, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(255, 250, 220, .5)';   // glare ring
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(sx, sy, r * 1.5 + Math.sin(t * 0.9) * r * 0.08, 0, 7); ctx.stroke();
      // buzzards: lazy dark chevrons wheeling under the glare
      ctx.strokeStyle = 'rgba(40, 30, 24, .75)';
      ctx.lineWidth = Math.max(2, r * 0.045);
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const a = t * (0.14 + i * 0.05) + i * 2.4;
        const bx = sx + Math.cos(a) * r * (2.6 + i * 0.8);
        const by = sy + r * (1.7 + i * 0.5) + Math.sin(a) * r * 0.5;
        const flap = Math.sin(t * (2.2 + i * 0.5) + i) * 0.35;
        const s = r * (0.16 - i * 0.03);
        ctx.beginPath();
        ctx.moveTo(bx - s, by - s * (0.3 - flap));
        ctx.quadraticCurveTo(bx, by + s * flap, bx + s, by - s * (0.3 - flap));
        ctx.stroke();
      }
    } else if (this.theme.motif === 'duskmoth') {
      // low honeyed dusk moon behind the flora, giant moths drifting past
      const my = H * 0.34 - this.cam.y * 0.05 * this.dpr;
      const R = r * 1.5;
      const g = ctx.createRadialGradient(px, my, R * 0.5, px, my, R * 3);
      g.addColorStop(0, 'rgba(255, 226, 170, .4)');
      g.addColorStop(0.5, 'rgba(255, 200, 150, .14)');
      g.addColorStop(1, 'rgba(255, 200, 150, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(px - R * 3, my - R * 3, R * 6, R * 6);
      ctx.fillStyle = '#ffe9c4';
      ctx.globalAlpha = 0.95;
      ctx.beginPath(); ctx.arc(px, my, R, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(220, 174, 130, .5)';     // maria
      ctx.beginPath(); ctx.arc(px - R * 0.25, my - R * 0.1, R * 0.26, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(px + R * 0.3, my + R * 0.26, R * 0.17, 0, 7); ctx.fill();
      ctx.globalAlpha = 1;
      // moths: pale wings beating slow ellipses through the moonlight
      for (let i = 0; i < 2; i++) {
        const a = t * (0.22 + i * 0.09) + i * 3.1;
        const mx = px + Math.cos(a) * R * (2.1 + i * 0.7);
        const myy = my + Math.sin(a * 1.7) * R * 0.8 + i * R * 0.5;
        const beat = Math.abs(Math.sin(t * (6 - i * 1.5) + i * 2));
        const s = R * (0.14 - i * 0.03);
        ctx.fillStyle = `rgba(240, 226, 200, ${0.5 + 0.3 * beat})`;
        ctx.beginPath();                             // two wing lobes
        ctx.ellipse(mx - s * 0.6, myy, s * (0.4 + 0.5 * beat), s, -0.5, 0, 7);
        ctx.ellipse(mx + s * 0.6, myy, s * (0.4 + 0.5 * beat), s, 0.5, 0, 7);
        ctx.fill();
      }
    } else if (this.theme.motif === 'neonmoon') {
      // oversized rain-haloed moon hanging over the metropolis
      const R = r * 1.9;
      const g = ctx.createRadialGradient(px, py, R * 0.5, px, py, R * 2.6);
      g.addColorStop(0, 'rgba(150, 200, 255, .30)');
      g.addColorStop(0.5, 'rgba(120, 150, 255, .10)');
      g.addColorStop(1, 'rgba(120, 150, 255, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(px - R * 2.6, py - R * 2.6, R * 5.2, R * 5.2);
      ctx.fillStyle = '#cfe0ff';
      ctx.globalAlpha = 0.95;
      ctx.beginPath(); ctx.arc(px, py, R, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(140, 160, 210, .5)';       // maria
      ctx.beginPath(); ctx.arc(px - R * 0.3, py - R * 0.15, R * 0.3, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(px + R * 0.25, py + R * 0.3, R * 0.2, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(px + R * 0.1, py - R * 0.42, R * 0.13, 0, 7); ctx.fill();
      // cloud shreds dragging across the face
      ctx.fillStyle = this.theme.sky[1];
      ctx.globalAlpha = 0.75;
      for (let i = 0; i < 3; i++) {
        const cx = px + (((t * (14 + i * 5) + i * 300) % (R * 6)) - R * 3);
        const cy = py - R * 0.4 + i * R * 0.42;
        ctx.beginPath();
        ctx.ellipse(cx, cy, R * (0.7 - i * 0.12), R * 0.11, 0, 0, 7);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (this.theme.motif === 'eclipse') {
      // eclipsed sun: searing corona bleeding around a black disc
      const breathe = 1 + Math.sin(t * 0.8) * 0.05;
      const g = ctx.createRadialGradient(px, py, r * 0.7, px, py, r * 3.1 * breathe);
      g.addColorStop(0, 'rgba(255, 150, 70, .55)');
      g.addColorStop(0.4, 'rgba(255, 110, 60, .22)');
      g.addColorStop(1, 'rgba(255, 110, 60, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(px - r * 3.2, py - r * 3.2, r * 6.4, r * 6.4);
      ctx.fillStyle = '#0d0a10';
      ctx.beginPath(); ctx.arc(px, py, r * 1.02, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(255, 205, 140, .9)';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(px, py, r * 1.04, 0, 7); ctx.stroke();
      // diamond-ring glint crawling along the limb
      const ga = t * 0.11;
      const gx = px + Math.cos(ga) * r * 1.04, gy = py + Math.sin(ga) * r * 1.04;
      const dg = ctx.createRadialGradient(gx, gy, 0, gx, gy, r * 0.55);
      dg.addColorStop(0, 'rgba(255, 240, 210, .95)');
      dg.addColorStop(1, 'rgba(255, 240, 210, 0)');
      ctx.fillStyle = dg;
      ctx.fillRect(gx - r * 0.55, gy - r * 0.55, r * 1.1, r * 1.1);
    }
  }

  _stage(ctx, tickF = 0, t = 0) {
    const plats = platsAt(this.mapId, tickF);
    if (this.arenaArt) {
      drawArenaStage(ctx, this.mapId, this.stage, plats, this.arenaArt, t);
      if (this.stage.hazards) this._drawVents(ctx, tickF, t);
      return;
    }
    if (this.mapId === 'battlefield') { this._bastionStage(ctx, plats, t); return; }
    if (this.mapId === 'ruins') { this._ruinsStage(ctx, plats, t); return; }
    if (this.mapId === 'skyline') { this._skylineStage(ctx, plats, tickF, t); return; }
    if (this.mapId === 'flatlands') { this._flatlandsStage(ctx, t); return; }
    if (this.mapId === 'garden') { this._gardenStage(ctx, plats, t); return; }
    if (this.mapId === 'foundry') { this._crucibleStage(ctx, plats, tickF, t); return; }
    if (this.mapId === 'temple') { this._templeStage(ctx, plats, t); return; }
    if (this.mapId === 'frostspire') { this._frostspireStage(ctx, plats, tickF, t); return; }
    if (this.mapId === 'coliseum') { this._coliseumStage(ctx, plats, tickF, t); return; }
    if (this.mapId === 'docks') { this._docksStage(ctx, plats, tickF, t); return; }
    if (this.mapId === 'canyon') { this._canyonStage(ctx, plats, tickF, t); return; }
    if (this.mapId === 'market') { this._marketStage(ctx, plats, tickF, t); return; }
    if (this.mapId === 'training') { this._trainingStage(ctx, plats, t); return; }
    if (this.mapId === 'expanse') { this._expanseStage(ctx, t); return; }
    const th = this.theme;
    const m = this.stage.main;
    // main platform with themed deck & lip
    ctx.fillStyle = th.deck;
    roundRect(ctx, m.x, m.y, m.w, m.h + 30, 12); ctx.fill();
    ctx.fillStyle = th.lip;
    roundRect(ctx, m.x, m.y, m.w, 12, 6); ctx.fill();
    ctx.fillStyle = th.trim;
    ctx.fillRect(m.x + 8, m.y + 1, m.w - 16, 3);

    for (const p of plats) {
      ctx.fillStyle = th.plat;
      roundRect(ctx, p.x, p.y, p.w, 12, 6); ctx.fill();
      ctx.fillStyle = th.platTop;
      ctx.fillRect(p.x + 6, p.y + 1, p.w - 12, 3);
    }
  }

  // Training Room: a quiet holo-dojo — drifting grid panels, pulsing target
  // rings off each wing, and a padded mat with range ticks every 100 units
  // so knockback distances read at a glance.
  _trainingStage(ctx, plats, t) {
    const th = this.theme;
    const m = this.stage.main;

    // holo grid backdrop on a light parallax
    const ox = this.cam.x * 0.25, oy = this.cam.y * 0.2;
    ctx.strokeStyle = 'rgba(94, 225, 176, .07)';
    ctx.lineWidth = 2;
    for (let gx = -1200; gx <= 1200; gx += 120) {
      ctx.beginPath(); ctx.moveTo(gx + ox, -900 + oy); ctx.lineTo(gx + ox, 260 + oy); ctx.stroke();
    }
    for (let gy = -840; gy <= 240; gy += 120) {
      ctx.beginPath(); ctx.moveTo(-1200 + ox, gy + oy); ctx.lineTo(1200 + ox, gy + oy); ctx.stroke();
    }

    // practice targets hovering off each wing, breathing slowly
    for (const [tx, ty, ph] of [[-560, -300, 0], [560, -240, 2.1]]) {
      const px = tx + ox * 0.6, py = ty + oy * 0.6;
      const pulse = 0.5 + 0.25 * Math.sin(t * 1.6 + ph);
      ctx.lineWidth = 3;
      for (let i = 3; i >= 1; i--) {
        ctx.strokeStyle = `rgba(94, 225, 176, ${(pulse * 0.05 * i).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(px, py, i * 26, 0, 7); ctx.stroke();
      }
      ctx.fillStyle = `rgba(94, 225, 176, ${(pulse * 0.7).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(px, py, 7, 0, 7); ctx.fill();
    }

    // padded mat deck
    ctx.fillStyle = th.deck;
    roundRect(ctx, m.x, m.y, m.w, m.h + 30, 12); ctx.fill();
    ctx.fillStyle = th.lip;
    roundRect(ctx, m.x, m.y, m.w, 12, 6); ctx.fill();
    ctx.fillStyle = th.trim;
    ctx.fillRect(m.x + 8, m.y + 1, m.w - 16, 3);

    // mat seams
    ctx.fillStyle = 'rgba(0, 0, 0, .18)';
    for (let x = m.x + 120; x < m.x + m.w - 20; x += 120) ctx.fillRect(x, m.y + 20, 4, m.h + 6);

    // range ticks out from the center line
    ctx.fillStyle = 'rgba(234, 247, 255, .5)';
    ctx.fillRect(-2, m.y + 5, 4, 14);
    ctx.fillStyle = 'rgba(234, 247, 255, .26)';
    for (let d = 100; d <= m.w / 2 - 30; d += 100) {
      ctx.fillRect(d - 1.5, m.y + 7, 3, 10);
      ctx.fillRect(-d - 1.5, m.y + 7, 3, 10);
    }

    // practice perch
    for (const p of plats) {
      ctx.fillStyle = th.plat;
      roundRect(ctx, p.x, p.y, p.w, 12, 6); ctx.fill();
      ctx.fillStyle = th.platTop;
      ctx.fillRect(p.x + 6, p.y + 1, p.w - 12, 3);
    }
  }

  // Expedition: an endless road drawn only where the camera can see it. The
  // continuous ground fills the visible span; the floating platforms come
  // from the same deterministic generator the sim collides against, windowed
  // to the view so the world can run forever.
  _expanseStage(ctx, t) {
    const halfW = (this.canvas.width / 2) / this.cam.zoom + 240;
    const left = this.cam.x - halfW, right = this.cam.x + halfW;
    const gy = this.stage.main.y;
    const biome = expanseBiomeAt(this.expanseSeed, this.cam.x);
    const from = THEMES[biome.id], to = THEMES[biome.next];
    const th = biome.blend ? blendTheme(from, to, biome.blend) : from;

    // distant parallax dunes rolling by
    ctx.fillStyle = biome.id === 'foundry' ? 'rgba(255, 110, 50, .20)'
      : biome.id === 'garden' ? 'rgba(80, 190, 110, .18)'
        : biome.id === 'skyline' ? 'rgba(60, 120, 255, .20)' : 'rgba(120, 96, 150, .22)';
    const ox = this.cam.x * 0.4;
    ctx.beginPath();
    ctx.moveTo(left, gy);
    for (let x = left; x <= right; x += 40) {
      const wx = x + ox;
      ctx.lineTo(x, gy - 90 - 60 * Math.sin(wx * 0.0016) - 30 * Math.sin(wx * 0.0051));
    }
    ctx.lineTo(right, gy); ctx.closePath(); ctx.fill();

    // continuous ground
    ctx.fillStyle = th.deck;
    ctx.fillRect(left, gy, right - left, 600);
    ctx.fillStyle = th.lip;
    ctx.fillRect(left, gy, right - left, 12);
    ctx.fillStyle = th.trim;
    ctx.fillRect(left, gy + 1, right - left, 3);

    // ground seams every 120 units, aligned to world space
    ctx.fillStyle = 'rgba(0, 0, 0, .16)';
    for (let x = Math.floor(left / 120) * 120; x < right; x += 120) {
      ctx.fillRect(x, gy + 22, 4, 44);
    }

    // floating platforms, straight from the world generator
    for (const p of expansePlats(this.expanseSeed >>> 0, left, right)) {
      ctx.fillStyle = th.plat;
      roundRect(ctx, p.x, p.y, p.w, 12, 6); ctx.fill();
      ctx.fillStyle = th.platTop;
      ctx.fillRect(p.x + 6, p.y + 1, p.w - 12, 3);
      if (biome.id === 'garden') {
        ctx.strokeStyle = 'rgba(120, 235, 135, .55)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(p.x + 14, p.y + 12); ctx.quadraticCurveTo(p.x + p.w / 2, p.y + 25, p.x + p.w - 14, p.y + 12); ctx.stroke();
      } else if (biome.id === 'skyline') {
        ctx.fillStyle = 'rgba(0, 229, 255, .5)'; ctx.fillRect(p.x + 12, p.y + 8, p.w - 24, 2);
      } else if (biome.id === 'foundry') {
        ctx.fillStyle = 'rgba(255, 106, 42, .55)'; ctx.fillRect(p.x + 8, p.y + 9, p.w - 16, 2);
      }
    }

    this._expanseBiomeWeather(ctx, biome, left, right, gy, t);
    if (biome.local < 520) {
      const a = Math.min(1, biome.local / 90, (520 - biome.local) / 130);
      ctx.globalAlpha = Math.max(0, a) * .8;
      ctx.fillStyle = '#fff'; ctx.font = 'italic 900 30px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(MAPS[biome.id].name, this.cam.x, gy - 410);
      ctx.globalAlpha = 1;
    }
  }

  _expanseBiomeWeather(ctx, biome, left, right, gy, t) {
    const color = biome.id === 'foundry' ? 'rgba(255, 120, 55, .45)'
      : biome.id === 'skyline' ? 'rgba(120, 190, 255, .38)'
        : biome.id === 'garden' ? 'rgba(160, 255, 120, .40)'
          : biome.id === 'flatlands' ? 'rgba(230, 190, 120, .32)' : null;
    if (!color) return;
    ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2;
    for (let i = 0; i < 18; i++) {
      const x = left + ((i * 137 + this.expanseSeed * 17 + t * (biome.id === 'skyline' ? 180 : 40)) % (right - left));
      const y = gy - 80 - ((i * 83 + t * 45) % 430);
      if (biome.id === 'skyline') { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 8, y + 24); ctx.stroke(); }
      else { ctx.beginPath(); ctx.arc(x, y, biome.id === 'garden' ? 2.5 : 1.7, 0, 7); ctx.fill(); }
    }
  }

  // Co-op creep. Each type gets its own silhouette off the shared stat table:
  // size, color, and a behavior tell (flyer wings, hopper legs, brute bulk,
  // slinger's telegraph glow). Flashes white when struck, shows a health pip
  // once hurt, and pulses a wind-up ring while charging a ranged shot.
  // `appear` (0..1) scales and fades the whole body — summons materialize
  // in with it rising and dissolve out with it falling; 1 draws normally.
  _enemy(ctx, e, t, appear = 1) {
    const ty = ENEMY_TYPES[e.kind] || ENEMY_TYPES.grunt;
    const w = ty.w, h = ty.h;
    const flash = e.hurt;
    const fly = !!ty.fly;
    const bob = Math.sin(t * (fly ? 9 : 7) + e.eid) * (fly ? 4 : 2);
    // bosses wear their variation's color (Stone/Iron/Magma etc.)
    const tint = ty.boss ? (BOSS_VARIANTS[e.kind]?.[e.variant || 0]?.color || ty.color) : ty.color;
    const base = flash ? '#ffffff' : tint;
    const dark = flash ? '#ffe3ea' : this._shade(tint, -0.32);

    ctx.save();
    ctx.translate(e.x, e.y + bob);
    if (appear < 1) {
      const s = 0.15 + 0.85 * appear;
      ctx.scale(s, s);
      ctx.globalAlpha = Math.max(0.1, appear);
    }
    if (e.ally) {
      // summoned ally: a friendly spinning dashed ring so it never reads
      // as a threat, whoever's screen it's on
      ctx.save();
      ctx.rotate(t * 1.2 + e.eid);
      ctx.strokeStyle = 'rgba(61,220,132,.75)'; ctx.lineWidth = 2.5;
      ctx.setLineDash([7, 7]);
      ctx.beginPath(); ctx.arc(0, 0, Math.max(w, h) * .68, 0, 7); ctx.stroke();
      ctx.restore();
    }
    if (e.elite) {
      ctx.strokeStyle = '#ffcf6a'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, Math.max(w, h) * .72, 0, 7); ctx.stroke();
    }
    if (ty.boss) {
      // a slow-pulsing aura so the boss reads as the centerpiece
      ctx.strokeStyle = `rgba(255,84,112,${(0.25 + 0.15 * Math.sin(t * 3)).toFixed(2)})`;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, 0, Math.max(w, h) * 0.68 + 6 * Math.sin(t * 3), 0, 7); ctx.stroke();
    }
    const temperamentColor = e.ally ? null : { bold: '#ff6a7a', cautious: '#bfe3ff', vengeful: '#ffcf6a', pack: '#b388ff' }[e.temperament];
    if (temperamentColor) { ctx.fillStyle = temperamentColor; ctx.beginPath(); ctx.arc(0, -h / 2 - 8, 3.5, 0, 7); ctx.fill(); }

    const sprite = !flash && !e.windup && !fly && !ty.boss && e.kind !== 'brute' && e.kind !== 'slinger'
      ? this._enemySprite(e.kind, ty) : null;
    if (sprite) {
      ctx.scale(e.facing || 1, 1);
      ctx.drawImage(sprite.canvas, -w / 2 - sprite.pad, -h / 2 - sprite.pad);
      ctx.restore();
      if (appear >= 1 && e.hp < e.maxHp) this._enemyHealth(ctx, e, w, h);
      return;
    }

    // wind-up telegraph: a swelling ring that fills as the shot nears
    if (e.windup > 0) {
      const k = 1 - Math.min(1, e.windup / (ty.windup || 0.85));
      ctx.strokeStyle = `rgba(255,${Math.round(90 - 60 * k)},${Math.round(90 - 40 * k)},${(0.5 + 0.4 * k).toFixed(2)})`;
      ctx.lineWidth = 3 + 3 * k;
      ctx.beginPath(); ctx.arc(0, 0, w * 0.7 + 10 * (1 - k), 0, 7); ctx.stroke();
    }

    // flyer wings flapping behind the body
    if (fly) {
      const flap = Math.sin(t * 18 + e.eid) * 0.5 + 0.7;
      ctx.fillStyle = flash ? '#ffe3ea' : this._shade(ty.color, 0.2);
      for (const s of [-1, 1]) {
        ctx.save(); ctx.scale(s, 1);
        ctx.beginPath();
        ctx.moveTo(w * 0.32, -4);
        ctx.quadraticCurveTo(w * 0.9, -10 - 12 * flap, w * 0.62, 8 + 6 * flap);
        ctx.quadraticCurveTo(w * 0.5, 2, w * 0.32, -4);
        ctx.fill();
        ctx.restore();
      }
    }

    // body
    ctx.fillStyle = base;
    roundRect(ctx, -w / 2, -h / 2, w, h, Math.min(16, w * 0.32)); ctx.fill();
    ctx.fillStyle = dark;
    roundRect(ctx, -w / 2 + 5, 3, w - 10, h / 2 - 5, 8); ctx.fill();

    // legs: hoppers get springy stalks, ground types little feet, flyers none
    if (!fly) {
      ctx.fillStyle = dark;
      const legH = ty.jump ? 12 : 8;
      roundRect(ctx, -w / 2 + 4, h / 2 - legH + 2, w * 0.24, legH, 4); ctx.fill();
      roundRect(ctx, w / 2 - w * 0.24 - 4, h / 2 - legH + 2, w * 0.24, legH, 4); ctx.fill();
    }

    // brutes and bosses: horns to read as the heavy
    if (e.kind === 'brute' || ty.boss) {
      ctx.fillStyle = dark;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(s * (w * 0.28), -h / 2 + 4);
        ctx.lineTo(s * (w * 0.4), -h / 2 - 12);
        ctx.lineTo(s * (w * 0.16), -h / 2 + 2);
        ctx.fill();
      }
    }

    // eyes toward its facing (a single angry eye for the slinger)
    const ex = (e.facing || 1) * (w * 0.08);
    const eyeR = Math.max(4, w * 0.12);
    ctx.fillStyle = '#150a10';
    if (e.kind === 'slinger') {
      ctx.beginPath(); ctx.arc(ex, -h * 0.14, eyeR + 1, 0, 7); ctx.fill();
      ctx.fillStyle = e.windup > 0 ? '#ffe14d' : '#ffd0da';
      ctx.beginPath(); ctx.arc(ex + (e.facing || 1) * 1.5, -h * 0.14, eyeR * 0.45, 0, 7); ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(-w * 0.2 + ex, -h * 0.14, eyeR, 0, 7);
      ctx.arc(w * 0.24 + ex, -h * 0.14, eyeR, 0, 7);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(-w * 0.2 + ex + (e.facing || 1) * 1.6, -h * 0.14 - 1, eyeR * 0.36, 0, 7);
      ctx.arc(w * 0.24 + ex + (e.facing || 1) * 1.6, -h * 0.14 - 1, eyeR * 0.36, 0, 7);
      ctx.fill();
    }
    ctx.restore();

    if (appear >= 1 && (e.hp < e.maxHp || ty.boss)) this._enemyHealth(ctx, e, w, h);
  }

  _bossTelegraph(ctx, e, ty, t) {
    const a = e.atkKind | 0;
    if (a === 3) { this._bossSigLabel(ctx, e, ty, t); return; }
    const max = BOSS_ATTACKS[e.kind]?.[a] || ty.windup || 1;
    const k = 1 - Math.min(1, e.windup / max);
    const pulse = 0.55 + 0.25 * Math.sin(t * 16);
    const gy = this.stage.main.y;
    const labels = {
      colossus: ['SLAM — MOVE BEHIND', 'STOMP — JUMP', 'CHARGE — CLEAR THE LANE'],
      tempest: ['TALON — MOVE BEHIND', 'DIVE — LEAVE THE LINE', 'VOLLEY — DODGE'],
      warlock: ['BOLT BURST — DODGE', 'ERUPTION — LEAVE THE ZONE', 'NOVA — BACK AWAY'],
    };
    const danger = `rgba(255,45,72,${(0.16 + 0.16 * k + pulse * 0.08).toFixed(2)})`;
    const edge = k > 0.72 ? '#ffffff' : '#ffcf3f';
    ctx.save();
    ctx.fillStyle = danger;
    ctx.strokeStyle = edge;
    ctx.lineWidth = 4 + k * 3;
    ctx.setLineDash([16, 10]);
    ctx.lineDashOffset = -t * 70;

    if ((e.kind === 'colossus' && a === 0) || (e.kind === 'tempest' && a === 0)) {
      const reach = ty.reach || 100;
      const x = e.facing > 0 ? e.x + ty.w / 2 : e.x - ty.w / 2 - reach;
      ctx.beginPath(); ctx.rect(x, e.y - ty.h / 2 - 26, reach, ty.h + 52); ctx.fill(); ctx.stroke();
    } else if (e.kind === 'colossus' && a === 1) {
      ctx.beginPath(); ctx.rect(e.x - 330, gy - 32, 660, 64); ctx.fill(); ctx.stroke();
      for (let x = e.x - 280; x <= e.x + 280; x += 80) { ctx.beginPath(); ctx.moveTo(x - 12, gy - 8); ctx.lineTo(x, gy - 26); ctx.lineTo(x + 12, gy - 8); ctx.stroke(); }
    } else if (e.kind === 'colossus' && a === 2) {
      const x = e.facing > 0 ? e.x : e.x - 560;
      ctx.beginPath(); ctx.rect(x, gy - ty.h - 24, 560, ty.h + 24); ctx.fill(); ctx.stroke();
    } else if (e.kind === 'tempest' && a === 1) {
      const dx = (e.aimX || e.x) - e.x, dy = (e.aimY || e.y) - e.y;
      const n = Math.hypot(dx, dy) || 1, nx = -dy / n * 54, ny = dx / n * 54;
      ctx.beginPath(); ctx.moveTo(e.x + nx, e.y + ny); ctx.lineTo((e.aimX || e.x) + nx, (e.aimY || e.y) + ny); ctx.lineTo((e.aimX || e.x) - nx, (e.aimY || e.y) - ny); ctx.lineTo(e.x - nx, e.y - ny); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(e.aimX || e.x, e.aimY || e.y, 54, 0, Math.PI * 2); ctx.stroke();
    } else if ((e.kind === 'tempest' && a === 2) || (e.kind === 'warlock' && a === 0)) {
      const aim = Math.atan2((e.aimY || e.y) - e.y, (e.aimX || e.x + e.facing) - e.x);
      const spread = e.kind === 'tempest' ? 0.3 : 0.12, range = 600;
      ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.arc(e.x, e.y, range, aim - spread, aim + spread); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (e.kind === 'warlock' && a === 1) {
      ctx.beginPath(); ctx.ellipse(e.aimX || e.x, gy - 4, 150, 38, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(e.x, e.y, 230, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    ctx.setLineDash([]);
    ctx.font = '900 18px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(20,8,14,.9)';
    const label = `${labels[e.kind]?.[a] || 'ATTACK'}  ${e.windup.toFixed(1)}s`;
    ctx.strokeText(label, e.x, e.y - ty.h / 2 - 34);
    ctx.fillStyle = k > 0.72 ? '#ffffff' : '#ffdf68'; ctx.fillText(label, e.x, e.y - ty.h / 2 - 34);
    ctx.restore();
  }

  // The signature set piece's danger zone is already shown precisely by its
  // own ground markers / laser lane (pushed once, at telegraph start), so
  // this per-frame overlay is just a pulsing callout over the boss itself —
  // drawing a shape here too would either duplicate or, worse, mislead.
  _bossSigLabel(ctx, e, ty, t) {
    const hints = {
      colossus: 'METEOR SLAM — WEAVE THROUGH THE GAPS',
      tempest: 'LIGHTNING STORM — KEEP MOVING',
      warlock: 'ARCANE LASER — CLEAR THE LANE',
    };
    const pulse = 0.6 + 0.3 * Math.sin(t * 10);
    ctx.save();
    ctx.font = '900 20px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(20,8,14,.9)';
    const label = `${hints[e.kind] || 'BIG ATTACK INCOMING'}  ${e.windup.toFixed(1)}s`;
    ctx.strokeText(label, e.x, e.y - ty.h / 2 - 40);
    ctx.fillStyle = `rgba(255,120,80,${pulse.toFixed(2)})`;
    ctx.fillText(label, e.x, e.y - ty.h / 2 - 40);
    ctx.restore();
  }

  _enemyHealth(ctx, e, w, h) {
    const bw = Math.max(30, w), frac = Math.max(0, e.hp / e.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,.5)';
    roundRect(ctx, e.x - bw / 2, e.y - h / 2 - 13, bw, 5, 2); ctx.fill();
    ctx.fillStyle = '#ff5470';
    roundRect(ctx, e.x - bw / 2, e.y - h / 2 - 13, bw * frac, 5, 2); ctx.fill();
  }

  _enemySprite(kind, ty) {
    let sprite = this.enemySprites.get(kind);
    if (sprite) return sprite;
    const pad = 8, canvas = document.createElement('canvas');
    canvas.width = ty.w + pad * 2; canvas.height = ty.h + pad * 2;
    const ctx = canvas.getContext('2d');
    ctx.translate(pad + ty.w / 2, pad + ty.h / 2);
    const w = ty.w, h = ty.h, dark = this._shade(ty.color, -0.32);
    ctx.fillStyle = ty.color;
    roundRect(ctx, -w / 2, -h / 2, w, h, Math.min(16, w * 0.32)); ctx.fill();
    ctx.fillStyle = dark;
    roundRect(ctx, -w / 2 + 5, 3, w - 10, h / 2 - 5, 8); ctx.fill();
    const legH = ty.jump ? 12 : 8;
    roundRect(ctx, -w / 2 + 4, h / 2 - legH + 2, w * 0.24, legH, 4); ctx.fill();
    roundRect(ctx, w / 2 - w * 0.24 - 4, h / 2 - legH + 2, w * 0.24, legH, 4); ctx.fill();
    const eyeR = Math.max(4, w * 0.12);
    ctx.fillStyle = '#150a10';
    ctx.beginPath(); ctx.arc(-w * 0.2 + w * 0.08, -h * 0.14, eyeR, 0, 7); ctx.arc(w * 0.24 + w * 0.08, -h * 0.14, eyeR, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(-w * 0.2 + w * 0.08 + 1.6, -h * 0.14 - 1, eyeR * 0.36, 0, 7); ctx.arc(w * 0.24 + w * 0.08 + 1.6, -h * 0.14 - 1, eyeR * 0.36, 0, 7); ctx.fill();
    sprite = { canvas, pad };
    this.enemySprites.set(kind, sprite);
    return sprite;
  }

  // Dropped heart: a pulsing pickup that blinks faster as it's about to fade.
  _heart(ctx, h, t) {
    const fading = h.tLeft < 2.2;
    if (fading && Math.sin(t * 16) < -0.1) return;   // blink out near the end
    const pulse = 1 + Math.sin(t * 5 + h.hid) * 0.12;
    const s = 11 * pulse;
    ctx.save();
    ctx.translate(h.x, h.y + Math.sin(t * 3 + h.hid) * 2);
    ctx.scale(s / 11, s / 11);
    // soft glow
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 26);
    g.addColorStop(0, 'rgba(255,90,130,.5)');
    g.addColorStop(1, 'rgba(255,90,130,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, 26, 0, 7); ctx.fill();
    // heart shape
    ctx.fillStyle = '#ff5470';
    ctx.beginPath();
    ctx.moveTo(0, 9);
    ctx.bezierCurveTo(-13, -3, -8, -14, 0, -5);
    ctx.bezierCurveTo(8, -14, 13, -3, 0, 9);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.7)';
    ctx.beginPath(); ctx.arc(-4, -4, 2.4, 0, 7); ctx.fill();
    ctx.restore();
  }

  // Extraction beacon: a pillar of gold light up the road from a fallen
  // boss. The ground ring marks the stand-inside radius the sim tests, the
  // arc riding it is the channel charge, and the floating label spells out
  // the deal: EXTRACT HERE, the channel progress, how many of the standing
  // party are in the light, and the burn time left.
  _beacon(ctx, b, t, fighters = []) {
    const R = 120;                                     // mirrors BEACON_RADIUS
    const flick = 0.85 + 0.15 * Math.sin(t * 6);
    // light pillar reaching for the sky
    const pg = ctx.createLinearGradient(0, b.y - 460, 0, b.y);
    pg.addColorStop(0, 'rgba(255, 210, 62, 0)');
    pg.addColorStop(1, `rgba(255, 210, 62, ${(0.22 * flick).toFixed(3)})`);
    ctx.fillStyle = pg;
    const w = 70 + Math.sin(t * 2.2) * 8;
    ctx.beginPath();
    ctx.moveTo(b.x - w / 2, b.y);
    ctx.lineTo(b.x - w * 0.32, b.y - 460);
    ctx.lineTo(b.x + w * 0.32, b.y - 460);
    ctx.lineTo(b.x + w / 2, b.y);
    ctx.closePath(); ctx.fill();
    // glow pooled at the base
    const gg = ctx.createRadialGradient(b.x, b.y, 4, b.x, b.y, R);
    gg.addColorStop(0, `rgba(255, 210, 62, ${(0.4 * flick).toFixed(3)})`);
    gg.addColorStop(1, 'rgba(255, 210, 62, 0)');
    ctx.fillStyle = gg;
    ctx.fillRect(b.x - R, b.y - R, R * 2, R * 2);
    // stand-here ring, with the charge arc riding on top
    ctx.strokeStyle = 'rgba(255, 210, 62, .5)';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.ellipse(b.x, b.y, R, 22, 0, 0, 7);
    ctx.stroke();
    ctx.setLineDash([]);
    if (b.charge > 0) {
      ctx.strokeStyle = '#ffd23e';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(b.x, b.y, R, 22, 0, -Math.PI / 2, -Math.PI / 2 + b.charge * Math.PI * 2);
      ctx.stroke();
    }
    // motes drifting up the pillar
    ctx.fillStyle = '#ffe2ae';
    for (let i = 0; i < 6; i++) {
      const ph = ((t * 0.35 + i / 6) % 1);
      ctx.globalAlpha = Math.sin(ph * Math.PI) * 0.8;
      ctx.fillRect(b.x + Math.sin(t * 1.3 + i * 2.4) * 34, b.y - ph * 380, 3, 3);
    }
    ctx.globalAlpha = 1;

    // floating label: EXTRACT HERE over a channel-progress bar, with the
    // standing-party headcount the sim requires and the burn time left
    const standing = fighters.filter(f => !f.dead && !f.parked);
    const inside = standing.filter(f => Math.abs(f.x - b.x) < R && Math.abs(f.y - b.y) < 260).length;
    const urgency = b.t < 5 ? (0.55 + 0.45 * Math.sin(t * 10)).toFixed(2) : '.95';
    ctx.textAlign = 'center';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillStyle = `rgba(255, 226, 174, ${urgency})`;
    ctx.fillText('⛺ EXTRACT HERE', b.x, b.y - 208);
    const bw = 170, bh = 11, bx = b.x - bw / 2, by = b.y - 198;
    ctx.fillStyle = 'rgba(10, 12, 30, .65)';
    roundRect(ctx, bx, by, bw, bh, 5); ctx.fill();
    if (b.charge > 0) {
      ctx.fillStyle = '#ffd23e';
      roundRect(ctx, bx, by, Math.max(6, bw * b.charge), bh, 5); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255, 210, 62, .55)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, bx, by, bw, bh, 5); ctx.stroke();
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillStyle = inside >= standing.length && standing.length ? '#b8ffc9' : '#ffe2ae';
    ctx.fillText(`${inside}/${standing.length || 1} in the light · ${Math.ceil(b.t)}s`, b.x, b.y - 170);
  }

  // Lighten (>0) or darken (<0) a #rrggbb color by a fraction.
  _shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const cl = v => Math.max(0, Math.min(255, Math.round(v)));
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    if (f >= 0) { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; }
    else { r *= 1 + f; g *= 1 + f; b *= 1 + f; }
    return `rgb(${cl(r)},${cl(g)},${cl(b)})`;
  }

  // Ruined City: parallax skyline of collapsed towers behind a broken
  // freeway deck, a lattice crane sweeping its girder over the fight, and
  // rubble chunks bobbing on failing grav-thrusters off each lip.
  _cityBackdrop(ctx, t) {
    const c = this.city;
    if (c.style === 'neon') { this._neonBackdrop(ctx, c, t); return; }
    for (const layer of c.layers) {
      const ox = this.cam.x * layer.lag, oy = this.cam.y * layer.lag * 0.85;
      ctx.fillStyle = layer.fill;
      for (const b of layer.bldgs) {
        const x = b.x + ox, yb = c.baseY + oy, yt = b.yTop + oy;
        ctx.beginPath();                       // silhouette with a collapsed top
        ctx.moveTo(x, yb);
        ctx.lineTo(x, yt + b.lgap);
        ctx.lineTo(x + b.w * b.brk, yt);
        ctx.lineTo(x + b.w, yt + b.rgap);
        ctx.lineTo(x + b.w, yb);
        ctx.closePath(); ctx.fill();
        if (b.spire) {                         // bent antenna mast
          ctx.strokeStyle = layer.fill;
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(x + b.w * b.brk, yt);
          ctx.lineTo(x + b.w * b.brk + 8, yt - 44);
          ctx.stroke();
        }
      }
      if (!layer.windows) continue;
      for (const b of layer.bldgs) {           // survivors' lights & fires
        const x = b.x + ox, yt = b.yTop + oy;
        for (const w of b.wins) {
          const fl = w.fire
            ? 0.35 + 0.65 * Math.abs(Math.sin(t * 6 + w.ph))
            : 0.45 + 0.4 * Math.sin(t * w.spd + w.ph);
          if (fl <= 0.14) continue;
          ctx.globalAlpha = Math.min(0.85, fl);
          ctx.fillStyle = w.fire ? '#ff6a3a' : '#ffc46a';
          ctx.fillRect(x + w.dx, yt + w.dy, 9, 13);
        }
        ctx.globalAlpha = 1;
      }
    }
    // burning floors: flickering glow + a lazy smoke column (stateless)
    for (const f of c.fires) {
      const fx = f.x + this.cam.x * f.lag, fy = f.y + this.cam.y * f.lag * 0.85;
      const flick = 0.7 + 0.3 * Math.sin(t * 11) * Math.sin(t * 5.3 + 1);
      const g = ctx.createRadialGradient(fx, fy, 0, fx, fy, 110);
      g.addColorStop(0, `rgba(255, 130, 50, ${(0.5 * flick).toFixed(3)})`);
      g.addColorStop(1, 'rgba(255, 130, 50, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(fx - 110, fy - 110, 220, 220);
      for (let i = 0; i < 9; i++) {
        const k = (t * 0.11 + i / 9) % 1;
        const sx = fx + Math.sin(t * 0.5 + i * 1.9 + k * 5) * (14 + k * 44);
        const sy = fy - 8 - k * 300;
        ctx.globalAlpha = (1 - k) * 0.2;
        ctx.fillStyle = '#4a3f4a';
        ctx.beginPath(); ctx.arc(sx, sy, 9 + k * 30, 0, 7); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  // Neon Heights: intact mega-towers in three parallax rows — windows
  // burning through the rain, neon edge strips, holo-billboards, beacons,
  // and air traffic threading the lanes between the spires.
  _neonBackdrop(ctx, c, t) {
    for (const layer of c.layers) {
      const ox = this.cam.x * layer.lag, oy = this.cam.y * layer.lag * 0.85;
      ctx.fillStyle = layer.fill;
      for (const b of layer.bldgs) {
        const x = b.x + ox, yb = c.baseY + oy, yt = b.yTop + oy;
        ctx.fillRect(x, yt, b.w, yb - yt);
        if (b.spire) {                             // antenna + warning beacon
          ctx.strokeStyle = layer.fill;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(x + b.w / 2, yt); ctx.lineTo(x + b.w / 2, yt - 52);
          ctx.stroke();
          if (Math.sin(t * 2.4 + b.x) > 0.4) {
            ctx.fillStyle = '#ff3d5e';
            ctx.beginPath(); ctx.arc(x + b.w / 2, yt - 56, 3.5, 0, 7); ctx.fill();
            ctx.fillStyle = layer.fill;
          }
        }
      }
      if (!layer.windows) continue;
      for (const b of layer.bldgs) {
        const x = b.x + ox, yt = b.yTop + oy, yb = c.baseY + oy;
        for (const w of b.wins) {
          const fl = 0.55 + 0.45 * Math.sin(t * w.spd + w.ph);
          ctx.globalAlpha = Math.min(0.8, Math.max(0.12, fl));
          ctx.fillStyle = w.c;
          ctx.fillRect(x + w.dx, yt + w.dy, 8, 12);
        }
        ctx.globalAlpha = 1;
        if (b.strip) {                             // neon edge strip + spill
          const sx = x + (b.strip.side > 0 ? b.w - 4 : 1);
          ctx.globalAlpha = 0.25;
          ctx.fillStyle = b.strip.color;
          ctx.fillRect(sx - 2, yt + 6, 8, yb - yt - 12);
          ctx.globalAlpha = 0.9;
          ctx.fillRect(sx, yt + 6, 2.5, yb - yt - 12);
          ctx.globalAlpha = 1;
        }
        if (b.board) {                             // holo-billboard
          const bx = x + b.board.dx, by = yt + b.board.dy;
          const pulse = 0.55 + 0.45 * Math.sin(t * 1.1 + b.board.ph);
          ctx.globalAlpha = 0.14 * pulse;
          ctx.fillStyle = b.board.c1;
          ctx.fillRect(bx - 8, by - 8, b.board.w + 16, b.board.h + 16);
          ctx.globalAlpha = 0.55 + 0.3 * pulse;
          const g = ctx.createLinearGradient(bx, by, bx, by + b.board.h);
          g.addColorStop(0, b.board.c1);
          g.addColorStop(1, b.board.c2);
          ctx.fillStyle = g;
          ctx.fillRect(bx, by, b.board.w, b.board.h);
          ctx.globalAlpha = 0.25;                  // scanlines
          ctx.fillStyle = '#061020';
          for (let sy = by + 3; sy < by + b.board.h; sy += 7) ctx.fillRect(bx, sy, b.board.w, 2);
          ctx.globalAlpha = 1;
        }
      }
    }
    // air traffic: running lights sliding the lanes between the spires
    for (let i = 0; i < 6; i++) {
      const dir = i % 2 ? 1 : -1;
      const lag = 0.5 + (i % 3) * 0.1;
      const span = 3400;
      const prog = ((t * (60 + (i % 3) * 38) + i * 700) % span) - span / 2;
      const x = dir * prog + this.cam.x * lag;
      const y = -420 + i * 64 + Math.sin(t * 0.5 + i * 2.2) * 16 + this.cam.y * lag * 0.85;
      ctx.globalAlpha = 0.45;                      // light trail
      ctx.strokeStyle = i % 2 ? '#ff9ecf' : '#8fd3ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y); ctx.lineTo(x - dir * 46, y);
      ctx.stroke();
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(x, y, 2.6, 0, 7); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  // Dust Divide: hazy parallax buttes receding into the noon glare, a
  // lonely ghost-town windmill, and heat shimmer crawling the horizon.
  _mesaBackdrop(ctx, t) {
    const ms = this.mesas;
    for (const layer of ms.layers) {
      const ox = this.cam.x * layer.lag, oy = this.cam.y * layer.lag * 0.85;
      ctx.fillStyle = layer.fill;
      for (const b of layer.buttes) {
        const x = b.x + ox, yb = ms.baseY + oy, yt = yb - b.h;
        ctx.beginPath();                       // flat-top butte with talus skirts
        ctx.moveTo(x - b.skirt, yb);
        ctx.lineTo(x + b.w * 0.08, yt + 6);
        ctx.lineTo(x + b.w * 0.16, yt);
        ctx.lineTo(x + b.w * 0.84, yt);
        ctx.lineTo(x + b.w * 0.92, yt + 6);
        ctx.lineTo(x + b.w + b.skirt, yb);
        ctx.closePath(); ctx.fill();
        if (layer.strata) {                    // banded rock strata
          ctx.strokeStyle = layer.strata;
          ctx.lineWidth = 2;
          ctx.beginPath();
          for (let i = 1; i <= 2; i++) {
            const sy = yt + b.h * 0.22 * i;
            const inset = b.h * 0.05 * i;
            ctx.moveTo(x + b.w * 0.12 - inset, sy);
            ctx.lineTo(x + b.w * 0.88 + inset, sy);
          }
          ctx.stroke();
        }
      }
      if (!layer.props) continue;
      for (const c of layer.cacti) {           // saguaro silhouettes
        const x = c.x + ox, yb = ms.baseY + oy;
        ctx.strokeStyle = layer.propFill;
        ctx.lineWidth = c.w;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x, yb); ctx.lineTo(x, yb - c.h);
        ctx.moveTo(x - c.h * 0.3, yb - c.h * 0.62);
        ctx.lineTo(x - c.h * 0.3, yb - c.h * 0.8); ctx.lineTo(x, yb - c.h * 0.72);
        ctx.moveTo(x + c.h * 0.26, yb - c.h * 0.5);
        ctx.lineTo(x + c.h * 0.26, yb - c.h * 0.66); ctx.lineTo(x, yb - c.h * 0.58);
        ctx.stroke();
      }
      // ghost-town windmill: lattice tower, spinning fan, kicking vane
      const w = ms.mill, wx = w.x + ox, wy = ms.baseY + oy;
      ctx.strokeStyle = layer.propFill;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(wx - 16, wy); ctx.lineTo(wx, wy - w.h);
      ctx.moveTo(wx + 16, wy); ctx.lineTo(wx, wy - w.h);
      ctx.moveTo(wx - 10, wy - w.h * 0.4); ctx.lineTo(wx + 10, wy - w.h * 0.4);
      ctx.stroke();
      const hub = { x: wx, y: wy - w.h };
      const spin = t * 1.1;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = spin + i * Math.PI / 3;
        ctx.moveTo(hub.x, hub.y);
        ctx.lineTo(hub.x + Math.cos(a) * 22, hub.y + Math.sin(a) * 22);
      }
      ctx.stroke();
      ctx.beginPath();                          // tail vane wags in the gusts
      ctx.moveTo(hub.x, hub.y);
      ctx.lineTo(hub.x + 30, hub.y + Math.sin(t * 0.7) * 6);
      ctx.stroke();
    }
    // heat shimmer: translucent ripple bands crawling above the horizon
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      const oy = this.cam.y * 0.5 * 0.85;
      const y = ms.baseY + oy - 40 - i * 26;
      ctx.strokeStyle = `rgba(255, 248, 224, ${0.05 + 0.03 * Math.sin(t * 2.2 + i * 2)})`;
      ctx.beginPath();
      for (let s = 0; s <= 16; s++) {
        const x = this.cam.x + (s / 16 - 0.5) * 2600;
        const yy = y + Math.sin(t * (3 + i) + s * 1.7 + i * 3) * 3.5;
        s ? ctx.lineTo(x, yy) : ctx.moveTo(x, yy);
      }
      ctx.stroke();
    }
  }

  // Sky Bastion: an archipelago of floating islands drifting over a sea of
  // moonlit cloud — rocky keels trailing waterfalls that mist away into the
  // void, distant banner spires, and slow cloud banks rolling beneath.
  _isleBackdrop(ctx, t) {
    const sk = this.isles;
    // rolling cloud sea below the fight, three banks deep
    for (const bank of sk.banks) {
      const ox = this.cam.x * bank.lag, oy = this.cam.y * bank.lag * 0.85;
      ctx.fillStyle = bank.fill;
      for (const c of bank.puffs) {
        const x = c.x + ox + Math.sin(t * c.spd + c.ph) * c.drift;
        const y = sk.seaY + c.dy + oy + Math.sin(t * c.spd * 0.6 + c.ph * 2) * 6;
        ctx.beginPath();
        ctx.ellipse(x, y, c.w, c.h, 0, 0, 7);
        ctx.fill();
      }
    }
    // floating islands, far to near
    for (const layer of sk.layers) {
      const ox = this.cam.x * layer.lag, oy = this.cam.y * layer.lag * 0.85;
      for (const isle of layer.isles) {
        const bob = Math.sin(t * isle.spd + isle.ph) * isle.bob;
        const x = isle.x + ox, y = isle.y + oy + bob;
        ctx.fillStyle = layer.rock;
        ctx.beginPath();                       // jagged keel hanging below
        ctx.moveTo(x - isle.w / 2, y);
        ctx.lineTo(x - isle.w * 0.24, y + isle.d * 0.55);
        ctx.lineTo(x - isle.w * 0.05, y + isle.d);
        ctx.lineTo(x + isle.w * 0.18, y + isle.d * 0.45);
        ctx.lineTo(x + isle.w / 2, y);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = layer.turf;            // grassy cap
        ctx.beginPath();
        ctx.ellipse(x, y, isle.w / 2, isle.h, 0, Math.PI, 0);
        ctx.fill();
        ctx.fillRect(x - isle.w / 2, y - 3, isle.w, 4);
        if (isle.spire) {                      // watch-spire with a snapping banner
          const sx = x + isle.w * 0.16;
          ctx.strokeStyle = layer.rock;
          ctx.lineWidth = 4;
          ctx.beginPath(); ctx.moveTo(sx, y - 2); ctx.lineTo(sx, y - isle.sp); ctx.stroke();
          ctx.fillStyle = layer.flag;
          ctx.beginPath();
          const fw = 16 + Math.sin(t * 3.2 + isle.ph) * 3;
          ctx.moveTo(sx, y - isle.sp);
          ctx.lineTo(sx + fw, y - isle.sp + 5 + Math.sin(t * 5 + isle.ph) * 2);
          ctx.lineTo(sx, y - isle.sp + 10);
          ctx.closePath(); ctx.fill();
        }
        if (isle.fall) {                       // waterfall misting off the rim
          const fx = x - isle.w * 0.22;
          const grad = ctx.createLinearGradient(0, y, 0, y + isle.fallLen);
          grad.addColorStop(0, 'rgba(190, 220, 255, .5)');
          grad.addColorStop(1, 'rgba(190, 220, 255, 0)');
          ctx.fillStyle = grad;
          const wob = Math.sin(t * 2 + isle.ph) * 1.5;
          ctx.fillRect(fx + wob, y, 5, isle.fallLen);
          ctx.fillRect(fx + 8 - wob, y, 3, isle.fallLen * 0.75);
        }
      }
    }
  }

  // The Crucible: parallax silhouettes of the works — blast furnaces,
  // chimneys venting smoke, cooling towers, a glowing ladle crane crawling
  // its gantry rail — over a distant melt-glow horizon.
  _worksBackdrop(ctx, t) {
    const wk = this.works;
    // melt-glow horizon line behind everything
    const gy = wk.baseY + this.cam.y * 0.85 * wk.layers[0].lag;
    const hg = ctx.createLinearGradient(0, gy - 130, 0, gy + 40);
    hg.addColorStop(0, 'rgba(255, 106, 42, 0)');
    hg.addColorStop(1, 'rgba(255, 106, 42, .3)');
    ctx.fillStyle = hg;
    ctx.fillRect(this.cam.x - 1700, gy - 130, 3400, 170);
    for (const layer of wk.layers) {
      const ox = this.cam.x * layer.lag, oy = this.cam.y * layer.lag * 0.85;
      ctx.fillStyle = layer.fill;
      for (const b of wk.bldgs) {
        if (b.layer !== layer.i) continue;
        const x = b.x + ox, yb = wk.baseY + oy;
        if (b.kind === 0) {                        // blast furnace: flared stack
          ctx.beginPath();
          ctx.moveTo(x, yb);
          ctx.lineTo(x + b.w * 0.16, yb - b.h * 0.62);
          ctx.lineTo(x, yb - b.h * 0.74);
          ctx.lineTo(x + b.w * 0.3, yb - b.h);
          ctx.lineTo(x + b.w * 0.7, yb - b.h);
          ctx.lineTo(x + b.w, yb - b.h * 0.74);
          ctx.lineTo(x + b.w * 0.84, yb - b.h * 0.62);
          ctx.lineTo(x + b.w, yb);
          ctx.closePath(); ctx.fill();
          const fl = 0.5 + 0.5 * Math.sin(t * 5 + b.ph);   // throat glow
          ctx.fillStyle = `rgba(255, 140, 50, ${(0.25 + 0.3 * fl).toFixed(3)})`;
          ctx.fillRect(x + b.w * 0.36, yb - b.h * 0.98, b.w * 0.28, b.h * 0.1);
          ctx.fillStyle = layer.fill;
        } else if (b.kind === 1) {                 // chimney trio with smoke
          for (let c = 0; c < 3; c++) {
            const cx = x + c * b.w * 0.38, chh = b.h * (1 - c * 0.14);
            ctx.fillRect(cx, yb - chh, b.w * 0.22, chh);
            for (let sPuff = 0; sPuff < 3; sPuff++) {   // drifting smoke puffs
              const k = ((t * 0.09 + b.ph + sPuff / 3 + c * 0.21) % 1);
              ctx.globalAlpha = 0.16 * (1 - k);
              ctx.beginPath();
              ctx.arc(cx + b.w * 0.11 + k * 34 + Math.sin(t * 0.5 + sPuff) * 6,
                yb - chh - 8 - k * 90, 7 + k * 16, 0, 7);
              ctx.fill();
            }
            ctx.globalAlpha = 1;
          }
        } else {                                   // cooling tower: pinched waist
          ctx.beginPath();
          ctx.moveTo(x, yb);
          ctx.quadraticCurveTo(x + b.w * 0.24, yb - b.h * 0.55, x + b.w * 0.16, yb - b.h);
          ctx.lineTo(x + b.w * 0.84, yb - b.h);
          ctx.quadraticCurveTo(x + b.w * 0.76, yb - b.h * 0.55, x + b.w, yb);
          ctx.closePath(); ctx.fill();
        }
      }
    }
    // ladle crane crawling the mid-layer gantry rail, pouring a glow trail
    const mid = wk.layers[1];
    const ox = this.cam.x * mid.lag, oy = this.cam.y * mid.lag * 0.85;
    const railY = wk.baseY + oy - 210;
    ctx.strokeStyle = mid.fill;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-1500 + ox, railY); ctx.lineTo(1500 + ox, railY);
    ctx.stroke();
    for (let px = -1400; px <= 1400; px += 350) {  // rail trestles
      ctx.beginPath();
      ctx.moveTo(px + ox, railY);
      ctx.lineTo(px + ox, wk.baseY + oy);
      ctx.stroke();
    }
    const lx = ox + Math.sin(t * 0.11) * 900;      // the ladle itself
    ctx.fillStyle = mid.fill;
    ctx.fillRect(lx - 26, railY, 52, 14);
    ctx.strokeStyle = mid.fill;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(lx, railY + 14); ctx.lineTo(lx, railY + 44); ctx.stroke();
    ctx.beginPath();                               // bucket, brimming
    ctx.moveTo(lx - 20, railY + 44);
    ctx.lineTo(lx + 20, railY + 44);
    ctx.lineTo(lx + 13, railY + 74);
    ctx.lineTo(lx - 13, railY + 74);
    ctx.closePath(); ctx.fill();
    const brim = 0.6 + 0.4 * Math.sin(t * 3.1);
    ctx.fillStyle = `rgba(255, 150, 60, ${(0.55 + 0.3 * brim).toFixed(3)})`;
    ctx.fillRect(lx - 17, railY + 44, 34, 5);
  }

  // Overgrown Eden: parallax rows of giant flora — towering stems, huge
  // seed-head silhouettes, curling ferns — swaying on a slow breeze, with
  // hanging vines and drifting pollen motes in the moonlight.
  _floraBackdrop(ctx, t) {
    const fl = this.flora;
    for (const layer of fl.layers) {
      const ox = this.cam.x * layer.lag, oy = this.cam.y * layer.lag * 0.85;
      for (const p of layer.plants) {
        const x = p.x + ox, yb = fl.baseY + oy;
        const sway = Math.sin(t * p.spd + p.ph) * p.sway;
        const topX = x + sway, topY = yb - p.h;
        ctx.strokeStyle = layer.fill;
        ctx.lineWidth = p.stem;
        ctx.lineCap = 'round';
        ctx.beginPath();                           // bowed stem
        ctx.moveTo(x, yb);
        ctx.quadraticCurveTo(x + sway * 0.3, yb - p.h * 0.6, topX, topY);
        ctx.stroke();
        ctx.fillStyle = layer.fill;
        if (p.kind === 0) {                        // seed head: dandelion globe
          ctx.globalAlpha = 0.55;
          ctx.beginPath(); ctx.arc(topX, topY, p.head, 0, 7); ctx.fill();
          ctx.globalAlpha = 1;
          ctx.beginPath(); ctx.arc(topX, topY, p.head * 0.4, 0, 7); ctx.fill();
        } else if (p.kind === 1) {                 // drooping bell bloom
          ctx.beginPath();
          ctx.moveTo(topX, topY);
          ctx.quadraticCurveTo(topX + p.head, topY + p.head * 0.3, topX + p.head * 0.7, topY + p.head * 1.3);
          ctx.lineTo(topX - p.head * 0.7, topY + p.head * 1.3);
          ctx.quadraticCurveTo(topX - p.head, topY + p.head * 0.3, topX, topY);
          ctx.fill();
        } else {                                   // curled fern crook
          ctx.lineWidth = p.stem * 0.75;
          ctx.beginPath();
          ctx.arc(topX, topY + p.head * 0.4, p.head * 0.55, -Math.PI * 0.5, Math.PI * 0.9);
          ctx.stroke();
        }
      }
      if (!layer.vines) continue;
      for (const v of layer.vines) {               // vines swagged across the top
        const x = v.x + ox, oyv = oy - 520;
        ctx.strokeStyle = layer.fill;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x, oyv);
        ctx.quadraticCurveTo(x + v.w / 2, oyv + v.sag + Math.sin(t * 0.5 + v.ph) * 6, x + v.w, oyv);
        ctx.stroke();
        for (let i = 1; i < 4; i++) {              // dangling leaf sprigs
          const k = i / 4;
          const lx = x + v.w * k;
          const ly = oyv + v.sag * 4 * k * (1 - k) + Math.sin(t * 0.5 + v.ph) * 6 * k;
          ctx.beginPath();
          ctx.ellipse(lx, ly + 8, 3.5, 8, Math.sin(t * 0.8 + i) * 0.2, 0, 7);
          ctx.fillStyle = layer.fill;
          ctx.fill();
        }
      }
    }
    // pollen motes drifting through the moonbeams (stateless)
    for (let i = 0; i < 14; i++) {
      const k = (t * 0.03 + i / 14) % 1;
      const x = this.cam.x + ((i * 419) % 2400) - 1200 + Math.sin(t * 0.4 + i * 2.2) * 60;
      const y = this.cam.y - 500 + k * 900;
      ctx.globalAlpha = 0.22 * Math.sin(k * Math.PI);
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath(); ctx.arc(x, y, 2.2, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  _ruinsStage(ctx, plats, t) {
    const th = this.theme, m = this.stage.main;

    // cracked pillars carrying the deck down into the haze
    ctx.fillStyle = '#28222e';
    for (const px of [m.x + 120, m.x + m.w - 120]) {
      ctx.fillRect(px - 24, m.y + 40, 48, 400);
    }
    ctx.strokeStyle = 'rgba(0,0,0,.5)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(m.x + 108, m.y + 90); ctx.lineTo(m.x + 124, m.y + 150); ctx.lineTo(m.x + 114, m.y + 210);
    ctx.moveTo(m.x + m.w - 132, m.y + 120); ctx.lineTo(m.x + m.w - 116, m.y + 180);
    ctx.stroke();

    // collapsed freeway deck
    ctx.fillStyle = th.deck;
    roundRect(ctx, m.x, m.y, m.w, m.h + 30, 10); ctx.fill();
    ctx.fillStyle = '#2b2733';                    // asphalt wear course
    ctx.fillRect(m.x + 3, m.y, m.w - 6, 15);
    ctx.globalAlpha = 0.5;                        // faded lane dashes
    ctx.fillStyle = th.trim;
    for (let i = 0; i < Math.floor(m.w / 74); i++) {
      if (i % 4 === 2) continue;                  // scoured-off stretches
      ctx.fillRect(m.x + 22 + i * 74, m.y + 6, 36, 3.5);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#1c1822';                    // crumbling lip bites
    for (const [bx, bw] of [[m.x + 54, 26], [m.x + m.w * 0.42, 34], [m.x + m.w - 96, 22]]) {
      ctx.beginPath();
      ctx.moveTo(bx, m.y); ctx.lineTo(bx + bw / 2, m.y + 9); ctx.lineTo(bx + bw, m.y);
      ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(0,0,0,.45)';          // face cracks
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(m.x + m.w * 0.3, m.y + 16); ctx.lineTo(m.x + m.w * 0.33, m.y + 40); ctx.lineTo(m.x + m.w * 0.3, m.y + 62);
    ctx.moveTo(m.x + m.w * 0.72, m.y + 16); ctx.lineTo(m.x + m.w * 0.69, m.y + 44); ctx.lineTo(m.x + m.w * 0.73, m.y + 70);
    ctx.stroke();
    ctx.strokeStyle = '#7a4a3a';                  // rebar hooks off both lips
    ctx.lineWidth = 3;
    for (const [sx, dir] of [[m.x, -1], [m.x + m.w, 1]]) {
      for (const dy of [14, 30]) {
        ctx.beginPath();
        ctx.moveTo(sx, m.y + dy);
        ctx.quadraticCurveTo(sx + dir * 16, m.y + dy + 2, sx + dir * 20, m.y + dy + 14);
        ctx.stroke();
      }
    }

    // wrecking crane: lattice tower + boom that the girder trolley rides
    const boomY = -560;
    ctx.strokeStyle = '#241d28';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(-620, 430); ctx.lineTo(-620, boomY);
    ctx.moveTo(-566, 430); ctx.lineTo(-566, boomY);
    ctx.stroke();
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    for (let y = 430; y > boomY; y -= 54) {       // lattice braces
      ctx.moveTo(-620, y); ctx.lineTo(-566, y - 54);
      ctx.moveTo(-566, y); ctx.lineTo(-620, y - 54);
    }
    ctx.stroke();
    ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(-640, boomY); ctx.lineTo(560, boomY); ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath();                              // tie lines to the mast top
    ctx.moveTo(-593, boomY - 90); ctx.lineTo(-300, boomY);
    ctx.moveTo(-593, boomY - 90); ctx.lineTo(200, boomY);
    ctx.moveTo(-593, boomY); ctx.lineTo(-593, boomY - 90);
    ctx.stroke();

    for (const [i, p] of plats.entries()) {
      const spec = this.stage.plats[i];
      if (spec.move?.dx) {
        // trolley + cables + trussed girder swinging over the deck
        const cx = p.x + p.w / 2;
        ctx.fillStyle = '#241d28';
        roundRect(ctx, cx - 26, boomY - 8, 52, 16, 5); ctx.fill();
        if (Math.sin(t * 4.2) > 0.2) {            // blinking hazard beacon
          ctx.fillStyle = '#ff3d3d';
          ctx.beginPath(); ctx.arc(cx, boomY - 14, 4, 0, 7); ctx.fill();
        }
        ctx.strokeStyle = '#3a2f3e';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(cx - 18, boomY + 8); ctx.lineTo(p.x + 10, p.y);
        ctx.moveTo(cx + 18, boomY + 8); ctx.lineTo(p.x + p.w - 10, p.y);
        ctx.stroke();
        ctx.fillStyle = '#6e4a38';                // rusted girder body
        roundRect(ctx, p.x, p.y, p.w, 14, 3); ctx.fill();
        ctx.fillStyle = '#8a5f42';
        ctx.fillRect(p.x + 4, p.y + 1, p.w - 8, 3);
        ctx.strokeStyle = 'rgba(0,0,0,.4)';       // truss braces
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let x = p.x + 8; x < p.x + p.w - 12; x += 22) {
          ctx.moveTo(x, p.y + 12); ctx.lineTo(x + 11, p.y + 2);
          ctx.moveTo(x + 11, p.y + 2); ctx.lineTo(x + 22, p.y + 12);
        }
        ctx.stroke();
        for (const hx of [p.x, p.x + p.w - 12]) { // hazard-striped tips
          ctx.fillStyle = '#ffd23e';
          ctx.fillRect(hx, p.y, 12, 14);
          ctx.fillStyle = '#1c1822';
          ctx.fillRect(hx + 4, p.y, 4, 14);
        }
      } else if (spec.move?.dy) {
        // rubble chunk hovering on a failing grav-thruster
        const pulse = 0.75 + 0.25 * Math.sin(t * 6 + i * 2.4);
        const g = ctx.createRadialGradient(p.x + p.w / 2, p.y + 22, 4, p.x + p.w / 2, p.y + 22, 52);
        g.addColorStop(0, `rgba(77, 227, 255, ${(0.5 * pulse).toFixed(3)})`);
        g.addColorStop(1, 'rgba(77, 227, 255, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(p.x + p.w / 2 - 52, p.y - 10, 104, 84);
        ctx.fillStyle = th.plat;                  // cracked slab
        roundRect(ctx, p.x, p.y, p.w, 16, 4); ctx.fill();
        ctx.fillStyle = th.platTop;
        ctx.fillRect(p.x + 4, p.y + 1, p.w - 8, 3);
        ctx.strokeStyle = 'rgba(0,0,0,.5)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(p.x + p.w * 0.35, p.y + 2); ctx.lineTo(p.x + p.w * 0.42, p.y + 14);
        ctx.stroke();
        ctx.strokeStyle = '#7a4a3a';              // rebar whiskers
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y + 8); ctx.lineTo(p.x - 12, p.y + 4);
        ctx.moveTo(p.x + p.w, p.y + 8); ctx.lineTo(p.x + p.w + 10, p.y + 12);
        ctx.stroke();
        ctx.strokeStyle = `rgba(77, 227, 255, ${(0.75 * pulse).toFixed(3)})`;
        ctx.lineWidth = 3;                        // thruster ring
        ctx.beginPath();
        ctx.ellipse(p.x + p.w / 2, p.y + 19, 20, 6, 0, 0, 7);
        ctx.stroke();
      } else {
        // gutted rooftop: parapet with a chipped notch and an AC husk
        ctx.fillStyle = th.plat;
        roundRect(ctx, p.x, p.y, p.w, 12, 4); ctx.fill();
        ctx.fillStyle = th.platTop;
        ctx.fillRect(p.x + 5, p.y + 1, p.w - 10, 3);
        ctx.fillStyle = '#1c1822';
        ctx.beginPath();
        ctx.moveTo(p.x + p.w * 0.7, p.y); ctx.lineTo(p.x + p.w * 0.7 + 9, p.y + 6); ctx.lineTo(p.x + p.w * 0.7 + 18, p.y);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#332a38';
        if (i === 1) ctx.fillRect(p.x + p.w - 34, p.y - 14, 24, 14);
        else ctx.fillRect(p.x + 10, p.y - 12, 20, 12);
      }
    }
  }

  // Neon Heights: a mega-tower helipad over a rain-slick metropolis.
  // Rooftop terraces flank the pad, a holo-ad catwalk hangs mid-air, a
  // sky-tram glides the high lane, and a washer gondola rides its cables.
  _skylineStage(ctx, plats, tickF, t) {
    const th = this.theme, m = this.stage.main;

    // mega-tower shaft carrying the pad down into the streets
    ctx.fillStyle = '#141830';
    ctx.fillRect(m.x + 46, m.y + 30, m.w - 92, 450);
    ctx.fillStyle = '#0d1122';                     // inset core
    ctx.fillRect(m.x + 92, m.y + 30, m.w - 184, 450);
    for (let i = 0; i < 4; i++) {                  // lit shaft floors
      const wy = m.y + 74 + i * 96;
      ctx.globalAlpha = 0.5 + 0.3 * Math.sin(t * 0.7 + i * 2.6);
      ctx.fillStyle = '#ffc46a';
      for (let wx = m.x + 104; wx < m.x + m.w - 110; wx += 34) {
        ctx.fillRect(wx, wy, 10, 14);
      }
      ctx.globalAlpha = 1;
    }
    ctx.globalAlpha = 0.7;                         // neon corner pipes
    ctx.fillStyle = th.trim;
    ctx.fillRect(m.x + 46, m.y + 30, 3, 450);
    ctx.fillRect(m.x + m.w - 49, m.y + 30, 3, 450);
    ctx.globalAlpha = 1;

    // helipad deck
    ctx.fillStyle = th.deck;
    roundRect(ctx, m.x, m.y, m.w, m.h + 30, 12); ctx.fill();
    ctx.fillStyle = th.lip;
    roundRect(ctx, m.x, m.y, m.w, 12, 6); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.35)';           // deck panel seams
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const fx of [0.25, 0.5, 0.75]) {
      ctx.moveTo(m.x + m.w * fx, m.y + 14);
      ctx.lineTo(m.x + m.w * fx, m.y + m.h + 22);
    }
    ctx.stroke();
    // chase lights racing along the lip toward the pad center
    for (let i = 0; i < 12; i++) {
      const lx = m.x + 14 + i * (m.w - 28) / 11;
      const on = Math.sin(t * 5 - Math.abs(i - 5.5) * 0.9) > 0.2;
      ctx.globalAlpha = on ? 0.9 : 0.18;
      ctx.fillStyle = on ? '#aef4ff' : th.trim;
      ctx.fillRect(lx - 2.5, m.y + 2, 5, 3.5);
    }
    ctx.globalAlpha = 1;
    const cxH = m.x + m.w / 2;                     // glowing 'H' pad sign
    ctx.fillStyle = th.trim;
    ctx.globalAlpha = 0.14;
    ctx.fillRect(cxH - 30, m.y + 22, 60, 46);
    ctx.globalAlpha = 0.9;
    ctx.fillRect(cxH - 22, m.y + 26, 7, 38);
    ctx.fillRect(cxH + 15, m.y + 26, 7, 38);
    ctx.fillRect(cxH - 15, m.y + 42, 30, 6);
    ctx.globalAlpha = 1;

    for (const [i, p] of plats.entries()) {
      const spec = this.stage.plats[i];
      if (spec.move?.dx) {
        // sky-tram: hover shuttle skimming its light-rail lane
        const cx = p.x + p.w / 2;
        ctx.strokeStyle = 'rgba(0, 229, 255, .16)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(spec.x - spec.move.dx - 40, p.y + 13);
        ctx.lineTo(spec.x + spec.w + spec.move.dx + 40, p.y + 13);
        ctx.stroke();
        ctx.fillStyle = '#232a4d';                  // shuttle hull
        roundRect(ctx, p.x, p.y, p.w, 26, 12); ctx.fill();
        ctx.fillStyle = '#39437a';
        ctx.fillRect(p.x + 6, p.y + 2, p.w - 12, 4);
        ctx.globalAlpha = 0.85;                     // cabin windows
        ctx.fillStyle = '#ffd76a';
        for (let wx = p.x + 14; wx < p.x + p.w - 18; wx += 24) {
          ctx.fillRect(wx, p.y + 9, 14, 8);
        }
        ctx.globalAlpha = 1;
        if (Math.sin(t * 4.6) > 0) {                // wingtip strobes
          ctx.fillStyle = '#ff3d5e';
          ctx.beginPath(); ctx.arc(p.x + 3, p.y + 13, 3, 0, 7); ctx.fill();
          ctx.fillStyle = '#3dff7c';
          ctx.beginPath(); ctx.arc(p.x + p.w - 3, p.y + 13, 3, 0, 7); ctx.fill();
        }
        const wash = 0.6 + 0.4 * Math.sin(t * 9);   // thruster wash
        const g = ctx.createRadialGradient(cx, p.y + 30, 4, cx, p.y + 30, 60);
        g.addColorStop(0, `rgba(0, 229, 255, ${(0.4 * wash).toFixed(3)})`);
        g.addColorStop(1, 'rgba(0, 229, 255, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(cx - 60, p.y + 18, 120, 70);
      } else if (spec.move?.dy) {
        // window-washer gondola riding its cables
        const topY = -700;
        ctx.strokeStyle = '#3a4468';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(p.x + 10, p.y); ctx.lineTo(p.x + 18, topY);
        ctx.moveTo(p.x + p.w - 10, p.y); ctx.lineTo(p.x + p.w - 18, topY);
        ctx.stroke();
        ctx.fillStyle = '#2a3153';                  // winch block overhead
        roundRect(ctx, p.x + p.w / 2 - 30, topY - 10, 60, 14, 5); ctx.fill();
        ctx.fillStyle = '#232a4d';                  // bucket
        roundRect(ctx, p.x, p.y, p.w, 30, 5); ctx.fill();
        ctx.fillStyle = '#39437a';
        ctx.fillRect(p.x + 4, p.y + 1, p.w - 8, 3);
        ctx.fillStyle = '#ffb02e';                  // hazard stripe
        for (let sx = p.x + 4; sx < p.x + p.w - 8; sx += 18) {
          ctx.fillRect(sx, p.y + 21, 9, 5);
        }
        const lam = 0.55 + 0.2 * Math.sin(t * 1.7); // work lamp pooling down
        const g = ctx.createRadialGradient(p.x + p.w / 2, p.y + 34, 6, p.x + p.w / 2, p.y + 34, 70);
        g.addColorStop(0, `rgba(255, 214, 106, ${(0.4 * lam).toFixed(3)})`);
        g.addColorStop(1, 'rgba(255, 214, 106, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(p.x + p.w / 2 - 70, p.y + 24, 140, 80);
      } else if (i === 2) {
        // billboard catwalk: grated walkway over a giant holo-ad
        ctx.fillStyle = th.plat;
        roundRect(ctx, p.x, p.y, p.w, 10, 4); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,.4)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let gx = p.x + 8; gx < p.x + p.w - 4; gx += 12) {
          ctx.moveTo(gx, p.y + 2); ctx.lineTo(gx - 5, p.y + 9);
        }
        ctx.stroke();
        const bx = p.x + 12, bw = p.w - 24, by = p.y + 18, bh = 52;
        ctx.strokeStyle = '#3a4468';                // hanger struts
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(bx + 8, p.y + 10); ctx.lineTo(bx + 8, by);
        ctx.moveTo(bx + bw - 8, p.y + 10); ctx.lineTo(bx + bw - 8, by);
        ctx.stroke();
        const cyc = 0.5 + 0.5 * Math.sin(t * 1.3);
        ctx.globalAlpha = 0.18 + 0.12 * cyc;        // spill glow
        ctx.fillStyle = '#ff2e8a';
        ctx.fillRect(bx - 10, by - 8, bw + 20, bh + 16);
        ctx.globalAlpha = 0.85;
        const bg = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
        bg.addColorStop(0, '#ff2e8a');
        bg.addColorStop(1, '#00e5ff');
        ctx.fillStyle = bg;
        ctx.fillRect(bx, by, bw, bh);
        ctx.globalAlpha = 0.9;                      // ad copy
        ctx.fillStyle = '#eaf7ff';
        ctx.font = 'italic 900 20px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('SMACK', bx + bw / 2, by + 22);
        ctx.fillText('TOWN', bx + bw / 2, by + 43);
        ctx.globalAlpha = 0.3;                      // scanlines
        ctx.fillStyle = '#061020';
        for (let sy = by + 3; sy < by + bh; sy += 6) ctx.fillRect(bx, sy, bw, 2);
        ctx.globalAlpha = 1;
      } else {
        // rooftop terrace: slab, glass railing, and a humming AC unit
        ctx.fillStyle = th.plat;
        roundRect(ctx, p.x, p.y, p.w, 12, 5); ctx.fill();
        ctx.fillStyle = th.platTop;
        ctx.fillRect(p.x + 5, p.y + 1, p.w - 10, 3);
        const out = i === 0 ? 1 : -1;               // rail hugs the outer edge
        const rx = i === 0 ? p.x + 6 : p.x + p.w - 6;
        ctx.strokeStyle = 'rgba(159, 216, 255, .5)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(rx, p.y); ctx.lineTo(rx, p.y - 22);
        ctx.moveTo(rx + out * 30, p.y); ctx.lineTo(rx + out * 30, p.y - 22);
        ctx.moveTo(rx, p.y - 22); ctx.lineTo(rx + out * 34, p.y - 22);
        ctx.stroke();
        ctx.fillStyle = '#2a3153';                  // AC husk
        const ax = i === 0 ? p.x + p.w - 36 : p.x + 10;
        ctx.fillRect(ax, p.y - 13, 26, 13);
        ctx.globalAlpha = Math.sin(t * 3 + i * 2) > 0 ? 0.9 : 0.2;
        ctx.fillStyle = th.trim;                    // status LED
        ctx.fillRect(ax + 18, p.y - 9, 3, 3);
        ctx.globalAlpha = 1;
      }
    }
  }

  // Dust Divide: one huge mesa table under the noon sun — banded strata
  // flanks, a sun-cracked hardpan top with old wagon ruts, dry brush
  // hissing in the wind, and a longhorn skull bleaching by the east lip.
  _flatlandsStage(ctx, t) {
    const th = this.theme, m = this.stage.main;

    // mesa body: strata bands stepping down into the haze
    const BANDS = ['#a8794a', '#96684a', '#875b40', '#7a5138', '#6e4832'];
    let by = m.y + 14;
    for (const [i, c] of BANDS.entries()) {
      const bh = 30 + i * 26;
      const inset = i * 9;
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.moveTo(m.x + inset, by);
      ctx.lineTo(m.x + m.w - inset, by);
      ctx.lineTo(m.x + m.w - inset - 7, by + bh);
      ctx.lineTo(m.x + inset + 7, by + bh);
      ctx.closePath(); ctx.fill();
      by += bh;
    }
    ctx.strokeStyle = 'rgba(0,0,0,.28)';          // erosion gullies
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (const fx of [0.16, 0.38, 0.63, 0.86]) {
      const gx = m.x + m.w * fx;
      ctx.moveTo(gx, m.y + 20);
      ctx.quadraticCurveTo(gx + 10, m.y + 90, gx - 6, m.y + 170);
    }
    ctx.stroke();

    // hardpan top
    ctx.fillStyle = th.deck;
    roundRect(ctx, m.x, m.y, m.w, 18, 8); ctx.fill();
    ctx.fillStyle = '#c99a5f';                    // sun-bleached crust
    ctx.fillRect(m.x + 4, m.y, m.w - 8, 7);
    ctx.strokeStyle = 'rgba(122, 81, 56, .55)';   // cracked-earth web
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i < 11; i++) {
      const cx = m.x + 50 + i * (m.w - 100) / 10 + ((i * 73) % 17) - 8;
      ctx.moveTo(cx, m.y + 1);
      ctx.lineTo(cx + ((i * 41) % 13) - 6, m.y + 8);
      if (i % 3 !== 2) ctx.lineTo(cx + ((i * 29) % 19) - 9, m.y + 16);
    }
    for (let i = 0; i < 5; i++) {                 // linking cross-cracks
      const cx = m.x + 90 + i * (m.w - 180) / 4;
      ctx.moveTo(cx, m.y + 8 + (i % 3) * 3);
      ctx.lineTo(cx + 34 + (i % 2) * 12, m.y + 6 + ((i + 1) % 3) * 3);
    }
    ctx.stroke();
    ctx.globalAlpha = 0.4;                        // old wagon ruts
    ctx.strokeStyle = '#8f6238';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(m.x + 30, m.y + 5); ctx.lineTo(m.x + m.w - 30, m.y + 3);
    ctx.moveTo(m.x + 30, m.y + 12); ctx.lineTo(m.x + m.w - 30, m.y + 10);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // dry brush tufts hissing in the wind
    for (const [fx, s] of [[0.08, 1], [0.27, 0.7], [0.52, 0.85], [0.71, 0.65], [0.93, 1.1]]) {
      const bx = m.x + m.w * fx, sway = Math.sin(t * 2.1 + fx * 20) * 2.5;
      ctx.strokeStyle = '#a8905c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = -2; i <= 2; i++) {
        ctx.moveTo(bx, m.y + 1);
        ctx.quadraticCurveTo(bx + i * 3, m.y - 8 * s, bx + i * 4.5 + sway, m.y - 15 * s);
      }
      ctx.stroke();
    }

    // longhorn skull bleaching by the east lip
    const kx = m.x + m.w - 84, ky = m.y - 7;
    ctx.strokeStyle = '#f2ead8';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();                              // horns
    ctx.moveTo(kx - 16, ky - 2);
    ctx.quadraticCurveTo(kx - 26, ky - 12, kx - 22, ky - 16);
    ctx.moveTo(kx + 16, ky - 2);
    ctx.quadraticCurveTo(kx + 26, ky - 12, kx + 22, ky - 16);
    ctx.stroke();
    ctx.fillStyle = '#f2ead8';                    // cranium + snout
    ctx.beginPath(); ctx.arc(kx, ky - 4, 9, 0, 7); ctx.fill();
    ctx.fillRect(kx - 4.5, ky - 2, 9, 9);
    ctx.fillStyle = '#3a2c22';                    // eye sockets
    ctx.beginPath(); ctx.arc(kx - 4, ky - 5, 2, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(kx + 4, ky - 5, 2, 0, 7); ctx.fill();
  }

  // Sky Bastion: the classic triplat reimagined as a fortress isle — stone
  // block face with a rocky keel, waterfalls off both lips, lantern posts,
  // and rune-lit floating stone platforms. Geometry is untouched.
  _bastionStage(ctx, plats, t) {
    const th = this.theme, m = this.stage.main;

    // jagged rock keel under the fortress, tapering into the void
    ctx.fillStyle = '#2b2547';
    ctx.beginPath();
    ctx.moveTo(m.x + 6, m.y + m.h + 24);
    ctx.lineTo(m.x + m.w * 0.2, m.y + 190);
    ctx.lineTo(m.x + m.w * 0.42, m.y + 320);
    ctx.lineTo(m.x + m.w * 0.52, m.y + 430);
    ctx.lineTo(m.x + m.w * 0.62, m.y + 300);
    ctx.lineTo(m.x + m.w * 0.82, m.y + 160);
    ctx.lineTo(m.x + m.w - 6, m.y + m.h + 24);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(120, 110, 180, .25)';    // keel cracks
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(m.x + m.w * 0.3, m.y + 120);
    ctx.lineTo(m.x + m.w * 0.44, m.y + 260);
    ctx.moveTo(m.x + m.w * 0.68, m.y + 110);
    ctx.lineTo(m.x + m.w * 0.58, m.y + 240);
    ctx.stroke();

    // fortress deck: dressed stone blocks
    ctx.fillStyle = th.deck;
    roundRect(ctx, m.x, m.y, m.w, m.h + 30, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(20, 18, 44, .5)';        // masonry joints
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let row = 0; row < 2; row++) {
      const jy = m.y + 22 + row * 26;
      ctx.moveTo(m.x + 6, jy); ctx.lineTo(m.x + m.w - 6, jy);
      const off = row % 2 ? 45 : 0;
      for (let jx = m.x + 45 + off; jx < m.x + m.w - 20; jx += 90) {
        ctx.moveTo(jx, jy - (row ? 26 : 22) + 4); ctx.lineTo(jx, jy);
      }
    }
    ctx.stroke();
    ctx.fillStyle = th.lip;                          // parapet lip
    roundRect(ctx, m.x, m.y, m.w, 12, 6); ctx.fill();
    ctx.fillStyle = th.trim;                         // gilded edge
    ctx.fillRect(m.x + 8, m.y + 1, m.w - 16, 3);

    // waterfalls spilling off both lips, misting into the cloud sea
    for (const [fx, dir] of [[m.x + 3, -1], [m.x + m.w - 3, 1]]) {
      const grad = ctx.createLinearGradient(0, m.y, 0, m.y + 300);
      grad.addColorStop(0, 'rgba(190, 220, 255, .55)');
      grad.addColorStop(1, 'rgba(190, 220, 255, 0)');
      ctx.fillStyle = grad;
      const wob = Math.sin(t * 2.4 + dir) * 2;
      ctx.fillRect(fx + wob - 3, m.y + 4, 6, 300);
      ctx.fillRect(fx + dir * 7 - wob - 2, m.y + 4, 4, 220);
      for (let i = 0; i < 3; i++) {                  // mist puffs where it fades
        const k = (t * 0.5 + i / 3) % 1;
        ctx.globalAlpha = 0.2 * (1 - k);
        ctx.fillStyle = '#cfe0ff';
        ctx.beginPath();
        ctx.arc(fx + dir * k * 26, m.y + 230 + k * 90, 8 + k * 14, 0, 7);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // lantern posts flanking the deck, flames breathing slow
    for (const lx of [m.x + 40, m.x + m.w - 40]) {
      ctx.strokeStyle = '#242043';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(lx, m.y); ctx.lineTo(lx, m.y - 40); ctx.stroke();
      const breathe = 0.75 + 0.25 * Math.sin(t * 2.2 + lx);
      const lg = ctx.createRadialGradient(lx, m.y - 48, 1, lx, m.y - 48, 24 * breathe);
      lg.addColorStop(0, 'rgba(255, 205, 110, .5)');
      lg.addColorStop(1, 'rgba(255, 205, 110, 0)');
      ctx.fillStyle = lg;
      ctx.fillRect(lx - 24, m.y - 72, 48, 48);
      ctx.fillStyle = '#242043';                     // cage
      roundRect(ctx, lx - 7, m.y - 56, 14, 17, 4); ctx.fill();
      ctx.fillStyle = `rgba(255, 205, 110, ${0.6 + 0.4 * breathe})`;
      ctx.fillRect(lx - 3.5, m.y - 52, 7, 9);
    }

    // floating stone platforms: rune-lit slabs with small pebble keels,
    // hovering exactly where the sim says they are (visual-only shimmer)
    for (const [i, p] of plats.entries()) {
      const cx = p.x + p.w / 2;
      ctx.fillStyle = th.plat;                       // stone slab
      roundRect(ctx, p.x, p.y, p.w, 14, 5); ctx.fill();
      ctx.fillStyle = th.platTop;
      ctx.fillRect(p.x + 6, p.y + 1, p.w - 12, 3);
      ctx.fillStyle = '#2b2547';                     // pebble keel
      ctx.beginPath();
      ctx.moveTo(p.x + p.w * 0.28, p.y + 14);
      ctx.lineTo(cx, p.y + 30);
      ctx.lineTo(p.x + p.w * 0.72, p.y + 14);
      ctx.closePath(); ctx.fill();
      const pulse = 0.45 + 0.4 * Math.sin(t * 1.8 + i * 2.1);   // rune glow
      ctx.globalAlpha = pulse;
      ctx.fillStyle = '#8fd3ff';
      for (let rn = 0; rn < 3; rn++) {
        const rx = p.x + p.w * (0.25 + 0.25 * rn);
        ctx.fillRect(rx - 1.5, p.y + 6, 3, 5);
        ctx.fillRect(rx - 4, p.y + 8, 8, 2);
      }
      ctx.globalAlpha = Math.min(0.5, pulse * 0.5);  // under-glow
      const ug = ctx.createRadialGradient(cx, p.y + 20, 2, cx, p.y + 20, p.w * 0.4);
      ug.addColorStop(0, 'rgba(143, 211, 255, .5)');
      ug.addColorStop(1, 'rgba(143, 211, 255, 0)');
      ctx.fillStyle = ug;
      ctx.fillRect(cx - p.w * 0.4, p.y + 6, p.w * 0.8, p.w * 0.5);
      ctx.globalAlpha = 1;
    }
  }

  // Ancient Temple: a sun-bleached mountain of masonry adrift in a cloud
  // sea — vast sandstone foundation on a jagged rock keel, colonnades
  // holding up the ruined terrace floors, a broken pediment, breathing
  // braziers, shrine bells swinging under the wings, and moss reclaiming
  // every ledge. Geometry comes from MAPS in game.js; this is all paint.
  _templeStage(ctx, plats, t) {
    const th = this.theme, m = this.stage.main;

    // jagged rock keel tapering into the cloud sea below
    ctx.fillStyle = '#6d6650';
    ctx.beginPath();
    ctx.moveTo(m.x + 8, m.y + m.h + 24);
    ctx.lineTo(m.x + m.w * 0.14, m.y + 210);
    ctx.lineTo(m.x + m.w * 0.30, m.y + 340);
    ctx.lineTo(m.x + m.w * 0.46, m.y + 480);
    ctx.lineTo(m.x + m.w * 0.60, m.y + 350);
    ctx.lineTo(m.x + m.w * 0.74, m.y + 430);
    ctx.lineTo(m.x + m.w * 0.88, m.y + 200);
    ctx.lineTo(m.x + m.w - 8, m.y + m.h + 24);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(240, 232, 200, .18)';    // keel cracks
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(m.x + m.w * 0.24, m.y + 130); ctx.lineTo(m.x + m.w * 0.36, m.y + 310);
    ctx.moveTo(m.x + m.w * 0.66, m.y + 120); ctx.lineTo(m.x + m.w * 0.58, m.y + 290);
    ctx.moveTo(m.x + m.w * 0.80, m.y + 150); ctx.lineTo(m.x + m.w * 0.76, m.y + 340);
    ctx.stroke();

    // shrine bells swinging on chains under each wing of the keel
    for (const [bx, ph] of [[m.x + m.w * 0.08, 0], [m.x + m.w * 0.92, 2.4]]) {
      const sway = Math.sin(t * 0.7 + ph) * 0.09;
      const len = 120;
      const ex = bx + Math.sin(sway) * len, ey = m.y + m.h + 18 + Math.cos(sway) * len;
      ctx.strokeStyle = '#575142';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(bx, m.y + m.h + 18); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.fillStyle = '#7d7660';                     // little hanging shrine
      roundRect(ctx, ex - 13, ey, 26, 20, 5); ctx.fill();
      ctx.fillStyle = th.trim;                       // gilt clapper
      ctx.fillRect(ex - 3, ey + 16, 6, 8);
    }

    // foundation deck: dressed sandstone with staggered masonry joints
    ctx.fillStyle = th.deck;
    roundRect(ctx, m.x, m.y, m.w, m.h + 30, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(74, 66, 46, .45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let row = 0; row < 2; row++) {
      const jy = m.y + 22 + row * 26;
      ctx.moveTo(m.x + 6, jy); ctx.lineTo(m.x + m.w - 6, jy);
      const off = row % 2 ? 55 : 0;
      for (let jx = m.x + 55 + off; jx < m.x + m.w - 20; jx += 110) {
        ctx.moveTo(jx, jy - (row ? 26 : 22) + 4); ctx.lineTo(jx, jy);
      }
    }
    ctx.stroke();
    ctx.fillStyle = th.lip;                          // worn cap course
    roundRect(ctx, m.x, m.y, m.w, 12, 6); ctx.fill();
    ctx.fillStyle = th.trim;                         // gilt inlay
    ctx.fillRect(m.x + 8, m.y + 1, m.w - 16, 3);
    ctx.fillStyle = 'rgba(110, 150, 80, .55)';       // moss creeping over the lip
    for (let i = 0; i < 12; i++) {
      const mx = m.x + 40 + ((i * 379) % (m.w - 80));
      ctx.beginPath();
      ctx.ellipse(mx, m.y + 3, 16 + (i % 3) * 9, 5, 0, 0, 7);
      ctx.fill();
    }

    // ruined colonnade standing on the deck — worship-hall remnants
    // [x, height, broken?] — thin background dressing, never gameplay
    for (const [cx, ch, broken] of [
      [m.x + m.w * 0.20, 150, false], [m.x + m.w * 0.27, 150, true],
      [m.x + m.w * 0.52, 120, true],  [m.x + m.w * 0.66, 160, false],
    ]) {
      const hh = broken ? ch * 0.55 : ch;
      ctx.fillStyle = '#7d7660';                     // fluted shaft
      ctx.fillRect(cx - 11, m.y - hh, 22, hh);
      ctx.strokeStyle = 'rgba(60, 54, 38, .35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 4, m.y - hh + 4); ctx.lineTo(cx - 4, m.y - 4);
      ctx.moveTo(cx + 4, m.y - hh + 4); ctx.lineTo(cx + 4, m.y - 4);
      ctx.stroke();
      ctx.fillStyle = '#8d8570';                     // base
      ctx.fillRect(cx - 15, m.y - 8, 30, 8);
      if (broken) {                                  // snapped ragged top
        ctx.beginPath();
        ctx.moveTo(cx - 11, m.y - hh);
        ctx.lineTo(cx - 3, m.y - hh - 9);
        ctx.lineTo(cx + 5, m.y - hh - 3);
        ctx.lineTo(cx + 11, m.y - hh);
        ctx.closePath(); ctx.fill();
      } else {
        ctx.fillRect(cx - 15, m.y - hh - 8, 30, 8);  // capital
      }
    }

    // braziers flanking the centre stair, flames breathing slow
    for (const bx of [m.x + m.w * 0.42, m.x + m.w * 0.58]) {
      ctx.fillStyle = '#575142';
      ctx.fillRect(bx - 4, m.y - 26, 8, 26);
      ctx.fillStyle = '#7d7660';
      roundRect(ctx, bx - 12, m.y - 36, 24, 10, 4); ctx.fill();
      const breathe = 0.75 + 0.25 * Math.sin(t * 2.1 + bx);
      const fg = ctx.createRadialGradient(bx, m.y - 44, 1, bx, m.y - 44, 26 * breathe);
      fg.addColorStop(0, 'rgba(255, 190, 90, .6)');
      fg.addColorStop(1, 'rgba(255, 190, 90, 0)');
      ctx.fillStyle = fg;
      ctx.fillRect(bx - 26, m.y - 70, 52, 52);
      ctx.fillStyle = `rgba(255, 210, 120, ${0.55 + 0.45 * breathe})`;
      ctx.beginPath();
      ctx.moveTo(bx - 6, m.y - 36);
      ctx.quadraticCurveTo(bx - 2, m.y - 48 - breathe * 6, bx, m.y - 52 - breathe * 8);
      ctx.quadraticCurveTo(bx + 3, m.y - 46 - breathe * 5, bx + 6, m.y - 36);
      ctx.closePath(); ctx.fill();
    }

    // terrace floors (the two y:-150 plats) ride on their own colonnades
    for (const p of plats) {
      if (p.y !== -150) continue;
      for (const cx of [p.x + 26, p.x + p.w - 26]) {
        ctx.fillStyle = '#7d7660';
        ctx.fillRect(cx - 10, p.y + 12, 20, m.y - p.y - 12);
        ctx.strokeStyle = 'rgba(60, 54, 38, .35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, p.y + 16); ctx.lineTo(cx, m.y - 6);
        ctx.stroke();
        ctx.fillStyle = '#8d8570';
        ctx.fillRect(cx - 14, m.y - 8, 28, 8);       // base
        ctx.fillRect(cx - 14, p.y + 12, 28, 7);      // capital
      }
    }

    // ruined slab platforms: weathered stone, mossy tops, hanging vines
    for (const [i, p] of plats.entries()) {
      ctx.fillStyle = th.plat;
      roundRect(ctx, p.x, p.y, p.w, 14, 5); ctx.fill();
      ctx.fillStyle = th.platTop;                    // moss-topped course
      ctx.fillRect(p.x + 6, p.y + 1, p.w - 12, 3);
      ctx.strokeStyle = 'rgba(60, 54, 38, .4)';      // block joints
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let jx = p.x + 55; jx < p.x + p.w - 12; jx += 55) {
        ctx.moveTo(jx, p.y + 4); ctx.lineTo(jx, p.y + 12);
      }
      ctx.stroke();
      if (p.y !== -150) {                            // floaters get stub keels
        const cx = p.x + p.w / 2;
        ctx.fillStyle = '#6d6650';
        ctx.beginPath();
        ctx.moveTo(p.x + p.w * 0.3, p.y + 14);
        ctx.lineTo(cx, p.y + 30 + (i % 2) * 8);
        ctx.lineTo(p.x + p.w * 0.7, p.y + 14);
        ctx.closePath(); ctx.fill();
      }
      // vines swaying off the underside
      ctx.strokeStyle = 'rgba(96, 138, 70, .7)';
      ctx.lineWidth = 2.5;
      for (let v = 0; v < 1 + (i % 3); v++) {
        const vx = p.x + p.w * (0.22 + v * 0.3);
        const len = 26 + ((i * 7 + v * 13) % 3) * 14;
        const drift = Math.sin(t * 0.9 + i * 1.7 + v * 2.3) * 5;
        ctx.beginPath();
        ctx.moveTo(vx, p.y + 13);
        ctx.quadraticCurveTo(vx + drift * 0.4, p.y + 13 + len * 0.6, vx + drift, p.y + 13 + len);
        ctx.stroke();
      }
    }
  }

  // Frostspire Reach: twin glacier summits over a frozen basin under a
  // shifting aurora. Parallax mountain wall behind everything, icicles
  // hanging off every ledge, a faint frost-glow rim on the ice itself, and
  // the drifting floe crackling with a slow-pulsing cold-blue seam.
  _frostspireStage(ctx, plats, tickF, t) {
    const th = this.theme, m = this.stage.main;

    // distant peaks: two parallax layers so the range drifts with the camera
    const back = [[-1400, 520, 0.10], [-500, 700, 0.14], [500, 640, 0.12], [1300, 560, 0.10]];
    ctx.fillStyle = '#16222c';
    for (const [px, ph, sc] of back) {
      const bx = px - this.cam.x * sc;
      ctx.beginPath();
      ctx.moveTo(bx - ph * 0.7, m.y + 40);
      ctx.lineTo(bx, m.y + 40 - ph);
      ctx.lineTo(bx + ph * 0.7, m.y + 40);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = 'rgba(230, 245, 255, .5)';           // snowcaps
    for (const [px, ph, sc] of back) {
      const bx = px - this.cam.x * sc;
      ctx.beginPath();
      ctx.moveTo(bx - ph * 0.18, m.y + 40 - ph * 0.72);
      ctx.lineTo(bx, m.y + 40 - ph);
      ctx.lineTo(bx + ph * 0.18, m.y + 40 - ph * 0.72);
      ctx.closePath(); ctx.fill();
    }

    // basin floor: packed ice with frost cracks, glowing cyan rim
    ctx.fillStyle = th.deck;
    roundRect(ctx, m.x, m.y, m.w, m.h + 30, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(200, 235, 250, .22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const cx = m.x + 60 + ((i * 337) % (m.w - 120));
      const cy = m.y + 8 + (i % 3) * 12;
      ctx.moveTo(cx, cy); ctx.lineTo(cx + 30 + (i % 4) * 8, cy + 12 + (i % 2) * 6);
    }
    ctx.stroke();
    ctx.fillStyle = th.lip;
    roundRect(ctx, m.x, m.y, m.w, 12, 6); ctx.fill();
    ctx.fillStyle = th.trim;
    const glow = 0.55 + 0.45 * Math.sin(t * 1.3);
    ctx.globalAlpha = glow;
    ctx.fillRect(m.x + 8, m.y + 1, m.w - 16, 3);
    ctx.globalAlpha = 1;

    // icicles hanging off the basin lip
    ctx.fillStyle = 'rgba(210, 240, 255, .65)';
    for (let i = 0; i < 16; i++) {
      const ix = m.x + 30 + ((i * 211) % (m.w - 60));
      const len = 10 + (i % 5) * 5;
      ctx.beginPath();
      ctx.moveTo(ix - 5, m.y + m.h + 30); ctx.lineTo(ix + 5, m.y + m.h + 30); ctx.lineTo(ix, m.y + m.h + 30 + len);
      ctx.closePath(); ctx.fill();
    }

    // ice-slab platforms: pale caps, frosted undersides, hanging icicles
    for (const [i, p] of plats.entries()) {
      const floe = !!p.move;
      ctx.fillStyle = th.plat;
      roundRect(ctx, p.x, p.y, p.w, 14, 5); ctx.fill();
      ctx.fillStyle = th.platTop;
      ctx.fillRect(p.x + 6, p.y + 1, p.w - 12, 3);
      if (floe) {                                        // pulsing cold seam
        const pulse = 0.4 + 0.3 * Math.sin(t * 2 + i);
        ctx.strokeStyle = `rgba(143, 227, 255, ${pulse.toFixed(3)})`;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(p.x + 10, p.y + 7); ctx.lineTo(p.x + p.w - 10, p.y + 7); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(210, 240, 255, .55)';
      for (let ii = 0; ii < 1 + (i % 3); ii++) {
        const ix = p.x + p.w * (0.25 + ii * 0.28);
        const len = 8 + ((i * 5 + ii * 11) % 3) * 5;
        ctx.beginPath();
        ctx.moveTo(ix - 4, p.y + 13); ctx.lineTo(ix + 4, p.y + 13); ctx.lineTo(ix, p.y + 13 + len);
        ctx.closePath(); ctx.fill();
      }
    }

    // aurora-lit mist wafting low over the apex bridge
    const apex = plats.reduce((a, p) => (p.y < a.y ? p : a), plats[0]);
    if (apex) {
      const mx = apex.x + apex.w / 2, my = apex.y - 20;
      const mg = ctx.createRadialGradient(mx, my, 4, mx, my, 140);
      mg.addColorStop(0, `rgba(143, 227, 255, ${(0.14 + 0.06 * Math.sin(t * 0.9)).toFixed(3)})`);
      mg.addColorStop(1, 'rgba(143, 227, 255, 0)');
      ctx.fillStyle = mg;
      ctx.fillRect(mx - 140, my - 140, 280, 280);
    }
  }

  // Coliseum Sands: a sunken gladiator pit ringed by broken stone stands,
  // climbing to a royal box under a low, blazing desert sun. Banner poles
  // flank the arena floor, cloth snapping in the heat-haze wind, and a
  // swinging banner platform drifts back and forth over center.
  _coliseumStage(ctx, plats, tickF, t) {
    const th = this.theme, m = this.stage.main;

    // distant outer wall: broken arches marching off into the haze
    ctx.fillStyle = 'rgba(58, 31, 18, .7)';
    for (let i = -6; i <= 6; i++) {
      const ax = i * 260 - this.cam.x * 0.15;
      const ah = 260 + (Math.abs(i) % 2) * 40;
      ctx.beginPath();
      ctx.moveTo(ax - 90, m.y + 30);
      ctx.lineTo(ax - 90, m.y + 30 - ah);
      ctx.arc(ax, m.y + 30 - ah, 90, Math.PI, 0);
      ctx.lineTo(ax + 90, m.y + 30);
      ctx.lineTo(ax + 60, m.y + 30);
      ctx.lineTo(ax + 60, m.y + 44 - ah);
      ctx.arc(ax, m.y + 44 - ah, 60, 0, Math.PI, true);
      ctx.lineTo(ax - 60, m.y + 30);
      ctx.closePath(); ctx.fill();
    }

    // sunken arena floor: cracked sandstone with staggered block joints
    ctx.fillStyle = th.deck;
    roundRect(ctx, m.x, m.y, m.w, m.h + 30, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(58, 40, 22, .4)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let row = 0; row < 2; row++) {
      const jy = m.y + 22 + row * 26;
      ctx.moveTo(m.x + 6, jy); ctx.lineTo(m.x + m.w - 6, jy);
      const off = row % 2 ? 55 : 0;
      for (let jx = m.x + 55 + off; jx < m.x + m.w - 20; jx += 110) {
        ctx.moveTo(jx, jy - (row ? 26 : 22) + 4); ctx.lineTo(jx, jy);
      }
    }
    ctx.stroke();
    ctx.fillStyle = th.lip;
    roundRect(ctx, m.x, m.y, m.w, 12, 6); ctx.fill();
    ctx.fillStyle = th.trim;
    ctx.fillRect(m.x + 8, m.y + 1, m.w - 16, 3);

    // banner poles flanking the floor, cloth snapping in the wind
    for (const [bx, ph] of [[m.x + m.w * 0.10, 0], [m.x + m.w * 0.90, 2.2]]) {
      ctx.fillStyle = '#5c4224';
      ctx.fillRect(bx - 4, m.y - 130, 8, 130);
      const flap = Math.sin(t * 1.4 + ph) * 10;
      ctx.fillStyle = th.trim;
      ctx.beginPath();
      ctx.moveTo(bx, m.y - 128);
      ctx.lineTo(bx + 46 + flap, m.y - 118);
      ctx.lineTo(bx + 40 + flap * 0.6, m.y - 90);
      ctx.lineTo(bx, m.y - 96);
      ctx.closePath(); ctx.fill();
    }

    // arena-floor platforms: sun-bleached stone, sandy tops, block joints
    for (const [i, p] of plats.entries()) {
      const banner = !!p.move;
      ctx.fillStyle = th.plat;
      roundRect(ctx, p.x, p.y, p.w, 14, 5); ctx.fill();
      ctx.fillStyle = th.platTop;
      ctx.fillRect(p.x + 6, p.y + 1, p.w - 12, 3);
      ctx.strokeStyle = 'rgba(58, 40, 22, .4)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let jx = p.x + 55; jx < p.x + p.w - 12; jx += 55) {
        ctx.moveTo(jx, p.y + 4); ctx.lineTo(jx, p.y + 12);
      }
      ctx.stroke();
      if (banner) {                                     // cloth ribbons underneath
        ctx.fillStyle = th.trim;
        for (let r = 0; r < 3; r++) {
          const rx = p.x + p.w * (0.2 + r * 0.3);
          const sway = Math.sin(t * 1.6 + i + r) * 6;
          ctx.beginPath();
          ctx.moveTo(rx - 6, p.y + 13);
          ctx.lineTo(rx + 6, p.y + 13);
          ctx.lineTo(rx + sway, p.y + 13 + 28);
          ctx.closePath(); ctx.fill();
        }
      }
    }

    // royal box: shaded overhang and a low brazier flanking each side
    const apex = plats.reduce((a, p) => (p.y < a.y ? p : a), plats[0]);
    if (apex) {
      ctx.fillStyle = 'rgba(20, 8, 4, .4)';
      roundRect(ctx, apex.x + 14, apex.y - 34, apex.w - 28, 30, 8); ctx.fill();
      for (const bx of [apex.x + 26, apex.x + apex.w - 26]) {
        const breathe = 0.75 + 0.25 * Math.sin(t * 2.1 + bx);
        const fg = ctx.createRadialGradient(bx, apex.y - 10, 1, bx, apex.y - 10, 22 * breathe);
        fg.addColorStop(0, 'rgba(255, 150, 60, .55)');
        fg.addColorStop(1, 'rgba(255, 150, 60, 0)');
        ctx.fillStyle = fg;
        ctx.fillRect(bx - 22, apex.y - 32, 44, 44);
      }
    }

    // heat shimmer rippling low over the sand
    const hy = m.y - 4;
    ctx.strokeStyle = 'rgba(255, 220, 160, .10)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      const wy = hy - i * 14 - (t * 30 % 14);
      ctx.beginPath();
      for (let wx = m.x; wx <= m.x + m.w; wx += 30) {
        const yy = wy + Math.sin(wx * 0.03 + t * 2 + i) * 3;
        wx === m.x ? ctx.moveTo(wx, yy) : ctx.lineTo(wx, yy);
      }
      ctx.stroke();
    }
  }

  // Sunken Docks: a foggy boardwalk over black harbor water, pilings
  // driven into a faint rippling reflection, amber lantern glow, and a
  // dockside crane swinging its cargo hook back and forth over center.
  // A far lighthouse sweeps its beam through the fog, a moored skiff and
  // a blinking buoy ride the swell, and lamp posts pool light on the deck.
  _docksStage(ctx, plats, tickF, t) {
    const th = this.theme, m = this.stage.main;

    // lighthouse on a far rock, its beam sweeping through the fog
    const lhx = m.x + m.w + 430 - this.cam.x * 0.1;
    const lhy = m.y + 46;
    ctx.fillStyle = 'rgba(22, 32, 42, .9)';
    ctx.beginPath();
    ctx.moveTo(lhx - 80, lhy + 70);
    ctx.quadraticCurveTo(lhx, lhy - 16, lhx + 80, lhy + 70);
    ctx.closePath(); ctx.fill();
    roundRect(ctx, lhx - 15, lhy - 150, 30, 156, 4); ctx.fill();
    ctx.fillRect(lhx - 21, lhy - 166, 42, 18);
    const ang = Math.PI + Math.sin(t * 0.35) * 0.45;     // beam wanders the harbor
    const beamLen = 640;
    const bg2 = ctx.createLinearGradient(lhx, lhy - 158, lhx + Math.cos(ang) * beamLen, lhy - 158 + Math.sin(ang) * beamLen);
    bg2.addColorStop(0, 'rgba(255, 218, 130, .26)');
    bg2.addColorStop(1, 'rgba(255, 218, 130, 0)');
    ctx.fillStyle = bg2;
    ctx.beginPath();
    ctx.moveTo(lhx, lhy - 158);
    ctx.lineTo(lhx + Math.cos(ang - 0.07) * beamLen, lhy - 158 + Math.sin(ang - 0.07) * beamLen);
    ctx.lineTo(lhx + Math.cos(ang + 0.07) * beamLen, lhy - 158 + Math.sin(ang + 0.07) * beamLen);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffda82';
    ctx.fillRect(lhx - 5, lhy - 162, 10, 8);

    // black water reflection under the boardwalk, rippling gently
    const wy = m.y + 90;
    const wg = ctx.createLinearGradient(0, wy - 20, 0, wy + 200);
    wg.addColorStop(0, 'rgba(30, 46, 58, .8)');
    wg.addColorStop(1, 'rgba(8, 14, 20, .9)');
    ctx.fillStyle = wg;
    ctx.fillRect(m.x - 700, wy - 20, m.w + 1400, 220);
    ctx.strokeStyle = 'rgba(255, 179, 71, .12)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const ry = wy + 20 + i * 30;
      ctx.beginPath();
      for (let wx = m.x - 600; wx <= m.x + m.w + 600; wx += 30) {
        ctx.lineTo(wx, ry + Math.sin(wx * 0.02 + t * 1.3 + i) * 4);
      }
      ctx.stroke();
    }

    // moored skiff riding the swell off the west end
    const skx = m.x - 260;
    const sky2 = wy - 6 + Math.sin(t * 0.8) * 4;
    ctx.save();
    ctx.translate(skx, sky2);
    ctx.rotate(Math.sin(t * 0.8 + 1.2) * 0.045);
    ctx.fillStyle = '#241c14';
    ctx.beginPath();
    ctx.moveTo(-56, -8); ctx.lineTo(56, -8); ctx.lineTo(38, 10); ctx.lineTo(-38, 10);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#33281c';
    ctx.fillRect(-3, -52, 5, 44);                        // stub mast
    const skg = ctx.createRadialGradient(14, -18, 1, 14, -18, 18);
    skg.addColorStop(0, 'rgba(255, 179, 71, .45)');
    skg.addColorStop(1, 'rgba(255, 179, 71, 0)');
    ctx.fillStyle = skg;
    ctx.fillRect(-4, -36, 36, 36);                       // stern lantern glow
    ctx.restore();

    // channel buoy bobbing east of the pier, light blinking slow
    const bx2 = m.x + m.w + 220;
    const by2 = wy + 2 + Math.sin(t * 0.9 + 2) * 5;
    ctx.fillStyle = '#4a2e20';
    ctx.beginPath();
    ctx.moveTo(bx2 - 14, by2 + 8); ctx.lineTo(bx2 + 14, by2 + 8); ctx.lineTo(bx2 + 8, by2 - 18);
    ctx.lineTo(bx2 - 8, by2 - 18);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(bx2 - 2, by2 - 30, 4, 12);
    const blink = Math.max(0, Math.sin(t * 1.4));
    const bl = ctx.createRadialGradient(bx2, by2 - 32, 1, bx2, by2 - 32, 18 * (0.4 + blink));
    bl.addColorStop(0, `rgba(255, 90, 70, ${(0.7 * blink * blink).toFixed(3)})`);
    bl.addColorStop(1, 'rgba(255, 90, 70, 0)');
    ctx.fillStyle = bl;
    ctx.fillRect(bx2 - 26, by2 - 58, 52, 52);

    // pilings driven down from the boardwalk into the water
    ctx.fillStyle = '#2a2018';
    for (let i = 0; i < 9; i++) {
      const px = m.x + 40 + i * (m.w - 80) / 8;
      ctx.fillRect(px - 6, m.y + m.h, 12, 140);
    }

    // boardwalk deck: weathered planks
    ctx.fillStyle = th.deck;
    roundRect(ctx, m.x, m.y, m.w, m.h + 30, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(20, 28, 34, .5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let jx = m.x + 40; jx < m.x + m.w - 20; jx += 46) {
      ctx.moveTo(jx, m.y + 6); ctx.lineTo(jx, m.y + m.h + 22);
    }
    ctx.stroke();
    ctx.fillStyle = th.lip;
    roundRect(ctx, m.x, m.y, m.w, 12, 6); ctx.fill();
    ctx.fillStyle = th.trim;
    const glow = 0.55 + 0.45 * Math.sin(t * 1.5);
    ctx.globalAlpha = glow;
    ctx.fillRect(m.x + 8, m.y + 1, m.w - 16, 3);
    ctx.globalAlpha = 1;

    // dock lamps at each end of the boardwalk, pooling warm light
    for (const px of [m.x + 60, m.x + m.w - 60]) {
      ctx.fillStyle = '#2e2418';
      ctx.fillRect(px - 3, m.y - 84, 6, 84);
      ctx.fillRect(px - 12, m.y - 84, 24, 5);
      const flick = 0.75 + 0.25 * Math.sin(t * 3.1 + px);
      const lg2 = ctx.createRadialGradient(px, m.y - 68, 2, px, m.y - 68, 42 * flick);
      lg2.addColorStop(0, 'rgba(255, 179, 71, .5)');
      lg2.addColorStop(1, 'rgba(255, 179, 71, 0)');
      ctx.fillStyle = lg2;
      ctx.fillRect(px - 44, m.y - 112, 88, 88);
      ctx.fillStyle = '#3a2f22';
      roundRect(ctx, px - 7, m.y - 76, 14, 16, 3); ctx.fill();
    }

    // mooring bollards with coiled rope along the deck
    for (const px of [m.x + 150, m.x + m.w - 150]) {
      ctx.fillStyle = '#241c14';
      roundRect(ctx, px - 7, m.y - 18, 14, 18, 4); ctx.fill();
      ctx.strokeStyle = '#7a6b52';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(px, m.y - 10, 11, 5, 0, 0, 7);
      ctx.ellipse(px + 24, m.y - 3, 13, 5, 0, 0, 7);     // coil dropped beside it
      ctx.stroke();
    }

    // pier-stack platforms: crates and a hanging lantern
    for (const [i, p] of plats.entries()) {
      const crane = !!p.move;
      ctx.fillStyle = th.plat;
      roundRect(ctx, p.x, p.y, p.w, 14, 5); ctx.fill();
      ctx.fillStyle = th.platTop;
      ctx.fillRect(p.x + 6, p.y + 1, p.w - 12, 3);
      if (!crane) {                                     // stacked cargo crate
        ctx.fillStyle = '#6b5236';
        ctx.fillRect(p.x + p.w * 0.62, p.y - 20, 26, 20);
        ctx.strokeStyle = 'rgba(20, 28, 34, .5)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(p.x + p.w * 0.62 + 3, p.y - 17, 20, 14);
      } else {                                          // crane's cargo hook + lantern
        const swing = Math.sin(t * 0.9 + i) * 0.15;
        const hx = p.x + p.w / 2 + Math.sin(swing) * 30;
        const hy = p.y + 20 + Math.cos(swing) * 30;
        ctx.strokeStyle = '#7a6b52';
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(p.x + p.w / 2, p.y + 13); ctx.lineTo(hx, hy); ctx.stroke();
        const lg = ctx.createRadialGradient(hx, hy, 1, hx, hy, 26);
        lg.addColorStop(0, 'rgba(255, 179, 71, .6)');
        lg.addColorStop(1, 'rgba(255, 179, 71, 0)');
        ctx.fillStyle = lg;
        ctx.fillRect(hx - 26, hy - 26, 52, 52);
        ctx.fillStyle = '#3a2f22';
        roundRect(ctx, hx - 8, hy - 6, 16, 14, 3); ctx.fill();
      }
    }

    // fog banks rolling slowly through the harbor
    ctx.fillStyle = '#aac3d0';
    const span = m.w + 1200;
    for (let i = 0; i < 4; i++) {
      const prog = ((t * (14 + i * 5) + i * 470) % span) / span;
      const drift = prog * span - span / 2;
      const fy = m.y - 40 - i * 75 + Math.sin(t * 0.5 + i * 2) * 12;
      ctx.globalAlpha = (0.07 + (i % 2) * 0.04) * Math.sin(prog * Math.PI);
      ctx.beginPath();
      ctx.ellipse(m.x + m.w / 2 + drift, fy, 220 + i * 40, 22 + i * 5, 0, 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Canyon Pass: sun-baked red rock under a blazing noon sky. Layered
  // parallax canyon walls, cracked-earth floor, and a swaying rope bridge
  // lashed together from planks and frayed cord. Vultures ride the
  // thermals overhead; saguaros, scrub, and boulders line the pass, and
  // heat shimmer ripples low over the baked earth.
  _canyonStage(ctx, plats, tickF, t) {
    const th = this.theme, m = this.stage.main;

    // distant canyon walls: two parallax layers, warm and hazy
    const back = [[-1600, 460, 0.09], [-1300, 480, 0.10], [-450, 600, 0.14], [500, 560, 0.13], [1250, 500, 0.10], [1600, 470, 0.09]];
    ctx.fillStyle = 'rgba(90, 44, 24, .8)';
    for (const [px, ph, sc] of back) {
      const bx = px - this.cam.x * sc;
      ctx.beginPath();
      ctx.moveTo(bx - ph * 0.55, m.y + 40);
      ctx.lineTo(bx - ph * 0.3, m.y + 40 - ph);
      ctx.lineTo(bx + ph * 0.1, m.y + 40 - ph * 0.8);
      ctx.lineTo(bx + ph * 0.5, m.y + 40);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = 'rgba(200, 120, 60, .5)';                // sunlit rim light
    for (const [px, ph, sc] of back) {
      const bx = px - this.cam.x * sc;
      ctx.fillRect(bx - ph * 0.3 - 3, m.y + 40 - ph, 6, ph * 0.35);
    }

    // vultures riding the thermals high over the pass
    ctx.strokeStyle = 'rgba(40, 18, 10, .7)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) {
      const circ = t * 0.3 + i * 2.1;
      const vx = -140 + i * 170 + Math.cos(circ) * (100 + i * 26) - this.cam.x * 0.15;
      const vy = m.y - 430 - i * 48 + Math.sin(circ) * 28;
      const flap = Math.sin(t * 2 + i * 1.7) * 4;
      ctx.beginPath();
      ctx.moveTo(vx - 11, vy + flap);
      ctx.quadraticCurveTo(vx - 4, vy - 4, vx, vy);
      ctx.quadraticCurveTo(vx + 4, vy - 4, vx + 11, vy + flap);
      ctx.stroke();
    }

    // canyon floor: cracked, sun-baked earth
    ctx.fillStyle = th.deck;
    roundRect(ctx, m.x, m.y, m.w, m.h + 30, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(60, 28, 14, .5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 11; i++) {
      const cx = m.x + 50 + ((i * 293) % (m.w - 100));
      const cy = m.y + 6 + (i % 3) * 10;
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + 24 + (i % 4) * 6, cy + 14);
      ctx.lineTo(cx + 8, cy + 22);
    }
    ctx.stroke();
    ctx.fillStyle = th.lip;
    roundRect(ctx, m.x, m.y, m.w, 12, 6); ctx.fill();
    ctx.fillStyle = th.trim;
    ctx.fillRect(m.x + 8, m.y + 1, m.w - 16, 3);

    // saguaros rooted at each end of the pass
    ctx.fillStyle = '#3f6b34';
    for (const [cx, ch] of [[m.x + 52, 58], [m.x + m.w - 64, 68]]) {
      roundRect(ctx, cx - 7, m.y - ch, 14, ch, 6); ctx.fill();
      ctx.fillRect(cx - 22, m.y - ch + 20, 16, 9);       // west arm out + up
      roundRect(ctx, cx - 23, m.y - ch + 4, 9, 25, 4); ctx.fill();
      ctx.fillRect(cx + 6, m.y - ch + 32, 17, 9);        // east arm out + up
      roundRect(ctx, cx + 14, m.y - ch + 16, 9, 25, 4); ctx.fill();
    }

    // weathered boulders and dry scrub scattered along the floor
    ctx.fillStyle = '#7a3e24';
    for (const [bx, br] of [[m.x + 165, 15], [m.x + m.w - 180, 18], [m.x + m.w * 0.36, 9]]) {
      ctx.beginPath(); ctx.arc(bx, m.y + 2, br, Math.PI, 0); ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(150, 112, 58, .8)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const gx = m.x + 90 + ((i * 431) % (m.w - 180));
      for (let b = -2; b <= 2; b++) {
        ctx.moveTo(gx, m.y + 2);
        ctx.lineTo(gx + b * 4 + Math.sin(t * 1.3 + i + b) * 1.5, m.y - 11 - Math.abs(b));
      }
    }
    ctx.stroke();

    // heat shimmer rippling low over the baked earth
    ctx.strokeStyle = 'rgba(255, 214, 150, .10)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      const wy2 = m.y - 4 - i * 14 - (t * 30 % 14);
      ctx.beginPath();
      for (let wx = m.x; wx <= m.x + m.w; wx += 30) {
        const yy = wy2 + Math.sin(wx * 0.03 + t * 2 + i) * 3;
        wx === m.x ? ctx.moveTo(wx, yy) : ctx.lineTo(wx, yy);
      }
      ctx.stroke();
    }

    // ledge/bridge platforms: sun-bleached rock, rope-bridge planks
    for (const [i, p] of plats.entries()) {
      const bridge = !!p.move;
      if (bridge) {                                     // planked rope bridge
        ctx.strokeStyle = '#5c4228';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(p.x, p.y + 10); ctx.lineTo(p.x + p.w, p.y + 10); ctx.stroke();
        ctx.fillStyle = '#8a6a42';
        for (let px2 = p.x + 6; px2 < p.x + p.w - 4; px2 += 16) {
          ctx.fillRect(px2, p.y - 2, 11, 14);
        }
        ctx.strokeStyle = 'rgba(90, 60, 30, .8)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(p.x, p.y - 4); ctx.lineTo(p.x + p.w, p.y - 4); ctx.stroke();
      } else {                                           // rocky ledge
        ctx.fillStyle = th.plat;
        roundRect(ctx, p.x, p.y, p.w, 14, 5); ctx.fill();
        ctx.fillStyle = th.platTop;
        ctx.fillRect(p.x + 6, p.y + 1, p.w - 12, 3);
        ctx.strokeStyle = 'rgba(60, 28, 14, .4)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let jx = p.x + 40; jx < p.x + p.w - 12; jx += 40) {
          ctx.moveTo(jx, p.y + 4); ctx.lineTo(jx, p.y + 12);
        }
        ctx.stroke();
      }
    }
  }

  // Midnight Market: a paved night bazaar under a crescent moon, strung
  // with warm paper lanterns between stalls and a drifting banner walk
  // trailing lit lanterns of its own. A row of shuttered stalls crowds
  // the back of the plaza — one still smoking from the dinner rush —
  // under crisscrossed pennant bunting, with goods crated at the edges.
  _marketStage(ctx, plats, tickF, t) {
    const th = this.theme, m = this.stage.main;

    // rooftop skyline silhouette behind the stalls
    ctx.fillStyle = 'rgba(22, 15, 36, .85)';
    for (let i = -5; i <= 5; i++) {
      const rx = i * 220 - this.cam.x * 0.12;
      const rh = 140 + (Math.abs(i * 37) % 60);
      ctx.fillRect(rx - 60, m.y + 30 - rh, 120, rh);
      ctx.fillStyle = 'rgba(22, 15, 36, .85)';
      ctx.beginPath();
      ctx.moveTo(rx - 66, m.y + 30 - rh);
      ctx.lineTo(rx, m.y + 30 - rh - 26);
      ctx.lineTo(rx + 66, m.y + 30 - rh);
      ctx.closePath(); ctx.fill();
    }

    // bazaar stalls crowding the back of the plaza, shuttered for the night
    for (let i = 0; i < 4; i++) {
      const sx = m.x + 110 + i * (m.w - 220) / 3;
      ctx.fillStyle = 'rgba(30, 20, 44, .9)';
      ctx.fillRect(sx - 36, m.y - 72, 72, 72);
      ctx.fillStyle = i % 2 ? 'rgba(150, 62, 74, .85)' : 'rgba(64, 74, 140, .85)';
      ctx.beginPath();                                   // sloped canvas awning
      ctx.moveTo(sx - 47, m.y - 68);
      ctx.lineTo(sx, m.y - 92);
      ctx.lineTo(sx + 47, m.y - 68);
      ctx.closePath(); ctx.fill();
      const cg = ctx.createRadialGradient(sx, m.y - 34, 2, sx, m.y - 34, 30);
      cg.addColorStop(0, 'rgba(255, 184, 74, .28)');     // counter lamp left burning
      cg.addColorStop(1, 'rgba(255, 184, 74, 0)');
      ctx.fillStyle = cg;
      ctx.fillRect(sx - 30, m.y - 64, 60, 60);
    }

    // skewer-stand smoke still curling up from the second stall
    const smx = m.x + 110 + (m.w - 220) / 3;
    ctx.fillStyle = 'rgba(180, 170, 190, .14)';
    for (let i = 0; i < 5; i++) {
      const rise = ((t * 26 + i * 34) % 170);
      ctx.beginPath();
      ctx.ellipse(smx + 20 + Math.sin(t * 0.9 + i * 1.9) * (6 + rise * 0.12),
        m.y - 92 - rise, 6 + rise * 0.09, 5 + rise * 0.06, 0, 0, 7);
      ctx.fill();
    }

    // pennant bunting strung high over the lantern line
    ctx.strokeStyle = 'rgba(120, 90, 60, .4)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(m.x - 40, m.y - 265);
    ctx.quadraticCurveTo(m.x + m.w / 2, m.y - 218, m.x + m.w + 40, m.y - 265);
    ctx.stroke();
    for (let i = 0; i <= 12; i++) {
      const k = i / 12;
      const fx = m.x - 40 + (m.w + 80) * k;
      const fy = m.y - 265 + Math.sin(k * Math.PI) * 46;
      const sway = Math.sin(t * 1.2 + i) * 3;
      ctx.fillStyle = ['rgba(217, 92, 92, .75)', 'rgba(240, 190, 90, .75)', 'rgba(110, 160, 220, .75)'][i % 3];
      ctx.beginPath();
      ctx.moveTo(fx - 7, fy);
      ctx.lineTo(fx + 7, fy);
      ctx.lineTo(fx + sway, fy + 16);
      ctx.closePath(); ctx.fill();
    }

    // strung lantern line sagging across the plaza
    ctx.strokeStyle = 'rgba(120, 90, 60, .5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(m.x - 20, m.y - 190);
    ctx.quadraticCurveTo(m.x + m.w / 2, m.y - 140, m.x + m.w + 20, m.y - 190);
    ctx.stroke();
    for (let i = 0; i <= 10; i++) {
      const k = i / 10;
      const lx = m.x - 20 + (m.w + 40) * k;
      const ly = m.y - 190 + Math.sin(k * Math.PI) * 50;
      const pulse = 0.6 + 0.4 * Math.sin(t * 1.8 + i * 0.8);
      const lg = ctx.createRadialGradient(lx, ly + 8, 1, lx, ly + 8, 16 * pulse);
      lg.addColorStop(0, `rgba(255, 184, 74, ${(0.5 * pulse).toFixed(3)})`);
      lg.addColorStop(1, 'rgba(255, 184, 74, 0)');
      ctx.fillStyle = lg;
      ctx.fillRect(lx - 16, ly - 8, 32, 32);
      ctx.fillStyle = th.trim;
      roundRect(ctx, lx - 4, ly + 4, 8, 10, 3); ctx.fill();
    }

    // bazaar plaza: worn paving stones
    ctx.fillStyle = th.deck;
    roundRect(ctx, m.x, m.y, m.w, m.h + 30, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(20, 14, 10, .4)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let row = 0; row < 2; row++) {
      const jy = m.y + 22 + row * 26;
      ctx.moveTo(m.x + 6, jy); ctx.lineTo(m.x + m.w - 6, jy);
      const off = row % 2 ? 45 : 0;
      for (let jx = m.x + 45 + off; jx < m.x + m.w - 20; jx += 90) {
        ctx.moveTo(jx, jy - (row ? 26 : 22) + 4); ctx.lineTo(jx, jy);
      }
    }
    ctx.stroke();
    ctx.fillStyle = th.lip;
    roundRect(ctx, m.x, m.y, m.w, 12, 6); ctx.fill();
    ctx.fillStyle = th.trim;
    ctx.fillRect(m.x + 8, m.y + 1, m.w - 16, 3);

    // goods stacked at the plaza edges: crates west, a laden basket east
    ctx.fillStyle = '#5c4230';
    ctx.fillRect(m.x + 34, m.y - 24, 26, 24);
    ctx.fillRect(m.x + 44, m.y - 44, 22, 20);
    ctx.strokeStyle = 'rgba(20, 14, 10, .5)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(m.x + 37, m.y - 21, 20, 18);
    ctx.strokeRect(m.x + 47, m.y - 41, 16, 14);
    ctx.fillStyle = '#6a4c34';
    ctx.beginPath();                                     // woven basket
    ctx.moveTo(m.x + m.w - 66, m.y - 22);
    ctx.lineTo(m.x + m.w - 30, m.y - 22);
    ctx.lineTo(m.x + m.w - 36, m.y);
    ctx.lineTo(m.x + m.w - 60, m.y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c9683c';                            // heaped fruit
    for (const [fx2, fy2] of [[-58, -26], [-48, -30], [-38, -26], [-53, -22], [-43, -22]]) {
      ctx.beginPath(); ctx.arc(m.x + m.w + fx2, m.y + fy2, 5, 0, 7); ctx.fill();
    }

    // stall-roof / banner-walk platforms, each with its own paper lantern
    for (const [i, p] of plats.entries()) {
      const banner = !!p.move;
      ctx.fillStyle = th.plat;
      roundRect(ctx, p.x, p.y, p.w, 14, 5); ctx.fill();
      ctx.fillStyle = th.platTop;
      ctx.fillRect(p.x + 6, p.y + 1, p.w - 12, 3);
      if (!banner) {                                     // striped stall awning
        ctx.fillStyle = th.trim;
        for (let s = 0; s < 4; s++) {
          ctx.globalAlpha = s % 2 ? 0.85 : 0.5;
          ctx.beginPath();
          ctx.moveTo(p.x + s * (p.w / 4), p.y - 12);
          ctx.lineTo(p.x + (s + 1) * (p.w / 4), p.y - 12);
          ctx.lineTo(p.x + (s + 1) * (p.w / 4), p.y);
          ctx.lineTo(p.x + s * (p.w / 4), p.y);
          ctx.closePath(); ctx.fill();
        }
        ctx.globalAlpha = 1;
      } else {                                            // trailing hung lanterns
        for (let r = 0; r < 3; r++) {
          const rx = p.x + p.w * (0.2 + r * 0.3);
          const sway = Math.sin(t * 1.4 + i + r) * 6;
          const pulse = 0.6 + 0.4 * Math.sin(t * 2 + r);
          const lg = ctx.createRadialGradient(rx + sway, p.y + 24, 1, rx + sway, p.y + 24, 14 * pulse);
          lg.addColorStop(0, `rgba(255, 184, 74, ${(0.5 * pulse).toFixed(3)})`);
          lg.addColorStop(1, 'rgba(255, 184, 74, 0)');
          ctx.fillStyle = lg;
          ctx.fillRect(rx + sway - 14, p.y + 12, 28, 28);
          ctx.fillStyle = th.trim;
          roundRect(ctx, rx + sway - 4, p.y + 20, 8, 10, 3); ctx.fill();
        }
      }
    }
  }

  // The Crucible: a slag-crusted pour deck over a churning lava moat, two
  // riveted side perches, and the vent grates — glowing hotter through the
  // telegraph, then erupting in a column of melt exactly where the sim says.
  _crucibleStage(ctx, plats, tickF, t) {
    const th = this.theme, m = this.stage.main;

    // churning lava moat under the deck: layered waves + drifting slag crust
    const ly = m.y + 170;
    const lg = ctx.createLinearGradient(0, ly - 30, 0, ly + 260);
    lg.addColorStop(0, '#ff9a3d');
    lg.addColorStop(0.35, '#e04b1c');
    lg.addColorStop(1, '#5a1408');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.moveTo(m.x - 640, ly + 260);
    ctx.lineTo(m.x - 640, ly);
    for (let wx = m.x - 640; wx <= m.x + m.w + 640; wx += 40) {
      ctx.lineTo(wx, ly + Math.sin(wx * 0.013 + t * 1.1) * 9
        + Math.sin(wx * 0.031 - t * 0.7) * 5);
    }
    ctx.lineTo(m.x + m.w + 640, ly + 260);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(30, 10, 6, .55)';        // slag crust plates adrift
    for (let i = 0; i < 7; i++) {
      const sx = m.x - 500 + i * 260 + Math.sin(t * 0.12 + i * 2.2) * 70;
      const sy = ly + 26 + Math.sin(t * 0.8 + i) * 7 + (i % 3) * 24;
      ctx.beginPath();
      ctx.ellipse(sx, sy, 64 + (i % 3) * 22, 12, Math.sin(i * 5) * 0.08, 0, 7);
      ctx.fill();
    }
    for (let i = 0; i < 4; i++) {                  // lazy lava bubbles
      const k = (t * 0.5 + i * 0.77) % 1;
      const bx = m.x - 300 + ((i * 731) % (m.w + 600));
      ctx.globalAlpha = 0.5 * (1 - k);
      ctx.strokeStyle = '#ffc46a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(bx, ly + 16 - k * 10, 4 + k * 12, 0, 7);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    const uw = ctx.createLinearGradient(0, m.y + m.h, 0, ly);   // updraft glow licking the deck
    uw.addColorStop(0, 'rgba(255, 110, 40, .16)');
    uw.addColorStop(1, 'rgba(255, 110, 40, 0)');
    ctx.fillStyle = uw;
    ctx.fillRect(m.x - 80, m.y + m.h, m.w + 160, ly - m.y - m.h);

    // pour deck: scorched plate steel on riveted box girders
    ctx.fillStyle = th.deck;
    roundRect(ctx, m.x, m.y, m.w, m.h + 30, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(12, 6, 8, .6)';        // plate seams
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let px = m.x + 75; px < m.x + m.w - 20; px += 75) {
      ctx.moveTo(px, m.y + 14); ctx.lineTo(px, m.y + m.h + 26);
    }
    ctx.moveTo(m.x + 6, m.y + 40); ctx.lineTo(m.x + m.w - 6, m.y + 40);
    ctx.stroke();
    ctx.fillStyle = '#211a1e';                     // rivet lines
    for (let px = m.x + 22; px < m.x + m.w - 12; px += 37) {
      ctx.beginPath(); ctx.arc(px, m.y + 47, 2.6, 0, 7); ctx.fill();
    }
    ctx.fillStyle = th.lip;                        // worn lip + hazard chevrons
    roundRect(ctx, m.x, m.y, m.w, 12, 6); ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.rect(m.x + 4, m.y + 1, m.w - 8, 5); ctx.clip();
    for (let cx = m.x - 20; cx < m.x + m.w + 20; cx += 26) {
      ctx.fillStyle = ((cx - m.x) / 26 | 0) % 2 ? '#e8b23a' : '#242024';
      ctx.beginPath();
      ctx.moveTo(cx, m.y + 6); ctx.lineTo(cx + 13, m.y); ctx.lineTo(cx + 26, m.y + 6);
      ctx.lineTo(cx + 26, m.y + 1); ctx.lineTo(cx + 13, m.y + 6); ctx.lineTo(cx, m.y + 1);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();

    this._drawVents(ctx, tickF, t);

    // side perches: riveted plates on angled gusset struts off the void
    for (const p of plats) {
      const inner = p.x > m.x + m.w / 2 ? p.x : p.x + p.w;   // strut anchors toward the deck
      ctx.strokeStyle = '#241c20';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(inner, p.y + 10);
      ctx.lineTo(inner + (p.x > 0 ? -46 : 46), p.y + 78);
      ctx.stroke();
      ctx.fillStyle = th.plat;
      roundRect(ctx, p.x, p.y, p.w, 14, 4); ctx.fill();
      ctx.fillStyle = th.platTop;
      ctx.fillRect(p.x + 6, p.y + 1, p.w - 12, 3);
      ctx.fillStyle = '#211a1e';                   // perch rivets
      for (let rx = p.x + 12; rx < p.x + p.w - 8; rx += 24) {
        ctx.beginPath(); ctx.arc(rx, p.y + 9, 2.2, 0, 7); ctx.fill();
      }
      const eg = ctx.createLinearGradient(0, p.y + 14, 0, p.y + 44);   // moat-glow underside
      eg.addColorStop(0, 'rgba(255, 110, 40, .28)');
      eg.addColorStop(1, 'rgba(255, 110, 40, 0)');
      ctx.fillStyle = eg;
      ctx.fillRect(p.x + 2, p.y + 14, p.w - 4, 30);
    }
  }

  _drawVents(ctx, tickF, t) {
    // vent grates & geysers, straight from the sim's shared clock
    for (const h of hazardsAt(this.mapId, tickF)) {
      const cx = h.x + h.w / 2;
      if (h.state === 'erupt') {
        // column of melt: core, sheath, crown splash — k eases it in/out
        const grow = Math.min(1, h.k * 6) * (1 - Math.max(0, h.k - 0.82) / 0.18);
        const hh = h.h * grow;
        if (hh > 2) {
          const jw = h.w * (0.62 + Math.sin(t * 21) * 0.05);
          const cg = ctx.createLinearGradient(0, h.y - hh, 0, h.y);
          cg.addColorStop(0, 'rgba(255, 210, 62, .1)');
          cg.addColorStop(0.4, '#ffd23e');
          cg.addColorStop(1, '#ff6a2a');
          ctx.fillStyle = cg;
          ctx.beginPath();                         // sheath, waisted by sine wobble
          ctx.moveTo(cx - jw / 2, h.y);
          ctx.quadraticCurveTo(cx - jw * 0.34 + Math.sin(t * 17) * 4, h.y - hh * 0.55,
            cx - jw * 0.16, h.y - hh);
          ctx.lineTo(cx + jw * 0.16, h.y - hh);
          ctx.quadraticCurveTo(cx + jw * 0.34 - Math.sin(t * 15) * 4, h.y - hh * 0.5,
            cx + jw / 2, h.y);
          ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#fff3c8';               // white-hot core
          ctx.fillRect(cx - jw * 0.1, h.y - hh * 0.96, jw * 0.2, hh * 0.96);
          for (let d = 0; d < 5; d++) {            // crown droplets
            const dk = (t * 2.2 + d * 0.37) % 1;
            ctx.globalAlpha = 0.9 * (1 - dk);
            ctx.fillStyle = d % 2 ? '#ffd23e' : '#ff8a2e';
            ctx.beginPath();
            ctx.arc(cx + Math.sin(d * 2.4) * jw * (0.3 + dk * 0.5),
              h.y - hh - 6 - dk * 40 + dk * dk * 70, 3.4 - dk * 1.6, 0, 7);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
          const wg = ctx.createRadialGradient(cx, h.y, 4, cx, h.y, h.w * 1.4);
          wg.addColorStop(0, 'rgba(255, 170, 70, .5)');
          wg.addColorStop(1, 'rgba(255, 170, 70, 0)');
          ctx.fillStyle = wg;                      // eruption floods the deck with light
          ctx.fillRect(cx - h.w * 1.4, h.y - h.w * 1.4, h.w * 2.8, h.w * 1.4);
        }
      } else if (h.state === 'warn') {
        // telegraph: grate glows hotter, spits warning sparks, rising steam
        const heat = h.k * h.k;
        const wg = ctx.createRadialGradient(cx, h.y, 2, cx, h.y, h.w * (0.7 + heat * 0.5));
        wg.addColorStop(0, `rgba(255, 130, 46, ${(0.2 + heat * 0.6).toFixed(3)})`);
        wg.addColorStop(1, 'rgba(255, 130, 46, 0)');
        ctx.fillStyle = wg;
        ctx.fillRect(cx - h.w, h.y - h.w, h.w * 2, h.w);
        for (let sp = 0; sp < 3; sp++) {           // spark spits, quickening
          const sk = (t * (2 + heat * 3) + sp / 3) % 1;
          ctx.globalAlpha = (1 - sk) * heat;
          ctx.fillStyle = '#ffd23e';
          ctx.fillRect(cx + Math.sin(sp * 4.2 + t * 3) * h.w * 0.3 - 1.5,
            h.y - 4 - sk * 46, 3, 3);
        }
        ctx.globalAlpha = 1;
      }
      // the grate itself, always visible: recessed slot + crossbars
      const glow = h.state === 'warn' ? h.k * h.k
        : h.state === 'erupt' ? 1 : Math.max(0, 0.25 - h.k * 0.25);
      ctx.fillStyle = '#171114';
      roundRect(ctx, h.x, h.y - 5, h.w, 9, 3); ctx.fill();
      for (let gx = 0; gx < 5; gx++) {
        ctx.fillStyle = glow > 0.03
          ? `rgba(255, ${Math.round(120 + glow * 90)}, 46, ${(0.35 + glow * 0.65).toFixed(3)})`
          : '#2c2226';
        ctx.fillRect(h.x + 5 + gx * (h.w - 10) / 5 + 2, h.y - 3.5, (h.w - 10) / 5 - 4, 6);
      }
    }
  }

  // Overgrown Eden: a mossy root-shelf floor knotted with giant roots, a
  // fallen-log bridge, glowing toadstools, and two giant flower heads
  // bobbing off the lips as living platforms.
  _gardenStage(ctx, plats, t) {
    const th = this.theme, m = this.stage.main;

    // giant taproots anchoring the shelf into the dark below
    ctx.strokeStyle = '#243c22';
    ctx.lineCap = 'round';
    for (const [fx, w, lean] of [[0.14, 34, -40], [0.4, 26, 20], [0.68, 30, -15], [0.9, 24, 45]]) {
      const rx = m.x + m.w * fx;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(rx, m.y + 20);
      ctx.quadraticCurveTo(rx + lean * 0.4, m.y + 210, rx + lean, m.y + 430);
      ctx.stroke();
    }

    // mossy shelf
    ctx.fillStyle = th.deck;
    roundRect(ctx, m.x, m.y, m.w, m.h + 30, 14); ctx.fill();
    ctx.fillStyle = th.lip;                        // moss cap
    roundRect(ctx, m.x, m.y, m.w, 13, 7); ctx.fill();
    ctx.fillStyle = '#5fae4e';                     // bright moss fringe
    for (let i = 0; i < Math.floor(m.w / 38); i++) {
      const gx = m.x + 8 + i * 38 + ((i * 37) % 11);
      ctx.beginPath();
      ctx.arc(gx, m.y + 2, 4 + ((i * 13) % 3), Math.PI, 0);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(20, 34, 18, .5)';      // root veins across the face
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(m.x + m.w * 0.22, m.y + 16);
    ctx.quadraticCurveTo(m.x + m.w * 0.3, m.y + 38, m.x + m.w * 0.26, m.y + 66);
    ctx.moveTo(m.x + m.w * 0.58, m.y + 14);
    ctx.quadraticCurveTo(m.x + m.w * 0.52, m.y + 40, m.x + m.w * 0.6, m.y + 72);
    ctx.stroke();
    // glowing toadstool cluster by the west lip
    for (const [dx, s, ph] of [[52, 1, 0], [72, 0.7, 2], [38, 0.55, 4]]) {
      const tx = m.x + dx, glow = 0.5 + 0.35 * Math.sin(t * 1.6 + ph);
      const g = ctx.createRadialGradient(tx, m.y - 8 * s, 1, tx, m.y - 8 * s, 26 * s);
      g.addColorStop(0, `rgba(120, 240, 200, ${(0.35 * glow).toFixed(3)})`);
      g.addColorStop(1, 'rgba(120, 240, 200, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(tx - 26 * s, m.y - 8 * s - 26 * s, 52 * s, 52 * s);
      ctx.fillStyle = '#d8e8dc';                   // stalk
      ctx.fillRect(tx - 2.5 * s, m.y - 10 * s, 5 * s, 10 * s);
      ctx.fillStyle = '#63d8b0';                   // cap
      ctx.beginPath(); ctx.arc(tx, m.y - 10 * s, 8 * s, Math.PI, 0); ctx.fill();
    }

    for (const [i, p] of plats.entries()) {
      const spec = this.stage.plats[i];
      if (spec.move?.dy) {
        // giant flower platform: stem rooted far below, petals cupping the pad
        const cx = p.x + p.w / 2;
        const sway = Math.sin(t * 0.7 + i * 3) * 8;
        ctx.strokeStyle = '#3a5c34';               // stem down into the void
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.moveTo(cx, p.y + 12);
        ctx.quadraticCurveTo(cx + sway, p.y + 220, cx + sway * 2, p.y + 480);
        ctx.stroke();
        ctx.lineWidth = 4;                         // leaf pair on the stem
        ctx.beginPath();
        ctx.moveTo(cx + sway * 0.5, p.y + 90);
        ctx.quadraticCurveTo(cx + sway * 0.5 + 30, p.y + 74, cx + sway * 0.5 + 46, p.y + 86);
        ctx.moveTo(cx + sway * 0.7, p.y + 150);
        ctx.quadraticCurveTo(cx + sway * 0.7 - 30, p.y + 134, cx + sway * 0.7 - 44, p.y + 148);
        ctx.stroke();
        const bloom = ['#ff9ecf', '#b388ff'][i % 2];   // petal skirt under the pad
        ctx.fillStyle = bloom;
        for (let pe = 0; pe < 6; pe++) {
          const a = Math.PI * (0.12 + 0.152 * pe) + Math.sin(t * 0.9 + pe) * 0.03;
          ctx.beginPath();
          ctx.ellipse(cx + Math.cos(a) * p.w * 0.34, p.y + 13 + Math.sin(a) * 13,
            p.w * 0.2, 9, a * 0.5, 0, 7);
          ctx.fill();
        }
        ctx.fillStyle = '#ffd76a';                 // pollen disc = the pad
        roundRect(ctx, p.x, p.y, p.w, 12, 6); ctx.fill();
        ctx.fillStyle = '#ffe9a8';
        ctx.fillRect(p.x + 5, p.y + 1, p.w - 10, 3);
        ctx.globalAlpha = 0.5;                     // pollen freckles
        ctx.fillStyle = '#c98f2e';
        for (let d = 0; d < 5; d++) {
          ctx.beginPath();
          ctx.arc(p.x + 12 + d * (p.w - 24) / 4, p.y + 7, 1.6, 0, 7);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      } else {
        // fallen log bridge: bark shell, growth-ring ends, moss topside
        ctx.fillStyle = th.plat;
        roundRect(ctx, p.x, p.y, p.w, 16, 8); ctx.fill();
        ctx.strokeStyle = 'rgba(30, 20, 12, .45)'; // bark grain
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (const gy of [5, 9, 13]) {
          ctx.moveTo(p.x + 10, p.y + gy);
          ctx.quadraticCurveTo(p.x + p.w / 2, p.y + gy + 2, p.x + p.w - 10, p.y + gy);
        }
        ctx.stroke();
        for (const ex of [p.x + 4, p.x + p.w - 4]) {   // growth-ring end caps
          ctx.fillStyle = '#8a6f4d';
          ctx.beginPath(); ctx.ellipse(ex, p.y + 8, 5, 8, 0, 0, 7); ctx.fill();
          ctx.strokeStyle = 'rgba(60, 44, 26, .6)';
          ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.ellipse(ex, p.y + 8, 2.5, 4.5, 0, 0, 7); ctx.stroke();
        }
        ctx.fillStyle = '#5fae4e';                 // moss topside
        for (let gx = p.x + 12; gx < p.x + p.w - 12; gx += 26) {
          ctx.beginPath(); ctx.arc(gx, p.y + 1, 4, Math.PI, 0); ctx.fill();
        }
      }
    }
  }

  // Ambient weather, per theme: embers & ash rising off the burning ruins,
  // or neon-lit rain sheeting down over the heights.
  _ambient(ctx, dt, t) {
    if (this.theme.ambient === 'ashspark') {
      // sparks climbing off the moat on the updraft; soot flakes sifting down
      while (this.ambient.length < 40) {
        const soot = Math.random() < 0.3;
        this.ambient.push({
          soot,
          x: this.cam.x + (Math.random() - 0.5) * 2200,
          y: soot ? this.cam.y - 650 - Math.random() * 300 : this.cam.y + 380 + Math.random() * 300,
          vy: soot ? 30 + Math.random() * 26 : -(60 + Math.random() * 90),
          sway: 12 + Math.random() * 26, ph: Math.random() * 7,
          life: 4 + Math.random() * 4, t: 0, r: soot ? 1.8 : 2.4,
        });
      }
      for (const e of this.ambient) {
        e.t += dt;
        e.y += e.vy * dt;
        if (!e.soot) e.vy *= 1 - dt * 0.25;        // sparks ease off as they climb
        const k = e.t / e.life;
        if (k >= 1) continue;
        const x = e.x + Math.sin(t * 1.1 + e.ph) * e.sway;
        const glow = e.soot ? 0.3 : 0.5 + 0.5 * Math.sin(t * 8 + e.ph);
        ctx.globalAlpha = (1 - k) * (e.soot ? 0.45 : 0.9) * Math.max(0.2, glow);
        ctx.fillStyle = e.soot ? '#6d6068' : (glow > 0.75 ? '#ffd23e' : '#ff8a2e');
        ctx.fillRect(x, e.y, e.r + (e.soot ? 0 : glow), e.r + (e.soot ? 0 : glow));
      }
      ctx.globalAlpha = 1;
      this.ambient = this.ambient.filter(e => e.t < e.life);
      return;
    }
    if (this.theme.ambient === 'ionspark') {
      // charged motes shed by the caged star, flickering teal as they rise
      while (this.ambient.length < 34) {
        this.ambient.push({
          x: this.cam.x + (Math.random() - 0.5) * 2200,
          y: this.cam.y + 380 + Math.random() * 300,
          vy: -(40 + Math.random() * 70),
          sway: 10 + Math.random() * 22, ph: Math.random() * 7,
          life: 4 + Math.random() * 4, t: 0, r: 2.2,
        });
      }
      for (const e of this.ambient) {
        e.t += dt;
        e.y += e.vy * dt;
        e.vy *= 1 - dt * 0.2;                      // motes ease off as they climb
        const k = e.t / e.life;
        if (k >= 1) continue;
        const x = e.x + Math.sin(t * 1.3 + e.ph) * e.sway;
        const glow = 0.5 + 0.5 * Math.sin(t * 7 + e.ph);
        ctx.globalAlpha = (1 - k) * 0.85 * Math.max(0.25, glow);
        ctx.fillStyle = glow > 0.7 ? '#bfffe8' : '#5ef2c0';
        ctx.fillRect(x, e.y, e.r + glow, e.r + glow);
      }
      ctx.globalAlpha = 1;
      this.ambient = this.ambient.filter(e => e.t < e.life);
      return;
    }
    if (this.theme.ambient === 'cloudwisp') {
      // thin wisps of cloud streaming past the bastion at fight height
      while (this.ambient.length < 10) {
        this.ambient.push({
          x: this.cam.x + (Math.random() < 0.5 ? -1 : 1) * (700 + Math.random() * 500),
          y: this.cam.y + (Math.random() - 0.55) * 700,
          vx: 26 + Math.random() * 40,
          w: 70 + Math.random() * 130, h: 7 + Math.random() * 9,
          a: 0.05 + Math.random() * 0.08,
          life: 16 + Math.random() * 10, t: 0,
        });
      }
      for (const c of this.ambient) {
        c.t += dt;
        c.x += c.vx * dt;
        const k = c.t / c.life;
        if (k >= 1) continue;
        ctx.globalAlpha = Math.sin(k * Math.PI) * c.a * 3;
        ctx.fillStyle = '#d8dcf2';
        ctx.beginPath();
        ctx.ellipse(c.x, c.y, c.w, c.h, 0, 0, 7);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(c.x - c.w * 0.4, c.y + c.h * 0.6, c.w * 0.5, c.h * 0.6, 0, 0, 7);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      this.ambient = this.ambient.filter(c => c.t < c.life);
      return;
    }
    if (this.theme.ambient === 'fireflies') {
      // fireflies wandering the gloom, pulsing green-gold as they drift
      while (this.ambient.length < 26) {
        this.ambient.push({
          x: this.cam.x + (Math.random() - 0.5) * 2200,
          y: this.cam.y + (Math.random() - 0.4) * 800,
          wx: Math.random() * 7, wy: Math.random() * 7,
          sx: 30 + Math.random() * 50, sy: 20 + Math.random() * 34,
          ph: Math.random() * 7, blink: 0.5 + Math.random() * 1.4,
          life: 7 + Math.random() * 6, t: 0,
        });
      }
      for (const f of this.ambient) {
        f.t += dt;
        const k = f.t / f.life;
        if (k >= 1) continue;
        const x = f.x + Math.sin(t * 0.55 + f.wx) * f.sx;
        const y = f.y + Math.sin(t * 0.4 + f.wy) * f.sy;
        const pulse = Math.max(0, Math.sin(t * f.blink + f.ph));
        const a = Math.sin(k * Math.PI) * (0.15 + 0.75 * pulse * pulse);
        const g = ctx.createRadialGradient(x, y, 0, x, y, 9);
        g.addColorStop(0, `rgba(190, 255, 130, ${(a).toFixed(3)})`);
        g.addColorStop(1, 'rgba(190, 255, 130, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - 9, y - 9, 18, 18);
        ctx.globalAlpha = Math.min(1, a * 1.6);
        ctx.fillStyle = '#eaffbe';
        ctx.fillRect(x - 1.2, y - 1.2, 2.4, 2.4);
      }
      ctx.globalAlpha = 1;
      this.ambient = this.ambient.filter(f => f.t < f.life);
      return;
    }
    if (this.theme.ambient === 'lanternmotes') {
      // warm motes rising off the lantern glow, wandering moth-like
      while (this.ambient.length < 30) {
        this.ambient.push({
          x: this.cam.x + (Math.random() - 0.5) * 2200,
          y: this.cam.y + (Math.random() - 0.2) * 700,
          vy: -(10 + Math.random() * 18),
          sx: 20 + Math.random() * 40, ph: Math.random() * 7,
          blink: 0.8 + Math.random() * 1.6,
          life: 6 + Math.random() * 5, t: 0,
        });
      }
      for (const f of this.ambient) {
        f.t += dt;
        f.y += f.vy * dt;
        const k = f.t / f.life;
        if (k >= 1) continue;
        const x = f.x + Math.sin(t * 0.7 + f.ph) * f.sx;
        const pulse = 0.5 + 0.5 * Math.sin(t * f.blink + f.ph);
        const a = Math.sin(k * Math.PI) * (0.12 + 0.5 * pulse);
        const g = ctx.createRadialGradient(x, f.y, 0, x, f.y, 7);
        g.addColorStop(0, `rgba(255, 200, 110, ${a.toFixed(3)})`);
        g.addColorStop(1, 'rgba(255, 200, 110, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - 7, f.y - 7, 14, 14);
        ctx.globalAlpha = Math.min(1, a * 1.5);
        ctx.fillStyle = '#ffe2ae';
        ctx.fillRect(x - 1, f.y - 1, 2, 2);
      }
      ctx.globalAlpha = 1;
      this.ambient = this.ambient.filter(f => f.t < f.life);
      return;
    }
    if (this.theme.ambient === 'dust') {
      // tumbleweeds bounding across the mesa, dropping off the west lip,
      // plus sun-lit grit streaming on the wind
      const m = this.stage.main;
      while (this.ambient.length < 26) {
        const weed = this.ambient.filter(a => a.weed).length < 2 && Math.random() < 0.15;
        this.ambient.push(weed
          ? {
            weed: true, x: m.x + m.w + 60 + Math.random() * 500, y: m.y - 14,
            vx: -(150 + Math.random() * 90), vy: 0, r: 11 + Math.random() * 7,
            rot: Math.random() * 7, life: 14, t: 0,
          }
          : {
            x: this.cam.x + (Math.random() - 0.5) * 2600,
            y: this.cam.y + (Math.random() - 0.7) * 900,
            vx: -(60 + Math.random() * 70), vy: 0,
            sway: 6 + Math.random() * 12, ph: Math.random() * 7,
            life: 4 + Math.random() * 4, t: 0, r: 1.3 + Math.random() * 1.2,
          });
      }
      for (const a of this.ambient) {
        a.t += dt;
        const k = a.t / a.life;
        if (k >= 1) continue;
        if (a.weed) {
          a.x += a.vx * dt;
          const onMesa = a.x > m.x && a.x < m.x + m.w;
          if (onMesa && a.y >= m.y - a.r - 3 && a.vy >= 0) {
            a.vy = -(120 + Math.random() * 130);   // bounce off the hardpan
          } else {
            a.vy += 900 * dt;                      // off the lip: tumble away
          }
          a.y = Math.min(a.y + a.vy * dt, onMesa ? m.y - a.r : 1e9);
          a.rot -= dt * 6;
          if (a.y > m.y + 900) { a.t = a.life; continue; }
          ctx.save();
          ctx.translate(a.x, a.y);
          ctx.rotate(a.rot);
          ctx.strokeStyle = 'rgba(150, 112, 58, .8)';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(0, 0, a.r, 0, 7);
          for (let i = 0; i < 4; i++) {
            const ang = i * Math.PI / 4;
            ctx.moveTo(Math.cos(ang) * a.r, Math.sin(ang) * a.r);
            ctx.lineTo(-Math.cos(ang) * a.r, -Math.sin(ang) * a.r);
          }
          ctx.stroke();
          ctx.restore();
        } else {
          a.x += a.vx * dt;
          const y = a.y + Math.sin(t * 1.4 + a.ph) * a.sway;
          ctx.globalAlpha = 0.28 * Math.sin(k * Math.PI);
          ctx.fillStyle = '#f4dfb0';
          ctx.fillRect(a.x, y, a.r * 2.2, a.r);
        }
      }
      ctx.globalAlpha = 1;
      this.ambient = this.ambient.filter(a => a.t < a.life);
      return;
    }
    if (this.theme.ambient === 'rain') {
      while (this.ambient.length < 64) {
        this.ambient.push({
          x: this.cam.x + (Math.random() - 0.5) * 2600,
          y: this.cam.y - 750 - Math.random() * 500,
          vx: -140, vy: 1150 + Math.random() * 350,
          life: 1.4, t: Math.random() * 0.4,
        });
      }
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = '#9fd8ff';
      for (const d of this.ambient) {
        d.t += dt;
        d.x += d.vx * dt; d.y += d.vy * dt;
        const k = d.t / d.life;
        if (k >= 1) continue;
        ctx.globalAlpha = 0.08 + 0.16 * Math.sin(k * Math.PI);
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - d.vx * 0.016, d.y - d.vy * 0.016);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      this.ambient = this.ambient.filter(d => d.t < d.life);
      return;
    }
    // embers rising off the burning city & ash sifting down
    while (this.ambient.length < 44) {
      const ash = Math.random() < 0.35;
      this.ambient.push({
        ash,
        x: this.cam.x + (Math.random() - 0.5) * 2400,
        y: ash ? this.cam.y - 700 - Math.random() * 300 : this.cam.y + 420 + Math.random() * 320,
        vy: ash ? 26 + Math.random() * 30 : -(34 + Math.random() * 46),
        sway: 14 + Math.random() * 30, ph: Math.random() * 7,
        life: 5 + Math.random() * 5, t: 0, r: ash ? 1.6 : 2.2,
      });
    }
    for (const e of this.ambient) {
      e.t += dt;
      e.y += e.vy * dt;
      const k = e.t / e.life;
      if (k >= 1) continue;
      const x = e.x + Math.sin(t * 0.8 + e.ph) * e.sway;
      const glow = e.ash ? 0.35 : 0.5 + 0.5 * Math.sin(t * 6 + e.ph);
      ctx.globalAlpha = (1 - k) * (e.ash ? 0.5 : 0.85) * Math.max(0.15, glow);
      ctx.fillStyle = e.ash ? '#8d97b8' : '#ff9a4d';
      ctx.fillRect(x, e.y, e.r + (e.ash ? 0 : glow), e.r + (e.ash ? 0 : glow));
    }
    ctx.globalAlpha = 1;
    this.ambient = this.ambient.filter(e => e.t < e.life);
  }

  static drawFlightWings(ctx, f, t) {
    const beat = f.vy > 0 ? 0 : Math.sin(t * 12);
    const flash = f.flightTicks <= 120 && Math.floor(f.flightTicks / 15) % 2 === 0;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side * 6, -7);
      ctx.scale(side, 1);
      ctx.rotate(-0.13 + beat * 0.46);
      const plume = ctx.createLinearGradient(0, 10, 55, -25);
      plume.addColorStop(0, '#53439d');
      plume.addColorStop(0.55, flash ? '#ffd865' : '#38cce8');
      plume.addColorStop(1, flash ? '#ffffff' : '#dcffff');
      ctx.fillStyle = plume;
      ctx.strokeStyle = '#20253e';
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      for (let i = 4; i >= 0; i--) {
        const tip = 61 - i * 7;
        const y = -30 + i * 9;
        ctx.beginPath();
        ctx.moveTo(0, 7);
        ctx.quadraticCurveTo(15, -13, tip, y);
        ctx.quadraticCurveTo(tip - 12, y + 17, 9, 14);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(1, 5);
      ctx.quadraticCurveTo(16, -14, 41, -19);
      ctx.strokeStyle = flash ? '#fff' : '#a6ffff';
      ctx.stroke();
      ctx.restore();
    }
  }

  static drawFighter(ctx, f, isMe, t, sq = null, flash = 0) {
    ctx.save();
    ctx.translate(f.x, f.y);

    // parked (player stepped out): steady ghosting + drifting z's instead
    // of the invuln flicker — reads as "asleep, untouchable"
    if (f.parked) {
      ctx.fillStyle = '#eaf0ff';
      ctx.textAlign = 'center';
      for (let i = 0; i < 3; i++) {
        const ph = (t * 0.5 + i / 3) % 1;
        ctx.globalAlpha = 0.8 * (1 - ph);
        ctx.font = `bold ${11 + i * 3 + ph * 8}px system-ui, sans-serif`;
        ctx.fillText('z', 20 + i * 10 + ph * 10, -F_H / 2 - 10 - i * 10 - ph * 16);
      }
      ctx.globalAlpha = 0.7;
    } else if (f.invuln && Math.sin(t * 30) > 0) ctx.globalAlpha = 0.45;

    const team = TEAMS[f.team];
    if (team) {
      ctx.font = 'bold 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#171724';
      ctx.fillStyle = team.color;
      const label = team.name.toUpperCase();
      const y = -F_H / 2 - (isMe ? 43 : 24);
      ctx.strokeText(label, 0, y);
      ctx.fillText(label, 0, y);
    }
    // "you" marker
    if (isMe) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(0, -F_H / 2 - 26);
      ctx.lineTo(-7, -F_H / 2 - 38);
      ctx.lineTo(7, -F_H / 2 - 38);
      ctx.closePath(); ctx.fill();
    }

    if (f.flightTicks > 0) Renderer.drawFlightWings(ctx, f, t);

    // getup roll: tumble the whole body inward
    if (f.state === 'roll') ctx.rotate(t * 16 * f.facing);
    // guard crush: dazed wobble until the stun wears off
    if (f.state === 'crush') ctx.rotate(Math.sin(t * 22) * 0.12);
    // neutral-air spin: whirl continuously through the whole move — purely
    // a canvas rotation, so the sim hurtbox underneath is untouched, same
    // as every other rotate effect here
    const spinning = f.atk === 'nspin' && f.state === 'attack';
    if (spinning) ctx.rotate(t * 20 * (f.facing || 1));

    // squash & stretch by vertical speed, plus a touchdown squash pulse:
    // deepest at impact, easing back up while the feet stay planted.
    // The spin also tucks into a tight crouch for its whole duration.
    const squish = sq ? 1 - sq.a * (sq.t / LAND_SQUASH_T) : 1;
    const stretch = clamp(1 + Math.abs(f.vy) / 3500, 1, 1.25) * squish * (spinning ? 0.7 : 1);
    if (squish < 1) ctx.translate(0, (1 - squish) * F_H / 2);
    ctx.scale(1 / Math.sqrt(stretch), stretch);

    const hurt = f.state === 'hitstun' || f.state === 'crush';
    const attacking = f.state === 'attack' || f.atk;

    // ducking: tuck into a short, wide squat planted on the same ground
    // line (mirrors the DUCK_H hurtbox in game.js — what you see is what
    // can be hit)
    const duck = f.state === 'duck';
    const bw = duck ? F_W + 10 : F_W, bh = duck ? 24 : F_H;
    const bTop = F_H / 2 - bh;

    // worn blade: a hilt over the back shoulder marks sword users at rest;
    // it disappears while the blade itself is out (charging or slashing)
    if (f.weapon === 'sword' && f.atk !== 'slash') {
      ctx.save();
      ctx.scale(f.facing || 1, 1);
      ctx.translate(-bw / 2 + 9, bTop + 6);
      ctx.rotate(-0.55);
      ctx.fillStyle = '#cfd8ea';                       // blade stub
      ctx.fillRect(-2, -14, 4, 16);
      ctx.fillStyle = '#ffd23e';                       // crossguard
      ctx.fillRect(-6.5, -16, 13, 3.5);
      ctx.fillStyle = '#8a6a48';                       // grip
      ctx.fillRect(-1.8, -26, 3.6, 10);
      ctx.fillStyle = '#ffd23e';                       // pommel
      ctx.beginPath(); ctx.arc(0, -27.5, 2.8, 0, 7); ctx.fill();
      ctx.restore();
    }

    // worn rang: a cross of blue blades on the back at rest; it disappears
    // while the throw pose is out (the projectile takes over). Deep blue
    // with a dark rim, matching the in-flight blade's sky-proof look.
    if (f.weapon === 'boomerang' && f.atk !== 'rang') {
      ctx.save();
      ctx.scale(f.facing || 1, 1);
      ctx.translate(-bw / 2 + 7, bTop + 12);
      ctx.rotate(-0.5);
      ctx.fillStyle = '#35a4e8';
      roundRect(ctx, -10, -3.5, 20, 7, 3.5); ctx.fill();
      roundRect(ctx, -3.5, -10, 7, 20, 3.5); ctx.fill();
      ctx.strokeStyle = 'rgba(8, 18, 40, .7)';
      ctx.lineWidth = 1.8;
      roundRect(ctx, -10, -3.5, 20, 7, 3.5); ctx.stroke();
      roundRect(ctx, -3.5, -10, 7, 20, 3.5); ctx.stroke();
      ctx.fillStyle = '#eaf7ff';
      ctx.beginPath(); ctx.arc(0, 0, 3, 0, 7); ctx.fill();
      ctx.restore();
    }

    // worn shield: a buckler slung on the back arm at rest
    if (f.weapon === 'shield' && f.atk !== 'bash') {
      ctx.save();
      ctx.scale(f.facing || 1, 1);
      ctx.translate(-bw / 2 + 3, bTop + bh / 2);
      ctx.fillStyle = '#9aa3c7';
      ctx.beginPath(); ctx.ellipse(0, 0, 6.5, 16, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,.35)';
      ctx.lineWidth = 2.5; ctx.stroke();
      ctx.fillStyle = '#eaf7ff';
      ctx.beginPath(); ctx.ellipse(0, 0, 2.6, 6, 0, 0, 7); ctx.fill();
      ctx.restore();
    }

    // worn spear: a shaft angled across the back shoulder at rest; it
    // disappears while the thrust itself is out
    if (f.weapon === 'spear' && f.atk !== 'thrust') {
      ctx.save();
      ctx.scale(f.facing || 1, 1);
      ctx.translate(-bw / 2 + 8, bTop + 4);
      ctx.rotate(-0.62);
      ctx.strokeStyle = '#8a6a48';                     // wood shaft
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(0, 30); ctx.stroke();
      ctx.fillStyle = '#cfd8ea';                       // leaf-shaped head
      ctx.beginPath();
      ctx.moveTo(0, -18); ctx.lineTo(-3.4, -9); ctx.lineTo(3.4, -9);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }

    // The hammer is carried overhead for the entire patient charge, then
    // rotates violently down through the release pose.
    if (f.weapon === 'hammer' && f.state !== 'charge') {
      const live = f.atk === 'hslam' || f.atk === 'hthrust';
      ctx.save();
      ctx.scale(f.facing || 1, 1);
      ctx.translate(live ? 4 : -bw / 2 + 5, live ? -F_H / 2 - 9 : bTop + 9);
      let angle = -0.55;
      const charge = clamp(f.hb?.chg || 0, 0, 1);
      if (f.state === 'charge') {
        const wind = charge * charge;
        angle = f.atk === 'hthrust' ? 1.25 + 1.25 * wind : -.85 - .78 * wind;
        // A full hammer visibly strains in the wielder's hands rather than
        // freezing in a single overhead pose.
        ctx.translate(Math.sin(t * 34) * charge * 1.8, Math.cos(t * 29) * charge * 1.2);
      } else if (f.state === 'attack') {
        const duration = f.atk === 'hthrust' ? .33 : .20;
        const swing = clamp((f.stateT || 0) / duration, 0, 1);
        const eased = 1 - Math.pow(1 - swing, 3);
        const start = f.atk === 'hthrust' ? 2.5 : -1.63;
        const end = f.atk === 'hthrust' ? -2.45 : 1.12;
        angle = start + (end - start) * eased;
        // Broad fading arc gives the heavy head readable speed and impact.
        ctx.strokeStyle = `rgba(255,211,106,${(.34 * (1 - swing)).toFixed(2)})`;
        ctx.lineWidth = 15; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(0, 0, 43, start - Math.PI / 2, angle - Math.PI / 2, f.atk === 'hthrust'); ctx.stroke();
      }
      ctx.rotate(angle);
      ctx.strokeStyle = '#7b5735'; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 18); ctx.lineTo(0, -25); ctx.stroke();
      ctx.fillStyle = '#68758b';
      roundRect(ctx, -18, -34, 36, 18, 4); ctx.fill();
      ctx.strokeStyle = '#20283a'; ctx.lineWidth = 3;
      roundRect(ctx, -18, -34, 36, 18, 4); ctx.stroke();
      // Two hands sliding apart along the haft make the blow feel driven by
      // the fighter instead of a prop rotating around an invisible pivot.
      ctx.fillStyle = f.color;
      for (const hy of [4, 15]) { ctx.beginPath(); ctx.arc(0, hy, 5.5, 0, 7); ctx.fill(); }
      ctx.restore();
      }

    // body
    ctx.fillStyle = f.color;
    roundRect(ctx, -bw / 2, bTop, bw, bh, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.35)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // hit flash: body whites out for a blink when damage lands
    if (flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${Math.min(1, flash / 0.16) * 0.85})`;
      roundRect(ctx, -bw / 2, bTop, bw, bh, 14);
      ctx.fill();
    }

    // belly shade
    ctx.fillStyle = 'rgba(255,255,255,.14)';
    roundRect(ctx, -bw / 2 + 5, bTop + 5, bw - 10, bh / 2, 10);
    ctx.fill();

    // face
    const ex = f.facing * 8;
    const ey = duck ? bTop + 11 : -F_H / 6;
    ctx.fillStyle = '#10122a';
    if (hurt) {
      ctx.lineWidth = 3; ctx.strokeStyle = '#10122a';
      cross(ctx, ex - 6, ey, 4); cross(ctx, ex + 6, ey, 4);
    } else {
      ctx.beginPath(); ctx.arc(ex - 6, ey, 3.4, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(ex + 6, ey, 3.4, 0, 7); ctx.fill();
      if (attacking) { // gritted mouth
        ctx.fillRect(ex - 6, ey + 10, 12, 3);
      }
    }

    // The glove, rising knee and sweeping boot trace the fighter's aim.
    if (attacking && COMBO_TINTS[f.atk]) {
      const reach = lightExtension(f.atk, f.stateT || 0);
      const knee = f.atk === 'knee', kick = f.atk === 'roundh';
      const length = knee ? 26 : kick ? 44 : f.atk === 'cross' ? 38 : 30;
      const aim = f.aim;
      const angle = aim && (aim.x || aim.y) ? Math.atan2(aim.y, aim.x) : Math.atan2(0, f.facing);
      ctx.save();
      ctx.translate(0, knee || kick ? 12 : 3);
      ctx.rotate(angle);
      const tip = 15 + reach * length;
      const bend = (knee ? -18 : kick ? -9 : -3) * reach * (Math.cos(angle) >= 0 ? 1 : -1);
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(10, 0); ctx.quadraticCurveTo(tip * .7, -bend / 2, tip, bend);
      ctx.strokeStyle = '#243046'; ctx.lineWidth = kick || knee ? 10 : 7; ctx.stroke();
      ctx.fillStyle = f.color; ctx.beginPath();
      ctx.ellipse(tip, bend, kick ? 10 : 7, 6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#243046'; ctx.lineWidth = 2; ctx.stroke();
      ctx.restore();
    }

    // During charge the hammer is deliberately rendered after the body,
    // matching the sword's foreground presentation instead of hiding the
    // weapon behind the fighter silhouette.
    if (f.weapon === 'hammer' && f.state === 'charge') {
      const charge = clamp(f.hb?.chg || 0, 0, 1);
      const aim = f.aim || { x: f.facing || 1, y: 0 };
      const angle = Math.atan2(aim.y || 0, aim.x || f.facing || 1) + Math.PI / 2;
      ctx.save();
      ctx.translate((aim.x || 0) * 8, (aim.y || 0) * 8 - 8);
      ctx.rotate(angle);
      ctx.translate(Math.sin(t * 34) * charge * 1.8, Math.cos(t * 29) * charge * 1.2);
      ctx.strokeStyle = '#7b5735'; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 18); ctx.lineTo(0, -25); ctx.stroke();
      ctx.fillStyle = '#68758b'; roundRect(ctx, -18, -34, 36, 18, 4); ctx.fill();
      ctx.strokeStyle = '#20283a'; ctx.lineWidth = 3; roundRect(ctx, -18, -34, 36, 18, 4); ctx.stroke();
      ctx.fillStyle = f.color;
      for (const hy of [4, 15]) { ctx.beginPath(); ctx.arc(0, hy, 5.5, 0, 7); ctx.fill(); }
      ctx.restore();
    }

    // raised shield: while a bash charges or rams, the slab rides the
    // leading edge — the thing the sim's mitigation and hitbox are selling
    if (f.weapon === 'shield' && f.atk === 'bash') {
      ctx.save();
      ctx.scale(f.facing || 1, 1);
      ctx.translate(bw / 2 + 6, bTop + bh / 2);
      ctx.fillStyle = '#9aa3c7';
      roundRect(ctx, -7, -27, 14, 54, 6); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,.35)';
      ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#eaf7ff';                      // boss
      ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, 7); ctx.fill();
      ctx.restore();
    }

    // pixel hat: rides the head through squash/stretch and rolls, and
    // mirrors with the fighter's facing so it always points the right way
    if (f.hat) {
      const hat = hatImage(f.hat);
      if (hat) {
        ctx.save();
        ctx.scale(f.facing || 1, 1);
        if (duck) {
          ctx.translate(0, F_H - bh);  // hat rides the lowered head
          // smush: squash the hat vertically (anchored at its top) so the
          // face rows stop at the ground line instead of sinking into it
          const squish = (bh - F_H / 2 - HAT_Y) / HAT_BH;
          ctx.translate(0, HAT_Y);
          ctx.scale(1, squish);
          ctx.translate(0, -HAT_Y);
        }
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(hat, HAT_X, HAT_Y, HAT_BW, HAT_BH);
        ctx.restore();
      }
    }

    // hanging: fists gripping the lip (hang offset mirrors game.js LEDGE_HANG_Y)
    if (f.state === 'ledge') {
      ctx.fillStyle = f.color;
      ctx.strokeStyle = 'rgba(0,0,0,.35)';
      ctx.lineWidth = 2.5;
      for (const off of [-6, 6]) {
        ctx.beginPath();
        ctx.arc(f.facing * (F_W / 2 - 6) + off, -22, 5.5, 0, 7);
        ctx.fill(); ctx.stroke();
      }
    }

    ctx.restore();

    // guard meter: floats overhead while ducking, crushed, or refilling
    if (f.guard != null && (duck || f.state === 'crush' || f.guard < 99.5)) {
      const w = 44, h = 5;
      const k = clamp(f.guard / 100, 0, 1);
      const x = f.x - w / 2, y = f.y - F_H / 2 - 14;
      ctx.fillStyle = 'rgba(10,12,30,.6)';
      roundRect(ctx, x, y, w, h, 3); ctx.fill();
      if (k > 0) {
        ctx.fillStyle = k > 0.5 ? '#3ddc84' : k > 0.25 ? '#ffb02e' : '#ff5470';
        roundRect(ctx, x, y, Math.max(4, w * k), h, 3); ctx.fill();
      }
    }

    // mana meter: magic and hammer users wear their fuel gauge underfoot.
    // Violet while there's a cast in the tank, dimming when too dry to fire.
    if ((f.weapon === 'magic' || f.weapon === 'hammer') && f.mana != null) {
      const w = 44, h = 4;
      const k = clamp(f.mana / 100, 0, 1);
      const x = f.x - w / 2, y = f.y + F_H / 2 + 8;
      ctx.fillStyle = 'rgba(10,12,30,.6)';
      roundRect(ctx, x, y, w, h, 2); ctx.fill();
      if (k > 0) {
        ctx.fillStyle = f.weapon === 'hammer'
          ? (k >= .24 ? '#55e88d' : '#416e52')
          : (k >= 0.35 ? '#b388ff' : '#6b5a96');
        roundRect(ctx, x, y, Math.max(3, w * k), h, 2); ctx.fill();
      }
    }
  }

  _bombTrajectory(ctx, f, tick, t) {
    const k = clamp(f.hb?.chg || 0, 0, 1);
    const launch = bombLaunch(f.x, f.y, f.facing, f.aim?.x, f.aim?.y,
      Math.abs(f.vy || 0) < 1, k);
    const surfaces = [this.cityRoom ? CITY_ROOMS[this.cityRoom].main : this.stage.main, ...(this.stage.infinite
      ? expansePlats(this.expanseSeed >>> 0, launch.x - 1200, launch.x + 1200)
      : this.cityRoom ? CITY_ROOMS[this.cityRoom].plats : platsAt(this.mapId, tick))];
    ctx.save();
    ctx.fillStyle = `rgba(255,210,62,${(.65 + .25 * Math.sin(t * 8)).toFixed(2)})`;
    let prevX = launch.x, prevY = launch.y;
    for (let s = 0; s <= launch.ttl; s += .03) {
      let x = launch.x + launch.vx * s;
      let y = launch.y + launch.vy * s + .5 * launch.grav * s * s;
      let stopped = false;
      if (launch.vy + launch.grav * s >= 0) for (const pl of surfaces) {
        const top = pl.y - 13;
        if (x + 13 <= pl.x || x - 13 >= pl.x + pl.w || prevY > top || y < top) continue;
        const d = y - prevY;
        x = prevX + (x - prevX) * ((top - prevY) / (d || 1)); y = top; stopped = true; break;
      }
      ctx.beginPath(); ctx.arc(x, y, 2.5 + 1.5 * s / 1.35, 0, 7); ctx.fill();
      if (stopped) break;
      prevX = x; prevY = y;
    }
    ctx.restore();
  }

  // Attack hitbox: dashed outline while winding up (telegraph), then a hot
  // translucent fill during active frames. Mirrors game.js meleeHitbox.
  _hitbox(ctx, f, t) {
    if (f.hb.blade) return this._blade(ctx, f, t);
    if (f.hb.spear) return this._spear(ctx, f, t);
    if (f.hb.hammerThrust) return this._hammerTelegraph(ctx, f, t);
    if (f.atk === 'nspin') return;   // no hitbox overlay — the body's own crouch-and-spin sells the move
    const { dx, dy, hw, hh, active, round } = f.hb;
    const x = f.x + dx - hw, y = f.y + dy - hh;
    // spin moves show as a circle (well, ellipse) instead of a box
    const shape = () => round
      ? (ctx.beginPath(), ctx.ellipse(f.x + dx, f.y + dy, hw, hh, 0, 0, 7))
      : roundRect(ctx, x, y, hw * 2, hh * 2, 9);
    ctx.save();
    if (active) {
      const tint = COMBO_TINTS[f.atk];
      ctx.fillStyle = tint ? tint.fill : 'rgba(255, 82, 82, .30)';
      ctx.strokeStyle = tint ? tint.edge : 'rgba(255, 150, 130, .95)';
      ctx.lineWidth = 3;
      shape();
      ctx.fill();
      ctx.stroke();
    } else {
      // charging smash: the telegraph flashes, pulsing faster and hotter as
      // the charge builds toward full
      const chg = f.hb.chg || 0;
      const pulse = chg ? (0.5 + 0.5 * Math.sin(t * (2 + 9 * chg) * 2 * Math.PI)) * chg : 0;
      if (pulse > 0.02) {
        ctx.fillStyle = `rgba(255, 160, 90, ${(0.32 * pulse).toFixed(3)})`;
        shape();
        ctx.fill();
      }
      ctx.strokeStyle = `rgba(255, ${214 - Math.round(90 * pulse)}, 102, ${(0.55 + 0.45 * pulse).toFixed(3)})`;
      ctx.lineWidth = 2 + 2.5 * chg;
      ctx.setLineDash([7, 6]);
      ctx.lineDashOffset = -t * 60;
      shape();
      ctx.stroke();
    }
    ctx.restore();
  }

  _hammerTelegraph(ctx, f, t) {
    const charge = clamp(f.hb.chg || 0, 0, 1);
    const radius = 36 + (96 - 36) * charge;
    const pulse = .68 + .22 * Math.sin(t * (7 + charge * 8));
    ctx.save();
    ctx.strokeStyle = `rgba(72,226,132,${pulse.toFixed(2)})`;
    ctx.fillStyle = `rgba(50,210,115,${(.08 + charge * .12).toFixed(2)})`;
    ctx.lineWidth = 4;
    ctx.setLineDash([8, 6]);
    ctx.lineDashOffset = -t * 55;
    for (let point = 1; point <= 1; point++) {
      const x = f.x, y = f.y;
      ctx.beginPath();
      for (let side = 0; side < 6; side++) {
        const a = Math.PI / 6 + side * Math.PI / 3;
        const px = x + Math.cos(a) * radius, py = y + Math.sin(a) * radius;
        if (side) ctx.lineTo(px, py); else ctx.moveTo(px, py);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  // Sword slash: the hitbox IS the blade — a long tapered steel shape run
  // out along the aim from the wrist, with a gold crossguard at its base.
  // Ghost silhouette while winding up; flashing steel with a white-hot
  // cutting edge during active frames. Spans exactly the box the sim tests.
  _blade(ctx, f, t) {
    const { dx, dy, hw, hh, active } = f.hb;
    const n = Math.hypot(dx, dy) || 1;
    const ux = dx / n, uy = dy / n;
    const half = Math.abs(ux) * hw + Math.abs(uy) * hh;  // half-length along the aim
    const len = half * 2;
    const bt = Math.min(15, hw, hh);   // blade half-thickness (~slash.ry in game.js)
    ctx.save();
    ctx.translate(f.x + dx - ux * half, f.y + dy - uy * half);  // blade base
    ctx.rotate(Math.atan2(uy, ux));
    // blade silhouette: straight edges tapering to a point
    const shape = () => {
      ctx.beginPath();
      ctx.moveTo(2, -bt);
      ctx.lineTo(len * 0.74, -bt);
      ctx.lineTo(len, 0);                    // the point
      ctx.lineTo(len * 0.74, bt);
      ctx.lineTo(2, bt);
      ctx.closePath();
    };
    if (active) {
      const g = ctx.createLinearGradient(0, -bt, 0, bt);
      g.addColorStop(0, 'rgba(244,250,255,.95)');
      g.addColorStop(0.5, 'rgba(158,180,214,.8)');
      g.addColorStop(1, 'rgba(244,250,255,.95)');
      ctx.fillStyle = g;
      shape(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.95)';
      ctx.lineWidth = 2.5;
      shape(); ctx.stroke();
      // fuller line down the middle
      ctx.strokeStyle = 'rgba(90,110,150,.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(len * 0.8, 0); ctx.stroke();
      // crossguard
      ctx.fillStyle = '#ffd23e';
      roundRect(ctx, -2, -bt - 7, 7, bt * 2 + 14, 3);
      ctx.fill();
    } else {
      // charging: a ghost of the blade, pulsing brighter as the charge builds
      const chg = f.hb.chg || 0;
      const pulse = chg ? (0.5 + 0.5 * Math.sin(t * (2 + 9 * chg) * 2 * Math.PI)) * chg : 0;
      if (pulse > 0.02) {
        ctx.fillStyle = `rgba(205, 228, 255, ${(0.30 * pulse).toFixed(3)})`;
        shape(); ctx.fill();
      }
      ctx.strokeStyle = `rgba(215, 236, 255, ${(0.6 + 0.4 * pulse).toFixed(3)})`;
      ctx.lineWidth = 2 + 2 * chg;
      ctx.setLineDash([7, 6]);
      ctx.lineDashOffset = -t * 60;
      shape(); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = `rgba(255, 210, 62, ${(0.5 + 0.5 * pulse).toFixed(3)})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, -bt - 7); ctx.lineTo(0, bt + 7);   // crossguard hint
      ctx.stroke();
    }
    ctx.restore();
  }

  // Spear thrust: the live head runs out from where the dead zone ends —
  // exactly the box the sim tests — but a dulled wood shaft is drawn
  // bridging body to head so the whole weapon (and the gap up close) reads
  // at a glance. Only the leaf-shaped head lights up as live steel.
  _spear(ctx, f, t) {
    const { dx, dy, hw, hh, active } = f.hb;
    const n = Math.hypot(dx, dy) || 1;
    const ux = dx / n, uy = dy / n;
    const half = Math.abs(ux) * hw + Math.abs(uy) * hh;  // half-length of the live head
    const headLen = half * 2;
    const bt = Math.min(6, hw, hh);                       // thin shaft/head
    const rear = Math.max(0, n - half);                   // body edge through the dead zone
    ctx.save();
    ctx.translate(f.x + dx - ux * half, f.y + dy - uy * half);  // head base (dead-zone end)
    ctx.rotate(Math.atan2(uy, ux));
    ctx.strokeStyle = active ? 'rgba(150,110,70,.9)' : 'rgba(150,110,70,.5)';
    ctx.lineWidth = bt * 0.7;
    ctx.beginPath(); ctx.moveTo(-rear, 0); ctx.lineTo(2, 0); ctx.stroke();
    // leaf-shaped head: a narrow diamond point
    const shape = () => {
      ctx.beginPath();
      ctx.moveTo(2, 0);
      ctx.lineTo(headLen * 0.6, -bt);
      ctx.lineTo(headLen, 0);
      ctx.lineTo(headLen * 0.6, bt);
      ctx.closePath();
    };
    if (active) {
      const g = ctx.createLinearGradient(0, -bt, 0, bt);
      g.addColorStop(0, 'rgba(244,250,255,.95)');
      g.addColorStop(0.5, 'rgba(158,180,214,.8)');
      g.addColorStop(1, 'rgba(244,250,255,.95)');
      ctx.fillStyle = g;
      shape(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.95)';
      ctx.lineWidth = 2;
      shape(); ctx.stroke();
    } else {
      const chg = f.hb.chg || 0;
      const pulse = chg ? (0.5 + 0.5 * Math.sin(t * (2 + 9 * chg) * 2 * Math.PI)) * chg : 0;
      if (pulse > 0.02) {
        ctx.fillStyle = `rgba(205, 228, 255, ${(0.30 * pulse).toFixed(3)})`;
        shape(); ctx.fill();
      }
      ctx.strokeStyle = `rgba(215, 236, 255, ${(0.6 + 0.4 * pulse).toFixed(3)})`;
      ctx.lineWidth = 1.5 + 2 * chg;
      ctx.setLineDash([6, 5]);
      ctx.lineDashOffset = -t * 60;
      shape(); ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Deterministic parallax cityscapes — same seed every time, so all players
// stand in the same city. 'ruins' builds two rows of collapsed towers with
// scattered survivor lights and a couple of burning floors; 'neon' builds
// three rows of intact mega-towers with dense lit windows, neon edge
// strips, holo-billboards, and antenna beacons.
function buildCityScape(style) {
  const neon = style === 'neon';
  let s = neon ? 20177 : 1337;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const baseY = 440;
  const layers = neon
    ? [
      { lag: 0.78, fill: '#0b0f24', windows: false, bldgs: [] },  // far, dark
      { lag: 0.6,  fill: '#141a3a', windows: true,  bldgs: [] },
      { lag: 0.42, fill: '#1d2450', windows: true,  bldgs: [] },  // near, blazing
    ]
    : [
      { lag: 0.72, fill: '#17101c', windows: false, bldgs: [] },  // far, dead
      { lag: 0.5,  fill: '#241a26', windows: true,  bldgs: [] },  // near, lit
    ];
  const fires = [];
  const NEON = ['#00e5ff', '#ff2e8a', '#b6ff3d', '#ffb02e'];
  const WIN = ['#ffc46a', '#9fd8ff'];
  for (const [li, layer] of layers.entries()) {
    let x = -1500 + rnd() * 80;
    while (x < 1500) {
      const w = neon ? 90 + rnd() * 130 : 130 + rnd() * (layer.windows ? 190 : 150);
      const h = neon
        ? 260 + rnd() * (300 + li * 200)
        : (layer.windows ? 300 : 420) + rnd() * (layer.windows ? 330 : 360);
      const b = { x, w, yTop: baseY - h, wins: [] };
      if (neon) {
        b.spire = rnd() < 0.4;
        b.strip = layer.windows && rnd() < 0.5
          ? { side: rnd() < 0.5 ? -1 : 1, color: NEON[(rnd() * NEON.length) | 0] } : null;
        b.board = layer.windows && rnd() < 0.3
          ? {
            dx: w * (0.15 + rnd() * 0.2), dy: h * (0.12 + rnd() * 0.3),
            w: w * 0.55, h: 34 + rnd() * 30,
            c1: NEON[(rnd() * NEON.length) | 0], c2: NEON[(rnd() * NEON.length) | 0],
            ph: rnd() * 7,
          } : null;
      } else {
        b.brk = 0.25 + rnd() * 0.5;               // where the collapse peak sits
        b.lgap = rnd() * 60; b.rgap = 20 + rnd() * 90;
        b.spire = rnd() < 0.3;
      }
      if (layer.windows) {
        const cols = Math.min(6, Math.max(2, Math.floor(w / (neon ? 26 : 46))));
        const rows = Math.min(14, Math.max(3, Math.floor(h / (neon ? 46 : 64))));
        const keep = neon ? 0.34 : 0.16;          // most ruined windows are dead
        for (let cx = 0; cx < cols; cx++) {
          for (let ry = 0; ry < rows; ry++) {
            if (rnd() > keep) continue;
            b.wins.push(neon
              ? {
                dx: 8 + cx * (w - 16) / cols, dy: 20 + ry * (h - 40) / rows,
                spd: 0.2 + rnd() * 0.9, ph: rnd() * 7, c: WIN[rnd() < 0.75 ? 0 : 1],
              }
              : {
                dx: 12 + cx * (w - 24) / cols, dy: 46 + ry * (h - 70) / rows,
                spd: 0.4 + rnd() * 1.4, ph: rnd() * 7, fire: rnd() < 0.12,
              });
          }
        }
        if (!neon && fires.length < 2 && rnd() < 0.35) {
          fires.push({ x: x + w * (0.3 + rnd() * 0.4), y: baseY - h + 14, lag: layer.lag });
        }
      }
      layer.bldgs.push(b);
      x += w + (neon ? 10 + rnd() * 40 : 24 + rnd() * 90);
    }
  }
  if (!neon && !fires.length) fires.push({ x: -260, y: -420, lag: 0.5 });
  return { style, baseY, layers, fires };
}
// Deterministic badlands: three parallax rows of flat-top buttes fading
// into the noon haze, saguaros and a windmill in the near row. Same seed
// every time, so all players squint at the same desert.
function buildMesas() {
  let s = 8451;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const baseY = 430;
  const layers = [
    { lag: 0.85, fill: '#cbb896', strata: null, props: false, buttes: [], cacti: [] },
    { lag: 0.68, fill: '#bd9a70', strata: 'rgba(122, 81, 56, .25)', props: false, buttes: [], cacti: [] },
    { lag: 0.5,  fill: '#a97e54', strata: 'rgba(90, 58, 38, .35)', props: true, propFill: '#6e4a30', buttes: [], cacti: [] },
  ];
  for (const [li, layer] of layers.entries()) {
    let x = -1600 + rnd() * 120;
    while (x < 1600) {
      const w = 280 + rnd() * 420;
      const h = 90 + rnd() * (150 + li * 60);
      layer.buttes.push({ x, w, h, skirt: 40 + rnd() * 70 });
      x += w + 140 + rnd() * 320;
    }
    if (layer.props) {
      for (let i = 0; i < 7; i++) {
        layer.cacti.push({ x: -1500 + rnd() * 3000, h: 40 + rnd() * 46, w: 5 + rnd() * 3 });
      }
    }
  }
  return { baseY, layers, mill: { x: -900 + Math.floor(8451 % 7) * 260, h: 130 } };
}

// Deterministic foundry works: two parallax layers of blast furnaces,
// chimney banks and cooling towers. Same seed every time, so all players
// share the same skyline.
function buildWorks() {
  let s = 88007;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const layers = [
    { i: 0, lag: 0.8,  fill: '#1c0f12' },
    { i: 1, lag: 0.62, fill: '#120a0d' },
  ];
  const bldgs = [];
  for (const layer of layers) {
    let x = -1500 + rnd() * 150;
    while (x < 1500) {
      const w = 130 + rnd() * 170;
      bldgs.push({
        layer: layer.i, x, w,
        h: 200 + rnd() * (200 + layer.i * 120),
        kind: (rnd() * 3) | 0,
        ph: rnd() * 7,
      });
      x += w + 60 + rnd() * 160;
    }
  }
  return { baseY: 330, layers, bldgs };
}

// Deterministic floating archipelago: three parallax layers of drifting
// islands (rock keels, turf caps, spires, waterfalls) over a three-bank
// rolling cloud sea. Same seed every time, so all players share the sky.
function buildSkyIsles(style) {
  const day = style === 'day';                 // temple: sunlit isles, and a
  const span = day ? 2400 : 1500;              // wider field for the huge map
  let s = 77003;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  // Day isles wear atmospheric haze — pale, low-contrast, near the sky
  // tint — so they always read as backdrop, never as landable terrain.
  const layers = day ? [
    { lag: 0.82, rock: '#9cbbd8', turf: '#a9c9b6', flag: '#cfdde9', isles: [] },   // far haze
    { lag: 0.66, rock: '#92b2d2', turf: '#9ec2ab', flag: '#dbe4ed', isles: [] },
    { lag: 0.5,  rock: '#88a9ca', turf: '#93b9a1', flag: '#e6ecf2', isles: [] },   // near
  ] : [
    { lag: 0.82, rock: '#221d40', turf: '#2c2a58', flag: '#54517e', isles: [] },   // far haze
    { lag: 0.66, rock: '#2a2450', turf: '#37346e', flag: '#6f68a8', isles: [] },
    { lag: 0.5,  rock: '#332b60', turf: '#434083', flag: '#8f86c9', isles: [] },   // near
  ];
  for (const [li, layer] of layers.entries()) {
    let x = -span + rnd() * 200;
    while (x < span) {
      const w = 130 + rnd() * (150 + li * 90);
      layer.isles.push({
        x, w,
        y: -420 + rnd() * 520 - li * 40,
        h: 10 + rnd() * 8,
        d: w * (0.5 + rnd() * 0.45),
        bob: 4 + rnd() * (5 + li * 4),
        spd: 0.18 + rnd() * 0.22,
        ph: rnd() * 7,
        spire: rnd() < 0.4,
        sp: 40 + rnd() * 36,
        fall: rnd() < 0.45,
        fallLen: 90 + rnd() * 110,
      });
      x += w + (day ? 340 : 190) + rnd() * ((day ? 400 : 260) + li * 120);
    }
  }
  const banks = day ? [
    { lag: 0.75, fill: 'rgba(255, 255, 255, .40)', puffs: [] },
    { lag: 0.58, fill: 'rgba(255, 255, 255, .50)', puffs: [] },
    { lag: 0.42, fill: 'rgba(255, 255, 255, .60)', puffs: [] },
  ] : [
    { lag: 0.75, fill: 'rgba(90, 82, 150, .35)',  puffs: [] },
    { lag: 0.58, fill: 'rgba(120, 108, 190, .3)', puffs: [] },
    { lag: 0.42, fill: 'rgba(165, 150, 225, .25)', puffs: [] },
  ];
  for (const [bi, bank] of banks.entries()) {
    let x = -span - 100 + rnd() * 120;
    while (x < span + 100) {
      bank.puffs.push({
        x,
        dy: bi * 55 + rnd() * 70,
        w: 130 + rnd() * 190, h: 26 + rnd() * 26,
        drift: 14 + rnd() * 26,
        spd: 0.1 + rnd() * 0.16,
        ph: rnd() * 7,
      });
      x += 150 + rnd() * 200;
    }
  }
  return { seaY: 360, layers, banks };
}

// Deterministic giant flora: three parallax rows of towering stems —
// dandelion globes, bell blooms, fern crooks — plus vines swagged across
// the canopy. Same seed every time, so all players share the same garden.
function buildFlora() {
  let s = 60103;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const baseY = 450;
  const layers = [
    { lag: 0.8,  fill: '#1d1836', vines: null, plants: [] },   // far, violet dusk
    { lag: 0.62, fill: '#20303c', vines: null, plants: [] },
    { lag: 0.45, fill: '#14251a', vines: [], plants: [] },     // near, deep green
  ];
  for (const [li, layer] of layers.entries()) {
    let x = -1550 + rnd() * 100;
    while (x < 1550) {
      const h = 260 + rnd() * (240 + li * 160);
      layer.plants.push({
        x, h,
        kind: (rnd() * 3) | 0,
        head: 26 + rnd() * (20 + li * 14),
        stem: 5 + li * 3 + rnd() * 3,
        sway: 6 + rnd() * (8 + li * 6),
        spd: 0.25 + rnd() * 0.35,
        ph: rnd() * 7,
      });
      x += 120 + rnd() * (180 + li * 80);
    }
    if (layer.vines) {
      let vx = -1400 + rnd() * 200;
      while (vx < 1400) {
        const w = 380 + rnd() * 420;
        layer.vines.push({ x: vx, w, sag: 60 + rnd() * 70, ph: rnd() * 7 });
        vx += w * (0.7 + rnd() * 0.4);
      }
    }
  }
  return { baseY, layers };
}

function cross(ctx, x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x - s, y - s); ctx.lineTo(x + s, y + s);
  ctx.moveTo(x + s, y - s); ctx.lineTo(x - s, y + s);
  ctx.stroke();
}
function blendTheme(a, b, k) {
  return {
    ...a,
    sky: a.sky.map((c, i) => mixHex(c, b.sky[i], k)),
    deck: mixHex(a.deck, b.deck, k), lip: mixHex(a.lip, b.lip, k), trim: mixHex(a.trim, b.trim, k),
    plat: mixHex(a.plat, b.plat, k), platTop: mixHex(a.platTop, b.platTop, k),
  };
}
function mixHex(a, b, k) {
  const n = v => parseInt(v.slice(1), 16), x = n(a), y = n(b);
  const c = s => Math.round(((x >> s & 255) + ((y >> s & 255) - (x >> s & 255)) * k)).toString(16).padStart(2, '0');
  return `#${c(16)}${c(8)}${c(0)}`;
}
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
