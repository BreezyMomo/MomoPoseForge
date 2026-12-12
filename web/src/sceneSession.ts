import {createStoryboard,MAX_STORY_FRAMES,readStoryboard,type Storyboard,type StoryFrame} from './storyboard';
import {readSceneDocument,SCENE_DRAFT_KEY,type SceneDocument} from './sceneDocument';
import {compressDraft,decodeDraft} from './draftCompression';
import {readDetails,type ShotDetails} from './timeline';
import type {RigDrafts} from './PoseEngine';

// Session-only IDs let structural undo find the same shot after a reordering.
type Snapshot={board:Storyboard;story:boolean;ids:symbol[]};
type Entry=Snapshot & {poseEdit:boolean;cameraEdit:boolean};
export type StoryAction='duplicate'|'delete'|'rename'|'move'|'select'|'undo'|'redo';
const DRAFT_FORMAT='momo-pose-forge-story-draft';

export function saveEditingDraft(storage:Pick<Storage,'setItem'>,session:SceneSession){
  const value=session.draft();
  try{storage.setItem(SCENE_DRAFT_KEY,value);}
  catch(error){
    const failure=error as {name?:string;code?:number}|null;
    if(failure?.name!=='QuotaExceededError'&&failure?.name!=='NS_ERROR_DOM_QUOTA_REACHED'&&
       failure?.code!==22&&failure?.code!==1014)throw error;
    // setItem replaces atomically. Never remove the previous draft to make room.
    storage.setItem(SCENE_DRAFT_KEY,compressDraft(value));
  }
}

export function readEditingDraft(value:string){
  const text=decodeDraft(value);
  const raw=JSON.parse(text);
  if(raw?.format!==DRAFT_FORMAT)return {scene:readSceneDocument(text),board:undefined};
  if(raw.version!==1&&raw.version!==2)throw new Error('Unsupported storyboard draft version');
  if(raw.version===2){
    if(!Array.isArray(raw.frames)||raw.frames.length>MAX_STORY_FRAMES||
       !Array.isArray(raw.images)||raw.images.length>MAX_STORY_FRAMES)throw new Error('Invalid storyboard image table');
    for(const frame of raw.frames){
      const ref=frame?.scene?.referenceImage;
      if(!ref)continue;
      const index=ref.dataUrl;
      if(!Number.isInteger(index)||typeof raw.images[index]!=='string')throw new Error('Invalid reference image');
      ref.dataUrl=raw.images[index];
    }
    delete raw.images;
  }
  const board=readStoryboard(raw.version===1?text:JSON.stringify(raw));
  return {scene:board.frames[board.active].scene,board};
}

const replaceCurrent=(board:Storyboard,patch:Partial<StoryFrame>):Storyboard=>{
  const frames=board.frames.slice();
  frames[board.active]={...frames[board.active],...patch};
  return {frames,active:board.active};
};

/** Only committed documents enter the timeline. All other frames share immutable snapshots. */
export class SceneSession {
  private project?:Snapshot;
  private past:Entry[]=[];
  private future:Entry[]=[];
  private drafts=new WeakMap<SceneDocument,RigDrafts>();
  get board(){return this.project?.board;}
  get story(){return !!this.project?.story;}
  get scene(){return this.board?.frames[this.board.active].scene;}
  get canUndo(){return this.past.length>0;}
  get canRedo(){return this.future.length>0;}

  open(scene:SceneDocument,firstTitle:string,board?:Storyboard){
    const initial=board?replaceCurrent(board,{scene}):createStoryboard(scene,firstTitle);
    this.project={board:initial,story:!!board,ids:initial.frames.map(()=>Symbol())};
    this.drafts=new WeakMap();
    this.past=[];this.future=[];
  }
  private checkpoint(poseEdit:boolean,cameraEdit=false){
    this.past.push({...this.project!,poseEdit,cameraEdit});
    if(this.past.length>50)this.past.shift();
    this.future=[];
  }
  record(scene:SceneDocument,history:boolean,drafts:RigDrafts){
    if(!this.project)return;
    const changed=JSON.stringify(this.scene)!==JSON.stringify(scene);
    if(history&&changed){
      // Auto-fit changes the framing bounds even for ordinary joint edits.
      const camera=(s:SceneDocument)=>JSON.stringify([s.views,{...s.camera,framing:undefined}]);
      this.checkpoint(true,camera(this.scene!)!==camera(scene));
    }
    if(changed){
      const frame=this.project.board.frames[this.project.board.active];
      const keys=frame.keys?.filter(key=>scene.actors.some(actor=>actor.id===key.actorId));
      this.project={...this.project,board:replaceCurrent(this.project.board,{scene,thumbnail:undefined,...(keys?{keys}:{})})};
    }
    this.drafts.set(this.scene!,drafts);
  }
  annotate(patch:ShotDetails){
    if(!this.project)return false;
    const board=this.project.board,frame=board.frames[board.active];
    const details=readDetails({...frame,...patch},frame.scene);
    const updated={...frame,...details};
    if(JSON.stringify(updated)===JSON.stringify(frame))return false;
    this.checkpoint(false);
    this.project={...this.project,story:true,board:replaceCurrent(board,details)};
    return true;
  }
  preview(url:string){
    if(this.project)this.project={...this.project,board:replaceCurrent(this.project.board,{thumbnail:url})};
  }
  draft(){
    if(!this.project)throw new Error('No project');
    if(!this.story)return JSON.stringify(this.scene);
    // Duplicate shots can reuse a large reference bitmap with independent position and opacity.
    const images:string[]=[];
    const frames=this.project.board.frames.map(frame=>{
      const image=frame.scene.referenceImage;
      if(!image)return frame;
      let index=images.indexOf(image.dataUrl);
      if(index<0)index=images.push(image.dataUrl)-1;
      return {...frame,scene:{...frame.scene,referenceImage:{...image,dataUrl:index}}};
    });
    const data=images.length?{version:2,images}:{version:1};
    return JSON.stringify({format:DRAFT_FORMAT,...data,frames,active:this.project.board.active});
  }
  /** A failed load must not advance history, select the target or discard the previous frame. */
  async change(action:StoryAction,index:number,title:string,restore:(scene:SceneDocument,drafts:RigDrafts)=>Promise<SceneDocument>){
    const before=this.project;
    if(!before)return false;
    const board=before.board,frames=board.frames.slice(),source=frames[board.active];
    const ids=before.ids.slice();
    let active=board.active,story=before.story,target:Snapshot|undefined;
    const back=action==='undo',stack=back?this.past:this.future;
    if(action==='undo'||action==='redo'){
      const entry=stack.at(-1);if(!entry)return false;
      const restoredFrames=entry.board.frames.map((frame,i)=>{
        const position=before.ids.indexOf(entry.ids[i]);
        if(position<0)return frame;
        const live=frames[position];
        // Camera, selection and reference edits are not history entries. Keep them
        // on their own shot when undoing a title, order or another shot's pose.
        if(!entry.poseEdit||i!==entry.board.active)return {...frame,scene:live.scene,thumbnail:live.thumbnail};
        const scene=structuredClone(frame.scene);
        scene.referenceImage=live.scene.referenceImage;
        if(!entry.cameraEdit){
          scene.camera=live.scene.camera;scene.views=live.scene.views;
        }
        for(const actor of scene.actors){
          const match=live.scene.actors.find(other=>other.id===actor.id&&other.pose.rig===actor.pose.rig);
          if(match){actor.pose.selection=match.pose.selection;actor.pose.symmetry=match.pose.symmetry;}
        }
        this.drafts.set(scene,this.drafts.get(frame.scene)??new Map());
        return {...frame,scene,thumbnail:undefined};
      });
      target={...entry,board:{frames:restoredFrames,active:entry.board.active}};
    }else{
      if((action==='duplicate'||action==='rename')&&(!title.trim()||title.length>80||/[\x00-\x1f]/.test(title)))return false;
      switch(action){
        case 'duplicate':
          if(frames.length>=MAX_STORY_FRAMES)return false;
          // Start a fresh script and track, keeping the current stage and pacing.
          frames.splice(++active,0,{title:title.trim(),scene:source.scene,thumbnail:source.thumbnail,
            ...(source.durationMs?{durationMs:source.durationMs}:{}),...(source.transition?{transition:source.transition}:{})});
          ids.splice(active,0,Symbol());story=true;break;
        case 'delete':
          if(frames.length===1)return false;
          frames.splice(active,1);ids.splice(active,1);active=Math.min(active,frames.length-1);break;
        case 'rename':
          if(title.trim()===source.title)return false;
          frames[active]={...source,title:title.trim()};story=true;break;
        case 'select':case 'move':
          if(!Number.isInteger(index)||!frames[index]||active===index)return false;
          if(action==='move'){
            frames.splice(active,1);frames.splice(index,0,source);
            ids.splice(index,0,ids.splice(active,1)[0]);
          }
          active=index;break;
      }
      target={story,ids,board:{frames,active}};
    }
    const next=target.board.frames[target.board.active].scene;
    if(next!==source.scene){
      const drafts=this.drafts.get(next)??new Map();
      const restored=await restore({...next,name:action==='select'||action==='delete'?source.scene.name:next.name},drafts);
      this.drafts.set(restored,drafts);
      target={...target,board:replaceCurrent(target.board,{scene:restored})};
    }
    if(action==='undo'||action==='redo'){
      const entry=stack.pop()!;
      const inverseBoard=entry.poseEdit?{...board,active:entry.board.active}:board;
      (back?this.future:this.past).push({...before,board:inverseBoard,poseEdit:entry.poseEdit,cameraEdit:entry.cameraEdit});
    }else if(action!=='select')this.checkpoint(false);
    this.project={board:target.board,story:target.story,ids:target.ids};
    return true;
  }
}
