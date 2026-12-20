'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const scope={};scope.window=scope;
const modules=['liquid','gas','thermal','heat','ducts','plumbing','power'];
const source=modules.map(k=>fs.readFileSync(__dirname+'/../'+k+'.js','utf8')).join('\n;\n');
const {LineStore,Thermal,Gas,Plumbing,Ducts,Power}=vm.runInNewContext(
 source+'\n;({LineStore,Thermal,Gas,Plumbing,Ducts,Power})',scope);
const W=14,H=9,cell=x=>4*W+x,i=cell(4);
function fixture(){
 const n=W*H,w={w:W,h:H,tiles:Array(n).fill(0),gas:Array(n).fill(0),temp:Array(n).fill(2000),
  surface:Array(W).fill(0),water:Array(n).fill(0),pipes:{},pipeKind:{},wires:{},heatTick:0};
 for(let x=4;x<=7;x++){w.pipes[cell(x)]=0;w.pipeKind[cell(x)]='radiantpipe'}
 const pump={kind:'pump',x:3,y:4,fuel:30},out={kind:'outlet',x:8,y:4};
 return {w,pump,out,list:[pump,out]}
}
test('a stopped pump retains its drop, freezes without power and resumes after thawing',()=>{
 const {w,pump,out,list}=fixture();
 w.water[cell(3)]=1;
 const tick=()=>{Power.step(w,list);Thermal.step(w,list)};
 tick();
 assert.equal(w.water[cell(3)],0);
 const fuel=pump.fuel;
 pump.closed=true;
 w.temp[i]=-5000;
 tick();
 const cold=LineStore.read(w,'pipe',i);
 assert.equal(cold.state,'滞留');
 assert.ok(cold.temp<20&&w.temp[i]>-5000);
 tick();
 assert.equal(LineStore.read(w,'pipe',i).state,'冰堵');
 pump.closed=false;
 Power.step(w,list);
 assert.equal(pump.state,'blocked');
 assert.equal(pump.fuel,fuel);
 assert.equal(out.sent,undefined);
 assert.ok(Plumbing.valid(w,list));
 w.temp[i]=5000;
 LineStore.step(w);
 assert.ok(!LineStore.read(w,'pipe',i).blocked);
 for(let k=1;k<=4;k++){
  tick();
  if(k<4)assert.equal(LineStore.read(w,'pipe',i+k).state,'流动')
 }
 assert.equal(pump.state,'draining');
 assert.equal(pump.sent,1);
 assert.equal(out.sent,1);
 assert.equal(w.water[cell(8)],1);
 assert.equal(Object.keys(w.pipeContents).length,0)
});
test('a frozen dedicated branch reserves its liquid while automatic outlets serve other liquids',()=>{
 const {w,list,pump,out}=fixture();
 out.mode='water';
 const other={kind:'outlet',x:4,y:3};
 list.push(other);
 w.pipeContents={[i+1]:{key:'water',t:-100,phase:'ice'}};
 w.water[cell(3)]=1;
 const stroke=()=>Plumbing.step(w,list,{power:0});
 stroke();
 assert.equal(w.water[cell(3)],1);
 assert.equal(pump.fuel,30);
 assert.equal(pump.state,'blocked');
 scope.Liquid.set(w,cell(3)+W,'oil',1);
 stroke();stroke();
 assert.equal(other.liquid,'oil');
 assert.equal(other.sent,1);
 assert.equal(w.water[cell(3)],1);
 assert.equal(w.pipeContents[i+1].phase,'ice');
 assert.ok(Plumbing.valid(w,list))
});
test('boiling breaks exactly the heated segment and releases its gas only once',()=>{
 for(const [key,boil,k] of [['water',100,6],['sewage',100,6],['brine',103,6],['lox',-180,0],['lhydrogen',-250,3]]){
  const {w}=fixture();
  w.ducts={[i]:0};w.wires[i]=1;
  w.pipeContents={[i]:{key,t:boil*100-100}};
  w.temp[i]=boil*100-100;
  LineStore.step(w);
  assert.equal(w.pipeContents[i].key,key);
  w.temp[i]=boil*100+2000;
  LineStore.step(w);
  assert.equal(w.pipeBursts[i].key,key);
  assert.equal(w.pipeBursts[i].gas,undefined);
  assert.equal(w.pipeContents[i],undefined);
  assert.equal(w.pipes[i],undefined);
  assert.equal(w.pipeKind[i],undefined);
  assert.equal(w.pipes[i+1],0);
  assert.equal(w.ducts[i],0);
  assert.equal(w.wires[i],1);
  assert.ok(Plumbing.valid(w));
  LineStore.step(w);
  assert.equal(Gas.amount(w.gas[i],k),12)
 }
});
test('a sealed burst survives serialization and vents into the first available space',()=>{
 const {w}=fixture();
 w.water.fill(8);
 w.pipeContents={[i]:{key:'water',t:10000}};
 LineStore.step(w);
 assert.equal(Gas.amount(w.pipeBursts[i].gas,6),12);
 assert.ok(Plumbing.valid(w));
 const restored=JSON.parse(JSON.stringify(w));
 restored.water[i-1]=0;
 LineStore.step(restored);
 LineStore.step(restored);
 assert.equal(Gas.amount(restored.gas[i-1],6),12);
 assert.equal(restored.pipeBursts[i].gas,undefined);
 assert.ok(Plumbing.valid(restored))
});
test('ice, rock and metal remain plugged until their melting thresholds',()=>{
 for(const [key,cold,warm,phase] of [['water',0,150,'ice'],['lava',45000,45300,'solid'],['metal',65000,65300,'solid']]){
  const {w}=fixture(),p={key,t:cold};
  w.pipeContents={[i]:p};
  for(const t of [cold,warm-1,warm]){
   w.temp[i]=p.t=t;LineStore.step(w);
   assert.equal(p.phase,t<warm?phase:undefined);
   assert.ok(Plumbing.valid(w))
  }
 }
});
test('steam, oxygen and hydrogen plug an entire mixed duct and recover without losing trace gases',()=>{
 for(const [k,cold,warm,phase] of [[6,9499,10000,'water'],[0,-18300,-18000,'lox'],[3,-25300,-25000,'lhydrogen']]){
  const {w}=fixture(),p={gas:Gas.add(Gas.pack(0,3),k,8),t:cold};
  w.ducts={[i]:0};w.ductContents={[i]:p};
  const steps=k===6?[[9500,null],[cold,phase],[0,'ice'],[149,'ice'],[150,phase]]:[[cold,phase]];
  for(const [t,held] of [...steps,[warm-1,phase],[warm,null]]){
   w.temp[i]=p.t=t;LineStore.step(w);
   assert.equal(p.phase??null,held);
   assert.equal(Gas.amount(p.gas,1),3);
   assert.equal(Gas.amount(p.gas,k),8);
   assert.ok(Ducts.valid(w))
  }
 }
});
test('a single steam unit still condenses in a full pool and conserves fractional heat',()=>{
 const {w}=fixture();
 w.ducts={[i]:0};w.ductKind={[i]:'radiantduct'};
 w.ductContents={[i]:{gas:Gas.add(0,6,1),t:9800}};
 w.water[i]=8;w.temp[i]=9000;
 LineStore.step(w);
 const saved=JSON.parse(JSON.stringify(w));
 for(let n=0;n<5;n++)LineStore.step(saved);
 const p=saved.ductContents[i];
 assert.equal(p.phase,'water');
 const received=(saved.temp[i]-9000)*9+saved.lineHeat[i];
 assert.ok(Math.abs(received-(9800-p.t)/100)<1e-9);
 assert.ok(Thermal.valid(saved));
 assert.ok(!Thermal.valid({...saved,lineHeat:{[i]:1000}}))
});
test('dismantling is atomic when there is nowhere for the stored material to go',()=>{
 const {w}=fixture();
 w.water.fill(8);
 w.ducts={[i]:0};
 w.ductContents={[i]:{gas:Gas.add(0,6,12),phase:'water',t:2400}};
 assert.ok(!LineStore.drain(w,'duct',i,true));
 assert.equal(Gas.volume(w.ductContents[i].gas),12);
 w.water[i]=0;
 assert.ok(LineStore.drain(w,'duct',i));
 assert.equal(w.water[i],0);
 assert.ok(LineStore.drain(w,'duct',i,true));
 assert.equal(w.water[i],1);
 assert.equal(w.ductContents[i],undefined)
});
test('save validation rejects orphaned, overfilled or impossible line states',()=>{
 const {w}=fixture();
 for(const p of [{key:'water',t:-27316},{key:'oil',t:0,phase:'ice'},{key:'unknown',t:20},{key:'brine',t:NaN}]){
  assert.ok(!Plumbing.valid({...w,pipeContents:{[i]:p}}))
 }
 assert.ok(!Plumbing.valid({...w,pipeContents:{[i-1]:{key:'water',t:4000}}}));
 assert.ok(!Plumbing.valid({...w,pipeContents:{[i]:{key:'water',t:1000,gas:Gas.pack(12)}}}));
 assert.ok(!Plumbing.valid({...w,pipeBursts:{[i-1]:{key:'water',gas:Gas.pack(12),t:10000}}}));
 assert.ok(!Plumbing.valid({...w,pipeBursts:{[i]:{key:'water',t:10000}}}));
 w.ducts={[i]:0};
 for(const p of [{gas:0,t:0},{gas:Gas.pack(13),t:0},{gas:Gas.pack(4),t:100,phase:'water'},{key:'water',gas:1,t:0}]){
  assert.ok(!Ducts.valid({...w,ductContents:{[i]:p}}))
 }
});
