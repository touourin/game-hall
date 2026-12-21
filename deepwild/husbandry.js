// The browser and the co-op worker share these rules. A plot's age stays
// on the original 0..95 scale for old saves, artwork and resident abilities.
const Husbandry=(()=>{
 'use strict';
 const ripe=95,capacity=3,lureTime=18,juvenileTime=45,gestation=165,mealTime=90;
 function crop(name,min,max,seconds,produce,tip,water='',dark=false){
  const air=dark?'避光，二氧化碳 ≥ 12':'有光，可呼吸';
  const supply=water?'每茬用 1 份'+Liquid.types[water].name:'无需灌溉';
  const needs=min+'～'+max+'℃ · '+air;
  const yieldText=seconds+' 秒 · '+supply+' · '+Object.entries(produce).map(([k,v])=>names[k]+' ×'+v).join('、');
  return {name,min,max,seconds,needs,yield:yieldText,tip,produce,water,dark}
 }
 const crops={
  grain:crop('穗谷',0,48,95,{food:3,seed:1},'开局的耐旱作物。保持通风，避免被淹。种在花园里再用生长灯补光，两项加速可以叠加。'),
  frost:crop('霜莓',-12,16,120,{food:6,seed:1},'适合低温种植。让淡水先进入田圃再降温，水管结冰后不能灌溉。','water'),
  cap:crop('灯伞菇',6,34,80,{food:4,seed:1},'避开着陆舱和灯光，在低处积存二氧化碳。把可呼吸的工作通道留在田边，方便居民收获。','',true),
  salt:crop('盐穗菜',10,48,110,{food:5,seed:2},'适合温暖的盐湖区。水泵指定盐水，别把深水直接引进农田。','brine'),
  fodder:crop('绒荚草',5,40,75,{food:1,seed:5},'大量结籽，适合为绒耳兽和蜜翅鸟储备饲料。','water'),
  ember:crop('炭藤',30,55,125,{coal:3,seed:1},'把污水送进温暖的田圃收获燃料。收获时注意通风降温，防止居民中暑。','sewage')
 };
 function animal(name,min,max,seconds,feed,product,units,goods,tip){
  const needs=min+'～'+max+'℃ · 可呼吸 · 干地';
  const yieldText='捕捉和补食各用 1 份'+names[feed]+' · 每只成体 '+seconds+' 秒产'+product+'（'+names[goods]+' ×'+units+'）';
  return {name,min,max,seconds,feed,product,units,goods,needs,yield:yieldText,tip}
 }
 const animals={
  puff:animal('绒耳兽',-10,32,68,'seed','鲜奶',3,'food','耐寒怕热。捕捉前先留出种子，鲜奶随收取计入口粮。收获时的粪肥可促进邻田生长。'),
  beetle:animal('岩甲虫',12,52,86,'stone','煤粒',2,'coal','耐热的食石甲虫。提前在仓库储备石料，防止与建筑工单争抢原料。'),
  glider:animal('蜜翅鸟',8,38,55,'seed','鸟蛋',2,'food','适合搭配绒荚草。收蛋时为附近所有田圃授粉，额外推进生长。')
 };
 const plot=b=>b.kind==='farm';
 const keyOf=b=>plot(b)?b.crop||'grain':b.species||'puff';
 const trait=b=>(plot(b)?crops:animals)[keyOf(b)];
 const slot=b=>b.y*w.w+b.x;
 function setup(b){
  if(plot(b)){b.crop='grain';b.active=false}
  if(b.kind==='ranch'){
   Object.assign(b,{species:'puff',count:0,young:0,breed:true,batch:0,age:0,
    lure:0,feed:0,health:100,nest:0,active:false})
  }
 }
 function refundBait(b){
  if(b.kind==='ranch'&&b.lure){
   s.inv[trait(b).feed]++;
   b.lure=0
  }
 }
 function configure(b,key,value){
  if(!b)return '请点选田圃或牧场';
  if(key==='crop'&&plot(b)&&typeof value==='string'&&Object.hasOwn(crops,value)){
   if(keyOf(b)===value)return '';
   if(b.age>=ripe)return '作物已成熟，请先收获';
   b.crop=value;b.active=false;b.age=0;b.irrigated=false;b.fertile=false;
   return ''
  }
  if(b.kind!=='ranch')return '请检查设施与品种';
  if(key==='breed'&&typeof value==='boolean'){b.breed=value;return ''}
  if(key==='species'&&typeof value==='string'&&Object.hasOwn(animals,value)){
   if(keyOf(b)===value)return '';
   if(b.count)return '牧场已有动物，不能更换品种';
   if(WildCapture.reserved(b))return '有捕捉工单预留栏位，请先取消工单';
   refundBait(b);
   b.species=value;
   return ''
  }
  return '请选择图鉴内的品种'
 }
 function light(b){
  const close=o=>o.active&&dist(o.x,o.y,b.x,b.y)<=5;
  if(s.buildings.some(o=>o.kind==='lamp'&&close(o)))return 2;
  if(w.landing&&dist(b.x,b.y,w.landing.x,w.landing.y)<=6||
     b.y<w.surface[b.x]&&nightAt()<.54||
     s.buildings.some(o=>['torch','camp','fire'].includes(o.kind)&&close(o)))return 1;
  return 0
 }
 function stress(b,spec=trait(b),lit){
  if(wet(b.x,b.y))return '已淹水';
  if(w.landing){
   const t=Thermal.at(w,slot(b));
   if(t<spec.min)return '温度过低';
   if(t>spec.max)return '温度过高'
  }
  if(spec.dark){
   if(lit)return '需要避光';
   if(Gas.amount(w.gas[slot(b)],1)<12)return '二氧化碳不足'
  }else{
   if(!Geology.freshAir(w,b.x,b.y))return '空气不宜呼吸';
   if(plot(b)&&!lit)return '光照不足'
  }
  return ''
 }
 // Use only a matching, unfrozen drop in the pipe behind this plot, or
 // accessible surface liquid directly touching it. Never drain through walls.
 function irrigate(b,key){
  const i=slot(b),p=w.pipeContents?.[i];
  if(p?.key===key&&!p.phase){
   delete w.pipeContents[i];
   w.pipes[i]=0;delete w.pipeFlow?.[i];
   return true
  }
  for(const j of [i,i-1,i+1,i-w.w,i+w.w]){
   if(w.tiles[j]||!Liquid.amount(w,j,key))continue;
   Liquid.change(w,j,key,-1);return true
  }
  return false
 }
 function advanceCrop(b,seconds){
  b.age=Math.min(ripe,b.age+seconds*(ripe/trait(b).seconds))
 }
 function grow(b,dt){
  const spec=trait(b),lit=light(b);
  b.active=!stress(b,spec,lit);
  if(!b.active||b.age>=ripe)return;
  if(spec.water&&!b.irrigated){
   if(!irrigate(b,spec.water)){b.active=false;return}
   b.irrigated=true
  }
  const rate=(lit===2?1.35:1)*(Habitat.benefit(b.x,b.y)==='garden'?1.5:1)*(b.fertile?1.25:1);
  advanceCrop(b,dt*rate)
 }
 function harvest(b,worker,job){
  if(b.age<ripe)return false;
  const goods={...trait(b).produce};
  if(goods.food)goods.food+=worker?Residents.harvest(worker)-3:Number(!!s.skills.cook);
  const skill=worker&&Residents.signature(worker);
  goods.seed+=skill?.seed||0;
  b.age=0;b.irrigated=false;b.fertile=false;s.harvest++;
  gain(goods,b.x,b.y);skill?.tend?.(worker,job,b);
  Expedition.record(0);
  return true
 }
 // The herd is a small cohort. Its shared feeder measures remaining
 // animal-seconds. A juvenile occupies one place and eats but produces nothing.
 const adults=b=>b.count-Number(b.young>0);
 function task(b){
  if(plot(b))return b.age>=ripe?'harvest':'';
  const spec=trait(b);
  if(b.batch)return 'collect';
  if(!s.inv[spec.feed]||stress(b,spec))return '';
  if(!b.count)return '';
  return b.feed<=12*b.count?'feed':''
 }
 function fertilize(b){
  const origin=slot(b),nearby=Gas.intake(w,origin,4,1);
  const plots=s.buildings.filter(o=>plot(o)&&o.age<ripe&&nearby.includes(slot(o)));
  const first=plots.find(o=>!o.fertile);
  if(first)first.fertile=true;
  if(b.species==='glider')for(const o of plots){
   if(o.active)advanceCrop(o,8)
  }
 }
 function tend(b,worker,job){
  if(!b||!['farm','ranch'].includes(b.kind))return false;
  const action=task(b);
  if(!action||job.routine&&job.routine!==action)return false;
  if(plot(b))return harvest(b,worker,job);
  const spec=trait(b);
  if(action==='collect'){
   gain({[spec.goods]:spec.units*b.batch},b.x,b.y);
   b.age=0;b.batch=0;fertilize(b)
  }else{
   s.inv[spec.feed]--;
   b.feed+=mealTime;
   float(b.x,b.y,'已补食')
  }
  return true
 }
 // The resident paid for one meal at pickup. Only delivery fills the slot.
 function admit(b,animal){
  if(b.kind!=='ranch'||b.species!==animal.species||animal.young||b.count>=capacity||b.lure||stress(b))return false;
  b.count++;b.feed+=mealTime;
  float(b.x,b.y,trait(b).name+' 入住');
  return true
 }
 function rear(b,dt){
  const spec=trait(b),safe=!stress(b,spec);
  b.active=false;
  if(!b.count){
   // Finish bait already paid for in older saves. New pens wait for a capture.
   if(safe&&b.lure>0){
    b.lure=Math.max(0,b.lure-dt);
    if(!b.lure){
     b.count=1;b.feed=mealTime;
     float(b.x,b.y,spec.name+' 入住')
    }
   }
   return
  }
  if(!safe||b.feed<=0){
   b.health=Math.max(0,b.health-dt*(safe?.55:1.25));
   if(!b.health){
    const {species,breed}=b;
    setup(b);b.species=species;b.breed=breed;
    tell('牧场失去适宜环境或长期断粮，'+spec.name+' 已离开')
   }
   return
  }
  b.active=true;b.health=Math.min(100,b.health+dt*.5);
  b.feed=Math.max(0,b.feed-dt*b.count);
  if(b.young>0)b.young=Math.max(0,b.young-dt);
  else if(b.breed&&b.count+WildCapture.reserved(b)<capacity){
   b.nest+=dt;
   if(b.nest>=gestation){
    b.count++;b.young=juvenileTime;b.nest=0;
    float(b.x,b.y,spec.name+' 幼崽出生')
   }
  }
  // Lock in the yield when it becomes available, even if the calf grows
  // up before a resident arrives to collect it.
  if(!b.batch){
   b.age=Math.min(spec.seconds,b.age+dt);
   if(b.age===spec.seconds)b.batch=adults(b)
  }
 }
 function read(b){
  const key=keyOf(b),spec=trait(b),name=spec.name;
  const reason=stress(b,spec,plot(b)&&light(b));
  if(plot(b)){
   const mature=b.age>=ripe;
   const supply=spec.water?Liquid.types[spec.water].name:'';
   const dry=supply&&!b.irrigated;
   const status=mature?'待收获':reason||(dry?'缺'+supply:'生长中');
   const detail=[];
   if(mature)detail.push('开启自动备货，安排农务');
   else if(dry)detail.push('同格铺水管或从邻格引入'+supply);
   else if(supply)detail.push('已灌溉');
   if(b.fertile)detail.push('施肥 +25%');
   if(Habitat.benefit(b.x,b.y)==='garden')detail.push('花园 +50%');
   if(!spec.dark&&light(b)===2)detail.push('补光 +35%');
   return {key,name,status,progress:Math.floor(100*b.age/ripe),blocked:!mature&&!!(reason||dry),
    detail:detail.join(' · ')||spec.needs}
  }
  const feed=names[spec.feed],breeding=b.breed,reserved=WildCapture.reserved(b);
  if(!b.count){
   const status=reason||(b.lure?'诱捕中':reserved?'捕捉中':'等待捕捉');
   const detail=b.lure?'还需 '+Math.ceil(b.lure)+' 秒':reserved?'已预留 '+reserved+' 个栏位':
    '按 Q 点选野生'+name+'成体 · 需 1 份'+feed;
   return {key,name,breeding,status,progress:b.lure?Math.floor(100*(1-b.lure/lureTime)):0,blocked:!!reason,detail}
  }
  const hunger=!b.feed?'断粮 · 需'+feed:'';
  const status=reason||hunger||(b.batch?'待收'+spec.product+' ×'+b.batch*spec.units:'饲养中');
  const young=b.young?'幼崽 '+Math.ceil(b.young)+' 秒长大':b.count>=capacity?'已满栏':reserved?'已预留 '+reserved+' 个栏位':
   breeding?'繁殖还需 '+Math.ceil(gestation-b.nest)+' 秒':'繁殖已暂停';
  const detail=b.count+'/'+capacity+' 只 · 健康 '+Math.ceil(b.health)+' · 余粮 '+Math.ceil(b.feed/b.count)+' 秒 · '+young;
  return {key,name,breeding,status,progress:Math.floor(100*b.age/spec.seconds),blocked:!!(reason||hunger),detail}
 }
 function valid(b){
  const range=(n,max)=>Number.isFinite(n)&&n>=0&&n<=max;
  const allowed=(table,k)=>typeof k==='string'&&Object.hasOwn(table,k);
  if((plot(b)||b.kind==='ranch')&&b.owner!==undefined&&![0,1].includes(b.owner))return false;
  if(plot(b)){
   return (b.crop===undefined||allowed(crops,b.crop))&&range(b.age,ripe)&&
    ['irrigated','fertile'].every(k=>b[k]===undefined||typeof b[k]==='boolean')
  }
  if(b.kind!=='ranch')return true;
  if(!allowed(animals,b.species)||!Number.isInteger(b.count)||!range(b.count,capacity))return false;
  const spec=trait(b);
  return range(b.age,spec.seconds)&&typeof b.breed==='boolean'&&
   Number.isInteger(b.batch)&&range(b.batch,adults(b))&&(b.batch>0)===(b.age===spec.seconds)&&
   range(b.health,100)&&range(b.feed,(mealTime+12)*b.count)&&range(b.nest,gestation)&&
   range(b.young,juvenileTime)&&range(b.lure,lureTime)&&(!b.young||b.count>=2)&&
   (!b.count||!b.lure)&&(b.count||!b.age&&!b.nest&&!b.feed)
 }
 return {crops,animals,ripe,capacity,mealTime,lureTime,gestation,juvenileTime,setup,read,valid,configure,
  refundBait,stress,admit,advanceCrop,grow,rear,task,tend,harvest}
})();
