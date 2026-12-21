// Exercise the same worker orders, inventory and checkpoint path as a shared room.
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {create}=require('../coop-engine.cjs');
const seed=900012,cell=(x,y=39)=>y*224+x;
const assign=(key,x,end=x,y=39)=>({type:'assign',key,from:{x,y},to:{x:end,y}});
function send(room,seat,action){
 assert.equal(room.act(seat,action),'',JSON.stringify(action))
}
function launch(){
 const room=create(seed,false);
 for(let look=0;look<4;look++)send(room,look%2,{type:'pick',look});
 for(const seat of [0,1])send(room,seat,{type:'launch'});
 send(room,0,{type:'option',key:'auto',value:false});
 Object.assign(room.snapshot().s.inv,{wood:10,stone:20,copper:20,coal:10});
 return room
}
test('cancel one co-op line without losing the other seat’s order at the same cell',()=>{
 const room=launch(),{s}=room.snapshot();
 send(room,0,assign('insulatedpipe',108));
 send(room,1,assign('radiantduct',108));
 send(room,0,{type:'drop',key:'build',plan:'insulatedpipe',x:108,y:39});
 assert.equal(s.colony.orders.length,1);
 assert.equal(s.colony.orders[0].plan,'radiantduct');
 assert.equal(s.colony.orders[0].owner,1);
 send(room,0,assign('pipe',108));
 send(room,0,assign('erase',108));
 assert.equal(s.colony.orders.length,0)
});

function finish(room){
 const {s}=room.snapshot();
 for(let i=0;i<240&&s.colony.orders.length;i++)room.advance(.1);
 assert.equal(s.colony.orders.length,0,room.snapshot().obstacle+' '+JSON.stringify(s.colony.orders));
 return s
}

test('mixed lines share a route but keep independent bills, materials and co-op owners on reload',()=>{
 const room=launch(),{s}=room.snapshot();
 for(const [seat,layer] of [[0,'pipe'],[1,'duct']]){
  send(room,seat,assign(layer,107,108));
  send(room,seat,assign('insulated'+layer,108,110));
  send(room,seat,assign('radiant'+layer,110,112));
  assert.ok(room.act(1-seat,assign(layer,107,112)));
 }
 assert.equal(s.colony.orders.length,12);
 room.advance(.4);
 assert.ok(!s.w.pipes&&!s.w.ducts);
 send(room,0,assign('bench',108));
 for(let n=0;n<150&&!s.w.pipeKind&&!s.w.ductKind;n++)room.advance(.1);
 assert.ok(s.w.pipeKind||s.w.ductKind);
 assert.ok(s.colony.orders.length);
 const next=create(seed,false);
 next.restore(JSON.parse(JSON.stringify(room.snapshot(true))));
 for(const order of next.snapshot().s.colony.orders)assert.equal(order.owner,order.plan.endsWith('duct')?1:0);
 const {w,inv}=finish(next);
 assert.equal(inv.stone,20-5-2*(1+2));
 assert.equal(inv.copper,20-2-2*2);
 assert.equal(inv.coal,10-2);
 for(const layer of ['pipe','duct']){
  assert.equal(Object.keys(w[layer+'s']).length,6);
  for(const [start,prefix] of [[107,''],[109,'insulated'],[111,'radiant']]){
   for(const x of [start,start+1])assert.equal(w[layer+'Kind'][cell(x)]??layer,prefix+layer);
   assert.equal(w[prefix+layer+'Stock'],6);
  }
  assert.ok(next.act(0,assign('radiant'+layer,107,112)))
 }
});

test('co-op checkpoints retain overlapping plugs, thermal balances and an unrepaired rupture',()=>{
 const room=launch(),{s}=room.snapshot(),{w}=s,i=cell(108);
 w.pipes={[i]:0};w.ducts={[i]:0};
 w.pipeContents={[i]:{key:'water',t:-120,phase:'ice'}};
 w.ductContents={[i]:{gas:12,t:-18700.25,phase:'lox'}};
 w.lineHeat={[i]:-.25};
 w.pipeBursts={[i+1]:{key:'brine',t:10400}};
 const next=create(seed,false);
 next.restore(JSON.parse(JSON.stringify(room.snapshot(true))));
 for(const k of ['pipeContents','ductContents','lineHeat','pipeBursts']){
  assert.deepEqual(next.snapshot().s.w[k],w[k])
 }
 for(const r of [room,next])r.advance(1);
 for(const k of ['pipeContents','ductContents','lineHeat','pipeBursts','temp']){
  assert.equal(JSON.stringify(next.snapshot().s.w[k]),JSON.stringify(w[k]),k)
 }
});

test('material recovery preserves the other network, supports port replacement and respects walls',()=>{
 const room=launch(),{s}=room.snapshot(),{w}=s;
 s.foundry=true;
 send(room,0,assign('insulatedpipe',108,109));
 send(room,1,assign('radiantduct',108,109));
 send(room,0,assign('wall',110,110,37));
 assert.ok(room.act(1,assign('wall',108)));
 finish(room);
 assert.ok(room.act(0,assign('insulatedpipe',110,110,37)));
 send(room,1,assign('insulatedduct',110,110,37));
 send(room,0,assign('outlet',108));
 send(room,1,assign('unduct',109));
 finish(room);
 assert.equal(w.ductKind[cell(110,37)],'insulatedduct');
 assert.equal(w.ductKind[cell(108)],'radiantduct');
 assert.equal(w.pipeKind[cell(109)],'insulatedpipe');
 assert.equal(w.pipeKind[cell(108)],undefined);
 assert.equal(w.ductKind[cell(109)],undefined);
 assert.equal(w.insulatedpipeStock,7);
 assert.equal(w.radiantductStock,7);
 assert.equal(w.pipeStock,undefined);
 assert.equal(w.ductStock,undefined);
 Object.assign(s.inv,{stone:0,coal:0,copper:0});
 send(room,0,assign('insulatedpipe',110));
 send(room,1,assign('radiantduct',109));
 finish(room);
 assert.equal(w.insulatedpipeStock,6);
 assert.equal(w.radiantductStock,6);
 assert.equal(w.pipeKind[cell(110)],'insulatedpipe');
 assert.equal(w.ductKind[cell(109)],'radiantduct')
});

test('a planned port replaces just its own line order, preserving the other layer',()=>{
 const room=launch(),{s}=room.snapshot();
 s.foundry=true;
 send(room,0,assign('radiantpipe',108,109));
 send(room,1,assign('insulatedduct',108,109));
 send(room,0,assign('pump',108));
 send(room,1,assign('gasout',109));
 assert.equal(s.colony.orders.filter(j=>j.kind==='build').length,4);
 const {w}=finish(room);
 assert.equal(w.pipes[cell(108)],undefined);
 assert.equal(w.ducts[cell(109)],undefined);
 assert.equal(w.pipeKind[cell(109)],'radiantpipe');
 assert.equal(w.ductKind[cell(108)],'insulatedduct');
 assert.equal(w.radiantpipeStock,7);
 assert.equal(w.insulatedductStock,7)
});

test('solo saves restore material, stock and specialist bonuses, and dismantling clears flow readings',()=>{
 const files=['liquid','gas','thermal','heat','ducts','plumbing','power','world','paths','rooms','game','husbandry',
  'expedition','residents','ore','colony','vision','survey','decisions'];
 const source=files.map(k=>fs.readFileSync(__dirname+'/../'+k+'.js','utf8')).join('\n;\n');
 const noop=()=>{},env={assert,visible:new Set(),redrawMap:false,Sound:{play:noop,scene:noop},
  startUI:noop,localStorage:{setItem:noop}};
 env.window=env;
 vm.runInNewContext(source+'\n;('+solo.toString()+')()',env)
});
function solo(){
 newGame(900012,false,[0,1],0);
 reveal();s.foundry=true;
 Object.assign(s.inv,{stone:6,copper:4,coal:2});
 const i=39*w.w+108;
 for(const key of Object.keys(Thermal.lines)){
  const job={kind:'build',plan:key};
  for(const [id,rate] of [[16,1.6],[24,1.65],[33,1.8]])assert.equal(Residents.workRate(Residents.pioneer(id),job),rate);
  assert.ok(place(key,108,39,true));
  const layer=conduitLayer(key);
  w[layer+'s'][i]=1;
  w[layer+'Flow']={[i]:layer==='duct'?Gas.pack(12):'water'};
  w[layer+'Temp']={[i]:765};
  assert.ok(save());resumeGame();
  assert.equal(Thermal.lineKind(w,layer,i),key);
  assert.equal(Thermal.lineTemp(w,layer,i),7.65);
  assert.equal(spareParts(key),7);
  const remove=layer==='duct'?unduct:unpipe;
  assert.ok(remove(108,39));
  assert.ok(!remove(108,39));
  assert.equal(spareParts(key),8);
  for(const suffix of ['s','Kind','Flow','Temp'])assert.equal(w[layer+suffix]?.[i],undefined)
 }
 assert.equal(s.inv.stone+s.inv.copper+s.inv.coal,0);
 assert.ok(place('radiantpipe',108,39,true));
 w.pipeContents={[i]:{key:'water',t:10000}};
 LineStore.step(w);
 assert.equal(w.pipes[i],undefined);
 assert.equal(w.pipeBursts[i].key,'water');
 assert.equal(spareParts('radiantpipe'),7);
 assert.ok(save());resumeGame();
 assert.equal(w.pipeBursts[i].key,'water');
 assert.ok(place('radiantpipe',108,39,true));
 assert.equal(w.pipeBursts[i],undefined);
 assert.equal(spareParts('radiantpipe'),6);
 assert.equal(w.pipeContents[i],undefined);
 const fill=w.water[i];
 w.pipeContents[i]={key:'water',t:2000};
 assert.ok(unpipe(108,39));
 assert.equal(w.water[i],fill+1);
 assert.equal(w.pipeContents[i],undefined);
 assert.equal(spareParts('radiantpipe'),7)
}
