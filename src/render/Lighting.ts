export type Sun = { direction: [number,number,number]; ambient:number; intensity:number };
/** Render-only day cycle; simulation time is measured in milliseconds. Writes into `out` when given (so a frame plan can reuse one). */
export function battlefieldSun(time:number,out:Sun={direction:[0,0,1],ambient:0,intensity:0}):Sun {
 const angle = time / 240000 * Math.PI * 2;
 const elevation = .65 + .25 * Math.sin(angle);
 const horizontal = Math.sqrt(1-elevation*elevation);
 out.direction[0]=Math.cos(angle)*horizontal;out.direction[1]=Math.sin(angle)*horizontal;out.direction[2]=elevation;
 out.ambient=.48;out.intensity=.65;
 return out;
}
