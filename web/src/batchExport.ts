import type JSZip from 'jszip';
import type {PoseEngine} from './PoseEngine';
import {BATCH_LIMITS,BatchError,planBatch,spriteRect,type BatchOptions,type AtlasPage} from './batchPlan';
import {controlnetRecipe} from './controlnetWorkflow';
import {BODY_NAMES,HAND_NAMES} from './poseOutput';
import {NORMAL_CONVENTION,type DepthRange,type RenderKind} from './renderPasses';
import {requireRig} from './rigs';
import type {Storyboard} from './storyboard';
import {duration} from './timeline';

export type RenderBatchFrame=(timeMs:number)=>Promise<PoseEngine>;
export type BatchProgress={phase:'render'|'pack';done:number;total:number};
type Progress=(value:BatchProgress)=>void;
const number=(i:number)=>String(i+1).padStart(4,'0');
const cameraSlot={id:'current',name:'Current',azimuth:0,elevation:0};
const abortError=()=>new DOMException('Cancelled','AbortError');
function check(signal:AbortSignal){if(signal.aborted)throw abortError();}
function free(canvas:HTMLCanvasElement){canvas.width=canvas.height=0;}

// PNG files are already compressed. Stream their ZIP records without building a second
// contiguous byte array, and stop JSZip immediately if the user cancels while packing.
function pack(zip:JSZip,signal:AbortSignal,report:Progress){
  check(signal);
  return new Promise<Blob>((resolve,reject)=>{
    const stream=zip.generateInternalStream({type:'uint8array',compression:'STORE',streamFiles:true});
    const chunks:BlobPart[]=[];
    let bytes=0,last=-1,stopped=false;
    const fail=(error:unknown)=>{
      stopped=true;stream.pause();chunks.length=0;signal.removeEventListener('abort',abort);reject(error);
    };
    const abort=()=>fail(abortError());
    signal.addEventListener('abort',abort,{once:true});
    stream.on('data',(chunk,meta)=>{
      if(stopped)return;
      bytes+=chunk.byteLength;
      if(bytes>BATCH_LIMITS.bytes)return fail(new BatchError('tooHeavy'));
      chunks.push(chunk as Uint8Array<ArrayBuffer>);
      const done=Math.floor(meta.percent);
      if(last!==done){last=done;report({phase:'pack',done,total:100});}
    }).on('error',fail).on('end',()=>{
      signal.removeEventListener('abort',abort);
      if(!stopped)resolve(new Blob(chunks,{type:'application/zip'}));
    }).resume();
  });
}

class Archive{
  private bytes=0;
  constructor(readonly zip:JSZip,readonly signal:AbortSignal){}
  private add(path:string,bytes:ArrayBuffer){
    check(this.signal);
    this.bytes+=bytes.byteLength;
    if(this.bytes>BATCH_LIMITS.bytes)throw new BatchError('tooHeavy');
    this.zip.file(path,bytes,{createFolders:false});
    return path;
  }
  json(path:string,data:unknown){return this.add(path,new TextEncoder().encode(JSON.stringify(data,null,2)).buffer);}
  async png(path:string,canvas:HTMLCanvasElement){
    try{
      check(this.signal);
      const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/png'));
      check(this.signal);
      if(!blob||blob.type!=='image/png'||!blob.size)throw new BatchError('encodeFailed');
      if(blob.size+this.bytes>BATCH_LIMITS.bytes)throw new BatchError('tooHeavy');
      return this.add(path,await blob.arrayBuffer());
    }finally{free(canvas);}
  }
}

function newPage(layout:AtlasPage,index:number){
  const canvas=document.createElement('canvas');
  canvas.width=layout.width;canvas.height=layout.height;
  const ctx=canvas.getContext('2d');
  if(!ctx){free(canvas);throw new BatchError('encodeFailed');}
  const name='page-'+number(index),image=name+'.png';
  const meta={app:'MomoPoseForge',image,format:'RGBA8888',size:{w:layout.width,h:layout.height},scale:'1'};
  return {canvas,ctx,layout,meta,path:'atlas/'+image,json:'atlas/'+name+'.json',frames:{} as Record<string,unknown>};
}

export async function createBatchArchive(board:Storyboard,options:BatchOptions,render:RenderBatchFrame,signal:AbortSignal,report:Progress){
  check(signal);
  const plan=planBatch(board,options),{samples,pages,starts}=plan,{mode,image,first,last}=options;
  const {default:Zip}=await import('jszip'),out=new Archive(new Zip(),signal);
  const shots=board.frames.slice(first,last+1).map((frame,i)=>({
    shot:first+i+1,title:frame.title,startMs:starts[first+i],durationMs:duration(frame),
    transition:frame.transition??'cut',dialogue:frame.dialogue,narration:frame.narration,notes:frame.notes,
    output:frame.scene.camera?.output,
  }));
  const rigs=new Map<string,unknown>(),frames=[],atlas=[],controls=[];
  let page:ReturnType<typeof newPage>|undefined;
  try{
    for(const [index,sample] of samples.entries()){
      check(signal);
      report({phase:'render',done:index,total:samples.length});
      check(signal);
      const {width,height,timeMs,shot,durationMs}=sample,id=number(index);
      const engine=await render(timeMs);
      check(signal);
      const actors=engine.actorList().filter(a=>a.visible).map(actor=>{
        const rig=requireRig(actor.rig);
        if(!rigs.has(rig.id))rigs.set(rig.id,{id:rig.id,version:rig.version,source:rig.sourceUrl,license:rig.license,attribution:rig.attribution});
        const appearance=board.frames[shot].scene.actors.find(a=>a.id===actor.id&&a.pose.rig===actor.rig)?.pose.appearance;
        return {...actor,appearance:appearance&&{name:appearance.name,id:appearance.id,source:rig.appearances?.some(a=>a.id===appearance.id)?'bundled':'user'}};
      });
      const props=engine.props.filter(p=>p.visible);
      if(!actors.length&&!props.length)throw new BatchError('empty');
      const camera=engine.exportCamera(width/height),files:Record<string,string>={};
      let depthRange:DepthRange|undefined,sprite:ReturnType<typeof spriteRect>|undefined;
      const png=async(channel:string,kind:RenderKind,transparent=false,params?:Parameters<PoseEngine['renderImage']>[6])=>{
        check(signal);
        const canvas=engine.renderImage(cameraSlot,width,height,kind,transparent,camera,params);
        files[channel]=await out.png(channel+'/'+id+'.png',canvas);
      };
      if(mode==='atlas'){
        page??=newPage(pages[atlas.length],atlas.length);
        sprite=spriteRect(page.layout,index,sample);
        const canvas=engine.renderImage(cameraSlot,width,height,image==='lineart'?'lineart':'surface',true,camera);
        try{page.ctx.drawImage(canvas,sprite.x,sprite.y);}finally{free(canvas);}
        page.frames[id+'.png']={frame:sprite,rotated:false,trimmed:false,spriteSourceSize:{x:0,y:0,w:width,h:height},
          sourceSize:{w:width,h:height},pivot:{x:.5,y:.5},duration:durationMs};
        files.atlas=page.path;files.rectangles=page.json;
        if(index+1===page.layout.first+page.layout.count){
          await out.png(page.path,page.canvas);
          out.json(page.json,{frames:page.frames,meta:page.meta});
          atlas.push({image:page.path,json:page.json,...page.layout});
          page=undefined;
        }
      }else if(mode==='ai'){
        depthRange=engine.depthRange([camera]);
        for(const kind of ['depth','normal','mask'] as const)await png(kind,kind,false,{depthRange});
        files.joints=out.json('joints/'+id+'.json',engine.sceneJoints(camera,width,height));
        const human=engine.hasHumanActors();
        if(human){
          const pose=engine.openPose(camera,width,height,true);
          await png('openpose','skeleton',false,{pose,humanOnly:true});
          files.keypoints=out.json('keypoints/'+id+'.json',pose);
        }
        // Reference the exported files directly. The single-view Python runner has a
        // different archive schema and does not accept mixed dimensions or rig sets.
        const recipe=controlnetRecipe([id],{skeleton:human,depth:true,normal:true},undefined,{width,height});
        controls.push({id,width,height,mask:files.mask,preprocessing:recipe.preprocessing,
          inputs:recipe.controls.map(c=>({kind:c.kind,weight:c.scale,path:files[c.kind==='pose'?'openpose':c.kind]}))});
      }else{
        if(image!=='lineart')await png('surface','surface',options.transparent);
        if(image!=='surface')await png('lineart','lineart',options.transparent);
      }
      frames.push({id,shot:shot+1,timeMs,durationMs,width,height,files,sprite,actors,props,depthRange,
        camera:{type:camera.type,near:camera.near,far:camera.far,worldMatrix:camera.matrixWorld.toArray(),projectionMatrix:camera.projectionMatrix.toArray()}});
      await new Promise(resolve=>setTimeout(resolve,0));
    }
    check(signal);
    report({phase:'render',done:samples.length,total:samples.length});
    if(mode==='ai')out.json('controls.json',{
      format:'momo-pose-forge-controls',version:1,frames:controls,
      normal:NORMAL_CONVENTION,mask:{foreground:255,background:0},
      depth:{units:'metres',range:'per frame in manifest.json',encoding:'255 * clamp((far - axialDepth) / (far - near), 0, 1)',background:0},
      openPose:{appliesTo:'visible actors with an OpenPose mapping',body:BODY_NAMES,hand:HAND_NAMES,occludedHands:'filtered',confidence:'synthetic validity'},
    });
    out.json('manifest.json',{
      format:'momo-pose-forge-batch',version:1,name:board.frames[board.active].scene.name,mode,
      startMs:plan.start,endMs:plan.end,fps:options.fps||null,frameCount:frames.length,edgeLimit:options.edge||null,
      transparent:mode!=='ai'&&options.transparent,image:mode==='ai'?undefined:image,controls:mode==='ai'?'controls.json':undefined,
      coordinates:{time:'absolute timeline milliseconds, exclusive end',world:'metres, right handed, +Y up',image:'pixels from top left, +Y down',matrices:'column-major'},
      rigs:[...rigs.values()],shots,frames,atlas:atlas.length?atlas:undefined,
    });
    return await pack(out.zip,signal,report);
  }finally{if(page)free(page.canvas);}
}
