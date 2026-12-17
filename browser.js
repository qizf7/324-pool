const canvas=document.querySelector('canvas')
let portrait=false,id=null,ac
const sounds={},last={}
const invite=new URLSearchParams(location.search).get('room')
if(invite)history.replaceState(null,'',location.pathname)
const app=require('./game').game({
  room:{
    url:location.protocol==='file:'?'':location.origin,invite:/^\d{6}$/.test(invite)?invite:null,
    open(events){
      const ws=new WebSocket(location.origin.replace(/^http/,'ws')+'/ws')
      ws.onopen=events.open;ws.onmessage=e=>events.message(e.data);ws.onclose=events.close
      return ws
    },
    copy(text,done){
      if(!navigator.clipboard)return done(false)
      navigator.clipboard.writeText(text).then(()=>done(true),()=>done(false))
    },
    load(){try{return JSON.parse(sessionStorage.poolSeat)}catch{}},
    save(v){try{sessionStorage.poolSeat=JSON.stringify(v)}catch{}}
  },
  canvas,frame:fn=>requestAnimationFrame(fn),
  make(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c},
  load(){try{return JSON.parse(localStorage.apexPool)}catch(e){}},
  save(v){try{localStorage.apexPool=JSON.stringify(v)}catch(e){}},
  unlock(){
    if(!ac&&window.AudioContext){
      ac=new AudioContext()
      for(const [k,v] of Object.entries(audio)){
        const samples=synth(v[0],v[1],ac.sampleRate)
        sounds[k]=ac.createBuffer(1,samples.length,ac.sampleRate)
        sounds[k].getChannelData(0).set(samples)
      }
    }
    if(ac&&ac.state==='suspended')ac.resume()
  },
  sound(name,v){
    if(!sounds[name]||performance.now()-last[name]<36)return
    last[name]=performance.now()
    const src=ac.createBufferSource(),gain=ac.createGain()
    src.buffer=sounds[name];src.playbackRate.value=.92+Math.random()*.16
    gain.gain.value=v*.62;src.connect(gain);gain.connect(ac.destination);src.start()
  }
})
function resize(){
  portrait=innerHeight>innerWidth
  const w=Math.max(innerWidth,innerHeight),h=Math.min(innerWidth,innerHeight)
  canvas.style.width=w+'px';canvas.style.height=h+'px'
  canvas.style.transform='translate(-50%,-50%) rotate('+(portrait?90:0)+'deg)'
  app.resize(w,h,window.devicePixelRatio||1)
}
window.addEventListener('resize',resize)
document.addEventListener('visibilitychange',()=>document.hidden?app.hide():app.show())
for(const key of ['down','move','up','cancel']){
  canvas.addEventListener('pointer'+key,e=>{
    e.preventDefault()
    if(key==='down'&&id===null){
      id=e.pointerId;canvas.setPointerCapture(id)
    }
    if(id!==e.pointerId)return
    const x=e.clientX/innerWidth,y=e.clientY/innerHeight
    app.input(key,portrait?y:x,portrait?1-x:y)
    if(key==='up'||key==='cancel')id=null
  })
}
resize()
document.getElementById('loading').remove()
