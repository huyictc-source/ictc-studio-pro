import { describe, expect, test } from 'vitest'
import { isPresetFile, parseExternalPresetText } from '../src/lib/presetImport'

describe('External Preset Drag & Drop Importer', () => {
  test('detects supported preset file extensions accurately', () => {
    expect(isPresetFile({ name: 'Fuji_Classic.xmp' })).toBe(true)
    expect(isPresetFile({ name: 'Kodak2383.CUBE' })).toBe(true)
    expect(isPresetFile({ name: 'Wedding_Tone.lrtemplate' })).toBe(true)
    expect(isPresetFile({ name: 'Studio.ictc.json' })).toBe(true)
    expect(isPresetFile({ name: 'Pack.ictc-pack.json' })).toBe(true)
    expect(isPresetFile({ name: 'IMG_001.JPG' })).toBe(false)
    expect(isPresetFile({ name: 'portrait.cr2' })).toBe(false)
  })

  test('parses .xmp preset into a user Look', () => {
    const xmp = `<x:xmpmeta><rdf:RDF><rdf:Description
      crs:Exposure2012="+0.50"
      crs:Contrast2012="20"
      crs:Vibrance="15"
      crs:HueAdjustmentOrange="-5"
    /></rdf:RDF></x:xmpmeta>`
    const looks = parseExternalPresetText('Cuoi_Trong_Treo.xmp', xmp)
    expect(looks).toHaveLength(1)
    expect(looks[0].name).toBe('Cuoi Trong Treo')
    expect(looks[0].family).toBe('Của tôi')
    expect(looks[0].adjustments.exposure).toBeCloseTo(0.25, 2)
    expect(looks[0].adjustments.vibrance).toBe(15)
    expect(looks[0].grade.mixer?.orange.hue).toBe(-5)
  })

  test('parses .cube 3D LUT into a user Look with grade.lut', () => {
    const cube = `TITLE "Warm Cinema"
LUT_3D_SIZE 2
0 0 0
1 0 0
0 1 0
1 1 0
0 0 1
1 0 1
0 1 1
1 1 1`
    const looks = parseExternalPresetText('Warm_Cinema.cube', cube)
    expect(looks).toHaveLength(1)
    expect(looks[0].name).toBe('Warm Cinema')
    expect(looks[0].grade.lut?.size).toBe(2)
    expect(looks[0].grade.lut?.data.length).toBe(24)
  })

  test('parses .lrtemplate Lua preset into a user Look', () => {
    const lr = `s = {
      id = "123",
      value = {
        settings = {
          Contrast2012 = 30,
          Vibrance = 18,
          GrainAmount = 22,
          SaturationAdjustmentBlue = -15,
        }
      }
    }`
    const looks = parseExternalPresetText('Film_Nostalgia.lrtemplate', lr)
    expect(looks).toHaveLength(1)
    expect(looks[0].name).toBe('Film Nostalgia')
    expect(looks[0].adjustments.vibrance).toBe(18)
    expect(looks[0].adjustments.grain).toBe(22)
    expect(looks[0].grade.mixer?.blue.saturation).toBe(-15)
  })

  test('parses both single .ictc.json recipe and .ictc-pack.json bundle', () => {
    const single = JSON.stringify({
      format: 'sac-recipe',
      version: 1,
      adjustments: { temperature: 14, vibrance: 12 },
    })
    const singleLooks = parseExternalPresetText('Nang_Chieu.ictc.json', single)
    expect(singleLooks).toHaveLength(1)
    expect(singleLooks[0].name).toBe('Nang Chieu')
    expect(singleLooks[0].adjustments.temperature).toBe(14)

    const pack = JSON.stringify({
      format: 'ictc-preset-pack',
      version: 1,
      presets: [
        { name: 'Tone A', adjustments: { contrast: 15 } },
        { name: 'Tone B', adjustments: { saturation: -20 } },
      ],
    })
    const packLooks = parseExternalPresetText('Bo_Mau.ictc-pack.json', pack)
    expect(packLooks).toHaveLength(2)
    expect(packLooks[0].name).toBe('Tone A')
    expect(packLooks[1].adjustments.saturation).toBe(-20)
  })
})
