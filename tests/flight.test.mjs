import test from 'node:test'
import assert from 'node:assert/strict'
import { Flight, TICKS, HZ, replayFlight } from '../src/game/flight.ts'
import { generateCourse, dailySeed, DURATION, PULSES, SECTORS, SECTOR, randomSequence } from '../src/game/course.ts'
import { decodeRace, encodeRace, routeCode, parseRoute } from '../src/game/challenge.ts'
import { simulate } from '../scripts/pilots.mjs'

test('UTC course, no midnight timezone surprises', () => {
  assert.equal(dailySeed(new Date('2027-04-04T01:03:00+03:00')), 20270403)
  assert.deepEqual(generateCourse(20270403), generateCourse(20270403))
  assert.notDeepEqual(generateCourse(20270404).sparks, generateCourse(20270403).sparks)
})

test('all 6 legs can be forged on every sampled route, including after a fork', () => {
  for (let seed = 0; seed < 200; seed++) {
    const g = simulate(seed)
    assert.equal(g.tower, SECTORS)
    assert.equal(g.hits, 0)
    assert.equal(g.models.length, 3)
    assert.equal(g.time, DURATION)
    assert.equal(g.agents, 5)
    assert.ok(g.echoes >= 150)
    assert.equal(g.splits.at(-1), g.score)
    for (const hazard of g.course.glitches) {
      assert.ok(Math.abs(g.course.route[hazard.at] - hazard.y) > hazard.size + .06)
    }
  }
})
test('holding still does not ship a tower', () => {
  for (let seed = 0; seed < 50; seed++) assert.equal(simulate(seed, 'idle').won, false)
})

test('replay yields the same outcomes and live splits on a different input schedule', () => {
  for (const style of ['beginner','idle','expert','practiced']) {
    for (const seed of [0, 5, 20270403, 0xffffffff]) {
      const g = simulate(seed, style), code = encodeRace(g.tape)
      assert.ok(code.length < 1200 && /^[\w.-]+$/.test(code))
      const rival = decodeRace(code)
      assert.ok(rival)
      assert.equal(rival.score, g.score)
      assert.deepEqual(rival.splits, g.splits)
      const r = replayFlight(rival.tape)
      assert.deepEqual(r.legs, g.legs)
      assert.deepEqual(r.models, g.models)
      assert.equal(r.assists, g.assists)
    }
  }
})

test('out-of-bounds paths, impossible jumps, forged dash cadence and malformed links are ignored', () => {
  const g = simulate(1)
  for (const bad of [false,null,1,'', 'r1.abc','r2.hello','r1.'+'a'.repeat(1300),encodeRace(g.tape)+'=']) {
    assert.equal(decodeRace(bad), null)
  }
  for (const boosts of [[0, 3], [300, 240], [5, TICKS], [0, 2 * HZ]]) {
    assert.equal(decodeRace(encodeRace({...g.tape, boosts})), null)
  }
  g.tape.positions[20] = 241
  assert.equal(decodeRace(encodeRace(g.tape)), null)
})

test('dash is immediate, reusable at the correct beat, and never available after the ending', () => {
  const g = new Flight(20270403)
  assert.ok(g.dash())
  assert.ok(g.boosting)
  assert.ok(!g.dash())
  for (let i=0; i<HZ*4; i++) g.step({axis:0,target:null})
  assert.equal(g.dashLeft,0)
  assert.ok(!g.boosting && g.dash())
  while (!g.finished) g.step({axis:0,target:null})
  assert.ok(!g.dash())
  g.step({axis:1,target:null})
  assert.equal(g.time,96)
})

test('player input bounds and score accounting survive wildly varying movement', () => {
  const rng = randomSequence(1)
  for (let i=0; i<30; i++) {
    const g = new Flight(i)
    let target = null
    while (!g.finished) {
      if (rng() < .02) target = rng() < .25 ? null : rng()
      if (rng() < .01) g.dash()
      g.step({axis: rng()>.5 ? 1 : -1, target})
      assert.ok(g.y >= .045 && g.y <= .955 && g.cargo >= 0)
    }
    assert.equal(g.tape.positions.length, DURATION * PULSES)
    assert.equal(g.legs.length, DURATION * PULSES / SECTOR)
    assert.equal(decodeRace(encodeRace(g.tape))?.score, g.score)
  }
})

test('every pulse of an identical ghost race is a tie, even through banks', () => {
  const match=decodeRace(encodeRace(simulate(20270403).tape))
  const f=new Flight(match.tape.seed,match.tape)
  assert.equal(match.splits.length,DURATION*PULSES)
  while(!f.finished){
    f.step({axis:0,target:null})
    assert.equal(f.score,match.splits[f.splits.length-1]??0)
  }
})
test('Long context beats the swarm wing span for reach, including while dashing', () => {
  const f=new Flight(20270403)
  f.models.push('context')
  assert.ok(f.range>.158)
  const reach=f.range
  f.dash()
  assert.ok(f.range>=reach)
})

test('taking the blue lane alone keeps the combo until two real misses', () => {
  const f=new Flight(20261216)
  // Hold up on this route to take Long context and reach only the first blue lane.
  const flyTo=t=>{while(f.time<t) f.step({axis:-1,target:null})}
  flyTo(21.5)
  const caught=f.tokens.filter(s=>s.owner>=0)
  assert.equal(caught.length,5)
  assert.ok(caught.every(s=>s.alt))
  assert.equal(f.score,1000)
  assert.equal(f.streak,5)
  flyTo(21.75)
  assert.equal(f.streak,5)
  flyTo(22)
  assert.equal(f.streak,0)
})

test('short route IDs on cards load only their seed',()=>{
  for (const n of [0,1,20270403,0xffff_ffff]) {
    assert.equal(parseRoute(routeCode(n)),n)
    assert.equal(parseRoute(routeCode(n).toLowerCase()),n)
    assert.equal(decodeRace(routeCode(n)),null)
  }
  for(const s of ['bad race','R-00','R-1Z141Z4','R-','r1.ab','R-3/']) assert.equal(parseRoute(s),null)
})

test('Open weights helps the current delivery and carries into the final leg', () => {
  const f=new Flight(20270403)
  const drop=f.course.drops[2]
  const forkAt=drop.at*HZ/PULSES
  const aim={target:drop.top==='open'?.26:.74,axis:0}
  while(f.tick<forkAt-1)f.step(aim)
  const before=f.cargo
  f.step(aim)
  assert.ok(f.has('open'))
  assert.equal(f.cargo,before+6)
  while(f.tick<5*SECTOR*HZ/PULSES)f.step(aim)
  assert.equal(f.cargo,6)
})

test('the published trailer ghost still has six clean deliveries and the printed score',async()=>{
  const {readFile}=await import('node:fs/promises')
  const code=(await readFile(new URL('../scripts/trailer-race.txt',import.meta.url),'utf8')).trim()
  const rival=decodeRace(code)
  assert.equal(rival.score,214525)
  assert.equal(rival.tower,6)
  assert.equal(routeCode(rival.tape.seed),'R-C29NK')
  assert.equal(replayFlight(rival.tape).hits,0)
})

test('the vertical trailer replays all twelve gates on Nightmare',async()=>{
  const {readFile}=await import('node:fs/promises')
  const code=(await readFile(new URL('../scripts/nightmare-race.txt',import.meta.url),'utf8')).trim()
  const rival=decodeRace(code)
  assert.equal(rival.tape.difficulty,'nightmare')
  assert.equal(rival.score,264950)
  assert.equal(rival.tower,6)
  assert.equal(routeCode(rival.tape.seed,rival.tape.difficulty),'R-X-C2GQR')
  const replay=replayFlight(rival.tape)
  assert.equal(replay.hazards.filter(g=>g.blocker).length,12)
  assert.equal(replay.hits,0)
})
