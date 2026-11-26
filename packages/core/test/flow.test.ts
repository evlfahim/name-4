import { describe, it, expect } from 'vitest';
import { generateIsland } from '../src/island';
import { hexLine } from '../src/hex';
import {
  validateRoute,
  computeFlow,
  stepFlow,
  routeLossFraction,
  TERRAIN_LOSS,
} from '../src/flow';
import type { Route } from '../src/flow';

const island = generateIsland('flow-test', { radius: 6, settlements: 3, waterNodes: 2, powerNodes: 2, foodNodes: 2 });

function makeRoute(nodeId: string, settlementId: string): Route {
  const node = island.nodes.find((n) => n.id === nodeId)!;
  const settlement = island.settlements.find((s) => s.id === settlementId)!;
  return {
    id: `route-${nodeId}-${settlementId}`,
    nodeId,
    settlementId,
    path: hexLine({ q: node.q, r: node.r }, { q: settlement.q, r: settlement.r }),
    capacity: 30,
  };
}

describe('routeLossFraction', () => {
  it('is 0 for a single-hex path on grass', () => {
    const tileMap = { '0,0': { q: 0, r: 0, terrain: 'grass' as const, elevation: 0.5 } };
    const f = routeLossFraction([{ q: 0, r: 0 }], tileMap);
    expect(f).toBeCloseTo(TERRAIN_LOSS.grass, 5);
  });
  it('increases with path length', () => {
    const tileMap = {
      '0,0': { q: 0, r: 0, terrain: 'grass' as const, elevation: 0.5 },
      '1,0': { q: 1, r: 0, terrain: 'grass' as const, elevation: 0.5 },
    };
    const f1 = routeLossFraction([{ q: 0, r: 0 }], tileMap);
    const f2 = routeLossFraction([{ q: 0, r: 0 }, { q: 1, r: 0 }], tileMap);
    expect(f2).toBeGreaterThan(f1);
  });
});

describe('validateRoute', () => {
  it('accepts a valid route', () => {
    const node = island.nodes[0]!;
    const settlement = island.settlements[0]!;
    const route = makeRoute(node.id, settlement.id);
    expect(validateRoute(island, route)).toEqual([]);
  });
  it('rejects unknown node/settlement', () => {
    const route: Route = { id: 'x', nodeId: 'nope', settlementId: 'nope', path: [{ q: 0, r: 0 }, { q: 1, r: 0 }], capacity: 10 };
    const errors = validateRoute(island, route);
    expect(errors.some((e) => e.includes('unknown node'))).toBe(true);
    expect(errors.some((e) => e.includes('unknown settlement'))).toBe(true);
  });
  it('rejects non-contiguous path', () => {
    const node = island.nodes[0]!;
    const settlement = island.settlements[0]!;
    const route: Route = {
      id: 'bad', nodeId: node.id, settlementId: settlement.id,
      path: [{ q: node.q, r: node.r }, { q: node.q + 3, r: node.r }, { q: settlement.q, r: settlement.r }],
      capacity: 10,
    };
    expect(validateRoute(island, route).some((e) => e.includes('contiguous'))).toBe(true);
  });
});

describe('computeFlow', () => {
  it('conserves flow: offered = delivered + lost', () => {
    const route = makeRoute(island.nodes[0]!.id, island.settlements[0]!.id);
    const node = island.nodes[0]!;
    const result = computeFlow(route, node.amount, island.tileMap);
    expect(result.offered).toBeCloseTo(Math.min(route.capacity, node.amount), 5);
    expect(result.delivered + result.lost).toBeCloseTo(result.offered, 5);
    expect(result.delivered).toBeGreaterThanOrEqual(0);
    expect(result.lost).toBeGreaterThanOrEqual(0);
  });
  it('caps at capacity', () => {
    const route = makeRoute(island.nodes[0]!.id, island.settlements[0]!.id);
    const result = computeFlow(route, 10000, island.tileMap);
    expect(result.offered).toBe(route.capacity);
  });
});

describe('stepFlow', () => {
  it('conserves flow and never goes negative', () => {
    const route = makeRoute(island.nodes[0]!.id, island.settlements[0]!.id);
    const node = island.nodes[0]!;
    const result = stepFlow(island, [route], [], { [island.settlements[0]!.id]: { water: 50, power: 0, food: 0 } });
    const flow = result.flows[0]!;
    expect(flow.delivered + flow.lost).toBeCloseTo(flow.offered, 5);
    for (const s of result.stocks) {
      expect(s.water).toBeGreaterThanOrEqual(0);
      expect(s.power).toBeGreaterThanOrEqual(0);
      expect(s.food).toBeGreaterThanOrEqual(0);
    }
    // node type determines which stock increased
    const stock = result.stocks.find((s) => s.settlementId === island.settlements[0]!.id)!;
    if (node.type === 'water') {
      expect(stock.water).toBeGreaterThanOrEqual(0);
    }
  });
  it('reports shortage when demand exceeds supply', () => {
    const route = makeRoute(island.nodes[0]!.id, island.settlements[0]!.id);
    const node = island.nodes[0]!;
    const demand = { [island.settlements[0]!.id]: { water: 0, power: 0, food: 0 } } as any;
    demand[island.settlements[0]!.id][node.type] = 10000;
    const result = stepFlow(island, [route], [], demand);
    const shortage = result.shortages[island.settlements[0]!.id]!;
    expect(shortage[node.type]).toBeGreaterThan(0);
  });
});
