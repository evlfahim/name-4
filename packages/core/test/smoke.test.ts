import { describe, it, expect } from 'vitest';
import { createGame, CORE_VERSION } from '../src/index';

describe('core smoke test', () => {
  it('exposes a versioned createGame', () => {
    const game = createGame();
    expect(game.version).toBe(CORE_VERSION);
  });
});
