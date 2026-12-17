import {
  type Course, type Model, type Glitch, type Spark, PULSES, SECTOR, SECTORS, type Difficulty, DIFFICULTIES, GLITCH_COST, BLOCKER_COST,
  FLIGHT_MIN, FLIGHT_MAX, DURATION, generateCourse, clamp, mix,
} from './course.ts'

export const HZ = 120
export const TICKS = DURATION * HZ
const SUB = HZ / PULSES
export const AGENT_MAX = 5
// Leave a full bike length between the exhaust and the first wingman.
export const lag = (pilot:number) => pilot === 0 ? 0 : pilot + 1
export const DASH_TIME = .75
export type Control = { axis: number; target: number | null }
export type FlightEvent =
  | { kind: 'token' | 'echo'; spark: Spark; pilot: number; points: number }
  | { kind: 'hit' | 'shield' | 'break'; glitch: Glitch; amount: number }
  | { kind: 'drop'; model: Model; high: boolean }
  | { kind: 'dash' | 'ready' }
  | { kind: 'forge' | 'miss'; leg: number; perfect: boolean; tokens: number; goal: number }
export type Tape = { difficulty: Difficulty; seed: number; positions: Uint8Array; boosts: number[] }
export type Pilot = { name: string; score: number; tower: number; splits: number[]; tape: Tape }
type Token = Spark & { owner: number; echoes: number }
type Hazard = Glitch & { passed: boolean }
export type Leg = { success: boolean; hits: number; tokens: number; goal: number; points: number; perfect: boolean }

/**
 * Rendering may interpolate freely. Every actual decision happens on the same
 * musical grid for live play and for challenges. The compact tape records
 * positions and dash times. A shared score is always recalculated on receipt.
 */
export class Flight {
  readonly course: Course
  readonly tape: Tape
  readonly tokens: Token[]
  readonly hazards: Hazard[]
  readonly models: Model[] = []
  readonly legs: Leg[] = []
  readonly events: FlightEvent[] = []
  readonly splits: number[] = []
  tick = 0
  y = .5
  velocity = 0
  streak = 0
  bestStreak = 0
  cargo = 0
  score = 0
  hits = 0
  legHits = 0
  collected = 0
  assists = 0
  echoes = 0
  tower = 0
  guard = false
  lastHit = -2
  lastDash = -20
  private sparkStart = 0
  private hazardStart = 0
  private lastMiss = 0
  private replay?: Tape
  private nextDash = 0

  constructor(seed: number, replay?: Tape, difficulty: Difficulty = 'easy') {
    this.course = generateCourse(seed, replay?.difficulty ?? difficulty)
    this.tokens = this.course.sparks.map(s => ({ ...s, owner: -1, echoes: 0 }))
    this.hazards = this.course.glitches.map(g => ({ ...g, passed: false }))
    this.tape = { difficulty: this.difficulty, seed: this.course.seed, positions: new Uint8Array(DURATION * PULSES), boosts: [] }
    this.replay = replay
  }

  get difficulty() { return this.course.difficulty }
  private get rules() { return DIFFICULTIES[this.difficulty] }
  get goal() { return this.rules.goal }
  get time() { return this.tick / HZ }
  get pulse() { return this.tick / SUB }
  get leg() { return Math.min(SECTORS - 1, this.legs.length) }
  get target() { return this.course.targets[this.leg] }
  get agents() { return Math.min(AGENT_MAX, Math.ceil(this.tower / 2) + (this.has('swarm') ? 2 : 0)) }
  get cooldown() { return this.has('cache') ? 2 : 4 }
  get dashLeft() { return Math.max(0, this.lastDash + this.cooldown - this.time) }
  get boosting() { return this.time < this.lastDash + DASH_TIME }
  get multiplier() { return (1 + Math.min(4, Math.floor(this.streak / 10))) * (this.has('turbo') ? 2 : 1) }
  get finished() { return this.tick === TICKS }
  get won() { return this.tower >= this.goal }
  get range() { return this.has('context') ? this.rules.context : this.boosting ? this.rules.dash : this.rules.reach }
  has(model: Model) { return this.models.includes(model) }

  dash() {
    if (this.finished || this.dashLeft > 1e-6) return false
    this.lastDash = this.time
    this.tape.boosts.push(this.tick)
    this.events.push({ kind: 'dash' })
    return true
  }

  step(control: Control) {
    if (this.finished) return
    if (this.replay && this.replay.boosts[this.nextDash] === this.tick) {
      this.dash()
      this.nextDash++
    }
    this.tick++
    if (this.replay) {
      const prev = this.y
      this.y = positionAt(this.replay, this.pulse)
      this.velocity = (this.y - prev) * HZ
    } else {
      const desired = control.target == null ? clamp(control.axis, -1, 1) * .85 :
        clamp((control.target - this.y) * 13, -1.02, 1.02)
      const brake = Math.abs(desired) < Math.abs(this.velocity)
      this.velocity = mix(this.velocity, desired, brake ? .23 : .15)
      this.y = clamp(this.y + this.velocity / HZ, FLIGHT_MIN, FLIGHT_MAX)
      if (this.y === FLIGHT_MAX || this.y === FLIGHT_MIN) this.velocity = 0
    }
    if (this.tick % SUB === 0) {
      const p = this.pulse
      this.tape.positions[p - 1] = Math.round(this.y * 255)
      this.resolve(p, this.tape.positions[p - 1] / 255)
    }
  }

  private resolve(p: number, y: number) {
    const drop = this.course.drops.find(d => d.at === p)
    if (drop) {
      const high = y < .5
      const model = high ? drop.top : drop.bottom
      this.models.push(model)
      if (model === 'local') this.guard = true
      if (model === 'open') this.cargo += 6
      this.events.push({ kind: 'drop', model, high })
    }
    while (this.hazardStart < this.hazards.length && this.hazards[this.hazardStart].at <= p) {
      const g = this.hazards[this.hazardStart++]
      if (Math.abs(g.y - y) > g.size + (this.boosting ? .084 : .013)) continue
      g.passed = true
      if (this.boosting) {
        const amount = 150 * this.multiplier
        this.score += amount
        this.events.push({ kind: 'break', glitch: g, amount })
      } else if (this.time - this.lastHit >= 1) {
        this.lastHit = this.time
        if (this.guard) {
          this.guard = false
          this.events.push({ kind: 'shield', glitch: g, amount: 0 })
        } else {
          const amount = Math.min(g.blocker ? BLOCKER_COST : GLITCH_COST, this.cargo)
          this.cargo -= amount
          this.legHits++
          this.hits++
          this.streak = 0
          this.events.push({ kind: 'hit', glitch: g, amount })
        }
      }
    }
    while (this.sparkStart < this.tokens.length && this.tokens[this.sparkStart].at < p - lag(AGENT_MAX)) this.sparkStart++
    for (let i = this.sparkStart; i < this.tokens.length; i++) {
      const spark = this.tokens[i]
      const gap = p - spark.at
      if (gap < 0) break
      if (gap === 1) continue
      const pilot = gap === 0 ? 0 : gap - 1
      if (pilot > this.agents) continue
      const dy = Math.abs(this.agentY(pilot, p) - spark.y)
      if (spark.owner === -1 && dy <= (pilot === 0 ? this.range : this.rules.wing)) {
        spark.owner = pilot
        this.cargo++
        this.collected++
        this.streak++
        this.bestStreak = Math.max(this.bestStreak, this.streak)
        if (pilot) this.assists++
        const points = (spark.alt ? 200 : 100) * this.multiplier * (this.boosting ? 2 : 1)
        this.score += points
        this.events.push({ kind: 'token', spark, pilot, points })
      } else if (pilot && spark.owner !== -1 && spark.charge && dy < .158) {
        const points = 25 * spark.charge * this.multiplier
        spark.echoes++
        this.echoes++
        this.score += points
        this.events.push({ kind: 'echo', spark, pilot, points })
      }
      // Optional, off-line tokens can be skipped without breaking a combo.
      if (pilot === this.agents && spark.owner < 0 && !spark.alt) {
        const blue = this.tokens[i + 1]
        if (blue?.alt && blue.at === spark.at && (blue.owner >= 0 ||
            Math.abs(this.agentY(pilot,p) - blue.y) <= (pilot === 0 ? this.range : this.rules.wing))) continue
        if (this.lastMiss + 2 === spark.at) this.streak = 0
        this.lastMiss = spark.at
      }
    }
    // Compare the same musical pulse in both flights, including bank bonuses.
    this.splits.push(this.score)
    if (!(p % SECTOR)) this.bank()
  }

  private bank() {
    const leg = this.leg
    const success = this.cargo >= this.target
    const perfect = success && this.legHits === 0
    const points = success ? (perfect ? 3000 : 1500) * (this.has('turbo') ? 2 : 1) : 0
    if (success) this.tower++
    this.score += points
    this.events.push({ kind: success ? 'forge' : 'miss', leg, perfect, tokens: this.cargo, goal: this.target })
    this.legs.push({ success, perfect, hits: this.legHits, tokens: this.cargo, goal: this.target, points })
    this.splits[this.splits.length - 1] = this.score
    this.cargo = this.has('open') ? 6 : 0
    this.legHits = 0
    this.guard = this.has('local')
  }

  agentY(index: number, pulse = this.pulse) {
    const offset = index < 2 ? 0 : (index % 2 ? -1 : 1) * (index < 4 ? .068 : .118)
    return clamp(positionAt(this.tape, pulse - lag(index)) + offset, FLIGHT_MIN, FLIGHT_MAX)
  }
}

export function positionAt(tape: Tape, pulse: number) {
  if (pulse <= 0) return .5
  const p = Math.min(pulse, tape.positions.length)
  const k = Math.floor(p)
  const a = k === 0 ? .5 : tape.positions[k - 1] / 255
  return k === p ? a : mix(a, tape.positions[k] / 255, p - k)
}

export function replayFlight(tape: Tape) {
  const game = new Flight(tape.seed, tape)
  const idle = { axis: 0, target: null }
  while (!game.finished) {
    game.step(idle)
    game.events.length = 0
  }
  return game
}
