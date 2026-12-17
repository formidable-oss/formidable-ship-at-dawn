import { routeCode } from '../game/challenge.ts'
import { type Flight } from '../game/flight.ts'
import { MODELS, DIFFICULTIES } from '../game/course.ts'
import { art, el, number, status } from './common.ts'
import { blueprint, column, flame } from '../art/objects.ts'

async function load(url:string) {
  const img = new Image()
  img.src=url
  await img.decode()
  return img
}

/** A local postcard of this exact run. Also used to make the social preview. */
export async function card(f?:Flight) {
  const [hero,logo,brand]=await Promise.all([
    load(art('launch')), load(el<HTMLImageElement>('wordmark').src),
    load(document.querySelector<HTMLImageElement>('.brand img')!.src), document.fonts.ready,
  ])
  const c=document.createElement('canvas')
  c.width=1200
  c.height=630
  const p=c.getContext('2d')!
  p.drawImage(hero,0,-23,1200,676)
  const g=p.createLinearGradient(0,0,830,0)
  g.addColorStop(0,'#070a27d9');g.addColorStop(.58,'#070a2766');g.addColorStop(.9,'#070a2700')
  p.fillStyle=g;p.fillRect(0,0,1200,630)
  p.drawImage(brand,57,38,72,52)
  p.font='700 18px Mono';p.fillStyle='#ffda19'
  p.fillText('Formidable',143,60)
  p.fillText('   builders',143,84)
  p.fillStyle='#ff4337';p.fillText('>_',143,84)
  p.drawImage(logo,41,116,f?465:557,f?239:286)
  p.fillStyle='#fffaf0'
  if (f) {
    p.font='700 68px Mono'; p.fillText(number(f.score),59,426)
    p.font='700 23px Mono'; p.fillStyle='#ffda19'
    p.fillText(f.tower+'/6 LEVELS   '+f.bestStreak+' STREAK   '+f.agents+(f.agents===1?' AGENT':' AGENTS'),60,474)
    p.font='400 19px Mono'; p.fillStyle='#fffaf0'
    p.fillText(f.models.map(k=>MODELS[k].name).join(' · '),60,512)
    const segment=column(), torch=flame(1)
    p.fillStyle='#080a20d6';p.fillRect(528,337,80,219)
    p.imageSmoothingEnabled=false
    if(!f.won) {
      const missing=blueprint()
      for(let i=f.tower;i<f.goal;i++)p.drawImage(missing,551,517-i*27,34,28)
    }
    for(let i=0;i<f.tower;i++) p.drawImage(segment,551,517-i*27,34,28)
    if(f.won) p.drawImage(torch,552,514-f.tower*27,32,36)
    p.imageSmoothingEnabled=true
  } else {
    p.font='700 27px Mono'
    p.fillText('Train your agents.',62,465)
    p.fillText('Beat the sunrise.',62,500)
  }
  p.font='700 17px Mono';p.fillStyle='#ffda19'
  p.fillText(f ? DIFFICULTIES[f.difficulty].name.toUpperCase()+'   /   FLY '+routeCode(f.course.seed,f.difficulty) : 'FORMIDABLE.BUILDERS',62,585)
  return c
}

export async function saveCard(f:Flight) {
  try {
    const canvas=await card(f)
    const url=canvas.toDataURL('image/png')
    const link=document.createElement('a')
    link.href=url
    link.download='ship-at-dawn-'+f.difficulty+'-'+f.score+'.png'
    document.body.append(link);link.click();link.remove()
    status('Scorecard ready')
  } catch {
    status('Couldn’t save the image. Try copying the race instead.')
  }
}
