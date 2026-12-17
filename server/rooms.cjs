const {randomBytes,randomInt}=require('node:crypto')
const {rack,shoot,step,DT,legalSpot,place,live,verdict}=require('../minigame/src/pool')
const TURN=60000, GRACE=90000
const playing=r=>r.phase==='aim'||r.phase==='roll'
const connected=r=>r.seats.every(p=>p&&p.peer)
const valid=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max
const send=(p,msg)=>{if(p&&p.peer)p.peer.send(msg)}
const noop=()=>{}

function lobby(clock=Date.now){
  const rooms=new Map()
  function snapshot(r,now){
    const {code,phase,round,seq,a,turn,groups,placing,stats,shot,winner,reason,aim}=r
    return {type:'state',code,phase,round,seq,a,turn,groups,placing,stats,shot,winner,reason,aim,
      remaining:Math.max(0,r.deadline?r.deadline-now:r.left),
      players:r.seats.map(p=>p?{ready:p.ready,online:!!p.peer,grace:p.peer?0:Math.max(0,p.expires-now)}:null)}
  }
  function sync(r,now){
    const state=snapshot(r,now)
    r.seats.forEach(p=>send(p,state))
  }
  function resetClock(r,now){
    r.left=TURN;r.deadline=connected(r)?now+TURN:0
    r.aim={angle:0,power:0,side:0,follow:0}
  }
  function end(r,winner,reason){
    r.phase='end';r.shot=null;r.placing=false;r.deadline=r.left=0
    r.winner=winner;r.reason=reason;r.seq++
    for(const p of r.seats)if(p)p.ready=false
  }
  function settle(r,now){
    const {turn,shot}=r,v=verdict(shot,r.target)
    r.stats[turn].pots+=shot.pots.filter(n=>n!==0).length
    if(v.end)return end(r,v.win?turn:1-turn,v.reason)
    if(r.a[0].out)place(r.a)
    if(!r.groups[0]&&v.assigned){
      r.groups[turn]=v.assigned;r.groups[1-turn]=3-v.assigned
    }
    if(!v.keep)r.turn=1-turn
    r.placing=!!v.foul
    r.reason=v.foul?v.foul+' · 自由球':v.keep?'进球 · 继续击球':'换手'
    r.shot=null;r.phase='aim';r.seq++;resetClock(r,now)
  }
  function remove(r,i,now,reason){
    if(playing(r))end(r,1-i,reason)
    const old=r.seats[i]
    if(old.peer)old.peer.player=null
    r.seats[i]=null
    if(!r.seats.some(Boolean)||(!i&&r.phase==='wait')){
      for(const p of r.seats)if(p&&p.peer){p.peer.player=null;send(p,{type:'closed',reason:'房主已离开'})}
      rooms.delete(r.code)
    }else sync(r,now)
  }
  function advance(r,now){
    for(const i of [0,1]){
      const p=r.seats[i]
      if(p&&!p.peer&&now>=p.expires){
        if(!r.seats[1-i]?.peer){rooms.delete(r.code);return}
        remove(r,i,now,'掉线超过 90 秒')
        if(!rooms.has(r.code))return
      }
    }
    if(r.phase==='roll'){
      // Same fixed ticks as the clients, driven by the server's own clock.
      const ticks=Math.min(2880,Math.floor((now-r.start)/(DT*1000)))
      while(r.ticks<ticks){
        r.ticks++
        if(!step(r.a,r.shot,noop)||r.ticks===2880){
          settle(r,now);sync(r,now);break
        }
      }
    }else if(r.phase==='aim'&&r.deadline&&now>=r.deadline){
      r.turn=1-r.turn;r.placing=true;r.seq++;r.reason='击球超时 · 自由球'
      resetClock(r,now);sync(r,now)
    }
  }
  function disconnect(peer){
    const p=peer.player
    if(!p||p.peer!==peer)return
    const r=p.room,now=clock()
    advance(r,now)
    p.peer=null;peer.player=null;p.expires=now+GRACE
    if(r.deadline){r.left=Math.max(0,r.deadline-now);r.deadline=0}
    sync(r,now)
  }
  function receive(peer,msg){
    const now=clock()
    const fail=reason=>peer.send({type:'error',reason})
    if(!msg||typeof msg.type!=='string')return fail('无效消息')
    const type=msg.type
    if(type==='ping')return peer.send({type:'pong'})
    if(!peer.player){
      if(!['create','join','resume'].includes(type))return fail('请先加入房间')
      let r,p
      if(type==='create'){
        if(rooms.size>=100)return fail('房间已达上限')
        let code
        do{code=String(randomInt(100000,1000000))}while(rooms.has(code))
        r={code,phase:'wait',seats:[null,null],round:0,seq:0,left:0,turn:0,
          groups:[0,0],a:rack(),stats:[],shot:null,reason:'',placing:false}
        rooms.set(code,r)
      }else{
        r=rooms.get(msg.code)
        if(r)advance(r,now)
        if(!rooms.has(msg.code))return fail('房间不存在或已过期')
        if(type==='resume'){
          p=r.seats.find(s=>s&&s.token===msg.token)
          if(!p)return fail('座位已失效')
          if(p.peer){
            const old=p.peer;old.player=null
            old.send({type:'closed',reason:'已在其他窗口恢复'})
            old.close()
          }
        }else if(r.phase!=='wait'||r.seats[1])return fail('房间已满或已开局')
      }
      if(!p){
        const i=type==='create'?0:1
        p={i,room:r,ready:false,token:randomBytes(24).toString('hex')}
        r.seats[i]=p
      }
      peer.player=p;p.peer=peer;p.expires=0
      peer.send({type:'seat',code:r.code,seat:p.i,token:p.token})
      if(connected(r)&&r.phase==='aim'&&!r.deadline)r.deadline=now+r.left
      return sync(r,now)
    }
    const p=peer.player,r=p.room,i=p.i
    advance(r,now)
    if(type==='leave')return remove(r,i,now,'对手退出')
    if(type==='sync')return peer.send(snapshot(r,now))
    if(type==='ready'){
      if(!['wait','end'].includes(r.phase)||msg.round!==r.round)return fail('本局已开始')
      p.ready=true
      if(connected(r)&&r.seats.every(s=>s.ready)){
        r.turn=r.round%2;r.round++;r.seq++;r.a=rack();r.groups=[0,0]
        r.placing=false;r.reason='';r.winner=null;r.phase='aim'
        r.stats=[{shots:0,pots:0},{shots:0,pots:0}]
        for(const s of r.seats)s.ready=false
        resetClock(r,now)
      }
      return sync(r,now)
    }
    if(r.phase!=='aim'||r.turn!==i||msg.seq!==r.seq||!connected(r)){
      if(type!=='aim')fail('回合已变化，请重试')
      return
    }
    if(type==='place'){
      if(!r.placing||!Number.isFinite(msg.x)||!Number.isFinite(msg.y)||!legalSpot(r.a,msg.x,msg.y))return fail('白球位置无效')
      Object.assign(r.a[0],{x:msg.x,y:msg.y})
      r.placing=false;r.reason='';r.seq++;return sync(r,now)
    }
    if(r.placing||!['aim','shoot'].includes(type))return fail('操作无效')
    const {angle,power,side,follow}=msg
    if(!valid(angle,-Math.PI,Math.PI)||!valid(power,type==='shoot'?.035:0,1)
      ||!valid(side,-1,1)||!valid(follow,-1,1)||Math.hypot(side,follow)>1.000001)return fail('击球参数无效')
    r.aim={angle,power,side,follow}
    if(type==='aim'){
      if(now<(p.nextAim||0))return
      p.nextAim=now+1000/15
      return send(r.seats[1-i],{type:'aim',seq:r.seq,...r.aim})
    }
    const g=r.groups[i]
    r.target=g&&!live(r.a,g).length?8:g
    r.shot=shoot(r.a,angle,power,side,follow)
    r.stats[i].shots++;r.start=now;r.ticks=0;r.seq++
    r.phase='roll';r.deadline=r.left=0;r.reason=''
    sync(r,now)
  }
  return {receive,disconnect,rooms,tick(){const now=clock();for(const r of rooms.values())advance(r,now)}}
}
module.exports={lobby}
