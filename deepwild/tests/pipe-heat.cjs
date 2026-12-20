'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const env={};env.window=env;
const modules=['liquid','gas','thermal','heat','ducts','plumbing','power','world','heat-trial'];
const source=modules.map(k=>fs.readFileSync(__dirname+'/../'+k+'.js','utf8')).join('\n;\n');
const {Thermal,Gas,Liquid,Power,Geology,Plumbing,Ducts,loopScenario}=vm.runInNewContext(
 source+'\n;({Thermal,Gas,Liquid,Power,Geology,Plumbing,Ducts,loopScenario})',env);
const W=15,H=9,id=(x,y=4)=>y*W+x;
const first=id(4),last=id(9),start=id(3),end=id(10);
function fixture(layer,material='',reverse=false){
 const gas=layer==='duct';
 const w={w:W,h:H,surface:Array(W).fill(0),tiles:Array(W*H).fill(0),water:Array(W*H).fill(0),
  gas:Array(W*H).fill(0),temp:Array(W*H).fill(4200)};
 const network=gas?Ducts:Plumbing;
 const pump={kind:gas?'gaspump':'pump',x:3,y:4,fuel:120},out={kind:gas?'gasout':'outlet',x:10,y:4};
 if(gas)w.gas[start]=Gas.pack(12);else w.water[start]=1;
 w.temp[start]=reverse?8200:200;
 const segments=w[layer+'s']={};
 for(let i=first;i<=last;i++){
  segments[i]=0;
  if(material)(w[layer+'Kind']??={})[i]=material+layer
 }
 const list=[pump,out];
 const step=(grid={power:0})=>{
  network.step(w,list,grid);
  if(!grid.check)env.LineStore.step(w)
 };
 return {w,segments,pump,out,list,step,network}
}

for(const layer of ['pipe','duct']){
 test(layer+' exchanges in pump order in both directions and conserves the heat of a parcel',()=>{
  for(const reverse of [false,true]){
   let previous=0;
   for(const material of ['insulated','','radiant']){
    const {w,step,network,list}=fixture(layer,material,reverse);
    let loss=0,t=w.temp[start]/100;
    for(let i=first;i<=last;i++){
     step();
     const next=Thermal.lineTemp(w,layer,i);
     assert.ok(next!=null);
     assert.ok(reverse?next<=t&&next>=42:next>=t&&next<=42);
     t=next;
     loss+=(4200-w.temp[i])*Thermal.capacity(w,i)-(w.lineHeat?.[i]||0)
     const parcel=w[layer+'Contents'][i];
     const carried=(parcel.t-w.temp[start])*(layer==='duct'?.12:1);
     assert.ok(Math.abs(carried-loss)<1e-8);
    }
    step();
    const gain=w.temp[end]-w.temp[start];
    assert.equal(Math.sign(gain),reverse?-1:1);
    assert.ok(Math.abs(gain)>previous);
    previous=Math.abs(gain);
    assert.equal(t,w.temp[end]/100);
    const delivered=gain*(layer==='duct'?.12:1);
    assert.ok(Math.abs(delivered-loss)<=.5);
    assert.ok(network.valid(w,list))
   }
  }
 });
 test(layer+' skips closed, blocked, unpaid and preview routes but keeps exchanging when stopped',()=>{
  for(const reason of ['preview','full','unpaid','closed','blocked']){
   const {w,segments,pump,step}=fixture(layer,'radiant');
   const before=w.temp.slice();
   if(reason==='closed')pump.closed=true;
   if(reason==='full'){
    if(layer==='pipe')w.water[end]=8;else w.gas[end]=100
   }
   if(reason==='blocked')delete segments[first];
   if(reason==='unpaid')pump.electric=true;
   const grid={power:0,paid:new Set()};
   if(reason==='preview')grid.check=new Set();
   step(grid);
   assert.deepEqual(w.temp,before);
   assert.equal(pump.fuel,120);
   assert.equal(Thermal.lineTemp(w,layer,first),null)
  }
  const {w,pump,step}=fixture(layer);
  step();pump.closed=true;
  const held=Thermal.lineTemp(w,layer,first);
  step();
  assert.ok(Thermal.lineTemp(w,layer,first)>held);
  assert.equal(Thermal.lineTemp(w,layer,first+1),null);
  assert.equal(w[layer+'s'][first],0)
 });
 test(layer+' legacy segments stay ordinary and invalid stock, layer and temperature are rejected',()=>{
  const {w,network,list,step}=fixture(layer);
  assert.equal(Thermal.lineKind(w,layer,first),layer);
  assert.ok(network.valid(w,list));step();
  const copy=JSON.parse(JSON.stringify(w));
  assert.ok(network.valid(copy,list));
  for(const patch of [
   {['radiant'+layer+'Stock']:-1},{[layer+'Kind']:{[first]:layer==='pipe'?'duct':'pipe'}},
   {[layer+'Kind']:{[end]:'insulated'+layer}},{[layer+'Temp']:{[first]:-27316}},
   {[layer+'Temp']:{[end]:4000}},{[layer+'Temp']:{[first]:1.75}}
  ])assert.ok(!network.valid({...copy,...patch},list))
 })
}

test('each gas and liquid carries its own heat across a mixed-material line',()=>{
 for(const layer of ['duct','pipe']){
  for(const key of layer==='duct'?Gas.species:Liquid.keys){
   const {w,step,out}=fixture(layer);
   w[layer+'Kind']={[first]:'insulated'+layer,[last]:'radiant'+layer};
   if(layer==='duct')w.gas[start]=Gas.add(0,Gas.species.indexOf(key),12);
   else Liquid.set(w,start,key,1);
   // Keep the test parcel in its original phase along the entire run.
   if(key==='steam')w.temp[start]=15500;
   const ambient=({steam:11200,lava:72000,metal:98000,lox:-18700,lhydrogen:-25500})[key]??4200;
   for(let i=first;i<=last;i++)w.temp[i]=ambient;
   const hot=w.temp[start]>ambient;
   for(let n=0;n<=last-first+1;n++)step();
   assert.ok(out.sent,key);
   assert.ok(hot?w.temp[end]<w.temp[start]:w.temp[end]>w.temp[start],key);
   assert.ok(Math.abs(w.temp[first]-ambient)<Math.abs(w.temp[last]-ambient),key)
  }
 }
});

test('a submerged run transfers heat to its local mass and gas that vents outdoors still cools the duct',()=>{
 const {w,step}=fixture('pipe','radiant');
 w.water[first]=8;step();
 assert.equal((4200-w.temp[first])*9,Thermal.lineTemp(w,'pipe',first)*100-200);
 const air=fixture('duct','radiant');
 air.w.surface[10]=6;
 for(let n=0;n<=last-first+1;n++)air.step();
 assert.equal(air.out.releasedoxygen,12);
 assert.equal(air.w.gas[end],0);
 assert.equal(air.w.temp[end],4200);
 assert.ok(air.w.temp[first]<4200)
});

test('a filter splits the route, its branch receives only the selected gas and unused pipes do not exchange',()=>{
 const {w,list,segments,step}=fixture('duct','radiant');
 w.gas[start]=Gas.pack(6,6);
 delete segments[id(6)];
 list.push({kind:'gasfilter',x:6,y:4,mode:'oxygen'},{kind:'gasout',x:6,y:2,mode:'rest'});
 segments[id(6,3)]=segments[id(5,5)]=0;
 for(let n=0;n<=last-first+1;n++)step();
 assert.equal(Gas.amount(w.gas[end],0),6);
 assert.equal(Gas.amount(w.gas[id(6,2)],1),6);
 assert.equal(w.temp[id(5,5)],4200);
 assert.equal(Thermal.lineTemp(w,'duct',id(5,5)),null);
 assert.ok(w.temp[end]>w.temp[id(6,2)])
});

test('the playable loop cools the room, recirculates the same water and rejects heat outside',()=>{
 env.waterExample=JSON.parse(fs.readFileSync(__dirname+'/../水利演练.json','utf8'));
 function simulate(closed){
  const {w,buildings}=loopScenario(),i=(x,y)=>y*w.w+x;
  const pump=buildings.find(b=>b.kind==='pump');
  pump.closed=closed;
  for(let n=0;n<60;n++){
   Geology.step(w,buildings);
   Power.step(w,buildings);
   Gas.step(w,buildings,[],{network:true});
   Thermal.step(w,buildings)
  }
  // Other distant natural pools can change phase. Check the loop locally.
  let water=0;
  for(let y=33;y<=41;y++)for(let x=99;x<=105;x++)water+=w.water[i(x,y)];
  assert.equal(water,21);
  assert.equal(Object.keys(w.pipeContents).length,46);
  assert.equal(pump.sent||0,closed?0:60);
  if(!closed)assert.ok(w.pipeContents[i(105,35)].t>w.pipeContents[i(105,39)].t);
  return {hot:w.temp[i(120,39)],sink:w.temp[i(96,39)]}
 }
 const flowing=simulate(false),stopped=simulate(true);
 assert.ok(flowing.hot+1000<stopped.hot);
 assert.ok(flowing.sink>stopped.sink)
});
