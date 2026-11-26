// HexDrift core: pure, DOM-free simulation package.
export const CORE_VERSION = '0.1.0';

export { createRng } from './prng';
export type { Rng } from './prng';

export {
  HEX_DIRECTIONS,
  hexKey,
  parseHexKey,
  hexEquals,
  hexAdd,
  hexNeighbors,
  hexDistance,
  hexRing,
  hexRange,
  hexLine,
  hexRound,
  hexToPixel,
  hexFromPixel,
} from './hex';
export type { Hex } from './hex';

export function createGame(): { version: string } {
  return { version: CORE_VERSION };
}

export { generateIsland } from './island';
export type { Island, IslandTile, IslandOptions, ResourceNode, Settlement, Terrain, NodeType } from './island';

export {
  RESOURCE_TYPES,
  TERRAIN_LOSS,
  routeLossFraction,
  validateRoute,
  computeFlow,
  stepFlow,
} from './flow';
export { createSurvival, stepSurvival } from './survival';
export type { SurvivalState, SurvivalEvent, SurvivalEventType, SurvivalOptions, SurvivalResult, DroughtState, StormState } from './survival';

export type {
  ResourceType,
  Route,
  FlowResult,
  SettlementStock,
  SettlementDemand,
  StepResult,
} from './flow';
