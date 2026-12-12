import {Quaternion,Vector3} from 'three';
import type {Storyboard,StoryFrame} from './storyboard';
import type {SceneActor,SceneDocument} from './sceneDocument';
import type {PoseDocument,Quat,Vec3} from './types';
import type {CameraSettings} from './cameraState';
import {parseDocument} from './files';
import {requireRig} from './rigs';

export const MAX_POSE_KEYS=96;
export const DEFAULT_DURATION=2000;
export const TRANSITIONS=['cut','linear','smooth'] as const;
export type Transition=typeof TRANSITIONS[number];
export type PoseKey={actorId:string;timeMs:number;ease:Transition;pose:PoseDocument};
export type ShotDetails={
  dialogue?:string;narration?:string;notes?:string;
  durationMs?:number;transition?:Transition;keys?:PoseKey[];
};
export const duration=(frame:ShotDetails)=>frame.durationMs??DEFAULT_DURATION;
export const shotStarts=(board:Storyboard)=>{
  let offset=0;
  return board.frames.map(f=>{const start=offset;offset+=duration(f);return start;});
};
export const totalDuration=(board:Storyboard)=>board.frames.reduce((sum,f)=>sum+duration(f),0);
export function locate(board:Storyboard,timeMs:number){
  const starts=shotStarts(board);
  const t=Math.max(0,Math.min(totalDuration(board),Number.isFinite(timeMs)?timeMs:0));
  const index=starts.reduce((i,s,j)=>s<=t?j:i,0);
  return {index,local:t-starts[index],frame:board.frames[index]};
}
export function timeLabel(ms:number){
  const seconds=Math.floor(ms/1000);
  return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')+'.'+String(Math.floor(ms%1000/10)).padStart(2,'0');
}
export const sameRig=(a:PoseDocument,b:PoseDocument)=>a.rig===b.rig&&(a.rigVersion??1)===(b.rigVersion??1)&&a.rigCalibrationVersion===b.rigCalibrationVersion;
export const isTrack=(key:PoseKey,actor:SceneActor)=>key.actorId===actor.id&&sameRig(key.pose,actor.pose);
export const track=(f:ShotDetails,actor:SceneActor)=>(f.keys??[]).filter(key=>isTrack(key,actor));

// A track holds bone transforms and its own editing controls. Appearance, lighting,
// props and the observation camera always belong to the shot.
export function captureKey(actor:SceneActor,timeMs:number,ease:Transition):PoseKey{
  const pose=structuredClone(actor.pose);
  delete pose.appearance;delete pose.camera;delete pose.referenceImage;delete pose.props;
  if('wardrobe' in pose)delete pose.wardrobe;
  return {actorId:actor.id,timeMs,ease,pose};
}
export function writeKeys(frame:StoryFrame,actors:SceneActor[],timeMs:number,ease:Transition){
  const retained=(frame.keys??[]).filter(k=>k.timeMs!==timeMs||!actors.some(a=>isTrack(k,a)));
  const updated=actors.map(actor=>{
    const existing=track(frame,actor).find(key=>key.timeMs===timeMs);
    return captureKey(actor,timeMs,existing?.ease??ease);
  });
  return [...retained,...updated].sort((a,b)=>a.timeMs-b.timeMs);
}
export function retime(frame:StoryFrame,ms:number):ShotDetails{
  const old=duration(frame);
  if(!frame.keys?.length)return {durationMs:ms};
  // Reserve a distinct millisecond for each beat, even after a large reduction in duration.
  // Actors keyed on the same beat must stay in sync. The shortest shot has 101 slots for 96 keys.
  const beats=Array.from(new Set(frame.keys.map(key=>key.timeMs))).sort((a,b)=>a-b);
  const times=new Map<number,number>();
  let previous=-1;
  for(const [i,beat] of beats.entries()){
    previous=Math.max(previous+1,Math.min(Math.round(beat*ms/old),ms-(beats.length-1-i)));
    times.set(beat,previous);
  }
  return {durationMs:ms,keys:frame.keys.map(key=>({...key,timeMs:times.get(key.timeMs)!}))};
}
export function readDetails(value:ShotDetails,scene:SceneDocument):ShotDetails{
  const result:ShotDetails={};
  for(const field of ['dialogue','narration','notes'] as const){
    const text=value[field];
    if(text===undefined)continue;
    if(typeof text!=='string'||text.length>(field==='notes'?2000:600)||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text))throw Error('镜头文本无效');
    result[field]=text;
  }
  if(value.durationMs!==undefined){
    if(!Number.isInteger(value.durationMs)||value.durationMs<100||value.durationMs>60000)throw Error('镜头时长无效');
    result.durationMs=value.durationMs;
  }
  if(value.transition!==undefined){
    if(!TRANSITIONS.includes(value.transition))throw Error('镜头过渡无效');
    result.transition=value.transition;
  }
  if(value.keys!==undefined){
    if(!Array.isArray(value.keys)||value.keys.length>MAX_POSE_KEYS)throw Error('关键帧数量无效');
    const seen=new Set<string>();
    result.keys=value.keys.map(k=>{
      const actor=scene.actors.find(a=>a.id===k?.actorId);
      if(!actor||!k.pose||!Number.isInteger(k.timeMs)||k.timeMs<0||k.timeMs>duration(value)||!TRANSITIONS.includes(k.ease))
        throw Error('关键帧与角色或时长不匹配');
      const rig=requireRig(k.pose.rig);
      const id=JSON.stringify([k.actorId,rig.id,rig.version,k.timeMs]);
      if(seen.has(id))throw Error('同一角色的关键帧时间冲突');
      seen.add(id);
      // A temporarily switched rig keeps its old keys but never plays them on another rig.
      const base=sameRig(k.pose,actor.pose)?actor.pose:k.pose;
      const pose=parseDocument(JSON.stringify(k.pose),base,rig);
      return captureKey({...actor,pose},k.timeMs,k.ease);
    }).sort((a,b)=>a.timeMs-b.timeMs);
  }
  return result;
}
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const lerp=(a:Vec3,b:Vec3,t:number):Vec3=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)];
const slerp=(a:Quat,b:Quat,t:number):Quat=>new Quaternion().fromArray(a).normalize().slerp(new Quaternion().fromArray(b).normalize(),t).normalize().toArray();
function easing(mode:Transition,t:number){
  if(t>=1)return 1;
  return mode==='cut'?0:mode==='smooth'?t*t*(3-2*t):t;
}
function mixPose(a:PoseDocument,b:PoseDocument,t:number){
  if(!sameRig(a,b)||t<=0)return a;
  if(t>=1)return b;
  const jointRoot=requireRig(a.rig).root;
  const joints=Object.fromEntries(Object.entries(a.joints).map(([name,from])=>{
    const to=b.joints[name];
    if(!to)return [name,from];
    // Only the root is allowed to translate relative to its parent. This keeps bind lengths exact.
    return [name,{position:name===jointRoot?lerp(from.position,to.position,t):from.position,quaternion:slerp(from.quaternion,to.quaternion,t)}];
  }));
  return {...a,root:{position:lerp(a.root.position,b.root.position,t),quaternion:slerp(a.root.quaternion,b.root.quaternion,t)},joints};
}
function mixCamera(a:CameraSettings,b:CameraSettings,t:number):CameraSettings{
  const p=a.active,q=b.active;
  if(t<=0||p.projection!==q.projection)return a;
  const position=lerp(p.position,q.position,t),quaternion=slerp(p.quaternion,q.quaternion,t);
  const distance=(v:typeof p)=>new Vector3().fromArray(v.position).distanceTo(new Vector3().fromArray(v.target));
  const target=new Vector3(0,0,-mix(distance(p),distance(q),t)).applyQuaternion(new Quaternion().fromArray(quaternion)).add(new Vector3().fromArray(position)).toArray();
  const fov=mix(p.fov,q.fov,t);
  return {...a,view:'free',fov,active:{...p,position,quaternion,target,fov,zoom:mix(p.zoom,q.zoom,t),verticalSpan:mix(p.verticalSpan,q.verticalSpan,t)}};
}
export type TimelineSample={index:number;local:number;poses:Map<string,PoseDocument>;camera?:CameraSettings};
export function sampleTimeline(board:Storyboard,timeMs:number):TimelineSample{
  const {index,local,frame}=locate(board,timeMs),next=board.frames[index+1],end=duration(frame);
  const transition=frame.transition??'cut',poses=new Map<string,PoseDocument>();
  for(const actor of frame.scene.actors){
    const keys=track(frame,actor);
    const neighbor=next?.scene.actors.find(a=>a.id===actor.id&&sameRig(a.pose,actor.pose));
    const firstNext=next&&neighbor?track(next,neighbor)[0]:undefined;
    const destination=firstNext?.timeMs===0?firstNext.pose:neighbor?.pose;
    let from=actor.pose,start=0,mode:Transition='smooth',result:PoseDocument|undefined;
    for(const key of keys){
      if(local<key.timeMs){
        result=mixPose(from,key.pose,easing(mode,(local-start)/(key.timeMs-start)));
        break;
      }
      from=key.pose;start=key.timeMs;mode=key.ease;
    }
    if(!result&&destination&&start<end&&transition!=='cut'){
      result=mixPose(from,destination,easing(transition,(local-start)/(end-start)));
    }
    poses.set(actor.id,result??from);
  }
  const a=frame.scene.camera,b=next?.scene.camera;
  return {index,local,poses,camera:a&&b&&transition!=='cut'?mixCamera(a,b,easing(transition,local/end)):a};
}
