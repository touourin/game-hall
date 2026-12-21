// Every planet has a separate geology and survey record. The expedition travels together.
const Expedition=(()=>{
 const worlds=[
  {name:'苔海星',type:'温润 · 资源均衡',bio:'浅水映着菌林，铜壁外是天然氧泉。',color:'#89f2cb',air:16},
  {name:'赤锈星',type:'炎热 · 富铜少水',bio:'氧气传播距离短，矿层含铜量高。离开通风区后储氧消耗快 35%。',color:'#ffb280',air:14},
  {name:'霜环星',type:'极寒 · 地下湖群',bio:'冰层下藏着煤矿和蓄水洞。保温需要能量，全队饱食消耗快 20%。',color:'#b6c8ff',air:15}
 ];
 const goals=['收获一次田圃','开启供氧机并储电 8 点','用灶台做出热餐'];
 function record(id){
  if(!w.landing||w.planet!==id||w.seal)return;
  w.fieldwork=true;
  if(!w.springReached)return;
  w.seal=true;
  gain({flag:1,gem:2,gold:1},112.5,38);
  sound('relic');tell(worlds[id].name+'勘探完成 · 古印 +1　晶石 +2　金矿 +1',5)
 }
 function check(){
  if(!w.landing||w.seal)return;
  if(w.fieldwork)record(w.planet);
  else if(w.planet===1&&s.colony.power>=8&&s.buildings.some(b=>b.kind==='vent'&&b.active))record(1)
 }
 function surveyed(){return Number(!!w.seal)+s.outposts.filter(q=>q?.w.seal).length}
 const valid=i=>Number.isInteger(i)&&i>=0&&i<worlds.length;
 // Independent streams keep a change to the shape of a cave from rerolling
 // the atmosphere everywhere else. The geology seed already includes the planet.
 function dice(seed,salt){
  let state=Math.imul(seed^salt,2654435761)>>>0;
  return (min,max)=>{
   state=(Math.imul(state,1664525)+1013904223)>>>0;
   return min+Math.floor(state/4294967296*(max-min+1))
  }
 }
 // Grow lenses only where a natural rock shell fits around the whole cavity.
 // Keep foundations for the bedroom and the first two mining approaches intact.
 function lenses(z,roll,wet=false){
  const W=z.w,count=wet?roll(1,2):roll(3,5),points=[];
  const available=(x,y)=>{
   if(x<93||x>131||y<=z.surface[x]+1||y>47)return false;
   if(y>=40&&y<=45&&x>=107&&x<=118)return false;
   if(y===40&&x>=101||y===31&&x>=110&&x<=114)return false;
   // Keep the ascent, copper seam and first dormitory walls dry.
   if(wet&&(y>=36&&y<=41||x>=107&&x<=(y<=35?114:119)))return false;
   const i=y*W+x;
   return z.tiles[i]&&z.tiles[i-1]&&z.tiles[i+1]&&z.tiles[i-W]&&z.tiles[i+W]
  };
  const radius=wet?0.88:1;
  const surveyed=(x,y)=>((x-112)/22)**2+((y-38)/12)**2<=radius;
  function carve(x,y,rx,ry){
   const cut=[];
   for(let dx=-rx;dx<=rx;dx++){
    const span=Math.round(ry*Math.sqrt(1-(dx/(rx+.25))**2));
    const top=y-span+(span>1?roll(0,1):0);
    for(let v=top;v<=y+span;v++)cut.push([x+dx,v])
   }
   if(!cut.every(([u,v])=>available(u,v)))return;
   for(const [u,v] of cut){
    z.tiles[v*W+u]=0;
    if(wet)z.water[v*W+u]=8
   }
   points.push({x,y:y+ry})
  }
  for(let attempt=0;attempt<240&&points.length<count;attempt++){
   const x=roll(95,129),y=roll(28,45);
   if(surveyed(x,y))carve(x,y,roll(2,wet?4:5),roll(1,wet?2:3))
  }
  if(wet){
   // If the gas lenses took all the wide sites, use a short horizontal
   // seam in the remaining rock. Never cut into a neighbouring chamber.
   while(points.length<count){
    const seams=[];
    for(let x=95;x<=129;x++)for(let y=28;y<=45;y++){
     if(surveyed(x,y)&&available(x-1,y)&&available(x,y)&&available(x+1,y))seams.push([x,y])
    }
    if(!seams.length)break;
    carve(...seams[roll(0,seams.length-1)],1,0)
   }
   return
  }
  const crystal=points.find(p=>p.y>=42)||points[0];
  if(crystal)z.props.push({...crystal,kind:'crystal',alien:true})
 }
 // Classify real connected volumes, not the shapes used to carve them.
 // Lobes connected by a winding passage must share one initial composition.
 function regions(w,accept){
  const W=w.w,n=w.tiles.length,visited=new Uint8Array(n);
  const roomAt=i=>!visited[i]&&accept(i);
  const rooms=[];
  for(let i=0;i<n;i++){
   if(!roomAt(i))continue;
   const cells=[i];visited[i]=1;
   let top=Math.floor(i/W),bottom=top,sky=false;
   for(let k=0;k<cells.length;k++){
    const j=cells[k],x=j%W,y=Math.floor(j/W);
    if(y<w.surface[x])sky=true;
    bottom=Math.max(bottom,y);
    for(const next of [j-W,j+W,j-1,j+1]){
     if(next<0||next>=n||Math.abs(next%W-x)>1||!roomAt(next))continue;
     visited[next]=1;cells.push(next)
    }
   }
   rooms.push({cells,top,bottom,sky})
  }
  return rooms
 }
 // Leave several layers of ordinary rock between extreme deposits and the
 // two approaches, the shallow drinking pool and the first dormitory.
 function clearOfLanding(w,i){
  const x=i%w.w,y=Math.floor(i/w.w),spring=w.springs[0].x;
  const clear=(x0,x1,y0,y1)=>Math.max(0,x0-x,x-x1)+Math.max(0,y0-y,y-y1)>=6;
  return clear(103,120,32,40)&&clear(108,118,41,45)&&
    clear(Math.min(spring,101),Math.max(spring,122),38,39)
 }
 function seedLiquids(w,seed){
  const roll=dice(seed,0x3ee57663),W=w.w;
  const geology=dice(seed,0xcc47a5ad),deposits=[];
  const extremes=['lox','lhydrogen','metal'];
  lenses(w,dice(seed,0x48274f1b),true);
  const pick=palette=>palette[roll(0,palette.length-1)];
  const take=bag=>bag.splice(roll(0,bag.length-1),1)[0];
  const main=pick(['water','brine','sewage']);
  const near=['brine','sewage','oil'].filter(k=>k!==main);
  if(w.planet===1||roll(1,8)===1)near.push('lava');
  const shallow=['brine','sewage','water','oil','acid','lox','lhydrogen'];
  const upper=[
   ['water','water','oil','acid'],
   ['oil','acid','metal','metal'],
   ['brine','lox','lhydrogen','lox']
  ][w.planet];
  const deep=[];
  // Guaranteed deposits are dealt without replacement. The remaining
  // basins reflect the climate, even when a planet has several similar pools.
  const lower=[
   ['water','water','brine','oil','lava','lava','acid','metal','metal'],
   ['brine','oil','lava','lava','lava','lava','metal','metal','metal'],
   ['water','brine','brine','brine','oil','lava','metal','lox','lhydrogen']
  ][w.planet];
  const landing=40*W+104,reservoir=w.reservoir.y*W+w.reservoir.x;
  w.pools=[];
  for(const {cells,sky} of regions(w,i=>w.water[i]>0)){
   if(cells.includes(landing))continue;
   const p=cells.includes(reservoir)?w.reservoir:center(cells,W);
   let kind;
   if(p===w.reservoir)kind=main;
   else if(sky)kind=pick(['water','water','brine']);
   else if(p.x>=93&&p.x<=131&&p.y<=47){
    kind=take(near);
    // A second stream keeps the starter reservoir and old lava lenses stable.
    if(kind!=='lava'){
     if(cells.every(i=>clearOfLanding(w,i)))kind=extremes[geology(0,extremes.length-1)];
     else if(geology(1,4)===1)kind='acid'
    }
   }else if(p.y<74)kind=shallow.length?take(shallow):pick(upper);
   else{
    if(!deep.length)deep.push(...lower);
    kind=take(deep)
   }
   for(const i of cells)Liquid.set(w,i,kind,w.water[i]);
   if(extremes.includes(kind))deposits.push(cells);
   w.pools.push(p)
  }
  return deposits
 }
 // A newly generated mineral shell has equilibrated with its contents.
 // Stop at caves and other pools. From here on normal heat flow takes over.
 function temperShells(w,deposits){
  if(!w.temp)return;
  const W=w.w,visited=new Set();
  const cold=[1,1,1,.7],hot=[.8,.45];
  let ring=[];
  for(const cells of deposits){
   const temp=w.temp[cells[0]];
   for(const i of cells)ring.push([i,temp])
  }
  for(let d=0;ring.length;d++){
   const next=[];
   for(const [i,temp] of ring){
    const weight=(temp>0?hot:cold)[d];
    if(!weight)continue;
    for(const j of [i-W,i+W,i-1,i+1]){
     if(!w.tiles[j]||w.tiles[j]===7||visited.has(j)||Math.abs(i%W-j%W)>1)continue;
     visited.add(j);
     w.temp[j]=Math.round(w.temp[j]+(temp-w.temp[j])*weight);
     next.push([j,temp])
    }
   }
   ring=next
  }
 }
 function center(cells,W){
  let cx=0,cy=0;
  for(const i of cells){cx+=i%W;cy+=Math.floor(i/W)}
  cx/=cells.length;cy/=cells.length;
  let best=Infinity,point;
  for(const i of cells){
   const x=i%W,y=Math.floor(i/W),d=(x-cx)**2+(y-cy)**2;
   if(d<best){best=d;point={x,y}}
  }
  return point
 }
 function seedGas(w,air){
  const roll=dice(w.seed,0x47d21f6b),W=w.w;
  const landing=w.landing.y*W+w.landing.x;
  const spring=w.springs[0].y*W+w.springs[0].x;
  const rooms=regions(w,i=>!w.tiles[i]&&w.water[i]<6);
  const large=room=>room.cells.length>=8&&room.bottom>room.top;
  const deposits=rooms.filter(room=>large(room)&&!room.sky&&
    !room.cells.includes(landing)&&!room.cells.includes(spring)).length;
  // Joined caves occasionally leave fewer pockets than profiles. Reserve a
  // pocket for each resource before dealing optional pressure and mix types.
  const profiles=[...Gas.species],extra=['thin','vacuum','mixed','pressure'];
  while(profiles.length+extra.length>deposits&&extra.length)extra.splice(roll(0,extra.length-1),1);
  profiles.push(...extra);
  const component=()=>roll(0,Gas.species.length-1);
  const springCap={oxygen:98,carbon:18,methane:28,hydrogen:28,chlorine:1,natural:28,steam:16,polluted:5,nitrogen:24};
  const springGases=Object.keys(springCap);
  const lightGases=['methane','hydrogen','natural','ammonia','nitrogen'];
  const heavyGases=['carbon','chlorine','polluted','sulfide'];
  const bag=[];
  const draw=()=>{
   if(!bag.length)bag.push(...profiles);
   return bag.splice(roll(0,bag.length-1),1)[0]
  };
  const pure=(index,n)=>Gas.add(0,index,n);
  w.pockets=[];
  for(const room of rooms){
   const {cells,top,bottom,sky}=room;
   if(sky||cells.includes(landing)){
    for(const i of cells)w.gas[i]=sky&&!air[i]?0:100;
    continue
   }
   if(cells.includes(spring)){
    // The spring itself is an oxygen source. Start the rest of the grotto
    // with a random, dilute gas so opening the first tunnel remains viable.
    const name=springGases[roll(0,springGases.length-1)];
    const gas=Gas.species.indexOf(name),cap=springCap[name];
    const n=roll(Math.ceil(cap*.6),cap);
    const path=(w.springs[0].y-1)*W;
    for(const i of cells)w.gas[i]=i>=path?100:pure(gas,n);
    continue
   }
   // Ignore tiny cracks when dealing the main deposits or placing map labels.
   const deposit=large(room);
   if(deposit)w.pockets.push(center(cells,W));
   const profile=deposit?draw():Gas.species[component()];
   const amount=roll(65,99);
   if(profile==='mixed'){
    const split=roll(top,bottom-1);
    const light=Gas.species.indexOf(lightGases[roll(0,lightGases.length-1)]);
    const heavy=Gas.species.indexOf(heavyGases[roll(0,heavyGases.length-1)]);
    for(const i of cells)w.gas[i]=pure(Math.floor(i/W)<=split?light:heavy,amount)
   }else{
    let gas=Gas.species.indexOf(profile),n=amount;
    if(profile==='vacuum'){gas=0;n=0}
    if(profile==='thin'){gas=0;n=roll(8,23)}
    if(profile==='pressure'){gas=component();n=roll(150,225)}
    for(const i of cells)w.gas[i]=pure(gas,n)
   }
  }
 }
 function make(seed,id){
  const z=Geology.generate((seed+id*198919)>>>0,{valleyTrails:false}),W=z.w;
  const roll=dice(z.seed,0x23b908cf);
  z.planet=id;z.landing={x:112,y:39};z.springReached=false;
  const tile=(x,y,v,water=0)=>{z.tiles[y*W+x]=v;z.water[y*W+x]=water};
  const chamber=(x,a,b)=>{for(let y=a;y<=b;y++)tile(x,y,0)};
  // Leave the original surface, remote strata and deep ruins intact.
  z.props=z.props.filter(o=>o.x<92||o.x>132||o.y<26||o.y>48||o.kind==='relic');
  for(let x=92;x<=132;x++)for(let y=Math.max(26,z.surface[x]+1);y<=48;y++){
   let d=(Math.imul(x*31+y*991+seed,17712793)>>>15)%29;
   tile(x,y,d<2?3:d<(id===1?6:3)?4:d>16?1:2)
  }
  for(let x=103;x<=120;x++){
   let top=[[36,35,34,34,33,33,34,33,32,32,32,33,33,34,33,34,35,36],
     [36,34,33,32,32,34,34,35,34,33,33,34,34,33,32,33,34,36],
     [36,35,35,34,34,35,34,33,33,32,33,33,34,34,34,35,35,36]][id][x-103];
   chamber(x,top,39);
   for(let y=top-1;y>=top-2;y--)tile(x,y,(x+y+seed)%4?2:1)
  }
  // A traversable shallow basin below grade, kept separate from the reservoir.
  for(let x=103;x<=(id===1?104:id===2?106:105);x++){
   tile(x,40,0,8);
   if(id===2&&x<=105)tile(x,41,0,8)
  }
  // Mirror the two flanks only. The shallow pool and foundations stay put.
  // Mix all seed bits before picking one, even for consecutive world seeds.
  let hash=Math.imul(z.seed^(z.seed>>>16),0x85ebca6b);
  hash=Math.imul(hash^(hash>>>13),0xc2b2ae35);
  const mixedSeed=hash^(hash>>>16);
  z.springSide=mixedSeed&1?-1:1;
  const sideX=x=>z.springSide===-1?W-1-x:x;
  // Keep a two-cell throat behind the copper seam.
  const springX=roll(126,130),east=roll(springX+1,131),rise=roll(3,7);
  z.springs=[{x:sideX(springX),y:39}];
  for(let x=123;x<=east;x++){
   const height=Math.max(x===124?3:2,rise-Math.abs(springX-x)+roll(-1,1));
   chamber(sideX(x),40-height,39);
   tile(sideX(x),40,2)
  }
  // The opposite reservoir may be recessed behind several layers of shale.
  // Its water line and dry gas cap vary separately, with more ice melt on Frost.
  const left=roll(93,96),right=roll(98,100),middle=Math.floor((left+right)/2);
  const floor=roll(41,44),level=[37,40,36][id]+roll(-1,1),roof=level-roll(3,6);
  for(let x=left;x<=right;x++){
   const top=roof+Math.floor(Math.abs(x-middle)*.8)+roll(-1,1);
   chamber(sideX(x),top,floor);
   for(let y=Math.max(level,top);y<=floor;y++)tile(sideX(x),y,0,8)
  }
  z.reservoir={x:sideX(middle),y:Math.floor((level+floor)/2)};
  // Distinct cap rocks make a good first two-cell tunnel. Both approaches are exposed.
  for(let y=36;y<=40;y++){
   tile(sideX(121),y,y===36?2:4);tile(sideX(122),y,id===1?4:1);
   tile(sideX(101),y,id===2?3:2);tile(sideX(102),y,y===36?2:3)
  }
  for(let x=106;x<=120;x++)tile(x,40,2);
  for(let x=108;x<=118;x++)for(let y=41;y<=45;y++)tile(x,y,(x+y)%5?1:2);
  for(let x=116;x<=119;x++)tile(x,41,id===1?4:3);
  for(let x=110;x<=114;x++)tile(x,31,id===2?3:4);
  tile(sideX(122),39,4);
  lenses(z,roll);
  const deposits=typeof Liquid!=='undefined'?seedLiquids(z,mixedSeed):[];
  // Two trees cover the four-bed starter plan. Keep the first berry bush
  // and spring-side timber available even on a barren seed.
  for(const [x,kind] of [[106,'tree'],[117,'berry'],[119,'tree'],[sideX(124),'tree']])
   z.props.push({x,y:39,kind,alien:true});
  for(const x of [109,sideX(east)])if(Geology.wildPlant(z,x,39))
   z.props.push({x,y:39,kind:'mushroom',alien:true});
  for(let o of z.props)if(o.kind==='relic')o.guard=true;
  Geology.refreshAir(z,[]);
  temperShells(z,deposits);
  return z
 }
 function protectedCell(x,y){
  return !!w.landing&&(Math.abs(x-112)<=1&&y>=37&&y<=40||w.springs.some(q=>q.x===x&&(q.y===y||q.y+1===y)))
 }
 function start(){
  Object.assign(s.p,{x:114.5,y:40,dx:0,dy:0,climb:false,ground:true,air:airMax(),ifr:5});
  if(block(114,38)||block(114,39)||!block(114,40))s.p.x=112.5;
  s.fox.x=s.p.x+1;s.fox.y=40;s.spawnIn=50;s.chip=null;
  s.home=s.home||{x:112,y:39};
 }
 function brief(){
  if(!w.landing)return '';
  if(s.won)return '天穹信标已点亮 · 继续经营星球';
  if(!w.springReached)return (w.springSide===-1?'向左':'向右')+'挖通铜壁 · 连通氧泉';
  if(!s.foundry)return '建造工坊 · 为下一次航行备料';
  if(!w.seal)return '勘探 '+surveyed()+'/3 · '+goals[w.planet];
  if(surveyed()===3)return hasCamp()&&hasCamp(true)?'在木屋旁建造天穹信标':'在本星地表与地下各建一座木屋';
  if(!s.outposts.some(Boolean)&&(s.inv.copper<4||s.inv.coal<2))return '备好航行燃料 · 4 铜矿、2 煤炭';
  return '勘探 '+surveyed()+'/3 · 按 T 选择下一颗星球'
 }
 function lock(id){
  if(!valid(id)||!w.landing||id===w.planet)return '正在此处';
  if(s.colony.orders.some(j=>j.kind==='capture'&&j.carrying))return '居民正在护送动物，请先送达或取消捕捉工单';
  if(s.outposts[id])return '';
  if(!w.springReached)return '先'+(w.springSide===-1?'向左':'向右')+'挖通铜壁，连通氧泉';
  if(!s.foundry)return '先建造工坊';
  if(s.inv.copper<4||s.inv.coal<2)return '需要 4 铜矿、2 煤炭';
  return ''
 }
 function travel(id){
  const error=lock(id);
  if(error)return error;
  const c=s.colony,old=w.planet,out=s.outposts,existing=out[id];
  const {w:terrain,buildings,mobs,seen,home,pin,foundry}=s;
  out[old]={w:terrain,buildings,mobs,seen,home,pin,foundry,orders:c.orders,power:c.power,demo:!!c.demo,leftAt:s.elapsed};
  if(!existing)spend({copper:4,coal:2});
  let dest=existing||{w:make(s.seed,id),buildings:[],mobs:[],seen:Array(224*114).fill(0),home:null,pin:null,foundry:false,orders:[],power:0};
  for(let k of ['w','buildings','mobs','seen','home','pin','foundry'])s[k]=dest[k];
  w=s.w;out[id]=null;c.orders=dest.orders;c.power=dest.power;c.demo=!!dest.demo;c.planning=true;
  if(Number.isFinite(dest.leftAt))for(let plant of w.props)if(plant.ready>dest.leftAt)plant.ready+=s.elapsed-dest.leftAt;
  start();syncAir();
  for(let a of c.crew){
   a.x=112;a.y=39;
   for(let n=0;n<14;n++){
    let x=105+(a.id*3+n+4)%14;
    if(CrewPaths.standable(w,s.buildings,x,39,{safe:true})){a.x=x;break}
   }
  }
  Colony.init();Wildlife.init();Colony.planning=true;reveal();save();tell('抵达'+worlds[id].name+' · 全队已着陆');return ''
 }
 return {worlds,goals,valid,make,seedGas,protectedCell,start,brief,lock,travel,record,check,surveyed}
})();
