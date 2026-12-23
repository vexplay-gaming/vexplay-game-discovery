/**
 * Self-contained, playable HTML5 Canvas sandbox games served on `/play/:slug`.
 * These run strictly inside `sandbox="allow-scripts"` with zero access to the
 * parent DOM, cookies, or localStorage.
 */

interface PlayableMeta {
  title: string;
  accent: string;
  mode: 'racer' | 'pong' | 'runner' | 'puzzle' | 'collector' | 'grid';
}

const GAMES: Record<string, PlayableMeta> = {
  'solaris-drift': { title: 'Solaris Drift', accent: '#FF5E1A', mode: 'racer' },
  'prism-forge': { title: 'Prism Forge', accent: '#F59E0B', mode: 'puzzle' },
  'rooftop-relay': { title: 'Rooftop Relay', accent: '#FF6B2C', mode: 'runner' },
  'lantern-aqueduct': { title: 'Lantern Aqueduct', accent: '#D4A359', mode: 'collector' },
  'iron-fjord': { title: 'Iron Fjord', accent: '#64A2C9', mode: 'grid' },
  'orbital-pong': { title: 'Orbital Deflect', accent: '#FF5E1A', mode: 'pong' },
  'harbor-dash': { title: 'Harbor Match', accent: '#E07A5F', mode: 'grid' },
  'skyline-ascent': { title: 'Skyline Ascent', accent: '#FF7338', mode: 'runner' },
  'vector-court': { title: 'Vector Court', accent: '#F4F6F9', mode: 'pong' },
  'signal-switch': { title: 'Signal Switch', accent: '#EAB308', mode: 'puzzle' },
  'cipher-sum': { title: 'Cipher Sum', accent: '#38BDF8', mode: 'grid' },
  'duel-hex': { title: 'Duel Hex', accent: '#F97316', mode: 'grid' },
};

export function renderPlayableGameHtml(slug: string): string | null {
  const meta = GAMES[slug];
  if (!meta) return null;

  const safeTitle = meta.title.replace(/[<>&"']/g, '');
  const safeAccent = meta.accent;
  const safeMode = meta.mode;

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
<title>${safeTitle}</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 100%; height: 100%; overflow: hidden;
    background: #0B0D10; color: #F5F7FA;
    font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;
    user-select: none; -webkit-user-select: none;
  }
  canvas { display: block; width: 100%; height: 100%; cursor: pointer; }
  .hud {
    position: fixed; top: 16px; left: 20px; right: 20px;
    display: flex; justify-content: space-between; align-items: center;
    pointer-events: none; font-variant-numeric: tabular-nums;
  }
  .label { font-size: 13px; color: #949BA8; letter-spacing: 0.02em; }
  .score { font-size: 20px; font-weight: 700; color: #F5F7FA; }
  .overlay {
    position: fixed; inset: 0; display: flex; flex-direction: column;
    align-items: center; justify-content: center; gap: 14px;
    background: rgba(11,13,16,0.72); backdrop-filter: blur(4px);
    transition: opacity 0.2s ease;
  }
  .overlay.hidden { opacity: 0; pointer-events: none; }
  .title { font-size: 28px; font-weight: 700; letter-spacing: -0.02em; }
  .hint { font-size: 14px; color: #A6ADBB; max-width: 340px; text-align: center; line-height: 1.5; }
  .btn {
    padding: 10px 26px; border: 0; border-radius: 6px;
    background: ${safeAccent}; color: #0B0D10; font-size: 14px; font-weight: 700;
    cursor: pointer; transition: transform 0.12s ease, opacity 0.12s ease;
  }
  .btn:hover { transform: translateY(-1px); opacity: 0.94; }
</style>
</head>
<body>
<canvas id="c"></canvas>
<div class="hud">
  <span class="label">${safeTitle}</span>
  <span class="score" id="score">0</span>
</div>
<div class="overlay" id="overlay">
  <div class="title" id="otitle">${safeTitle}</div>
  <div class="hint" id="ohint"></div>
  <button class="btn" id="startBtn">Play Now</button>
</div>
<script>
(() => {
  const mode = ${JSON.stringify(safeMode)};
  const accent = ${JSON.stringify(safeAccent)};
  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d');
  const scoreEl = document.getElementById('score');
  const overlay = document.getElementById('overlay');
  const otitle = document.getElementById('otitle');
  const ohint = document.getElementById('ohint');
  const startBtn = document.getElementById('startBtn');

  let W = 800, H = 500, dpr = 1;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  const keys = {};
  window.addEventListener('keydown', e => {
    keys[e.code] = true;
    if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space'].includes(e.code)) e.preventDefault();
    if (!running && e.code === 'Space') start();
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; });

  let pointerX = W / 2, pointerY = H / 2, pointerDown = false;
  canvas.addEventListener('pointermove', e => { pointerX = e.clientX; pointerY = e.clientY; });
  canvas.addEventListener('pointerdown', e => { pointerX = e.clientX; pointerY = e.clientY; pointerDown = true; handleTap(e.clientX, e.clientY); });
  canvas.addEventListener('pointerup', () => { pointerDown = false; });

  let running = false, score = 0, raf = 0, lastT = 0;

  function setScore(v) { score = Math.max(0, Math.floor(v)); scoreEl.textContent = String(score); }
  function endGame(msg) {
    running = false;
    otitle.textContent = msg || 'Session Complete';
    ohint.textContent = 'Final score: ' + score + '. Press Play Again or Space for another run.';
    startBtn.textContent = 'Play Again';
    overlay.classList.remove('hidden');
  }

  // ---- Mode States ----
  let state = {};
  const hints = {
    racer: 'Use Arrow Left/Right, A/D, or hold left/right side to weave past canyon barriers.',
    pong: 'Move mouse/touch or Arrow keys to deflect the kinetic orb and build your streak.',
    runner: 'Press Space, Up, W, or click/tap to leap across brutalist rooftop gaps.',
    collector: 'Use Arrow keys or WASD (or tap toward a direction) to gather golden lantern shards.',
    puzzle: 'Click or tap tiles to toggle amber nodes and light up every cell on the board.',
    grid: 'Click or tap highlighted cells before the pulse fades to chain combos.',
  };
  ohint.textContent = hints[mode] || hints.racer;

  function initMode() {
    setScore(0);
    if (mode === 'racer') {
      state = { x: W / 2, vx: 0, speed: 280, gates: [], timer: 0, spawn: 0 };
    } else if (mode === 'pong') {
      state = { angle: Math.PI / 2, bx: W / 2, by: H / 2 - 40, bvx: 220, bvy: 190, trail: [] };
    } else if (mode === 'runner') {
      state = { py: H * 0.65, vy: 0, onGround: true, obstacles: [], spawn: 0.7, speed: 320, dist: 0 };
    } else if (mode === 'collector') {
      state = {
        x: W / 2, y: H / 2,
        shards: Array.from({ length: 5 }, () => spawnShard()),
        hazards: [{ x: W * 0.2, y: H * 0.3, vx: 110, vy: 95 }, { x: W * 0.8, y: H * 0.7, vx: -100, vy: 120 }],
      };
    } else if (mode === 'puzzle') {
      const size = 4;
      const grid = Array.from({ length: size }, () => Array(size).fill(false));
      // Solvable scramble
      for (let i = 0; i < 6; i++) toggleLight(grid, size, Math.floor(Math.random() * size), Math.floor(Math.random() * size));
      state = { size, grid, moves: 0 };
    } else {
      state = { activeIdx: Math.floor(Math.random() * 16), timer: 1.5, streak: 0, lives: 3 };
    }
  }

  function spawnShard() {
    return { x: 40 + Math.random() * (W - 80), y: 70 + Math.random() * (H - 120), r: 8 };
  }
  function toggleLight(grid, size, r, c) {
    [[0,0],[1,0],[-1,0],[0,1],[0,-1]].forEach(([dr, dc]) => {
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < size && nc >= 0 && nc < size) grid[nr][nc] = !grid[nr][nc];
    });
  }

  function handleTap(x, y) {
    if (!running) return;
    if (mode === 'runner' && state.onGround) {
      state.vy = -520; state.onGround = false;
    } else if (mode === 'puzzle') {
      const cell = Math.min(82, Math.floor(Math.min(W, H - 100) / state.size) - 10);
      const total = cell * state.size + (state.size - 1) * 10;
      const ox = (W - total) / 2, oy = (H - total) / 2 + 10;
      const c = Math.floor((x - ox) / (cell + 10));
      const r = Math.floor((y - oy) / (cell + 10));
      if (r >= 0 && r < state.size && c >= 0 && c < state.size) {
        toggleLight(state.grid, state.size, r, c);
        state.moves++;
        setScore(state.moves);
        if (state.grid.every(row => row.every(Boolean))) {
          endGame('Board Solved in ' + state.moves + ' moves');
        }
      }
    } else if (mode === 'grid') {
      const size = 4;
      const cell = Math.min(84, Math.floor(Math.min(W, H - 110) / size) - 10);
      const total = cell * size + (size - 1) * 10;
      const ox = (W - total) / 2, oy = (H - total) / 2 + 12;
      const c = Math.floor((x - ox) / (cell + 10));
      const r = Math.floor((y - oy) / (cell + 10));
      if (r >= 0 && r < size && c >= 0 && c < size) {
        if (r * size + c === state.activeIdx) {
          state.streak++;
          setScore(score + 10 + state.streak * 2);
          state.timer = Math.max(0.55, 1.45 - state.streak * 0.04);
          let next = Math.floor(Math.random() * 16);
          if (next === state.activeIdx) next = (next + 1) % 16;
          state.activeIdx = next;
        } else {
          state.streak = 0; state.lives--;
          if (state.lives <= 0) endGame('Game Over');
        }
      }
    }
  }

  function start() {
    initMode();
    running = true;
    overlay.classList.add('hidden');
    lastT = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
  }
  startBtn.addEventListener('click', start);

  function loop(now) {
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#0B0D10';
    ctx.fillRect(0, 0, W, H);

    // Subtle background grid
    ctx.strokeStyle = 'rgba(255,255,255,0.035)';
    ctx.lineWidth = 1;
    for (let gx = 0; gx < W; gx += 48) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke(); }
    for (let gy = 0; gy < H; gy += 48) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }

    if (mode === 'racer') updateRacer(dt);
    else if (mode === 'pong') updatePong(dt);
    else if (mode === 'runner') updateRunner(dt);
    else if (mode === 'collector') updateCollector(dt);
    else if (mode === 'puzzle') drawPuzzle();
    else updateGrid(dt);

    if (running) raf = requestAnimationFrame(loop);
  }

  function updateRacer(dt) {
    const moveL = keys.ArrowLeft || keys.KeyA || (pointerDown && pointerX < W / 2);
    const moveR = keys.ArrowRight || keys.KeyD || (pointerDown && pointerX >= W / 2);
    const ax = (moveR ? 1 : 0) - (moveL ? 1 : 0);
    state.vx = state.vx * 0.84 + ax * 460 * dt * 8;
    state.x = Math.max(40, Math.min(W - 40, state.x + state.vx * dt));
    state.speed = Math.min(540, state.speed + dt * 10);
    state.timer += dt;
    state.spawn -= dt;
    setScore(state.timer * 15);

    if (state.spawn <= 0) {
      const gapW = Math.max(120, Math.min(200, W * 0.25));
      const gapX = gapW / 2 + 40 + Math.random() * (W - gapW - 80);
      state.gates.push({ y: -24, gapX, gapW });
      state.spawn = Math.max(0.75, 1.35 - state.timer * 0.015);
    }

    const shipY = H - 72;
    ctx.fillStyle = '#1E2430';
    state.gates.forEach(g => {
      g.y += state.speed * dt;
      ctx.fillStyle = '#232A38';
      ctx.fillRect(0, g.y, g.gapX - g.gapW / 2, 18);
      ctx.fillRect(g.gapX + g.gapW / 2, g.y, W - (g.gapX + g.gapW / 2), 18);
      ctx.fillStyle = accent;
      ctx.fillRect(g.gapX - g.gapW / 2 - 4, g.y, 4, 18);
      ctx.fillRect(g.gapX + g.gapW / 2, g.y, 4, 18);

      if (g.y + 18 > shipY - 12 && g.y < shipY + 14) {
        if (Math.abs(state.x - g.gapX) > g.gapW / 2 - 10) {
          endGame('Gate Impact');
        }
      }
    });
    state.gates = state.gates.filter(g => g.y < H + 30);

    // Racer craft
    ctx.save();
    ctx.translate(state.x, shipY);
    ctx.rotate(state.vx * 0.0005);
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.moveTo(-7, 16); ctx.lineTo(0, 32 + Math.random() * 8); ctx.lineTo(7, 16); ctx.fill();
    ctx.fillStyle = '#F5F7FA';
    ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(14, 14); ctx.lineTo(0, 8); ctx.lineTo(-14, 14); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function updatePong(dt) {
    const cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.37;
    if (keys.ArrowLeft || keys.KeyA) state.angle -= 2.8 * dt;
    else if (keys.ArrowRight || keys.KeyD) state.angle += 2.8 * dt;
    else state.angle = Math.atan2(pointerY - cy, pointerX - cx);

    state.bx += state.bvx * dt;
    state.by += state.bvy * dt;
    state.trail.push({ x: state.bx, y: state.by });
    if (state.trail.length > 16) state.trail.shift();

    const dx = state.bx - cx, dy = state.by - cy;
    const dist = Math.hypot(dx, dy);
    if (dist + 9 >= R) {
      const bAngle = Math.atan2(dy, dx);
      let diff = Math.abs(bAngle - state.angle);
      if (diff > Math.PI) diff = 2 * Math.PI - diff;
      if (diff <= 0.42) {
        const nx = dx / dist, ny = dy / dist;
        const dot = state.bvx * nx + state.bvy * ny;
        state.bvx = (state.bvx - 2 * dot * nx) * 1.045;
        state.bvy = (state.bvy - 2 * dot * ny) * 1.045;
        state.bx = cx + nx * (R - 12);
        state.by = cy + ny * (R - 12);
        setScore(score + 1);
      } else {
        endGame('Orb Escaped');
      }
    }

    // Ring
    ctx.strokeStyle = '#2A3140'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();

    // Paddle arc
    ctx.strokeStyle = '#F5F7FA'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx, cy, R, state.angle - 0.36, state.angle + 0.36); ctx.stroke();

    // Trail & Orb
    state.trail.forEach((p, i) => {
      ctx.fillStyle = accent;
      ctx.globalAlpha = (i + 1) / state.trail.length * 0.4;
      ctx.beginPath(); ctx.arc(p.x, p.y, 4 + i * 0.3, 0, Math.PI * 2); ctx.fill();
    });
    ctx.globalAlpha = 1;
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.arc(state.bx, state.by, 9, 0, Math.PI * 2); ctx.fill();
  }

  function updateRunner(dt) {
    const floor = H * 0.72;
    if ((keys.Space || keys.ArrowUp || keys.KeyW) && state.onGround) {
      state.vy = -520; state.onGround = false;
    }
    state.vy += 1350 * dt;
    state.py += state.vy * dt;
    if (state.py >= floor) { state.py = floor; state.vy = 0; state.onGround = true; }

    state.speed = Math.min(580, state.speed + dt * 12);
    state.dist += state.speed * dt;
    setScore(state.dist / 25);

    state.spawn -= dt;
    if (state.spawn <= 0) {
      const h = 28 + Math.random() * 40;
      state.obstacles.push({ x: W + 30, w: 24 + Math.random() * 20, h });
      state.spawn = Math.max(0.65, 1.45 - state.dist * 0.00004) + Math.random() * 0.35;
    }

    // Rooftop line
    ctx.fillStyle = '#181D26'; ctx.fillRect(0, floor, W, H - floor);
    ctx.fillStyle = '#2A3140'; ctx.fillRect(0, floor, W, 2);

    const px = 110;
    state.obstacles.forEach(o => {
      o.x -= state.speed * dt;
      ctx.fillStyle = accent;
      ctx.fillRect(o.x, floor - o.h, o.w, o.h);
      if (px + 18 > o.x && px < o.x + o.w && state.py > floor - o.h + 4) {
        endGame('Missed Relay');
      }
    });
    state.obstacles = state.obstacles.filter(o => o.x + o.w > -20);

    // Runner block
    ctx.fillStyle = '#F5F7FA';
    ctx.fillRect(px, state.py - 34, 24, 34);
  }

  function updateCollector(dt) {
    let dx = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0);
    let dy = (keys.ArrowDown || keys.KeyS ? 1 : 0) - (keys.ArrowUp || keys.KeyW ? 1 : 0);
    if (dx === 0 && dy === 0 && pointerDown) {
      const tx = pointerX - state.x, ty = pointerY - state.y;
      const d = Math.hypot(tx, ty);
      if (d > 8) { dx = tx / d; dy = ty / d; }
    }
    const len = Math.hypot(dx, dy) || 1;
    state.x = Math.max(20, Math.min(W - 20, state.x + (dx / len) * 260 * dt));
    state.y = Math.max(54, Math.min(H - 20, state.y + (dy / len) * 260 * dt));

    state.shards.forEach((s, idx) => {
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
      if (Math.hypot(state.x - s.x, state.y - s.y) < 22) {
        setScore(score + 10);
        state.shards[idx] = spawnShard();
      }
    });

    state.hazards.forEach(hz => {
      hz.x += hz.vx * dt; hz.y += hz.vy * dt;
      if (hz.x < 18 || hz.x > W - 18) hz.vx *= -1;
      if (hz.y < 52 || hz.y > H - 18) hz.vy *= -1;
      ctx.fillStyle = '#EF4444';
      ctx.beginPath(); ctx.arc(hz.x, hz.y, 12, 0, Math.PI * 2); ctx.fill();
      if (Math.hypot(state.x - hz.x, state.y - hz.y) < 24) endGame('Lantern Extinguished');
    });

    ctx.fillStyle = '#F5F7FA';
    ctx.beginPath(); ctx.arc(state.x, state.y, 12, 0, Math.PI * 2); ctx.fill();
  }

  function drawPuzzle() {
    const cell = Math.min(82, Math.floor(Math.min(W, H - 100) / state.size) - 10);
    const total = cell * state.size + (state.size - 1) * 10;
    const ox = (W - total) / 2, oy = (H - total) / 2 + 10;
    for (let r = 0; r < state.size; r++) {
      for (let c = 0; c < state.size; c++) {
        ctx.fillStyle = state.grid[r][c] ? accent : '#1A202C';
        ctx.fillRect(ox + c * (cell + 10), oy + r * (cell + 10), cell, cell);
      }
    }
  }

  function updateGrid(dt) {
    state.timer -= dt;
    if (state.timer <= 0) {
      state.lives--;
      state.streak = 0;
      if (state.lives <= 0) { endGame('Round Complete'); return; }
      state.timer = 1.25;
      state.activeIdx = Math.floor(Math.random() * 16);
    }
    const size = 4;
    const cell = Math.min(84, Math.floor(Math.min(W, H - 110) / size) - 10);
    const total = cell * size + (size - 1) * 10;
    const ox = (W - total) / 2, oy = (H - total) / 2 + 12;
    for (let i = 0; i < 16; i++) {
      const r = Math.floor(i / size), c = i % size;
      ctx.fillStyle = i === state.activeIdx ? accent : '#191E28';
      ctx.fillRect(ox + c * (cell + 10), oy + r * (cell + 10), cell, cell);
    }
    ctx.fillStyle = '#949BA8';
    ctx.font = '600 13px ui-sans-serif, system-ui, sans-serif';
    ctx.fillText('Lives: ' + state.lives + '   Streak: ' + state.streak, ox, oy - 16);
  }
})();
</script>
</body>
</html>`;
}
