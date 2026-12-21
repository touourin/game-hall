// Play a complete rescue with one settler. The optional demo is captured
// before the last stone breaks, with the pump connected but switched off.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const noop=()=>{},env={assert,console,visible:new Set(),redrawMap:false,Sound:{play:noop,scene:noop},startUI:noop,choose:noop,localStorage:{setItem:noop}};
env.window=env;
const sources=['liquid','gas','thermal','heat','ducts','plumbing','power','world','paths','rooms','game','husbandry','expedition','survey','residents','ore','colony','vision','decisions'];
let code=sources.map(k=>fs.readFileSync(__dirname+'/../'+k+'.js','utf8')).join('\n;\n');
const scenario=vm.runInNewContext(code+'\n;('+rescue.toString()+')()',env);
if(process.argv.includes('--demo'))fs.writeFileSync(__dirname+'/../水利演练.json',scenario);
function rescue(){
 // A western reservoir reaches the coal seam; a lower cavern can serve as the cistern.
 newGame(1455,false,[0],0);reveal();
 const index=(x,y)=>w.w*y+x;
 // Remote steam pockets now condense as the world runs. Count the same
 // water in all phases, in twelfths, while retaining the local flood checks.
 const held=()=>Object.keys(w.pipeContents||{}).length;
 const volume=()=>12*(held()+w.water.reduce((a,b)=>a+b,0)+Object.values(w.ice||{}).reduce((a,b)=>a+b,0))+
  w.gas.reduce((n,v)=>n+Gas.amount(v,6),0);
 const total=volume();
 const run=n=>{for(let i=0;i<n*60;i++)tick(1/60);assert.equal(volume(),total)};
 const order=(key,x,y,u=x,v=y)=>assert.equal(Decisions.apply({type:'assign',key,from:{x,y},to:{x:u,y:v}}),'');
 function build(...args){
  order(...args);
  for(let n=0;n<60*50&&s.colony.orders.length;n++)tick(1/60);
  assert.equal(s.colony.orders.length,0,'unresolved '+args.join(' '));
  assert.equal(volume(),total)
 }
 const control=(value)=>assert.equal(Decisions.apply({type:'pump',x:107,y:39,key:'closed',value}),'');
 build('dig',121,38,122,39);
 build('bench',108,39);
 build('ladder',122,40,122,42);
 build('dig',123,40,126,40);
 build('ladder',109,35,109,39);
 build('wall',110,33);
 order('door',110,39);build('wall',110,34,110,37);
 build('wall',118,39);
 order('pump',107,39);build('outlet',122,38);
 control(true);
 build('pipe',107,39,122,38);
 assert.equal(Object.keys(w.pipes).length,15);
 assert(Plumbing.valid(w));
 assert.equal(at(109,38).kind,'ladder');
 assert.equal(at(110,39).kind,'door');
 assert.equal(Habitat.benefit(108,39),'shop');
 const pump=at(107,39),out=at(122,38);
 assert.equal(pump.fuel,120);
 assert(w.water[index(97,39)]&&!w.water[index(108,39)]);
 order('dig',101,38,102,39);
 for(let i=0;i<60*25&&s.colony.orders.length>1;i++)tick(1/60);
 assert.equal(s.colony.orders.length,1);
 const example=JSON.stringify(s);
 run(12);
 assert(w.water[index(108,39)]>=5);
 assert.equal(Habitat.at(108,39).flooded,true);
 assert.equal(Habitat.benefit(108,39),null);
 assert(!at(108,39).active);
 assert.equal(pump.fuel,120);
 assert(w.water[index(117,39)]>0&&!w.water[index(119,39)]);
 assert.equal(w.water[index(122,45)],0);
 console.log('West breach flooded the workshop and passed the door. The stone sill kept the cistern dry.');
 control(false);run(7);
 assert(pump.active&&pump.sent===out.sent+held()&&w.water[index(122,45)]>0);
 assert.equal(Decisions.apply({type:'pump',key:'fuel',x:107,y:39}),'');
 assert(pump.fuel>120);
 control(true);const before=pump.sent;run(2);assert.equal(pump.sent,before);
 build('unpipe',109,38);
 assert.equal(at(109,38).kind,'ladder');
 control(false);run(1);assert.equal(pump.state,'unlinked');
 assert.equal(pump.sent,before);
 build('pipe',109,38);run(37);
 // One drop was released into the room when the worker removed a full segment.
 assert(pump.sent===out.sent+held()+1&&pump.sent>=190);
 assert(!w.water[index(108,39)]&&w.water[index(122,45)]===8);
 assert(at(108,39).active&&Habitat.benefit(108,39)==='shop');
 assert.equal(pump.state,'empty');
 assert(!s.colony.crew.some(a=>!a.air));
 console.log('Pipe repair, manual refueling, pump controls, room recovery and conserved '+total+' water twelfths. Delivered '+out.sent+'.');
 return example
}
