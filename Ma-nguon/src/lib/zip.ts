/** Uncompressed ZIP, UTF-8 filenames. No external service or dependency. */
export function zipFiles(files:{name:string;bytes:Uint8Array}[]):Blob {
 const table=new Uint32Array(256)
 for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=(c&1)?0xedb88320^(c>>>1):c>>>1;table[n]=c>>>0}
 const crc=(b:Uint8Array)=>{let c=0xffffffff;for(const v of b)c=table[(c^v)&255]^(c>>>8);return(c^0xffffffff)>>>0}
 const chunks:Uint8Array[]=[],central:Uint8Array[]=[];let offset=0
 for(const file of files){
  const name=new TextEncoder().encode(file.name),checksum=crc(file.bytes)
  const local=new Uint8Array(30+name.length),v=new DataView(local.buffer)
  v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint32(14,checksum,true);v.setUint32(18,file.bytes.length,true);v.setUint32(22,file.bytes.length,true);v.setUint16(26,name.length,true);local.set(name,30)
  const dir=new Uint8Array(46+name.length),d=new DataView(dir.buffer)
  d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,0x800,true);d.setUint32(16,checksum,true);d.setUint32(20,file.bytes.length,true);d.setUint32(24,file.bytes.length,true);d.setUint16(28,name.length,true);d.setUint32(42,offset,true);dir.set(name,46)
  chunks.push(local,file.bytes);central.push(dir);offset+=local.length+file.bytes.length
 }
 const size=central.reduce((s,a)=>s+a.length,0),end=new Uint8Array(22),e=new DataView(end.buffer)
 e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,size,true);e.setUint32(16,offset,true)
 return new Blob([...chunks,...central,end] as BlobPart[],{type:'application/zip'})
}
