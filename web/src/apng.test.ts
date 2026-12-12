import {createRequire} from 'node:module';
import {crc32} from 'node:zlib';
import {describe,expect,it} from 'vitest';
import {AnimatedPng} from './apng';

const png=createRequire(import.meta.url)('pngjs').PNG.sync as {
  write(input:{width:number;height:number;data:Buffer}):Buffer;
  read(input:Buffer):{width:number;height:number;data:Buffer};
};
const red=Buffer.from([255,0,0,255,0,20,0,128]);
const blue=Buffer.from([0,0,0,0,0,0,255,255]);
const encode=(data:Buffer)=>png.write({width:2,height:1,data});
const buffer=(bytes:Buffer)=>Uint8Array.from(bytes).buffer;
const frame=(data:Buffer)=>buffer(encode(data));
const animation=(limit=1024)=>new AnimatedPng(2,1,limit);

function chunk(name:string,data:Buffer){
  const out=Buffer.alloc(data.length+12);
  out.writeUInt32BE(data.length);
  out.write(name,4);
  data.copy(out,8);
  out.writeUInt32BE(crc32(out.subarray(4,-4)),out.length-4);
  return out;
}
function chunks(bytes:Buffer){
  const result:{name:string;data:Buffer}[]=[];
  let i=8;
  while(i<bytes.length){
    const size=bytes.readUInt32BE(i);
    expect(i+12+size).toBeLessThanOrEqual(bytes.length);
    expect(bytes.readUInt32BE(i+8+size)).toBe(crc32(bytes.subarray(i+4,i+8+size)));
    result.push({name:bytes.toString('ascii',i+4,i+8),data:bytes.subarray(i+8,i+8+size)});
    i+=size+12;
  }
  return result;
}
const read=async(blob:Blob)=>Buffer.from(await blob.arrayBuffer());

describe('Animated PNG',()=>{
  it('first frame is a static fallback, subsequent full frames replace all RGBA channels and loop forever',async()=>{
    const movie=animation(),input=frame(red);
    movie.add(input,83);new Uint8Array(input).fill(0);
    movie.add(frame(blue),84);movie.add(frame(red),83);
    const blob=movie.finish(),bytes=await read(blob);
    expect(blob.type).toBe('image/png');
    expect(png.read(bytes).data).toEqual(red);
    const parts=chunks(bytes);
    expect(parts.map(p=>p.name)).toEqual(['IHDR','acTL','fcTL','IDAT','fcTL','fdAT','fcTL','fdAT','IEND']);
    expect(parts[1].data.readUInt32BE(0)).toBe(3);
    expect(parts[1].data.readUInt32BE(4)).toBe(0);
    expect(parts.filter(p=>p.name.startsWith('f')).map(p=>p.data.readUInt32BE(0))).toEqual([0,1,2,3,4]);
    for(const [index,ms] of [83,84,83].entries()){
      const d=parts[2+index*2].data,pixels=parts[3+index*2].data;
      expect(d.length).toBe(26);
      expect([4,8,12,16].map(offset=>d.readUInt32BE(offset))).toEqual([2,1,0,0]);
      expect(d.readUInt16BE(20)).toBe(ms);expect(d.readUInt16BE(22)).toBe(1000);
      expect([d[24],d[25]]).toEqual([0,0]);
      // Decode each frame separately using pngjs, independently of our chunk writer.
      const still=Buffer.concat([bytes.subarray(0,33),chunk('IDAT',pixels.subarray(index?4:0)),chunk('IEND',Buffer.alloc(0))]);
      expect(png.read(still).data).toEqual(index===1?blue:red);
    }
    expect(movie.finish()).toBe(blob);
    expect(()=>movie.add(frame(red),17)).toThrow();
  });

  it('coalesces matching compressed data across chunk boundaries and splits long holds without losing milliseconds',async()=>{
    const input=encode(red),data=chunks(input).find(x=>x.name==='IDAT')!.data;
    const split=Buffer.concat([input.subarray(0,33),chunk('sRGB',Buffer.from([0])),chunk('IDAT',data.subarray(0,2)),chunk('IDAT',data.subarray(2)),input.subarray(-12)]);
    const movie=animation();
    movie.add(buffer(split),60000);movie.add(frame(red),70001);movie.add(frame(red),1800);
    movie.add(frame(blue),123);movie.add(frame(blue),456);
    const result=await read(movie.finish());
    expect(png.read(result).data).toEqual(red);
    const parts=chunks(result);
    expect(parts[1].data.readUInt32BE(0)).toBe(4);
    expect(parts.filter(p=>p.name==='fcTL').map(p=>p.data.readUInt16BE(20))).toEqual([65535,65535,731,579]);
  });

  it('enforces the exact output byte budget before changing the prior frame',async()=>{
    const first=animation();first.add(frame(red),1);
    const limit=first.finish().size;
    expect(()=>animation(limit-1).add(frame(red),1)).toThrow(RangeError);
    const movie=animation(limit);
    movie.add(frame(red),100);movie.add(frame(red),200);
    expect(()=>movie.add(frame(blue),200)).toThrow(RangeError);
    expect(()=>movie.add(frame(red),65535)).toThrow(RangeError);
    expect(()=>movie.add(frame(red),Number.MAX_SAFE_INTEGER)).toThrow(RangeError);
    const blob=movie.finish(),parts=chunks(await read(blob));
    expect(blob.size).toBe(limit);
    expect(parts[1].data.readUInt32BE(0)).toBe(1);
    expect(parts[2].data.readUInt16BE(20)).toBe(300);
  });

  it('rejects damaged, non-RGBA, animated or mismatched frames and invalid durations',async()=>{
    const movie=animation(),input=encode(red),corrupt=Buffer.from(input);
    corrupt[43]^=1;
    expect(()=>movie.finish()).toThrow();
    for(const size of [0,-1,.5,Infinity,0x80000000])expect(()=>new AnimatedPng(size,1,1024)).toThrow();
    for(const n of [0,-1,.5,NaN,Infinity])expect(()=>movie.add(frame(red),n)).toThrow();
    for(const bytes of [input.subarray(1),input.subarray(0,-12),input.subarray(0,-1),corrupt,Buffer.concat([input,input])]){
      expect(()=>movie.add(buffer(bytes),20)).toThrow();
    }
    for(const [offset,value] of [[3,3],[7,2],[8,16],[9,2],[10,1],[11,1],[12,1]]){
      const h=Buffer.from(input.subarray(16,29));h[offset]=value;
      expect(()=>movie.add(buffer(Buffer.concat([input.subarray(0,8),chunk('IHDR',h),input.subarray(33)])),20)).toThrow();
    }
    const another=animation();another.add(frame(red),90);
    const apng=await another.finish().arrayBuffer();
    expect(()=>movie.add(apng,10)).toThrow();
    expect(()=>movie.finish()).toThrow();
  });
});
