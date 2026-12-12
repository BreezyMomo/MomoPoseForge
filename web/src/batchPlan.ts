import {defaultCameraSettings,validOutputSize} from './cameraState';
import {MAX_STORY_FRAMES,type Storyboard} from './storyboard';
import {shotStarts,totalDuration} from './timeline';
import {requireRig} from './rigs';

export const BATCH_MODES=['shots','sequence','atlas','ai'] as const;
export const FRAME_RATES=[1,2,4,6,8,12,15,24,30] as const;
export const EDGE_LIMITS=[0,256,512,768,1024] as const;
export const BATCH_LIMITS={frames:240,pixels:120_000_000,bytes:96*1024*1024,page:2048,gap:2};
export type BatchMode=typeof BATCH_MODES[number];
export type BatchOptions={
  mode:BatchMode;
  first:number;
  last:number;
  // Zero selects one image per shot or full native dimensions, respectively.
  fps:0|typeof FRAME_RATES[number];
  edge:typeof EDGE_LIMITS[number];
  image:'surface'|'lineart'|'both';
  transparent:boolean;
};
export type BatchIssue='invalid'|'empty'|'tooMany'|'tooLarge'|'tooHeavy'|'encodeFailed'|'captionTooLong';
export class BatchError extends Error{
  constructor(readonly issue:BatchIssue){super(issue);}
}
export function batchDefaults(mode:BatchMode,count:number):BatchOptions{
  return {
    mode,first:0,last:count-1,fps:mode==='sequence'?12:0,
    edge:mode==='atlas'?256:mode==='shots'?0:768,
    image:mode==='shots'?'both':'surface',transparent:mode==='atlas'||mode==='sequence',
  };
}

type Size={width:number;height:number};
export type Sample=Size & {shot:number;timeMs:number;durationMs:number};
export type AtlasPage=Size & {first:number;count:number;cols:number;cell:Size};

/** Equal-sized slots keep frame centres fixed. Mixed aspect ratios use transparent margins. */
function atlasPages(samples:Sample[]):AtlasPage[]{
  const {page,gap}=BATCH_LIMITS;
  const cell={width:Math.max(...samples.map(s=>s.width)),height:Math.max(...samples.map(s=>s.height))};
  const maxCols=Math.floor((page+gap)/(cell.width+gap)),maxRows=Math.floor((page+gap)/(cell.height+gap));
  const pages:AtlasPage[]=[];
  for(let first=0;first<samples.length;first+=maxCols*maxRows){
    const count=Math.min(samples.length-first,maxCols*maxRows);
    const square=Math.ceil(Math.sqrt(count*cell.height/cell.width));
    const cols=Math.min(count,maxCols,Math.max(Math.ceil(count/maxRows),square)),rows=Math.ceil(count/cols);
    pages.push({first,count,cell,cols,width:cols*(cell.width+gap)-gap,height:rows*(cell.height+gap)-gap});
  }
  return pages;
}
export function spriteRect(page:AtlasPage,index:number,sample:Sample){
  const {cell,cols,first}=page,{gap}=BATCH_LIMITS;
  return {
    x:((index-first)%cols)*(cell.width+gap)+Math.floor((cell.width-sample.width)/2),
    y:Math.floor((index-first)/cols)*(cell.height+gap)+Math.floor((cell.height-sample.height)/2),
    w:sample.width,h:sample.height,
  };
}

/** Rendering uses the same half-open timeline intervals as playback. */
export function planBatch(board:Storyboard,options:BatchOptions){
  const {first,last,edge,fps,image,mode}=options,{frames}=board;
  if(!frames.length||frames.length>MAX_STORY_FRAMES||!Number.isInteger(first)||!Number.isInteger(last)||
     first<0||last<first||last>=frames.length||!Number.isInteger(board.active)||!frames[board.active]||
     !BATCH_MODES.includes(mode)||!EDGE_LIMITS.includes(edge)||fps!==0&&!FRAME_RATES.includes(fps)||
     mode==='shots'&&fps!==0||mode==='sequence'&&fps===0||!['surface','lineart','both'].includes(image)||
     mode!=='shots'&&image==='both'||typeof options.transparent!=='boolean'||mode==='atlas'&&!options.transparent)
    throw new BatchError('invalid');
  const starts=shotStarts(board),end=starts[last+1]??totalDuration(board),start=starts[first];
  if(!Number.isSafeInteger(end)||starts.some((t,i)=>!Number.isSafeInteger(t)||t<0||i>0&&t<=starts[i-1])||end<=starts[last])
    throw new BatchError('invalid');
  const count=fps?Math.ceil((end-start)*fps/1000):last-first+1;
  if(count>BATCH_LIMITS.frames)throw new BatchError('tooMany');
  const sizes=frames.map(({scene})=>{
    const {width,height}=scene.camera?.output??defaultCameraSettings().output;
    if(!validOutputSize(width,height))throw new BatchError('invalid');
    const factor=edge?Math.min(1,edge/Math.max(width,height)):1;
    return {width:Math.round(width*factor),height:Math.round(height*factor)};
  });
  const at=(i:number)=>i===count?end:fps?start+Math.floor(i*1000/fps):starts[first+i];
  let shot=first,pixels=0,images=0;
  const samples:Sample[]=[];
  for(let i=0;i<count;i++){
    const timeMs=at(i);
    while(shot<last&&timeMs>=starts[shot+1])shot++;
    const {scene}=frames[shot],visible=scene.actors.filter(a=>a.visible),size=sizes[shot];
    if(!visible.length&&!scene.props?.some(p=>p.visible))throw new BatchError('empty');
    const human=visible.some(a=>requireRig(a.pose.rig).capabilities.openPose);
    const channels=mode==='ai'?3+Number(human):image==='both'?2:1;
    pixels+=size.width*size.height*channels;images+=channels;
    samples.push({...size,shot,timeMs,durationMs:at(i+1)-timeMs});
  }
  const pages=mode==='atlas'?atlasPages(samples):[];
  if(pages.length){
    images=pages.length;
    pixels=Math.max(pixels,pages.reduce((sum,p)=>sum+p.width*p.height,0));
  }
  if(pixels>BATCH_LIMITS.pixels)throw new BatchError('tooLarge');
  return {start,end,starts,samples,pages,images,pixels};
}
