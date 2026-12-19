const Orbit=(()=>{
 let chosenPlanet=0,dual=false,draft,picks;
 function start(pair){
  dual=pair;chosenPlanet=0;
  if(!storedSeed)storedSeed=randomSeed();
  draft=Residents.draft(storedSeed);picks=[null,null,null,null];
  openPanel('planets')
 }
 function chart(travel){
  let title=travel?'已勘探 '+Expedition.surveyed()+'/3　·　连通氧泉并完成当地目标，可获得一枚古印。全队和物资随行，留下的设施、矿道和工单会保留，返航免费。':'选择首次降落的星球。着陆舱会在地下供氧，地质扫描会标出附近的水、矿和有氧区。';
  return '<p>'+title+'</p><div class="planets">'+Expedition.worlds.map((q,i)=>{
   let why=travel?Expedition.lock(i):'',visited=travel&&s.outposts[i];
   let tag=travel?(why|| (visited?'返回据点':'航行 · 4 铜 2 煤')):'选择此星球';
   let site=travel&&(w.planet===i?w:visited?.w);
   let goal=site?.seal?'✓ 已获得古印':site?.fieldwork?'连通氧泉即可取得古印':Expedition.goals[i];
   return '<button style="--planet:'+q.color+'" class="planet" data-op="orbit-'+i+'" '+(why?'disabled':'')+'><canvas width="400" height="300" data-world="'+i+'"></canvas><b>'+q.name+'</b><strong>'+q.type+'</strong><span>'+q.bio+'<small>勘探目标　'+goal+'</small></span><em>'+tag+'</em></button>'
  }).join('')+'</div>'+(travel?inventory():'<p>选好星球后，'+(dual?'两人各自挑选两名居民。':'挑选两名居民，也可以随机招募。')+'</p>')
 }
 function select(i){
  if(page==='run'){
   let e=Expedition.lock(i);if(e)return tell(e);
   if(Coop.live){Coop.submit({type:'travel',id:i});closePanel();return}
   if(!Colony.planning)ColonyUI.command('v-mode');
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
  for(let [x,y,k] of [[103,40,0],[107,39,1],[108,39,2],[115,39,1],[118,39,0],[125,39,2],[128,39,1],[120,45,0]]){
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
 function labels(){
  if(!w.landing||!Colony.planning)return;
  const c=window.document.getElementById('feedback').getContext('2d'),sx=innerWidth/cw,sy=innerHeight/ch;
  const small=innerWidth<680||innerHeight<550,portrait=innerHeight>innerWidth*1.18;
  c.save();c.font='600 '+(small?10:12)+'px "PingFang SC",sans-serif';c.textAlign='center';
  function tag(x,y,message,color,link=0){
   let a=px(x)*sx,b=py(y)*sy,h=small?19:24,width=c.measureText(message).width+(small?12:20);
   if(a<width*.5||a>innerWidth-width*.5||b<50||b>innerHeight-67)return;
   if(portrait&&b<243&&a+width*.5>innerWidth-165)return;
   if(!portrait&&Math.abs(a-innerWidth*.5)<110&&b<(small?88:160))return;
   c.lineWidth=1.2;
   if(link){c.strokeStyle=color;c.beginPath();c.moveTo(a,b);c.lineTo(a,b+link);c.stroke()}
   c.beginPath();c.roundRect(a-width*.5,b-h/2,width,h,6);c.fillStyle='#0b1c2ae3';c.fill();c.strokeStyle=color+'80';c.stroke();
   c.fillStyle=color;c.fillText(message,a,b+4)
  }
  const cell=16*sx,compact=cell<17;
  // Pin annotations to live terrain. A cleared vein or a drained lake has no label.
  const oxygen=(x,y)=>!block(x,y)&&!wet(x,y)&&Geology.freshAir(w,x,y);
  function atmosphere(x,y,title){
   if(block(x,y)||wet(x,y)||at(x,y))return;
   const k=Gas.kind(w,y*w.w+x),q=Gas.types[k];
   const name=k==='carbon'?(compact?'CO₂':'二氧化碳 ↓'):k==='methane'?'甲烷 ↑':q.name;
   tag(x+.5,y+.45,(compact?'':title)+name,q.color)
  }
  if(powerPractice&&w.planet===0){
   const m=Power.inspect(w,s.buildings,116,39),gen=at(102,39),lamp=at(116,39);
   const water=at(107,43),air=at(120,39),good=Gas.breathable(w,44*w.w+123);
   if(gen?.kind==='gasgen')tag(102.6,36.6,compact?'甲烷机':'甲烷机 · '+(gen.off?'已关闭':gen.active?'6 kW':'待机'),'#ffdc93');
   if(lamp?.kind==='lamp')tag(116.5,36.7,compact?'生长灯':lamp.off?'生长灯 · 已关':'生长灯 · 1 kW',lamp.off?'#cacbcc':'#ffe29b',9);
   if(air?.kind==='gaspump')tag(123.2,36.8,air.active?'送氧中':compact?'气泵':'气泵 · 2 kW','#9ff3d8');
   if(m?.limit)tag(112.5,34.7,'电网 '+m.load+' / '+m.limit+' kW',m.tripped?'#ff9787':'#ffe198');
   if(water?.kind==='pump')tag(103.6,43.2,water.active?'抽水中':'水泵 · 2 kW','#8ee2ff');
   if(!compact)tag(115.1,45.6,'蓄水池 · '+(water?.sent||0),'#9ddfff');
   tag(123.5,42.9,good?'工坊 · 可呼吸':'工坊 · 缺氧',good?'#95ffcf':'#ffb0bc');
   c.restore();return
  }
  if(gasPractice&&w.planet===0){
   const dest=Gas.read(w,38*w.w+123);
   const breathable=Gas.breathable(w,38*w.w+123);
   const filter=at(106,39),pump=at(103,39);
   tag(103.7,34.7,'混合气源','#c8fff0');
   tag(112.6,33.6,'着陆舱','#fff1be');
   if(!compact&&filter?.kind==='gasfilter')tag(106.1,37.9,'分离'+Ducts.names[Ducts.mode(filter)],Ducts.colors[Ducts.species.indexOf(Ducts.mode(filter))],8);
   if(!compact&&pump?.kind==='gaspump')tag(102.4,37.9,pump.closed?'气泵 · 已关闭':Ducts.status(pump),'#b7f7f2',8);
   tag(123.5,34.4,breathable?'工坊 · 可呼吸':'工坊 · 缺氧',breathable?'#95ffcf':'#ffb0bc');
   tag(123.5,37.2,'氧 '+dest.o2+'　CO₂ '+dest.co2,'#d6fff3');
   const by=at(106,44);
   tag(104.5,42.8,'余气室'+(by?.sent?' · '+by.sent:''),'#ffd398');
   const co=at(122,44);
   tag(123,42.8,'CO₂ 收集室'+(co?.sent?' · '+co.sent:''),'#ffb1bd');
   if(!compact)tag(126.6,40.8,'抽出 CO₂','#ffb1bd');
   return
  }
  atmosphere(112,34,'着陆舱 · ');
  if(block(127,36)===0&&oxygen(127,39))tag(127.5,36.25,compact?'氧泉':w.springReached?'氧泉 · 已连通':'氧泉 · 有氧','#94ffe1');
  if(!block(118,29))atmosphere(118,29,'');
  if(!compact&&w.water[40*w.w+104]>0&&!w.water[39*w.w+104])tag(104.55,38.8,'浅水','#a5ddff',cell*.85);
  let waterY=0;
  for(let y=34;y<=41;y++)if(w.water[y*w.w+97]>=4){waterY=y;break}
  if(waterY)tag(97.5,(waterY+42)/2,compact?'水':'地下水','#a7e1ff');
  if(!compact&&(!waterY||waterY>=38))atmosphere(97,36,'');
  if(w.water[44*w.w+123]>=5)tag(123.5,44.6,'积水','#a5ddff');
  else atmosphere(123,44,'');
  function deposit(x,top,bottom,id){
   for(let y=top;y<=bottom;y++)if(block(x,y)===id){
    const coal=id===3;
    tag(x+.5,y-.75,coal?'煤层':'铜矿',coal?'#d5e1ff':'#ffca83',cell*1.15);
    break
   }
  }
  if(!compact||innerWidth>=620){
   deposit(121,37,40,4);deposit(102,37,40,3)
  }
  c.restore()
 }
 return {start,select,crew,recruit,draw,chart,labels,base,decorate,get selected(){return chosenPlanet}}
})();
