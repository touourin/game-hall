// Deepwild simulation. Positions in blocks, actor origins at feet, y increases with depth.
const $=id=>document.getElementById(id),clamp=(x,l,h)=>Math.max(l,Math.min(h,x)),floor=Math.floor,
 dist=(x,y,a,b)=>Math.hypot(x-a,y-b),sound=k=>Sound.play(k),DAY=200,
 saveKey=window.DeepwildHall?.slot||'deepwild.valley.1';
const names={pick:'挖掘',sword:'挥剑',wood:'木材',stone:'石料',coal:'煤炭',copper:'铜矿',gem:'晶石',gold:'金矿',food:'口粮',seed:'种子',flag:'古印',tree:'老杉树',fern:'蕨草',berry:'野莓丛',boulder:'散落岩块',mushroom:'荧光菇',crystal:'晶簇',relic:'远古石碑',chest:'遗失的背包',camp:'据点木屋',ladder:'木梯',wall:'石墙',insulated:'隔热墙',cooler:'制冷机',heatpipe:'热管',collector:'集热器',radiator:'散热器',turbine:'蒸汽轮机',torch:'长明灯',fire:'篝火',farm:'田圃',ranch:'牧场',bench:'工坊',vent:'供氧机',
 gaspump:'气泵',duct:'普通气管',insulatedduct:'隔热气管',radiantduct:'导热气管',gasfilter:'气体过滤器',gasout:'排气口',
 pump:'水泵',pipe:'普通输水管',insulatedpipe:'隔热水管',radiantpipe:'导热水管',outlet:'出水口',
 scrubber:'空气净化器',gasgen:'多燃料机',turret:'弩炮塔',beacon:'天穹信标',bat:'洞窟蝠',wolf:'暮狼',golem:'遗迹守卫',pet:'小雪',bed:'木床',door:'木门',locker:'储物柜',kitchen:'灶台',wire:'普通电线',heavywire:'重载电线',mill:'踏轮发电机',battery:'蓄电池',lamp:'生长灯',desk:'研究台'};
const tiles=['空地','泥土','岩石','煤层','铜脉','晶矿','玄武岩','基岩','金脉','石墙','草土','冰层'],
 loot=[null,'stone','stone','coal','copper','gem','stone',null,'gold','stone','stone',null],
 toughness=[0,1,2,2,3,4,4,999,4,1,1,1];
const gatherLoot={
 tree:{wood:5,seed:1},berry:{food:2,seed:1},fern:{seed:1,wood:1},mushroom:{food:2},
 boulder:{stone:4,coal:1},crystal:{gem:2}
};
function needsCopperPick(id){return id===5||id===6||id===8}
function baseYield(id){return id===3||id===4?2:loot[id]?1:0}
function wallPlanKind(k){return k==='wall'||k==='insulated'}
// A grid cell can carry one order per conduit layer in addition to a building.
// Wire upgrades replace the ordinary wire, while heat pipes keep their own slot.
function conduitLayer(k){
 return Power.cable(k)?'wire':k==='heatpipe'?k:Thermal.lineLayer(k)
}
function crossesWall(k){return Power.cable(k)||Thermal.lineLayer(k)==='duct'||k==='heatpipe'}
function removesConduit(k){return ['unwire','unpipe','unduct','unheatpipe'].includes(k)}
function planetPlan(k){
 return !!conduitLayer(k)||Ducts.kinds.includes(k)||
  ['ranch','insulated','cooler','collector','radiator','turbine','scrubber','gasgen','outlet'].includes(k)
}
function needsFloor(k){
 return !wallPlanKind(k)&&!conduitLayer(k)&&!Ducts.kinds.includes(k)&&
  !['ladder','torch','outlet','radiator','collector','cooler'].includes(k)
}
const plans={
 camp:[{wood:6,stone:4},'照明、休养和重生。落成后成为新的归还点，地表地下均可建。'],
 ladder:[{wood:1},'每份木材做 4 节。竖向拖动，居民会逐格开挖、铺梯。'],
 torch:[{wood:1,coal:1},'照亮暗处，拓宽视野。明火可能引燃可燃气体。'],
 wall:[{stone:1},'安排居民施工，完工后隔水隔气，也能搭桥、垫脚。用镐回收。'],
 insulated:[{stone:2,coal:1},'居民施工，阻隔气体和液体，减缓热量传递。用镐回收石料和煤炭。'],
 fire:[{wood:3,stone:3},'在火旁吃口粮，恢复更多体力和生命。明火可能引燃可燃气体。'],
 farm:[{wood:3,seed:1},'默认种穗谷，95 秒成熟。按 Q 换种，需水作物可从同格水管灌溉。'],
 ranch:[{wood:4,stone:2},'按 Q 选动物。开启自动备货，居民会放饵、喂食、收取产物并给邻田施肥。'],
 door:[{wood:2},'占两格高。居民可自由穿过，隔出独立房间。门不挡水、气。'],
 bed:[{wood:3},'供一位居民睡觉。室内有床可成为寝室，休息加快 60%。'],
 kitchen:[{wood:3,stone:5},'居民消耗 1 煤、2 口粮煮出 3 份热餐。优先供居民食用。'],
 locker:[{wood:3,stone:2},'提高自动备货目标，每柜多备 3 木、3 石、2 口粮。'],
 wire:[{copper:1},'1 铜制 12 节 · 额定 4 kW。拖过设备底座，四向相连，能穿石墙。'],
 heavywire:[{copper:1},'1 铜制 4 节 · 额定 10 kW。覆盖普通线可升级，回收原线。混接取最低额定。',1],
 mill:[{wood:4,stone:3,copper:2},'居民踩踏发电 6 kW，雷铎可达 9 kW。自带 20 kJ 缓冲，电线接底座。'],
 battery:[{stone:4,copper:3},'存储本线路的余电，停发时自动放电。容量 100 kJ，断线保留电量。',1],
 lamp:[{copper:2,coal:1},'用电 1 kW，照亮附近五格，令田圃生长加快 35%。',1],
 cooler:[{copper:4,stone:2},'可悬挂。接电并用热管连到散热器。常规 3 kW，深冷 6 kW。按 Q 调温，达标待机。',1],
 heatpipe:[{copper:1},'1 铜制 8 节。从制冷机或集热器底座拖到散热器底座。可穿墙，与电线、水管、气管分层。',1],
 radiator:[{copper:1,stone:1},'把热管送来的热量释放到周围。可悬挂在据点外，也可放入水池烧水。',1],
 collector:[{copper:2,stone:2},'紧贴 120℃ 及以上的岩浆或热岩，接热管将热量送往散热器。',1],
 turbine:[{copper:4,stone:3},'吸入通路 4 格内温度达到 100℃ 的蒸汽。发电 6 kW，储电 20 kJ，满电停机。机身侧面留空排水。',1],
 desk:[{wood:4,copper:2},'居民在此研习建造与勘探，持续积累个人经验。',1],
 bench:[{wood:5,stone:5,copper:2},'在背包中制作铜镐、气瓶等装备，解锁机械建筑。'],
 vent:[{stone:4,copper:3,coal:1},'向通路补充氧气，自带 120 秒燃料。接线后用电 2 kW。',1],
 scrubber:[{stone:3,copper:2,coal:1},'净化 3 格内的污染氧，清除氯气、二氧化碳、硫化氢和氨气。需 2 kW 电力或燃煤。',1],
 gasgen:[{stone:4,copper:3},'用氢气、甲烷、天然气或相邻的石油与氧气发电。也可用蒸汽发电并排出淡水。6 kW，储电 20 kJ，满电停机。',1],
 gaspump:[{stone:2,copper:2,coal:1},'抽取通路 3 格内的气体。接线后优先用电 2 kW，空闲不耗电。',1],
 duct:[{stone:1},'每份 8 节，适合短途输气。沿途与环境换热，可穿石墙。',1],
 insulatedduct:[{stone:2,coal:1},'每份 8 节，减少气体沿途换热。适合远送冷气或蒸汽，可穿石墙。',1],
 radiantduct:[{copper:2},'每份 8 节，快速交换管内气体与周围的热量。可穿石墙。',1],
 gasfilter:[{stone:2,copper:1},'串在气泵与排气口之间，按 Q 选择要分出的气体，默认氧气。',1],
 gasout:[{stone:1},'向本格排气，气量满 100 时停输。按 Q 设置指定气体或余气。',1],
 pump:[{wood:2,copper:3,coal:1},'抽取通路 5 格内的液体，按 Q 指定种类。接线后优先用电 2 kW。',1],
 pipe:[{stone:1},'每份 8 节，适合短途输液。沿途与环境换热，可从设施背后走管。',1],
 insulatedpipe:[{stone:2,coal:1},'每份 8 节，减少液体沿途换热。适合把冷水送到远处。',1],
 radiantpipe:[{copper:2},'每份 8 节，快速交换管内液体与周围的热量。在高温房间通冷水降温。',1],
 outlet:[{copper:1},'接入水管，按 Q 设置专用排口分流。排口已满时自动停输。',1],
 turret:[{wood:5,copper:4,gem:1},'自动射击视线内的敌人。自带 120 秒燃料，接电消耗 2 kW。',1],
 beacon:[{copper:8,gem:5,gold:3,flag:3},'建在任意据点附近。需要地表、地下各一座木屋和三枚古印。',1]
};
const gears={
 axe:[{wood:3,copper:5},'铜芯镐','pick','能凿开玄武岩和深层矿脉，挖掘伤害翻倍。'],
 tank:[{copper:5,gem:2},'双气瓶','air','储氧上限增加 65，制作时立即补满。'],
 blade:[{copper:4,gem:2},'晶刃','sword','每次挥击多造成 14 点伤害。'],
 coat:[{gem:3,coal:4,copper:2},'隔热衣','heart','抵御环境高温和严寒，蒸汽烫伤降低 80%，受到的攻击减少 25%。'],
 compass:[{copper:3,gem:1},'寻迹仪','map','在地图和视野边缘指引最近的远古石碑。']
};
const traits={miner:['矿工','pick','凿击间隔缩短 28%，采掘矿脉偶尔多得 1 份。'],cook:['炊事员','food','饥饿速度减慢 23%，收获田圃多得 1 份。'],scout:['斥候','air','视野扩大 2 格，移动速度提高 18%。'],guard:['守护者','sword','生命上限增加 35，挥击伤害提高 6。']};
const packKeys=['wood','stone','coal','copper','gem','gold','seed','food','flag'];
let s=null,w=null,page='title',panel='',chosen='pick',keys={},pointer={x:0,y:0,down:false,aim:false},
 motes=[],numbers=[],toast='',toastTime=0,alertTimer=0,uiClock=0,saveClock=0,killCause='';
let waterPractice=false,gasPractice=false,powerPractice=false,heatPractice=false,cryoPractice=false,loopPractice=false,agriPractice=false;
const inPractice=()=>waterPractice||gasPractice||powerPractice||heatPractice||cryoPractice||loopPractice||agriPractice;
let muted=false,zoom=1,latestSave='',saveProblem=false;
function newGame(seed,hard,founders=[0,1],planet=null){
 w=Expedition.valid(planet)?Expedition.make(seed,planet):Geology.generate(seed);
 s={version:1,seed,w,hard,founders,elapsed:0,p:{x:w.spawn+.5,y:w.surface[w.spawn],dx:0,dy:0,f:1,hp:100,food:90,air:100,ground:true,ifr:0,anim:0,cool:0,climb:false},
 inv:{wood:4,stone:2,food:3,seed:1,coal:1,copper:0,gem:0,gold:0,flag:0},stock:4,gear:{},skills:{},level:1,xp:0,points:0,
 buildings:[],mobs:[],seen:Array(w.w*w.h).fill(0),home:null,fox:{x:w.spawn-1,y:24,bond:0,cool:0},kills:0,deaths:0,deep:0,nightCount:0,spawnIn:17,foundry:false,won:false,pin:null,dead:false,harvest:0,well:0};
 for(const a of w.props)if(a.kind==='relic')a.guard=true;
 if(w.landing){
  s.outposts=[null,null,null];s.inv.wood=10;s.inv.stone=5;s.inv.food=6;s.inv.coal=2;
  Expedition.start()
 }
 Geology.refreshAir(w,s.buildings);begin()
}
function begin(){
 page='run';panel='';chosen='pick';keys={};pointer.aim=pointer.down=false;motes=[];numbers=[];toastTime=0;alertTimer=0;saveClock=0;
 s.p.anim=0;s.p.cool=0;Colony.init();syncAir();startUI();save();
 if(s.p.hp<=0){killCause='重伤';openPanel('death')}
}
function save(){
 if(typeof Coop!=='undefined'&&Coop.live)return false;
 if(!s||s.dead||page==='title')return false;
 if(inPractice())return true;
 try{let data=JSON.stringify(s);localStorage.setItem(saveKey,data);latestSave=data;saveProblem=false;saveClock=0;return true}
 catch{saveProblem=true;return false}
}
function readSave(){
 try{
  let data=localStorage.getItem(saveKey);
  if(data)latestSave=data;
 }catch{saveProblem=true}
 if(!latestSave)return null;
 try{let z=JSON.parse(latestSave);return z.version===1&&!z.dead&&z.w?.tiles?.length===z.w.w*z.w.h?z:null}catch{return null}
}
function resumeGame(){let z=readSave();if(!z)return;s=z;w=s.w;begin()}
function syncAir(){Geology.refreshAir(w,s.buildings);Colony.changed()}
const day=()=>1+floor(s.elapsed/DAY),phase=()=>s.elapsed%DAY/DAY,nightAt=()=>clamp(Math.min((phase()-.48)*8,(1-phase())*9),0,1),
 healthMax=()=>s.skills.guard?135:100,airMax=()=>s.gear.tank?165:100,needXP=()=>45+s.level*15,
 dep=(y=s.p.y)=>Math.max(0,floor(y)-24),wet=(x,y)=>w.water[floor(y)*w.w+floor(x)]>=5,
 block=(x,y)=>x<0||x>=w.w||y>=w.h?7:y<0?0:w.tiles[floor(y)*w.w+floor(x)],
 at=(x,y)=>s.buildings.find(b=>b.x===x&&b.y===y),
 thing=(x,y)=>w.props.find(b=>b.x===x&&b.y===y),
 gap=o=>dist(s.p.x,s.p.y-.74,o.x+.5,o.y+.5),
 near=(k,r=4)=>s.buildings.some(o=>o.kind===k&&gap(o)<=r&&o.active),
 hasCamp=(deep=false)=>s.buildings.some(o=>o.kind==='camp'&&(dep(o.y+1)>=12)===deep),
 shortage=cost=>Object.keys(cost).filter(k=>s.inv[k]<cost[k]),spend=cost=>{for(let k in cost)s.inv[k]-=cost[k]},
 canAfford=k=>spareParts(k)>0||!shortage(plans[k][0]).length;
// The scheduler forecasts from the same bundle sizes and stock counters
// that construction consumes. Whole buildings have no leftover parts.
const bundles={
 ladder:{key:'stock',size:4},
 wire:{key:'wireStock',size:Power.bundle.wire},
 heavywire:{key:'heavywireStock',size:Power.bundle.heavywire},
 heatpipe:{key:'heatStock',size:Heat.bundle}
};
for(const [kind,{layer}] of Object.entries(Thermal.lines)){
 bundles[kind]={key:kind+'Stock',size:layer==='duct'?Ducts.bundle:Plumbing.bundle}
}
function spareParts(k){
 const bundle=bundles[k];
 return bundle?(k==='ladder'?s:w)[bundle.key]||0:0
}
function useMaterials(k){
 const bundle=bundles[k],left=spareParts(k);
 if(!left)spend(plans[k][0]);
 if(bundle)(k==='ladder'?s:w)[bundle.key]=(left||bundle.size)-1
}
function materialShortage(k){
 if(canAfford(k))return '';
 const cost=plans[k][0];
 return '缺少'+shortage(cost).map(a=>names[a]+(cost[a]-s.inv[a])).join('、')
}
function tell(msg,sec=2.3){if(msg===toast&&toastTime>0)return;toast=msg;toastTime=sec}
function float(x,y,msg,col='#ffea95'){numbers.push({x,y,msg,col,a:1.12})}
function drops(x,y,col,n=7){
 for(let i=0;i<n;i++)motes.push({x,y,u:(Math.random()-.5)*4,v:-Math.random()*4,a:.3+Math.random()*.44,col})
}
function gain(items,x,y){
 let msg=[];
 for(let k in items)if(items[k]){s.inv[k]+=items[k];msg.push(names[k]+' +'+items[k])}
 if(msg.length)float(x,y,msg.join('  '));sound('loot')
}
function learn(n){
 if(s.level>=5)return;
 s.xp+=n;
 if(s.xp>=needXP()){s.xp-=needXP();s.level++;s.points++;sound('level');tell('升至 '+s.level+' 级 · 在成长手册 C 选择天赋',4)}
}
function objective(){
 if(w.landing)return [Expedition.worlds[w.planet].name,Expedition.brief()];
 if(s.won)return ['山谷守望者','信标已点亮  ·  继续扩建家园'];
 if(!hasCamp())return ['安家山谷',s.inv.wood>=6&&s.inv.stone>=4?'按 B，选择平地建造木屋':'采集木材 '+Math.min(6,s.inv.wood)+'/6  ·  石料 '+Math.min(4,s.inv.stone)+'/4'];
 if(!s.foundry)return ['点亮工坊',s.inv.copper<2?'挖橙色铜矿 '+s.inv.copper+'/2  ·  按 3 铺梯返程':'按 B 建工坊  ·  木材 '+Math.min(5,s.inv.wood)+'/5  石料 '+Math.min(5,s.inv.stone)+'/5'];
 if(!hasCamp(true))return ['开辟地下据点','在深度 12 格以下建一座木屋'];
 if(!s.gear.axe)return ['突破岩层','按 C 制作铜芯镐'];
 if(!s.gear.compass&&s.inv.flag<3)return ['循迹而下','按 C 制作寻迹仪'];
 if(s.inv.flag<3&&!s.won)return ['寻回三枚古印','用弩炮塔守卫矿道，按 2 采集石碑  ·  '+s.inv.flag+'/3'];
 return ['点亮信标','带齐材料，在据点附近建造天穹信标']
}
function canSee(x,y,a,b){
 let n=Math.ceil(dist(x,y,a,b)*4);
 for(let i=1;i<n;i++){
  let xx=floor(x+(a-x)*i/n),yy=floor(y+(b-y)*i/n);
  if(xx===floor(a)&&yy===floor(b))break;
  if(block(xx,yy))return false
 }
 return true
}
function canReach(x,y,r=4.45){
 const p=s.p;return dist(p.x,p.y-.8,x+.5,y+.5)<=r&&
  (canSee(p.x,p.y-.55,x+.5,y+.5)||canSee(p.x,p.y-1.37,x+.5,y+.5))
}
function homeAt(o){return s.home&&s.home.x===o.x&&s.home.y===o.y}
function placeReason(k,x,y,worker=false){
 if(!plans[k]||!w.landing&&planetPlan(k))return '未知建筑';
 if(!conduitLayer(k)&&Expedition.protectedCell(x,y))return '着陆舱和氧泉需要保留';
 if(y<2||x<=0||x>=w.w-1||y>=w.h-1||block(x,y)&&!(crossesWall(k)&&block(x,y)===9))return '请选择空地';
 if(!worker&&!canReach(x,y))return '走近一些，或先挖开挡路的岩层';
 if(conduitLayer(k)&&plans[k][2]&&!s.foundry)return '先建造一座工坊';
 if(k==='heatpipe'){
  if(Heat.hasPipe(w,x,y))return '这里已有热管';
  return canAfford(k)?'':'缺少铜矿'
 }
 if(Power.cable(k)){
  if(Power.has(w,x,y)>=Power.rating(k))return '这里已有电线';
  return canAfford(k)?'':'缺少铜矿'
 }
 const line=Thermal.lineLayer(k);
 const replaces=Ducts.kinds.includes(k)?'duct':k==='pump'||k==='outlet'?'pipe':null;
 if((line==='pipe'||replaces==='pipe')&&w.pipeBursts?.[y*w.w+x]?.gas)return '断口仍有高压气体，先疏通附近空间';
 if(line==='duct'){
  if(Ducts.has(w,x,y)||Ducts.port(at(x,y)))return '此处已有气管或气路设备';
  return materialShortage(k)
 }
 if(line==='pipe'){
  if(Plumbing.has(w,x,y)||Plumbing.port(at(x,y)))return '此处已有管线或接口';
  return materialShortage(k)
 }
 if(replaces&&!LineStore.drain(w,replaces,y*w.w+x))return '管内物质无处排放，先疏通附近空间';
 if(wallPlanKind(k)&&w.landing){
  if(Plumbing.has(w,x,y))return '先拆除输水管';
  if(w.water[y*w.w+x]&&!Geology.displace(w,x,y))return '液体无处排出，先用泵抽走'
 }
 if(at(x,y+1)?.kind==='door')return '木门需要两格净高';
 if(wallPlanKind(k)&&Colony.occupied(x,y))return '居民正在通行';
 if(at(x,y)||thing(x,y)&&!(thing(x,y).ready>s.elapsed))return '这里已有物件，先采集或拆除';
 if(plans[k][2]&&!s.foundry)return '先建造一座工坊';
 let p=s.p;
 if(wallPlanKind(k)&&p.x+.34>x&&p.x-.34<x+1&&p.y>y&&p.y-1.66<y+1)return '不能堵住自己';
 if(k==='cooler'&&wet(x,y))return '先排干液体';
 if(needsFloor(k)){
  if(!block(x,y+1))return '需要坚实地面';
  if(wet(x,y)&&k!=='pump')return '先排干液体';
  if(Colony.facilities.includes(k)&&k!=='bed'&&(block(x,y-1)||at(x,y-1)))return '这里需要两格净高';
  if(k==='camp'&&(block(x,y-1)||block(x,y-2)||at(x,y-1)||at(x,y-2)))return '木屋需要三格净高';
  if(k==='camp'&&s.buildings.some(a=>a.kind==='camp'&&dist(x,y,a.x,a.y)<5))return '木屋之间至少间隔五格'
 }
 if(k==='beacon'&&(!hasCamp()||!hasCamp(true)||!(worker?s.buildings.some(b=>b.kind==='camp'&&dist(x,y,b.x,b.y)<=5):near('camp',5))))return '需要地表、地下两处据点，并建在木屋旁';
 return materialShortage(k)
}
function place(k,x,y,worker=false){
 // Only the resident completing a build order may turn a blueprint into terrain.
 if(wallPlanKind(k)&&!worker)return false;
 let reason=placeReason(k,x,y,worker);if(reason){if(!worker)tell(reason);return false}
 if(wallPlanKind(k)&&w.landing&&w.water[y*w.w+x]&&!Geology.displace(w,x,y,true))return false;
 useMaterials(k);
 if(Power.cable(k)){
  if(Power.has(w,x,y))w.wireStock=(w.wireStock||0)+1;
  w.wires[y*w.w+x]=Power.rating(k);
  const b=at(x,y);
  if(b&&Power.demand(b))b.electric=true;
  sound('build');return true
 }
 if(k==='heatpipe'){
  (w.heatPipes??={})[y*w.w+x]=1;
  Heat.invalidate(w);
  sound('build');return true
 }
 const line=Thermal.lineLayer(k);
 if(line){
  const i=y*w.w+x;
  (w[line+'s']??={})[i]=0;
  delete w[line+'Bursts']?.[i];
  if(k!==line)(w[line+'Kind']??={})[i]=k;
  sound('build');return true
 }
 let remnant=thing(x,y);if(remnant)w.props.splice(w.props.indexOf(remnant),1);
 if(wallPlanKind(k)){
  const i=y*w.w+x;
  w.tiles[i]=9;w.water[i]=0;
  if(k==='insulated')(w.insulation??={})[i]=1
 }else{
  let o={kind:k,x,y,active:true,age:0,fuel:['vent','pump','turret','scrubber','gaspump'].includes(k)?120:null,cd:0};
  if(k==='farm'||k==='ranch')Husbandry.setup(o);
  if(Heat.device(o)){
   o.active=false;
   if(k==='cooler')o.target=22;
   Heat.invalidate(w)
  }
  if(w.landing&&Power.device(o)){
   if(Power.demand(o)&&Power.has(w,x,y))o.electric=true;
   if(Power.electrical(o)||!Power.demand(o))o.active=false
  }
  if(Ducts.port(o)){
   o.active=false;
   if(k!=='gaspump')o.mode=Ducts.mode(o);
   if(Ducts.has(w,x,y))unduct(x,y)
  }
  if(w.landing&&Plumbing.port(o)){
   o.active=false;
   delete w.pipeBursts?.[y*w.w+x];
   if(Plumbing.has(w,x,y))unpipe(x,y)
  }
  if(w.landing)Thermal.protect(w,[o]);
  s.buildings.push(o);
  if(k==='bench')s.foundry=true;
  if(k==='camp'){s.home={x,y};tell('据点已建立 · 这里成为了重生点')}
  if(k==='beacon'&&!s.won){s.won=true;sound('win');openPanel('victory')}
 }
 syncAir();sound('build');drops(x+.5,y+.5,'#ffc574');
 if(!worker&&!['ladder','torch'].includes(k)){learn(12);chosen='pick'}
 return true
}
function unwire(x,y){
 const type=Power.has(w,x,y);if(!type)return false;
 const i=y*w.w+x,stock=type===2?'heavywireStock':'wireStock';
 delete w.wires[i];delete w.trips[i];
 w[stock]=(w[stock]||0)+1;sound('dig');return true
}
function unheatpipe(x,y){
 if(!Heat.hasPipe(w,x,y))return false;
 delete w.heatPipes[y*w.w+x];
 w.heatStock=(w.heatStock||0)+1;
 Heat.invalidate(w);
 sound('dig');return true
}
function recoverLine(layer,x,y){
 const i=y*w.w+x,network=w[layer+'s'];
 if(network?.[i]===undefined||!LineStore.drain(w,layer,i,true))return false;
 const stock=bundles[Thermal.lineKind(w,layer,i)].key;
 LineStore.clear(w,layer,i);
 w[stock]=(w[stock]||0)+1;
 sound('dig');return true
}
function unduct(x,y){return recoverLine('duct',x,y)}
function unpipe(x,y){return recoverLine('pipe',x,y)}
function remove(o){
 if(o.kind==='beacon')return tell('信标已经扎根');
 if(o.kind==='ranch')Husbandry.refundBait(o);
 if(o.kind==='ladder')s.stock++;
 else for(let [k,v] of Object.entries(plans[o.kind][0]))s.inv[k]+=floor(v/2);
 s.buildings.splice(s.buildings.indexOf(o),1);
 if(Heat.device(o))Heat.invalidate(w);
 if(homeAt(o))s.home=s.buildings.find(b=>b.kind==='camp')||(w.landing?{x:112,y:39}:null);
 syncAir();sound('dig');tell(o.kind==='ladder'?'已收回一节木梯':'已拆除，回收部分材料')
}
function eat(){
 let meal=s.colony.meals>0;
 if(!meal&&!s.inv.food)return tell('没有口粮了，试试野莓和荧光菇');
 let p=s.p,hot=meal||near('fire');
 if(p.food>96&&p.hp>=healthMax()-2)return tell('现在吃不下了');
 if(meal)s.colony.meals--;else s.inv.food--;p.food=Math.min(100,p.food+(hot?61:37));p.hp=Math.min(healthMax(),p.hp+(hot?32:13));
 sound('eat');float(p.x,p.y-1.8,hot?'热餐 · 饱食 +61':'饱食 +37','#bff896')
}
function use(o){
 if(!o)return;
 if(o.overheated)return tell(names[o.kind]+' · 过热停机，降至 '+Thermal.machine(o.kind).resume+'℃ 后解除保护');
 if(Colony.facilities.includes(o.kind))return openPanel('crew');
 if(o.kind==='bench')return wet(o.x,o.y)?tell('工坊进水 · 请先排水'):openPanel('bag');
 if(Ducts.port(o)&&(o.kind!=='gaspump'||o.fuel>=120))return tell(names[o.kind]+' · '+Ducts.status(o)+' · 规划时按 Q 调整');
 if(o.kind==='outlet')return tell('出水口 · '+Plumbing.status(o));
 if(o.kind==='pump'&&w.landing&&o.fuel>=120)return tell('水泵 · '+Plumbing.status(o)+' · 规划时按 Q 可控制');
 if(Heat.device(o)&&o.kind!=='cooler')return tell(names[o.kind]+' · '+Heat.status(w,o)+' · 按 Y 查看热管');
 if(w.landing&&Power.device(o)&&(!Power.demand(o)||Power.electrical(o))){
  const m=Power.inspect(w,s.buildings,o.x,o.y);
  const status=m?.tripped?'已跳闸':o.off?'已关闭':o.active?'运行中':'待机';
  if(o.kind==='cooler')return tell('制冷机 · '+status+' · '+Heat.status(w,o)+' · 目标 '+(o.target??22)+'℃ · 规划时按 Q 调温');
  return tell(names[o.kind]+' · '+status+' · 规划时按 Q 检查电路')
 }
 if(o.kind==='camp'){
  inspecting=o;sound('ui');openPanel('camp');return
 }
 if(o.kind==='fire')return eat();
 if(o.kind==='farm'){
  if(Husbandry.harvest(o)){learn(12);return}
  const info=Husbandry.read(o);
  return tell(info.name+' · '+info.status+' · '+info.progress+'%')
 }
 if(o.fuel!==null){
  if(o.fuel>120)return tell('燃料充足 · 可运行 '+Math.ceil(o.fuel)+' 秒');
  if(!s.inv.coal)return tell('还需要 1 份煤炭');
  s.inv.coal--;o.fuel+=120;o.active=true;syncAir();sound('build');tell('已添煤 · 剩余 '+Math.ceil(o.fuel)+' 秒');return
 }
 tell(names[o.kind]+' · 按住 X 再点击可拆除')
}
function summon(kind,x,y,origin=null){
 let hp=({bat:32,wolf:50,golem:152+Math.round(Math.max(0,y-50)*1.85)})[kind]+Math.min(40,day()*4)+(s.hard?12:0);
 s.mobs.push({kind,x,y,hp,max:hp,cd:origin?.23:1.2,warning:0,slow:0,origin,dir:-1,dy:0})
}
function collect(o,worker=false){
 let {x,y,kind:k}=o;
 if(o.ready>s.elapsed)return tell('还需 '+Math.ceil(o.ready-s.elapsed)+' 秒才能采收');
 if(k==='relic'){
  if(o.guard)return tell('击败石碑的守卫才能取下古印');
  gain({flag:1,gem:2,gold:1},x+.5,y);learn(38);sound('relic');tell('已取得古印 '+s.inv.flag+' / 3',3)
 }else if(k==='chest'){gain(o.items,x,y)}
 else{
  let hits=k==='tree'?3:k==='boulder'||k==='crystal'?2:1;
  o.chip=worker?hits:(o.chip||0)+(s.gear.axe?2:1);
  sound(k==='tree'?'chop':'pick');drops(x+.5,y+.4,k==='tree'?'#c38952':'#becfbd');
  if(o.chip<hits)return;
  gain(gatherLoot[k],x+.5,y);if(!worker)learn(5);
  if(['berry','mushroom','tree'].includes(k)){
   o.ready=s.elapsed+Geology.regrowthDelay(w,o);
   o.chip=0;return
  }
 }
 w.props.splice(w.props.indexOf(o),1)
}
function mine(x,y,worker=false){
 let id=block(x,y),i=y*w.w+x;
 if(!id)return;
 if(Expedition.protectedCell(x,y))return tell('这里支撑着着陆舱或氧泉');
 if(id===7)return tell('基岩无法挖穿');
 if(needsCopperPick(id)&&!s.gear.axe)return tell('需要铜芯镐 · 按 C 制作');
 let o=at(x,y-1);
 if(o&&needsFloor(o.kind))return tell('这是建筑地基 · 按住 X 点击建筑拆除');
 let above=thing(x,y-1);
 if(above&&!(above.ready>s.elapsed))return tell('请先收取上方的'+names[above.kind]);

 let step=s.gear.axe?2:1;
 if(!worker){if(s.chip?.i!==i)s.chip={i,n:0};s.chip.n+=step}
 sound('pick');drops(x+.5,y+.5,['#b5805a','#d2ba90','#c7d4eb'][id%3]);
 if(!worker&&s.chip.n<toughness[id])return;
 if(above)w.props.splice(w.props.indexOf(above),1);
 if(s.chip?.i===i)s.chip=null;
 if(id===11){
  Thermal.thaw(w,i);
  sound('splash');syncAir();return
 }
 w.tiles[i]=0;
 if(id===9&&w.insulation?.[i]){
  delete w.insulation[i];
  gain(plans.insulated[0],x+.5,y)
 }else{
  let n=baseYield(id);
  if(!worker&&s.skills.miner&&[3,4,5,8].includes(id)&&Math.random()<.32)n++;
  s.inv[loot[id]]+=n;
  if(![1,2,9,10].includes(id)||(!hasCamp()&&s.inv.stone<=4))float(x+.5,y,names[loot[id]]+' +'+n);
  if(!worker&&id!==9)learn([1,2,10].includes(id)?1:5)
 }
 if(w.landing&&[i-w.w,i-1,i+1,i+w.w].some(u=>!w.tiles[u]&&w.water[u]<6&&Gas.volume(w.gas[u])>125)){
  sound('alert');tell('高压气室破口 · 远离气流，封墙或抽气减压',4)
 }
 const leak=[i-w.w,i-1,i+1].find(u=>w.water[u]>=5);
 if(leak!==undefined){
  const liquid=Liquid.kind(w,leak);
  sound(liquid==='lava'?'alert':'splash');
  tell(!w.landing?'岩壁渗水！可用石墙封堵缺口':liquid==='lava'?'岩浆涌入 · 立即撤离，遇水会喷出蒸汽':
    Liquid.types[liquid].name+'涌入 · 筑墙封堵或按 P 架设水泵',4)
 }
 syncAir();sound('dig')
}
function interactable(x,y){
 if(block(x,y))return null;
 let direct=thing(x,y)||at(x,y);
 if(direct)return direct;
 return w.props.find(o=>!(o.ready>s.elapsed)&&((o.kind==='tree'&&Math.abs(o.x-x)<=1&&y>=o.y-5&&y<=o.y)||(o.kind==='relic'&&x===o.x&&y===o.y-1)))||
 s.buildings.find(o=>o.kind==='camp'&&Math.abs(o.x-x)<=1&&y<=o.y&&y>=o.y-2)
}
function nearest(){
 let best=null,r=3.45;
 for(let o of [...w.props,...s.buildings]){
  if(Math.abs(o.x-s.p.x)>5||o.ready>s.elapsed||['ladder','torch','beacon'].includes(o.kind))continue;
  let d=gap(o)+(['camp','fire','bench','vent','turret','pump','scrubber','gasgen'].includes(o.kind)?1:0);
  if(d<r&&canReach(o.x,o.y)){r=d;best=o}
 }
 return best
}
function hit(x,y,auto=false,secondary=false){
 let p=s.p;if(p.cool>0||panel||page!=='run')return;
 let o;
 if(secondary)return strike();
 if(auto){
  let direction=keys.KeyS||keys.ArrowDown?1:keys.KeyW||keys.ArrowUp?-1:0;
  o=direction?null:nearest();
  if(o){x=o.x;y=o.y}
  else{x=floor(p.x+(direction?0:p.f));y=floor(p.y-.01)+(direction===1?1:direction===-1?-2:0)}
 }else if(chosen==='pick'||keys.KeyX){
  o=keys.KeyX?at(x,y):interactable(x,y);
  if(o){x=o.x;y=o.y}
 }
 if(!auto&&!keys.KeyX){
  if(chosen==='sword')return strike();
  if(wallPlanKind(chosen)){
   p.cool=.18;
   pointer.down=false;
   const cell={x,y};
   const error=Decisions.apply({type:'assign',key:chosen,from:cell,to:cell});
   return tell(error||'已下达筑墙工单 · 按 O 查看施工进度')
  }
  if(plans[chosen]){p.cool=.18;place(chosen,x,y);return}
 }
 if(!canReach(x,y)){p.cool=.15;return tell(gap({x,y})>4.5?'走近目标再动手':'先挖开挡路的岩层',1.2)}
 if(Math.abs(x+.5-p.x)>.2)p.f=x+.5>p.x?1:-1;
 p.cool=s.skills.miner?.202:.282;p.anim=.24;
 if(o&&s.buildings.includes(o)){
  p.cool=.28;
  if(keys.KeyX)return remove(o);
  if(pointer.down)pointer.down=false;
  return use(o)
 }
 if(keys.KeyX){
  if(unwire(x,y))return tell('已收回一节电线');
  if(unduct(x,y))return tell('已收回一节气管');
  if(unpipe(x,y))return tell('已收回一节输水管');
  if(w.landing&&unheatpipe(x,y))return tell('已收回一节热管');
  return tell('选中建筑再拆除')
 }
 if(o)return collect(o);
 if(block(x,y))return mine(x,y);
 if(auto)tell('靠近资源按 E · 按住 S + E 往脚下挖',1.2)
}
function hurt(n,cause,hit=false){
 let p=s.p;if(hit&&p.ifr>0||panel)return;
 if(hit){n*=s.gear.coat?.75:1;p.ifr=.72;sound('hurt');float(p.x,p.y-1.4,'−'+Math.ceil(n),'#ff8f79')}
 p.hp-=n;
 if(p.hp<=0){
  killCause=cause;s.deaths++;p.hp=0;sound('die');
  if(s.hard){s.dead=true;latestSave='';try{localStorage.removeItem(saveKey)}catch{}}
  if(!s.dead)save();
  openPanel('death')
 }
}
function recover(death){
 let p=s.p,base=s.home;
 let items={};
 for(let k of packKeys)if(k!=='flag'){
  let lost=Math.floor(s.inv[k]*(death?.5:.33));
  if(lost){items[k]=lost;s.inv[k]-=lost}
 }
 if(Object.keys(items).length){
  let a=floor(p.x),b=floor(p.y-.1),cell;
  for(let d=0;d<=6&&!cell;d++)for(let x=a-d;x<=a+d&&!cell;x++)for(let y=b-d;y<=b+d;y++){
   if(y>=0&&!block(x,y)&&!thing(x,y)&&!at(x,y)){cell={kind:'chest',x,y,items};break}
  }
  if(cell)w.props.push(cell);else for(let k in items)s.inv[k]+=items[k]
 }
 let x=base?.x??w.spawn,y=base?base.y+1:w.surface[x];
 if(!base||block(x,y-1)||block(x,y-2)||wet(x,y-2)){
  let safe=false;
  for(let i=0;i<w.w-1;i++){
   x=w.spawn+(i%2?1:-1)*Math.ceil(i/2);y=w.surface[x];
   if(block(x,y)&&fits(x+.5,y)&&!wet(x,y-2)){safe=true;break}
  }
  if(!safe){
   x=w.spawn;y=2;
   while(y<w.h-1&&!block(x,y))y++
  }
 }
 Object.assign(p,{x:x+.5,y,dx:0,dy:0,ifr:4,hp:death?70:Math.max(15,p.hp-20),food:death?49:Math.max(5,p.food-22),air:airMax()});
 s.fox.x=p.x;s.fox.y=y;s.spawnIn=16;syncAir();resetView();reveal();closePanel();save();tell('已归还 · 失落背包在地图上标为金色方块',4)
}
function harmMob(m,damage){
 if(m.hp<=0)return;
 m.hp-=damage;m.slow=.22;float(m.x,m.y-1,'−'+damage,'#ffb19a');drops(m.x,m.y-.6,'#ff845f');sound('hit');
 if(m.hp<=0){
  if(m.origin){let o=thing(m.origin.x,m.origin.y);if(o)o.guard=false}
  s.kills++;learn(m.kind==='golem'?34:10);
  gain(m.kind==='wolf'?{food:2}:m.kind==='bat'?{coal:1}:{gem:2,coal:3},m.x,m.y)
 }
}
function strike(){
 let p=s.p;if(p.cool>0)return;
 p.cool=.415;p.anim=.24;p.sword=.23;sound('swing');
 let targets=s.mobs.filter(m=>m.hp>0&&dist(m.x,m.y-.55,p.x,p.y-.85)<2.8&&canSee(p.x,p.y-.8,m.x,m.y-.5));
 for(let m of targets){
  p.f=m.x>p.x?1:-1;harmMob(m,16+(s.gear.blade?14:0)+(s.skills.guard?6:0))
 }
}
function fits(x,y){
 if(y<1.72)return false;
 for(let a=floor(x-.33);a<=floor(x+.33);a++)for(let b=floor(y-1.67);b<=floor(y-.001);b++)if(block(a,b))return false;
 return true
}
function move(dt){
 let p=s.p,left=keys.KeyA||keys.ArrowLeft,right=keys.KeyD||keys.ArrowRight,
 up=keys.KeyW||keys.ArrowUp,down=keys.KeyS||keys.ArrowDown,
 under=wet(p.x,p.y-.45),stairs=s.buildings.some(o=>o.kind==='ladder'&&Math.abs(p.x-o.x-.5)<.77&&p.y>=o.y-.08&&p.y<o.y+2.6);
 if(!stairs)p.climb=false;
 else if(up||down)p.climb=true;
 let dir=Number(!!right)-Number(!!left);
 p.dx=dir*(s.skills.scout?6.5:5.5)*(under?.56:1);if(dir)p.f=dir;
 let nx=p.x+p.dx*dt;
 if(fits(nx,p.y))p.x=nx;
 else if(dir&&(p.ground||p.climb)&&fits(nx,p.y-1)&&fits(p.x,p.y-1)){p.x=nx;p.y-=1}
 let jump=keys.Space||(!stairs&&up&&!keys.KeyE);
 if(p.climb){
  p.dy=(down?1:up?-1:0)*4.6;
  if(keys.Space){p.climb=false;p.dy=-10.5}
 }else if(under){p.dy=up||keys.Space?-6.4:down?4:1.8}
 else if(jump&&p.ground&&!keys.KeyE){p.dy=-11.25;p.ground=false;sound('jump')}
 if(!p.climb&&!under)p.dy=Math.min(23,p.dy+24*dt);
 let ny=p.y+p.dy*dt;p.ground=false;
 if(fits(p.x,ny)){
  p.y=ny;
  if(p.climb&&p.dy<0&&s.buildings.some(o=>o.kind==='ladder'&&Math.abs(p.x-o.x-.5)<.77&&ny<=o.y&&ny>o.y-.12&&at(o.x,o.y-1)?.kind!=='ladder')){
   p.y=Math.ceil(ny);p.dy=0
  }
  p.ground=!fits(p.x,p.y+.02)&&p.dy>=0
 }
 else{
  if(p.dy>0){
   if(p.dy>17&&!under)hurt((p.dy-16)*5,'坠落',true);
   p.y=Math.ceil(p.y-.001);p.ground=true
  }else if(p.dy<0)p.y=Math.max(1.72,floor(p.y-1.67)+1.67);
  p.dy=0
 }
 let fox=s.fox;
 let dest=p.x-p.f*.96;
 fox.x+=(dest-fox.x)*Math.min(1,dt*4);
 fox.y+=(p.y+Math.sin(s.elapsed*4)*.03-fox.y)*Math.min(1,dt*6);
 if(block(fox.x,fox.y-.3)){fox.x=p.x;fox.y=p.y}
}
function liveMob(m,dt){
 let p=s.p,d=dist(p.x,p.y-.7,m.x,m.y-.56);
 if(m.hp<=0)return;
 if(!m.origin&&(d>26||(m.kind==='wolf'&&nightAt()<.13))){m.hp=0;return}
 if(m.origin&&dist(m.x,m.y,m.origin.x+.5,m.origin.y+1)>11){
  m.x=m.origin.x+.5;m.y=m.origin.y+1;m.cd=1;m.warning=0;return
 }
 if(d>19)return;
 m.slow-=dt;m.cd-=dt;
 let sees=canSee(m.x,m.y-.52,p.x,p.y-.7),sign=m.dir=p.x>m.x?1:-1;
 if(m.warning>0){
  m.warning-=dt;
  if(m.warning<=0){
   if(d<(m.origin?3.2:1.87)&&sees)hurt(({bat:12,wolf:17,golem:30})[m.kind]*(s.hard?1.3:1),names[m.kind],true);
   m.cd=m.origin?.88:1.24
  }
 }else if(sees&&d<(m.origin?2.7:1.45)&&m.cd<=0){m.warning=m.origin?.52:.32}
 else if(d>.85&&m.slow<=0){
  let speed=m.origin?2.05:m.kind==='wolf'?3.12:2.7;
  let dx=(p.x-m.x)/d*speed*dt,dy=(p.y-.3-m.y)/d*speed*dt;
  if(m.kind==='wolf'){
   if(!block(m.x+dx,m.y-.25))m.x+=dx;
   else if(!block(m.x+dx,m.y-1.25))m.y-=1;
   if(!block(m.x,m.y+.03))m.y+=dt*6;else m.y=Math.round(m.y)
  }else if(sees||m.origin){
   if(!block(m.x+dx,m.y-.5))m.x+=dx;
   if(!block(m.x,m.y+dy-.5))m.y+=dy
  }
 }
 if(d<2.7&&sees&&s.fox.bond>=1&&s.fox.cool<=0){harmMob(m,4+s.fox.bond*3);s.fox.cool=1.55}
}
const wildAnimalChance=.25;
const nearLanding=(x,y)=>w.landing&&dist(x,y,w.landing.x+.5,w.landing.y+1)<11;
function spawn(){
 let p=s.p;
 for(let o of w.props)if(o.kind==='relic'&&o.guard&&
   (gap(o)<8||!w.landing&&Colony.planning&&s.colony.crew.some(a=>dist(a.x,a.y,o.x,o.y)<8))&&
   !s.mobs.some(m=>m.origin?.x===o.x)){
  summon('golem',o.x+.5,o.y+1,{x:o.x,y:o.y});tell('守卫苏醒 · 用弩炮塔保护矿道');sound('alert')
 }
 if(s.spawnIn>0||s.mobs.filter(m=>!m.origin).length>=Math.min(6,2+day()))return;
 if(nearLanding(p.x,p.y))return;
 if(dep()<=7&&nightAt()<.34)return;
 // Roll once per eligible encounter, never per frame or per candidate tile.
 s.spawnIn=(s.hard?10:14)+Math.random()*6;
 if(Math.random()>=wildAnimalChance)return;
 for(let j=0;j<24;j++){
  let x=floor(p.x)+(Math.random()>.5?1:-1)*(5+floor(Math.random()*6)),y=dep()<=7?w.surface[x]:floor(p.y+Math.random()*8-4);
  if(nearLanding(x+.5,y))continue;
  if(x<1||x>=w.w-1||block(x,y-1)||block(x,y-2)||wet(x,y-1))continue;
  if(dep()>7&&!canSee(p.x,p.y-.7,x+.5,y-.5))continue;
  summon(dep()>7?'bat':'wolf',x+.5,y);break
 }
}
// Damage follows connected gas cells. Stone and deep water shield the crew.
function blastDamage(playerCell){
 for(const blast of w.blasts||[]){
  if(blast.life!==5)continue;
  const affected=Gas.intake(w,blast.i,blast.power>=24?3:2,1);
  const x=blast.i%w.w,y=floor(blast.i/w.w);
  if(s.seen[blast.i]){
   float(x+.5,y,'燃爆！','#ff9065');drops(x+.5,y+.5,'#ffbb52',16);
   sound('alert');tell('燃爆 · 隔离火源，抽走燃料',3)
  }
  for(const a of s.colony.crew)if(affected.includes((a.y-1)*w.w+a.x)){
   a.energy=Math.max(0,a.energy-blast.power*.7);
   a.air=Math.max(0,a.air-blast.power*.6)
  }
  if(affected.includes(playerCell))hurt(8+blast.power*.45,'气体燃爆',true)
 }
}
function systems(dt){
 let p=s.p,fx=floor(p.x),fy=floor(p.y-1.28);
 const underwater=wet(fx,fy),air=!underwater&&Geology.freshAir(w,fx,fy);
 const feet=floor(p.y-.05)*w.w+fx;
 const risk=w.landing?Liquid.hazard(w,feet)||(!underwater?Gas.hazard(w,fy*w.w+fx):''):'';
 if(w.landing)Gas.exposure(p,risk,dt,air);
 p.air=Math.min(airMax(),Math.max(0,p.air+(air?15:underwater?-7:-2.45)*(s.hard&&!air?1.32:1)*(w.planet===1&&!air?1.35:1)*dt));
 p.food=Math.max(0,p.food-dt*(w.planet===2?1.2:1)*(p.sick?1.45:1)*(.434+(p.dx?.074:0)+(p.anim>0?.13:0))*(s.skills.cook?.77:1)*(s.hard?1.3:1));
 if(risk==='lava')hurt((s.gear.coat?12:30)*dt,'岩浆灼伤');
 else if(risk==='acid')hurt(8*dt,'硫酸腐蚀');
 else if(risk==='metal')hurt((s.gear.coat?12:30)*dt,'熔融金属灼伤');
 else if(risk==='sulfide')hurt(5*dt,'硫化氢中毒');
 else if(risk==='ammonia')hurt(3*dt,'氨气中毒');
 else if(risk==='chlorine')hurt(4*dt,'氯气中毒');
 else if(risk==='steam')hurt((s.gear.coat?1:5)*dt,'蒸汽烫伤');
 else if(risk==='pressure')hurt(2*dt,'高压冲击');
 else if(!p.air)hurt(8*dt,underwater?'溺水':'缺氧');
 else if(!p.food)hurt(3*dt,'饥饿');
 else if(!s.gear.coat&&w.landing&&Thermal.unsafe(w,feet)){
  const hot=Math.max(Thermal.at(w,feet),Thermal.at(w,feet-w.w))>Thermal.hot;
  hurt(2.6*dt,hot?'高温灼伤':'严寒冻伤')
 }else if(!w.landing&&p.y>87&&!s.gear.coat)hurt(2.6*dt,'地热灼伤');
 else if(p.food>42&&p.air>65&&near('camp',2.8)&&p.ifr<0)p.hp=Math.min(healthMax(),p.hp+dt*1.32);
 if(panel)return;
 s.deep=Math.max(s.deep,dep());s.spawnIn-=dt;
 for(let o of s.buildings){
  if(w.landing&&(Plumbing.port(o)||Ducts.port(o)))continue;
  if(o.overheated){o.active=false;continue}
  if(o.kind==='bench'){o.active=!wet(o.x,o.y);continue}
  if(o.kind==='farm'){Husbandry.grow(o,dt);continue}
  if(o.kind==='ranch'){Husbandry.rear(o,dt);continue}
  if(o.fuel!==null){
   if(w.landing&&(o.off||wet(o.x,o.y))){o.active=false;continue}
   if(!w.landing||!Power.electrical(o)){
    o.fuel=Math.max(0,o.fuel-dt);o.active=o.fuel>0||!w.landing&&Colony.drawPower(dt)
   }
   if(o.kind==='turret'&&o.active&&(o.cd-=dt)<=0){
    let m=s.mobs.find(m=>m.hp>0&&dist(o.x+.5,o.y,m.x,m.y)<8&&canSee(o.x+.5,o.y+.2,m.x,m.y-.5));
    if(m){harmMob(m,16);o.cd=1.15;motes.push({x:o.x+.5,y:o.y,to:m,a:.14,col:'#ffed88'})}
   }
  }else if(['camp','fire','torch'].includes(o.kind))o.active=!wet(o.x,o.y)&&(!w.landing||o.kind!=='fire'||Geology.freshAir(w,o.x,o.y))
 }
 s.well+=dt;
 if(s.well>=1/6){
  s.well-=1/6;Geology.step(w,s.buildings);
  if(w.landing){
   const actors=s.colony.crew.map(a=>({x:a.x,y:a.y-1}));
   actors.push({x:fx,y:fy});
   const wasTripped=Object.keys(w.trips||{}).length;
   s.colony.power=Power.step(w,s.buildings,Colony.millRate);
   if(!wasTripped&&Object.keys(w.trips).length){tell('电路过载跳闸 · K 查线路，Q 关设备后合闸',5);sound('alert')}
   const rockChanged=Gas.step(w,s.buildings,actors,{network:true});
   const iceChanged=Thermal.step(w,s.buildings,actors);
   if(rockChanged||iceChanged)syncAir();
   Habitat.flood(w);
   if(w.blasts?.length)blastDamage(fy*w.w+fx);
   if(panel)return
  }
  reveal();Expedition.check();spawn();
  if(!w.landing&&phase()>=.46&&s.nightCount<day()){
   s.nightCount=day();tell('天快黑了 · 暮狼将出没，队长会自动防卫',4);sound('alert')
  }
 }
}
function tick(dt){
 if(page!=='run'||panel)return;
 s.elapsed+=dt;saveClock+=dt;
 let p=s.p;
 p.anim=Math.max(0,p.anim-dt);p.cool-=dt;p.sword=Math.max(0,(p.sword||0)-dt);p.ifr-=dt;s.fox.cool-=dt;
 toastTime-=dt;alertTimer-=dt;
 if(Colony.planning){
  let held=keys;keys={};move(dt);keys=held;
  if(s.mobs.some(m=>m.hp>0&&dist(m.x,m.y,p.x,p.y)<2.6))strike();
  if(p.food<24&&(s.inv.food||s.colony.meals))eat()
 }else{
 move(dt);if(panel)return;
 if(keys.KeyJ||pointer.down&&pointer.button===2)hit(0,0,false,true);
 else if(keys.KeyE)hit(0,0,true);
 else if(pointer.down){let {x,y}=aimTile();hit(x,y)}
 }
 if(panel)return;
 Colony.step(dt);
 systems(dt);if(panel)return;
 for(let m of s.mobs)liveMob(m,dt);
 s.mobs=s.mobs.filter(m=>m.hp>0);
 for(let q of motes){q.a-=dt;if(!q.to){q.x+=q.u*dt;q.y+=q.v*dt;q.v+=dt*9}}
 motes=motes.filter(q=>q.a>0);
 for(let n of numbers){n.a-=dt;n.y-=dt*.91}
 numbers=numbers.filter(a=>a.a>0);
 if(saveClock>=9)save()
}
function workshopReady(){
 return s.buildings.find(b=>b.kind==='bench'&&!b.overheated&&
  (Colony.planning?!wet(b.x,b.y)&&Geology.freshAir(w,b.x,b.y):b.active&&gap(b)<=4))
}
function craft(k){
 const bench=workshopReady();
 if(s.gear[k]||!bench||shortage(gears[k][0]).length)return;
 if(w.landing)Thermal.crafted(w,bench);
 s.gear[k]=true;spend(gears[k][0]);if(k==='tank')s.p.air=airMax();
 learn(10);sound('level');openPanel('bag')
}
function upgrade(k){
 if(!s.points||s.skills[k])return;
 s.points--;s.skills[k]=true;if(k==='guard')s.p.hp+=35;sound('level');openPanel('bag')
}
function feed(){
 if(s.fox.bond>=3||s.inv.food<2)return;
 s.fox.bond++;s.inv.food-=2;sound('eat');openPanel('bag')
}
function guideTarget(){
 if(s.pin)return s.pin;
 if(!s.gear.compass)return null;
 return w.props.filter(o=>o.kind==='relic').sort((a,b)=>gap(a)-gap(b))[0]
}

// Haulage follows connected, dry, two-block-high passages. Recompute on demand so
// excavation, dams, and rising floodwater alter the available routes immediately.
const stationCost={wood:5,stone:8,copper:4};
let inspecting=null;
function routesFrom(o){
 const len=w.w*w.h,route=new Int32Array(len),queue=new Int32Array(len);
 let end=0;
 function enqueue(i,d){
  if(i<w.w||i>=len||route[i]||w.tiles[i]||w.tiles[i-w.w]||w.water[i]>=5||w.water[i-w.w]>=5||Liquid.hazard(w,i))return;
  route[i]=d;queue[end++]=i
 }
 enqueue(o.y*w.w+o.x,1);
 for(let n=0;n<end;n++){
  let i=queue[n],d=route[i]+1;
  if(i%w.w>0)enqueue(i-1,d);
  if(i%w.w<w.w-1)enqueue(i+1,d);
  enqueue(i-w.w,d);enqueue(i+w.w,d)
 }
 return route
}
function nameCamp(o){
 let id=s.buildings.filter(b=>b.kind==='camp').indexOf(o)+1;
 return (dep(o.y+1)>=12?'地下':'山谷')+(o.station?'驿站':'木屋')+' '+id+' 号'
}
function trip(o,dest){
 if(!o?.station||!dest?.station||!Colony.planning&&gap(o)>4.5)return;
 let steps=routesFrom(o)[dest.y*w.w+dest.x]-1;
 if(steps<=0)return;
 let cost=Math.ceil(steps/55);
 if(s.inv.coal<cost)return;
 s.inv.coal-=cost;
 Object.assign(s.p,{x:dest.x+.5,y:dest.y+1,dx:0,dy:0,climb:false,ground:true,ifr:1.2});
 s.fox.x=s.p.x-1;s.fox.y=s.p.y;
 resetView();reveal();closePanel();save();sound('level');tell('抵达'+nameCamp(dest)+' · 消耗 '+cost+' 煤炭')
}
