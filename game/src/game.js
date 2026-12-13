// game.js — Starfall Hollow rules: movement, shades, shards, flare, grading, HUD.
// Rendering lives in render.js, maze generation in maze.js, sound in audio.js.

import { makeRng } from './rng.js';
import { generateMaze, levelSpec, findPath, bfsDistances } from './maze.js';
import { drawScene, drawMinimap, paletteFor, boardLayout } from './render.js';
import { LanternAudio } from './audio.js';

const $ = (id) => document.getElementById(id);
const GRADE_ORDER = { S: 4, A: 3, B: 2, C: 1 };

export class StarfallGame {
  constructor() {
    this.board = $('board');
    this.bctx = this.board.getContext('2d');
    this.minimap = $('minimap');
    this.mctx = this.minimap.getContext('2d');
    this.audio = new LanternAudio();
    const params = new URLSearchParams(location.search);
    this.shot = params.get('shot');
    this.baseSeed = params.get('seed') || (this.shot ? '20261213' : String(Math.floor(Math.random() * 900000) + 100000));
    this.levelIndex = 0;
    this.totalScore = 0;
    this.mode = 'title'; // title | playing | paused | complete | victory
    this.keys = new Set();
    this.lastFrame = performance.now();
    this.toastTimer = 0;
    this.bestGrade = localStorage.getItem('starfall-best-grade') || '—';
    $('best-grade').textContent = this.bestGrade;
    this.bindInput();
    this.loadLevel(this.shot === 'cover' ? 2 : this.shot === 'deep' ? 5 : 0, { demo: Boolean(this.shot) });
    if (this.shot === 'cover') this.stageDemo({ progress: 0.58, time: 42.3, shards: 2, hint: true });
    if (this.shot === 'deep') this.stageDemo({ progress: 0.44, time: 96.7, shards: 1, hint: false });
    if (this.shot === 'win') this.stageVictory();
    requestAnimationFrame((t) => this.frame(t));
  }

  // ---------- level setup ----------
  loadLevel(index, { demo = false } = {}) {
    this.levelIndex = index;
    const spec = levelSpec(index);
    const rng = makeRng(`${this.baseSeed}:${index}`);
    this.maze = generateMaze(spec, rng);
    this.palette = paletteFor(index);
    this.hash = rng.tileHash;
    this.player = {
      x: this.maze.start.x, y: this.maze.start.y,
      px: this.maze.start.x, py: this.maze.start.y,
      face: 1, moving: false, invuln: 0, queue: [],
    };
    this.shades = this.maze.shadeSpawns.map((s, i) => ({
      x: s.x, y: s.y, px: s.x, py: s.y, stun: 0, seed: i * 1.7 + 1, wait: rng.range(0, 0.5),
    }));
    this.explored = new Set();
    this.reveal(this.player.x, this.player.y, 2);
    this.time = 0;
    this.steps = 0;
    this.penalty = 0;
    this.hintCost = 0;
    this.started = false;
    this.hintPath = null;
    this.hintUntil = 0;
    this.routePath = null;
    this.particles = [];
    this.flareFx = 0;
    this.flareCooldown = 0;
    this.stamina = 1;
    this.shake = 0;
    this.flash = 0;
    this.stars = Array.from({ length: 90 }, () => ({
      x: rng(), y: rng(), r: rng.range(0.7, 2.1), p: rng.range(0, 6.28),
    }));
    this.fireflies = Array.from({ length: 26 }, () => ({
      x: rng.range(0, this.maze.cols), y: rng.range(0, this.maze.rows), p: rng.range(0, 6.28),
    }));
    $('level-name').textContent = `Grove ${index + 1} · ${spec.name}`;
    $('seed-value').textContent = this.baseSeed;
    $('hud-par').textContent = `${this.maze.par} steps`;
    if (!demo) this.mode = 'playing';
    this.syncHud();
  }

  reveal(x, y, radius) {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < this.maze.cols && ny < this.maze.rows
            && Math.abs(dx) + Math.abs(dy) <= radius + 1) {
          this.explored.add(`${nx},${ny}`);
        }
      }
    }
  }

  exploredPct() {
    return Math.round((this.explored.size / (this.maze.cols * this.maze.rows)) * 100);
  }

  shardsTaken() { return this.maze.shards.filter((s) => s.taken).length; }

  liveScore() {
    const exploredBonus = Math.floor(this.exploredPct() * 1.5);
    return Math.max(0, this.totalScore + this.shardsTaken() * 300 + exploredBonus - this.hintCost);
  }

  // ---------- input ----------
  bindInput() {
    const dirs = {
      KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
      KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
    };
    addEventListener('keydown', (e) => {
      if (dirs[e.code]) { this.keys.add(e.code); e.preventDefault(); this.beginPlay(); }
      if (e.code === 'Space') { e.preventDefault(); this.beginPlay(); this.flare(); }
      if (e.code === 'KeyH') this.hint();
      if (e.code === 'KeyR' && this.mode === 'playing') this.restart();
      if (e.code === 'KeyM') this.toggleSound();
      if (e.code === 'KeyP' || e.code === 'Escape') this.togglePause();
      if (e.code === 'Enter' && this.mode !== 'playing') this.overlayAction();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    this.board.addEventListener('pointerdown', (e) => {
      this.audio.ensure();
      if (this.mode !== 'playing') return;
      const rect = this.board.getBoundingClientRect();
      const scaleX = this.board.width / rect.width, scaleY = this.board.height / rect.height;
      const { tile, ox, oy } = boardLayout(this.board, this.maze);
      const tx = Math.floor(((e.clientX - rect.left) * scaleX - ox) / tile);
      const ty = Math.floor(((e.clientY - rect.top) * scaleY - oy) / tile);
      if (tx < 0 || ty < 0 || tx >= this.maze.cols || ty >= this.maze.rows) return;
      if (this.maze.grid[ty][tx] === 1) { this.audio.bump(); return; }
      const path = findPath(this.maze.grid, { x: this.player.x, y: this.player.y }, { x: tx, y: ty });
      if (path && path.length > 1) {
        this.beginPlay();
        this.player.queue = path.slice(1);
        this.routePath = path;
      }
    });
    $('overlay-button').addEventListener('click', () => this.overlayAction());
    $('btn-hint').addEventListener('click', () => this.hint());
    $('btn-flare').addEventListener('click', () => { this.beginPlay(); this.flare(); });
    $('btn-restart').addEventListener('click', () => this.restart());
    $('btn-pause').addEventListener('click', () => this.togglePause());
    $('btn-sound').addEventListener('click', () => this.toggleSound());
    $('btn-new').addEventListener('click', () => {
      this.baseSeed = String(Math.floor(Math.random() * 900000) + 100000);
      this.totalScore = 0;
      this.hideOverlay();
      this.loadLevel(0);
      this.toast('🎲 A new hollow grows…');
    });
  }

  beginPlay() {
    this.audio.ensure();
    if (this.mode === 'title') { this.hideOverlay(); this.mode = 'playing'; }
  }

  overlayAction() {
    this.audio.ensure();
    if (this.mode === 'title' || this.mode === 'paused') {
      this.hideOverlay();
      this.mode = 'playing';
    } else if (this.mode === 'complete' || this.mode === 'victory') {
      this.hideOverlay();
      this.loadLevel(this.levelIndex + 1);
    }
  }

  showOverlay(title, text, button, stats = '') {
    $('overlay-title').innerHTML = title;
    $('overlay-text').textContent = text;
    $('overlay-button').textContent = button;
    $('overlay-stats').innerHTML = stats;
    $('overlay').classList.remove('hidden');
  }

  hideOverlay() { $('overlay').classList.add('hidden'); }

  togglePause() {
    if (this.mode === 'playing') {
      this.mode = 'paused';
      this.showOverlay('Paused', 'The lantern waits. The shades, politely, wait too.', '▶ Resume');
    } else if (this.mode === 'paused') {
      this.hideOverlay();
      this.mode = 'playing';
    }
  }

  toggleSound() {
    this.audio.ensure();
    const muted = this.audio.toggleMute();
    $('btn-sound').textContent = muted ? '🔇 Muted' : '🔊 Sound';
  }

  restart() {
    const index = this.levelIndex;
    this.hideOverlay();
    this.loadLevel(index);
    this.toast('↺ Grove regrown — same seed, fresh feet');
  }

  toast(message) {
    const el = $('toast');
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
  }

  // ---------- tools that change the route ----------
  hint() {
    if (this.mode !== 'playing') return;
    this.audio.ensure();
    const targets = this.maze.shards.filter((s) => !s.taken);
    const goal = targets.length
      ? targets.sort((a, b) =>
          (Math.abs(a.x - this.player.x) + Math.abs(a.y - this.player.y))
          - (Math.abs(b.x - this.player.x) + Math.abs(b.y - this.player.y)))[0]
      : this.maze.exit;
    this.hintPath = findPath(this.maze.grid, { x: this.player.x, y: this.player.y }, goal);
    this.hintUntil = performance.now() + 4200;
    this.hintCost += 150;
    this.audio.hint();
    this.toast(targets.length ? '💡 The lantern leans toward a moon shard' : '💡 The lantern leans toward the gate');
    this.syncHud();
  }

  flare() {
    if (this.mode !== 'playing' || this.flareCooldown > 0) return;
    this.flareCooldown = 8;
    this.flareFx = 1;
    this.reveal(this.player.x, this.player.y, 5);
    let stunned = 0;
    for (const shade of this.shades) {
      if (Math.abs(shade.x - this.player.x) + Math.abs(shade.y - this.player.y) <= 5) {
        shade.stun = 3.2;
        stunned++;
      }
    }
    this.burst(this.player.x + 0.5, this.player.y + 0.5, '#ffe9ad', 26, 3.2);
    this.audio.flare();
    this.toast(stunned ? `✨ Flare! ${stunned} shade${stunned > 1 ? 's' : ''} stunned` : '✨ Lantern flare — the map blooms');
  }

  burst(x, y, color, count, speed = 2.2) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, v = (0.4 + Math.random()) * speed;
      this.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.7,
        r: 1.6 + Math.random() * 2.6, life: 1, decay: 0.9 + Math.random() * 0.9, color,
      });
    }
  }

  // ---------- simulation ----------
  frame(now) {
    const dt = Math.min(0.05, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    if (this.mode === 'playing') this.update(dt, now);
    else this.updateAmbient(dt);
    drawScene(this.bctx, this.board, this, now);
    drawMinimap(this.mctx, this.minimap, this);
    requestAnimationFrame((t) => this.frame(t));
  }

  updateAmbient(dt) {
    this.updateParticles(dt);
    if (this.flareFx > 0) this.flareFx = Math.max(0, this.flareFx - dt * 1.4);
  }

  updateParticles(dt) {
    for (const p of this.particles) {
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vy += 2.6 * dt;
      p.life -= p.decay * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  heldDirection() {
    const map = {
      KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
      KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
    };
    for (const code of this.keys) if (map[code]) return map[code];
    return null;
  }

  update(dt, now) {
    if (this.started) this.time += dt;
    this.flareCooldown = Math.max(0, this.flareCooldown - dt);
    this.flareFx = Math.max(0, this.flareFx - dt * 1.4);
    this.shake = Math.max(0, this.shake - dt * 26);
    this.flash = Math.max(0, this.flash - dt * 2.2);
    this.player.invuln = Math.max(0, this.player.invuln - dt);
    if (this.hintPath && now > this.hintUntil) this.hintPath = null;

    const dashing = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && this.stamina > 0.02;
    this.stamina = Math.min(1, Math.max(0, this.stamina + (dashing && this.player.moving ? -dt * 0.55 : dt * 0.34)));
    this.movePlayer(dt, dashing ? 11.5 : 7.2);
    for (const shade of this.shades) this.moveShade(shade, dt);
    this.checkShadeTouch();
    this.updateParticles(dt);
    this.syncHud();
  }

  movePlayer(dt, speed) {
    const p = this.player;
    if (!p.moving) {
      let next = null;
      const dir = this.heldDirection();
      if (dir) {
        p.queue = [];
        this.routePath = null;
        const nx = p.x + dir[0], ny = p.y + dir[1];
        if (dir[0]) p.face = dir[0];
        if (this.maze.grid[ny]?.[nx] === 0) next = { x: nx, y: ny };
        else if (this.started) this.audio.bump();
      } else if (p.queue.length) {
        next = p.queue.shift();
        if (next.x !== p.x) p.face = Math.sign(next.x - p.x);
        if (this.routePath) this.routePath = [{ x: p.x, y: p.y }, next, ...p.queue];
      }
      if (next) {
        p.tx = next.x; p.ty = next.y; p.moving = true;
        this.started = true;
      }
    }
    if (p.moving) {
      const dx = p.tx - p.px, dy = p.ty - p.py;
      const dist = Math.hypot(dx, dy), step = speed * dt;
      if (dist <= step) {
        p.px = p.tx; p.py = p.ty; p.x = p.tx; p.y = p.ty; p.moving = false;
        this.onPlayerArrive();
      } else {
        p.px += (dx / dist) * step;
        p.py += (dy / dist) * step;
        if (Math.random() < dt * 9) {
          this.particles.push({
            x: p.px + 0.5, y: p.py + 0.85, vx: 0, vy: -0.25,
            r: 1.8, life: 0.5, decay: 1.6, color: 'rgba(255,220,150,0.8)',
          });
        }
      }
    }
  }

  onPlayerArrive() {
    const p = this.player;
    this.steps++;
    this.reveal(p.x, p.y, 2);
    this.audio.step();
    for (const shard of this.maze.shards) {
      if (!shard.taken && shard.x === p.x && shard.y === p.y) {
        shard.taken = true;
        const n = this.shardsTaken();
        this.burst(p.x + 0.5, p.y + 0.5, '#ff7ad9', 30, 2.8);
        this.audio.shard(n);
        this.toast(n === 3 ? '◆ All three moon shards! The gate sings…' : `◆ Moon shard ${n} of 3`);
        if (n === 3) this.audio.gateOpen();
      }
    }
    if (this.maze.thorns.has(`${p.x},${p.y}`)) {
      this.penalty += 3;
      this.shake = 5;
      this.audio.thorn();
      this.toast('🌿 Thorns! +3 seconds');
      this.burst(p.x + 0.5, p.y + 0.6, '#7ee08a', 12, 1.6);
    }
    if (p.x === this.maze.exit.x && p.y === this.maze.exit.y) this.completeLevel();
    this.syncHud();
  }

  moveShade(shade, dt) {
    if (shade.stun > 0) { shade.stun -= dt; return; }
    if (!shade.moving) {
      shade.wait -= dt;
      if (shade.wait > 0) return;
      const dist = bfsDistances(this.maze.grid, { x: this.player.x, y: this.player.y });
      const myDist = dist[shade.y][shade.x] ?? 99;
      let next = null;
      if (myDist <= 7 && this.started) {
        // Hunt: step to the neighbour closest to the lantern.
        let best = myDist;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = shade.x + dx, ny = shade.y + dy;
          const d = dist[ny]?.[nx];
          if (d !== null && d !== undefined && d < best) { best = d; next = { x: nx, y: ny }; }
        }
      }
      if (!next) {
        const options = [[1, 0], [-1, 0], [0, 1], [0, -1]]
          .map(([dx, dy]) => ({ x: shade.x + dx, y: shade.y + dy }))
          .filter((c) => this.maze.grid[c.y]?.[c.x] === 0);
        if (options.length) next = options[Math.floor(Math.random() * options.length)];
      }
      if (next) { shade.tx = next.x; shade.ty = next.y; shade.moving = true; }
      shade.wait = 0.16 + Math.random() * 0.22;
    }
    if (shade.moving) {
      const speed = 2.45 + this.levelIndex * 0.12;
      const dx = shade.tx - shade.px, dy = shade.ty - shade.py;
      const dist = Math.hypot(dx, dy), step = speed * dt;
      if (dist <= step) {
        shade.px = shade.tx; shade.py = shade.ty;
        shade.x = shade.tx; shade.y = shade.ty; shade.moving = false;
      } else {
        shade.px += (dx / dist) * step;
        shade.py += (dy / dist) * step;
      }
    }
  }

  checkShadeTouch() {
    const p = this.player;
    if (p.invuln > 0 || !this.started) return;
    for (const shade of this.shades) {
      if (shade.stun > 0) continue;
      if (Math.hypot(shade.px - p.px, shade.py - p.py) < 0.48) {
        this.penalty += 5;
        this.flash = 1;
        this.shake = 9;
        this.audio.shadeHit();
        this.burst(p.px + 0.5, p.py + 0.5, '#8f7bff', 26, 2.6);
        p.x = this.maze.start.x; p.y = this.maze.start.y;
        p.px = p.x; p.py = p.y; p.moving = false; p.queue = [];
        p.invuln = 2.2;
        this.routePath = null;
        this.toast('👻 A shade snuffs your lantern! +5s, back to the entrance');
        this.syncHud();
        return;
      }
    }
  }

  gradeRun() {
    const efficiency = this.maze.par / Math.max(this.steps, this.maze.par);
    const shardRatio = this.shardsTaken() / 3;
    const timeRatio = Math.max(0, 1 - this.time / (this.maze.par * 1.15));
    const points = efficiency * 46 + shardRatio * 34 + timeRatio * 20;
    const grade = points >= 82 ? 'S' : points >= 64 ? 'A' : points >= 44 ? 'B' : 'C';
    const bonus = Math.round(points * 12) + this.shardsTaken() * 150;
    return { grade, points: Math.round(points), bonus };
  }

  completeLevel() {
    const { grade, points, bonus } = this.gradeRun();
    this.totalScore += bonus - this.hintCost;
    this.audio.win();
    for (let i = 0; i < 4; i++) {
      this.burst(this.maze.exit.x + 0.5, this.maze.exit.y + 0.4,
                 ['#ffd166', '#ff7ad9', '#5ee7ff', '#7ee08a'][i], 26, 3.4);
    }
    if (!GRADE_ORDER[this.bestGrade] || GRADE_ORDER[grade] > GRADE_ORDER[this.bestGrade]) {
      this.bestGrade = grade;
      localStorage.setItem('starfall-best-grade', grade);
      $('best-grade').textContent = grade;
    }
    const final = this.levelIndex === 7;
    this.mode = final ? 'victory' : 'complete';
    const stats = `<span class="grade">${grade}</span> &nbsp; ${points} pts<br>`
      + `Time ${formatTime(this.time + this.penalty)} &nbsp;·&nbsp; ${this.steps} steps (par ${this.maze.par})<br>`
      + `◆ ${this.shardsTaken()} / 3 shards &nbsp;·&nbsp; ${this.exploredPct()}% explored<br>`
      + `Score <b>${this.totalScore.toLocaleString()}</b>`;
    if (final) {
      this.showOverlay('Dawn breaks!',
        'You relit every grove of Starfall Hollow. The hedges bow, the shades applaud '
        + 'politely from a safe distance, and the stars clock off for the day.',
        '▶ Descend into deeper groves', stats);
    } else {
      this.showOverlay(`Grove ${this.levelIndex + 1} clear!`,
        grade === 'S' ? 'A flawless lantern-run. The fireflies are taking notes.'
          : 'The gate closes softly behind you. Deeper groves glow ahead.',
        `▶ Enter grove ${this.levelIndex + 2}`, stats);
    }
    this.syncHud();
  }

  // ---------- HUD ----------
  syncHud() {
    $('hud-time').textContent = formatTime(this.time + this.penalty);
    $('hud-steps').textContent = String(this.steps);
    $('hud-shards').textContent = `${this.shardsTaken()} / 3`;
    $('hud-score').textContent = this.liveScore().toLocaleString();
    $('map-pct').textContent = `${this.exploredPct()}% explored`;
    $('flare-fill').style.width = `${Math.round((1 - this.flareCooldown / 8) * 100)}%`;
    $('flare-label').textContent = this.flareCooldown > 0 ? `${this.flareCooldown.toFixed(0)}s` : 'ready';
    $('dash-fill').style.width = `${Math.round(this.stamina * 100)}%`;
    $('dash-label').textContent = this.stamina > 0.85 ? 'full' : `${Math.round(this.stamina * 100)}%`;
  }

  // ---------- screenshot staging (real game state, posed mid-run) ----------
  stageDemo({ progress, time, shards, hint }) {
    this.hideOverlay();
    this.mode = 'playing';
    this.started = true;
    const path = findPath(this.maze.grid, this.maze.start, this.maze.exit);
    const at = Math.max(2, Math.floor(path.length * progress));
    for (let i = 0; i <= at; i++) this.reveal(path[i].x, path[i].y, 2);
    this.reveal(this.maze.exit.x, this.maze.exit.y, 1);
    const here = path[at];
    this.player.x = here.x; this.player.y = here.y;
    this.player.px = here.x; this.player.py = here.y;
    this.player.face = 1;
    this.steps = at + 9;
    this.time = time;
    this.maze.shards.forEach((s, i) => { s.taken = i < shards; });
    if (hint) {
      const goal = this.maze.shards.find((s) => !s.taken) || this.maze.exit;
      this.hintPath = findPath(this.maze.grid, here, goal);
      this.hintUntil = performance.now() + 60000;
    }
    this.routePath = path.slice(at, at + 7);
    this.burst(here.x + 0.5, here.y + 0.5, '#ffd166', 16, 1.8);
    this.syncHud();
    // Freeze the clock for a clean cover frame; animation keeps breathing.
    this.mode = 'demo';
  }

  stageVictory() {
    this.loadLevel(7, { demo: true });
    this.hideOverlay();
    const path = findPath(this.maze.grid, this.maze.start, this.maze.exit);
    for (const cell of path) this.reveal(cell.x, cell.y, 2);
    this.player.x = this.maze.exit.x; this.player.y = this.maze.exit.y;
    this.player.px = this.player.x; this.player.py = this.player.y;
    this.maze.shards.forEach((s) => { s.taken = true; });
    this.steps = this.maze.par + 14;
    this.time = 118.4;
    this.totalScore = 6840 - 900 - Math.floor(this.exploredPct() * 1.5);
    this.mode = 'victory';
    const stats = `<span class="grade">S</span> &nbsp; 91 pts<br>`
      + `Time 1:58.4 &nbsp;·&nbsp; ${this.steps} steps (par ${this.maze.par})<br>`
      + `◆ 3 / 3 shards &nbsp;·&nbsp; ${this.exploredPct()}% explored<br>`
      + `Score <b>6,840</b>`;
    this.showOverlay('Dawn breaks!',
      'You relit every grove of Starfall Hollow. The hedges bow, the shades applaud '
      + 'politely from a safe distance, and the stars clock off for the day.',
      '▶ Descend into deeper groves', stats);
    this.syncHud();
  }
}

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
