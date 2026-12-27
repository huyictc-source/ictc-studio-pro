import { useCallback, useEffect, useRef, useState } from 'react'
import { AdjustmentsPanel } from './components/AdjustmentsPanel'
import { PortraitPanel } from './components/PortraitPanel'
import { BackgroundPanel } from './components/BackgroundPanel'
import { GradePanel } from './components/GradePanel'
import { GeometryPanel } from './components/GeometryPanel'
import { HistoryPanel } from './components/HistoryPanel'
import { CanvasView } from './components/CanvasView'
import { Dropzone } from './components/Dropzone'
import { ExportDialog } from './components/ExportDialog'
import { AiUpscaleDialog } from './components/AiUpscaleDialog'
import { IdPhotoDialog } from './components/IdPhotoDialog'
import { RetouchDialog } from './components/RetouchDialog'
import { FaceAiDialog } from './components/FaceAiDialog'
import { SkyReplaceDialog } from './components/SkyReplaceDialog'
import { BokehDialog } from './components/BokehDialog'
import { RelightDialog } from './components/RelightDialog'
import { BodyShapeDialog } from './components/BodyShapeDialog'
import { OverlayDialog } from './components/OverlayDialog'
import { TemplatesDialog } from './components/TemplatesDialog'
import { LicenseDialog } from './components/LicenseDialog'
import { UpdateDialog } from './components/UpdateDialog'
import { AiScanOverlay } from './components/AiScanOverlay'
import { PromptStudioDialog } from './components/PromptStudioDialog'
import { FoneoToolsDialog } from './components/FoneoToolsDialog'
import { SharpQualityDialog } from './components/SharpQualityDialog'
import { NegativeLabDialog } from './components/NegativeLabDialog'
import { MidiDialog } from './components/MidiDialog'
import { TopBar } from './components/TopBar'
import type { LicenseStatus, UpdateCheckResult } from './types/desktop'
import {
  IconClock,
  IconClose,
  IconCrop,
  IconCurve,
  IconLayers,
  IconSliders,
  IconUser,
} from './components/icons'
import { useEditor } from './state/editorStore'
import { useDict } from './i18n'
import { LooksPanel } from './components/LooksPanel'
import { Library } from './components/Library'
import { Workflow } from './components/Workflow'
import { importExternalPresetFiles, isPresetFile } from './lib/presetImport'
import { blendLook } from './types/looks'
import { cloneGrade } from './types/grade'

type StudioTab = 'adjust' | 'portrait' | 'background' | 'color' | 'crop' | 'history'

const TAB_TITLES: Record<StudioTab, string> = {
  adjust: 'Chỉnh Màu & Ánh Sáng',
  portrait: 'Chân Dung & Da Studio',
  background: 'Tách Nền, Ảnh Thẻ & AI',
  color: 'Phối Màu Chuyên Sâu',
  crop: 'Cắt Khung & Xoay Ảnh',
  history: 'Lịch Sử Chỉnh Sửa',
}

export default function App() {
  const image = useEditor((s) => s.image)
  const notice = useEditor((s) => s.notice)
  const notify = useEditor((s) => s.notify)
  const openFile = useEditor((s) => s.openFile)
  const undo = useEditor((s) => s.undo)
  const redo = useEditor((s) => s.redo)
  const restoreSession = useEditor((s) => s.restoreSession)

  const [exporting, setExporting] = useState(false)
  const [aiOpen, setAiOpen] = useState(false)
  const [promptStudioOpen, setPromptStudioOpen] = useState(false)
  const [foneoOpen, setFoneoOpen] = useState(false)
  const [idOpen, setIdOpen] = useState(false)
  const [skyOpen, setSkyOpen] = useState(false)
  const [bokehOpen, setBokehOpen] = useState(false)
  const [relightOpen, setRelightOpen] = useState(false)
  const [bodyOpen, setBodyOpen] = useState(false)
  const [overlayOpen, setOverlayOpen] = useState(false)
  const [tplOpen, setTplOpen] = useState(false)
  const [faceAiOpen, setFaceAiOpen] = useState(false)
  const [aiScanOpen, setAiScanOpen] = useState(false)
  const [sharpOpen, setSharpOpen] = useState(false)
  const [negLabOpen, setNegLabOpen] = useState(false)
  const [midiOpen, setMidiOpen] = useState(false)
  const [retouchOpen, setRetouchOpen] = useState(false)
  const [licenseOpen, setLicenseOpen] = useState(false)
  const [licenseStatus, setLicenseStatus] = useState<LicenseStatus | null>(null)
  const [updateOpen, setUpdateOpen] = useState(false)
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null)
  const [comparing, setComparing] = useState(false)
  const [splitCompare, setSplitCompare] = useState(false)
  const [showClipping, setShowClipping] = useState(false)
  const [showLooks, setShowLooks] = useState(true)
  const [tab, setTab] = useState<StudioTab>('adjust')
  const [scopes, setScopes] = useState(false)
  const t = useDict()
  const dragDepth = useRef(0)
  const [draggingOver, setDraggingOver] = useState(false)

  const openExport = useCallback(() => setExporting(true), [])

  useEffect(() => {
    void restoreSession()
  }, [restoreSession])

  useEffect(() => {
    const bridge = window.sacDesktop
    if (!bridge) return
    void bridge.getLicenseStatus().then((st) => {
      setLicenseStatus(st)
      if (st.locked) setLicenseOpen(true)
    })
    void bridge.checkForUpdates().then((res) => {
      if (res.ok) setUpdateResult(res)
    }).catch(() => {
      /* silent background update check */
    })
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target
      if (
        target instanceof HTMLElement &&
        target.matches('input, textarea, select, [contenteditable]')
      ) {
        return
      }
      const mod = event.metaKey || event.ctrlKey

      if (mod && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        event.shiftKey ? redo() : undo()
      } else if (mod && event.key.toLowerCase() === 'e' && image) {
        event.preventDefault()
        openExport()
      } else if (event.key === '\\' && !event.repeat) {
        setComparing(true)
      } else if (event.key.toLowerCase() === 'c' && !mod && image) {
        setTab((current) => (current === 'crop' ? 'adjust' : 'crop'))
      } else if (event.key.toLowerCase() === 's' && !mod && image) {
        setScopes((current) => !current)
      } else if (event.key.toLowerCase() === 'v' && !mod && image) {
        setSplitCompare((current) => !current)
      } else if (event.key.toLowerCase() === 'j' && !mod && image) {
        setShowClipping((current) => !current)
      } else if (event.key.toLowerCase() === 'r' && !mod && image) {
        setRelightOpen(true)
      } else if (event.key.toLowerCase() === 'a' && !mod && image) {
        setAiScanOpen(true)
      } else if (event.key.toLowerCase() === 'q' && !mod && image) {
        setSharpOpen(true)
      } else if (event.key === 'Escape') {
        setTab('adjust')
      }
    }
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key === '\\') setComparing(false)
    }
    const onBlur = () => setComparing(false)

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
    }
  }, [undo, redo, image, openExport])

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const file = [...(event.clipboardData?.files ?? [])][0]
      if (file?.type.startsWith('image/')) {
        event.preventDefault()
        void openFile(file)
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [openFile])

  useEffect(() => {
    if (notice?.kind !== 'info') return
    const timer = setTimeout(() => notify(null), 6000)
    return () => clearTimeout(timer)
  }, [notice, notify])

  return (
    <div
      className="app"
      onDragEnter={(e) => {
        e.preventDefault()
        dragDepth.current += 1
        setDraggingOver(true)
      }}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={(e) => {
        e.preventDefault()
        dragDepth.current -= 1
        if (dragDepth.current <= 0) setDraggingOver(false)
      }}
      onDrop={async (e) => {
        e.preventDefault()
        dragDepth.current = 0
        setDraggingOver(false)
        const files = [...e.dataTransfer.files]
        if (!files.length) return

        const presetFiles = files.filter(isPresetFile)
        const imageFiles = files.filter((f) => !isPresetFile(f))

        if (imageFiles.length > 0) {
          window.dispatchEvent(new CustomEvent('sac:files', { detail: imageFiles }))
        }

        if (presetFiles.length > 0) {
          const { imported, allUserLooks, errors } = await importExternalPresetFiles(presetFiles)
          if (imported.length > 0) {
            const first = imported[0]
            const st = useEditor.getState()
            if (st.image) {
              const base = {
                adjustments: { ...st.edit.adjustments },
                grade: cloneGrade(st.edit.grade),
              }
              const blended = blendLook(first, 100, base, { lockRetouch: true })
              st.commit(blended, { kind: 'text', text: `Preset ngoài: ${first.name}` })
            }
            setShowLooks(true)
            window.dispatchEvent(
              new CustomEvent('sac:presets-imported', {
                detail: { imported, allUserLooks, appliedId: st.image ? first.id : null },
              }),
            )
            const extra = imported.length > 1 ? ` (+${imported.length - 1} preset khác)` : ''
            st.notify({
              kind: 'info',
              message: st.image
                ? `Đã áp dụng "${first.name}"${extra} và tự lưu vào thư viện (Của tôi).`
                : `Đã tự lưu ${imported.length} preset vào thư viện (Của tôi). Mở ảnh để áp dụng ngay.`,
            })
          }
          if (errors.length > 0) {
            useEditor.getState().notify({
              kind: 'error',
              message: errors[0],
            })
          }
        }
      }}
    >
      <TopBar
        onExport={openExport}
        onCompareChange={setComparing}
        comparing={comparing}
        splitCompare={splitCompare}
        onSplitCompareChange={setSplitCompare}
        showClipping={showClipping}
        onShowClippingChange={setShowClipping}
        scopes={scopes}
        onScopesChange={setScopes}
        showLooks={showLooks}
        onToggleLooks={() => setShowLooks((v) => !v)}
        licenseStatus={licenseStatus}
        onOpenLicense={() => setLicenseOpen(true)}
        hasUpdate={Boolean(updateResult?.ok && updateResult.hasUpdate)}
        onOpenUpdate={() => setUpdateOpen(true)}
        onOpenAiScan={() => setAiScanOpen(true)}
        onOpenPromptStudio={() => setPromptStudioOpen(true)}
        onOpenSharpQuality={() => setSharpOpen(true)}
      />

      <div className={`workspace${showLooks ? '' : ' workspace--no-looks'}`}>
        {showLooks && <LooksPanel />}

        <main className="photo-area">
          <Workflow
            onOpenAi={() => setAiOpen(true)}
            onOpenFaceAi={() => setFaceAiOpen(true)}
            onOpenIdPhoto={() => setIdOpen(true)}
            onOpenSky={() => setSkyOpen(true)}
            onOpenBokeh={() => setBokehOpen(true)}
            onOpenRelight={() => setRelightOpen(true)}
            onOpenBodyShape={() => setBodyOpen(true)}
            onOpenOverlay={() => setOverlayOpen(true)}
            onOpenSharpQuality={() => setSharpOpen(true)}
            onOpenTemplates={() => setTplOpen(true)}
            onOpenRetouch={() => setRetouchOpen(true)}
            onOpenNegativeLab={() => setNegLabOpen(true)}
            onOpenMidi={() => setMidiOpen(true)}
            onOpenFoneo={() => setFoneoOpen(true)}
          />
          {image ? (
            <CanvasView
              showOriginal={comparing}
              splitCompare={splitCompare}
              showClipping={showClipping}
              cropMode={tab === 'crop'}
              showScopes={scopes}
              onCloseScopes={() => setScopes(false)}
              grading={tab === 'color'}
            />
          ) : (
            <Dropzone />
          )}
          {image && (
            <div className="photo-status">
              <span>ICTC Studio Pro v4.7.1</span>
              {image.isRaw && (
                <span style={{ color: '#93c5fd', fontWeight: 600 }} title="Đang giải mã từ ảnh xem trước JPEG nhúng trong tệp RAW">
                  RAW · Xem nhanh JPEG nhúng
                </span>
              )}
              <span>
                {image.originalWidth} × {image.originalHeight} px
              </span>
              {image.exif?.formatted && <span>{image.exif.formatted}</span>}
              <span>16-bit GPU · Không phá hủy · 100% Cục bộ</span>
            </div>
          )}
        </main>

        <div className="panel-host lumato-inspector">
          <div className="lumato-inspector__header">
            <span className="lumato-inspector__title">{TAB_TITLES[tab]}</span>
          </div>
          {tab === 'adjust' && <AdjustmentsPanel onExport={openExport} />}
          {tab === 'portrait' && (
            <PortraitPanel
              onOpenFaceAi={() => setFaceAiOpen(true)}
              onOpenRetouch={() => setRetouchOpen(true)}
              onOpenBodyShape={() => setBodyOpen(true)}
              onExport={openExport}
            />
          )}
          {tab === 'background' && (
            <BackgroundPanel
              onOpenIdPhoto={() => setIdOpen(true)}
              onOpenSky={() => setSkyOpen(true)}
              onOpenBokeh={() => setBokehOpen(true)}
              onOpenRelight={() => setRelightOpen(true)}
              onOpenOverlay={() => setOverlayOpen(true)}
              onOpenSharpQuality={() => setSharpOpen(true)}
              onOpenTemplates={() => setTplOpen(true)}
              onOpenAiUpscale={() => setAiOpen(true)}
              onExport={openExport}
            />
          )}
          {tab === 'color' && <GradePanel onExport={openExport} />}
          {tab === 'crop' && <GeometryPanel onDone={() => setTab('adjust')} />}
          {tab === 'history' && <HistoryPanel />}
        </div>

        <nav className="lumato-rail" aria-label={t.app.tools}>
          <button
            className="lumato-rail__btn"
            aria-pressed={tab === 'adjust'}
            onClick={() => setTab('adjust')}
            title="Ánh sáng, Màu sắc, HSL & LUT"
          >
            <IconSliders />
            <span>Màu sắc</span>
          </button>
          <button
            className="lumato-rail__btn"
            aria-pressed={tab === 'portrait'}
            onClick={() => setTab('portrait')}
            title="Chân dung 1 chạm, Mịn da, Sáng hồng, Xóa mụn & Là áo"
          >
            <IconUser />
            <span>Chân dung</span>
          </button>
          <button
            className="lumato-rail__btn"
            aria-pressed={tab === 'background'}
            onClick={() => setTab('background')}
            title="Tách nền, Ảnh thẻ 300 DPI, Phóng lớn AI & 32 FX Trong trẻo"
          >
            <IconLayers />
            <span>Nền & AI</span>
          </button>
          <button
            className="lumato-rail__btn"
            aria-pressed={tab === 'color'}
            onClick={() => setTab('color')}
            title="Bánh xe màu, Đường cong, Hiệu chuẩn RGB & Vùng chọn"
          >
            <IconCurve />
            <span>Phối màu</span>
          </button>
          <button
            className="lumato-rail__btn"
            aria-pressed={tab === 'crop'}
            onClick={() => setTab('crop')}
            title="Cắt khung, Xoay, Lật & Cân chân trời (C)"
          >
            <IconCrop />
            <span>Cắt xoay</span>
          </button>
          <button
            className="lumato-rail__btn"
            aria-pressed={tab === 'history'}
            onClick={() => setTab('history')}
            title="Lịch sử các bước chỉnh sửa"
          >
            <IconClock />
            <span>Lịch sử</span>
          </button>
        </nav>
      </div>

      <Library />

      {draggingOver && (
        <div className="backdrop" style={{ pointerEvents: 'none' }}>
          <div className="dialog" style={{ padding: '28px 32px', textAlign: 'center' }}>
            <div style={{ fontWeight: 600, marginBottom: 6 }}>
              {image ? t.dropzone.replace : 'Thả ảnh vào để bắt đầu chỉnh sửa'}
            </div>
            <div style={{ fontSize: 12, opacity: 0.8 }}>
              Hoặc thả tệp Preset (.xmp, .cube, .lrtemplate, .json) để áp dụng ngay &amp; tự lưu vào thư viện
            </div>
          </div>
        </div>
      )}

      {notice && (
        <div className={`notice${notice.kind === 'error' ? ' notice--error' : ''}`} role="status">
          <span>{notice.message}</span>
          <button
            className="notice__close"
            onClick={() => notify(null)}
            aria-label={t.notices.close}
          >
            <IconClose />
          </button>
        </div>
      )}

      {exporting && <ExportDialog onClose={() => setExporting(false)} />}
      {aiOpen && <AiUpscaleDialog onClose={() => setAiOpen(false)} />}
      {idOpen && <IdPhotoDialog onClose={() => setIdOpen(false)} />}
      {skyOpen && <SkyReplaceDialog onClose={() => setSkyOpen(false)} />}
      {bokehOpen && <BokehDialog onClose={() => setBokehOpen(false)} />}
      {relightOpen && <RelightDialog onClose={() => setRelightOpen(false)} />}
      {bodyOpen && <BodyShapeDialog onClose={() => setBodyOpen(false)} />}
      {overlayOpen && <OverlayDialog onClose={() => setOverlayOpen(false)} />}
      {tplOpen && <TemplatesDialog onClose={() => setTplOpen(false)} />}
      {faceAiOpen && <FaceAiDialog onClose={() => setFaceAiOpen(false)} />}
      {aiScanOpen && <AiScanOverlay onClose={() => setAiScanOpen(false)} />}
      {promptStudioOpen && <PromptStudioDialog onClose={() => setPromptStudioOpen(false)} />}
      {foneoOpen && <FoneoToolsDialog onClose={() => setFoneoOpen(false)} />}
      {sharpOpen && (
        <SharpQualityDialog
          onClose={() => setSharpOpen(false)}
          onOpenVulkanAi={() => setAiOpen(true)}
        />
      )}
      {negLabOpen && <NegativeLabDialog onClose={() => setNegLabOpen(false)} />}
      {midiOpen && <MidiDialog onClose={() => setMidiOpen(false)} />}
      {retouchOpen && <RetouchDialog onClose={() => setRetouchOpen(false)} />}
      {(licenseOpen || licenseStatus?.locked) && (
        <LicenseDialog
          status={licenseStatus}
          onStatusChange={setLicenseStatus}
          onClose={() => setLicenseOpen(false)}
        />
      )}
      {updateOpen && (
        <UpdateDialog
          initialResult={updateResult}
          onResultChange={setUpdateResult}
          onClose={() => setUpdateOpen(false)}
        />
      )}
    </div>
  )
}
