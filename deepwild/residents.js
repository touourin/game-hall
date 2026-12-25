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
  bloom:['丰收之手','随身带着故乡的种子。','收田多得 1 份口粮，饱食消耗少 15%'],
  forager:['细心','会给碰见的每一种菇画小像。','采集快 35%，饱食消耗少 10%'],
  pepper:['急性子','火还没点就先把菜切好了。','烹饪快 45%，移动快 10%'],
  rhythm:['乐天派','什么杂音都能听出节拍。','发电时精力消耗少 45%'],
  diver:['沉得住气','喜欢听气泡掠过头盔的声音。','缺氧时储氧消耗少 45%'],
  fossil:['寻根问底','每块石头都要翻到背面看看。','采矿经验多 50%，采矿快 20%'],
  origami:['巧思','总把草稿折成会飞的模型。','研究快 40%，精力消耗少 10%']
 };
 const legendaryTraits={
  glacier:['冰川耐力','曾在极夜独自掘穿冰川。','采矿快 50%，精力消耗少 15%'],
  artisan:['百工巧手','把每间屋子都当成一台精密仪器。','建造和拆除快 50%'],
  feast:['四季食谱','再贫瘠的星球也能种出好味道。','农务和烹饪快 40%'],
  thunder:['不知疲倦','只要鼓点不停，就还能再跑一圈。','发电时精力消耗少 60%'],
  sunroot:['向阳','随身带的花盆永远朝着光。','农务快 50%，收田多得 1 份口粮'],
  nocturne:['夜行客','白天睡不着，夜里看得最清楚。','采集快 45%，夜间移动快 40%'],
  meteor:['迎难而上','偏爱需要聚焦光束才能切开的硬矿。','开采晶矿、金脉和玄武岩快 80%'],
  sonar:['好奇心','把脚下的回声录成了整本地图。','研究快 55%，工作经验多 30%'],
  remedy:['体贴','不尝一口，总怕伙伴嫌药太苦。','烹饪快 35%，每锅多做 1 份热餐'],
  weaver:['心灵手巧','把施工线拉得像琴弦一样齐。','建造快 40%，铺设管线快 80%']
 };
 const traits={...commonTraits,...rareTraits,...legendaryTraits};
 const ordinaryTraits=Object.keys(commonTraits);
 const first='松鹿青麦云赤溪岚绯橙雨岩谷晓冬星墨沙柏林沐飞小舟知晚澄竹江白初千南春雪安';
 const last='遥川禾芽月舟歌羽秋岚石宁枫霜桥鹿苏野白葵葭朵丘棠青屿茗牧阳芒夏雾兰泉柠风';
 const fluidLine=k=>!!Thermal.lineLayer(k);
 // look identifies an applicant in a command. Pioneer IDs keep named artwork
 // separate from procedurally generated residents in older saves.
 // A signature can modify a rate or run once after successful work.
 // Look up the effect by ID so changes to the displayed name don't affect play.
 const signatures={
  drill:{work:j=>j.kind==='dig'&&[3,4].includes(block(j.x,j.y))?1.25:1},
  joinery:{work:j=>j.kind==='build'&&['wall','ladder'].includes(j.plan)?1.3:1},
  seed:{seed:1},
  scout:{walk:kind=>kind==='gather'?1.35:1},
  stew:{meals:1},
  dynamo:{energy:kind=>kind==='power'?.65:1},
  night:{work:j=>j.kind==='study'&&nightAt()>.4?1.4:1},
  lumber:{tree:true},
  teach:{study:teach},
  recharge:{power:a=>restoreEnergy(a,5)},
  chisel:{work:j=>j.kind==='dig'&&[2,6].includes(block(j.x,j.y))?1.3:1},
  hearth:{cook:a=>companions(a).forEach(b=>restoreEnergy(b,8))},
  furniture:{work:j=>j.kind==='build'&&['bed','door','locker'].includes(j.plan)?1.35:1},
  retreat:{walk:kind=>kind==='escape'?1.5:1},
  prospect:{dig:prospect},
  stars:{study:a=>restoreEnergy(a,12)},
  salvage:{work:j=>j.kind==='remove'?1.5:1},
  pollen:{tend:pollinate},
  refine:{dig(a,j,ore){
   if(ore===3||ore===4)gain({[loot[ore]]:1},j.x+.5,j.y)
  }},
  rig:{walk:kind=>task(kind)==='build'?1.5:1,energy:kind=>task(kind)==='build'?.75:1},
  banquet:{meals:2,cook:a=>companions(a).forEach(b=>restoreEnergy(b,5))},
  basket:{gather(o){
   if(o.kind==='berry'||o.kind==='mushroom')gain({food:1,seed:1},o.x+.5,o.y)
  }},
  aroma:{cook:a=>companions(a).forEach(b=>{b.food=Math.min(100,b.food+10)})},
  tempo:{power:a=>companions(a).forEach(b=>restoreEnergy(b,4))},
  seal:{work:j=>j.kind==='build'&&(fluidLine(j.plan)||['pump','outlet','gaspump','gasout','gasfilter','heatpipe'].includes(j.plan))?1.65:1},
  strata:{dig:excavate},
  paper:{study:mentor},
  surge:{mill:1.5},
  sprout:{tend(a,j,farm){Husbandry.advanceCrop(farm,35)}},
  rewild:{gather(o){
   if(o.ready>s.elapsed)o.ready=s.elapsed+(o.ready-s.elapsed)/2
  }},
  smelt:{dig(a,j,ore){
   if(ore===5||ore===8)gain({[loot[ore]]:1},j.x+.5,j.y)
  }},
  echo:{study(a,j){
   if(Survey.chartPocket(w,s.seen,j))float(j.x+.5,j.y-1,'鲸歌 · 发现气室')
  }},
  tonic:{meals:1,cook(a){
   for(const b of s.colony.crew)if(nearby(a,b)){
    b.exposure=0;b.sick=false;restoreEnergy(b,8)
   }
  }},
  loom:{constructionAura:1.25}
 };
 function restoreEnergy(a,n){a.energy=Math.min(100,a.energy+n)}
 const nearby=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2<=9;
 const companions=a=>s.colony.crew.filter(b=>a!==b&&nearby(a,b));
 function teach(a,j,award){
  for(const b of companions(a))if(b.level<10){
   award(b,3);
   float(b.x+.5,b.y-1,'讲习 · 经验 +3')
  }
 }
 function mentor(a,j,award){
  let pupil;
  for(const b of s.colony.crew){
   if(b===a||b.level>=10)continue;
   if(!pupil||b.level<pupil.level||b.level===pupil.level&&b.xp<pupil.xp)pupil=b
  }
  if(!pupil)return;
  award(pupil,6);
  float(pupil.x+.5,pupil.y-1,'纸鹤 · 经验 +6')
 }
 function excavate(a,j,ore){
  if(ore!==2&&ore!==6)return;
  a.oreCount=((a.oreCount||0)+1)%4;
  if(!a.oreCount)gain({coal:1},j.x+.5,j.y)
 }
 function prospect(a,j,ore){
  if(![3,4,5,8].includes(ore))return;
  a.oreCount=((a.oreCount||0)+1)%4;
  if(!a.oreCount)gain({[loot[ore]]:1},j.x+.5,j.y)
 }
 function pollinate(a,j){
  for(const farm of s.buildings){
   if(farm.kind!=='farm'||!farm.active||!nearby(j,farm)||farm.x===j.x&&farm.y===j.y)continue;
   Husbandry.advanceCrop(farm,12)
  }
 }
 // The position of each entry is a permanent save ID. New entries go at the end.
 const pioneers=[
  ['砾火','dig','lively','drill','裂岩钻','开采铜脉和煤层快 25%'],
  ['弦尺','build','steady','joinery','榫卯术','砌墙和架梯快 30%'],
  ['桑露','tend','outgoing','seed','留种','每次收田多得 1 颗种子'],
  ['逐风','gather','solitary','scout','疾行','前往采集点时移速提高 35%'],
  ['栗酥','cook','early','stew','炖煮','每锅多做 1 份热餐'],
  ['霆光','power','curious','dynamo','稳压','踩踏轮时精力消耗少 35%'],
  ['团团','study','owl','night','夜读','夜间在研究台学习快 40%'],
  ['秋野','gather','early','lumber','伐木','每次伐木多得 1 份木材'],
  ['云笺','study','frugal','teach','讲习','完成研究时，三格内同伴获 3 经验'],
  ['飞梭','power','ambitious','recharge','回充','每轮发电结束恢复 5 精力'],
  ['砂糖','dig','solitary','chisel','凿石','挖普通岩石和玄武岩快 30%'],
  ['麦酥','cook','hearty','hearth','暖炉','做饭后，三格内同伴恢复 8 精力'],
  ['岩冬','build','lively','furniture','精工','建造床、门和储物柜快 35%'],
  ['白帆','gather','frugal','retreat','踏浪','遇险撤离时移速提高 50%'],
  ['曜石','dig','resonance','prospect','勘脉','每采 4 格矿脉，多得 1 份该矿'],
  ['望舒','study','starlight','stars','观星','完成研究时恢复 12 精力'],
  ['铆钉','build','mechanic','salvage','快拆','拆除设施与管线快 50%'],
  ['花汐','tend','bloom','pollen','授粉','收田后，三格内生长中的田快进 12 秒'],
  ['玄霜','dig','glacier','refine','精炼','每挖一格铜脉或煤层，多得 1 份该矿'],
  ['曦轮','build','artisan','rig','助力臂','施工和拆除时移速快 50%，精力消耗少 25%'],
  ['铃兰','cook','feast','banquet','星宴','每锅多做 2 份热餐，三格内同伴恢复 5 精力'],
  ['苔铃','gather','forager','basket','菌伞篮','采野莓或蘑菇多得 1 份口粮和 1 颗种子'],
  ['椒焰','cook','pepper','aroma','开胃香','做饭后，三格内同伴恢复 10 饱食'],
  ['磁音','power','rhythm','tempo','齐拍','每轮发电结束，三格内同伴恢复 4 精力'],
  ['澜舟','build','diver','seal','水密扳手','建造水泵、气泵、出口、过滤器和各类管道快 65%'],
  ['赤砾','dig','fossil','strata','寻煤','每挖 4 格岩石或玄武岩，多得 1 份煤炭'],
  ['霓羽','study','origami','paper','传书纸鹤','研究完成后给全队等级最低的同伴 6 经验'],
  ['雷铎','power','thunder','surge','雷鼓','亲自踩踏时，踏轮发电从 6 提升到 9 kW'],
  ['鹿葵','tend','sunroot','sprout','宿根','收田后保留 35 秒生长进度'],
  ['夜航','gather','nocturne','rewild','留芽','采过的树、野莓和蘑菇再生时间减半'],
  ['燧星','dig','meteor','smelt','熔晶','每开采一格晶矿或金脉，多得 1 份该矿'],
  ['云鲸','study','sonar','echo','鲸歌','每次完成研究，探明最近一座未知气室的位置'],
  ['绯绫','cook','remedy','tonic','药膳','做饭后，自己和三格内同伴消除污染病并恢复 8 精力'],
  ['织光','build','weaver','loom','引线','三格内其他居民的建造速度提高 25%']
 ].map(([name,specialty,trait,key,skill,desc])=>({
  name,specialty,trait,signature:{name:skill,desc,...signatures[key]}
 }));
 const talents={
  stride:{name:'轻步',desc:'移动速度提高 15%'},
  breath:{name:'调息',desc:'储氧消耗少 35%，撤离快 20%'},
  rest:{name:'深眠',desc:'在床上睡眠时精力恢复快 30%'},
  ration:{name:'节粮',desc:'饱食消耗少 15%'},
  miner:{name:'掘进',desc:'开挖速度提高 15%'},
  mason:{name:'营造',desc:'施工速度提高 15%'},
  botany:{name:'园艺',desc:'采集和农务速度提高 20%'},
  mentor:{name:'切磋',desc:'三格内有同伴时，经验多 20%'}
 };
 // The first six IDs also identify the original settlers in old saves.
 const originalCount=6;
 const starters=[0,1,2,3],offerCount=8,refreshes=3;
 const soloRates={rare:20,legendary:5},duoRates={rare:8,legendary:3};
 const recruitRates=solo=>solo?soloRates:duoRates;
 const roster=pioneers.map((_,id)=>id);
 const rareIds=roster.filter(id=>Object.hasOwn(rareTraits,pioneers[id].trait));
 const legendaryIds=roster.filter(id=>Object.hasOwn(legendaryTraits,pioneers[id].trait));
 const commonIds=roster.filter(id=>!starters.includes(id)&&Object.hasOwn(commonTraits,pioneers[id].trait));
 const rare=a=>rareIds.includes(a.pioneer);
 const legendary=a=>legendaryIds.includes(a.pioneer);
 // Portrait keys are never saved. Keep them outside the range of recruit IDs.
 const costumeBase=2**31;
 const art=a=>a.pioneer>=originalCount?costumeBase+a.pioneer:a.look;
 // Unnamed travelers learn the signature of the first pioneer in their trade.
 const teachers=new Map();
 for(const p of pioneers)if(!teachers.has(p.specialty))teachers.set(p.specialty,p);
 function signature(a){
  const id=a.pioneer??(a.look<originalCount?a.look:null);
  return (pioneers[id]||teachers.get(a.specialty)).signature
 }
 const slots=a=>Number(a.level>=2)+Number(a.level>=5);
 const equipped=(a,key)=>a.talents?.includes(key)===true;
 function equip(a,key,on){
  if(typeof on!=='boolean'||!Object.hasOwn(talents,key))return '未知进阶技能';
  const learned=a.talents||[];
  if(equipped(a,key)===on)return '';
  if(on&&learned.length>=slots(a))return slots(a)?'进阶技能位已满，请先卸下一项':'升到 2 级后解锁进阶技能';
  a.talents=on?[...learned,key]:learned.filter(k=>k!==key);
  return ''
 }
 function pioneer(id,look=id){
  const {specialty,trait}=pioneers[id];
  return {look,pioneer:id,specialty,trait,priorities:preset(specialty)}
 }
 function nameOf(a){
  if(a.pioneer!==undefined)return pioneers[a.pioneer].name;
  if(a.look<originalCount)return pioneers[a.look].name;
  const n=a.look-originalCount,lap=floor(n/(first.length*last.length));
  return first[n%first.length]+last[(n*13+floor(n/first.length))%last.length]+(lap?'·'+(lap+1):'')
 }
 function role(k){return ['build','remove'].includes(k)?'build':task(k)==='tend'?'gather':skills[k]?k:'service'}
 function task(k){return k==='capture'?'tend':k==='remove'?'build':k}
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
 // Use one roll per slot for both waves and founders. A depleted tier falls
 // back to a common resident without changing the odds of the other tier.
 function specialDraw(solo,available){
  const rares=rareIds.filter(available);
  const legends=legendaryIds.filter(available);
  const rates=recruitRates(solo);
  return (rand,previous)=>{
   const roll=rand()*100;
   if(roll<rates.rare)return rares.length?take(rares,rand,previous):null;
   if(roll<rates.rare+rates.legendary&&legends.length)return take(legends,rand,previous);
   return null
  }
 }
 function lineup(seed,salt,solo,keep=[],blocked=[],previous=[]){
  const rand=stream(seed,salt),ids=starters.slice();
  for(const id of keep)if(!ids.includes(id))ids.push(id);
  const available=id=>!ids.includes(id)&&!blocked.includes(id);
  const common=commonIds.filter(available);
  const draw=specialDraw(solo,available);
  while(ids.length<offerCount){
   ids.push(draw(rand,previous)??take(common,rand,previous))
  }
  return ids
 }
 // Two interleaved pairs keep the original two seats stable in old worlds.
 const selection=(picks,seat)=>[picks[seat],picks[seat+2]].filter(Number.isInteger);
 function draft(seed,picks=[],solo=false){
  // Older rooms remember each player's pick but not which cards were shown.
  const offers=[0,1].map(seat=>lineup(seed,0,solo,selection(picks,seat)));
  return {offers,rolls:[0,0],draws:[0,0],ready:[false,false],...(solo?{solo}:{})}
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
   d.offers[seat]=lineup(seed,d.rolls[seat]+seat*10,d.solo,mine,other,cards);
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
 function migrate(c,seed,solo=false){
  for(let a of c.crew)if(a.look===undefined){
   let profile=offer(seed,a.id);
   profile.priorities=preset(a.focus==='service'?'power':a.focus);
   Object.assign(a,profile)
  }
  if(!c.candidates){
   // Traveler command IDs must not overlap any founder in either mode.
   c.nextLook=Math.max(pioneers.length,c.crew.length);
   batch(c,seed,solo)
  }
 }
 function batch(c,seed,solo=false){
  const rand=stream(seed,c.nextLook+10000);
  const draw=specialDraw(solo,id=>!c.crew.some(a=>a.pioneer===id));
  c.candidates=Array.from({length:3},()=>{
   const look=c.nextLook++,id=draw(rand);
   return id===null?offer(seed,look):pioneer(id,look)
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
   if(a.talents!==undefined&&(!Array.isArray(a.talents)||a.talents.length>slots(a)||
      new Set(a.talents).size!==a.talents.length||!a.talents.every(k=>typeof k==='string'&&Object.hasOwn(talents,k))))return false;
   if(a.oreCount!==undefined&&(!Number.isInteger(a.oreCount)||a.oreCount<0||a.oreCount>=4))return false;
   if(a.pioneer!==undefined){
    if(!Number.isInteger(a.pioneer)||!pioneers[a.pioneer]||named.has(a.pioneer)||
     a.specialty!==pioneers[a.pioneer].specialty||a.trait!==pioneers[a.pioneer].trait)return false;
    named.add(a.pioneer)
   }
   ids.add(a.look);
   return a.priorities&&Object.keys(jobs).every(k=>Number.isInteger(a.priorities[k])&&a.priorities[k]>=0&&a.priorities[k]<=5)
  })
 }
 function workRate(a,j){
  const personal=signature(a).work?.(j)??1;
  let support=1;
  if(j.kind==='build')for(const b of s.colony.crew){
   if(b!==a&&nearby(a,b))support=Math.max(support,signature(b).constructionAura||1)
  }
  const talent={dig:'miner',build:'mason',gather:'botany',tend:'botany',capture:'botany'}[j.kind];
  const trained=equipped(a,talent)?(talent==='botany'?1.2:1.15):1;
  return speed(a,j)*personal*trained*support
 }
 function walking(a,kind){
  const escape=kind==='escape'&&equipped(a,'breath')?1.2:1;
  const night=a.trait==='nocturne'&&nightAt()>.4?1.4:1;
  return (move[a.trait]||1)*(signature(a).walk?.(kind)??1)*(equipped(a,'stride')?1.15:1)*escape*night
 }
 function exertion(a,kind){
  if(kind==='power'&&a.trait==='rhythm')return .55;
  if(kind==='power'&&a.trait==='thunder')return .4;
  return (energy[a.trait]||1)*(signature(a).energy?.(kind)??1)
 }
 function airUse(a){
  return (equipped(a,'breath')?3.9:6)*(a.trait==='diver'?.55:1)
 }
 function speed(a,j){
  switch(a.trait){
   case 'outgoing':case 'solitary':{
    const near=s.colony.crew.some(b=>a!==b&&nearby(a,b));
    return a.trait==='outgoing'?(near?1.22:.94):(near?.94:1.24)
   }
   case 'resonance':return j.kind==='dig'?1.4:1;
   case 'starlight':return j.kind==='study'?1.25:1;
   case 'mechanic':return j.kind!=='build'?1:fluidLine(j.plan)||['wire','heavywire'].includes(j.plan)?1.6:1.3;
   case 'glacier':return j.kind==='dig'?1.5:1;
   case 'artisan':return task(j.kind)==='build'?1.5:1;
   case 'feast':return ['cook','tend'].includes(task(j.kind))?1.4:1;
   case 'forager':return j.kind==='gather'?1.35:1;
   case 'pepper':return j.kind==='cook'?1.45:1;
   case 'fossil':return j.kind==='dig'?1.2:1;
   case 'origami':return j.kind==='study'?1.4:1;
   case 'sunroot':return task(j.kind)==='tend'?1.5:1;
   case 'nocturne':return j.kind==='gather'?1.45:1;
   case 'meteor':return j.kind==='dig'&&[5,6,8].includes(block(j.x,j.y))?1.8:1;
   case 'sonar':return j.kind==='study'?1.55:1;
   case 'remedy':return j.kind==='cook'?1.35:1;
   case 'weaver':return j.kind!=='build'?1:conduitLayer(j.plan)?1.8:1.4;
   case 'early':return nightAt()>.4?.88:1.18;
   case 'owl':return nightAt()>.4?1.30:.94;
   case 'ambitious':return j.priority?1.4:1;
   case 'hearty':return ['tend','cook','power'].includes(task(j.kind))?1.25:1;
   default:return 1
  }
 }
 function experience(a,n,kind){
  if(a.trait==='fossil'&&kind==='dig')n*=1.5;
  if(a.trait==='sonar')n*=1.3;
  if(a.trait==='starlight')n*=1.5;
  if(a.trait==='curious')n=Math.round(n*1.3);
  return equipped(a,'mentor')&&s.colony.crew.some(b=>a!==b&&nearby(a,b))?n*1.2:n
 }
 const harvest=a=>3+(a.gather>=3?1:0)+(['bloom','sunroot'].includes(a.trait)?1:0);
 const move={lively:1.25,steady:.92,frugal:.94,pepper:1.1};
 const food={bloom:.85,curious:1.1,frugal:.75,hearty:1.08,forager:.9};
 const energy={resonance:1.1,glacier:.85,lively:1.12,steady:.8,ambitious:1.08,origami:.9};
 return {
  jobs,traits,skills,role,task,preset,nameOf,art,costumeBase,
  talents,signature,slots,equip,equipped,
  pioneer,roster,rare,legendary,recruitRates,refreshes,draft,choose,selection,offer,batch,settle,valid,migrate,
  speed,move,food,energy,experience,harvest,workRate,walking,exertion,airUse
 }
})();
