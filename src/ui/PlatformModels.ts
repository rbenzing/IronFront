import type {Kind} from '../game/engine';
import {platformFor} from '../game/platforms';

/** Top-down orthographic recognition models. These are original vector silhouettes,
 * proportioned around the referenced platform geometry, not traced photographs. */
const nominal:Partial<Record<Kind,[number,number]>>={mainTank:[42,20],apc:[40,20],artillery:[42,20],siege:[42,22],lightTank:[40,18],scout:[40,18],flak:[40,18],amphibious:[43,22],fighter:[45,36],bomber:[45,38],helicopter:[44,50],gunship:[50,48],transport:[48,50],destroyer:[45,9],cruiser:[49,11],carrier:[58,17],landingCraft:[39,13],patrolBoat:[28,8],submarine:[49,8]};
export function platformModelScale(kind:Kind):{x:number;y:number}|null {
 const reference=platformFor(kind),base=nominal[kind];if(!reference||!base)return null;
 const isAir=['fighter','bomber','helicopter','gunship','transport'].includes(kind),isSea=['destroyer','cruiser','carrier','landingCraft','patrolBoat','submarine'].includes(kind);
 const pxPerM=isSea ? 0.32 : isAir ? 2.1 : 3.1;
 const x=Math.max(.65,Math.min(1.5,reference.lengthM*pxPerM/base[0]));
 const beam=reference.flightDeckWidthM??reference.widthM,desiredRatio=reference.lengthM/beam;
 return {x,y:x*(base[0]/base[1])/desiredRatio};
}
export function drawPlatformModel(ctx:CanvasRenderingContext2D,kind:Kind,teamColor:string){
 const hull='#293633',edge='#111b1d',light='#a5b1a0',dark='#3d5148';
 const poly=(pts:number[][],fill:string,stroke=edge)=>{ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);for(const p of pts.slice(1))ctx.lineTo(p[0],p[1]);ctx.closePath();ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=stroke;ctx.lineWidth=1.2;ctx.stroke();};
 const rect=(x:number,y:number,w:number,h:number,fill:string)=>{ctx.fillStyle=fill;ctx.fillRect(x,y,w,h);ctx.strokeStyle=edge;ctx.lineWidth=.8;ctx.strokeRect(x,y,w,h);};
 const circle=(x:number,y:number,r:number,fill:string)=>{ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();ctx.strokeStyle=edge;ctx.stroke();};
 const tracks=(len:number=37,w:number=7)=>{rect(-len/2,-w-7,len,6,'#151d1e');rect(-len/2,1,len,6,'#151d1e');for(let x=-len/2+4;x<len/2-2;x+=6){circle(x,-w-4,1.5,'#78847b');circle(x,4,1.5,'#78847b');}};
 const turret=(x=0,y=0,r=7)=>{circle(x,y,r,dark);circle(x-1,y-1,r*.48,teamColor);};
 // Each silhouette is normalized from its documented length/beam ratio.
 // Per-domain pixel scales preserve legibility; the inspector remains the source
 // of truth for physical dimensions rather than implying a surveyed map scale.
 const modelScale=platformModelScale(kind);if(modelScale){ctx.save();ctx.scale(modelScale.x,modelScale.y);}
 // Layered shadow and edge lighting provide a 2.5D recognition effect.
 ctx.shadowColor='rgba(0,0,0,.45)';ctx.shadowBlur=3;ctx.shadowOffsetX=2;ctx.shadowOffsetY=3;
 switch(kind){
  case 'rifle': case 'rocket': case 'engineer': case 'medic': case 'sniper': case 'flamethrower': case 'grenadier': case 'antiAir': {
   // Seven-person dismounted element shown as individual equipped silhouettes.
   const people=[[-8,-7],[0,-8],[8,-7],[-12,3],[-4,5],[4,5],[12,3]];
   for(const [x,y] of people){ctx.save();ctx.translate(x,y);ctx.fillStyle='#273832';ctx.beginPath();ctx.ellipse(0,1,2.8,4.2,0,0,Math.PI*2);ctx.fill();circle(0,-3,2.5,'#899384');rect(-2,0,4,2,teamColor);ctx.restore();}
   ctx.strokeStyle='#202c28';ctx.lineWidth=2;
   if(kind==='rocket'){ctx.beginPath();ctx.moveTo(-12,-11);ctx.lineTo(17,-11);ctx.stroke();rect(9,-13,7,4,'#b3a27c');}
   else if(kind==='antiAir'){ctx.beginPath();ctx.moveTo(-12,-12);ctx.lineTo(17,-12);ctx.stroke();rect(12,-14,6,4,'#b6ad7d');}
   else if(kind==='sniper'){ctx.beginPath();ctx.moveTo(-14,-12);ctx.lineTo(19,-12);ctx.stroke();circle(3,-12,1.4,'#d0c49d');}
   else if(kind==='flamethrower'){rect(-15,-13,8,6,'#8a744e');ctx.beginPath();ctx.moveTo(-10,-10);ctx.lineTo(16,-10);ctx.stroke();}
   else if(kind==='grenadier'){ctx.beginPath();ctx.moveTo(-13,-11);ctx.lineTo(13,-11);ctx.stroke();circle(14,-11,2,'#b8a16c');}
   else if(kind==='engineer'){rect(-14,-13,7,6,'#a38b58');rect(-12,-15,3,2,'#c5b47e');}
   else if(kind==='medic'){ctx.fillStyle='#d9ded1';ctx.fillRect(-1,-5,2,6);ctx.fillRect(-3,-3,6,2);}
   else{ctx.beginPath();ctx.moveTo(-12,-11);ctx.lineTo(13,-11);ctx.stroke();}
   break;
  }
  case 'amphibious':
   tracks(42,8);poly([[-19,-11],[14,-11],[21,-7],[21,7],[14,11],[-19,11],[-22,6],[-22,-6]],'#718579');rect(-13,-9,29,18,'#829386');rect(-8,-7,13,14,'#66796d');turret(0,-1,5);rect(3,-2,17,4,'#a9b2a2');rect(-17,-8,7,16,'#566b60');break;
  case 'mainTank':
   tracks(43,8);for(let x=-16;x<=16;x+=6){circle(x,-11,2.2,'#879187');circle(x,11,2.2,'#879187');}poly([[-17,-10],[14,-10],[21,-6],[21,6],[14,10],[-17,10],[-21,5],[-21,-5]],'#65796b');rect(-10,-8,20,16,'#738477');turret(-1,0,8);rect(-1,-2,27,4,'#9ba797');rect(7,-3,4,6,'#505f54');circle(-15,-7,2,'#d0b46b');circle(-15,7,2,'#d0b46b');rect(-9,-6,6,3,'#4d5b50');rect(-9,3,6,3,'#4d5b50');for(let i=0;i<4;i++)rect(-18+i*4,-12,2,2,'#c2b18a');break;
  case 'apc':
   tracks(40,7);poly([[-17,-10],[14,-10],[20,-5],[20,5],[14,10],[-17,10],[-20,5],[-20,-5]],'#65786c');rect(-12,-8,23,16,'#748679');turret(-2,-1,5);rect(1,-2,24,3,'#a1aa9b');rect(3,-8,8,5,'#4c5e54');rect(3,3,8,5,'#4c5e54');rect(-17,-7,5,14,'#52675c');rect(12,-6,5,12,'#52675c');rect(-8,-5,6,10,'#819184');for(let x=-15;x<=15;x+=6){circle(x,-10,1.8,'#9aa394');circle(x,10,1.8,'#9aa394');}rect(13,-10,6,3,'#4a5a50');rect(13,7,6,3,'#4a5a50');break;
  case 'artillery':
   tracks(43,8);poly([[-18,-10],[12,-10],[21,-6],[21,6],[12,10],[-18,10],[-21,5],[-21,-5]],'#65776b');rect(-11,-9,26,18,'#718276');poly([[-10,-8],[10,-8],[16,-4],[16,7],[-10,8]],'#596b5e');turret(1,0,9);rect(2,-2,30,4,'#b1b4a1');rect(-3,-7,6,4,'#34433c');break;
  case 'siege':
   tracks(43,8);poly([[-19,-10],[13,-10],[20,-6],[20,6],[13,10],[-19,10],[-21,5],[-21,-5]],'#5e7166');rect(-12,-8,23,16,'#65796d');rect(-3,-11,19,22,'#3c4c44');rect(0,-9,16,18,'#849083');for(let i=0;i<6;i++)rect(2+i*2,-7,1,14,'#273632');break;
  case 'scout': case 'flak': case 'lightTank':
   for(let x=-13;x<=13;x+=9){circle(x,-9,4,'#151d1d');circle(x,9,4,'#151d1d');}poly([[-18,-7],[13,-7],[18,-4],[18,4],[13,7],[-18,7],[-20,3],[-20,-3]],'#687d70');rect(-7,-6,17,12,'#829183');turret(-1,0,kind==='flak'?6:kind==='lightTank'?7:4);if(kind==='flak'){rect(0,-10,14,4,'#a7a68e');rect(0,6,14,4,'#a7a68e');}else{rect(4,-1,kind==='lightTank'?27:18,kind==='lightTank'?3:2,'#b1b7a8');}break;
  case 'fighter':
   poly([[-24,0],[-13,-4],[-7,-5],[0,-18],[5,-18],[3,-5],[17,-8],[21,-5],[11,0],[21,5],[17,8],[3,5],[5,18],[0,18],[-7,5],[-13,4]],'#8b9da0');poly([[-20,-2],[-8,-3],[3,-4],[13,-6],[18,-3],[8,0],[-20,2]],'#52666c');poly([[4,-3],[10,-2],[10,2],[4,3]],teamColor);circle(-19,0,2,'#c0c7bd');break;
  case 'bomber':
   // A-10: straight broad wings, twin rear nacelles and twin fins.
   poly([[-23,-3],[-9,-5],[-8,-18],[-4,-19],[-1,-6],[11,-7],[19,-5],[22,-2],[13,0],[22,2],[19,5],[11,7],[-1,6],[-4,19],[-8,18],[-9,5],[-23,3]],'#8b9b8b');rect(-7,-13,13,5,'#596b62');rect(-7,8,13,5,'#596b62');poly([[-22,-2],[-15,-2],[-15,2],[-22,2]],'#3b4b45');rect(5,-2,10,4,'#6d8072');circle(18,0,2,'#c3c6b6');break;
  case 'helicopter':
   // AH-64: tandem fuselage, stub wings, four-blade main rotor and tail rotor.
   poly([[-19,-4],[-9,-6],[8,-5],[17,-3],[19,0],[17,3],[8,5],[-9,6],[-19,4],[-22,0]],'#73877a');rect(-5,-11,16,4,'#667b70');rect(-5,7,16,4,'#667b70');rect(-4,-2,13,4,'#b4b7a5');circle(1,0,3,'#283a35');rect(0,-25,2,50,'#303f3b');rect(-22,-1,44,2,'#303f3b');rect(-25,-3,6,6,'#4d6259');circle(-22,0,4,'rgba(75,95,87,.45)');rect(7,-2,5,4,'#a8b5ac');break;
  case 'gunship':
   // AC-130: high wing, four propeller nacelles, transport fuselage and port-side gun stations.
   poly([[-25,-5],[-12,-7],[12,-7],[24,-4],[24,4],[12,7],[-12,7],[-25,5]],'#82918a');poly([[-5,-6],[-9,-22],[-5,-24],[-1,-7],[7,-7],[13,-20],[17,-19],[14,-6],[23,-3],[23,3],[14,6],[17,19],[13,20],[7,7],[-1,7],[-5,24],[-9,22],[-5,6]],'#697c73');for(const y of [-17,-7,7,17]){circle(-1,y,2,'#2d3d39');circle(10,y,2,'#2d3d39');}rect(-17,-3,14,6,'#a2aca2');for(const x of [-9,-2,5])circle(x,4,1.2,'#d4c8a1');break;
  case 'transport':
   // CH-47: elongated fuselage with tandem counter-rotating rotor discs.
   poly([[-24,-6],[-15,-8],[15,-8],[23,-4],[23,4],[15,8],[-15,8],[-24,6]],'#82918a');rect(-13,-5,28,10,'#a0aaa0');circle(-13,0,7,'rgba(70,92,83,.75)');circle(15,0,7,'rgba(70,92,83,.75)');rect(-14,-24,2,48,'#344640');rect(14,-24,2,48,'#344640');rect(-23,-2,46,4,'#344640');break;
  case 'destroyer': case 'cruiser': case 'carrier': case 'landingCraft': case 'patrolBoat': case 'submarine':
   const isSub=kind==='submarine',isCarrier=kind==='carrier',isLanding=kind==='landingCraft';
   const L=isCarrier?58:kind==='cruiser'?49:kind==='destroyer'?45:isSub?49:isLanding?39:kind==='patrolBoat'?28:34;
   const W=isCarrier?17:kind==='cruiser'?11:kind==='destroyer'?9:isSub?8:isLanding?13:8;
   poly([[L/2,0],[L/2-7,-W/2],[L*.18,-W/2],[-L/2+5,-W/2+2],[-L/2,0],[-L/2+5,W/2-2],[L*.18,W/2],[L/2-7,W/2]],isSub?'#26383d':'#596f78');
   if(isSub){rect(-5,-3,11,6,'#344a50');rect(-1,-W*.25,7,W*.5,'#475d62');circle(2,0,1,'#9ba9a4');}
   else if(isCarrier){rect(-13,-W/2+2,39,W-4,'#829092');rect(7,-W/2-4,9,8,'#c1c3b4');rect(8,-W/2-7,2,3,'#303f42');rect(-18,-W/2+3,5,W-6,'#52666b');ctx.strokeStyle='#e1dfc8';ctx.lineWidth=.65;ctx.setLineDash([3,2]);ctx.beginPath();ctx.moveTo(-24,3);ctx.lineTo(24,-3);ctx.stroke();ctx.setLineDash([]);for(let i=0;i<3;i++)rect(-8+i*9,-2,5,4,'#aab3ad');}
   else if(isLanding){rect(-L/2+5,-W/2+2,L-11,W-4,'#84908b');rect(L/2-7,-W/2+1,7,W-2,'#b0b2a2');}
   else{rect(-L*.28,-W*.34,L*.55,W*.68,'#849093');rect(-L*.13,-W*.47,8,W*.94,'#aeb5b0');rect(L*.22,-W*.28,7,W*.56,'#9da8a4');rect(L*.34,-2,5,4,'#c1c1b2');if(kind==='destroyer'||kind==='cruiser'){for(let i=0;i<3;i++)rect(-L*.38+i*5,-W*.42,3,2,'#26373b');for(let i=0;i<3;i++)rect(-L*.36+i*5,W*.3,3,2,'#26373b');for(let i=0;i<4;i++){circle(-L*.3+i*L*.17,0,1.1,'#c2c5b7');}rect(-L*.06,-W*.34,4,W*.68,'#65777d');rect(L*.12,-W*.32,4,W*.64,'#6c8085');}}
   break;
  default:
   rect(-16,-8,32,16,teamColor);rect(-7,-5,20,10,light);break;
 }
 ctx.shadowBlur=0;ctx.shadowOffsetX=0;ctx.shadowOffsetY=0;
 if(modelScale)ctx.restore();
}
