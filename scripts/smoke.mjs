// Release-mode checks cover HTTP, a nested deployment base and an offline file.
import { chromium } from 'playwright'
import { preview } from 'vite'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
import { encodeRace } from '../src/game/challenge.ts'
import { simulate } from './pilots.mjs'

const tape = encodeRace(simulate(20270403, 'beginner').tape)
const hardTape=encodeRace(simulate(20270403,'keyboard','hard').tape)
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const server = await preview({ base:'/games/dawn/', preview: { host: '127.0.0.1', port: 0, open:false } })
const {port}=server.httpServer.address()
const hosted='http://127.0.0.1:'+port+'/games/dawn/'
const portable=pathToFileURL(resolve('release/ship-at-dawn.html')).href
try {
  for (const [url, phone] of [[hosted,false],[portable,true]]) {
    const page=await browser.newPage(phone?{hasTouch:true,viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true}:{viewport:{width:1280,height:720}})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('requestfailed',r=>errors.push(r.url().slice(0,100)))
    page.on('response',r=>{if(r.status()>=400) errors.push(r.status()+' '+r.url().slice(0,100))})
    page.on('request',r=>{if(r.url().startsWith('http')&&!r.url().startsWith(hosted)) errors.push('External dependency '+r.url())})
    if(phone)await page.context().setOffline(true)
    await page.goto(url)
    await page.locator('#start:enabled').waitFor()
    const mode=()=>page.locator('#mode-name').innerText()
    assert.equal(await mode(),'Normal')
    await page.locator('#difficulty').click()
    assert.equal(await page.locator('[data-mode]').count(),4)
    if(phone)await page.locator('[data-mode=hard]').tap()
    else {
      await page.keyboard.press('ArrowDown')
      await page.keyboard.press('Enter')
    }
    assert.equal(await mode(),'Hard')
    await page.reload()
    await page.locator('#start:enabled').waitFor()
    assert.equal(await mode(),'Hard')
    await page.locator('#route').click()
    await page.locator('#race-code').fill('R-X-C2GQR')
    await page.locator('#race-code').press('Enter')
    assert.equal(await mode(),'Nightmare')
    await page.locator('#guide').click()
    assert.match(await page.locator('#modal').innerText(),/6 of 6 levels/)
    await page.locator('#close').click()
    await page.goto(url+'#race='+tape)
    await page.getByRole('button',{name:'Race ghost'}).waitFor()
    await page.evaluate(()=>document.fonts.ready)
    assert.equal(await page.evaluate(()=>!!window.dawnDebug),false)
    assert.equal(await page.evaluate(()=>[...document.images].every(i=>i.complete&&i.naturalWidth>0)),true)
    assert.equal(await page.locator('#game canvas').count(),1)
    assert.equal(await mode(),'Easy')
    await page.locator('#difficulty').click()
    await page.locator('[data-mode=normal]').click()
    assert.equal(await page.locator('#launch-label').innerText(),'Start flight')
    assert.equal(new URL(page.url()).hash,'')
    await page.locator('#route').click()
    await page.locator('#race-code').fill('bad race')
    await page.locator('#race-code').press('Enter')
    assert.match(await page.locator('#warning').innerText(),/invalid/)
    await page.locator('#race-code').fill('R-C2GQR')
    await page.locator('#race-code').press('Enter')
    assert.match(await page.locator('#route').innerText(),/R-C2GQR/)
    await page.locator('#route').click()
    await page.locator('#challenge').click()
    assert.equal(await mode(),'Nightmare')
    assert.match(await page.locator('#route').innerText(),/264,950/)
    await page.locator('#route').click()
    await page.locator('#trailer').click()
    assert.match(await page.locator('#route').innerText(),/Trailer · 214,525/)
    await page.locator('#route').click()
    await page.locator('#daily').click()
    await page.locator('#guide').click()
    await page.locator('#ready').click()
    await page.waitForFunction(()=>Number(document.getElementById('cargo').textContent)>0)
    if(phone) {
      await page.touchscreen.tap(188,400)
      await page.locator('#dash').tap()
    } else {
      await page.keyboard.press('Space')
      await page.keyboard.down('ArrowDown')
      await page.waitForTimeout(137)
      await page.keyboard.up('ArrowDown')
    }
    await page.waitForFunction(()=>document.querySelector('#dash').classList.contains('cooling'))
    await page.locator('#pause').click()
    await page.locator('#motion').check()
    await page.locator('#resume').click()
    await page.keyboard.press('Escape')
    await page.locator('#restart').click()
    await page.locator('#pause').click()
    await page.locator('#exit').click()
    await page.locator('#audio').click()
    assert.equal(await page.locator('#audio').getAttribute('aria-pressed'),'true')
    await page.locator('#route').click()
    await page.locator('#race-code').fill(hardTape)
    await page.locator('#race-code').press('Enter')
    assert.equal(await mode(),'Hard')
    await page.locator('#start').click()
    await page.locator('#opponent').waitFor()
    assert.match(await page.locator('#aim').innerText(),/hard.*0\/5/i)
    assert.equal((await page.locator('#quota').innerText()).trim(),'/ 27')
    await page.close()
    assert.deepEqual(errors,[])
    console.log(phone?'Offline phone':'Nested static deployment','passed')
  }
} finally {
  await server.close()
  await browser.close()
}
