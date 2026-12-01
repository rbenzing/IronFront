/** Seeded random stream (mulberry32). The whole state is one unsigned 32-bit integer, advanced with integer operations only (ADR-0021). */
export const DEFAULT_SEED=1;
export const nextRandomState=(s:number)=>(s+0x6D2B79F5)>>>0;
/** Value in [0,1) for a state produced by `nextRandomState`. */
export function randomValue(s:number){let t=s;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296;}
