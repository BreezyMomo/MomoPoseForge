import {describe,expect,it,vi} from 'vitest';
import {locate,readDetails,retime,sampleTimeline,shotStarts,totalDuration,track,writeKeys} from './timeline';
import {readStoryboard} from './storyboard';
import {createSceneBundle,readSceneBundle} from './sceneBundle';
import {defaultCameraSettings} from './cameraState';
import {FOX_RIG} from './foxRig';
import {XBOT_RIG,type RigDefinition} from './rigs';
import {MAX_ACTORS,sceneFromPose,type SceneDocument} from './sceneDocument';
import {newSceneProp} from './sceneProps';
import {readEditingDraft,SceneSession,type StoryAction} from './sceneSession';
import {MAX_STORY_FRAMES} from './storyboard';
import {DEFAULT_VIEWS,type PoseDocument} from './types';
import type {RigDrafts} from './PoseEngine';

const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII=';

// Minimal committed poses. Rig geometry and per-joint validation live in multiActor.test.
function pose(rig:RigDefinition,x=0):PoseDocument{
  const points=():PoseDocument['targets']=>Object.fromEntries(Object.keys(rig.chains).map(name=>[name,[x,0,0]]));
  return {
    format:'momo-pose-forge',version:1,name:'初遇',rig:rig.id,rigVersion:rig.version,selection:rig.initialSelection,
    root:{position:[x,0,0],quaternion:[0,0,0,1]},joints:{[rig.root]:{position:[0,0,0],quaternion:[0,0,0,1]}},
    targets:points(),poles:points(),pins:{},ground:rig.capabilities.floor,hands:{Left:'张手',Right:'张手'},
    views:structuredClone(DEFAULT_VIEWS),
  };
}

function fixture(){
  const session=new SceneSession(),first=sceneFromPose(pose(XBOT_RIG));
  for(let i=1;i<MAX_ACTORS;i++){
    const rig=i%2?FOX_RIG:XBOT_RIG;
    first.actors.push({id:'actor-'+(i+1),name:rig.name,visible:true,locked:false,pose:pose(rig,i)});
  }
  first.camera=defaultCameraSettings();
  first.props=[newSceneProp('box','prop')];
  session.open(first,'初遇');
  const restore=vi.fn(async(scene:SceneDocument,_drafts:RigDrafts)=>structuredClone(scene));
  const change=(action:StoryAction,index=-1,title='')=>session.change(action,index,title,restore);
  const duplicate=(title='靠近')=>change('duplicate',-1,title);
  const current=()=>structuredClone(session.scene!);
  return {session,first,restore,change,duplicate,current};
}

describe('场景会话与分镜历史',()=>{
  it('单场景保持旧草稿格式，首次复制可以撤销、重做并重新打开',async()=>{
    const {session,first,duplicate,change,restore}=fixture();
    const old=pose(XBOT_RIG);
    expect(readEditingDraft(JSON.stringify(old))).toEqual({scene:sceneFromPose(old),board:undefined});
    expect(readEditingDraft(session.draft())).toEqual({scene:first,board:undefined});
    session.preview(png);
    session.record(structuredClone(first),true,new Map());
    expect(session.canUndo).toBe(false);
    expect(await duplicate()).toBe(true);
    expect(restore).not.toHaveBeenCalled();
    const draft=session.draft();
    expect(session.board!.frames.map(f=>f.thumbnail)).toEqual([png,png]);
    await change('undo');
    expect(session.story).toBe(false);
    expect(readEditingDraft(session.draft()).board).toBeUndefined();
    await change('redo');
    expect(session.draft()).toBe(draft);
    const {scene,board}=readEditingDraft(draft);
    session.open(scene,'未命名',board);
    expect(session.board?.active).toBe(1);
    expect(session.board?.frames.map(f=>f.title)).toEqual(['初遇','靠近']);
    expect(session.canUndo||session.canRedo).toBe(false);
    expect(()=>readEditingDraft(JSON.stringify({...JSON.parse(draft),version:99}))).toThrow();
  });

  it('八人混合场景复制后独立编辑，切格按格恢复同骨架实例、狐狸、固定点和相机',async()=>{
    const {session,first,duplicate,change,current,restore}=fixture();
    const rigDrafts=(x:number):RigDrafts=>new Map([[first.activeActor,new Map([[FOX_RIG.id,pose(FOX_RIG,x)]])]]);
    session.record(current(),false,rigDrafts(1));
    session.preview(png);
    await duplicate();
    const next=current();
    next.actors[0].pose.root.position[0]=-2;
    next.actors[1].pose.pins[FOX_RIG.contacts[0]]={position:[1,0,0],quaternion:[0,0,0,1],orientation:false};
    next.props![0].position[2]=1;
    next.views[0].zoom=1.5;
    next.camera!.output.width=1024;
    session.record(next,true,rigDrafts(2));
    expect(session.board!.frames[0]).toEqual({scene:first,title:'初遇',thumbnail:png});
    expect(session.board!.frames[1].thumbnail).toBeUndefined();
    expect(next.actors[2]).toEqual(first.actors[2]);
    const draft=readEditingDraft(session.draft());
    expect(draft.scene).toEqual(next);
    expect(draft.board!.frames[0].scene).toEqual(first);
    await change('select',0);
    expect(session.scene).toEqual(first);
    expect(restore.mock.calls[0][1]).toEqual(rigDrafts(1));
    await change('select',1);
    expect(session.scene).toEqual(next);
    expect(restore.mock.calls[1][1]).toEqual(rigDrafts(2));
    await change('undo');
    expect(session.scene).toEqual(first);
    await change('redo');
    expect(session.scene).toEqual(next);
  });

  it('只保留匹配骨架的选中关节和对称设置，撤销姿势时保留当前参考图',async()=>{
    const {session,first,change,current}=fixture();
    const edited=current();
    edited.actors[0].pose=pose(FOX_RIG);
    edited.actors[2].pose.root.position[2]=1;
    session.record(edited,true,new Map());
    const overlay=current();
    overlay.actors[2].pose.selection='RightHand';
    overlay.actors[2].pose.symmetry={arms:true,legs:false};
    overlay.referenceImage={id:'ref',version:1,name:'参考',dataUrl:png,width:1,height:1,offsetX:0,offsetY:0,scale:1,opacity:.4,visible:true,locked:true};
    session.record(overlay,false,new Map());
    await change('undo');
    expect(session.scene!.actors[0]).toEqual(first.actors[0]);
    expect(session.scene!.actors[2].pose).toEqual({...first.actors[2].pose,selection:'RightHand',symmetry:{arms:true,legs:false}});
    expect(session.scene!.referenceImage).toEqual(overlay.referenceImage);
    await change('redo');
    expect(session.scene).toEqual(overlay);
  });

  it('切格、删除、撤销和重做在加载失败时都不提交，可重试',async()=>{
    const {session,first,duplicate,change,current,restore}=fixture();
    await duplicate();
    const edited=current();
    edited.actors[1].visible=false;
    session.record(edited,true,new Map());
    async function reject(action:StoryAction){
      const before=[session.draft(),session.canUndo,session.canRedo];
      restore.mockRejectedValueOnce(new Error('模型加载失败'));
      await expect(change(action,0)).rejects.toThrow('模型加载失败');
      expect([session.draft(),session.canUndo,session.canRedo]).toEqual(before);
    }
    await reject('select');await reject('delete');await reject('undo');
    await change('undo');
    expect(session.scene).toEqual(first);
    await reject('redo');
    await change('redo');
    expect(session.scene).toEqual(edited);
    await change('select',0);
    expect(session.scene).toEqual(first);
  });

  it('移动、重命名和删除保留目标格，新的编辑清除重做分支',async()=>{
    const {session,change,duplicate}=fixture();
    const titles=()=>session.board!.frames.map(f=>f.title);
    expect(await change('delete')).toBe(false);
    await duplicate();await duplicate('回应');
    await change('move',1);await change('rename',-1,'  等待  ');
    expect(titles()).toEqual(['初遇','等待','靠近']);
    await change('delete');
    expect(titles()).toEqual(['初遇','靠近']);
    await change('undo');
    expect(titles()).toEqual(['初遇','等待','靠近']);
    expect(session.board!.active).toBe(1);
    await change('undo');await change('undo');
    expect(titles()).toEqual(['初遇','靠近','回应']);
    expect(session.canRedo).toBe(true);
    await change('select',0);
    expect(session.canRedo).toBe(true);
    await change('rename',-1,'遇见');
    expect(session.canRedo).toBe(false);
  });

  it('草稿复用同一张参考底图，单独恢复每一格的透明度',async()=>{
    const {session,duplicate,current}=fixture();
    const first=current();
    first.referenceImage={id:'ref',version:1,name:'背景',dataUrl:png,width:1,height:1,offsetX:0,offsetY:0,scale:1,opacity:.4,visible:true,locked:true};
    session.record(first,false,new Map());
    await duplicate();
    const next=current();next.referenceImage!.opacity=.8;
    session.record(next,false,new Map());
    const draft=session.draft();
    expect(draft.split(png)).toHaveLength(2);
    const parsed=readEditingDraft(draft);
    expect(parsed.board!.frames.map(f=>f.scene.referenceImage)).toEqual([first.referenceImage,next.referenceImage]);
    expect(()=>readEditingDraft(JSON.stringify({...JSON.parse(draft),images:[]}))).toThrow();
  });

  it('跨格撤销、重做与排序不覆盖独立的机位和参考图',async()=>{
    const {session,duplicate,change,current}=fixture();
    await duplicate();
    const edited=current();
    edited.actors[0].pose.root.position[0]=2;
    session.record(edited,true,new Map());
    const close=current();close.camera!.output.width=1200;
    session.record(close,false,new Map());
    await change('select',0);
    const wide=current();wide.camera!.output.width=1920;
    wide.referenceImage={id:'ref',version:1,name:'参考',dataUrl:png,width:1,height:1,offsetX:0,offsetY:0,scale:1,opacity:.4,visible:true,locked:true};
    session.record(wide,false,new Map());
    await change('undo');
    expect(session.board!.frames[0].scene).toEqual(wide);
    expect(session.scene!.camera).toEqual(close.camera);
    expect(session.scene!.actors[0].pose.root.position[0]).not.toBe(2);
    await change('redo');
    expect(session.scene).toEqual(close);
    await change('move',0);
    const closer=current();closer.camera!.output.width=1152;
    session.record(closer,false,new Map());
    await change('undo');
    expect(session.board!.frames.map(frame=>frame.scene)).toEqual([wide,closer]);
    await change('redo');
    expect(session.board!.frames.map(frame=>frame.scene)).toEqual([closer,wide]);
  });

  it('多角色各自记录动作和脚本，撤销、复制与完整工程往返',async()=>{
    const {session,change,duplicate}=fixture();
    const frame=session.board!.frames[0];
    const keys=writeKeys(frame,frame.scene.actors,0,'linear');
    session.annotate({keys,durationMs:3000,dialogue:'等等我！',narration:'傍晚',notes:'镜头往上',transition:'smooth'});
    const actors=structuredClone(frame.scene.actors);
    actors.forEach(a=>a.pose.root.position[1]=2);
    session.annotate({keys:writeKeys(session.board!.frames[0],actors,2000,'smooth')});
    expect(session.board!.frames[0].keys).toHaveLength(16);
    expect(readEditingDraft(session.draft()).board).toEqual(session.board);
    await change('undo');
    expect(session.board!.frames[0].keys).toHaveLength(8);
    await change('redo');
    await duplicate();
    const board=session.board!;
    expect(board.frames[1].dialogue).toBeUndefined();
    expect(board.frames[1].keys).toBeUndefined();
    expect(shotStarts(board)).toEqual([0,3000]);
    expect(totalDuration(board)).toBe(6000);
    expect(locate(board,3000).index).toBe(1);
    expect(locate(board,9000).local).toBe(3000);
    const mid=sampleTimeline(board,1000);
    for(const [i,actor] of actors.entries()){
      expect(mid.poses.get(actor.id)!.root.position).toEqual([i,1,0]);
    }
    const file=await createSceneBundle(session.scene!,[],[],board);
    const restored=await readSceneBundle(await file.arrayBuffer());
    expect(restored.board).toEqual(board);
    expect(sampleTimeline(restored.board!,2500).poses.get(actors[0].id)!.root.position[1]).toEqual(1);
  });

  it('关键帧按实例和骨架独立，换回后恢复，时长调整与空轨道不丢数据',()=>{
    const {session,current}=fixture();
    const frame=session.board!.frames[0],actor=frame.scene.actors[0];
    const fox=frame.scene.actors[1];
    session.annotate({keys:writeKeys(frame,[actor,fox],1000,'smooth')});
    const swapped=current();
    swapped.actors[0].pose=pose(FOX_RIG,4);
    session.record(swapped,true,new Map());
    const after=readStoryboard(JSON.stringify(session.board)).frames[0];
    expect(track(after,swapped.actors[0])).toHaveLength(0);
    expect(track(after,actor)).toHaveLength(1);
    expect(track(after,fox)).toHaveLength(1);
    session.annotate(retime(after,3000));
    expect(session.board!.frames[0].keys![0].timeMs).toBe(1500);
    expect(sampleTimeline(session.board!,1500).poses.get(actor.id)!.root.position[0]).toBe(4);
    session.record(frame.scene,true,new Map());
    expect(track(session.board!.frames[0],actor)).toHaveLength(1);
  });

  it('缩短密集动作保留所有节拍，补录全场保留各轨原有的缓动',()=>{
    const {session}=fixture();
    const frame=session.board!.frames[0],actors=frame.scene.actors.slice(0,2);
    const keys=[0,1,2,59998,59999,60000].flatMap(time=>actors.flatMap((actor,i)=>
      writeKeys(frame,[actor],time,i?'linear':'smooth')));
    session.annotate({durationMs:60000,keys});
    const long=session.board!.frames[0];
    session.annotate(retime(long,100));
    const short=session.board!.frames[0];
    for(const actor of actors)expect(track(short,actor).map(k=>k.timeMs)).toEqual([0,1,2,98,99,100]);
    expect(writeKeys(short,actors,99,'cut').filter(k=>k.timeMs===99).map(k=>k.ease)).toEqual(['smooth','linear']);
  });

  it('关键帧旋转使用最短弧，切镜与不同骨架不会互相套用',async()=>{
    const {session,duplicate,current}=fixture();
    const first=session.board!.frames[0];
    session.annotate({transition:'linear'});
    await duplicate();
    const scene=current();
    scene.actors[0].pose.root.quaternion=[0,1,0,0];
    scene.actors[1].pose=pose(XBOT_RIG,-3);
    scene.camera!.active.fov=70;
    session.record(scene,false,new Map());
    const sample=sampleTimeline(session.board!,1000);
    expect(sample.poses.get(first.scene.actors[0].id)!.root.quaternion[1]).toBeCloseTo(Math.SQRT1_2);
    expect(sample.poses.get(first.scene.actors[1].id)!.rig).toBe(FOX_RIG.id);
    expect(sample.camera!.active.fov).toBeCloseTo(52.5);
    expect(first.scene.camera!.active.fov).toBe(35);
    expect(sampleTimeline(session.board!,2000).poses.get(first.scene.actors[1].id)!.rig).toBe(XBOT_RIG.id);
  });

  it('拒绝失效的文本、时长、时间点、未知角色和错位骨段',()=>{
    const {session}=fixture();
    const frame=session.board!.frames[0],scene=frame.scene;
    const [key]=writeKeys(frame,[scene.actors[0]],1000,'linear');
    for(const value of [{durationMs:0},{durationMs:60001},{notes:'x'.repeat(2001)},{dialogue:'a'.repeat(601)},
      {keys:[key,key]},{keys:[{...key,timeMs:-1}]},{keys:[{...key,actorId:'ghost'}]},
      {keys:[{...key,pose:{...key.pose,joints:{}}}]}]){
      expect(()=>readDetails(value,scene)).toThrow();
    }
    expect(session.canUndo).toBe(false);
  });

  it('拒绝无效操作和超出容量的镜头，不改动草稿和历史',async()=>{
    const {session,change,duplicate,restore}=fixture();
    for(const text of [' ','a'.repeat(81),'坏\n标题']){
      expect(await change('rename',-1,text)).toBe(false);
      expect(await duplicate(text)).toBe(false);
    }
    for(const i of [-1,.5,0,1])expect(await change('select',i)).toBe(false);
    expect(session.canUndo).toBe(false);
    for(let i=1;i<MAX_STORY_FRAMES;i++)await duplicate('镜头 '+(i+1));
    const draft=session.draft();
    expect(await duplicate()).toBe(false);
    expect(session.draft()).toBe(draft);
    expect(restore).not.toHaveBeenCalled();
  });
});
