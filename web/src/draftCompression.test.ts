import {describe,expect,it,vi} from 'vitest';
import {compressDraft,decodeDraft} from './draftCompression';
import {readEditingDraft,saveEditingDraft,SceneSession} from './sceneSession';
import {MAX_ACTORS,SCENE_DRAFT_KEY,sceneFromPose} from './sceneDocument';
import {MAX_STORY_FRAMES,type Storyboard} from './storyboard';
import {writeKeys} from './timeline';
import {DEFAULT_VIEWS,type PoseDocument} from './types';
import {FOX_RIG} from './foxRig';
import {XBOT_RIG,type RigDefinition} from './rigs';

function pose(rig:RigDefinition,x:number):PoseDocument{
  const points=():PoseDocument['targets']=>Object.fromEntries(Object.keys(rig.chains).map(name=>[name,[x,0,0]]));
  return {
    format:'momo-pose-forge',version:1,name:'雨后 🦊',rig:rig.id,rigVersion:rig.version,
    root:{position:[x,0,0],quaternion:[0,0,0,1]},joints:{[rig.root]:{position:[0,0,0],quaternion:[0,0,0,1]}},
    targets:points(),poles:points(),pins:{},ground:false,hands:{Left:'张手',Right:'张手'},views:structuredClone(DEFAULT_VIEWS),
  };
}
function fullSession(){
  const original=sceneFromPose(pose(XBOT_RIG,0));
  for(let i=1;i<MAX_ACTORS;i++){
    original.actors.push({...original.actors[0],id:'copy-'+i,pose:pose(i%2?FOX_RIG:XBOT_RIG,i)});
  }
  const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII=';
  const board:Storyboard={active:5,frames:Array.from({length:MAX_STORY_FRAMES},(_,index)=>{
    const scene=structuredClone(original);
    scene.referenceImage={version:1,id:'image',name:'雨.png',dataUrl:png,width:1,height:1,
      opacity:.5,scale:1,offsetX:index/12,offsetY:0,locked:false,visible:true};
    const title='镜头 '+index;
    return {title,scene,thumbnail:png,dialogue:'雨停了。🌦️',notes:'Keep both actors in frame.',
      keys:writeKeys({title,scene},scene.actors,0,'smooth'),durationMs:2000};
  })};
  const session=new SceneSession();
  session.open(board.frames[board.active].scene,'雨后',board);
  return session;
}

function storageWithLimit(limit:number){
  let saved='previous';
  const setItem=vi.fn((key:string,value:string)=>{
    expect(key).toBe(SCENE_DRAFT_KEY);
    if(value.length>limit)throw new DOMException('Full','QuotaExceededError');
    saved=value;
  });
  return {setItem,get saved(){return saved;}};
}

describe('本机草稿配额降级',()=>{
  it('容量充足时只写一次原始 JSON，保留单角色兼容入口和已有版本',()=>{
    const session=new SceneSession(),initial=pose(XBOT_RIG,0);
    session.open(sceneFromPose(initial),'第一格');
    const storage=storageWithLimit(Infinity);
    saveEditingDraft(storage,session);
    expect(storage.setItem).toHaveBeenCalledOnce();
    expect(storage.saved).toBe(session.draft());
    expect(readEditingDraft(storage.saved)).toEqual(readEditingDraft(JSON.stringify(initial)));
    session.annotate({dialogue:'你好'});
    saveEditingDraft(storage,session);
    expect(JSON.parse(storage.saved).version).toBe(1);
    expect(readEditingDraft(storage.saved).board?.frames[0].dialogue).toBe('你好');
  });

  it('大草稿第一次超额后原位压缩，十二格、多人、关键帧与共享参考图位置完整还原',()=>{
    const session=fullSession(),raw=session.draft(),storage=storageWithLimit(Math.floor(raw.length/3));
    expect(JSON.parse(raw).images).toHaveLength(1);
    saveEditingDraft(storage,session);
    expect(storage.setItem).toHaveBeenCalledTimes(2);
    expect(storage.setItem.mock.calls[0][1]).toBe(raw);
    expect(storage.saved.length).toBeLessThan(raw.length/3);
    expect(decodeDraft(storage.saved)).toBe(raw);
    const restored=readEditingDraft(storage.saved);
    expect(restored).toEqual(readEditingDraft(raw));
    expect(restored.board?.active).toBe(5);
    expect(restored.board?.frames).toHaveLength(MAX_STORY_FRAMES);
    expect(restored.scene.actors).toHaveLength(MAX_ACTORS);
    expect(restored.scene.referenceImage?.offsetX).toBe(5/12);
    expect(restored.board?.frames[1].keys?.[1].pose.rig).toBe(FOX_RIG.id);
    expect(session.draft()).toBe(raw);
  });

  it('两次超额保留原记录并向调用方抛出错误，权限错误不触发重试',()=>{
    const session=fullSession(),storage=storageWithLimit(8);
    expect(()=>saveEditingDraft(storage,session)).toThrow('Full');
    expect(storage.setItem).toHaveBeenCalledTimes(2);
    expect(storage.saved).toBe('previous');
    const denied=new DOMException('Blocked','SecurityError');
    const setItem=vi.fn(()=>{throw denied;});
    expect(()=>saveEditingDraft({setItem},session)).toThrow(denied);
    expect(setItem).toHaveBeenCalledOnce();
  });

  it('拒绝损坏的校验码、截断流、伪造的解压长度与超限数据',()=>{
    const compressed=compressDraft(fullSession().draft());
    const separator=compressed.indexOf(',')+1;
    const edit=(mutate:(data:Buffer)=>void)=>{
      const data=Buffer.from(compressed.slice(separator),'base64');
      mutate(data);
      return compressed.slice(0,separator)+data.toString('base64');
    };
    const invalid=[compressed.slice(0,-12),compressed+'!',edit(b=>{b[b.length-8]^=1;}),
      edit(b=>b.writeUInt32LE(32*1024*1024+1,b.length-4)),edit(b=>b.writeUInt32LE(64,b.length-4))];
    for(const value of invalid)expect(()=>readEditingDraft(value)).toThrow();
  });
});
