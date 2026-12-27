import type { Look } from '../types/looks'
import { DEFAULT_ADJUSTMENTS } from '../types/adjustments'
import { defaultGrade } from '../types/grade'

const STORAGE_KEY = 'ictc-user-presets-v1'
const PURGE_FLAG_KEY = 'ictc-purged-user-presets-v441'

export function loadUserLooks(): Look[] {
  try {
    if (!localStorage.getItem(PURGE_FLAG_KEY)) {
      localStorage.removeItem(STORAGE_KEY)
      localStorage.setItem(PURGE_FLAG_KEY, '1')
      return []
    }
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((item) => item && typeof item.id === 'string' && typeof item.name === 'string')
      .map((item) => ({
        id: item.id,
        name: item.name,
        family: 'Của tôi',
        description: String(item.description || 'Bộ màu cá nhân đã lưu'),
        color: String(item.color || '#7c3aed'),
        adjustments: { ...DEFAULT_ADJUSTMENTS, ...(item.adjustments ?? {}) },
        grade: { ...defaultGrade(), ...(item.grade ?? {}), secondaries: [] },
      }))
  } catch {
    return []
  }
}

export function saveUserLooks(looks: Look[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(looks))
  } catch {
    /* ignore storage quota errors */
  }
}

export function serializeUserPack(looks: Look[]): string {
  return JSON.stringify(
    {
      format: 'ictc-preset-pack',
      version: 1,
      exportedAt: new Date().toISOString(),
      presets: looks,
    },
    null,
    2,
  )
}

export function parseUserPack(text: string): Look[] {
  const data = JSON.parse(text)
  const list = Array.isArray(data) ? data : Array.isArray(data?.presets) ? data.presets : null
  if (!list) throw new Error('Tệp không phải gói bộ màu ICTC (.ictc-pack.json).')
  return list
    .filter((item: unknown): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item: Record<string, unknown>, i: number) => ({
      id: `user-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      name: String(item.name || `Bộ màu ${i + 1}`),
      family: 'Của tôi',
      description: String(item.description || 'Bộ màu nhập từ gói cá nhân'),
      color: String(item.color || '#7c3aed'),
      adjustments: {
        ...DEFAULT_ADJUSTMENTS,
        ...((item.adjustments as Record<string, number>) ?? {}),
      },
      grade: {
        ...defaultGrade(),
        ...((item.grade as Record<string, unknown>) ?? {}),
        secondaries: [],
      },
    }))
}
