import test from 'node:test'
import assert from 'node:assert/strict'
import {
  BLOCKER_COST, DIFFICULTIES, DURATION, FLIGHT_MAX, FLIGHT_MIN, GLITCH_COST,
  MODES, PULSES, SECTOR, SECTORS, dailySeed, generateCourse,
} from '../src/game/course.ts'
import { Flight, HZ } from '../src/game/flight.ts'
import { bot, simulate } from '../scripts/pilots.mjs'

const days = Array.from({ length: 366 }, (_, i) => dailySeed(new Date(Date.UTC(2027, 3, 3 + i))))
const sample = days.slice(0, 16)

test('Easy preserves the original 2D route, controls and scores by default', () => {
  const seed = 20270403
  assert.deepEqual(generateCourse(seed), generateCourse(seed, 'easy'))
  // Captured with the four original pilot policies before adding difficulty.
  const baseline = [
    ['idle', 21300, 21, 0],
    ['beginner', 73275, 10, 4],
    ['practiced', 215000, 0, 6],
    ['expert', 208650, 0, 6],
  ]
  for (const [style, score, hits, tower] of baseline) {
    const f = simulate(seed, style)
    assert.equal(f.difficulty, 'easy')
    assert.deepEqual([f.score, f.hits, f.tower], [score, hits, tower])
  }
})

test('the replay mode overrides the menu, including quotas, assists and every score split', () => {
  assert.deepEqual(MODES.map(mode => DIFFICULTIES[mode].goal), [4, 4, 5, 6])
  for (const mode of MODES) {
    const f = simulate(days[0], 'practiced', mode)
    assert.equal(f.tape.difficulty, mode)
    const r = new Flight(f.tape.seed, f.tape, mode === 'easy' ? 'nightmare' : 'easy')
    while (!r.finished) r.step({ axis: 0, target: null })
    assert.equal(r.difficulty, mode)
    assert.equal(r.course.difficulty, mode)
    assert.equal(r.goal, DIFFICULTIES[mode].goal)
    assert.equal(r.won, f.tower >= r.goal)
    assert.deepEqual(r.tape, f.tape)
    assert.deepEqual(r.legs, f.legs)
    assert.deepEqual(r.splits, f.splits)
    assert.equal(r.assists, f.assists)
    assert.equal(r.hits, f.hits)
  }
})

test('a year of routes has attainable quotas and connected, unobstructed blue detours', () => {
  for (const mode of ['normal', 'hard', 'nightmare']) {
    for (const seed of days) {
      const { route, sparks, glitches, targets } = generateCourse(seed, mode)
      assert.equal(route.length, DURATION * PULSES)
      assert.ok(route.every((y, i) => y >= FLIGHT_MIN && y <= FLIGHT_MAX &&
        Math.abs(y - (route[i - 1] ?? .5)) * PULSES <= .85))
      assert.ok(sparks.every((s, i) => !i || sparks[i - 1].at <= s.at))
      assert.ok(glitches.every((g, i) => !i || glitches[i - 1].at <= g.at))
      const blockers = glitches.filter(g => g.blocker)
      const blue = sparks.filter(s => s.bypass)
      for (let leg = 0; leg < SECTORS; leg++) {
        const here = s => Math.floor(s.at / SECTOR) === leg
        assert.equal(blockers.filter(here).length, DIFFICULTIES[mode].blockers)
        const paths = mode === 'normal' ? Number(leg > 0) : DIFFICULTIES[mode].blockers
        assert.equal(blue.filter(here).length, paths * 5)
        assert.ok(sparks.filter(s => here(s) && !s.alt).length >= targets[leg])
      }
      for (const g of glitches) {
        if (!g.blocker) assert.ok(Math.abs(g.y - route[g.at]) > g.size + .06)
      }
      for (const [i, g] of blockers.entries()) {
        assert.equal(g.y, route[g.at])
        if (i) assert.ok(g.at - blockers[i - 1].at >= 6 * PULSES)
        assert.ok(glitches.every(h => h === g || Math.abs(h.at - g.at) >= PULSES))
        const arc = sparks.filter(s => s.bypass ? Math.abs(s.at - g.at) <= 4 :
          !s.alt && Math.abs(s.at - g.at) === 5)
        assert.deepEqual(arc.map(s => s.at - g.at), [-5, -4, -2, 0, 2, 4, 5])
        assert.equal(arc[0].y, g.y)
        assert.equal(arc[6].y, g.y)
        assert.ok(Math.abs(arc[3].y - g.y) > g.size + .013 + .06)
        for (let k = 1; k < arc.length; k++) {
          const a = arc[k - 1], b = arc[k]
          assert.ok(Math.abs(b.y - a.y) * PULSES / (b.at - a.at) <= .85)
        }
      }
    }
  }
})

test('both steering methods can take every blue bypass without dashing or break every blocker on gold', () => {
  for (const mode of ['hard', 'nightmare']) {
    for (const seed of sample) {
      for (const style of ['collector', 'keysBlue', 'expert', 'keyboard']) {
        const blue = style === 'collector' || style === 'keysBlue'
        const f = new Flight(seed, undefined, mode)
        const pilot = bot(f, style, seed)
        while (!f.finished) {
          const controls = pilot()
          if (style === 'keysBlue' || style === 'keyboard') {
            assert.equal(controls.target, null)
            assert.ok(controls.axis === 0 || Math.abs(controls.axis) === 1)
          }
          f.step(controls)
        }
        assert.equal(f.hits, 0)
        assert.equal(f.tower, SECTORS)
        assert.equal(f.streak, f.collected)
        assert.ok(f.hazards.filter(g => g.blocker).every(g => g.passed === !blue))
        if (blue) {
          assert.deepEqual(f.tape.boosts, [])
          assert.ok(f.tokens.filter(t => t.bypass).every(t => t.owner >= 0))
        }
      }
    }
  }
})

test('an unguarded blocker costs eight tokens and a shield or a timed dash protects cargo', () => {
  assert.equal(GLITCH_COST, 4)
  assert.equal(BLOCKER_COST, 8)
  for (const action of ['hit', 'shield', 'break']) {
    const f = new Flight(days[0], undefined, 'nightmare')
    const pilot = bot(f, 'cruise')
    const wall = f.hazards.find(g => g.blocker)
    while (f.tick < wall.at * HZ / PULSES - 1) f.step(pilot())
    const before = f.cargo
    assert.ok(before >= BLOCKER_COST)
    if (action === 'shield') f.guard = true
    if (action === 'break') assert.ok(f.dash())
    f.step(pilot())
    assert.equal(f.events.at(-1).kind, action)
    assert.equal(f.cargo, before - (action === 'hit' ? BLOCKER_COST : 0))
    assert.equal(f.guard, false)
  }
})

test('the skill curve rewards precision and timing while stationary or blind dashes fail', () => {
  const wins = (style, mode) => sample.filter(seed => simulate(seed, style, mode).won).length
  for (const mode of ['normal', 'hard', 'nightmare']) assert.equal(wins('mash', mode), 0)
  assert.equal(wins('cruise', 'hard'), 0)
  assert.equal(wins('spam', 'nightmare'), 0)
  const normal = wins('reactive', 'normal'), hard = wins('practiced', 'hard')
  assert.ok(wins('reactive', 'easy') > normal && normal > wins('reactive', 'hard'))
  assert.ok(wins('practiced', 'normal') > hard && hard > wins('practiced', 'nightmare'))
  const keys = wins('keysDelayed', 'nightmare')
  assert.ok(keys > 0 && keys < wins('keysDelayed', 'hard'))
  assert.ok(wins('touch', 'nightmare') >= sample.length / 2)
})
