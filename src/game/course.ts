/** Course data uses eighths of a second. At 120 BPM one beat is four pulses. */
export const PULSES = 8
export const SECTOR = 16 * PULSES
export const SECTORS = 6
export const DURATION = SECTORS * SECTOR / PULSES
export const FLIGHT_MIN = 0.045
export const FLIGHT_MAX = 1 - FLIGHT_MIN
export const GOAL = 4
export const GLITCH_COST = 4
export const BLOCKER_COST = 8
export const MODES = ['easy', 'normal', 'hard', 'nightmare'] as const
export type Difficulty = typeof MODES[number]
export const DIFFICULTIES = {
  easy:      { name: 'Easy',      goal: GOAL, targets: [12,19,17,24,19,26], reach: .069, dash: .154, context: .17,  wing: .09,  blockers: 0 },
  normal:    { name: 'Normal',    goal: 4,    targets: [17,30,22,32,24,34], reach: .063, dash: .122, context: .13,  wing: .046, blockers: 0 },
  hard:      { name: 'Hard',      goal: 5,    targets: [27,38,28,40,28,40], reach: .056, dash: .100, context: .11,  wing: .044, blockers: 1 },
  nightmare: { name: 'Nightmare', goal: 6,    targets: [29,40,29,42,30,42], reach: .049, dash: .086, context: .093, wing: .034, blockers: 2 },
} as const
export const SECTOR_NAMES = ['Cold start', 'Parallel paths', 'Open weights', 'The swarm', 'Context collapse', 'Last deploy']
export const MODELS = {
  swarm: { name: 'Swarm', effect: 'Two extra agents', sigil: 'swarm' },
  context: { name: 'Long context', effect: 'Wider token reach', sigil: 'context' },
  cache: { name: 'Flash', effect: 'Dash twice as often', sigil: 'cache' },
  local: { name: 'Local', effect: 'One shield per leg', sigil: 'local' },
  turbo: { name: 'Overclock', effect: '2× future points', sigil: 'turbo' },
  open: { name: 'Open weights', effect: '+6 now and next leg', sigil: 'open' },
} as const
export type Model = keyof typeof MODELS
export type Drop = { at: number; top: Model; bottom: Model }
export type Spark = { at: number; y: number; charge: number; alt: boolean; bypass?: boolean }
export type Glitch = { at: number; y: number; size: number; swing: number; wall: boolean; blocker?: boolean }
export type Course = {
  difficulty: Difficulty
  seed: number
  sparks: Spark[]
  glitches: Glitch[]
  drops: Drop[]
  route: number[]
  targets: number[]
}
export function randomSequence(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let x = Math.imul(seed ^ (seed >>> 15), seed | 1)
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61)
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}
export function dailySeed(now = new Date()) {
  return Number(now.toISOString().slice(0, 10).replaceAll('-', ''))
}
export const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]
export const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x))
export const mix = (a: number, b: number, f: number) => a + (b - a) * f
export const smooth = (n: number) => (n = clamp(n, 0, 1), n * n * (3 - 2 * n))

// Authored altitude contours. The gaps between phrases give beginners time
// to recover. Mirroring and stretching them preserves a flyable main line.
const climbs = [
  [.50,.50,.50,.30,.23,.47,.70,.70,.45,.28,.45,.5,.5,.5,.5,.5,.5],
  [.50,.50,.39,.18,.36,.63,.79,.57,.30,.30,.58,.78,.62,.34,.44,.5,.5],
  [.50,.52,.71,.64,.34,.15,.41,.69,.46,.24,.52,.5,.5,.5,.5,.5,.5],
  [.50,.50,.23,.47,.78,.55,.25,.13,.43,.75,.70,.46,.17,.42,.71,.5,.5],
  [.50,.51,.22,.33,.68,.85,.57,.25,.41,.74,.50,.5,.5,.5,.5,.5,.5],
  [.50,.50,.80,.62,.27,.15,.49,.79,.53,.23,.45,.76,.53,.19,.53,.5,.5],
]
const PHRASE = 24
const REST_CENTER = 21
const BRANCH_RADIUS = 5
const choices: [Model, Model][] = [['swarm','context'], ['cache','local'], ['turbo','open']]

/**
 * A detour sits in a rest between gold phrases. On Nightmare, two
 * phrases separate blockers, leaving six seconds to recharge a dash.
 */
function branchTimes(mode: Difficulty, leg: number, first: number, rand: () => number) {
  const count = DIFFICULTIES[mode].blockers
  if (!count && !leg) return []
  const slots = leg % 2 ? 4 : 3
  const rest = first + REST_CENTER
  if (count === 2) {
    const left = slots === 4 && rand() > .5 ? 1 : 0
    return [rest + left * PHRASE, rest + (left + 2) * PHRASE]
  }
  const i = leg === 1 ? 0 : Math.floor(rand() * slots)
  return [rest + i * PHRASE]
}

/**
 * Fold a phrase between two known elevations. Every turn keeps enough
 * time to reach the next mandatory point with keyboard steering. Alternate
 * long sweeps and shorter hops as the player progresses through the night.
 */
function remix(course: Course, leg: number, branches: number[], first: number, last: number, rand: () => number) {
  const { route, difficulty: mode } = course
  const landing = last + 6
  const rank = DIFFICULTIES[mode].blockers
  const length = SECTOR * (leg + 1)
  let time = leg === 0 ? 14 : 12, altitude = .5
  const start = route.length
  while (route.length < start + time) route.push(altitude)
  let direction = rand() < .5 ? -1 : 1
  const beat = [leg ? 9.85 : 12.5, 9.2, 8.3][rank] - leg * .35
  for (const end of [...branches.map(t => t - BRANCH_RADIUS), landing]) {
    const gap = end - time
    const steps = Math.max(1, Math.round(gap / beat))
    const destination = end === landing ? .5 : .5 + direction * (.09 + .2 * rand())
    const step = gap / steps
    const limit = ([leg ? .525 : .42, .535, .58][rank] + .005 * leg) * step / PULSES
    for (let i = 1; i <= steps; i++) {
      const room = limit * (steps - i)
      const swing = .13 + .15 * rand() + .022 * rank + leg * .007
      const next = clamp(.5 + swing * direction, Math.max(altitude - limit, destination - room),
        Math.min(altitude + limit, destination + room))
      const from = time + (i - 1) * step
      while (route.length < start + time + i * step) {
        const u = (route.length - start - from) / step
        route.push(mix(altitude, next, mix(u, smooth(u), .72)))
      }
      altitude = next
      direction *= -1
    }
    // A flat entry and exit let players choose the safe blue arc by eye.
    time = end + 2 * BRANCH_RADIUS
    while (route.length < Math.min(length, start + time)) route.push(altitude)
  }
  while (route.length < length) route.push(.5)

  // Do not hide reversals in an empty phrase. Match the straight line
  // a pilot can infer from the last and next visible gold pickups.
  for (let p = start + first + REST_CENTER; p + 3 <= start + last; p += PHRASE) {
    for (let d = -2; d <= 2; d++) route[p + d] = mix(route[p - 3], route[p + 3], (d + 3) / 6)
  }
}

function challenges(course: Course, rand: () => number, leg: number, branches: number[], end: number) {
  const { difficulty, route, glitches, sparks } = course
  const rank = DIFFICULTIES[difficulty].blockers
  const start = leg * SECTOR
  for (const center of branches) {
    const at = start + center, y = route[at]
    const dir = y < .5 ? 1 : -1
    for (let i = -2; i <= 2; i++) {
      const offset = [.21, .165, .065][Math.abs(i)]
      sparks.push({at: at + 2 * i, y: y + dir * offset, charge: 2, alt: true, bypass: true})
    }
    if (rank) glitches.push({at, y, size: .092, wall: true, swing: 0, blocker: true})
  }
  const interval = [15,14,12,11,10,9][leg] - rank
  const clearance = [.119,.109,.103][rank] - .007 * leg
  for (let t = leg === 0 ? 35 : 22; t < end - 2; t += interval) {
    if (branches.some(b => Math.abs(b - t) < 8)) continue
    const at = start + t
    const y = route[at]
    const side = y < .4 ? 1 : y > .6 ? -1 : rand() < .5 ? 1 : -1
    const pair = rand() < .21 + .15 * rank + .07 * leg
    for (const sign of pair ? [side, -side] : [side]) {
      const wall = pair || rand() < .28
      const size = wall ? .091 : .054
      const pos = y + sign * (size + clearance + rand() * .035)
      if (pos > .98 || pos < .02) continue
      glitches.push({at, y: pos, size, wall, swing: sign * (.012 + .008 * rank + .005 * leg)})
    }
  }
}

export function generateCourse(seed: number, difficulty: Difficulty = 'easy'): Course {
  const rand = randomSequence(seed)
  const sparks: Spark[] = [], glitches: Glitch[] = [], drops: Drop[] = [], route: number[] = []
  const course = { seed: seed >>> 0, difficulty, sparks, glitches, drops, route, targets: [...DIFFICULTIES[difficulty].targets] }
  const classic = difficulty === 'easy'
  for (let leg = 0; leg < SECTORS; leg++) {
    const start = leg * SECTOR
    const hasDrop = leg % 2 === 0
    const end = hasDrop ? (classic || leg === 0 ? 84 : 86) : 114
    const first = leg === 0 ? 8 : 12
    const branches = classic ? [] : branchTimes(difficulty, leg, first, rand)
    const sign = rand() > .5 ? 1 : -1
    if (classic) {
      const knots = climbs[leg].map((p, i) => p === .5 ? .5 :
        clamp(.5 + (p - .5) * sign + (i > 2 ? (rand() - .5) * .088 : 0), .12, .88))
      for (let t = 0; t < SECTOR; t++) {
        const i = Math.floor(t / PULSES)
        route.push(mix(knots[i], knots[i + 1], smooth(t % PULSES / PULSES)))
      }
    } else {
      remix(course, leg, branches, first, end, rand)
    }
    for (let t = first; t <= end; t += 2) {
      // Leave space for a breath or a detour between phrases.
      if ((t - first) % PHRASE >= REST_CENTER - 1) continue
      const at = start + t
      const y = route[at]
      sparks.push({ at, y, charge: (t - first) % 8 === 4 ? 1 : 0, alt: false })
      // A short second route rewards moving away from the safest line.
      if (classic && leg >= 1 && ((t >= 32 && t <= 44) || (leg >= 3 && t >= 66 && t <= 78))) {
        const offset = (t < 60 ? 1 : -1) * sign
        const altY = clamp(y + .28 * offset, .09, .91)
        if (Math.abs(altY - y) > .17) sparks.push({ at, y: altY, charge: 2, alt: true })
      }
    }
    if (!classic) {
      challenges(course, rand, leg, branches, end)
    } else {
      // Preserve the original hazard order and random draws for old replays.
      const gap = [.26,.235,.215,.20,.184,.174][leg]
      for (let t = leg === 0 ? 35 : 22; t < end - 2; t += [18,14,12,11,10,9][leg]) {
        const at = start + t
        const y = route[at]
        const side = y < .4 ? 1 : y > .6 ? -1 : (rand() < .5 ? 1 : -1)
        const double = leg >= 1 && rand() < .32 + .09 * leg
        for (const dir of double ? [side, -side] : [side]) {
          const pos = y + dir * (gap + rand() * .055)
          if (pos < .02 || pos > .98) continue
          const wall = leg >= 1 && (double || rand() < .32)
          glitches.push({ at, y: pos, size: wall ? .091 : .054, wall, swing: leg >= 2 ? dir * (.018 + .005 * leg) : 0 })
        }
      }
    }
    if (hasDrop) {
      const pair = choices[leg / 2]
      const order = rand() > .5 ? 0 : 1
      drops.push({ at: start + 110, top: pair[order], bottom: pair[1 - order] })
    }
  }
  if (!classic) {
    sparks.sort((a, b) => a.at - b.at)
    glitches.sort((a, b) => a.at - b.at)
  }
  return course
}

export function glitchY(g: Glitch, pulse: number) {
  return g.y + g.swing * Math.sin((g.at - pulse) * .44)
}
