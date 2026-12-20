// Aurora Post Odyssey — procedural archipelago: seeded islands, reef rings,
// cargo pads, rescue beacons, radio towers, birds and wandering storm cells.
'use strict';

// Small deterministic PRNG so a route always grows the same islands.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WORLD_RADIUS = 2600;           // metres from home island to the chart edge
const HOME_RUNWAY = { x: 0, y: 0, heading: 0, length: 340, width: 46 };

// Build one sortie's world from a route + mode pair. Objectives form a loose
// circuit around the lagoon so the pilot keeps turning, never flying one line.
function buildWorld(route, mode) {
  const rand = mulberry32(route.seed * 7919 + mode.id.length * 131);
  const islands = [{ x: 0, y: -60, r: 330, palms: 26, village: true, home: true }];
  for (let i = 0; i < 17; i++) {
    const ang = rand() * Math.PI * 2, dist = 420 + rand() * 1950;
    islands.push({
      x: Math.cos(ang) * dist, y: Math.sin(ang) * dist,
      r: 130 + rand() * 300, palms: 6 + Math.floor(rand() * 22),
      village: rand() < 0.45, hue: rand(),
    });
  }
  const towers = [];
  for (let i = 0; i < 6; i++) {
    const isl = islands[1 + Math.floor(rand() * (islands.length - 1))];
    towers.push({ x: isl.x + (rand() - 0.5) * isl.r, y: isl.y + (rand() - 0.5) * isl.r,
                  h: 120 + rand() * 130, blink: rand() * 6 });
  }
  const objectives = [];
  let heading = 0.35 + rand() * 0.5, px = 0, py = 260;
  for (let i = 0; i < route.goals; i++) {
    const kind = mode.kinds[i % mode.kinds.length];
    const leg = 620 + rand() * 520;
    heading += (rand() - 0.42) * 1.25;
    px += Math.sin(heading) * leg; py += Math.cos(heading) * leg;
    const d = Math.hypot(px, py);
    if (d > WORLD_RADIUS - 350) { px *= (WORLD_RADIUS - 450) / d; py *= (WORLD_RADIUS - 450) / d; }
    objectives.push({
      kind, x: px, y: py,
      alt: (kind === 'ring' || kind === 'bossring') ? 95 + rand() * 150 : 0,
      radius: kind === 'bossring' ? 48 : kind === 'ring' ? 42 : kind === 'pad' ? 58 : 66,
      done: false, index: i,
    });
  }
  const storms = [];
  for (let i = 0; i < route.storms; i++) {
    const ang = rand() * Math.PI * 2, dist = 700 + rand() * 1400;
    storms.push({ x: Math.cos(ang) * dist, y: Math.sin(ang) * dist, r: 300 + rand() * 190,
                  vx: (rand() - 0.5) * 9, vy: (rand() - 0.5) * 9, phase: rand() * 9 });
  }
  const birds = [];
  for (let i = 0; i < 14; i++) {
    birds.push({ x: (rand() - 0.5) * 3200, y: (rand() - 0.5) * 3200,
                 alt: 70 + rand() * 170, heading: rand() * Math.PI * 2,
                 speed: 13 + rand() * 9, flap: rand() * 9 });
  }
  const clouds = [];
  for (let i = 0; i < 26; i++) {
    clouds.push({ x: (rand() - 0.5) * 5200, y: (rand() - 0.5) * 5200,
                  alt: 300 + rand() * 190, scale: 0.7 + rand() * 1.5 });
  }
  // Storm Boss mode: one giant typhoon with a health bar hunts the plane;
  // each aurora ring threaded tears a chunk out of it (see game.js).
  const boss = mode.id === 'boss'
    ? { x: 900, y: 1500, r: 560, vx: 0, vy: 0, phase: 1.7, hp: 100, maxHp: 100, name: 'TYPHOON KAIJU' }
    : null;
  if (boss) storms.push(boss);
  return { islands, towers, objectives, storms, birds, clouds, route, mode, boss };
}

// Advance the living parts of the world: storms drift, birds circle, clouds slide.
function stepWorld(world, dt, wind) {
  for (const s of world.storms) {
    s.x += (s.vx + wind * 0.8) * dt; s.y += s.vy * dt; s.phase += dt;
    if (world.boss && s === world.boss && world.huntTarget) {
      // the boss slowly drifts toward the plane, faster as it weakens
      const pull = 6 + (1 - s.hp / s.maxHp) * 14;
      const dx = world.huntTarget.x - s.x, dy = world.huntTarget.y - s.y;
      const d = Math.max(1, Math.hypot(dx, dy));
      s.x += dx / d * pull * dt; s.y += dy / d * pull * dt;
    }
    if (Math.hypot(s.x, s.y) > WORLD_RADIUS) { s.vx *= -1; s.vy *= -1; }
  }
  for (const b of world.birds) {
    b.heading += Math.sin(b.flap * 0.35) * 0.22 * dt; b.flap += dt * 7;
    b.x += Math.sin(b.heading) * b.speed * dt;
    b.y += Math.cos(b.heading) * b.speed * dt;
    if (Math.hypot(b.x, b.y) > WORLD_RADIUS + 300) b.heading += Math.PI;
  }
  for (const c of world.clouds) {
    c.x += (4 + wind * 1.6) * dt;
    if (c.x > WORLD_RADIUS + 900) c.x = -WORLD_RADIUS - 900;
  }
}

function islandAt(world, x, y) {
  for (const isl of world.islands) {
    if (Math.hypot(x - isl.x, y - isl.y) < isl.r * 0.92) return isl;
  }
  return null;
}
function stormAt(world, x, y) {
  for (const s of world.storms) if (Math.hypot(x - s.x, y - s.y) < s.r) return s;
  return null;
}
function distanceTo(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
function bearingTo(from, to) { return Math.atan2(to.x - from.x, to.y - from.y); }
function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
function compassLabel(heading) {
  const pts = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const deg = ((heading * 180 / Math.PI) % 360 + 360) % 360;
  return pts[Math.round(deg / 45) % 8];
}
