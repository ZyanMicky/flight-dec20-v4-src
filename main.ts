// Aurora Post Odyssey — hand-in program for the make.fun flight bounty.
// Copies game/ and screenshots/ into the output directory and writes the
// dossier with the kit library, exactly as the gate will rebuild it.
import { cpSync, mkdirSync, writeFileSync, existsSync, statSync, readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// The catalogue the cover promises. v4 grew every axis over v3 (16/8/4):
// 20 routes (day/sunset/night/aurora skies), 10 planes, 5 modes including
// Storm Boss, 4 upgrade tracks and 8 achievement badges.
const CATALOGUE = {
  title: 'Aurora Post Odyssey',
  routes: 20, planes: 10, modes: 5, upgrades: 4, achievements: 8,
  skies: ['day', 'sunset', 'night', 'aurora'],
  features: ['storm-boss-hp-bar', 'aurora-rings', 'combo-meter', 'score-popups',
             'achievement-toasts', 'route-line-minimap', 'hangar-upgrades'],
};

// Cross-check the shipped data.js against the promised counts so a trimmed
// build fails loudly at hand-in instead of silently under-delivering.
function verifyCatalogue(): string[] {
  const data = readFileSync(join(here, 'game', 'src', 'data.js'), 'utf8');
  const count = (re: RegExp): number => (data.match(re) || []).length;
  const found = {
    routes: count(/\{ id: 'r\d\d',/g),
    planes: count(/unlock: \d+,/g),
    modes: count(/kinds: \[/g),
    upgrades: count(/cost: \[\d+, \d+, \d+\]/g),
    achievements: count(/\{ id: '[a-z0-9-]+',\s+icon:/g),
  };
  const problems: string[] = [];
  for (const key of ['routes', 'planes', 'modes', 'upgrades', 'achievements'] as const) {
    if (found[key] !== CATALOGUE[key]) {
      problems.push(key + ': cover promises ' + CATALOGUE[key] + ', data.js has ' + found[key]);
    }
  }
  for (const sky of CATALOGUE.skies) {
    if (sky !== 'day' && !data.includes("sky: '" + sky + "'")) problems.push('no route flies a ' + sky + ' sky');
  }
  return problems;
}

// Screenshot budget guard: the gate caps each shot at 256 KiB, max 4 shots.
function verifyScreenshots(): string[] {
  const dir = join(here, 'screenshots');
  const shots = readdirSync(dir).filter(f => /\.(jpe?g|png)$/i.test(f)).sort();
  const problems: string[] = [];
  if (shots.length !== 4) problems.push('expected 4 screenshots, found ' + shots.length);
  for (const shot of shots) {
    const bytes = statSync(join(dir, shot)).size;
    if (bytes > 262144) problems.push(shot + ' is ' + bytes + ' bytes (over 256 KiB)');
  }
  return problems;
}

function copyTree(name: string): void {
  const src = join(here, name);
  if (!existsSync(src) || !statSync(src).isDirectory()) {
    throw new Error('missing ' + name + '/ next to main.ts');
  }
  cpSync(src, join(outDir, name), { recursive: true });
}

const problems = [...verifyCatalogue(), ...verifyScreenshots()];
if (problems.length) throw new Error('catalogue check failed: ' + problems.join('; '));

mkdirSync(outDir, { recursive: true });
copyTree('game');
copyTree('screenshots');

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(outDir, 'dossier.json'), dossier);
console.log(CATALOGUE.title + ': ' + CATALOGUE.routes + ' routes, ' + CATALOGUE.planes +
            ' planes, ' + CATALOGUE.modes + ' modes, ' + CATALOGUE.upgrades + ' upgrade tracks, ' +
            CATALOGUE.achievements + ' badges [' + CATALOGUE.features.join(', ') +
            '] — dossier ' + dossier.length + ' bytes');
