// Both training circuits start with an isolated copy of the same surveyed
// world. The batteries, fluids and machines use the normal simulation.
function thermalLab(){
 const z=JSON.parse(JSON.stringify(waterExample)),w=z.w,cell=(x,y)=>y*w.w+x;
 Object.assign(z,{buildings:[],mobs:[],elapsed:0,well:0,spawnIn:60});
 Object.assign(z.inv,{copper:32,stone:32,coal:12,wood:18,food:20});
 Object.assign(z.colony,{orders:[],power:0,auto:false,mining:false,assist:false,demo:true,planning:true});
 Object.assign(z.colony.crew[0],{x:110,y:39,dir:1,energy:100,food:100,air:100});
 Object.assign(z.p,{x:114.5,y:40,hp:100,food:100,air:100,cool:0,ifr:0});
 Object.assign(w,{springs:[{x:124,y:39}],pipes:{},pipeStock:0,heatPipes:{},wires:{},
  insulation:{},liquid:{},gasTick:0,pools:[{x:97,y:40}]});
 w.props=w.props.filter(p=>p.x<93||p.x>126||p.y<30||p.y>44);
 function install(kind,x,y,extra={}){
  z.buildings.push({kind,x,y,active:false,age:0,fuel:null,cd:0,...extra})
 }
 return {z,w,cell,install}
}
// Two independent loops. Only the turbine's wires cross from the boiler
// to the settlement. No starting charge, canned steam or scripted cooling.
function heatScenario(){
 const {z,w,cell,install}=thermalLab();
 for(let x=93;x<=126;x++)for(let y=30;y<=44;y++){
  const i=cell(x,y),wall=[102,109,119].includes(x)&&y>=33&&y<=39;
  const basin=y===40&&(x>=96&&x<=99||x>=103&&x<=104);
  const stone=x<=94||x>=126||y<33||y>=40&&!basin;
  w.tiles[i]=wall?9:stone?2:0;z.seen[i]=1;
  if(wall)w.insulation[i]=1;
  w.gas[i]=w.tiles[i]||x>102&&x<109?0:100;
  w.water[i]=0
 }
 for(let x=96;x<=99;x++)for(let y=39;y<=40;y++){
  if(x===99&&y===39)continue;
  const i=cell(x,y);
  w.gas[i]=0;Liquid.set(w,i,'lava',8)
 }
 for(let x=103;x<=104;x++)for(let y=39;y<=40;y++)Liquid.set(w,cell(x,y),'water',8);
 w.props.push({x:117,y:39,kind:'mushroom',alien:true},{x:123,y:39,kind:'tree',alien:true});
 install('collector',99,39);
 install('radiator',104,39);
 install('turbine',106,39,{charge:0});
 install('battery',108,39,{charge:0});
 install('bench',115,39);
 install('cooler',116,39,{electric:true,target:8});
 install('radiator',120,35);
 for(let x=99;x<=104;x++)w.heatPipes[cell(x,39)]=1;
 for(let x=116;x<=120;x++)w.heatPipes[cell(x,35)]=1;
 for(let y=36;y<=39;y++)w.heatPipes[cell(116,y)]=1;
 for(let x=106;x<=116;x++)w.wires[cell(x,39)]=1;
 Thermal.init(w);
 return z
}
function heatTrial(){
 const example=cleanSave(heatScenario());
 ColonyUI.cleanup();heatPractice=true;
 s=example;w=s.w;panel='';begin();
 ColonyUI.command('v-speed-0');
 // Pause on the first real generator stroke so the flow is visible on entry.
 for(let n=0;n<600&&!at(106,39).active;n++)tick(1/60);
 zoomBy(cw/(16*35));
 ColonyUI.focus(111.5,36.2);
 ColonyUI.command('v-thermal');
 if(innerHeight>510)tell('地热演练 · 左侧岩浆烧水发电，右侧热管把热排出据点',6);
 updateHud()
}

// Independent oxygen and hydrogen chambers have separate 10 kW circuits.
// Start with gas only. The first drops fall into real, drainable sumps.
function cryoScenario(){
 const {z,w,cell,install}=thermalLab();
 w.springs=[{x:124,y:34}];w.pools=[];
 for(let x=93;x<=126;x++)for(let y=30;y<=44;y++){
  const i=cell(x,y),dx=Math.abs(x-112);
  const jacket=dx>=6&&dx<=8&&y>=36&&y<=41;
  const chamber=dx===7&&y>=37&&y<=40;
  const basin=dx>=10&&dx<=12&&y>=38&&y<=40;
  const rock=x<=94||x>=126||y<33||y>=40;
  w.tiles[i]=chamber||basin?0:jacket?9:rock?2:0;
  if(w.tiles[i]===9)w.insulation[i]=1;
  z.seen[i]=1;w.water[i]=basin?8:0;
  w.gas[i]=w.tiles[i]||basin||chamber?0:100
 }
 install('bench',115,39);
 Thermal.init(w);
 for(const side of [-1,1]){
  const x=112+7*side,hydrogen=side>0;
  install('cooler',x,39,{electric:true,target:hydrogen?-265:-200});
  install('battery',x-2*side,39,{charge:100});
  install('radiator',x+4*side,39);
  for(let j=0;j<=4;j++)w.heatPipes[cell(x+j*side,39)]=1;
  for(let j=0;j<=2;j++)w.wires[cell(x-j*side,39)]=2;
  for(let y=37;y<=40;y++){
   const i=cell(x,y);
   w.gas[i]=Gas.add(0,hydrogen?3:0,24);
   w.temp[i]=hydrogen?-24200:-17100
  }
 }
 return z
}
function cryoTrial(){
 const example=cleanSave(cryoScenario());
 ColonyUI.cleanup();cryoPractice=true;
 s=example;w=s.w;panel='';begin();
 ColonyUI.command('v-speed-0');
 zoomBy(cw/(16*34));
 ColonyUI.focus(112.5,37.5);
 ColonyUI.command('v-thermal');
 updateHud()
}
