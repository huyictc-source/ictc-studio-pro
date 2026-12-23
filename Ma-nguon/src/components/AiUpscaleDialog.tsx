import { useCallback, useEffect, useState } from 'react'
import { useEditor } from '../state/editorStore'
import { freshEdit } from '../types/edit'
import { renderToBlob } from '../lib/export'
import type { AiStatus } from '../types/desktop'

function modelLabel(id: string): string {
  const lower = id.toLowerCase()
  if (lower === 'realesrgan-x4plus') return 'Real-ESRGAN x4+ · Ảnh thật & Phục chế sắc nét'
  if (lower === 'realesrgan-x4plus-anime') return 'Real-ESRGAN Anime · Tranh vẽ & Đồ họa'
  if (lower.includes('animevideov3')) return `${id} · Tốc độ cao`
  if (lower.includes('ultrasharp')) return `${id} · Siêu nét chi tiết`
  if (lower.includes('remacri')) return `${id} · Chân dung & Kết cấu tự nhiên`
  return id
}

export function AiUpscaleDialog({ onClose }: { onClose: () => void }) {
  const image = useEditor((s) => s.image)
  const bridge = window.sacDesktop

  const [status, setStatus] = useState<AiStatus | null>(null)
  const [scale, setScale] = useState<2 | 4>(2)
  const [model, setModel] = useState('')
  const [tileSize, setTileSize] = useState<0 | 100 | 200 | 400>(0)
  const [keepEdits, setKeepEdits] = useState(true)
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    if (!bridge) return
    setError(null)
    try {
      const next = await bridge.getAiStatus()
      setStatus(next)
      setModel((cur) => (next.models.includes(cur) ? cur : (next.models[0] ?? '')))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không kiểm tra được bộ AI.')
    }
  }, [bridge])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    if (!bridge) return
    return bridge.onAiProgress(({ percent }) => setProgress(Math.round(percent)))
  }, [bridge])

  const run = async () => {
    if (!bridge || !image || !model || running) return
    setRunning(true)
    setProgress(2)
    setError(null)

    const currentState = useEditor.getState()
    const savedAdjustments = structuredClone(currentState.edit.adjustments)
    const savedGrade = structuredClone(currentState.edit.grade)

    try {
      const sourceEdit = keepEdits
        ? freshEdit(image.bitmap.width, image.bitmap.height)
        : currentState.edit
      const pngBlob = await renderToBlob(image.bitmap, sourceEdit, {
        format: 'image/png',
        quality: 1,
        maxEdge: null,
        colorSpace: 'srgb',
      })
      const inputBytes = new Uint8Array(await pngBlob.arrayBuffer())
      const result = await bridge.runAiUpscale({
        bytes: inputBytes,
        scale,
        model,
        tileSize,
      })

      const outArray = new Uint8Array(result.bytes)
      const outFile = new File([outArray], `${image.name}-AI-${scale}x.png`, {
        type: 'image/png',
      })
      await useEditor.getState().openFile(outFile)

      if (keepEdits) {
        useEditor.getState().commit(
          { adjustments: savedAdjustments, grade: savedGrade },
          { kind: 'text', text: `Phóng lớn AI ${scale}x (${model})` },
        )
      }

      useEditor.getState().notify({
        kind: 'info',
        message: `Đã phóng lớn & phục chế ảnh ${scale}x bằng AI (${model}) hoàn toàn tại máy.`,
      })
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Xử lý AI thất bại.')
    } finally {
      setRunning(false)
      setProgress(0)
    }
  }

  const cancel = async () => {
    if (running && bridge) {
      await bridge.cancelAiUpscale()
    } else {
      onClose()
    }
  }

  const targetW = image ? image.bitmap.width * scale : 0
  const targetH = image ? image.bitmap.height * scale : 0

  return (
    <div className="backdrop" onClick={() => !running && onClose()}>
      <div
        className="dialog ai-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Phóng lớn & Phục chế AI (Vulkan NCNN)"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dialog__head">✦ Phóng lớn & Phục chế AI (Vulkan NCNN)</div>
        <div className="dialog__body">
          {!bridge ? (
            <p className="ai-note">
              Tính năng AI cục bộ chạy trên phiên bản ứng dụng Windows (<strong>SAC-Studio.exe</strong>) để gọi trực tiếp GPU Vulkan.
            </p>
          ) : !status ? (
            <p className="ai-note">Đang kiểm tra bộ xử lý AI tại máy…</p>
          ) : !status.ready ? (
            <div className="ai-setup">
              <p>
                <strong>Chưa cài gói lõi AI Vulkan NCNN</strong> (chạy 100% offline trên mọi GPU NVIDIA/AMD/Intel, không cần Python hay mạng).
              </p>
              <ol className="ai-steps">
                <li>
                  Tải bản Windows chính thức <code>realesrgan-ncnn-vulkan</code> (giấy phép BSD/MIT) từ GitHub <strong>xinntao/Real-ESRGAN</strong>.
                </li>
                <li>
                  Giải nén file <code>realesrgan-ncnn-vulkan.exe</code> vào thư mục <code>ai-engine\</code> và các cặp model <code>.param</code> / <code>.bin</code> vào <code>ai-engine\models\</code>.
                </li>
                <li>Bấm <strong>Quét lại</strong> để kích hoạt ngay.</li>
              </ol>
              <p className="ai-path">
                Trạng thái: {status.hasBinary ? `✓ Đã có ${status.binaryName}` : '✗ Chưa có realesrgan-ncnn-vulkan.exe'} ·{' '}
                {status.models.length > 0 ? `✓ ${status.models.length} mô hình` : '✗ Chưa có mô hình (.param + .bin)'}
              </p>
              <div className="ai-actions">
                <button className="btn btn--primary" onClick={() => void bridge.openAiFolder()}>
                  Mở thư mục ai-engine
                </button>
                <button className="btn" onClick={() => void refresh()}>
                  Quét lại
                </button>
              </div>
            </div>
          ) : (
            <div className="ai-form">
              <div className="ai-row">
                <label className="field__label">Mô hình AI ({status.models.length} sẵn sàng)</label>
                <select
                  className="input"
                  value={model}
                  disabled={running}
                  onChange={(e) => setModel(e.target.value)}
                >
                  {status.models.map((m) => (
                    <option key={m} value={m}>
                      {modelLabel(m)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="ai-row">
                <label className="field__label">Tỷ lệ phóng lớn</label>
                <div className="segmented">
                  <button
                    type="button"
                    aria-pressed={scale === 2}
                    disabled={running}
                    onClick={() => setScale(2)}
                  >
                    2× ({image ? `${image.bitmap.width * 2}×${image.bitmap.height * 2}` : ''})
                  </button>
                  <button
                    type="button"
                    aria-pressed={scale === 4}
                    disabled={running}
                    onClick={() => setScale(4)}
                  >
                    4× ({image ? `${image.bitmap.width * 4}×${image.bitmap.height * 4}` : ''})
                  </button>
                </div>
              </div>

              <div className="ai-row">
                <label className="field__label">Quản lý bộ nhớ GPU (Tile Size)</label>
                <select
                  className="input"
                  value={tileSize}
                  disabled={running}
                  onChange={(e) => setTileSize(Number(e.target.value) as 0 | 100 | 200 | 400)}
                >
                  <option value={0}>Tự động (Nhanh nhất)</option>
                  <option value={400}>400 px (GPU 4–8 GB VRAM)</option>
                  <option value={200}>200 px (GPU 2 GB / Laptop)</option>
                  <option value={100}>100 px (An toàn cho máy yếu)</option>
                </select>
              </div>

              <label className="ai-check">
                <input
                  type="checkbox"
                  checked={keepEdits}
                  disabled={running}
                  onChange={(e) => setKeepEdits(e.target.checked)}
                />
                <span>Phóng lớn từ ảnh gốc và giữ nguyên công thức màu đang chỉnh</span>
              </label>

              {image && (
                <p className="ai-note">
                  Đầu ra dự kiến: <strong>{targetW} × {targetH} px</strong> · Xử lý tại máy qua {status.binaryName}.
                </p>
              )}

              {running && (
                <div className="ai-progress">
                  <div className="ai-progress__bar" style={{ width: `${Math.max(4, progress)}%` }} />
                  <span>Đang phóng lớn & tái tạo chi tiết… {progress}%</span>
                </div>
              )}
            </div>
          )}

          {error && <p className="ai-error">{error}</p>}

          <div className="ai-footer">
            {status?.ready && !running && (
              <button className="btn" onClick={() => void bridge?.openAiFolder()}>
                Thêm model (.param/.bin)
              </button>
            )}
            <div style={{ flex: 1 }} />
            <button className="btn" onClick={() => void cancel()}>
              {running ? 'Hủy chạy AI' : 'Đóng'}
            </button>
            {status?.ready && (
              <button
                className="btn btn--primary"
                disabled={running || !image || !model}
                onClick={() => void run()}
              >
                {running ? `Đang chạy ${progress}%` : `Bắt đầu phóng lớn ${scale}×`}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
