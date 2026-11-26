// Seeded procedural island generator. Pure and deterministic.
import { createRng } from '../prng';
import { hexKey, hexDistance, hexRange, type Hex } from '../hex';

export type Terrain = 'water' | 'sand' | 'grass' | 'forest' | 'hills' | 'mountain';
export type NodeType = 'water' | 'power' | 'food';

export type IslandTile = {
  q: number;
  r: number;
  terrain: Terrain;
  elevation: number;
};

export type ResourceNode = {
  id: string;
  type: NodeType;
  q: number;
  r: number;
  amount: number; // capacity / output rate
};

export type Settlement = {
  id: string;
  q: number;
  r: number;
  population: number;
};

export type Island = {
  seed: string | number;
  radius: number;
  tiles: IslandTile[];
  tileMap: Record<string, IslandTile>;
  settlements: Settlement[];
  nodes: ResourceNode[];
};

export type IslandOptions = {
  radius?: number;
  settlements?: number;
  waterNodes?: number;
  powerNodes?: number;
  foodNodes?: number;
};

const LAND_TERRAINS: Terrain[] = ['sand', 'grass', 'forest', 'hills'];

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function valueNoise(
  lattice: Map<string, number>,
  x: number,
  y: number,
  spacing: number,
): number {
  const gx = Math.floor(x / spacing);
  const gy = Math.floor(y / spacing);
  const fx = (x - gx * spacing) / spacing;
  const fy = (y - gy * spacing) / spacing;
  const get = (ix: number, iy: number) => lattice.get(`${ix},${iy}`) ?? 0.5;
  const v00 = get(gx, gy);
  const v10 = get(gx + 1, gy);
  const v01 = get(gx, gy + 1);
  const v11 = get(gx + 1, gy + 1);
  const sx = smoothstep(fx);
  const sy = smoothstep(fy);
  const top = v00 + (v10 - v00) * sx;
  const bottom = v01 + (v11 - v01) * sx;
  return top + (bottom - top) * sy;
}

function terrainFor(elevation: number): Terrain {
  if (elevation < 0.38) return 'water';
  if (elevation < 0.45) return 'sand';
  if (elevation < 0.62) return 'grass';
  if (elevation < 0.75) return 'forest';
  if (elevation < 0.88) return 'hills';
  return 'mountain';
}

export function generateIsland(seed: string | number, options: IslandOptions = {}): Island {
  const radius = options.radius ?? 9;
  const settlementCount = options.settlements ?? 4;
  const waterNodeCount = options.waterNodes ?? 3;
  const powerNodeCount = options.powerNodes ?? 3;
  const foodNodeCount = options.foodNodes ?? 4;

  const rng = createRng(seed);
  const noiseRng = rng.fork('noise');

  // Noise lattice
  const spacing = 2.6;
  const lattice = new Map<string, number>();
  const L = Math.ceil(radius / spacing) + 2;
  for (let ix = -L; ix <= L; ix++) {
    for (let iy = -L; iy <= L; iy++) {
      lattice.set(`${ix},${iy}`, noiseRng.nextFloat());
    }
  }

  // Tiles
  const tiles: IslandTile[] = [];
  const tileMap: Record<string, IslandTile> = {};
  for (const h of hexRange({ q: 0, r: 0 }, radius)) {
    const dist = hexDistance(h, { q: 0, r: 0 });
    const falloff = 1 - dist / (radius + 1);
    const noise = valueNoise(lattice, h.q * 1.0, h.r * 1.0, spacing);
    const elevation = noise * 0.62 + falloff * 0.5 - 0.12;
    const terrain = terrainFor(elevation);
    const tile: IslandTile = { q: h.q, r: h.r, terrain, elevation };
    tiles.push(tile);
    tileMap[hexKey(h)] = tile;
  }

  const landTiles = tiles.filter((t) => t.terrain !== 'water');

  // Settlements: greedy pick on grass/sand, min separation 3
  const settlementRng = rng.fork('settlements');
  const settlementCandidates = settlementRng.shuffle(
    landTiles.filter((t) => t.terrain === 'grass' || t.terrain === 'sand'),
  );
  const settlements: Settlement[] = [];
  for (const t of settlementCandidates) {
    if (settlements.length >= settlementCount) break;
    const tooClose = settlements.some(
      (s) => hexDistance({ q: s.q, r: s.r }, t) < 3,
    );
    if (tooClose) continue;
    settlements.push({
      id: `settlement-${settlements.length + 1}`,
      q: t.q,
      r: t.r,
      population: settlementRng.rangeInt(40, 120),
    });
  }

  // Resource nodes
  const nodeRng = rng.fork('nodes');
  const occupied = new Set(settlements.map((s) => hexKey(s)));
  const nodes: ResourceNode[] = [];
  const nodeSpecs: Array<{ type: NodeType; count: number }> = [
    { type: 'water', count: waterNodeCount },
    { type: 'power', count: powerNodeCount },
    { type: 'food', count: foodNodeCount },
  ];
  for (const spec of nodeSpecs) {
    const candidates = nodeRng.shuffle(
      landTiles.filter(
        (t) =>
          !occupied.has(hexKey(t)) &&
          (spec.type === 'food' ? t.terrain === 'grass' || t.terrain === 'forest' : true),
      ),
    );
    let placed = 0;
    for (const t of candidates) {
      if (placed >= spec.count) break;
      const tooClose = nodes.some((n) => hexDistance({ q: n.q, r: n.r }, t) < 2);
      if (tooClose) continue;
      const id = `${spec.type}-${placed + 1}`;
      nodes.push({
        id,
        type: spec.type,
        q: t.q,
        r: t.r,
        amount: nodeRng.rangeInt(20, 60),
      });
      occupied.add(hexKey(t));
      placed++;
    }
  }

  return { seed, radius, tiles, tileMap, settlements, nodes };
}
