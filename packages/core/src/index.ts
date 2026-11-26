// HexDrift core: pure, DOM-free simulation package.
export const CORE_VERSION = '0.1.0';

export function createGame(): { version: string } {
  return { version: CORE_VERSION };
}
