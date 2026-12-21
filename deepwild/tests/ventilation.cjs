// Exercise real construction orders on a fresh planet and both ventilation circuits in the teaching map.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const noop=()=>{},env={assert,console,visible:new Set(),redrawMap:false,Sound:{play:noop,scene:noop},startUI:noop,choose:noop,localStorage:{setItem:noop},
 waterExample:JSON.parse(fs.readFileSync(__dirname+'/../水利演练.json','utf8'))};
env.window=env;
const sources=['liquid','gas','thermal','heat','ducts','plumbing','power','world','paths','rooms','game','husbandry','expedition','survey','residents','ore','colony','vision','decisions','gas-trial'];
const code=sources.map(k=>fs.readFileSync(__dirname+'/../'+k+'.js','utf8')).join('\n;\n');
vm.runInNewContext(code+'\n;('+test.toString()+')()',env);
function test(){
 const run=n=>{for(let k=0;k<60*n;k++)tick(1/60)};
 function order(key,x,y,u=x,v=y){assert.equal(Decisions.apply({type:'assign',key,from:{x,y},to:{x:u,y:v}}),'',key)}
 const control=(x,y,value)=>assert.equal(Decisions.apply({type:'gaspump',key:'closed',x,y,value}),'');
 const mode=(x,y,value)=>assert.equal(Decisions.apply({type:'gasmode',x,y,value}),'');
 const i=(x,y)=>y*w.w+x;
 const stored=check=>Object.entries(w.ductContents||{}).reduce((sum,[index,p])=>
  sum+(check(+index%w.w,Math.floor(+index/w.w))?Gas.volume(p.gas):0),0);
 // A dry vacuum pocket lies directly under the eastern wall on this map.
 newGame(6,false,[0],0);reveal();
 order('dig',121,38,122,39);run(18);
 order('bench',108,39);run(9);order('ladder',122,40,122,42);run(16);
 order('dig',123,40,126,40);run(13);
 // A filter can be inserted even if the segment is already a work order.
 order('gaspump',115,38);order('duct',115,38,122,43);
 order('gasfilter',118,38);order('gasout',122,43);
 run(35);
 assert.equal(s.colony.orders.length,0);assert.equal(Object.keys(w.ducts).length,10);
 assert(Ducts.valid(w,s.buildings));assert(at(115,38).sent>0);
 assert.equal(at(115,38).sent,at(122,43).sent+stored(()=>true));
 assert.equal(at(118,38).sent,at(122,43).sent+stored(x=>x>118));
 assert(Decisions.apply({type:'gasmode',x:118,y:38,value:'unsafe'}));
 assert(Decisions.apply({type:'gasmode',x:118,y:38,value:'rest'}));
 assert(Decisions.apply({type:'gasmode',x:115,y:38,value:'oxygen'}));
 for(const gas of ['nitrogen','sulfide','ammonia']){
  mode(118,38,gas);mode(122,43,gas);
  assert.equal(at(118,38).mode,gas);assert.equal(at(122,43).mode,gas);
  assert(Ducts.valid(w,s.buildings))
 }
 mode(118,38,'carbon');mode(122,43,'rest');
 order('unduct',122,40);run(10);
 assert.equal(at(122,40).kind,'ladder');assert.equal(at(115,38).state,'unlinked');
 const left=w.ductStock;
 order('duct',122,40);run(12);assert.equal(w.ductStock,left-1);assert(Ducts.has(w,122,40));
 const v=JSON.parse(JSON.stringify(s));
 assert(Ducts.valid(v.w,v.buildings));assert.equal(v.buildings.find(b=>b.kind==='gasfilter').mode,'carbon');
 v.w.ducts[i(108,39)]=9;assert(!Ducts.valid(v.w,v.buildings));
 console.log('Fresh planet: built by settler, installed filter on a planned line, repaired through ladder, saved and validated.');
 s=gasScenario();w=s.w;begin();reveal();
 const breathable=()=>Array.from({length:28},(_,n)=>Gas.breathable(w,i(120+n%7,36+(n/7|0)))).filter(Boolean).length;
 assert.equal(breathable(),0);assert.equal(at(103,39).fuel,120);assert(Ducts.valid(w,s.buildings));
 control(103,39,false);run(6);
 control(103,39,true);const sent=at(103,39).sent;
 run(3);assert.equal(at(103,39).sent,sent);
 control(103,39,false);run(20);
 assert.equal(breathable(),28);
 const supply=stored(x=>x<120);
 assert.equal(at(103,39).sent,at(120,39).sent+at(106,44).sent+supply);
 assert.equal(at(126,39).sent,at(122,44).sent+stored(x=>x>120));
 assert(at(106,44).sent>0&&at(122,44).sent>0);
 for(let y=42;y<=44;y++){
  for(let x=102;x<=107;x++)assert.equal(Gas.read(w,i(x,y)).o2,0);
  for(let x=120;x<=126;x++){
   const g=Gas.read(w,i(x,y));assert.equal(g.o2+g.ch4,0)
  }
 }
 assert(w.gas.every(Gas.valid));
 console.log('Scenario: 0 to 28 breathable cells; residuals have no oxygen, CO2 storage has no oxygen or methane.');
}
