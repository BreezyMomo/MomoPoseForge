import {rasterInfo} from './referenceImage';
import {MAX_STORY_FRAMES,type Storyboard,type StoryFrame} from './storyboard';

const edge=640,margin=40,gap=28;
const font='system-ui, "PingFang SC", "Microsoft YaHei", sans-serif';
const heading=`700 36px ${font}`,caption=`500 24px ${font}`;

// Decode only bounded, self-contained raster data. No project URL reaches the browser.
function preview({thumbnail,title,narration,dialogue}:StoryFrame){
  const match=typeof thumbnail==='string'&&thumbnail.length<=256_000&&
    /^data:image\/(png|webp|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(thumbnail);
  if(!match||match[2].length%4)throw new Error('Missing shot preview');
  const bytes=Uint8Array.from(atob(match[2]),c=>c.charCodeAt(0)),info=rasterInfo(bytes);
  if(!info||info.mime!=='image/'+match[1]||info.width<1||info.height<1||Math.max(info.width,info.height)>1024)
    throw new Error('Invalid shot preview');
  return {title,narration,dialogue,file:new Blob([bytes],{type:info.mime}),width:info.width,height:info.height};
}

export function wrapShotText(ctx:CanvasRenderingContext2D,text:string,width:number){
  const result:string[]=[];
  let current='';
  for(const part of text.trim().match(/[A-Za-z0-9]+|./gu)??[]){
    const units=ctx.measureText(part).width>width?[...part]:[part];
    for(const unit of units){
      if(current&&ctx.measureText(current+unit).width>width){
        result.push(current.trimEnd());current='';
      }
      if(current||unit.trim())current+=unit;
    }
  }
  return [...result,current];
}

/** Compose the saved camera frames without loading, posing or selecting any actors. */
export async function renderStorySheet(board:Storyboard):Promise<Blob>{
  if(!board.frames.length||board.frames.length>MAX_STORY_FRAMES||!Number.isInteger(board.active)||!board.frames[board.active])
    throw new Error('Invalid storyboard');
  const shots=board.frames.map(preview),name=board.frames[board.active].scene.name;
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx)throw new Error('Canvas unavailable');
  const cell=Math.round(edge*Math.min(1,Math.max(.6,...shots.map(s=>s.width/s.height))));
  ctx.font=caption;
  const cards=shots.map(shot=>{
    const factor=Math.min(cell/shot.width,edge/shot.height);
    const label=wrapShotText(ctx,shot.title,cell-62);
    const subtitles=[shot.narration?.trim(),shot.dialogue?.trim()?('“'+shot.dialogue.trim()+'”'):'']
      .flatMap(text=>text?text.split(/\r?\n/).flatMap(line=>wrapShotText(ctx,line,cell-62)):[]);
    return {...shot,w:shot.width*factor,h:shot.height*factor,label,subtitles};
  });

  // Prefer a compact page with few empty cells. Each row adapts to its tallest frame.
  ctx.font=heading;
  const layouts=Array.from({length:Math.min(4,cards.length)},(_,index)=>{
    const cols=index+1,width=margin*2+cell*cols+gap*(cols-1),title=wrapShotText(ctx,name,width-2*margin-22);
    const top=margin+title.length*48+gap,rows=[];
    let height=top;
    for(let i=0;i<cards.length;i+=cols){
      const group=cards.slice(i,i+cols),h=Math.ceil(Math.max(...group.map(s=>s.h)));
      rows.push({group,h,y:height});
      height+=h+14+32*Math.max(...group.map(s=>s.label.length+s.subtitles.length))+gap;
    }
    height+=margin-gap;
    const score=Math.abs(Math.log(width/height))+1.4*(rows.length*cols-cards.length)/cards.length;
    return {width,height,title,rows,score};
  });
  const {width,height,title,rows}=layouts.sort((a,b)=>a.score-b.score)[0];
  const scale=Math.min(1,3840/Math.max(width,height),Math.sqrt(8_000_000/(width*height)));
  canvas.width=Math.ceil(width*scale);canvas.height=Math.ceil(height*scale);
  try{
    ctx.fillStyle='#fcfcfa';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.scale(scale,scale);ctx.textBaseline='middle';ctx.imageSmoothingQuality='high';
    ctx.fillStyle='#38665d';ctx.fillRect(margin,margin+4,6,48*title.length-8);
    ctx.font=heading;ctx.fillStyle='#1d2928';
    title.forEach((line,i)=>ctx.fillText(line,margin+22,margin+24+i*48));
    let index=0;
    for(const {group,h,y} of rows){
      const left=(width-group.length*(cell+gap)+gap)/2;
      for(const [col,shot] of group.entries()){
        const x=left+col*(cell+gap);
        ctx.fillStyle='#edf0ee';ctx.fillRect(x,y,cell,h);
        const image=await createImageBitmap(shot.file);
        try{
          if(image.width!==shot.width||image.height!==shot.height)throw new Error('Invalid preview dimensions');
          ctx.drawImage(image,x+(cell-shot.w)/2,y+(h-shot.h)/2,shot.w,shot.h);
        }finally{image.close();}
        const baseline=y+h+30;
        ctx.font='700 23px ui-monospace, Consolas, monospace';ctx.fillStyle='#38665d';
        ctx.fillText(String(++index).padStart(2,'0'),x,baseline);
        ctx.fillStyle='#bdc9c5';ctx.fillRect(x+44,baseline-11,2,22);
        ctx.font=caption;ctx.fillStyle='#263331';
        shot.label.forEach((line,i)=>ctx.fillText(line,x+62,baseline+i*32));
        ctx.font='400 22px '+font;ctx.fillStyle='#4e625e';
        shot.subtitles.forEach((line,i)=>ctx.fillText(line,x+62,baseline+(i+shot.label.length)*32));
      }
    }
    return await new Promise<Blob>((resolve,reject)=>canvas.toBlob(
      blob=>blob?resolve(blob):reject(new Error('PNG encoding failed')),'image/png'));
  }finally{canvas.width=canvas.height=0;}
}
