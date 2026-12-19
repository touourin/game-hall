// The electrical overlay and Q inspection share the same per-circuit meter.
const PowerUI=(()=>{
 const tool=k=>['mill','gasgen','turbine','battery','lamp','cooler','wire','heavywire','unwire'].includes(k);
 const pct=(a,b)=>Math.min(100,b?100*a/b:0)+'%';
 const strip=k=>k===2?'重载电线':'普通电线';
 function socket(p){
  if(!w.landing||!s.seen[p.y*w.w+p.x]||w.tiles[p.y*w.w+p.x]||at(p.x,p.y)||Power.has(w,p.x,p.y))return p;
  const b=at(p.x,p.y+1);
  return Power.device(b)&&b.kind!=='cooler'&&s.seen[(p.y+1)*w.w+p.x]?{x:p.x,y:p.y+1}:p
 }
 function hint(x,y){
  if(!s.seen[y*w.w+x])return '';
  const b=at(x,y),wire=Power.has(w,x,y),device=Power.device(b);
  if(!wire&&!device)return '';
  const m=Power.inspect(w,s.buildings,x,y);
  const status=device&&b.overheated?'过热停机':!wire?'未接线':m?.tripped?'已跳闸':m?m.load+' / '+m.limit+' kW':'接线中';
  return (device?names[b.kind]:strip(wire))+' · '+status+' · Q 查看'
 }
 function init(){
  $('targetChoices').innerHTML=Thermal.targets.map((t,i)=>{
   const liquid=Liquid.types[Thermal.cryogen(t)?.key]?.name;
   const hint=liquid?' class="cryo" title="深冷需 6 kW 重载线和热管，冷却本格和上下左右各一格"':'';
   return '<button data-op="v-settemp-'+i+'" style="--tint:'+Thermal.color(t)+'"'+hint+'>'+
    (liquid?liquid+' ':'')+t+'°</button>'
  }).join('')
 }
 function coolerStatus(b,wire,trip){
  if(trip)return '跳闸保护 · 暂停制冷';
  const power=Power.demand(b)+' kW';
  if(!wire)return '需接电 · 制冷功率 '+power;
  if(!Heat.hasPipe(w,b.x,b.y)||b.heatState==='missing')return '按 Y 铺热管接室外散热器';
  if(b.heatState==='blocked')return '检查散热端温度与周围介质';
  if(!Thermal.demand(w,b))return '待机 · 达标时不耗电';
  if(!b.active)return '等待供电 · 需要 '+power;
  return Thermal.cryogen(b.target)?'深冷中 · '+power+' · 相邻 1 格':'制冷中 · '+power+' · 通路 4 格'
 }
 function turbineStatus(b){
  const state=b.active?'发电 6 kW':b.steamState==='blocked'?'回水口堵塞':
   b.steamState==='cold'?'蒸汽低于 100℃':b.steamState==='empty'?'4 格内缺蒸汽':b.steamState==='idle'?'电网已充满':'等待接入';
  return state+' · 冷凝 '+(b.condensate||0)+'/12'
 }
 function meter(x,y,b,probe,visible){
  const wire=Power.has(w,x,y),device=Power.device(b),box=$('powerMeter');
  box.hidden=!visible||(!device&&!wire);
  $('coolerControls').hidden=!visible||probe||b?.kind!=='cooler';
  if(!$('coolerControls').hidden){
   $('targetLabel').textContent='目标温度 · '+Power.demand(b)+' kW'+(Thermal.cryogen(b.target)?' · 需重载线':'');
   const buttons=$('targetChoices').children;
   for(let i=0;i<buttons.length;i++){
    const button=buttons[i],active=Thermal.targets[i]===(b.target??22);
    button.classList.toggle('current',active);
    button.setAttribute('aria-pressed',String(active))
   }
  }
  $('meter').classList.toggle('electro',!box.hidden&&ColonyUI.electrical()&&!probe);
  if(box.hidden)return;
  const m=Power.inspect(w,s.buildings,x,y)||{},trip=!!m.tripped;
  const mode=device&&Power.demand(b)&&b.fuel!=null,coal=mode&&!Power.electrical(b);
  const label=device?names[b.kind]:strip(wire);
  const message=trip?'已跳闸':device&&b.overheated?'已停机':!wire?'未接线':!m.live?(m.sources?'待发电':'无电力'):m.draw<m.load?'电量不足':'线路带电';
  box.classList.toggle('fault',trip);
  box.classList.toggle('isolated',!wire&&!m.capacity);
  $('powerDevice').textContent=label;
  $('powerStatus').textContent=message;
  $('demandValue').textContent=(m.load||0)+' / '+(m.limit||0)+' kW';
  $('demandBar').style.width=pct(m.load,m.limit);
  $('storeValue').textContent=Math.floor((m.stored||0)+1e-7)+' / '+(m.capacity||0)+' kJ';
  $('storeBar').style.width=pct(m.stored,m.capacity);
  $('sourceValue').textContent=(m.generated||0)+' kW';
  $('drawValue').textContent=(m.draw||0)+' kW';
  let info=wire?strip(wire):'将电线拖过设备底格';
  if(device){
   if(b.kind==='battery')info='本机储电 '+Math.floor((b.charge||0)+1e-7)+' / 100 kJ';
   else if(b.off||b.closed)info='设备已关闭';
   else if(b.overheated)info='降温后自动解除过热保护';
   else if(b.kind!=='pump'&&wet(x,y))info='受淹停用';
   else if(b.kind==='cooler')info=coolerStatus(b,wire,trip);
   else if(trip&&!Power.demand(b))info='跳闸保护 · 暂停发电';
   else if(b.kind==='turbine')info=turbineStatus(b);
   else if(!Power.demand(b)){
    if(Thermal.running(b))info=b.fuelKind?(b.fuelKind==='oil'?'石油':Ducts.names[b.fuelKind])+'发电中':'正在发电';
    else if(b.charge>=20)info='缓冲已满';
    else info=b.kind==='mill'?'等待居民踩踏':'需要蒸汽，或燃料和氧气'
   }
   else info=coal?'燃煤 · 余 '+Math.ceil(b.fuel)+' 秒':'用电 · 额定 '+Power.demand(b)+' kW'
  }
  $('powerInfo').textContent=info;
  $('powerNote').hidden=!trip;
  $('powerNote').textContent=m.load>m.limit?'先关停设备或升级整条线路':'负载已安全，可以合闸';
  $('powerSwitch').hidden=probe||!device||['battery','pump','gaspump'].includes(b.kind);
  $('powerSwitch').textContent=(b?.off?'开启':'关闭')+label;
  $('powerMode').hidden=probe||!mode;
  $('powerMode').textContent=coal?'改用电网':'改用燃煤';
  $('powerReset').hidden=probe||!trip;
  $('powerReset').disabled=m.load>m.limit
 }
 function guide(k,pin){
  const nets=Object.values(w.circuits||{}),faults=nets.filter(m=>m.tripped).length;
  $('electricity').classList.toggle('fault',faults>0);
  if(!tool(k))return;
  const stock='普通 '+(w.wireStock||0)+' · 重载 '+(w.heavywireStock||0);
  $('powerState').disabled=!faults;
  $('powerState').textContent=faults?faults+' 路跳闸 · 点击定位':'余线 '+stock;
  if(powerPractice&&w.planet===0&&k==='wire'){
   const m=Power.inspect(w,s.buildings,116,39);
   if(m?.tripped)return m.load>m.limit?(pin?.x===116&&pin?.y===39?'电路过载 · 先点左下方「关闭生长灯」':'点生长灯，关闭它以降低负载'):'负载已降至安全范围 · 点「合闸」恢复供电';
   if(m?.live){
    if(!m.load)return '输送完成 · 现在可以重新打开生长灯';
    if(m.load<4&&at(116,39)?.off&&!at(107,43)?.active)return '抽水已完成 · 试着重新打开生长灯';
    return at(102,39)?.off?'蓄电池正在供电 · 可重新开启发电机':'供电已恢复 · 点左侧发电机并关闭，观察电池放电'
   }
   if(at(102,39)?.off)return '储电耗尽 · 重新开启左侧发电机'
  }
  return ({cooler:'常规 3 kW · 深冷 6 kW · 接热管排热 · 按 Q 调温',turbine:'蒸汽轮机 · 4 格内需 100℃ 以上蒸汽 · 接电线，留回水口',
   gasgen:'接入电网 · 供蒸汽，或供石油、可燃气并补氧',wire:'拖过发电机和设备底座 · 1 铜做 12 节 · 点线查看负载',
   heavywire:'拖动升级整条电路 · 1 铜做 4 节 · 回收原线',unwire:'拖框回收电线 · 保留设备和管道'})[k]
 }
 // Both cable and heat runs include the two equipment cells in the bill.
 function preview(a,b,k){
  const heat=k==='heatpipe',route=Plumbing.path(w,s.seen,a,b,true);
  const stock=heat?w.heatStock:w[k+'Stock'],bundle=heat?Heat.bundle:Power.bundle[k];
  const present=i=>heat?w.heatPipes?.[i]:w.wires?.[i]>=Power.rating(k);
  const pending=new Set(s.colony.orders.filter(j=>conduitLayer(j.plan)===conduitLayer(k)).map(j=>j.y*w.w+j.x));
  const cells=route.filter(i=>!present(i)&&!pending.has(i));
  const cost=Math.max(0,Math.ceil((cells.length-(stock||0))/bundle));
  const tint=!route.length?'#ff856a':heat?'#ff9c70':k==='wire'?'#ffdf79':'#ffa25c';
  ctx.save();ctx.lineWidth=.7;ctx.strokeStyle=tint;
  for(const i of route.length?route:[b.y*w.w+b.x]){
   const x=px(i%w.w),y=py(floor(i/w.w));
   rect(ctx,tint+'38',x,y,16,16);ctx.strokeRect(x+.7,y+.7,14.6,14.6)
  }
  ctx.restore();
  const tip=$('hint');
  const target=at(b.x,b.y),port=heat&&Heat.device(target);
  const desc=heat?(port?names[target.kind]+' · '+Heat.status(w,target):present(route[0])?'热管 · 拖动延伸':''):hint(b.x,b.y);
  tip.textContent=!route.length?'路径受阻 · 先开挖或分段拖动':route.length===1&&desc||names[k]+' '+cells.length+' 节 · 铜矿 × '+cost;
  tip.hidden=false;tip.style.left=clamp(pointer.x,120,innerWidth-120)+'px';tip.style.top=Math.max(52,pointer.y-30)+'px'
 }
 return {init,tool,hint,guide,meter,preview,socket}
})();
