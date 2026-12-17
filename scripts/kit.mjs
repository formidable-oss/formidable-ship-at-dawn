// Add the editable project and a media-only ZIP to the two playable builds.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { lstatSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

process.chdir(resolve(import.meta.dirname,'..'))
const files=['README.md','.gitignore','index.html','package.json','package-lock.json','tsconfig.json','vite.config.ts']
const directories={
  src:/\.(?:css|ts)$/, tests:/\.mjs$/, docs:/\.md$/, scripts:/\.(?:css|mjs|sh|txt)$/,
  'art-source':/\.(?:jpg|png|webp)$/, public:/\.(?:png|svg|txt|webp|woff2)$/, press:/\.(?:md|mp4|png)$/,
}
function collect(path,pattern){
  const info=lstatSync(path)
  if(info.isFile()&&pattern.test(path))return [path]
  if(!info.isDirectory())throw Error('Unexpected release entry '+path)
  return readdirSync(path).sort().flatMap(name=>{
    if(!/^[a-z0-9][a-z0-9_.-]*$/i.test(name))throw Error('Unexpected file in '+path+'/'+name)
    return collect(join(path,name),pattern)
  })
}
for(const f of files)assert.ok(lstatSync(f).isFile(),f)
for(const [dir,pattern] of Object.entries(directories))files.push(...collect(dir,pattern))
const media=files.filter(f=>f.startsWith('press/'))
for(const f of ['LAUNCH.md','ship-at-dawn.mp4','couriers.png','difficulty.png','roadblock.png','scorecard.png','nightmare-scorecard.png'])assert.ok(media.includes('press/'+f),f)
const sprites=readFileSync('press/couriers.png')
assert.deepEqual([sprites.readUInt32BE(16),sprites.readUInt32BE(20)],[228*8,144*4])
for(const [name,width,height,frames] of [
  ['ship-at-dawn.mp4',1920,1080,1260],
  ['nightmare.mp4',1080,1920,540],
]){
  const film=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json','press/'+name]))
  const video=film.streams.find(s=>s.codec_type==='video')
  const audio=film.streams.find(s=>s.codec_type==='audio')
  assert.deepEqual([video.codec_name,video.width,video.height,+video.nb_frames,video.avg_frame_rate,+video.duration],
    ['h264',width,height,frames,'30/1',frames/30],name)
  assert.deepEqual([audio.codec_name,audio.channels,+audio.sample_rate],['aac',2,48000],name)
  assert.ok(Math.abs(+audio.duration-frames/30)<1/30,name+' audio length')
}
for(const [,link] of readFileSync('press/LAUNCH.md','utf8').matchAll(/\]\(([^:)]+)\)/g)){
  assert.ok(media.includes('press/'+link),'Broken press link '+link)
}

const playable=['ship-at-dawn.html','ship-at-dawn-web.zip']
const outputs=['ship-at-dawn-source.zip','ship-at-dawn-press.zip']
const temp=mkdtempSync(resolve('release/.kit-'))
const check=(file)=>execFileSync('unzip',['-tq',file])
function pack(name,paths,cwd){
  const file=join(temp,name)
  execFileSync('zip',['-qX','-n','.jpg:.mp4:.png:.webp:.woff2',file,...paths],{cwd})
  check(file)
  const entries=execFileSync('unzip',['-Z1',file],{encoding:'utf8'}).trim().split('\n').sort()
  assert.deepEqual(entries,[...paths].sort())
  console.log(name,entries.length,'files')
}
try{
  check(join('release',playable[1]))
  pack(outputs[0],files,'.')
  pack(outputs[1],media.map(p=>p.slice(6)),'press')
  const hashes=[...playable,...outputs].map(f=>{
    const data=readFileSync(join(outputs.includes(f)?temp:'release',f))
    return createHash('sha256').update(data).digest('hex')+'  '+f
  })
  writeFileSync(join(temp,'SHA256SUMS'),hashes.join('\n')+'\n')
  for(const name of [...outputs,'SHA256SUMS'])renameSync(join(temp,name),join('release',name))
  console.log('Ship at Dawn · ready in release/')
}finally{rmSync(temp,{recursive:true,force:true})}
