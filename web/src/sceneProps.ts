import {BoxGeometry,CylinderGeometry,Group,Mesh,MeshStandardMaterial,Vector3,MathUtils,SphereGeometry,Color} from 'three';
import type {Vec3} from './types';

export const PROP_KINDS={
  chair:'椅子',table:'桌子',bench:'长凳',sofa:'沙发',shelf:'书架',lamp:'落地灯',
  box:'方块',bar:'握杆',sphere:'球体',drum:'圆柱',steps:'台阶',column:'石柱',
  board:'黑板',clock:'挂钟',books:'书本',pot:'盆栽',window:'窗框',rug:'地毯',
  fence:'围栏',sign:'站牌',tree:'树木',lantern:'路灯',case:'行李箱',arch:'拱门',
} as const;
export type PropKind=keyof typeof PROP_KINDS;
export type SceneProp={id:string;kind:PropKind;position:Vec3;size:Vec3;yaw:number;visible:boolean;color?:string};
export const MAX_PROPS=32;
const dimensions:Record<PropKind,Vec3>={
  chair:[.5,.48,.5],table:[1.1,.75,.6],box:[.35,.25,.35],bar:[.04,.65,.04],
  bench:[1.6,.48,.43],sofa:[1.85,.9,.83],shelf:[.92,1.8,.32],lamp:[.44,1.65,.44],
  sphere:[.32,.32,.32],drum:[.44,.54,.44],steps:[1.4,.7,1.25],column:[.46,2.5,.46],
  board:[2.65,1.1,.075],clock:[.36,.36,.055],books:[.23,.115,.29],pot:[.5,.84,.5],
  window:[1.4,1.55,.12],rug:[2,.02,1.35],fence:[2,.98,.1],sign:[.45,2.15,.1],
  tree:[1.3,2.8,1.3],lantern:[.33,2.5,.33],case:[.45,.72,.28],arch:[1.82,2.55,.3],
};
export const PROP_COLORS:Record<PropKind,string>={
  chair:'#83928e',table:'#83928e',box:'#83928e',bar:'#83928e',bench:'#bd8659',sofa:'#7699a3',shelf:'#b87d58',lamp:'#d7b998',
  sphere:'#d17960',drum:'#869a9a',steps:'#beb29d',column:'#d7c6b4',board:'#345953',clock:'#b17853',books:'#a55e4b',pot:'#b96648',
  window:'#b5a58f',rug:'#ac6854',fence:'#a6aba2',sign:'#3d6b80',tree:'#678b62',lantern:'#465054',case:'#775c49',arch:'#d2ae90',
};
export function newSceneProp(kind:PropKind,id:string):SceneProp{
  const positions:Partial<Record<PropKind,Vec3>>={
    chair:[0,0,-.08],table:[0,0,.65],box:[.35,0,.25],bar:[.3,1,.3],board:[0,.9,-1.2],
    clock:[.85,1.8,-1.2],window:[0,.72,-1.2],rug:[0,-.018,0],arch:[0,0,-1.2],fence:[0,0,-1.2],
  };
  return {id,kind,position:positions[kind]??[.85,0,-.45],size:[...dimensions[kind]],yaw:0,visible:true};
}
export function validSceneProps(value:unknown):value is SceneProp[]{
  if(!Array.isArray(value)||value.length>MAX_PROPS)return false;
  const ids=new Set<string>();
  return value.every(p=>{
    if(!p||typeof p!=='object'||typeof p.id!=='string'||!/^[a-zA-Z0-9-]{1,64}$/.test(p.id)||ids.has(p.id)||typeof p.kind!=='string'||!Object.hasOwn(PROP_KINDS,p.kind)||typeof p.visible!=='boolean'||!Number.isFinite(p.yaw)||Math.abs(p.yaw)>180)return false;
    if(p.color!==undefined&&(typeof p.color!=='string'||!/^#[a-fA-F0-9]{6}$/.test(p.color)))return false;
    ids.add(p.id);
    return Array.isArray(p.position)&&p.position.length===3&&p.position.every((v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=5)&&Array.isArray(p.size)&&p.size.length===3&&p.size.every((v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>=.02&&v<=3);
  });
}
/** Position is the base centre; chair height means seat height. */
export function propAnchors(prop:SceneProp){
  const [w,h,d]=prop.size;
  if(['lamp','clock','pot','tree','lantern','sign','arch','window','board','case'].includes(prop.kind))return [];
  const seat=['chair','sofa','bench'].includes(prop.kind),y=prop.kind==='sofa'?h*.51:h,z=prop.kind==='steps'?-d*.375:0;
  const local=prop.kind==='bar'?[{id:'middle',name:'杆中点',point:[0,h/2,0]}]:[
    {id:'center',name:seat?'坐面中心':'顶面中心',point:[0,y,z]},
    {id:'left',name:'顶面左侧',point:[w*.3,y,z]},
    {id:'right',name:'顶面右侧',point:[-w*.3,y,z]},
    {id:'front',name:'顶面前侧',point:[0,y,z+d*.3]},
  ];
  if(prop.kind==='sphere')local.length=1;
  if(['steps','fence','books'].includes(prop.kind))local.length=3;
  return local.map(a=>({...a,point:new Vector3(...a.point).applyAxisAngle(new Vector3(0,1,0),MathUtils.degToRad(prop.yaw)).add(new Vector3().fromArray(prop.position)).toArray() as Vec3}));
}
export function buildSceneProp(prop:SceneProp){
  const group=new Group(),base=prop.color??PROP_COLORS[prop.kind],materials=new Map<string,MeshStandardMaterial>();
  group.name=`prop:${prop.id}`;group.position.fromArray(prop.position);group.rotation.y=MathUtils.degToRad(prop.yaw);
  const [w,h,d]=prop.size;
  const dark='#'+new Color(base).multiplyScalar(.52).getHexString(),light='#'+new Color(base).lerp(new Color('#fff1d6'),.27).getHexString();
  const brass='#cb9e61',paper='#ede1c7',wood='#70523d',glow='#ffdea5';
  // Local dimensions are relative to the prop's bounding box. Nonuniform
  // resizing keeps the fittings aligned and geometry in metres for GLB export.
  function place(geometry:BoxGeometry|CylinderGeometry|SphereGeometry,x:number,y:number,z:number,color:string){
    let material=materials.get(color);
    if(!material){
      material=new MeshStandardMaterial({color,roughness:.72,...(color===glow?{emissive:glow,emissiveIntensity:.85}:{})});
      materials.set(color,material);
    }
    const mesh=new Mesh(geometry,material);mesh.position.set(x*w,y*h,z*d);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);return mesh;
  }
  const box=(x:number,y:number,z:number,a:number,b:number,c:number,color=base)=>place(new BoxGeometry(a*w,b*h,c*d),x,y,z,color);
  const tube=(x:number,y:number,z:number,a:number,b:number,c:number,color=base,taper=1)=>place(new CylinderGeometry(.5*taper,.5,b*h,24).scale(a*w,1,c*d),x,y,z,color);
  const oval=(x:number,y:number,z:number,a:number,b:number,c:number,color=base)=>place(new SphereGeometry(.5,16,12).scale(a*w,b*h,c*d),x,y,z,color);
  const sides=[-1,1];
  switch(prop.kind){
    case 'box':box(0,.5,0,1,1,1);break;
    case 'bar':case 'drum':tube(0,.5,0,1,1,1);break;
    case 'sphere':oval(0,.5,0,1,1,1);break;
    case 'chair':case 'table':case 'bench':{
      const thickness=Math.min(.045,h*.15,w*.15,d*.15),leg=Math.min(.045,w*.15,d*.15),b=thickness/h;
      box(0,1-b/2,0,1,b,1);
      for(const x of sides)for(const z of sides)box(x*(1-leg/w)/2,(1-b)/2,z*(1-leg/d)/2,leg/w,1-b,leg/d,prop.kind==='bench'?dark:base);
      if(prop.kind==='chair')box(0,1.425,-(1-thickness/d)/2,1,.85,thickness/d);
      if(prop.kind==='bench')box(0,.6,0,.96,.12,.1,dark);
      break;
    }
    case 'sofa':
      for(const x of sides)for(const z of sides)box(x*.43,.075,z*.36,.045,.15,.095,wood);
      box(0,.24,0,1,.22,1,dark);box(0,.67,-.395,1,.66,.21);
      for(const x of sides){box(x*.45,.505,.105,.1,.31,.79);box(x*.2,.43,.104,.394,.16,.785,light);}
      break;
    case 'shelf':
      for(const x of sides)box(x*.48,.5,0,.04,1,1);
      box(0,.5,-.47,.92,1,.06,dark);
      for(let i=0;i<=4;i++)box(0,.0125+i*.24375,0,.92,.025,1);
      for(let i=0;i<4;i++)for(let j=0;j<6;j++){
        const a=.1+((i*5+j*7)%4)*.025;
        box((i%2?1:-1)*(.41-j*.087),.025+i*.24375+a/2,0,.079,a,.72,[paper,'#6e9294','#b36254',brass][(i+j)%4]);
      }
      break;
    case 'lamp':
      tube(0,.015,0,.65,.03,.65,dark);tube(0,.415,0,.055,.77,.055,brass);
      tube(0,.89,0,1,.22,1,base,.6);oval(0,.8,0,.26,.1,.26,glow);break;
    case 'steps':
      for(let i=0;i<4;i++)box(0,(4-i)/8,(i-1.5)/4,1,1-i/4,.25);
      break;
    case 'column':
      box(0,.04,0,1,.08,1);tube(0,.5,0,.7,.84,.7,light,.92);box(0,.96,0,1,.08,1);
      for(const y of [.1,.9])tube(0,y,0,.86,.04,.86);
      break;
    case 'board':
      box(0,.5,-.25,1,1,.5,wood);box(0,.5,.045,.975,.94,.1);
      box(0,.04,.25,.98,.025,.5,brass);box(.31,.072,.29,.08,.04,.23,paper);break;
    case 'clock':{
      const disk=(diameter:number,depth:number,z:number,color:string)=>{
        const mesh=tube(0,.5,z,diameter,d*depth/h,h*diameter/d,color);mesh.rotation.x=Math.PI/2;
      };
      disk(1,.8,-.1,base);disk(.87,.1,.35,paper);
      for(let i=0;i<12;i++){const angle=i*Math.PI/6;box(.37*Math.sin(angle),.5+.37*Math.cos(angle),.42,.022,.063,.04,dark).rotation.z=-angle;}
      box(0,.64,.45,.026,.28,.05,dark);box(.11,.5,.475,.22,.032,.05,dark);break;
    }
    case 'books':
      for(let i=0;i<3;i++){
        const y=(i+.5)/3,cover=[dark,base,light][i];
        for(const side of sides)box(0,y+side*7/48,0,1,1/24,1,cover);
        box(0,y,0,.97,.25,.95,paper);box(-.49,y,0,.02,.25,1,cover);
      }
      break;
    case 'pot':
      tube(0,.18,0,.49,.36,.49,base,1.3);tube(0,.36,0,.7,.08,.7,dark);
      tube(0,.57,0,.06,.4,.06,'#4c6740');
      oval(0,.79,0,.37,.42,.4,'#91a76a');
      for(const x of sides){oval(x*.26,.63,0,.48,.25,.58,'#60835a');oval(0,.53,x*.24,.39,.21,.52,'#789953');}
      break;
    case 'window':
      for(const k of [-.47,0,.47]){box(k,.5,0,.06,1,.74);box(0,k+.5,0,1,.055,.78);}
      box(0,.025,0,1,.05,1,dark);break;
    case 'rug':
      box(0,.4,0,1,.8,1);box(0,.85,0,.945,.1,.92,paper);box(0,.95,0,.91,.1,.87);
      break;
    case 'fence':
      for(let i=-5;i<=5;i++)box(i*.098,.49,0,.02,.98,.62,i%5?base:dark);
      for(const y of [.15,.97])box(0,y,0,1,.06,1);
      break;
    case 'sign':
      box(0,.42,0,.095,.84,.55,dark);box(0,.9,0,1,.2,1);
      box(0,.9,.49,.82,.019,.02,paper);box(0,.856,.49,.35,.014,.02,paper);break;
    case 'tree':
      tube(0,.31,0,.13,.62,.13,wood,.66);
      oval(0,.735,0,.71,.53,.76);oval(-.23,.59,.075,.54,.31,.61,dark);oval(.21,.64,-.08,.58,.36,.67,light);break;
    case 'lantern':
      tube(0,.05,0,.53,.1,.53,dark);tube(0,.48,0,.16,.77,.16);
      tube(0,.85,0,.78,.024,.78,dark);tube(0,.905,0,.63,.09,.63,glow,1.28);
      tube(0,.975,0,1,.05,1,base,.18);break;
    case 'case':
      box(0,.45,0,1,.82,.976);box(0,.93,0,.42,.14,.19,wood);
      for(const x of sides){box(x*.32,.45,0,.066,.821,1,dark);box(x*.36,.02,0,.14,.04,.35,wood);}
      break;
    case 'arch':{
      // Build the arch in normalized space so narrow or low arches stay closed.
      for(const x of sides)box(x*.44,.325,0,.12,.65,1);
      const count=16;
      for(let i=0;i<count;i++){
        const a=i*Math.PI/count,b=(i+1)*Math.PI/count;
        const geometry=new BoxGeometry(1,1,d);
        const position=geometry.attributes.position;
        for(let j=0;j<position.count;j++){
          const angle=position.getX(j)>0?a:b,r=position.getY(j)>0?1:.76;
          position.setXY(j,.5*w*Math.cos(angle)*r,h*(.65+.35*Math.sin(angle)*r));
        }
        geometry.computeVertexNormals();
        place(geometry,0,0,0,i%2?base:light);
      }
      break;
    }
  }
  return group;
}
export function disposePropGroup(group:Group){
  const materials=new Set<MeshStandardMaterial>();
  group.traverse(o=>{if(o instanceof Mesh){o.geometry.dispose();materials.add(o.material as MeshStandardMaterial);}});
  materials.forEach(m=>m.dispose());group.clear();
}
