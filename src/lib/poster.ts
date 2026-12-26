/**
 * 倒数日卡片：把「在一起第 N 天」画成一张能保存、能分享的图。
 *
 * 整张图只有一份绘制逻辑 —— 预览、模板缩略图、导出 PNG 全走 paintPoster，
 * 遵循「预览看到什么，存下来就是什么」，不维护第二套样式。
 *
 * 设计稿分两种尺寸：天使沿用 1600×640（2.5:1 横幅），透明相机与波点
 * 统一为横版 4:3（1600×1200）。调用方只决定画布多大：缩略图按各模板比例
 * 缩小重画，文字与线条都是矢量绘制，不会糊。各模板的导出尺寸见 POSTER_SIZES。
 */
import wingCreamLeft from '../assets/poster/wing-cream-left.webp'
import wingCreamRight from '../assets/poster/wing-cream-right.webp'
import wingSnowLeft from '../assets/poster/wing-snow-left.webp'
import wingSnowRight from '../assets/poster/wing-snow-right.webp'
import wingSoftLeft from '../assets/poster/wing-soft-left.webp'
import wingSoftRight from '../assets/poster/wing-soft-right.webp'
import wingStitchLeft from '../assets/poster/wing-stitch-left.webp'
import wingStitchRight from '../assets/poster/wing-stitch-right.webp'

/** 天使的设计稿尺寸（1600×640） */
const POSTER_W = 1600
const POSTER_H = 640
/** 透明相机 / 波点共用的 4:3 设计稿尺寸 */
const CARD_W = 1600
const CARD_H = 1200
/** 「写一点什么吗」的字数上限 */
export const POSTER_MAX_TEXT = 28

export type PosterTemplate = 'camera' | 'angel' | 'polka'
export type WingStyle = 'stitch' | 'snow' | 'soft' | 'cream'
export type PosterFont = 'serif' | 'kai' | 'round' | 'hand' | 'sans'

export interface PosterSize {
  w: number
  h: number
}

/** 每个模板自己的画布尺寸：预览、缩略图、导出都以此为准 */
export const POSTER_SIZES: Record<PosterTemplate, PosterSize> = {
  camera: { w: CARD_W, h: CARD_H },
  angel: { w: POSTER_W, h: POSTER_H },
  polka: { w: CARD_W, h: CARD_H },
}

export interface PosterOptions {
  template: PosterTemplate
  wing: WingStyle
  font: PosterFont
  /** 用户写的那句话；空串不画 */
  text: string
  /** 在一起的天数（由调用方从 START_AT 算好；负数按 0 画） */
  days: number
  /** 照片清晰度 0–1：0 最强虚化，1 完全清晰；只作用于照片层，不影响文字与装饰 */
  photoClarity: number
}

export const TEMPLATES: { id: PosterTemplate; name: string }[] = [
  { id: 'camera', name: '透明相机' },
  { id: 'angel', name: '天使' },
  { id: 'polka', name: '波点' },
]

/** 天使模板的四套翅膀 + 背景皮肤（对应四张参考图），swatch 给选翅膀的小方块垫底 */
export const WINGS: { id: WingStyle; name: string; swatch: string }[] = [
  { id: 'stitch', name: '点边', swatch: 'linear-gradient(150deg, #fec4cd, #f7b3c1)' },
  { id: 'snow', name: '雪花', swatch: 'linear-gradient(150deg, #b4dcf3, #8fc9ea)' },
  { id: 'soft', name: '柔羽', swatch: 'linear-gradient(150deg, #fec4cd, #f7b6c4)' },
  { id: 'cream', name: '奶油', swatch: 'linear-gradient(150deg, #ffe594, #f2cb68)' },
]

const SANS_STACK =
  '-apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", "Helvetica Neue", Arial, sans-serif'
const SERIF_STACK = 'Georgia, "Songti SC", "Noto Serif SC", "SimSun", serif'
const MONO_STACK = 'ui-monospace, "SFMono-Regular", Menlo, Consolas, "Courier New", monospace'

export const FONTS: { id: PosterFont; name: string; stack: string }[] = [
  { id: 'serif', name: '宋体', stack: SERIF_STACK },
  { id: 'kai', name: '楷体', stack: '"Kaiti SC", KaiTi, STKaiti, "楷体", "Songti SC", serif' },
  { id: 'round', name: '圆体', stack: '"Yuanti SC", YouYuan, "幼圆", "PingFang SC", "Microsoft YaHei", sans-serif' },
  { id: 'hand', name: '手写', stack: '"Bradley Hand", "Segoe Script", "Kaiti SC", KaiTi, "楷体", cursive' },
  { id: 'sans', name: '黑体', stack: SANS_STACK },
]

const fontStackOf = (id: PosterFont) => FONTS.find((f) => f.id === id)?.stack ?? SERIF_STACK

/* ---------- 固定文案：品牌标识只在这里写一次 ---------- */

const BRAND = 'Y&H'
const WITH_LINE = '在一起'

/* ============================================================
   基础画法
   ============================================================ */

type Ctx = CanvasRenderingContext2D

function fontSpec(weight: number | string, size: number, stack: string): string {
  return `${weight} ${Math.max(1, Math.round(size))}px ${stack}`
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2))
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.arcTo(x + w, y, x + w, y + h, rr)
  ctx.arcTo(x + w, y + h, x, y + h, rr)
  ctx.arcTo(x, y + h, x, y, rr)
  ctx.arcTo(x, y, x + w, y, rr)
  ctx.closePath()
}

/**
 * 逐字排的居中 / 左对齐文字。
 * Canvas 的 letterSpacing 在旧 Safari 上还没有，手动量宽排一遍，
 * 「Y&H」这种需要拉开字距的标题才各家一致。
 */
function drawSpaced(
  ctx: Ctx,
  text: string,
  x: number,
  y: number,
  gap: number,
  align: 'center' | 'left' = 'center'
): void {
  const chars = Array.from(text)
  if (!chars.length) return
  ctx.save()
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  const widths = chars.map((ch) => ctx.measureText(ch).width)
  const total = widths.reduce((a, b) => a + b, 0) + gap * (chars.length - 1)
  let cx = align === 'center' ? x - total / 2 : x
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cx, y)
    cx += widths[i] + gap
  }
  ctx.restore()
}

function starPath(ctx: Ctx, cx: number, cy: number, outer: number, inner = outer * 0.46): void {
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    const x = cx + Math.cos(a) * r
    const y = cy + Math.sin(a) * r
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
}

function heartPath(ctx: Ctx, cx: number, cy: number, s: number): void {
  ctx.beginPath()
  ctx.moveTo(cx, cy + s * 0.82)
  ctx.bezierCurveTo(cx - s * 1.26, cy + s * 0.06, cx - s * 0.96, cy - s * 0.86, cx, cy - s * 0.3)
  ctx.bezierCurveTo(cx + s * 0.96, cy - s * 0.86, cx + s * 1.26, cy + s * 0.06, cx, cy + s * 0.82)
  ctx.closePath()
}

function drawCloud(ctx: Ctx, x: number, y: number, s: number, alpha: number): void {
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  const puffs: [number, number, number][] = [
    [-1.05, 0.1, 0.52],
    [-0.44, -0.26, 0.7],
    [0.28, -0.1, 0.58],
    [0.95, 0.12, 0.46],
  ]
  for (const [dx, dy, r] of puffs) {
    ctx.moveTo(x + (dx + r) * s, y + dy * s)
    ctx.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2)
  }
  const bw = 2.5 * s
  const bh = 0.58 * s
  const bx = x - 1.25 * s
  const by = y + 0.02 * s
  ctx.moveTo(bx + bh / 2, by)
  ctx.arcTo(bx + bw, by, bx + bw, by + bh, bh / 2)
  ctx.arcTo(bx + bw, by + bh, bx, by + bh, bh / 2)
  ctx.arcTo(bx, by + bh, bx, by, bh / 2)
  ctx.arcTo(bx, by, bx + bw, by, bh / 2)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

/** 照片清晰度拉到 0 时的最大模糊半径（设计稿像素，高斯标准差） */
const MAX_PHOTO_BLUR = 28

let filterSupport: boolean | null = null

function supportsCanvasFilter(ctx: Ctx): boolean {
  if (filterSupport !== null) return filterSupport
  try {
    const prev = ctx.filter
    ctx.filter = 'blur(1px)'
    filterSupport = ctx.filter === 'blur(1px)'
    ctx.filter = prev
  } catch {
    filterSupport = false
  }
  return filterSupport
}

let scratchSharp: HTMLCanvasElement | null = null
let scratchBlur: HTMLCanvasElement | null = null

/**
 * 按 cover 画照片。清晰度不足时先画到带 padding 的离屏画布，
 * 四边用最外圈像素拉伸补齐再整体高斯模糊 —— 模糊核不会采到透明边界，
 * 照片因此不会在边缘发白或透出底色；模糊只作用于照片自己。
 */
function drawCoverWithBlur(
  ctx: Ctx,
  img: HTMLImageElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  x: number,
  y: number,
  w: number,
  h: number,
  blurPx: number
): void {
  if (blurPx < 0.05) {
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h)
    return
  }

  const pad = Math.ceil(blurPx * 3.2 + 4)
  const cw = Math.ceil(w + pad * 2)
  const ch = Math.ceil(h + pad * 2)

  const sharp = (scratchSharp ??= document.createElement('canvas'))
  sharp.width = cw
  sharp.height = ch
  const sctx = sharp.getContext('2d')
  if (!sctx) {
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h)
    return
  }
  sctx.imageSmoothingEnabled = true
  sctx.imageSmoothingQuality = 'high'

  // 中央原图
  sctx.drawImage(img, sx, sy, sw, sh, pad, pad, w, h)
  // 四边与四角：用最外圈像素铺满留白，模糊采样时有真实颜色可接
  sctx.drawImage(img, sx, sy, 1, sh, 0, pad, pad, h)
  sctx.drawImage(img, sx + sw - 1, sy, 1, sh, pad + w, pad, pad, h)
  sctx.drawImage(img, sx, sy, sw, 1, pad, 0, w, pad)
  sctx.drawImage(img, sx, sy + sh - 1, sw, 1, pad, pad + h, w, pad)
  sctx.drawImage(img, sx, sy, 1, 1, 0, 0, pad, pad)
  sctx.drawImage(img, sx + sw - 1, sy, 1, 1, pad + w, 0, pad, pad)
  sctx.drawImage(img, sx, sy + sh - 1, 1, 1, 0, pad + h, pad, pad)
  sctx.drawImage(img, sx + sw - 1, sy + sh - 1, 1, 1, pad + w, pad + h, pad, pad)

  const out = (scratchBlur ??= document.createElement('canvas'))
  out.width = cw
  out.height = ch
  const octx = out.getContext('2d')
  if (!octx) {
    ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h)
    return
  }
  octx.imageSmoothingEnabled = true
  octx.imageSmoothingQuality = 'high'

  if (supportsCanvasFilter(octx)) {
    octx.filter = `blur(${blurPx}px)`
    octx.drawImage(sharp, 0, 0)
    octx.filter = 'none'
  } else {
    // 极旧浏览器没有 canvas filter：缩小再放大近似模糊
    const k = Math.max(0.05, 1 / (1 + blurPx * 0.45))
    const small = document.createElement('canvas')
    small.width = Math.max(1, Math.round(cw * k))
    small.height = Math.max(1, Math.round(ch * k))
    const smallCtx = small.getContext('2d')
    if (smallCtx) {
      smallCtx.imageSmoothingEnabled = true
      smallCtx.imageSmoothingQuality = 'high'
      smallCtx.drawImage(sharp, 0, 0, small.width, small.height)
      octx.drawImage(small, 0, 0, cw, ch)
    } else {
      octx.drawImage(sharp, 0, 0)
    }
  }

  ctx.drawImage(out, pad, pad, w, h, x, y, w, h)
}

/** 照片按 cover 裁进圆角矩形；没有照片时画一块带爱心的粉底占位 */
function paintImageBox(
  ctx: Ctx,
  img: HTMLImageElement | null,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  opts: { focusY?: number; tone?: [string, string]; heartAlpha?: number; clarity?: number } = {}
): void {
  const focusY = opts.focusY ?? 0.4
  ctx.save()
  roundRect(ctx, x, y, w, h, radius)
  ctx.clip()

  let drawn = false
  if (img) {
    const iw = img.naturalWidth || img.width
    const ih = img.naturalHeight || img.height
    if (iw > 0 && ih > 0) {
      const scale = Math.max(w / iw, h / ih)
      const sw = w / scale
      const sh = h / scale
      const sx = (iw - sw) / 2
      const sy = (ih - sh) * focusY
      const clarity = Math.max(0, Math.min(1, opts.clarity ?? 1))
      const blurPx = MAX_PHOTO_BLUR * (1 - clarity)
      drawCoverWithBlur(ctx, img, sx, sy, sw, sh, x, y, w, h, blurPx)
      drawn = true
    }
  }

  if (!drawn) {
    const tone = opts.tone ?? ['#f9d6dd', '#e9a3b4']
    const g = ctx.createLinearGradient(x, y, x + w, y + h)
    g.addColorStop(0, tone[0])
    g.addColorStop(1, tone[1])
    ctx.fillStyle = g
    ctx.fillRect(x, y, w, h)

    if (opts.tone) {
      ctx.fillStyle = `rgba(255,255,255,${opts.heartAlpha ?? 0.24})`
      heartPath(ctx, x + w / 2, y + h / 2, Math.min(w, h) * 0.17)
      ctx.fill()
    } else {
      ctx.save()
      ctx.globalAlpha = opts.heartAlpha ?? 0.62
      ctx.fillStyle = '#ffffff'
      heartPath(ctx, x + w / 2, y + h / 2, Math.min(w, h) * 0.17)
      ctx.fill()
      ctx.restore()
    }
  }
  ctx.restore()
}

/** 决定大数字的字号：位数多了先缩一档，再按可用宽度兜底 */
function numberSize(
  ctx: Ctx,
  value: string,
  base: number,
  maxWidth: number,
  weight = 800,
  stack = SANS_STACK
): number {
  let size = base
  const digits = value.length
  if (digits >= 4) size = Math.round(size * (digits === 4 ? 0.84 : digits === 5 ? 0.68 : 0.56))
  ctx.save()
  ctx.font = fontSpec(weight, size, stack)
  const w = ctx.measureText(value).width
  ctx.restore()
  if (w > maxWidth) size = Math.max(40, Math.floor((size * maxWidth) / w))
  return size
}

function drawBigNumber(
  ctx: Ctx,
  value: string,
  cx: number,
  baseline: number,
  cfg: {
    size: number
    maxWidth: number
    fill: string | CanvasGradient
    shadow?: string
    shadowBlur?: number
    shadowY?: number
    stroke?: string
    strokeWidth?: number
    stack?: string
    weight?: number
  }
): void {
  const stack = cfg.stack ?? SANS_STACK
  const weight = cfg.weight ?? 800
  let size = cfg.size
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.font = fontSpec(weight, size, stack)
  const w = ctx.measureText(value).width
  if (w > cfg.maxWidth) {
    size = Math.max(40, Math.floor((size * cfg.maxWidth) / w))
    ctx.font = fontSpec(weight, size, stack)
  }
  if (cfg.shadow) {
    ctx.shadowColor = cfg.shadow
    ctx.shadowBlur = cfg.shadowBlur ?? size * 0.14
    ctx.shadowOffsetY = cfg.shadowY ?? size * 0.05
  }
  if (cfg.stroke && cfg.strokeWidth) {
    ctx.lineJoin = 'round'
    ctx.lineWidth = cfg.strokeWidth
    ctx.strokeStyle = cfg.stroke
    ctx.strokeText(value, cx, baseline)
  }
  ctx.fillStyle = cfg.fill
  ctx.fillText(value, cx, baseline)
  ctx.restore()
}

/** 用户写的那句话：按宽度自己缩字号，太长也不顶出卡片 */
function drawCaption(
  ctx: Ctx,
  cfg: {
    text: string
    font: PosterFont
    x: number
    y: number
    maxWidth: number
    size?: number
    color: string
    shadow?: string
    align?: 'center' | 'left'
    weight?: number
  }
): void {
  const raw = cfg.text.trim()
  if (!raw) return
  const stack = fontStackOf(cfg.font)
  const weight = cfg.weight ?? 500
  const base = cfg.size ?? 34
  ctx.save()
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = cfg.align === 'left' ? 'left' : 'center'
  ctx.font = fontSpec(weight, base, stack)
  const w = ctx.measureText(raw).width
  const size = w > cfg.maxWidth ? Math.max(18, Math.floor((base * cfg.maxWidth) / w)) : base
  ctx.font = fontSpec(weight, size, stack)
  if (cfg.shadow) {
    ctx.shadowColor = cfg.shadow
    ctx.shadowBlur = 12
    ctx.shadowOffsetY = 3
  }
  ctx.fillStyle = cfg.color
  ctx.fillText(raw, cfg.x, cfg.y)
  ctx.restore()
}

/* ============================================================
   翅膀与背景：四套皮肤（点边羽翼 / 雪花羽翼 / 柔光羽翼 / 奶油羽翼）
   对应四张参考图：翅膀造型不同，各自配一整套背景与配色。
   ============================================================ */

/** 当前画布缩放：阴影的 blur / offset 不吃画布变换，得按它换算成设备像素 */
function currentScale(ctx: Ctx): number {
  const m = ctx.getTransform()
  return Math.hypot(m.a, m.b) || 1
}

/**
 * 一片羽毛的剪影：根部 (rx, ry)，梢部 (tx, ty) 外再兜一个圆头。
 * 两侧各鼓出 bulge，圆头半径 rad = bulge * tipFactor（越小梢越尖）。
 * 背景里飘落的小羽毛都用它画。
 */
function featherShapePath(
  ctx: Ctx,
  rx: number,
  ry: number,
  tx: number,
  ty: number,
  bulge: number,
  tipFactor: number
): void {
  const dx = tx - rx
  const dy = ty - ry
  const len = Math.hypot(dx, dy) || 1
  const ux = dx / len
  const uy = dy / len
  const nx = -uy
  const ny = ux
  const rad = bulge * tipFactor
  const cx = tx - ux * rad
  const cy = ty - uy * rad
  const px = cx + nx * rad
  const py = cy + ny * rad
  const qx = cx - nx * rad
  const qy = cy - ny * rad

  ctx.beginPath()
  ctx.moveTo(rx, ry)
  ctx.bezierCurveTo(
    rx + ux * len * 0.3 + nx * bulge,
    ry + uy * len * 0.3 + ny * bulge,
    px - ux * len * 0.22,
    py - uy * len * 0.22,
    px,
    py
  )
  ctx.quadraticCurveTo(cx + ux * rad * 2, cy + uy * rad * 2, qx, qy)
  ctx.bezierCurveTo(
    qx - ux * len * 0.22,
    qy - uy * len * 0.22,
    rx + ux * len * 0.3 - nx * bulge,
    ry + uy * len * 0.3 - ny * bulge,
    rx,
    ry
  )
  ctx.closePath()
}

/* ============================================================
   天使皮肤：翅膀来自参考图（抠成透明底位图，保留原有光影与颜色），
   背景按参考图里的底色、云朵、星星、落羽重新铺满整张 1600×640。
   ============================================================ */

type WingSide = 'left' | 'right'

const WING_SRC: Record<WingStyle, Record<WingSide, string>> = {
  stitch: { left: wingStitchLeft, right: wingStitchRight },
  snow: { left: wingSnowLeft, right: wingSnowRight },
  soft: { left: wingSoftLeft, right: wingSoftRight },
  cream: { left: wingCreamLeft, right: wingCreamRight },
}

const wingImgs: Record<WingStyle, Partial<Record<WingSide, HTMLImageElement>>> = {
  stitch: {},
  snow: {},
  soft: {},
  cream: {},
}

let wingLoad: Promise<void> | null = null

/**
 * 预载四套翅膀位图（编辑器打开时才触发，不拖累首页）。
 * 绘制本身保持同步 —— 预览 / 缩略图 / 导出都走同一份 paintPoster；
 * 调用方等它 resolve 后重画一次，导出前也会 await，保证图上有翅膀。
 */
export function preloadPosterWings(): Promise<void> {
  if (wingLoad) return wingLoad
  const jobs: Promise<void>[] = []
  for (const w of WINGS) {
    for (const side of ['left', 'right'] as const) {
      jobs.push(
        new Promise<void>((resolve) => {
          const im = new Image()
          im.decoding = 'async'
          im.onload = () => {
            wingImgs[w.id][side] = im
            resolve()
          }
          im.onerror = () => resolve()
          im.src = WING_SRC[w.id][side]
        })
      )
    }
  }
  wingLoad = Promise.all(jobs).then(() => undefined)
  return wingLoad
}

interface WingPlacement {
  /** 左翅中心；右翅镜像到 POSTER_W - cx（设计稿 1600×640 坐标） */
  cx: number
  cy: number
  /** 画出来的高度，宽度按位图比例 */
  height: number
  /** 托住翅膀的柔和投影（设备像素会按画布缩放换算） */
  shadow: string
  shadowBlur: number
  shadowY: number
}

const ANGEL_WINGS: Record<WingStyle, WingPlacement> = {
  stitch: { cx: 284, cy: 322, height: 440, shadow: 'rgba(150, 72, 96, 0.3)', shadowBlur: 24, shadowY: 10 },
  snow: { cx: 286, cy: 320, height: 490, shadow: 'rgba(52, 112, 164, 0.26)', shadowBlur: 22, shadowY: 10 },
  soft: { cx: 284, cy: 320, height: 454, shadow: 'rgba(150, 72, 96, 0.18)', shadowBlur: 24, shadowY: 10 },
  cream: { cx: 284, cy: 320, height: 482, shadow: 'rgba(158, 106, 34, 0.24)', shadowBlur: 26, shadowY: 12 },
}

/** 画一只翅膀：位图之外只补一圈淡淡的投影，光影和形状一律不重画 */
function paintWing(ctx: Ctx, style: WingStyle, side: WingSide): void {
  const im = wingImgs[style][side]
  if (!im) return
  const cfg = ANGEL_WINGS[style]
  const k = currentScale(ctx)
  const w = (cfg.height * im.naturalWidth) / im.naturalHeight
  const cx = side === 'left' ? cfg.cx : POSTER_W - cfg.cx
  ctx.save()
  ctx.shadowColor = cfg.shadow
  ctx.shadowBlur = cfg.shadowBlur * k
  ctx.shadowOffsetY = cfg.shadowY * k
  ctx.drawImage(im, cx - w / 2, cfg.cy - cfg.height / 2, w, cfg.height)
  ctx.restore()
}

/* ---------- 背景：固定种子的伪随机，同一个人存两次、不同设备上落点都一样 ---------- */

function lcg(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

/** 圆角五角星：填充后再用同色描一圈圆角边，把五个尖磨软，像参考图里的星星 */
function drawStarShape(ctx: Ctx, cx: number, cy: number, r: number, color: string, alpha: number, rot = 0): void {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate(rot)
  ctx.globalAlpha = alpha
  ctx.fillStyle = color
  starPath(ctx, 0, 0, r, r * 0.46)
  ctx.fill()
  ctx.lineJoin = 'round'
  ctx.lineWidth = Math.max(1, r * 0.3)
  ctx.strokeStyle = color
  ctx.stroke()
  ctx.restore()
}

function drawDots(
  ctx: Ctx,
  seed: number,
  count: number,
  rMin: number,
  rMax: number,
  alphaMin: number,
  alphaMax: number,
  color = '#ffffff'
): void {
  const rnd = lcg(seed)
  ctx.save()
  ctx.fillStyle = color
  for (let i = 0; i < count; i++) {
    ctx.globalAlpha = alphaMin + rnd() * (alphaMax - alphaMin)
    ctx.beginPath()
    ctx.arc(14 + rnd() * (POSTER_W - 28), 12 + rnd() * (POSTER_H - 24), rMin + rnd() * (rMax - rMin), 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

/** 飘落的小羽毛：柔羽 / 雪花两张底的背景点缀 */
function drawFloatingFeather(
  ctx: Ctx,
  x: number,
  y: number,
  len: number,
  rot: number,
  alpha: number,
  fill = '#ffffff',
  ink = 'rgba(190, 218, 240, 0.45)'
): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rot)
  ctx.globalAlpha = alpha
  featherShapePath(ctx, -len / 2, 0, len / 2, 0, len * 0.235, 0.55)
  ctx.fillStyle = fill
  ctx.fill()
  ctx.strokeStyle = ink
  ctx.lineWidth = Math.max(1.2, len * 0.022)
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(-len * 0.38, 0)
  ctx.lineTo(len * 0.3, 0)
  ctx.stroke()
  ctx.restore()
}

function paintClouds(ctx: Ctx, clouds: [number, number, number, number][]): void {
  for (const [x, y, s, a] of clouds) drawCloud(ctx, x, y, s, a)
}

/** 柔羽：粉底 + 粉云 + 小星星 + 飘落的白羽（参考图一） */
function paintSkySoft(ctx: Ctx): void {
  const g = ctx.createLinearGradient(0, 0, 0, POSTER_H)
  g.addColorStop(0, '#fec4cc')
  g.addColorStop(0.5, '#fcc0c8')
  g.addColorStop(1, '#f9b7c3')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, POSTER_W, POSTER_H)

  const glow = ctx.createRadialGradient(800, 300, 60, 800, 300, 680)
  glow.addColorStop(0, 'rgba(255,255,255,0.14)')
  glow.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, POSTER_W, POSTER_H)

  const clouds: [number, number, number, number][] = [
    [116, 84, 62, 0.42],
    [418, 46, 34, 0.34],
    [40, 336, 42, 0.33],
    [130, 568, 48, 0.34],
    [636, 50, 26, 0.25],
    [1484, 84, 62, 0.42],
    [1182, 46, 34, 0.34],
    [1560, 336, 42, 0.33],
    [1470, 568, 48, 0.34],
    [964, 50, 26, 0.25],
    [680, 612, 28, 0.27],
    [920, 612, 26, 0.26],
  ]
  paintClouds(ctx, clouds)

  const rnd = lcg(2307)
  for (let i = 0; i < 24; i++) {
    drawStarShape(
      ctx,
      26 + rnd() * (POSTER_W - 52),
      20 + rnd() * (POSTER_H - 40),
      4.5 + rnd() * 5.5,
      '#fff2f4',
      0.5 + rnd() * 0.28,
      rnd() * 0.7 - 0.35
    )
  }
  drawDots(ctx, 991, 20, 1.4, 3.2, 0.35, 0.65)

  drawFloatingFeather(ctx, 82, 424, 92, -0.52, 0.72)
  drawFloatingFeather(ctx, 150, 596, 66, 0.32, 0.6)
  drawFloatingFeather(ctx, 1518, 424, 92, 0.52, 0.72)
  drawFloatingFeather(ctx, 1450, 596, 66, -0.32, 0.6)
}

/** 点边：粉底 + 粉云 + 白星（参考图二） */
function paintSkyStitch(ctx: Ctx): void {
  const g = ctx.createLinearGradient(0, 0, 0, POSTER_H)
  g.addColorStop(0, '#fec4cd')
  g.addColorStop(0.5, '#fcc0c9')
  g.addColorStop(1, '#fabac5')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, POSTER_W, POSTER_H)

  const glow = ctx.createRadialGradient(800, 300, 60, 800, 300, 680)
  glow.addColorStop(0, 'rgba(255,255,255,0.12)')
  glow.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, POSTER_W, POSTER_H)

  const clouds: [number, number, number, number][] = [
    [112, 78, 60, 0.44],
    [396, 50, 36, 0.36],
    [36, 330, 44, 0.35],
    [150, 588, 52, 0.36],
    [600, 86, 24, 0.28],
    [1488, 78, 60, 0.44],
    [1204, 50, 36, 0.36],
    [1564, 330, 44, 0.35],
    [1450, 588, 52, 0.36],
    [1000, 86, 24, 0.28],
    [650, 606, 30, 0.3],
    [944, 604, 28, 0.28],
  ]
  paintClouds(ctx, clouds)

  const rnd = lcg(20261225)
  for (let i = 0; i < 30; i++) {
    drawStarShape(
      ctx,
      24 + rnd() * (POSTER_W - 48),
      18 + rnd() * (POSTER_H - 36),
      5 + rnd() * 6.5,
      '#fff5f6',
      0.58 + rnd() * 0.3,
      rnd() * 0.8 - 0.4
    )
  }
  drawDots(ctx, 313, 24, 1.5, 3.4, 0.4, 0.7)
}

/** 奶油：暖黄底 + 奶油白星星（参考图三） */
function paintSkyCream(ctx: Ctx): void {
  const g = ctx.createLinearGradient(0, 0, 0, POSTER_H)
  g.addColorStop(0, '#ffe695')
  g.addColorStop(0.55, '#fde08c')
  g.addColorStop(1, '#fbdb84')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, POSTER_W, POSTER_H)

  const glow = ctx.createRadialGradient(800, 280, 80, 800, 280, 700)
  glow.addColorStop(0, 'rgba(255, 249, 216, 0.3)')
  glow.addColorStop(1, 'rgba(255, 249, 216, 0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, POSTER_W, POSTER_H)

  const big: [number, number, number, number, number][] = [
    [92, 96, 24, 0.8, -0.25],
    [232, 58, 13, 0.68, 0.2],
    [442, 92, 16, 0.66, -0.15],
    [1356, 94, 24, 0.8, 0.25],
    [1488, 196, 15, 0.68, -0.2],
    [1500, 502, 24, 0.76, -0.25],
    [88, 512, 21, 0.72, 0.2],
    [352, 596, 16, 0.64, 0.1],
    [1232, 592, 18, 0.68, -0.15],
    [592, 50, 11, 0.52, 0.3],
    [1020, 606, 12, 0.55, -0.3],
    [1558, 372, 12, 0.52, 0.2],
    [38, 318, 12, 0.5, -0.1],
    [640, 190, 9, 0.42, 0.3],
    [972, 196, 9, 0.42, -0.2],
  ]
  for (const [x, y, r, a, rot] of big) drawStarShape(ctx, x, y, r, '#fff3c9', a, rot)

  const rnd = lcg(431)
  for (let i = 0; i < 28; i++) {
    drawStarShape(
      ctx,
      20 + rnd() * (POSTER_W - 40),
      16 + rnd() * (POSTER_H - 32),
      3.5 + rnd() * 6,
      '#fff4cf',
      0.42 + rnd() * 0.32,
      rnd() * 0.8 - 0.4
    )
  }
  drawDots(ctx, 777, 16, 1.6, 3.8, 0.28, 0.5, '#fff7da')
}

/** 雪花：冰蓝底 + 淡蓝落羽（参考图四） */
function paintSkySnow(ctx: Ctx): void {
  const g = ctx.createLinearGradient(0, 0, 0, POSTER_H)
  g.addColorStop(0, '#afd6f0')
  g.addColorStop(0.55, '#aad3ee')
  g.addColorStop(1, '#a5cfea')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, POSTER_W, POSTER_H)

  const glow = ctx.createRadialGradient(800, 290, 80, 800, 290, 680)
  glow.addColorStop(0, 'rgba(255,255,255,0.2)')
  glow.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, POSTER_W, POSTER_H)

  /* 落羽：绕四边散开，大小、角度错落；中间留给卡片和文案 */
  const feathers: [number, number, number, number, number][] = [
    [188, 70, 74, -0.62, 0.42],
    [330, 122, 52, 0.55, 0.38],
    [470, 62, 42, -0.35, 0.36],
    [64, 164, 56, 0.95, 0.38],
    [40, 306, 52, 1.28, 0.36],
    [142, 452, 62, 0.42, 0.4],
    [86, 590, 50, -0.25, 0.36],
    [262, 606, 44, 0.4, 0.34],
    [462, 594, 54, -0.55, 0.38],
    [626, 616, 38, 0.45, 0.32],
    [1412, 70, 74, 0.62, 0.42],
    [1270, 122, 52, -0.55, 0.38],
    [1130, 62, 42, 0.35, 0.36],
    [1536, 164, 56, -0.95, 0.38],
    [1560, 306, 52, -1.28, 0.36],
    [1458, 452, 62, -0.42, 0.4],
    [1514, 590, 50, 0.25, 0.36],
    [1338, 606, 44, -0.4, 0.34],
    [1138, 594, 54, 0.55, 0.38],
    [974, 616, 38, -0.45, 0.32],
    [706, 56, 36, 0.28, 0.32],
    [890, 56, 36, -0.28, 0.32],
  ]
  for (const [x, y, len, rot, a] of feathers) {
    drawFloatingFeather(ctx, x, y, len, rot, a, '#f4fbff', 'rgba(255,255,255,0.4)')
  }

  drawDots(ctx, 552, 14, 1.6, 3.6, 0.26, 0.46)
}

interface AngelSkin {
  sky: (ctx: Ctx) => void
  /** 顶部「Y&H」与底部文案的字色：跟着底色走，蓝底/黄底上不硬用粉字 */
  header: string
  caption: string
  photoShadow: string
}

const ANGEL_SKINS: Record<WingStyle, AngelSkin> = {
  stitch: { sky: paintSkyStitch, header: '#d86280', caption: '#a45066', photoShadow: 'rgba(150, 70, 92, 0.34)' },
  snow: { sky: paintSkySnow, header: '#2f82c4', caption: '#2c6a9e', photoShadow: 'rgba(50, 104, 150, 0.3)' },
  soft: { sky: paintSkySoft, header: '#dd6680', caption: '#a45066', photoShadow: 'rgba(150, 70, 92, 0.32)' },
  cream: { sky: paintSkyCream, header: '#d98c22', caption: '#946013', photoShadow: 'rgba(140, 100, 40, 0.3)' },
}

/* ============================================================
   三套模板
   ============================================================ */

const dayTextOf = (days: number) => String(Math.max(0, Math.round(days)))

function paintBrandHeader(ctx: Ctx, x: number, y: number, color: string, size = 30): void {
  ctx.save()
  ctx.font = fontSpec(600, size, SERIF_STACK)
  ctx.fillStyle = color
  drawSpaced(ctx, BRAND, x, y, 4.5)
  ctx.restore()
}

/** 天使：四套「翅膀 + 背景」皮肤，照片和大数字都压在中间 */
function paintAngel(ctx: Ctx, o: PosterOptions, img: HTMLImageElement | null, num: string): void {
  const skin = ANGEL_SKINS[o.wing]
  skin.sky(ctx)

  paintWing(ctx, o.wing, 'left')
  paintWing(ctx, o.wing, 'right')

  paintBrandHeader(ctx, 800, 54, skin.header, 42)

  const px = 550
  const py = 70
  const pw = 500
  const ph = 450
  const pr = 38

  ctx.save()
  ctx.shadowColor = skin.photoShadow
  ctx.shadowBlur = 44
  ctx.shadowOffsetY = 20
  roundRect(ctx, px, py, pw, ph, pr)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.restore()

  paintImageBox(ctx, img, px, py, pw, ph, pr, { focusY: 0.4, clarity: o.photoClarity })

  ctx.save()
  roundRect(ctx, px, py, pw, ph, pr)
  ctx.clip()
  const veil = ctx.createLinearGradient(0, py, 0, py + ph)
  veil.addColorStop(0, 'rgba(46, 22, 30, 0.32)')
  veil.addColorStop(0.28, 'rgba(46, 22, 30, 0.06)')
  veil.addColorStop(0.65, 'rgba(46, 22, 30, 0.08)')
  veil.addColorStop(1, 'rgba(46, 22, 30, 0.38)')
  ctx.fillStyle = veil
  ctx.fillRect(px, py, pw, ph)
  ctx.restore()

  ctx.save()
  ctx.font = fontSpec(500, 25, SANS_STACK)
  ctx.fillStyle = 'rgba(255,255,255,0.96)'
  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)'
  ctx.shadowBlur = 10
  ctx.shadowOffsetY = 2
  drawSpaced(ctx, WITH_LINE, 800, py + 54, 1.5)
  ctx.restore()

  ctx.save()
  ctx.font = fontSpec(600, 17, SERIF_STACK)
  ctx.fillStyle = 'rgba(255,255,255,0.86)'
  ctx.shadowColor = 'rgba(0, 0, 0, 0.32)'
  ctx.shadowBlur = 8
  ctx.shadowOffsetY = 2
  drawSpaced(ctx, BRAND, 800, py + ph - 24, 2.6)
  ctx.restore()

  const size = numberSize(ctx, num, 196, 430)
  drawBigNumber(ctx, num, 800, 372, {
    size,
    maxWidth: 430,
    fill: '#ffffff',
    shadow: 'rgba(88, 28, 46, 0.45)',
    shadowBlur: 26,
    shadowY: 8,
  })

  drawCaption(ctx, {
    text: o.text,
    font: o.font,
    x: 800,
    y: 604,
    maxWidth: 1180,
    color: skin.caption,
    size: 34,
  })
}

function drawTape(ctx: Ctx, x: number, y: number, angle: number, w: number, h: number, color: string): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  roundRect(ctx, -w / 2, -h / 2, w, h, 4)
  ctx.fillStyle = color
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'
  ctx.lineWidth = 2
  for (let lx = -w / 2 + 12; lx < w / 2 - 6; lx += 16) {
    ctx.beginPath()
    ctx.moveTo(lx, -h / 2 + 5)
    ctx.lineTo(lx + 8, h / 2 - 5)
    ctx.stroke()
  }
  ctx.restore()
}

/** 波点：4:3 横版，圆点底 + 拍立得白框 + 两角胶带，照片稍微带一点手账味 */
function paintPolka(ctx: Ctx, o: PosterOptions, img: HTMLImageElement | null, num: string): void {
  const W = CARD_W
  const H = CARD_H
  const g = ctx.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, '#fbdbe1')
  g.addColorStop(1, '#f5bcc9')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)

  ctx.fillStyle = 'rgba(255,255,255,0.58)'
  const step = 74
  for (let row = 0; row * step < H + step; row++) {
    const y = row * step - 8
    const offset = row % 2 === 0 ? 0 : step / 2
    for (let x = offset - step; x < W + step; x += step) {
      ctx.beginPath()
      ctx.arc(x, y, 9, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  paintBrandHeader(ctx, 800, 106, '#cf637f', 40)

  const fx = 326
  const fy = 160
  const fw = 948
  const fh = 790
  const fr = 34
  const pad = 26

  ctx.save()
  ctx.shadowColor = 'rgba(168, 82, 102, 0.34)'
  ctx.shadowBlur = 44
  ctx.shadowOffsetY = 18
  roundRect(ctx, fx, fy, fw, fh, fr)
  ctx.fillStyle = '#fffdfd'
  ctx.fill()
  ctx.restore()

  const ix = fx + pad
  const iy = fy + pad
  const iw = fw - pad * 2
  const ih = fh - pad * 2
  paintImageBox(ctx, img, ix, iy, iw, ih, 18, { focusY: 0.4, clarity: o.photoClarity })

  ctx.save()
  roundRect(ctx, ix, iy, iw, ih, 18)
  ctx.clip()
  const veil = ctx.createLinearGradient(0, iy, 0, iy + ih)
  veil.addColorStop(0, 'rgba(46, 22, 30, 0.3)')
  veil.addColorStop(0.3, 'rgba(46, 22, 30, 0.05)')
  veil.addColorStop(0.68, 'rgba(46, 22, 30, 0.08)')
  veil.addColorStop(1, 'rgba(46, 22, 30, 0.36)')
  ctx.fillStyle = veil
  ctx.fillRect(ix, iy, iw, ih)
  ctx.restore()

  ctx.save()
  ctx.font = fontSpec(500, 28, SANS_STACK)
  ctx.fillStyle = 'rgba(255,255,255,0.96)'
  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)'
  ctx.shadowBlur = 10
  ctx.shadowOffsetY = 2
  drawSpaced(ctx, WITH_LINE, 800, iy + 70, 1.8)
  ctx.restore()

  const size = numberSize(ctx, num, 320, 790)
  drawBigNumber(ctx, num, 800, 684, {
    size,
    maxWidth: 790,
    fill: '#ffffff',
    shadow: 'rgba(88, 28, 46, 0.45)',
    shadowBlur: 28,
    shadowY: 8,
  })

  drawTape(ctx, fx + 70, fy + 4, -0.34, 172, 42, 'rgba(250, 206, 170, 0.86)')
  drawTape(ctx, fx + fw - 70, fy + 4, 0.34, 172, 42, 'rgba(176, 210, 238, 0.86)')

  drawCaption(ctx, {
    text: o.text,
    font: o.font,
    x: 800,
    y: 1074,
    maxWidth: 1280,
    color: '#a64f66',
    size: 40,
  })
}

/** 透明相机：4:3 横版，暗色取景框 + 四角对焦括号 + 色散大数字 */
function paintCamera(ctx: Ctx, o: PosterOptions, img: HTMLImageElement | null, num: string): void {
  const W = CARD_W
  const H = CARD_H
  const g = ctx.createLinearGradient(0, 0, W, H)
  g.addColorStop(0, '#2c2229')
  g.addColorStop(1, '#191317')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)

  const glow = ctx.createRadialGradient(800, 560, 80, 800, 560, 800)
  glow.addColorStop(0, 'rgba(242, 166, 180, 0.22)')
  glow.addColorStop(1, 'rgba(242, 166, 180, 0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, W, H)

  // 胶片齿孔
  ctx.fillStyle = 'rgba(255,255,255,0.09)'
  for (let y = 78; y < H - 34; y += 64) {
    roundRect(ctx, 30, y, 16, 32, 5)
    ctx.fill()
    roundRect(ctx, W - 46, y, 16, 32, 5)
    ctx.fill()
  }

  // 顶部取景信息
  ctx.save()
  ctx.beginPath()
  ctx.arc(104, 88, 7, 0, Math.PI * 2)
  ctx.fillStyle = '#f47c95'
  ctx.fill()
  ctx.font = fontSpec(600, 18, MONO_STACK)
  ctx.fillStyle = 'rgba(255,255,255,0.66)'
  ctx.textBaseline = 'middle'
  ctx.fillText('REC', 122, 89)
  ctx.restore()

  ctx.save()
  ctx.font = fontSpec(600, 36, SERIF_STACK)
  ctx.fillStyle = 'rgba(255,255,255,0.9)'
  drawSpaced(ctx, BRAND, 800, 96, 5.5)
  ctx.restore()

  ctx.save()
  ctx.font = fontSpec(600, 18, MONO_STACK)
  ctx.fillStyle = 'rgba(255,255,255,0.55)'
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  ctx.fillText(`DAY ${num}`, 1518, 89)
  ctx.restore()

  const px = 280
  const py = 160
  const pw = 1040
  const ph = 790
  const pr = 32

  paintImageBox(ctx, img, px, py, pw, ph, pr, {
    focusY: 0.4,
    tone: ['#3b2d35', '#241b21'],
    heartAlpha: 0.2,
    clarity: o.photoClarity,
  })

  ctx.save()
  roundRect(ctx, px, py, pw, ph, pr)
  ctx.clip()
  const sheen = ctx.createLinearGradient(px, py, px + pw, py + ph)
  sheen.addColorStop(0, 'rgba(255,255,255,0.16)')
  sheen.addColorStop(0.32, 'rgba(255,255,255,0.03)')
  sheen.addColorStop(0.7, 'rgba(255,255,255,0)')
  sheen.addColorStop(1, 'rgba(255,255,255,0.05)')
  ctx.fillStyle = sheen
  ctx.fillRect(px, py, pw, ph)
  const veil = ctx.createLinearGradient(0, py, 0, py + ph)
  veil.addColorStop(0, 'rgba(12, 8, 10, 0.36)')
  veil.addColorStop(0.34, 'rgba(12, 8, 10, 0.04)')
  veil.addColorStop(0.62, 'rgba(12, 8, 10, 0.08)')
  veil.addColorStop(1, 'rgba(12, 8, 10, 0.4)')
  ctx.fillStyle = veil
  ctx.fillRect(px, py, pw, ph)
  ctx.restore()

  // 四角对焦括号，摆在照片外面一点
  ctx.save()
  ctx.strokeStyle = 'rgba(255,255,255,0.88)'
  ctx.lineWidth = 5
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const ox = 26
  const arm = 46
  const x0 = px - ox
  const y0 = py - ox
  const x1 = px + pw + ox
  const y1 = py + ph + ox
  ctx.beginPath()
  ctx.moveTo(x0, y0 + arm)
  ctx.lineTo(x0, y0)
  ctx.lineTo(x0 + arm, y0)
  ctx.moveTo(x1 - arm, y0)
  ctx.lineTo(x1, y0)
  ctx.lineTo(x1, y0 + arm)
  ctx.moveTo(x1, y1 - arm)
  ctx.lineTo(x1, y1)
  ctx.lineTo(x1 - arm, y1)
  ctx.moveTo(x0 + arm, y1)
  ctx.lineTo(x0, y1)
  ctx.lineTo(x0, y1 - arm)
  ctx.stroke()
  ctx.restore()

  ctx.save()
  ctx.font = fontSpec(500, 28, SANS_STACK)
  ctx.fillStyle = 'rgba(255,255,255,0.92)'
  ctx.shadowColor = 'rgba(0,0,0,0.4)'
  ctx.shadowBlur = 10
  drawSpaced(ctx, WITH_LINE, 800, py + 70, 1.8)
  ctx.restore()

  const size = numberSize(ctx, num, 320, 820)
  ctx.save()
  ctx.font = fontSpec(800, size, SANS_STACK)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = 'rgba(122, 224, 255, 0.36)'
  ctx.fillText(num, 792, 686)
  ctx.fillStyle = 'rgba(255, 126, 164, 0.42)'
  ctx.fillText(num, 808, 686)
  ctx.restore()

  drawBigNumber(ctx, num, 800, 686, {
    size,
    maxWidth: 820,
    fill: '#ffffff',
    shadow: 'rgba(0, 0, 0, 0.45)',
    shadowBlur: 28,
    shadowY: 8,
  })

  drawCaption(ctx, {
    text: o.text,
    font: o.font,
    x: 800,
    y: 1074,
    maxWidth: 1280,
    color: 'rgba(250, 226, 232, 0.94)',
    size: 40,
    shadow: 'rgba(0,0,0,0.4)',
  })

  ctx.save()
  ctx.font = fontSpec(500, 15, MONO_STACK)
  ctx.fillStyle = 'rgba(255,255,255,0.28)'
  drawSpaced(ctx, 'yyyhhh · Y&H', 800, 1152, 3.4)
  ctx.restore()
}

/* ============================================================
   对外入口
   ============================================================ */

/**
 * 把整张卡片画到 ctx 上，画布可以是任意尺寸（按模板设计稿等比缩放）。
 * ctx 需要已经是最终像素尺寸；不传宽高时取该模板的设计稿尺寸。
 * 这里负责清屏与按比例缩放，不改动调用方的变换。
 */
export function paintPoster(
  ctx: Ctx,
  o: PosterOptions,
  img: HTMLImageElement | null,
  width: number = POSTER_SIZES[o.template].w,
  height: number = POSTER_SIZES[o.template].h
): void {
  const design = POSTER_SIZES[o.template]
  const num = dayTextOf(o.days)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, width, height)
  ctx.scale(width / design.w, height / design.h)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  switch (o.template) {
    case 'angel':
      paintAngel(ctx, o, img, num)
      break
    case 'polka':
      paintPolka(ctx, o, img, num)
      break
    case 'camera':
      paintCamera(ctx, o, img, num)
      break
  }
  ctx.restore()
}

/** 翅膀样式的正方形缩略图：直接把左翅位图缩进方块里，底色由调用方垫 */
export function paintWingThumb(ctx: Ctx, style: WingStyle, size: number): void {
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, size, size)
  const im = wingImgs[style].left
  if (im) {
    const box = size * 0.86
    const s = Math.min(box / im.naturalWidth, box / im.naturalHeight)
    const w = im.naturalWidth * s
    const h = im.naturalHeight * s
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(im, (size - w) / 2, (size - h) / 2, w, h)
  }
  ctx.restore()
}

/** 导出整张 PNG；画布取各模板设计稿原尺寸，保证存下来清晰 */
export async function renderPosterBlob(o: PosterOptions, img: HTMLImageElement | null): Promise<Blob> {
  /* 翅膀是位图：等它到位再落笔，免得手快存下一张没有翅膀的卡片 */
  await preloadPosterWings()
  const { w, h } = POSTER_SIZES[o.template]
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('当前浏览器不支持画布导出')
  paintPoster(ctx, o, img, w, h)
  return await new Promise<Blob>((resolve, reject) => {
    try {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob)
        else reject(new Error('图片没有生成出来'))
      }, 'image/png')
    } catch (err) {
      reject(err instanceof Error ? err : new Error('图片没有生成出来'))
    }
  })
}

/* ---------- 记住上次的选择 ---------- */

export interface PosterPrefs {
  template: PosterTemplate
  wing: WingStyle
  font: PosterFont
  text: string
  photoId: string | null
  /** 照片清晰度 0–1：0 最强虚化，1 清晰 */
  clarity: number
}

export const DEFAULT_POSTER_PREFS: PosterPrefs = {
  template: 'angel',
  wing: 'stitch',
  font: 'serif',
  text: '',
  photoId: null,
  clarity: 1,
}

const PREFS_KEY = 'yyyhhh:poster:v1'

/** localStorage 在无痕模式下会抛，读不出来就退回默认值，不能拦住整个面板 */
export function readPosterPrefs(): PosterPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY)
    if (!raw) return { ...DEFAULT_POSTER_PREFS }
    const v = JSON.parse(raw) as (Partial<PosterPrefs> & { opacity?: unknown }) | null
    if (!v || typeof v !== 'object') return { ...DEFAULT_POSTER_PREFS }
    const template = TEMPLATES.some((t) => t.id === v.template)
      ? (v.template as PosterTemplate)
      : DEFAULT_POSTER_PREFS.template
    const wing = WINGS.some((w) => w.id === v.wing) ? (v.wing as WingStyle) : DEFAULT_POSTER_PREFS.wing
    const font = FONTS.some((f) => f.id === v.font) ? (v.font as PosterFont) : DEFAULT_POSTER_PREFS.font
    const text = typeof v.text === 'string' ? v.text.slice(0, POSTER_MAX_TEXT) : ''
    const photoId = typeof v.photoId === 'string' ? v.photoId : null
    // 旧字段 opacity 只用来兼容迁移，读到后按清晰度语义继续（1 为清晰）
    const rawClarity =
      typeof v.clarity === 'number' && Number.isFinite(v.clarity)
        ? v.clarity
        : typeof v.opacity === 'number' && Number.isFinite(v.opacity)
          ? v.opacity
          : DEFAULT_POSTER_PREFS.clarity
    const clarity = Math.min(1, Math.max(0, rawClarity))
    return { template, wing, font, text, photoId, clarity }
  } catch {
    return { ...DEFAULT_POSTER_PREFS }
  }
}

export function writePosterPrefs(p: PosterPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(p))
  } catch {
    /* 无痕模式：这次会话里仍然有效 */
  }
}
