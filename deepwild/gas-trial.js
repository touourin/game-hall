// A standalone, replayable workshop exercise. Only the rock around the
// landing site changes. All gas movement goes through Gas and Ducts.
function gasScenario(){
 const z=JSON.parse(JSON.stringify(waterExample)),w=z.w,c=z.colony;
 const cell=(x,y)=>y*w.w+x;
 function tile(x,y,id,mix=0){
  const i=cell(x,y);
  w.tiles[i]=id;w.water[i]=0;w.gas[i]=mix;z.seen[i]=1
 }
 function room(x0,top,bottom,mix){
  top.forEach((y0,dx)=>{
   for(let y=y0;y<=bottom;y++)tile(x0+dx,y,0,mix)
  })
 }
 function place(kind,x,y,props={}){
  z.buildings.push({kind,x,y,active:false,age:0,fuel:null,cd:0,...props})
 }
 function duct(x,y){w.ducts[cell(x,y)]=0}
 z.buildings=[];z.mobs=[];z.elapsed=16;z.well=0;z.spawnIn=60;
 Object.assign(c,{orders:[],auto:false,mining:false,assist:false,demo:true,meals:3});
 Object.assign(c.crew[0],{x:110,y:39,dir:1,energy:100,food:100,air:100});
 Object.assign(z.p,{x:114.5,y:40,hp:100,food:100,air:100,cool:0,ifr:0});
 Object.assign(z.inv,{wood:12,stone:16,copper:10,food:20,coal:8});
 Object.assign(w,{pipes:{},pipeStock:0,ducts:{},ductFlow:{},ductStock:0,gasTick:0,
  springs:[{x:100,y:39}]});
 // Preserve the western lake, upper methane lens and deeper mineral strata.
 w.props=w.props.filter(o=>o.x<99||o.x>127||o.y<31||o.y>45);
 for(let x=99;x<=127;x++)for(let y=31;y<=46;y++){
  const id=w.tiles[cell(x,y)];
  tile(x,y,id>=1&&id<=4?id:((x*13+y*7)%9<3?1:2))
 }

 // The source spring replenishes oxygen, but cannot reach either outlet
 // without the pump. The lander has its own atmosphere behind solid walls.
 // Keep the source shallow enough for methane, which rises, to remain
 // within the intake while the player studies the idle pump.
 room(100,[36,36,37,37,37,37,36,36],39,Gas.pack(74,9,17));
 room(109,[34,33,32,32,32,33,33,34,34,35],39,Gas.pack(96,0,0));
 room(120,[36,36,36,36,36,36,36],39,Gas.pack(2,48,0));
 room(120,[42,42,42,42,42,42,42],44,0);
 room(102,[42,42,42,42,42,42],44,0);
 for(let y=35;y<=39;y++){
  tile(108,y,9);tile(119,y,9)
 }
 for(let x=120;x<=126;x++)tile(x,35,9);
 for(const x of [107,126])for(const y of [40,41])tile(x,y,9);
 w.props.push({kind:'tree',x:117,y:39,alien:true},{kind:'mushroom',x:116,y:39,alien:true});
 place('farm',109,39,{active:true,age:43});
 place('bench',122,39,{active:true});
 place('desk',124,39);
 place('gaspump',103,39,{closed:true,fuel:120});
 place('gasfilter',106,39,{mode:'oxygen'});
 place('gasout',120,39,{mode:'auto'});
 place('gasout',106,44,{mode:'rest'});

 // Both outlets branch AFTER the filter. The supply climbs to the ceiling
 // and traverses the landing chamber. Reject gas takes the short downcomer.
 duct(104,39);duct(105,39);
 for(let y=39;y<=44;y++)duct(107,y);
 for(let y=36;y<=39;y++){duct(108,y);duct(119,y)}
 for(let x=108;x<=119;x++)duct(x,35);

 // Isolated carbon return. No branch for the remaining gases, so this
 // second pump can keep scavenging CO₂ without exhausting the fresh oxygen.
 place('gaspump',126,39,{closed:false,fuel:120});
 place('gasfilter',126,44,{mode:'carbon'});
 place('gasout',122,44,{mode:'auto'});
 for(let y=40;y<=43;y++)duct(126,y);
 for(let x=123;x<=125;x++)duct(x,44);
 return z
}
