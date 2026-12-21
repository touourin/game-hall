// One isolated simulation per room. Browsers send orders, never inventories or world state.
const fs=require('node:fs'),vm=require('node:vm');
const sources=['liquid','gas','thermal','heat','ducts','plumbing','power','world','paths','rooms','game','husbandry','expedition','survey','residents','ore','colony','vision','decisions'];
const code=sources.map(k=>fs.readFileSync(__dirname+'/'+k+'.js','utf8')).join('\n;\n');
const simulation=new vm.Script(code+'\nfunction openPanel(k){if(k===\x27death\x27||k===\x27victory\x27)panel=k}function closePanel(){panel=\x27\x27}'+'\n;('+engine.toString()+')(roomSeed,hardMode)');
function engine(seed,hard){
 let picks=[null,null,null,null],draft=Residents.draft(seed),speed=1,remainder=0,notification='',until=0;
 function act(seat,a){
  if(seat!==0&&seat!==1)return '无效席位';
  if(!s){
   const error=Residents.choose(seed,draft,picks,seat,a);
   if(error)return error;
   if(draft.ready.every(Boolean)){
    newGame(seed,hard,picks,seed%3);
    Colony.enable();Colony.planning=s.colony.planning=true;reveal()
   }
   return ''
  }
  if(a.planet!==undefined&&a.planet!==w.planet)return '星球已切换，请重新下单';
  if(a.type==='recover'&&panel==='death'&&!s.dead){recover(true);return ''}
  if(a.type==='continue'&&panel==='victory'){closePanel();return ''}
  if(panel)return '当前世界已暂停';
  if(a.type==='speed'&&[0,1,2].includes(a.value)){speed=a.value;return ''}
  if(a.type==='eat'){eat();return ''}
  if(a.type==='gear'&&typeof a.key==='string'&&Object.hasOwn(gears,a.key)){craft(a.key);return ''}
  if(a.type==='trait'&&typeof a.key==='string'&&Object.hasOwn(traits,a.key)){upgrade(a.key);return ''}
  if(a.type==='feed'){feed();return ''}
  let res=Decisions.apply(a,seat);
  if(!res&&['assign','starter','recruit'].includes(a.type)){
   notification=(seat?'二号':'一号')+'伙伴'+({assign:'更新了工单',starter:'规划了寝室',recruit:'邀请新居民加入'})[a.type];until=s.elapsed+2
  }
  return res
 }
 function advance(seconds){
  if(!s||panel||!speed)return;
  remainder+=Math.min(.4,seconds)*speed;
  while(remainder>=1/60&&!panel){tick(1/60);remainder-=1/60}
 }
 // Checkpoints are produced only by this server. Resume a simulation after
 // a worker restart or eviction without starting a fresh planet or roster.
 function restore(d){
  if(d.seed!==seed||d.hard!==hard)throw new Error('Checkpoint does not match expedition');
  picks=d.picks;
  if(!d.s){
   if(picks.length===2)picks=[...picks,null,null];
   draft=d.draft||Residents.draft(seed,picks);
   return
  }
  // begin() is the solo entry path. It resets ongoing strikes and rebuilds
  // power networks. A co-op checkpoint already has exact device/worker state.
  s=d.s;w=s.w;speed=d.speed;page='run';
  if(w.landing){
   Thermal.init(w);
   // A legacy checkpoint may already be hot when a paused room receives its first order.
   Thermal.protect(w,s.buildings)
  }
  Colony.resume(d);
  visible=new Set(d.visible);
  panel=d.panel;killCause=d.killCause;numbers=d.numbers;
  remainder=d.remainder||0;
  if(d.notices)({notification,until,toast,toastTime}=d.notices)
 }
 function summary(){
  return s?{day:day(),planet:w.planet,crew:s.colony.crew.length}:null
 }
 function snapshot(full=false){
  if(!s)return {seed,hard,picks,draft};
  const active=Colony.active.map(r=>({...r,path:full?r.path:r.path.slice(0,1),order:s.colony.orders.indexOf(r.job)}));
  return {seed,hard,picks,s,speed,active,panel,killCause,numbers,remainder,visible:Array.from(visible),
   ...(full?{scheduler:Colony.scheduler(),notices:{notification,until,toast,toastTime}}:{}),
   message:toastTime>0?toast:until>s.elapsed?notification:'',obstacle:Colony.obstacle,revision:Colony.revision}
 }
 return {act,advance,snapshot,restore,summary}
}
module.exports.create=(roomSeed,hardMode)=>{
 const noop=()=>{},scope={roomSeed,hardMode,Coop:{live:true},Sound:{play:noop,scene:noop},visible:new Set(),redrawMap:false,
  resetView:noop,startUI:noop,choose:noop,localStorage:{setItem:noop,removeItem:noop}};
 scope.window=scope;
 return simulation.runInNewContext(scope)
};
