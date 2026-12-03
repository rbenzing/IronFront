/**
 * Per-frame render budgets (ADR-0023). Asset budgets live in `assetBudgets.ts`; these are the ones a plan is held to.
 * Counts are over every pass the GL layer executes, shadow pass included.
 */
import type {FrameStats} from './plan';

export const FRAME_BUDGET:Readonly<{drawCalls:number;triangles:number}>=Object.freeze({drawCalls:600,triangles:1_500_000});

/** One message per exceeded limit; empty when `stats` is within `budget`. */
export function frameBudgetViolations(stats:FrameStats,budget:{drawCalls:number;triangles:number}=FRAME_BUDGET):string[] {
 const found:string[]=[];
 if(stats.drawCalls>budget.drawCalls)found.push(`draw calls ${stats.drawCalls} exceed the budget of ${budget.drawCalls}`);
 if(stats.triangles>budget.triangles)found.push(`triangles ${stats.triangles} exceed the budget of ${budget.triangles}`);
 return found;
}
