// render.js — canvas painting: hedge walls, lantern light, shades, gate, minimap.
// Everything is drawn in code; the game ships no image files.

export const PALETTES = [
  { sky: ['#123a2e', '#0b2440'], pathA: '#f2dfae', pathB: '#e8cf96', wallA: '#2e9e63', wallB: '#17603d', wallTop: '#57c982', flower: '#ffd166', glow: '#ffd166' },
  { sky: ['#1c2a5e', '#0e1c3e'], pathA: '#e9e2c8', pathB: '#d9cfb0', wallA: '#3f7fbf', wallB: '#234e7d', wallTop: '#6fb3e8', flower: '#5ee7ff', glow: '#5ee7ff' },
  { sky: ['#34145e', '#180b3d'], pathA: '#f0dcbb', pathB: '#e2c69c', wallA: '#7a4fc9', wallB: '#47267f', wallTop: '#a87fe8', flower: '#ff7ad9', glow: '#ff7ad9' },
  { sky: ['#4a2408', '#24102e'], pathA: '#f6e3b4', pathB: '#ecc98d', wallA: '#c46a24', wallB: '#7d3d12', wallTop: '#eda24f', flower: '#ffe9ad', glow: '#ffb03a' },
  { sky: ['#0d3550', '#0a1e3d'], pathA: '#eef6fb', pathB: '#d7e9f4', wallA: '#3d9db8', wallB: '#1d5f7a', wallTop: '#7fd4ea', flower: '#ffffff', glow: '#aef1ff' },
  { sky: ['#4a120e', '#260a24'], pathA: '#f2d8ae', pathB: '#e4bd8a', wallA: '#b8452e', wallB: '#6e2417', wallTop: '#e87a52', flower: '#ffd166', glow: '#ff9a3c' },
  { sky: ['#101038', '#070722'], pathA: '#ded8f2', pathB: '#c6bde4', wallA: '#4a4a9e', wallB: '#28285e', wallTop: '#7a7ad0', flower: '#c9c2ff', glow: '#b8b0ff' },
  { sky: ['#2e0f4a', '#0d2b2e'], pathA: '#f6e7c2', pathB: '#ecd3a0', wallA: '#1f9e8a', wallB: '#0f5f52', wallTop: '#4fd8bd', flower: '#ffd166', glow: '#ffd166' },
];

export function paletteFor(levelIndex) {
  return PALETTES[levelIndex % PALETTES.length];
}

export function boardLayout(canvas, maze) {
  const margin = 26;
  const tile = Math.floor(Math.min((canvas.width - margin * 2) / maze.cols,
                                   (canvas.height - margin * 2) / maze.rows));
  return {
    tile,
    ox: Math.round((canvas.width - tile * maze.cols) / 2),
    oy: Math.round((canvas.height - tile * maze.rows) / 2),
  };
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

export function drawScene(ctx, canvas, state, now) {
  const { maze, palette } = state;
  const { tile, ox, oy } = boardLayout(canvas, maze);
  const cx = (x) => ox + (x + 0.5) * tile;
  const cy = (y) => oy + (y + 0.5) * tile;

  // Twilight backdrop with drifting stars.
  const sky = ctx.createLinearGradient(0, 0, 0, canvas.height);
  sky.addColorStop(0, palette.sky[0]);
  sky.addColorStop(1, palette.sky[1]);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (const star of state.stars) {
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(now / 900 + star.p));
    ctx.fillStyle = `rgba(255,246,214,${0.75 * tw})`;
    ctx.beginPath();
    ctx.arc(star.x * canvas.width, star.y * canvas.height, star.r, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  if (state.shake > 0) {
    ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
  }

  // Board shadow slab.
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  roundRect(ctx, ox - 12, oy - 6, tile * maze.cols + 24, tile * maze.rows + 26, 22);
  ctx.fill();

  // Paths first, then hedge walls with a lit top edge.
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      const px = ox + x * tile, py = oy + y * tile;
      if (maze.grid[y][x] === 0) {
        ctx.fillStyle = (x + y) % 2 ? palette.pathA : palette.pathB;
        ctx.fillRect(px, py, tile + 1, tile + 1);
        const pebble = state.hash(x, y, 7);
        if (pebble > 0.72) {
          ctx.fillStyle = 'rgba(120,90,40,0.20)';
          ctx.beginPath();
          ctx.arc(px + tile * (0.25 + pebble * 0.5), py + tile * 0.68, Math.max(1.6, tile * 0.055), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (maze.grid[y][x] !== 1) continue;
      const px = ox + x * tile, py = oy + y * tile;
      const g = ctx.createLinearGradient(px, py, px, py + tile);
      g.addColorStop(0, palette.wallTop);
      g.addColorStop(0.34, palette.wallA);
      g.addColorStop(1, palette.wallB);
      ctx.fillStyle = g;
      roundRect(ctx, px + 1, py + 1, tile - 2, tile - 2, Math.min(9, tile * 0.26));
      ctx.fill();
      // Leafy speckles + the odd glowing flower, stable per tile.
      const h1 = state.hash(x, y, 1), h2 = state.hash(x, y, 2);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.beginPath();
      ctx.arc(px + tile * (0.22 + h1 * 0.5), py + tile * (0.2 + h2 * 0.4), Math.max(1.5, tile * 0.07), 0, Math.PI * 2);
      ctx.fill();
      if (h1 > 0.86) {
        ctx.fillStyle = palette.flower;
        ctx.shadowColor = palette.flower;
        ctx.shadowBlur = 9;
        ctx.beginPath();
        ctx.arc(px + tile * 0.72, py + tile * 0.3, Math.max(2.2, tile * 0.1), 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }
    }
  }

  // Thorn patches.
  for (const key of maze.thorns) {
    const [x, y] = key.split(',').map(Number);
    ctx.strokeStyle = '#1d5c33';
    ctx.lineWidth = Math.max(2, tile * 0.09);
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const bx = ox + x * tile + tile * (0.24 + i * 0.26);
      const by = oy + (y + 1) * tile - tile * 0.16;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + tile * 0.08, by - tile * 0.34, bx + (i - 1) * tile * 0.14, by - tile * 0.52);
      ctx.stroke();
    }
    ctx.fillStyle = '#ff5d7a';
    ctx.beginPath();
    ctx.arc(cx(x), cy(y) - tile * 0.08, Math.max(2, tile * 0.09), 0, Math.PI * 2);
    ctx.fill();
  }

  drawGate(ctx, cx(maze.exit.x), cy(maze.exit.y), tile, now);
  drawEntrance(ctx, cx(maze.start.x), cy(maze.start.y), tile);

  // Hint / click-route dotted trails.
  drawTrail(ctx, state.hintPath, cx, cy, tile, '#5ee7ff', now);
  drawTrail(ctx, state.routePath, cx, cy, tile, 'rgba(255,209,102,0.95)', now);

  // Moon shards: spinning pink diamonds with a halo.
  for (const shard of maze.shards) {
    if (shard.taken) continue;
    const bob = Math.sin(now / 420 + shard.x) * tile * 0.07;
    const sx = cx(shard.x), sy = cy(shard.y) + bob, r = tile * 0.30;
    const halo = ctx.createRadialGradient(sx, sy, 0, sx, sy, tile * 0.85);
    halo.addColorStop(0, 'rgba(255,122,217,0.55)');
    halo.addColorStop(1, 'rgba(255,122,217,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(sx, sy, tile * 0.85, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(Math.sin(now / 600 + shard.y) * 0.35);
    const gem = ctx.createLinearGradient(0, -r, 0, r);
    gem.addColorStop(0, '#ffe0f6'); gem.addColorStop(0.5, '#ff7ad9'); gem.addColorStop(1, '#c92a9e');
    ctx.fillStyle = gem;
    ctx.strokeStyle = '#fff0fa'; ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -r); ctx.lineTo(r * 0.72, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.72, 0);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath(); ctx.arc(-r * 0.2, -r * 0.3, r * 0.16, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // Lantern light pool under the actors, so faces stay crisp.
  const lx = cx(state.player.px), ly = cy(state.player.py);
  const pool = ctx.createRadialGradient(lx, ly, tile * 0.4, lx, ly, tile * 3.4);
  pool.addColorStop(0, 'rgba(255,214,120,0.30)');
  pool.addColorStop(0.6, 'rgba(255,180,80,0.12)');
  pool.addColorStop(1, 'rgba(255,180,80,0)');
  ctx.fillStyle = pool;
  ctx.beginPath(); ctx.arc(lx, ly, tile * 3.4, 0, Math.PI * 2); ctx.fill();

  for (const shade of state.shades) drawShade(ctx, cx(shade.px), cy(shade.py), tile, now, shade);
  drawPlayer(ctx, cx(state.player.px), cy(state.player.py), tile, now, state.player);

  // Flare shockwave.
  if (state.flareFx > 0) {
    const t = 1 - state.flareFx;
    ctx.strokeStyle = `rgba(255,233,173,${0.85 * state.flareFx})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(lx, ly, tile * (0.6 + t * 4.6), 0, Math.PI * 2);
    ctx.stroke();
  }

  // Particles and fireflies.
  for (const p of state.particles) {
    ctx.fillStyle = p.color;
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.beginPath();
    ctx.arc(ox + p.x * tile, oy + p.y * tile, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of state.fireflies) {
    const fx = ox + f.x * tile + Math.sin(now / 700 + f.p) * 9;
    const fy = oy + f.y * tile + Math.cos(now / 900 + f.p * 2) * 7;
    ctx.fillStyle = `rgba(255,240,170,${0.35 + 0.55 * Math.abs(Math.sin(now / 500 + f.p))})`;
    ctx.shadowColor = '#ffe9ad'; ctx.shadowBlur = 8;
    ctx.beginPath(); ctx.arc(fx, fy, 2.1, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
  }
  ctx.restore();

  // Soft vignette so the board edge melts into the page.
  const vig = ctx.createRadialGradient(canvas.width / 2, canvas.height / 2, canvas.height * 0.42,
                                       canvas.width / 2, canvas.height / 2, canvas.height * 0.95);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(4,2,20,0.42)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (state.flash > 0) {
    ctx.fillStyle = `rgba(150,90,255,${0.30 * state.flash})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
}

function drawGate(ctx, gx, gy, tile, now) {
  const pulse = 0.75 + 0.25 * Math.sin(now / 380);
  // Beacon pillar so the way out is findable from anywhere.
  const beam = ctx.createLinearGradient(gx, gy - tile * 3.4, gx, gy);
  beam.addColorStop(0, 'rgba(255,209,102,0)');
  beam.addColorStop(1, `rgba(255,209,102,${0.42 * pulse})`);
  ctx.fillStyle = beam;
  ctx.fillRect(gx - tile * 0.30, gy - tile * 3.4, tile * 0.60, tile * 3.4);
  const halo = ctx.createRadialGradient(gx, gy, 0, gx, gy, tile * 1.25);
  halo.addColorStop(0, `rgba(255,220,140,${0.85 * pulse})`);
  halo.addColorStop(1, 'rgba(255,180,60,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(gx, gy, tile * 1.25, 0, Math.PI * 2); ctx.fill();
  // Stone arch with a glowing door.
  const w = tile * 0.78, h = tile * 0.92;
  ctx.fillStyle = '#5a4632';
  roundRect(ctx, gx - w / 2, gy - h / 2, w, h, tile * 0.30);
  ctx.fill();
  const door = ctx.createLinearGradient(gx, gy - h / 2, gx, gy + h / 2);
  door.addColorStop(0, '#fff6d8'); door.addColorStop(0.55, '#ffd166'); door.addColorStop(1, '#ff9a3c');
  ctx.fillStyle = door;
  roundRect(ctx, gx - w * 0.34, gy - h * 0.36, w * 0.68, h * 0.82, tile * 0.22);
  ctx.fill();
  // EXIT label on a dark pill, readable over any wall colour.
  const labelW = tile * 1.06, labelH = Math.max(17, tile * 0.42);
  ctx.fillStyle = 'rgba(42,21,3,0.92)';
  roundRect(ctx, gx - labelW / 2, gy - h / 2 - labelH * 0.72, labelW, labelH, labelH / 2);
  ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.fillStyle = '#ffe9ad';
  ctx.font = `900 ${Math.max(11, tile * 0.30)}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('EXIT', gx, gy - h / 2 - labelH * 0.72 + labelH * 0.72);
  // Orbiting sparkles.
  for (let i = 0; i < 5; i++) {
    const a = now / 620 + (i * Math.PI * 2) / 5;
    ctx.fillStyle = 'rgba(255,243,196,0.95)';
    ctx.beginPath();
    ctx.arc(gx + Math.cos(a) * tile * 0.62, gy + Math.sin(a) * tile * 0.5, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawEntrance(ctx, ex, ey, tile) {
  ctx.fillStyle = 'rgba(20,60,90,0.85)';
  roundRect(ctx, ex - tile * 0.36, ey - tile * 0.30, tile * 0.72, tile * 0.60, 8);
  ctx.fill();
  ctx.strokeStyle = '#5ee7ff'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = '#c9f6ff';
  ctx.font = `900 ${Math.max(11, tile * 0.36)}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('IN', ex, ey + tile * 0.13);
}

function drawTrail(ctx, path, cx, cy, tile, color, now) {
  if (!path || path.length < 2) return;
  ctx.fillStyle = color;
  for (let i = 1; i < path.length; i++) {
    const wob = 0.75 + 0.25 * Math.sin(now / 160 - i * 0.7);
    ctx.globalAlpha = 0.35 + 0.6 * (i / path.length);
    ctx.beginPath();
    ctx.arc(cx(path[i].x), cy(path[i].y), Math.max(2.4, tile * 0.11) * wob, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawPlayer(ctx, px, py, tile, now, player) {
  const bob = player.moving ? Math.abs(Math.sin(now / 90)) * tile * 0.08 : Math.sin(now / 480) * tile * 0.03;
  const blink = player.invuln > 0 && Math.floor(now / 90) % 2 === 0;
  ctx.save();
  ctx.translate(px, py - bob);
  if (blink) ctx.globalAlpha = 0.45;
  // Shadow.
  ctx.fillStyle = 'rgba(60,35,5,0.35)';
  ctx.beginPath(); ctx.ellipse(0, tile * 0.40 + bob, tile * 0.30, tile * 0.11, 0, 0, Math.PI * 2); ctx.fill();
  // Cloak.
  const cloak = ctx.createLinearGradient(0, -tile * 0.42, 0, tile * 0.42);
  cloak.addColorStop(0, '#ff8a5c'); cloak.addColorStop(1, '#d94f30');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(0, -tile * 0.44);
  ctx.quadraticCurveTo(tile * 0.40, -tile * 0.1, tile * 0.34, tile * 0.40);
  ctx.quadraticCurveTo(0, tile * 0.28, -tile * 0.34, tile * 0.40);
  ctx.quadraticCurveTo(-tile * 0.40, -tile * 0.1, 0, -tile * 0.44);
  ctx.fill();
  // Face.
  ctx.fillStyle = '#ffe3c2';
  ctx.beginPath(); ctx.arc(0, -tile * 0.16, tile * 0.215, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3a2410';
  const look = player.face * tile * 0.05;
  ctx.beginPath(); ctx.arc(-tile * 0.075 + look, -tile * 0.17, tile * 0.032, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(tile * 0.075 + look, -tile * 0.17, tile * 0.032, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#3a2410'; ctx.lineWidth = Math.max(1.4, tile * 0.035); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(look, -tile * 0.10, tile * 0.075, 0.25, Math.PI - 0.25); ctx.stroke();
  // Hood rim.
  ctx.strokeStyle = '#b93a20'; ctx.lineWidth = Math.max(2.4, tile * 0.09);
  ctx.beginPath(); ctx.arc(0, -tile * 0.16, tile * 0.27, Math.PI * 0.95, Math.PI * 2.05); ctx.stroke();
  // Swinging lantern in the leading hand.
  const swing = Math.sin(now / 260) * tile * 0.06;
  const lx = player.face * tile * 0.42, ly = tile * 0.10 + swing;
  const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, tile * 0.62);
  glow.addColorStop(0, 'rgba(255,240,190,0.95)');
  glow.addColorStop(1, 'rgba(255,180,60,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(lx, ly, tile * 0.62, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#6b4423';
  roundRect(ctx, lx - tile * 0.11, ly - tile * 0.16, tile * 0.22, tile * 0.32, 4);
  ctx.fill();
  ctx.fillStyle = '#fff3c4';
  roundRect(ctx, lx - tile * 0.07, ly - tile * 0.11, tile * 0.14, tile * 0.22, 3);
  ctx.fill();
  ctx.restore();
}

function drawShade(ctx, sx, sy, tile, now, shade) {
  const hover = Math.sin(now / 340 + shade.seed) * tile * 0.07;
  ctx.save();
  ctx.translate(sx, sy + hover);
  if (shade.stun > 0) ctx.globalAlpha = 0.55;
  const body = ctx.createLinearGradient(0, -tile * 0.46, 0, tile * 0.44);
  body.addColorStop(0, '#4a2f8f'); body.addColorStop(1, '#1c1145');
  ctx.fillStyle = body;
  ctx.shadowColor = 'rgba(120,80,255,0.65)'; ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.moveTo(-tile * 0.32, tile * 0.42);
  ctx.quadraticCurveTo(-tile * 0.40, -tile * 0.30, 0, -tile * 0.46);
  ctx.quadraticCurveTo(tile * 0.40, -tile * 0.30, tile * 0.32, tile * 0.42);
  for (let i = 0; i < 4; i++) { // wavy hem
    const x0 = tile * 0.32 - i * tile * 0.16;
    ctx.quadraticCurveTo(x0 - tile * 0.08, tile * (0.30 + 0.06 * Math.sin(now / 180 + i)), x0 - tile * 0.16, tile * 0.42);
  }
  ctx.closePath(); ctx.fill();
  ctx.shadowBlur = 0;
  // Glowing eyes; spirals when stunned by a flare.
  ctx.fillStyle = shade.stun > 0 ? '#ffe9ad' : '#ff5d7a';
  ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 9;
  ctx.beginPath(); ctx.arc(-tile * 0.13, -tile * 0.14, tile * 0.055, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(tile * 0.13, -tile * 0.14, tile * 0.055, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(220,200,255,0.85)';
  ctx.lineWidth = Math.max(1.6, tile * 0.045); ctx.lineCap = 'round';
  ctx.beginPath();
  if (shade.stun > 0) ctx.arc(0, tile * 0.08, tile * 0.09, 0, Math.PI * 1.6);
  else ctx.arc(0, tile * 0.16, tile * 0.11, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
  ctx.restore();
}

export function drawMinimap(ctx, canvas, state) {
  const { maze, palette } = state;
  const tile = Math.min(canvas.width / maze.cols, canvas.height / maze.rows);
  const ox = (canvas.width - tile * maze.cols) / 2;
  const oy = (canvas.height - tile * maze.rows) / 2;
  ctx.fillStyle = '#0d0930';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (let y = 0; y < maze.rows; y++) {
    for (let x = 0; x < maze.cols; x++) {
      if (!state.explored.has(`${x},${y}`)) continue;
      ctx.fillStyle = maze.grid[y][x] === 1 ? palette.wallB : palette.pathA;
      ctx.fillRect(ox + x * tile, oy + y * tile, tile + 0.5, tile + 0.5);
    }
  }
  const dot = (x, y, r, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ox + (x + 0.5) * tile, oy + (y + 0.5) * tile, r, 0, Math.PI * 2);
    ctx.fill();
  };
  if (state.explored.has(`${maze.exit.x},${maze.exit.y}`)) {
    ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 8;
    dot(maze.exit.x, maze.exit.y, Math.max(3.4, tile * 0.42), '#ffd166');
    ctx.shadowBlur = 0;
  }
  for (const shard of maze.shards) {
    if (!shard.taken && state.explored.has(`${shard.x},${shard.y}`)) {
      dot(shard.x, shard.y, Math.max(2.6, tile * 0.32), '#ff7ad9');
    }
  }
  for (const shade of state.shades) {
    if (state.explored.has(`${shade.x},${shade.y}`)) dot(shade.x, shade.y, Math.max(2.6, tile * 0.32), '#8f7bff');
  }
  // Player: white ring with a warm core, readable at any size.
  const px = ox + (state.player.px + 0.5) * tile, py = oy + (state.player.py + 0.5) * tile;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(px, py, Math.max(4.4, tile * 0.52), 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ff7a3c';
  ctx.beginPath(); ctx.arc(px, py, Math.max(3, tile * 0.36), 0, Math.PI * 2); ctx.fill();
}
