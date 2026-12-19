'use strict';
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs/promises');
const {randomBytes} = require('node:crypto');
const {performance} = require('node:perf_hooks');
const gzip = require('node:util').promisify(require('node:zlib').gzip);

const TIMEOUT = 6000, RETAIN = 30 * 60 * 1000, MAX_ROOMS = 12, MAX_BYTES = 65536;
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function code() {
  return Array.from(randomBytes(8), n => alphabet[n & 31]).join('');
}
function seat(now) {
  return {token:randomBytes(24).toString('base64url'), last:now, ack:0, errors:[]};
}
function error(status, message) {
  throw Object.assign(new Error(message), {status});
}
function hostsOf(server) {
  const {address,port} = server.address();
  const origin = addr => 'http://' + (addr.includes(':')?'['+addr+']':addr) + (port===80?'':':'+port);
  if(address!=='0.0.0.0' && address!=='::') return [origin(address)];
  const hosts = Object.values(os.networkInterfaces()).flat()
    .filter(i => i && !i.internal && i.family==='IPv4').map(i=>origin(i.address));
  return hosts.length?[...new Set(hosts)]:[origin('127.0.0.1')];
}
function valid(data, depth=0) {
  if(depth>6) return false;
  if(data===null || typeof data==='boolean')return true;
  if(typeof data==='number')return Number.isFinite(data);
  if(typeof data==='string')return data.length<=4096;
  if(typeof data!=='object')return false;
  const keys=Object.keys(data);
  return keys.length<=64 && keys.every(k=>k.length<=80 &&
    !['__proto__','constructor','prototype'].includes(k) && valid(data[k],depth+1));
}
async function body(req) {
  if(!/^application\/json\s*(?:;|$)/i.test(req.headers['content-type']||'')) error(415,'请发送 JSON 请求');
  if(Number(req.headers['content-length'])>MAX_BYTES) error(413,'请求过大');
  const chunks=[];
  let size=0;
  for await(const chunk of req){
    size+=chunk.length;
    if(size>MAX_BYTES)error(413,'请求过大');
    chunks.push(chunk);
  }
  let data;
  try { data=JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { error(400,'请求内容不是有效的 JSON'); }
  if(!data || typeof data!=='object' || Array.isArray(data) || !valid(data)) error(400,'请求参数不正确');
  return data;
}

function createServer(engine, clock=()=>performance.now()) {
  const rooms=new Map(), clients=new Map();
  function limit(ip,now) {
    let bucket=clients.get(ip);
    if(!bucket || now-bucket.start>=1000){
      if(clients.size>=2048 && !bucket)error(429,'连接过多，请稍后再试');
      clients.set(ip,bucket={start:now,count:0});
    }
    if(++bucket.count>60)error(429,'操作过快，请稍后再试');
  }
  function update() {
    const now=clock();
    for(const [ip,bucket] of clients)if(now-bucket.start>5000)clients.delete(ip);
    for(const [id,r] of rooms) {
      const [a,b]=r.seats;
      if(now-Math.max(a.last,b?.last??a.last)>TIMEOUT+RETAIN){rooms.delete(id);continue}
      if(!b || r.failed)continue;
      // Never simulate past either heartbeat's expiry, even on a late tick.
      const until=Math.min(now,a.last+TIMEOUT,b.last+TIMEOUT);
      if(until>r.time) {
        try { r.game.advance((until-r.time)/1000); }
        catch(e){r.failed=true; console.error('房间模拟中断',e.message)}
      }
      r.time=now;
    }
  }
  function reply(r, i, now, errors=[]) {
    const player=r.seats[i];
    return {code:r.code,seat:i,token:player.token,
      online:r.seats.map(s=>!!s && now-s.last<=TIMEOUT),
      state:r.game.snapshot(),ack:player.ack,errors};
  }
  // State changes and sequence checks are synchronous. A disconnected client
  // can retry a batch or read the last confirmed sequence with an empty seq 0.
  function run(url, data) {
    const now=clock();
    if(url==='/api/create'){
      const {seed,hard}=data;
      if(!Number.isInteger(seed)||seed<0||seed>0xffffffff||typeof hard!=='boolean')error(400,'世界种子或难度不正确');
      if(rooms.size>=MAX_ROOMS)error(503,'房间已满，请稍后再试');
      let id;
      do {id=code()}while(rooms.has(id));
      const r={code:id,seats:[seat(now),null],game:engine.create(seed,hard),time:now};
      const result=reply(r,0,now);
      rooms.set(id,r);
      return result;
    }
    if(typeof data.code!=='string' || !/^[A-Z0-9]{8}$/.test(data.code))error(400,'房间号应为八位大写字母或数字');
    const r=rooms.get(data.code);
    if(!r)error(404,'房间不存在或已过期');
    if(r.failed)error(503,'房间模拟中断，请重新建房');
    if(url==='/api/join'){
      if(r.seats[1])error(409,'两席均已保留，请在原设备上重连');
      r.seats[1]=seat(now);
      r.time=now;
      return reply(r,1,now);
    }
    const {seq,actions,token}=data;
    const i=r.seats.findIndex(s=>s && s.token===token);
    if(i<0)error(403,'座位凭证无效');
    if(!Number.isSafeInteger(seq)||seq<0||!Array.isArray(actions)||actions.length>64||
       (!seq && actions.length)||actions.some(a=>!a || typeof a!=='object'||Array.isArray(a)))
      error(400,'同步序号或操作列表无效');
    const player=r.seats[i];
    if(seq>player.ack+1)error(409,'操作序号不连续，请重新连接');
    if(now-player.last>TIMEOUT)r.time=now;
    player.last=now;
    if(seq>player.ack) {
      player.ack=seq;
      player.errors=[];
      for(const action of actions) {
        try {
          const msg=r.game.act(i,action);
          if(msg)player.errors.push(String(msg));
        }catch{player.errors.push('操作未能完成')}
      }
    }
    return reply(r,i,now,seq===player.ack?player.errors:[]);
  }

  let hosts=[], origins;
  const server=http.createServer({requestTimeout:10000,headersTimeout:8000},async(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Frame-Options','DENY');
    try {
      const url=req.url.split('?')[0], get=req.method==='GET', info=get&&url==='/api/info';
      const host='http://'+(req.headers.host||'').toLowerCase(), origin=req.headers.origin;
      if(!origins.has(host))error(403,'请使用本机或局域网地址访问');
      if(info && origin==='null')res.setHeader('Access-Control-Allow-Origin','null');
      else if((origin!==undefined && origin!==host) ||
          (!get && req.headers['sec-fetch-site'] && req.headers['sec-fetch-site']!=='same-origin'))
        error(403,'请从同一游戏地址发起请求');
      limit(req.socket.remoteAddress,clock());
      const page=get && (url==='/' || url==='/index.html');
      let value;
      if(page)value=await fs.readFile(path.join(__dirname,'index.html'));
      else if(info)value=JSON.stringify({hosts});
      else if(req.method==='POST' && ['/api/create','/api/join','/api/sync'].includes(url)){
        value=JSON.stringify(run(url,await body(req)));
      }else error(404,'找不到该页面');
      res.setHeader('Content-Type',(page?'text/html':'application/json')+'; charset=utf-8');
      res.setHeader('Vary','Accept-Encoding, Origin');
      if(/(?:^|,)\s*gzip\s*(?:,|$)/i.test(req.headers['accept-encoding']||'')){
        value=await gzip(value,{level:1});
        res.setHeader('Content-Encoding','gzip');
      }
      res.end(value);
    }catch(e){
      if(!req.complete)req.resume();
      if(res.destroyed)return;
      res.writeHead(e.status||500,{'Content-Type':'application/json; charset=utf-8'});
      res.end(JSON.stringify({error:e.status?e.message:'服务暂时不可用，请稍后再试'}));
    }
  });
  let timer;
  server.on('listening',()=>{
    hosts=hostsOf(server);
    const port=server.address().port, suffix=port===80?'':':'+port;
    origins=new Set([...hosts,...['127.0.0.1','localhost','[::1]',os.hostname().toLowerCase()]
      .map(name=>'http://'+name+suffix)]);
    timer=setInterval(update,50);
    timer.unref();
  });
  server.on('close',()=>clearInterval(timer));
  return server;
}
module.exports={createServer};
if(require.main===module){
  const port=Number(process.env.PORT||17860), host=process.env.HOST||'0.0.0.0';
  if(!Number.isInteger(port)||port<0||port>65535)throw new Error('端口号无效');
  const server=createServer(require('./coop-engine.cjs'));
  server.on('error',e=>{
    console.error(e.code==='EADDRINUSE'?'端口已被占用，请更换 PORT 或关闭旧服务':e.message);
    process.exitCode=1;
  });
  server.listen(port,host,()=>{
    console.log('《深境纪元》双人联机服务已启动');
    for(const url of hostsOf(server))console.log('游戏地址  '+url);
    console.log('双方在同一局域网打开游戏，按 Ctrl+C 关闭服务并清除房间。');
  });
}
