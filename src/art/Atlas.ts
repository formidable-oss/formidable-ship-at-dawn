import Phaser from 'phaser'
import { courier, sidekick } from './courier.ts'
import { token, hazard, star, glow, column, blueprint, flame, pelican, roadblock } from './objects.ts'
import { rooftops, peaks, eclipse, portal } from './valley.ts'
import { paint, pixels } from './pixel.ts'

export const colors = {
  amber: '#ffac24', white: '#fff7de', blue: '#21d5ff', red: '#ff163d',
  dark: '#080a20', lilac: '#bb72ff', lemon: '#ffeb4b',
}
export type Hue = keyof typeof colors

/** The actor atlas is shared by all runs, including the recorded rival. */
export function bake(scene: Phaser.Scene) {
  function put(k: string, c: HTMLCanvasElement, crisp = true) {
    const t = scene.textures.addCanvas(k, c)!
    if (crisp) t.setFilter(Phaser.Textures.FilterMode.NEAREST)
  }
  const riders:HTMLCanvasElement[]=[]
  for (let i=0;i<8;i++) {
    riders.push(courier(i))
    // The high-resolution character frames are usually minified in flight.
    // Filter the edges while keeping one-pixel details on the existing tokens.
    put('bike'+i, riders[i],false)
    put('rival'+i, courier(i,'purple'),false)
    put('bot'+i, sidekick(i),false)
    put('bird'+i, pelican(i),false)
    put('bug'+i, hazard(false,i))
    put('wall'+i, hazard(true,i))
    put('block'+i,roadblock(i),false)
  }
  for (let i=0;i<16;i++) {
    put('gold'+i,token(false,i))
    put('credit'+i,token(true,i))
  }
  for (let i=0;i<12;i++) put('fire'+i, flame(i))
  for (const [k,v] of Object.entries(colors)) {
    put('aura-'+k, glow(v),false)
    put('star-'+k, star(v))
    put(k,pixels(2,2,p=>p.rect(v,0,0,2,2)))
  }
  for (let i=0;i<2;i++) {
    put('town'+i,rooftops(101+i,!!i))
    put('ridge'+i,peaks(301+i,!!i))
  }
  put('totem', column())
  put('blueprint', blueprint())
  put('eclipse', eclipse())
  put('portal0',portal(true),false)
  put('portal1',portal(false),false)
  put('shield',paint(160,160,c=>{
    c.strokeStyle='#7dfffc'
    c.lineWidth=2.5
    c.setLineDash([55,9,15,4,36,6])
    c.beginPath(); c.arc(80,80,74,0,Math.PI*2); c.stroke()
    const g=c.createRadialGradient(80,80,40,80,80,75)
    g.addColorStop(0,'#1ed7fc00'); g.addColorStop(1,'#42f2ff58')
    c.fillStyle=g; c.fill()
  }),false)
  put('shade',paint(16,256,c=>{
    const g=c.createLinearGradient(0,0,0,256)
    g.addColorStop(0,'#04051ccf');g.addColorStop(.21,'#06082100')
    g.addColorStop(.75,'#08072100');g.addColorStop(1,'#080719cc')
    c.fillStyle=g;c.fillRect(0,0,16,256)
  }),false)
  return riders
}

export class Batch {
  private used = 0
  private count = 0
  private images: Phaser.GameObjects.Image[] = []
  scene: Phaser.Scene
  constructor(scene: Phaser.Scene) { this.scene = scene }
  draw(k: string, x: number, y: number, width: number, height = width, alpha = 1, rotation = 0, add = false) {
    if (alpha <= .002 || width <= 0 || height <= 0) return
    let img = this.images[this.count]
    if (!img) {
      img = this.scene.add.image(x,y,k)
      this.images.push(img)
    } else {
      if (img.texture.key !== k) img.setTexture(k)
      img.setPosition(x,y)
      img.setVisible(true)
    }
    img.setScale(width/img.frame.realWidth, height/img.frame.realHeight)
    img.setAlpha(Math.min(alpha,1))
    img.setRotation(rotation)
    img.setBlendMode(add ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL)
    this.count++
  }
  glow(hue: Hue, x: number, y: number, w: number, a: number, h = w) {
    this.draw('aura-'+hue,x,y,w,h,a,0,true)
  }
  line(hue: Hue, x: number, y: number, xx: number, yy: number, w: number, a: number, add = false) {
    this.draw(hue,(x+xx)*.5,(y+yy)*.5,Math.hypot(xx-x,yy-y)+1,w,a,Math.atan2(yy-y,xx-x),add)
  }
  end() {
    for(let i=this.count;i<this.used;i++) this.images[i].setVisible(false)
    this.used = this.count
    this.count = 0
  }
}
