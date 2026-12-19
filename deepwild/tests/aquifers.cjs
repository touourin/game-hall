// Check the actual connected liquid cells, not just the survey labels.
'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const env={};
env.window=env;
const scripts=['liquid','gas','thermal','world','expedition','survey'].map(name=>
 fs.readFileSync(__dirname+'/../'+name+'.js','utf8')).join('\n;\n');
const Expedition=vm.runInNewContext(scripts+'\n;Expedition',env);
const {Geology,Liquid,Survey}=env;
const index=(w,p)=>p.y*w.w+p.x;

function pool(w,start){
 const cells=new Set([start]);
 for(const i of cells)for(const j of [i-w.w,i+w.w,i-1,i+1]){
  if(w.water[j]&&Math.abs(i%w.w-j%w.w)<=1)cells.add(j)
 }
 return cells
}

test('the planet and seed reproduce the same deposits without refilling a saved pool',()=>{
 const a=Expedition.make(717,1),b=Expedition.make(717,1);
 assert.deepEqual(a.pools,b.pools);
 assert.deepEqual(a.water,b.water);
 assert.deepEqual(a.liquid,b.liquid);
 assert.notDeepEqual(a.pools,Expedition.make(717,2).pools);
 const i=index(a,a.reservoir);
 Liquid.set(a,i,'oil',3);
 const restored=JSON.parse(JSON.stringify(a));
 Geology.refreshAir(restored);
 assert.equal(Liquid.amount(restored,i,'oil'),3);
 assert(Liquid.valid(restored));
 delete restored.liquid;
 delete restored.pools;
 Geology.refreshAir(restored);
 assert.equal(Liquid.amount(restored,i,'water'),3);
 assert.equal(restored.pools,undefined);
});

test('the landing pool is fresh and all five liquids occur in separate surveyed or remote basins',()=>{
 const molten=[];
 for(let planet=0;planet<3;planet++){
  const shapes=new Set(),sizes=new Set(),counts=new Set(),near=new Set();
  let lava=0;
  for(let seed=1;seed<=12;seed++){
   const w=Expedition.make(seed,planet),survey={seen:new Uint8Array(w.water.length)};
   Survey.reveal(w,survey,new Set());
   assert(Liquid.valid(w));
   const used=pool(w,40*w.w+104),kinds=new Set(),visible=[];
   for(const i of used)assert.equal(Liquid.kind(w,i),'water');
   for(const p of w.pools){
    const i=index(w,p),kind=Liquid.kind(w,i),cells=pool(w,i);
    assert(kind);
    kinds.add(kind);
    for(const j of cells){
     assert(!used.has(j)&&!w.tiles[j]&&!w.gas[j]);
     assert.equal(Liquid.amount(w,j,kind),8);
     used.add(j)
    }
    if(p.y>=74&&kind==='lava')lava++;
    if(survey.seen[i]){
     visible.push([p.x,p.y,cells.size]);
     sizes.add(cells.size);
     near.add(kind)
    }
   }
   assert.deepEqual(kinds,new Set(Liquid.keys));
   assert.equal(used.size,w.water.filter(Boolean).length);
   assert(visible.length>=2);
   assert(w.pools.some(p=>index(w,p)===index(w,w.reservoir)));
   shapes.add(JSON.stringify(visible));counts.add(w.pools.length)
  }
  assert.equal(shapes.size,12);
  assert(sizes.size>=4&&counts.size>=2);
  assert(near.has('brine')&&near.has('sewage')&&near.has('oil'));
  molten.push(lava)
 }
 assert(molten[1]>molten[0]&&molten[0]>molten[2]);
});

test('breaking a natural rock seal releases the actual trapped fluid',()=>{
 const w=Expedition.make(1455,0);
 for(const kind of ['brine','sewage','oil','lava']){
  const p=w.pools.find(p=>p.y>=41&&Liquid.kind(w,index(w,p))===kind);
  const bottom=Math.max(...pool(w,index(w,p))),hole=bottom+w.w;
  assert(w.tiles[hole]&&!w.water[hole]);
  const volume=()=>w.water.reduce((sum,n,i)=>sum+(n?Liquid.amount(w,i,kind):0),0);
  const before=volume();
  w.tiles[hole]=0;
  Geology.step(w);
  assert.equal(Liquid.kind(w,hole),kind);
  assert.equal(volume(),before);
  assert(Liquid.valid(w))
 }
});
