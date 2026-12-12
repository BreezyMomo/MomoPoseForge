import {Color,DataTexture,DirectionalLight,HemisphereLight,LinearFilter,MathUtils,MeshStandardMaterial,SRGBColorSpace,type Mesh,type Scene,type Texture} from 'three';
import {newSceneProp,type PropKind,type SceneProp} from './sceneProps';
import type {Vec3} from './types';

/** Shared, per-shot scenery. Absence means the classic studio and neutral export. */
export type SceneEnvironment={
  sky:string;horizon:string;floor:string;showFloor:boolean;
  azimuth:number;elevation:number;key:number;fill:number;ambient:number;
  keyColor:string;fillColor:string;shadows:boolean;
};
export const LIGHT_RANGES={
  azimuth:[-180,180,1],elevation:[5,90,1],key:[0,8,.1],fill:[0,5,.1],ambient:[0,5,.1],
} as const;
export type LightParameter=keyof typeof LIGHT_RANGES;
export const MOODS={
  daylight:{sky:'#7298bc',horizon:'#f3ead7',floor:'#c9c4b1',keyColor:'#ffe9c7',fillColor:'#b9d7ff',azimuth:52,elevation:49,key:3.3,fill:1.4,ambient:1.7,showFloor:true,shadows:true},
  overcast:{sky:'#99aaba',horizon:'#e3e9ed',floor:'#acb3b4',keyColor:'#f7fcff',fillColor:'#dae2ef',azimuth:-48,elevation:64,key:1.8,fill:1.1,ambient:2.6,showFloor:true,shadows:true},
  sunset:{sky:'#9b88a6',horizon:'#ffc587',floor:'#aa836b',keyColor:'#ffb463',fillColor:'#bdc6ff',azimuth:-108,elevation:18,key:5.4,fill:1.2,ambient:1.1,showFloor:true,shadows:true},
  night:{sky:'#152044',horizon:'#635686',floor:'#45435d',keyColor:'#a7d4ff',fillColor:'#ff9159',azimuth:-68,elevation:36,key:2.1,fill:1.6,ambient:.48,showFloor:true,shadows:true},
  spotlight:{sky:'#181419',horizon:'#54485d',floor:'#453f50',keyColor:'#ffebd3',fillColor:'#b698fa',azimuth:20,elevation:66,key:6.1,fill:.9,ambient:.3,showFloor:true,shadows:true},
} satisfies Record<string,SceneEnvironment>;
export type Mood=keyof typeof MOODS;
export const defaultEnvironment=():SceneEnvironment=>({...MOODS.daylight});

export function validEnvironment(value:unknown):value is SceneEnvironment{
  if(!value||typeof value!=='object'||Array.isArray(value))return false;
  const v=value as SceneEnvironment;
  return typeof v.showFloor==='boolean'&&typeof v.shadows==='boolean'&&
    [v.sky,v.horizon,v.floor,v.keyColor,v.fillColor].every(c=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c))&&
    (Object.keys(LIGHT_RANGES) as LightParameter[]).every(k=>{
      const [min,max]=LIGHT_RANGES[k];
      return Number.isFinite(v[k])&&v[k]>=min&&v[k]<=max;
    });
}

type Placement=[kind:PropKind,x:number,y:number,z:number,yaw?:number,color?:string,size?:Vec3];
export const SETS={
  classroom:{mood:'daylight',items:[
    ['box',0,0,-1.53,0,'#d8caaf',[3,2.65,.085]],['board',0,.88,-1.45],['clock',.88,2.06,-1.46],['window',-1.82,.73,-.58,90],
    ['table',-.9,0,.4,8,'#b78e61'],['chair',-.95,0,-.1,8,'#99714f'],['books',-1,.75,.39,18],
    ['table',1,0,-.67,-10,'#b78e61'],['chair',1,0,-1.1,-10,'#99714f'],
  ]},
  lounge:{mood:'sunset',items:[
    ['sofa',-.12,0,-.82],['shelf',-1.57,0,-.9,20],['window',.12,.96,-1.36],
    ['box',.12,0,-1.36,0,'#e3c499',[2.9,.96,.12]],
    ['box',-.955,.96,-1.36,0,'#e3c499',[.75,1.55,.12]],['box',1.195,.96,-1.36,0,'#e3c499',[.75,1.55,.12]],
    ['lamp',1.13,0,-1.05],['rug',0,-.018,0,0,'#b88663',[2.6,.02,1.8]],
    ['table',-.97,0,.51,8,'#b67c58',[.74,.41,.62]],['books',-.86,.41,.55,-8],['pot',1.46,0,.35],
  ]},
  station:{mood:'night',items:[
    ['fence',-1.03,0,-1.2],['fence',1.03,0,-1.2],['bench',-.59,0,-.74],
    ['lantern',-1.52,0,-.83],['sign',.9,0,-.75,0,undefined,[.45,1.9,.1]],['case',-.78,0,.28,-24],['case',1.05,0,-.29,10,'#5e7e91',[.35,.57,.24]],
  ]},
  garden:{mood:'overcast',items:[
    ['arch',-.56,0,-1.36],['fence',1.36,0,-1.36,0,'#9c7c62'],['tree',1.52,0,-.66],
    ['bench',-.96,0,-.45,38,'#a27c58',[1.18,.48,.42]],['pot',1.32,0,.31],['lantern',-1.71,0,.26],
  ]},
} satisfies Record<string,{mood:Mood;items:Placement[]}>;
export type SetName=keyof typeof SETS;
export function createSet(name:SetName,newId:()=>string=()=>crypto.randomUUID()){
  const {mood,items}=SETS[name];
  const props=items.map(([kind,x,y,z,yaw=0,color,size]:Placement):SceneProp=>{
    const prop=newSceneProp(kind,newId());
    return {...prop,position:[x,y,z],yaw,...(color?{color}:{}),...(size?{size:[...size] as Vec3}:{})};
  });
  return {props,environment:{...MOODS[mood]}};
}

/** One light rig per viewport. Reuse textures and lights during pointer drags. */
export class SceneLighting {
  private sky=new DataTexture(new Uint8Array(256*4),1,256);
  private ground=new MeshStandardMaterial({roughness:.94});
  private shadow;
  private previousSky='';
  private sun=new DirectionalLight();
  private fill=new DirectionalLight();
  private ambient=new HemisphereLight('#ffffff','#757575',2);

  constructor(private scene:Scene,private plane:Mesh){
    this.shadow=plane.material;
    this.sun.shadow.mapSize.set(2048,2048);
    this.sun.shadow.bias=-.0002;
    this.sun.shadow.normalBias=.015;
    this.sky.colorSpace=SRGBColorSpace;
    this.sky.magFilter=this.sky.minFilter=LinearFilter;
    scene.add(this.ambient,this.sun,this.fill);
    this.apply(undefined,null);
  }

  apply(env:SceneEnvironment|undefined,paper:Texture|null){
    const {sun,fill,ambient,plane}=this;
    if(env){
      const azimuth=MathUtils.degToRad(env.azimuth),elevation=MathUtils.degToRad(env.elevation);
      sun.position.setFromSphericalCoords(9,Math.PI/2-elevation,azimuth);
      fill.position.set(-Math.sin(azimuth)*4,2,-Math.cos(azimuth)*4);
      this.paintSky(env.sky,env.horizon);
      this.ground.color.set(env.floor);
    }else{
      sun.position.set(2.5,4,4);
      fill.position.set(-3,2,-2);
    }
    sun.intensity=env?.key??3.4;
    sun.color.set(env?.keyColor??'#fff9ef');
    sun.castShadow=env?.shadows??true;
    Object.assign(sun.shadow.camera,env?{left:-5,right:5,top:5,bottom:-5,near:.1,far:18}:{left:-2,right:2,top:3,bottom:-2,near:.1,far:12});
    sun.shadow.camera.updateProjectionMatrix();
    fill.color.set(env?.fillColor??'#dce8ff');
    fill.intensity=env?.fill??1.5;
    ambient.intensity=env?.ambient??2;
    plane.material=env?this.ground:this.shadow;
    plane.visible=env?.showFloor??true;
    this.scene.background=env?this.sky:paper??new Color('#202121');
  }

  private paintSky(top:string,horizon:string){
    if(this.previousSky===top+horizon)return;
    const data=this.sky.image.data,a=new Color(horizon).convertLinearToSRGB(),b=new Color(top).convertLinearToSRGB();
    for(let i=0;i<256;i++){
      const t=MathUtils.smoothstep(i,72,255);
      data.set([Math.round(MathUtils.lerp(a.r,b.r,t)*255),Math.round(MathUtils.lerp(a.g,b.g,t)*255),Math.round(MathUtils.lerp(a.b,b.b,t)*255),255],i*4);
    }
    this.previousSky=top+horizon;
    this.sky.needsUpdate=true;
  }
  dispose(){
    this.sky.dispose();
    // disposeObject handles the material currently attached to the plane.
    if(this.plane.material!==this.ground)this.ground.dispose();
    else for(const material of Array.isArray(this.shadow)?this.shadow:[this.shadow])material.dispose();
  }
}
