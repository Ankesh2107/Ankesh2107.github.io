// Worker: shapes the ground off the main thread and hands the arrays over without copying.
import { buildTerrain } from './terrain.js';
self.onmessage = ({ data }) => { const { transfer, ...out } = buildTerrain(data); self.postMessage(out, transfer); };
