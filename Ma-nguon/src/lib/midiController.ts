import { ADJUSTMENT_SPECS, type AdjustmentKey } from '../types/adjustments'
import { useEditor } from '../state/editorStore'

/**
 * Hardware MIDI Color Grading Controller (RAWmakase-inspired, Web MIDI API).
 *
 * Maps physical MIDI CC knobs/faders (e.g. Behringer X-Touch Mini, Loupedeck,
 * Korg nanoKONTROL, Akai LPD8) directly to ICTC Studio Pro adjustments with
 * live MIDI Learn and localStorage persistence. Zero external dependencies.
 */

export interface MidiMapping {
  cc: number
  target: AdjustmentKey
  label: string
}

const STORAGE_KEY = 'ictc-midi-mappings-v1'

export const DEFAULT_MIDI_MAPPINGS: MidiMapping[] = [
  { cc: 1, target: 'exposure', label: 'Phơi sáng (EV)' },
  { cc: 2, target: 'contrast', label: 'Tương phản' },
  { cc: 3, target: 'highlights', label: 'Vùng sáng' },
  { cc: 4, target: 'shadows', label: 'Vùng tối' },
  { cc: 5, target: 'temperature', label: 'Nhiệt độ màu' },
  { cc: 6, target: 'tint', label: 'Sắc độ (Tint)' },
  { cc: 7, target: 'vibrance', label: 'Độ tươi màu' },
  { cc: 8, target: 'saturation', label: 'Độ bão hòa' },
  { cc: 9, target: 'skinSmooth', label: 'Mịn da' },
  { cc: 10, target: 'clarity', label: 'Độ nổi khối' },
]

export function loadMidiMappings(): MidiMapping[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_MIDI_MAPPINGS.map((m) => ({ ...m }))
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_MIDI_MAPPINGS.map((m) => ({ ...m }))
    return parsed
  } catch {
    return DEFAULT_MIDI_MAPPINGS.map((m) => ({ ...m }))
  }
}

export function saveMidiMappings(mappings: MidiMapping[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(mappings))
  } catch {
    /* storage unavailable */
  }
}

/** Converts a 7-bit MIDI CC value (0..127) onto an adjustment slider's min..max range. */
export function midiValueToAdjustment(target: AdjustmentKey, ccValue: number): number {
  const spec = ADJUSTMENT_SPECS.find((s) => s.key === target)
  if (!spec) return 0
  const norm = Math.max(0, Math.min(1, ccValue / 127))
  // Keep exposure comfortable on physical knobs (-2.5..+2.5 EV instead of -5..+5)
  const min = target === 'exposure' ? -2.5 : spec.min
  const max = target === 'exposure' ? 2.5 : spec.max
  const raw = min + norm * (max - min)
  const snapped = Math.round(raw / spec.step) * spec.step
  return Number(snapped.toFixed(spec.decimals ?? 0))
}

export interface MidiControllerState {
  supported: boolean
  connected: boolean
  devices: string[]
  lastCc: { cc: number; value: number } | null
  error?: string
}

type MidiListener = (state: MidiControllerState) => void

let access: MIDIAccess | null = null
let mappings: MidiMapping[] = loadMidiMappings()
let learningTarget: AdjustmentKey | null = null
let commitTimer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<MidiListener>()

let currentState: MidiControllerState = {
  supported: typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function',
  connected: false,
  devices: [],
  lastCc: null,
}

function emit() {
  for (const fn of listeners) fn({ ...currentState })
}

export function subscribeMidi(fn: MidiListener): () => void {
  listeners.add(fn)
  fn({ ...currentState })
  return () => listeners.delete(fn)
}

export function getMidiMappings(): MidiMapping[] {
  return mappings.map((m) => ({ ...m }))
}

export function setMidiLearnTarget(target: AdjustmentKey | null): void {
  learningTarget = target
}

export function updateMidiMapping(target: AdjustmentKey, cc: number): MidiMapping[] {
  mappings = mappings.map((m) => (m.target === target ? { ...m, cc } : m))
  saveMidiMappings(mappings)
  return getMidiMappings()
}

export function resetMidiMappings(): MidiMapping[] {
  mappings = DEFAULT_MIDI_MAPPINGS.map((m) => ({ ...m }))
  saveMidiMappings(mappings)
  return getMidiMappings()
}

function handleMidiMessage(event: MIDIMessageEvent): void {
  const data = event.data
  if (!data || data.length < 3) return
  const status = data[0] & 0xf0
  if (status !== 0xb0) return // Control Change (CC)
  const cc = data[1]
  const val = data[2]
  currentState = { ...currentState, lastCc: { cc, value: val } }

  if (learningTarget) {
    updateMidiMapping(learningTarget, cc)
    learningTarget = null
    emit()
    return
  }

  const hit = mappings.find((m) => m.cc === cc)
  if (hit && useEditor.getState().image) {
    const store = useEditor.getState()
    store.startEdit()
    store.setAdjustment(hit.target, midiValueToAdjustment(hit.target, val))
    clearTimeout(commitTimer)
    commitTimer = setTimeout(() => {
      useEditor.getState().endEdit()
    }, 350)
  }
  emit()
}

function refreshDevices() {
  if (!access) return
  const names: string[] = []
  access.inputs.forEach((input) => {
    names.push(input.name || input.manufacturer || 'Thiết bị MIDI')
    input.onmidimessage = handleMidiMessage
  })
  currentState = {
    ...currentState,
    connected: true,
    devices: names,
    error: undefined,
  }
  emit()
}

export async function connectMidiController(): Promise<MidiControllerState> {
  if (typeof navigator === 'undefined' || typeof navigator.requestMIDIAccess !== 'function') {
    currentState = {
      ...currentState,
      supported: false,
      connected: false,
      error: 'Trình duyệt hoặc hệ thống hiện tại chưa hỗ trợ Web MIDI API.',
    }
    emit()
    return currentState
  }
  try {
    access = await navigator.requestMIDIAccess({ sysex: false })
    access.onstatechange = () => refreshDevices()
    refreshDevices()
    return currentState
  } catch (err) {
    currentState = {
      ...currentState,
      connected: false,
      error: err instanceof Error ? err.message : 'Không thể kết nối bàn chỉnh màu MIDI.',
    }
    emit()
    return currentState
  }
}
