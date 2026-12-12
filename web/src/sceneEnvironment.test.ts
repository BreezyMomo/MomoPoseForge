import {describe,expect,it,vi} from 'vitest';
import {Color,DataTexture,DirectionalLight,Group,HemisphereLight,Mesh,MeshStandardMaterial,Object3D,PerspectiveCamera,PlaneGeometry,Scene,ShadowMaterial,Texture} from 'three';
import {createSet,MOODS,SceneLighting,SETS,validEnvironment,type SetName} from './sceneEnvironment';
import {MAX_PROPS,newSceneProp,validSceneProps} from './sceneProps';
import {PoseEngine} from './PoseEngine';
import {disposeObject} from './rigGeometry';

function fixture(){
  const scene=new Scene(),groundMesh=new Mesh(new PlaneGeometry(20,20),new ShadowMaterial());
  const lighting=new SceneLighting(scene,groundMesh);
  scene.add(groundMesh);
  const engine=Object.create(PoseEngine.prototype) as PoseEngine;
  Object.assign(engine,{scene,lighting,groundMesh,props:[],update:vi.fn(),commit:vi.fn()});
  return {scene,engine,groundMesh,lighting};
}

describe('场景工坊',()=>{
  it('四套布景独立且不会覆盖已有道具，整组添加只提交一次',()=>{
    for(const name of Object.keys(SETS) as SetName[]){
      const {engine,lighting,scene}=fixture();
      const first=newSceneProp('box','old');
      engine.props=[first];
      expect(engine.addSceneSet(name)).toBe(true);
      expect(engine.commit).toHaveBeenCalledTimes(1);
      expect(engine.props[0]).toEqual(first);
      expect(engine.props.slice(1).map(p=>p.kind)).toEqual(SETS[name].items.map(([kind])=>kind));
      expect(engine.environment).toEqual(MOODS[SETS[name].mood]);
      expect(validSceneProps(engine.props)).toBe(true);
      const next=createSet(name);
      expect(validSceneProps([...engine.props,...next.props])).toBe(true);
      const oldGeometry=engine.propLayer!.children[0];
      const id=engine.duplicateProp(first.id)!;
      engine.changeProp(id,{color:'#ffc795',yaw:75});
      expect(engine.propLayer!.children[0]).toBe(oldGeometry);
      expect(engine.props[0]).toEqual(first);
      expect(engine.props.at(-1)!.position).not.toEqual(first.position);
      expect(engine.props.at(-1)!.color).toBe('#ffc795');
      lighting.dispose();disposeObject(scene);
    }
  });
  it('容量不足时保留原颜色、场景与道具，拒绝非法灯光及道具参数',()=>{
    const {engine,scene,lighting}=fixture();
    engine.props=Array.from({length:MAX_PROPS},(_,i)=>newSceneProp('box',String(i)));
    engine.setEnvironment(MOODS.night,false);
    const before=structuredClone(engine.props);
    expect(engine.addSceneSet('garden')).toBe(false);
    expect(engine.duplicateProp('0')).toBeUndefined();
    expect(()=>engine.changeProp('0',{color:'red'})).toThrow();
    for(const bad of [{key:-1},{ambient:6},{azimuth:181},{elevation:0},{sky:'#fff'},{shadows:'yes'},{floor:0},{fill:NaN}]){
      const env={...MOODS.night,...bad};
      expect(validEnvironment(env)).toBe(false);
      expect(()=>engine.setEnvironment(env as typeof MOODS.night)).toThrow();
    }
    expect(engine.environment).toEqual(MOODS.night);
    expect(engine.props).toEqual(before);
    expect(engine.commit).not.toHaveBeenCalled();
    lighting.dispose();disposeObject(scene);
  });
  it('修改参数实时驱动光源、天幕和地面，重置恢复影棚并释放临时资源',()=>{
    const {engine,scene,lighting,groundMesh}=fixture();
    const [key,fill]=scene.children.filter(o=>o instanceof DirectionalLight);
    const ambient=scene.children.find(o=>o instanceof HemisphereLight)!;
    const paper=new Texture(),shadow=groundMesh.material;
    Object.assign(engine,{studioTexture:paper});
    for(const mood of Object.values(MOODS))expect(validEnvironment(mood)).toBe(true);
    engine.setEnvironment({...MOODS.sunset,azimuth:90,elevation:45,showFloor:false,shadows:false},false);
    expect(key.castShadow).toBe(false);expect(key.position.x).toBeCloseTo(key.position.y);
    expect(key.color.getHexString()).toBe(MOODS.sunset.keyColor.slice(1));
    expect(ambient.intensity).toBe(MOODS.sunset.ambient);expect(fill.intensity).toBe(MOODS.sunset.fill);
    expect(groundMesh.visible).toBe(false);expect(groundMesh.material).toBeInstanceOf(MeshStandardMaterial);
    expect(scene.background).toBeInstanceOf(DataTexture);
    const texture=scene.background as DataTexture;
    const disposeSky=vi.spyOn(texture,'dispose'),disposeFloor=vi.spyOn(groundMesh.material,'dispose');
    engine.setEnvironment(MOODS.night);
    expect(scene.background).toBe(texture);
    engine.setEnvironment();
    expect(key.intensity).toBe(3.4);expect(key.castShadow).toBe(true);
    expect(key.position.toArray()).toEqual([2.5,4,4]);expect(fill.position.toArray()).toEqual([-3,2,-2]);
    expect(groundMesh.visible).toBe(true);expect(groundMesh.material).toBe(shadow);
    expect(engine.environment).toBeUndefined();expect(scene.background).toBe(paper);
    lighting.dispose();disposeObject(scene);
    expect(disposeSky).toHaveBeenCalledTimes(1);expect(disposeFloor).toHaveBeenCalledTimes(1);
  });
  it('仅不透明表面图输出环境，线稿、深度、法线、遮罩和透明 PNG 恢复画布状态',()=>{
    const {engine,scene,groundMesh,lighting}=fixture(),gizmo=new Object3D();
    engine.setEnvironment(MOODS.daylight);
    const sky=scene.background,camera=new PerspectiveCamera();
    let background:Scene['background']=null,floor=false;
    const render=()=>{background=scene.background;floor=groundMesh.visible;};
    Object.assign(engine,{helpers:new Group(),boneDisplay:new Group(),model:new Group(),grid:new Group(),transform:{getHelper:()=>gizmo},
      renderLineArt:render,renderer:{getRenderTarget:()=>null,getClearAlpha:()=>1,setClearAlpha:vi.fn(),setRenderTarget:vi.fn(),render,readRenderTargetPixels:vi.fn()}});
    function capture(kind:string,alpha=false){
      const before=scene.background;
      (engine as any).renderPixels(camera,8,8,kind,alpha);
      expect(scene.background).toBe(before);
      expect(groundMesh.visible).toBe(true);
      return {background,floor};
    }
    expect(capture('surface')).toEqual({background:sky,floor:true});
    expect(capture('surface',true)).toEqual({background:null,floor:false});
    for(const kind of ['lineart','guides','depth','normal','mask'])expect(capture(kind).floor).toBe(false);
    engine.setEnvironment();
    expect(capture('surface')).toEqual({background:new Color('#e7e8e5'),floor:false});
    lighting.dispose();disposeObject(scene);
  });
});
