'use strict';
const fs=require('node:fs'),vm=require('node:vm');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {create}=require('../coop-engine.cjs');
const modules=['liquid','gas','thermal','heat','ducts','plumbing','power','world','game','husbandry','residents'];
const src=modules.map(k=>fs.readFileSync(__dirname+'/../'+k+'.js','utf8')).join('\n;\n');
function fixture(){
 const noop=()=>{},env={WildCapture:{reserved:()=>0},Sound:{play:noop},Expedition:{record:noop},Habitat:{benefit:noop}};
 env.window=env;
 return vm.runInNewContext(src+'\n;('+setup.toString()+')()',env)
}
function setup(){
 const W=18,H=10,n=W*H;
 w={w:W,h:H,landing:{x:3,y:5},tiles:Array(n).fill(0),gas:Array(n).fill(100),water:Array(n).fill(0),
  surface:Array(W).fill(0),temp:Array(n).fill(2000),pipes:{},pipeContents:{}};
 s={w,buildings:[],harvest:0,inv:{seed:10,stone:10,coal:0,food:0},elapsed:0,skills:{}};
 function add(kind,x){
  const b={x,y:5,kind,age:0,fuel:null};Husbandry.setup(b);s.buildings.push(b);return b
 }
 return {w,s,add,cell:b=>b.y*W+b.x,H:Husbandry,Gas,Liquid,habitat:Habitat}
}
test('original dry farms keep their growth, lighting, room and harvest rules after migration',()=>{
 const {w,s,add,cell,H,habitat}=fixture(),b=add('farm',4);
 delete b.crop;
 assert.ok(H.valid(b));
 H.grow(b,10);
 assert.equal(b.age,10);
 const lamp=add('lamp',7);lamp.active=true;
 habitat.benefit=()=> 'garden';
 H.grow(b,10);
 const accelerated=b.age;assert.ok(Math.abs(accelerated-30.25)<1e-8);
 w.temp[cell(b)]=4900;H.grow(b,100);
 assert.equal(b.age,accelerated);
 w.temp[cell(b)]=2000;w.water[cell(b)]=6;
 H.grow(b,100);assert.equal(b.age,accelerated);
 w.water[cell(b)]=0;H.grow(b,100);
 assert.equal(b.age,95);
 assert.ok(H.configure(b,'crop','salt'));
 assert.ok(H.harvest(b));assert.ok(!H.harvest(b));
 assert.equal(s.inv.food,3);assert.equal(s.inv.seed,11)
});
test('irrigation takes one matching unfrozen drop per crop and never consumes a defective line',()=>{
 for(const [key,water,t,good,value] of [['frost','water',10,'food',6],['salt','brine',24,'food',5],
  ['fodder','water',20,'seed',5],['ember','sewage',43,'coal',3]]){
  const {w,s,add,cell,H,Liquid}=fixture(),b=add('farm',5),i=cell(b);
  const before=s.inv[good];
  assert.equal(H.configure(b,'crop',key),'');
  w.temp[i]=t*100;
  w.pipes[i]=1;w.pipeFlow={[i]:'water'};
  w.pipeContents[i]={key:'water',t:-100,phase:'ice'};
  H.grow(b,10);assert.equal(b.age,0);
  w.pipeContents[i]={key:'oil',t:1500};
  H.grow(b,10);assert.equal(b.age,0);
  w.pipeContents[i]={key:water,t:1800};H.grow(b,10);
  assert.equal(w.pipeContents[i],undefined);assert.equal(w.pipes[i],0);
  assert.equal(w.pipeFlow[i],undefined);
  Liquid.set(w,i+1,water,3);H.grow(b,150);
  assert.equal(w.water[i+1],3);
  assert.ok(H.harvest(b));
  assert.equal(s.inv[good],before+value);
  H.grow(b,10);assert.equal(w.water[i+1],2);
  assert.ok(H.valid(b));
  assert.equal(H.configure(b,'crop','grain'),'');
  assert.equal(b.age,0);assert.equal(b.irrigated,false)
 }
});
test('a dark fungus needs carbon dioxide and returns breathable oxygen as it grows',()=>{
 const {w,add,cell,H,Gas}=fixture(),b=add('farm',12),i=cell(b);
 H.configure(b,'crop','cap');H.grow(b,1);
 assert.equal(b.age,0);
 w.gas[i]=Gas.pack(50,13);
 const lamp=add('lamp',11);lamp.active=true;
 H.grow(b,1);assert.equal(b.age,0);
 lamp.active=false;H.grow(b,1);assert.ok(b.age>0);
 w.gasTick=6;Gas.machinery(w,b,{});assert.equal(Gas.amount(w.gas[i],1),12);
 assert.equal(Gas.amount(w.gas[i],0),51)
});
test('capture, feed, production, juvenile maturation, capacity, breeding pause and loss use real resources',()=>{
 for(const key of ['puff','beetle','glider']){
  const {s,H,add}=fixture(),b=add('ranch',5),spec=H.animals[key];
  const work=()=>H.tend(b,null,{routine:H.task(b)});
  assert.equal(H.configure(b,'species',key),'');
  assert.equal(H.task(b),'');assert.ok(!work());
  H.rear(b,180);assert.equal(b.count,0);
  assert.equal(s.inv[spec.feed],10);
  assert.equal(H.read(b).status,'等待捕捉');
  assert.ok(!H.admit(b,{species:key,young:5}));
  assert.ok(H.admit(b,{species:key,young:0}));
  assert.equal(b.feed,H.mealTime);assert.equal(b.count,1);
  assert.ok(H.configure(b,'species',key==='puff'?'beetle':'puff'));
  H.configure(b,'breed',false);
  H.rear(b,spec.seconds);assert.equal(b.nest,0);
  assert.equal(H.task(b),'collect');work();
  assert.equal(s.inv[spec.goods],spec.units);
  H.configure(b,'breed',true);
  let sawYoung=false;
  for(let t=0;t<550;t++){
   if(H.task(b))work();
   H.rear(b,1);
   if(b.young>0)sawYoung=true;
   assert.ok(H.valid(b));
   assert.ok(b.count<=3)
  }
  assert.ok(sawYoung);assert.equal(b.count,3);assert.equal(b.young,0);
  s.inv[spec.feed]=0;
  for(let t=0;t<450;t++)H.rear(b,1);
  assert.equal(b.count,0);assert.equal(b.batch,0);assert.equal(H.task(b),'')
 }
});
test('changing bait returns only the unused portion and impostor saves fail validation',()=>{
 const {s,H,add}=fixture(),b=add('ranch',5);
 b.lure=H.lureTime;s.inv.seed--; // A legacy save with a paid lure.
 H.configure(b,'species','beetle');H.configure(b,'species','puff');
 assert.equal(s.inv.seed,10);assert.equal(b.lure,0);
 for(const patch of [{species:'bad'},{count:4},{feed:-1},{young:5},{batch:1},{batch:-1},{breed:1},{nest:Infinity}]){
  assert.ok(!H.valid({...b,...patch}))
 }
 const crop=add('farm',6);
 for(const patch of [{crop:'beetle'},{age:96},{fertile:1},{irrigated:1},{owner:2}])assert.ok(!H.valid({...crop,...patch}))
});
test('a tended bird fertilises one plot, pollinates nearby plots and never reaches through rock',()=>{
 const {w,H,add,cell}=fixture(),b=add('ranch',5);
 const a=add('farm',6),c=add('farm',7),d=add('farm',9);
 for(const o of [a,c,d])o.active=true;
 w.tiles[cell(d)-1]=2;
 H.configure(b,'species','glider');H.admit(b,{species:'glider',young:0});H.rear(b,55);
 H.tend(b,null,{routine:'collect'});
 assert.equal(a.age,8);assert.equal(a.fertile,true);
 assert.equal(c.age,8);assert.ok(!c.fertile);assert.equal(d.age,0);
 H.grow(a,1);assert.equal(a.age,9.25)
});
test('empty pens stay empty with auto care, while a paid lure from an older save still settles',()=>{
 const seed=900012,room=create(seed,false);
 function act(seat,a){assert.equal(room.act(seat,a),'')}
 for(let look=0;look<4;look++)act(look%2,{type:'pick',look});
 for(const seat of [0,1])act(seat,{type:'launch'});
 const {s}=room.snapshot(),point={x:108,y:39};
 act(0,{type:'option',key:'auto',value:false});
 Object.assign(s.inv,{wood:25,stone:30,seed:12,food:18});
 act(1,{type:'assign',key:'ranch',from:point,to:point});
 for(let n=0;n<150&&s.colony.orders.length;n++)room.advance(.1);
 const b=s.buildings.find(o=>o.kind==='ranch');
 assert.equal(b.owner,1);
 const command={type:'husbandry',...point,key:'species',value:'beetle'};
 act(1,command);
 assert.ok(room.act(1,{...command,value:'grain'}));
 assert.ok(room.act(1,{...command,planet:2}));
 assert.ok(room.act(1,{...command,key:'breed',value:0}));
 for(const a of s.colony.crew)if(a.owner===1)act(1,{type:'priority',id:a.id,key:'tend',value:0});
 act(1,{type:'option',key:'auto',value:true});
 for(let n=0;n<50;n++)room.advance(.1);
 assert.equal(b.lure,0);
 act(1,{type:'priority',id:1,key:'tend',value:5});
 for(let n=0;n<200;n++)room.advance(.1);
 assert.equal(b.count,0);
 assert.equal(s.inv.stone,28);
 b.lure=12;s.inv.stone--;
 const resumed=create(seed,false);
 resumed.restore(JSON.parse(JSON.stringify(room.snapshot(true))));
 for(const r of [room,resumed])for(let n=0;n<250;n++)r.advance(.1);
 const copy=resumed.snapshot().s.buildings.find(o=>o.kind==='ranch');
 assert.equal(b.count,1);assert.equal(copy.species,'beetle');
 assert.deepEqual(JSON.parse(JSON.stringify(b)),JSON.parse(JSON.stringify(copy)))
});
test('a late collection only pays for adults present when production finished',()=>{
 const {s,H,add}=fixture(),b=add('ranch',5);
 Object.assign(b,{count:2,young:5,age:67,feed:90});
 H.rear(b,1);assert.equal(b.batch,1);
 H.rear(b,6);assert.equal(b.young,0);
 assert.ok(H.valid(b));
 assert.ok(!H.valid({...b,batch:3}));
 assert.ok(H.tend(b,null,{routine:'collect'}));
 assert.equal(s.inv.food,3);
 assert.equal(b.batch,0);
 H.rear(b,68);assert.equal(b.batch,2)
});

test('an empty feeder triggers seed gathering even with full stores and returns unused bait on removal',()=>{
 const room=create(900012,false);
 function act(seat,a){assert.equal(room.act(seat,a),'')}
 for(let look=0;look<4;look++)act(look%2,{type:'pick',look});
 for(const seat of [0,1])act(seat,{type:'launch'});
 const {s}=room.snapshot(),point={x:108,y:39};
 Object.assign(s.inv,{wood:40,stone:40,seed:0,food:40,coal:9});
 s.w.props=[{x:109,y:39,kind:'fern',ready:0}];
 const assign=key=>act(1,{type:'assign',key,from:point,to:point});
 assign('ranch');
 act(1,{type:'option',key:'auto',value:true});
 const ranch=()=>s.buildings.find(b=>b.kind==='ranch');
 for(let n=0;n<300&&(!ranch()||!s.inv.seed);n++)room.advance(.1);
 assert.ok(ranch()&&s.inv.seed);
 assert.equal(ranch().lure,0);
 ranch().lure=18;s.inv.seed--; // A legacy save with unused bait.
 assert.equal(s.w.props.length,0);
 const stock=s.inv.seed;
 assign('remove');
 for(let n=0;n<100&&ranch();n++)room.advance(.1);
 assert.ok(!ranch());
 assert.equal(s.inv.seed,stock+1)
});
test('young and adult animals breathe together and lose health when the ranch gets too hot',()=>{
 const {w,H,add,cell,Gas}=fixture(),b=add('ranch',8),i=cell(b);
 Object.assign(b,{count:2,young:15,feed:60});
 w.gasTick=5;Gas.step(w,[b]);
 assert.equal(Gas.amount(w.gas[i],0),98);
 assert.equal(Gas.amount(w.gas[i],1),2);
 w.temp[i]=4200;H.rear(b,10);
 assert.equal(b.young,15);assert.equal(b.age,0);assert.equal(b.health,87.5);
 assert.equal(H.read(b).status,'温度过高');
 w.temp[i]=2500;H.rear(b,10);
 assert.equal(b.young,5);assert.equal(b.age,10);assert.equal(b.health,92.5)
});
