// node tests/coop.cjs    (optional SEED=... selects a different planet)
// Real loopback HTTP and simulation. Only the server clock is controlled here.
'use strict';
const assert=require('node:assert/strict');
const {once}=require('node:events');
const {setTimeout:wait}=require('node:timers/promises');
const fs=require('node:fs');
const vm=require('node:vm');
const {createServer}=require('../server.cjs');
const engine=require('../coop-engine.cjs');
// Use the same name and air lookup as a browser receiving a room snapshot.
const browser={floor:Math.floor};
browser.window=browser;
const nameOf=vm.runInNewContext(['gas','world','residents'].map(k=>
  fs.readFileSync(__dirname+'/../'+k+'.js','utf8')).join('\n;\n')+'\nResidents.nameOf',browser);

async function run(){
  const seed=Number(process.env.SEED||900012);
  let now=0;
  const server=createServer(engine,()=>now);
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  async function post(path,data,status=200){
    const res=await fetch(origin+'/api/'+path,{method:'POST',body:JSON.stringify(data),
      headers:{origin,'content-type':'application/json','accept-encoding':'gzip'},
      signal:AbortSignal.timeout(5000)});
    const payload=await res.json();
    assert.equal(res.status,status,path+' '+(payload.error||res.status));
    if(status===200)assert.equal(res.headers.get('content-encoding'),'gzip');
    else assert.ok(payload.error);
    return payload;
  }
  // Each logical browser remembers just its own credentials and cursor.
  function client({code,token,seat}){
    let ack=0;
    async function sync(actions=[],seq=ack+1){
      const result=await post('sync',{code,token,seq,actions});
      assert.equal(result.seat,seat);
      assert.equal(result.code,code);
      assert.equal(result.ack,Math.max(seq,ack));
      ack=result.ack;
      return result;
    }
    return {sync, get ack(){return ack}};
  }
  async function advance(ms){
    now+=ms;
    await wait(65); // Allow a real 50 ms server tick to consume this interval.
  }
  const priority=(id,key,value)=>({type:'priority',id,key,value});
  const option=(key,value)=>({type:'option',key,value});
  const pick=look=>({type:'pick',look});
  const assign=(key,x,y,u=x,v=y)=>({type:'assign',key,from:{x,y},to:{x:u,y:v}});
  try{
    const host=await post('create',{seed,hard:false});
    const {code}=host;
    assert.match(code,/^[A-Z0-9]{8}$/);
    assert.equal(host.seat,0);assert.equal(host.ack,0);
    assert.deepEqual(host.online,[true,false]);
    const guest=await post('join',{code});
    assert.equal(guest.seat,1);assert.equal(guest.ack,0);
    assert.notEqual(host.token,guest.token);
    assert.deepEqual(guest.online,[true,true]);
    await post('join',{code},409);
    await post('sync',{code,token:'invalid',seq:1,actions:[]},403);
    const a=client(host),b=client(guest);
    assert.deepEqual((await a.sync([pick(0)])).state.picks,[0,null,null,null]);
    const conflict=await b.sync([pick(0)]);
    assert.equal(conflict.errors.length,1);
    assert.deepEqual(conflict.state.picks,[0,null,null,null]);
    assert.ok(!conflict.state.s);
    assert.deepEqual((await a.sync([pick(2),{type:'launch'}])).errors,[]);
    const start=await b.sync([pick(1),pick(3),{type:'launch'}]);
    assert.deepEqual(start.errors,[]);
    const initial=start.state.s;
    assert.deepEqual(start.state.picks,[0,1,2,3]);
    assert.equal(initial.seed,seed);
    assert.equal(initial.w.planet,seed%3);
    assert.deepEqual(initial.colony.crew.map(nameOf),['砾火','弦尺','桑露','逐风']);
    assert.deepEqual(initial.colony.crew.map(c=>c.owner),[0,1,0,1]);
    const index=(x,y)=>y*initial.w.w+x;
    const sideX=x=>initial.w.springSide===-1?initial.w.w-1-x:x;
    const wall=[121,122].flatMap(x=>[index(sideX(x),38),index(sideX(x),39)]);
    const {springs:[source],reservoir,pockets}=initial.w;
    const spring=index(source.x,source.y);
    const remote=Array.from({length:17},(_,i)=>104+i).find(x=>initial.w.tiles[index(x,28)]);
    const pocket=pockets.find(p=>initial.seen[index(p.x,p.y)]&&!browser.Geology.freshAir(initial.w,p.x,p.y));
    assert.ok(pocket,'The survey reveals an unbreathable gas chamber');
    assert.ok(wall.every(i=>initial.seen[i] && initial.w.tiles[i]));
    function assertLanding({s,visible}){
      for(const [x,y] of [[reservoir.x,reservoir.y],[source.x,source.y],[pocket.x,pocket.y],[112,31],[remote,28]]){
        assert.equal(s.seen[index(x,y)],1,'Missing survey data at '+x+','+y);
      }
      browser.Geology.refreshAir(s.w,s.buildings);
      assert.ok(s.w.water[index(reservoir.x,reservoir.y)]>0);
      assert.ok(browser.Geology.freshAir(s.w,source.x,source.y));
      assert.equal(s.w.tiles[index(pocket.x,pocket.y)],0);
      assert.equal(browser.Geology.freshAir(s.w,pocket.x,pocket.y),false);
      assert.ok([3,4].includes(s.w.tiles[index(112,31)]));
      assert.equal(s.seen[index(72,77)],0);
      assert.ok(!visible.includes(spring)&&!visible.includes(index(72,77)));
      assert.equal(s.w.springReached,false);
    }
    assertLanding(start.state);
    const copper=wall.filter(i=>initial.w.tiles[i]===4).length*2;
    assert.ok(copper>=4);

    // Give mining and construction to one specialist each.
    const setup=await a.sync([option('auto',false),option('assist',false),
      priority(2,'dig',0),priority(3,'dig',0),priority(2,'build',0),priority(3,'build',0),
      priority(0,'dig',5),priority(0,'build',0),{type:'speed',value:2}]);
    assert.deepEqual(setup.errors,[]);
    assertLanding(setup.state);
    assert.deepEqual(setup.state.s.w,initial.w);
    const prefs=await b.sync([priority(1,'dig',0),priority(1,'build',5)]);
    assert.deepEqual(prefs.errors,[]);
    assert.deepEqual(prefs.state.s.colony.crew.map(c=>[c.priorities.dig,c.priorities.build]),[[5,0],[0,5],[0,0],[0,0]]);

    // Replaying a command that consumes food must not feed the fox twice.
    const feed=[{type:'feed'}],seq=a.ack+1;
    const responses=await Promise.all([a.sync(feed,seq),a.sync(feed,seq)]);
    for(const response of responses){
      assert.deepEqual(response.errors,[]);
      assert.equal(response.state.s.fox.bond,1);
      assert.equal(response.state.s.inv.food,initial.inv.food-2);
    }
    assert.deepEqual((await b.sync()).state.s.inv,responses[0].state.s.inv);

    // The map allows planning in surveyed rock without allowing remote mining.
    const ceiling=index(remote,28);
    assert.ok(initial.w.tiles[ceiling]);
    const early=await a.sync([assign('dig',remote,28)]);
    assert.deepEqual(early.errors,[]);
    const fog=await b.sync([assign('dig',72,77)]);
    assert.equal(fog.errors.length,1);
    const blocked=await b.sync([{type:'travel',id:(initial.w.planet+1)%3}]);
    assert.match(blocked.errors[0],/氧泉|打通|连通/);
    for(let i=0;i<5;i++)await advance(350);
    const waiting=await b.sync();
    assert.equal(waiting.state.s.w.tiles[ceiling],initial.w.tiles[ceiling]);
    assert.equal(waiting.state.s.w.springReached,false);
    assert.deepEqual(waiting.state.s.colony.orders.map(j=>[j.kind,j.x,j.y]),[['dig',remote,28]]);
    assert.deepEqual((await b.sync([assign('erase',remote,28)])).errors,[]);
    assert.deepEqual((await a.sync()).state.s.colony.orders,[]);

    // Distinct, simultaneous submissions for the same area create four orders.
    const dig=assign('dig',sideX(121),38,sideX(122),39);
    const jobs=await Promise.all([a.sync([dig]),b.sync([dig])]);
    assert.deepEqual(jobs.map(j=>j.errors.length).sort(),[0,1]);
    const plan=await b.sync([assign('bed',115,39)]);
    assert.deepEqual(plan.errors,[]);
    const orders=plan.state.s.colony.orders;
    assert.equal(orders.length,5);
    assert.deepEqual(orders.filter(j=>j.kind==='dig').map(j=>index(j.x,j.y)).sort(),wall.slice().sort());
    let done;
    for(let k=0;k<36;k++){
      await advance(350);
      const [first,second]=await Promise.all([a.sync(),b.sync()]);
      assert.equal(first.state.s.elapsed,second.state.s.elapsed);
      if(first.state.s.colony.orders.length)continue;
      done=second.state;
      assert.deepEqual(first.state.s.inv,done.s.inv);
      assert.deepEqual(first.state.s.w.tiles,done.s.w.tiles);
      assert.equal(first.state.s.seen[spring],1);
      assert.ok(first.state.visible.includes(spring));
      assert.equal(first.state.s.w.springReached,true);
      break;
    }
    assert.ok(done,'Excavation and construction did not complete');
    assert.ok(wall.every(i=>done.s.w.tiles[i]===0));
    assert.ok(done.s.seen[spring] && done.visible.includes(spring));
    assert.equal(done.s.w.springReached,true);
    assert.deepEqual(done.s.colony.crew.map(c=>c.completed),[4,1,0,0]);
    assert.ok(done.s.buildings.some(o=>o.kind==='bed'&&o.x===115&&o.y===39));
    assert.equal(done.s.inv.copper,initial.inv.copper+copper);
    assert.equal(done.s.inv.wood,initial.inv.wood-3);
    const stale=await a.sync(feed,seq);
    assert.equal(stale.state.s.fox.bond,1);
    assert.equal(stale.state.s.seen[spring],1);
    assert.equal(stale.state.s.w.springReached,true);

    // One player stops polling. Their seat remains reserved while time stands still.
    await advance(4000);await a.sync();
    await advance(2100);
    const paused=await a.sync();
    assert.deepEqual(paused.online,[true,false]);
    await post('join',{code},409);
    await advance(2000);
    assert.equal((await a.sync()).state.s.elapsed,paused.state.s.elapsed);
    const restored=await post('sync',{code,token:guest.token,seq:0,actions:[]});
    assert.equal(restored.ack,b.ack);
    assert.equal(restored.seat,1);
    assert.deepEqual(restored.online,[true,true]);
    assert.deepEqual(restored.state.s.inv,paused.state.s.inv);
    assert.equal(restored.state.s.elapsed,paused.state.s.elapsed);
    assert.equal(restored.state.s.w.springReached,true);
    assert.deepEqual(restored.state.s.colony.crew.map(nameOf),['砾火','弦尺','桑露','逐风']);
    const next=await post('sync',{code,token:guest.token,seq:restored.ack+1,actions:[priority(1,'dig',3)]});
    assert.equal(next.ack,restored.ack+1);
    assert.deepEqual(next.errors,[]);
    await advance(250);
    const resumed=await a.sync();
    assert.equal(resumed.state.s.colony.crew[1].priorities.dig,3);
    const delta=resumed.state.s.elapsed-paused.state.s.elapsed;
    assert.ok(delta>.45 && delta<.55,'Resuming should not simulate the disconnected interval');
    await advance(30*60*1000+6001);
    await post('sync',{code,token:host.token,seq:0,actions:[]},404);
    console.log('Co-op OK: planet',initial.w.planet,'four cells mined, copper +'+copper,
      'survey, unreachable orders, bed, spring access, retries, reconnect and expiry verified');
  } finally {
    server.close();
    server.closeAllConnections();
  }
}
run().catch(err=>{console.error(err);process.exitCode=1});
