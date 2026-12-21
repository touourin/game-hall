'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const modules=['liquid','gas','thermal','heat','ducts','plumbing','power','game'];
const source=modules.map(k=>fs.readFileSync(__dirname+'/../'+k+'.js','utf8')).join('\n;\n');

function clearing(){
 const rolls=[],math=Object.create(Math);
 math.random=()=>rolls.length?rolls.shift():.5;
 const env={Math:math,Sound:{play(){}},Colony:{planning:true}};
 env.window=env;
 const sim=vm.runInNewContext(source+'\n;('+setup.toString()+')()',env);
 return {...sim,rolls}
}
function setup(){
 w={w:224,h:114,tiles:Array(224*114).fill(0),water:Array(224*114).fill(0),
  surface:Array(224).fill(24),props:[],landing:{x:112,y:39}};
 s={p:{x:150.5,y:40},spawnIn:0,mobs:[],elapsed:130};
 return {s,w,spawn}
}

test('wolves and cave bats roll once per cooldown before any search for a spawn tile',()=>{
 for(const [y,kind] of [[24,'wolf'],[40,'bat']]){
  const {s,spawn,rolls}=clearing();
  s.p.y=y;
  let hits=0;
  for(let n=0;n<100;n++){
   s.spawnIn=0;
   rolls.push(.5,n/100);
   spawn();
   assert.equal(s.spawnIn,17);
   assert.equal(s.mobs.length,Number(n<25));
   if(s.mobs.length){
    hits++;
    assert.equal(s.mobs[0].kind,kind)
   }
   spawn();
   assert.ok(s.mobs.length<=1);
   s.mobs.length=0
  }
  assert.equal(hits,25)
 }
});

test('no ordinary wildlife at the pod, in daylight on the surface or on a protected landing tile',()=>{
 const {s,spawn,rolls}=clearing();
 s.p={x:114.5,y:40};
 rolls.push(0,0);
 spawn();assert.equal(rolls.length,2);
 s.p={x:124.5,y:24};s.elapsed=0;
 spawn();assert.equal(rolls.length,2);
 s.p.y=40;
 // The default roll places every candidate eight tiles to the left, inside the landing site.
 spawn();assert.equal(s.mobs.length,0);
 assert.ok(s.spawnIn>0)
});

test('the wildlife cooldown never suppresses a relic guardian',()=>{
 const {s,w,spawn}=clearing();
 s.spawnIn=50;
 w.props.push({x:149,y:39,kind:'relic',guard:true});
 spawn();spawn();
 assert.equal(s.mobs.length,1);
 assert.equal(s.mobs[0].kind,'golem')
});
