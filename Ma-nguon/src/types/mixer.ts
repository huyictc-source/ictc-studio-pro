export const MIX_COLORS = ['red','orange','yellow','green','aqua','blue','purple','magenta'] as const
export type MixColor = typeof MIX_COLORS[number]
export type MixValue = { hue:number; saturation:number; luminance:number }
export type Mixer = Record<MixColor,MixValue>
export function defaultMixer():Mixer {
  return Object.fromEntries(MIX_COLORS.map(k=>[k,{hue:0,saturation:0,luminance:0}])) as Mixer
}
export function normaliseMixer(m?:Partial<Mixer>):Mixer {
  return Object.fromEntries(MIX_COLORS.map(k=>[k,{...defaultMixer()[k],...m?.[k]}])) as Mixer
}
