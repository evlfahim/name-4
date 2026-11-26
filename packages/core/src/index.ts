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

export {
  initGame,
  addRoute,
  applyRoute,
  removeRoute,
  stepGame,
  snapshot,
  restoreGame,
  gameScore,
} from './game';
export type {
  GameState,
  GameSnapshot,
  GameOptions,
  GameEvent,
  RouteCommand,
  RouteResult,
  StepOutcome,
} from './game';

export {
  DIFFICULTY_TIERS,
  CHALLENGE_MODES,
  difficultyOptions,
  applyChallengeMode,
  resolveOptions,
  scoreBreakdown,
} from './difficulty';
export type {
  DifficultyTier,
  ChallengeMode,
  ScoreComponent,
  ScoreBreakdown,
} from './difficulty';

export { serializeSave, deserializeSave, loadGame, replay, verifyReplay, saveAndVerify } from './save';
export type { Action, SaveFile } from './save';

export type {
  ResourceType,
  Route,
  FlowResult,
  SettlementStock,
  SettlementDemand,
  StepResult,
} from './flow';
