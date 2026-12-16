"""Build static hosting files from the verified portable Lite edition."""
import base64
import re
import gzip
from pathlib import Path

root = Path(".pages")
app = root / "app"
app.mkdir(parents=True, exist_ok=True)
(root / ".nojekyll").touch()
(root / "index.html").write_text('<!doctype html><meta charset="utf-8"><title>CampusVision</title><meta http-equiv="refresh" content="0; url=./app/"><a href="./app/">Open CampusVision</a>')
html, body = Path("CampusVision-Lite.html").read_text().split('<script type="module">')
js, assets = body.split('</script>',1)
for key in ('runtime','weights'):
    value = re.search(f'id="{key}">([^<]+)', assets)[1]
    encoded = base64.b64decode(value,validate=True)
    gzip.decompress(encoded)
    (app / (key + '.bin')).write_bytes(encoded)
start = js.index('async function unpack')
end = js.index('  const view=new DataView')
js = js[:start]+"""
async function unpack(id){
  const response=await fetch('./'+id+'.bin')
  if(!response.ok) throw Error('Could not load the detector. Check your connection and retry.')
  const stream=response.body.pipeThrough(new DecompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}
async function loadModel(){
  msg('Loading detector · 7.3 MB on first use…')
  const [wasm, model]=await Promise.all([unpack('runtime'),unpack('weights')])
  ort.env.wasm.wasmBinary=wasm
""" + js[end:]
module = re.search('data:text/javascript;base64,([^"]+)',js)
(app / 'ort.mjs').write_bytes(base64.b64decode(module[1]))
js=js.replace('import * as ort from "' + module[0] + '";','let ort;')
js=js.replace('ort.env.wasm.numThreads = 1;', '').replace('  if (!session)', """
  if(!ort){
    ort=await import('./ort.mjs');
    ort.env.wasm.numThreads=1;
  }
  if (!session)""")
licenses=html.split('<pre>')[1].split('</pre>')[0]
html=Path('portable.html').read_text().replace('LICENSES', licenses).replace('LOCAL EDITION','WEB EDITION').replace('YOLOX Tiny ·','YOLOX Tiny · Compact weights (127 levels per channel) ·')
js=js[:js.index('const $ = (s) => document.querySelector')] + Path('portable.js').read_text() + '\nconst blocks=' + js.rsplit('const blocks=',1)[1]
(app/'icon.png').write_bytes(Path('public/icon192.png').read_bytes())
html=html.replace('<title>', '<link rel="icon" href="./icon.png"><title>')
(app / 'monitor.js').write_text(js)
(app / 'index.html').write_text(html.replace('LITE EDITION','WEB EDITION').replace('On-device monitor','Web monitor')+'<script type="module" src="./monitor.js?v=3"></script>')
