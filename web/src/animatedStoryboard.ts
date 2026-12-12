import {AnimatedPng} from './apng';
import {wrapShotText} from './storySheet';
import {BATCH_LIMITS,BatchError,planBatch,type BatchOptions,type Sample} from './batchPlan';
import type {BatchProgress,RenderBatchFrame} from './batchExport';
import type {Storyboard,StoryFrame} from './storyboard';

export function planAnimation(board:Storyboard,options:BatchOptions){
  if(options.image==='both')throw new BatchError('invalid');
  const plan=planBatch(board,{...options,mode:options.fps?'sequence':'shots'});
  const width=Math.max(...plan.samples.map(s=>s.width)),height=Math.max(...plan.samples.map(s=>s.height));
  if(width*height*plan.samples.length>BATCH_LIMITS.pixels)throw new BatchError('tooLarge');
  // A held panel needs only one drawing. Preserve its full sampled time.
  const draws:Sample[]=[];
  for(const sample of plan.samples){
    const frame=board.frames[sample.shot],last=draws.at(-1);
    const moving=frame.keys?.length||sample.shot+1<board.frames.length&&frame.transition&&frame.transition!=='cut';
    if(!moving&&last?.shot===sample.shot)last.durationMs+=sample.durationMs;
    else draws.push({...sample});
  }
  return {...plan,draws,width,height};
}

function subtitle(ctx:CanvasRenderingContext2D,frame:StoryFrame,width:number,height:number){
  const text=[frame.narration?.trim(),frame.dialogue?.trim()];
  if(!text.some(Boolean))return;
  const maxWidth=width*.88;
  let size=Math.max(10,Math.round(Math.min(width/24,height/23)));
  for(;size>=Math.max(8,Math.min(width,height)/48);size--){
    ctx.font='600 '+size+'px system-ui, "Microsoft YaHei", sans-serif';
    const lines:{line:string;color:string}[]=[];
    text.forEach((part,i)=>{
      if(!part)return;
      const color=i?'#ffffff':'#ffe2aa';
      for(const paragraph of part.split(/\r?\n/)){
        for(const line of wrapShotText(ctx,paragraph,maxWidth))lines.push({line,color});
      }
    });
    const step=Math.ceil(size*1.4);
    if(step*lines.length>height*.45)continue;
    ctx.textAlign='center';ctx.textBaseline='middle';
    const y=height*.95-step*lines.length;
    for(const [i,{line,color}] of lines.entries()){
      const w=ctx.measureText(line).width+size;
      ctx.fillStyle='rgba(9,14,23,.85)';
      ctx.fillRect((width-w)/2,y+i*step,w,step);
      ctx.fillStyle=color;
      ctx.fillText(line,width/2,y+(i+.5)*step);
    }
    return;
  }
  throw new BatchError('captionTooLong');
}

/** Render straight from the same camera samples as the PNG sequence. No frame is written back to the editor. */
export async function exportAnimation(board:Storyboard,options:BatchOptions,captions:boolean,render:RenderBatchFrame,
  signal:AbortSignal,report:(progress:BatchProgress)=>void){
  const {draws,width,height}=planAnimation(board,options);
  const animation=new AnimatedPng(width,height,BATCH_LIMITS.bytes);
  const surface=document.createElement('canvas');
  surface.width=width;surface.height=height;
  try{
    const ctx=surface.getContext('2d');
    if(!ctx)throw new BatchError('encodeFailed');
    for(const [i,sample] of draws.entries()){
      signal.throwIfAborted();
      report({phase:'render',done:i,total:draws.length});
      signal.throwIfAborted();
      const engine=await render(sample.timeMs);
      signal.throwIfAborted();
      const source=engine.renderCurrent(sample.width,sample.height,options.image==='lineart'?'lineart':'surface',options.transparent);
      try{
        if(options.transparent)ctx.clearRect(0,0,width,height);
        else{ctx.fillStyle='#121417';ctx.fillRect(0,0,width,height);}
        ctx.drawImage(source,Math.floor((width-sample.width)/2),Math.floor((height-sample.height)/2));
      }finally{source.width=source.height=0;}
      if(captions)subtitle(ctx,board.frames[sample.shot],width,height);
      const png=await new Promise<Blob|null>(resolve=>surface.toBlob(resolve,'image/png'));
      signal.throwIfAborted();
      if(!png||png.type!=='image/png')throw new BatchError('encodeFailed');
      const bytes=await png.arrayBuffer();
      signal.throwIfAborted();
      try{animation.add(bytes,sample.durationMs);}
      catch(e){throw new BatchError(e instanceof RangeError?'tooHeavy':'encodeFailed');}
    }
    report({phase:'render',done:draws.length,total:draws.length});
    signal.throwIfAborted();
    return animation.finish();
  }finally{surface.width=surface.height=0;}
}
