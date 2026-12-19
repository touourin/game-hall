// A resident's appearance and name stay with them. The array index is only a seat in the roster.
const Residents=(()=>{
 const jobs={dig:'采矿',build:'建造',gather:'采集',tend:'农务',cook:'烹饪',power:'发电',study:'研究'};
 const skills={dig:'采矿',build:'建造',gather:'采集',service:'后勤'};
 const traits={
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
 const first='松鹿青麦云赤溪岚绯橙雨岩谷晓冬星墨沙柏林沐飞小舟知晚澄竹江白初千南春雪安';
 const last='遥川禾芽月舟歌羽秋岚石宁枫霜桥鹿苏野白葵葭朵丘棠青屿茗牧阳芒夏雾兰泉柠风';
 const veterans=['阿榛','朔风','芽芽','铁杉','小满','长夏'];
 function nameOf(a){
  let n=a.look;
  if(n<veterans.length)return veterans[n];
  n-=veterans.length;
  const lap=floor(n/(first.length*last.length));
  return first[n%first.length]+last[(n*13+floor(n/first.length))%last.length]+(lap?'·'+(lap+1):'')
 }
 function role(k){return ['build','remove'].includes(k)?'build':k==='tend'?'gather':skills[k]?k:'service'}
 function task(k){return k==='remove'?'build':k}
 function preset(specialty){
  return Object.fromEntries(Object.keys(jobs).map(k=>[k,k===specialty?4:k==='study'?2:3]))
 }
 function offer(seed,look){
  const starts=['dig','build','tend','gather','cook','power'],characters=['lively','steady','outgoing','solitary','early','curious'];
  let specialty=starts[look],trait=characters[look];
  if(look>=6){
   const n=look-6,batch=floor(n/3),slot=n%3;
   let pick=(keys,salt,stride)=>keys[((Math.imul(seed+salt,48271)>>>0)+batch*5+slot*stride)%keys.length];
   specialty=pick(Object.keys(jobs),11,3);
   trait=pick(Object.keys(traits),37,3)
  }
  return {look,trait,specialty,priorities:preset(specialty)}
 }
 function starters(seed){return Array.from({length:6},(_,i)=>offer(seed,i))}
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
   c.nextRecruit=0;c.nextLook=Math.max(6,c.crew.length);c.candidates=[];
   batch(c,seed)
  }
 }
 function batch(c,seed){
  c.candidates=Array.from({length:3},()=>offer(seed,c.nextLook++));
  c.nextRecruit=0
 }
 function valid(c){
  if(c.candidates===undefined)return c.crew.every(a=>a.look===undefined);
  if(!Array.isArray(c.candidates)||![0,3].includes(c.candidates.length)||!Number.isSafeInteger(c.nextLook)||c.nextLook<6||
    !Number.isFinite(c.nextRecruit)||c.nextRecruit<0)return false;
  let ids=new Set();
  return [...c.crew,...c.candidates].every(a=>{
   if(!a||!Number.isInteger(a.look)||a.look<0||a.look>=c.nextLook||ids.has(a.look)||!Object.hasOwn(traits,a.trait)||!Object.hasOwn(jobs,a.specialty))return false;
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
   case 'early':return nightAt()>.4?.88:1.18;
   case 'owl':return nightAt()>.4?1.30:.94;
   case 'ambitious':return j.priority?1.4:1;
   case 'hearty':return ['tend','cook','power'].includes(j.kind)?1.25:1;
   default:return 1
  }
 }
 const move={lively:1.25,steady:.92,frugal:.94},food={curious:1.1,frugal:.75,hearty:1.08},energy={lively:1.12,steady:.8,ambitious:1.08};
 return {jobs,traits,skills,role,task,offer,settle,starters,nameOf,valid,migrate,batch,speed,move,food,energy,preset}
})();
