// Exercise the real HUD hit boxes and game clock without a browser or GPU.
const test=require('node:test')
const assert=require('node:assert/strict')
const gl=require('../minigame/src/gl')
let current
gl.renderer=()=>s=>{current=s}
const {game}=require('../minigame/src/game')
function setup(mode){
  let frame,now=0
  const noop=()=>{}
  const ctx=new Proxy({}, {get:()=>()=>({addColorStop:noop})})
  const app=game({canvas:{},make:()=>({getContext:()=>ctx}),frame:fn=>frame=fn,load:()=>({mode}),save:noop,unlock:noop,sound:noop})
  function ticks(n=1){for(let i=0;i<n;i++)frame(now+=1000/60)}
  function input(type,x,y){app.input(type,x/1240,y/800)}
  function tap(x,y,Y=y){input('down',x,y);input('up',x,Y);ticks()}
  app.resize(1240,800,1);ticks()
  return {app,ticks,tap,input,s:current}
}
test('暂停和后台挂起均冻结物理，恢复后可以撤销',()=>{
  const {app,ticks,tap,s}=setup(0)
  tap(1180,180,550)
  assert.ok(s.shot)
  tap(1187,51)
  const x=s.a[0].x
  ticks(40);assert.equal(s.a[0].x,x)
  tap(620,287);app.hide()
  const y=s.a[0].x
  ticks(40);assert.equal(s.a[0].x,y)
  app.show();ticks(6);assert.notEqual(s.a[0].x,y)
  tap(60,497)
  assert.equal(s.shots,0)
  assert.equal(s.a[0].x,-255)
})
test('触摸取消不出杆，击球点可复位，微调可改变角度',()=>{
  const {input,tap,s}=setup(1)
  input('down',1180,190);input('move',1180,450);input('cancel',1180,450)
  assert.equal(s.shots,0);assert.equal(s.power,0)
  tap(60,388);tap(680,363)
  assert.ok(s.side>0&&s.follow>0)
  tap(510,588);assert.equal(s.side,0);assert.equal(s.follow,0)
  tap(730,588);tap(790,754)
  assert.ok(s.angle>0)
})
test('同屏双人空杆切换、摆球和确认',()=>{
  const {tap,ticks,s}=setup(1)
  tap(1180,185,210);ticks(240)
  assert.equal(s.turn,1);assert.ok(s.placing)
  tap(620,400)
  assert.ok(Math.abs(s.a[0].x)<1)
  tap(620,665);assert.ok(!s.placing)
})
test('电脑在换手后自动出杆，撤销可回到玩家上一杆',()=>{
  const {tap,ticks,s}=setup(0)
  tap(1180,185,228);ticks(230)
  assert.ok(s.shots>=2)
  tap(60,497);ticks(120)
  assert.equal(s.turn,0);assert.equal(s.shots,0)
})
test('模式切换、练习摆球、视角和引导开关',()=>{
  const {tap,ticks,s}=setup(1)
  tap(90,754);tap(620,430);assert.equal(s.mode,2)
  tap(60,279);assert.equal(s.view,1)
  tap(1187,51);tap(620,503);assert.equal(s.guide,false)
  tap(620,287);tap(1180,180,230);ticks(180)
  assert.equal(s.turn,0);assert.ok(!s.placing)
})
