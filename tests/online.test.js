const test=require('node:test')
const assert=require('node:assert/strict')
const {lobby}=require('../server/rooms.cjs')
const gl=require('../minigame/src/gl')
let current
gl.renderer=()=>s=>{current=s}
const {game}=require('../minigame/src/game')

function setup(){
  let now=5000
  const h=lobby(()=>now),queue=[]
  function flush(){while(queue.length)queue.shift()()}
  function add(invite,storage={}){
    let frame
    const noop=()=>{},ctx=new Proxy({}, {get:()=>()=>({addColorStop:noop})})
    const app=game({canvas:{},make:()=>({getContext:()=>ctx}),frame:fn=>frame=fn,load:()=>({mode:0}),
      unlock:noop,save:noop,sound:noop,room:{url:'https://test.invalid',invite,
      load(){return storage.seat},save(v){storage.seat=v},copy(v,fn){storage.copy=v;fn(true)},
      open(events){
        const peer={send(msg){const data=JSON.stringify(msg);queue.push(()=>events.message(data))},close(){queue.push(events.close)}}
        queue.push(events.open)
        return {send(raw){queue.push(()=>h.receive(peer,JSON.parse(raw)))},close(){queue.push(()=>h.disconnect(peer))}}
      }}})
    function tick(){flush();frame(now);flush()}
    function tap(x,y,Y=y){app.input('down',x/1240,y/800);app.input('up',x/1240,Y/800);tick()}
    app.resize(1240,800,1);tick()
    return {app,tick,tap,s:current,storage}
  }
  return {add,advance(dt){now+=dt;h.tick();flush()}}
}
test('点击建房、邀请链接自动加入、联机禁止抢杆与撤销，刷新认领座位',()=>{
  const {add,advance}=setup(),a=add()
  a.tap(250,754);assert.equal(a.s.panel,'friends')
  a.tap(620,367);assert.equal(a.s.panel,'room')
  a.tap(735,480);assert.equal(a.storage.copy,'https://test.invalid/?room='+a.s.net.code)
  const b=add(a.s.net.code);a.tick()
  a.tap(704,555);b.tap(704,555);a.tick()
  assert.equal(a.s.panel,null);assert.equal(b.s.net.seat,1)
  b.tap(1180,185,330);assert.equal(b.s.shot,null)
  a.tap(1180,185,546);b.tick()
  assert.equal(a.s.net.phase,'roll');assert.ok(b.s.shot)
  a.tap(60,497);assert.notEqual(a.s.shots,0)
  const back=add(null,b.storage)
  assert.equal(back.s.net.seat,1);assert.equal(back.s.net.phase,'roll')
  advance(7200);back.tick();a.tick()
  assert.equal(a.s.net.phase,'aim');assert.deepEqual(a.s.a,back.s.a)
  assert.deepEqual(a.s.groups,back.s.groups)
  a.tap(1187,51);assert.equal(a.s.panel,'netMenu')
  advance(61000);assert.equal(back.s.placing,true)
  back.tick();back.tap(620,400);back.tap(620,665)
  assert.equal(back.s.placing,false);assert.equal(a.s.a[0].x,0)
  back.tap(1180,185,280);advance(8000)
  assert.equal(a.s.turn,0)
})
test('数字键盘、错误提示和主动退出',()=>{
  const {add}=setup(),a=add(),b=add()
  a.tap(250,754);a.tap(620,367)
  b.tap(250,754);b.tap(620,445)
  for(const digit of a.s.net.code)b.tap(620+((+digit%5)-2)*93,343+(+digit>=5?66:0))
  b.tap(688,484);a.tick()
  assert.equal(b.s.panel,'room')
  assert.equal(b.s.net.code,a.s.net.code)
  const c=add(a.s.net.code)
  assert.match(c.s.netText,/满/)
  a.tap(464,555);b.tick()
  assert.equal(b.s.panel,'friends');assert.equal(b.s.mode,0)
})
