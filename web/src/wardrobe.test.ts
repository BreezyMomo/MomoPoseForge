import {beforeAll,describe,expect,it,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {Bone,Group,Mesh,Object3D,Scene,SkinnedMesh,Vector3} from 'three';
import {GLTFLoader,type GLTF} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {PoseEngine} from './PoseEngine';
import {BASIC_HUMAN_RIG,RIGS,XBOT_RIG,type RigDefinition} from './rigs';
import {FOX_RIG} from './foxRig';
import {defaultCameraSettings} from './cameraState';
import {DEFAULT_VIEWS} from './types';
import {ensureRigNormals} from './rigGeometry';
import {encodeModelGlb} from './modelExport';
import {createSceneBundle,readSceneBundle} from './sceneBundle';
import {parseDocument} from './files';
import {clothesFor,validWardrobe,wardrobeFit,type Wardrobe} from './wardrobe';
import {editProfile,readProfiles} from './characterProfiles';

const source=new Map<string,GLTF>();
const loader=new GLTFLoader();
loader.register(()=>({name:'SKIP_TEST_IMAGES',loadTexture:async()=>null as never}));
beforeAll(async()=>{
  await Promise.all(RIGS.map(async rig=>{
    if(rig.asset.kind!=='gltf')return;
    const bytes=readFileSync(new URL('../public'+rig.asset.url,import.meta.url));
    source.set(rig.id,await loader.parseAsync(Uint8Array.from(bytes).buffer,''));
  }));
});
function character(rig:RigDefinition,active=true){
  const model=new Group(),bones:Record<string,Bone>={},originalMeshes:Mesh[]=[];
  model.add(clone(source.get(rig.id)!.scene));model.updateMatrixWorld(true);ensureRigNormals(model);
  model.traverse(o=>{if(o instanceof Mesh)originalMeshes.push(o);if(o instanceof Bone)bones[o.name]=o;});
  const engine=Object.create(PoseEngine.prototype) as PoseEngine;
  Object.assign(engine,{
    scene:new Scene(),model,rigDefinition:rig,bones,originalMeshes,appearanceGroups:new Map(),ready:false,
    ground:false,fullBody:false,helpers:new Group(),boneDisplay:new Group(),handles:[],gizmo:new Object3D(),
    hands:{Left:'张手',Right:'张手'},targets:{},poles:{},pins:{},cameraState:defaultCameraSettings(),
    selected:rig.initialSelection,name:'Cast',views:structuredClone(DEFAULT_VIEWS),props:[],profile:{},
    transform:{setMode(){},attach(){},detach(){}},fit(){},syncGizmo(){},update(){},onInfo:vi.fn(),onCommit:vi.fn(),
  });
  engine.scene.add(model);
  for(const id of rig.contacts){
    engine.targets[id]=engine.world(id).toArray();if(rig.strategy==='xbot-humanoid')engine.poles[id]=[...engine.targets[id]];
  }
  engine.rest=engine.snapshot();engine.ready=true;
  if(active)(engine as unknown as {initializeActors:()=>void}).initializeActors();
  engine.loadActorRuntime=async next=>character(next,false).captureActorRuntime();
  return engine;
}
function fitted(rig:RigDefinition):Wardrobe{
  return rig.id===FOX_RIG.id?{version:1,tint:'#fac58c',shape:{body:13,plume:18,head:10},outfit:{
    top:{cut:'coat',color:'#ae482e'},collar:{cut:'kerchief',color:'#2856af'},tail:{cut:'tip',color:'#c7af23'},
  }}:{version:1,tint:'#dcbb92',shape:{body:11,limbs:8,head:17},outfit:{
    top:{cut:'tee',color:'#53777f'},bottom:{cut:'trousers',color:'#485266'},accent:{cut:'gloves',color:'#b9a25c'},hat:{cut:'cap',color:'#de5436'},
  }};
}
const clothes=(model:Group)=>model.children.filter((m):m is SkinnedMesh=>m instanceof SkinnedMesh&&m.name.startsWith('Wardrobe_'));
const surfaces=(model:Group)=>{
  const meshes:Mesh[]=[];model.traverseVisible(o=>{if(o instanceof Mesh&&!o.name.startsWith('Wardrobe_'))meshes.push(o);});
  return meshes.map(m=>m.geometry.attributes.position.array.slice());
};

describe('角色工坊',()=>{
  for(const rig of RIGS)it(rig.id+' 的全部裁片已蒙皮，体型可逆且不移动关节和锚点',()=>{
    const e=character(rig),other=character(rig),w=fitted(rig),original=surfaces(e.model);
    const id=rig.contacts[0];e.pins[id]={position:e.world(id).toArray(),quaternion:[0,0,0,1],orientation:false};
    const doc=e.snapshot();
    e.setWardrobe(w);
    expect(e.snapshot()).toEqual({...doc,wardrobe:w});expect(e.info().wardrobe).toEqual(w);
    expect(surfaces(e.model)).not.toEqual(original);expect(surfaces(other.model)).toEqual(original);
    expect(clothes(e.model)).toHaveLength(Object.keys(w.outfit!).length);
    for(const [slot,cuts] of Object.entries(clothesFor(wardrobeFit(rig))))for(const cut of cuts){
      if(cut==='none')continue;
      e.setWardrobe({version:1,outfit:{[slot]:{cut,color:'#136085'}}});
      const [mesh]=clothes(e.model);expect(mesh?.name,cut).toBe('Wardrobe_'+cut);
      const attr=mesh.geometry.attributes;
      expect(attr.position.count).toBeGreaterThan(8);
      let valid=true;
      for(let i=0;i<attr.position.count;i++){
        const weights=attr.skinWeight;
        if(Math.abs(weights.getX(i)+weights.getY(i)+weights.getZ(i)+weights.getW(i)-1)>.001||
          !mesh.getVertexPosition(i,new Vector3()).toArray().every(Number.isFinite))valid=false;
      }
      expect(valid,cut).toBe(true);
    }
    const disposed=vi.spyOn(clothes(e.model)[0].geometry,'dispose');
    e.setWardrobe();expect(disposed).toHaveBeenCalledOnce();expect(clothes(e.model)).toHaveLength(0);
    expect(surfaces(e.model)).toEqual(original);expect(e.snapshot()).toEqual(doc);
  });
  it('拒绝不兼容裁片、异常维度、无效颜色和旧骨架造型，兼容不含造型的姿势文件',()=>{
    const e=character(XBOT_RIG);
    const parse=(wardrobe?:unknown)=>parseDocument(JSON.stringify({...e.snapshot(),wardrobe}),e.rest);
    expect(parse().wardrobe).toBeUndefined();expect(parse(fitted(XBOT_RIG)).wardrobe).toEqual(fitted(XBOT_RIG));
    for(const value of [fitted(FOX_RIG),null,{version:1,shape:{head:26}},{version:1,shape:{plume:0}},{version:1,tint:'blue'},
      {version:1,outfit:{hat:{cut:'gloves',color:'#124567'}}},{version:1,outfit:{toString:{cut:'vest',color:'#123987'}}}])
      expect(()=>parse(value)).toThrow('角色工坊');
    expect(validWardrobe(fitted(XBOT_RIG),BASIC_HUMAN_RIG)).toBe(false);
    const ref={id:'a'.repeat(64),rig:XBOT_RIG.id,rigVersion:1,name:'Custom'};
    expect(validWardrobe(fitted(XBOT_RIG),XBOT_RIG,ref)).toBe(false);
    expect(validWardrobe({version:1,tint:'#999999'},XBOT_RIG,ref)).toBe(true);
  });
  it('同骨架复制、混合角色、切回骨架、工程恢复与事务回滚各自保留造型',async()=>{
    const e=character(XBOT_RIG),human=fitted(XBOT_RIG),fox=fitted(FOX_RIG);
    e.setAppearance(undefined,true,human,'Juno');e.applyPreset(XBOT_RIG.presets[0]);expect(e.wardrobe).toEqual(human);
    await e.duplicateActor();expect(e.wardrobe).toEqual(human);e.setWardrobe({version:1,tint:'#418572'});
    await e.replaceActorRig(FOX_RIG);expect(e.wardrobe).toBeUndefined();e.setWardrobe(fox);
    await e.replaceActorRig(XBOT_RIG);expect(e.wardrobe).toEqual({version:1,tint:'#418572'});
    await e.replaceActorRig(FOX_RIG);expect(e.wardrobe).toEqual(fox);
    e.applyPreset(FOX_RIG.presets[1]);expect(e.wardrobe).toEqual(fox);
    const mixed=e.sceneSnapshot();
    expect(mixed.actors.map(a=>a.pose.wardrobe)).toEqual([human,fox]);expect(mixed.actors[0].name).toBe('Juno');
    const saved=await createSceneBundle(mixed,[],[]),restored=await readSceneBundle(await saved.arrayBuffer());
    const next=character(XBOT_RIG);await next.restoreScene(restored.scene);
    expect(next.sceneSnapshot().actors.map(a=>a.pose.wardrobe)).toEqual([human,fox]);
    const changed=next.sceneSnapshot();delete changed.actors[1].pose.wardrobe;
    await expect(next.restoreScene(changed,{beforeCommit:async()=>{throw Error('cancel');}})).rejects.toThrow('cancel');
    expect(next.wardrobe).toEqual(fox);expect(clothes(next.model)).toHaveLength(3);
  });
  it('档案按骨架版本隔离，跨场景加载不替换姿势，改名和移除不影响已套用角色',()=>{
    const entries=new Map<string,string>(),store={getItem:(k:string)=>entries.get(k)??null,setItem:(k:string,v:string)=>{entries.set(k,v);}};
    const rig=XBOT_RIG,wardrobe=fitted(rig);
    editProfile(store,rig,{kind:'save',entry:{id:'a',name:'Sia',rig:rig.id,rigVersion:rig.version,wardrobe}});
    expect(readProfiles(store,FOX_RIG)).toEqual([]);expect(readProfiles(store,{...rig,version:2})).toEqual([]);
    const e=character(rig),current=e.snapshot(),[profile]=readProfiles(store,rig);
    e.setAppearance(profile.appearance,true,profile.wardrobe,profile.name);
    expect(e.snapshot()).toEqual({...current,wardrobe});expect(e.actorList()[0].name).toBe('Sia');
    expect(editProfile(store,rig,{kind:'rename',id:'a',name:'Renamed'})[0].name).toBe('Renamed');
    expect(editProfile(store,rig,{kind:'remove',id:'a'})).toEqual([]);expect(e.wardrobe).toEqual(wardrobe);
  });
  it('八个同骨架实例独立换装、锁定和多人导出，隐藏的造型不进入导出',async()=>{
    const e=character(XBOT_RIG);
    const eight=e.sceneSnapshot();
    eight.actors=Array.from({length:8},(_,index)=>{
      const actor=structuredClone(eight.actors[0]);actor.id='actor'+index;
      actor.pose.wardrobe={version:1,tint:'#8645a'+index,outfit:{hat:{cut:'beanie',color:'#874ce'+index}}};
      return actor;
    });
    eight.activeActor='actor0';eight.actors[1].locked=true;eight.actors[7].visible=false;
    await e.restoreScene(eight);
    e.selectActor('actor1');e.setWardrobe();expect(e.wardrobe).toEqual(eight.actors[1].pose.wardrobe);
    e.selectActor('actor0');e.setWardrobe();expect(e.sceneSnapshot().actors.slice(1).map(a=>a.pose.wardrobe)).toEqual(eight.actors.slice(1).map(a=>a.pose.wardrobe));
    const copy=e.snapshotModelExport({scope:'scene',mode:'rigged'});
    try{
      const colors:string[]=[];
      copy.scene.traverse(o=>{if(o instanceof Mesh&&o.name==='Wardrobe_beanie')colors.push(o.material.color.getHexString());});
      expect(colors).toEqual(['874ce1','874ce2','874ce3','874ce4','874ce5','874ce6']);
    }finally{copy.dispose();}
  });
  it('静态和带骨架 GLB 均保留独立人狐服装、材质及变形表面',async()=>{
    class Reader {result?:ArrayBuffer;onloadend?:()=>void;readAsArrayBuffer(b:Blob){void b.arrayBuffer().then(r=>{this.result=r;this.onloadend?.();});}}
    vi.stubGlobal('FileReader',Reader);
    try{
      const e=character(XBOT_RIG);e.setWardrobe(fitted(XBOT_RIG));await e.addActor(FOX_RIG);e.setWardrobe(fitted(FOX_RIG));
      const validator=createRequire(import.meta.url)('gltf-validator');
      for(const mode of ['static','rigged'] as const){
        const bytes=await encodeModelGlb(e.snapshotModelExport({mode,scope:'scene'}));
        const report=await validator.validateBytes(new Uint8Array(bytes));
        expect(report.issues.messages.filter((m:{severity:number})=>m.severity===0)).toEqual([]);
        const {scene}=await loader.parseAsync(bytes,'');
        expect(scene.getObjectByName('Wardrobe_tee')).toBeDefined();expect(scene.getObjectByName('Wardrobe_kerchief')).toBeDefined();
        expect(scene.getObjectByName('Wardrobe_cap') instanceof SkinnedMesh).toBe(mode==='rigged');
      }
    }finally{vi.unstubAllGlobals();}
  },15000);
});
