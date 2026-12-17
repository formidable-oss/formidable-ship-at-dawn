import test from 'node:test'
import assert from 'node:assert/strict'
import { Soundtrack } from '../src/audio/Soundtrack.ts'
import { STEP, score, cues, effect } from '../src/audio/score.ts'
import { DURATION, PULSES, SECTOR, SECTORS } from '../src/game/course.ts'

function capture() {
  const events = []
  return {
    events,
    tone: (...args) => events.push(['tone', ...args]),
    sample: (...args) => events.push(['sample', ...args]),
  }
}

test('music lands on all six sector boundaries and stops at dawn', () => {
  assert.equal(STEP * PULSES, 1)
  const studio = capture()
  for (let tick = 0; tick < DURATION * PULSES; tick++) {
    score(studio, 'play', tick, tick * STEP, 14, tick % 40 < 5)
  }
  const arrivals = studio.events.filter(([, name, t]) => name === 'cymbal' && t % (SECTOR * STEP) === 0)
  assert.equal(arrivals.length, SECTORS)
  for (const [, , time, ...params] of studio.events) {
    assert.ok(time >= 0 && time < DURATION && params.every(Number.isFinite))
  }
  const done = capture()
  score(done, 'play', DURATION * PULSES, DURATION, 0, false)
  score(done, 'pause', 0, 0, 0, false)
  assert.equal(done.events.length, 0)
})

test('all action sounds are finite and each victory, loss and title loop repeats cleanly', () => {
  for (const action of cues) {
    const studio = capture()
    effect(studio, action, 0, 'play', 32, 18)
    assert.ok(studio.events.length > 0, action)
    assert.ok(studio.events.every(([, , ...params]) => params.every(Number.isFinite)), action)
  }
  for (const phase of ['title', 'won', 'lost']) {
    const first = capture(), second = capture()
    for (let tick = 0; tick < SECTOR; tick++) {
      score(first, phase, tick, tick * STEP, 0, false)
      score(second, phase, tick + SECTOR, tick * STEP, 0, false)
    }
    assert.ok(first.events.length)
    assert.deepEqual(first.events, second.events)
  }
})

test('silent hosts support the entire flight lifecycle without a Web Audio backend', () => {
  const track = new Soundtrack()
  track.unlock()
  track.setMuted(true)
  track.setPhase('play')
  track.update(6.125, 3, true)
  track.cue('token', 3)
  track.setPhase('pause', 6.125)
  track.setMuted(false)
  track.setPhase('play', 6.125)
  track.setPhase('won')
  track.destroy()
  track.destroy()
})
