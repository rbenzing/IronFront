import {lineKinds,type Actor} from '../game/engine';
import {suspensionTravel} from './Suspension';
import {footprint} from '../game/geometry';
export type Vec=[number,number,number];
export type Face={a:Vec;b:Vec;c:Vec;color:Vec};
/** Game-scale visual meshes, not engineering CAD. Shared by rendering and picking. */
export type MeshPart={faces:Face[];x:number;y:number;angle:number;z:number;pitch?:number};
export function transformPart(part:MeshPart,v:Vec):Vec {const p=part.pitch??0,c=Math.cos(part.angle),s=Math.sin(part.angle),x=v[0]*Math.cos(p)+v[2]*Math.sin(p),z=-v[0]*Math.sin(p)+v[2]*Math.cos(p);return [part.x+x*c-v[1]*s,part.y+x*s+v[1]*c,part.z+z];}
const geometryCache=new Map<string,Face[][]>();
export function equipmentParts(a:Actor,time:number):MeshPart[] {
 const parts:MeshPart[]=[];
 const key=a.kind+":"+a.team; let cached=geometryCache.get(key); if(!cached){cached=[];geometryCache.set(key,cached);}
 const localGeometry=cached;
 const {length:l,width:w}=footprint(a.kind),paint:Vec=a.team==='blue'?[.35,.57,.65]:[.65,.32,.27],dark:Vec=[.17,.20,.19],glass:Vec=[.15,.29,.35];
 const prism=(outline:[number,number][],z:number,h:number,color:Vec,angle=0,x=0,y=0,zOffset=0)=>{const index=parts.length;const existing=localGeometry[index];const faces:Face[]=existing??[];parts.push({faces,x,y,angle,z:zOffset});if(existing)return;localGeometry[index]=faces;const v=(p:[number,number],k:number):Vec=>[p[0],p[1],k];const add=(a:Vec,b:Vec,c:Vec,color:Vec)=>faces.push({a,b,c,color});for(let i=1;i<outline.length-1;i++)add(v(outline[0],z+h),v(outline[i],z+h),v(outline[i+1],z+h),color);for(let i=0;i<outline.length;i++){const j=(i+1)%outline.length,p=v(outline[i],z),q=v(outline[j],z),r=v(outline[j],z+h),s=v(outline[i],z+h),shade=color.map(c=>c*(i%2?.65:.82)) as Vec;add(p,q,r,shade);add(p,r,s,shade);}};
 const box=(x:number,y:number,z:number,L:number,W:number,H:number,c=paint,angle=0,zOffset=0)=>prism([[-L/2,-W/2],[L/2,-W/2],[L/2,W/2],[-L/2,W/2]],z,H,c,angle,x,y,zOffset);
 const wheel=(x:number,y:number,r:number,width:number,travel:number)=>{const index=parts.length;let faces=localGeometry[index];if(!faces){faces=[];localGeometry[index]=faces;for(let i=0;i<12;i++){const t=i*Math.PI/6,u=(i+1)*Math.PI/6;const v=(a:number,b:number):Vec=>[r*Math.cos(a),b,r*Math.sin(a)];const p=v(t,-width/2),q=v(u,-width/2),j=v(u,width/2),k=v(t,width/2);const color:Vec=i%2?dark:[.25,.27,.25];faces.push({a:p,b:q,c:j,color},{a:p,b:j,c:k,color},{a:[0,-width/2,0],b:q,c:p,color},{a:[0,width/2,0],b:k,c:j,color});}}parts.push({faces,x,y,z:r+travel,angle:0,pitch:(a.travelDistance??0)/r});};
 const hull=(L:number,W:number,z:number,h:number,c=paint)=>prism([[-L/2,-W*.38],[L*.25,-W/2],[L/2,-W*.16],[L/2,W*.16],[L*.25,W/2],[-L/2,W*.38]],z,h,c);
 const aim=(a.turretAngle??a.angle)-a.angle;
 const turret=(L:number,W:number,z:number,h:number,barrel:number)=>{box(0,0,z,L,W,h,paint,aim);box(Math.cos(aim)*barrel*.42,Math.sin(aim)*barrel*.42,z+h*.55,barrel,Math.max(.7,w*.09),1,dark,aim);};
 switch(a.kind){
 case 'mainTank':case 'apc':case 'lightTank':case 'scout':case 'flak':case 'siege':case 'artillery':case 'amphibious':case 'harvester':case 'supplyTruck':case 'recoveryVehicle':{
 const wheeled=['lightTank','scout','flak','supplyTruck'].includes(a.kind);hull(l,w*.8,2,a.kind==='amphibious'?6:3);for(const s of [-1,1]){if(!wheeled)box(0,s*w*.43,0,l*.95,w*.17,3,dark);for(let i=0;i<(wheeled?4:6);i++){const n=wheeled?4:6;const x=(i-(n-1)/2)*l/n,y=s*w*.43;wheel(x,y,Math.min(1.5,l/n*.36),w*.19,suspensionTravel(a,x,y,time));}}
 if(a.kind==='siege'){box(l*.29,0,5,l*.27,w*.8,4);for(const s of [-1,1])box(-l*.13,s*w*.2,5,l*.55,w*.36,4,dark);}
 else if(a.kind==='supplyTruck'){box(l*.32,0,5,l*.27,w*.85,5);box(l*.46,0,7,.5,w*.7,2,glass);box(-l*.16,0,5,l*.58,w*.85,4,dark);for(const x of [-.35,-.12,.1])box(x*l,0,9,l*.18,w*.75,1,paint);}
 else if(a.kind==='recoveryVehicle'){box(0,0,5,l*.6,w*.8,4);box(l*.18,w*.25,9,l*.65,1.5,1.5,dark,-.3);box(l*.47,0,0,2,w,3,dark);box(-l*.3,0,9,l*.2,w*.55,1,dark);}
 else if(a.kind==='harvester'){box(l*.3,0,5,l*.25,w*.7,3);box(-l*.15,0,5,l*.55,w*.7,3,dark);}
 else if(a.kind==='amphibious'){box(-l*.12,0,8,l*.55,w*.7,1);turret(l*.15,w*.3,8,2,l*.2);}
 else {turret(l*(a.kind==='artillery'?.55:.35),w*.64,5,a.kind==='artillery'?6:3,l*(a.kind==='scout'?.22:.72));if(a.kind==='apc'||a.kind==='flak')box(0,w*.32,7,l*.25,w*.22,2,dark);if(a.kind==='mainTank')box(-l*.32,0,5,l*.2,w*.65,.6,dark);}break;}
 case 'fighter':case 'bomber':case 'gunship':case 'helicopter':case 'transport':{
 const rotor=a.kind==='helicopter'||a.kind==='transport';hull(l,w*(rotor?.19:.23),24,4);box(l*.22,0,28,l*.2,w*.13,2,glass);
 if(rotor){const centers=a.kind==='transport'?[-l*.3,l*.3]:[0];for(const x of centers){box(x,0,28,2,2,3,dark);for(let i=0;i<2;i++)box(x,0,31,w*.95,1,.4,dark,time*.012*(x<0?-1:1)+i*Math.PI/2);}if(a.kind==='helicopter'){box(0,0,25,l*.15,w*.48,1);box(-l*.43,0,28,2,5,1,dark);}}
 else {for(const s of [-1,1]){prism([[l*.12,0],[-l*.2,s*w/2],[-l*.34,s*w/2],[-l*.28,0]],26,1,paint);box(-l*.36,s*w*.17,27,l*.2,w*.09,3);if(a.kind==='gunship')for(const f of [.17,.35]){box(-l*.08,s*w*f,27,l*.23,w*.07,3,dark);box(l*.05,s*w*f,28,1,w*.13,.5,dark,time*.02); }if(a.kind==='bomber')box(-l*.22,s*w*.12,29,l*.25,w*.12,3,dark);}box(-l*.38,0,28,l*.12,w*.06,5); }break;}
 case 'carrier':case 'destroyer':case 'cruiser':case 'submarine':case 'landingCraft':case 'patrolBoat':{
 hull(l,w,0,4);if(a.kind==='submarine'){box(-l*.1,0,4,l*.18,w*.55,5,dark);box(-l*.43,0,3,l*.12,w*1.3,1,dark);}else if(a.kind==='carrier'){box(0,0,4,l*.96,w,2,dark);box(-l*.13,w*.32,6,l*.22,w*.18,8);for(let i=-4;i<=4;i++)box(i*l/10,0,6.1,l*.05,.6,.1,[.8,.8,.7]);}else if(a.kind==='landingCraft'){box(-l*.32,0,4,l*.2,w*.8,5);box(l*.38,0,4,l*.23,w*.8,1,dark);}else{box(-l*.1,0,4,l*.32,w*.75,6);box(-l*.1,0,10,l*.08,w*.12,5,dark);box(l*.3,0,4,l*.12,w*.5,2,dark);if(a.kind==='cruiser')box(-l*.34,0,4,l*.12,w*.6,4);}break;}
 case 'rifle':case 'rocket':case 'engineer':case 'medic':case 'sniper':case 'flamethrower':case 'grenadier':case 'antiAir':{
 const stride=Math.sin(time*.012)*Math.min(1,Math.abs(a.velocity??0)/30)*1.5;
 for(const side of [-1,1]){box(side*stride,side*1.2,0,1.6,1.5,3,dark);box(.5,side*2.1,3.5,2.5,1.1,2,paint);}
 box(0,0,3,2.8,3.5,3,paint);box(0,0,6,2.2,2.2,2,dark);
 if(a.kind==='medic'||a.kind==='engineer'){box(-1.8,0,3.5,1.4,3,3,a.kind==='medic'?[.8,.8,.75]:[.65,.52,.22]);if(a.kind==='medic')box(-2.55,0,5, .15,1.5,.5,[.8,.1,.1]);}
 else {box(2,1.5,4.8,a.kind==='sniper'?6:a.kind==='rocket'||a.kind==='antiAir'?5:3.5,a.kind==='rocket'||a.kind==='antiAir'?1.4:.7,.8,dark);if(a.kind==='flamethrower')for(const side of [-1,1])box(-2,side,3.5,1.5,1.5,3,dark);if(a.kind==='grenadier')box(1,1.5,4.5,1.8,1.2,1.2,dark);}break;}
 case 'command':case 'power':case 'advancedPower':case 'refinery':case 'barracks':case 'factory':case 'airfield':case 'shipyard':case 'radar':case 'repair':case 'tech':case 'turret':case 'sam':case 'bunker':{
 const roof:Vec=[.39,.42,.39];box(0,0,0,60,45,1,dark);
 switch(a.kind){
 case 'command':box(0,0,1,48,35,13);box(-10,0,14,24,22,8,roof);box(-10,0,22,2,2,9,dark);break;
 case 'power':case 'advancedPower':box(0,0,1,46,32,9,roof);for(const x of [-13,13])prism(Array.from({length:12},(_,i)=>[7*Math.cos(i*Math.PI/6),7*Math.sin(i*Math.PI/6)]),10,a.kind==='advancedPower'?16:9,paint,0,x,0);break;
 case 'refinery':box(-10,0,1,30,35,12);for(const y of [-10,10])prism(Array.from({length:12},(_,i)=>[8*Math.cos(i*Math.PI/6),8*Math.sin(i*Math.PI/6)]),1,18,roof,0,17,y);break;
 case 'airfield':box(0,0,1,56,35,.5,roof);for(let x=-22;x<24;x+=9)box(x,0,1.6,5,1,.1,[.8,.8,.7]);box(-18,15,2,15,10,9);break;
 case 'shipyard':case 'repair':box(0,-17,1,52,7,8);box(0,17,1,52,7,8);box(-22,0,1,8,35,12);box(0,0,13,5,38,3,roof);break;
 case 'radar':box(0,0,1,25,25,8);box(0,0,9,4,4,13,dark);box(0,0,22,4,25,8,roof,time*.001);break;
 case 'turret':case 'sam':box(0,0,1,23,23,5,roof);turret(13,12,6,5,a.kind==='sam'?18:15);break;
 case 'bunker':hull(48,36,1,9,roof);box(19,0,5,2,16,2,dark);break;
 default:box(0,0,1,50,36,a.kind==='factory'?16:10);box(0,0,a.kind==='factory'?17:11,53,39,2,roof);box(25,0,1,1, a.kind==='factory'?18:8,8,dark);if(a.kind==='tech')box(-15,0,13,8,8,8,glass);if(a.kind==='barracks')for(const y of [-12,0,12])box(25,y,6,1,5,3,glass);break;
 }break;}
 case 'road':case 'bridge':box(0,0,0,lineKinds.road!,24,.6,[.35,.36,.35]);if(a.kind==='bridge')for(const y of [-11,11])box(0,y,.6,36,2,2,dark);else box(0,0,.65,15,.7,.1,[.7,.7,.55]);break;
 case 'wall':box(0,0,0,lineKinds.wall!,6,8,[.48,.48,.43]);break;
 case 'pipe':box(0,0,0,lineKinds.pipe!,4,4,dark);break;
 default:return [];
 }return parts;
}

export function equipmentMesh(a:Actor,time:number):Face[]{return equipmentParts(a,time).flatMap(part=>{const v=(p:Vec):Vec=>transformPart(part,p);return part.faces.map(f=>({a:v(f.a),b:v(f.b),c:v(f.c),color:f.color}));});}
