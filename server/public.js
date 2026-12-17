// Keep a single tunnel bound to this process's dedicated loopback listener.
const fs=require('node:fs')
const path=require('node:path')
process.chdir(path.join(__dirname,'..'))
fs.mkdirSync('.runtime',{recursive:true})
const bin=fs.existsSync('.tools/cloudflared')?path.resolve('.tools/cloudflared'):Bun.which('cloudflared')
process.env.POOL_PORT='0'
const app=require('./main')
const log='.runtime/tunnel.log'
let url,child,stopping=false
function stop(){
  stopping=true
  if(child)child.kill('SIGTERM')
}
process.on('SIGINT',stop);process.on('SIGTERM',stop)
function publish(next){
  if(next===url)return
  url=next
  fs.writeFileSync('minigame/endpoint.js',"module.exports='"+url+"'\n")
  fs.writeFileSync('.runtime/port',String(app.port))
  fs.writeFileSync('.runtime/url',url)
  console.log('试玩网址 '+url+'\n保持服务运行，按 Ctrl+C 停止。')
}
async function run(useSSH){
  const port=app.port
  const cmd=useSSH?['/usr/bin/ssh','-F','/dev/null','-T','-o','BatchMode=yes','-o','IdentityAgent=none',
    '-o','IdentityFile=none','-o','ServerAliveInterval=20','-o','ConnectTimeout=15',
    '-o','ExitOnForwardFailure=yes','-o','StrictHostKeyChecking=accept-new',
    '-o','UserKnownHostsFile='+path.resolve('.runtime/tunnel_hosts'),
    '-R','80:127.0.0.1:'+port,'nokey@localhost.run']:
    [bin,'tunnel','--no-autoupdate','--protocol','http2','--url','http://127.0.0.1:'+port]
  child=Bun.spawn(cmd,{stdin:'pipe',stdout:'pipe',stderr:'pipe'})
  const timeout=setTimeout(()=>{console.error('隧道连接超时');child.kill('SIGTERM')},60000)
  let limited=false
  async function read(stream){
    let buffer=''
    const decoder=new TextDecoder()
    for await(const chunk of stream){
      const txt=decoder.decode(chunk,{stream:true})
      if(!useSSH)fs.appendFileSync(log,txt)
      buffer=buffer.slice(-4096)+txt
      if(buffer.includes('status 429'))limited=true
      if(!useSSH&&buffer.includes('Registered tunnel connection'))clearTimeout(timeout)
      const address=useSSH?/https:\/\/[a-z0-9-]+\.(?:app\.)?(?:lhr\.life|lhr\.rocks)\b/g:/https:\/\/[a-z0-9-]+\.trycloudflare\.com\b/g
      const clean=buffer.replace(/\x1b\[[0-9;]*m/g,'')
      const host=useSSH&&clean.match(/([a-z0-9-]+\.(?:app\.)?lhr\.(?:life|rocks))\s+tunneled/i)
      const match=host?['https://'+host[1]]:clean.match(address)
      if(match&&(!useSSH||!url)){
        publish(match.at(-1))
        if(useSSH)clearTimeout(timeout)
      }
      if(useSSH&&!url&&txt.includes('tunneled'))console.error(JSON.stringify(txt.split('\n').find(l=>l.includes('tunneled'))))
    }
  }
  await Promise.all([read(child.stdout),read(child.stderr),child.exited])
  clearTimeout(timeout)
  return limited
}
async function main(){
  fs.writeFileSync(log,'')
  const limited=await run(false)
  if(limited&&!stopping&&!url){
    console.error('Cloudflare 暂时限流 (429)')
    if(process.argv.includes('--fallback'))await run(true)
  }
  if(!url)console.error('未取得公网入口，详见 .runtime/tunnel.log')
  if(url&&fs.existsSync('.runtime/url')&&fs.readFileSync('.runtime/url','utf8')===url){
    fs.unlinkSync('.runtime/url')
    if(fs.readFileSync('minigame/endpoint.js','utf8').trim()==="module.exports='"+url+"'"){
      fs.writeFileSync('minigame/endpoint.js',"module.exports='http://127.0.0.1:4186'\n")
    }
  }
  app.stop(true)
  process.exit(stopping?0:1)
}
main().catch(e=>{stop();console.error(e.message);process.exit(1)})
