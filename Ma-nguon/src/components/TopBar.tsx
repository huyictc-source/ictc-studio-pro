import { useRef } from 'react'
import { ACCEPTED_FILE_TYPES } from '../lib/decode'
import { useEditor } from '../state/editorStore'
import { LOCALES, useDict, useLocaleStore } from '../i18n'
import {
  IconAlert,
  IconBrand,
  IconCheck,
  IconCompare,
  IconDownload,
  IconKey,
  IconRedo,
  IconRefresh,
  IconScope,
  IconSidebar,
  IconSparkles,
  IconSplit,
  IconUndo,
} from './icons'
import type { LicenseStatus } from '../types/desktop'

interface TopBarProps {
  onExport: () => void
  onCompareChange: (active: boolean) => void
  comparing: boolean
  splitCompare: boolean
  onSplitCompareChange: (active: boolean) => void
  showClipping: boolean
  onShowClippingChange: (active: boolean) => void
  scopes: boolean
  onScopesChange: (active: boolean) => void
  showLooks: boolean
  onToggleLooks: () => void
  licenseStatus: LicenseStatus | null
  onOpenLicense: () => void
  hasUpdate: boolean
  onOpenUpdate: () => void
  onOpenAiScan: () => void
  onOpenPromptStudio: () => void
  onOpenSharpQuality: () => void
}

export function TopBar({
  onExport,
  onCompareChange,
  comparing,
  splitCompare,
  onSplitCompareChange,
  showClipping,
  onShowClippingChange,
  scopes,
  onScopesChange,
  showLooks,
  onToggleLooks,
  licenseStatus,
  onOpenLicense,
  hasUpdate,
  onOpenUpdate,
  onOpenAiScan,
  onOpenPromptStudio,
  onOpenSharpQuality,
}: TopBarProps) {
  const image = useEditor((s) => s.image)
  const loading = useEditor((s) => s.status === 'loading')
  const undo = useEditor((s) => s.undo)
  const redo = useEditor((s) => s.redo)
  const canUndo = useEditor((s) => s.index > 0)
  const canRedo = useEditor((s) => s.index < s.history.length - 1)
  const inputRef = useRef<HTMLInputElement>(null)
  const t = useDict()
  const locale = useLocaleStore((s) => s.locale)
  const setLocale = useLocaleStore((s) => s.setLocale)

  return (
    <header className="topbar">
      <div className="topbar__brand">
        <button
          type="button"
          className={`btn btn--icon${showLooks ? ' btn--active' : ''}`}
          title={showLooks ? 'Ẩn kho 579 bộ màu' : 'Hiện kho 579 bộ màu'}
          aria-label={showLooks ? 'Ẩn kho 579 bộ màu' : 'Hiện kho 579 bộ màu'}
          aria-pressed={showLooks}
          onClick={onToggleLooks}
        >
          <IconSidebar />
        </button>
        <span className="brand-symbol brand-symbol--svg">
          <IconBrand size={26} />
        </span>
        <span className="topbar__name">
          ICTC <small>STUDIO PRO</small>
        </span>
        <span className="version-badge" title="ICTC Studio Pro v4.4.0">
          v4.4.0
        </span>
        <button
          type="button"
          className={`btn btn--update${hasUpdate ? ' btn--active' : ''}`}
          onClick={onOpenUpdate}
          title={hasUpdate ? 'Có phiên bản mới — bấm để cập nhật' : 'Kiểm tra phiên bản mới nhất'}
        >
          <IconRefresh size={13} />
          <span className="btn--wide-only">{hasUpdate ? 'Có bản mới' : 'Cập nhật'}</span>
          {hasUpdate && <span className="update-dot" aria-hidden="true" />}
        </button>
        <button
          type="button"
          className={`btn${licenseStatus?.activated ? ' btn--active' : ''}`}
          style={{ height: 26, padding: '0 8px', fontSize: 10.5 }}
          onClick={onOpenLicense}
          title={
            licenseStatus?.activated
              ? 'Bản quyền Pro đã kích hoạt — bấm để xem chi tiết'
              : licenseStatus?.trialActive
                ? `Đang dùng thử miễn phí (còn ${licenseStatus.trialDaysLeft} ngày) — bấm để nhập Mã Pro`
                : 'Hết dùng thử — bấm để mua & kích hoạt bản Pro'
          }
        >
          {licenseStatus?.activated ? (
            <>
              <IconCheck size={13} />
              <span>{licenseStatus.license?.plan.toUpperCase()}</span>
            </>
          ) : licenseStatus?.trialActive ? (
            <>
              <IconKey size={13} />
              <span>Dùng thử · {licenseStatus.trialDaysLeft} ngày</span>
            </>
          ) : (
            <>
              <IconKey size={13} />
              <span>Mua Pro</span>
            </>
          )}
        </button>
        {image && <span className="topbar__file">{image.name}</span>}
      </div>

      {/* HEIC files decode through WebAssembly and can take a few seconds. */}
      {loading && (
        <span className="topbar__loading" role="status">
          <span className="spinner" aria-hidden="true" />
          {t.app.opening}
        </span>
      )}

      <div className="topbar__spacer" />

      {image && (
        <>
          <button
            type="button"
            className="btn btn--ai-magic"
            onClick={onOpenAiScan}
            title="AI Quét từng điểm ảnh & lưới 468 điểm khuôn mặt — đề xuất 4 phương án kiểm chứng GPU (Phím tắt A)"
          >
            <IconSparkles size={14} />
            <span>AI Làm đẹp</span>
          </button>

          <button
            type="button"
            className="btn btn--active"
            onClick={onOpenPromptStudio}
            title="Điền Prompt mô tả + Chèn ảnh mẫu tham chiếu + Thư viện 28+ Prompt mẫu chuyên nghiệp"
          >
            <IconSparkles size={14} />
            <span>AI Prompt</span>
          </button>

          <button
            type="button"
            className="btn btn--active"
            onClick={onOpenSharpQuality}
            title="Tăng độ nét chuyên sâu, khử mờ chống viền sáng, làm sạch JPEG & nâng chất lượng HD 2× (Phím tắt Q)"
          >
            <IconSparkles size={14} />
            <span>Tăng nét HD</span>
          </button>

          <div className="topbar__group">
            <button
              className="btn btn--icon"
              onClick={undo}
              disabled={!canUndo}
              title={t.app.undoHint}
              aria-label={t.app.undo}
            >
              <IconUndo />
            </button>
            <button
              className="btn btn--icon"
              onClick={redo}
              disabled={!canRedo}
              title={t.app.redoHint}
              aria-label={t.app.redo}
            >
              <IconRedo />
            </button>
          </div>

          <button
            className={`btn btn--icon${scopes ? ' btn--active' : ''}`}
            onClick={() => onScopesChange(!scopes)}
            aria-pressed={scopes}
            title={scopes ? t.scopes.hide : t.scopes.show}
            aria-label={scopes ? t.scopes.hide : t.scopes.show}
          >
            <IconScope />
          </button>

          <button
            className={`btn${showClipping ? ' btn--active' : ''}`}
            title="Cảnh báo cháy sáng (Đỏ) & mất vùng tối (Xanh) — Phím tắt J"
            aria-label="Cảnh báo cháy sáng"
            aria-pressed={showClipping}
            onClick={() => onShowClippingChange(!showClipping)}
          >
            <IconAlert /> <span className="btn--wide-only">Cháy sáng</span>
          </button>

          <button
            className={`btn${splitCompare ? ' btn--active' : ''}`}
            title="So sánh kéo rèm Trước / Sau (V)"
            aria-label="So sánh kéo rèm Trước / Sau"
            aria-pressed={splitCompare}
            onClick={() => onSplitCompareChange(!splitCompare)}
          >
            <IconSplit /> <span className="btn--wide-only">Trước / Sau</span>
          </button>

          <button
            className={`btn${comparing ? ' btn--active' : ''}`}
            title={t.app.compareHint}
            aria-label={t.app.compareLabel}
            onPointerDown={() => onCompareChange(true)}
            onPointerUp={() => onCompareChange(false)}
            onPointerLeave={() => onCompareChange(false)}
            onPointerCancel={() => onCompareChange(false)}
          >
            <IconCompare />
            <span className="btn--wide-only">{t.app.compare}</span>
          </button>
        </>
      )}

      <button className="btn" onClick={() => inputRef.current?.click()}>
        {t.app.open}
      </button>

      {image && (
        <button className="btn btn--primary" onClick={onExport}>
          <IconDownload />
          <span className="btn--wide-only">{t.app.export}</span>
        </button>
      )}

      <select
        className="language"
        aria-label={t.app.language}
        value={locale}
        onChange={(event) => setLocale(event.target.value as (typeof LOCALES)[number])}
      >
        {LOCALES.map((code) => (
          <option key={code} value={code}>
            {code.toUpperCase()}
          </option>
        ))}
      </select>

      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ACCEPTED_FILE_TYPES}
        hidden
        onChange={(e) => {
          const files = [...(e.target.files??[])]
          if (files.length) window.dispatchEvent(new CustomEvent('sac:files',{detail:files}))
          e.target.value = ''
        }}
      />
    </header>
  )
}
