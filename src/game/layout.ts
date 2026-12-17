import { clamp } from './course.ts'

/** One shared projection for physics, touch aiming, HUD gates and sprites. */
export function projection(w: number, h: number, pixelRatio = 1) {
  const ratio = w / h
  const portrait = ratio < .94
  const short = h/pixelRatio < 500 && !portrait
  const s = Math.min(h / 800, w / 850)
  const margin = portrait ? h * .21 : short ? h * .19 : h * .139
  const top = margin
  const span = h - margin - (portrait ? h * .203 : short ? h * .158 : h * .122)
  const player = w * (portrait ? .313 : .28)
  const speed = w * (portrait ? .342 : .31)
  const avatar = Math.max(s * 113, Math.min(168*s, w*(portrait?.166:.149)))
  const token = Math.min(.058*w, Math.max(h * .043, 22*s))
  const screenY = (unit: number) => top + span * unit
  const toUnit = (py: number) => clamp((py-top)/span, .04,.96)
  return { w, h, portrait, short, top, span, s, player, speed, avatar, token, screenY, toUnit }
}
export type Projection = ReturnType<typeof projection>
