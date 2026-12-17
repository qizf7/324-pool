const {colors}=require('./gl')
const {R}=require('./pool')
const gold='#ffd58a',cream='#fff6de',dim='#9dafa9',edge='#ffffff28',tau=Math.PI*2
const modes=['人机对战','同屏双人','自由练习','好友对战']
function camera(w,h,view){
  const cos=[.897,1,.67][view],sin=Math.sqrt(1-cos*cos),d=view===2?1720:2480
  const k=Math.min((w-245)*(1-310*sin/d)/1126,(h-186)/(628*cos+51*sin))
  const cy=h/2+6-310*cos*k*310*sin/d
  function project(x,y,z=R){
    const f=k/(1-(y*sin+z*cos)/d)
    return [w/2+x*f,cy+(y*cos-z*sin)*f]
  }
  function world(x,y){
    const v=(y-cy)/k,Y=(v*(1-R*cos/d)+R*sin)/(cos+v*sin/d)
    return [(x-w/2)*(1-(Y*sin+R*cos)/d)/k,Y]
  }
  return {w,h,cy,cos,sin,d,k,project,world}
}
function art(c){
  function paint(fill,line,lw=1){
    if(fill){c.fillStyle=fill;c.fill()}
    if(line){c.strokeStyle=line;c.lineWidth=lw;c.stroke()}
  }
  function box(x,y,w,h,r,f,s,l){
    r=Math.min(r,w*.5,h*.5)
    c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r)
    c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();paint(f,s,l)
  }
  function circle(x,y,r,f,s,l){
    c.beginPath();c.arc(x,y,r,0,tau);paint(f,s,l)
  }
  function poly(p,f,s,l){
    c.beginPath();c.moveTo(p[0],p[1]);for(let i=2;i<p.length;i+=2)c.lineTo(p[i],p[i+1])
    if(f)c.closePath();paint(f,s,l)
  }
  function line(p,s,l=2){poly(p,null,s,l)}
  function label(txt,x,y,size,color=cream,weight='bold',align='center'){
    c.font=weight+' '+size+'px "PingFang SC", "Microsoft YaHei", Arial, sans-serif'
    c.textAlign=align;c.textBaseline='middle';c.fillStyle=color;c.fillText(txt,x,y)
  }
  function grad(x,y,X,Y,...stops){
    const g=c.createLinearGradient(x,y,X,Y)
    stops.forEach((stop,i)=>g.addColorStop(i/(stops.length-1),stop));return g
  }
  function radial(x,y,r,...stops){
    const g=c.createRadialGradient(x,y,0,x,y,r)
    stops.forEach((stop,i)=>g.addColorStop(i/(stops.length-1),stop));return g
  }
  return {box,circle,poly,line,label,grad,radial}
}
function backdrop(c,w,h){
  const {radial,box,line}=art(c)
  box(0,0,w,h,0,radial(w*.5,h*.45,w*.62,'#25463f','#102524','#080f13'))
  for(let i=-h;i<w+h;i+=24){
    line([i,0,i+h,h],'rgba(129,179,160,.043)',1)
    line([i,0,i-h,h],'rgba(129,179,160,.043)',1)
  }
  for(let i=0;i<w*h*.087;i++){
    c.fillStyle=i%2?'#ffffff08':'#00000016'
    c.fillRect(Math.random()*w,Math.random()*h,1.4,1.4)
  }
}
function hud(c,s,cam){
  const {box,circle,poly,line,label,grad,radial}=art(c)
  const {w,h}=cam,m=w/2,y=h/2
  const hits=[]
  const n=s.mode===3?s.net:null
  const nickname=i=>(i?'赤焰':'蓝鲸')+(n&&n.seat===i?' · 我':'')
  const hit=(id,x,y,w,h)=>hits.push({id,x,y,w,h})
  c.lineJoin=c.lineCap='round'
  const brass=(x,y,h)=>grad(x,y,x,y+h,'#ffedba','#d49037','#ffdfa1')
  function icon(id,x,y,col=cream,scale=1){
    c.save();c.translate(x,y);c.scale(scale,scale)
    const l=p=>line(p,col,2.5)
    if(id==='pause'){
      for(const x of [-7,2])box(x,-10,5,20,1.5,col)
    }else if(id==='sound'){
      poly([-12,-5,-7,-5,0,-11,0,11,-7,5,-12,5],col)
      if(s.sound)for(const r of [7,12]){
        c.beginPath();c.arc(-1,0,r,-.78,.78);c.strokeStyle=col;c.lineWidth=2.25;c.stroke()
      }else{l([5,-4,13,4]);l([5,4,13,-4])}
    }else if(id==='view'){
      l([-13,-7,0,-14,13,-7,13,7,0,14,-13,7,-13,-7,0,0,13,-7]);l([0,0,0,14])
    }else if(id==='undo'){
      l([-5,-13,-13,-5,-5,3]);l([-13,-5,4,-5])
      c.beginPath();c.arc(4,3,8,-Math.PI*.5,Math.PI*.5);c.lineTo(-5,11);c.stroke()
    }else if(id==='spin'){
      circle(0,0,17,radial(-6,-7,24,'white','#efece5','#949e9f'))
      circle(0,0,13,null,'#62615988',1)
      line([-12,0,12,0],'#73737377',1);line([0,-12,0,12],'#73737377',1)
      circle(s.side*12,-s.follow*12,4.8,'#ed493e','white',1)
    }else if(id==='help'){
      circle(0,0,11,null,col,2)
      label('?',0,1,17,col)
    }else if(id==='mode'){
      for(const a of [-1,1]){c.rotate(Math.PI);l([-11,-5,11,-5,6,-10])}
    }else if(id==='close'){l([-8,-8,8,8]);l([-8,8,8,-8])}
    else if(id==='bolt')poly([3,-14,-10,2,-1,2,-4,14,10,-3,1,-3],col)
    c.restore()
  }
  function button(id,x,y,r,txt){
    circle(x,y+3,r,'#04090a88')
    circle(x,y,r,grad(x,y-r,x,y+r,'#293839','#111e21'),'#85928b88',1.4)
    circle(x,y,r-3,null,'#03080960')
    icon(id,x,y,id==='spin'?cream:'#f8e5be')
    if(txt)label(txt,x,y+r+19,16,'#d6ddd7','500')
    hit(id,x-r-10,y-r-7,r*2+20,r*2+(txt?34:14))
  }
  // Club mark
  c.save();c.translate(39+s.left,51);c.transform(1,0,-.18,1,0,0)
  for(let i=0;i<3;i++)poly([-18+i*5,-12+i*10,14,-12+i*10,14,-7+i*10,-10+i*5,-7+i*10],gold)
  circle(18,0,24,'#0a1718',brass(0,-25,50),3)
  circle(18,0,16,brass(0,-14,28))
  label('8',18,2,27,'#17201c','900')
  label('324台球',53,-7,29,cream,'900','left')
  label('3 2 4   P O O L',55,17,12,gold,'800','left');c.restore()
  button('sound',w-120-s.right,51,25);button('pause',w-53-s.right,51,25)
  function avatar(x,y,robot,active,second){
    c.save();c.translate(x,y)
    if(active)circle(0,0,47,radial(0,0,47,'#e9a22c77','#ffba4833','#feb52e00'))
    circle(0,0,34,'#101c1d',active?brass(0,-34,68):'#687775',active?3:1.5)
    circle(0,0,30,grad(0,-30,0,30,...(robot?['#263451','#6094b5']:second?['#503b52','#d18573']:['#255979','#76c1ce'])))
    c.clip()
    if(robot){
      line([0,-11,0,-22],'#d6ecff',2)
      circle(0,-22,3,'#78faff')
      box(-16,16,32,23,10,'#b3c7e0')
      box(-26,-6,52,16,6,'#7c98bc')
      box(-22,-16,44,34,13,grad(0,-16,0,18,'#fff','#95aac8'))
      box(-18,-10,36,22,10,'#101932')
      for(const i of [-1,1])box(i*8-2.5,-4,5,9,2.5,'#75faff')
      line([-3,6,0,7,3,6],'#75faff',1.4)
    }else{
      if(second)c.scale(-1,1)
      poly([-28,31,-21,21,-9,15,-8,9,10,10,12,16,21,19,30,31],second?'#8a2836':'#152341')
      poly([-10,10,10,9,9,20,2,25,-9,18],'#d78354')
      circle(-15,2,5,'#eea572')
      poly([-16,-14,-1,-24,17,-13,18,2,15,11,6,18,-3,16,-13,7], '#ffbe83')
      poly([-16,-9,1,-17,12,-13,2,-5,-7,-2,-9,7,-2,15,-11,10,-15,3], '#e48e61')
      const hair=second?'#50282d':'#142136'
      poly([-16,3,-22,-5,-21,-12,-27,-9,-20,-22,-9,-28,-12,-33,5,-27,20,-28,15,-23,25,-17,18,-4,14,-12,3,-8,7,-14,-8,-7,-11,3],hair)
      poly([-19,-13,-13,-22,2,-25,-5,-20,12,-23,-2,-16,0,-20],second?'#965655':'#365175')
      line([-5,-3,2,-1],hair,2.5);line([10,-2,15,-4],hair,2.5)
      for(const x of [0,12]){circle(x,3,2.25,hair);circle(x+.5,2.3,.65,'white')}
      line([4,10,8,10,10,8],'#8a4237',1.45)
      poly([-27,30,-21,17,-9,13,0,26,-15,20,-8,31],second?'#fc8868':'#3d8dce')
      poly([9,29,14,14,23,19,27,31,18,22],second?'#e55649':'#2d6ab4')
    }
    c.restore()
  }
  for(const i of [0,1]){
    const a=i?1:-1,x=m+a*241,Y=51,active=i===s.turn,ai=s.mode===0&&i
    const g=s.groups[i],name=n?nickname(i):i?(ai?'电脑':s.mode===2?'练习':'玩家二'):s.mode===1?'玩家一':'玩家'
    avatar(x,Y,ai||i&&s.mode===2,active,i)
    const left=i?m+52:m-194
    const heading=i?left+142:left,align=i?'right':'left'
    label(name,heading,Y-13,20,active?gold:cream,'bold',align)
    const cap=i?left:left+142
    const small=s.mode===2?(i?'已进 '+s.a.filter(b=>b.n&&b.out).length+' / 15':s.shots+' 杆'):g?(g===1?'全色球':'花色球'):ai?['初级','中级','高级'][s.skill]:'未分组'
    label(small,cap,Y-13,14,dim,'500',i?'left':'right')
    box(left-4,Y+4,150,24,12,'#00000066','#ffffff14')
    for(let j=0;j<7;j++){
      const X=left+8+21*j,n=j+(g===2?9:1)
      circle(X,Y+16,7.7,'#243333','#53605e',1)
      if(g&&!s.a[n].out){
        circle(X,Y+16,8,'#'+colors[j+1])
        if(g===2){
          c.save();circle(X,Y+16,8);c.clip()
          box(X-8,Y+8,16,4,0,'white');box(X-8,Y+20,16,4,0,'white');c.restore()
        }
        circle(X-2,Y+13,1.8,'#ffffffaa')
      }
    }
  }
  c.save();c.translate(m,51);c.transform(1,0,-.21,1,0,0)
  label(s.mode===2?'∞':'VS',0,1,34,brass(0,-17,34),'900');c.restore()
  const sideX=Math.max(60,(w-1126*cam.k/(1-313*cam.sin/cam.d))*.245)
  button('view',sideX,y-121,28,'视角')
  button('spin',sideX,y-12,28,'击球点')
  if(n){
    const online=n.connected&&!n.away
    circle(sideX,y+97,29,'#081b1b',online?gold:'#ff8b69',1.6)
    label(s.shot?'•••':n.connected?n.secs:'–',sideX,y+98,22,n.secs>10?cream:'#ff946e')
    label(!n.connected?'重连中':n.away?'对方离线':s.shot?'击球中':'剩余秒数',sideX,y+145,16,cream)
    if(!online&&!s.panel){
      box(m-160,y-27,320,54,27,'#081616ef','#dcaf61')
      label(n.connected?'对手掉线 · 等待 '+n.secs+' 秒':'网络中断 · 正在重连',m,y,20,gold)
    }
  }else button('undo',sideX,y+97,28,'撤销')
  const px=w-sideX,py=y-216,track=360
  box(px-35,py-30,70,track+60,35,grad(px-35,0,px+35,0,'#162322','#080e10','#192524'),'#aa946488',1.6)
  box(px-29,py-24,58,track+48,29,'#050b0dd9','#4a4f43')
  c.save()
  box(px-28,py-23,56,track+46,28);c.clip()
  box(px-23,py,6,track,3,grad(0,py,0,py+track,'#7ee8bc','#e7df6c','#ffa63b','#fc5530'))
  for(let j=0;j<=40;j++){
    const Y=py+track*j/40
    line([px+23,Y,px+(j%5===0?12:17),Y],j%5?'#737a74':'#fff1d2',j%5?1:2)
  }
  const tip=py+s.power*track
  function stick(t,b,w,W,f){poly([px-w,tip+t,px+w,tip+t,px+W,tip+b,px-W,tip+b],f)}
  stick(-4,3,5,5,'#58bbdf')
  stick(3,21,5,5.3,'#fff9df')
  stick(21,236,5.3,9,grad(px-8,0,px+8,0,'#7a4226','#e6ac66','#ffe9b8','#a66326'))
  stick(236,430,9,11,grad(px-10,0,px+10,0,'#0b0908','#764630','#231618','#080d11'))
  stick(261,341,5,0,'#e79f49')
  for(const z of [239,248,350,355])stick(z,z+3,9,9,'#f2cd80')
  c.restore()
  if(s.power){
    box(px-33,py-21,66,track*s.power+21,23,'#ffb5383a')
    box(px-39,tip-3,78,6,3,gold)
    label(Math.round(s.power*100)+'%',px,py+track+67,23,gold)
  }else{
    for(const j of [0,8])line([px-8,py+track+43+j,px,py+track+49+j,px+8,py+track+43+j],gold,2.5)
    label(n&&s.turn!==n.seat?'对手回合':'下拉击球',px,py+track+78,16,gold)
  }
  hit('power',px-52,py-33,104,track+119)
  const by=h-46
  c.save();c.translate(s.left,0)
  if(n){
    circle(43,by,5,n.connected&&!n.away?'#66e9b7':'#ff7957')
    label('房间 '+n.code,60,by,19,cream,'bold','left')
  }else{
    icon('mode',48,by,gold,.91);label(modes[s.mode],73,by,19,cream,'bold','left')
    const fx=250
    box(fx-61,by-21,122,42,21,'#ffcf7219','#e1b66c99')
    label('好友对战',fx,by,18,gold)
    hit('friends',fx-60+s.left,by-29,120,58)
  }
  line([163,by-3,168,by+2,173,by-3],gold,2)
  hit('mode',16+s.left,by-30,184,60);c.restore()
  const ruler=Math.min(470,w*.35)
  box(m-ruler/2,by-21,ruler,42,21,'#091414a8','#ffffff26')
  for(let i=-30;i<=30;i++){
    const x=m+8*i+((s.angle*1600)%40)
    if(Math.abs(x-m)>ruler/2-46)continue
    const L=i%5?5:10
    line([x,by-L,x,by+L],i%5?'#738480':'#c5c7b6',1.4)
  }
  for(const j of [-1,1]){
    const x=m+j*(ruler/2-24)
    line([x-j*3,by-6,x+j*3,by,x-j*3,by+6],gold,2.5)
  }
  poly([m-7,by-25,m+7,by-25,m,by-15],gold)
  line([m,by-15,m,by+15],gold,2.6)
  hit('fine',m-ruler/2,by-33,ruler,66)
  label('微调',m-ruler/2-17,by,16,dim,'500','right')
  icon('help',w-48,by,dim)
  label(s.status,w-76,by,18,gold,'bold','right')
  hit('help',w-225,by-30,210,60)
  if(s.placing&&!s.panel&&(!n||n.seat===s.turn&&n.connected&&!n.away)){
    const [x,y]=cam.project(s.a[0].x,s.a[0].y)
    circle(x,y,23,null,gold,2)
    box(m-99,h-160,198,50,25,gold)
    label('确认白球位置',m,h-135,20,'#38240b')
    hit('placed',m-99,h-160,198,50)
  }
  if(s.notice&&!s.panel){
    const width=s.notice.length*20+54
    box(m-width/2,110,width,46,23,'#071316ec','#ffde8c73')
    label(s.notice,m,133,19,gold)
  }
  if(!s.panel)return hits
  hits.length=0
  const panel=s.panel
  box(0,0,w,h,0,'#030b0dba')
  const title={onlineConfirm:'进入好友对战？',friends:'好友对战',connecting:'连接房间',digits:'输入房间码',room:'好友房',netMenu:'对战选项',leave:'退出对战？',score:s.result,pause:'游戏暂停',help:'玩法与规则',mode:'选择模式',spin:'击球点',confirm:'重新开局？',end:s.result}[panel]
  const width=570,height=panel==='confirm'?300:490
  const top=y-height/2,left=m-width/2
  box(left,top,width,height,28,grad(m,top,m,top+height,'#223836','#0e1b1d'),'#b19457',2)
  box(left+6,top+6,width-12,height-12,23,null,edge)
  label(title,m,top+48,28,gold)
  if(!['room','score','connecting','end'].includes(panel)){
    icon('close',left+width-42,top+43)
    hit('close',left+width-76,top+9,68,68)
  }
  function action(id,txt,x,y,w,primary=false){
    box(x-w/2,y-27,w,54,14,primary?brass(x,y-27,54):'#ffffff0d',primary?gold:'#ffffff35',1.4)
    label(txt,x,y,20,primary?'#38220d':cream)
    hit(id,x-w/2,y-27,w,54)
  }
  if(panel==='onlineConfirm'){
    label('加入房间后将结束当前本地球局',m,y-45,21,cream)
    action('confirmed','进入好友对战',m,y+53,370,true)
    action('close','返回本局',m,y+133,370)
  }else if(panel==='friends'){
    label('创建房间，把邀请链接或房间码发给朋友',m,y-121,19,dim,'500')
    action('create','创建房间',m,y-33,392,true)
    action('digits','输入房间码加入',m,y+45,392)
    label(s.netText||'两人准备后开始 · 每杆 60 秒',m,y+136,18,s.netText?'#ffad89':dim)
  }else if(panel==='digits'){
    label((s.code+'······').slice(0,6).split('').join('  '),m,y-127,32,gold)
    for(let i=0;i<=9;i++)action('digit'+i,String(i),m+((i%5)-2)*93,y-57+Math.floor(i/5)*66,80)
    action('erase','退格',m-172,y+84,113)
    action('join','加入房间',m+68,y+84,324,true)
    label(s.netText||'六位数字房间码',m,y+165,18,dim)
  }else if(panel==='connecting'){
    label(s.netText,m,y-25,22,cream)
    action('cancelConnect','取消',m,y+118,286)
  }else if(panel==='room'||panel==='score'){
    const score=panel==='score'
    label(score?s.reason:'房间码  '+n.code,m,y-138,score?21:29,gold)
    for(const i of [0,1]){
      const x=m+(i?120:-120),p=n.players[i]
      if(p)avatar(x,y-67,false,p.ready,i)
      else circle(x,y-67,31,'#ffffff08','#ffffff44',2)
      label(p?nickname(i):'等待好友',x,y-9,20,p?cream:dim)
      label(score?n.stats[i].shots+' 杆  ·  进 '+n.stats[i].pots+' 球':!p?'尚未加入':!p.online?'掉线 '+n.secs+' 秒':p.ready?'已准备':'未准备',x,y+22,17,p&&p.ready?'#76e3b8':dim)
    }
    if(!score){
      action('copy','复制房间码',m-115,y+80,214)
      action('invite','复制邀请链接',m+115,y+80,214)
    }
    const ready=n.players[n.seat]?.ready
    const gone=score&&!n.players[1-n.seat]
    if(!gone)action('ready',ready?'等待对方':score?'再来一局':'准备',m+84,y+155,276,!ready)
    action('exitRoom','退出房间',gone?m:m-156,y+155,gone?300:132)
    label(!n.connected?'正在重连…':gone?'对手已退出':score?(n.players[1-n.seat]?.ready?'对方想再来一局':'双方确认后交换开球'):(s.netText||'双方准备后开局 · 房主先开球'),m,y+209,16,dim)
  }else if(panel==='netMenu'){
    label('房间 '+n.code+'  ·  倒计时继续',m,y-130,20,gold)
    action('close','返回比赛',m,y-52,388,true)
    action('guide','瞄准辅助   '+(s.guide?'开':'关'),m,y+23,388)
    action('help','玩法与规则',m,y+98,388)
    action('leave','退出对战',m,y+173,388)
  }else if(panel==='leave'){
    label('退出将判负，对手会收到提示',m,y-35,21,cream)
    action('close','继续比赛',m,y+60,360,true)
    action('exitRoom','确认退出',m,y+134,360)
  }else if(panel==='spin'){
    label('上推跟球 · 下拉回旋 · 左右加塞',m,top+92,17,dim)
    circle(m,y+12,125,radial(m-47,y-50,189,'#fff','#efeee8','#818f91'))
    circle(m,y+12,98,null,'#758078',1.5)
    line([m-98,y+12,m+98,y+12],'#818b89',1)
    line([m,y-86,m,y+110],'#818b89',1)
    circle(m+s.side*98,y+12-s.follow*98,12,'#fa5448','white',3)
    hit('spot',m-125,y-113,250,250)
    action('resetSpin','回到中心',m-110,y+188,194)
    action('close','确定',m+110,y+188,194,true)
  }else if(panel==='pause'){
    action('close','继续游戏',m,y-113,406,true)
    action('restart','重新开局',m,y-41,406)
    action('mode','切换模式',m,y+31,406)
    action('guide','瞄准辅助   '+(s.guide?'开':'关'),m,y+103,406)
    action('help','玩法与规则',m,y+175,406)
  }else if(panel==='mode'){
    modes.slice(0,3).forEach((t,i)=>action('mode'+i,t+(i===s.mode?'  ·  当前':''),m,y-116+i*73,406,i===s.mode))
    action('friends','好友对战',m,y+96,406,true)
    label('电脑难度',m-163,y+176,17,dim)
    ;['初级','中级','高级'].forEach((t,i)=>action('skill'+i,t,m+49+(i-1)*106,y+176,96,i===s.skill))
  }else if(panel==='help'){
    ;['点按或拖动桌面瞄准，滑动底部刻度微调。','下拉右侧球杆，松手出杆。拉回起点可取消。','首个合法进球决定分组，打进己方球可连杆。','清完己方球后打进黑八获胜，提前进黑八判负。','白球落袋、先碰错球或空杆，均判犯规。','碰球后须有球进袋或碰库，否则对方获自由球。','自由练习不限顺序，随时可撤销上一杆。'].forEach((t,i)=>label(t,left+42,top+105+i*42,19,cream,'500','left'))
    action('close','知道了',m,y+177,304,true)
  }else if(panel==='confirm'){
    label('当前这局的进度会丢失',m,y-17,19,dim)
    action('mode','取消',m-114,y+66,202)
    action('start','开始新局',m+114,y+66,202,true)
  }else if(panel==='end'){
    circle(m,y-86,55,'#06090b',gold,3)
    circle(m,y-86,32,cream);label('8',m,y-82,48,'#0e1516','900')
    label(s.reason,m,y+4,22,cream)
    label(modes[s.mode]+'   ·   共 '+s.shots+' 杆',m,y+51,17,dim)
    action('start','再来一局',m,y+120,348,true)
    action('mode','切换模式',m,y+187,348)
  }
  return hits
}
module.exports={camera,backdrop,hud}
