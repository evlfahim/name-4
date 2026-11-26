import {
  initGame, applyRoute, removeRoute, stepGame, gameScore,
  resolveOptions, scoreBreakdown,
  serializeSave, deserializeSave, loadGame, verifyReplay,
  hexToPixel, hexFromPixel, hexLine, hexKey,
  type GameState, type Hex, type IslandTile, type ResourceNode, type Settlement,
  type DifficultyTier, type ChallengeMode, type Action,
} from '@core/index';

const TERRAIN_COLORS: Record<string, string> = {
  water: '#1d3a5f', sand: '#c9b678', grass: '#4d7c3a', forest: '#2f5a2e', hills: '#7a6a4f', mountain: '#8d8d99',
};
const NODE_COLORS: Record<string, string> = { water: '#4db2ff', power: '#ffd24d', food: '#7ee06a' };

const canvas = document.getElementById('board') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const minimap = document.getElementById('minimap') as HTMLCanvasElement;
const mctx = minimap.getContext('2d')!;
const inspector = document.getElementById('inspector-body')!;
const scoreEl = document.getElementById('score')!;
const breakdownEl = document.getElementById('breakdown')!;
const eventsEl = document.getElementById('events')!;
const stepLabel = document.getElementById('step-label')!;
const hint = document.getElementById('hint')!;

let state: GameState = initGame('demo');
let actionLog: Action[] = [];
let selected: { kind: 'tile' | 'node' | 'settlement'; id?: string; q?: number; r?: number } | null = null;
let drag: { nodeId: string; from: Hex; to: Hex | null } | null = null;
let autoTimer: number | null = null;
let drawQueued = false;

const HEX_SIZE = 26;

// --- derived caches (rebuilt per state change) ---
let cache: {
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  nodeByKey: Map<string, ResourceNode>;
  settlementByKey: Map<string, Settlement>;
  stockById: Map<string, { water: number; power: number; food: number }>;
} | null = null;

function rebuildCache() {
  const tiles = state.island.tiles;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const t of tiles) {
    const p = hexToPixel(t, HEX_SIZE);
    if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y;
  }
  const nodeByKey = new Map<string, ResourceNode>();
  for (const n of state.island.nodes) nodeByKey.set(hexKey(n), n);
  const settlementByKey = new Map<string, Settlement>();
  for (const s of state.island.settlements) settlementByKey.set(hexKey(s), s);
  const stockById = new Map<string, { water: number; power: number; food: number }>();
  for (const st of state.stocks) stockById.set(st.settlementId, st);
  cache = { bounds: { minX, minY, maxX, maxY }, nodeByKey, settlementByKey, stockById };
}

function setupCanvas() {
  const b = cache!.bounds;
  const w = b.maxX - b.minX + HEX_SIZE * 2.4;
  const h = b.maxY - b.minY + HEX_SIZE * 2.4;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ox: -b.minX + HEX_SIZE * 1.2, oy: -b.minY + HEX_SIZE * 1.2 };
}

function drawHex(c: CanvasRenderingContext2D, x: number, y: number, size: number) {
  c.beginPath();
  for (let i = 0; i < 6; i++) {
    const ang = Math.PI / 180 * (60 * i - 30);
    const px = x + size * Math.cos(ang), py = y + size * Math.sin(ang);
    if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
  }
  c.closePath();
}

function draw() {
  rebuildCache();
  const { ox, oy } = setupCanvas();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#0a0f18';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (const t of state.island.tiles) {
    const p = hexToPixel(t, HEX_SIZE);
    drawHex(ctx, p.x + ox, p.y + oy, HEX_SIZE - 1);
    ctx.fillStyle = TERRAIN_COLORS[t.terrain] || '#333';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // routes (lookup node color via cache)
  for (const r of state.routes) {
    const node = state.island.nodes.find((n) => n.id === r.nodeId);
    ctx.beginPath();
    r.path.forEach((h, i) => {
      const p = hexToPixel(h, HEX_SIZE);
      if (i === 0) ctx.moveTo(p.x + ox, p.y + oy); else ctx.lineTo(p.x + ox, p.y + oy);
    });
    ctx.strokeStyle = (node && NODE_COLORS[node.type]) || '#fff';
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.85;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  if (drag && drag.to) {
    const node = state.island.nodes.find((n) => n.id === drag!.nodeId);
    if (node) {
      const path = hexLine({ q: node.q, r: node.r }, drag.to);
      ctx.beginPath();
      path.forEach((h, i) => {
        const p = hexToPixel(h, HEX_SIZE);
        if (i === 0) ctx.moveTo(p.x + ox, p.y + oy); else ctx.lineTo(p.x + ox, p.y + oy);
      });
      ctx.strokeStyle = '#ffffff';
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  for (const n of state.island.nodes) {
    const p = hexToPixel(n, HEX_SIZE);
    const x = p.x + ox, y = p.y + oy;
    ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.fillStyle = NODE_COLORS[n.type] || '#fff'; ctx.fill();
    ctx.strokeStyle = '#0a0f18'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#0a0f18'; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText((n.type[0] || '?').toUpperCase(), x, y + 0.5);
  }

  for (const s of state.island.settlements) {
    const p = hexToPixel(s, HEX_SIZE);
    const x = p.x + ox, y = p.y + oy;
    const stock = cache!.stockById.get(s.id);
    const shortage = state.lastShortages[s.id];
    const low = stock ? Math.min(stock.water, stock.power, stock.food) : 0;
    ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2);
    ctx.fillStyle = shortage && (shortage.water + shortage.power + shortage.food > 0) ? '#e05a4d' : (low < 5 ? '#e0a44d' : '#e8e8e8');
    ctx.fill();
    ctx.strokeStyle = '#0a0f18'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#0a0f18'; ctx.font = 'bold 9px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(s.population), x, y + 0.5);
  }

  if (selected?.kind === 'tile' && selected.q !== undefined) {
    const p = hexToPixel({ q: selected.q, r: selected.r! }, HEX_SIZE);
    drawHex(ctx, p.x + ox, p.y + oy, HEX_SIZE - 2);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
  }

  drawMinimap();
  renderPanels();
}

function scheduleDraw() {
  if (drawQueued) return;
  drawQueued = true;
  requestAnimationFrame(() => { drawQueued = false; draw(); });
}

function drawMinimap() {
  const mw = minimap.width, mh = minimap.height;
  mctx.clearRect(0, 0, mw, mh);
  mctx.fillStyle = '#0a0f18'; mctx.fillRect(0, 0, mw, mh);
  const b = cache!.bounds;
  const bw = b.maxX - b.minX + 1, bh = b.maxY - b.minY + 1;
  const scale = Math.min((mw - 8) / bw, (mh - 8) / bh);
  const offX = (mw - bw * scale) / 2 - b.minX * scale;
  const offY = (mh - bh * scale) / 2 - b.minY * scale;
  for (const t of state.island.tiles) {
    const p = hexToPixel(t, HEX_SIZE);
    mctx.fillStyle = TERRAIN_COLORS[t.terrain] || '#333';
    mctx.fillRect(p.x * scale + offX, p.y * scale + offY, Math.max(1.5, HEX_SIZE * scale * 0.8), Math.max(1.5, HEX_SIZE * scale * 0.8));
  }
  for (const n of state.island.nodes) {
    const p = hexToPixel(n, HEX_SIZE);
    mctx.fillStyle = NODE_COLORS[n.type] || '#fff';
    mctx.beginPath(); mctx.arc(p.x * scale + offX, p.y * scale + offY, 3, 0, Math.PI * 2); mctx.fill();
  }
  for (const s of state.island.settlements) {
    const p = hexToPixel(s, HEX_SIZE);
    mctx.fillStyle = '#fff';
    mctx.beginPath(); mctx.arc(p.x * scale + offX, p.y * scale + offY, 3.5, 0, Math.PI * 2); mctx.fill();
  }
}

function renderPanels() {
  stepLabel.textContent = `Step ${state.step}${state.over ? ' — over' : ''}`;
  const sc = gameScore(state);
  scoreEl.innerHTML = `
    <div class="kv"><span>Step</span><span>${sc.step}/${state.maxSteps}</span></div>
    <div class="kv"><span>Routes</span><span>${sc.routes}</span></div>
    <div class="kv"><span>Avg decay</span><span>${sc.decay.toFixed(2)}</span></div>
    <div class="kv"><span>Shortages</span><span>${sc.shortages.toFixed(1)}</span></div>
    <div class="kv"><span>Drought</span><span>${state.survival.drought.active ? 'active' : '—'}</span></div>
    <div class="kv"><span>Storm</span><span>${state.survival.storm.active ? 'active' : '—'}</span></div>`;
  const b = scoreBreakdown(state);
  breakdownEl.innerHTML = `
    <div class="kv"><span>Grade</span><span>${b.grade} (${b.total.toFixed(1)}/100)</span></div>
    ${b.components.map((c) => `<div class="kv"><span>${escapeHtml(c.label)}</span><span>${c.value.toFixed(0)} — ${escapeHtml(c.detail)}</span></div>`).join('')}`;

  eventsEl.innerHTML = '';
  for (const e of state.events.slice(-40).reverse()) {
    const li = document.createElement('li');
    li.innerHTML = `<span class="step">#${e.step}</span>${escapeHtml(e.message)}`;
    eventsEl.appendChild(li);
  }

  if (selected?.kind === 'node') {
    const n = state.island.nodes.find((x) => x.id === selected!.id)!;
    const mult = nodeMultiplier(state, n.type);
    inspector.innerHTML = `
      <div class="kv"><span>Node</span><span>${escapeHtml(n.id)}</span></div>
      <div class="kv"><span>Type</span><span>${n.type}</span></div>
      <div class="kv"><span>Output</span><span>${n.amount.toFixed(1)} (x${mult.toFixed(2)})</span></div>
      <div class="kv"><span>Pos</span><span>${n.q},${n.r}</span></div>`;
  } else if (selected?.kind === 'settlement') {
    const s = state.island.settlements.find((x) => x.id === selected!.id)!;
    const stock = cache!.stockById.get(s.id);
    const dem = state.demands[s.id];
    const short = state.lastShortages[s.id];
    const decay = state.survival.decay[s.id] ?? 0;
    inspector.innerHTML = `
      <div class="kv"><span>Settlement</span><span>${escapeHtml(s.id)}</span></div>
      <div class="kv"><span>Population</span><span>${s.population}</span></div>
      <div class="kv"><span>Water</span><span>${stock?.water.toFixed(1)} / ${dem?.water}</span></div>
      <div class="kv"><span>Power</span><span>${stock?.power.toFixed(1)} / ${dem?.power}</span></div>
      <div class="kv"><span>Food</span><span>${stock?.food.toFixed(1)} / ${dem?.food}</span></div>
      <div class="kv"><span>Shortage</span><span>${short ? `${short.water.toFixed(1)}/${short.power.toFixed(1)}/${short.food.toFixed(1)}` : '—'}</span></div>
      <div class="kv"><span>Decay</span><span>${decay.toFixed(2)}</span></div>`;
  } else if (selected?.kind === 'tile') {
    const t = state.island.tileMap[hexKey({ q: selected.q!, r: selected.r! })];
    if (t) {
      const node = cache!.nodeByKey.get(hexKey(t));
      const settle = cache!.settlementByKey.get(hexKey(t));
      inspector.innerHTML = `
        <div class="kv"><span>Tile</span><span>${t.q},${t.r}</span></div>
        <div class="kv"><span>Terrain</span><span>${t.terrain}</span></div>
        <div class="kv"><span>Elevation</span><span>${t.elevation.toFixed(2)}</span></div>
        ${node ? `<div class="kv"><span>Node</span><span>${node.type}</span></div>` : ''}
        ${settle ? `<div class="kv"><span>Settlement</span><span>${settle.id}</span></div>` : ''}`;
    }
  }
}

function nodeMultiplier(st: GameState, type: 'water'|'power'|'food'): number {
  const d = st.survival.drought, m = st.survival.storm;
  if (type === 'water') return d.active ? 1 - d.severity * 0.7 : 1;
  if (type === 'power') return m.active ? 1 - m.severity * 0.6 : 1;
  return m.active ? 1 - m.severity * 0.2 : 1;
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

function canvasPos(e: PointerEvent | KeyboardEvent) {
  const rect = canvas.getBoundingClientRect();
  const b = cache!.bounds;
  const ox = -b.minX + HEX_SIZE * 1.2, oy = -b.minY + HEX_SIZE * 1.2;
  const x = (e as PointerEvent).clientX - rect.left - ox;
  const y = (e as PointerEvent).clientY - rect.top - oy;
  return hexFromPixel(x, y, HEX_SIZE);
}

function nodeAt(h: Hex) { return cache!.nodeByKey.get(hexKey(h)); }
function settlementAt(h: Hex) { return cache!.settlementByKey.get(hexKey(h)); }

canvas.addEventListener('pointerdown', (e) => {
  const h = canvasPos(e);
  const node = nodeAt(h);
  if (node) {
    drag = { nodeId: node.id, from: { q: node.q, r: node.r }, to: null };
    hint.textContent = 'Drag to a settlement, release to route.';
    canvas.setPointerCapture(e.pointerId);
    canvas.focus();
    return;
  }
  const settle = settlementAt(h);
  if (settle) { selected = { kind: 'settlement', id: settle.id }; draw(); return; }
  if (state.island.tileMap[hexKey(h)]) { selected = { kind: 'tile', q: h.q, r: h.r }; draw(); }
});

canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  drag.to = canvasPos(e);
  scheduleDraw();
});

canvas.addEventListener('pointerup', (e) => {
  if (!drag) return;
  const h = canvasPos(e);
  const settle = settlementAt(h);
  const node = state.island.nodes.find((n) => n.id === drag!.nodeId);
  if (settle && node) {
    const path = hexLine({ q: node.q, r: node.r }, { q: settle.q, r: settle.r });
    const nodeType = node.type;
    const capacity = Math.max(1, Math.round(node.amount));
    const { state: next, result } = applyRoute(state, { nodeId: node.id, settlementId: settle.id, path, capacity });
    if (result.ok) {
      state = next;
      actionLog.push({ type: 'route', cmd: { nodeId: node.id, settlementId: settle.id, path, capacity } });
      hint.textContent = `Routed ${nodeType}: ${node.id} -> ${settle.id}`;
    } else {
      hint.textContent = `Route rejected: ${result.errors.join('; ')}`;
    }
  } else {
    hint.textContent = 'Drag from a resource node to a settlement to route.';
  }
  drag = null;
  draw();
});

// Keyboard navigation: arrow keys move selection across the island.
canvas.addEventListener('keydown', (e) => {
  const dirs: Record<string, Hex> = {
    ArrowRight: { q: 1, r: 0 }, ArrowLeft: { q: -1, r: 0 },
    ArrowDown: { q: 0, r: 1 }, ArrowUp: { q: 0, r: -1 },
    ArrowUpRight: { q: 1, r: -1 }, ArrowDownLeft: { q: -1, r: 1 },
  };
  const d = dirs[e.key];
  if (!d) return;
  e.preventDefault();
  const cur = selected?.kind === 'tile' ? { q: selected.q!, r: selected.r! }
    : selected?.kind === 'node' ? (() => { const n = state.island.nodes.find((x) => x.id === selected!.id)!; return { q: n.q, r: n.r }; })()
    : selected?.kind === 'settlement' ? (() => { const s = state.island.settlements.find((x) => x.id === selected!.id)!; return { q: s.q, r: s.r }; })()
    : null;
  const start = cur ?? { q: 0, r: 0 };
  const next = { q: start.q + d.q, r: start.r + d.r };
  if (state.island.tileMap[hexKey(next)]) {
    const node = nodeAt(next);
    const settle = settlementAt(next);
    if (node) selected = { kind: 'node', id: node.id };
    else if (settle) selected = { kind: 'settlement', id: settle.id };
    else selected = { kind: 'tile', q: next.q, r: next.r };
    draw();
  }
});

document.getElementById('step')!.addEventListener('click', () => {
  const out = stepGame(state);
  state = out.state;
  actionLog.push({ type: 'step' });
  draw();
});

const autoBtn = document.getElementById('auto') as HTMLButtonElement;
autoBtn.addEventListener('click', () => {
  if (autoTimer !== null) {
    window.clearInterval(autoTimer); autoTimer = null;
    autoBtn.setAttribute('aria-pressed', 'false');
  } else {
    autoBtn.setAttribute('aria-pressed', 'true');
    autoTimer = window.setInterval(() => {
      if (state.over) { autoBtn.click(); return; }
      const out = stepGame(state);
      state = out.state;
      actionLog.push({ type: 'step' });
      draw();
    }, 600);
  }
});

document.getElementById('new-game')!.addEventListener('click', () => {
  const seed = (document.getElementById('seed') as HTMLInputElement).value || 'demo';
  const tier = (document.getElementById('tier') as HTMLSelectElement).value as DifficultyTier;
  const mode = (document.getElementById('mode') as HTMLSelectElement).value as ChallengeMode;
  if (autoTimer !== null) { window.clearInterval(autoTimer); autoTimer = null; autoBtn.setAttribute('aria-pressed', 'false'); }
  state = initGame(seed, resolveOptions(tier, mode));
  actionLog = [];
  selected = null; drag = null;
  hint.textContent = 'Drag from a resource node to a settlement to route.';
  draw();
});

canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  const h = canvasPos(e);
  const node = nodeAt(h);
  if (node) {
    for (const r of [...state.routes]) {
      if (r.nodeId === node.id) {
        state = removeRoute(state, r.id);
        actionLog.push({ type: 'remove', routeId: r.id });
      }
    }
    draw();
  }
});

// --- save / load / replay ---
function downloadFile(name: string, text: string) {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}

document.getElementById('save')!.addEventListener('click', () => {
  const json = serializeSave(state, actionLog);
  const v = verifyReplay(json);
  if (!v.ok) { hint.textContent = `Save failed: ${v.reason}`; return; }
  downloadFile(`hexdrift-${state.seed}-step${state.step}.json`, json);
  hint.textContent = `Saved ${actionLog.length} actions (replay verified).`;
});

document.getElementById('load')!.addEventListener('click', () => {
  (document.getElementById('load-file') as HTMLInputElement).click();
});

document.getElementById('load-file')!.addEventListener('change', async (e) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = deserializeSave(text);
    const loaded = loadGame(text);
    if (autoTimer !== null) { window.clearInterval(autoTimer); autoTimer = null; autoBtn.setAttribute('aria-pressed', 'false'); }
    state = loaded;
    actionLog = parsed.actionLog.map((a) => ({ ...a }));
    selected = null; drag = null;
    hint.textContent = `Loaded save (${actionLog.length} actions, step ${state.step}).`;
    draw();
  } catch (err) {
    hint.textContent = `Load failed: ${err instanceof Error ? err.message : String(err)}`;
  } finally {
    input.value = '';
  }
});

document.getElementById('replay')!.addEventListener('click', () => {
  (document.getElementById('replay-file') as HTMLInputElement).click();
});

document.getElementById('replay-file')!.addEventListener('change', async (e) => {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const v = verifyReplay(text);
    hint.textContent = v.ok ? 'Replay verified: action log reproduces the saved snapshot.' : `Replay FAILED: ${v.reason}`;
  } catch (err) {
    hint.textContent = `Replay failed: ${err instanceof Error ? err.message : String(err)}`;
  } finally {
    input.value = '';
  }
});

window.addEventListener('resize', scheduleDraw);
draw();
