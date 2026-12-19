// Every planet has a separate geology and survey record. The expedition travels together.
const Expedition=(()=>{
 const worlds=[
  {name:'苔海星',type:'温润 · 资源均衡',bio:'氧泉滋养着菌林。西侧有一汪浅水，东壁埋着铜矿。',color:'#89f2cb',air:16},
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
 function make(seed,id){
  const z=Geology.generate((seed+id*198919)>>>0),W=z.w;
  z.planet=id;z.landing={x:112,y:39};z.springs=[{x:127,y:39}];z.springReached=false;
  const tile=(x,y,v,water=0)=>{z.tiles[y*W+x]=v;z.water[y*W+x]=water};
  const chamber=(x,a,b)=>{for(let y=a;y<=b;y++)tile(x,y,0)};
  // Leave the original surface, remote strata and deep ruins intact.
  z.props=z.props.filter(o=>o.x<92||o.x>132||o.y<(o.x>=114&&o.x<=121?26:30)||o.y>46||o.kind==='relic');
  for(let x=92;x<=132;x++)for(let y=30;y<=46;y++){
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
  // A light gas lens separated by a solid cap, above the eastern slope.
  for(let x=115;x<=120;x++){
   const top=x===115||x===120?28:27;
   chamber(x,top,30);
   for(let y=top-1;y>=26;y--)tile(x,y,2);
   tile(x,31,2)
  }
  for(let y=27;y<=30;y++){tile(114,y,2);tile(121,y,2)}
  // A traversable shallow basin below grade, kept separate from the reservoir.
  for(let x=103;x<=(id===1?104:id===2?106:105);x++){
   tile(x,40,0,8);
   if(id===2&&x<=105)tile(x,41,0,8)
  }
  for(let x=123;x<=130;x++){
   chamber(x,34+Math.floor(Math.abs(126-x)*.75),39);
   tile(x,40,2)
  }
  for(let x=94;x<=100;x++){
   let top=34+Math.abs(x-97);
   chamber(x,top,41);
   for(let y=id===1?40:id===2?36:37;y<=41;y++)if(y>=top)tile(x,y,0,8)
  }
  for(let x=120;x<=126;x++)chamber(x,43+(x===120||x===126?1:0),45);
  // Distinct cap rocks make a good first two-cell tunnel. Both approaches are exposed.
  for(let y=36;y<=40;y++){
   tile(121,y,y===36?2:4);tile(122,y,id===1?4:1);
   tile(101,y,id===2?3:2);tile(102,y,y===36?2:3)
  }
  for(let x=106;x<=120;x++)tile(x,40,2);
  for(let x=108;x<=118;x++)for(let y=41;y<=45;y++)tile(x,y,(x+y)%5?1:2);
  for(let x=116;x<=119;x++)tile(x,41,id===1?4:3);
  for(let x=110;x<=114;x++)tile(x,31,id===2?3:4);
  tile(122,39,4);
  for(let [x,y,kind] of [[106,39,'tree'],[109,39,'mushroom'],[117,39,'berry'],[119,39,'tree'],[124,39,'tree'],[129,39,'mushroom'],[121,45,'crystal']])
   z.props.push({x,y,kind,alien:true});
  for(let o of z.props)if(o.kind==='relic')o.guard=true;
  Geology.refreshAir(z,[]);return z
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
  if(!w.springReached)return '向右挖通铜壁 · 连通氧泉';
  if(!s.foundry)return '建造工坊 · 为下一次航行备料';
  if(!w.seal)return '勘探 '+surveyed()+'/3 · '+goals[w.planet];
  if(surveyed()===3)return hasCamp()&&hasCamp(true)?'在木屋旁建造天穹信标':'在本星地表与地下各建一座木屋';
  if(!s.outposts.some(Boolean)&&(s.inv.copper<4||s.inv.coal<2))return '备好航行燃料 · 4 铜矿、2 煤炭';
  return '勘探 '+surveyed()+'/3 · 按 T 选择下一颗星球'
 }
 function lock(id){
  if(!valid(id)||!w.landing||id===w.planet)return '正在此处';
  if(s.outposts[id])return '';
  if(!w.springReached)return '先向右挖通铜壁，连通氧泉';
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
  Colony.init();Colony.planning=true;reveal();save();tell('抵达'+worlds[id].name+' · 全队已着陆');return ''
 }
 return {worlds,goals,valid,make,protectedCell,start,brief,lock,travel,record,check,surveyed}
})();
