import test from 'node:test'
import assert from 'node:assert/strict'
import { Flight } from '../src/game/flight.ts'
import { encodeRace, decodeRace, routeCode, readRoute } from '../src/game/challenge.ts'
import { bankFlight, debrief, echoes, personalFlight } from '../src/ui/common.ts'
import { simulate } from '../scripts/pilots.mjs'

function storage(t) {
  const data = new Map()
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  } })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  })
  return data
}

test('a stale flight cannot replace another tab’s better score or ghost', t => {
  const data = storage(t)
  const slow = simulate(20261216, 'idle')
  const fast = simulate(20261216, 'expert')
  assert.ok(fast.score > slow.score)
  assert.deepEqual(bankFlight(fast, 0), { best: true, score: fast.score })
  assert.deepEqual(bankFlight(slow, 0), { best: false, score: fast.score })
  assert.equal(data.get('dawn1.best.easy.20261216'), String(fast.score))
  assert.equal(data.get('dawn1.ghost.easy.20261216'), encodeRace(fast.tape))
  data.delete('dawn1.best.easy.20261216')
  assert.deepEqual(bankFlight(slow, 0), { best: false, score: fast.score })
  assert.equal(data.get('dawn1.best.easy.20261216'), String(fast.score))
})

test('a first zero-point flight has a raceable tape and can be improved', t => {
  const data = storage(t)
  const flight = new Flight(8)
  while (!flight.finished) flight.step({ axis: flight.leg === 0 ? -1 : 1, target: null })
  assert.equal(flight.score, 0)
  assert.deepEqual(bankFlight(flight, 0), { best: true, score: 0 })
  assert.equal(data.get('dawn1.best.easy.8'), '0')
  assert.equal(decodeRace(data.get('dawn1.ghost.easy.8'))?.score, 0)
  assert.equal(bankFlight(flight, 0).best, false)
  const faster = simulate(8)
  assert.deepEqual(bankFlight(faster, 0), { best: true, score: faster.score })
  assert.equal(decodeRace(data.get('dawn1.ghost.easy.8'))?.score, faster.score)
})

test('a shortfall names the closest bank and suggests a relevant recovery',()=>{
  const flight=simulate(9,'idle')
  assert.equal(flight.won,false)
  flight.legs=flight.legs.map(leg=>({...leg,tokens:0,hits:0}))
  assert.match(debrief(flight),/four levels/)
  const leg=flight.legs[4]
  leg.tokens=leg.goal-1
  leg.hits=1
  assert.match(debrief(flight),/Leg 5 was 1 token short. Dash/)
  leg.hits=0
  flight.models.length=0
  assert.match(debrief(flight),/Open weights/)
  flight.models.push('open')
  assert.doesNotMatch(debrief(flight),/Open weights/)
  assert.equal(echoes(1),'1 echo')
  assert.match(debrief(simulate(9)),/agents logged/)
})

test('only an original 2D ghost unlocks an old Easy record', t=>{
  const data=storage(t), seed=20270403
  const classic=simulate(seed)
  const code=encodeRace(classic.tape)
  const other=simulate(seed,'expert','hard')
  data.set('dawn1.best.'+seed,'999999')
  for(const incompatible of [code.replace('r1.','r2.'),encodeRace(other.tape),encodeRace(simulate(42).tape),'stale']) {
    data.set('dawn1.ghost.'+seed,incompatible)
    assert.equal(personalFlight(seed,'easy').score,0)
    assert.equal(personalFlight(seed,'hard').ghost,null)
  }
  data.set('dawn1.ghost.'+seed,code)
  data.set('dawn1.ghost.easy.'+seed,encodeRace(simulate(seed,'idle').tape))
  assert.equal(personalFlight(seed,'easy').score,classic.score)
  bankFlight(simulate(seed,'idle','easy'),0)
  assert.equal(personalFlight(seed,'easy').ghost.score,classic.score)
  assert.equal(personalFlight(seed,'normal').score,0)
  assert.equal(data.get('dawn1.ghost.'+seed),code)
})

test('personal records and route codes identify the selected difficulty independently',t=>{
  const data=storage(t)
  const seed=20270403
  const runs=new Map()
  for (const [mode,id] of [['easy',''],['normal','N-'],['hard','H-'],['nightmare','X-']]) {
    const run=simulate(seed,'expert',mode)
    const race=encodeRace(run.tape)
    runs.set(mode,run.score)
    assert.equal(race.slice(0,3),id?'r3.':'r1.')
    const ghost=decodeRace(race)
    assert.equal(ghost.tape.difficulty,mode)
    assert.equal(ghost.score,run.score)
    assert.equal(ghost.tower,run.tower)
    assert.equal(encodeRace(ghost.tape),race)
    assert.equal(bankFlight(run,0).best,true)
    assert.equal(data.get('dawn1.lastDifficulty.'+seed),mode)
    for (const [key,score] of runs) {
      const current=personalFlight(seed,key)
      assert.equal(current.ghost.tape.difficulty,key)
      assert.equal(current.score,score)
    }
    for(const n of [0,20270403,0xffff_ffff]) {
      const code=routeCode(n,mode)
      assert.equal(code,'R-'+id+n.toString(36).toUpperCase())
      assert.deepEqual(readRoute(' '+code.toLowerCase()+' '),{seed:n,difficulty:mode})
    }
  }
})

test('unknown modes, mismatched headers and overlong route IDs are rejected',()=>{
  const race=encodeRace(simulate(123,'idle','nightmare').tape)
  const payload=Buffer.from(race.slice(3),'base64url')
  for(const byte of [0,9,69,77,120,255]) {
    payload[4]=byte
    assert.equal(decodeRace('r3.'+payload.toString('base64url')),null)
  }
  assert.equal(decodeRace(race.replace('r3.','r1.')),null)
  assert.equal(decodeRace(encodeRace(simulate(1).tape).replace('r1.','r3.')),null)
  for(const code of ['R-Y-E','R-N-','R-H-0012','R-X-1Z141Z4','R-H--0','R-H-X-1','R-X-1+']) {
    assert.equal(readRoute(code),null)
  }
})
