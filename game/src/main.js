// Gravity-Drift Kart — a complete kart racer where gravity is the steering.
//
// You race 7 rival karts over 3 laps of a sky circuit. At every checkpoint
// gate the track's gravity lean flips: the road banks, a giant arrow shows
// the new pull, and your kart slides downhill unless you fight it. Drift
// (hold SPACE while steering) against the pull — or ride the high banked
// wall — to charge boost, grab item orbs (boost / shield / magnet), and
// cross the finish arch first.
//
// Controls: arrows or WASD drive, SPACE drift, E use item, P pause, M mute,
// R restart. Mouse: hold left/right half to steer, click to use an item.

import { buildTrack, segmentAt, wrapZ, loopDelta, SEG_LEN, ROAD_W, LAPS, rng } from './track.js';
import { drawKart, drawOrb, drawScenery, KART_COLORS } from './sprites.js';
import { Sound } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

let W = 1280, H = 720;
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize); resize();

const track = buildTrack();
const CAM_H = 1150, CAM_DEPTH = 0.84, PLAYER_Z = CAM_H * CAM_DEPTH;
const MAX_SPEED = SEG_LEN * 62;               // world units per second
const DRAW_DIST = 110;                        // segments drawn ahead
const FOG = 5.2;

const RIVALS = [
  { name: 'VESK', skill: 0.965 }, { name: 'MIRA', skill: 0.945 },
  { name: 'ORIN', skill: 0.925 }, { name: 'TALO', skill: 0.905 },
  { name: 'JUNIP', skill: 0.885 }, { name: 'SABLE', skill: 0.86 },
  { name: 'PIP', skill: 0.83 },
];

const keys = {};
let mouseSteer = 0;
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
  if (e.code === 'KeyM') sound.toggle();
  if (e.code === 'KeyP' && state.mode === 'race') state.paused = !state.paused;
  if (e.code === 'KeyR') resetRace();
  if ((e.code === 'KeyE' || e.code === 'Enter') && state.mode === 'race') useItem();
  if (e.code === 'Enter' && state.mode === 'title') startCountdown();
  sound.unlock();
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
canvas.addEventListener('pointerdown', (e) => {
  sound.unlock();
  if (state.mode === 'title') { startCountdown(); return; }
  if (state.mode === 'finish') { resetRace(); return; }
  mouseSteer = e.clientX < W / 2 ? -1 : 1;
});
window.addEventListener('pointerup', () => { mouseSteer = 0; });
canvas.addEventListener('dblclick', () => useItem());

const sound = new Sound();
const state = {};
function resetRace() {
  const rand = rng(777);
  Object.assign(state, {
    mode: 'title', paused: false, time: 0, raceTime: 0, countdown: 0,
    pos: 0, playerX: 0, speed: 0, lap: 1, finished: false, finishTime: 0,
    driftCharge: 0, drifting: false, boostTime: 0, shieldTime: 0, magnetTime: 0,
    item: null, spinTime: 0, gravity: 0, gravityFlash: 0, message: '', messageTime: 0,
    shake: 0, bestLap: 0, lapStart: 0, place: 8, offroad: false, wallRide: false,
    sparks: [], rivals: RIVALS.map((r, i) => ({
      ...r, color: KART_COLORS[(i + 1) % KART_COLORS.length],
      // Grid slots ahead of the player, staggered left/right.
      dist: (8 - i) * SEG_LEN * 1.6, x: (i % 2 ? 0.42 : -0.42), speed: 0,
      wobble: rand() * 6.28, finished: false, finishTime: 0,
    })),
  });
  for (const s of track.segments) for (const o of s.orbs) o.taken = false;
  announce('GRAVITY-DRIFT KART');
}
function startCountdown() {
  if (state.mode !== 'title') return;
  state.mode = 'countdown'; state.countdown = 3.999; sound.count(3);
}
function announce(text, secs = 2.4) { state.message = text; state.messageTime = secs; }

function playerDist() { return (state.lap - 1) * track.length + state.pos; }

function useItem() {
  if (!state.item || state.finished) return;
  const kind = state.item; state.item = null;
  if (kind === 'boost') { state.boostTime = Math.max(state.boostTime, 1.6); announce('BOOST!'); sound.boost(); }
  if (kind === 'shield') { state.shieldTime = 8; announce('SHIELD UP'); sound.shield(); }
  if (kind === 'magnet') { state.magnetTime = 7; announce('ORB MAGNET'); sound.magnet(); }
}

function update(dt) {
  state.time += dt;
  if (state.messageTime > 0) state.messageTime -= dt;
  if (state.gravityFlash > 0) state.gravityFlash -= dt;
  if (state.paused) return;
  if (state.mode === 'countdown') {
    const before = Math.ceil(state.countdown);
    state.countdown -= dt;
    const after = Math.ceil(state.countdown);
    if (after !== before && after > 0) sound.count(after);
    if (state.countdown <= 0) { state.mode = 'race'; state.lapStart = 0; announce('GO!', 1.2); sound.go(); }
    return;
  }
  if (state.mode !== 'race' && state.mode !== 'finish') return;
  if (state.mode === 'race') state.raceTime += dt;

  const seg = segmentAt(track, state.pos + PLAYER_Z);
  const speedPct = state.speed / MAX_SPEED;
  const steerIn = (keys.ArrowLeft || keys.KeyA ? -1 : 0) + (keys.ArrowRight || keys.KeyD ? 1 : 0) + mouseSteer;
  const gas = keys.ArrowUp || keys.KeyW || state.mode === 'finish';
  const brake = keys.ArrowDown || keys.KeyS;
  const wantDrift = (keys.Space || keys.ShiftLeft) && steerIn !== 0 && speedPct > 0.35 && !state.finished;

  // Gravity: the pull flips at checkpoints; announce the new lean loudly.
  if (seg.gravity !== state.gravity) {
    state.gravity = seg.gravity; state.gravityFlash = 1.6;
    announce(seg.gravity === 0 ? 'GRAVITY LEVEL' : seg.gravity < 0 ? '◀◀ GRAVITY LEFT' : 'GRAVITY RIGHT ▶▶', 1.8);
    sound.gravity(seg.gravity);
  }

  // Steering, centrifugal push from the curve, and the gravity slide.
  const steerPower = 2.15 * dt * Math.min(1, speedPct * 1.6);
  state.playerX += steerIn * steerPower;
  state.playerX -= seg.curve * speedPct * dt * 0.30;
  state.playerX += state.gravity * dt * (0.34 + speedPct * 0.30);
  state.wallRide = state.gravity !== 0 && Math.sign(state.playerX) === state.gravity && Math.abs(state.playerX) > 0.78;
  state.offroad = Math.abs(state.playerX) > 1;

  // Drift: sliding against gravity (or along the high wall) charges boost.
  state.drifting = wantDrift && state.spinTime <= 0;
  if (state.drifting) {
    const against = state.gravity !== 0 && Math.sign(steerIn) !== state.gravity;
    const rate = against || state.wallRide ? 0.85 : 0.45;
    state.driftCharge = Math.min(1, state.driftCharge + rate * dt);
    state.playerX += steerIn * dt * 0.55;
    if (Math.random() < 0.7) spawnSpark();
    sound.drift(state.driftCharge);
  } else if (state.driftCharge > 0) {
    if (state.driftCharge >= 0.35 && state.spinTime <= 0) {
      state.boostTime = Math.max(state.boostTime, 0.5 + state.driftCharge * 1.3);
      announce(state.driftCharge >= 0.95 ? 'MAX DRIFT BOOST!' : 'DRIFT BOOST!', 1.1);
      sound.boost();
    }
    state.driftCharge = 0;
  }

  // Speed: engine, brake, offroad drag, boost, spin.
  const topSpeed = MAX_SPEED * (state.boostTime > 0 ? 1.38 : 1);
  if (state.spinTime > 0) { state.spinTime -= dt; state.speed = Math.max(0, state.speed - MAX_SPEED * dt * 1.4); }
  else if (gas) state.speed += MAX_SPEED * dt * (state.boostTime > 0 ? 0.85 : 0.42);
  else state.speed -= MAX_SPEED * dt * 0.16;
  if (brake) state.speed -= MAX_SPEED * dt * 0.9;
  if (state.offroad && speedPct > 0.32) state.speed -= MAX_SPEED * dt * 0.55;
  if (state.drifting) state.speed -= MAX_SPEED * dt * 0.05;
  state.speed = Math.max(0, Math.min(topSpeed, state.speed));
  if (state.boostTime > 0) { state.boostTime -= dt; state.shake = Math.max(state.shake, 2.2); }
  if (state.shieldTime > 0) state.shieldTime -= dt;
  if (state.magnetTime > 0) state.magnetTime -= dt;
  state.playerX = Math.max(-2.4, Math.min(2.4, state.playerX));

  const prevPos = state.pos;
  state.pos = wrapZ(track, state.pos + state.speed * dt);
  if (state.pos < prevPos && !state.finished) onLapCross();
  collectOrbs(seg);
  updateRivals(dt);
  updatePlace();
  sound.engine(speedPct, state.boostTime > 0);
  for (const p of state.sparks) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 900 * dt; }
  state.sparks = state.sparks.filter((p) => p.life > 0);
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 14);
}

function onLapCross() {
  const lapTime = state.raceTime - state.lapStart;
  if (state.lap >= 1 && lapTime > 5 && (!state.bestLap || lapTime < state.bestLap)) state.bestLap = lapTime;
  state.lapStart = state.raceTime;
  if (state.lap >= LAPS) {
    state.finished = true; state.finishTime = state.raceTime; state.mode = 'finish';
    announce('FINISH!', 4); sound.finish();
  } else {
    state.lap++;
    announce(state.lap === LAPS ? 'FINAL LAP!' : `LAP ${state.lap} / ${LAPS}`, 2);
    sound.lap();
  }
}

function collectOrbs(seg) {
  for (let k = -1; k <= 2; k++) {
    const s = track.segments[(seg.index + k + track.total) % track.total];
    for (const orb of s.orbs) {
      if (orb.taken) continue;
      const reach = state.magnetTime > 0 ? 1.15 : 0.34;
      if (Math.abs(orb.offset - state.playerX) < reach && k >= 0 && k <= 1) {
        orb.taken = true;
        if (!state.item) { state.item = orb.kind; announce(`ITEM: ${orb.kind.toUpperCase()} — press E`, 1.6); }
        else { state.boostTime = Math.max(state.boostTime, 0.45); announce('ORB +BOOST', 0.9); }
        sound.pickup();
      }
    }
  }
}

function updateRivals(dt) {
  const pd = playerDist();
  for (const r of state.rivals) {
    if (r.finished) continue;
    const seg = segmentAt(track, r.dist);
    // Rivals lean into gravity too, and rubber-band gently so the pack
    // stays a race instead of a parade.
    const gap = r.dist - pd;
    const band = Math.max(-0.045, Math.min(0.05, -gap / track.length * 0.35));
    const target = MAX_SPEED * (r.skill + band) * (1 - Math.min(0.16, Math.abs(seg.curve) * 0.022));
    r.speed += Math.max(-MAX_SPEED * dt, Math.min(MAX_SPEED * dt * 0.5, target - r.speed));
    r.dist += r.speed * dt;
    const lane = Math.sin(state.time * 0.5 + r.wobble) * 0.45 + seg.gravity * 0.3;
    r.x += Math.max(-dt * 0.8, Math.min(dt * 0.8, lane - r.x));
    if (r.dist >= LAPS * track.length) { r.finished = true; r.finishTime = state.raceTime; }
    // Bumping a rival spins you out — unless the shield is up.
    const dz = loopDelta(track, state.pos + PLAYER_Z, wrapZ(track, r.dist));
    if (Math.abs(dz) < SEG_LEN * 0.9 && Math.abs(r.x - state.playerX) < 0.34 && state.mode === 'race' && !state.finished) {
      if (state.shieldTime > 0) { r.speed *= 0.45; announce(`${r.name} BOUNCED OFF!`, 1.2); sound.bump(); }
      else if (state.spinTime <= 0 && state.speed > MAX_SPEED * 0.3) {
        state.spinTime = 1.1; state.driftCharge = 0; state.shake = 7;
        announce('SPIN OUT!', 1.4); sound.spin();
      }
    }
  }
}

function updatePlace() {
  const pd = playerDist();
  let place = 1;
  for (const r of state.rivals) if (r.dist > pd) place++;
  state.place = place;
}

function spawnSpark() {
  state.sparks.push({
    x: W / 2 + (Math.random() - 0.5) * 130, y: H * 0.86 + Math.random() * 18,
    vx: (Math.random() - 0.5) * 260, vy: -60 - Math.random() * 160,
    life: 0.35 + Math.random() * 0.3,
    color: state.driftCharge > 0.8 ? '#ffd94d' : state.driftCharge > 0.45 ? '#ff8a3d' : '#7dd7ff',
  });
}

// ---------------------------------------------------------------- rendering
function project(p, camX, camY, camZ) {
  const dz = Math.max(1, p.z - camZ);
  const scale = CAM_DEPTH / dz;
  return {
    x: W / 2 + scale * (p.x - camX) * W / 2,
    y: H / 2 - scale * (p.y - camY) * H / 2,
    w: scale * ROAD_W * W / 2,
    scale,
  };
}

function polygon(x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color; ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}

const ROAD_A = '#3d4468', ROAD_B = '#363d5e', GRASS_A = '#1d7a5f', GRASS_B = '#1a6e56';
const RUMBLE_A = '#f2f4ff', RUMBLE_B = '#e8436b';

function render() {
  const base = segmentAt(track, state.pos);
  const basePct = (state.pos % SEG_LEN) / SEG_LEN;
  const playerSeg = segmentAt(track, state.pos + PLAYER_Z);
  const playerPct = ((state.pos + PLAYER_Z) % SEG_LEN) / SEG_LEN;
  const playerY = playerSeg.y1 + (playerSeg.y2 - playerSeg.y1) * playerPct;
  const bank = -state.gravity * 0.055 - playerSeg.curve * 0.006;

  ctx.save();
  if (state.shake > 0) ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  drawSky(bank);
  ctx.translate(W / 2, H * 0.62); ctx.rotate(bank * Math.min(1, state.speed / MAX_SPEED + 0.25));
  ctx.translate(-W / 2, -H * 0.62);

  let maxY = H;
  let x = 0, dx = -(base.curve * basePct);
  const drawn = [];
  for (let n = 0; n < DRAW_DIST; n++) {
    const seg = track.segments[(base.index + n) % track.total];
    const looped = seg.index < base.index;
    const camZ = state.pos;
    const fog = Math.exp(-FOG * (n / DRAW_DIST) ** 2);
    seg.fog = fog; seg.looped = looped;
    seg.p1 = project({ x: state.playerX * ROAD_W - x, y: seg.y1, z: seg.z1 + (looped ? track.length : 0) },
      0, playerY + CAM_H, camZ);
    seg.p2 = project({ x: state.playerX * ROAD_W - x - dx, y: seg.y2, z: seg.z2 + (looped ? track.length : 0) },
      0, playerY + CAM_H, camZ);
    x += dx; dx += seg.curve;
    seg.clip = maxY;
    if (seg.p2.y >= maxY) { seg.hidden = true; continue; }
    seg.hidden = false;
    drawn.push(seg);
    drawSegment(seg, n);
    maxY = seg.p1.y;
  }
  // Sprites, orbs and rival karts back-to-front.
  for (let n = drawn.length - 1; n >= 0; n--) {
    const seg = drawn[n];
    for (const spr of seg.sprites) drawScenery(ctx, spr, seg, W, H);
    for (const orb of seg.orbs) if (!orb.taken) drawOrb(ctx, orb, seg, state.time);
    if (seg.checkpoint) drawGate(seg);
    for (const r of state.rivals) {
      const rz = wrapZ(track, r.dist);
      if (segmentAt(track, rz) === seg) drawRival(r, seg);
    }
  }
  ctx.restore();
  drawPlayerKart(bank);
  drawSparks();
  drawHUD();
  if (state.mode === 'title') drawTitle();
  if (state.mode === 'countdown') drawCountdown();
  if (state.mode === 'finish') drawFinish();
  if (state.paused) centerText('PAUSED — P to resume', H * 0.45, 44, '#fff');
}

function drawSegment(seg, n) {
  const { p1, p2 } = seg;
  const alt = Math.floor(seg.index / 3) % 2 === 0;
  const fogMix = (c) => mixFog(c, seg.fog);
  ctx.fillStyle = fogMix(alt ? GRASS_A : GRASS_B);
  ctx.fillRect(0, p2.y, W, p1.y - p2.y);
  const r1 = p1.w * 0.16, r2 = p2.w * 0.16;
  polygon(p1.x - p1.w - r1, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - r2, p2.y, fogMix(alt ? RUMBLE_A : RUMBLE_B));
  polygon(p1.x + p1.w + r1, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x + p2.w + r2, p2.y, fogMix(alt ? RUMBLE_B : RUMBLE_A));
  polygon(p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, fogMix(alt ? ROAD_A : ROAD_B));
  // Banked wall glow on the high side: the fast, brave line lights up.
  if (seg.gravity !== 0) {
    const side = seg.gravity;
    const gx1 = p1.x + side * p1.w, gx2 = p2.x + side * p2.w;
    polygon(gx1, p1.y, gx1 - side * p1.w * 0.14, p1.y, gx2 - side * p2.w * 0.14, p2.y, gx2, p2.y,
      fogMix(alt ? '#ffb84d' : '#ff9d2e'));
  }
  if (alt) {
    const l1 = p1.w * 0.035, l2 = p2.w * 0.035;
    polygon(p1.x - l1, p1.y, p1.x + l1, p1.y, p2.x + l2, p2.y, p2.x - l2, p2.y, fogMix('#dfe8ff'));
  }
  if (seg.arch) drawChecker(seg);
}

function drawChecker(seg) {
  const { p1, p2 } = seg;
  const cells = 10;
  for (let i = 0; i < cells; i++) {
    const t0 = -1 + (2 * i) / cells, t1 = -1 + (2 * (i + 1)) / cells;
    polygon(p1.x + t0 * p1.w, p1.y, p1.x + t1 * p1.w, p1.y,
      p2.x + t1 * p2.w, p2.y, p2.x + t0 * p2.w, p2.y, i % 2 ? '#14182b' : '#f4f6ff');
  }
}

function drawGate(seg) {
  const { p1 } = seg;
  if (p1.w < 26) return;
  const h = p1.w * 1.05;
  const col = seg.arch ? '#ffd94d' : seg.gravity < 0 ? '#7dd7ff' : seg.gravity > 0 ? '#ff9d2e' : '#b8ffc9';
  ctx.fillStyle = col;
  const post = Math.max(2, p1.w * 0.045);
  ctx.fillRect(p1.x - p1.w * 1.12 - post / 2, p1.y - h, post, h);
  ctx.fillRect(p1.x + p1.w * 1.12 - post / 2, p1.y - h, post, h);
  ctx.fillRect(p1.x - p1.w * 1.12, p1.y - h, p1.w * 2.24, post * 1.15);
  // The gravity arrow on the beam: which way the world is about to lean.
  ctx.save();
  ctx.translate(p1.x, p1.y - h - p1.w * 0.16);
  ctx.fillStyle = col;
  const a = p1.w * 0.30;
  ctx.beginPath();
  if (seg.arch) { ctx.arc(0, 0, a * 0.42, 0, 6.29); }
  else if (seg.gravity === 0) { ctx.rect(-a * 0.5, -a * 0.14, a, a * 0.28); }
  else {
    const s = seg.gravity;
    ctx.moveTo(s * a * 0.62, 0); ctx.lineTo(s * a * 0.05, -a * 0.42); ctx.lineTo(s * a * 0.05, -a * 0.16);
    ctx.lineTo(-s * a * 0.62, -a * 0.16); ctx.lineTo(-s * a * 0.62, a * 0.16);
    ctx.lineTo(s * a * 0.05, a * 0.16); ctx.lineTo(s * a * 0.05, a * 0.42);
  }
  ctx.closePath(); ctx.fill(); ctx.restore();
  if (seg.arch && p1.w > 90) {
    ctx.fillStyle = '#14182b'; ctx.font = `900 ${Math.round(p1.w * 0.17)}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('FINISH', p1.x, p1.y - h + post * 0.58);
  }
}

function drawRival(r, seg) {
  const pct = ((wrapZ(track, r.dist) % SEG_LEN) / SEG_LEN);
  const scale = seg.p1.scale + (seg.p2.scale - seg.p1.scale) * pct;
  const x = seg.p1.x + (seg.p2.x - seg.p1.x) * pct + r.x * seg.p1.w;
  const y = seg.p1.y + (seg.p2.y - seg.p1.y) * pct;
  const w = Math.min(250, H * 0.52, scale * ROAD_W * W * 0.30);
  if (w < 7 || y > seg.clip + 4) return;
  drawKart(ctx, x, y, w, r.color, 0, state.time + r.wobble);
  if (w > 54) {
    ctx.font = `800 ${Math.max(11, w * 0.13)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10,12,26,0.55)';
    const tw = ctx.measureText(r.name).width + 12;
    ctx.beginPath(); ctx.roundRect(x - tw / 2, y - w * 0.86, tw, w * 0.2, 6); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(r.name, x, y - w * 0.70);
  }
}

function drawPlayerKart(bank) {
  const speedPct = state.speed / MAX_SPEED;
  const bounce = Math.sin(state.time * (6 + speedPct * 22)) * (state.offroad ? 5 : 1.6) * speedPct;
  const x = W / 2 + state.playerX * W * 0.055;
  const y = H * 0.965 + bounce;
  const w = Math.min(430, W * 0.34, H * 0.60);
  let tilt = bank * 2.4;
  const steerIn = (keys.ArrowLeft || keys.KeyA ? -1 : 0) + (keys.ArrowRight || keys.KeyD ? 1 : 0) + mouseSteer;
  tilt += steerIn * (state.drifting ? 0.30 : 0.10);
  if (state.spinTime > 0) tilt += Math.sin((1.1 - state.spinTime) * 12) * 0.9;
  if (state.boostTime > 0) drawFlames(x, y, w);
  drawKart(ctx, x, y, w, KART_COLORS[0], tilt, state.time, true);
  if (state.shieldTime > 0) {
    ctx.strokeStyle = 'rgba(125,215,255,0.85)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(x, y - w * 0.26, w * 0.58, w * 0.42, 0, 0, 6.29); ctx.stroke();
    ctx.strokeStyle = 'rgba(125,215,255,0.3)'; ctx.lineWidth = 10; ctx.stroke();
  }
}

function drawFlames(x, y, w) {
  for (const s of [-1, 1]) {
    const fx = x + s * w * 0.20, fy = y - w * 0.06;
    const len = w * (0.34 + Math.random() * 0.22);
    const grad = ctx.createLinearGradient(fx, fy, fx, fy + len);
    grad.addColorStop(0, '#fff3b0'); grad.addColorStop(0.4, '#ffb84d'); grad.addColorStop(1, 'rgba(232,67,107,0)');
    ctx.fillStyle = grad; ctx.beginPath();
    ctx.moveTo(fx - w * 0.055, fy); ctx.lineTo(fx + w * 0.055, fy); ctx.lineTo(fx, fy + len);
    ctx.closePath(); ctx.fill();
  }
}

function drawSparks() {
  for (const p of state.sparks) {
    ctx.globalAlpha = Math.min(1, p.life * 3);
    ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, 3.4, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawSky(bank) {
  const grad = ctx.createLinearGradient(0, 0, 0, H * 0.72);
  grad.addColorStop(0, '#1b1050'); grad.addColorStop(0.45, '#4a2a8f');
  grad.addColorStop(0.78, '#c94f7c'); grad.addColorStop(1, '#ffb84d');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  // Stars, sun and floating islands drift against the bank.
  const rand = rng(42);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 90; i++) {
    const sx = rand() * W, sy = rand() * H * 0.4, r = rand() * 1.7 + 0.4;
    ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(state.time * 0.7 + i));
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
  const sunX = W * 0.72 - bank * W * 0.6, sunY = H * 0.34;
  const sun = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, H * 0.24);
  sun.addColorStop(0, 'rgba(255,243,176,0.95)'); sun.addColorStop(0.35, 'rgba(255,184,77,0.75)');
  sun.addColorStop(1, 'rgba(255,120,90,0)');
  ctx.fillStyle = sun; ctx.beginPath(); ctx.arc(sunX, sunY, H * 0.24, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(sunX, sunY, H * 0.075, 0, 6.29); ctx.fill();
  // Mountain silhouettes in two parallax layers.
  for (const [base, amp, col, shift] of [[0.60, 0.20, '#35206e', 26], [0.66, 0.13, '#241448', 60]]) {
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, H * base);
    const r2 = rng(base * 1000);
    for (let i = 0; i <= 14; i++) {
      ctx.lineTo((i / 14) * W + bank * shift * 8, H * (base - r2() * amp));
      ctx.lineTo(((i + 0.5) / 14) * W + bank * shift * 8, H * base);
    }
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
  }
}

function mixFog(hex, fog) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const fr = 0xc9, fg = 0x6a, fb = 0x8f;   // sunset haze
  const m = (c, f) => Math.round(f + (c - f) * fog);
  return `rgb(${m(r, fr)},${m(g, fg)},${m(b, fb)})`;
}

// --------------------------------------------------------------------- HUD
function panel(x, y, w, h, r = 14) {
  ctx.fillStyle = 'rgba(12,14,34,0.62)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1.5; ctx.stroke();
}
function centerText(text, y, size, color, weight = 900) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, size / 9); ctx.strokeStyle = 'rgba(10,10,28,0.75)';
  ctx.strokeText(text, W / 2, y); ctx.fillStyle = color; ctx.fillText(text, W / 2, y);
}
function fmtTime(t) {
  if (!t) return '--:--.-';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
const ORDINAL = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

function drawHUD() {
  if (state.mode === 'title') return;
  const u = Math.min(W, H * 1.6) / 1280;   // HUD unit, scales with the window
  // Position + lap, top-left.
  panel(18 * u, 16 * u, 252 * u, 118 * u);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = state.place === 1 ? '#ffd94d' : '#fff';
  ctx.font = `900 ${62 * u}px system-ui, sans-serif`;
  ctx.fillText(ORDINAL[state.place - 1], 36 * u, 82 * u);
  ctx.fillStyle = '#cfd8ff'; ctx.font = `700 ${25 * u}px system-ui, sans-serif`;
  ctx.fillText(`LAP ${Math.min(state.lap, LAPS)} / ${LAPS}`, 150 * u, 62 * u);
  ctx.font = `600 ${21 * u}px system-ui, sans-serif`; ctx.fillStyle = '#9fb2e8';
  ctx.fillText(fmtTime(state.raceTime), 150 * u, 96 * u);
  // Gravity arrow, top-center: the one thing you must never miss.
  const flash = state.gravityFlash > 0 ? 1 + Math.sin(state.time * 16) * 0.08 : 1;
  panel(W / 2 - 150 * u, 16 * u, 300 * u, 86 * u);
  ctx.save(); ctx.translate(W / 2, 59 * u); ctx.scale(flash, flash);
  ctx.fillStyle = state.gravity < 0 ? '#7dd7ff' : state.gravity > 0 ? '#ffb84d' : '#b8ffc9';
  ctx.font = `900 ${40 * u}px system-ui, sans-serif`; ctx.textAlign = 'center';
  ctx.fillText(state.gravity < 0 ? '◀◀ GRAVITY' : state.gravity > 0 ? 'GRAVITY ▶▶' : '— LEVEL —', 0, 14 * u);
  ctx.restore();
  // Speed + drift meter, bottom-right.
  panel(W - 286 * u, H - 150 * u, 268 * u, 132 * u);
  ctx.textAlign = 'right'; ctx.fillStyle = state.boostTime > 0 ? '#ffd94d' : '#fff';
  ctx.font = `900 ${58 * u}px system-ui, sans-serif`;
  ctx.fillText(String(Math.round(state.speed / MAX_SPEED * 178)), W - 92 * u, H - 78 * u);
  ctx.font = `700 ${22 * u}px system-ui, sans-serif`; ctx.fillStyle = '#9fb2e8';
  ctx.fillText('km/h', W - 34 * u, H - 78 * u);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath(); ctx.roundRect(W - 262 * u, H - 58 * u, 220 * u, 20 * u, 10 * u); ctx.fill();
  if (state.driftCharge > 0 || state.boostTime > 0) {
    const v = state.boostTime > 0 ? 1 : state.driftCharge;
    ctx.fillStyle = v > 0.8 ? '#ffd94d' : v > 0.45 ? '#ff8a3d' : '#7dd7ff';
    ctx.beginPath(); ctx.roundRect(W - 262 * u, H - 58 * u, 220 * u * v, 20 * u, 10 * u); ctx.fill();
  }
  ctx.textAlign = 'left'; ctx.font = `800 ${19 * u}px system-ui, sans-serif`; ctx.fillStyle = '#cfd8ff';
  ctx.fillText(state.boostTime > 0 ? 'BOOST!' : 'DRIFT', W - 262 * u, H - 68 * u);
  // Item slot, bottom-left.
  panel(18 * u, H - 150 * u, 132 * u, 132 * u);
  ctx.textAlign = 'center'; ctx.font = `800 ${19 * u}px system-ui, sans-serif`; ctx.fillStyle = '#9fb2e8';
  ctx.fillText('ITEM [E]', 84 * u, H - 118 * u);
  if (state.item) {
    drawOrbIcon(84 * u, H - 72 * u, 34 * u, state.item);
    ctx.fillStyle = '#fff'; ctx.font = `900 ${21 * u}px system-ui, sans-serif`;
    ctx.fillText(state.item.toUpperCase(), 84 * u, H - 26 * u);
  } else {
    ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.setLineDash([6, 6]); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(84 * u, H - 72 * u, 32 * u, 0, 6.29); ctx.stroke(); ctx.setLineDash([]);
  }
  const badges = [];
  if (state.shieldTime > 0) badges.push(`SHIELD ${Math.ceil(state.shieldTime)}`);
  if (state.magnetTime > 0) badges.push(`MAGNET ${Math.ceil(state.magnetTime)}`);
  if (state.wallRide) badges.push('WALL RIDE!');
  badges.forEach((b, i) => {
    ctx.font = `900 ${22 * u}px system-ui, sans-serif`;
    const w = ctx.measureText(b).width + 28 * u;
    panel(18 * u, H - 196 * u - i * 46 * u, w, 38 * u, 19 * u);
    ctx.fillStyle = '#ffd94d'; ctx.textAlign = 'left';
    ctx.fillText(b, 32 * u, H - 170 * u - i * 46 * u);
  });
  drawMinimap(u);
  if (state.messageTime > 0 && state.mode !== 'countdown') {
    const a = Math.min(1, state.messageTime * 2);
    ctx.globalAlpha = a;
    centerText(state.message, H * 0.24, Math.min(64, W * 0.05), '#ffd94d');
    ctx.globalAlpha = 1;
  }
  statusEl.textContent = `${ORDINAL[state.place - 1]} place, lap ${state.lap} of ${LAPS}, gravity ${state.gravity}`;
}

function drawOrbIcon(x, y, r, kind) {
  const colors = { boost: '#ffb84d', shield: '#7dd7ff', magnet: '#ff6bd5' };
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.15, x, y, r);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, colors[kind]); g.addColorStop(1, 'rgba(20,16,60,0.9)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#14182b'; ctx.font = `900 ${r * 1.05}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(kind === 'boost' ? '⚡' : kind === 'shield' ? '◆' : '◎', x, y + r * 0.06);
  ctx.textBaseline = 'alphabetic';
}

function drawMinimap(u) {
  const cx = W - 92 * u, cy = 96 * u, R = 68 * u;
  panel(cx - R - 12 * u, cy - R - 12 * u, (R + 12 * u) * 2, (R + 12 * u) * 2, 20 * u);
  ctx.strokeStyle = 'rgba(207,216,255,0.75)'; ctx.lineWidth = 5 * u;
  ctx.beginPath();
  for (let i = 0; i <= 60; i++) {
    const t = (i / 60) * Math.PI * 2;
    const rr = R * (0.78 + 0.22 * Math.sin(t * 3 + 1.2));
    const px = cx + Math.cos(t) * rr, py = cy + Math.sin(t) * rr * 0.82;
    i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.stroke();
  const dot = (dist, color, r) => {
    const t = (wrapZ(track, dist) / track.length) * Math.PI * 2 - Math.PI / 2;
    const rr = R * (0.78 + 0.22 * Math.sin((t + Math.PI / 2) * 3 + 1.2));
    ctx.fillStyle = color; ctx.beginPath();
    ctx.arc(cx + Math.cos(t) * rr, cy + Math.sin(t) * rr * 0.82, r, 0, 6.29); ctx.fill();
  };
  for (const r of state.rivals) dot(r.dist, r.color.body, 5.5 * u);
  dot(state.pos, '#ffffff', 7.5 * u);
  ctx.strokeStyle = '#14182b'; ctx.lineWidth = 2; ctx.stroke();
}

function drawTitle() {
  ctx.fillStyle = 'rgba(10,8,36,0.38)'; ctx.fillRect(0, 0, W, H);
  const u = Math.min(W, H * 1.6) / 1280;
  centerText('GRAVITY-DRIFT', H * 0.20, 92 * u, '#ffd94d');
  centerText('K A R T', H * 0.20 + 88 * u, 92 * u, '#7dd7ff');
  centerText('Gravity flips at every gate. Drift against it. Ride the wall. Win.', H * 0.20 + 152 * u, 30 * u, '#ffffff', 700);
  panel(W / 2 - 330 * u, H * 0.62, 660 * u, 168 * u, 18 * u);
  ctx.fillStyle = '#e8ecff'; ctx.font = `600 ${25 * u}px system-ui, sans-serif`; ctx.textAlign = 'center';
  const lines = [
    '↑ / W accelerate      ← → steer      SPACE + steer = drift',
    'E use item (⚡ boost · ◆ shield · ◎ magnet)      P pause · M mute',
    '3 laps · 7 rivals · the high banked wall charges boost fastest',
  ];
  lines.forEach((l, i) => ctx.fillText(l, W / 2, H * 0.62 + (52 + i * 44) * u));
  const pulse = 1 + Math.sin(state.time * 4) * 0.04;
  ctx.save(); ctx.translate(W / 2, H * 0.90); ctx.scale(pulse, pulse);
  ctx.font = `900 ${40 * u}px system-ui, sans-serif`; ctx.textAlign = 'center';
  ctx.fillStyle = '#14182b';
  ctx.beginPath(); ctx.roundRect(-240 * u, -36 * u, 480 * u, 72 * u, 36 * u);
  ctx.fillStyle = '#ffd94d'; ctx.fill();
  ctx.fillStyle = '#14182b'; ctx.fillText('▶  START RACE', 0, 14 * u);
  ctx.restore();
}

function drawCountdown() {
  const n = Math.ceil(state.countdown);
  centerText(String(n), H * 0.40, Math.min(190, W * 0.16), n === 1 ? '#b8ffc9' : '#ffd94d');
  centerText('On the grid — watch the gravity arrow!', H * 0.40 + Math.min(130, W * 0.11), 32, '#fff', 700);
}

function drawFinish() {
  ctx.fillStyle = 'rgba(10,8,36,0.45)'; ctx.fillRect(0, 0, W, H);
  const u = Math.min(W, H * 1.6) / 1280;
  centerText(state.place === 1 ? '🏆 YOU WIN!' : `FINISH — ${ORDINAL[state.place - 1]}`, H * 0.22, 84 * u, '#ffd94d');
  const rows = [
    { name: 'YOU', time: state.finishTime, color: KART_COLORS[0].body, you: true },
    ...state.rivals.map((r) => ({ name: r.name, time: r.finished ? r.finishTime : 0, color: r.color.body })),
  ].sort((a, b) => (a.time || 1e9) - (b.time || 1e9));
  panel(W / 2 - 280 * u, H * 0.34, 560 * u, (rows.length * 44 + 30) * u, 18 * u);
  rows.forEach((r, i) => {
    const y = H * 0.34 + (48 + i * 44) * u;
    ctx.fillStyle = r.color; ctx.beginPath(); ctx.arc(W / 2 - 225 * u, y - 9 * u, 13 * u, 0, 6.29); ctx.fill();
    ctx.textAlign = 'left'; ctx.font = `${r.you ? 900 : 700} ${27 * u}px system-ui, sans-serif`;
    ctx.fillStyle = r.you ? '#ffd94d' : '#e8ecff';
    ctx.fillText(`${ORDINAL[i]}  ${r.name}`, W / 2 - 195 * u, y);
    ctx.textAlign = 'right'; ctx.fillText(r.time ? fmtTime(r.time) : 'racing…', W / 2 + 230 * u, y);
  });
  centerText(`Best lap ${fmtTime(state.bestLap)}   ·   press R or click to race again`, H * 0.34 + (rows.length * 44 + 84) * u, 27 * u, '#fff', 700);
}

// ------------------------------------------------------------- shot staging
// ?shot=grid|drift|item|finish poses a real race moment for screenshots:
// same renderer, same HUD, deterministic state.
function stageShot(name) {
  resetRace();
  state.mode = 'race'; state.raceTime = 74.2; state.lap = 2; state.lapStart = 38;
  state.speed = MAX_SPEED * 0.82;
  if (name === 'grid') {
    state.mode = 'countdown'; state.countdown = 2.4; state.speed = 0; state.raceTime = 0; state.lap = 1;
    state.pos = track.length - SEG_LEN * 14;
    state.rivals.forEach((r, i) => { r.dist = state.pos + (8 - i) * SEG_LEN * 2.8; });
  } else if (name === 'drift') {
    state.pos = SEG_LEN * 118; state.playerX = -0.72; state.gravity = 1; state.gravityFlash = 1.2;
    state.drifting = true; state.driftCharge = 0.86; state.item = 'boost'; state.place = 3;
    keys.ArrowLeft = true; keys.Space = true;
    state.rivals.forEach((r, i) => { r.dist = playerDist() + (i - 2) * SEG_LEN * 11; });
    for (let i = 0; i < 26; i++) spawnSpark();
    announce('◀◀ DRIFT AGAINST GRAVITY!', 3);
  } else if (name === 'item') {
    state.pos = SEG_LEN * 196; state.playerX = 0.55; state.gravity = -1; state.gravityFlash = 1.2;
    state.shieldTime = 6; state.item = 'magnet'; state.place = 2; state.wallRide = false;
    state.rivals.forEach((r, i) => { r.dist = playerDist() + (i - 1) * SEG_LEN * 10; });
    announce('ITEM: MAGNET — press E', 3);
  } else if (name === 'finish') {
    state.lap = LAPS; state.pos = track.length - SEG_LEN * 9; state.playerX = 0.1;
    state.gravity = 0; state.boostTime = 1; state.place = 1; state.item = 'shield';
    state.rivals.forEach((r, i) => { r.dist = playerDist() - (i + 1) * SEG_LEN * 4; });
    announce('FINAL LAP — FINISH AHEAD!', 3);
  }
  updatePlace();
  if (name === 'drift') state.place = 3;
  if (name === 'item') state.place = 2;
  if (name === 'finish') state.place = 1;
}

const shot = new URLSearchParams(location.search).get('shot');
if (shot) stageShot(shot); else resetRace();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!shot) update(dt);
  else { state.time += dt; if (state.messageTime > 0) state.messageTime -= dt; }
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
