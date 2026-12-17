const test=require('node:test')
const assert=require('node:assert/strict')
const {shoot,step,rack,legalSpot,place,verdict,trace,plan,group,pockets,R}=require('../minigame/src/pool')
const {camera}=require('../minigame/src/ui')
function run(a,angle=0,power=1,side=0,follow=0){
  const shot=shoot(a,angle,power,side,follow)
  while(step(a,shot,()=>{}))assert.ok(shot.age<12,'球须在有效时间内停止')
  return shot
}
test('球堆与瞄准线',()=>{
  const a=rack()
  assert.equal(a.length,16)
  assert.equal(a[8].y,0)
  assert.equal(trace(a,0).hit.n,1)
  assert.equal(trace(a,0).x,a[1].x-2*R)
  for(const b of a)for(const c of a)if(c!==b)assert.ok(Math.hypot(c.x-b.x,c.y-b.y)>=2*R)
})
test('满力开球、滚动角度、分组和连杆',()=>{
  const a=rack(),s=run(a)
  assert.equal(s.first,1)
  assert.ok(s.rail)
  assert.ok(s.pots.length>0)
  assert.ok(verdict(s,0).keep)
  for(const b of a){
    assert.ok(Math.abs(Math.hypot(...b.q)-1)<1e-6)
    assert.equal(!!b.out,s.pots.includes(b.n))
    assert.ok(Math.abs(b.x)<520&&Math.abs(b.y)<270)
  }
})
test('六个袋口均可正常落袋',()=>{
  for(const [x,y] of pockets){
    const a=rack().slice(0,1)
    a[0].x=0
    assert.deepEqual(run(a,Math.atan2(y,x),.6).pots,[0])
  }
})
test('低杆回旋与高杆跟进',()=>{
  const a=rack().slice(0,2),b=rack().slice(0,2)
  a[1].x=b[1].x=-125
  run(a,0,.45,0,-1);run(b,0,.45,0,1)
  assert.ok(a[0].x<-125-2*R&&b[0].x>-125-2*R)
})
test('左右加塞改变碰库后的方向',()=>{
  const a=rack().slice(0,1),b=rack().slice(0,1)
  run(a,Math.PI/2,.3,-1);run(b,Math.PI/2,.3,1)
  assert.ok(Math.abs(a[0].x-b[0].x)>25)
})
test('白球重摆不能重叠或越界',()=>{
  const a=rack();a[0].out=true
  assert.equal(legalSpot(a,500,250),false)
  assert.equal(legalSpot(a,a[1].x,a[1].y),false)
  place(a,a[1].x,a[1].y)
  assert.ok(!a[0].out&&legalSpot(a,a[0].x,a[0].y))
})
test('犯规、分组、黑八与同杆白球入袋',()=>{
  const check=(first,pots,target=0,rail=true)=>verdict({first,pots,rail},target)
  assert.ok(check(0,[]).foul)
  assert.ok(check(1,[],0,false).foul)
  assert.equal(check(9,[9,0]).assigned,0)
  assert.equal(check(9,[10,1]).assigned,2)
  assert.equal(check(9,[1],1).keep,false)
  assert.equal(check(8,[8],1).win,false)
  assert.equal(check(8,[8,0],8).win,false)
  assert.equal(check(8,[8],8).win,true)
  assert.equal(check(1,[1,8],1).win,false)
})
test('电脑选球可完成无遮挡直球',()=>{
  const a=rack()
  for(const b of a)b.out=b.n>1
  a[0].x=a[1].x=0;a[1].y=-110
  const {power,angle}=plan(a,1,2)
  assert.ok(run(a,angle,power).pots.includes(1))
})
test('各视角下触控逆投影与实际坐标一致',()=>{
  for(const view of [0,1,2])for(const [w,h] of [[1422,800],[1730,800],[1240,930]]){
    const c=camera(w,h,view)
    for(const b of rack()){
      const [x,y]=c.world(...c.project(b.x,b.y))
      assert.ok(Math.hypot(b.x-x,b.y-y)<.0001)
    }
  }
})
test('多杆压力测试覆盖碰库、贴球和复杂局面',()=>{
  let seed=9871
  function random(){seed=seed*16807%2147483647;return seed/2147483647}
  for(let j=0;j<10;j++){
    const a=rack()
    for(let i=0;i<15;i++){
      const aim=i&&a.some(b=>!b.out&&group(b.n))?plan(a,0,2).angle:0
      run(a,aim+(random()-.5)*.09,.35+random()*.65,random()-.5,random()-.5)
      if(a[0].out)place(a)
      for(const b of a)if(!b.out)assert.ok(Math.abs(b.x)<509&&Math.abs(b.y)<259)
    }
  }
})
