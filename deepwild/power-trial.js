// A single tripped branch feeds two pumps and the optional grow light.
// The gas and water networks remain independent of the electrical fault.
function powerScenario(){
 const z=gasScenario(),w=z.w,index=(x,y)=>y*w.w+x;
 z.buildings=[];z.colony.power=65;
 w.props=w.props.filter(o=>o.y!==39||o.x<109||o.x>118);
 w.props.push({kind:'tree',x:109,y:39,alien:true});
 Object.assign(w,{springs:[{x:126,y:39}],ducts:{},ductFlow:{},pipes:{},wires:{},trips:{}});
 function tile(x,y,id,gas=0,water=0){
  const i=index(x,y);
  w.tiles[i]=id;w.gas[i]=gas;w.water[i]=water;z.seen[i]=1
 }
 function put(kind,x,y,options={}){
  z.buildings.push({kind,x,y,active:false,age:0,fuel:null,cd:0,...options})
 }
 function wire(x,y){
  const i=index(x,y);
  w.wires[i]=1;w.trips[i]=1
 }

 // A sealed methane engine room, a safe landing garden and an oxygen spring.
 for(let x=100;x<=107;x++)for(let y=36;y<=39;y++)tile(x,y,0,Gas.pack(64,2,34));
 for(let x=120;x<=126;x++)for(let y=36;y<=39;y++)tile(x,y,0,Gas.pack(100,0,0));
 put('gasgen',102,39,{charge:0});
 put('battery',106,39,{charge:65});
 put('farm',118,39,{active:true,age:12});
 put('lamp',116,39,{electric:true,off:false});
 put('gaspump',120,39,{electric:true,closed:false,fuel:0});

 // The socket for each machine is its base tile. The ordinary 4-unit
 // trunk is one level below the landing pad so the cabin stays unobstructed.
 for(let x=102;x<=120;x++){
  tile(x,41,9);wire(x,41)
 }
 for(const x of [102,106,116,120]){
  tile(x,40,9);wire(x,40);wire(x,39)
 }

 // The 176-unit pool drains to a sump within reach of the intake. The far
 // basin starts six steps away so the pump cannot recirculate its own water.
 for(let x=99;x<=119;x++)for(let y=42;y<=48;y++){
  if(x===99||x===119||y===48||y>=44&&x>=107&&x<=111)tile(x,y,9);
  else if(x<=105&&y===47)tile(x,y,2);
  else if(x<=106&&y>=44)tile(x,y,0,0,8);
  else tile(x,y,0,Gas.pack(80,0,0))
 }
 put('pump',107,43,{electric:true,closed:false,fuel:0});
 wire(107,42);wire(107,43);
 for(let x=108;x<=112;x++)w.pipes[index(x,43)]=0;
 put('outlet',113,43);

 // The second pump feeds a sealed workshop from the spring, never the
 // generator room. Oxygen only reaches this space once the circuit closes.
 for(let x=120;x<=126;x++)for(let y=42;y<=45;y++)tile(x,y,0,Gas.pack(2,9,0));
 put('bench',121,45,{active:true});
 put('desk',123,45);
 put('gasout',125,45,{mode:'auto'});
 for(let x=121;x<=125;x++)w.ducts[index(x,39)]=0;
 tile(125,40,9);tile(125,41,9);
 for(let y=40;y<=44;y++)w.ducts[index(125,y)]=0;
 return z
}
