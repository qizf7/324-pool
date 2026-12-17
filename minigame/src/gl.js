const {R,rails,pockets,trace,group}=require('./pool')
const VERT=`
attribute vec3 pos, color;
attribute vec2 uv;
attribute float kind;
uniform vec4 rot[16];
uniform vec4 cam;
uniform vec3 screen;
varying vec3 C,P;
varying vec2 U;
varying float K;
varying vec4 Q;
void main(){
  Q=rot[int(clamp(kind-19.95,0.,15.))];C=color;U=uv;K=kind;P=pos;
  float z=1.-(pos.y*cam.y+pos.z*cam.x)/cam.z;
  vec2 p=vec2(pos.x,pos.y*cam.x-pos.z*cam.y)*cam.w;
  p+=screen.xy*z;
  gl_Position=vec4(2.*p.x/screen.x/2.-z,z-2.*p.y/screen.z,0.,z);
  if (kind<0.) gl_Position=vec4(pos.xy,0.,1.);
}`
const FRAG=`
precision highp float;
varying vec3 C,P;
varying vec2 U;
varying float K;
varying vec4 Q;
uniform sampler2D tex,grain,digits;
uniform vec4 cam;
float noise(vec2 p){return texture2D(grain,p/256.).r-.5;}
void main(){
 if(K<0.){gl_FragColor=texture2D(tex,U);return;}
 vec3 c=C; float a=1.;
 if(K>1.5&&K<2.5){a=.18;} else if(K>19.) {
   float r=dot(U,U);
   if(r>1.)discard;
   int n=int(K-19.95);
   vec3 N=vec3(U,sqrt(1.-r));
   vec4 q=Q;
   vec3 B=N+2.*cross(q.xyz,cross(q.xyz,N)-q.w*N);
   vec2 v=B.xy;
   float b=sin(float(n)*21.)*.31;
   v=mat2(cos(b),sin(b),-sin(b),cos(b))*v;
   if(n>8&&abs(v.y)>.63)c=vec3(.99,.965,.87);
   if(n>0&&dot(v,v)<.226){
      vec2 f=v*1.04+.5;
      if(B.z<0.)f.x=1.-f.x;
      float ink=texture2D(digits,(vec2(mod(float(n),4.),floor(float(n)/4.))+f)*.25).r;
      c=mix(vec3(.046,.035,.04),vec3(1.,.98,.92),ink);
   }
   vec3 L=normalize(vec3(-.36,-.52,.80));
   float d=dot(N,L);
   c=c*(.52+.5*max(0.,d)+.12*N.z);
   c+=vec3(.036,.17,.13)*max(0.,N.y)*(.5+.5*N.z);
   c*=.74+.26*smoothstep(.0,.56,N.z);
   c+=vec3(.35,.49,.53)*pow(1.-N.z,3.);
   vec2 h=(U+vec2(.29,.40))*vec2(.71,1.38);
   c+=vec3(.48)*exp(-dot(h,h)*18.)+vec3(.6)*(1.-smoothstep(.09,.17,length(h)));
   c+=vec3(.47)*exp(-90.*dot(U-vec2(.51,-.36),U-vec2(.51,-.36)));
   a=smoothstep(0.,.13,1.-r);
 } else if(K>8.) {
   float l=length(U);a=.55*max(0.,1.-l*l)*(1.-smoothstep(.58,1.,l));
 } else if(K>7.) {
   float r=length(U);
   c*=.25+.75*smoothstep(.55,1.,r);
   c+=vec3(.095,.077,.058)*smoothstep(.9,.98,r);
 } else if(K>6.){
   a=1.-smoothstep(548.,591.,max(abs(P.x),abs(P.y)+250.));
   c*=.48+.55*sqrt(max(0.,1.-U.y*U.y))-.17*U.y;
   c+=vec3(.36)*exp(-65.*pow(abs(U.y+.48),2.));
 } else if(K>5.){
   vec2 p=U;
   float k=.36+.64*pow(abs(sin(p.x*6.+p.y*4.+.6)),2.);
   c=c*k+vec3(.38,.34,.25)*pow(k,9.)+noise(P.xy)*.06;
 } else if(K>4.){
   c*=1.+noise(P.xy)*.15;
 } else if(K>3.){
   vec2 p=U;
   float g=noise(vec2(p.x*.07,p.y*.75))+noise(p*vec2(.012,.19));
   float h=noise(vec2(p.x*.16,p.y*2.3+g*3.));
   c*=.92+.28*g+.21*h+.075*noise(P.xy);
   c+=vec3(.17,.135,.085)*pow(.5+.5*cos(P.x*.013+P.y*.018),8.);
 } else if(K>2.){
   vec2 st=abs(P.xy);
   float edge=min(500.-st.x,250.-st.y);
   float light=1.16-.37*pow(length(P.xy*vec2(.00168,.00335)),1.65);
   light*=.41+.59*smoothstep(-4.,18.,edge);
   c*=light;
   c+=(noise(P.xy*1.55)*.057+noise(P.xy*.5)*.024+noise(P.xy*.046)*.012);
 }
 gl_FragColor=vec4(c,a);
}`
const colors=['fff9e9','ffbd02','154ad9','ec241a','7f31b9','ff7006','039459','9f1733','13151d']
const rgb=s=>[0,2,4].map(i=>parseInt(s.slice(i,i+2),16)/255)
const tint=(c,v)=>c.map(x=>x*v)
const tau=Math.PI*2
function ellipse(x,y,r,h=r,n=64){
  return Array.from({length:n},(_,i)=>[x+r*Math.cos(i*tau/n),y+h*Math.sin(i*tau/n)])
}
function rect(w,h,r){
  const p=[]
  for(let i=0;i<4;i++)for(let j=0;j<=12;j++){
    const t=(i+j/12)*Math.PI*.5
    p.push([(i===0||i===3?w-r:r-w)+r*Math.cos(t),(i<2?h-r:r-h)+r*Math.sin(t)])
  }
  return p
}
class Mesh{
  constructor(){this.data=[]}
  vert(p,z,c,k,u=p){this.data.push(p[0],p[1],z,...c,k,...u)}
  face(points,z,c,k=1,uv=points){
    for(let j=2;j<points.length;j++)for(const i of [0,j-1,j])this.vert(points[i],z,c,k,uv[i])
  }
  ring(a,b,z,h,c,k=1,light=false){
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length
      const x=a[j][0]-a[i][0],y=a[j][1]-a[i][1]
      const d=light?tint(c,.75+.37*(x-y*.5)/(Math.hypot(x,y)||1)):c
      this.vert(a[i],z,d,k);this.vert(a[j],z,d,k);this.vert(b[j],h,d,k)
      this.vert(a[i],z,d,k);this.vert(b[j],h,d,k);this.vert(b[i],h,d,k)
    }
  }
  quad(x,y,z,w,h,c,k,up=0,forward=0){
    this.face([[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>[x+w*u,y+h*v+forward]),z+up,c,k,[[-1,-1],[1,-1],[1,1],[-1,1]])
  }
  line(x,y,X,Y,z,w,c,k=1,end=w){
    const d=Math.hypot(X-x,Y-y)||1,nx=(y-Y)/d,ny=(X-x)/d
    this.face([[x-nx*w,y-ny*w],[X-nx*end,Y-ny*end],[X+nx*end,Y+ny*end],[x+nx*w,y+ny*w]],z,c,k,[[0,-1],[1,-1],[1,1],[0,1]])
  }
}
function table(){
  const m=new Mesh(), gold=rgb('eec07b')
  for(let i=24;i>0;i-=4)m.face(rect(558+i*1.7,308+i*1.3,50+i),-53,rgb('000000'),2)
  function rim(s,t,z,h,c,k=1,lit=false){
    m.ring(rect(500+s,250+s,s-5),rect(500+t,250+t,t-5),z,h,rgb(c),k,lit)
  }
  rim(54,58,-51,-44,'060707')
  rim(58,60,-44,-39,'846349',1,true)
  rim(60,60,-39,-31,'1b100b',4,true)
  rim(60,60,-31,-28,'b68548',1,true)
  rim(60,60,-28,8,'472219',4,true)
  rim(60,63,8,11,'160f0d')
  rim(63,63,11,18,'0d0c0d')
  rim(63,61,18,22,'655349',1,true)
  rim(61,59,22,25,'bf8857',1,true)
  rim(59,56,25,27,'643625',4,true)
  rim(56,24,27,27,'502419',4)
  for(const s of [-1,1]){
    const p=[[524*s,-253],[556*s,-253],[556*s,253],[524*s,253]]
    m.face(p,27,rgb('502419'),4,p.map(([x,y])=>[y,x]))
  }
  rim(54,53,27,27,'d3a362')
  rim(28,27,27,27,'b98244')
  rim(24,21,27,24,'271510')
  m.face(rect(522,272,18),0,rgb('088363'),3)
  // Metallic protectors and inset leather pocket liners.
  for(const [x,y] of pockets){
    const s=Math.sign(x),t=Math.sign(y)
    if(x){
      const path=[[481,313],[505,313]]
      for(let j=1;j<=16;j++)path.push([505+58*Math.sin(j*Math.PI/32),255+58*Math.cos(j*Math.PI/32)])
      path.push([563,231],[524,231],[481,274])
      const p=path.map(([a,b])=>[s*a,t*b])
      m.face(p,27.4,rgb('d5a65a'),6,p.map(([a,b])=>[(a-x)/66,(b-y)/64]))
      m.face(p.map(([a,b])=>[x+(a-x)*.92,y+(b-y)*.92]),27.6,rgb('24201c'),5)
    }else{
      m.face([[-36,t*313],[36,t*313],[36,t*272],[-36,t*272]],27.5,gold,6,[[0,0],[1,0],[1,.1],[0,.1]])
      m.face([[-33,t*311],[33,t*311],[33,t*270],[-33,t*270]],28,rgb('241c18'),5)
    }
    const studs=x?[[493*s,304*t],[554*s,243*t]]:[[-24,304*t],[24,304*t]]
    for(const [u,v] of studs){
      m.face(ellipse(u,v,3.3,3.3,16),28,rgb('060504'))
      m.face(ellipse(u,v,2.3,2.3,16),28,rgb('cc9b59'))
      m.face(ellipse(u-.5,v-.7,1,1,10),28,rgb('ffebaf'))
    }
    const r=x?36:33
    m.face(ellipse(x,y,r+4),22,rgb('171211'),5)
    m.ring(ellipse(x,y,r+3),ellipse(x,y,r+1),23,24,rgb('83664a'),1,true)
    const p=ellipse(x,y,r)
    m.face(p,24,rgb('2a201b'),8,p.map(([a,b])=>[(a-x)/r,(b-y)/r]))
    m.face(ellipse(x,y+2,r-4,r-5),24,rgb('050506'))
  }
  for(const [a,b,c,d] of rails){
    const x=Math.abs(a[0])===500?Math.sign(a[0]):0,y=x?0:Math.sign(a[1])
    const shift=(p,k)=>[p[0]+k*x,p[1]+k*y]
    const u=shift(a,2),v=shift(b,2)

    m.ring([a,b,c,d],[u,v,c,d],1,20,rgb('07533e'),5)
    m.face([u,v,c,d],21,rgb(y<0?'109369':y>0?'087557':'0a815e'),5)
    m.line(...u,...v,21,1.3,rgb('41ba87'))
    m.line(...c,...d,23,1.4,rgb('031e16'))
    for(const [p,q] of [[u,d],[v,c]])m.line(...p,...q,21,.8,rgb('25976c'))
  }
  for(const s of [-1,1]){
    for(let i=-3;i<=3;i++){
      if(!i)continue
      for(const [x,y,u,v] of [[125*i,291*s,4,6],...(Math.abs(i)<2?[[541*s,125*i,6,4]]:[])]){
        m.face([[x-u,y],[x,y-v],[x+u,y],[x,y+v]],28,rgb('ffdf9d'))
      }
    }
    m.face([[535*s,0],[541*s,-4],[547*s,0],[541*s,4]],28,rgb('ffdf9d'))
  }
  return m
}
function aim(m,state){
  const {a,angle,power,target,guide}=state,b=a[0]
  const {x,y,hit,t,u,v}=trace(a,angle),white=rgb('effff3'),amber=rgb('ffcd63')
  if(guide){
    for(let l=R+7;l<t-R;l+=12){
      const d=Math.min(t-R,l+6)
      m.line(b.x+u*l,b.y+v*l,b.x+u*d,b.y+v*d,R,.99,white)
    }
    const wrong=hit&&(target===8?hit.n!==8:target?group(hit.n)!==target:hit.n===8)
    m.ring(ellipse(x,y,R),ellipse(x,y,R-1.5),R,R,wrong?rgb('ff6760'):white)
    if(hit){
      const dx=(hit.x-x)/(R*2),dy=(hit.y-y)/(R*2)
      m.line(hit.x,hit.y,hit.x+dx*68,hit.y+dy*68,R,1.35,amber)
      const f=dx*u+dy*v
      m.line(x,y,x+(u-dx*f)*69,y+(v-dy*f)*69,R,1,white)
    }
  }
  const dist=R+9+power*79
  function seg(l,d,w,h,c,k=7,off=0){
    m.line(b.x-u*(dist+l),b.y-v*(dist+l)+off,b.x-u*(dist+d),b.y-v*(dist+d)+off,R,w,rgb(c),k,h)
  }
  seg(0,620,3.2,11,'063d2e',7,5)
  seg(0,4,3.2,3.4,'4dace8')
  seg(4,17,3.4,3.7,'fff9de')
  seg(17,186,3.7,6,'eebb78')
  seg(186,410,6,8,'1c1a1b')
  for(const [l,d] of [[188,191],[197,199],[285,290],[300,302],[390,394]])seg(l,d,6.6,6.7,'ffce75')
  seg(208,281,5,0,'a75127')
  seg(410,620,8,10,'8f4426')
}
function renderer(canvas,make){
  const gl=canvas.getContext('webgl',{alpha:false,antialias:true,preserveDrawingBuffer:false})
  if(!gl)throw Error('需要开启 WebGL')
  const program=gl.createProgram()
  function compile(type,src){
    const shader=gl.createShader(type)
    gl.shaderSource(shader,src);gl.compileShader(shader)
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program,shader)
  }
  compile(gl.VERTEX_SHADER,VERT);compile(gl.FRAGMENT_SHADER,FRAG);gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)
  const loc=n=>gl.getUniformLocation(program,n)
  const attr=['pos','color','kind','uv'].map(n=>gl.getAttribLocation(program,n))
  function upload(m,b=gl.createBuffer()){
    gl.bindBuffer(gl.ARRAY_BUFFER,b)
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(m.data),gl.STATIC_DRAW)
    return {b,n:m.data.length/9}
  }
  function draw({b,n}){
    gl.bindBuffer(gl.ARRAY_BUFFER,b)
    attr.forEach((a,i)=>{
      gl.enableVertexAttribArray(a)
      gl.vertexAttribPointer(a,[3,3,1,2][i],gl.FLOAT,false,36,[0,12,24,28][i])
    })
    gl.drawArrays(gl.TRIANGLES,0,n)
  }
  function texture(unit,name){
    const t=gl.createTexture()
    gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t)
    gl.uniform1i(loc(name),unit)
    for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR)
    if(unit===0)for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE)
    return t
  }
  function paint(source){gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source)}
  texture(1,'grain')
  const data=new Uint8Array(256*256)
  for(let i=0;i<data.length;i++)data[i]=Math.random()*255
  gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE,256,256,0,gl.LUMINANCE,gl.UNSIGNED_BYTE,data)
  texture(2,'digits')
  const atlas=make(512,512),pen=atlas.getContext('2d')
  pen.fillStyle='#fff';pen.fillRect(0,0,512,512);pen.fillStyle='#080808';pen.textAlign='center';pen.textBaseline='middle'
  for(let i=1;i<=15;i++){
    pen.font='bold '+(i>9?76:92)+'px Arial'
    pen.fillText(String(i),i%4*128+64,Math.floor(i/4)*128+70)
  }
  paint(atlas)
  const bg=texture(0,'tex'),hud=texture(0,'tex'),bed=upload(table()),dynamic=gl.createBuffer()
  const quad=new Mesh()
  quad.face([[-1,1],[1,1],[1,-1],[-1,-1]],0,[1,1,1],-1,[[0,0],[1,0],[1,1],[0,1]])
  const overlay=upload(quad),qs=new Float32Array(64)
  const uc=loc('cam'),us=loc('screen'),uq=loc('rot[0]')
  function layer(t,src){
    gl.bindTexture(gl.TEXTURE_2D,t)
    if(src)paint(src)
    draw(overlay)
  }
  return (s,cam,back,ui)=>{
    const {w,h,cy,cos,sin,d,k}=cam
    gl.viewport(0,0,canvas.width,canvas.height)
    gl.uniform4f(uc,cos,sin,d,k);gl.uniform3f(us,w*.5,cy,h)
    layer(bg,back);draw(bed)
    const m=new Mesh()
    if(!s.shot&&!s.end&&!s.placing)aim(m,s)
    const balls=s.a.filter(b=>!b.out||s.shot&&s.shot.pots.includes(b.n)&&s.shot.age-b.drop<.21)
    for(const b of balls)if(!b.out){
      m.quad(b.x+2,b.y+2,.2,22,22,[.005,.045,.029],9)
      m.quad(b.x,b.y,.3,16,16,[.001,.02,.01],9)
    }
    balls.sort((a,b)=>a.y-b.y)
    for(const b of balls){
      const r=b.out?R*(1-(s.shot.age-b.drop)/.21):R
      const c=rgb(colors[b.n>8?b.n-8:b.n])
      // Billboard represents the front hemisphere in camera space.
      const y=b.y,z=r
      const q=b.q
      qs.set(q,b.n*4)
      const uv=[[-1,-1],[1,-1],[1,1],[-1,1]]
      for(const i of [0,1,2,0,2,3]){
        const [u,v]=uv[i]
        m.vert([b.x+u*r,y+v*cos*r],z-v*sin*r,c,20+b.n,[u,v])
      }
    }
    gl.uniform4fv(uq,qs)
    draw(upload(m,dynamic));layer(hud,ui)
  }
}
module.exports={renderer,colors}
