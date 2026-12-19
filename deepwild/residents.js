// A resident's appearance and name stay with them. The array index is only a seat in the roster.
const Residents=(()=>{
 const jobs={dig:'采矿',build:'建造',gather:'采集',tend:'农务',cook:'烹饪',power:'发电',study:'研究'};
 const skills={dig:'采矿',build:'建造',gather:'采集',service:'后勤'};
 const commonTraits={
  lively:['风风火火','总想第一个到工地。','移动快 25%，精力消耗多 12%'],
  steady:['沉着','慢一点，少走弯路。','精力消耗少 20%，移动慢 8%'],
  outgoing:['合群','喜欢边干活边聊天。','三格内有同伴时工作快 22%，独处慢 6%'],
  solitary:['独立','安静的矿道最合心意。','独处工作快 24%，身旁有人时慢 6%'],
  curious:['好学','随身带着一本观察笔记。','工作经验多 30%，饱食消耗多 10%'],
  early:['早起','太阳一出就精神十足。','白天工作快 18%，夜间慢 12%'],
  owl:['夜猫子','天黑了才有干劲。','夜间工作快 30%，白天慢 6%'],
  frugal:['节俭','一块干粮分成三顿吃。','饱食消耗少 25%，移动慢 6%'],
  ambitious:['好胜','越是急活越来劲。','加急工单快 40%，精力消耗多 8%'],
  hearty:['热心','抢着照顾大家的生活。','农务、烹饪和发电快 25%，饱食消耗多 8%']
 };
 const rareTraits={
  resonance:['矿脉共鸣','用敲击声辨认矿层。','采矿快 40%，精力消耗多 10%'],
  starlight:['星图记忆','能背出整本航行日志。','工作经验多 50%，研究快 25%'],
  mechanic:['精密装配','能闭着眼睛排线。','施工快 30%，铺设管线快 60%'],
  bloom:['丰收之手','随身带着故乡的种子。','收田多得 1 份口粮，饱食消耗少 15%']
 };
 const traits={...commonTraits,...rareTraits};
 const ordinaryTraits=Object.keys(commonTraits);
 const first='松鹿青麦云赤溪岚绯橙雨岩谷晓冬星墨沙柏林沐飞小舟知晚澄竹江白初千南春雪安';
 const last='遥川禾芽月舟歌羽秋岚石宁枫霜桥鹿苏野白葵葭朵丘棠青屿茗牧阳芒夏雾兰泉柠风';
 // look identifies an applicant in a command. Pioneer IDs keep named artwork
 // separate from procedurally generated residents in older saves.
 const pioneers=[
  ['阿榛','dig','lively'],['朔风','build','steady'],['芽芽','tend','outgoing'],['铁杉','gather','solitary'],
  ['小满','cook','early'],['长夏','power','curious'],['团团','study','owl'],['秋野','gather','early'],
  ['云笺','study','frugal'],['飞梭','power','ambitious'],['砂糖','dig','solitary'],['麦酥','cook','hearty'],
  ['岩冬','build','lively'],['白帆','gather','frugal'],['曜石','dig','resonance'],['望舒','study','starlight'],
  ['铆钉','build','mechanic'],['花汐','tend','bloom']
 ];
 // The first six IDs also identify the original settlers in old saves.
 const originalCount=6;
 const starters=[0,1,2,3],offerCount=8,rareRate=8,refreshes=3;
 const roster=pioneers.map((_,id)=>id);
 const rareIds=roster.filter(id=>Object.hasOwn(rareTraits,pioneers[id][2]));
 const commonIds=roster.filter(id=>!starters.includes(id)&&!rareIds.includes(id));
 const rare=a=>rareIds.includes(a.pioneer);
 // Portrait keys are never saved. Keep them outside the range of recruit IDs.
 const costumeBase=2**31;
 const art=a=>a.pioneer>=originalCount?costumeBase+a.pioneer:a.look;
 function pioneer(id,look=id){
  const [,specialty,trait]=pioneers[id];
  return {look,pioneer:id,specialty,trait,priorities:preset(specialty)}
 }
 function nameOf(a){
  if(a.pioneer!==undefined)return pioneers[a.pioneer][0];
  if(a.look<originalCount)return pioneers[a.look][0];
  const n=a.look-originalCount,lap=floor(n/(first.length*last.length));
  return first[n%first.length]+last[(n*13+floor(n/first.length))%last.length]+(lap?'·'+(lap+1):'')
 }
 function role(k){return ['build','remove'].includes(k)?'build':k==='tend'?'gather':skills[k]?k:'service'}
 function task(k){return k==='remove'?'build':k}
 function preset(specialty){
  return Object.fromEntries(Object.keys(jobs).map(k=>[k,k===specialty?4:k==='study'?2:3]))
 }
 function offer(seed,look){
  if(look<originalCount)return pioneer(look);
  const n=look-originalCount,batch=floor(n/3),slot=n%3;
  // Stagger professions within each wave, but roll personality independently.
  const roles=Object.keys(jobs);
  const specialty=roles[((Math.imul(seed+11,48271)>>>0)+batch*5+slot*3)%roles.length];
  const rand=stream(seed,look+20000);
  const trait=ordinaryTraits[floor(rand()*ordinaryTraits.length)];
  return {look,trait,specialty,priorities:preset(specialty)}
 }
 // Keep recruitment independent of terrain generation, animation, and the
 // other seat's commands. The server can resume the same draw after reload.
 function stream(seed,salt){
  let n=seed^Math.imul(salt,0x9e3779b9);
  return ()=>{
   n=(n+0x6d2b79f5)|0;
   let x=Math.imul(n^(n>>>15),1|n);
   x^=x+Math.imul(x^(x>>>7),61|x);
   return ((x^(x>>>14))>>>0)/4294967296
  }
 }
 function take(pool,rand,previous=[]){
  const fresh=pool.filter(id=>!previous.includes(id));
  const choices=fresh.length?fresh:pool;
  const choice=choices[floor(rand()*choices.length)];
  pool.splice(pool.indexOf(choice),1);
  return choice
 }
 function lineup(seed,salt,keep=[],blocked=[],previous=[]){
  const rand=stream(seed,salt),ids=starters.slice();
  for(const id of keep)if(!ids.includes(id))ids.push(id);
  const available=id=>!ids.includes(id)&&!blocked.includes(id);
  const common=commonIds.filter(available);
  const special=rareIds.filter(available);
  while(ids.length<offerCount){
   const pool=rand()*100<rareRate&&special.length?special:common;
   ids.push(take(pool,rand,previous))
  }
  return ids
 }
 // Two interleaved pairs keep the original two seats stable in old worlds.
 const selection=(picks,seat)=>[picks[seat],picks[seat+2]].filter(Number.isInteger);
 function draft(seed,picks=[]){
  // Older rooms remember each player's pick but not which cards were shown.
  const offers=[0,1].map(seat=>lineup(seed,0,selection(picks,seat)));
  return {offers,rolls:[0,0],draws:[0,0],ready:[false,false]}
 }
 function choose(seed,d,picks,seat,a){
  const mine=selection(picks,seat),other=selection(picks,1-seat);
  if(a.type==='launch'){
   if(mine.length!==2)return '请先选好两名居民';
   d.ready[seat]=!d.ready[seat];return ''
  }
  if(d.ready[seat])return '取消准备后可重新选择';
  const cards=d.offers[seat];
  const full='已选满两人，点击已选居民可以取消';
  if(a.type!=='pick'&&mine.length===2)return full;
  if(a.type==='pick'){
   if(!cards.includes(a.look))return '这位居民不在本批候选人中';
   if(other.includes(a.look))return '同伴已经选走这位居民';
   if(mine.includes(a.look))mine.splice(mine.indexOf(a.look),1);
   else if(mine.length<2)mine.push(a.look);
   else return full
  }else if(a.type==='shuffle'){
   if(d.rolls[seat]>=refreshes)return '换人次数已用完';
   d.rolls[seat]++;
   d.offers[seat]=lineup(seed,d.rolls[seat]+seat*10,mine,other,cards);
   return ''
  }else if(a.type==='random'){
   const pool=cards.filter(id=>!picks.includes(id));
   const rand=stream(seed,100+seat+2*d.draws[seat]);
   d.draws[seat]++;
   while(mine.length<2)mine.push(take(pool,rand))
  }else return '请先选择开拓者';
  picks[seat]=mine[0]??null;picks[seat+2]=mine[1]??null;
  return ''
 }
 function settle(profile,id,x,y,owner){
  let focus=role(profile.specialty);
  return {...profile,priorities:{...profile.priorities},id,x,y,owner,dir:id%2?-1:1,focus,level:1,xp:0,points:0,
   dig:0,build:0,service:0,gather:0,[focus]:1,food:90,energy:94,air:100,completed:0}
 }
 function migrate(c,seed){
  for(let a of c.crew)if(a.look===undefined){
   let profile=offer(seed,a.id);
   profile.priorities=preset(a.focus==='service'?'power':a.focus);
   Object.assign(a,profile)
  }
  if(!c.candidates){
   c.nextRecruit=0;c.nextLook=Math.max(pioneers.length,c.crew.length);c.candidates=[];
   batch(c,seed)
  }
 }
 function batch(c,seed){
  const rand=stream(seed,c.nextLook+10000);
  const pool=rareIds.filter(id=>!c.crew.some(a=>a.pioneer===id));
  c.candidates=Array.from({length:3},()=>{
   const look=c.nextLook++;
   return pool.length&&rand()*100<rareRate?pioneer(take(pool,rand),look):offer(seed,look)
  });
  c.nextRecruit=0
 }
 function valid(c){
  if(c.candidates===undefined)return c.crew.every(a=>a.look===undefined);
  if(!Array.isArray(c.candidates)||![0,3].includes(c.candidates.length)||!Number.isSafeInteger(c.nextLook)||c.nextLook<originalCount||
    !Number.isFinite(c.nextRecruit)||c.nextRecruit<0)return false;
  let ids=new Set(),named=new Set();
  return [...c.crew,...c.candidates].every(a=>{
   if(!a||!Number.isInteger(a.look)||a.look<0||a.look>=c.nextLook||ids.has(a.look)||!Object.hasOwn(traits,a.trait)||!Object.hasOwn(jobs,a.specialty))return false;
   if(a.pioneer!==undefined){
    if(!Number.isInteger(a.pioneer)||!pioneers[a.pioneer]||named.has(a.pioneer)||
     a.specialty!==pioneers[a.pioneer][1]||a.trait!==pioneers[a.pioneer][2])return false;
    named.add(a.pioneer)
   }
   ids.add(a.look);
   return a.priorities&&Object.keys(jobs).every(k=>Number.isInteger(a.priorities[k])&&a.priorities[k]>=0&&a.priorities[k]<=5)
  })
 }
 function speed(a,j){
  switch(a.trait){
   case 'outgoing':case 'solitary':{
    let near=s.colony.crew.some(b=>a!==b&&(a.x-b.x)**2+(a.y-b.y)**2<=9);
    return a.trait==='outgoing'?(near?1.22:.94):(near?.94:1.24)
   }
   case 'resonance':return j.kind==='dig'?1.4:1;
   case 'starlight':return j.kind==='study'?1.25:1;
   case 'mechanic':return j.kind!=='build'?1:['wire','heavywire','duct','pipe'].includes(j.plan)?1.6:1.3;
   case 'early':return nightAt()>.4?.88:1.18;
   case 'owl':return nightAt()>.4?1.30:.94;
   case 'ambitious':return j.priority?1.4:1;
   case 'hearty':return ['tend','cook','power'].includes(j.kind)?1.25:1;
   default:return 1
  }
 }
 function experience(a,n){
  if(a.trait==='starlight')return 1.5*n;
  return a.trait==='curious'?Math.round(n*1.3):n
 }
 const harvest=a=>3+(a.gather>=3?1:0)+(a.trait==='bloom'?1:0);
 const move={lively:1.25,steady:.92,frugal:.94},food={bloom:.85,curious:1.1,frugal:.75,hearty:1.08},energy={resonance:1.1,lively:1.12,steady:.8,ambitious:1.08};
 return {
  jobs,traits,skills,role,task,preset,nameOf,art,costumeBase,
  pioneer,rare,rareRate,refreshes,draft,choose,selection,offer,batch,settle,valid,migrate,
  speed,move,food,energy,experience,harvest
 }
})();
