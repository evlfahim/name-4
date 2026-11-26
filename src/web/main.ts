// Web entry placeholder — real UI lands in step 8.
import { createGame } from '@core/index';

const game = createGame();
const root = document.getElementById('app');
if (root) {
  root.textContent = `HexDrift core v${game.version}`;
}
