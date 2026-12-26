import type { Edit } from '../types/edit'
import { MIX_COLORS, normaliseMixer } from '../types/mixer'
import { normaliseCalibration } from '../types/calibration'

/**
 * Exports an ICTC Studio Pro Edit into a standards-compliant Adobe Camera Raw /
 * Lightroom Classic Sidecar `.xmp` file (LightCraft / RAWmakase inspired).
 *
 * Preserves Exposure, Contrast, Highlights, Shadows, Whites, Blacks, Dehaze,
 * WB (Temp/Tint), Vibrance, Saturation, Texture, Clarity, Sharpness, Denoise,
 * Grain, Vignette, 8-channel HSL Mixer, Camera Calibration, Tone Curves &
 * 3-Way Color Grading (Lift/Gamma/Gain).
 */

function wheelToHueSat(x: number, y: number): { hue: number; sat: number } {
  const mag = Math.hypot(x, y)
  if (mag < 1e-4) return { hue: 0, sat: 0 }
  let deg = Math.round((Math.atan2(y, x) * 180) / Math.PI)
  if (deg < 0) deg += 360
  const sat = Math.max(0, Math.min(100, Math.round((mag / 0.25) * 100)))
  return { hue: deg, sat }
}

function curveBlock(tag: string, pts: { x: number; y: number }[]): string {
  const items = pts
    .map((p) => `          <rdf:li>${Math.round(p.x * 255)}, ${Math.round(p.y * 255)}</rdf:li>`)
    .join('\n')
  return `      <crs:${tag}>\n        <rdf:Seq>\n${items}\n        </rdf:Seq>\n      </crs:${tag}>`
}

export function serializeEditToXmp(edit: Edit, presetName = 'ICTC Studio Pro Grade'): string {
  const a = edit.adjustments
  const m = normaliseMixer(edit.grade.mixer)
  const cal = normaliseCalibration(edit.grade.calibration)
  const lift = wheelToHueSat(edit.grade.wheels.lift.x, edit.grade.wheels.lift.y)
  const gamma = wheelToHueSat(edit.grade.wheels.gamma.x, edit.grade.wheels.gamma.y)
  const gain = wheelToHueSat(edit.grade.wheels.gain.x, edit.grade.wheels.gain.y)

  const hslCap: Record<(typeof MIX_COLORS)[number], string> = {
    red: 'Red',
    orange: 'Orange',
    yellow: 'Yellow',
    green: 'Green',
    aqua: 'Aqua',
    blue: 'Blue',
    purple: 'Purple',
    magenta: 'Magenta',
  }

  const attrs: string[] = [
    `crs:Version="15.3"`,
    `crs:ProcessVersion="11.0"`,
    `crs:Exposure2012="${a.exposure.toFixed(2)}"`,
    `crs:Contrast2012="${Math.round(a.contrast)}"`,
    `crs:Highlights2012="${Math.round(a.highlights)}"`,
    `crs:Shadows2012="${Math.round(a.shadows)}"`,
    `crs:Whites2012="${Math.round(a.whites)}"`,
    `crs:Blacks2012="${Math.round(a.blacks)}"`,
    `crs:Dehaze="${Math.round(a.dehaze)}"`,
    `crs:IncrementalTemperature="${Math.round(a.temperature)}"`,
    `crs:IncrementalTint="${Math.round(a.tint)}"`,
    `crs:Vibrance="${Math.round(a.vibrance)}"`,
    `crs:Saturation="${Math.round(a.saturation)}"`,
    `crs:Texture="${Math.round(a.texture)}"`,
    `crs:Clarity2012="${Math.round(a.clarity)}"`,
    `crs:Sharpness="${Math.round(a.sharpness)}"`,
    `crs:LuminanceSmoothing="${Math.round(a.denoise)}"`,
    `crs:GrainAmount="${Math.round(a.grain)}"`,
    `crs:PostCropVignetteAmount="${Math.round(-a.vignette)}"`,
    `crs:SplitToningShadowHue="${lift.hue}"`,
    `crs:SplitToningShadowSaturation="${lift.sat}"`,
    `crs:ColorGradeMidtoneHue="${gamma.hue}"`,
    `crs:ColorGradeMidtoneSat="${gamma.sat}"`,
    `crs:SplitToningHighlightHue="${gain.hue}"`,
    `crs:SplitToningHighlightSaturation="${gain.sat}"`,
    `crs:RedHue="${Math.round(cal.redHue)}"`,
    `crs:RedSaturation="${Math.round(cal.redSat)}"`,
    `crs:GreenHue="${Math.round(cal.greenHue)}"`,
    `crs:GreenSaturation="${Math.round(cal.greenSat)}"`,
    `crs:BlueHue="${Math.round(cal.blueHue)}"`,
    `crs:BlueSaturation="${Math.round(cal.blueSat)}"`,
    `crs:ConvertToGrayscale="${a.saturation <= -99 ? 'True' : 'False'}"`,
    `crs:HasSettings="True"`,
  ]

  for (const k of MIX_COLORS) {
    const cap = hslCap[k]
    attrs.push(`crs:HueAdjustment${cap}="${Math.round(m[k].hue)}"`)
    attrs.push(`crs:SaturationAdjustment${cap}="${Math.round(m[k].saturation)}"`)
    attrs.push(`crs:LuminanceAdjustment${cap}="${Math.round(m[k].luminance)}"`)
  }

  const safeName = presetName.replace(/[<>&"]/g, '')

  return `<x:xmpmeta xmlns:x="adobe:ns:meta/" x:xmptk="ICTC Studio Pro v4.2">
  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
    <rdf:Description rdf:about=""
      xmlns:crs="http://ns.adobe.com/camera-raw-settings/1.0/"
      ${attrs.join('\n      ')}>
      <crs:Name>
        <rdf:Alt>
          <rdf:li xml:lang="x-default">${safeName}</rdf:li>
        </rdf:Alt>
      </crs:Name>
      <crs:Group>
        <rdf:Alt>
          <rdf:li xml:lang="x-default">ICTC Studio Pro</rdf:li>
        </rdf:Alt>
      </crs:Group>
${curveBlock('ToneCurvePV2012', edit.grade.curves.rgb)}
${curveBlock('ToneCurvePV2012Red', edit.grade.curves.r)}
${curveBlock('ToneCurvePV2012Green', edit.grade.curves.g)}
${curveBlock('ToneCurvePV2012Blue', edit.grade.curves.b)}
    </rdf:Description>
  </rdf:RDF>
</x:xmpmeta>
`
}
