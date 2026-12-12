import {crc32} from './crc32';
import {gzipSync,gunzipSync,strFromU8,strToU8} from 'three/addons/libs/fflate.module.js';

// Only the local storage value gets this envelope. Inside it the original draft
// stays byte-for-byte intact, including its version and reference image table.
const prefix='momo-pose-forge-draft:gzip:1,';
const maxBytes=32*1024*1024;
const invalid=()=>new Error('Invalid or damaged compressed draft');

export function compressDraft(text:string){
  if(text.length>maxBytes)throw new Error('Draft too large');
  const bytes=new TextEncoder().encode(text);
  if(bytes.length>maxBytes)throw new Error('Draft too large');
  const data=gzipSync(bytes,{level:1,mtime:0});
  return prefix+btoa(strFromU8(data,true));
}

// fflate's synchronous gunzip decodes the DEFLATE payload without checking the
// gzip trailer. Verify CRC-32 independently before accepting any restored JSON.
export function decodeDraft(value:string){
  if(!value.startsWith(prefix))return value;
  const encoded=value.slice(prefix.length);
  if(!encoded.length||encoded.length>maxBytes*1.5||encoded.length%4)throw invalid();
  const data=strToU8(atob(encoded),true);
  if(data.length<20||data[3]!==0)throw invalid();
  const trailer=new DataView(data.buffer,data.byteOffset+data.byteLength-8,8);
  const length=trailer.getUint32(4,true);
  if(!length||length>maxBytes)throw invalid();
  // The decoder truncates to the supplied buffer. One extra byte lets us
  // distinguish an exact fit from a stream larger than its declared size.
  const bytes=gunzipSync(data,{out:new Uint8Array(length+1)});
  if(bytes.length!==length||crc32(bytes)!==trailer.getUint32(0,true))throw invalid();
  return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
}
