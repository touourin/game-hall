// Run with node tests/gases.cjs. No world generator, vents, sky or game loop.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const context={};
context.window=context;
vm.runInNewContext(fs.readFileSync(__dirname+'/../gas.js','utf8'),context,{filename:'gas.js'});
const {Gas}=context;
const W=12,H=14, index=(x,y)=>y*W+x;
const oxygen=Gas.pack(100,0,0), vacuum=Gas.pack(0,0,0);
const gases=['o2','co2','ch4'];

function chamber(fill){
  const w={w:W,h:H,planet:0,phase:0,surface:Array(W).fill(0),landing:null,springs:[],
    tiles:Array(W*H).fill(2),gas:Array(W*H).fill(vacuum),water:Array(W*H).fill(0)};
  for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){
    const i=index(x,y);
    w.tiles[i]=0;
    w.gas[i]=fill(x,y);
  }
  return w;
}
function sample(w){
  const totals=[0,0,0], moments=[0,0,0];
  for(let i=0;i<w.gas.length;i++){
    const cell=Gas.read(w,i);
    for(let k=0;k<3;k++){
      const amount=cell[gases[k]];
      assert.ok(Number.isInteger(amount)&&amount>=0&&amount<=100,
        gases[k]+' out of range at '+i+': '+amount);
      if(w.tiles[i]||w.water[i]>=6)assert.equal(amount,0,'Gas entered a sealed cell '+i);
      totals[k]+=amount;
      moments[k]+=amount*Math.floor(i/W);
    }
  }
  return {totals,meanY:moments.map((m,k)=>m/totals[k])};
}
function evolve(w,count,actors=[]){
  const initial=sample(w).totals;
  let result;
  for(let n=0;n<count;n++){
    Gas.step(w,[],actors);
    result=sample(w);
    if(!actors.length)assert.deepEqual(result.totals,initial,'Gas lost or created at step '+(n+1));
  }
  return result;
}

// Partial pressure, mixed cells and pure gases must survive a save round trip.
for(const mixture of [[0,0,0],[100,0,0],[0,100,0],[0,0,100],[53,31,16],[4,7,13]]){
  const gas=Gas.pack(...mixture);
  assert.ok(Number.isInteger(gas));
  const w=chamber(()=>gas);
  const cell=Gas.read(JSON.parse(JSON.stringify(w)),index(3,5));
  assert.deepEqual(gases.map(k=>cell[k]),mixture);
}

// Start at full pressure everywhere. Buoyancy must exchange gases, not just
// diffuse into empty space. Larger depth means a lower position in the room.
const heavy=Gas.pack(0,100,0),light=Gas.pack(0,0,100),middle=(H-1)/2;
{
  const w=chamber((x,y)=>y<=3?heavy:oxygen);
  const [o2,co2]=evolve(w,240).meanY;
  assert.ok(co2>middle&&o2<middle,'CO₂ did not settle below the oxygen');
}
{
  const w=chamber((x,y)=>y>=H-4?light:oxygen);
  const [o2,,ch4]=evolve(w,240).meanY;
  assert.ok(ch4<middle&&o2>middle,'CH₄ did not rise above the oxygen');
}
{
  const w=chamber((x,y)=>y<=3?heavy:y>=H-4?light:oxygen);
  const [o2,co2,ch4]=evolve(w,320).meanY;
  assert.ok(ch4<o2&&o2<co2,'Expected CH₄, O₂, CO₂ from top to bottom');
}

// A pressure difference across a partition must not cause a leak. Open one
// cell in the very same world to exercise invalidation after excavation.
for(const barrier of ['wall',6,8]){
  const w=chamber(x=>x<6?Gas.pack(55,20,25):vacuum);
  for(let y=1;y<H-1;y++){
    if(barrier==='wall')w.tiles[index(6,y)]=9;
    else w.water[index(6,y)]=barrier;
  }
  function rightSide(){
    let total=0;
    for(let y=1;y<H-1;y++)for(let x=7;x<W-1;x++){
      const {o2,co2,ch4}=Gas.read(w,index(x,y));
      total+=o2+co2+ch4;
    }
    return total;
  }
  evolve(w,60);
  assert.equal(rightSide(),0,'Gas crossed a closed partition: '+barrier);
  const hole=index(6,7);
  w.tiles[hole]=0;w.water[hole]=0;
  evolve(w,80);
  assert.ok(rightSide()>0,'No pressure flow after opening the partition: '+barrier);
}

{
  const w=chamber(()=>oxygen);
  const [before]=evolve(w,20).totals;
  const [o2,co2,ch4]=evolve(w,40,[{x:6,y:7}]).totals;
  assert.ok(o2<before&&co2>0,'Breathing must consume O₂ and release CO₂');
  assert.equal(before-o2,co2,'Converted oxygen and CO₂ volumes differ');
  assert.equal(ch4,0);
  evolve(w,20);
}
console.log('Gas packing, buoyancy, closed-room conservation, wall and water seals, diffusion and respiration OK');
{
  const w=chamber(()=>Gas.pack(40,30,30));
  const [o2,co2,ch4]=evolve(w,120).meanY;
  assert(ch4<o2&&o2<co2);
}
{
  const w=chamber(()=>Gas.pack(30,40,30));
  const b={kind:'scrubber',x:4,y:4,active:true};
  const initial=sample(w).totals;
  Gas.step(w,[b],[]);
  const clean=sample(w).totals;
  assert(clean[1]<initial[1]&&clean[0]===initial[0]&&clean[2]===initial[2]);
  b.kind='farm';w.gasTick=5;
  Gas.step(w,[b],[]);
  assert.deepEqual(sample(w).totals,[clean[0]+1,clean[1]-1,clean[2]]);
  b.kind='gasgen';
  const grid={power:0,limit:1};
  Gas.step(w,[b],[],grid);
  assert.equal(grid.power,1);
  const used=sample(w).totals;
  assert.deepEqual(used,[clean[0]-1,clean[1],clean[2]-1]);
  Gas.step(w,[b],[],grid);
  assert.deepEqual(sample(w).totals,used);
  assert.equal(b.active,false);
  b.kind='vent';b.active=true;
  Gas.step(w,[b],[]);
  assert(sample(w).totals[0]>used[0]);
}
console.log('Mixed-gas stratification, scrubber, farm, methane generator, full battery and oxygen supply OK');
