// Use a real gesture and steer through Chromium's native pointer path. Run
// against the dev server to compare the resulting score with a tape replay.
import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { decodeRace } from '../src/game/challenge.ts'

const dir = process.argv[2] ?? '.qa/live'
await mkdir(dir,{recursive:true})
const failures = []
const browser = await chromium.launch({args:['--enable-unsafe-swiftshader']})
try {
  const page=await browser.newPage({viewport:{width:1440,height:900}})
  page.on('pageerror',e=>failures.push(e.message))
  page.on('console',m=>{if(m.type()==='error') failures.push(m.text())})
  await page.goto(process.env.GAME_URL || 'http://127.0.0.1:5317')
  await page.waitForFunction(()=>window.dawnDebug && document.fonts.status==='loaded')
  await page.screenshot({path:dir+'/title.png'})
  await page.locator('#start').click()
  await page.mouse.move(810,450)
  await page.mouse.down()
  await page.evaluate(()=>{
    const s=window.dawnDebug.scene
    window.flightLog=[]
    s.events.on('preupdate',()=>{
      if(s.mode!=='play')return
      const f=s.flight
      const d=f.course.drops.find(d=>d.at>f.pulse&&d.at-f.pulse<14)
      const idx=Math.round(f.pulse+1.6)
      const target=d?(['swarm','cache','turbo'].includes(d.top)?.26:.74):f.course.route[idx]??.5
      window.target={py:s.view.screenY(target)/s.view.h*innerHeight,at:f.time,ready:!f.dashLeft&&f.time%16>2.8&&f.time%16<11.6}
      if(window.flightLog.length<=f.time) window.flightLog.push({time:f.time,score:f.score,agents:f.agents,fps:s.game.loop.actualFps})
    })
  })
  const times=[1.6,4.1,10.2,12.6,14.4,16.9,19.5,23.2,29.3,36.3,45.1,50.9,54.2,66.1,69.5,77,82.3,86.2,91,93.8,96.9]
  const start=Date.now()
  let prev=-1
  while(Date.now()-start<180000) {
    const {mode,target}=await page.evaluate(()=>({mode:window.dawnDebug.scene.mode,target:window.target}))
    if(mode==='result')break
    if(mode==='paused')throw Error('Unexpected pause')
    if(!target||target.at===prev){await page.waitForTimeout(9);continue}
    prev=target.at
    if(target.ready)await page.keyboard.press('Space')
    await page.mouse.move(810,target.py)
    if(prev>=times[0]){
      console.log('captured',prev)
      await page.screenshot({path:dir+'/'+times.shift()+'.png'})
    }
  }
  await page.mouse.up()
  await page.locator('#ending').waitFor({timeout:5000})
  await page.screenshot({path:dir+'/result.png'})
  const result=await page.evaluate(()=>{
    const f=window.dawnDebug.scene.flight
    return {score:f.score,tower:f.tower,models:f.models,legs:f.legs,assists:f.assists,log:window.flightLog}
  })
  await page.locator('#share').click()
  const code=await page.locator('#share-code').inputValue()
  await writeFile(dir+'/race.txt',code)
  await writeFile(dir+'/flight.json',JSON.stringify(result,null,2))
  assert.equal(decodeRace(code)?.score,result.score)
  assert.ok(result.tower>=4)
  assert.equal(result.models.length,3)
  assert.deepEqual(failures,[])
  console.log('Verified',result.score,result.tower,result.models)
} finally { await browser.close() }
