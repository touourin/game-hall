const assert=require('node:assert/strict');
global.window={}; require('../world.js');
const {generate,step,freshAir,refreshAir}=window.Geology;
const before=performance.now(), counts=[], fails={};
function check(cond,k,detail='') {
 if(!cond) {
   fails[k]??={count:0,seeds:[]}; const f=fails[k]; if(f.count<3) f.seeds.push([seed,detail]);f.count++;
 }
}
let seed=0, samples=Number(process.argv[2]||512), maxY=-1,minY=1e4;
for(let n=0;n<samples;n++) {
  seed=n % 2 === 0 ? n : Math.imul(n,2654435761)>>>0;
  const g=generate(seed),{w,h,tiles,water,props,surface}=g;
  const start=water.slice();
  const k=(x,y)=>y*w+x;
  const p=new Set();
  check(surface.length===w && tiles.length===w*h && water.length===w*h, 'dims');
  check(surface.slice(105,120).every(x=>x===24),'spawn');
  check(props.filter(a=>a.kind==='relic').length===3,'relic count');
  const minerals=Array(11).fill(0);
  for(let x=0; x<w; ++x) {
    maxY=Math.max(maxY,surface[x]); minY=Math.min(minY,surface[x]);
    check(!x || Math.abs(surface[x]-surface[x-1])<=2,'slope');
    for(let y=0; y<h; ++y) {
      const i=k(x,y);
      if(tiles[i] && water[i])check(false,'solid water',[x,y]);
      if(tiles[i]===7 && x>0 && x<w-1 && y!==h-1)check(false,'bedrock interior');
      if(!tiles[i] && y===h-1)check(false,'hole in bedrock');
      if(tiles[i] && y<surface[x])check(false,'floating ground',[x,y]);
      if(tiles[i])minerals[tiles[i]]++;
    }
  }
  for(const a of props) {
    const i=k(a.x,a.y);check(!tiles[i] && !water[i] && tiles[i+w], 'invalid prop',a); check(!p.has(i),'duplicate prop',a);p.add(i);
    check(a.kind!=='tree'||Math.abs(a.x-112)>=3,'tree spawn');
  }
  check(tiles[k(109,28)]===4||tiles[k(115,28)]===4,'near copper');
  check(tiles[k(108,27)]===3||tiles[k(116,27)]===3,'near coal');
  counts.push(minerals);
  step(g);
  for(let i=0;i<w*h;i++)if(start[i]!==water[i]) {check(false,'first flow',[i%w,(i/w)|0]);break}
}
console.log('samples',samples,'ms',Math.round(performance.now()-before),'range',minY,maxY);
console.log('min count',counts[0].map((_,i)=>Math.min(...counts.map(c=>c[i]))));
console.log(JSON.stringify(fails));
const g=generate(1982), start=performance.now();for(let i=0;i<1800;i++)step(g);
console.log('ms per step',(performance.now()-start)/1800);
if(Object.keys(fails).length)process.exitCode=1;
const filled=generate(1982);
assert.deepEqual(filled,generate(1982));
const cloned=JSON.parse(JSON.stringify(filled));
assert.equal(freshAir(cloned,112,23),true);
assert.deepEqual(cloned,filled);
const synthetic=()=>{
 const w=36,h=40, tiles=Array(w*h).fill(2),water=Array(w*h).fill(0);
 tiles.fill(0,0,w*5);
 return {w,h,tiles,water,surface:Array(w).fill(5)};
};
{
 const q=synthetic(),j=(x,y)=>y*q.w+x;
 for(let y=5;y<q.h-1;y++)q.tiles[j(18,y)]=0;
 assert(freshAir(q,18,18));assert(!freshAir(q,18,19));
 q.tiles[j(18,9)]=9;
 step(q);
 assert(freshAir(q,18,8));assert(!freshAir(q,18,10));
 const filter={kind:'vent',x:18,y:27,active:true};
 refreshAir(q,[filter]);
 assert(freshAir(q,18,18));assert(!freshAir(q,18,17));assert(freshAir(q,18,36));assert(!freshAir(q,18,37));
 q.water[j(18,22)]=6;
 refreshAir(q,[filter]);assert(!freshAir(q,18,21));assert(!freshAir(q,18,22));
 q.water[j(18,22)]=5;
 refreshAir(q,[filter]);assert(freshAir(q,18,21));
 filter.active=false;refreshAir(q,[filter]);assert(!freshAir(q,18,27));
}
{
 const q=synthetic(),j=(x,y)=>y*q.w+x;
 const sum=()=>q.water.reduce((a,b)=>a+b);
 for(let y=10;y<=15;y++)for(let x=7;x<=21;x++) {
   q.tiles[j(x,y)]=0;
   q.water[j(x,y)]=8;
 }
 for(let y=16;y<=23;y++)q.tiles[j(14,y)]=0;
 for(let x=2;x<32;x++)q.tiles[j(x,24)]=0;
 const before=sum();
 for(let t=0;t<40;t++) {
   step(q);assert.equal(sum(),before);assert(q.water.every((v,i)=>v>=0&&v<=8&&(!v||!q.tiles[i])));
 }
 assert(q.water[j(12,24)]>0);assert(q.water[j(16,24)]>0);
 const save=JSON.parse(JSON.stringify(q));
 q.tiles[j(14,16)]=0;
 const pump={kind:'pump',x:14,y:20,active:true};
 for(let t=0;t<20;t++) {step(q,[pump]);step(save,[pump]);}
 assert.deepEqual(q,save);assert(sum()<before);
}
{
 const q=synthetic(),j=(x,y)=>y*q.w+x;
 const pump={kind:'pump',x:15,y:15,active:true};
 q.tiles[j(15,15)]=0;q.tiles[j(17,15)]=0;q.water[j(17,15)]=8;
 step(q,[pump]);assert.equal(q.water[j(17,15)],8);
 q.tiles[j(16,15)]=0;
 step(q,[pump]);assert.equal(q.water[j(17,15)],0);
}
console.log('Air, water conservation, pump, deterministic generation & save/load OK');
