import {crc32} from './crc32';

// Full-canvas RGBA8 animation. Keep the PNG compressor's output intact.
// Chunk layout and sequencing: https://www.w3.org/TR/png-3/#apng-specific-chunks
const signature=Uint8Array.of(137,80,78,71,13,10,26,10);
const maxDelay=65535;
const maxUint31=0x7fffffff;

function chunk(name:string,length:number,write?:(data:DataView<ArrayBuffer>)=>void){
  const bytes=new Uint8Array(length+12),view=new DataView(bytes.buffer);
  view.setUint32(0,length);
  for(let i=0;i<4;i++)bytes[i+4]=name.charCodeAt(i);
  write?.(new DataView(bytes.buffer,8,length));
  view.setUint32(length+8,crc32(bytes,4,length+8));
  return bytes;
}

/** Accept only the static, non-interlaced PNGs from our 2D canvas. */
function readFrame(buffer:ArrayBuffer,width:number,height:number){
  const bytes=new Uint8Array(buffer),view=new DataView(buffer);
  if(!signature.every((v,i)=>bytes[i]===v))throw Error('Invalid PNG signature');
  const parts:Uint8Array<ArrayBuffer>[]=[];
  let length=0,ended=false;
  for(let offset=8;offset+12<=bytes.length;){
    const size=view.getUint32(offset),start=offset+8,end=start+size;
    if(size>maxUint31||end+4>bytes.length||view.getUint32(end)!==crc32(bytes,offset+4,end))throw Error('Damaged PNG chunk');
    const name=String.fromCharCode(bytes[offset+4],bytes[offset+5],bytes[offset+6],bytes[offset+7]);
    if(offset===8){
      if(name!=='IHDR'||size!==13||view.getUint32(start)!==width||view.getUint32(start+4)!==height||
         bytes[start+8]!==8||bytes[start+9]!==6||bytes[start+10]||bytes[start+11]||bytes[start+12])
        throw Error('Expected matching RGBA8 PNG frames');
    }else if(name==='IDAT'){
      if(ended)throw Error('Nonconsecutive PNG data');
      if(size)parts.push(bytes.subarray(start,end));
      length+=size;
    }else if(name==='IEND'){
      if(!size&&length&&end+4===bytes.length)return {parts,length};
      break;
    }else{
      if(name==='acTL'||name==='fcTL'||name==='fdAT'||!(bytes[offset+4]&32))throw Error('Unexpected PNG chunk');
      if(length)ended=true;
    }
    offset=end+4;
  }
  throw Error('Incomplete PNG frame');
}

function sameData(frame:ReturnType<typeof readFrame>,previous:Uint8Array){
  if(frame.length!==previous.length)return false;
  let offset=0;
  for(const part of frame.parts)for(let i=0;i<part.length;i++)if(part[i]!==previous[offset++])return false;
  return true;
}

export class AnimatedPng {
  private parts:BlobPart[]=[];
  private frames=0;
  private size=8+25+20+12; // Signature, IHDR, acTL and IEND.
  private previous?:Uint8Array;
  private delay=0;
  private result?:Blob;

  constructor(private width:number,private height:number,private byteLimit:number){
    if(![width,height].every(n=>Number.isInteger(n)&&n>0&&n<=maxUint31))throw Error('Invalid PNG dimensions');
    if(!Number.isSafeInteger(byteLimit)||byteLimit<1)throw new RangeError('Invalid APNG byte limit');
  }

  private control(index:number,duration:number){
    return chunk('fcTL',26,d=>{
      d.setUint32(0,index===0?0:index*2-1);
      d.setUint32(4,this.width);
      d.setUint32(8,this.height);
      d.setUint16(20,duration);
      d.setUint16(22,1000);
      // Zero offsets, DISPOSE_NONE and BLEND_SOURCE replace even transparent pixels.
    });
  }

  add(bytes:ArrayBuffer,durationMs:number):void{
    if(this.result)throw Error('APNG already finished');
    if(!Number.isSafeInteger(durationMs)||durationMs<1)throw Error('Expected positive whole milliseconds');
    const frame=readFrame(bytes,this.width,this.height);
    const extra=this.previous&&this.delay<maxDelay&&sameData(frame,this.previous)?Math.min(durationMs,maxDelay-this.delay):0;
    const count=Math.ceil((durationMs-extra)/maxDelay);
    // Each fcTL is 38 bytes. One compressed chunk costs 16 bytes plus data,
    // except the initial IDAT which has no sequence number. Check before mutating.
    const size=this.size+count*(38+16+frame.length)-(this.frames===0?4:0);
    if(size>this.byteLimit||frame.length>maxUint31-4||this.frames+count>0x40000000)throw new RangeError('APNG exceeds size limit');
    if(extra){
      this.delay+=extra;
      this.parts[this.parts.length-2]=this.control(this.frames-1,this.delay);
      durationMs-=extra;
    }
    while(durationMs>0){
      const index=this.frames,prefix=index?4:0;
      const data=chunk(index?'fdAT':'IDAT',frame.length+prefix,d=>{
        if(index)d.setUint32(0,index*2);
        const payload=new Uint8Array(d.buffer,d.byteOffset+prefix,frame.length);
        let cursor=0;
        for(const part of frame.parts){payload.set(part,cursor);cursor+=part.length;}
        this.previous=payload;
      });
      this.delay=Math.min(durationMs,maxDelay);
      this.parts.push(this.control(index,this.delay),new Blob([data]));
      this.frames++;
      durationMs-=this.delay;
    }
    this.size=size;
  }

  finish():Blob{
    if(this.result)return this.result;
    if(!this.frames)throw Error('APNG needs at least one frame');
    const header=chunk('IHDR',13,d=>{
      d.setUint32(0,this.width);d.setUint32(4,this.height);
      d.setUint8(8,8);d.setUint8(9,6);
    });
    const loop=chunk('acTL',8,d=>d.setUint32(0,this.frames)); // num_plays = 0
    this.result=new Blob([signature,header,loop,...this.parts,chunk('IEND',0)],{type:'image/png'});
    this.parts=[];
    this.previous=undefined;
    return this.result;
  }
}
