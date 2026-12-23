/** Minimal 20px stroke icons, sized to match the 13px UI text. */

interface IconProps {
  size?: number
}

const base = (size: number) => ({
  width: size,
  height: size,
  viewBox: '0 0 20 20',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
})

export const IconUndo = ({ size = 17 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M7 6H12.5a4 4 0 0 1 0 8H8" />
    <path d="M9.5 3.5 6.5 6l3 2.5" />
  </svg>
)

export const IconRedo = ({ size = 17 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M13 6H7.5a4 4 0 0 0 0 8H12" />
    <path d="M10.5 3.5 13.5 6l-3 2.5" />
  </svg>
)

export const IconCompare = ({ size = 17 }: IconProps) => (
  <svg {...base(size)}>
    <rect x="2.75" y="4.25" width="14.5" height="11.5" rx="1.5" />
    <path d="M10 4.25v11.5" />
    <path d="M5.5 8h2M5.5 11h2" />
  </svg>
)

export const IconReset = ({ size = 17 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M4 10a6 6 0 1 0 1.9-4.4" />
    <path d="M4 3.5V7h3.5" />
  </svg>
)

export const IconDownload = ({ size = 17 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M10 3.5v9" />
    <path d="M6.5 9.5 10 13l3.5-3.5" />
    <path d="M3.75 15.5h12.5" />
  </svg>
)

export const IconImage = ({ size = 34 }: IconProps) => (
  <svg {...base(size)} strokeWidth={1.1}>
    <rect x="2.5" y="3.75" width="15" height="12.5" rx="2" />
    <circle cx="7" cy="8" r="1.25" />
    <path d="m3 14 3.75-3.5a1.5 1.5 0 0 1 2 0L13 14.5" />
    <path d="m11.5 12 1.75-1.6a1.5 1.5 0 0 1 2 0L17.5 12.5" />
  </svg>
)

export const IconClose = ({ size = 16 }: IconProps) => (
  <svg {...base(size)}>
    <path d="m5.5 5.5 9 9M14.5 5.5l-9 9" />
  </svg>
)

export const IconMinus = ({ size = 16 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M5 10h10" />
  </svg>
)

export const IconPlus = ({ size = 16 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M10 5v10M5 10h10" />
  </svg>
)

export const IconFit = ({ size = 16 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M7.5 3.5h-4v4M12.5 3.5h4v4M16.5 12.5v4h-4M3.5 12.5v4h4" />
  </svg>
)

export const IconCrop = ({ size = 17 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M5.5 2v12.5H18" />
    <path d="M2 5.5h12.5V18" />
  </svg>
)

export const IconSliders = ({ size = 17 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M3 6.5h9M15 6.5h2M3 13.5h2M8 13.5h9" />
    <circle cx="13.5" cy="6.5" r="1.75" />
    <circle cx="6.5" cy="13.5" r="1.75" />
  </svg>
)

export const IconRotateLeft = ({ size = 17 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M4 7.5A6.5 6.5 0 1 1 3.5 11" />
    <path d="M2.5 4v3.5H6" />
  </svg>
)

export const IconRotateRight = ({ size = 17 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M16 7.5A6.5 6.5 0 1 0 16.5 11" />
    <path d="M17.5 4v3.5H14" />
  </svg>
)

export const IconFlipH = ({ size = 17 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M10 2.5v15" strokeDasharray="2 2" />
    <path d="M7.5 5.5 3 10l4.5 4.5z" />
    <path d="M12.5 5.5 17 10l-4.5 4.5z" />
  </svg>
)

export const IconFlipV = ({ size = 17 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M2.5 10h15" strokeDasharray="2 2" />
    <path d="M5.5 7.5 10 3l4.5 4.5z" />
    <path d="M5.5 12.5 10 17l4.5-4.5z" />
  </svg>
)

export const IconCheck = ({ size = 17 }: IconProps) => (
  <svg {...base(size)}>
    <path d="m4.5 10.5 3.5 3.5 7.5-8" />
  </svg>
)

export const IconClock = ({ size = 17 }: IconProps) => (
  <svg {...base(size)}>
    <circle cx="10" cy="10" r="7" />
    <path d="M10 6v4.25l2.75 1.75" />
  </svg>
)

/** The grading tab: a curve rising across its plot. */
export const IconCurve = ({ size = 17 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M3.5 16.5v-13" />
    <path d="M3.5 16.5h13" />
    <path d="M3.5 14C8 14 8 6 16.5 6" />
  </svg>
)

/** The scopes: three traces of different heights. */
export const IconScope = ({ size = 17 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M3.5 16.5v-13" />
    <path d="M3.5 16.5h13" />
    <path d="M6.5 14v-3.5M10 14V6M13.5 14v-5.5" />
  </svg>
)

/** The eyedropper: take the key colour from the photograph itself. */
export const IconPipette = ({ size = 17 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M16.5 3.5a2 2 0 0 0-2.8 0l-1.5 1.5-.8-.8-1.4 1.4 4.4 4.4 1.4-1.4-.8-.8 1.5-1.5a2 2 0 0 0 0-2.8Z" />
    <path d="M11.2 7.9 4.5 14.6V17h2.4l6.7-6.7" />
  </svg>
)

export const IconSidebar = ({ size = 16 }: IconProps) => (
  <svg {...base(size)}>
    <rect x="2.75" y="3.5" width="14.5" height="13" rx="1.75" />
    <path d="M7.5 3.5v13" />
  </svg>
)

export const IconSplit = ({ size = 16 }: IconProps) => (
  <svg {...base(size)}>
    <rect x="2.75" y="4" width="14.5" height="12" rx="1.5" />
    <path d="M10 2.5v15" />
    <path d="M7 10H4.75M13 10h2.25" />
  </svg>
)

export const IconAlert = ({ size = 15 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M10 3.25 17 15.75H3L10 3.25Z" />
    <path d="M10 8v3.25" />
    <circle cx="10" cy="13.6" r="0.6" fill="currentColor" stroke="none" />
  </svg>
)

export const IconUser = ({ size = 17 }: IconProps) => (
  <svg {...base(size)}>
    <circle cx="10" cy="7" r="3.25" />
    <path d="M4 16.5c.8-3 3.1-4.5 6-4.5s5.2 1.5 6 4.5" />
  </svg>
)

export const IconLayers = ({ size = 17 }: IconProps) => (
  <svg {...base(size)}>
    <path d="m10 3.25 7 3.75-7 3.75L3 7l7-3.75Z" />
    <path d="m3 10.5 7 3.75 7-3.75" />
    <path d="m3 14 7 3.75 7-3.75" />
  </svg>
)

export const IconSparkles = ({ size = 16 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M10 2.75 11.4 7.6 16.25 9 11.4 10.4 10 15.25 8.6 10.4 3.75 9 8.6 7.6 10 2.75Z" />
    <path d="M15.5 13.25v3M14 14.75h3" />
  </svg>
)

export const IconRefresh = ({ size = 15 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M15.75 10a5.75 5.75 0 1 1-1.5-3.9" />
    <path d="M15.75 3.75v3h-3" />
  </svg>
)

export const IconIdCard = ({ size = 16 }: IconProps) => (
  <svg {...base(size)}>
    <rect x="2.5" y="4" width="15" height="12" rx="1.75" />
    <circle cx="7.25" cy="9" r="1.75" />
    <path d="M4.75 13.5c.5-1.3 1.4-2 2.5-2s2 .7 2.5 2" />
    <path d="M12 8.25h3.25M12 11.25h2.5" />
  </svg>
)

export const IconCloud = ({ size = 16 }: IconProps) => (
  <svg {...base(size)}>
    <path d="M6.25 14.75h8.25a3 3 0 0 0 .5-5.95 4.25 4.25 0 0 0-8.1-1.15A3.25 3.25 0 0 0 6.25 14.75Z" />
  </svg>
)

export const IconKey = ({ size = 14 }: IconProps) => (
  <svg {...base(size)}>
    <circle cx="7" cy="10" r="3" />
    <path d="M10 10h7M14.5 10v2.5M17 10v2" />
  </svg>
)

/** Official ICTC Studio Pro ecosystem squircle brand mark. */
export const IconBrand = ({ size = 26 }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden="true">
    <defs>
      <linearGradient id="ictc-tb-bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#171C2E" />
        <stop offset="100%" stopColor="#090B12" />
      </linearGradient>
      <linearGradient id="ictc-tb-prism" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#8B5CF6" />
        <stop offset="52%" stopColor="#7C3AED" />
        <stop offset="100%" stopColor="#06B6D4" />
      </linearGradient>
    </defs>
    <rect x="16" y="16" width="480" height="480" rx="112" fill="url(#ictc-tb-bg)" stroke="rgba(255,255,255,0.16)" strokeWidth="14" />
    <circle cx="256" cy="256" r="168" fill="none" stroke="url(#ictc-tb-prism)" strokeWidth="28" strokeDasharray="152 24" strokeLinecap="round" transform="rotate(-24 256 256)" />
    <g fill="#F8FAFC">
      <rect x="172" y="192" width="32" height="128" rx="10" />
      <path d="M 332 224 C 321 203 300 190 274 190 C 234 190 206 218 206 256 C 206 294 234 322 274 322 C 300 322 321 309 332 288 L 304 274 C 297 286 287 293 274 293 C 251 293 237 277 237 256 C 237 235 251 219 274 219 C 287 219 297 226 304 238 Z" />
    </g>
    <circle cx="334" cy="178" r="20" fill="#06B6D4" />
  </svg>
)
