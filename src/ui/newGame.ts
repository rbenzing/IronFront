import {GameEngine} from '../game/engine';

/** Entropy enters once per game, here in the UI; the engine only ever sees the number (ADR-0021). `random` is injectable for tests. */
export const freshSeed=(random:()=>number=Math.random):number=>Math.floor(random()*1e9);
export const newCampaignEngine=(random?:()=>number):GameEngine=>new GameEngine({seed:freshSeed(random)});
export const newSandboxEngine=(random?:()=>number):GameEngine=>new GameEngine({sandboxSeed:freshSeed(random)});
