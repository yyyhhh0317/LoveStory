interface IconProps {
  size?: number
  className?: string
}

const base = (size: number) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
})

export function PlusIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className} aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

export function CloseIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className} aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  )
}

export function BookIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className} aria-hidden="true">
      <path d="M4 5.5A1.5 1.5 0 015.5 4H10v16H5.5A1.5 1.5 0 014 18.5v-13z" />
      <path d="M10 4h8.5A1.5 1.5 0 0120 5.5v13a1.5 1.5 0 01-1.5 1.5H10" />
    </svg>
  )
}

export function ArrowLeftIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...base(size)} className={className} aria-hidden="true">
      <path d="M14.5 5.5L8 12l6.5 6.5" />
    </svg>
  )
}

export function ArrowRightIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...base(size)} className={className} aria-hidden="true">
      <path d="M9.5 5.5L16 12l-6.5 6.5" />
    </svg>
  )
}

export function MessageIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className} aria-hidden="true">
      <path d="M20 12.5a7.5 7.5 0 01-7.5 7.5H8l-4 2.5.9-3.6A7.5 7.5 0 1120 12.5z" />
    </svg>
  )
}

export function StarIcon({ size = 18, className, filled }: IconProps & { filled?: boolean }) {
  return (
    <svg
      {...base(size)}
      className={className}
      fill={filled ? 'currentColor' : 'none'}
      aria-hidden="true"
    >
      <path d="M12 3.6l2.6 5.4 5.9.8-4.3 4.1 1.1 5.9L12 17l-5.3 2.8 1.1-5.9L3.5 9.8l5.9-.8z" />
    </svg>
  )
}

export function HeartIcon({ size = 16, className, filled }: IconProps & { filled?: boolean }) {
  return (
    <svg
      {...base(size)}
      className={className}
      fill={filled ? 'currentColor' : 'none'}
      aria-hidden="true"
    >
      <path d="M20.5 4.5a5.4 5.4 0 00-7.6 0L12 5.4l-.9-.9a5.4 5.4 0 10-7.6 7.6l.9.9L12 20.6l7.6-7.6.9-.9a5.4 5.4 0 000-7.6z" />
    </svg>
  )
}

export function TrashIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className} aria-hidden="true">
      <path d="M4 7h16M9 7V5h6v2M6.5 7l.8 12h9.4l.8-12" />
    </svg>
  )
}

export function PhotoIcon({ size = 20, className }: IconProps) {
  return (
    <svg {...base(size)} className={className} aria-hidden="true">
      <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
      <circle cx="8.6" cy="9.6" r="1.4" />
      <path d="M4.4 16.6l4.3-4 3.3 3 2.6-2.3 4.9 4.4" />
    </svg>
  )
}

export function ListIcon({ size = 20, className }: IconProps) {
  return (
    <svg {...base(size)} className={className} aria-hidden="true">
      <path d="M4 7.2l1.9 1.9L9 5.9" />
      <path d="M4 15.2l1.9 1.9L9 13.9" />
      <path d="M12.5 7.5H20M12.5 15.5H20" />
    </svg>
  )
}

export function CheckIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className} aria-hidden="true">
      <path d="M5 12.6l4.4 4.4L19 7.4" strokeWidth="2" />
    </svg>
  )
}

export function DownloadIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className} aria-hidden="true">
      <path d="M12 4v10.5m0 0l-4-4m4 4l4-4" />
      <path d="M5 19.5h14" />
    </svg>
  )
}

export function ShareIcon({ size = 16, className }: IconProps) {
  return (
    <svg {...base(size)} className={className} aria-hidden="true">
      <path d="M12 14.5V4m0 0L8 8m4-4l4 4" />
      <path d="M6.5 10.5V18a1.5 1.5 0 001.5 1.5h8a1.5 1.5 0 001.5-1.5v-7.5" />
    </svg>
  )
}

export function PencilIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...base(size)} className={className} aria-hidden="true">
      <path d="M4.5 19.5l4-1 9.6-9.6a2.1 2.1 0 00-3-3L5.5 15.5l-1 4z" />
      <path d="M13.5 7.5l3 3" />
    </svg>
  )
}

export function ButterflyIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...base(size)} className={className} aria-hidden="true">
      <path d="M12 8.5C10.6 5.4 7.4 4 5.8 5.2 4.1 6.5 4.8 9.7 7.1 11.2c-2.3 1-3.3 3.4-2 5.1 1.4 1.8 4.6.7 6.9-1.9" />
      <path d="M12 8.5c1.4-3.1 4.6-4.5 6.2-3.3 1.7 1.3 1 4.5-1.3 6 2.3 1 3.3 3.4 2 5.1-1.4 1.8-4.6.7-6.9-1.9" />
      <path d="M12 8.5v10.5" />
      <path d="M10.4 5.6L9 3.6M13.6 5.6L15 3.6" />
    </svg>
  )
}

/** 保存照片入口：一张带星芒的小卡 */
export function PosterIcon({ size = 18, className }: IconProps) {
  return (
    <svg {...base(size)} className={className} aria-hidden="true">
      <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
      <path d="M12 8l1.15 2.85L16 12l-2.85 1.15L12 16l-1.15-2.85L8 12l2.85-1.15z" />
    </svg>
  )
}
