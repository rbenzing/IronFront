export type Sun = { direction: [number,number,number]; ambient:number; intensity:number };
/** Render-only day cycle; simulation time is measured in milliseconds. */
export function battlefieldSun(time:number):Sun {
 const angle = time / 240000 * Math.PI * 2;
 const elevation = .65 + .25 * Math.sin(angle);
 const horizontal = Math.sqrt(1-elevation*elevation);
 return {direction:[Math.cos(angle)*horizontal,Math.sin(angle)*horizontal,elevation],ambient:.48,intensity:.65};
}
