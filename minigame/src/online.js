// Transport-independent room client. Only the server can advance the match.
function online(env,s,ui){
  let socket=null,seat=null,request=null,remote=null,lastAim='',nextAim=0
  let retry=0,attempt=0,lastSeen=0,lastPing=0,expires=0,offlineUntil=0
  const now=()=>Date.now()
  const available=()=>s.net&&s.net.connected&&socket
  const active=()=>available()&&s.net.phase==='aim'&&s.net.seat===s.turn&&
    s.net.players.every(p=>p&&p.online)&&!s.net.pending
  const args=()=>({angle:Math.atan2(Math.sin(s.angle),Math.cos(s.angle)),power:s.power,side:s.side,follow:s.follow})
  function send(type,data={}){
    if(!socket)return
    try{socket.send(JSON.stringify({type,seq:s.net?.seq,round:s.net?.round,...data}))}
    catch{lost(socket)}
  }
  function stop(leave=false){
    if(leave&&seat&&available())send('leave')
    const old=socket
    socket=null;request=remote=seat=null;retry=attempt=offlineUntil=0;s.net=null
    env.room?.save(null)
    if(old)old.close()
    if(s.mode===3)ui.cancel()
  }
  function quit(reason){
    const was=s.mode===3
    stop(!reason)
    if(was)ui.local()
    s.panel=reason?'friends':null;s.netText=reason||''
    ui.refresh()
  }
  function lost(conn){
    if(!conn||conn!==socket)return
    socket=null;conn.close()
    if(!seat)return quit('连接失败，请检查网络或试玩地址')
    ui.cancel()
    s.net.connected=false;s.net.pending=false
    retry=now()+Math.min(5000,500*2**Math.min(attempt++,4))
    if(!offlineUntil)offlineUntil=now()+95000
    ui.refresh()
  }
  function connect(){
    if(!env.room?.url)return quit('请用联机网址打开游戏')
    s.netText=seat?'正在恢复房间…':'正在连接…'
    retry=0;lastPing=lastSeen=now()
    let conn
    try{
      conn=env.room.open({
        open(){if(socket===conn)send(seat?'resume':request.type,seat||request)},
        message(data){
          if(socket!==conn)return
          lastSeen=now()
          let msg
          try{msg=JSON.parse(data)}catch{return lost(conn)}
          if(msg.type==='seat'){
            seat={code:msg.code,token:msg.token};env.room.save(seat)
            s.net={players:[null,null],...s.net,seat:msg.seat,code:msg.code,connected:true}
            attempt=offlineUntil=0;s.netText=''
          }else if(msg.type==='state')apply(msg)
          else if(msg.type==='aim'&&msg.seq===s.net?.seq)remote=msg
          else if(msg.type==='closed')quit(msg.reason)
          else if(msg.type==='error'){
            if(!s.net?.connected||!s.net.phase)return quit(msg.reason)
            s.net.pending=false;ui.message(msg.reason);send('sync')
          }
        },
        close(){lost(conn)}
      })
      socket=conn
    }catch{quit('无法连接试玩服务')}
    ui.refresh()
  }
  function enter(type,code){
    if(socket||seat)return
    s.panel='connecting';request={type,code}
    connect()
  }
  function init(){
    if(!env.room)return
    const stored=env.room.load(),code=env.room.invite
    if(stored&&(!code||code===stored.code)){
      seat=stored;s.net={code:stored.code,connected:false,players:[null,null]}
      s.panel='connecting';offlineUntil=now()+95000;connect()
    }else if(code)enter('join',code)
  }
  function apply(msg){
    const n=s.net
    if(!n||msg.code!==n.code)return
    const changed=n.seq!==msg.seq,previous=n.phase
    ui.cancel();remote=null;lastAim='';nextAim=0
    Object.assign(n,{phase:msg.phase,seq:msg.seq,round:msg.round,players:msg.players,stats:msg.stats,
      remaining:msg.remaining,pending:false,connected:true})
    expires=now()+msg.remaining
    const other=n.players[1-n.seat]
    n.away=other&&!other.online?now()+other.grace:0
    Object.assign(s,{mode:3,a:msg.a,groups:msg.groups,turn:msg.turn,placing:msg.placing,
      shot:msg.shot,end:msg.phase==='end',shots:msg.stats.reduce((sum,p)=>sum+p.shots,0),
      side:0,follow:0,power:0,angle:0,notice:''})
    if(msg.phase==='wait')s.panel='room'
    else if(s.end){
      s.result=msg.winner===n.seat?'你赢了！':'对手获胜'
      s.reason=msg.reason;s.panel='score'
    }else{
      if(!['netMenu','leave','help'].includes(s.panel))s.panel=null
      if(msg.phase==='roll'){
        if(changed&&!msg.shot.age)ui.sound('cue',msg.aim.power+.22)
      }else{
        Object.assign(s,msg.aim)
        if(changed&&msg.reason&&previous)ui.message(msg.reason)
      }
    }
    ui.status()
    countdown()
  }
  function countdown(){
    const n=s.net
    if(!n?.phase)return
    const t=now()
    const secs=Math.max(0,Math.ceil((n.away?n.away-t:n.remaining?expires-t:0)/1000))
    if(n.secs!==secs){n.secs=secs;ui.refresh()}
  }
  function tick(dt){
    const t=now()
    if(socket&&t-lastSeen>14000)lost(socket)
    if(offlineUntil&&t>=offlineUntil)return quit('重连超时，请重新加入')
    if(retry&&t>=retry)connect()
    if(socket&&t-lastPing>5000){lastPing=t;send('ping')}
    const n=s.net
    if(!n?.phase)return
    countdown()
    if(active()&&!s.placing&&t>=nextAim){
      const data=args(),key=JSON.stringify(data)
      if(key!==lastAim){send('aim',data);lastAim=key;nextAim=t+67}
    }
    if(remote&&n.phase==='aim'&&s.turn!==n.seat){
      const diff=remote.angle-s.angle
      const f=1-Math.exp(-dt*23)
      s.angle+=Math.atan2(Math.sin(diff),Math.cos(diff))*f
      for(const k of ['power','side','follow'])s[k]+=(remote[k]-s[k])*f
      if(Math.abs(Math.atan2(Math.sin(diff),Math.cos(diff)))<.0001&&Math.abs(s.power-remote.power)<.001){
        s.angle=remote.angle;s.power=remote.power;s.side=remote.side;s.follow=remote.follow;remote=null
      }
      ui.refresh()
    }
  }
  function commit(type){
    if(!active())return
    const b=s.a[0]
    s.net.pending=true
    send(type,type==='place'?{x:b.x,y:b.y}:args())
  }
  function click(key){
    if(key==='friends'){s.panel=s.mode!==3&&s.shots&&!s.end?'onlineConfirm':'friends';s.netText='';s.code=''}
    else if(key==='confirmed')s.panel='friends'
    else if(key==='create')enter('create')
    else if(key==='digits'){s.panel='digits';s.code='';s.netText=''}
    else if(/^digit\d$/.test(key)){if(s.code.length<6)s.code+=key.slice(-1)}
    else if(key==='erase')s.code=s.code.slice(0,-1)
    else if(key==='join'){
      if(s.code.length===6)enter('join',s.code)
      else s.netText='请输入六位房间码'
    }else if(key==='cancelConnect'||key==='exitRoom')quit()
    else if(key==='leave')s.panel='leave'
    else if(key==='ready'&&available())send('ready')
    else if(key==='copy'||key==='invite'){
      if(seat){
        env.room.copy(key==='copy'?seat.code:env.room.url+'/?room='+seat.code,ok=>{
          s.netText=ok?'已复制':'复制失败，请手动发送房间码';ui.refresh()
        })
      }
    }else if(s.mode===3){
      if(key==='placed')commit('place')
      else if(key==='mode'||key==='pause'||key==='undo')s.panel='netMenu'
      else if(key==='spin'&&!active())ui.message('请在自己的回合调整击球点')
      else if(['sound','guide','view','help','spin','resetSpin','close'].includes(key))return false
    }else return false
    ui.refresh();return true
  }
  return {init,click,active,tick,commit,resume(){if(available())send('sync');else if(retry)retry=now()}}
}
module.exports={online}
