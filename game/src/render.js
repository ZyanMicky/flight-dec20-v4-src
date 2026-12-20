// Aurora Post Odyssey — canvas renderer: day/sunset/night/aurora skies,
// projected islands/rings/towers, lit instruments and the hangar screens.
'use strict';

const VIEW_W = 1280, VIEW_H = 720, FOCAL = 640;

function roundRectPath(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function panel(c, x, y, w, h, fill) {
  roundRectPath(c, x, y, w, h, 14);
  c.fillStyle = fill || 'rgba(4,47,66,0.72)'; c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 1.5; c.stroke();
}
function label(c, text, x, y, size, color, align, weight) {
  c.font = (weight || 700) + ' ' + size + 'px "Trebuchet MS", Verdana, sans-serif';
  c.textAlign = align || 'left'; c.textBaseline = 'middle';
  c.fillStyle = color || '#ffffff'; c.fillText(text, x, y);
}

// Camera projection: world metres -> screen, heading-up chase view.
function makeProjector(state) {
  const p = state.plane;
  const sinH = Math.sin(p.heading), cosH = Math.cos(p.heading);
  const horizon = 318 - p.pitch * 190 - p.bank * 26;
  const camAlt = p.alt + 16;
  return {
    horizon,
    project(x, y, alt) {
      const dx = x - p.x, dy = y - p.y;
      const fwd = dx * sinH + dy * cosH;
      const right = dx * cosH - dy * sinH;
      if (fwd < 6) return null;
      const scale = FOCAL / fwd;
      return { x: VIEW_W / 2 + right * scale, y: horizon + (camAlt - (alt || 0)) * scale,
               scale, fwd, right };
    },
  };
}

function skyKind(state) { return routeById(state.routeId).sky || 'day'; }

// Aurora ribbons: three waving translucent curtains across the night sky.
function drawAurora(c, state, horizon, strength) {
  const bands = [['rgba(52,255,170,', 46], ['rgba(64,200,255,', 92], ['rgba(190,90,255,', 140]];
  bands.forEach(([col, baseY], bi) => {
    c.beginPath();
    for (let x = -40; x <= VIEW_W + 40; x += 32) {
      const y = baseY + Math.sin(x * 0.004 + state.time * 0.35 + bi * 1.7) * 34
                     + Math.sin(x * 0.011 - state.time * 0.22 + bi) * 13;
      x === -40 ? c.moveTo(x, y) : c.lineTo(x, y);
    }
    for (let x = VIEW_W + 40; x >= -40; x -= 32) {
      const y = baseY + 96 + bi * 26 + Math.sin(x * 0.004 + state.time * 0.35 + bi * 1.7) * 34;
      c.lineTo(x, y);
    }
    c.closePath();
    const g = c.createLinearGradient(0, baseY - 30, 0, baseY + 150);
    g.addColorStop(0, col + (0.42 * strength) + ')'); g.addColorStop(1, col + '0)');
    c.fillStyle = g; c.fill();
  });
}
function drawStars(c, state, horizon) {
  const rand = mulberry32(4242);
  for (let i = 0; i < 150; i++) {
    const x = rand() * VIEW_W, y = rand() * Math.max(60, horizon - 30);
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(state.time * 1.6 + i * 1.31));
    c.fillStyle = 'rgba(255,255,255,' + tw.toFixed(2) + ')';
    c.beginPath(); c.arc(x, y, rand() < 0.12 ? 2.1 : 1.2, 0, Math.PI * 2); c.fill();
  }
  // crescent moon, upper left
  c.fillStyle = '#fdf6d8'; c.beginPath(); c.arc(150, 84, 27, 0, Math.PI * 2); c.fill();
  c.fillStyle = 'rgba(16,18,54,0.92)'; c.beginPath(); c.arc(164, 76, 23, 0, Math.PI * 2); c.fill();
}

function drawSkyAndSea(c, state, proj) {
  const inStorm = !!state.inStorm, kind = skyKind(state);
  const sky = c.createLinearGradient(0, 0, 0, proj.horizon + 60);
  if (kind === 'aurora') { sky.addColorStop(0, '#0b1038'); sky.addColorStop(0.6, '#1d2a6b'); sky.addColorStop(1, '#2b5f7a'); }
  else if (kind === 'night') { sky.addColorStop(0, '#0a1230'); sky.addColorStop(0.65, '#1b2f5e'); sky.addColorStop(1, '#38618a'); }
  else if (kind === 'sunset') { sky.addColorStop(0, '#3b2a6e'); sky.addColorStop(0.45, '#c94f7c'); sky.addColorStop(0.8, '#ff8c42'); sky.addColorStop(1, '#ffd97a'); }
  else if (inStorm) { sky.addColorStop(0, '#33566b'); sky.addColorStop(1, '#7fa3b0'); }
  else { sky.addColorStop(0, '#19b8d6'); sky.addColorStop(0.55, '#63e2e8'); sky.addColorStop(1, '#d8fbec'); }
  c.fillStyle = sky; c.fillRect(0, 0, VIEW_W, VIEW_H);
  if (kind === 'night' || kind === 'aurora') drawStars(c, state, proj.horizon);
  if (kind === 'aurora') drawAurora(c, state, proj.horizon, inStorm ? 0.75 : 1);
  if (kind === 'sunset') { // low ember sun on the horizon + glitter path
    const sun = c.createRadialGradient(880, proj.horizon - 46, 8, 880, proj.horizon - 46, 260);
    sun.addColorStop(0, 'rgba(255,230,160,0.98)'); sun.addColorStop(0.3, 'rgba(255,150,80,0.55)');
    sun.addColorStop(1, 'rgba(255,120,80,0)');
    c.fillStyle = sun; c.fillRect(560, 0, 640, proj.horizon + 80);
    c.fillStyle = '#ffe9a8'; c.beginPath(); c.arc(880, proj.horizon - 46, 46, 0, Math.PI * 2); c.fill();
  } else if (kind === 'day' && !inStorm) {
    const sun = c.createRadialGradient(1085, 92, 8, 1085, 92, 150);
    sun.addColorStop(0, 'rgba(255,246,190,0.95)'); sun.addColorStop(0.25, 'rgba(255,224,130,0.55)');
    sun.addColorStop(1, 'rgba(255,224,130,0)');
    c.fillStyle = sun; c.fillRect(900, 0, 380, 280);
    c.fillStyle = '#fff3b0'; c.beginPath(); c.arc(1085, 92, 34, 0, Math.PI * 2); c.fill();
  }
  const sea = c.createLinearGradient(0, proj.horizon, 0, VIEW_H);
  if (kind === 'aurora' || kind === 'night') { sea.addColorStop(0, '#14486e'); sea.addColorStop(0.45, '#0d3358'); sea.addColorStop(1, '#081f3d'); }
  else if (kind === 'sunset') { sea.addColorStop(0, '#e8875a'); sea.addColorStop(0.35, '#9c4a72'); sea.addColorStop(1, '#2c2a5e'); }
  else if (inStorm) { sea.addColorStop(0, '#1d5b6b'); sea.addColorStop(1, '#0d3747'); }
  else { sea.addColorStop(0, '#12c2b8'); sea.addColorStop(0.4, '#0799b8'); sea.addColorStop(1, '#046b96'); }
  c.fillStyle = sea; c.fillRect(0, proj.horizon, VIEW_W, VIEW_H - proj.horizon);
  // Moving sparkle bands sell the forward speed over open water.
  c.save(); c.beginPath(); c.rect(0, proj.horizon, VIEW_W, VIEW_H - proj.horizon); c.clip();
  const drift = (state.time * (6 + state.plane.speed * 0.55)) % 64;
  for (let row = 0; row < 12; row++) {
    const y = proj.horizon + 14 + row * row * 4.6 + drift * (0.4 + row * 0.16);
    if (y > VIEW_H) continue;
    c.strokeStyle = 'rgba(255,255,255,' + (0.05 + row * 0.016) + ')';
    c.lineWidth = 1 + row * 0.35; c.beginPath();
    for (let x = -40; x < VIEW_W + 40; x += 90) {
      const wob = Math.sin((x + row * 137 + state.time * 40) * 0.02) * 7;
      c.moveTo(x + wob, y); c.lineTo(x + 42 + wob, y);
    }
    c.stroke();
  }
  c.restore();
}

function drawCloud(c, x, y, s, dark) {
  c.fillStyle = dark ? 'rgba(52,72,88,0.92)' : 'rgba(255,255,255,0.92)';
  for (const [ox, oy, r] of [[0, 0, 46], [-44, 8, 34], [46, 9, 36], [-16, -16, 32], [22, -13, 30]]) {
    c.beginPath(); c.ellipse(x + ox * s, y + oy * s, r * s, r * 0.52 * s, 0, 0, Math.PI * 2); c.fill();
  }
  c.fillStyle = dark ? 'rgba(30,45,58,0.55)' : 'rgba(170,230,240,0.5)';
  c.beginPath(); c.ellipse(x, y + 17 * s, 62 * s, 15 * s, 0, 0, Math.PI * 2); c.fill();
}

function drawIsland(c, isl, pt) {
  const rx = isl.r * pt.scale, ry = rx * 0.30;
  if (rx < 3) return;
  c.fillStyle = 'rgba(64,224,208,0.5)';
  c.beginPath(); c.ellipse(pt.x, pt.y, rx * 1.28, ry * 1.3, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#f7dc9a';
  c.beginPath(); c.ellipse(pt.x, pt.y, rx, ry, 0, 0, Math.PI * 2); c.fill();
  const green = isl.hue > 0.5 ? '#2fbf71' : '#27ae60';
  c.fillStyle = green;
  c.beginPath(); c.ellipse(pt.x, pt.y - ry * 0.16, rx * 0.8, ry * 0.78, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = 'rgba(20,120,70,0.55)';
  c.beginPath(); c.ellipse(pt.x - rx * 0.2, pt.y - ry * 0.3, rx * 0.42, ry * 0.42, 0, 0, Math.PI * 2); c.fill();
  if (rx > 26) { // palm crowns + village roofs, seeded per island
    const rand = mulberry32(Math.floor(isl.x * 3 + isl.y * 7 + isl.r));
    for (let i = 0; i < isl.palms; i++) {
      const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * 0.72;
      const px = pt.x + Math.cos(a) * rx * d, py = pt.y - ry * 0.16 + Math.sin(a) * ry * d;
      const s = Math.max(2, rx * 0.045);
      c.strokeStyle = '#7a4a21'; c.lineWidth = Math.max(1, s * 0.22);
      c.beginPath(); c.moveTo(px, py); c.lineTo(px + s * 0.3, py - s * 1.5); c.stroke();
      c.fillStyle = '#16a34a';
      c.beginPath(); c.ellipse(px + s * 0.3, py - s * 1.7, s * 1.15, s * 0.42, -0.3, 0, Math.PI * 2); c.fill();
    }
    if (isl.village) for (let i = 0; i < 7; i++) {
      const hx = pt.x + (rand() - 0.5) * rx * 0.9, hy = pt.y + (rand() - 0.5) * ry * 0.7;
      const s = Math.max(3, rx * 0.05);
      c.fillStyle = '#fff7e6'; c.fillRect(hx - s / 2, hy - s * 0.4, s, s * 0.7);
      c.fillStyle = i % 2 ? '#ef476f' : '#fb8500';
      c.beginPath(); c.moveTo(hx - s * 0.65, hy - s * 0.4); c.lineTo(hx, hy - s); c.lineTo(hx + s * 0.65, hy - s * 0.4); c.fill();
    }
  }
}

function drawRunway(c, state, proj) {
  const corners = [[-23, -170], [23, -170], [23, 170], [-23, 170]]
    .map(([x, y]) => proj.project(HOME_RUNWAY.x + x, HOME_RUNWAY.y + y, 1));
  if (corners.some(p => !p)) return;
  c.beginPath(); corners.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)); c.closePath();
  c.fillStyle = '#3d4a55'; c.fill();
  c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.stroke();
  for (let i = -3; i <= 3; i++) {
    const a = proj.project(0, i * 44 - 12, 1), b = proj.project(0, i * 44 + 12, 1);
    if (!a || !b) continue;
    c.strokeStyle = '#ffd60a'; c.lineWidth = Math.max(1, 3.2 * a.scale);
    c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
  }
}

function drawObjective(c, state, obj, proj, isNext) {
  const pt = proj.project(obj.x, obj.y, obj.alt);
  if (!pt) return;
  const pulse = 1 + Math.sin(state.time * 4.2) * 0.07;
  if (obj.kind === 'ring' || obj.kind === 'bossring') {
    const aurora = obj.kind === 'bossring';
    const r = obj.radius * pt.scale * pulse;
    if (r < 2) return;
    c.save(); c.translate(pt.x, pt.y);
    c.strokeStyle = obj.done ? 'rgba(120,255,190,0.5)'
      : aurora ? (isNext ? '#c084fc' : 'rgba(192,132,252,0.6)')
      : isNext ? '#ffd60a' : 'rgba(255,214,10,0.55)';
    c.lineWidth = Math.max(2, r * 0.13);
    c.shadowColor = aurora ? '#a855f7' : '#ffb703'; c.shadowBlur = isNext ? 26 : 6;
    c.beginPath(); c.ellipse(0, 0, r, r * 0.96, 0, 0, Math.PI * 2); c.stroke();
    c.shadowBlur = 0;
    c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = Math.max(1, r * 0.045);
    c.beginPath(); c.ellipse(0, 0, r * 0.88, r * 0.85, 0, 0, Math.PI * 2); c.stroke();
    for (let i = 0; i < 8; i++) { // chevron lamps around the hoop
      const a = i / 8 * Math.PI * 2 + state.time * 0.7;
      c.fillStyle = aurora ? (i % 2 ? '#34ffaa' : '#40c8ff') : i % 2 ? '#ef476f' : '#ffffff';
      c.beginPath(); c.arc(Math.cos(a) * r, Math.sin(a) * r * 0.96, Math.max(1.6, r * 0.07), 0, Math.PI * 2); c.fill();
    }
    c.restore();
    if (aurora && r > 14) label(c, '⛈ AURORA RING', pt.x, pt.y + r + 20, Math.max(13, r * 0.3), '#e9d5ff', 'center', 900);
  } else if (obj.kind === 'pad') {
    const rx = obj.radius * pt.scale * pulse, ry = rx * 0.3;
    if (rx < 3) return;
    c.fillStyle = obj.done ? 'rgba(46,204,113,0.75)' : 'rgba(251,133,0,0.88)';
    c.beginPath(); c.ellipse(pt.x, pt.y, rx, ry, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#ffffff'; c.lineWidth = Math.max(1.5, rx * 0.06);
    c.beginPath(); c.ellipse(pt.x, pt.y, rx * 0.72, ry * 0.72, 0, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.ellipse(pt.x, pt.y, rx * 0.4, ry * 0.4, 0, 0, Math.PI * 2); c.stroke();
    label(c, '▣', pt.x, pt.y - ry - 12, Math.max(13, rx * 0.4), '#ffffff', 'center', 900);
    const beam = proj.project(obj.x, obj.y, 150);
    if (beam && isNext) {
      c.strokeStyle = 'rgba(255,180,60,0.5)'; c.lineWidth = Math.max(2, rx * 0.08);
      c.setLineDash([8, 9]); c.beginPath(); c.moveTo(pt.x, pt.y); c.lineTo(beam.x, beam.y); c.stroke(); c.setLineDash([]);
    }
  } else { // rescue beacon: raft, flare column, waving castaway
    const s = Math.max(0.4, pt.scale);
    c.fillStyle = '#8a5a2b';
    c.beginPath(); c.ellipse(pt.x, pt.y, 30 * s, 9 * s, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ef476f';
    c.beginPath(); c.ellipse(pt.x, pt.y - 3 * s, 20 * s, 6 * s, 0, 0, Math.PI * 2); c.fill();
    const top = proj.project(obj.x, obj.y, 170);
    if (top) {
      const grad = c.createLinearGradient(pt.x, pt.y, top.x, top.y);
      grad.addColorStop(0, 'rgba(255,71,111,0.75)'); grad.addColorStop(1, 'rgba(255,71,111,0)');
      c.strokeStyle = grad; c.lineWidth = Math.max(2, 9 * s);
      c.beginPath(); c.moveTo(pt.x, pt.y - 6 * s); c.lineTo(top.x, top.y); c.stroke();
    }
    if (s > 0.55) {
      label(c, '✚ RESCUE', pt.x, pt.y - 34 * s, Math.max(13, 17 * s), '#ffffff', 'center', 900);
      c.strokeStyle = '#ffffff'; c.lineWidth = Math.max(1.5, 2.4 * s);
      const wave = Math.sin(state.time * 7) * 6 * s;
      c.beginPath(); c.moveTo(pt.x, pt.y - 8 * s); c.lineTo(pt.x, pt.y - 22 * s);
      c.moveTo(pt.x, pt.y - 18 * s); c.lineTo(pt.x + 9 * s, pt.y - 26 * s + wave); c.stroke();
      c.fillStyle = '#ffd9a0'; c.beginPath(); c.arc(pt.x, pt.y - 26 * s, 4.4 * s, 0, Math.PI * 2); c.fill();
    }
  }
  if (isNext && pt.fwd > 60) {
    label(c, Math.round(pt.fwd) + ' m', pt.x, pt.y - Math.max(34, obj.radius * pt.scale) - 16,
          19, '#ffffff', 'center', 900);
  }
}

function drawTower(c, state, tower, proj) {
  const base = proj.project(tower.x, tower.y, 0), top = proj.project(tower.x, tower.y, tower.h);
  if (!base || !top) return;
  const w = Math.max(1.5, 13 * base.scale);
  c.strokeStyle = '#5b3a29'; c.lineWidth = Math.max(1, 2.2 * base.scale);
  c.beginPath();
  c.moveTo(base.x - w, base.y); c.lineTo(top.x, top.y); c.lineTo(base.x + w, base.y);
  c.moveTo(base.x - w * 0.55, (base.y + top.y) / 2); c.lineTo(base.x + w * 0.55, (base.y + top.y) / 2);
  c.moveTo(base.x - w * 0.78, base.y * 0.75 + top.y * 0.25); c.lineTo(base.x + w * 0.78, base.y * 0.75 + top.y * 0.25);
  c.stroke();
  const lit = Math.sin(state.time * 2.4 + tower.blink) > 0.2;
  c.fillStyle = lit ? '#ff2e4d' : '#7a1020';
  c.shadowColor = '#ff2e4d'; c.shadowBlur = lit ? 16 : 0;
  c.beginPath(); c.arc(top.x, top.y, Math.max(2.4, 5 * base.scale), 0, Math.PI * 2); c.fill();
  c.shadowBlur = 0;
  label(c, '⚠', top.x, top.y - 18 * base.scale - 8, Math.max(11, 15 * base.scale), '#ffe08a', 'center', 900);
}

function drawBird(c, state, bird, proj) {
  const pt = proj.project(bird.x, bird.y, bird.alt);
  if (!pt || pt.scale < 0.12) return;
  const s = Math.min(2.4, pt.scale), flap = Math.sin(bird.flap) * 9 * s;
  c.strokeStyle = '#ffffff'; c.lineWidth = Math.max(1.4, 2.6 * s); c.lineCap = 'round';
  c.beginPath();
  c.moveTo(pt.x - 15 * s, pt.y - flap); c.quadraticCurveTo(pt.x - 5 * s, pt.y + 3 * s, pt.x, pt.y);
  c.quadraticCurveTo(pt.x + 5 * s, pt.y + 3 * s, pt.x + 15 * s, pt.y - flap);
  c.stroke(); c.lineCap = 'butt';
  c.fillStyle = '#fb8500'; c.beginPath(); c.arc(pt.x, pt.y, Math.max(1.6, 3 * s), 0, Math.PI * 2); c.fill();
}

function drawStormCell(c, state, storm, proj) {
  const base = proj.project(storm.x, storm.y, 0), top = proj.project(storm.x, storm.y, 330);
  if (!base || !top) return;
  const w = storm.r * base.scale;
  if (w < 8) return;
  const grad = c.createLinearGradient(0, top.y, 0, base.y);
  if (storm.maxHp) { grad.addColorStop(0, 'rgba(26,14,64,0.95)'); grad.addColorStop(1, 'rgba(88,40,140,0.55)'); }
  else { grad.addColorStop(0, 'rgba(38,58,78,0.88)'); grad.addColorStop(1, 'rgba(90,130,150,0.30)'); }
  c.fillStyle = grad;
  c.beginPath(); c.ellipse(base.x, (top.y + base.y) / 2, w * 0.72, (base.y - top.y) / 2, 0, 0, Math.PI * 2); c.fill();
  if (storm.maxHp) { c.strokeStyle = 'rgba(192,132,252,0.8)'; c.lineWidth = 3; c.stroke(); }
  drawCloud(c, top.x, top.y + 16 * base.scale, Math.min(3.2, w / 95), true);
  c.strokeStyle = 'rgba(200,230,255,0.55)'; c.lineWidth = 1.4;
  const rand = mulberry32(Math.floor(storm.phase * 8) + 99);
  c.beginPath();
  for (let i = 0; i < Math.min(46, w / 3); i++) {
    const rx = base.x + (rand() - 0.5) * w * 1.25, ry = top.y + rand() * (base.y - top.y);
    c.moveTo(rx, ry); c.lineTo(rx - 5, ry + 15);
  }
  c.stroke();
  if (Math.sin(storm.phase * 2.7) > 0.93) { // lightning fork
    c.strokeStyle = '#fff7ae'; c.lineWidth = 3; c.beginPath();
    let lx = top.x, ly = top.y + 24;
    c.moveTo(lx, ly);
    for (let i = 0; i < 5; i++) { lx += (rand() - 0.5) * 44; ly += (base.y - top.y) / 5; c.lineTo(lx, ly); }
    c.stroke();
  }
  if (storm.maxHp) { // the boss stares back: two burning eyes in the cloud
    const eyeY = top.y + (base.y - top.y) * 0.34, eyeDx = w * 0.2;
    for (const side of [-1, 1]) {
      c.fillStyle = '#ff2e4d'; c.shadowColor = '#ff2e4d'; c.shadowBlur = 22;
      c.beginPath(); c.ellipse(base.x + side * eyeDx, eyeY, Math.max(4, w * 0.055), Math.max(3, w * 0.03), side * 0.35, 0, Math.PI * 2); c.fill();
    }
    c.shadowBlur = 0;
    label(c, '⛈ ' + storm.name + ' — STORM BOSS', base.x, top.y + (base.y - top.y) * 0.58,
          Math.max(15, Math.min(24, w * 0.15)), '#ffb3c1', 'center', 900);
  } else {
    label(c, '⛈ STORM', base.x, top.y - 26, Math.max(13, Math.min(24, w * 0.16)), '#ffffff', 'center', 900);
  }
}

function drawCrate(c, crate, proj) {
  const pt = proj.project(crate.x, crate.y, crate.alt);
  if (!pt) return;
  const s = Math.max(3, 15 * pt.scale);
  c.fillStyle = '#b07a3f'; c.fillRect(pt.x - s / 2, pt.y - s / 2, s, s);
  c.strokeStyle = '#6e4517'; c.lineWidth = Math.max(1, s * 0.09);
  c.strokeRect(pt.x - s / 2, pt.y - s / 2, s, s);
  c.beginPath(); c.moveTo(pt.x - s / 2, pt.y - s / 2); c.lineTo(pt.x + s / 2, pt.y + s / 2);
  c.moveTo(pt.x + s / 2, pt.y - s / 2); c.lineTo(pt.x - s / 2, pt.y + s / 2); c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.8)';
  c.beginPath(); c.arc(pt.x, pt.y - s * 0.95, s * 0.72, Math.PI, 0); c.stroke();
  c.beginPath(); c.moveTo(pt.x - s * 0.72, pt.y - s * 0.95); c.lineTo(pt.x, pt.y - s * 0.5);
  c.moveTo(pt.x + s * 0.72, pt.y - s * 0.95); c.lineTo(pt.x, pt.y - s * 0.5); c.stroke();
}

// The hero seaplane, chase view: big coral wings, twin pontoons, lit cockpit.
function drawChasePlane(c, state, cx, cy, size) {
  const spec = planeById(state.planeId), p = state.plane;
  c.save(); c.translate(cx, cy); c.rotate(p.bank * 0.55); c.scale(size, size);
  // spray / wake shadow on the water far below reads as altitude
  c.fillStyle = 'rgba(3,60,80,0.28)';
  c.beginPath(); c.ellipse(0, 118 - Math.min(60, p.alt * 0.22), 120, 13, 0, 0, Math.PI * 2); c.fill();
  // main wing with coral tips and navigation lights
  const wingGrad = c.createLinearGradient(-190, 0, 190, 0);
  wingGrad.addColorStop(0, spec.trim); wingGrad.addColorStop(0.18, spec.wing);
  wingGrad.addColorStop(0.5, spec.body); wingGrad.addColorStop(0.82, spec.wing); wingGrad.addColorStop(1, spec.trim);
  c.fillStyle = wingGrad;
  c.beginPath();
  c.moveTo(-198, 10); c.quadraticCurveTo(-130, -22, -36, -18); c.lineTo(36, -18);
  c.quadraticCurveTo(130, -22, 198, 10); c.quadraticCurveTo(130, 30, 32, 22);
  c.lineTo(-32, 22); c.quadraticCurveTo(-130, 30, -198, 10); c.fill();
  for (const side of [-1, 1]) { // engine nacelles under the wing
    c.fillStyle = spec.trim;
    c.beginPath(); c.ellipse(side * 96, 16, 17, 24, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffd60a';
    c.beginPath(); c.arc(side * 96, 34, 6, 0, Math.PI * 2); c.fill();
  }
  c.strokeStyle = 'rgba(4,47,66,0.35)'; c.lineWidth = 2; c.stroke();
  c.fillStyle = '#ff2e4d'; c.beginPath(); c.arc(-192, 5, 6, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#2eff8f'; c.beginPath(); c.arc(192, 5, 6, 0, Math.PI * 2); c.fill();
  // tailplane + fin
  c.fillStyle = spec.trim;
  c.beginPath(); c.moveTo(-72, 58); c.quadraticCurveTo(0, 44, 72, 58);
  c.quadraticCurveTo(0, 70, -72, 58); c.fill();
  c.beginPath(); c.moveTo(-7, 62); c.lineTo(0, 6); c.lineTo(10, 62); c.closePath();
  c.fillStyle = spec.body; c.fill();
  label(c, '✉', 1, 44, 17, '#ffffff', 'center', 900);
  // fuselage, tapered toward the viewer
  const bodyGrad = c.createLinearGradient(-34, 0, 34, 0);
  bodyGrad.addColorStop(0, spec.trim); bodyGrad.addColorStop(0.5, spec.body); bodyGrad.addColorStop(1, spec.trim);
  c.fillStyle = bodyGrad;
  c.beginPath();
  c.moveTo(-25, -38); c.quadraticCurveTo(-36, 22, -17, 66); c.quadraticCurveTo(0, 76, 17, 66);
  c.quadraticCurveTo(36, 22, 25, -38); c.quadraticCurveTo(0, -54, -25, -38); c.fill();
  c.strokeStyle = 'rgba(4,47,66,0.4)'; c.stroke();
  // glass canopy with pilot silhouette and a bright glint
  c.fillStyle = '#bdeffb';
  c.beginPath(); c.ellipse(0, -22, 19, 25, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#f4a261'; c.beginPath(); c.arc(0, -16, 9, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#264653'; c.beginPath(); c.arc(0, -21, 9.5, Math.PI, 0); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.85)';
  c.beginPath(); c.ellipse(-7, -34, 5, 11, -0.4, 0, Math.PI * 2); c.fill();
  // mail sacks strapped behind the cockpit
  c.fillStyle = '#f7dc9a';
  c.beginPath(); c.ellipse(-15, 30, 13, 10, 0.3, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.ellipse(15, 30, 13, 10, -0.3, 0, Math.PI * 2); c.fill();
  label(c, '✉', -15, 31, 13, '#b07a3f', 'center', 900);
  label(c, '✉', 15, 31, 13, '#b07a3f', 'center', 900);
  // pontoons on struts
  for (const side of [-1, 1]) {
    c.strokeStyle = '#264653'; c.lineWidth = 5;
    c.beginPath(); c.moveTo(side * 22, 34); c.lineTo(side * 62, 66);
    c.moveTo(side * 40, 8); c.lineTo(side * 62, 66); c.stroke();
    c.fillStyle = spec.trim;
    c.beginPath(); c.ellipse(side * 64, 76, 15, 34, side * 0.1, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.5)';
    c.beginPath(); c.ellipse(side * 59, 62, 5, 17, side * 0.1, 0, Math.PI * 2); c.fill();
  }
  // spinning prop arc peeking over the nose
  const prop = state.time * (14 + p.throttle * 46);
  c.strokeStyle = 'rgba(255,255,255,0.4)'; c.lineWidth = 4;
  c.beginPath(); c.arc(0, -52, 44, prop, prop + 2.2); c.stroke();
  c.beginPath(); c.arc(0, -52, 44, prop + Math.PI, prop + Math.PI + 2.2); c.stroke();
  c.restore();
}

// Side profile for the cover and hangar cards — clean, big, unmistakable.
function drawSidePlane(c, spec, cx, cy, size, propPhase) {
  c.save(); c.translate(cx, cy); c.scale(size, size);
  c.fillStyle = 'rgba(3,60,80,0.22)';
  c.beginPath(); c.ellipse(0, 74, 190, 13, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = spec.trim; // tail fin + rudder
  c.beginPath(); c.moveTo(-168, -6); c.lineTo(-196, -58); c.lineTo(-158, -60);
  c.lineTo(-128, -14); c.closePath(); c.fill();
  label(c, '✉', -166, -36, 22, '#ffffff', 'center', 900);
  c.beginPath(); c.moveTo(-182, 8); c.lineTo(-128, 2); c.lineTo(-122, 18); c.lineTo(-176, 20); c.fill();
  const bodyGrad = c.createLinearGradient(0, -44, 0, 34);
  bodyGrad.addColorStop(0, spec.wing); bodyGrad.addColorStop(0.45, spec.body); bodyGrad.addColorStop(1, spec.trim);
  c.fillStyle = bodyGrad; // fuselage
  c.beginPath();
  c.moveTo(-186, 4); c.quadraticCurveTo(-90, -34, 40, -36); c.quadraticCurveTo(150, -34, 188, -6);
  c.quadraticCurveTo(196, 14, 150, 26); c.quadraticCurveTo(20, 40, -110, 30);
  c.quadraticCurveTo(-178, 24, -186, 4); c.fill();
  c.strokeStyle = 'rgba(4,47,66,0.35)'; c.lineWidth = 2.4; c.stroke();
  c.fillStyle = spec.wing; // high wing, behind the canopy
  c.beginPath(); c.moveTo(-30, -34); c.quadraticCurveTo(18, -72, 78, -70);
  c.quadraticCurveTo(44, -44, -2, -28); c.closePath(); c.fill();
  c.strokeStyle = 'rgba(4,47,66,0.3)'; c.lineWidth = 2; c.stroke();
  c.fillStyle = spec.trim;
  c.beginPath(); c.moveTo(58, -71); c.lineTo(80, -70); c.lineTo(66, -56); c.lineTo(48, -58); c.closePath(); c.fill();
  c.fillStyle = '#bdeffb'; // canopy + windows
  c.beginPath(); c.ellipse(74, -32, 40, 18, -0.06, Math.PI, 0); c.fill();
  c.strokeStyle = 'rgba(4,47,66,0.35)'; c.stroke();
  c.fillStyle = '#f4a261'; c.beginPath(); c.arc(80, -34, 10, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#264653'; c.beginPath(); c.arc(80, -40, 10.5, Math.PI, 0); c.fill();
  for (let i = 0; i < 4; i++) {
    c.fillStyle = '#dff7ff';
    c.beginPath(); c.ellipse(-38 + i * 34, -12, 10, 8, 0, 0, Math.PI * 2); c.fill();
  }
  for (const px of [-52, 96]) { // pontoons
    c.strokeStyle = '#264653'; c.lineWidth = 6;
    c.beginPath(); c.moveTo(px - 8, 28); c.lineTo(px, 58); c.moveTo(px + 30, 26); c.lineTo(px + 8, 58); c.stroke();
    c.fillStyle = spec.trim;
    c.beginPath(); c.ellipse(px + 4, 66, 62, 13, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.45)';
    c.beginPath(); c.ellipse(px - 8, 60, 34, 5, 0, 0, Math.PI * 2); c.fill();
  }
  const a = propPhase || 0; // prop disc + spinner
  c.strokeStyle = 'rgba(38,70,83,0.35)'; c.lineWidth = 7;
  c.beginPath(); c.ellipse(200, -4, 10, 62, 0, 0, Math.PI * 2); c.stroke();
  c.strokeStyle = '#264653'; c.lineWidth = 8; c.lineCap = 'round';
  c.beginPath();
  c.moveTo(200, -4); c.lineTo(200 + Math.sin(a) * 9, -4 - Math.cos(a) * 58);
  c.moveTo(200, -4); c.lineTo(200 - Math.sin(a) * 9, -4 + Math.cos(a) * 58);
  c.stroke(); c.lineCap = 'butt';
  c.fillStyle = '#ffd60a'; c.beginPath(); c.arc(196, -4, 11, 0, Math.PI * 2); c.fill();
  label(c, spec.name.toUpperCase(), -6, 14, 19, '#ffffff', 'center', 900);
  c.restore();
}

function drawScene(c, state) {
  const proj = makeProjector(state);
  drawSkyAndSea(c, state, proj);
  const items = [];
  const push = (x, y, alt, draw) => {
    const pt = proj.project(x, y, alt);
    if (pt) items.push({ fwd: pt.fwd, draw: () => draw(pt) });
  };
  for (const isl of state.world.islands) push(isl.x, isl.y, 0, pt => drawIsland(c, isl, pt));
  push(HOME_RUNWAY.x, HOME_RUNWAY.y, 0, () => drawRunway(c, state, proj));
  for (const t of state.world.towers) push(t.x, t.y, 0, () => drawTower(c, state, t, proj));
  state.world.objectives.forEach((obj, i) =>
    push(obj.x, obj.y, obj.alt, () => drawObjective(c, state, obj, proj, i === state.nextObjective)));
  for (const s of state.world.storms) push(s.x, s.y, 0, () => drawStormCell(c, state, s, proj));
  for (const b of state.world.birds) push(b.x, b.y, b.alt, () => drawBird(c, state, b, proj));
  for (const crate of state.crates) push(crate.x, crate.y, crate.alt, () => drawCrate(c, crate, proj));
  items.sort((a, b) => b.fwd - a.fwd).forEach(it => it.draw());
  for (const cloud of state.world.clouds) {
    const pt = proj.project(cloud.x, cloud.y, cloud.alt);
    if (pt && pt.fwd > 750) drawCloud(c, pt.x, pt.y, Math.min(1.25, pt.scale * 1.5) * cloud.scale, state.inStorm);
  }
  if (state.inStorm) { // rain streaks across the canopy
    c.strokeStyle = 'rgba(220,240,255,0.5)'; c.lineWidth = 1.6; c.beginPath();
    const rand = mulberry32(Math.floor(state.time * 14) + 7);
    for (let i = 0; i < 90; i++) {
      const x = rand() * VIEW_W, y = rand() * VIEW_H;
      c.moveTo(x, y); c.lineTo(x - 9, y + 26);
    }
    c.stroke();
  }
  const bob = Math.sin(state.time * 2.1) * 4;
  drawChasePlane(c, state, VIEW_W / 2, 486 + bob - state.plane.pitch * 36, 1.28);
  if (state.flash > 0) {
    c.fillStyle = 'rgba(255,240,170,' + Math.min(0.35, state.flash) + ')';
    c.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}

function drawDial(c, cx, cy, r, frac, title, value, unit, color) {
  c.fillStyle = 'rgba(4,47,66,0.78)';
  c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 2; c.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
    c.strokeStyle = i > 8 ? '#ff5964' : '#cfeef5'; c.lineWidth = i % 5 === 0 ? 3 : 1.6;
    c.beginPath();
    c.moveTo(cx + Math.cos(a) * (r - 9), cy + Math.sin(a) * (r - 9));
    c.lineTo(cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3)); c.stroke();
  }
  const a = Math.PI * 0.75 + Math.max(0, Math.min(1, frac)) * Math.PI * 1.5;
  c.strokeStyle = color; c.lineWidth = 4; c.lineCap = 'round';
  c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * (r - 13), cy + Math.sin(a) * (r - 13)); c.stroke();
  c.lineCap = 'butt';
  c.fillStyle = '#ffd60a'; c.beginPath(); c.arc(cx, cy, 5, 0, Math.PI * 2); c.fill();
  label(c, title, cx, cy + r * 0.44, 12, '#9fd8e8', 'center', 800);
  label(c, value, cx, cy + r * 0.68, 17, '#ffffff', 'center', 900);
  if (unit) label(c, unit, cx + r * 0.52, cy + r * 0.68, 11, '#9fd8e8', 'left', 700);
}

function drawBar(c, x, y, w, frac, color, title, text) {
  label(c, title, x, y - 11, 12, '#cfeef5', 'left', 800);
  roundRectPath(c, x, y, w, 13, 6); c.fillStyle = 'rgba(0,0,0,0.45)'; c.fill();
  roundRectPath(c, x + 1.5, y + 1.5, Math.max(0, (w - 3) * Math.max(0, Math.min(1, frac))), 10, 5);
  c.fillStyle = frac < 0.25 ? '#ff5964' : color; c.fill();
  label(c, text, x + w + 8, y + 7, 14, '#ffffff', 'left', 900);
}

function drawMinimap(c, state) {
  const x = VIEW_W - 196, y = 74, s = 172;
  panel(c, x, y, s, s, 'rgba(4,47,66,0.66)');
  const toMap = (wx, wy) => [x + s / 2 + wx / WORLD_RADIUS * (s / 2 - 6),
                              y + s / 2 - wy / WORLD_RADIUS * (s / 2 - 6)];
  for (const isl of state.world.islands) {
    const [mx, my] = toMap(isl.x, isl.y);
    c.fillStyle = isl.home ? '#ffd60a' : '#2fbf71';
    c.beginPath(); c.arc(mx, my, Math.max(2, isl.r / WORLD_RADIUS * s / 2), 0, Math.PI * 2); c.fill();
  }
  for (const st of state.world.storms) {
    const [mx, my] = toMap(st.x, st.y);
    c.fillStyle = 'rgba(70,90,110,0.85)';
    c.beginPath(); c.arc(mx, my, st.r / WORLD_RADIUS * s / 2, 0, Math.PI * 2); c.fill();
  }
  // dashed route line through every objective, in flying order
  c.strokeStyle = 'rgba(255,214,10,0.85)'; c.lineWidth = 1.8; c.setLineDash([5, 4]);
  c.beginPath();
  state.world.objectives.forEach((obj, i) => {
    const [mx, my] = toMap(obj.x, obj.y);
    i === 0 ? c.moveTo(mx, my) : c.lineTo(mx, my);
  });
  c.stroke(); c.setLineDash([]);
  // breadcrumb trail of where the plane has actually flown
  if (state.trail && state.trail.length > 1) {
    c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 1.6; c.beginPath();
    state.trail.forEach((tp, i) => {
      const [mx, my] = toMap(tp.x, tp.y);
      i === 0 ? c.moveTo(mx, my) : c.lineTo(mx, my);
    });
    c.stroke();
  }
  state.world.objectives.forEach((obj, i) => {
    const [mx, my] = toMap(obj.x, obj.y);
    c.fillStyle = obj.done ? '#2eff8f' : obj.kind === 'bossring' ? '#c084fc'
      : i === state.nextObjective ? '#ffd60a' : '#ffffff';
    c.beginPath(); c.arc(mx, my, i === state.nextObjective ? 7 : 5, 0, Math.PI * 2); c.fill();
    label(c, String(i + 1), mx, my + 0.5, 8.5, '#04344a', 'center', 900);
  });
  if (state.world.boss && state.world.boss.hp > 0) {
    const [bx, by] = toMap(state.world.boss.x, state.world.boss.y);
    label(c, '⛈', bx, by, 17, '#ffb3c1', 'center', 900);
  }
  const [px, py] = toMap(state.plane.x, state.plane.y);
  c.save(); c.translate(px, py); c.rotate(state.plane.heading);
  c.fillStyle = '#ef476f';
  c.beginPath(); c.moveTo(0, -9); c.lineTo(6, 7); c.lineTo(0, 3); c.lineTo(-6, 7); c.closePath(); c.fill();
  c.restore();
  label(c, 'ROUTE CHART · ' + skyKind(state).toUpperCase(), x + s / 2, y + 13, 11, '#9fd8e8', 'center', 800);
}

function drawHud(c, state) {
  const p = state.plane, spec = effectiveSpec();
  // top strip: score, objective count, clock
  panel(c, 16, 14, 330, 52);
  label(c, 'SCORE ' + state.score.toLocaleString('en-US'), 32, 33, 21, '#ffd60a', 'left', 900);
  const done = state.world.objectives.filter(o => o.done).length;
  label(c, '◎ ' + done + '/' + state.world.objectives.length + '  ' + modeById(state.modeId).name,
        32, 55, 14, '#cfeef5', 'left', 700);
  if (state.combo > 1) {
    label(c, 'COMBO ×' + state.combo.toFixed(2).replace(/0$/, ''), 196, 29, 16, '#ff9e6d', 'left', 900);
    // combo meter: fill = multiplier progress, drains as the window closes
    roundRectPath(c, 196, 40, 132, 9, 4); c.fillStyle = 'rgba(0,0,0,0.5)'; c.fill();
    const comboFrac = (state.combo - 1) / 2 * Math.max(0, Math.min(1, state.comboTimer / SCORE_RULES.comboWindow));
    roundRectPath(c, 197, 41, Math.max(0, 130 * comboFrac), 7, 3);
    c.fillStyle = state.combo >= 2.5 ? '#ff5964' : '#ff9e6d'; c.fill();
  }
  panel(c, VIEW_W - 346, 14, 330, 52);
  const mm = Math.floor(state.timeLeft / 60), ss = Math.floor(state.timeLeft % 60);
  label(c, '⏱ ' + mm + ':' + String(ss).padStart(2, '0'), VIEW_W - 32, 33, 21,
        state.timeLeft < 30 ? '#ff5964' : '#ffffff', 'right', 900);
  label(c, routeById(state.routeId).name, VIEW_W - 32, 55, 14, '#cfeef5', 'right', 700);
  // compass tape
  panel(c, VIEW_W / 2 - 210, 14, 420, 44);
  const deg = ((p.heading * 180 / Math.PI) % 360 + 360) % 360;
  c.save(); roundRectPath(c, VIEW_W / 2 - 210, 14, 420, 44, 14); c.clip();
  for (let d = -45; d <= 45; d += 15) {
    const shown = ((Math.round((deg + d) / 15) * 15) % 360 + 360) % 360;
    const x = VIEW_W / 2 + d * 3.1 - ((deg % 15) * 3.1);
    const txt = shown % 90 === 0 ? ['N', 'E', 'S', 'W'][shown / 90] : String(shown);
    label(c, txt, x, 30, shown % 90 === 0 ? 19 : 13, shown % 90 === 0 ? '#ffd60a' : '#cfeef5', 'center', 900);
    c.strokeStyle = 'rgba(255,255,255,0.5)'; c.beginPath(); c.moveTo(x, 44); c.lineTo(x, 52); c.stroke();
  }
  c.restore();
  c.fillStyle = '#ef476f';
  c.beginPath(); c.moveTo(VIEW_W / 2 - 8, 58); c.lineTo(VIEW_W / 2 + 8, 58); c.lineTo(VIEW_W / 2, 68); c.fill();
  label(c, 'HDG ' + String(Math.round(deg)).padStart(3, '0') + '° ' + compassLabel(p.heading),
        VIEW_W / 2, 82, 15, '#ffffff', 'center', 900);
  // objective arrow + distance under the compass
  const target = currentTarget(state);
  if (target) {
    const rel = wrapAngle(bearingTo(p, target) - p.heading);
    const dist = Math.round(distanceTo(p, target));
    c.save(); c.translate(VIEW_W / 2, 122); c.rotate(rel);
    c.fillStyle = '#ffd60a'; c.shadowColor = '#ffb703'; c.shadowBlur = 12;
    c.beginPath(); c.moveTo(0, -21); c.lineTo(12, 10); c.lineTo(0, 3); c.lineTo(-12, 10); c.closePath(); c.fill();
    c.restore();
    const what = target.kind === 'bossring' ? '⛈ AURORA RING — HIT THE BOSS'
      : target.kind === 'ring' ? '◎ NEXT RING' : target.kind === 'pad' ? '▣ CARGO PAD — SPACE TO DROP'
      : target.kind === 'beacon' ? '✚ RESCUE — SWOOP LOW' : '✈ LAND ON THE RUNWAY';
    panel(c, VIEW_W / 2 - 215, 142, 430, 34, 'rgba(4,47,66,0.72)');
    label(c, what + '  ·  ' + dist + ' m', VIEW_W / 2, 159, 18, '#ffffff', 'center', 900);
  }
  // instrument dials, bottom left; fuel/hull/throttle bars beside them
  drawDial(c, 84, VIEW_H - 92, 62, p.speed / (spec.topSpeed * 1.15), 'SPEED', Math.round(p.speed * 1.94), 'kt', '#ffd60a');
  drawDial(c, 216, VIEW_H - 92, 62, p.alt / 420, 'ALTITUDE', Math.round(p.alt * 3.28), 'ft', '#2effc8');
  panel(c, 296, VIEW_H - 162, 300, 140);
  label(c, '▣ crates aboard: ' + p.crates, 314, VIEW_H - 142, 15, '#ffe9a8', 'left', 900);
  drawBar(c, 314, VIEW_H - 108, 196, p.fuel / spec.fuel, '#ffb703', '⛽ FUEL', Math.ceil(p.fuel) + '');
  drawBar(c, 314, VIEW_H - 74, 196, p.hull / spec.hull, '#2eff8f', '♥ HULL', Math.ceil(p.hull) + '');
  drawBar(c, 314, VIEW_H - 40, 196, p.throttle, '#ef476f', 'THROTTLE  Q/E', Math.round(p.throttle * 100) + '%');
  drawMinimap(c, state);
  // storm boss health bar, top centre under the objective banner
  const boss = state.world.boss;
  if (boss) {
    panel(c, VIEW_W / 2 - 270, 232, 540, 46, 'rgba(60,8,24,0.82)');
    label(c, '⛈ ' + boss.name + '  HP ' + Math.max(0, boss.hp) + '%', VIEW_W / 2, 247, 16, '#ffb3c1', 'center', 900);
    roundRectPath(c, VIEW_W / 2 - 248, 258, 496, 12, 6); c.fillStyle = 'rgba(0,0,0,0.55)'; c.fill();
    roundRectPath(c, VIEW_W / 2 - 247, 259, Math.max(0, 494 * Math.max(0, boss.hp) / boss.maxHp), 10, 5);
    c.fillStyle = boss.hp > 40 ? '#c084fc' : '#ff2e4d'; c.fill();
  }
  // floating score popups rising off the plane
  for (const pp of state.popups || []) {
    const age = state.shotFreeze ? 0.35 : state.time - pp.born, rise = age * 74;
    c.save(); c.globalAlpha = Math.max(0, 1 - age / 1.7);
    c.shadowColor = 'rgba(3,30,45,0.8)'; c.shadowBlur = 6; c.shadowOffsetY = 3;
    label(c, pp.text, pp.x, pp.y - rise, pp.size, pp.color, 'center', 900);
    c.restore();
  }
  // achievement toasts, bottom right above the controls strip
  (state.toasts || []).forEach((toast, i) => {
    const tw = 356, tx = VIEW_W - tw - 18, ty = VIEW_H - 128 - i * 66;
    panel(c, tx, ty, tw, 56, 'rgba(70,44,4,0.88)');
    c.strokeStyle = '#ffd60a'; c.lineWidth = 2;
    roundRectPath(c, tx, ty, tw, 56, 14); c.stroke();
    label(c, toast.text, tx + 18, ty + 20, 17, '#ffd60a', 'left', 900);
    label(c, toast.sub, tx + 18, ty + 42, 13, '#fff3d6', 'left', 700);
  });
  if (p.stalled) {
    const blink = Math.sin(state.time * 9) > 0;
    if (blink) {
      panel(c, VIEW_W / 2 - 170, 238, 340, 46, 'rgba(150,20,30,0.85)');
      label(c, '⚠ STALL — NOSE DOWN, ADD POWER', VIEW_W / 2, 261, 19, '#ffffff', 'center', 900);
    }
  }
  if (state.message && state.time < state.messageUntil) {
    panel(c, VIEW_W / 2 - 300, 186, 600, 44, 'rgba(4,47,66,0.78)');
    label(c, state.message, VIEW_W / 2, 208, 21, '#ffe9a8', 'center', 900);
  }
  panel(c, 646, VIEW_H - 42, 618, 30, 'rgba(4,47,66,0.6)');
  label(c, '←→ bank · ↑↓ climb/dive · Q/E throttle · SPACE drop · P pause · M mute',
        955, VIEW_H - 27, 14.5, 'rgba(255,255,255,0.92)', 'center', 700);
}

function drawBackdrop(c, state) {
  const sky = c.createLinearGradient(0, 0, 0, 470);
  sky.addColorStop(0, '#141b52'); sky.addColorStop(0.45, '#4a3a8a');
  sky.addColorStop(0.78, '#c94f7c'); sky.addColorStop(1, '#ffb36b');
  c.fillStyle = sky; c.fillRect(0, 0, VIEW_W, VIEW_H);
  drawStars(c, state, 300);
  drawAurora(c, state, 470, 0.9);
  const sea = c.createLinearGradient(0, 470, 0, VIEW_H);
  sea.addColorStop(0, '#e8875a'); sea.addColorStop(0.4, '#7a4a8a'); sea.addColorStop(1, '#1d2a6b');
  c.fillStyle = sea; c.fillRect(0, 470, VIEW_W, VIEW_H - 470);
  const sun = c.createRadialGradient(1140, 96, 10, 1140, 96, 190);
  sun.addColorStop(0, 'rgba(255,246,190,0.95)'); sun.addColorStop(1, 'rgba(255,224,130,0)');
  c.fillStyle = sun; c.fillRect(930, 0, 350, 300);
  c.fillStyle = '#fff3b0'; c.beginPath(); c.arc(1140, 96, 38, 0, Math.PI * 2); c.fill();
  drawCloud(c, 1050, 238, 0.8, true); drawCloud(c, 700, 150, 0.62, true);
  drawCloud(c, 930, 330, 0.55, true); drawCloud(c, 180, 430, 0.5, true);
  const fake = { islands: [
    { x: -900, y: 900, r: 420, palms: 20, village: true, hue: 0.3 },
    { x: 1050, y: 1150, r: 500, palms: 24, village: true, hue: 0.8 },
    { x: 60, y: 1750, r: 620, palms: 18, village: false, hue: 0.5 },
  ] };
  const proj = { project: (x, y) => ({ x: VIEW_W / 2 + x * 0.42, y: 470 + (1500 - y) * 0.028,
                                        scale: 0.62 * (1900 - y) / 900, fwd: y }) };
  for (const isl of fake.islands) drawIsland(c, isl, proj.project(isl.x, isl.y));
  c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const y = 512 + i * 8, x = (i * 173 + Math.sin(state.time + i) * 24) % VIEW_W;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + 54, y); c.stroke();
  }
}

function chip(c, x, y, big, small, color) {
  roundRectPath(c, x, y, 168, 62, 14);
  c.fillStyle = color; c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 2; c.stroke();
  label(c, big, x + 84, y + 22, 30, '#ffffff', 'center', 900);
  label(c, small, x + 84, y + 47, 14, '#ffffff', 'center', 800);
}

function drawCover(c, state) {
  drawBackdrop(c, state);
  label(c, '✉ AURORA POST ODYSSEY', 44, 62, 54, '#ffffff', 'left', 900);
  c.shadowColor = 'rgba(4,47,66,0.45)'; c.shadowBlur = 0; c.shadowOffsetY = 3;
  label(c, LAGOON_SUBTITLE, 46, 108, 23, '#ffe9a8', 'left', 900);
  c.shadowOffsetY = 0;
  chip(c, 44, 138, '20', 'POSTAL ROUTES', '#ef476f');
  chip(c, 226, 138, '10', 'SEAPLANES', '#fb8500');
  chip(c, 408, 138, '5', 'MISSION MODES', '#7c3aed');
  panel(c, 44, 222, 532, 252, 'rgba(4,47,66,0.78)');
  label(c, '✓ COMPLETE FLIGHT GAME', 68, 250, 21, '#ffd60a', 'left', 900);
  const checks = [
    '✓ Chase view: day · sunset · night · aurora skies',
    '✓ ⛈ STORM BOSS mode — aurora rings drain its HP bar',
    '✓ Target rings ahead — altitude · speed · heading HUD',
    '✓ Rescue beacons + cargo drops onto painted pads',
    '✓ Combo meter, floating score popups, 8 badges',
    '✓ Route-line minimap with numbered objectives + trail',
    '✓ 4 hangar upgrades × 3 levels (engine/wings/tank/armour)',
    '✓ Fuel, hull, stall, towers, birds — land to finish',
  ];
  checks.forEach((t, i) => label(c, t, 68, 284 + i * 24, 17.5, '#eafcff', 'left', 700));
  drawSidePlane(c, planeById(state.planeId), 905, 392, 1.55, state.time * 26);
  panel(c, 636, 500, 540, 92, 'rgba(4,47,66,0.78)');
  label(c, planeById(state.planeId).name + '  ·  ' + routeById(state.routeId).name, 906, 526, 21, '#ffd60a', 'center', 900);
  label(c, 'Mode: ' + modeById(state.modeId).name + ' — ' + modeById(state.modeId).blurb, 906, 556, 16, '#eafcff', 'center', 700);
  const pulse = 0.72 + Math.sin(state.time * 3.4) * 0.28;
  roundRectPath(c, 44, 512, 532, 64, 16);
  c.fillStyle = 'rgba(239,71,111,' + pulse + ')'; c.fill();
  c.strokeStyle = '#ffffff'; c.lineWidth = 2.5; c.stroke();
  label(c, '▶  ENTER — OPEN THE HANGAR', 310, 544, 25, '#ffffff', 'center', 900);
  label(c, '←→ bank · ↑↓ climb/dive · Q/E throttle · SPACE drop crate · P pause · M mute · mouse picks in hangar',
        VIEW_W / 2, 690, 16, '#ffffff', 'center', 800);
  if (state.lifetime > 0) label(c, 'Lifetime score ' + state.lifetime.toLocaleString('en-US') + ' · 🏅 ' + state.badges.size + '/8 badges',
                                 44, 492, 15, '#ffe9a8', 'left', 900);
}

function statBar(c, x, y, w, frac, color, name) {
  label(c, name, x, y, 12, '#cfeef5', 'left', 800);
  roundRectPath(c, x + 62, y - 6, w, 11, 5); c.fillStyle = 'rgba(0,0,0,0.4)'; c.fill();
  roundRectPath(c, x + 63, y - 5, (w - 2) * Math.max(0.04, Math.min(1, frac)), 9, 4);
  c.fillStyle = color; c.fill();
}

function drawHangar(c, state) {
  drawBackdrop(c, state);
  c.fillStyle = 'rgba(10,10,40,0.45)'; c.fillRect(0, 0, VIEW_W, VIEW_H);
  state.uiRects = [];
  label(c, '🛩 HANGAR — ROUTE · PLANE · MODE · UPGRADES', 36, 38, 31, '#ffffff', 'left', 900);
  label(c, 'Lifetime ' + state.lifetime.toLocaleString('en-US') + ' pts · Bank ' +
        state.bank.toLocaleString('en-US') + ' · 🏅 ' + state.badges.size + '/8',
        VIEW_W - 36, 38, 16, '#ffe9a8', 'right', 800);
  // routes: 20 cards, two columns, sky icon per route
  panel(c, 24, 66, 424, 560, 'rgba(16,16,52,0.85)');
  label(c, '20 ROUTES', 44, 88, 19, '#ffd60a', 'left', 900);
  const skyIcon = { day: '☀', sunset: '🌇', night: '🌙', aurora: '🌌' };
  ROUTES.forEach((route, i) => {
    const x = 38 + (i % 2) * 204, y = 102 + Math.floor(i / 2) * 51, w = 194, h = 45;
    const sel = route.id === state.routeId;
    roundRectPath(c, x, y, w, h, 9);
    c.fillStyle = sel ? '#ef476f' : 'rgba(255,255,255,0.12)'; c.fill();
    if (sel) { c.strokeStyle = '#ffffff'; c.lineWidth = 2.5; c.stroke(); }
    label(c, (skyIcon[route.sky || 'day']) + ' ' + route.name, x + 9, y + 15, 13.5, '#ffffff', 'left', 900);
    label(c, '★'.repeat(route.stars) + ' ' + route.goals + ' goals · par ' + route.par + 's' +
             (route.storms ? ' · ⛈' + route.storms : ''), x + 9, y + 34, 11, '#ffe9a8', 'left', 700);
    state.uiRects.push({ x, y, w, h, action: 'route', id: route.id });
  });
  // planes: hero + 10 cards (5 x 2), stats include upgrade bonuses
  panel(c, 464, 66, 492, 560, 'rgba(16,16,52,0.85)');
  label(c, '10 SEAPLANES', 484, 88, 19, '#ffd60a', 'left', 900);
  const spec = planeById(state.planeId), eff = effectiveSpec();
  drawSidePlane(c, spec, 710, 182, 0.86, state.time * 22);
  label(c, spec.name + ' — ' + spec.note, 710, 268, 18, '#ffffff', 'center', 900);
  statBar(c, 500, 294, 120, eff.topSpeed / 135, '#ffd60a', 'SPEED ' + eff.topSpeed);
  statBar(c, 500, 316, 120, eff.turn / 2.3, '#2effc8', 'TURN');
  statBar(c, 724, 294, 120, eff.fuel / 210, '#ffb703', 'FUEL ' + eff.fuel);
  statBar(c, 724, 316, 120, eff.hull / 210, '#2eff8f', 'HULL ' + eff.hull);
  label(c, '▣ ' + spec.crates + ' crates · stats include upgrades', 710, 338, 13.5, '#cfeef5', 'center', 800);
  PLANES.forEach((plane, i) => {
    const x = 478 + (i % 5) * 94, y = 354 + Math.floor(i / 5) * 128, w = 88, h = 118;
    const sel = plane.id === state.planeId, locked = state.lifetime < plane.unlock;
    roundRectPath(c, x, y, w, h, 10);
    c.fillStyle = sel ? '#7c3aed' : 'rgba(255,255,255,0.12)'; c.fill();
    if (sel) { c.strokeStyle = '#ffffff'; c.lineWidth = 2.5; c.stroke(); }
    drawSidePlane(c, plane, x + w / 2, y + 36, 0.185, 0.6);
    label(c, plane.name, x + w / 2, y + 76, 10.5, '#ffffff', 'center', 900);
    label(c, '⚡' + plane.topSpeed + ' ▣' + plane.crates, x + w / 2, y + 92, 10.5, '#cfeef5', 'center', 700);
    label(c, locked ? '🔒 ' + plane.unlock.toLocaleString('en-US') : '✓ ready',
          x + w / 2, y + 107, 10.5, locked ? '#ffb3c1' : '#2eff8f', 'center', 800);
    state.uiRects.push({ x, y, w, h, action: 'plane', id: plane.id });
  });
  // modes: 5 cards, then 4 upgrade tracks, then take off
  panel(c, 972, 66, 284, 560, 'rgba(16,16,52,0.85)');
  label(c, '5 MODES', 992, 88, 19, '#ffd60a', 'left', 900);
  MODES.forEach((mode, i) => {
    const x = 988, y = 102 + i * 62, w = 252, h = 55;
    const sel = mode.id === state.modeId;
    roundRectPath(c, x, y, w, h, 11);
    c.fillStyle = sel ? (mode.id === 'boss' ? '#7c3aed' : '#fb8500') : 'rgba(255,255,255,0.12)'; c.fill();
    if (sel) { c.strokeStyle = '#ffffff'; c.lineWidth = 2.5; c.stroke(); }
    label(c, mode.icon + '  ' + mode.name, x + 14, y + 19, 18, '#ffffff', 'left', 900);
    label(c, mode.blurb, x + 14, y + 40, 11, '#fff3e0', 'left', 700);
    state.uiRects.push({ x, y, w, h, action: 'mode', id: mode.id });
  });
  label(c, '⬆ UPGRADES (click, banked pts)', 992, 428, 15, '#ffd60a', 'left', 900);
  UPGRADES.forEach((up, i) => {
    const x = 988, y = 442 + i * 30, w = 252, h = 26, lvl = state.upgrades[up.id];
    roundRectPath(c, x, y, w, h, 8);
    c.fillStyle = 'rgba(255,255,255,0.12)'; c.fill();
    label(c, up.icon + ' ' + up.name, x + 10, y + 13, 13.5, '#ffffff', 'left', 900);
    label(c, '●'.repeat(lvl) + '○'.repeat(3 - lvl), x + 118, y + 13, 14, '#2effc8', 'left', 900);
    label(c, lvl >= 3 ? 'MAX' : up.cost[lvl].toLocaleString('en-US') + ' pts',
          x + w - 10, y + 13, 12.5, lvl >= 3 ? '#2eff8f' : '#ffe9a8', 'right', 900);
    state.uiRects.push({ x, y, w, h, action: 'upgrade', id: up.id });
  });
  roundRectPath(c, 988, 566, 252, 48, 14);
  c.fillStyle = '#ef476f'; c.fill(); c.strokeStyle = '#ffffff'; c.lineWidth = 2.5; c.stroke();
  label(c, '▶ TAKE OFF (ENTER)', 1114, 590, 20, '#ffffff', 'center', 900);
  state.uiRects.push({ x: 988, y: 566, w: 252, h: 48, action: 'fly', id: '' });
  label(c, 'Click to choose · ←→ plane · ↑↓ route · Tab mode · ESC cover',
        VIEW_W / 2, 652, 16, '#ffffff', 'center', 800);
  label(c, routeById(state.routeId).blurb, VIEW_W / 2, 680, 15, '#ffe9a8', 'center', 700);
}


function drawEndScreen(c, state) {
  drawScene(c, state); drawHud(c, state);
  c.fillStyle = 'rgba(3,40,58,0.55)'; c.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(c, VIEW_W / 2 - 330, 150, 660, 420, 'rgba(4,47,66,0.92)');
  const won = state.screen === 'win';
  label(c, won ? '🏆 SORTIE COMPLETE!' : '🌊 SORTIE OVER', VIEW_W / 2, 208, 40,
        won ? '#ffd60a' : '#ff9e6d', 'center', 900);
  label(c, state.endReason, VIEW_W / 2, 252, 19, '#eafcff', 'center', 700);
  const rows = [
    ['Objectives cleared', state.world.objectives.filter(o => o.done).length + ' / ' + state.world.objectives.length],
    ['Flight time', Math.floor(state.elapsed / 60) + ':' + String(Math.floor(state.elapsed % 60)).padStart(2, '0') +
      '  (par ' + routeById(state.routeId).par + 's)'],
    ['Fuel + hull bonus', '+' + state.endBonus],
    ['FINAL SCORE', state.score.toLocaleString('en-US')],
    ['Lifetime score', state.lifetime.toLocaleString('en-US')],
    ['Badges earned', '🏅 ' + state.badges.size + ' / ' + ACHIEVEMENTS.length],
  ];
  rows.forEach(([k, v], i) => {
    label(c, k, VIEW_W / 2 - 250, 300 + i * 38, 19, '#9fd8e8', 'left', 700);
    label(c, v, VIEW_W / 2 + 250, 300 + i * 38, i === 3 ? 26 : 19,
          i === 3 ? '#ffd60a' : '#ffffff', 'right', 900);
  });
  label(c, 'ENTER — fly again · H — hangar · ESC — cover', VIEW_W / 2, 530, 18, '#ffffff', 'center', 800);
}

function drawPaused(c, state) {
  drawScene(c, state); drawHud(c, state);
  c.fillStyle = 'rgba(3,40,58,0.5)'; c.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(c, VIEW_W / 2 - 260, 240, 520, 240, 'rgba(4,47,66,0.92)');
  label(c, '⏸ PAUSED', VIEW_W / 2, 300, 38, '#ffd60a', 'center', 900);
  label(c, 'P / ESC — resume', VIEW_W / 2, 352, 19, '#ffffff', 'center', 700);
  label(c, 'H — abandon to hangar', VIEW_W / 2, 388, 19, '#ffffff', 'center', 700);
  label(c, '←→ bank · ↑↓ climb/dive · Q/E throttle · SPACE drop', VIEW_W / 2, 440, 15, '#9fd8e8', 'center', 700);
}
