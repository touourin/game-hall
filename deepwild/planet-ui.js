const Orbit=(()=>{
 let chosenPlanet=0,dual=false,draft,picks;
 function start(pair){
  dual=pair;chosenPlanet=0;
  if(!storedSeed)storedSeed=randomSeed();
  draft=Residents.draft(storedSeed,[],!dual);picks=[null,null,null,null];
  openPanel('planets')
 }
 function chart(travel){
  let title=travel?'已勘探 '+Expedition.surveyed()+'/3　·　连通氧泉并完成当地目标，可获得一枚古印。全队和物资随行，留下的设施、矿道和工单会保留，返航免费。':'选择首次降落的星球。着陆舱在地下供氧，地质扫描会标出附近的液池、矿脉和气室。';
  return '<p>'+title+'</p><div class="planets">'+Expedition.worlds.map((q,i)=>{
   let why=travel?Expedition.lock(i):'',visited=travel&&s.outposts[i];
   let tag=travel?(why|| (visited?'返回据点':'航行 · 4 铜 2 煤')):'选择此星球';
   let site=travel&&(w.planet===i?w:visited?.w);
   let goal=site?.seal?'✓ 已获得古印':site?.fieldwork?'连通氧泉即可取得古印':Expedition.goals[i];
   return '<button style="--planet:'+q.color+'" class="planet" data-op="orbit-'+i+'" '+(why?'disabled':'')+'><canvas width="400" height="300" data-world="'+i+'"></canvas><b>'+q.name+'</b><strong>'+q.type+'</strong><span>'+q.bio+'<small>勘探目标　'+goal+'</small></span><em>'+tag+'</em></button>'
  }).join('')+'</div>'+(travel?inventory():'<p>选好星球后，'+(dual?'两人各自挑选两名居民。':'挑选两名居民，也可以随机招募。')+'</p>')+
   (!dual&&!travel?practiceChoices():'')
 }
 function select(i){
  if(page==='run'){
   let e=Expedition.lock(i);if(e)return tell(e);
   if(Coop.live){Coop.submit({type:'travel',id:i});closePanel();return}
   Expedition.travel(i);closePanel();ColonyUI.command('v-tool-dig');ColonyUI.focus();return
  }
  chosenPlanet=i;
  if(dual)return Coop.create(storedSeed-storedSeed%3+i,formHard);
  openPanel('founder')
 }
 function crew(){
  return PeopleUI.starters(storedSeed,picks,undefined,draft)
 }
 function recruit(action){
  if(Coop.live)return Coop.submit(action);
  if(panel!=='founder')return;
  const error=Residents.choose(storedSeed,draft,picks,0,action);
  if(error)return tell(error);
  if(!draft.ready[0])return openPanel('founder');
  ColonyUI.cleanup();newGame(storedSeed,formHard,Residents.selection(picks,0),chosenPlanet)
 }
 function draw(){
  for(let c of document.querySelectorAll('canvas[data-world]'))SpaceArt.planet(c.getContext('2d'),+c.dataset.world,200,148,109,realT)
 }
 function base(t,light){
  if(!w.landing)return;
  let id=w.planet;
  for(let o of [w.landing,...w.springs]){
   if(!s.seen[o.y*w.w+o.x])continue;
   let x=px(o.x+.5),y=py(o.y+1);
   if(o===w.landing)SpaceArt.pod(ctx,id,x,y,t);else SpaceArt.vent(ctx,id,x,y,t);
   light.push([x,y-19,o===w.landing?165:97,'93,245,231'])
  }
  const spring=w.springs[0],side=spring.x<w.landing.x?-1:1;
  for(let [x,y,k] of [[108,39,2],[115,39,1],[spring.x-2*side,spring.y,2]]){
   if(!Geology.wildPlant(w,x,y))continue;
   if(s.seen[y*w.w+x]&&!block(x,y)&&block(x,y+1)&&!at(x,y)&&!wet(x,y))SpaceArt.plant(ctx,id,px(x+.5),py(y+1),t,k)
  }
 }
 function decorate(t){
  if(!w.landing)return;
  // Stipple the uncharted area. The stipple is independent of the unseen terrain.
  for(let j=0;j<270;j++){
   let a=noise(j,809)*cw,b=noise(j,881)*ch;
   if(!s.seen[floor((b+cam.y)/16)*w.w+floor((a+cam.x)/16)])ellipse(ctx,a,b,.34,.38,'#8fa9c33e')
  }
 }
 function gasName(key,compact=false){
  const type=Gas.types[key],name=key==='carbon'&&compact?'CO₂':type.name;
  const dir=Math.sign(type.density-Gas.types.air.density);
  return name+(dir>0?' ↓':dir<0?' ↑':'')
 }
 let panels=[];
 // Water and gas lines can cross. Keep their symbols together under one caption.
 const lineAlerts=new Map();
 function addFault(i,layer,state,phase){
  if(!lineAlerts.has(i)){
   const color=!phase?'#ff9f85':phase==='solid'?'#ffd991':'#a1eeff';
   lineAlerts.set(i,{i,color,faults:[]})
  }
  lineAlerts.get(i).faults.push({layer,state,phase})
 }
 function surveyLines(){
  lineAlerts.clear();
  for(const layer of ['pipe','duct']){
   const bursts=w[layer+'Bursts'],contents=w[layer+'Contents'];
   for(const index in bursts){
    if(s.seen[index])addFault(+index,layer,'爆管')
   }
   for(const index in contents){
    const phase=contents[index].phase;
    if(!phase||!s.seen[index])continue;
    const {state}=LineStore.read(w,layer,+index);
    addFault(+index,layer,state,phase)
   }
  }
 }
 // Measure the HUD at its own refresh rate, not for every animation frame.
 function hud(){
  surveyLines();
  if(!ColonyUI.thermal)legend();
  // A pinned machine can grow as the mix of gases in its cell changes.
  // Only leave room for portraits that fit above the instrument panel.
  const crew=$('crewList'),meter=$('meter').getBoundingClientRect();
  const room=meter.height?meter.top-crew.getBoundingClientRect().top-8:Infinity;
  crew.style.setProperty('--meter-space',meter.height?(room<54?0:Math.floor(room))+'px':'');
  panels=['health','timeBox','minimap','colonyNav','thermalTools','crewList','planStock','planBar','speed','context','legend','thermalLegend','meter','notice','warn']
   .map(id=>$(id).getBoundingClientRect()).filter(r=>r.width&&r.height)
 }
 // Only show fluids and ice in the surveyed area currently in view.
 function legend(){
  const x0=Math.max(0,floor(cam.x/16)),x1=Math.min(w.w,Math.ceil((cam.x+cw)/16));
  const y0=Math.max(0,floor(cam.y/16)),y1=Math.min(w.h,Math.ceil((cam.y+ch)/16));
  const visible=new Set(),liquids=new Set(),roof=Gas.skyline(w);
  let high=false,ice=false;
  for(let x=x0;x<x1;x++)for(let y=y0;y<y1;y++){
   const i=y*w.w+x;
   if(!s.seen[i])continue;
   if(w.tiles[i]===11)ice=true;
   if(w.tiles[i])continue;
   if(w.water[i])for(const k of Liquid.keys)if(Liquid.amount(w,i,k))liquids.add(k);
   if(y<roof[x]||w.water[i]>=6)continue;
   visible.add(Gas.kind(w,i));if(Gas.volume(w.gas[i])>100)high=true
  }
  const pools=Liquid.keys.filter(k=>liquids.has(k));
  const keys=Object.keys(Gas.types).filter(key=>visible.has(key));
  const root=$('gasLegend'),signature=pools.join()+'|'+keys.join()+high+ice;
  if(root.dataset.seen===signature)return;
  root.dataset.seen=signature;
  $('liquidLegend').innerHTML=pools.map(k=>'<span style="--zone:'+Liquid.types[k].map+'">'+Liquid.types[k].name+'</span>').join('')+
    (ice?'<span style="--zone:#bff8ff">冰层</span>':'');
  root.innerHTML=keys.map(key=>'<span style="--zone:'+Gas.types[key].map+'">'+gasName(key,true)+'</span>').join('')+
    (high?'<span class="overpressure">高压</span>':'')
 }
 function labels(){
  if(!w.landing||!Colony.planning&&!ColonyUI.thermal)return;
  const c=window.document.getElementById('feedback').getContext('2d'),sx=innerWidth/cw,sy=innerHeight/ch;
  const small=innerWidth<680||innerHeight<550,cell=16*sx,compact=cell<17;
  c.save();c.font='600 '+(small?10:12)+'px "PingFang SC",sans-serif';c.textAlign='center';
  const occupied=[];
  function tag(x,y,message,color,link=0){
   const u=px(x)*sx,v=py(y)*sy,h=small?19:24,width=c.measureText(message).width+(small?12:20);
   const dx=width/2+4,dy=h/2+4;
   if(u<dx||u>innerWidth-dx||v<dy||v>innerHeight-50)return;
   let a=u,b=v;
   const blocked=(x,y)=>panels.find(r=>x>r.left-dx&&x<r.right+dx&&y>r.top-dy&&y<r.bottom+dy);
   const panel=blocked(u,v);
   if(panel){
    const room=[[panel.left-dx,v],[panel.right+dx,v],[u,panel.top-dy],[u,panel.bottom+dy]]
     .find(([x,y])=>x>=dx&&x<=innerWidth-dx&&y>=dy&&y<=innerHeight-50&&
       Math.abs(x-u)+Math.abs(y-v)<Math.min(47,2*cell)&&!blocked(x,y));
    if(!room)return;
    [a,b]=room
   }
   if(occupied.some(q=>Math.abs(a-q.a)<(width+q.width)/2+5&&Math.abs(b-q.b)<h+4))return;
   occupied.push({a,b,width});
   c.lineWidth=1.2;
   if(link){c.strokeStyle=color;c.beginPath();c.moveTo(a,b);c.lineTo(u,v+link);c.stroke()}
   c.beginPath();c.roundRect(a-width*.5,b-h/2,width,h,6);c.fillStyle='#0b1c2ae3';c.fill();c.strokeStyle=color+'80';c.stroke();
   c.fillStyle=color;c.fillText(message,a,b+4)
  }
  // Pin annotations to live terrain. A cleared vein or a drained lake has no label.
  const known=(x,y)=>!!s.seen[y*w.w+x];
  // Sample the same cell as the probe. The colour legend alone cannot
  // distinguish a harmless warm pocket from a hot wall at its edge.
  function degrees(x,y,name,offset=0){
   const i=y*w.w+x;
   if(!s.seen[i])return;
   const t=Thermal.at(w,i),reading=compact?Math.round(t)+'℃':Thermal.label(w,i);
   const ink=t>52?'#ff9083':t<=-253?'#e3c9ff':t<=-183?'#a5baff':t<=0?'#93dfff':Thermal.color(t);
   tag(x+.5,y+.5-offset,(compact||!name?'':name+' · ')+reading,ink,offset*cell)
  }
  // Label the first solid layer below a molten pool, then any dangerously
  // hot gas that has reached the landing chamber. Never sample blind cells.
  function hotEdge(x,y){
   for(let v=y+1;v<Math.min(y+7,w.h)&&known(x,v);v++){
    const i=v*w.w+x,id=w.tiles[i];
    if(id&&Thermal.at(w,i)>39)degrees(x,v,w.insulation?.[i]?'隔热墙':tiles[id]);
    if(id||!Liquid.hot(w,i))break
   }
   if(cell<32)return;
   let peak=52,air;
   for(let v=Math.max(0,y-4);v<=Math.min(w.h-1,y+4);v++)for(let u=Math.max(0,x-4);u<=Math.min(w.w-1,x+4);u++){
    const i=v*w.w+u;
    if(!s.seen[i]||w.tiles[i]||w.water[i]||!w.gas[i])continue;
    const t=Thermal.at(w,i);
    if(t>peak){peak=t;air=[u,v]}
   }
   if(air)atmosphere(...air)
  }
  function atmosphere(x,y,title=''){
   if(!known(x,y)||block(x,y)||wet(x,y)||at(x,y))return;
   const i=y*w.w+x,k=Gas.kind(w,i),high=Gas.volume(w.gas[i])>100;
   const name=high&&k==='air'?'氧气':gasName(k,compact);
   if(ColonyUI.thermal)return degrees(x,y,title?'着陆舱':Gas.types[k].name);
   const hazard=Gas.hazard(w,i),toxic=hazard==='sulfide'||hazard==='ammonia'||hazard==='chlorine';
   const status=(toxic?'有毒 · ':high?'高压 · ':'')+name;
   tag(x+.5,y+.45,(compact?'':title)+status,toxic?'#ffcd91':high?'#ffb387':Gas.types[k].color)
  }
  // Reserve warning labels before normal readings. The outline still marks
  // the exact cell when two nearby machines cannot both fit a caption.
  for(const b of s.buildings){
   if(!b.overheated||!known(b.x,b.y))continue;
   const u=px(b.x)*sx,v=py(b.y)*sy;
   if(u+cell<0||u>innerWidth||v+cell<0||v>innerHeight)continue;
   c.beginPath();c.roundRect(u,v,cell,cell,3);
   c.lineWidth=4;c.strokeStyle='#401926';c.stroke();
   c.lineWidth=2;c.strokeStyle='#ff8768';c.stroke();
   const text=compact?'过热':'过热停机 · '+Thermal.label(w,b.y*w.w+b.x);
   tag(b.x+.5,b.y-1.25,text,'#ff9e83',1.5*cell)
  }
  for(const {i,faults,color} of lineAlerts.values()){
   const x=i%w.w,y=floor(i/w.w);
   if(px(x+1)<0||px(x)>cw||py(y+1)<0||py(y)>ch)continue;
   const text=faults.map(({layer,state})=>compact?state:(layer==='pipe'?'水管':'气管')+' · '+state);
   tag(x+.5,y-1,text.join(' / '),color,1.2*cell)
  }
  const agri=typeof agriPractice!=='undefined'&&agriPractice&&w.planet===0&&!ColonyUI.thermal;
  if(w.wildlife&&(ColonyUI.probing||agri)){
   // On a zoomed-out map keep the caption below the animal and leave
   // its silhouette exposed for touch selection.
   const gap=small?15:19;
   for(const a of w.wildlife){
    const p=wildPosition(a);
    if(!p||px(p.x)<0||px(p.x)>cw||py(p.y)<0||py(p.y)>ch)continue;
    if(s.colony.orders.some(j=>j.kind==='capture'&&j.animal===a.id))continue;
    const name=Husbandry.animals[a.species].name;
    tag(p.x,p.y+(compact?gap/cell:-1-gap/cell),a.young?name+' · 幼崽':'野生'+name,'#ffdb94',compact?-gap:gap)
   }
  }
  if(agri){
   for(const b of s.buildings){
    if(!known(b.x,b.y)||!['farm','ranch'].includes(b.kind))continue;
    if(compact&&w.wildlife?.some(a=>a.y===b.y&&Math.abs(a.x-b.x)<3&&known(a.x,a.y)))continue;
    const state=Husbandry.read(b),ranch=b.kind==='ranch';
    const label=ranch?b.count+' 只':state.progress+'%';
    tag(b.x+.5,b.y-(ranch?2.35:1.55),state.name+(compact?'':' · '+(state.blocked?state.status:label)),
     state.blocked?'#ffb28c':ranch?'#ffdb90':'#a6f5bc',cell*.75)
   }
   c.restore();return
  }
  if(loopPractice&&w.planet===0){
   for(const [y,name] of [[39,'供水'],[35,'回水']]){
    if(!known(105,y))continue;
    const i=y*w.w+105,v=LineStore.read(w,'pipe',i);
    if(v?.blocked||w.pipeBursts?.[i])continue;
    const value=v?(v.state==='滞留'?'滞留 ':'')+v.temp.toFixed(1)+'℃':Plumbing.has(w,105,y)?'空管':'缺管';
    tag(105.5,y-1,name+' · '+value,v?Thermal.color(v.temp):'#cad4d6',1.4*cell)
   }
   const room=37*w.w+118;
   if(known(118,37))tag(118.5,37.5,'热区 · '+Thermal.label(w,room),Thermal.color(Thermal.at(w,room)))
  }
  if(!ColonyUI.thermal&&powerPractice&&w.planet===0){
   const m=Power.inspect(w,s.buildings,116,39),gen=at(102,39),lamp=at(116,39);
   const water=at(107,43),air=at(120,39),good=Gas.breathable(w,44*w.w+123);
   if(gen?.kind==='gasgen'&&!gen.overheated)tag(102.6,36.6,compact?'多燃料机':'多燃料机 · '+(gen.off?'已关闭':gen.active?'6 kW':'待机'),'#ffdc93');
   if(lamp?.kind==='lamp'&&!lamp.overheated)tag(116.5,36.7,compact?'生长灯':lamp.off?'生长灯 · 已关':'生长灯 · 1 kW',lamp.off?'#cacbcc':'#ffe29b',9);
   if(air?.kind==='gaspump'&&!air.overheated)tag(123.2,36.8,air.active?'送氧中':compact?'气泵':'气泵 · 2 kW','#9ff3d8');
   if(m?.limit)tag(112.5,34.7,'电网 '+m.load+' / '+m.limit+' kW',m.tripped?'#ff9787':'#ffe198');
   if(water?.kind==='pump'&&!water.overheated)tag(103.6,43.2,water.active?'抽水中':'水泵 · 2 kW','#8ee2ff');
   if(!compact)tag(115.1,45.6,'蓄水池 · '+(at(113,43)?.sent||0),'#9ddfff');
   tag(123.5,42.9,good?'工坊 · 可呼吸':'工坊 · 缺氧',good?'#95ffcf':'#ffb0bc');
   c.restore();return
  }
  if(!ColonyUI.thermal&&gasPractice&&w.planet===0){
   const dest=Gas.read(w,38*w.w+123);
   const breathable=Gas.breathable(w,38*w.w+123);
   const filter=at(106,39),pump=at(103,39);
   tag(103.7,34.7,'混合气源','#c8fff0');
   tag(112.6,33.6,'着陆舱','#fff1be');
   if(!compact&&filter?.kind==='gasfilter'&&!filter.overheated)tag(106.1,37.9,'分离'+Ducts.names[Ducts.mode(filter)],Ducts.colors[Ducts.species.indexOf(Ducts.mode(filter))],8);
   if(!compact&&pump?.kind==='gaspump'&&!pump.overheated)tag(102.4,37.9,pump.closed?'气泵 · 已关闭':Ducts.status(pump),'#b7f7f2',8);
   tag(123.5,34.4,breathable?'工坊 · 可呼吸':'工坊 · 缺氧',breathable?'#95ffcf':'#ffb0bc');
   tag(123.5,37.2,'氧 '+dest.o2+'　CO₂ '+dest.co2,'#d6fff3');
   const by=at(106,44);
   tag(104.5,42.8,'余气室'+(by?.sent?' · '+by.sent:''),'#ffd398');
   const co=at(122,44);
   tag(123,42.8,'CO₂ 收集室'+(co?.sent?' · '+co.sent:''),'#ffb1bd');
   if(!compact)tag(126.6,40.8,'抽出 CO₂','#ffb1bd');
   c.restore();return
  }
  if(cryoPractice&&w.planet===0){
   for(const x of [105,119]){
    const i=40*w.w+x,key=x===105?'lox':'lhydrogen';
    const n=Liquid.amount(w,i,key),label=n?Liquid.types[key].name+' '+n+'/8':x===105?'氧气':'氢气';
    if(known(x,40))tag(x+.5,41.7,label,Liquid.types[key].color,cell)
   }
  }
  if(ColonyUI.thermal||ColonyUI.heating)for(const b of s.buildings){
   if(b.overheated||!known(b.x,b.y))continue;
   if(b.kind==='cooler')degrees(b.x,b.y,b.active?(Thermal.cryogen(b.target)?'深冷中':'制冷中'):'制冷机',1.6);
   if(b.kind==='turbine'){
    // Leave a second row for a radiator mounted beside the steam inlet.
    const rise=Math.max(1.6*cell,cell+(small?25:30));
    if(b.active)tag(b.x+.5,b.y-rise/cell,compact?'6 kW':'蒸汽发电 · 6 kW','#acfdf3',rise);
    else degrees(b.x,b.y,'蒸汽轮机',2)
   }
   if(b.kind==='collector'||b.kind==='radiator'){
    if(b.heatRate>0){
     const verb=b.kind==='collector'?'集热':'散热';
     tag(b.x+.5,b.y-1,verb+' '+Number(b.heatRate.toFixed(1))+' kW','#ffbc86',1.12*cell)
    }else degrees(b.x,b.y,names[b.kind],1.5)
   }
  }
  // Player-built boilers aren't marked by world generation. Make the
  // liquid temperature visible just below each coil, even for a new pool.
  if(ColonyUI.thermal&&!compact)for(const b of s.buildings){
   if((b.kind==='collector'||b.kind==='radiator')&&b.y+1<w.h&&known(b.x,b.y)){
    const i=(b.y+1)*w.w+b.x;
    if(!known(b.x,b.y+1)||!w.water[i]||at(b.x,b.y+1))continue;
    const key=Liquid.kind(w,i),name=Liquid.amount(w,i,key)<w.water[i]?'混合液':Liquid.types[key].name;
    degrees(b.x,b.y+1,name)
   }
  }
  atmosphere(w.landing.x,w.landing.y-5,'着陆舱 · ');
  for(const spring of w.springs){
   const {x,y}=spring;
   if(!known(x,y))continue;
   if(ColonyUI.thermal){degrees(x,y,'氧泉',2.2);continue}
   const state=w.springReached?'已连通':Gas.breathable(w,y*w.w+x)?'有氧':'缺氧';
   tag(x+.5,y-2.75,compact?'氧泉':'氧泉 · '+state,'#94ffe1')
  }
  function pool(x,y,inlet=false){
   const i=y*w.w+x;
   const ice=w.tiles[i]===11;
   if(!known(x,y)||!ice&&!w.water[i])return;
   const key=Liquid.kind(w,i),type=ice?{name:'冰层',color:'#bbf6ff'}:Liquid.types[key];
   const name=!ice&&Liquid.amount(w,i,key)<w.water[i]?'混合液':type.name;
   if(ColonyUI.thermal){
    degrees(x,y,name,inlet?1.7:0);
    if(!compact&&Liquid.hot(w,i))hotEdge(x,y);
    return
   }
   if(inlet)tag(x+.5,y-1.2,name,type.color,cell*.85);
   else tag(x+.5,y+.5,name,type.color)
  }
  if(!compact){
   const x=[104,105,103].find(x=>known(x,40)&&(w.water[40*w.w+x]||w.ice?.[40*w.w+x])&&!w.water[39*w.w+x]);
   if(x)pool(x,40,true)
  }
  for(const {x,y} of w.pools||[w.reservoir||{x:97,y:41}])pool(x,y);
  // Legacy saves have fixed landmarks. Contents are always measured live.
  for(const {x,y} of w.pockets||[{x:118,y:29},{x:97,y:36},{x:123,y:44}]){
   if(!known(x,y))continue;
   if(w.water[y*w.w+x]>=5||w.ice?.[y*w.w+x])pool(x,y);
   else atmosphere(x,y)
  }
  function deposit(x,top,bottom,id){
   for(let y=top;y<=bottom;y++)if(known(x,y)&&block(x,y)===id){
    const coal=id===3;
    tag(x+.5,y-.75,coal?'煤层':'铜矿',coal?'#d5e1ff':'#ffca83',cell*1.15);
    break
   }
  }
  if(!ColonyUI.thermal&&(!compact||innerWidth>=620)){
   const left=w.springs[0]?.x<w.landing.x;
   deposit(left?102:121,37,40,4);deposit(left?121:102,37,40,3)
  }
  c.restore()
 }
 return {start,select,crew,recruit,draw,chart,labels,hud,gasName,lineAlerts,base,decorate,get selected(){return chosenPlanet}}
})();
