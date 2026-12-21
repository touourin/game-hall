// Apply the same checked settlement commands in solo and co-op.
const Decisions=(()=>{
 function visibleCell(x,y){
  return w.landing&&Number.isInteger(x)&&Number.isInteger(y)&&
   x>=1&&y>=2&&x<w.w-1&&y<w.h-1&&s.seen[y*w.w+x]
 }
 function refuel(o){
  if(!Number.isFinite(o.fuel)||Power.electrical(o))return '请先切换到燃煤模式';
  if(o.fuel>=120)return '燃料充足';
  if(!s.inv.coal)return '还需 1 份煤炭';
  s.inv.coal--;o.fuel+=120;return ''
 }
 function apply(a,seat){
  const c=s.colony,k=a.key;
  const who=Number.isInteger(a.id)?c.crew[a.id]:null;
  switch(a.type){
   case 'capture':
    if(!Number.isSafeInteger(a.id)||a.id<=0||Object.keys(a).some(k=>!['type','id','planet'].includes(k)))break;
    return Colony.capture(a.id,seat);
   case 'travel':return Expedition.travel(a.id);
   case 'priority':
    if(who&&typeof k==='string'&&Colony.priority(a.id,k,a.value))return '';
    break;
   case 'preset':
    if(!who)break;
    for(let [k,v] of Object.entries(Residents.preset(who.specialty)))Colony.priority(who.id,k,v);
    return '';
   case 'option':if(Colony.setOption(k,a.value))return '';break;
   case 'talent':
    if(!who||typeof k!=='string')break;
    return Residents.equip(who,k,a.value);
   case 'train':
    if(who&&typeof k==='string'&&Object.hasOwn(Colony.roles,k)&&who.points&&who[k]<5){
     who[k]++;who.points--;sound('level');return ''
    }
    return '技能已满或没有技能点';
   case 'pass':case 'recruit':{
    let i=c.candidates.findIndex(p=>p.look===a.look);
    if(i<0)return '这批旅人已经离开';
    if(a.type==='pass'){Colony.pass();return ''}
    return Colony.recruit(i,seat)?'':Colony.recruitCost()
   }
   case 'power':{
    const {x,y}=a;
    if(!visibleCell(x,y))break;
    if(k==='reset')return Power.reset(w,s.buildings,x,y)?'':'请先降低负载或升级整条电路，再合闸';
    const o=at(x,y);
    if(!Power.device(o))break;
    if(k==='fuel'&&Power.demand(o))return refuel(o);
    if(typeof a.value!=='boolean')break;
    if(k==='off'&&!['pump','gaspump','battery'].includes(o.kind))o.off=a.value;
    else if(k==='coal'&&o.fuel!=null&&Power.demand(o)){o.coalMode=a.value;o.electric=true}
    else break;
    o.active=false;Power.init(w,s.buildings);return ''
   }
   case 'husbandry':{
    if(!visibleCell(a.x,a.y))break;
    return Husbandry.configure(at(a.x,a.y),k,a.value)
   }
   case 'settemp':{
    const {x,y,value}=a;
    if(!visibleCell(x,y))break;
    const o=at(x,y);
    if(o?.kind!=='cooler'||!Thermal.targets.includes(value))return '请选择制冷机和目标温度';
    if(o.target===value)return '';
    o.target=value;o.active=false;
    Power.init(w,s.buildings);return ''
   }
   case 'gasmode':{
    const o=w.landing&&s.buildings.find(b=>b.x===a.x&&b.y===a.y);
    if(!o||typeof a.value!=='string'||!Ducts.allowed(o.kind,a.value))return '请检查气路设备和气体类型';
    o.mode=a.value;return ''
   }
   case 'liquidmode':{
    const {x,y,value}=a;
    if(!visibleCell(x,y))break;
    const o=at(x,y);
    if(!Plumbing.port(o)||!Plumbing.allowed(value))return '请检查水泵、出水口和液体类型';
    if(Plumbing.mode(o)===value)return '';
    o.mode=value;o.active=false;o.state=o.closed?'paused':'waiting';
    Power.init(w,s.buildings);return ''
   }
   case 'gaspump':case 'pump':{
    const o=w.landing&&s.buildings.find(b=>b.kind===a.type&&b.x===a.x&&b.y===a.y);
    if(!o)return '此处没有对应的泵';
    if(k==='fuel')return refuel(o);
    if(k!=='closed'||typeof a.value!=='boolean')break;
    o.closed=a.value;
    if(o.closed){o.active=false;o.state='paused'}else delete o.state;
    Power.init(w,s.buildings);
    return ''
   }
   case 'starter':return Colony.starter(seat)?'':'出生地已有设施，请手动规划';
   case 'assign':{
    const point=o=>o&&Number.isInteger(o.x)&&Number.isInteger(o.y)&&o.x>=0&&o.x<w.w&&o.y>=0&&o.y<w.h;
    if(!point(a.from)||!point(a.to)||typeof k!=='string')break;
    if(!Object.hasOwn(plans,k)&&!removesConduit(k)&&!['dig','gather','priority','erase','remove'].includes(k))break;
    return Colony.assign(k,a.from,a.to,seat)?'':'没有可标记的目标，检查迷雾或已有工单'
   }
   case 'drop':case 'boost':{
    const j=k==='capture'?c.orders.find(j=>j.kind===k&&j.animal===a.id):
     c.orders.find(j=>j.x===a.x&&j.y===a.y&&j.kind===k&&j.plan===a.plan);
    if(!j)return '工单已变更';
    if(a.type==='drop')Colony.drop(j);
    else j.priority=a.value?1:0;
    return ''
   }
  }
  return '无效操作'
 }
 return {apply}
})();
