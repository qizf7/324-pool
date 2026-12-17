// The bed is 1000 x 500. All distances and velocities use bed units and seconds.
const R=14.25, W=500, H=250, DT=1/240, TAU=Math.PI*2
const pockets=[[-503,-253],[0,-261],[503,-253],[-503,253],[0,261],[503,253]]
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
const group=n=>n===8||!n?0:n<8?1:2
const live=(a,g)=>a.filter(b=>!b.out&&group(b.n)===g&&b.n)
function rack(){
  const a=[]
  function add(n,x,y){
    a[n]={n,x,y,vx:0,vy:0,spin:0,follow:0,q:[0,0,0,1],out:false}
  }
  add(0,-255,0)
  const order=[1,10,3,6,8,14,13,4,9,5,2,15,7,11,12]
  let k=0
  for(let col=0;col<5;col++) for(let row=0;row<=col;row++)
    add(order[k++],218+col*(Math.sqrt(3)*R+.05),(2*row-col)*(R+.025))
  return a
}
function rotate(b,dx,dy){
  const angle=Math.hypot(dx,dy)/R*.5
  if(!angle)return
  const s=Math.sin(angle)/(angle*2*R),x=-dy*s,y=dx*s,w=Math.cos(angle)
  const q=b.q,[a,c,d,e]=q
  q[0]=w*a+x*e+y*d;q[1]=w*c+y*e-x*d;q[2]=w*d+x*c-y*a;q[3]=w*e-x*a-y*c
}
// Lines and circular jaws match the bevels on the six cushion meshes.
const rails=[]
for(const i of [-1,1])for(const j of [-1,1]){
  rails.push([[36*i,250*j],[464*i,250*j],[486*i,272*j],[25*i,272*j]])
  if(j===1)rails.push([[500*i,-214],[500*i,214],[522*i,236],[522*i,-236]])
}
const edges=[]
for(const [a,b,c,d] of rails) for(const [p,q] of [[a,b],[b,c],[d,a]]){
  const x=q[0]-p[0],y=q[1]-p[1]
  edges.push([p[0],p[1],x,y,x*x+y*y])
}
function insidePocket(x,y){
  return pockets.some(([px,py])=>Math.hypot(x-px,y-py)<(px?30:28))
}
function legalSpot(a,x,y){
  return Math.abs(x)<=W-R&&Math.abs(y)<=H-R&&!insidePocket(x,y)&&a.every(b=>!b.n||b.out||Math.hypot(x-b.x,y-b.y)>2*R+.1)
}
function place(a,x=-255,y=0){
  for(let rad=0;rad<1100;rad+=8)for(let i=0;i<=rad;i+=1.2){
    const t=TAU*i/(rad+1),X=x+rad*Math.cos(t),Y=y+rad*Math.sin(t)
    if(legalSpot(a,X,Y)){Object.assign(a[0],{x:X,y:Y,out:false,vx:0,vy:0});return}
  }
}
function shoot(a,angle,power,side=0,follow=0){
  const v=90+1890*Math.pow(power,1.22)
  Object.assign(a[0],{vx:v*Math.cos(angle),vy:v*Math.sin(angle),spin:side*v*.27,follow:follow*v*.43})
  return {first:0,rail:false,pots:[],age:0}
}
function step(a,shot,sound){
  shot.age+=DT
  for(const b of a){
    if(b.out || (!b.vx&&!b.vy)) continue
    const dx=b.vx*DT,dy=b.vy*DT
    b.x+=dx;b.y+=dy
    rotate(b,dx,dy)
    b.spin*=.996;b.follow*=.995
    if(Math.abs(b.x)>W-48||Math.abs(b.y)>H-48){
      if(insidePocket(b.x,b.y)||Math.abs(b.x)>W+8||Math.abs(b.y)>H+8){
        b.out=true;b.drop=shot.age;b.vx=b.vy=0;shot.pots.push(b.n)
        sound('pot',1);continue
      }
      for(const [x,y,u,v,len] of edges){
        const t=clamp(((b.x-x)*u+(b.y-y)*v)/len,0,1)
        const X=b.x-x-u*t,Y=b.y-y-v*t,l2=X*X+Y*Y
        if(l2>=R*R||!l2)continue
        const l=Math.sqrt(l2),nx=X/l,ny=Y/l
        b.x+=nx*(R-l);b.y+=ny*(R-l)
        const vn=nx*b.vx+ny*b.vy
        if(vn<0){
          const s=clamp(b.spin,vn*.7,-vn*.7)
          b.vx-=1.82*vn*nx+ny*s;b.vy-=1.82*vn*ny-nx*s
          b.spin*=.34;b.follow*=.5
          if(shot.first)shot.rail=true
          sound('rail',-vn/900)
        }
      }
    }
    const speed=Math.hypot(b.vx,b.vy)
    const f=speed?Math.max(0,1-DT*(104/speed+.29)):0
    b.vx*=f;b.vy*=f
  }
  let moving=false
  for(let i=0;i<a.length;i++){
    const b=a[i];if(b.out)continue
    for(let j=i+1;j<a.length;j++){
      const c=a[j];if(c.out)continue
      const dx=c.x-b.x,dy=c.y-b.y,d2=dx*dx+dy*dy
      if(d2>=4*R*R||!d2)continue
      const d=Math.sqrt(d2),x=dx/d,y=dy/d,p=R-d*.5
      b.x-=p*x;b.y-=p*y;c.x+=p*x;c.y+=p*y
      const rel=(b.vx-c.vx)*x+(b.vy-c.vy)*y
      if(rel<=0)continue
      const imp=.982*rel
      b.vx-=imp*x;b.vy-=imp*y;c.vx+=imp*x;c.vy+=imp*y
      if(!i&&!shot.first){
        shot.first=j
        const f=clamp(b.follow,-rel*.5,rel*.5)
        b.vx+=f*x;b.vy+=f*y;b.follow=0
      }
      sound('ball',rel/1100)
    }
    if(b.vx||b.vy)moving=true
  }
  return moving
}
function verdict(shot,target){
  const {pots,first,rail}=shot
  const foul=pots.includes(0)?'白球落袋':!first?'未碰到目标球':
    (target===8?first!==8:target?group(first)!==target:first===8)?'先碰错球':
    !rail&&!pots.length?'碰球后未碰库':''
  if(pots.includes(8))return {end:true,win:target===8&&!foul,reason:foul||(target===8?'黑八落袋':'提前打进黑八')}
  const assigned=target||(!foul&&group(pots.find(n=>group(n))))||0
  return {foul,assigned,keep:!foul&&pots.some(n=>group(n)===assigned)}
}
function trace(a,angle){
  const b=a[0],u=Math.cos(angle),v=Math.sin(angle)
  let t=Math.min((Math.sign(u)*(W-R)-b.x)/(u||1e-10),v?(Math.sign(v)*(H-R)-b.y)/v:Infinity),hit=null
  for(const c of a){
    if(!c.n||c.out)continue
    const dx=c.x-b.x,dy=c.y-b.y,z=dx*u+dy*v,s=dx*v-dy*u
    if(z<0||Math.abs(s)>2*R)continue
    const m=Math.max(0,z-Math.sqrt(4*R*R-s*s))
    if(m<t){t=m;hit=c}
  }
  return {x:b.x+t*u,y:b.y+t*v,hit,t,u,v}
}
function clear(a,b,c,skip){
  const dx=c.x-b.x,dy=c.y-b.y,len=dx*dx+dy*dy
  return a.every(k=>{
    if(!k.n||k.out||k===skip)return true
    const t=clamp(((k.x-b.x)*dx+(k.y-b.y)*dy)/(len||1),0,1)
    return Math.hypot(k.x-b.x-dx*t,k.y-b.y-dy*t)>=R*2-.01
  })
}
// Rank direct pots by cut angle, travel distance and blockers.
function plan(a,target,skill=1){
  const cue=a[0]
  let best=-Infinity,choice
  for(const b of a){
    if(b.out||!b.n||(target===8?b.n!==8:!group(b.n)||(target&&group(b.n)!==target)))continue
    for(const point of [...pockets,null]){
      const [x,y]=point||[b.x*2-cue.x,b.y*2-cue.y]
      const l=Math.hypot(x-b.x,y-b.y),nx=(x-b.x)/l,ny=(y-b.y)/l
      const g={x:b.x-2*R*nx,y:b.y-2*R*ny}
      const dx=g.x-cue.x,dy=g.y-cue.y,m=Math.hypot(dx,dy),dot=(dx*nx+dy*ny)/(m||1)
      const direct=clear(a,cue,g,b),pot=dot>.24&&Math.abs(g.x)<W-R&&Math.abs(g.y)<H-R&&clear(a,b,{x,y},b)&&point!==null
      const score=(direct?10:0)+(pot?6:0)+dot*2-l*.001-m*.002
      if(score>best){
        best=score;choice={angle:Math.atan2(dy,dx),power:clamp(.22+(m+l/Math.max(.4,dot))*.00034,.31,.8)}
      }
    }
  }
  return {...choice,angle:choice.angle+(Math.random()-.5)*[.094,.036,.008][skill]}
}
module.exports={rack,shoot,step,DT,R,rails,pockets,trace,plan,legalSpot,place,clamp,live,group,verdict}
