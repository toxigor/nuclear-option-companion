// Offline previews only. Does not invoke build.ps1, write panel/dist or publish anything.
import {writeFileSync, mkdirSync, cpSync} from 'node:fs'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {createRequire} from 'node:module'
import {join} from 'node:path'

const root=fileURLToPath(new URL('../',import.meta.url))
const panel=join(root,'panel')
const require=createRequire(join(panel,'package.json'))
const {build}=await import(pathToFileURL(require.resolve('vite')))
const {output}=await build({root:panel, build:{write:false,cssCodeSplit:false}})
const entry=output.find(f=>f.type==='chunk' && f.isEntry)
const style=output.find(f=>f.fileName.endsWith('.css'))
const index=output.find(f=>f.fileName==='index.html')
if (!entry || !index || !style || output.length!==3) throw Error('Expected a single JS entry, one CSS file and an HTML document. Check assets and imports.')
const standalone=index.source
  .replace(/<script type="module"[^>]*><\/script>/,()=>'<script type="module">\n'+entry.code.replace(/<\/script/gi,'<\\/script')+'\n</script>')
  .replace(/<link rel="stylesheet"[^>]*>/,()=>'<style>'+style.source+'</style>')
  .replace('<head>', '<head>\n  <meta http-equiv="Content-Security-Policy" content="connect-src \'none\'; img-src data: blob:; font-src data:; object-src \'none\'; base-uri \'none\'">')
  .replace('<title>Companion • Nuclear Option</title>', '<title>DEMO · Nuclear Option Companion</title>')
  .replace('<div id="app">','<div id="app" data-preview>')
if (!standalone.includes('id="app" data-preview') || /(?:src|href)="\/assets\//.test(standalone)) throw Error('Demo is not standalone')
const site=process.argv[2] || join(root,'dist','pages')
mkdirSync(join(site,'demo'),{recursive:true})
const assets = {
  guide: ['index.html','guide.css','guide.js'],
  media: [
    'favicon.svg','flight-lead.svg','banner.png','social.png','icon.png','logo.png',
    'normal.png','rotor.png','salvo.png','aircraft.png','armament.png','attitude.png',
    'damage.png','defense.png','fire.png','map.png','attitude.webp','damage.webp','salvo.webp','start.webp'
  ],
  licenses: ['Barlow.txt','Space-Mono.txt']
}
cpSync(join(root,'docs','index.html'),join(site,'index.html'))
for(const [dir, files] of Object.entries(assets)) {
  for(const file of files) cpSync(join(root,'docs',dir,file),join(site,dir,file))
}
for(const file of ['LICENSE.md','panel/THIRD_PARTY_NOTICES.txt']){
  cpSync(join(root,file),join(site,file.split('/').pop()))
}
writeFileSync(join(site,'.nojekyll'),'')
writeFileSync(join(site,'demo','index.html'),standalone)
writeFileSync(join(root,'dist','Companion-network-preview.html'),standalone.replace('<div id="app" data-preview>', '<div id="app" data-preview data-network-preview>'))
console.log('Offline demo → dist/pages/demo/index.html · local settings mock → dist/Companion-network-preview.html')
