'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');

const files=['liquid','gas','thermal','heat','ducts','plumbing','power','world','expedition'];
const code=files.map(name=>readFileSync(__dirname+'/../'+name+'.js','utf8')).join('\n;\n');
const env={};env.window=env;
const {Geology,Expedition}=vm.runInNewContext(code+'\n;({Geology,Expedition})',env);
const wild=p=>['tree','berry','mushroom','fern'].includes(p.kind);

test('wild vegetation is sparse above and below ground, with the original valley supplies intact',()=>{
 let surface=0,cave=0;
 for(let seed=0;seed<40;seed++){
  const w=Geology.generate(seed,{valleyTrails:false});
  const plants=w.props.filter(wild);
  const start=plants.filter(p=>Math.abs(p.x-w.spawn)<=8&&p.y<w.surface[p.x]);
  assert.deepEqual(Array.from(start,p=>p.kind),['tree','tree','berry','tree','berry','fern']);
  for(const p of plants){
   if(p.y<w.surface[p.x]){
    if(Math.abs(p.x-w.spawn)>12)surface++
   }else cave++
  }
 }
 // Across these 40 seeds the unthinned map has about 3,000 surface and
 // 3,700 cave plants. Check both layers so a cut to just one cannot pass.
 assert.ok(surface>850&&surface<1250,surface);
 assert.ok(cave>1050&&cave<1550,cave)
});

test('each planet preserves timber for four beds, the berry bush and the spring-side tree',()=>{
 let mushrooms=0;
 for(let planet=0;planet<3;planet++)for(let seed=0;seed<8;seed++){
  const w=Expedition.make(seed,planet),plants=w.props.filter(p=>p.alien&&wild(p));
  const at=x=>plants.find(p=>p.x===x&&p.y===39)?.kind;
  assert.equal(at(106),'tree');
  assert.equal(at(119),'tree');
  assert.equal(at(117),'berry');
  assert.equal(at(w.springSide===1?124:w.w-1-124),'tree');
  for(const p of plants)if(p.kind==='mushroom'){
   mushrooms++;
   assert.ok(Geology.wildPlant(w,p.x,p.y))
  }
 }
 assert.ok(mushrooms>0&&mushrooms<32,mushrooms)
});

test('wild regrowth rolls once per retry, with at most 90 extra seconds and stable reloads',()=>{
 const counts=[0,0,0,0];
 for(let seed=0;seed<4096;seed++){
  const w={seed,w:224},p={kind:'tree',x:106,y:39,alien:true};
  const delay=Geology.regrowthDelay(w,p);
  const extra=delay-95;
  assert.ok([0,30,60,90].includes(extra));
  counts[extra/30]++;
  assert.equal(Geology.regrowthDelay({...w},{...p}),delay);
  for(const kind of ['tree','berry','mushroom'])for(const alien of [true,false]){
   const expected=kind==='tree'?(alien?95:420):(alien?120:170);
   assert.equal(Geology.regrowthDelay(w,{...p,kind,alien}),expected+extra)
  }
 }
 let remaining=4096;
 for(const hits of counts.slice(0,3)){
  assert.ok(Math.abs(hits/remaining-.35)<.04,hits/remaining);
  remaining-=hits
 }
 assert.equal(remaining,counts[3])
});
