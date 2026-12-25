const ColonyUI=(()=>{
 const gasTool=k=>Thermal.lineLayer(k)==='duct'||k==='unduct'||Ducts.kinds.includes(k);
 const waterTool=k=>Thermal.lineLayer(k)==='pipe'||['pump','outlet','unpipe'].includes(k);
 const pipeColor=k=>k.startsWith('insulated')?'#bfccff':k.startsWith('radiant')?'#ffb16a':k==='duct'?'#b2ffdb':'#98eeff';
 const heatPower=k=>k==='cooler'||k==='turbine';
 const heatTool=k=>k==='insulated'||Heat.isHeatTool(k);
 const powerPalette=()=>PowerUI.tool(tool)&&!(thermal&&heatPower(tool));
 const heatRate=rate=>Number(rate.toFixed(1))+' kW';
 const inAgriTrial=()=>typeof agriPractice!=='undefined'&&agriPractice&&w.planet===0;
 const tools=[
  ['dig','开挖','pick'],['gather','采集','tree'],['build','设施','craft'],['ladder','铺梯','ladder'],
  ['wall','筑墙','wall'],['priority','优先','flag'],['erase','取消','×'],['pan','平移','✥'],['orders','工单','book']
 ];
 let thermal=false,probe=false,pin=null,tool='dig',rate=1,dragging=null,oldZoom=1;
 function prop(c,k,x,y,t,stage){(Colony.facilities.includes(k)?FacilityArt:InkProps).prop(c,k,x,y,t,stage)}
 function portraits(root){
  for(let b of root.querySelectorAll('[data-face]'))CrewArt.portrait(b.getContext('2d'),+b.dataset.face,72,72,138)
 }
 function setupFluidControls(){
  for(const button of document.querySelectorAll('.pipeTypes button')){
   const key=button.dataset.op.slice(7);
   button.title=names[key]+' · '+pipeCost(key,1)+' 制 '+bundles[key].size+' 节'
  }
  // Keep the meter, selectors and pipe routing in the same species order.
  $('meterMix').innerHTML=Ducts.species.map((key,k)=>{
   const name=key==='oxygen'?'氧气':Orbit.gasName(key,true);
   return '<div style="--gas:'+Ducts.colors[k]+'">'+name+'<i><b></b></i><em></em></div>'
  }).join('');
  $('gasChoices').innerHTML=[...Ducts.species,'auto','rest'].map((key,k)=>{
   const name=key==='carbon'?'CO₂':Ducts.names[key];
   return '<button data-op="v-gas-'+key+'" style="--tint:'+(Ducts.colors[k]||'#f7edd1')+'">'+name+'</button>'
  }).join('');
  $('liquidChoices').innerHTML=['auto',...Liquid.keys].map(key=>{
   const tint=Liquid.types[key]?.color||'#f7edd1';
   return '<button data-op="v-liquid-'+key+'" style="--tint:'+tint+'">'+Plumbing.names[key]+'</button>'
  }).join('')
 }
 function pipeCost(key,batches){
  if(!batches)return '使用余管';
  return Object.entries(plans[key][0]).map(([k,n])=>names[k]+'×'+n*batches).join('、')
 }
 // The HUD and the map use the same scale and the world overlay palette.
 const thermalBands=[[-253,'≤−253'],[-183,'≤−183'],[0,'≤0'],[8,'1–15'],[22,'16–27'],[32,'28–39'],[45,'40–52'],[60,'>52']];
 function setupThermal(){
  $('thermalScale').innerHTML=thermalBands.map(([t,label])=>'<span style="--heat:'+Thermal.color(t)+'">'+label+'</span>').join('');
  PowerUI.init()
 }
 function init(){
  dragging=null;rate=1;tool='dig';probe=false;pin=null;
  $('crewList').style.removeProperty('--meter-space');
  thermal=false;
  if(w.landing){setupFluidControls();setupThermal()}
  $('planBar').innerHTML=tools.map(([key,name,glyph],i)=>button(key==='build'||key==='orders'?key:'v-tool-'+key,
   '<kbd>'+(['1','2','B','3','4','5','6','7','O'][i])+'</kbd>'+(glyph.length===1?'<i>'+glyph+'</i>':icon(glyph,32))+'<span>'+name+'</span><b></b>','slot')).join('');
  $('planStock').innerHTML=['wood','stone','copper','coal','food'].map(k=>'<span>'+icon(k,18)+'<b id="cnt-'+k+'"></b></span>').join('');
  // Older solo saves can open with the captain controls selected.
  s.colony.planning=Colony.planning=true;
  Colony.enable();oldZoom=zoom;zoom=clamp(zoom*.93,.75,1.64);resize();focus()
  refreshRoster()
 }
 function refreshRoster(){
  $('hud').classList.add('planning');
  $('mission').dataset.op=w.landing?'chart':'guide';
  $('hud').classList.toggle('surveying',!!w.landing);
  $('tips').textContent='左键拖框下单　右键拖动或 WASD 平移　滚轮缩放　空格暂停　R 居民　O 工单';
  $('probe').hidden=!w.landing;$('probe').classList.toggle('current',probe);
  $('crewList').innerHTML=s.colony.crew.map(a=>button('v-find-'+a.id,PeopleUI.face(a)+'<span><strong>'+Colony.nameOf(a)+(Coop.live?'<i>'+team(a.owner)+'</i>':'')+'</strong><small></small></span><em></em>','frame')).join('');
  portraits($('crewList'));highlight()
 }
 function highlight(){
  for(let b of $('planBar').children)b.classList.toggle('sel',b.dataset.op==='v-tool-'+tool||b.dataset.op==='build'&&!!plans[tool]&&!['wall','ladder'].includes(tool));
  $('hud').classList.toggle('thermal',thermal);
  $('thermalToggle').classList.toggle('current',thermal);
  $('thermalToggle').setAttribute('aria-pressed',String(thermal));
  $('thermalLegend').hidden=!thermal;
  const power=!!w.landing&&powerPalette();
  $('thermalTools').hidden=!w.landing||(!thermal&&!heatTool(tool))||power||waterTool(tool)||gasTool(tool);
  for(const b of $('thermalTools').querySelectorAll('button'))b.classList.toggle('current',b.dataset.op==='v-tool-'+tool);
  $('powerTools').hidden=!power;
  $('electricity').classList.toggle('current',power);
  for(let b of $('powerTools').querySelectorAll('button'))b.classList.toggle('current',b.dataset.op==='v-tool-'+tool);
  const plumbing=w.landing&&waterTool(tool);
  $('waterTools').hidden=!plumbing;
  $('plumbing').classList.toggle('current',!!plumbing);
  for(let b of $('waterTools').querySelectorAll('button'))b.classList.toggle('current',b.dataset.op==='v-tool-'+tool);
  const gas=!!w.landing&&gasTool(tool);
  $('ductTools').hidden=!gas;
  $('airworks').classList.toggle('current',gas);
  for(let b of $('ductTools').querySelectorAll('button'))b.classList.toggle('current',b.dataset.op==='v-tool-'+tool);
  for(let b of $('speed').children)b.classList.toggle('current',b.dataset.op==='v-speed-'+rate)
 }
 function pumpSummary(kind){
  const pumps=s.buildings.filter(b=>b.kind===kind);
  if(!pumps.length)return s.foundry?'待建'+names[kind]:'先建工坊 · 可预排';
  const gas=kind==='gaspump',on=pumps.filter(b=>b.active);
  const intake=on.reduce((n,b)=>{
   if(b.state==='draining')return n;
   return n+(gas?Gas.volume(b.flow||0):1)
  },0);
  return intake?'抽入 · '+intake*6+' 份/秒':(gas?Ducts:Plumbing).status(on[0]||pumps[0])
 }
 function hud(){
  let c=s.colony;
  $('mission').hidden=false;
  monitor();
  if(w.landing){
   $('mission').innerHTML='<strong>✧ '+Expedition.worlds[w.planet].name+' · 星图 <kbd>T</kbd></strong><small>'+Expedition.brief()+'</small>';
   const x=floor(s.p.x),y=floor(s.p.y-1.28),i=y*w.w+x;
   const zone=wet(x,y)?Liquid.types[Liquid.kind(w,i)].name:Gas.volume(w.gas[i])>100?'高压':Orbit.gasName(Gas.kind(w,i),true);
   $('biome').textContent=Expedition.worlds[w.planet].name+' · '+zone;
   if(thermal)$('leaderTemp').textContent='队长附近 '+Thermal.label(w,i);
  }
  if(!w.landing){
   const [title,desc]=objective();
   $('mission').innerHTML='<strong>'+title+'</strong><small>'+desc+'</small>'
  }
  if($('crewList').children.length!==c.crew.length)refreshRoster();
  $('pointCount').textContent=c.crew.some(a=>a.points)?'●':'';
  if(!Colony.planning)return;
  $('starter').hidden=!!c.demo;
  if(Coop.live)$('tips').textContent='双人共建　·　各队只接自己的工单　O 查看分工　空格控制双方时间　Q 环境探测　T 星图';
  for(let a of c.crew){
   let el=$('crewList').children[a.id];
   el.querySelector('small').textContent=Colony.status(a);
   el.querySelector('em').textContent=(a.points?'◆ ':'')+'Lv.'+a.level;
   el.classList.toggle('danger',a.food<15||a.air<45)
  }
  for(let k of ['wood','stone','copper','coal','food'])$('cnt-'+k).textContent=s.inv[k]+(k==='food'?c.meals:0);
  const ordersButton=$('planBar').lastElementChild,countAssigned=assignedCount();
  ordersButton.querySelector('b').textContent=c.orders.length?countAssigned+'/'+c.orders.length:'0';
  ordersButton.title='工单 · 已分配 '+countAssigned+' / 共 '+c.orders.length+' 单';
  const side=w.springs?.[0]?.x<w.landing?.x?'左':'右';
  const digHint=w.landing&&!w.springReached?'拖框开挖'+side+'侧铜壁底部':'拖框开挖 · 先清除遮挡';
  let guide=({dig:digHint+' · 激光射程 '+CrewPaths.miningRange(s.gear.axe)+' 格',gather:'框选树木、石块或果丛',ladder:'拖出一列木梯 · 遇到岩层会先开挖',wall:'拖框放置蓝图 · 居民施工 · 每格 1 石料',
   priority:'框选工单，优先执行',erase:'框选撤销未完工的指令',remove:'框选建筑，派居民拆除',pan:'拖动地图 · 点居民头像定位'})[tool];
  if(tool==='insulated')guide='拖框规划隔热墙 · 居民施工 · 每格 2 石料、1 煤炭';
  if(!$('thermalTools').hidden){
   const total=s.buildings.reduce((n,b)=>n+(b.kind==='radiator'?b.heatRate||0:0),0);
   $('heatState').textContent=(s.foundry?'散热 '+heatRate(total):'先建工坊 · 可预排')+'　余管 '+(w.heatStock||0)+' 节';
   guide=({heatpipe:'从制冷机或集热器底格拖到散热器 · 1 铜做 '+Heat.bundle+' 节',
    unheatpipe:'拖框回收热管 · 保留电线、其他管道和设备',
    collector:'紧贴岩浆或 120℃ 以上岩层 · 热管接到散热器',
    radiator:'装在据点外排热，或贴水烧水 · 用热管连接两端底格'})[tool]||guide
  }
  if(w.landing&&waterTool(tool)){
   $('plumbingState').textContent=pumpSummary('pump');
   guide=({pump:'在池边放泵 · 抽取 5 格内的液体 · 点泵选种类',outlet:'在池子上方装出口 · 点出口设置分流',unpipe:'拖框拆管 · 按材质回收管节，保留其他设施'})[tool]
  }
  if(w.landing&&gasTool(tool)){
   $('ductState').textContent=pumpSummary('gaspump');
   guide=({gaspump:'放在气源旁 · 抽取 3 格内气体 · Q 启停',gasout:'放在目标房间 · Q 选择要接收的气体',gasfilter:'串在气泵与排气口之间 · Q 选择气体',unduct:'拖框按材质回收气管 · 保留水管和设备'})[tool];
   if(gasPractice&&w.planet===0&&tool==='gaspump'){
    const pump=at(103,39);
    if(pump?.kind==='gaspump')guide=pump.closed?(pin?.x===103&&pin.y===39?'气路演练 · 点「启泵」，观察右侧工坊':'按 Q 选择左侧气泵，再点「启泵」'):'按 Q 点过滤器切换气体 · 点排气口设置分流'
   }
  }
  const layer=Thermal.lineLayer(tool);
  if(layer){
   const state=$(layer==='pipe'?'plumbingState':'ductState');
   state.textContent+=' · 余 '+spareParts(tool)+' 节';
   const tip=tool.startsWith('insulated')?'减少沿途换热':tool.startsWith('radiant')?'加快沿途换热':layer==='duct'?'可穿石墙':'可穿过设施';
   guide='拖动铺设'+names[tool]+' · '+tip+' · '+pipeCost(tool,1)+' 制 '+bundles[tool].size+' 节'
  }
  if(waterPractice&&w.planet===0&&tool==='pump'){
   const o=at(107,39);
   if(o?.kind==='pump')guide=o.closed?(!pin||pin.x!==107||pin.y!==39?'按 Q 选择左侧水泵':wet(108,39)?'工坊受淹 · 点左下方「启泵」排水':'水利演练 · 等工坊进水后，点监测框的「启泵」'):o.active?'正在排水 · 观察右下方蓄水池':o.state==='empty'?'排水完成 · 按 P 收起水利工具':'水利演练 · '+Plumbing.status(o)
  }
  if(w.landing)guide=PowerUI.guide(tool,pin)||guide;
  if(thermal&&tool==='dig')guide=heatPractice&&!pin&&!probe&&rate===0?
   '空格启动 · Q 看轮机和制冷机 · 拆热管可测试断路':'热管连接制冷机与室外散热器 · Q 监测';
  if(cryoPractice&&w.planet===0&&tool==='dig'&&!probe&&!pin)
   guide=rate===0?'空格启动 · 左侧氧气，右侧氢气 · 观察下方集液槽':'按 Q 点制冷机调温 · 按 P 可抽走液体';
  if(loopPractice&&w.planet===0&&(tool==='dig'||tool==='pump'))
   guide='水冷演练 · '+(rate===0?'点 1× 运行，':'')+'Q 看沿途水温 · 左侧冷池，右侧铜管吸热';
  if(inAgriTrial()&&tool==='dig')
   guide='农牧演练 · '+(rate===0?'点 1× 运行，':'')+'Q 查田圃与牧场 · R 安排农务';
  let count=c.orders.length,stuck=count&&!Colony.active.some(r=>r.job);
  $('context').textContent=(rate===0?'已暂停　':'')+(guide||'放置'+names[tool]+'蓝图 · '+Object.entries(plans[tool][0]).map(([k,v])=>names[k]+'×'+v).join('　'))+
    (stuck&&Colony.obstacle?'　·　'+Colony.obstacle:'');
  if(w.landing)Orbit.hud()
 }
 function liquidReadout(i){
  const level=w.water[i],key=Liquid.kind(w,i),type=Liquid.types[key];
  const mixed=level&&Liquid.amount(w,i,key)<level;
  $('depthName').textContent=mixed?'混合液':type?.name||'液位';
  $('depthLine').classList.toggle('empty',!level);
  $('depthLine').style.color=type?.color||'';
  $('depthBar').style.background=type?.color||'';
  $('depthBar').style.width=level*12.5+'%';
  $('depthValue').textContent=level+'/8';
  const note=$('liquidMix');
  const {risk,hint}=Survey.liquidNote(w,i)||{};
  note.hidden=!mixed&&!risk&&!hint;
  if(!note.hidden)note.textContent=[mixed&&Liquid.label(w,i),risk,hint].filter(Boolean).join(' · ')
 }
 function liquidOptions(o){
  const pump=o.kind==='pump',mode=Plumbing.mode(o);
  $('liquidRule').textContent=mode==='auto'?(pump?'自动抽取 · 按出口分流':'接收未分流的液体'):
   (pump?'只抽取':'只接收')+Plumbing.names[mode];
  for(const b of $('liquidChoices').children){
   const active=b.dataset.op==='v-liquid-'+mode;
   b.classList.toggle('current',active);
   b.setAttribute('aria-pressed',String(active))
  }
 }
 const layerName=layer=>layer==='pipe'?'水管':'气管';
 function repairHint(layer,burst){
  if(burst.gas&&Gas.volume(burst.gas))return '先腾出空间，让残气排出';
  return '按 '+(layer==='pipe'?'P':'L')+' 选管材，补铺断口'
 }
 function lineHint(layer,i){
  const burst=w[layer+'Bursts']?.[i];
  if(burst)return layerName(layer)+'爆管 · '+repairHint(layer,burst);
  const pipe=names[Thermal.lineKind(w,layer,i)],v=LineStore.read(w,layer,i);
  return pipe+' · '+(v?v.state+' · '+v.temp.toFixed(1)+'℃':'空管')
 }
 function faultHint(i){
  for(const layer of ['pipe','duct']){
   if(w[layer+'Bursts']?.[i]||w[layer+'Contents']?.[i]?.phase)return lineHint(layer,i)
  }
 }
 function probeHint(x,y){
  const i=y*w.w+x;
  if(!s.seen[i])return Survey.readout(w,s,x,y);
  const animal=wildAt(x,y);
  if(animal)return wildName(animal)+' · 点选追踪';
  const fault=faultHint(i),o=at(x,y);
  if(fault)return fault;
  if(o?.overheated)return overheatHint(o);
  if(isPlot(o))return names[o.kind]+' · '+Husbandry.read(o).status+' · 点选管理';
  if(Plumbing.has(w,x,y))return lineHint('pipe',i);
  if(Ducts.has(w,x,y))return lineHint('duct',i);
  if(Heat.device(o))return names[o.kind]+' · '+heatReadout(o);
  return PowerUI.hint(x,y)||(Ducts.port(o)?names[o.kind]+' · 点击设置':Survey.readout(w,s,x,y))
 }
 function inventoryLabel(v,gas,i){
  if(!v)return gas?'0/12':'0/1';
  const total=v.amount+'/'+v.capacity;
  if(!gas)return v.name+' '+total;
  const species=Gas.species.find((_,k)=>Gas.amount(w.ductContents[i].gas,k)===v.amount);
  return species?Ducts.names[species]+' '+total:v.name+' · 共 '+total
 }
 function inspectLine(layer,i,known){
  const gas=layer==='duct',row=$(gas?'gasReading':'waterReading');
  const burst=known&&w[layer+'Bursts']?.[i];
  row.hidden=!known||(!burst&&w[layer+'s']?.[i]===undefined);
  if(row.hidden)return false;
  const v=LineStore.read(w,layer,i),key=Thermal.lineKind(w,layer,i);
  const [header,detail,hint]=row.children,[label,temp]=header.children,[contents,state]=detail.children;
  row.classList.toggle('blocked',!!v?.blocked);
  row.classList.toggle('burst',!!burst);
  label.textContent=burst?layerName(layer)+'断口':names[key];
  label.style.color=burst?'':pipeColor(key);
  const t=burst?burst.t/100:v?.temp;
  temp.textContent=t==null?'':(burst?'破裂时 ':'')+t.toFixed(1)+'℃';
  temp.style.setProperty('--heat',t==null?'':Thermal.color(t));
  state.textContent=burst?'爆管':v?.state||'空管';
  contents.textContent=burst?Liquid.types[burst.key].name+'汽化':inventoryLabel(v,gas,i);
  hint.textContent=burst?repairHint(layer,burst):v?.hint||(v?.state==='滞留'?'停流中，仍与环境换热':'');
  hint.hidden=!hint.textContent;
  return true
 }
 const isPlot=b=>b?.kind==='farm'||b?.kind==='ranch';
 const varieties=b=>b.kind==='farm'?Husbandry.crops:Husbandry.animals;
 const plotLocked=b=>b.kind==='farm'?b.age>=Husbandry.ripe:b.count>0||WildCapture.reserved(b)>0;
 const wildName=a=>'野生'+Husbandry.animals[a.species].name+(a.young?'幼崽':'');
 function wildAt(x,y){
  if(!w.wildlife?.length||!s.seen[y*w.w+x])return;
  // A walking animal can still be over its previous tile.
  for(const a of w.wildlife){
   if(a.move>=1)continue;
   const p=wildPosition(a);
   if(p&&floor(p.x)===x&&floor(p.y-.5)===y)return a
  }
  return Wildlife.at(x,y)
 }
 function probeTarget(){
  const p=aimTile();
  return PowerUI.tool(tool)&&!wildAt(p.x,p.y)?PowerUI.socket(p):p
 }
 function captureHint(animal){
  return WildCapture.hint(animal,Coop.live?Coop.seat:undefined)
 }
 // Resolve by id on every snapshot. Never follow an animal into the fog.
 function trackedAnimal(){
  const order=s.colony.orders.find(j=>j.kind==='capture'&&j.animal===pin.animal);
  const carrier=order?.carrying?s.colony.crew[order.carrier]:null;
  const target=carrier||Wildlife.find(pin.animal);
  const visible=target&&s.seen[target.y*w.w+target.x];
  if(visible&&pin.view==='wild'){pin.x=target.x;pin.y=target.y}
  pin.carrier=carrier?.id;
  if(order)pin.ranch=order.ranch;
  return {order,animal:visible?(carrier?order.captive:target):null,carrier}
 }
 function inspectWild({order,animal,carrier}){
  const spec=Husbandry.animals[pin.species],portrait=$('wildPortrait');
  if(portrait.dataset.species!==pin.species){
   const ctx=portrait.getContext('2d');
   ctx.clearRect(0,0,portrait.width,portrait.height);
   AgroArt.sample(ctx,pin.species,0);
   portrait.dataset.species=pin.species
  }
  $('wildName').textContent=spec.name;
  $('wildStage').textContent=!animal?'离开视野':animal.young?'幼崽 · '+Math.ceil(animal.young)+' 秒成年':'成体';
  $('wildHealth').textContent=animal?'健康 '+Math.ceil(animal.health)+'/100':'';
  $('wildNeeds').textContent=spec.needs;
  const button=$('wildCapture'),hint=$('wildHint');
  const blocked=animal&&!order?captureHint(animal):'';
  if(order){
   const state=carrier?Colony.nameOf(carrier)+' 正送回':Colony.assignedStatus(order)||WildCapture.reason(order)||'待捕捉';
   hint.textContent=state+' · 预留牧场 '+order.ranch%w.w+', '+floor(order.ranch/w.w)
  }else if(!animal)hint.textContent=pin.ranch!=null?'工单已结束，可查看原预留牧场':'等待再次发现这只动物';
  else hint.textContent=blocked||'捕捉用 1 份'+names[spec.feed]+'，下单即预留一个栏位';
  hint.classList.toggle('blocked',!!blocked);
  $('wildFocus').disabled=!animal;
  button.disabled=!!blocked||!order&&!animal&&pin.ranch==null;
  button.textContent=order?'查看工单':!animal&&pin.ranch!=null?'查看牧场':'捕捉回牧场'
 }
 function wildCommand(action){
  if(probe||pin?.view!=='wild'||pin.planet!==w.planet)return;
  const {order,animal}=trackedAnimal();
  if(action==='focus'){
   if(animal)focus(pin.x+.5,pin.y+.5);
   return
  }
  if(action!=='capture')return;
  if(order)return openPanel('orders');
  if(animal){
   if(!captureHint(animal))Coop.submit({type:'capture',id:animal.id})
  }else if(pin.ranch!=null&&s.seen[pin.ranch]){
   const x=pin.ranch%w.w,y=floor(pin.ranch/w.w);
   pin={x,y,planet:w.planet,view:'show'};focus(x+.5,y+.5)
  }
  updateHud()
 }
 function plotChoices(b,selected){
  const root=$('agriChoices');
  if(root.dataset.kind!==b.kind){
   root.dataset.kind=b.kind;
   root.replaceChildren();
   for(const [key,entry] of Object.entries(varieties(b))){
    const option=document.createElement('button'),canvas=document.createElement('canvas');
    option.dataset.op='v-agri-pick-'+key;
    option.dataset.key=key;
    canvas.width=canvas.height=200;
    canvas.setAttribute('aria-hidden','true');
    AgroArt.sample(canvas.getContext('2d'),key,0);
    option.append(canvas,entry.name);
    root.append(option)
   }
  }
  for(const option of root.children)option.setAttribute('aria-pressed',String(option.dataset.key===selected))
 }
 // A preview belongs to this pin only. Discard it when a teammate has
 // already switched varieties, including on a fresh multiplayer snapshot.
 function inspectPlot(b,i,tracked){
  const plot=!probe&&pin&&isPlot(b);
  const manage=!!(plot&&pin.view==='show'),wild=!!tracked&&pin.view==='wild';
  $('meterTabs').hidden=!plot&&!tracked;
  $('surveyReadings').hidden=manage||wild;
  $('agriPanel').hidden=!manage;
  $('wildPanel').hidden=!wild;
  if(!plot&&!tracked)return;
  $('wildTab').hidden=!tracked;
  $('wildTab').setAttribute('aria-pressed',String(wild));
  $('agriTab').hidden=!plot;
  if(plot)$('agriTab').textContent=names[b.kind];
  $('agriTab').setAttribute('aria-pressed',String(manage));
  $('surveyTab').setAttribute('aria-pressed',String(!manage&&!wild));
  $('surveyTab').classList.toggle('fault',!!faultHint(i));
  if(wild)return inspectWild(tracked);
  if(!manage)return;
  const state=Husbandry.read(b),farm=b.kind==='farm';
  if(pin.current!==state.key){pin.current=state.key;pin.preview=state.key}
  const selected=varieties(b)[pin.preview],current=pin.preview===state.key;
  $('agriName').textContent=state.name;
  $('agriStatus').textContent=state.status;
  $('agriStatus').classList.toggle('blocked',state.blocked);
  $('agriStage').textContent=farm?'生长':b.count?'产出':'待入住';
  $('agriProgress').value=state.progress;
  $('agriPercent').textContent=Math.floor(state.progress)+'%';
  $('agriDetail').textContent=state.detail;
  $('agriDetail').hidden=state.detail===varieties(b)[state.key].needs;
  const breed=$('agriBreed');
  breed.hidden=farm;
  if(!farm){
   breed.dataset.op='v-agri-breed-'+(state.breeding?'off':'on');
   breed.textContent=state.breeding?'暂停自动繁殖':'开启自动繁殖'
  }
  plotChoices(b,pin.preview);
  $('agriPreviewName').textContent=(current?'当前 · ':'预览 · ')+selected.name;
  $('agriNeeds').textContent=selected.needs;
  $('agriYield').textContent=selected.yield;
  const note=$('agriNote'),confirm=$('agriConfirm');
  confirm.hidden=current||plotLocked(b);
  if(!farm){
   const reserved=WildCapture.reserved(b),free=Husbandry.capacity-b.count-reserved-Number(!!b.lure);
   note.textContent='同种空位 '+free+(reserved?' · 已预留 '+reserved:'')+
    (free?' · 按 Q 点野生动物捕捉':' · 暂无空位')+
    (confirm.hidden&&!current?' · 已入住或预留，不能换种':'')
  }
  else if(plotLocked(b))note.textContent='已成熟，等居民收获后可改种';
  else if(!current)note.textContent='改种清空进度，不扣种子。已用灌溉水不退';
  else note.textContent=s.colony.auto?'点选其他品种查看需求和产出':'按 R 开启自动备货，安排农务';
  if(!confirm.hidden)confirm.textContent=(farm?'确认改种':'改养')+selected.name
 }
 function plotCommand(action,arg){
  if(probe||!pin||pin.planet!==w.planet)return;
  const {x,y}=pin,b=at(x,y);
  if(action==='show'||action==='survey'||action==='wild'){
   pin.view=action;
   $('meter').scrollTop=0
  }else if(!isPlot(b)||pin.view!=='show')return;
  else if(action==='pick'&&Object.hasOwn(varieties(b),arg))pin.preview=arg;
  else if(action==='breed'&&b.kind==='ranch'){
   Coop.submit({type:'husbandry',x,y,key:'breed',value:arg==='on'})
  }else if(action==='confirm'&&!plotLocked(b)){
   const {preview,current}=pin;
   if(preview!==current&&Object.hasOwn(varieties(b),preview)&&Husbandry.read(b).key===current)
    Coop.submit({type:'husbandry',x,y,key:b.kind==='farm'?'crop':'species',value:preview})
  }
  updateHud()
 }
 function heatLine(i){
  const dir=w.heatFlow?.[i];
  return dir?'热管 · 输热中 '+(dir===1?'→':dir===-1?'←':dir>0?'↓':'↑'):'热管 · 待机'
 }
 function heatReadout(b){
  return Heat.status(w,b)+(b.heatRate>0?' · '+heatRate(b.heatRate):'')
 }
 function overheatHint(b){
  return names[b.kind]+' · 过热停机 · 降至 '+Thermal.machine(b.kind).resume+'℃ 恢复'
 }
 function inspectHeat(x,y,b,known){
  const spec=b&&Thermal.machine(b.kind),heat=$('machineHeat');
  heat.hidden=!spec;
  heat.classList.toggle('overheated',!!b?.overheated);
  if(spec){
   const crafting=spec.joules&&!b.overheated;
   const label=b.overheated?'过热停机':crafting?'每次制作':'本格发热';
   $('machineHeatLabel').textContent=names[b.kind]+' · '+label;
   $('machineHeatValue').textContent=crafting?'+'+spec.joules+' J':(Thermal.running(b)?spec.watts:0)+' W';
   const limits=$('machineLimits');
   limits.hidden=spec.stop==null;
   if(!limits.hidden)limits.textContent='停机 '+spec.stop+'℃ · 恢复 '+spec.resume+'℃'
  }
  const note=$('heatInfo');
  const device=Heat.device(b);
  note.hidden=!known||(device?b.overheated:!Heat.hasPipe(w,x,y));
  $('meter').classList.toggle('heat',device||!note.hidden||b?.kind==='turbine');
  if(!note.hidden)note.textContent=device?(b.kind==='cooler'?'排热':names[b.kind])+' · '+heatReadout(b):heatLine(y*w.w+x)
 }
 function monitor(){
  if(pin&&pin.planet!==w.planet)pin=null;
  const meter=$('meter');
  meter.hidden=!(w.landing&&Colony.planning&&(probe||pin));
  if(meter.hidden)return;
  const tracked=!probe&&pin?.animal?trackedAnimal():null;
  const {x,y}=probe&&pointer.aim?probeTarget():pin||{x:floor(s.p.x),y:floor(s.p.y-1.28)};
  const i=y*w.w+x,known=x>=0&&x<w.w&&y>=0&&y<w.h&&s.seen[i];
  const waterLine=inspectLine('pipe',i,known),gasLine=inspectLine('duct',i,known);
  const mix=known&&!w.tiles[i]&&w.water[i]<6;
  const pressure=mix?Gas.volume(w.gas[i]):0;
  meter.classList.toggle('high-pressure',pressure>100);
  $('meterTitle').textContent=(probe?'环境探测':tracked&&pin.view==='wild'?'动物追踪':'定点监测')+'　'+x+', '+y;
  $('meterMix').hidden=!pressure;
  $('meterTemperature').hidden=!known;
  $('meterConduction').hidden=!known;
  if(known){
   const amount=w.ice?.[i],t=Thermal.at(w,i);
   $('conductivityValue').textContent=Thermal.conductivity(w,i).toFixed(3);
   $('temperatureMaterial').textContent=amount?'冰层 '+amount+'/8':t>Thermal.hot?'高温危险':t<Thermal.cold?'严寒危险':waterLine||gasLine?'环境温度':'当前温度';
   $('temperatureValue').textContent=Thermal.label(w,i);
   $('temperatureValue').style.setProperty('--heat',Thermal.color(t))
  }
  const o=known&&at(x,y),pump=o?.kind==='pump'||o?.kind==='gaspump';
  inspectPlot(o,i,tracked);
  $('depthLine').hidden=!known||!!w.tiles[i];
  $('liquidMix').hidden=true;
  if(!$('depthLine').hidden)liquidReadout(i);
  inspectHeat(x,y,o,known);
  PowerUI.meter(x,y,o,probe,known);
  const gas=Ducts.port(o),meterInfo=$('pipeInfo');
  meterInfo.hidden=!gas&&!Plumbing.port(o);
  const coal=Power.device(o)&&o.fuel!=null&&!Power.electrical(o);
  $('pumpControls').hidden=probe||!pump&&!coal;
  $('pumpSwitch').hidden=!pump;
  $('pumpFuel').hidden=!coal;
  if(coal){
   $('pumpFuel').textContent='加煤 · 余 '+Math.ceil(o.fuel)+' 秒';
   $('pumpFuel').disabled=o.fuel>=120||!s.inv.coal
  }
  $('gasControls').hidden=probe||!gas||pump;
  $('liquidControls').hidden=probe||!Plumbing.port(o);
  meter.classList.toggle('routing',!$('liquidControls').hidden||!$('gasControls').hidden);
  if(!$('liquidControls').hidden)liquidOptions(o);
  if(gas||Plumbing.port(o)){
   const action=pump?'抽入':o.kind==='gasfilter'?'通过':'排出';
   const sent='累计'+action+' '+(o.sent||0)+' 份';
   meterInfo.textContent=o.overheated?sent:(o.kind==='gasfilter'?'过滤器':names[o.kind])+' · '+(gas?Ducts:Plumbing).status(o)+' · '+sent;
   if(pump){
    $('pumpSwitch').textContent=o.closed?'启泵':'停泵';
   }else if(gas&&!probe){
    const filter=o.kind==='gasfilter',selected=Ducts.mode(o);
    $('gasRule').textContent=o.outdoors?'露天排放至大气':filter?'筛出气体 · 其他气体走余气口':selected==='auto'?'跟随过滤器 · 直连时混送':selected==='rest'?'接收过滤后剩余的气体':'只接收'+Ducts.names[selected]+' · 需过滤器';
    for(const b of $('gasChoices').children){
     const key=b.dataset.op.slice(6);
     b.hidden=!Ducts.allowed(o.kind,key);
     b.classList.toggle('current',selected===key);
     b.setAttribute('aria-pressed',String(selected===key))
    }
   }
  }
  if(!mix){$('meterState').textContent=known&&w.water[i]>=6?'淹没 · 无法呼吸':Survey.readout(w,s,x,y,false);return}
  $('meterState').textContent=Gas.describe(w,i,false);
  for(let k=0;k<Ducts.species.length;k++){
   const row=$('meterMix').children[k],n=Gas.amount(w.gas[i],k);
   row.hidden=!n;
   if(!n)continue;
   row.querySelector('b').style.width=n*100/Math.max(100,pressure)+'%';
   row.querySelector('em').textContent=n
  }
 }
 function probeMode(value){
  probe=value;$('probe').classList.toggle('current',probe);
  if(!probe)$('hint').hidden=true;
  updateHud()
 }
 function focus(x=w.landing?112.5:s.p.x,y=w.landing?38.5:s.p.y+1){
  cam.x=x*16-cw/2;cam.y=y*16-ch/2;redrawMap=true
 }
 function key(k){
  if(k==='KeyY'&&w.landing)return command('v-thermal');
  if(k==='KeyK'&&w.landing)return command('v-electric');
  if(k==='KeyL'&&w.landing)return command('v-ducts');
  if(k==='KeyP'&&w.landing)return command('v-water');
  if(k==='KeyQ'&&w.landing){probeMode(!probe);return}
  if(k==='Space'){command('v-speed-'+(rate?0:1));return}
  let list=['dig','gather','ladder','wall','priority','erase','pan'];
  if(/^Digit[1-7]$/.test(k))command('v-tool-'+list[+k[5]-1])
 }
 function command(op){
  let [,cmd,arg,role]=op.split('-'),c=s.colony,a=c.crew[+arg];
  switch(cmd){
   case 'center':focus();return;
   case 'far':zoomBy(.8);return;
   case 'near':zoomBy(1.25);return;
   case 'speed':if(Coop.live)return Coop.submit({type:'speed',value:+arg});rate=+arg;highlight();updateHud();return;
   case 'thermal':
    if(!w.landing)return;
    thermal=!thermal;
    if(thermal)mapMode=false;
    if(!panel&&Colony.planning&&(thermal?waterTool(tool)||gasTool(tool)||powerPalette():heatTool(tool)||heatPower(tool))){
     tool='dig';dragging=null
    }
    redrawMap=true;highlight();updateHud();
    if(panel==='map')openPanel('map');
    return;
   case 'settemp':{
    if(!pin||pin.planet!==w.planet)return;
    const {x,y}=pin,value=Thermal.targets[+arg];
    if(at(x,y)?.kind!=='cooler'||value===undefined)return;
    Coop.submit({type:'settemp',x,y,value});
    updateHud();return
   }
   case 'probe':probeMode(!probe);return;
   case 'agri':return plotCommand(arg,role);
   case 'wild':return wildCommand(arg);
   case 'electric':if(w.landing)command('v-tool-'+(powerPalette()&&!panel?'dig':'wire'));return;
   case 'fault':{
    const points=Object.keys(w.circuits||{}).filter(i=>w.circuits[i].tripped);
    if(!points.length)return;
    const current=pin&&w.powerNet[pin.y*w.w+pin.x];
    const id=+points[(points.indexOf(String(current))+1)%points.length];
    const devices=s.buildings.filter(b=>Power.demand(b)&&w.powerNet[b.y*w.w+b.x]===id&&!b.off&&!b.closed&&Power.electrical(b));
    const target=devices.find(b=>b.kind==='lamp')||devices[0];
    const x=target?.x??id%w.w,y=target?.y??floor(id/w.w);
    pin={x,y,planet:w.planet};focus(x+.5,y+.5);command('v-tool-wire');return
   }
   case 'control':{
    if(!pin||pin.planet!==w.planet)return;
    const {x,y}=pin,o=at(x,y);
    Coop.submit({type:'power',x,y,key:arg,value:arg==='coal'?!!(o&&Power.electrical(o)):!o?.off});
    updateHud();return
   }
   case 'ducts':if(w.landing)command('v-tool-'+(gasTool(tool)&&!panel?'dig':'gaspump'));return;
   case 'liquid':case 'gas':{
    if(!pin||pin.planet!==w.planet)return;
    const {x,y}=pin;
    Coop.submit({type:cmd==='gas'?'gasmode':'liquidmode',x,y,value:arg});updateHud();return
   }
   case 'watermenu':command('v-tool-pump');return;
   case 'water':if(w.landing)command('v-tool-'+(waterTool(tool)?'dig':'pump'));return;
   case 'pump':{
    if(!pin||pin.planet!==w.planet)return;
    const {x,y}=pin,o=at(x,y);
    const pump=o?.kind==='pump'||o?.kind==='gaspump';
    if(arg==='fuel')Coop.submit({type:pump?o.kind:'power',x,y,key:'fuel'});
    else if(pump)Coop.submit({type:o.kind,x,y,key:'closed',value:!o.closed});
    updateHud();return
   }
   case 'unpin':pin=null;probeMode(false);return;
   case 'tool':probeMode(false);if(panel)closePanel();tool=arg;highlight();updateHud();return;
   case 'find':focus(a.x+.5,a.y);return;
   case 'starter':
    tool='dig';highlight();probeMode(false);
    if(Coop.live){focus(112.5,40.6);return Coop.submit({type:'starter'})}
    if(Colony.starter()){if(w.landing)focus(112.5,40.6);else focus(w.spawn+.5,25);tell('已安排竖井、木门和寝室 · 可框选取消',3.5)}
    return;
   case 'goto':{
    let o=orderRefs[+arg];closePanel();focus(o.x+.5,o.y);return
   }
   case 'boost':case 'drop':{
    let o=orderRefs[+arg];if(!o)return;
    const action={type:cmd,key:o.kind,plan:o.plan,x:o.x,y:o.y,value:!o.priority};
    if(o.kind==='capture')action.id=o.animal;
    Coop.submit(action);
    if(!Coop.live)openPanel('orders');return
   }

  }
  save();openPanel(panel)
 }
 function blueprints(){
  const list=w.landing?BlueprintGroups.planet:BlueprintGroups.valley;
  return inventory()+'<p>选择后点击目标底格。可先下单再备料，岩层内会先开挖。给宽家具左右留点空位。</p>'+
   row(button('bag','背包与成长 C')+button('v-tool-remove','标记拆除')+(w.landing?button('v-watermenu','水利 P')+button('v-ducts','气路 L')+button('v-electric','电力 K'):'')+button('orders','查看工单'))+
   list.map(({title,hotkey,keys})=>'<h3>'+title+(hotkey?' · '+hotkey:'')+'</h3>'+grid(keys.map(k=>{
    let [cost,desc,tech]=plans[k];
    const plan=choice(k,names[k],planText(k,desc),'v-tool-'+k,tech&&!s.foundry?'先建工坊 · 可预排':k==='ladder'&&s.stock?'余 '+s.stock+' 节':costLabel(cost),false,k===tool);
    if(!w.landing)return plan;
    return '<div class="bp-choice">'+plan+'<button data-op="book-entry-facility:'+k+'" aria-label="查看'+names[k]+'图鉴" title="查看'+names[k]+'图鉴">'+icon('book',21)+'</button></div>'
   }).join(''))).join('')
 }
 function guide(){
  return '<h3>聚落规划</h3><p>开局每人选择两名居民。双人时，谁招募的居民就只接谁下的工单。居民默认分头执行工单，每人同时接一单。缺路、缺氧或缺料的工单会等待，其他工单照常进行。空闲时居民会自动备货。按 R 调整各人的工作优先级。右键拖动或用 WASD 移动画面，空格暂停排单。规划时队长原地防御、饥饿时进食，危险仍会发生。</p>'+
  '<h3>激光开挖 · 1</h3><p>拖框标记矿面，居民会寻找能直视目标的落脚点。基础射程 '+CrewPaths.miningRange(false)+' 格，建好工坊后按 C 制作铜芯激光器，射程提升至 '+CrewPaths.miningRange(true)+' 格。光束会被岩石和墙挡住，深井要铺梯。</p>'+
  '<h3>筑墙 · 4</h3><p>在已探索的空格拖框。虚线代表蓝图，居民到场后会显示金色施工进度，完工才扣 1 石料并隔水隔气。按 R 设置建造优先级，按 O 查看工人和施工受阻的原因。</p>'+
  '<h3>亲手规划房间</h3><p>用「铺梯」从平地向下拖出竖井，再用「开挖」拖出房间。至少留两格高的通路。门洞高两格，按 B 选木门，点门洞底格。岩石或石墙围出 4 至 128 格的封闭空间，摆床变寝室，田圃变花园，工坊或研究台变工坊，灶台变餐室。先试试「规划寝室」。</p>'+
  '<h3>温度控制 · Y</h3><p>先建工坊。按 Y 在室内建制冷机，在室外装散热器。选「热管」，从制冷机底格一直拖到散热器所在格，按 K 给制冷机接电。热管可穿人工石墙和隔热墙，1 铜矿可制 8 节。拆热管可以回收管节。按 Q 点设备查看排热情况。</p>'+
  '<h3>岩浆发电</h3><p>把集热器贴着岩浆或至少 120℃ 的岩层建造。用热管把热量送到水边的散热器。水沸腾后，放在 4 格通路内的蒸汽轮机可以吸入 100℃ 及以上的蒸汽发电。把轮机接入电网，在下方或两侧留出排水空间。每消耗 12 份蒸汽会排出 1 份 80℃ 的淡水，可用水泵回送。</p>'+
  '<h3>电力工程 · K</h3><p>按 K 选电线，从发电机底格拖到电池和设备底格，居民会逐节铺设。电线可穿人工石墙，与水管、气管、热管分层。相邻电线自动相连，交叉处也会合并。踏轮、多燃料机和蒸汽轮机通常各发 6 kW，自存 20 kJ。雷铎踩踏时，踏轮输出 9 kW。电池另存 100 kJ，停机后自动接替。点线或按 Q 检查设备、切换电源。</p>'+
  '<p>普通线可带 4 kW，重载线 10 kW，混用取最低值。水泵、气泵运行各需 2 kW，生长灯需 1 kW。过载会让整条线路跳闸。关掉部分设备、拆线分网或将整条线升级后，点红线「合闸」。泵首次接线会切到电网，断线会停机，按 Q 可手动改回燃煤。</p>'+
  '<h3>气泵与分流 · L</h3><p>建好工坊，按 L 选择气路。将气泵放在气源旁，排气口放在目标房间，用气管拖动连接。气泵抽取通路 3 格内的混合气体，每秒最多 72 份。气管可以穿过人工石墙，不能穿原岩。室内出口达到 100 份时暂停，先排走废气才能继续补氧。把排气口放在露天地表可以直接排入大气。</p>'+
  '<p>将过滤器串在气泵与排气口之间，按 Q 点它，从 '+Ducts.species.length+' 种气体中选一种分离。默认排气口跟随过滤器，直连气泵时输送混合气。过滤器后分支接第二个排气口，按 Q 点它设为「余气」或指定气体。没有去处的气体留在原处。气泵可加煤或接电，受淹、缺气、断管时暂停。</p>'+
  '<h3>防洪和液体分流 · P</h3><p>挖穿液池，液体会顺着矿道流向低处。石墙能阻拦液体，木门会渗漏。液位达到 5/8 时床和工坊等会停用。先建工坊，按 P 在池边放水泵，在目标池上方放出水口，再选输水管从泵拖到出口。遇岩层先挖通。1 石料可做 8 节普通管。拖过已有管道会保留原材质，换材质请先拆管回收。</p>'+
  '<p>按 Q 点水泵可启停、加煤或选择抽取的液体，接线后改用电网。点出水口设置接收种类，专用出口满了也不会混入自动出口。每台泵每秒最多送 6 份，8 份装满一格。没有可用出口时停机。</p>'+
  '<h3>管道检修 · Q</h3><p>点管道查看存量和温度。每节水管可存 1 份液体，气管可存 12 份气体。停泵后，留在管内的流体仍会和周围换热。遇到冰堵或冷凝堵塞，按监测框提示给管段升温。水管内的液体汽化会撑爆管段，待残气排出、温度安全后按 P 补铺。</p>'+
  '<h3>田圃与牧场 · Q</h3><p>按 Q 点田圃或牧场底格，先查看品种的生境和收成，再确认选择。换种会清空生长进度，成熟的作物需先收获。按 Q 点野生动物可追踪它，选择「捕捉回牧场」后居民会赶到现场，把动物送到有空位的同种牧场。按 O 查看进度。已有动物或预留栏位时不能换种，可暂停自动繁殖。按 R 开启自动备货，安排农务收田和喂养。</p>'+
  '<h3>管理居民 · R</h3><p>每人独立积累经验、选择分工和加点。居民会自己吃饭、睡觉。备足床和口粮后可以招人。居民要有路、有氧气才能干活，按 V 看通风。按 O 检查工单，木梯能打通竖井，供氧机可延伸作业范围。可开启自动采矿，居民会采集能安全够到的裸露矿脉。</p>'
 }
 function roster(){return PeopleUI.roster()}
 function team(owner){
  if(!Coop.live)return '';
  return owner==null?'旧单':owner===Coop.seat?'我方':'同伴'
 }
 function assignedCount(){
  return Colony.active.filter(r=>r.job&&s.colony.orders.includes(r.job)).length
 }
 let orderRefs=[],orderState='';
 // In co-op the clock keeps running while a partner reads the work list.
 // Preserve the buttons and scroll position when only progress has changed.
 function orderSignature(){
  const c=s.colony;
  return JSON.stringify([rate,Colony.revision,s.inv,c.orders,c.crew.map(a=>a.priorities),
   Colony.active.map(r=>r.order)])
 }
 function refreshOrders(){
  if(orderState!==orderSignature()){
   if(!document.querySelector('.pending button:active'))openPanel('orders');
   return
  }
  const rows=document.querySelectorAll('.pending>div');
  for(const r of Colony.active)if(r.order>=0){
   rows[r.order].querySelector('span').textContent=Colony.assignedStatus(r.job)
  }
 }
 function orders(){
  const c=s.colony,running=assignedCount();
  orderRefs=c.orders.slice();
  if(Coop.live)orderState=orderSignature();
  Colony.scan();
  let rooms=Habitat.rooms().filter(r=>r.built),diagnose=Colony.diagnostics();
  return '<h3>房间 '+rooms.length+'</h3><p>'+(rooms.map(r=>r.name+'　'+r.area+' 格　·　'+r.bonus+(r.fill?'　水量 '+r.fill+'%':'')).join('<br>')||'用岩层、墙和两格高的门围成 4 至 128 格的房间。')+'</p>'+
   '<h3>并行工单　已分配 '+running+'　待分配 '+(c.orders.length-running)+'</h3>'+
   '<p>'+(rate===0?'时间已暂停，恢复后继续。':Coop.live?'进度实时更新。':'查看时暂停，关闭后继续。')+
   (Coop.live?'各队只接自己下的工单。'+(c.orders.some(o=>o.owner==null)?'旧单由最先接手的队伍负责。':''):'')+
   '每人一次负责一单，受阻的工单不影响其他人。完工才扣材料，取消会清除同格全部工单。</p>'+
   '<section class="pending">'+c.orders.map((o,i)=>{
    const assigned=Colony.active.some(r=>r.job===o);
    return '<div'+(assigned?' class="assigned"':'')+'>'+button('v-goto-'+i,Colony.jobName(o)+(Coop.live?'<br>'+team(o.owner)+' · ':'　')+o.x+','+o.y,'')+'<span>'+diagnose(o)+'</span>'+
     button('v-boost-'+i,o.priority?'优先中':'优先',o.priority?'current':'')+button('v-drop-'+i,'取消','')+'</div>'
   }).join('')+'</section>'
 }
 function camera(dt){
  if(panel)return;
  let dx=+(!!(keys.KeyD||keys.ArrowRight))-(!!(keys.KeyA||keys.ArrowLeft)),dy=+(!!(keys.KeyS||keys.ArrowDown))-(!!(keys.KeyW||keys.ArrowUp));
  cam.x=clamp(cam.x+dt*180*dx,-cw*.21,w.w*16-cw*.79);
  const top=w.landing?Math.min(0,38.5*16-ch*.5):0;
  cam.y=clamp(cam.y+dt*180*dy,top,Math.max(top,w.h*16-ch*.86))
 }
 function down(e){
  const start=probe?probeTarget():Power.cable(tool)?PowerUI.socket(aimTile()):aimTile();
  dragging={start,x:e.clientX,y:e.clientY,u:cam.x,v:cam.y,pan:e.button!==0||tool==='pan'&&!probe};
  if(probe)dragging.animal=wildAt(start.x,start.y)?.id
 }
 function drag(e){
  let d=dragging;
  if(d?.pan){cam.x=d.u+(d.x-e.clientX)*cw/innerWidth;cam.y=d.v+(d.y-e.clientY)*ch/innerHeight;camera(0)}
 }
 function area(){
  let b=aimTile(),a=dragging?.start||b;
  if(Power.cable(tool))b=PowerUI.socket(b);
  if(tool==='ladder')b.x=a.x;
  if(plans[tool]&&!conduitLayer(tool)&&!wallPlanKind(tool)&&tool!=='ladder')a=b;
  if(tool==='gather'&&a.x===b.x&&a.y===b.y&&s.seen[b.y*w.w+b.x]){
   let o=interactable(b.x,b.y);if(o&&w.props.includes(o))a=b={x:o.x,y:o.y}
  }
  return [a,b]
 }
 // A device can replace a pipe segment. Only a line tool should turn
 // a click on that segment into a temperature reading.
 function inspectNetwork(x,y){
  if(removesConduit(tool))return false;
  const layer=Thermal.lineLayer(tool);
  if(gasTool(tool))return Ducts.port(at(x,y))||layer==='duct'&&Ducts.has(w,x,y);
  if(waterTool(tool))return Plumbing.port(at(x,y))||layer==='pipe'&&Plumbing.has(w,x,y);
  if(tool==='heatpipe')return Heat.hasPipe(w,x,y);
  return Heat.isHeatTool(tool)&&Heat.device(at(x,y))
 }
 function up(e){
  if(probe&&dragging&&!dragging.pan&&e.type==='pointerup'){
   pointerPos(e);const {x,y}=probeTarget();
   const id=dragging.animal,still=dragging.start.x===x&&dragging.start.y===y;
   dragging=null;
   if(x<0||x>=w.w||y<0||y>=w.h||!s.seen[y*w.w+x])return tell(Survey.readout(w,s,x,y));
   const animal=still&&id?Wildlife.find(id):wildAt(x,y);
   pin={x,y,planet:w.planet,view:isPlot(at(x,y))?'show':'survey'};
   if(animal&&wildPosition(animal))Object.assign(pin,{animal:animal.id,species:animal.species,view:'wild'});
   $('meter').scrollTop=0;
   probeMode(false);return
  }
  if(dragging&&!dragging.pan&&e.type==='pointerup'){
   pointerPos(e);let [a,b]=area();
   if(tool==='dig'&&a.x===b.x&&a.y===b.y&&s.seen[a.y*w.w+a.x]){
    const target=interactable(a.x,a.y);
    if(target?.kind==='bench'||!Coop.live&&(target?.kind==='camp'||!w.landing&&target?.fuel!=null)){
     dragging=null;return use(target)
    }
   }
   if(PowerUI.tool(tool)&&tool!=='unwire'&&a.x===b.x&&a.y===b.y&&s.seen[a.y*w.w+a.x]){
    const wire=Power.has(w,a.x,a.y);
    if(Power.cable(tool)?wire>=Power.rating(tool):Power.device(at(a.x,a.y))){
     pin={x:a.x,y:a.y,planet:w.planet};dragging=null;probeMode(false);return
    }
   }
   if(a.x===b.x&&a.y===b.y&&s.seen[a.y*w.w+a.x]&&inspectNetwork(a.x,a.y)){
    pin={x:a.x,y:a.y,planet:w.planet};dragging=null;probeMode(false);return
   }
   if(conduitLayer(tool)&&!Plumbing.path(w,s.seen,a,b,crossesWall(tool)).length){
    dragging=null;return tell(Power.cable(tool)?'线路受阻 · 先开挖或分段铺线':'管路受阻 · 先挖通，或分段拖动铺管')
   }
   if(Coop.live){dragging=null;return Coop.submit({type:'assign',key:tool,from:a,to:b})}
   let n=Colony.assign(tool,a,b);
   if(!n)tell(s.colony.orders.length>=480?'工单已满，先完成或取消部分任务':'没有可标记的目标，检查迷雾或已有工单',1.7);
   else if(n>1)tell((tool==='erase'?'已取消 ':tool==='priority'?'已优先 ':'已标记 ')+n+' 处',1.3)
  }
  dragging=null
 }
 function actors(t,light){
  for(let a of s.colony.crew){
   let r=Colony.active[a.id],u=px(a.x+.5+r.dx),v=py(a.y+1+r.dy);
   let moving=r.path.length>0,k=r.job?.kind;
   const mining=LaserArt.firing(r);
   const reach=mining?16*CrewPaths.miningRange(s.gear.axe):0;
   if(u<-30-reach||v<-10-reach||u>cw+30+reach||v>ch+45+reach)continue;
   let pose=moving?r.path[0].x===a.x?'climb':'walk':({rest:'sleep',sleep:'sleep',gather:'gather',tend:'gather',capture:'gather',build:'build',remove:'build',power:'walk',cook:'build',study:'build',eat:'eat'})[k]||'idle';
   let same=s.colony.crew.filter(q=>q.x===a.x&&q.y===a.y);
   if(same.length>1)u+=(same.indexOf(a)-(same.length-1)/2)*10;
   if(s.p.x===a.x+.5&&Math.abs(s.p.y-a.y-1)<.25)u+=a.dir*10;
   let shot=null;
   if(mining&&CrewPaths.canMine(w,s.buildings,a.x,a.y,r.job.x,r.job.y,s.gear.axe)){
    const tx=px(r.job.x+.5),ty=py(r.job.y+.5);
    shot=LaserArt.aim(u,v,tx,ty,a.dir,t+a.id*.73,s.gear.axe);
    pose='dig';light.push([tx,ty,32,'54,231,255'])
   }
   CrewArt.actor(ctx,Residents.art(a),u,v,t+a.id*.73,shot?.dir||a.dir,moving||pose==='walk',pose,(t*1.75+a.id*.33)%1,shot);
   if(r.job?.carrying&&s.seen[a.y*w.w+a.x])AgroArt.carrier(ctx,r.job.species,u,v,t,a.dir);
   if(s.colony.started)light.push([u,v-13,70,'255,191,104']);
   if(r.job&&!moving&&r.progress>0&&!wallPlanKind(r.job.plan)){
    let tx=px(r.job.x+.5),ty=py(r.job.y+.84);
    if(!['dig','build','gather','remove'].includes(k)){tx=u;ty=v+2}
    rect(ctx,'#18141e',tx-7,ty,14,2.3);rect(ctx,'#9af1b5',tx-6.55,ty+.4,13.1*r.progress,1.45)
   }
  }
 }
 function drawNames(label){
  let sx=innerWidth/cw,sy=innerHeight/ch;
  labels.save();labels.font='bold '+(innerWidth<700?10:12)+'px "PingFang SC",sans-serif';
  const tutorial=heatPractice||cryoPractice||inAgriTrial()||(loopPractice||gasPractice||powerPractice)&&w.planet===0;
  if(Colony.planning&&!tutorial)for(let room of Habitat.rooms())if(room.built){
   let x=px(room.x)*sx,y=py(room.y-.85)*sy;
   let title=room.name+' · '+(room.flooded?'受淹 '+room.fill+'%':room.area+' 格');
   if(x>0&&x<innerWidth&&y>0&&y<innerHeight)label(x,y,title,room.flooded?'#94eaff':'#ffe395')
  }
  let used=[];
  for(let a of s.colony.crew){
   let r=Colony.active[a.id],x=px(a.x+.5+r.dx)*sx,y=py(a.y-.86+r.dy)*sy-5;
   if(!Colony.planning&&!r.job&&s.elapsed>15)continue;
   if(x<0||x>innerWidth||y<0||y>=innerHeight)continue;
   const escort=r.job?.carrying&&s.seen[a.y*w.w+a.x]?' · 护送'+Husbandry.animals[r.job.species].name:'';
   const text=Colony.nameOf(a)+escort,half=labels.measureText(text).width/2+9;
   while(used.some(([u,v,w])=>Math.abs(u-x)<half+w&&Math.abs(v-y)<17))y-=17;
   used.push([x,y,half]);
   label(x,y,text,r.alarm||escort?'#ffe393':'#e6fff0')
  }
  labels.restore()
 }
 // Leave the terrain visible until the simulation actually places a solid wall.
 function wallPlan(u,v,priority=false,progress=0,kind='wall'){
  const insulated=kind==='insulated';
  const color=progress?'#ffcf63':priority?'#ff9670':insulated?'#9ad6ff':'#96fff6';
  ctx.save();ctx.translate(u,v);
  const outline=new Path2D();
  outline.roundRect(.8,.8,14.4,14.4,1.7);
  brush(ctx,outline,'#103f5738','#102c4080',1.3);
  ctx.setLineDash([2.4,1.65]);
  brush(ctx,outline,null,color,.78);
  ctx.setLineDash([]);
  // Thin mortar lines, no brick faces or shadows on unfinished work.
  if(insulated)brush(ctx,'M2.5 3.6H13.5M2.5 12.4H13.5M3 8H13M5.5 4L10.5 12M5.5 12L10.5 4',null,color+'d6',.76);
  else brush(ctx,'M2 5.8H14M2 10.2H14M8 2V5.8M5 5.8V10.2M11 5.8V10.2M8 10.2V14',null,color+'8c',.55);
  if(progress){
   rect(ctx,'#ffbd4938',1.4,14.6-13.2*progress,13.2,13.2*progress);
   rect(ctx,'#39281f',1.3,12.1,13.4,2.6);
   rect(ctx,color,1.8,12.6,12.4*progress,1.6)
  }
  ctx.restore()
 }
 function drawOrders(t){
  if(!s.colony.orders.length)return;
  const ghosts=new Set(),building=new Map(),firing=new Set();
  for(const r of Colony.active){
   if(wallPlanKind(r.job?.plan))building.set(r.job,r.progress);
   if(LaserArt.firing(r))firing.add(r.job.y*w.w+r.job.x)
  }
  if(Colony.planning)for(const j of s.colony.orders)if(j.plan)ghosts.add(j.y*w.w+j.x);
  for(let j of s.colony.orders){
   if(j.kind==='capture'){
    const a=j.carrying?null:Wildlife.find(j.animal);
    const point=j.carrying&&s.seen[j.y*w.w+j.x]?{x:j.x+.5,y:j.y-1}:wildPosition(a);
    if(!point)continue;
    const pending=j.carrying&&at(j.x,j.y)?.batch;
    const x=px(point.x)+(pending?8:0),y=py(point.y)+(pending?3:j.carrying?-6:-20);
    if(x>-8&&x<cw+8&&y>-8&&y<ch+8)AgroArt.captureMark(ctx,x,y,t,j.priority,j.carrying);
    continue
   }
   let u=px(j.x),v=py(j.y);
   if(u<-16||u>cw||v<-16||v>ch+40)continue;
   if(wallPlanKind(j.plan)){
    wallPlan(u,v,j.priority,building.get(j),j.plan);
    continue
   }
   if(!Colony.planning)continue;
   let color=j.priority?'#ff9264':j.plan||j.kind==='dig'?'#8bf6ed':'#ffdc83';
   ctx.save();ctx.translate(u,v);
   let box=new Path2D();box.roundRect(.8,.8,14.4,14.4,2);
   if(j.plan){
    brush(ctx,box,'#21495fbb',color,.65);ctx.globalAlpha=.76;
    prop(ctx,j.plan,8,16,t,1)
   }else{
    brush(ctx,box,color+'32',color,.46);
    const cell=j.y*w.w+j.x;
    if(!ghosts.has(cell)&&!firing.has(cell)){
     if(j.kind==='remove')brush(ctx,'M4 4L12 12M12 4L4 12',null,'#ff937c',1.8);
     else if(j.kind==='gather')InkIcons.icon(ctx,'wood',8,8);
     else if(j.kind==='dig'){
      const sight='M4 6V4H6M10 4H12V6M12 10V12H10M6 12H4V10M7.4 8H8.6';
      brush(ctx,sight,null,'#143349',2.2);brush(ctx,sight,null,color,1.1)
     }
    }
   }
   ctx.restore()
  }
 }
 function previewPipe(a,b,layer,hint){
  const gas=layer==='duct',network=gas?Ducts:Plumbing,route=Plumbing.path(w,s.seen,a,b,gas);
  const blocked=new Set();
  for(const j of s.colony.orders){
   if(Thermal.lineLayer(j.plan)===layer||network.port({kind:j.plan})||!gas&&wallPlanKind(j.plan))
    blocked.add(j.y*w.w+j.x)
  }
  const tint=pipeColor(tool);
  let count=0;
  ctx.save();ctx.lineWidth=.75;
  for(const i of route.length?route:[b.y*w.w+b.x]){
   const x=i%w.w,y=floor(i/w.w),u=px(x),v=py(y);
   const skip=blocked.has(i)||network.has(w,x,y)||network.port(at(x,y));
   const color=!route.length?'#ff9079':skip?'#c8d5de':tint;
   if(!skip)count++;
   rect(ctx,color+(skip?'1f':'57'),u,v,16,16);
   ctx.strokeStyle=color;ctx.strokeRect(u+.7,v+.7,14.6,14.6)
  }
  ctx.restore();
  const batches=Math.max(0,Math.ceil((count-spareParts(tool))/bundles[tool].size));
  const target=at(b.x,b.y),i=route[0],burst=w[layer+'Bursts']?.[i];
  if(!route.length)hint.textContent='管路受阻 · 请先开挖';
  else if(burst?.gas)hint.textContent=repairHint(layer,burst);
  else if(dragging)hint.textContent=count?names[tool]+' '+count+' 节 · '+pipeCost(tool,batches):'保留已有管道和设备';
  else if(network.port(target))hint.textContent=names[target.kind]+' · 拖动连管';
  else if(network.has(w,b.x,b.y))hint.textContent=lineHint(layer,i)+(Thermal.lineKind(w,layer,i)===tool?' · 点选监测':' · 换材质先拆管');
  else if(burst)hint.textContent='补铺'+names[tool]+' · '+pipeCost(tool,batches);
  else hint.textContent='拖动铺设'+names[tool];
  hint.hidden=false;
  const margin=Math.min(160,innerWidth/2);
  hint.style.left=clamp(pointer.x,margin,innerWidth-margin)+'px';hint.style.top=Math.max(52,pointer.y-30)+'px'
 }
 function drawPin(){
  if(pin.view==='wild'){
   const crew=s.colony.crew[pin.carrier],r=Colony.active[pin.carrier];
   const point=crew&&r&&s.seen[crew.y*w.w+crew.x]?
    {x:crew.x+.5+r.dx,y:crew.y+1+r.dy}:wildPosition(Wildlife.find(pin.animal));
   if(!point)return;
   const x=px(point.x),y=py(point.y);
   ellipse(ctx,x,y,8,1.75,'#9afad822',0,'#122935',1.8);
   ellipse(ctx,x,y,8,1.75,'#9afad822',0,'#aeffe1',.79);
   return
  }
  const x=px(pin.x+.5),y=py(pin.y+.5);
  ellipse(ctx,x,y,6.5,6.5,'#afffe51a',0,'#122334',2.1);
  ellipse(ctx,x,y,6.5,6.5,'#afffe51a',0,'#dbfff6',.82);
  ellipse(ctx,x,y,1,1,'#fffaf4')
 }
 function overlay(t){
  let hint=$('hint');hint.hidden=true;
  if(pin&&pin.planet===w.planet)drawPin();
  if(probe){
   $('context').textContent='点野生动物追踪捕捉 · 点田圃、牧场或设备管理 · 点管道查温度';
   if(panel||!pointer.aim||dragging?.pan)return;
   const {x,y}=probeTarget();
   hint.textContent=probeHint(x,y);hint.hidden=false;
   hint.style.left=clamp(pointer.x,Math.min(180,innerWidth/2),Math.max(innerWidth-180,innerWidth/2))+'px';hint.style.top=Math.max(54,pointer.y-28)+'px';
   ctx.save();ctx.lineWidth=.7;ctx.strokeStyle='#a7ffe3';ctx.strokeRect(px(x),py(y),16,16);ctx.restore();return
  }
  if(panel||!pointer.aim||dragging?.pan||tool==='pan')return;
  let [a,b]=area(),x=Math.min(a.x,b.x),y=Math.min(a.y,b.y),ww=Math.abs(a.x-b.x)+1,hh=Math.abs(a.y-b.y)+1;
  if(Power.cable(tool)||tool==='heatpipe')return PowerUI.preview(a,b,tool);
  const layer=Thermal.lineLayer(tool);
  if(layer)return previewPipe(a,b,layer,hint);
  let box=new Path2D();box.roundRect(px(x)+.45,py(y)+.45,ww*16-.9,hh*16-.9,1.2);
  const col=['erase','remove','unpipe','unduct','unwire','unheatpipe'].includes(tool)?'#ff997c':tool==='dig'?'#ffde88':'#8ff5d7';
  brush(ctx,box,col+'36','#16242c',1.35);brush(ctx,box,null,col,.78);
  let explored=s.seen[y*w.w+x],o=at(x,y);
  if(plans[tool]&&explored){
   ctx.save();ctx.globalAlpha=.78;
   if(wallPlanKind(tool))wallPlan(px(x),py(y),false,0,tool);
   else prop(ctx,tool,px(x+.5),py(y+1),t,1);
   ctx.restore()
  }
  let info;
  if(dragging)info=ww+' × '+hh+' 格';
  else if(!explored)info='尚未探索';
  else if(isPlot(o)){
   const state=Husbandry.read(o);
   const progress=o.kind==='farm'?state.progress+'%':o.count+'/'+Husbandry.capacity+' 只';
   info=[state.name,progress,state.status].join(' · ')+(w.landing?' · Q 查看':'')
  }else if(o)info=names[o.kind]+(o.fuel!==null?' · 燃料 '+Math.ceil(o.fuel)+' 秒':'');
  else info=names[thing(x,y)?.kind]||tiles[block(x,y)];
  if(w.landing&&!dragging){
   let target=thing(x,y);
   info=Expedition.protectedCell(x,y)?(w.springs.some(q=>q.x===x)?'天然氧泉':'着陆舱 · 供氧核心'):target?.alien&&target.kind==='tree'?'木珊瑚 · 采集木材':o||target?info:Survey.readout(w,s,x,y)
  }
  if(!dragging&&w.landing&&explored){
   const fault=faultHint(y*w.w+x);
   if(fault&&!removesConduit(tool))info=fault;
   else if(o?.overheated)info=overheatHint(o);
   else if(tool==='unheatpipe')info=Heat.hasPipe(w,x,y)?'回收热管 · 其他设施保留':'此处没有热管';
   else if(Heat.device(o)&&!waterTool(tool)&&!gasTool(tool)&&tool!=='unwire')info=names[o.kind]+' · '+heatReadout(o)+' · Q 查看';
   else if(Power.device(o)&&!waterTool(tool)&&!gasTool(tool)||tool==='unwire')info=PowerUI.hint(x,y)||'此处没有电线';
   else if(!o&&Heat.hasPipe(w,x,y)&&(thermal||heatTool(tool)))info=heatLine(y*w.w+x);
   else if(Ducts.port(o))info=names[o.kind]+' · '+Ducts.status(o)+(o.kind==='gaspump'?'':' · '+Ducts.names[Ducts.mode(o)])+' · Q 设置';
   else if(tool==='unduct'||!o&&Ducts.has(w,x,y)&&!waterTool(tool))info=Ducts.has(w,x,y)?lineHint('duct',y*w.w+x):'此处没有气管';
   else if(Plumbing.port(o))info=names[o.kind]+' · '+Plumbing.status(o)+' · '+Plumbing.names[Plumbing.mode(o)]+' · Q 设置';
   else if(tool==='unpipe'||!o&&Plumbing.has(w,x,y))info=Plumbing.has(w,x,y)?lineHint('pipe',y*w.w+x):'此处没有管道';
   else if(o&&wet(x,y)&&!['door','ladder'].includes(o.kind))info=names[o.kind]+' · 受淹停用'
  }
  if(!dragging&&explored){
   const wall=s.colony.orders.find(j=>wallPlanKind(j.plan)&&j.x===x&&j.y===y);
   if(wall)info=Colony.assignedStatus(wall)||names[wall.plan]+'蓝图 · '+(Colony.reason(wall)||'等待居民施工')
   const animal=tool==='dig'&&wildAt(x,y);
   if(animal)info=wildName(animal)+' · 按 Q 点选捕捉'
  }
  if(!info||info==='空地')return;
  hint.textContent=info;hint.hidden=false;hint.style.left=clamp(pointer.x,Math.min(180,innerWidth/2),Math.max(innerWidth-180,innerWidth/2))+'px';hint.style.top=Math.max(52,pointer.y-28)+'px'
 }
 return {init,thermalBands,focus,setRate(v){if(v!==rate){rate=v;highlight()}},hud,command,blueprints,guide,orders,refreshOrders,roster,portraits,prop,actors,wallPlan,drawOrders,overlay,labels:drawNames,key,down,drag,up,camera,cancel(){dragging=null},
  cleanup(){if(Colony.planning){zoom=oldZoom;Colony.planning=false}},
  watchPump(x,y){pin={x,y,planet:w.planet};command('v-tool-pump')},
  electrical(){return PowerUI.tool(tool)&&Colony.planning&&!!w.landing},
  watchPower(x,y){pin={x,y,planet:w.planet};command('v-tool-wire')},
  watchGas(x,y){pin={x,y,planet:w.planet};command('v-tool-gaspump')},
  get ducting(){return gasTool(tool)&&Colony.planning&&!!w.landing},
  get plumbing(){return waterTool(tool)&&Colony.planning&&!!w.landing},
  get heating(){
   if(!w.landing||!Colony.planning)return false;
   return Heat.isHeatTool(tool)||heatPower(tool)||!!(pin&&pin.planet===w.planet&&
    (Heat.device(at(pin.x,pin.y))||Heat.hasPipe(w,pin.x,pin.y)))
  },
  get thermal(){return thermal},
  get probing(){return probe&&Colony.planning},
  get speed(){return Colony.planning?dragging&&!dragging.pan?0:rate:1}}
})();
