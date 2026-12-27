import {useRef,useState} from 'react'
import {useEditor} from '../state/editorStore'
import {DEFAULT_ADJUSTMENTS, ADJUSTMENT_SPECS,type Adjustments} from '../types/adjustments'
import {defaultGrade, type Grade, type WheelKey} from '../types/grade'
import {MIX_COLORS,normaliseMixer} from '../types/mixer'
import {CALIBRATION_KEYS,normaliseCalibration} from '../types/calibration'
import {normaliseCurve} from '../lib/curve'
import {downloadBlob} from '../lib/export'
import {validateLut} from '../types/lut'
import {ACCEPTED_FILE_TYPES,decodeBlob} from '../lib/decode'
import {buildColorMatchLut} from '../lib/colorMatch'
import {parseXmpPreset} from '../lib/xmpImport'
import {serializeEditToXmp} from '../lib/xmpExport'
import {flipGeometry, rotateQuarter} from '../types/geometry'
import {loadUserLooks, saveUserLooks} from '../lib/userPresets'
const COPIED_RECIPE_KEY='ictc-copied-recipe-v1'
const clamp=(x:unknown,min:number,max:number,fallback=0)=>typeof x==='number'&&Number.isFinite(x)?Math.max(min,Math.min(max,x)):fallback
export function readRecipe(text:string):{adjustments:Adjustments;grade:Grade}{
 if(text.length>5_000_000)throw Error('Công thức quá lớn.')
 const data=JSON.parse(text);if(data.format!=='sac-recipe'||data.version!==1||!data.adjustments)throw Error('Không phải công thức SẮC Studio phiên bản 1.')
 const a={...DEFAULT_ADJUSTMENTS};for(const spec of ADJUSTMENT_SPECS)a[spec.key]=clamp(data.adjustments[spec.key],spec.min,spec.max)
 const g=defaultGrade();for(const k of ['offset','lift','gamma','gain'] as WheelKey[])for(const axis of ['x','y','master'] as const)g.wheels[k][axis]=clamp(data.grade?.wheels?.[k]?.[axis],-1,1)
 for(const ch of ['rgb','r','g','b'] as const){const c=data.grade?.curves?.[ch];if(Array.isArray(c)&&c.length>=2&&c.length<=64&&c.every(p=>p&&typeof p.x==='number'&&Number.isFinite(p.x)&&typeof p.y==='number'&&Number.isFinite(p.y)))g.curves[ch]=normaliseCurve(c.map(p=>({x:clamp(p.x,0,1),y:clamp(p.y,0,1)})))}
 const m=normaliseMixer();for(const k of MIX_COLORS)for(const n of ['hue','saturation','luminance'] as const)m[k][n]=clamp(data.grade?.mixer?.[k]?.[n],-100,100);g.mixer=m
 const cal=normaliseCalibration();for(const k of CALIBRATION_KEYS)cal[k]=clamp(data.grade?.calibration?.[k],-100,100);g.calibration=cal
 if(data.grade?.lut)g.lut=validateLut(data.grade.lut)
 return{adjustments:a,grade:g}
}
export function Workflow({
 onOpenAi,
 onOpenFaceAi,
 onOpenIdPhoto,
 onOpenSky,
 onOpenBokeh,
 onOpenRelight,
 onOpenBodyShape,
 onOpenOverlay,
 onOpenSharpQuality,
 onOpenTemplates,
 onOpenRetouch,
 onOpenNegativeLab,
 onOpenMidi,
 onOpenFoneo,
}:{
 onOpenAi:()=>void
 onOpenFaceAi:()=>void
 onOpenIdPhoto:()=>void
 onOpenSky:()=>void
 onOpenBokeh:()=>void
 onOpenRelight:()=>void
 onOpenBodyShape:()=>void
 onOpenOverlay:()=>void
 onOpenSharpQuality:()=>void
 onOpenTemplates:()=>void
 onOpenRetouch:()=>void
 onOpenNegativeLab:()=>void
 onOpenMidi:()=>void
 onOpenFoneo:()=>void
}){
 const image=useEditor(s=>s.image),[about,setAbout]=useState(false),[matching,setMatching]=useState(false),[hasCopied,setHasCopied]=useState(()=>{try{return Boolean(localStorage.getItem(COPIED_RECIPE_KEY))}catch{return false}}),input=useRef<HTMLInputElement>(null),xmpInput=useRef<HTMLInputElement>(null),matchInput=useRef<HTMLInputElement>(null)
 const auto=()=>{if(!image)return;const c=document.createElement('canvas');c.width=256;c.height=Math.max(1,Math.round(256*image.bitmap.height/image.bitmap.width));const ctx=c.getContext('2d')!;ctx.drawImage(image.bitmap,0,0,c.width,c.height)
  const pixels=ctx.getImageData(0,0,c.width,c.height).data,lums:number[]=[];for(let i=0;i<pixels.length;i+=4)if(pixels[i+3]>128)lums.push((.2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2])/255)
  if(!lums.length)return;lums.sort((a,b)=>a-b);const median=lums[Math.floor(lums.length*.5)],p95=lums[Math.floor(lums.length*.95)],p10=lums[Math.floor(lums.length*.1)]
  const s=useEditor.getState();s.commit({adjustments:{...s.edit.adjustments,exposure:clamp(Math.log2(.46/Math.max(.08,median))*.6,-1.25,1.25),highlights:p95>.88?-20:-5,shadows:p10<.14?20:8}}, {kind:'text',text:'Cân sáng tự động'})
 }
 const autoWb=()=>{if(!image)return;const c=document.createElement('canvas');c.width=192;c.height=Math.max(1,Math.round(192*image.bitmap.height/image.bitmap.width));const ctx=c.getContext('2d')!;ctx.drawImage(image.bitmap,0,0,c.width,c.height)
  const px=ctx.getImageData(0,0,c.width,c.height).data;let sr=0,sg=0,sb=0,n=0
  for(let i=0;i<px.length;i+=4){if(px[i+3]<128)continue;const l=.299*px[i]+.587*px[i+1]+.114*px[i+2];if(l>30&&l<235){sr+=px[i];sg+=px[i+1];sb+=px[i+2];n++}}
  if(!n)return;const mr=sr/n,mg=sg/n,mb=sb/n,avg=(mr+mg+mb)/3
  const temp=Math.round(clamp(((mb-mr)/Math.max(avg,20))*72,-45,45))
  const tint=Math.round(clamp(((mg-(mr+mb)/2)/Math.max(avg,20))*65,-35,35))
  const s=useEditor.getState();s.commit({adjustments:{...s.edit.adjustments,temperature:temp,tint}},{kind:'text',text:'Cân bằng trắng tự động'})
 }
 const save=()=>{const s=useEditor.getState();downloadBlob(new Blob([JSON.stringify({format:'sac-recipe',version:1,adjustments:s.edit.adjustments,grade:{...s.edit.grade,secondaries:[]}},null,2)],{type:'application/json'}),`${image?.name??'Bo-mau'}.ictc.json`)}
 const exportXmp=()=>{const s=useEditor.getState();const xml=serializeEditToXmp(s.edit,image?.name??'ICTC-Preset');downloadBlob(new Blob([xml],{type:'application/rdf+xml;charset=utf-8'}),`${image?.name??'ICTC-Preset'}.xmp`);s.notify({kind:'info',message:`Đã xuất tệp Sidecar "${image?.name??'ICTC-Preset'}.xmp" tương thích Lightroom/Camera Raw.`})}
 const matchReference=async(file:File)=>{
  const current=useEditor.getState().image;if(!current)return
  setMatching(true)
  try{
   const refImg=await decodeBlob(file,file.name)
   try{
    const lut=buildColorMatchLut(current.bitmap,refImg.bitmap,file.name)
    const s=useEditor.getState()
    s.commit({grade:{...s.edit.grade,lut}},{kind:'text',text:lut.title})
    s.notify({kind:'info',message:`Đã học màu từ "${refImg.name}" (LUT 17³). Tinh chỉnh cường độ hoặc xuất .cube ở mục Pha màu HSL.`})
   }finally{refImg.bitmap.close()}
  }catch(err){
   useEditor.getState().notify({kind:'error',message:err instanceof Error?err.message:'Không đọc được ảnh mẫu tham chiếu.'})
  }finally{setMatching(false)}
 }
 const rotateQuick=(dir:-1|1)=>{if(!image)return;const s=useEditor.getState();s.commit({geometry:rotateQuarter(s.edit.geometry,image.bitmap.width,image.bitmap.height,dir)},{kind:'text',text:dir===-1?'Xoay trái 90°':'Xoay phải 90°'})}
 const flipQuick=()=>{if(!image)return;const s=useEditor.getState();s.commit({geometry:flipGeometry(s.edit.geometry,'horizontal')},{kind:'text',text:'Lật ngang ảnh'})}
 const copySettings=()=>{
  if(!image)return
  const s=useEditor.getState()
  const json=JSON.stringify({format:'sac-recipe',version:1,adjustments:s.edit.adjustments,grade:{...s.edit.grade,secondaries:[]}})
  try{localStorage.setItem(COPIED_RECIPE_KEY,json)}catch{}
  void navigator.clipboard?.writeText(json).catch(()=>{})
  setHasCopied(true)
  s.notify({kind:'info',message:'📋 Đã copy toàn bộ thông số chỉnh màu & ánh sáng! Bạn có thể bấm "Dán thông số" sang ảnh khác hoặc "Lưu thư viện".'})
 }
 const pasteSettings=()=>{
  if(!image)return
  try{
   const raw=localStorage.getItem(COPIED_RECIPE_KEY)
   if(!raw)return
   const recipe=readRecipe(raw)
   useEditor.getState().commit(recipe,{kind:'text',text:'Dán thông số ảnh'})
   useEditor.getState().notify({kind:'info',message:'📥 Đã dán toàn bộ thông số màu & ánh sáng vào ảnh hiện tại (Ctrl+Z để hoàn tác).'})
  }catch{
   useEditor.getState().notify({kind:'error',message:'Chưa có thông số hợp lệ để dán.'})
  }
 }
 const saveToLibrary=()=>{
  if(!image)return
  const s=useEditor.getState()
  let recipe={adjustments:{...s.edit.adjustments},grade:{...s.edit.grade,secondaries:[]}}
  if(hasCopied){
   try{
    const raw=localStorage.getItem(COPIED_RECIPE_KEY)
    if(raw){const parsed=readRecipe(raw);recipe={adjustments:parsed.adjustments,grade:{...parsed.grade,secondaries:[]}}}
   }catch{}
  }
  const suggested=`Màu ${image.name}`.slice(0,32)
  const name=window.prompt('Đặt tên bộ màu để lưu vào Thư viện (Kho Bộ Màu Pro → Của tôi):',suggested)
  if(!name||!name.trim())return
  const cur=loadUserLooks()
  const nextLook={
   id:`user-${Date.now()}-${Math.random().toString(36).slice(2,6)}`,
   name:name.trim(),
   family:'Của tôi',
   description:`Lưu từ thông số ảnh ${image.name}`,
   color:'#7c3aed',
   adjustments:recipe.adjustments,
   grade:recipe.grade,
  }
  saveUserLooks([nextLook,...cur])
  window.dispatchEvent(new CustomEvent('sac:user-looks-updated'))
  s.notify({kind:'info',message:`💾 Đã lưu "${nextLook.name}" vào Kho Bộ Màu Pro (mục Của tôi)!`})
 }
 return <><div className="workflow"><span className="local-badge"><i/> KHÔNG ĐĂNG NHẬP · 0 CREDIT</span><button className="btn" onClick={auto} disabled={!image}>Cân sáng</button><button className="btn" onClick={autoWb} disabled={!image} title="Tự động khử ám màu vàng/xanh (Auto White Balance)">Cân trắng WB</button><button className="btn" onClick={()=>rotateQuick(-1)} disabled={!image} title="Xoay ảnh sang trái 90° (không phá hủy)">↺ Xoay trái</button><button className="btn" onClick={()=>rotateQuick(1)} disabled={!image} title="Xoay ảnh sang phải 90° (không phá hủy)">↻ Xoay phải</button><button className="btn" onClick={flipQuick} disabled={!image} title="Lật gương ngang ảnh">⇄ Lật ảnh</button><button className="btn" onClick={copySettings} disabled={!image} title="Copy toàn bộ thông số ánh sáng, màu sắc, HSL, Curve, LUT của ảnh hiện tại">📋 Copy thông số</button><button className="btn" onClick={pasteSettings} disabled={!image||!hasCopied} title="Dán thông số vừa copy lên ảnh đang mở">📥 Dán thông số</button><button className="btn btn--active" onClick={saveToLibrary} disabled={!image} title="Lưu thông số vừa copy (hoặc ảnh hiện tại) trực tiếp vào Kho Bộ Màu Pro → Của tôi">💾 Lưu thư viện</button><button className="btn" onClick={()=>matchInput.current?.click()} disabled={!image||matching} title="Chọn 1 ảnh mẫu để tự động học và áp tông màu (OKLab -> LUT 3D)">{matching?'Đang học…':'Học màu mẫu'}</button><button className="btn" onClick={()=>xmpInput.current?.click()} disabled={!image} title="Nhập preset chuẩn XMP (.xmp)">Nhập .XMP</button><button className="btn" onClick={exportXmp} disabled={!image} title="Xuất công thức màu hiện tại ra tệp Sidecar .xmp tương thích Lightroom Classic / Photoshop">Xuất .XMP</button><button className="btn" onClick={onOpenNegativeLab} disabled={!image} title="Negative Film Lab: Tráng & đảo màu phim âm bản 35mm/120mm (Fuji Frontier / Noritsu / Ilford B&W)">Phim âm bản</button><button className="btn" onClick={onOpenMidi} title="Kết nối bàn chỉnh màu vật lý MIDI (Behringer / Loupedeck / Korg / Akai) với tính năng Học núm">Bàn MIDI</button><button className="btn" onClick={onOpenFaceAi} disabled={!image} title="AI nhận diện 468 điểm khuôn mặt 100% offline: Sáng mắt, Trắng răng, Xóa bọng mắt, Sáng mặt, Môi & Má hồng">AI Khuôn mặt</button><button className="btn" onClick={onOpenRetouch} disabled={!image} title="Cọ Xóa mụn, Là phẳng quần áo & Xóa tóc con bay">Xóa mụn & Là áo</button><button className="btn btn--active" onClick={onOpenFoneo} disabled={!image} title="Xưởng AI Cục Bộ: Xóa vật thể (Magic Eraser), Khử lóa phản chiếu kính, Phục chế ảnh cũ & Thay phông Studio hòa ánh sáng">Xóa vật thể & Phục chế</button><button className="btn" onClick={onOpenBodyShape} disabled={!image} title="Kéo dài chân thông minh (không méo mặt) & Cọ bóp eo / gọt dáng (Liquify)">Vóc dáng</button><button className="btn" onClick={onOpenIdPhoto} disabled={!image} title="Tách nền 1 chạm, thay trang phục ảnh thẻ (Vest/Sơ mi/Áo dài), đổi phông & xuất tờ in 10×15 (300 DPI)">Ảnh thẻ</button><button className="btn" onClick={onOpenSky} disabled={!image} title="Thay bầu trời HDR hoặc ảnh từ máy & hòa ánh sáng tiền cảnh">Thay trời</button><button className="btn" onClick={onOpenBokeh} disabled={!image} title="Xóa phông hậu cảnh f/1.4 tự khóa nét khuôn mặt & chủ thể">Xóa phông</button><button className="btn" onClick={onOpenRelight} disabled={!image} title="Đèn 3D (Relight AI) & Sương mù thể tích 3D — Phím tắt R">Đèn & Sương 3D</button><button className="btn" onClick={onOpenOverlay} disabled={!image} title="Phủ Tia nắng xiên kéo thả tâm sáng, Lens Flare, Bokeh bay, Cánh hoa, Tuyết, Mưa & Pháo hoa">Phủ nắng FX</button><button className="btn" onClick={onOpenSharpQuality} disabled={!image} title="Tăng độ nét chuyên sâu, khử mờ, làm sạch JPEG & nâng chất lượng HD 2× (Phím Q)">Tăng nét HD</button><button className="btn" onClick={onOpenTemplates} disabled={!image} title="Kho 12 mẫu khung triển lãm, khung phim 35mm, bìa tạp chí, thiệp cưới & kỷ yếu">Mẫu khung</button><button className="btn" onClick={onOpenAi} disabled={!image} title="Phóng lớn 2x/4x & làm nét bằng AI Vulkan NCNN chạy tại máy">Phóng lớn AI</button><button className="btn" onClick={save} disabled={!image}>Lưu .json</button><button className="btn" onClick={()=>input.current?.click()} disabled={!image}>Mở .json</button><button className="about-link" onClick={()=>setAbout(true)}>Bản quyền</button><input ref={matchInput} hidden type="file" accept={ACCEPTED_FILE_TYPES} onChange={e=>{const f=e.target.files?.[0];if(f)void matchReference(f);e.target.value=''}}/><input ref={xmpInput} hidden type="file" accept=".xmp" onChange={async e=>{const f=e.target.files?.[0];if(!f)return;try{const res=parseXmpPreset(await f.text());useEditor.getState().commit({adjustments:res.adjustments,grade:res.grade},{kind:'text',text:`Preset XMP: ${f.name}`});useEditor.getState().notify({kind:'info',message:`Đã nhập ${res.count} thông số từ preset "${f.name}".`})}catch(err){useEditor.getState().notify({kind:'error',message:err instanceof Error?err.message:'Không đọc được tệp .xmp.'})}e.target.value=''}}/><input ref={input} hidden type="file" accept=".json" onChange={async e=>{const f=e.target.files?.[0];if(!f)return;try{const recipe=readRecipe(await f.text());useEditor.getState().commit(recipe,{kind:'text',text:'Mở công thức màu'});useEditor.getState().notify({kind:'info',message:'Đã áp dụng công thức toàn ảnh; giữ khung cắt hiện tại.'})}catch(err){useEditor.getState().notify({kind:'error',message:err instanceof Error?err.message:'Không đọc được công thức.'})}e.target.value=''}}/></div>
 {about&&<div className="backdrop" onClick={()=>setAbout(false)}><div className="dialog about-dialog" role="dialog" aria-modal="true" aria-label="Về ICTC Studio Pro" onClick={e=>e.stopPropagation()}><div className="dialog__head">ICTC Studio Pro · v4.7.1 (Windows x64 · AI Distraction Removal, Quick Rotate &amp; Recipe Library)</div><div className="dialog__body"><p><strong>ICTC Studio Pro v4.7.1</strong> — Bổ sung <strong>Copy / Dán thông số ảnh &amp; Lưu trực tiếp vào Thư viện</strong>, <strong>Xoay trái/phải 90° &amp; Lật ảnh 1 chạm</strong>, <strong>AI Tự động nhận diện &amp; xóa Dây điện · Người thừa · Rác mặt đất</strong> và <strong>Trọn bộ 11 nhóm công cụ chỉnh màu Pro</strong>.</p><p><strong>Sở hữu trí tuệ & Mã nguồn mở</strong>: Phát triển độc lập theo giấy phép MIT, có kế thừa một phần nền tảng xử lý WebGL2 mã nguồn mở từ dự án Iris (Brian Mojena, MIT) và các thư viện MIT/Apache-2.0 đi kèm (React, Zustand, Electron, heic-to, MediaPipe). Xem chi tiết tại tệp <code>COPYRIGHT-AND-LICENSES.md</code>.</p><button className="btn btn--primary" onClick={()=>setAbout(false)}>Đã hiểu</button></div></div></div>}
 </>
}
