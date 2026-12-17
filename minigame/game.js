const {game}=require('./src/game')
const canvas=wx.createCanvas()
const sounds={}
let id=null
const url=require('./endpoint')
const app=game({
  room:{
    url,
    open(events){
      const ws=wx.connectSocket({url:url.replace(/^http/,'ws')+'/ws',complete(){}})
      ws.onOpen(events.open);ws.onMessage(e=>events.message(e.data))
      ws.onClose(events.close);ws.onError(events.close)
      return {send(data){ws.send({data,fail:events.close})},close(){ws.close({fail(){}})}}
    },
    copy(data,done){wx.setClipboardData({data,success:()=>done(true),fail:()=>done(false)})},
    load(){try{const v=wx.getStorageSync('pool-seat');return v&&v.url===url?v.seat:null}catch(e){}},
    save(seat){try{wx.setStorageSync('pool-seat',{url,seat})}catch(e){}}
  },
  canvas,
  make(w,h){const c=wx.createCanvas();c.width=w;c.height=h;return c},
  frame:fn=>requestAnimationFrame(fn),
  load(){try{return wx.getStorageSync('apex-v1')}catch(e){}},
  save(v){try{wx.setStorageSync('apex-v1',v)}catch(e){}},
  unlock(){},
  sound(name,v){
    if(!wx.createInnerAudioContext)return
    const t=Date.now()
    if(!sounds[name]){
      const audio=wx.createInnerAudioContext()
      audio.src='audio/'+name+'.wav'
      sounds[name]={audio,last:0}
    }
    const item=sounds[name]
    if(t-item.last<65)return
    item.last=t;item.audio.volume=v;item.audio.stop();item.audio.play()
  }
})
function resize(){
  const info=wx.getWindowInfo?wx.getWindowInfo():wx.getSystemInfoSync()
  const capsule=wx.getMenuButtonBoundingClientRect&&wx.getMenuButtonBoundingClientRect()
  const inset=capsule?info.windowWidth-capsule.left:108
  app.resize(info.windowWidth,info.windowHeight,info.pixelRatio,info.safeArea?info.safeArea.left:0,inset)
}
function pointer(type,e){
  const t=e.changedTouches[0]
  if(!t)return
  if(type==='down'&&id===null)id=t.identifier
  if(id!==t.identifier)return
  const info=wx.getWindowInfo?wx.getWindowInfo():wx.getSystemInfoSync()
  app.input(type,t.clientX/info.windowWidth,t.clientY/info.windowHeight)
  if(type==='up'||type==='cancel')id=null
}
wx.onTouchStart(e=>pointer('down',e))
wx.onTouchMove(e=>pointer('move',e))
wx.onTouchEnd(e=>pointer('up',e))
wx.onTouchCancel(e=>pointer('cancel',e))
wx.onHide(()=>{id=null;app.hide()})
wx.onShow(()=>app.show())
if(wx.onWindowResize)wx.onWindowResize(resize)
resize()
