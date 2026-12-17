// Generate the local sound bank and an offline, single-file browser build.
const fs=require('node:fs')
function synth(hz,decay,rate){
  const N=Math.ceil(rate*decay*5),samples=new Float32Array(N)
  let seed=23
  for(let i=0;i<N;i++){
    seed=(seed*16807)%2147483647
    const t=i/rate,w=hz*t*Math.PI*2,u=t/decay
    const sample=(.48*Math.sin(w)+.26*Math.sin(w*1.58)+.24*Math.sin(w*2.48))*Math.exp(-u*1.7)+.52*(seed/2147483647-.5)*Math.exp(-u*4)
    samples[i]=sample*.75
  }
  return samples
}
const audio={}
fs.mkdirSync('minigame/audio',{recursive:true})
for(const [name,hz,decay] of [['cue',860,.032],['ball',1790,.017],['rail',310,.041],['pot',154,.084]]){
  const rate=22050,N=Math.ceil(rate*decay*5)
  const b=Buffer.alloc(N*2+44)
  b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8)
  b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22)
  b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34)
  b.write('data',36);b.writeUInt32LE(N*2,40)
  const samples=synth(hz,decay,rate)
  for(let i=0;i<N;i++)b.writeInt16LE(Math.round(32767*samples[i]),44+i*2)
  fs.writeFileSync('minigame/audio/'+name+'.wav',b)
  audio[name]=[hz,decay]
}
const js=['pool','gl','ui','online','game'].map(name=>'modules["./'+name+'"]=(()=>{const module={};\n'+fs.readFileSync('minigame/src/'+name+'.js','utf8')+'\n;return module.exports})();').join('\n')
fs.writeFileSync('index.html',`<!doctype html>
<html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<link rel="icon" href="data:,">
<title>324台球</title>
<style>*{margin:0;touch-action:none;user-select:none}body{overflow:hidden;background:#091315;color:#ffdd99}canvas{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);cursor:crosshair}</style>
<div id="loading" style="position:fixed;inset:45% 0;text-align:center;font:18px sans-serif">324台球 · 正在加载…</div>
<canvas aria-label="324台球。点击球桌瞄准，下拉右侧球杆后松手击球"></canvas>
<script>
const modules={},require=k=>modules[k];
${js}
${synth.toString()}
const audio=${JSON.stringify(audio)};
${fs.readFileSync('browser.js','utf8')}
</script></html>`)
