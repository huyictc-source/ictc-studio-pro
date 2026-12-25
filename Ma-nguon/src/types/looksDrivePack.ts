import { DEFAULT_ADJUSTMENTS, type Adjustments } from './adjustments'
import { defaultGrade, WHEEL_KEYS, type Curve, type Wheels } from './grade'
import { normaliseMixer, type Mixer } from './mixer'
import { normaliseCalibration, type Calibration } from './calibration'
import type { Look } from './looks'
import rawDrivePack from './looksDrivePack.json'

type LookChannels = Partial<Record<'r' | 'g' | 'b', number[][]>>
type LookWheels = Partial<Record<keyof Wheels, Partial<Wheels[keyof Wheels]>>>

interface RawDriveExtra {
  rgb?: number[][]
  channels?: LookChannels
  mixer?: Partial<Mixer>
  calibration?: Partial<Calibration>
  wheels?: LookWheels
}

interface RawDriveLook {
  id: string
  name: string
  family: string
  description: string
  color: string
  a: Partial<Adjustments>
  e?: RawDriveExtra
}

const curve = (pairs: number[][]): Curve => pairs.map(([x, y]) => ({ x, y }))

function hydrateDriveLook(raw: RawDriveLook): Look {
  const grade = defaultGrade()
  const extra = raw.e
  if (extra) {
    if (extra.rgb) grade.curves.rgb = curve(extra.rgb)
    if (extra.channels) {
      for (const k of ['r', 'g', 'b'] as const) {
        if (extra.channels[k]) grade.curves[k] = curve(extra.channels[k]!)
      }
    }
    grade.mixer = normaliseMixer(extra.mixer)
    grade.calibration = normaliseCalibration(extra.calibration)
    if (extra.wheels) {
      for (const key of WHEEL_KEYS) {
        if (extra.wheels[key]) {
          grade.wheels[key] = { ...grade.wheels[key], ...extra.wheels[key] }
        }
      }
    }
  }
  return {
    id: raw.id,
    name: raw.name,
    family: raw.family,
    description: raw.description,
    color: raw.color,
    adjustments: { ...DEFAULT_ADJUSTMENTS, ...raw.a },
    grade,
  }
}

export const LOOKS_DRIVE_PACK: Look[] = (rawDrivePack as RawDriveLook[]).map(hydrateDriveLook)
