import { useEffect, useState } from 'react'
import type { AdjustmentKey } from '../types/adjustments'
import {
  connectMidiController,
  getMidiMappings,
  resetMidiMappings,
  setMidiLearnTarget,
  subscribeMidi,
  type MidiControllerState,
  type MidiMapping,
} from '../lib/midiController'
import { IconClose } from './icons'

export function MidiDialog({ onClose }: { onClose: () => void }) {
  const [midi, setMidi] = useState<MidiControllerState>({
    supported: true,
    connected: false,
    devices: [],
    lastCc: null,
  })
  const [mappings, setMappings] = useState<MidiMapping[]>(getMidiMappings)
  const [learning, setLearning] = useState<AdjustmentKey | null>(null)

  useEffect(() => {
    const unsub = subscribeMidi((st) => {
      setMidi(st)
      setMappings(getMidiMappings())
      if (learning) setLearning(null)
    })
    void connectMidiController()
    return () => {
      setMidiLearnTarget(null)
      unsub()
    }
  }, [])

  const startLearn = (target: AdjustmentKey) => {
    if (learning === target) {
      setLearning(null)
      setMidiLearnTarget(null)
    } else {
      setLearning(target)
      setMidiLearnTarget(target)
    }
  }

  return (
    <div className="backdrop" onClick={onClose}>
      <div
        className="dialog ai-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Bàn Chỉnh Màu Vật Lý MIDI"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dialog__head">
          <span>Bàn Chỉnh Màu Vật Lý MIDI (Behringer / Loupedeck / Korg / Akai)</span>
          <button type="button" className="btn btn--icon" onClick={onClose} aria-label="Đóng">
            <IconClose />
          </button>
        </div>

        <div className="dialog__body ai-form">
          <div className="ai-path">
            <div>
              Trạng thái:{' '}
              <strong>
                {midi.devices.length > 0
                  ? `✓ Đã kết nối ${midi.devices.length} thiết bị: ${midi.devices.join(', ')}`
                  : midi.connected
                    ? 'Đã bật Web MIDI — Hãy cắm bàn MIDI USB vào máy tính'
                    : 'Đang chờ kết nối MIDI…'}
              </strong>
            </div>
            {midi.lastCc && (
              <div style={{ marginTop: 4, fontSize: 11.5, color: '#93c5fd' }}>
                Tín hiệu gần nhất: <code>CC #{midi.lastCc.cc}</code> · Giá trị: <code>{midi.lastCc.value}/127</code>
              </div>
            )}
          </div>

          {midi.error && <p className="ai-error">{midi.error}</p>}

          <div style={{ maxHeight: 300, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
            {mappings.map((m) => {
              const isLearning = learning === m.target
              return (
                <div
                  key={m.target}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 80px 110px',
                    alignItems: 'center',
                    gap: 8,
                    padding: '6px 10px',
                    borderRadius: 6,
                    background: 'var(--bg)',
                    border: '1px solid var(--border)',
                    fontSize: 12,
                  }}
                >
                  <strong>{m.label}</strong>
                  <code style={{ color: '#93c5fd' }}>CC #{m.cc}</code>
                  <button
                    type="button"
                    className={`btn${isLearning ? ' btn--active' : ''}`}
                    style={{ height: 24, fontSize: 11 }}
                    onClick={() => startLearn(m.target)}
                  >
                    {isLearning ? 'Xoay núm…' : 'Học núm'}
                  </button>
                </div>
              )
            })}
          </div>

          <p className="ai-note">
            Bấm <strong>Học núm</strong> rồi xoay núm/thanh trượt vật lý trên bàn MIDI để gán nhanh. Thiết lập được tự động lưu cho các phiên sau.
          </p>

          <div className="ai-footer">
            <button
              type="button"
              className="btn"
              onClick={() => {
                setMappings(resetMidiMappings())
                setLearning(null)
                setMidiLearnTarget(null)
              }}
            >
              Khôi phục mặc định
            </button>
            <div style={{ flex: 1 }} />
            <button type="button" className="btn" onClick={() => void connectMidiController()}>
              Quét lại thiết bị
            </button>
            <button type="button" className="btn btn--primary" onClick={onClose}>
              Xong
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
