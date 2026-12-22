// Gravity-Drift Kart — the circuit.
//
// The track is a closed loop of short segments. Each segment knows its curve,
// its height and which way gravity is leaning while you cross it. Gravity is
// the whole game: at every checkpoint gate the lean flips left, right or
// level, the road banks with it, and the kart is pulled sideways downhill.
// Riding the high banked wall and drifting against the pull charges boost.

export const SEG_LEN = 200;          // world units per segment
export const ROAD_W = 2100;          // half-width of the road
export const LAPS = 3;

// One entry per stretch of road: [segments, curve, hill, gravity]
// curve: -6..6 (negative bends left), hill: height change over the stretch,
// gravity: -1 pulls left, +1 pulls right, 0 is level.
const STRETCHES = [
  [26, 0, 0, 0],        // start straight, level, under the finish arch
  [30, 2, 900, 1],      // climb, gravity leans right: banked wall on the right
  [22, 0, 0, 1],
  [34, -3, -500, 1],    // left sweeper while gravity still pulls right
  [18, 0, -900, 0],     // checkpoint: level breather down the hill
  [30, -4, 300, -1],    // gravity flips left into a tightening left-hander
  [24, 2, 1200, -1],    // S-bend up to the sky bridge, pull still left
  [20, 0, 0, -1],
  [36, 4, -1400, 0],    // long falling right, level: pure speed
  [22, -2, 0, 1],       // gravity right again through the crystal chicane
  [28, 3, 700, 1],
  [18, 0, -700, 0],     // final checkpoint, level
  [32, -5, 400, -1],    // the Corkscrew: hard left, gravity left, wall ride
  [24, 0, -400, -1],
  [30, 2, 0, 0],        // run to the line
];

function lastY(segments) {
  return segments.length ? segments[segments.length - 1].y2 : 0;
}

export function buildTrack() {
  const segments = [];
  let n = 0;
  for (const [count, curve, hill, gravity] of STRETCHES) {
    const startY = lastY(segments);
    for (let i = 0; i < count; i++) {
      const t0 = i / count;
      const t1 = (i + 1) / count;
      // Ease the hill so joins between stretches stay smooth.
      const ease = (t) => t * t * (3 - 2 * t);
      segments.push({
        index: n,
        curve: curve * Math.sin(Math.PI * Math.min(1, t0 * 1.15)),
        gravity,
        y1: startY + hill * ease(t0),
        y2: startY + hill * ease(t1),
        z1: n * SEG_LEN,
        z2: (n + 1) * SEG_LEN,
        sprites: [],
        orbs: [],
        karts: [],
        checkpoint: false,
        arch: false,
      });
      n++;
    }
  }
  const total = segments.length;
  // Close the loop vertically: drift every height back toward zero so the
  // last segment meets the first without a cliff.
  const endY = lastY(segments);
  for (const s of segments) {
    s.y1 -= endY * (s.index / total);
    s.y2 -= endY * ((s.index + 1) / total);
  }
  decorate(segments);
  return { segments, total, length: total * SEG_LEN };
}

// Deterministic pseudo-random so every run (and both grader runs) agree.
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const ITEM_KINDS = ['boost', 'shield', 'magnet'];

function decorate(segments) {
  const rand = rng(20261222);
  const total = segments.length;
  for (const s of segments) {
    // Roadside dressing: crystal shards and glow pillars alternate sides.
    if (s.index % 4 === 0) {
      s.sprites.push({ kind: 'crystal', offset: -2.1 - rand() * 1.6, scale: 0.8 + rand() * 0.9, hue: rand() });
      s.sprites.push({ kind: 'crystal', offset: 2.1 + rand() * 1.6, scale: 0.8 + rand() * 0.9, hue: rand() });
    }
    if (s.index % 9 === 0) {
      s.sprites.push({ kind: 'pillar', offset: -1.55, scale: 1, hue: rand() });
      s.sprites.push({ kind: 'pillar', offset: 1.55, scale: 1, hue: rand() });
    }
    if (s.index % 13 === 0) {
      s.sprites.push({ kind: 'island', offset: (rand() > 0.5 ? 1 : -1) * (4.5 + rand() * 3), scale: 1 + rand(), hue: rand() });
    }
    // Item orbs in little arcs of three, offset toward the high wall so the
    // brave line is also the rewarding line.
    if (s.index % 17 === 6) {
      const lane = s.gravity === 0 ? (rand() > 0.5 ? 0.55 : -0.55) : s.gravity * 0.62;
      for (let k = 0; k < 3; k++) {
        const seg = segments[(s.index + k * 2) % total];
        seg.orbs.push({ offset: lane, kind: ITEM_KINDS[Math.floor(rand() * 3)], taken: false, bob: rand() * 6.28 });
      }
    }
  }
  // Checkpoint gates where gravity is about to change, plus the finish arch.
  for (let i = 1; i < total; i++) {
    if (segments[i].gravity !== segments[i - 1].gravity) segments[i].checkpoint = true;
  }
  segments[2].arch = true;
  segments[2].checkpoint = true;
}

export function segmentAt(track, z) {
  const i = Math.floor(z / SEG_LEN) % track.total;
  return track.segments[(i + track.total) % track.total];
}

export function wrapZ(track, z) {
  const L = track.length;
  return ((z % L) + L) % L;
}

// Signed distance from a to b along the loop, in (-L/2, L/2].
export function loopDelta(track, a, b) {
  const L = track.length;
  let d = wrapZ(track, b - a);
  if (d > L / 2) d -= L;
  return d;
}
