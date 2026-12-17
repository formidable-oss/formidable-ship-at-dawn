// Pin the rendering clock to test split-second cues without changing game state.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { decodeRace } from '../src/game/challenge.ts'

const code=(await readFile('scripts/nightmare-race.txt','utf8')).trim()
const server=await createServer({logLevel:'error',server:{host:'127.0.0.1',port:0,strictPort:false,hmr:false,watch:null}})
let browser
try {
  await server.listen()
  browser=await chromium.launch()
  for (const touch of [false,true]) {
    const page=await browser.newPage({viewport:touch?{width:360,height:640}:{width:1280,height:720},hasTouch:touch,isMobile:touch})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    const button=id=>page.locator(id)
    const click=async selector=>touch?button(selector).tap():button(selector).click()
    await page.goto(server.resolvedUrls.local[0]+'#race='+code)
    await page.waitForFunction(()=>window.dawnDebug && document.fonts.status==='loaded')
    await page.evaluate(()=>{
      const s=window.dawnDebug.scene
      s.game.loop.sleep()
      s.music.setMuted(true)
      let frame=0
      window.flyFor=seconds=>{
        const count=Math.round(seconds*8)
        for(let i=0;i<count;i++)s.game.step(++frame*125,125)
      }
    })
    const fly=seconds=>page.evaluate(t=>window.flyFor(t),seconds)
    const read=selector=>button(selector).textContent()
    assert.equal(await read('#mode-name'),'Nightmare')
    await click('#start')
    await fly(2.875)
    assert.equal(await button('#retry').isVisible(),false)
    assert.ok(!await page.locator('#dash.prompt').count())
    await page.keyboard.press('r')
    await fly(.125)
    assert.equal(await page.locator('#dash.prompt').count(),1)
    assert.match(await read('#radio'),touch?/Tap Dash now/:/Press Space now/)
    if(touch)await click('#dash')
    else await page.keyboard.press('Space')
    await fly(.125)
    assert.match(await read('#radio'),/Dash active/)
    assert.equal(await page.locator('#dash.cooling').count(),1)
    await fly(13)
    assert.equal(await button('#retry').isVisible(),true)
    assert.match(await read('#aim'),/Leg 2\/6 · 0\/6 built/)
    await click('#pause')
    assert.match(await read('#modal-heading'),/Nightmare/)
    assert.equal(await button('#retry').isVisible(),false)
    await click('#resume')
    if(touch)await click('#retry')
    else await page.keyboard.press('r')
    assert.equal(await button('#retry').isVisible(),false)
    assert.match(await read('#aim'),/Leg 1\/6 · 0\/6 built/)
    assert.equal(await read('#clock'),'22:00')
    assert.equal(await button('#opponent').isVisible(),true)
    await fly(100)
    assert.equal(await button('#ending').isVisible(),true)
    assert.match(await read('#verdict'),/^Nightmare/)
    assert.match(await read('#post'),/The ghost led/)
    await click('#share')
    const record=decodeRace(await button('#share-code').inputValue())
    assert.equal(record?.tape.difficulty,'nightmare')
    assert.equal(record.score,Number((await read('#total')).replaceAll(',','')))
    await click('#close')
    await click('#home')
    assert.equal(await button('#record').isVisible(),true)
    await click('#difficulty')
    await click('[data-mode=normal]')
    assert.equal(await read('#launch-label'),'Start flight')
    assert.equal(await button('#record').isVisible(),false)
    await click('#difficulty')
    await click('[data-mode=nightmare]')
    assert.equal(await button('#record').isVisible(),true)
    await click('#route')
    await click('#personal')
    assert.match(await read('#route-label'),/^Best ghost/)
    assert.equal(await page.evaluate(()=>location.hash),'#race='+await page.evaluate(()=>localStorage.getItem('dawn1.ghost.nightmare.20270403')))
    assert.deepEqual(errors,[])
    console.log(touch?'Touch':'Keyboard','· gate timing, active dash, early retry, result, sharing, personal ghost and record isolation passed')
    await page.close()
  }
} finally {
  await browser?.close()
  await server.close()
}
