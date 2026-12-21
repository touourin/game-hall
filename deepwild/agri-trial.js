// A working greenhouse: irrigate on the upper floor and collect the
// animals' produce below. The normal scheduler and fluid simulation run it.
function agriScenario(){
 const {z,w,cell,install}=thermalLab();
 z.inv.seed=16;z.colony.auto=true;z.spawnIn=300;
 z.colony.crew=[17,28].map((id,n)=>Residents.settle(Residents.pioneer(id),n,110+n*5,39,0));
 z.colony.nextLook=Residents.roster.length;
 w.pools=[{x:101,y:40}];
 for(let x=93;x<=126;x++)for(let y=30;y<=44;y++){
  const i=cell(x,y),pool=x>=100&&x<=102&&y===40;
  const floor=y===36&&x>=104&&x<=120&&x!==110&&x!==115;
  w.tiles[i]=pool?0:floor?9:x<=98||x>=125||y<33||y>=40?2:0;
  w.water[i]=pool?7:0;w.gas[i]=w.tiles[i]||pool?0:100;
  z.seen[i]=1
 }
 for(const x of [110,115])for(let y=35;y<=39;y++)install('ladder',x,y);
 install('pump',103,39,{mode:'water',coalMode:true,fuel:120});
 install('outlet',101,33,{mode:'water'});
 for(let y=35;y<=38;y++)w.pipes[cell(103,y)]=0;
 for(let x=104;x<=108;x++)w.pipes[cell(x,35)]=0;
 w.pipes[cell(108,34)]=0;for(let x=102;x<=108;x++)w.pipes[cell(x,33)]=0;
 install('lamp',104,35,{active:true});
 install('battery',105,35,{charge:100});
 w.wires[cell(105,35)]=w.wires[cell(104,35)]=1;
 install('farm',106,35,{crop:'fodder',age:65});
 install('farm',109,35,{crop:'grain',age:82});
 install('farm',113,35,{crop:'grain',age:46});
 install('farm',119,39,{crop:'grain',age:32});
 install('torch',120,38,{active:true});
 install('bench',119,35);
 for(const [species,x,age,feed,nest] of [['puff',106,38,14,156],['beetle',109,79,70,32],['glider',116,50,75,58]]){
  install('ranch',x,39);
  const b=z.buildings.at(-1);
  Husbandry.setup(b);
  Object.assign(b,{species,count:1,age,feed,nest})
 }
 Thermal.init(w);
 for(let x=99;x<=124;x++)for(let y=33;y<40;y++)w.temp[cell(x,y)]=2150;
 return z
}
function agriTrial(){
 const example=cleanSave(agriScenario());
 ColonyUI.cleanup();agriPractice=true;
 s=example;w=s.w;panel='';begin();
 ColonyUI.command('v-speed-0');
 zoomBy(cw/(16*(innerWidth<900?36:31)));
 ColonyUI.focus(111.5,37);
 tell('按 Q 点选野生成体，试试捕捉回牧场 · 下层绒耳兽即将育幼',7);
 updateHud()
}
