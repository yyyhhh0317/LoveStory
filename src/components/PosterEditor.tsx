import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  FONTS,
  POSTER_MAX_TEXT,
  POSTER_SIZES,
  TEMPLATES,
  WINGS,
  paintPoster,
  paintWingThumb,
  preloadPosterWings,
  readPosterPrefs,
  renderPosterBlob,
  writePosterPrefs,
  type PosterFont,
  type PosterTemplate,
  type WingStyle,
} from '../lib/poster'
import { START_AT, elapsedSince } from '../lib/timer'
import { prefersReducedMotion } from '../lib/flight'
import { useScrollLock } from '../lib/scrollLock'
import { useImgUrl } from '../hooks/useImgUrl'
import type { Photo } from '../lib/types'
import {
  ArrowLeftIcon,
  ButterflyIcon,
  CheckIcon,
  CloseIcon,
  DownloadIcon,
  PencilIcon,
  PhotoIcon,
  ShareIcon,
} from './icons'

/** 退场时长的 JS 那份，和 CSS 里 .poster.closing 对齐 */
const CLOSE_MS = 200

interface Props {
  photos: Photo[]
  /** 从某张照片点进来时带上的那张；没有就用上次存的，再没有就挑最新一张 */
  initialPhotoId?: string
  onClose: () => void
  say: (text: string, ms?: number) => void
}

function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 4000)
}

/* ---------- 模板缩略图：和预览同一套绘制，只是画布小一号 ---------- */

function TemplateThumb({
  template,
  wing,
  font,
  days,
  img,
  tick,
}: {
  template: PosterTemplate
  wing: WingStyle
  font: PosterFont
  days: number
  img: HTMLImageElement | null
  /** 翅膀位图预载完成后 +1，触发重画 */
  tick: number
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const size = POSTER_SIZES[template]
  const thumbW = 200
  const thumbH = Math.round((thumbW * size.h) / size.w)

  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const ctx = cv.getContext('2d')
    if (!ctx) return
    /* 缩略图不画那句文案：它一改每个字都要重画五张缩略图，而且那么小也看不清 */
    paintPoster(ctx, { template, wing, font, text: '', days, photoOpacity: 1 }, img, cv.width, cv.height)
  }, [template, wing, font, days, img, tick])

  return <canvas ref={ref} width={thumbW} height={thumbH} className="poster-thumb-canvas" aria-hidden="true" />
}

function WingThumb({ wing, tick }: { wing: WingStyle; tick: number }) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const cv = ref.current
    if (!cv) return
    const ctx = cv.getContext('2d')
    if (!ctx) return
    paintWingThumb(ctx, wing, cv.width)
  }, [wing, tick])

  return <canvas ref={ref} width={120} height={120} aria-hidden="true" />
}

/* ---------- 选图面板 ---------- */

function PhotoTile({
  photo,
  selected,
  onPick,
}: {
  photo: Photo
  selected: boolean
  onPick: (photo: Photo) => void
}) {
  const url = useImgUrl(photo.storageKey, 'thumb')
  return (
    <button
      type="button"
      className={`poster-pick${selected ? ' is-on' : ''}`}
      aria-pressed={selected}
      aria-label={photo.caption ? `选这张：${photo.caption}` : '选这张照片'}
      onClick={() => onPick(photo)}
    >
      {url ? <img src={url} alt="" loading="lazy" draggable={false} /> : <span className="poster-pick-blank" />}
      {selected && (
        <span className="poster-pick-check" aria-hidden="true">
          <CheckIcon size={11} />
        </span>
      )}
    </button>
  )
}

function PhotoPicker({
  photos,
  currentId,
  fileActive,
  onPickPhoto,
  onPickFile,
  onClose,
}: {
  photos: Photo[]
  currentId: string | null
  fileActive: boolean
  onPickPhoto: (photo: Photo) => void
  onPickFile: (file: File) => void
  onClose: () => void
}) {
  /* 最新一张放最前：大多数人想配的是最近的合照 */
  const list = useMemo(() => [...photos].reverse(), [photos])
  const closeRef = useRef<HTMLButtonElement>(null)

  /* 打开时把焦点收进选图面板，关掉还给触发它的预览按钮 */
  useEffect(() => {
    const prev = document.activeElement instanceof HTMLElement ? document.activeElement : null
    closeRef.current?.focus({ preventScroll: true })
    return () => {
      if (prev && document.contains(prev)) prev.focus({ preventScroll: true })
    }
  }, [])

  return (
    <div className="poster-picker-backdrop" onClick={onClose}>
      <div
        className="poster-picker"
        role="dialog"
        aria-modal="true"
        aria-label="选一张照片"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="poster-picker-head">
          <h3>选一张照片</h3>
          <button
            ref={closeRef}
            type="button"
            className="icon-btn icon-btn--on-light"
            onClick={onClose}
            aria-label="关闭选图"
          >
            <CloseIcon size={16} />
          </button>
        </header>

        <div className="poster-picker-grid">
          <label className={`poster-pick poster-pick--upload${fileActive ? ' is-on' : ''}`}>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                const f = e.target.files?.[0]
                /* 清空，重新选同一个文件时才会再触发 change */
                e.target.value = ''
                if (f) onPickFile(f)
              }}
            />
            <PhotoIcon size={20} />
            <span>从设备选</span>
          </label>

          {list.map((p) => (
            <PhotoTile
              key={p.id}
              photo={p}
              selected={!fileActive && p.id === currentId}
              onPick={onPickPhoto}
            />
          ))}
        </div>

        {!photos.length && (
          <p className="poster-picker-empty">相册里还没有照片，可以先从设备里挑一张。</p>
        )}
      </div>
    </div>
  )
}

/* ---------- 编辑器本体 ---------- */

export function PosterEditor({ photos, initialPhotoId, onClose, say }: Props) {
  /*
   * 初始化只读一次：上一次的模板 / 翅膀 / 字体 / 文案 / 用的照片。
   * 从详情页点进来时，带的那张照片优先于上一次的选择 —— 人是从那张点进来的。
   */
  const [init] = useState(() => {
    const prefs = readPosterPrefs()
    const has = (id: string | null | undefined): id is string =>
      Boolean(id) && photos.some((p) => p.id === id)
    const photoId = has(initialPhotoId)
      ? initialPhotoId
      : has(prefs.photoId)
        ? prefs.photoId
        : (photos[photos.length - 1]?.id ?? null)
    return { prefs, photoId }
  })

  const [template, setTemplate] = useState<PosterTemplate>(init.prefs.template)
  const [wing, setWing] = useState<WingStyle>(init.prefs.wing)
  const [font, setFont] = useState<PosterFont>(init.prefs.font)
  const [text, setText] = useState(init.prefs.text)
  const [photoId, setPhotoId] = useState<string | null>(init.photoId)
  const [opacity, setOpacity] = useState(init.prefs.opacity)

  /** 从设备选的那张不落盘：它只活在这个会话里 */
  const [file, setFile] = useState<{ url: string } | null>(null)
  const fileRef = useRef<string | null>(null)

  const [pickerOpen, setPickerOpen] = useState(false)
  const [fontOpen, setFontOpen] = useState(false)
  const [closing, setClosing] = useState(false)
  const [busy, setBusy] = useState<'save' | 'share' | null>(null)
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [imgFailed, setImgFailed] = useState(false)
  /* 天使模板的四套翅膀是位图，打开面板才开始加载；到了就让预览和缩略图重画一遍 */
  const [wingsTick, setWingsTick] = useState(0)

  const previewRef = useRef<HTMLCanvasElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const closeTimer = useRef<number | null>(null)
  const touched = useRef(false)

  useScrollLock(true)

  /*
   * 天数只在这里算一次：打开面板期间跨零点也不会让图上的数字自己变，
   * 和「今天存的这张就是今天」对得上。
   */
  const days = useMemo(() => elapsedSince(START_AT, Date.now()).days, [])

  const albumPhoto = useMemo(
    () => (photoId ? (photos.find((p) => p.id === photoId) ?? null) : null),
    [photoId, photos]
  )
  const albumUrl = useImgUrl(file ? null : (albumPhoto?.storageKey ?? null), 'full')
  const src = file?.url ?? albumUrl

  /* 相册在面板打开后才加载完的极端情况：没人手动选过就补上最新一张 */
  useEffect(() => {
    if (photoId || file || touched.current || !photos.length) return
    setPhotoId(photos[photos.length - 1].id)
  }, [photos, photoId, file])

  useEffect(() => {
    let alive = true
    void preloadPosterWings().then(() => {
      if (alive) setWingsTick((v) => v + 1)
    })
    return () => {
      alive = false
    }
  }, [])

  /* 记得上次的选择；但上传的本地照片不存 */
  useEffect(() => {
    writePosterPrefs({ template, wing, font, text, photoId, opacity })
  }, [template, wing, font, text, photoId, opacity])

  /*
   * 导出要求画布不被跨域污染，所以照片必须带 crossOrigin 重新加载一次
   * （即便 <img> 里已经显示过同一张）。Supabase 公开桶带 ACAO:* ，
   * 本地模式是 blob: 地址，两种情况都能读像素。加载失败时退回占位图，
   * 画布上会画一颗爱心，仍然可以保存。
   */
  useEffect(() => {
    setImg(null)
    setImgFailed(false)
    if (!src) return
    let alive = true
    const el = new Image()
    el.crossOrigin = 'anonymous'
    el.decoding = 'async'
    el.onload = () => {
      if (alive) setImg(el)
    }
    el.onerror = () => {
      if (alive) setImgFailed(true)
    }
    el.src = src
    return () => {
      alive = false
      el.onload = null
      el.onerror = null
    }
  }, [src])

  /*
   * 预览：状态一变就整张重画，和导出走同一个 paintPoster。
   * 切模板会改 canvas 的宽高属性（4:3 与 2.5:1 尺寸不同），
   * 用 layout effect 在浏览器绘制前补上，避免闪一帧空白。
   */
  useLayoutEffect(() => {
    const cv = previewRef.current
    if (!cv) return
    const ctx = cv.getContext('2d')
    if (!ctx) return
    paintPoster(ctx, { template, wing, font, text, days, photoOpacity: opacity }, img)
  }, [template, wing, font, text, days, img, wingsTick, opacity])

  const requestClose = useCallback(() => {
    if (closing) return
    if (prefersReducedMotion()) {
      onClose()
      return
    }
    setClosing(true)
    closeTimer.current = window.setTimeout(onClose, CLOSE_MS)
  }, [closing, onClose])

  useEffect(
    () => () => {
      if (closeTimer.current) window.clearTimeout(closeTimer.current)
      if (fileRef.current) URL.revokeObjectURL(fileRef.current)
    },
    []
  )

  /* 打开时把焦点收进来，关掉还回原处（和详情页一个礼数） */
  useEffect(() => {
    const prev = document.activeElement instanceof HTMLElement ? document.activeElement : null
    closeRef.current?.focus({ preventScroll: true })
    return () => {
      if (prev && document.contains(prev)) prev.focus({ preventScroll: true })
    }
  }, [])

  /* Esc：先收浮层，再关整页 */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (pickerOpen) {
        setPickerOpen(false)
        return
      }
      if (fontOpen) {
        setFontOpen(false)
        return
      }
      requestClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [pickerOpen, fontOpen, requestClose])

  const pickPhoto = (photo: Photo) => {
    if (fileRef.current) {
      URL.revokeObjectURL(fileRef.current)
      fileRef.current = null
    }
    touched.current = true
    setFile(null)
    setPhotoId(photo.id)
    setPickerOpen(false)
  }

  const pickFile = (f: File) => {
    if (!f.type.startsWith('image/')) {
      say('选一张图片吧', 2800)
      return
    }
    if (fileRef.current) URL.revokeObjectURL(fileRef.current)
    const url = URL.createObjectURL(f)
    fileRef.current = url
    touched.current = true
    setFile({ url })
    /* 用设备里的照片时不再记着相册里的那一张 */
    setPhotoId(null)
    setPickerOpen(false)
  }

  const buildBlob = useCallback(
    () => renderPosterBlob({ template, wing, font, text, days, photoOpacity: opacity }, img),
    [template, wing, font, text, days, opacity, img]
  )

  /* 文件名带上日期，连着存好几张不会互相覆盖 */
  const [stamp] = useState(() => {
    const d = new Date()
    const p = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`
  })
  const fileName = `yyyhhh-${days}-${stamp}.png`

  const save = async () => {
    if (busy) return
    setBusy('save')
    try {
      const blob = await buildBlob()
      downloadBlob(blob, fileName)
      say('图片已保存', 2800)
    } catch {
      say('图片没生成出来，再点一次试试', 3600)
    } finally {
      setBusy(null)
    }
  }

  /*
   * 分享按能力逐级退：
   *   1. 系统分享面板（手机 + 支持传文件的浏览器）
   *   2. 复制到剪贴板（桌面 Chrome / Edge，直接粘进聊天框）
   *   3. 存成文件并说明这里不能直接分享
   */
  const share = async () => {
    if (busy) return
    setBusy('share')
    try {
      const blob = await buildBlob()
      const fileObj = new File([blob], fileName, { type: 'image/png' })
      const nav = navigator as Navigator & {
        canShare?: (data: { files?: File[] }) => boolean
        share?: (data: { files?: File[]; title?: string; text?: string }) => Promise<void>
      }
      if (typeof nav.share === 'function' && nav.canShare?.({ files: [fileObj] })) {
        try {
          await nav.share({ files: [fileObj], title: '保存照片' })
          return
        } catch (err) {
          // 用户自己取消了分享：不算失败，也别再走一遍下载
          if ((err as DOMException | undefined)?.name === 'AbortError') return
        }
      }
      if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
        try {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
          say('图片已复制，去粘贴给 TA 吧', 3000)
          return
        } catch {
          /* 剪贴板权限没给，继续往下载退 */
        }
      }
      downloadBlob(blob, fileName)
      say('这台设备不能直接分享，已经先存成图片了', 3400)
    } catch {
      say('图片没生成出来，再点一次试试', 3600)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div
      className={`poster${closing ? ' closing' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="poster-title"
    >
      <header className="poster-head">
        <button ref={closeRef} type="button" className="poster-back" onClick={requestClose} aria-label="关闭">
          <ArrowLeftIcon size={20} />
        </button>
        <h2 id="poster-title" className="poster-title">
          保存照片
        </h2>
        <span className="poster-head-gap" aria-hidden="true" />
      </header>

      <div className="poster-body">
        <div className="poster-stage">
          <button
            type="button"
            className="poster-preview"
            onClick={() => setPickerOpen(true)}
            aria-label="换一张照片"
          >
            <canvas
              ref={previewRef}
              width={POSTER_SIZES[template].w}
              height={POSTER_SIZES[template].h}
              className="poster-canvas"
            />
            <span className="poster-preview-hint" aria-hidden="true">
              <PhotoIcon size={13} />
              点照片换图
            </span>
          </button>
          {imgFailed && (
            <p className="poster-note" role="status">
              这张照片没加载出来，换一张试试
            </p>
          )}
        </div>

        <div className="poster-panel">
          <div className="poster-templates" role="group" aria-label="卡片模板">
            {TEMPLATES.map((t) => {
              const on = template === t.id
              return (
                <button
                  key={t.id}
                  type="button"
                  className={`poster-tpl${on ? ' is-on' : ''}`}
                  aria-pressed={on}
                  onClick={() => setTemplate(t.id)}
                >
                  <span className="poster-tpl-thumb">
                    <TemplateThumb template={t.id} wing={wing} font={font} days={days} img={img} tick={wingsTick} />
                    {on && (
                      <span className="poster-check" aria-hidden="true">
                        <CheckIcon size={10} />
                      </span>
                    )}
                  </span>
                  <span className="poster-tpl-name">{t.name}</span>
                </button>
              )
            })}
          </div>

          {template === 'angel' && (
            <div className="poster-wings" role="group" aria-label="翅膀样式">
              {WINGS.map((w) => {
                const on = wing === w.id
                return (
                  <button
                    key={w.id}
                    type="button"
                    className={`poster-wing-tile${on ? ' is-on' : ''}`}
                    style={{ background: w.swatch }}
                    aria-pressed={on}
                    aria-label={`翅膀样式：${w.name}`}
                    title={w.name}
                    onClick={() => setWing(w.id)}
                  >
                    <WingThumb wing={w.id} tick={wingsTick} />
                    {on && (
                      <span className="poster-check" aria-hidden="true">
                        <CheckIcon size={10} />
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          )}

          <div className="poster-inputrow">
            <PencilIcon size={18} className="poster-inputrow-icon" />
            <input
              type="text"
              value={text}
              maxLength={POSTER_MAX_TEXT}
              placeholder="写一点什么吗"
              aria-label="卡片上的一句话"
              enterKeyHint="done"
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.currentTarget.blur()
                  setFontOpen(false)
                }
              }}
            />
            <button
              type="button"
              className={`poster-fontbtn${fontOpen ? ' is-on' : ''}`}
              aria-expanded={fontOpen}
              onClick={() => setFontOpen((v) => !v)}
            >
              <ButterflyIcon size={17} />
              字体
            </button>
          </div>

          {fontOpen && (
            <div className="poster-fonts" role="group" aria-label="字体">
              {FONTS.map((f) => {
                const on = font === f.id
                return (
                  <button
                    key={f.id}
                    type="button"
                    className={`poster-font-chip${on ? ' is-on' : ''}`}
                    style={{ fontFamily: f.stack }}
                    aria-pressed={on}
                    onClick={() => {
                      setFont(f.id)
                      setFontOpen(false)
                    }}
                  >
                    {f.name}
                  </button>
                )
              })}
            </div>
          )}

          <label className="poster-opacity">
            <span>照片透明度</span>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={Math.round(opacity * 100)}
              aria-label="照片透明度"
              onChange={(e) => setOpacity(Number(e.target.value) / 100)}
            />
            <b>{Math.round(opacity * 100)}%</b>
          </label>

          <div className="poster-actions">
            <button type="button" className="poster-save" onClick={() => void save()} disabled={busy !== null}>
              {busy === 'save' ? (
                '正在生成…'
              ) : (
                <>
                  <DownloadIcon size={17} />
                  保存
                </>
              )}
            </button>
            <button type="button" className="poster-share" onClick={() => void share()} disabled={busy !== null}>
              <ShareIcon size={17} />
              {busy === 'share' ? '正在准备…' : '分享'}
            </button>
          </div>
        </div>
      </div>

      {pickerOpen && (
        <PhotoPicker
          photos={photos}
          currentId={photoId}
          fileActive={Boolean(file)}
          onPickPhoto={pickPhoto}
          onPickFile={pickFile}
          onClose={() => setPickerOpen(false)}
        />
      )}
    </div>
  )
}
