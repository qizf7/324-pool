const {lobby}=require('./rooms.cjs')
const {readFileSync}=require('node:fs')
const page=readFileSync(__dirname+'/../index.html')
const gz=Bun.gzipSync(page)
const hub=lobby(),peers=new Set(),limits=new Map()
function allow(ip,key,max){
  const id=ip+key,now=Date.now()
  let record=limits.get(id)
  if(!record||record.until<=now){record={until:now+60000,count:0};limits.set(id,record)}
  return ++record.count<=max
}
const server=Bun.serve({
  hostname:'127.0.0.1',port:Number(process.env.POOL_PORT||4186),
  fetch(req,server){
    const url=new URL(req.url)
    if(req.method==='GET'&&url.pathname==='/'){
      const compressed=/\bgzip\b/.test(req.headers.get('accept-encoding')||'')
      return new Response(compressed?gz:page,{headers:{'Vary':'Accept-Encoding',...(compressed?{'Content-Encoding':'gzip'}:{}),'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
        'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'}})
    }
    if(req.method==='GET'&&url.pathname==='/ws'){
      const ip=req.headers.get('cf-connecting-ip')||server.requestIP(req)?.address||'local'
      if(peers.size>=220||!allow(ip,'socket',100))return new Response('Busy',{status:429})
      if(server.upgrade(req,{data:{ip}}))return
    }
    return new Response('Not found',{status:404})
  },
  websocket:{
    maxPayloadLength:1024,idleTimeout:40,backpressureLimit:65536,closeOnBackpressureLimit:true,
    open(ws){
      const p=ws.data
      p.send=msg=>ws.send(JSON.stringify(msg))
      p.close=()=>ws.close()
      p.last=Date.now();p.time=p.last;p.count=0;peers.add(p)
    },
    message(ws,raw){
      const p=ws.data,now=Date.now()
      if(now-p.time>=1000){p.time=now;p.count=0}
      if(++p.count>60||typeof raw!=='string')return ws.close(1008)
      let msg
      try{msg=JSON.parse(raw)}catch{return ws.close(1007)}
      if(['create','join','resume'].includes(msg?.type)&&!allow(p.ip,'rooms',40))return ws.close(1008)
      p.last=now
      hub.receive(p,msg)
    },
    close(ws){peers.delete(ws.data);hub.disconnect(ws.data)}
  }
})
setInterval(hub.tick,25)
setInterval(()=>{
  const now=Date.now()
  for(const p of peers)if(now-p.last>18000)p.close()
  for(const [id,record] of limits)if(now>=record.until)limits.delete(id)
},2000)
console.log('台球服务已启动 http://127.0.0.1:'+server.port)
module.exports=server
