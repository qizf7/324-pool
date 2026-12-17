const {rack,shoot,step,DT,plan,legalSpot,place,clamp,live,group,verdict}=require('./pool')
const {renderer}=require('./gl')
const {camera,backdrop,hud}=require('./ui')
const {online}=require('./online')
function game(env){
  const {canvas,make}=env
  const render=renderer(canvas,make)
  const prefs=env.load()||{}
  const s={mode:prefs.mode||0,sound:prefs.sound!==false,skill:prefs.skill??1,guide:prefs.guide!==false,view:prefs.view||0}
  let bg,ui,cam,dirty=true,newBg=true,newHud=true,hits=[],drag=null,waiting=0,noticeTime=0
  let time=0,elapsed=0,paused=false,history=[],pending=0,ai=null
  const net=online(env,s,{refresh,status,message,sound,
    cancel(){drag=null;elapsed=waiting=s.power=0;ai=null},
    local(){start(prefs.mode||0)}
  })
  function refresh(){dirty=newHud=true}
  function save(){
    const {mode,sound,skill,view,guide}=s
    if(mode!==3)prefs.mode=mode
    env.save({mode:prefs.mode||0,sound,skill,view,guide})
  }
  function status(){
    const target=s.groups[s.turn]
    s.target=target&&!live(s.a,target).length?8:target
    const who=s.mode===1?(s.turn?'玩家二':'玩家一'):s.turn?'电脑':'你'
    s.status=s.end?'本局结束':s.shot?'击球中':s.placing?'点击桌面摆球':s.mode===2?'第 '+(s.shots+1)+' 杆':!s.shots?'轮到'+who+'开球':who+(s.target===8?' · 黑八':s.target===1?' · 全色球':s.target===2?' · 花色球':' · 自由桌')
    if(s.mode===3){
      const mine=s.net.seat===s.turn
      s.status=s.shot?'击球中':s.placing?(mine?'摆放白球':'对方摆球'):(mine?'你':'对手')+(s.target===8?' · 黑八':s.target===1?' · 全色球':s.target===2?' · 花色球':' · 开放球局')
    }
    refresh()
  }
  function start(mode){
    history=[];ai=null;drag=null;waiting=noticeTime=elapsed=0
    Object.assign(s,{mode,a:rack(),turn:0,shots:0,angle:0,power:0,side:0,follow:0,shot:null,groups:[0,0],panel:null,end:false,placing:false,notice:''})
    pending=mode;status();save()
  }
  function message(t,seconds=1.75){s.notice=t;noticeTime=seconds;refresh()}
  function sound(type,strength){
    if(s.sound&&strength>.045)env.sound(type,Math.min(strength,1))
  }
  function cpu(){return s.mode===0&&s.turn===1}
  function fire(power){
    if(power<.035||s.placing||s.end||s.shot)return
    if(s.mode===3)return net.commit('shoot')
    if(!cpu()){
      const {a,angle,turn,shots,groups}=s
      history.push(JSON.stringify({a,angle,turn,shots,groups}))
      if(history.length>30)history.shift()
    }
    sound('cue',power+.22)
    s.shot=shoot(s.a,s.angle,power,s.side,s.follow)
    elapsed=0;s.shots++;s.power=s.side=s.follow=0;s.notice=''
    status()
  }
  function undo(){
    if(!history.length){message('还没有可以撤销的击球');return}
    Object.assign(s,JSON.parse(history.pop()),{shot:null,placing:false,power:0,side:0,follow:0})
    ai=null;waiting=elapsed=0;status();message('已撤销上一杆',1)
  }
  function finish(win,reason){
    s.end=true;s.panel='end';pending=s.mode
    s.result=s.mode===2?'清台完成':s.mode===1?((win?s.turn:1-s.turn)?'玩家二获胜':'玩家一获胜'):win===!s.turn?'你赢了！':'电脑获胜'
    s.reason=reason;status()
  }
  function nextAim(){
    const b=s.a[0]
    const balls=s.a.filter(k=>k.n&&!k.out&&(s.mode===2||(!s.target?group(k.n):s.target===8?k.n===8:group(k.n)===s.target)))
    const near=balls.sort((p,q)=>Math.hypot(p.x-b.x,p.y-b.y)-Math.hypot(q.x-b.x,q.y-b.y))[0]
    if(near)s.angle=Math.atan2(near.y-b.y,near.x-b.x)
  }
  function settle(){
    const shot=s.shot;s.shot=null
    if(s.a[0].out)place(s.a)
    if(s.mode===2){
      if(!s.a.some(b=>b.n&&!b.out))return finish(true,'全部目标球已入袋')
      if(shot.pots.includes(0))message('白球已重置')
    }else{
      const v=verdict(shot,s.target)
      if(v.end)return finish(v.win,v.reason)
      if(!s.groups[0]&&v.assigned){
        s.groups[s.turn]=v.assigned;s.groups[1-s.turn]=3-v.assigned
        message((s.turn?(s.mode?'玩家二':'电脑'):(s.mode?'玩家一':'你'))+'打'+(v.assigned===1?'全色球':'花色球'))
      }
      if(!v.keep)s.turn=1-s.turn
      if(v.foul){
        s.placing=!cpu()
        message(v.foul+' · '+(cpu()?'电脑自由球':'自由球'))
        if(cpu())place(s.a)
      }else if(!v.keep)message(cpu()?'电脑回合':s.mode===1?(s.turn?'玩家二回合':'玩家一回合'):'你的回合',1.1)
    }
    status()
    if(cpu()){
      ai=plan(s.a,s.target,s.skill);waiting=1.6
    }else nextAim()
  }
  function resize(width,height,dpr,left=0,right=0){
    const unit=Math.min(width/1240,height/800)
    const w=width/unit,h=height/unit
    s.left=Math.min(left/unit,w/2-505);s.right=Math.min(right/unit,w/2-438)
    const ratio=Math.min(Math.max(dpr,1.5),2400/width,1600/height,2.5)
    canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio)
    bg=make(canvas.width,canvas.height);ui=make(canvas.width,canvas.height)
    const c=bg.getContext('2d')
    c.scale(canvas.width/w,canvas.height/h);backdrop(c,w,h)
    ui.getContext('2d').scale(canvas.width/w,canvas.height/h)
    cam=camera(w,h,s.view);newBg=true;refresh()
    drag=null;s.power=0
  }
  function click(key){
    if(net.click(key))return
    if(key==='pause'){s.panel='pause'}
    if(key==='close')s.panel=s.end?'end':null
    if(key==='guide')s.guide=!s.guide
    if(key==='sound')s.sound=!s.sound
    if(key==='view'){
      s.view=(s.view+1)%3;cam=camera(cam.w,cam.h,s.view)
      message(['立体视角','俯视视角','低机位'][s.view],.85)
    }
    if(key==='help'||key==='mode')s.panel=key
    if(key==='restart'){pending=s.mode;if(!s.shots)start(s.mode);else s.panel='confirm'}
    if(key==='start')start(pending)
    if(key==='undo')undo()
    if(key==='spin'){
      if(!s.shot&&!cpu()&&!s.placing)s.panel='spin'
      else message('请在瞄准时调整击球点')
    }
    if(key==='resetSpin')s.side=s.follow=0
    if(key==='placed'){s.placing=false;status();nextAim()}
    if(key.startsWith('skill'))s.skill=+key.slice(-1)
    if(/^mode[012]$/.test(key)){
      pending=+key.slice(-1)
      if(!s.shots||s.end)start(pending)
      else s.panel='confirm'
    }
    save();refresh()
  }
  function move(x,y){
    if(!drag)return
    const b=s.a[0],d=drag
    if(d.id==='power'){
      s.power=clamp((y-d.y)/d.len,0,1)
    }else if(d.id==='fine'){
      s.angle=d.angle+(x-d.x)*.00063
    }else if(d.id==='spot'){
      const X=x-cam.w/2,Y=cam.h/2+12-y,L=Math.max(98,Math.hypot(X,Y))
      s.side=X/L;s.follow=Y/L
    }else if(d.id==='table'){
      const [X,Y]=cam.world(x,y)
      if(s.placing||d.place){
        if(legalSpot(s.a,X,Y)){b.x=X;b.y=Y}
      }else if(Math.hypot(X-b.x,Y-b.y)>10){
        const sel=s.a.find(k=>k.n&&!k.out&&Math.hypot(k.x-X,k.y-Y)<14)
        s.angle=sel&&Math.hypot(x-d.x,y-d.y)<6?Math.atan2(sel.y-b.y,sel.x-b.x):Math.atan2(Y-b.y,X-b.x)
      }
    }
    refresh()
  }
  function input(type,fx,fy){
    if(!cam||paused)return
    if(type==='cancel'){drag=null;s.power=0;refresh();return}
    const x=fx*cam.w,y=fy*cam.h
    if(type==='move')return move(x,y)
    if(type==='up'){
      if(!drag)return
      move(x,y)
      if(drag.id==='power'){fire(s.power);s.power=0}
      if(drag.id==='fine'&&Math.abs(x-drag.x)<4)s.angle+=Math.sign(x-cam.w/2)*.0012
      drag=null;refresh();return
    }
    if(drag)return
    env.unlock()
    const item=hits.slice().reverse().find(r=>x>=r.x&&y>=r.y&&x<=r.x+r.w&&y<=r.y+r.h)
    const id=item?item.id:'table'
    if(!['power','fine','table','spot'].includes(id)){click(id);return}
    if(s.mode===3&&!net.active())return
    if(id!=='spot'&&(s.panel||s.shot||s.end||cpu()||s.placing&&id!=='table'))return
    const [X,Y]=cam.world(x,y)
    if(id==='table'&&(Math.abs(X)>565||Math.abs(Y)>322))return
    drag={id,x,y,angle:s.angle,len:clamp(cam.h/2+145-y,85,360),place:s.mode===2&&Math.hypot(X-s.a[0].x,Y-s.a[0].y)<18}
    move(x,y)
  }
  function frame(now){
    const dt=Math.min(.06,(now-time)/1000)||0;time=now
    if(!paused)net.tick(dt)
    if(!paused&&(!s.panel||s.mode===3)&&cam){
      if(s.notice&&(noticeTime-=dt)<=0){s.notice='';refresh()}
      if(s.shot){
        elapsed+=dt
        while(elapsed>=DT){
          elapsed-=DT
          const moving=step(s.a,s.shot,sound)
          if(!moving){if(s.mode!==3)settle();break}
        }
        dirty=true
      }else if(ai){
        waiting-=dt
        const diff=ai.angle-s.angle
        s.angle+=Math.atan2(Math.sin(diff),Math.cos(diff))*Math.min(1,dt*8)
        if(waiting<.52){
          s.angle=ai.angle;s.power=ai.power*(1-waiting/.52)
          if(waiting<=0){fire(ai.power);ai=null}
        }
        refresh()
      }
    }
    if(!paused&&cam&&dirty){
      if(newHud){
        const c=ui.getContext('2d');c.clearRect(0,0,cam.w,cam.h)
        hits=hud(c,s,cam)
      }
      render(s,cam,newBg?bg:null,newHud?ui:null)
      dirty=newBg=newHud=false
    }
    env.frame(frame)
  }
  start(s.mode)
  net.init()
  env.frame(frame)
  return {resize,input,hide(){paused=true;drag=null;s.power=0},show(){paused=false;time=0;net.resume();refresh()}}
}
module.exports={game}
