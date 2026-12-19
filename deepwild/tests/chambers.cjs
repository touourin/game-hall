// Inspect connected spaces in the finished map instead of trusting the generator's labels.
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const context={};
context.window=context;
const scripts=['liquid','gas','thermal','world','paths','expedition','survey'].map(file=>
 fs.readFileSync(__dirname+'/../'+file+'.js','utf8')).join('\n;\n');
const Expedition=vm.runInNewContext(scripts+'\n;Expedition',context);
const {Gas,Geology,CrewPaths,Survey}=context;
const index=(w,p)=>p.y*w.w+p.x;

function room(w,point){
 const cells=new Set([index(w,point)]);
 for(const i of cells){
  assert(!w.tiles[i]&&w.water[i]<6);
  for(const j of [i-1,i+1,i-w.w,i+w.w]){
   if(j>=0&&j<w.tiles.length&&Math.abs(j%w.w-i%w.w)<=1&&!w.tiles[j]&&w.water[j]<6)cells.add(j);
  }
 }
 return cells
}

function checkDeposits(w){
 for(const [k,name] of Gas.species.entries()){
  assert(w.pockets.some(p=>Gas.amount(w.gas[index(w,p)],k)>=65),'missing natural '+name)
 }
 for(const p of [w.landing,w.springs[0]])for(const i of room(w,p)){
  const v=Gas.read(w,i);
  assert.equal(v.h2s,0);
  assert.equal(v.nh3,0)
 }
}

test('same seed and planet reproduce all caves, and restoring does not reset the air',()=>{
 const a=Expedition.make(717,1),b=Expedition.make(717,1);
 assert.deepEqual(a,b);
 assert.notDeepEqual(a.pockets,Expedition.make(717,0).pockets);
 const vectors=a.gas.filter(Array.isArray);
 assert(vectors.length>0);
 assert.equal(new Set(vectors).size,vectors.length,'one gas vector per cell');
 Gas.step(a);
 const restored=JSON.parse(JSON.stringify(a));
 Geology.refreshAir(restored,[]);
 assert.equal(JSON.stringify(restored),JSON.stringify(a));
});

test('nearby and deep chambers change shape, position and contents on every planet',()=>{
 const compressed=new Set();
 for(let id=0;id<3;id++){
  const shapes=new Set(),water=new Set(),springs=new Set(),sides=new Set(),near=new Set(),deep=new Set();
  for(let seed=1;seed<=12;seed++){
   const w=Expedition.make(seed,id),source=w.springs[0];
   assert(w.gas.every(Gas.valid));
   checkDeposits(w);
   assert(w.water[index(w,w.reservoir)]>=6);
   water.add(JSON.stringify(w.reservoir));
   springs.add(source.x);sides.add(w.springSide);
   const s={seen:new Uint8Array(w.tiles.length)};
   Survey.reveal(w,s,new Set());
   const used=new Set(),survey=[];
   for(const p of w.pockets){
    const cells=room(w,p),types=new Set();
    assert(!cells.has(index(w,w.landing))&&!cells.has(index(w,source)));
    for(const i of cells){
     assert(!used.has(i),'only one label per sealed chamber');
     used.add(i);types.add(Gas.kind(w,i))
    }
    const i=index(w,p),gas=Gas.kind(w,i),pressure=Gas.volume(w.gas[i])>100;
    if(pressure)compressed.add(gas);
    const type=pressure?'pressure':types.size>1?'mixed':gas;
    if(s.seen[i]){
     survey.push([p.x,p.y,cells.size]);
     near.add(type)
    }
    if(p.y>=60)deep.add(type)
   }
   assert(survey.length>=2);
   shapes.add(JSON.stringify(survey))
  }
  assert.deepEqual(sides,new Set([-1,1]));
  assert(shapes.size===12&&water.size>=4&&springs.size>=4);
  assert(near.size>=8,'the initial survey should vary');
  for(const name of ['nitrogen','sulfide','ammonia'])assert(near.has(name));
  assert.deepEqual(deep,new Set([...Object.keys(Gas.types),'pressure','mixed']));
 }
 assert(compressed.size>=4,'high pressure is not tied to one gas')
});

test('even when caves join, the remaining chambers supply each gas',()=>{
 for(const seed of [53,356]){
  const w=Expedition.make(seed,2);
  assert(w.pockets.length<Gas.species.length+4);
  checkDeposits(w)
 }
});

test('the spring stays isolated until dug and has two breathable cells along either approach',()=>{
 // The western seam on seed 438 lies directly above a potential gas cavity.
 for(let id=0;id<3;id++)for(const seed of [109,110,111,112,113,114,438]){
  const w=Expedition.make(seed,id),source=w.springs[0];
  const s={seen:new Uint8Array(w.tiles.length)};
  Survey.reveal(w,s,new Set());
  assert.equal(w.springReached,false);
  assert(s.seen[index(w,source)]&&s.seen[index(w,w.reservoir)]);
  const safe=x=>{
   assert(CrewPaths.standable(w,[],x,39,{safe:true}));
   assert(Geology.freshAir(w,x,39))
  };
  for(let t=0;t<8;t++)Gas.step(w);
  for(let x=103;x<=120;x++)safe(x);
  safe(source.x);
  const seam=w.springSide===-1?[102,101]:[121,122];
  for(let x of seam)for(let y of [38,39]){
   const i=y*w.w+x;
   assert(w.tiles[i]&&s.seen[i]);
   w.tiles[i]=0
  }
  Survey.reveal(w,s,new Set());
  assert.equal(w.springReached,true);
  for(let t=0;t<16;t++)Gas.step(w);
  for(let x=Math.min(source.x,103);x<=Math.max(source.x,120);x++)safe(x)
 }
});
