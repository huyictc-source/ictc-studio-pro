import {describe,test,expect} from 'vitest'
import {LOOKS,blendLook} from '../src/types/looks'
import {defaultGrade,sameGrade} from '../src/types/grade'
import {DEFAULT_ADJUSTMENTS} from '../src/types/adjustments'
import {defaultMixer} from '../src/types/mixer'
import {readRecipe} from '../src/components/Workflow'
import {zipFiles} from '../src/lib/zip'
import {parseCube} from '../src/types/lut'
import {colorQuadrants} from './fixtures'
import {render,edit,pixelAtFraction} from './render'

describe('SAC Studio colour workflow',()=>{
 test('3D LUT preserves identity and applies a non-neutral colour transform',async()=>{
  const identity=parseCube('LUT_3D_SIZE 2\n0 0 0\n1 0 0\n0 1 0\n1 1 0\n0 0 1\n1 0 1\n0 1 1\n1 1 1','identity.cube')
  const fixture=await colorQuadrants(),baseline=await render(fixture,edit(fixture))
  const graded=await render(fixture,edit(fixture,{}, {},{lut:identity}))
  const a=pixelAtFraction(baseline,.25,.25),b=pixelAtFraction(graded,.25,.25)
  expect(Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])+Math.abs(a[2]-b[2])).toBeLessThan(5)
  const inverse={...identity,id:'inverse',data:identity.data.map(v=>1-v)}
  const changed=await render(fixture,edit(fixture,{}, {},{lut:inverse})),c=pixelAtFraction(changed,.25,.25)
  expect(Math.abs(a[0]-c[0])).toBeGreaterThan(100)
  expect(()=>parseCube('LUT_3D_SIZE 2\n0 0 0','bad.cube')).toThrow()
 })
 test('zero-strength look is neutral and curves remain bounded',()=>{
  for(const look of LOOKS){
   const zero=blendLook(look,0);expect(zero.adjustments).toEqual(DEFAULT_ADJUSTMENTS)
   for(const c of Object.values(zero.grade.curves))for(const p of c)expect(p.y).toBe(p.x)
   for(const c of Object.values(blendLook(look,150).grade.curves))for(const p of c)expect(p.y).toBeGreaterThanOrEqual(0)
  }
 })
 test('HSL changes red without moving a neutral green pixel',async()=>{
  const fixture=await colorQuadrants(),neutral=await render(fixture,edit(fixture))
  const grade=defaultGrade();grade.mixer=defaultMixer();grade.mixer.red.hue=90
  const changed=await render(fixture,edit(fixture,{}, {},grade))
  const redBefore=pixelAtFraction(neutral,.25,.25),redAfter=pixelAtFraction(changed,.25,.25)
  expect(Math.abs(redBefore[1]-redAfter[1])+Math.abs(redBefore[2]-redAfter[2])).toBeGreaterThan(20)
  const gb=pixelAtFraction(neutral,.75,.25),ga=pixelAtFraction(changed,.75,.25)
  expect(Math.abs(gb[0]-ga[0])+Math.abs(gb[1]-ga[1])+Math.abs(gb[2]-ga[2])).toBeLessThan(5)
 })
 test('recipe round-trips curves and mixer; rejects unrelated or non-finite input',()=>{
  const look=LOOKS.find(x=>x.id==='chrome')!,recipe=readRecipe(JSON.stringify({format:'sac-recipe',version:1,adjustments:look.adjustments,grade:look.grade}))
  expect(sameGrade(recipe.grade,look.grade)).toBe(true)
  expect(()=>readRecipe('{}')).toThrow()
  const invalid=readRecipe('{"format":"sac-recipe","version":1,"adjustments":{"exposure":1e309,"sharpness":99999}}')
  expect(invalid.adjustments.exposure).toBe(0);expect(invalid.adjustments.sharpness).toBe(100)
 })
 test('ZIP encodes UTF-8 filenames and a correct central-directory signature',async()=>{
  const blob=zipFiles([{name:'Ảnh-test.txt',bytes:new TextEncoder().encode('hello')}]),b=await blob.arrayBuffer(),v=new DataView(b)
  expect(v.getUint32(0,true)).toBe(0x04034b50);expect(v.getUint16(6,true)).toBe(0x800)
  expect(v.getUint32(b.byteLength-22,true)).toBe(0x06054b50)
 })
})
