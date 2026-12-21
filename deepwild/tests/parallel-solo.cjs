// Run the browser simulation with two founding residents and the actual planner.
'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs'),vm=require('node:vm');
const modules=['liquid','gas','thermal','heat','ducts','plumbing','power','world','paths','rooms','game','husbandry',
 'expedition','residents','ore','colony','vision','survey','decisions'];
const source=modules.map(k=>fs.readFileSync(__dirname+'/../'+k+'.js','utf8')).join('\n;\n');
function scenario(body){
 const noop=()=>{},env={assert,visible:new Set(),redrawMap:false,Sound:{play:noop,scene:noop},
  startUI:noop,localStorage:{setItem:noop}};
 env.window=env;
 vm.runInNewContext(source+'\n;('+setup.toString()+')('+body.toString()+')',env)
}
function setup(body){
 const start=(founders=[0,3])=>{newGame(900012,false,founders,0);reveal()};
 const mark=(key,x,y,end=x)=>Colony.assign(key,{x,y},{x:end,y});
 const run=n=>{for(let i=0;i<n;i++)tick(1/60)};
 const finish=()=>{
  for(let i=0;i<900&&s.colony.orders.length;i++)tick(1/60);
  assert.equal(s.colony.orders.length,0,Colony.obstacle)
 };
 body({start,mark,run,finish})
}

test('both founders take different beds on the first tick ahead of automatic stocking',()=>scenario(({start,mark,run,finish})=>{
 start();
 const wood=s.inv.wood;
 assert(s.colony.auto);
 assert(mark('bed',108,39)&&mark('bed',110,39));
 run(1);
 const [a,b]=Colony.active;
 assert(a.job?.plan==='bed'&&b.job?.plan==='bed'&&a.job!==b.job);
 run(120);
 assert(a.progress>0&&b.progress>0);
 assert.equal(s.inv.wood,wood);
 finish();
 assert.equal(s.inv.wood,wood-6);
 assert.equal(at(108,39).kind,'bed');
 assert.equal(at(110,39).kind,'bed')
}));

test('only one site can reserve the last stone and cancelling it frees the material',()=>scenario(({start,mark,run,finish})=>{
 start();
 Colony.setOption('auto',false);
 s.inv.stone=1;
 assert.equal(mark('wall',108,37,109),2);
 assert(mark('priority',109,37));
 run(1);
 const [queued,building]=s.colony.orders;
 assert.equal(Colony.active.filter(r=>r.job).length,1);
 assert(Colony.claimed(building));
 assert.equal(Colony.diagnostics()(queued),'材料已分给其他工单');
 assert.equal(s.inv.stone,1);
 assert(mark('erase',109,37));
 finish();
 assert.equal(s.inv.stone,0);
 assert.equal(block(109,37),0);
 assert.equal(block(108,37),9)
}));

test('simultaneous pipe, duct and wire builders share a single bundle per layer',()=>scenario(({start,mark,run,finish})=>{
 start();
 Colony.setOption('auto',false);
 s.foundry=true;
 for(const [key,material,amount] of [['pipe','stone',8],['duct','stone',8],['wire','copper',12]]){
  s.inv[material]=1;
  assert.equal(mark(key,107,39,110),4);
  run(1);
  assert(Colony.active.every(r=>r.job?.plan===key));
  assert.equal(s.inv[material],1);
  finish();
  assert.equal(s.inv[material],0);
  assert.equal(spareParts(key),amount-4)
 }
}));
