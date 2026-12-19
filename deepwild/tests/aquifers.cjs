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
const {Gas,Geology,Liquid,Survey,Thermal}=env;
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
 const cryo=a.pools.find(p=>Liquid.kind(a,index(a,p))==='lhydrogen');
 const floor=Math.max(...pool(a,index(a,cryo)))+a.w;
 assert(a.tiles[floor]&&a.temp[floor]<-25000);
 a.temp[floor]+=850;
 const restored=JSON.parse(JSON.stringify(a));
 Geology.refreshAir(restored);
 assert.equal(restored.temp[floor],a.temp[floor]);
 assert.equal(Liquid.amount(restored,i,'oil'),3);
 assert(Liquid.valid(restored));
 delete restored.liquid;
 delete restored.pools;
 Geology.refreshAir(restored);
 assert.equal(Liquid.amount(restored,i,'water'),3);
 assert.equal(restored.pools,undefined);
});

test('the landing pool is fresh and all nine liquids occur in separate surveyed or remote basins',()=>{
 const molten=[],cold=[],metals=[],scanned=new Set();
 for(let planet=0;planet<3;planet++){
  const shapes=new Set(),sizes=new Set(),counts=new Set(),near=new Set();
  let lava=0,cryogens=0,metal=0;
  for(let seed=1;seed<=12;seed++){
   const w=Expedition.make(seed,planet),survey={seen:new Uint8Array(w.water.length)};
   Survey.reveal(w,survey,new Set());
   assert(Liquid.valid(w)&&Thermal.valid(w));
   const used=pool(w,40*w.w+104),kinds=new Set(),visible=[];
   for(const i of used)assert.equal(Liquid.kind(w,i),'water');
   for(const p of w.pools){
    const i=index(w,p),kind=Liquid.kind(w,i),cells=pool(w,i);
    assert(kind);
    const initial=Liquid.types[kind].initial;
    kinds.add(kind);
    for(const j of cells){
     assert(!used.has(j)&&!w.tiles[j]&&!w.gas[j]);
     assert.equal(Liquid.amount(w,j,kind),8);
     if(initial!==undefined)assert.equal(Thermal.at(w,j),initial);
     used.add(j)
    }
    if(p.y>=74&&kind==='lava')lava++;
    if(kind==='lhydrogen'||kind==='lox')cryogens++;
    if(kind==='metal')metal++;
    if(survey.seen[i]){
     visible.push([p.x,p.y,cells.size]);
     sizes.add(cells.size);
     scanned.add(kind);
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
  molten.push(lava);cold.push(cryogens);metals.push(metal)
 }
 assert.deepEqual(scanned,new Set(Liquid.keys));
 assert(molten[1]>molten[0]&&molten[0]>molten[2]);
 assert(cold[2]>Math.max(cold[0],cold[1]));
 assert(metals[1]>Math.max(metals[0],metals[2]));
});

test('breaking a natural rock seal releases the actual trapped fluid',()=>{
 const w=Expedition.make(1455,0);
 for(const kind of Liquid.keys.filter(k=>k!=='water')){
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

test('small cryogenic seams stay usable behind rock while the landing stays temperate',()=>{
 // A three-cell hydrogen seam in survey range and larger, deeper cold pools.
 const w=Expedition.make(26,0);
 const seam=w.pools.find(p=>p.y<40&&Liquid.kind(w,index(w,p))==='lhydrogen');
 const cells=pool(w,index(w,seam));
 assert.equal(cells.size,3);
 const landing=index(w,w.landing);
 for(let t=0;t<180*6;t++){
  Geology.step(w);Gas.step(w);Thermal.step(w);
  if(t%6===5)assert(!Thermal.unsafe(w,landing)&&Gas.breathable(w,landing));
 }
 for(const i of cells)assert.equal(Liquid.amount(w,i,'lhydrogen'),8);
 for(const kind of ['lhydrogen','lox','metal']){
  const p=w.pools.find(p=>p.y>=40&&Liquid.kind(w,index(w,p))===kind);
  const t=Thermal.at(w,index(w,p));
  assert(kind==='metal'?t>650:t<(kind==='lox'?-183:-253));
 }
 assert(Thermal.valid(w)&&Liquid.valid(w));
});
