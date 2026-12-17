const test=require('node:test')
const assert=require('node:assert/strict')
const {spawn}=require('node:child_process')
const {once}=require('node:events')

test('Bun 网络服务仅开放游戏页和 /ws，两端实连出杆、恢复、换手与结算',{timeout:22000},async t=>{
  const child=spawn('bun',['server/main.js'],{env:{...process.env,POOL_PORT:'0'},stdio:['ignore','pipe','inherit']})
  t.after(()=>child.kill())
  const [first]=await once(child.stdout,'data')
  const url=first.toString().match(/http:\/\/127.0.0.1:\d+/)[0]
  assert.match(await (await fetch(url+'/?room=654321')).text(),/好友对战/)
  for(const path of ['/server/main.js','/minigame/game.js','/.git/config','/project.config.json','/.runtime/url','/ws']){
    assert.equal((await fetch(url+path)).status,404)
  }
  async function client(){
    const ws=new WebSocket(url.replace('http','ws')+'/ws')
    t.after(()=>ws.close())
    const events=[]
    ws.onmessage=e=>events.push(JSON.parse(e.data))
    await once(ws,'open')
    return {ws,events,send(type,more={}){ws.send(JSON.stringify({type,...more}))},
      async next(type){
        for(let i=0;i<600;i++){
          const msg=events.shift()
          if(msg){
            if(msg.type==='error')throw Error(msg.reason)
            if(msg.type===type)return msg
          }else await new Promise(r=>setTimeout(r,10))
        }
        throw Error('等待 '+type+' 超时')
      }}
  }
  const a=await client(),b=await client()
  a.send('create')
  const {code}=await a.next('seat')
  b.send('join',{code})
  const {token}=await b.next('seat')
  a.send('ready',{round:0});b.send('ready',{round:0})
  let start
  do{start=await a.next('state')}while(start.phase!=='aim')
  const arg={angle:0,power:.12,side:0,follow:0,seq:start.seq}
  a.send('aim',arg);assert.equal((await b.next('aim')).power,.12)
  a.send('shoot',arg);assert.equal((await b.next('state')).phase,'roll')
  b.ws.close();await once(b.ws,'close')
  const c=await client()
  c.send('resume',{code,token})
  let turn
  do{turn=await c.next('state')}while(turn.phase!=='aim')
  assert.ok(turn.placing);assert.equal(turn.turn,1)
  c.send('place',{seq:turn.seq,x:-90,y:10})
  const placed=await c.next('state');assert.equal(placed.a[0].x,-90)
  c.send('shoot',{...arg,seq:placed.seq})
  assert.equal((await c.next('state')).phase,'roll')
  const final=await c.next('state')
  assert.equal(final.turn,0);assert.deepEqual(final.stats.map(p=>p.shots),[1,1])
  a.send('leave')
  assert.equal((await c.next('state')).winner,1)
})
