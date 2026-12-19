'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const scope={};scope.window=scope;
const modules=['liquid','gas','thermal'];
const {Gas,Liquid,Thermal}=vm.runInNewContext(
 modules.map(k=>fs.readFileSync(__dirname+'/../'+k+'.js','utf8')).join('\n;\n')+
 '\n;({Gas,Liquid,Thermal})',scope);

// Two sealed cells share just one face. Stop before boiling or freezing.
function pair(a=0,b=0){
 return {w:2,h:1,surface:[0,0],tiles:[a,b],water:[0,0],gas:[0,0],temp:[10000,2000],heatTick:0}
}
function conduct(w){
 for(let i=0;i<3;i++)Thermal.step(w)
}

test('the guide rates match each solid, liquid and gas, including compressed gas',()=>{
 const w=pair();
 function check(category,key){
  const rate=Thermal.materialRate(category,key);
  assert.ok(rate>0&&rate<=Thermal.capacity(w,0)/4,category+' '+key);
  assert.equal(Thermal.conductivity(w,0),rate)
 }
 for(let id=1;id<=11;id++){
  w.tiles[0]=id;
  check('rock',String(id))
 }
 w.tiles[0]=9;w.insulation={0:1};
 check('rock','insulated');
 for(const key of ['boulder','crystal'])assert.equal(Thermal.materialRate('rock',key),null);
 w.tiles[0]=0;
 for(const key of Liquid.keys){
  Liquid.set(w,0,key,8);
  check('liquid',key)
 }
 Liquid.set(w,0,'water',0);
 check('gas','vacuum');
 for(const [index,key] of Gas.species.entries()){
  for(const n of [100,140]){
   w.gas[0]=Gas.add(0,index,n);
   check('gas',key)
  }
 }
});

test('copper conducts faster than stone and coal, and an insulated wall limits contact',()=>{
 function through(a,b,insulated=false){
  const w=pair(a,b);
  if(insulated)w.insulation={1:1};
  conduct(w);
  const lost=(10000-w.temp[0])*Thermal.capacity(w,0);
  const gained=(w.temp[1]-2000)*Thermal.capacity(w,1);
  assert.ok(gained>0&&Math.abs(lost-gained)<=12);
  return gained
 }
 const copper=through(4,4),stone=through(2,2);
 assert.ok(copper>stone&&stone>through(3,3));
 assert.equal(through(4,2),stone);
 assert.equal(through(2,4),stone);
 assert.ok(through(4,9)>20*through(4,9,true))
});

test('mixtures use amounts, preserve old gas formats and update as cells drain',()=>{
 const w=pair();
 const rate=Thermal.materialRate;
 const check=expected=>assert.ok(Math.abs(Thermal.conductivity(w,0)-expected)<1e-12);
 const gas=(rate('gas','oxygen')+3*rate('gas','carbon'))/4;
 for(const v of [Gas.pack(25,75),[25,75,0,0,0,0,0,0],Gas.pack(50,150)]){
  w.gas[0]=v;
  check(gas)
 }
 Liquid.set(w,0,'water',3);
 Liquid.change(w,0,'oil',1);
 check((3*rate('liquid','water')+rate('liquid','oil'))/4);
 Liquid.transfer(w,0,1,1,'oil');
 check(rate('liquid','water'));
 Liquid.transfer(w,0,1,3,'water');
 check(gas)
});
