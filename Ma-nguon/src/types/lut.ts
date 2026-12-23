export interface Lut {id:string;title:string;size:number;data:number[];amount:number;domainMin:[number,number,number];domainMax:[number,number,number]}
export function validateLut(value:unknown):Lut{
 const l=value as Lut
 if(!l||!Number.isInteger(l.size)||l.size<2||l.size>65||!Array.isArray(l.data)||l.data.length!==l.size**3*3||!l.data.every(v=>typeof v==='number'&&Number.isFinite(v)&&v>=-10&&v<=10))throw Error('LUT không hợp lệ. Hỗ trợ LUT 3D kích thước 2–65.')
 const lo=l.domainMin??[0,0,0],hi=l.domainMax??[1,1,1]
 if(!Array.isArray(lo)||!Array.isArray(hi)||lo.length!==3||hi.length!==3||!lo.every((v,i)=>Number.isFinite(v)&&Number.isFinite(hi[i])&&hi[i]>v))throw Error('Miền màu LUT không hợp lệ.')
 return{id:crypto.randomUUID(),title:String(l.title??'LUT').slice(0,80),size:l.size,data:l.data,amount:Math.max(0,Math.min(1,Number.isFinite(l.amount)?l.amount:1)),domainMin:lo,domainMax:hi}
}
export function parseCube(text:string,name:string):Lut{
 if(text.length>24_000_000)throw Error('LUT quá lớn. Hỗ trợ tệp .cube tối đa 24 MB.')
 let size=0,title=name,domainMin:[number,number,number]=[0,0,0],domainMax:[number,number,number]=[1,1,1];const data:number[]=[]
 for(const raw of text.replace(/^\uFEFF/,'').split(/\r?\n/)){
  const line=raw.split('#')[0].trim();if(!line)continue
  if(line.startsWith('TITLE')){title=line.slice(5).trim().replace(/^"|"$/g,'');continue}
  if(line.startsWith('LUT_1D_SIZE'))throw Error('Chỉ hỗ trợ LUT 3D .cube, chưa hỗ trợ LUT 1D.')
  if(line.startsWith('LUT_3D_SIZE')){size=Number(line.split(/\s+/)[1]);continue}
  if(line.startsWith('DOMAIN_MIN')){domainMin=line.split(/\s+/).slice(1).map(Number) as [number,number,number];continue}
  if(line.startsWith('DOMAIN_MAX')){domainMax=line.split(/\s+/).slice(1).map(Number) as [number,number,number];continue}
  const values=line.split(/\s+/).map(Number);if(values.length!==3||!values.every(Number.isFinite))throw Error('Có dòng dữ liệu LUT không hợp lệ.');data.push(...values)
 }
 return validateLut({size,title,domainMin,domainMax,data,amount:1})
}
