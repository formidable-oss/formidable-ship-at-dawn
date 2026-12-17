// Capture using the same tape a player can race from the routes menu.
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {strict as assert} from 'node:assert'

const code=(await readFile('scripts/trailer-race.txt','utf8')).trim()
const nightmareCode=(await readFile('scripts/nightmare-race.txt','utf8')).trim()
const temp=resolve('.qa/press')
for(const d of [temp,'press'])await mkdir(d,{recursive:true})
const server=await createServer({logLevel:'error',server:{host:'127.0.0.1',port:0,strictPort:false,hmr:false,watch:null}})
let browser
try {
  await server.listen()
  browser=await chromium.launch({env:{...process.env,TMPDIR:temp}})
  for(const [w,h,shots] of [
    [1920,1080,[[10.1,'bucharest'],[36.3,'agent-swarm'],[50.9,'aurora'],[69.42,'singularity'],[91.8,'sunrise'],[100.5,'six-deliveries']]],
    [540,1120,[[12.44,'model-drop-portrait'],[69.5,'singularity-portrait']]],
  ]) {
    const phone=w<h
    const page=await browser.newPage({viewport:{width:w,height:h},isMobile:phone,hasTouch:phone,deviceScaleFactor:phone?2:1})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto(server.resolvedUrls.local[0])
    await page.waitForFunction(()=>window.dawnDebug && document.fonts.status==='loaded')
    await page.evaluate(async ({code,nightmareCode})=>{
      const s=window.dawnDebug.scene
      const {decodeRace}=await import('/src/game/challenge.ts')
      s.game.loop.sleep()
      s.music.setMuted(true)
      s.game.step(1400,1000/30)
      document.querySelector('#route-label').textContent='Daily route · 16 Dec'
      let pilot=decodeRace(code),frame=0
      window.nightmare=()=>{
        s.home()
        pilot=decodeRace(nightmareCode)
        frame=0
      }
      window.flyAt=(t)=>{
        if(!frame){
          s.menus.daily=false
          s.menus.seed=pilot.tape.seed
          s.menus.difficulty=pilot.tape.difficulty
          s.start()
          s.flight=new s.flight.constructor(pilot.tape.seed,pilot.tape)
        }
        // Render the last second of each shot at 30 Hz to let trails settle.
        const end=Math.round(t*30)
        while(frame<end){
          const step=end-frame>33?3:1
          frame+=step
          s.game.step(frame*1000/30,step*1000/30)
        }
      }
      await Promise.all(['400 24px Pixel','400 20px Mono','700 24px Mono','400 20px Geist','600 20px Geist'].map(f=>document.fonts.load(f)))
    },{code,nightmareCode})
    if(!phone){
      const cover=await page.evaluate(async()=>(await window.dawnDebug.card()).toDataURL('image/png').split(',')[1])
      await writeFile('public/og.png',Buffer.from(cover,'base64'))
      const sheet=await page.evaluate(()=>{
        const canvas=document.createElement('canvas'),p=canvas.getContext('2d')
        canvas.width=228*8
        canvas.height=144*4
        const textures=window.dawnDebug.scene.textures
        const actors=['bike','rival','bot','bird']
        for(const [row,key] of actors.entries()) {
          const hashes=new Set()
          for(let i=0;i<8;i++){
            const image=textures.get(key+i).getSourceImage()
            hashes.add(image.toDataURL())
            p.drawImage(image,228*i+(228-image.width)/2,144*row+Math.floor((144-image.height)/2))
          }
          if(hashes.size!==8)throw Error(key+' has repeated frames')
        }
        return canvas.toDataURL('image/png').split(',')[1]
      })
      await writeFile('press/couriers.png',Buffer.from(sheet,'base64'))
    }
    const snap=async label=>page.screenshot({path:'press/'+label+'.png'})
    await snap('title'+(phone?'-portrait':''))
    if(!phone){
      await page.locator('#difficulty').click()
      await page.evaluate(()=>window.dawnDebug.scene.game.step(1434,1000/30))
      await snap('difficulty')
      await page.locator('#close').click()
    }
    for(const [t,file] of shots){
      await page.evaluate(t=>window.flyAt(t),t)
      await snap(file)
    }
    if(!phone){
      assert.equal(await page.locator('#total').innerText(),'214,525')
      const card=await page.evaluate(async()=>{
        const {card,scene}=window.dawnDebug
        return (await card(scene.flight)).toDataURL('image/png').split(',')[1]
      })
      await writeFile('press/scorecard.png',Buffer.from(card,'base64'))
    }
    await page.evaluate(()=>window.nightmare())
    const scenes=phone ? [[2.56,'roadblock-portrait'],[101,'nightmare-portrait']]
      : [[2.56,'roadblock'],[17.98,'cycling-pelican'],[67.06,'nightmare'],[101,'nightmare-complete']]
    for(const [t,file] of scenes){
      await page.evaluate(t=>window.flyAt(t),t)
      await snap(file)
    }
    assert.equal(await page.locator('#total').innerText(),'264,950')
    if(!phone){
      const card=await page.evaluate(async()=>{
        const {card,scene}=window.dawnDebug
        return (await card(scene.flight)).toDataURL('image/png').split(',')[1]
      })
      await writeFile('press/nightmare-scorecard.png',Buffer.from(card,'base64'))
    }
    assert.deepEqual(errors,[])
    await page.close()
  }
}finally{
  await browser?.close()
  await server.close()
}
console.log('Captured both orientations, 32 unique animation frames and both trailer scores.')
