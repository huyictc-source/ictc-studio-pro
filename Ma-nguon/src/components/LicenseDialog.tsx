import { useEffect, useState } from 'react'
import type { LicenseStatus } from '../types/desktop'

export function LicenseDialog({
  status,
  onStatusChange,
  onClose,
}: {
  status: LicenseStatus | null
  onStatusChange: (next: LicenseStatus) => void
  onClose: () => void
}) {
  const bridge = window.sacDesktop
  const [keyInput, setKeyInput] = useState(status?.license?.licenseKey ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  useEffect(() => {
    if (status?.license?.licenseKey && !keyInput) {
      setKeyInput(status.license.licenseKey)
    }
  }, [status, keyInput])

  const handleActivate = async () => {
    if (!bridge || !keyInput.trim() || busy) return
    setBusy(true)
    setError(null)
    setInfo(null)
    try {
      const res = await bridge.activateLicense(keyInput)
      if (!res.ok) {
        setError(res.error || 'Kích hoạt thất bại.')
      } else if (res.status) {
        onStatusChange(res.status)
        setInfo(
          res.localOnly
            ? 'Đã lưu mã kích hoạt cục bộ (chưa gắn máy chủ Supabase trong license-config.json).'
            : 'Kích hoạt bản quyền thành công!',
        )
      }
    } finally {
      setBusy(false)
    }
  }

  const handleDeactivate = async () => {
    if (!bridge || busy) return
    setBusy(true)
    setError(null)
    try {
      const next = await bridge.deactivateLicense()
      onStatusChange(next)
      setKeyInput('')
      setInfo('Đã gỡ mã bản quyền khỏi máy này.')
    } finally {
      setBusy(false)
    }
  }

  const locked = Boolean(status?.locked)

  return (
    <div className="backdrop" onClick={() => !locked && !busy && onClose()}>
      <div
        className="dialog ai-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Quản lý Bản quyền ICTC Studio Pro"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dialog__head">Quản lý Bản quyền & Kích hoạt (ICTC Studio Pro)</div>
        <div className="dialog__body ai-form">
          {!bridge ? (
            <p className="ai-note">
              Quản lý bản quyền theo mã máy (HWID) hoạt động trên ứng dụng Windows (<strong>ICTC-Studio-Pro.exe</strong>).
            </p>
          ) : (
            <>
              <div className="ai-path">
                <div>
                  Trạng thái:{' '}
                  <strong>
                    {status?.activated
                      ? `✓ Đã kích hoạt (${status.license?.plan.toUpperCase()})`
                      : status?.serverConfigured
                        ? 'Chưa kích hoạt'
                        : 'Chế độ tự do (Chưa cấu hình máy chủ quản trị)'}
                  </strong>
                </div>
                {status?.activated && status.license && (
                  <div style={{ marginTop: 4 }}>
                    Khách hàng: <strong>{status.license.customerName}</strong>
                    {status.license.studioName ? ` · ${status.license.studioName}` : ''} · Thiết bị:{' '}
                    <strong>
                      {status.license.devicesUsed}/{status.license.maxDevices}
                    </strong>
                  </div>
                )}
                <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span>
                    Mã máy (HWID): <code>{status?.hwid || '—'}</code>
                  </span>
                  {status?.hwid && (
                    <button
                      type="button"
                      className="btn"
                      style={{ height: 22, padding: '0 8px', fontSize: 10 }}
                      onClick={() => {
                        void navigator.clipboard.writeText(status.hwid)
                        setInfo('Đã sao chép Mã máy (HWID).')
                      }}
                    >
                      Copy HWID
                    </button>
                  )}
                </div>
              </div>

              <div className="ai-row">
                <label className="field__label">Nhập Mã Bản Quyền (ICTC-XXXX-XXXX-XXXX)</label>
                <input
                  className="input"
                  placeholder="ICTC-XXXX-XXXX-XXXX"
                  value={keyInput}
                  disabled={busy}
                  onChange={(e) => setKeyInput(e.target.value.toUpperCase())}
                />
              </div>

              <p className="ai-note">
                Quyền riêng tư: Phần mềm chỉ gửi Mã bản quyền, Mã máy ẩn danh (HWID) và thống kê tính năng tới máy chủ quản trị khi bạn cấu hình. <strong>Tuyệt đối không gửi ảnh hoặc tên tệp của bạn.</strong>
              </p>

              {error && <p className="ai-error">{error}</p>}
              {info && <p className="ai-path" style={{ color: '#86efac', borderColor: '#1e5635' }}>{info}</p>}

              <div className="ai-footer">
                {status?.activated && (
                  <button type="button" className="btn" disabled={busy} onClick={() => void handleDeactivate()}>
                    Gỡ mã khỏi máy
                  </button>
                )}
                <div style={{ flex: 1 }} />
                {!locked && (
                  <button type="button" className="btn" disabled={busy} onClick={onClose}>
                    Đóng
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn--primary"
                  disabled={busy || !keyInput.trim()}
                  onClick={() => void handleActivate()}
                >
                  {busy ? 'Đang kiểm tra…' : 'Kích hoạt bản quyền'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
