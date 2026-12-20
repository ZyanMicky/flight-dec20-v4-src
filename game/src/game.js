// Aurora Post Odyssey — game state, flight model, objectives and input.
// Screens: cover -> hangar -> fly (pause) -> win/lose. One sortie = one route
// flown in one mode with one plane; clear every objective, then land home.
'use strict';

const canvas = document.getElementById('lagoon');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);

const state = {
  screen: 'cover', time: 0, elapsed: 0, timeLeft: 0,
  routeId: 'r07', planeId: 'mango', modeId: 'tour',
  world: null, nextObjective: 0, crates: [], score: 0, combo: 1, comboTimer: 0,
  message: '', messageUntil: 0, flash: 0, inStorm: false, endReason: '', endBonus: 0,
  lifetime: 0, uiRects: [], shotFreeze: false, alarmTimer: 0,
  popups: [], toasts: [], trail: [], trailTimer: 0, bank: 0,
  upgrades: { engine: 0, wings: 0, tank: 0, armor: 0 }, badges: new Set(),
  plane: { x: 0, y: -420, alt: 150, heading: 0, speed: 52, throttle: 0.62,
           bank: 0, pitch: 0, fuel: 100, hull: 100, crates: 3, stalled: false },
};
try {
  state.lifetime = Number(localStorage.getItem('lagoon-post-lifetime') || 0) || 0;
  state.bank = Number(localStorage.getItem('aurora-post-bank') || 0) || 0;
  const up = JSON.parse(localStorage.getItem('aurora-post-upgrades') || '{}');
  for (const u of UPGRADES) state.upgrades[u.id] = Math.max(0, Math.min(3, up[u.id] | 0));
  state.badges = new Set(JSON.parse(localStorage.getItem('aurora-post-badges') || '[]'));
} catch (e) { /* private mode */ }

function saveMeta() {
  try {
    localStorage.setItem('aurora-post-bank', String(state.bank));
    localStorage.setItem('aurora-post-upgrades', JSON.stringify(state.upgrades));
    localStorage.setItem('aurora-post-badges', JSON.stringify([...state.badges]));
  } catch (e) { /* ignore */ }
}
// Plane stats with hangar upgrades folded in — the numbers flight + HUD use.
function effectiveSpec() {
  const base = planeById(state.planeId), u = state.upgrades;
  return { ...base,
    topSpeed: Math.round(base.topSpeed * (1 + u.engine * 0.06)),
    turn: base.turn * (1 + u.wings * 0.06),
    fuel: base.fuel + u.tank * 14, hull: base.hull + u.armor * 14 };
}
function unlockBadge(id) {
  if (state.badges.has(id)) return;
  state.badges.add(id); saveMeta();
  const badge = ACHIEVEMENTS.find(a => a.id === id);
  if (badge) state.toasts.push({ text: badge.icon + ' BADGE — ' + badge.name, sub: badge.blurb,
                                 born: state.time, until: state.time + 4.2 });
}
function buyUpgrade(id) {
  const track = UPGRADES.find(u => u.id === id), lvl = state.upgrades[id];
  if (!track || lvl >= 3) { say('Upgrade already maxed!', 1.6); return; }
  const cost = track.cost[lvl];
  if (state.bank < cost) { say('Need ' + cost.toLocaleString('en-US') + ' banked pts for ' + track.name + ' Lv' + (lvl + 1), 2.4); return; }
  state.bank -= cost; state.upgrades[id] += 1; saveMeta(); LagoonAudio.ring();
  say(track.icon + ' ' + track.name + ' upgraded to Lv' + state.upgrades[id] + '!', 2.4);
}

function saveLifetime() {
  try { localStorage.setItem('lagoon-post-lifetime', String(state.lifetime)); } catch (e) { /* ignore */ }
}
function say(text, seconds) {
  state.message = text; state.messageUntil = state.time + (seconds || 3.2);
}
function currentTarget(s) {
  if (!s.world) return null;
  if (s.nextObjective < s.world.objectives.length) return s.world.objectives[s.nextObjective];
  return { kind: 'runway', x: HOME_RUNWAY.x, y: HOME_RUNWAY.y, alt: 0, radius: 60 };
}

function startSortie() {
  const route = routeById(state.routeId), mode = modeById(state.modeId), spec = effectiveSpec();
  state.world = buildWorld(route, mode);
  state.nextObjective = 0; state.crates = []; state.score = 0;
  state.popups = []; state.trail = []; state.trailTimer = 0;
  state.combo = 1; state.comboTimer = 0; state.elapsed = 0;
  state.timeLeft = Math.round(route.par * 2.2); state.endBonus = 0; state.flash = 0;
  const pads = state.world.objectives.filter(o => o.kind === 'pad').length;
  state.plane = {
    x: 0, y: -560, alt: 130, heading: 0, speed: 46, throttle: 0.66,
    bank: 0, pitch: 0.04, fuel: spec.fuel, hull: spec.hull,
    crates: Math.max(spec.crates, pads + 2), stalled: false,
  };
  state.screen = 'fly';
  say('✉ ' + route.name + ' · ' + mode.name + ' — follow the golden arrow!', 4);
  LagoonAudio.unlock();
}

function award(base, text) {
  const pts = Math.round(base * state.combo);
  state.score += pts;
  state.combo = Math.min(3, state.combo + SCORE_RULES.comboStep);
  state.comboTimer = SCORE_RULES.comboWindow;
  state.flash = 0.32;
  // floating score popup rising off the plane, bigger at higher combo
  state.popups.push({ text: '+' + pts.toLocaleString('en-US'),
    x: VIEW_W / 2 + (state.popups.length % 3 - 1) * 120, y: 392,
    born: state.time, size: 30 + state.combo * 7,
    color: state.combo >= 2.5 ? '#ff9e6d' : state.combo >= 1.75 ? '#ffd60a' : '#ffffff' });
  if (state.combo >= 2) unlockBadge('combo-2');
  if (state.combo >= 3) unlockBadge('combo-3');
  const sky = routeById(state.routeId).sky;
  if (sky === 'aurora' || sky === 'night') unlockBadge('night-owl');
  say(text + '  +' + pts + (state.combo > 1.25 ? '  (combo ×' + state.combo.toFixed(2).replace(/0$/, '') + ')' : ''));
}

function completeObjective(obj) {
  obj.done = true;
  if (obj.kind === 'ring') { award(SCORE_RULES.ring, '◎ Ring threaded!'); LagoonAudio.ring(); unlockBadge('first-ring'); }
  if (obj.kind === 'bossring') {
    const boss = state.world.boss;
    if (boss && boss.hp > 0) {
      boss.hp = Math.max(0, boss.hp - 34);
      award(SCORE_RULES.bossHit, '⛈ Aurora ring hits ' + boss.name + '! HP ' + boss.hp + '%');
      unlockBadge('boss-hit');
      if (boss.hp <= 0) { unlockBadge('boss-down'); award(1000, '🏆 STORM BOSS BROKEN!'); }
    } else award(SCORE_RULES.ring, '◎ Aurora ring threaded!');
    LagoonAudio.ring(); unlockBadge('first-ring');
  }
  if (obj.kind === 'beacon') { award(SCORE_RULES.rescue, '✚ Castaway rescued!'); LagoonAudio.rescue(); unlockBadge('rescuer'); }
  if (obj.kind === 'pad') { award(SCORE_RULES.padHit, '▣ Cargo delivered!'); LagoonAudio.ring(); unlockBadge('dead-drop'); }
  state.nextObjective += 1;
  if (state.nextObjective >= state.world.objectives.length) {
    say('✈ All objectives clear — land on the home runway, slow and low!', 5);
  }
}

function dropCrate() {
  const p = state.plane;
  if (state.screen !== 'fly' || p.crates <= 0) {
    if (state.screen === 'fly') say('▣ No crates left aboard!', 2);
    return;
  }
  p.crates -= 1;
  state.crates.push({ x: p.x, y: p.y, alt: Math.max(4, p.alt - 4),
                      vx: Math.sin(p.heading) * p.speed * 0.82,
                      vy: Math.cos(p.heading) * p.speed * 0.82, valt: 0 });
  LagoonAudio.drop();
  say('▣ Crate away! (' + p.crates + ' left)', 1.6);
}

function endSortie(won, reason) {
  if (state.screen === 'win' || state.screen === 'lose') return;
  state.endReason = reason;
  if (won) {
    state.endBonus = Math.round(state.plane.fuel * SCORE_RULES.fuelBonusPerUnit +
                                 state.plane.hull * SCORE_RULES.hullBonusPerUnit);
    state.score += SCORE_RULES.landing + state.endBonus;
    LagoonAudio.win();
  } else LagoonAudio.lose();
  state.lifetime += state.score; state.bank += state.score; saveLifetime(); saveMeta();
  state.screen = won ? 'win' : 'lose';
  LagoonAudio.engine(0, 0, false);
}

function damage(amount, text) {
  state.plane.hull -= amount; state.flash = 0.4; state.combo = 1;
  LagoonAudio.thud(); say(text, 2.6);
  if (state.plane.hull <= 0) endSortie(false, 'The hull gave up — the lagoon keeps this mail run.');
}

const keys = new Set();
let mouseSteer = null;

function stepFlight(dt) {
  const p = state.plane, spec = effectiveSpec(), route = routeById(state.routeId);
  state.elapsed += dt; state.timeLeft -= dt;
  if (state.timeLeft <= 0) { endSortie(false, 'Out of daylight — the post office closes at dusk.'); return; }
  if (state.comboTimer > 0) { state.comboTimer -= dt; if (state.comboTimer <= 0) state.combo = 1; }

  const left = keys.has('ArrowLeft') || keys.has('a');
  const right = keys.has('ArrowRight') || keys.has('d');
  const up = keys.has('ArrowUp') || keys.has('w');
  const down = keys.has('ArrowDown') || keys.has('s');
  let bankTarget = (right ? 0.85 : 0) - (left ? 0.85 : 0);
  let pitchTarget = (up ? 0.34 : 0) - (down ? 0.38 : 0);
  if (mouseSteer) {
    bankTarget = Math.max(-0.9, Math.min(0.9, (mouseSteer.x - VIEW_W / 2) / 330));
    pitchTarget = Math.max(-0.4, Math.min(0.36, (VIEW_H / 2 - mouseSteer.y) / 420));
  }
  p.bank += (bankTarget - p.bank) * Math.min(1, dt * 3.4);
  p.pitch += (pitchTarget - p.pitch) * Math.min(1, dt * 2.8);
  if (keys.has('e') || keys.has('Shift')) p.throttle = Math.min(1, p.throttle + dt * 0.55);
  if (keys.has('q') || keys.has('Control')) p.throttle = Math.max(0, p.throttle - dt * 0.55);
  if (p.fuel <= 0) p.throttle = 0;

  const storm = stormAt(state.world, p.x, p.y);
  state.inStorm = !!storm;
  const gust = storm ? Math.sin(state.time * 5.3) * 0.16 : 0;
  p.heading += p.bank * spec.turn * dt * Math.min(1.25, 34 / Math.max(18, p.speed)) + gust * dt;

  const targetSpeed = p.throttle * spec.topSpeed - p.pitch * 46;
  p.speed += (targetSpeed - p.speed) * Math.min(1, dt * (p.throttle > 0 ? 0.55 : 0.3));
  p.stalled = p.speed < 24 && p.alt > 3;
  let climb = Math.sin(p.pitch) * p.speed * 0.62;
  if (p.stalled) climb -= (24 - p.speed) * 0.85;
  if (p.speed < 18 && p.alt > 3) climb -= (18 - p.speed) * 0.55; // no lift, no float
  if (storm) climb += Math.sin(state.time * 4.1) * 7;
  p.alt = Math.min(430, p.alt + climb * dt);
  p.x += (Math.sin(p.heading) * p.speed + route.wind * 0.9) * dt;
  p.y += Math.cos(p.heading) * p.speed * dt;
  const edge = Math.hypot(p.x, p.y);
  if (edge > WORLD_RADIUS + 260) {
    p.x *= (WORLD_RADIUS + 260) / edge; p.y *= (WORLD_RADIUS + 260) / edge;
    say('🧭 Edge of the chart — turn back to the lagoon!', 2.4);
  }
  if (p.fuel > 0) p.fuel = Math.max(0, p.fuel - dt * (0.55 + p.throttle * 1.25));
  if (p.stalled) {
    state.alarmTimer -= dt;
    if (state.alarmTimer <= 0) { LagoonAudio.alarm(); state.alarmTimer = 0.7; }
  }
  state.world.huntTarget = p;
  stepWorld(state.world, dt, route.wind);
  state.trailTimer -= dt;
  if (state.trailTimer <= 0) { state.trail.push({ x: p.x, y: p.y }); if (state.trail.length > 70) state.trail.shift(); state.trailTimer = 0.4; }
  state.popups = state.popups.filter(pp => state.time - pp.born < 1.7);
  state.toasts = state.toasts.filter(t => state.time < t.until);
  LagoonAudio.engine(p.throttle, p.speed, true);

  // falling crates score against the current pad (or splash harmlessly)
  for (const crate of state.crates) {
    crate.valt -= 26 * dt; crate.alt += crate.valt * dt;
    crate.x += crate.vx * dt; crate.y += crate.vy * dt;
    crate.vx *= (1 - dt * 0.7); crate.vy *= (1 - dt * 0.7);
    if (crate.alt <= 0 && !crate.landed) {
      crate.landed = true; crate.alt = 0;
      const obj = state.world.objectives[state.nextObjective];
      if (obj && obj.kind === 'pad') {
        const d = distanceTo(crate, obj);
        if (d <= obj.radius) completeObjective(obj);
        else if (d <= obj.radius * 1.9) {
          award(SCORE_RULES.padNear, '▣ Near miss — villagers will fetch it');
          obj.done = true; state.nextObjective += 1; LagoonAudio.splash();
        } else { say('▣ Splash! The crate missed the pad — drop earlier, fly lower.', 2.8); LagoonAudio.splash(); }
      } else LagoonAudio.splash();
    }
  }
  state.crates = state.crates.filter(cr => !cr.landed || cr.alt > -1 && state.time % 1 < 0.5);

  // objective capture: rings in the air, beacons by low swoop
  const obj = state.world.objectives[state.nextObjective];
  if (obj) {
    const d = distanceTo(p, obj);
    if ((obj.kind === 'ring' || obj.kind === 'bossring') && d < obj.radius && Math.abs(p.alt - obj.alt) < 52) completeObjective(obj);
    else if (obj.kind === 'beacon' && d < obj.radius && p.alt < 58) completeObjective(obj);
    else if (obj.kind === 'beacon' && d < obj.radius && p.alt >= 58) say('✚ Too high — swoop below the flare to rescue!', 1.8);
    else if (obj.kind === 'pad' && p.crates <= 0 && state.crates.length === 0) {
      endSortie(false, 'Out of crates with pads still waiting.');
      return;
    }
  }

  // hazards: towers, birds, terrain and water
  for (const t of state.world.towers) {
    if (distanceTo(p, t) < 30 && p.alt < t.h) {
      p.x += Math.sin(p.heading + 2.4) * 90; p.y += Math.cos(p.heading + 2.4) * 90;
      p.speed *= 0.55; damage(34, '⚠ Clipped a radio tower! Hull -34');
      break;
    }
  }
  for (const b of state.world.birds) {
    if (distanceTo(p, b) < 22 && Math.abs(p.alt - b.alt) < 26) {
      b.alt += 90; damage(9, '🕊 Bird strike! Hull -9');
      break;
    }
  }
  if (p.alt <= 3) {
    const onRunway = Math.abs(p.x) < 42 && Math.abs(p.y) < 190;
    const allDone = state.nextObjective >= state.world.objectives.length;
    const aligned = Math.abs(wrapAngle(p.heading)) < 0.5 || Math.abs(wrapAngle(p.heading - Math.PI)) < 0.5;
    if (onRunway && allDone && p.speed < 44 && aligned) {
      endSortie(true, 'Touchdown on the home strip — every letter delivered.');
      return;
    }
    if (p.speed > 58) {
      endSortie(false, onRunway ? 'Too fast — the runway ran out.' : 'Ditched hard into the lagoon.');
      return;
    }
    p.alt = 3.5; p.speed = Math.max(0, p.speed - dt * 26);
    if (p.speed < 7) {
      endSortie(false, p.fuel <= 0 ? 'Tank dry and floating — a fishing boat tows you home.'
                                  : 'Beached. The tide will free the pontoons by morning.');
      return;
    }
    say(onRunway && !allDone ? '✈ Objectives remain — throttle up and climb away!'
                             : '🌊 Skimming the water — climb or slow to a stop.', 1.6);
  }
  if (p.fuel <= 0 && p.alt > 3) say('⛽ Tank dry — glide for the runway!', 1.6);
}

function render() {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  if (state.screen === 'cover') drawCover(ctx, state);
  else if (state.screen === 'hangar') drawHangar(ctx, state);
  else if (state.screen === 'pause') drawPaused(ctx, state);
  else if (state.screen === 'win' || state.screen === 'lose') drawEndScreen(ctx, state);
  else { drawScene(ctx, state); drawHud(ctx, state); }
}

let lastStamp = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastStamp) / 1000);
  lastStamp = now;
  state.time += dt;
  if (state.flash > 0) state.flash -= dt;
  if (state.screen === 'fly' && !state.shotFreeze) stepFlight(dt);
  render();
  requestAnimationFrame(frame);
}

// --- input -----------------------------------------------------------------
function cycle(list, currentId, dir) {
  const i = list.findIndex(x => x.id === currentId);
  return list[(i + dir + list.length) % list.length].id;
}
window.addEventListener('keydown', ev => {
  const key = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(ev.key)) ev.preventDefault();
  LagoonAudio.unlock();
  if (ev.key === 'm' || ev.key === 'M') { LagoonAudio.setMuted(!LagoonAudio.isMuted()); say(LagoonAudio.isMuted() ? '🔇 Muted' : '🔊 Sound on', 1.4); }
  if (state.screen === 'cover') {
    if (ev.key === 'Enter' || ev.key === ' ') { state.screen = 'hangar'; LagoonAudio.click(); }
  } else if (state.screen === 'hangar') {
    if (ev.key === 'Enter') startSortie();
    else if (ev.key === 'Escape') state.screen = 'cover';
    else if (ev.key === 'ArrowRight') state.planeId = cycle(PLANES, state.planeId, 1);
    else if (ev.key === 'ArrowLeft') state.planeId = cycle(PLANES, state.planeId, -1);
    else if (ev.key === 'ArrowDown') state.routeId = cycle(ROUTES, state.routeId, 1);
    else if (ev.key === 'ArrowUp') state.routeId = cycle(ROUTES, state.routeId, -1);
    else if (ev.key === 'Tab') { ev.preventDefault(); state.modeId = cycle(MODES, state.modeId, 1); }
    const spec = planeById(state.planeId);
    if (state.lifetime < spec.unlock && ev.key.startsWith('Arrow')) { /* preview allowed, takeoff gated below */ }
  } else if (state.screen === 'fly') {
    if (ev.key === ' ') dropCrate();
    else if (ev.key === 'p' || ev.key === 'P' || ev.key === 'Escape') state.screen = 'pause';
    else keys.add(key);
  } else if (state.screen === 'pause') {
    if (ev.key === 'p' || ev.key === 'P' || ev.key === 'Escape') state.screen = 'fly';
    else if (ev.key === 'h' || ev.key === 'H') state.screen = 'hangar';
  } else if (state.screen === 'win' || state.screen === 'lose') {
    if (ev.key === 'Enter') startSortie();
    else if (ev.key === 'h' || ev.key === 'H') state.screen = 'hangar';
    else if (ev.key === 'Escape') state.screen = 'cover';
  }
});
window.addEventListener('keyup', ev => {
  keys.delete(ev.key.length === 1 ? ev.key.toLowerCase() : ev.key);
});
canvas.addEventListener('pointerdown', ev => {
  LagoonAudio.unlock();
  const rect = canvas.getBoundingClientRect();
  const x = (ev.clientX - rect.left) / rect.width * VIEW_W;
  const y = (ev.clientY - rect.top) / rect.height * VIEW_H;
  if (state.screen === 'cover') { state.screen = 'hangar'; return; }
  if (state.screen === 'hangar') {
    const hit = state.uiRects.find(r => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h);
    if (!hit) return;
    LagoonAudio.click();
    if (hit.action === 'route') state.routeId = hit.id;
    else if (hit.action === 'mode') state.modeId = hit.id;
    else if (hit.action === 'plane') state.planeId = hit.id;
    else if (hit.action === 'upgrade') buyUpgrade(hit.id);
    else if (hit.action === 'fly') tryTakeoff();
    return;
  }
  if (state.screen === 'fly') mouseSteer = { x, y };
});
canvas.addEventListener('pointermove', ev => {
  if (!mouseSteer) return;
  const rect = canvas.getBoundingClientRect();
  mouseSteer = { x: (ev.clientX - rect.left) / rect.width * VIEW_W,
                 y: (ev.clientY - rect.top) / rect.height * VIEW_H };
});
window.addEventListener('pointerup', () => { mouseSteer = null; });

function tryTakeoff() {
  const spec = planeById(state.planeId);
  if (state.lifetime < spec.unlock) {
    state.planeId = PLANES.filter(p => state.lifetime >= p.unlock).pop().id;
  }
  startSortie();
}
// Enter in the hangar respects the same unlock gate as the button.
const hangarEnter = ev => {
  if (state.screen === 'hangar' && ev.key === 'Enter' && state.lifetime < planeById(state.planeId).unlock) {
    ev.stopImmediatePropagation(); tryTakeoff();
  }
};
window.addEventListener('keydown', hangarEnter, true);

// --- screenshot staging (?shot=cover|hangar|play|storm) ---------------------
// Real game states, posed so the maker's screenshots show the game at its best.
function stageShot(name) {
  state.lifetime = Math.max(state.lifetime, 24500); state.bank = Math.max(state.bank, 6850);
  state.shotFreeze = true;
  if (name === 'cover') { state.screen = 'cover'; state.planeId = 'aurora'; state.routeId = 'r17'; state.modeId = 'boss'; return; }
  if (name === 'hangar') {
    state.screen = 'hangar'; state.routeId = 'r20'; state.planeId = 'kestrel'; state.modeId = 'boss';
    state.upgrades = { engine: 2, wings: 3, tank: 1, armor: 2 };
    return;
  }
  state.routeId = name === 'storm' ? 'r20' : 'r18'; state.modeId = name === 'storm' ? 'boss' : 'tour'; state.planeId = name === 'storm' ? 'kestrel' : 'aurora';
  startSortie(); state.shotFreeze = true;
  const p = state.plane;
  p.x = -260; p.y = -980; p.heading = 0.1; p.speed = 84; p.throttle = 0.82; p.bank = -0.14; p.pitch = 0.05;
  const objs = state.world.objectives;
  objs.forEach((o, i) => { o.done = i < 3; });
  state.nextObjective = 3; state.score = 2875; state.combo = 1.75; state.comboTimer = 9;
  state.elapsed = 64; state.timeLeft = 151;
  // pose the next three objectives in frame: ring ahead, beacon right, pad left
  const ahead = (dist, side, alt, kind) => ({
    kind, x: p.x + Math.sin(p.heading) * dist + Math.cos(p.heading) * side,
    y: p.y + Math.cos(p.heading) * dist - Math.sin(p.heading) * side,
    alt, radius: kind === 'bossring' ? 48 : kind === 'ring' ? 42 : kind === 'pad' ? 58 : 66, done: false, index: 0,
  });
  if (name === 'play') {
    p.alt = 168;
    objs[3] = ahead(400, 20, 172, 'ring');
    objs[4] = ahead(640, 235, 0, 'beacon');
    objs[5] = ahead(920, -380, 0, 'pad');
    state.world.towers[0] = { x: p.x - 380, y: p.y + 700, h: 190, blink: 1 };
    state.world.storms = [{ x: p.x - 1750, y: p.y + 1900, r: 360, vx: 0, vy: 0, phase: 1 },
                          { x: p.x + 1850, y: p.y + 1500, r: 330, vx: 0, vy: 0, phase: 4 }];
    say('◎ Ring threaded! +525  (combo ×1.75)', 99);
    state.popups = [
      { text: '+525', x: 520, y: 392, born: state.time - 0.25, size: 42, color: '#ffd60a' },
      { text: '+788', x: 760, y: 392, born: state.time - 0.7, size: 46, color: '#ff9e6d' },
    ];
    state.toasts = [{ text: '🔥 BADGE — Combo ×2', sub: 'Reach a ×2.00 combo', born: state.time, until: state.time + 99 }];
    state.trail = Array.from({ length: 26 }, (_, i) => ({ x: p.x - 190 + i * 8, y: p.y - 620 + i * 24 }));
  } else if (name === 'storm') {
    p.alt = 146; p.fuel = 58; p.hull = 84; p.bank = 0.3; p.speed = 96; p.throttle = 0.9;
    objs[3] = ahead(430, 30, 152, 'bossring');
    objs[4] = ahead(900, 360, 0, 'beacon');
    const boss = state.world.boss;
    boss.x = p.x + 620; boss.y = p.y + 1150; boss.r = 560; boss.hp = 66; boss.phase = 2.2;
    state.world.storms = [boss];
    state.inStorm = true; state.score = 4210; state.combo = 2.25; state.comboTimer = 11; state.timeLeft = 118;
    say('⛈ STORM BOSS — thread aurora rings to break TYPHOON KAIJU!', 99);
    state.popups = [{ text: '+1,463', x: 470, y: 392, born: state.time - 0.3, size: 50, color: '#ff9e6d' }];
    state.toasts = [{ text: '⛈ BADGE — Storm Breaker', sub: 'Hit the storm boss with an aurora ring', born: state.time, until: state.time + 99 }];
    state.trail = Array.from({ length: 26 }, (_, i) => ({ x: p.x + 150 - i * 6, y: p.y - 620 + i * 24 }));
  }
  state.screen = 'fly';
}

const shot = params.get('shot');
if (shot) stageShot(shot);
else { state.world = buildWorld(routeById(state.routeId), modeById(state.modeId)); }
render();
requestAnimationFrame(frame);

// Test hooks for the maker's own playtest harness (no gameplay effect).
window.__lagoon = {
  state, startSortie, stepFlight, dropCrate, catalogueCounts,
  step(seconds) {
    const steps = Math.ceil(seconds / 0.05);
    for (let i = 0; i < steps && state.screen === 'fly'; i++) { state.time += 0.05; stepFlight(0.05); }
    render(); return state.screen;
  },
};
