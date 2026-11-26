// Resource model and flow simulation. Pure and deterministic.
import { hexKey, hexDistance, type Hex } from '../hex';
import type { Island, IslandTile, Terrain } from '../island';

export type ResourceType = 'water' | 'power' | 'food';

export const RESOURCE_TYPES: readonly ResourceType[] = ['water', 'power', 'food'];

// Fraction of flow lost per hex traversed, by terrain.
export const TERRAIN_LOSS: Record<Terrain, number> = {
  water: 0.15,
  sand: 0.02,
  grass: 0.03,
  forest: 0.08,
  hills: 0.12,
  mountain: 0.2,
};

export type Route = {
  id: string;
  nodeId: string;
  settlementId: string;
  path: Hex[]; // includes node hex and settlement hex
  capacity: number; // max flow per step
};

export type FlowResult = {
  routeId: string;
  nodeId: string;
  settlementId: string;
  offered: number; // flow offered by the node
  delivered: number; // flow arriving at the settlement
  lost: number; // flow lost along the path
  lossFraction: number; // 0..1
};

export type SettlementStock = {
  settlementId: string;
  water: number;
  power: number;
  food: number;
};

export type SettlementDemand = {
  water: number;
  power: number;
  food: number;
};

// Fraction of flow lost along a path (multiplicative per-hex loss).
export function routeLossFraction(path: Hex[], tileMap: Record<string, IslandTile>): number {
  let remaining = 1;
  for (const h of path) {
    const tile = tileMap[hexKey(h)];
    const loss = tile ? TERRAIN_LOSS[tile.terrain] : 0.15;
    remaining *= 1 - loss;
  }
  return 1 - remaining;
}

// Validate a route against the island: endpoints exist, path is contiguous,
// and the path actually connects the node to the settlement.
export function validateRoute(island: Island, route: Route): string[] {
  const errors: string[] = [];
  const node = island.nodes.find((n) => n.id === route.nodeId);
  const settlement = island.settlements.find((s) => s.id === route.settlementId);
  if (!node) errors.push(`unknown node: ${route.nodeId}`);
  if (!settlement) errors.push(`unknown settlement: ${route.settlementId}`);
  if (route.path.length < 2) errors.push('path must have at least 2 hexes');
  if (node && route.path[0] && (route.path[0].q !== node.q || route.path[0].r !== node.r)) {
    errors.push('path must start at the node');
  }
  const last = route.path[route.path.length - 1];
  if (settlement && last && (last.q !== settlement.q || last.r !== settlement.r)) {
    errors.push('path must end at the settlement');
  }
  for (let i = 0; i < route.path.length - 1; i++) {
    if (hexDistance(route.path[i] as Hex, route.path[i + 1] as Hex) !== 1) {
      errors.push(`path not contiguous at step ${i}`);
      break;
    }
  }
  if (route.capacity <= 0) errors.push('capacity must be positive');
  return errors;
}

// Compute flow for a single route. Conservation: offered = delivered + lost.
export function computeFlow(
  route: Route,
  nodeAmount: number,
  tileMap: Record<string, IslandTile>,
): FlowResult {
  const offered = Math.max(0, Math.min(route.capacity, nodeAmount));
  const lossFraction = routeLossFraction(route.path, tileMap);
  const delivered = offered * (1 - lossFraction);
  const lost = offered - delivered;
  return {
    routeId: route.id,
    nodeId: route.nodeId,
    settlementId: route.settlementId,
    offered,
    delivered,
    lost,
    lossFraction,
  };
}

export type StepResult = {
  flows: FlowResult[];
  stocks: SettlementStock[];
  shortages: Record<string, SettlementDemand>; // settlementId -> unmet demand
};

// Advance one simulation step: deliver flow into stocks, then consume demand.
// Conservation invariant: for each route, offered = delivered + lost.
// Stocks never go negative; unmet demand is reported as shortage.
export function stepFlow(
  island: Island,
  routes: Route[],
  stocks: SettlementStock[],
  demands: Record<string, SettlementDemand>,
  nodeMultipliers: Partial<Record<ResourceType, number>> = {},
): StepResult {
  const nodeAmounts = new Map(
    island.nodes.map((n) => [n.id, n.amount * (nodeMultipliers[n.type] ?? 1)]),
  );
  const flows: FlowResult[] = [];
  const stockMap = new Map(stocks.map((s) => [s.settlementId, { ...s }]));
  for (const s of island.settlements) {
    if (!stockMap.has(s.id)) {
      stockMap.set(s.id, { settlementId: s.id, water: 0, power: 0, food: 0 });
    }
  }

  for (const route of routes) {
    const node = island.nodes.find((n) => n.id === route.nodeId);
    if (!node) continue;
    const result = computeFlow(route, nodeAmounts.get(route.nodeId) ?? 0, island.tileMap);
    flows.push(result);
    const stock = stockMap.get(route.settlementId);
    if (stock) stock[node.type] += result.delivered;
  }

  const shortages: Record<string, SettlementDemand> = {};
  for (const s of island.settlements) {
    const stock = stockMap.get(s.id);
    if (!stock) continue;
    const demand = demands[s.id] ?? { water: 0, power: 0, food: 0 };
    const shortage: SettlementDemand = { water: 0, power: 0, food: 0 };
    for (const res of RESOURCE_TYPES) {
      const need = Math.max(0, demand[res]);
      const have = stock[res];
      const used = Math.min(have, need);
      stock[res] = have - used;
      shortage[res] = need - used;
    }
    shortages[s.id] = shortage;
  }

  return { flows, stocks: [...stockMap.values()], shortages };
}
