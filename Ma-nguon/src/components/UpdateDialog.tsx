import { useEffect, useState } from 'react'
import { IconClose, IconDownload, IconRefresh } from './icons'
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
  const [result, setResult] = useState<UpdateCheckResult | null>(initialResult)
  const [checking, setChecking] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [downloadMsg, setDownloadMsg] = useState('')
  const [errMsg, setErrMsg] = useState('')

  const runCheck = async () => {
    const bridge = window.sacDesktop
    if (!bridge) {
      setErrMsg('Tính năng kiểm tra cập nhật chỉ hoạt động trên bản Desktop Windows (.exe).')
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

  const handleDownload = async () => {
    const bridge = window.sacDesktop
    if (!bridge || !result) return
    setDownloading(true)
    setProgress(0)
    setErrMsg('')
    setDownloadMsg('Đang kết nối máy chủ tải bộ cài…')
    try {
      await bridge.downloadAndInstallUpdate({
        downloadUrl: result.downloadUrl,
        assetApiUrl: result.assetApiUrl,
        assetName: result.assetName,
        assetSize: result.assetSize,
      })
      setDownloadMsg('Đã tải xong và khởi chạy bộ cài đặt mới!')
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Tải bộ cài thất bại.')
    } finally {
      setDownloading(false)
    }
  }

  const handleOpenReleases = async () => {
    const bridge = window.sacDesktop
    if (bridge) {
      await bridge.openReleasesPage(result?.releaseUrl)
    } else if (result?.releaseUrl) {
      window.open(result.releaseUrl, '_blank', 'noopener,noreferrer')
    }
  }

  return (
    <div className="backdrop" onClick={onClose}>
      <div
        className="dialog ai-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Cập nhật ICTC Studio Pro"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dialog__head">
          <span>Cập Nhật Phiên Bản · ICTC Studio Pro</span>
          <button type="button" className="btn btn--icon" onClick={onClose} aria-label="Đóng">
            <IconClose />
          </button>
        </div>

        <div className="dialog__body ai-form">
          <div className="ai-path">
            Phiên bản hiện tại: <strong>v{result?.currentVersion ?? '2.0.0'}</strong>
            {result?.repo && (
              <>
                {' '}· Kho nguồn: <code>{result.repo}</code>
              </>
            )}
          </div>

          {checking && <p className="ai-note">Đang kiểm tra bản phát hành mới nhất từ GitHub Releases…</p>}

          {!checking && result?.ok && result.hasUpdate && (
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

          <div className="ai-footer" style={{ marginTop: 4 }}>
            <button type="button" className="btn" onClick={runCheck} disabled={checking || downloading}>
              <IconRefresh size={14} /> Kiểm tra lại
            </button>
            <button type="button" className="btn" onClick={handleOpenReleases} disabled={downloading}>
              Mở GitHub Releases
            </button>
            {result?.ok && result.hasUpdate && (result.downloadUrl || result.assetApiUrl) && (
              <button
                type="button"
                className="btn btn--primary"
                style={{ marginLeft: 'auto' }}
                onClick={handleDownload}
                disabled={downloading}
              >
                <IconDownload size={14} /> Tải & Cài đặt ngay
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
