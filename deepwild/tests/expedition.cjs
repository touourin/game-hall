// Test real headless solo inputs on all three planets without providing extra items.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
let env={assert,console,visible:new Set(),redrawMap:false};
env.window=env;
const noop=()=>{};
Object.assign(env,{startUI:noop,choose:noop,openPanel(k){assert.equal(k,'victory')},Sound:{scene:noop,play:noop},localStorage:{setItem:noop}});
const sim=['gas','ducts','plumbing','power','world','paths','rooms','game','expedition','residents','ore','colony','vision','survey','decisions'].map(k=>fs.readFileSync(__dirname+'/../'+k+'.js','utf8')).join('\n;\n');
vm.runInNewContext(sim+'\n;('+flight.toString()+')()',env);
function flight(){
 function run(seconds){
  for(let n=0;n<60*seconds;n++)tick(1/60);
  assert(!panel);
 }
 function order(k,x,y,u=x,v=y){assert(Colony.assign(k,{x,y},{x:u,y:v})>0)}
 function initialSurvey(){
  const index=(x,y)=>y*w.w+x;
  for(const [x,y] of [[97,41],[127,39],[123,44],[112,31],[110,28]]){
   assert.equal(s.seen[index(x,y)],1,'Missing survey data at '+x+','+y);
  }
  assert(w.water[index(97,41)]>0);
  assert(Geology.freshAir(w,127,39));
  assert.equal(block(123,44),0);
  assert(!Geology.freshAir(w,123,44));
  assert([3,4].includes(block(112,31)));
  assert(block(110,28));
  assert.match(Survey.readout(w,s,97,41),/水/);
  assert.match(Survey.readout(w,s,127,39),/氧/);
  assert.match(Survey.readout(w,s,123,44),/缺氧/);
  assert.match(Survey.readout(w,s,112,31),/铜|煤/);
  assert.equal(s.seen[index(72,77)],0);
  assert(!visible.has(index(72,77)));
  assert.match(Survey.readout(w,s,72,77),/未勘探|未知/);
  assert(!visible.has(index(127,39)),'Survey data must not grant sight through intact rock');
  assert.equal(w.springReached,false);
  assert.match(Expedition.lock((w.planet+1)%3),/氧泉|打通|连通/);
 }
 for(let id=0;id<3;id++)for(let person=0;person<6;person++){
  newGame(109+person,false,[person],id);
  reveal();
  assert.equal(s.colony.crew.length,1);
  assert.equal(s.colony.crew[0].look,person);
  assert(Geology.freshAir(w,112,39));
  assert(visible.has(121+39*224));
  initialSurvey();
  // The old fixed signal location is now inside the surveyed area.
  assert(s.seen.some((seen,i)=>!seen&&Survey.signal(w,s,i%w.w,Math.floor(i/w.w))),
    'A distant survey frontier should still provide a clue');
  assert.match(Survey.readout(w,s,121,39),/铜/);
  assert.equal(Colony.order('dig',112,40),0);
  assert.equal(Colony.order('dig',127,40),0);
  assert.equal(Colony.assign('dig',{x:72,y:77},{x:72,y:77}),0);
  const ceiling=block(110,28);
  order('dig',110,28);
  run(5);
  assert.equal(block(110,28),ceiling,'A distant order must wait for a reachable work site');
  const queued=s.colony.orders.find(j=>j.kind==='dig'&&j.x===110&&j.y===28);
  assert(queued&&!Colony.claimed(queued));
  order('erase',110,28);
  assert(Colony.starter());run(110);
  assert.equal(s.colony.orders.length,0,'Dormitory on '+id+' for '+person);
  assert.equal(Habitat.at(113,44)?.kind,'dorm');
  assert(Colony.recruit(1));
  assert.equal(s.colony.crew.length,2);
  newGame(109+person,false,[person],id);reveal();
  order('dig',121,38,122,39);run(24);
  assert.equal(w.springReached,true);assert(visible.has(127+w.w*39));assert(s.inv.copper>=6);
  order('bench',108,39);run(16);
  assert(s.foundry);
  let next=(id+1)%3;
  let inv=JSON.parse(JSON.stringify(s.inv));
  assert.equal(Expedition.travel(next),'');assert.equal(w.planet,next);
  assert.equal(s.inv.copper,inv.copper-4);
  assert.equal(s.inv.coal,inv.coal-2);
  initialSurvey();assert(!s.foundry);
  assert.equal(Expedition.travel(id),'');
  assert(at(108,39)?.kind==='bench');assert(s.seen[39*w.w+127]);
  assert.equal(w.springReached,true);
  assert.equal(s.inv.copper,inv.copper-4);
  newGame(109+person,false,[person],id);reveal();
  Colony.setOption('mining',true);run(32);
  assert(s.inv.copper>0);assert(block(112,40));
 }
 console.log('All three planets × six founders: initial survey, blocked work, excavation, beds, recruitment, mining, flight and return OK');
 // Finish the local objective before opening the second chamber. A survey
 // alone must not grant its reward, even after excavating half of the wall.
 newGame(883,false,[0,1],0);reveal();
 order('farm',115,39);order('dig',121,38,121,39);run(116);
 assert(w.fieldwork&&s.harvest>=1);
 assert(!block(121,39)&&block(122,39));
 assert.equal(w.springReached,false);assert(!w.seal);assert.equal(s.inv.flag,0);
 order('dig',122,38,122,39);run(18);
 assert(w.springReached&&w.seal);assert.equal(s.inv.flag,1);
 console.log('A surveyed but inaccessible oxygen chamber grants no early seal');
 // Drill through the roof of the lower pocket, then put the escaping fuel to use.
 newGame(883,false,[0],0);reveal();
 const atGas=y=>Gas.read(w,122+y*w.w);
 order('dig',121,38,122,39);run(17);
 order('bench',108,39);run(10);
 assert.equal(atGas(39).ch4,0);
 assert(atGas(43).ch4>atGas(45).ch4);
 order('ladder',122,40,122,42);run(14);
 assert(atGas(39).ch4>0&&atGas(45).co2>atGas(39).co2);
 order('gasgen',123,39);run(20);
 assert(at(123,39)?.kind==='gasgen'&&s.colony.power>0);
 assert(w.gas.every(Gas.valid));
 assert.deepEqual(JSON.parse(JSON.stringify(w.gas)),w.gas);
 console.log('Methane rises through excavated shaft and powers a generator');
 // Complete three surveys on one inventory, with no artificial resources or teleporting.
 newGame(883,false,[0,1],0);reveal();
 order('farm',115,39);order('bench',108,39);order('dig',121,37,122,39);
 order('ladder',116,40,116,41);order('dig',117,40,117,41);run(119);
 assert(w.seal&&s.harvest>=1);assert.equal(s.inv.flag,1);
 assert(workshopReady());
 assert.equal(Expedition.travel(1),'');
 order('dig',121,37,122,39);order('bench',108,39);order('dig',116,40,119,40);
 order('vent',115,39);order('mill',110,39);run(25);order('dig',123,40,126,40);run(44);
 assert(w.seal&&s.colony.power>=8);assert.equal(s.inv.flag,2);
 assert.equal(Expedition.travel(2),'');
 order('dig',121,38,122,39);order('ladder',116,40,116,41);
 order('kitchen',115,39);run(55);
 order('dig',123,40,126,40);run(40);
 assert(w.seal);assert.equal(Expedition.surveyed(),3);assert.equal(s.inv.flag,3);
 assert.equal(Expedition.travel(0),'');run(4);
 assert.equal(Expedition.surveyed(),3);assert.equal(s.inv.flag,3);
 console.log('All three survey rewards in a single co-op expedition and no duplicate seal on return');
 // Work up through the surveyed ceiling, then continue toward the surface.
 for(let pass=0;pass<7;pass++){
  Colony.assign('ladder',{x:110,y:39},{x:110,y:24});run(22)
 }
 assert.equal(at(110,24)?.kind,'ladder');
 Colony.assign('gather',{x:103,y:39},{x:109,y:39});
 order('camp',112,23);order('camp',114,39);run(50);
 assert(hasCamp()&&hasCamp(true));
 order('beacon',113,23);run(36);
 assert(s.won&&at(113,23)?.kind==='beacon');
 console.log('Ascent to the surface, two bases and beacon victory by resident orders OK');
}
