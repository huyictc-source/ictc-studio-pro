/**
 * Camera Calibration — RGB Primary Hue & Saturation shifts (Lightroom-style).
 *
 * Rotating the R, G and B primaries in linear/gamma space shifts every mixed
 * colour smoothly in a way per-channel HSL cannot replicate, which is the
 * foundation of cinematic Teal & Orange, Kodak Portra and film-stock grades.
 */
export interface Calibration {
  redHue: number // -100..100
  redSat: number // -100..100
  greenHue: number // -100..100
  greenSat: number // -100..100
  blueHue: number // -100..100
  blueSat: number // -100..100
}

export type CalibrationKey = keyof Calibration

export const CALIBRATION_KEYS: CalibrationKey[] = [
  'redHue',
  'redSat',
  'greenHue',
  'greenSat',
  'blueHue',
  'blueSat',
]

export function defaultCalibration(): Calibration {
  return {
    redHue: 0,
    redSat: 0,
    greenHue: 0,
    greenSat: 0,
    blueHue: 0,
    blueSat: 0,
  }
}

export function normaliseCalibration(value?: Partial<Calibration>): Calibration {
  return {
    redHue: value?.redHue ?? 0,
    redSat: value?.redSat ?? 0,
    greenHue: value?.greenHue ?? 0,
    greenSat: value?.greenSat ?? 0,
    blueHue: value?.blueHue ?? 0,
    blueSat: value?.blueSat ?? 0,
  }
}

export function isNeutralCalibration(value?: Calibration): boolean {
  if (!value) return true
  return CALIBRATION_KEYS.every((k) => (value[k] ?? 0) === 0)
}

export function sameCalibration(a?: Calibration, b?: Calibration): boolean {
  const ca = normaliseCalibration(a)
  const cb = normaliseCalibration(b)
  return CALIBRATION_KEYS.every((k) => ca[k] === cb[k])
}
