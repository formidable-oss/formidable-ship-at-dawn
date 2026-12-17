import { build } from 'esbuild'
import { readFileSync, readdirSync, mkdirSync, writeFileSync, renameSync, mkdtempSync, rmdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { resolve, extname } from 'node:path'

const { name } = JSON.parse(readFileSync('package.json', 'utf8'))
const slug = name.replace('formidable-', '')
const mime = { '.woff2':'font/woff2', '.webp':'image/webp', '.svg':'image/svg+xml', '.png':'image/png' }
const read = f => readFileSync(f, 'utf8')
function data(file) {
  const path = file.replace(/^(\.\/|\/)/, '')
  const kind = mime[extname(path)]
  if (!kind || path.includes('..')) throw new Error('Unsupported asset ' + path)
  return 'data:' + kind + ';base64,' + readFileSync('public/' + path).toString('base64')
}
const base = process.env.PUBLIC_GAME_URL ? new URL(process.env.PUBLIC_GAME_URL) : null
if (base) {
  if (base.protocol !== 'https:' || base.username || base.password || base.hash || base.search) {
    throw Error('Use an HTTPS directory URL with no credentials, query, or fragment')
  }
  if (!base.pathname.endsWith('/')) base.pathname += '/'
}
// Repacking the same build for a second host must leave a single set of URLs.
const tags=base?'\n  <meta property="og:url" content="'+base.href+'">'+
  '\n  <link rel="canonical" href="'+base.href+'">':''
const image=base?new URL('og.png',base).href:'./og.png'
writeFileSync('dist/index.html',read('dist/index.html')
  .replace(/\s*<meta property="og:url"[^>]*>/g,'')
  .replace(/\s*<link rel="canonical"[^>]*>/g,'')
  .replace(/<meta property="og:image" content="[^"]+">/,
    () => '<meta property="og:image" content="'+image+'">'+tags))

const css = read('src/style.css').replace(/url\(\s*['"]?([^)'"\s]+)['"]?\s*\)/g,(_,src) => 'url("'+data(src)+'")')
const result=await build({
  entryPoints:['src/main.ts'],format:'iife',platform:'browser',bundle:true,write:false,
  loader:{'.txt':'text'},target:'es2022',minify:true,legalComments:'inline',define:{'import.meta.env.DEV':'false'},
})
const scripts=result.outputFiles[0].text
const images = Object.fromEntries(readdirSync('public/art').filter(n=>n.endsWith('.webp'))
  .map(n=>[n.slice(0,-5),data('art/'+n)]))
const art = 'globalThis.'+'DAWN_ART'+'='+JSON.stringify(images)+';'
const notices=['fonts/OFL.txt',...readdirSync('public/brand').filter(n=>n.endsWith('.txt')).map(n=>'brand/'+n)]
  .map(n=>read('public/'+n)).join('\n\n')
const html=read('index.html').replace(/<meta property="og:image(?:\:[a-z]+)?"[^>]+>/g,'')
  .replace(/(?:src|href)="\.\/(?:brand|art)\/[^"]+"/g,m=>m.replace(/"(.+)"$/,(_,src)=>'"'+data(src)+'"'))
  .replace('<link rel="stylesheet" href="./src/style.css">',()=>'<style>'+css+'</style>')
  .replace('<script type="module" src="./src/main.ts"></script>',()=>'<script type="text/plain" id="licenses">'+notices.replace(/<\/script/gi,'<\\/script')+'</script>\n<script>'+art+scripts.replace(/<\/script/gi,'<\\/script')+'</script>')

mkdirSync('release',{recursive:true})
const output=resolve('release/'+slug+'.html')
writeFileSync(output,html)
const staging=mkdtempSync(resolve('release/.stage-'))
const zip=staging+'/site.zip'
execFileSync('zip',['-qr','-X',zip,'.'],{cwd:'dist'})
renameSync(zip,'release/'+slug+'-web.zip')
rmdirSync(staging)
console.log('Offline HTML and static ZIP written in release/ for '+slug)
