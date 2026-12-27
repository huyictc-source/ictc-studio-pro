import { useRef, useState } from 'react'
import { ACCEPTED_FILE_TYPES } from '../lib/decode'
import { useEditor } from '../state/editorStore'
import { useDict } from '../i18n'
import { IconCloud, IconIdCard, IconImage, IconSparkles, IconUser } from './icons'

const QUICK_WORKFLOWS = [
  {
    icon: <IconUser size={18} />,
    title: 'Chân dung & Da trắng hồng',
    desc: 'Da sứ sáng hồng, xóa mụn, là phẳng vest/váy cưới & Dodge & Burn.',
  },
  {
    icon: <IconIdCard size={18} />,
    title: 'Studio Ảnh Thẻ 300 DPI',
    desc: 'Tách nền giữ tóc 1 chạm, đổi phông xanh/trắng/đỏ & ghép tờ in 10×15.',
  },
  {
    icon: <IconCloud size={18} />,
    title: 'Thay Bầu Trời & Học Màu',
    desc: 'Thay trời hoàng hôn/mây trắng, học màu từ ảnh mẫu -> xuất LUT .cube.',
  },
  {
    icon: <IconSparkles size={18} />,
    title: '579 Bộ Màu Tuyển Lọc Chuẩn Studio & 32 FX',
    desc: 'Đã lọc bỏ 1.014 màu trùng/xấu/Duotone; 40 Studio Master v4, AI Gợi ý Top 5 & bấm × loại bỏ nhanh.',
  },
]

export function Dropzone() {
  const status = useEditor((s) => s.status)
  const inputRef = useRef<HTMLInputElement>(null)
  const t = useDict()
  const [over, setOver] = useState(false)
  const depth = useRef(0)

  const accept = (files: FileList | null) => {
    if (files?.length) window.dispatchEvent(new CustomEvent('sac:files', { detail: [...files] }))
  }

  return (
    <div
      className={`dropzone${over ? ' dropzone--over' : ''}`}
      onDragEnter={(e) => {
        e.preventDefault()
        depth.current += 1
        setOver(true)
      }}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={(e) => {
        e.preventDefault()
        depth.current -= 1
        if (depth.current <= 0) setOver(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        e.stopPropagation()
        depth.current = 0
        setOver(false)
        accept(e.dataTransfer.files)
      }}
    >
      <div className="dropzone__inner ictc-welcome">
        <span className="ictc-welcome__pill">ICTC STUDIO PRO v4.7.1 · COPY/LƯU THÔNG SỐ · XOAY NHANH · AI XÓA DÂY ĐIỆN &amp; NGƯỜI THỪA</span>
        <div className="dropzone__icon">
          <IconImage />
        </div>
        <p className="dropzone__title">
          {status === 'loading' ? t.app.opening : 'Không gian hậu kỳ Studio chuyên nghiệp'}
        </p>
        <p className="dropzone__hint">
          Kéo thả một hoặc nhiều ảnh vào đây, hoặc{' '}
          <button
            className="btn btn--primary"
            style={{ marginLeft: 6, height: 30, padding: '0 14px' }}
            onClick={() => inputRef.current?.click()}
          >
            + Chọn ảnh từ máy
          </button>
        </p>

        <div className="ictc-welcome__grid">
          {QUICK_WORKFLOWS.map((w) => (
            <button
              key={w.title}
              type="button"
              className="ictc-welcome__card"
              onClick={() => inputRef.current?.click()}
            >
              <span className="ictc-welcome__glyph">{w.icon}</span>
              <strong>{w.title}</strong>
              <small>{w.desc}</small>
            </button>
          ))}
        </div>

        <p className="dropzone__formats">
          {t.dropzone.formats} · RAW (CR2 · CR3 · NEF · ARW · DNG · RAF · ORF · RW2) · 16-BIT GPU
        </p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPTED_FILE_TYPES}
          hidden
          onChange={(e) => {
            accept(e.target.files)
            e.target.value = ''
          }}
        />
      </div>
    </div>
  )
}
