// maze.js — grove generation: carved hedges, braided loops, shards, shades, thorns.
// A maze is a grid of cells; grid[y][x] is 1 for hedge wall, 0 for open path.
// Odd coordinates are rooms, even coordinates are the walls between them.

export const LEVELS = [
  { name: 'First Light',      cols: 13, rows: 9,  shades: 0, thorns: 0,  braid: 0.10 },
  { name: 'Firefly Lane',     cols: 15, rows: 11, shades: 1, thorns: 0,  braid: 0.12 },
  { name: 'Violet Deep',      cols: 17, rows: 11, shades: 1, thorns: 3,  braid: 0.14 },
  { name: 'Amber Thicket',    cols: 19, rows: 13, shades: 2, thorns: 5,  braid: 0.15 },
  { name: 'Frost Hollow',     cols: 21, rows: 13, shades: 2, thorns: 7,  braid: 0.16 },
  { name: 'Ember Maze',       cols: 23, rows: 15, shades: 3, thorns: 9,  braid: 0.17 },
  { name: 'The Starless Deep', cols: 25, rows: 15, shades: 3, thorns: 11, braid: 0.18 },
  { name: 'Heart of the Hollow', cols: 27, rows: 17, shades: 4, thorns: 13, braid: 0.20 },
];

export function levelSpec(index) {
  if (index < LEVELS.length) return LEVELS[index];
  const extra = index - LEVELS.length + 1; // endless deeper groves after dawn
  return {
    name: `Deeper Grove ${extra}`,
    cols: Math.min(31, 27 + extra * 2), rows: Math.min(19, 17 + extra * 2),
    shades: Math.min(6, 4 + extra), thorns: 13 + extra * 2, braid: 0.20,
  };
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function generateMaze(spec, rng) {
  const { cols, rows } = spec;
  const grid = Array.from({ length: rows }, () => new Array(cols).fill(1));
  // Recursive-backtracker carve over the room lattice.
  const stack = [[1, 1]];
  grid[1][1] = 0;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const options = DIRS
      .map(([dx, dy]) => [x + dx * 2, y + dy * 2, x + dx, y + dy])
      .filter(([nx, ny]) => nx > 0 && ny > 0 && nx < cols - 1 && ny < rows - 1 && grid[ny][nx] === 1);
    if (!options.length) { stack.pop(); continue; }
    const [nx, ny, wx, wy] = rng.pick(options);
    grid[wy][wx] = 0;
    grid[ny][nx] = 0;
    stack.push([nx, ny]);
  }
  // Braid: knock through some dead-end walls so loops reward clever routes.
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      if (grid[y][x] !== 0) continue;
      const walls = DIRS.filter(([dx, dy]) => grid[y + dy][x + dx] === 1);
      if (walls.length === 3 && rng() < spec.braid + 0.35) {
        const [dx, dy] = rng.pick(walls.filter(([wx, wy]) =>
          x + wx * 2 > 0 && y + wy * 2 > 0 && x + wx * 2 < cols - 1 && y + wy * 2 < rows - 1));
        if (dx !== undefined) grid[y + dy][x + dx] = 0;
      }
    }
  }
  const start = { x: 1, y: 1 };
  const dist = bfsDistances(grid, start);
  // Exit: the reachable room farthest from the entrance, biased to the far corner.
  let exit = { x: cols - 2, y: rows - 2 }, best = -1;
  for (let y = 1; y < rows - 1; y += 2) {
    for (let x = 1; x < cols - 1; x += 2) {
      const score = (dist[y][x] ?? 0) + (x + y) * 0.6;
      if (score > best) { best = score; exit = { x, y }; }
    }
  }
  const par = dist[exit.y][exit.x];
  // Shards: three dead ends (or far rooms) spread away from the direct route.
  const deadEnds = [];
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      if (grid[y][x] !== 0) continue;
      const open = DIRS.filter(([dx, dy]) => grid[y + dy][x + dx] === 0).length;
      if (open === 1 && dist[y][x] > 4) deadEnds.push({ x, y, d: dist[y][x] });
    }
  }
  rng.shuffle(deadEnds);
  deadEnds.sort((a, b) => b.d - a.d);
  const shards = [];
  for (const cell of deadEnds) {
    if (shards.length >= 3) break;
    if (cell.x === exit.x && cell.y === exit.y) continue;
    if (shards.some((s) => Math.abs(s.x - cell.x) + Math.abs(s.y - cell.y) < 5)) continue;
    shards.push({ x: cell.x, y: cell.y, taken: false });
  }
  while (shards.length < 3) { // tiny groves may lack dead ends; use far rooms
    const x = 1 + rng.int((cols - 1) / 2) * 2, y = 1 + rng.int((rows - 1) / 2) * 2;
    if ((dist[y][x] ?? 0) > 6 && !shards.some((s) => s.x === x && s.y === y)
        && !(x === exit.x && y === exit.y)) shards.push({ x, y, taken: false });
  }
  // Thorns: scattered path tiles away from start, exit and shards.
  const thorns = new Set();
  let guard = 0;
  while (thorns.size < spec.thorns && guard++ < 400) {
    const x = 1 + rng.int(cols - 2), y = 1 + rng.int(rows - 2);
    if (grid[y][x] !== 0 || (dist[y][x] ?? 0) < 7) continue;
    if ((x === exit.x && y === exit.y) || shards.some((s) => s.x === x && s.y === y)) continue;
    thorns.add(`${x},${y}`);
  }
  // Shades spawn far from the entrance, spread apart.
  const shadeSpawns = [];
  guard = 0;
  while (shadeSpawns.length < spec.shades && guard++ < 600) {
    const x = 1 + rng.int((cols - 1) / 2) * 2, y = 1 + rng.int((rows - 1) / 2) * 2;
    if ((dist[y][x] ?? 0) < par * 0.45) continue;
    if (shadeSpawns.some((s) => Math.abs(s.x - x) + Math.abs(s.y - y) < 6)) continue;
    shadeSpawns.push({ x, y });
  }
  return { grid, cols, rows, start, exit, par, shards, thorns, shadeSpawns };
}

export function bfsDistances(grid, from) {
  const rows = grid.length, cols = grid[0].length;
  const dist = Array.from({ length: rows }, () => new Array(cols).fill(null));
  const queue = [[from.x, from.y]];
  dist[from.y][from.x] = 0;
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (grid[ny][nx] === 1 || dist[ny][nx] !== null) continue;
      dist[ny][nx] = dist[y][x] + 1;
      queue.push([nx, ny]);
    }
  }
  return dist;
}

export function findPath(grid, from, to) {
  const rows = grid.length, cols = grid[0].length;
  const prev = new Map([[`${from.x},${from.y}`, null]]);
  const queue = [[from.x, from.y]];
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    if (x === to.x && y === to.y) break;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy, key = `${nx},${ny}`;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (grid[ny][nx] === 1 || prev.has(key)) continue;
      prev.set(key, [x, y]);
      queue.push([nx, ny]);
    }
  }
  if (!prev.has(`${to.x},${to.y}`)) return null;
  const path = [];
  let cur = [to.x, to.y];
  while (cur) { path.push({ x: cur[0], y: cur[1] }); cur = prev.get(`${cur[0]},${cur[1]}`); }
  return path.reverse();
}
