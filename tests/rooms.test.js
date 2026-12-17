const test=require('node:test')
const assert=require('node:assert/strict')
const {lobby}=require('../server/rooms.cjs')
function setup(){
  let now=10000
  const h=lobby(()=>now)
  function peer(){
    return {events:[],send(msg){this.events.push(structuredClone(msg))},close(){this.closed=true},
      last(){return this.events.at(-1)},act(type,more={}){h.receive(this,{type,...more});return this.last()}}
  }
  const a=peer(),b=peer()
  const {code}=a.act('create')
  const r=h.rooms.get(code)
  function start(){
    b.act('join',{code})
    a.act('ready',{round:0});b.act('ready',{round:0})
  }
  function hit(p,power=1){
    return p.act('shoot',{angle:0,power,side:0,follow:0,seq:r.seq})
  }
  return {h,a,b,r,peer,code,start,hit,advance(ms){now+=ms;h.tick()}}
}
test('六位房间码、未准备不开局、房满、错误房间和密钥隔离',()=>{
  const {a,b,peer,code}=setup()
  assert.match(code,/^[1-9][0-9]{5}$/)
  assert.equal(a.act('ready',{round:0}).phase,'wait')
  assert.equal(peer().act('join',{code:'000000'}).type,'error')
  assert.equal(b.act('join',{code}).phase,'wait')
  assert.equal(peer().act('join',{code}).type,'error')
  assert.ok(!JSON.stringify(b.events).includes(a.events[0].token))
  assert.equal(peer().act('resume',{code,token:'bad'}).type,'error')
  assert.equal(b.act('ready',{round:0}).turn,0)
})
test('拒绝越权、非法参数和重复出杆，双方接收同一结算',()=>{
  const {start,a,b,r,hit,advance}=setup();start()
  assert.equal(hit(b).type,'error')
  for(const v of [0,NaN,2,null,'1'])assert.equal(hit(a,v).type,'error')
  assert.equal(a.act('shoot',{seq:r.seq,angle:0,power:.5,side:.9,follow:.9}).type,'error')
  const seq=r.seq
  assert.equal(hit(a).phase,'roll')
  assert.equal(hit(a).type,'error')
  advance(7000)
  assert.equal(r.phase,'aim');assert.equal(r.turn,0);assert.ok(r.groups[0])
  assert.equal(r.stats[0].shots,1);assert.ok(r.stats[0].pots>0)
  assert.deepEqual(a.last(),b.last())
  assert.equal(a.act('shoot',{angle:0,power:1,side:0,follow:0,seq}).type,'error')
})
test('瞄准限频，60 秒超时不允许重置摆球倒计时',()=>{
  const {start,a,b,r,advance,hit}=setup();start()
  for(let i=0;i<100;i++){
    a.act('aim',{seq:r.seq,power:.5,angle:.1,side:0,follow:0});advance(10)
  }
  assert.equal(b.events.filter(e=>e.type==='aim').length,15)
  advance(59000);assert.equal(r.turn,1);assert.ok(r.placing)
  assert.equal(hit(b).type,'error')
  assert.equal(b.act('place',{x:r.a[1].x,y:0,seq:r.seq}).type,'error')
  assert.equal(b.act('place',{x:0,y:0,seq:r.seq}).placing,false)
  hit(b,.04);advance(4000)
  assert.equal(r.turn,0);assert.ok(r.placing)
})
test('刷新恢复同一座位，滚动途中掉线不影响结算，离线期间冻结下一杆',()=>{
  const {start,a,b,r,h,code,peer,advance,hit}=setup();start()
  const token=a.events[0].token
  hit(a);advance(450);h.disconnect(a);advance(500)
  const next=peer()
  assert.ok(next.act('resume',{code,token}).shot.age>.8)
  h.disconnect(next);advance(80000)
  assert.equal(r.phase,'aim')
  const back=peer()
  assert.equal(back.act('resume',{code,token}).remaining,60000)
  assert.deepEqual(b.last(),back.last())
  const third=peer()
  third.act('resume',{code,token});assert.ok(back.closed)
  h.disconnect(back);assert.equal(r.seats[0].peer,third)
})
test('断线 90 秒判负并回收空房间',()=>{
  const {start,a,b,h,advance}=setup();start()
  h.disconnect(b);advance(89999);assert.notEqual(a.last().phase,'end')
  advance(1);assert.equal(a.last().winner,0)
  h.disconnect(a);advance(90000);assert.equal(h.rooms.size,0)
})
test('合法黑八与提前黑八、双方同意再战、轮换开球',()=>{
  const {a,b,r,hit,start,advance}=setup();start()
  function black(early){
    r.groups=[1,2]
    for(const k of r.a)k.out=k.n!==8&&k.n!==0
    if(early)r.a[9].out=false
    r.a[0].x=0;r.a[0].y=0;r.a[8].x=0;r.a[8].y=-150
    const p=r.turn?b:a
    p.act('shoot',{angle:-Math.PI/2,power:.47,side:0,follow:0,seq:r.seq});advance(8000)
  }
  black(false);assert.equal(r.phase,'end');assert.equal(r.winner,0)
  assert.equal(a.act('ready',{round:1}).phase,'end')
  b.act('ready',{round:1});assert.equal(r.turn,1);assert.equal(r.round,2)
  black(true);assert.equal(r.phase,'end');assert.equal(r.winner,0)
})
test('主动离开、等待房间销毁和重连过期',()=>{
  const {a,b,code,h,peer,start}=setup();start()
  b.act('leave');assert.equal(a.last().winner,0)
  a.act('leave');assert.equal(h.rooms.size,0)
  assert.equal(peer().act('resume',{code,token:b.events[0].token}).type,'error')
  const host=peer(),guest=peer()
  guest.act('join',{code:host.act('create').code});host.act('leave')
  assert.equal(guest.last().type,'closed');assert.equal(h.rooms.size,0)
})
