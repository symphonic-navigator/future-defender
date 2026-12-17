// Pure: chains of formations. Wipe out a whole formation and the chain grows; let one member
// slip past and it breaks. Every CONFIG.chainLength formations in a row earn a power-up.
import { CONFIG } from './config.js';

export function createChain() {
  const groups = new Map();   // id -> members still flying
  const s = { count: 0 };
  return {
    /** Current chain length. */
    get count() { return s.count; },
    /** A formation member appeared. */
    add(group, size) { if (group && !groups.has(group)) groups.set(group, size); },
    /**
     * A member was shot down.
     * @returns {null|'cleared'|'reward'} 'reward' when the cleared formation completes a chain
     */
    kill(group) {
      if (!group || !groups.has(group)) return null;
      const left = groups.get(group) - 1;
      if (left > 0) { groups.set(group, left); return null; }
      groups.delete(group);
      s.count++;
      return s.count % CONFIG.chainLength === 0 ? 'reward' : 'cleared';
    },
    /** A member got away: the formation can no longer be cleared, and the chain breaks. */
    lost(group) {
      if (!group || !groups.has(group)) return;
      groups.delete(group);
      s.count = 0;
    },
    /** Losing a ship breaks the chain too. */
    reset() { groups.clear(); s.count = 0; },
  };
}
