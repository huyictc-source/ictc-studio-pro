import { useRef,useState } from 'react'
import {parseCube} from '../types/lut'
import {parseHaldClutBitmap} from '../lib/haldClut'
import {serialiseCube} from '../lib/colorMatch'
import {downloadBlob} from '../lib/export'
import { useEditor } from '../state/editorStore'
import { MIX_COLORS, normaliseMixer, type MixColor, type MixValue } from '../types/mixer'
import { Slider } from './Slider'
const NAMES=['Đỏ','Cam','Vàng','Lục','Ngọc','Lam','Tím','Hồng']
const COLORS=['#e76b61','#ecaa5d','#e5d26a','#80b781','#72c7bf','#729ddc','#ad82cb','#d785b6']
export function MixerPanel(){
 const [channel,setChannel]=useState<MixColor>('orange')
 const input=useRef<HTMLInputElement>(null)
 const haldInput=useRef<HTMLInputElement>(null)
 const edit=useEditor(s=>s.edit), start=useEditor(s=>s.startEdit),end=useEditor(s=>s.endEdit)
 const mixer=normaliseMixer(edit.grade.mixer)
 const change=(k:keyof MixValue,value:number)=>useEditor.setState(s=>({edit:{...s.edit,grade:{...s.edit.grade,mixer:{...normaliseMixer(s.edit.grade.mixer),[channel]:{...normaliseMixer(s.edit.grade.mixer)[channel],[k]:value}}}}}))
 return <section className="group"><h2 className="group__title">Pha màu HSL <span className="subtle">8 kênh</span></h2><div className="mixer-swatches">{MIX_COLORS.map((k,i)=><button key={k} aria-label={NAMES[i]} title={NAMES[i]} aria-pressed={channel===k} onClick={()=>setChannel(k)} style={{background:COLORS[i]}} />)}</div>
 {(['hue','saturation','luminance'] as const).map((k,i)=><Slider key={k} label={['Sắc độ','Bão hòa','Độ sáng'][i]} spec={{min:-100,max:100,step:1,origin:0}} value={mixer[channel][k]} defaultValue={0} onStart={start} onEnd={end} onChange={v=>change(k,v)} />)}
 <div className="lut-tools"><button className="btn" onClick={()=>input.current?.click()}>Nạp LUT .cube</button><button className="btn" onClick={()=>haldInput.current?.click()} title="Nạp ảnh HaldCLUT .png chuẩn RawTherapee / GitHub (512×512, 1728×1728...)">HaldCLUT .png</button>{edit.grade.lut&&<><button className="btn" onClick={()=>downloadBlob(new Blob([serialiseCube(edit.grade.lut!)],{type:'text/plain;charset=utf-8'}),`${edit.grade.lut!.title.replace(/[^\p{L}\p{N}_-]+/gu,'-')}.cube`)}>Xuất .cube</button><button className="btn" onClick={()=>useEditor.getState().commit({grade:{...edit.grade,lut:undefined}},{kind:'text',text:'Gỡ LUT'})}>Gỡ LUT</button></>}</div>
 {edit.grade.lut&&<><p className="panel__note">{edit.grade.lut.title} · {edit.grade.lut.size}³</p><Slider label="Cường độ LUT" spec={{min:0,max:100,step:1,origin:0}} value={Math.round(edit.grade.lut.amount*100)} defaultValue={100} onStart={start} onEnd={end} onChange={v=>useEditor.setState(s=>({edit:{...s.edit,grade:{...s.edit.grade,lut:{...s.edit.grade.lut!,amount:v/100}}}}))}/></>}
 <input ref={input} type="file" hidden accept=".cube" onChange={async e=>{const f=e.target.files?.[0];if(f)try{const lut=parseCube(await f.text(),f.name);useEditor.getState().commit({grade:{...useEditor.getState().edit.grade,lut}},{kind:'text',text:`LUT: ${lut.title}`})}catch(err){useEditor.getState().notify({kind:'error',message:err instanceof Error?err.message:'LUT không hợp lệ.'})}e.target.value=''}}/>
 <input ref={haldInput} type="file" hidden accept="image/png" onChange={async e=>{const f=e.target.files?.[0];if(f)try{const bmp=await createImageBitmap(f);try{const lut=parseHaldClutBitmap(bmp,f.name);useEditor.getState().commit({grade:{...useEditor.getState().edit.grade,lut}},{kind:'text',text:`HaldCLUT: ${lut.title}`});useEditor.getState().notify({kind:'info',message:`Đã nạp HaldCLUT "${lut.title}" (${lut.size}³ GPU LUT).`})}finally{bmp.close()}}catch(err){useEditor.getState().notify({kind:'error',message:err instanceof Error?err.message:'HaldCLUT .png không hợp lệ.'})}e.target.value=''}}/></section>
}
