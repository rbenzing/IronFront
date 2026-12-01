import {SIM_STEP_MS} from '../game/engine';

/** Result of one frame of pacing: whole steps to run, the new bank (in [0, SIM_STEP_MS)) and the fraction of a step it holds. */
export interface Pacing {steps:number;bank:number;alpha:number}

/**
 * ADR-0021 decisions 2-4. Banks `clamp(elapsedMs, 0, SIM_STEP_MS) * gameSpeed` of simulation time and spends it in whole
 * SIM_STEP_MS steps. The 50 ms clamp is what stops a long frame turning into catch-up steps: the bank held between frames
 * is below one step, so a frame runs fewer than 1 + gameSpeed steps, that is at most ceil(gameSpeed). Pure: the caller
 * holds the bank between frames and passes back only what `pace` returned (or 0).
 */
export function pace(bank:number,elapsedMs:number,gameSpeed:number):Pacing{
 const speed=gameSpeed>0?gameSpeed:0,banked=Math.max(0,bank)+Math.min(SIM_STEP_MS,Math.max(0,elapsedMs))*speed;
 const steps=Math.floor(banked/SIM_STEP_MS),rest=banked-steps*SIM_STEP_MS;
 return {steps,bank:rest,alpha:rest/SIM_STEP_MS};
}
