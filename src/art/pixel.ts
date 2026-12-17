/** Small integer-grid paint kit. Sprite frames are baked once on boot. */
export type Color = string
export function paint(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const img = document.createElement('canvas')
  img.width = width
  img.height = height
  const ctx = img.getContext('2d')!
  ctx.imageSmoothingEnabled = false
  draw(ctx)
  return img
}

export function pixels(w: number, h: number, build: (p: Ink) => void) {
  return paint(w, h, ctx => build(new Ink(ctx)))
}

export class Ink {
  c: CanvasRenderingContext2D
  constructor(c: CanvasRenderingContext2D) { this.c = c }
  rect(color: Color, x: number, y: number, w = 1, h = 1) {
    this.c.fillStyle = color
    this.c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
  }
  line(color: Color, x: number, y: number, u: number, v: number, w = 1) {
    const n = Math.ceil(Math.max(1, Math.abs(u - x), Math.abs(v - y)))
    this.c.fillStyle = color
    for (let i = 0; i <= n; i++) this.c.fillRect(Math.round(x + (u - x) * i / n), Math.round(y + (v - y) * i / n), w, w)
  }
  oval(c: Color, x: number, y: number, rx: number, ry = rx) {
    this.c.fillStyle = c
    for (let j = -ry; j <= ry; j++) {
      const dx = Math.round(Math.sqrt(1 - (j / ry) ** 2) * rx)
      this.c.fillRect(Math.round(x) - dx, Math.round(y + j), 2 * dx + 1, 1)
    }
  }
  poly(c: Color, ...xy: number[]) {
    const ys = xy.filter((_, i) => i % 2)
    const end = Math.max(...ys)
    this.c.fillStyle = c
    for (let y = Math.floor(Math.min(...ys)); y <= end; y++) {
      const crossings = []
      for (let i = 0; i < xy.length; i += 2) {
        const j = (i + 2) % xy.length
        const a = xy[i + 1], b = xy[j + 1]
        if ((a <= y && b > y) || (b <= y && a > y)) {
          crossings.push(xy[i] + (xy[j] - xy[i]) * (y - a) / (b - a))
        }
      }
      crossings.sort((a, b) => a - b)
      for (let k = 0; k + 1 < crossings.length; k += 2) {
        const x = Math.round(crossings[k])
        this.c.fillRect(x, y, Math.round(crossings[k + 1]) - x + 1, 1)
      }
    }
  }
  spark(color: Color, x: number, y: number, size: number) {
    this.line(color, x-size, y, x+size, y)
    this.line(color, x, y-size, x, y+size)
    if (size >= 3) this.rect(color, x-1, y-1, 3, 3)
    if (size >= 6) this.rect(color, x-2, y-2, 5, 5)
  }
}
