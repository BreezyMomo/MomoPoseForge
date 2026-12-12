// PNG chunks and gzip trailers both use the IEEE CRC-32 polynomial.
const table=Uint32Array.from({length:256},(_,n)=>{
  for(let bit=0;bit<8;bit++)n=n&1?0xedb88320^(n>>>1):n>>>1;
  return n;
});

export function crc32(bytes:Uint8Array,start=0,end=bytes.length){
  let crc=0xffffffff;
  for(let i=start;i<end;i++)crc=table[(crc^bytes[i])&255]^(crc>>>8);
  return (crc^0xffffffff)>>>0;
}
