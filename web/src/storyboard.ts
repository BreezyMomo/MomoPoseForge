import {validWardrobe} from './wardrobe';
import {readDetails,type ShotDetails} from './timeline';
import {validateCameraSettings} from './cameraState';
import {validAppearance} from './characterAppearance';
import {rasterInfo,validateReferenceImage} from './referenceImage';
import {requireRig} from './rigs';
import {readSceneDocument,type SceneDocument} from './sceneDocument';
import {validSceneProps} from './sceneProps';

export const MAX_STORY_FRAMES=12;
export type StoryFrame=ShotDetails & {title:string;scene:SceneDocument;thumbnail?:string};
export type Storyboard={frames:StoryFrame[];active:number};

function frameTitle(value:unknown):string{
  if(typeof value!=='string'||!value.trim()||value.length>80||/[\x00-\x1f]/.test(value))throw new Error('镜头名称须为 1–80 个字符');
  return value.trim();
}

export function createStoryboard(scene:SceneDocument,title=scene.name):Storyboard{
  return {frames:[{title:frameTitle(title),scene:structuredClone(scene)}],active:0};
}

// Previews are disposable. Never display an arbitrary URL embedded in a project.
function validThumbnail(value:unknown):value is string{
  if(typeof value!=='string'||value.length>256_000)return false;
  const match=/^data:image\/(png|webp|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if(!match||match[2].length%4)return false;
  const info=rasterInfo(Uint8Array.from(atob(match[2].slice(0,65536)),c=>c.charCodeAt(0)));
  return !!info&&info.mime==='image/'+match[1]&&info.width>0&&info.height>0&&Math.max(info.width,info.height)<=1024;
}

/** Validate every scene up front. Rig-specific bind pose checks still run on activation. */
export function readStoryboard(text:string):Storyboard{
  if(text.length>32*1024*1024)throw new Error('故事板超过 32 MB');
  const raw=JSON.parse(text) as Storyboard;
  if(!Array.isArray(raw?.frames)||!raw.frames.length||raw.frames.length>MAX_STORY_FRAMES||
     !Number.isInteger(raw.active)||raw.active<0||raw.active>=raw.frames.length)throw new Error('故事板镜头数量或当前镜头无效');
  const frames=raw.frames.map((frame,index)=>{
    const title=frameTitle(frame?.title);
    if(frame.scene?.format!=='momo-pose-forge-scene')throw new Error(`镜头 ${index+1} 缺少场景`);
    const scene=readSceneDocument(JSON.stringify(frame.scene));
    if(scene.camera!==undefined&&!validateCameraSettings(scene.camera)||
       scene.referenceImage!==undefined&&!validateReferenceImage(scene.referenceImage)||
       scene.props!==undefined&&!validSceneProps(scene.props))throw new Error(`镜头 ${index+1} 的场景设置无效`);
    for(const {pose} of scene.actors){
      if(pose.wardrobe!==undefined&&!validWardrobe(pose.wardrobe,requireRig(pose.rig),pose.appearance))throw new Error(`镜头 ${index+1} 的角色造型无效`);
      if(pose.appearance!==undefined&&!validAppearance(pose.appearance,requireRig(pose.rig)))throw new Error(`镜头 ${index+1} 的外观与骨架不兼容`);
    }
    return {title,scene,...readDetails(frame,scene),...(validThumbnail(frame.thumbnail)?{thumbnail:frame.thumbnail}:{})};
  });
  return {frames,active:raw.active};
}
