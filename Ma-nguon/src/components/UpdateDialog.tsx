import { useEffect, useState } from 'react'
import { IconClose, IconDownload, IconRefresh } from './icons'
import { useEditor } from '../state/editorStore'
import { downloadBlob } from '../lib/export'
import type { UpdateCheckResult } from '../types/desktop'

function formatSize(bytes: number): string {
  if (!bytes || bytes <= 0) return ''
  const mb = bytes / (1024 * 1024)
  return `${mb.toFixed(1)} MB`
}

export function UpdateDialog({
  initialResult,
  onResultChange,
  onClose,
}: {
  initialResult: UpdateCheckResult | null
  onResultChange: (res: UpdateCheckResult) => void
  onClose: () => void
}) {
  const image = useEditor((s) => s.image)
  const [result, setResult] = useState<UpdateCheckResult | null>(initialResult)
  const [checking, setChecking] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [confirmSave, setConfirmSave] = useState(false)
  const [progress, setProgress] = useState(0)
  const [downloadMsg, setDownloadMsg] = useState('')
  const [errMsg, setErrMsg] = useState('')

  const runCheck = async () => {
    const bridge = window.sacDesktop
    if (!bridge) {
      setErrMsg('Tính năng kiểm tra cập nhật chỉ hoạt động trên ứng dụng Windows (.exe).')
      return
    }
    setChecking(true)
    setErrMsg('')
    try {
      const res = await bridge.checkForUpdates()
      setResult(res)
      onResultChange(res)
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Không kiểm tra được bản cập nhật.')
    } finally {
      setChecking(false)
    }
  }

  useEffect(() => {
    if (!initialResult) void runCheck()
  }, [])

  useEffect(() => {
    const bridge = window.sacDesktop
    if (!bridge) return
    return bridge.onUpdateProgress((p) => {
      setProgress(p.percent)
      if (p.total > 0) {
        setDownloadMsg(`Đang tải ${formatSize(p.downloaded)} / ${formatSize(p.total)} (${p.percent}%)`)
      } else {
        setDownloadMsg(`Đang tải ${formatSize(p.downloaded)}…`)
      }
    })
  }, [])

  const saveCurrentProject = () => {
    const s = useEditor.getState()
    if (!s.image) return
    const payload = JSON.stringify(
      {
        format: 'sac-recipe',
        version: 1,
        adjustments: s.edit.adjustments,
        grade: { ...s.edit.grade, secondaries: [] },
      },
      null,
      2,
    )
    downloadBlob(
      new Blob([payload], { type: 'application/json' }),
      `${s.image.name}.ictc.json`,
    )
  }

  const startDownloadAndInstall = async (shouldSaveFirst: boolean) => {
    const bridge = window.sacDesktop
    if (!bridge || !result) return
    setConfirmSave(false)
    if (shouldSaveFirst) {
      saveCurrentProject()
      await new Promise((r) => setTimeout(r, 450))
    }
    setDownloading(true)
    setProgress(0)
    setErrMsg('')
    setDownloadMsg('Đang kết nối máy chủ cập nhật…')
    try {
      await bridge.downloadAndInstallUpdate({
        downloadUrl: result.downloadUrl,
        assetApiUrl: result.assetApiUrl,
        assetName: result.assetName,
        assetSize: result.assetSize,
        quitAfterLaunch: true,
      })
      setDownloadMsg('Đã tải xong! Đang đóng ứng dụng và khởi chạy trình cài đặt mới…')
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Tải bộ cài thất bại.')
      setDownloading(false)
    }
  }

  const handleInstallClick = () => {
    if (image) {
      setConfirmSave(true)
    } else {
      void startDownloadAndInstall(false)
    }
  }

  return (
    <div className="backdrop" onClick={() => !downloading && onClose()}>
      <div
        className="dialog ai-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Cập nhật ICTC Studio Pro"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dialog__head">
          <span>Cập Nhật Phiên Bản · ICTC Studio Pro</span>
          <button
            type="button"
            className="btn btn--icon"
            disabled={downloading}
            onClick={onClose}
            aria-label="Đóng"
          >
            <IconClose />
          </button>
        </div>

        <div className="dialog__body ai-form">
          <div className="ai-path">
            Phiên bản hiện tại: <strong>v{result?.currentVersion ?? '4.3.0'}</strong>
          </div>

          {checking && <p className="ai-note">Đang kiểm tra phiên bản mới nhất từ máy chủ ICTC…</p>}

          {!checking && result?.ok && result.hasUpdate && !confirmSave && (
            <div className="lumato-tool-box">
              <strong style={{ display: 'block', fontSize: 13, marginBottom: 4, color: 'var(--text)' }}>
                Có bản cập nhật mới: v{result.latestVersion}
                {result.assetSize ? ` (${formatSize(result.assetSize)})` : ''}
              </strong>
              <p className="ai-note" style={{ whiteSpace: 'pre-wrap', maxHeight: 160, overflow: 'auto' }}>
                {result.notes || 'Bản nâng cấp mới với cải tiến giao diện, màu sắc và hiệu năng.'}
              </p>
            </div>
          )}

          {confirmSave && result?.ok && (
            <div className="lumato-tool-box" style={{ borderColor: 'var(--accent)' }}>
              <strong style={{ display: 'block', fontSize: 13, marginBottom: 6, color: 'var(--text)' }}>
                Lưu dự án trước khi đóng ứng dụng & cập nhật?
              </strong>
              <p className="ai-note" style={{ marginBottom: 12 }}>
                Bạn đang mở ảnh <strong>{image?.name}</strong>. Ứng dụng sẽ tự động đóng lại để cài đặt phiên bản{' '}
                <strong>v{result.latestVersion}</strong>. Bạn có muốn lưu công thức chỉnh sửa (.ictc.json) trước khi cập nhật không?
              </p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() => void startDownloadAndInstall(true)}
                >
                  Lưu dự án & Cập nhật ngay
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => void startDownloadAndInstall(false)}
                >
                  Không lưu, Đóng & Cập nhật
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => setConfirmSave(false)}
                >
                  Hủy
                </button>
              </div>
            </div>
          )}

          {!checking && result?.ok && !result.hasUpdate && (
            <p className="ai-note" style={{ color: '#86efac' }}>
              Bạn đang sử dụng phiên bản mới nhất (v{result.currentVersion}).
            </p>
          )}

          {!checking && result && !result.ok && (
            <p className="ai-error" style={{ marginTop: 0 }}>
              {result.error}
            </p>
          )}

          {errMsg && (
            <p className="ai-error" style={{ marginTop: 0 }}>
              {errMsg}
            </p>
          )}

          {downloading && (
            <div className="ai-progress">
              <div className="ai-progress__bar" style={{ width: `${progress}%` }} />
              <span>{downloadMsg}</span>
            </div>
          )}

          {!confirmSave && (
            <div className="ai-footer" style={{ marginTop: 4 }}>
              <button type="button" className="btn" onClick={runCheck} disabled={checking || downloading}>
                <IconRefresh size={14} /> Kiểm tra lại
              </button>
              {result?.ok && result.hasUpdate && (result.downloadUrl || result.assetApiUrl) && (
                <button
                  type="button"
                  className="btn btn--primary"
                  style={{ marginLeft: 'auto' }}
                  onClick={handleInstallClick}
                  disabled={downloading}
                >
                  <IconDownload size={14} /> Tải & Cài đặt ngay
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
