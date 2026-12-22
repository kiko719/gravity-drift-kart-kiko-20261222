// Canvas-drawn karts, item orbs and roadside scenery. No image files: every
// sprite is vector shapes, so the game ships as a handful of text files and
// stays crisp at any window size.

export const KART_COLORS = [
  { body: '#ffcf3d', dark: '#d99a16', suit: '#2743c7', helmet: '#f4f6ff' },  // you: gold
  { body: '#e8436b', dark: '#b01e46', suit: '#1c1f3a', helmet: '#ffd94d' },
  { body: '#2ec4b6', dark: '#178f83', suit: '#5b2a86', helmet: '#ffffff' },
  { body: '#7b5cff', dark: '#4e33c9', suit: '#ffd94d', helmet: '#14182b' },
  { body: '#ff8a3d', dark: '#c95f14', suit: '#14532d', helmet: '#ffffff' },
  { body: '#4da3ff', dark: '#2563c9', suit: '#e8436b', helmet: '#ffd94d' },
  { body: '#b8e62e', dark: '#7ba317', suit: '#333a5e', helmet: '#14182b' },
  { body: '#ff6bd5', dark: '#c93a9e', suit: '#0f766e', helmet: '#ffffff' },
];

// A kart seen from behind: fat rear tyres, wing, seat, driver with helmet,
// exhausts. `w` is the kart width in pixels; (x, y) is the ground contact.
export function drawKart(ctx, x, y, w, color, tilt = 0, time = 0, hero = false) {
  const h = w * 0.62;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  // Ground shadow.
  ctx.fillStyle = 'rgba(8,8,24,0.35)';
  ctx.beginPath(); ctx.ellipse(0, -h * 0.02, w * 0.52, h * 0.10, 0, 0, 6.29); ctx.fill();
  const tyre = (tx, tw, th) => {
    ctx.fillStyle = '#15172b';
    ctx.beginPath(); ctx.roundRect(tx - tw / 2, -th, tw, th, tw * 0.32); ctx.fill();
    ctx.fillStyle = '#2b2f4d';
    ctx.beginPath(); ctx.roundRect(tx - tw / 2, -th, tw, th * 0.30, tw * 0.32); ctx.fill();
    ctx.fillStyle = '#cfd8ff';
    ctx.beginPath(); ctx.arc(tx, -th * 0.42, tw * 0.20, 0, 6.29); ctx.fill();
    ctx.fillStyle = color.dark;
    ctx.beginPath(); ctx.arc(tx, -th * 0.42, tw * 0.10, 0, 6.29); ctx.fill();
  };
  tyre(-w * 0.40, w * 0.24, h * 0.52);
  tyre(w * 0.40, w * 0.24, h * 0.52);
  tyre(-w * 0.33, w * 0.15, h * 0.34);
  tyre(w * 0.33, w * 0.15, h * 0.34);
  // Chassis and nose.
  ctx.fillStyle = color.dark;
  ctx.beginPath(); ctx.roundRect(-w * 0.34, -h * 0.46, w * 0.68, h * 0.34, w * 0.07); ctx.fill();
  ctx.fillStyle = color.body;
  ctx.beginPath();
  ctx.moveTo(-w * 0.36, -h * 0.30);
  ctx.quadraticCurveTo(-w * 0.38, -h * 0.62, -w * 0.16, -h * 0.64);
  ctx.lineTo(w * 0.16, -h * 0.64);
  ctx.quadraticCurveTo(w * 0.38, -h * 0.62, w * 0.36, -h * 0.30);
  ctx.quadraticCurveTo(0, -h * 0.16, -w * 0.36, -h * 0.30);
  ctx.closePath(); ctx.fill();
  // Racing stripe.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath(); ctx.roundRect(-w * 0.055, -h * 0.64, w * 0.11, h * 0.40, w * 0.03); ctx.fill();
  // Rear wing on struts.
  ctx.fillStyle = color.dark;
  ctx.fillRect(-w * 0.20, -h * 0.86, w * 0.05, h * 0.26);
  ctx.fillRect(w * 0.15, -h * 0.86, w * 0.05, h * 0.26);
  ctx.fillStyle = color.body;
  ctx.beginPath(); ctx.roundRect(-w * 0.44, -h * 1.0, w * 0.88, h * 0.17, w * 0.04); ctx.fill();
  ctx.fillStyle = 'rgba(20,24,43,0.85)';
  ctx.beginPath(); ctx.roundRect(-w * 0.44, -h * 1.0, w * 0.07, h * 0.30, w * 0.02); ctx.fill();
  ctx.beginPath(); ctx.roundRect(w * 0.37, -h * 1.0, w * 0.07, h * 0.30, w * 0.02); ctx.fill();
  // Driver: suit, arms to the wheel, helmet with visor stripe.
  const bob = Math.sin(time * 9) * h * 0.012;
  ctx.fillStyle = color.suit;
  ctx.beginPath(); ctx.roundRect(-w * 0.17, -h * 0.88 + bob, w * 0.34, h * 0.34, w * 0.09); ctx.fill();
  ctx.strokeStyle = color.suit; ctx.lineWidth = w * 0.075; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-w * 0.15, -h * 0.78 + bob); ctx.lineTo(-w * 0.24, -h * 0.60); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(w * 0.15, -h * 0.78 + bob); ctx.lineTo(w * 0.24, -h * 0.60); ctx.stroke();
  ctx.fillStyle = color.helmet;
  ctx.beginPath(); ctx.arc(0, -h * 1.02 + bob, w * 0.155, 0, 6.29); ctx.fill();
  ctx.fillStyle = color.body;
  ctx.beginPath(); ctx.arc(0, -h * 1.02 + bob, w * 0.155, Math.PI * 1.08, Math.PI * 1.92); ctx.fill();
  ctx.fillStyle = '#14182b';
  ctx.beginPath(); ctx.roundRect(-w * 0.13, -h * 1.06 + bob, w * 0.26, h * 0.075, w * 0.03); ctx.fill();
  // Exhausts.
  ctx.fillStyle = '#8b93b8';
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.roundRect(s * w * 0.20 - w * 0.045, -h * 0.30, w * 0.09, h * 0.13, w * 0.03); ctx.fill();
    ctx.fillStyle = '#23263f';
    ctx.beginPath(); ctx.ellipse(s * w * 0.20, -h * 0.185, w * 0.032, h * 0.035, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#8b93b8';
  }
  if (hero) {
    // Number roundel so the player kart reads instantly in screenshots.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(0, -h * 0.40, w * 0.105, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#14182b';
    ctx.font = `900 ${w * 0.15}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('7', 0, -h * 0.39);
    ctx.textBaseline = 'alphabetic';
  }
  ctx.restore();
}

const ORB_COLORS = { boost: '#ffb84d', shield: '#7dd7ff', magnet: '#ff6bd5' };
const ORB_GLYPHS = { boost: '⚡', shield: '◆', magnet: '◎' };

// A floating item orb hovering over the road, with a glow and a ground ring.
export function drawOrb(ctx, orb, seg, time) {
  const { p1 } = seg;
  if (p1.w < 18) return;
  const x = p1.x + orb.offset * p1.w;
  const hover = Math.sin(time * 3 + orb.bob) * p1.w * 0.05;
  const y = p1.y - p1.w * 0.42 + hover;
  const r = Math.min(34, Math.max(4, p1.w * 0.13));
  if (p1.y > 9000) return;
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = Math.max(1, r * 0.12);
  ctx.beginPath(); ctx.ellipse(x, p1.y - 2, r * 1.15, r * 0.32, 0, 0, 6.29); ctx.stroke();
  const glow = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 2.1);
  glow.addColorStop(0, ORB_COLORS[orb.kind] + 'cc');
  glow.addColorStop(1, ORB_COLORS[orb.kind] + '00');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, r * 2.1, 0, 6.29); ctx.fill();
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.15, x, y, r);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.5, ORB_COLORS[orb.kind]); g.addColorStop(1, '#2a1a5e');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.fill();
  if (r > 13) {
    ctx.fillStyle = '#14182b'; ctx.font = `900 ${r * 1.05}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(ORB_GLYPHS[orb.kind], x, y + r * 0.05);
    ctx.textBaseline = 'alphabetic';
  }
}

// Roadside scenery: crystals, glow pillars and floating islands.
export function drawScenery(ctx, spr, seg, W, H) {
  const { p1 } = seg;
  const x = p1.x + spr.offset * p1.w;
  const s = Math.min(215, p1.w * spr.scale);
  if (s < 5 || x < -s * 2 || x > W + s * 2) return;
  if (spr.kind === 'crystal') {
    const hgt = s * 0.85;
    const hue = spr.hue > 0.5 ? '#7dd7ff' : '#ff6bd5';
    ctx.fillStyle = 'rgba(10,10,30,0.30)';
    ctx.beginPath(); ctx.ellipse(x, p1.y, s * 0.30, s * 0.07, 0, 0, 6.29); ctx.fill();
    for (const [dx, hh, ww, lean] of [[0, 1, 0.30, 0.1], [-0.22, 0.62, 0.20, -0.25], [0.24, 0.5, 0.17, 0.3]]) {
      ctx.fillStyle = hue; ctx.globalAlpha = 0.88;
      ctx.beginPath();
      ctx.moveTo(x + dx * s - ww * s * 0.5, p1.y);
      ctx.lineTo(x + dx * s + lean * s * 0.4, p1.y - hgt * hh);
      ctx.lineTo(x + dx * s + ww * s * 0.5, p1.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.moveTo(x + dx * s - ww * s * 0.5, p1.y);
      ctx.lineTo(x + dx * s + lean * s * 0.4, p1.y - hgt * hh);
      ctx.lineTo(x + dx * s, p1.y);
      ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
    }
  } else if (spr.kind === 'pillar') {
    const hgt = s * 1.5, wid = Math.max(2, s * 0.10);
    ctx.fillStyle = '#2b2f4d'; ctx.fillRect(x - wid / 2, p1.y - hgt, wid, hgt);
    const glow = ctx.createRadialGradient(x, p1.y - hgt, 1, x, p1.y - hgt, s * 0.42);
    glow.addColorStop(0, 'rgba(255,217,77,0.95)'); glow.addColorStop(1, 'rgba(255,184,77,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, p1.y - hgt, s * 0.42, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(x, p1.y - hgt, Math.max(2, s * 0.075), 0, 6.29); ctx.fill();
  } else if (spr.kind === 'island') {
    const y = p1.y - s * 1.5;
    ctx.fillStyle = '#3a2a6e';
    ctx.beginPath();
    ctx.moveTo(x - s * 0.9, y); ctx.lineTo(x + s * 0.9, y);
    ctx.lineTo(x + s * 0.25, y + s * 0.55); ctx.lineTo(x - s * 0.1, y + s * 0.8);
    ctx.lineTo(x - s * 0.45, y + s * 0.4);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#1d7a5f';
    ctx.beginPath(); ctx.ellipse(x, y, s * 0.92, s * 0.16, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#ff6bd5';
    ctx.beginPath(); ctx.arc(x + s * 0.3, y - s * 0.22, s * 0.10, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#2b2f4d'; ctx.fillRect(x + s * 0.28, y - s * 0.16, s * 0.04, s * 0.16);
  }
}
