import {
  initGame, applyRoute, removeRoute, stepGame, gameScore,
  resolveOptions, scoreBreakdown,
  hexToPixel, hexFromPixel, hexLine, hexKey,
  type GameState, type Hex, type IslandTile, type ResourceNode, type Settlement,
  type DifficultyTier, type ChallengeMode,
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
let selected: { kind: 'tile' | 'node' | 'settlement'; id?: string; q?: number; r?: number } | null = null;
let drag: { nodeId: string; from: Hex; to: Hex | null } | null = null;
let autoTimer: number | null = null;

const HEX_SIZE = 26;

function islandBounds(s: GameState) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const t of s.island.tiles) {
    const p = hexToPixel(t, HEX_SIZE);
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  return { minX, minY, maxX, maxY };
}

function setupCanvas() {
  const b = islandBounds(state);
  const w = b.maxX - b.minX + HEX_SIZE * 2.4;
  const h = b.maxY - b.minY + HEX_SIZE * 2.4;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = w * dpr; canvas.height = h * dpr;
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
  const { ox, oy } = setupCanvas();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#0a0f18';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (const t of state.island.tiles) {
    const p = hexToPixel(t, HEX_SIZE);
    const x = p.x + ox, y = p.y + oy;
    drawHex(ctx, x, y, HEX_SIZE - 1);
    ctx.fillStyle = TERRAIN_COLORS[t.terrain] || '#333';
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // routes
  for (const r of state.routes) {
    ctx.beginPath();
    r.path.forEach((h, i) => {
      const p = hexToPixel(h, HEX_SIZE);
      const x = p.x + ox, y = p.y + oy;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    const node = state.island.nodes.find((n) => n.id === r.nodeId);
    ctx.strokeStyle = (node && NODE_COLORS[node.type]) || '#fff';
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.85;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // drag preview
  if (drag && drag.to) {
    const node = drag ? state.island.nodes.find((n) => n.id === drag!.nodeId) : undefined;
    if (node) {
      const path = hexLine({ q: node.q, r: node.r }, drag.to);
      ctx.beginPath();
      path.forEach((h, i) => {
        const p = hexToPixel(h, HEX_SIZE);
        const x = p.x + ox, y = p.y + oy;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = '#ffffff';
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // nodes
  for (const n of state.island.nodes) {
    const p = hexToPixel(n, HEX_SIZE);
    const x = p.x + ox, y = p.y + oy;
    ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.fillStyle = NODE_COLORS[n.type] || '#fff'; ctx.fill();
    ctx.strokeStyle = '#0a0f18'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#0a0f18'; ctx.font = 'bold 10px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText((n.type[0] || '?').toUpperCase(), x, y + 0.5);
  }

  // settlements
  for (const s of state.island.settlements) {
    const p = hexToPixel(s, HEX_SIZE);
    const x = p.x + ox, y = p.y + oy;
    const stock = state.stocks.find((st) => st.settlementId === s.id);
    const shortage = state.lastShortages[s.id];
    const low = stock ? Math.min(stock.water, stock.power, stock.food) : 0;
    ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2);
    ctx.fillStyle = shortage && (shortage.water + shortage.power + shortage.food > 0) ? '#e05a4d' : (low < 5 ? '#e0a44d' : '#e8e8e8');
    ctx.fill();
    ctx.strokeStyle = '#0a0f18'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#0a0f18'; ctx.font = 'bold 9px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(s.population), x, y + 0.5);
  }

  // selection ring
  if (selected?.kind === 'tile' && selected.q !== undefined) {
    const p = hexToPixel({ q: selected.q, r: selected.r! }, HEX_SIZE);
    drawHex(ctx, p.x + ox, p.y + oy, HEX_SIZE - 2);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
  }

  drawMinimap(ox, oy);
  renderPanels();
}

function drawMinimap(ox: number, oy: number) {
  const mw = minimap.width, mh = minimap.height;
  mctx.clearRect(0, 0, mw, mh);
  mctx.fillStyle = '#0a0f18'; mctx.fillRect(0, 0, mw, mh);
  const b = islandBounds(state);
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
    const stock = state.stocks.find((st) => st.settlementId === s.id);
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
      const node = state.island.nodes.find((n) => n.q === t.q && n.r === t.r);
      const settle = state.island.settlements.find((s) => s.q === t.q && s.r === t.r);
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

function canvasPos(e: PointerEvent) {
  const rect = canvas.getBoundingClientRect();
  const b = islandBounds(state);
  const ox = -b.minX + HEX_SIZE * 1.2, oy = -b.minY + HEX_SIZE * 1.2;
  const x = (e.clientX - rect.left) - ox;
  const y = (e.clientY - rect.top) - oy;
  return hexFromPixel(x, y, HEX_SIZE);
}

function nodeAt(h: Hex) {
  return state.island.nodes.find((n) => n.q === h.q && n.r === h.r);
}
function settlementAt(h: Hex) {
  return state.island.settlements.find((s) => s.q === h.q && s.r === h.r);
}

canvas.addEventListener('pointerdown', (e) => {
  const h = canvasPos(e);
  const node = nodeAt(h);
  if (node) {
    drag = { nodeId: node.id, from: { q: node.q, r: node.r }, to: null };
    hint.textContent = 'Drag to a settlement, release to route.';
    canvas.setPointerCapture(e.pointerId);
    return;
  }
  const settle = settlementAt(h);
  if (settle) { selected = { kind: 'settlement', id: settle.id }; draw(); return; }
  if (state.island.tileMap[hexKey(h)]) { selected = { kind: 'tile', q: h.q, r: h.r }; draw(); }
});

canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  drag.to = canvasPos(e);
  draw();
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

document.getElementById('step')!.addEventListener('click', () => {
  const out = stepGame(state);
  state = out.state;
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
  selected = null; drag = null;
  hint.textContent = 'Drag from a resource node to a settlement to route.';
  draw();
});

// remove route: click on a route's settlement? Keep simple: right-click a node removes its routes.
canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  const h = canvasPos(e);
  const node = nodeAt(h);
  if (node) {
    for (const r of [...state.routes]) {
      if (r.nodeId === node.id) state = removeRoute(state, r.id);
    }
    draw();
  }
});

window.addEventListener('resize', draw);
draw();
