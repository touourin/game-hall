const icon=(name,size=24)=>'<canvas data-icon="'+(name==='flag'?'seal':name)+'" width="96" height="96" style="width:'+size+'px;height:'+size+'px"></canvas>',
 button=(id,label,cls='option')=>'<button class="'+cls+'" data-op="'+id+'">'+label+'</button>',
 grid=body=>'<div class="grid">'+body+'</div>',row=body=>'<div class="row">'+body+'</div>',
 choice=(iconKey,title,text,op,subtitle='',off=false,on=false)=>'<button class="choice'+(on?' on':'')+'" data-op="'+op+'"'+(off?' disabled':'')+'>'+icon(iconKey,32)+'<div><b>'+title+'</b><em>'+subtitle+'</em><span>'+text+'</span></div></button>';
function icons(root=document){
 for(let a of root.querySelectorAll('canvas[data-icon]')){
  a.width=a.height=96;const c=a.getContext('2d');c.scale(6,6);(Colony.facilities.includes(a.dataset.icon)?FacilityArt:InkIcons).icon(c,a.dataset.icon,8,8)
 }
}
let formHard=false,returnPanel='',storedSeed=0;
function clearInput(){ColonyUI.cancel();demolish=false;keys={};pointer.down=false;pointer.aim=false}
let musicLevel=62,lastLevel=62;
function audioControls(){
 return '<div class="audio-mix" role="group" aria-label="声音设置">'+
  '<button data-op="music" aria-pressed="'+(musicLevel>0)+'">♫ 音乐'+(musicLevel?'开':'关')+'</button>'+
  '<input type="range" aria-label="音乐音量" min="0" max="100" value="'+musicLevel+'">'+
  '<output>'+musicLevel+'%</output>'+
  '<button class="sound" data-op="sound" aria-pressed="'+!muted+'">音效'+(muted?'关':'开')+'</button></div>'
}
function setMusic(level){
 if(level>0)lastLevel=level;
 musicLevel=level;
 Sound.enable(!muted,level);
 const box=document.querySelector('.audio-mix');
 if(box){
  box.querySelector('input').value=level;
  box.querySelector('output').textContent=level+'%';
  const toggle=box.querySelector('[data-op=music]');
  toggle.textContent='♫ 音乐'+(level?'开':'关');
  toggle.setAttribute('aria-pressed',String(!!level))
 }
 try{localStorage.setItem('deepwild.music',level);localStorage.setItem('deepwild.lastLevel',lastLevel)}catch{}
}
function setAudio(on){
 muted=!on;Sound.enable(on,musicLevel);
 document.querySelectorAll('.sound').forEach(b=>b.setAttribute('aria-pressed',String(on)));
 document.querySelectorAll('.sound').forEach(b=>b.innerHTML='<svg viewBox="0 0 22 22" width="18" height="18" fill="currentColor"><path d="M1 8h4l6-5v16l-6-5H1z"/><path fill="none" stroke="currentColor" stroke-width="2" d="'+(on?'M14 7q4 4 0 8M17 4q7 7 0 14':'M14 8l6 6m0-6-6 6')+'"/></svg>'+(on?'音效开':'音效关'));
 try{
  localStorage.setItem('deepwild.sound',on?'on':'off');
  localStorage.setItem('deepwild.music',musicLevel)
 }catch{}
}
function powerTrial(){
 const example=cleanSave(powerScenario());
 ColonyUI.cleanup();powerPractice=true;
 s=example;w=s.w;panel='';begin();ColonyUI.watchPower(116,39);
 tell('电力演练 · 两台泵和一盏灯共需 5 kW，普通线已跳闸',5)
}
function gasTrial(){
 const example=cleanSave(gasScenario());
 ColonyUI.cleanup();gasPractice=true;
 s=example;w=s.w;panel='';begin();ColonyUI.watchGas(103,39);
 tell('气路演练 · 启动左侧气泵，给右侧工坊供氧',5)
}
function waterTrial(){
 // Always start at the last intact block. The normal autosave is untouched.
 const example=cleanSave(JSON.parse(JSON.stringify(waterExample)));
 ColonyUI.cleanup();waterPractice=true;
 s=example;w=s.w;panel='';begin();ColonyUI.watchPump(107,39);
 tell('水利演练 · 左侧即将进水，观察水位后点「启泵」',6)
}
function showTitle(){
 if(inPractice()){
  waterPractice=gasPractice=powerPractice=heatPractice=false;
  if(['?demo=heat','?demo=power','?demo=gas','?demo=water'].includes(location.search)&&location.protocol!=='file:')history.replaceState(null,'',location.pathname)
 }
 ColonyUI.cleanup();page='title';panel='';clearInput();$('overlay').hidden=true;$('hud').hidden=true;$('title').hidden=false;
 let z=readSave();
 $('welcome').innerHTML=button(z?'continue':'start',icon(z?'camp':'pick',29)+(z?'继续旅程':'单人探险'),'go')+
  (z?'<small>第 '+(1+floor(z.elapsed/DAY))+' 天　·　'+(z.hard?'绝境':'险境')+'　·　'+(z.w.landing?Expedition.worlds[z.w.planet].name:z.buildings.filter(a=>a.kind==='camp').length+' 处据点')+'</small>':'')+
  (window.DeepwildHall?button('hallclose','返回游戏大厅'):button('net-open',icon('camp',23)+'双人联机','option'))+
  row(button('world',z?'新世界':'世界设置')+button('guide','生存手册'));
 icons($('title'));resize()
}
function startUI(){
 PeopleUI.reset();ColonyUI.init();$('overlay').hidden=true;$('title').hidden=true;$('hud').hidden=false;resize();setAudio(!muted);
 $('bar').innerHTML=quick.map((k,i)=>button('tool-'+k,'<kbd>'+(i+1)+'</kbd><canvas data-icon="'+k+'"></canvas><span>'+({camp:'木屋',torch:'灯'}[k]||names[k])+'</span><b></b>','slot')).join('')+
 button('build','<kbd>B</kbd><canvas data-icon="craft"></canvas><span>建造</span>','slot extra first')+
 button('bag','<kbd>C</kbd><canvas data-icon="bag"></canvas><span>成长</span><b></b>','slot extra');
 icons($('hud'));choose('pick');updateHud()
}
function choose(k){
 if(demolish){demolish=false;keys.KeyX=false}
 if(k==='food'){eat();return}
 chosen=k;pointer.down=false;
 document.querySelectorAll('#bar .slot').forEach(b=>b.classList.toggle('sel',b.dataset.op==='tool-'+k))
}
function updateHud(){
 if(!s||page!=='run'||panel)return;
 let p=s.p;
 for(let [k,n,max] of [['life',p.hp,healthMax()],['food',p.food,100],['oxy',p.air,airMax()]]){
  $(k+'N').textContent=Math.ceil(n)+' / '+max;
  $(k+'Bar').style.width=(100*n/max)+'%'
 }
 let a=phase(),time=floor((6+a*24)%24*60),hours=String(floor(time/60)).padStart(2,'0'),mins=String(time%60).padStart(2,'0');
 $('sun').textContent=nightAt()>.52?'☽':'☀';$('clock').textContent='第 '+day()+' 天　'+hours+':'+mins;
 $('sunPos').style.left=(a*100)+'%';
 let d=dep(),fresh=Geology.freshAir(w,floor(p.x),floor(p.y-1.28))&&!wet(p.x,p.y-1.28);
 $('biome').textContent=(d<3?'山谷':d<19?'浅岩层':d<44?'菌林层':d<63?'晶岩层':'地热层')+' · '+(d?'↓ '+d+' 格':'地表');
 $('status').textContent=(fresh?'空气充足':'消耗储氧')+'　'+(a>.5425?'距黎明 '+Math.ceil(DAY*(1-a)):'距夜幕 '+Math.ceil(DAY*(.5425-a)))+' 秒';
 let [title,desc]=objective();$('goal').textContent=title;$('goalDesc').textContent=desc;
 let danger=saveProblem?'本机存档不可用，请在暂停菜单导出':p.air<28?'储氧告急！尽快回到通风处':p.hp<22?'重伤 · 吃口粮或回木屋休养':p.food<24?'快饿坏了 · 按 F 进食':!w.landing&&p.y>87&&!s.gear.coat?'地热灼伤 · 需要隔热衣':!fresh?'正在消耗储氧，建造供氧机或尽快返回':'';
 if(w.landing&&!saveProblem){
  const feet=floor(p.y-.05)*w.w+floor(p.x);
  const risk=Gas.hazard(w,floor(p.y-1.28)*w.w+floor(p.x));
  const warnings={chlorine:'氯气中毒 · 向高处撤离，接通净化器',steam:'蒸汽烫伤 · 远离热源，穿上隔热衣',pressure:'气压危险 · 撤离并抽气减压'};
  if(Liquid.lavaContact(w,floor(p.y-.05)*w.w+floor(p.x)))danger='岩浆灼伤 · 立即离开熔池';
  else if(warnings[risk])danger=warnings[risk];
  else if(!s.gear.coat&&Thermal.unsafe(w,feet)){
   const warm=Math.max(Thermal.at(w,feet),Thermal.at(w,feet-w.w))>Thermal.hot;
   danger=warm?'高温灼伤 · 撤离热区或穿隔热衣':'严寒冻伤 · 回到温暖的房间或穿隔热衣'
  }
  if(!danger&&risk==='polluted')danger='正在吸入污染氧 · 尽快净化空气';
  if(!danger&&p.sick)danger='呼吸道不适 · 饱食消耗增加，回净氧区休养';
 }
 if(w.landing&&!danger){
  const flood=Habitat.rooms().find(r=>r.flooded&&r.kind!=='empty');
  if(flood){
   const pumps=s.buildings.filter(b=>b.kind==='pump');
   const tip=pumps.some(b=>b.active)?'排水中，退水后恢复加成':pumps.length?'加成暂停，检查水泵':Colony.planning?'加成暂停，按 P 架设水泵':'加成暂停，按 G 规划排水';
   danger=flood.name+'进水 · '+tip
  }
  if(!danger&&s.colony.crew.some(a=>Thermal.unsafe(w,a.y*w.w+a.x)))danger='居民暴露在危险温度中 · 按 Y 查看撤离路线';
  if(!danger&&s.colony.crew.some(a=>a.sick))danger='居民生病 · 净化污染氧，睡眠可加快恢复';
  if(s.colony.crew.some(a=>Liquid.lavaContact(w,a.y*w.w+a.x)))danger='岩浆威胁居民 · 留出撤离通路，立即封堵';
  else if(s.colony.crew.some(a=>wet(a.x,a.y-1)))danger='居民被淹 · 尽快封堵并抽液'
 }
 if(danger&&alertTimer<=0){sound('alert');alertTimer=14}
 $('warn').hidden=!danger;$('warn').textContent=danger;
 $('notice').textContent=toast;$('notice').hidden=toastTime<=0;
 let next=nearest();
 let active=plans[chosen];
 $('context').textContent=keys.KeyX?'点击要拆除的建筑':active?names[chosen]+'　'+(chosen==='ladder'&&s.stock?'余 '+s.stock+' 节':Object.entries(active[0]).map(([k,n])=>names[k]+' '+s.inv[k]+'/'+n).join('　'))+'　·　点空地放置':
 chosen==='sword'?'按住挥剑 · 敌人蓄力时后撤':!w.landing&&!hasCamp()&&(s.inv.wood<6||s.inv.stone<4)&&s.elapsed<40?'靠近黄箭头 · 长按树干和石块采集':next?(matchMedia('(pointer: coarse)').matches?'采　':'E　')+(next.kind==='camp'?'管理据点':next.kind==='farm'?'查看田圃':next.fuel!=null?'添煤':next.kind==='bench'?'打开工坊':['tree','boulder','crystal'].includes(next.kind)?'按住采集 '+names[next.kind]:names[next.kind]):
 (w.landing?'按 G 规划据点 · 按 T 打开星图':s.elapsed<27?'长按树木和石块采集 · 按 6 建木屋':'');
 let counts={food:s.inv.food+s.colony.meals,wall:s.inv.stone,ladder:s.stock+s.inv.wood*4,torch:Math.min(s.inv.wood,s.inv.coal),camp:Math.min(floor(s.inv.wood/6),floor(s.inv.stone/4))};
 for(let b of $('bar').querySelectorAll('button')){
  let k=b.dataset.op.slice(5),n=b.querySelector('b');
  if(n)n.textContent=b.dataset.op==='bag'?(s.points?'+'+s.points:''):counts[k]??''
 }
 ColonyUI.hud();drawMap($('small'))
}
function inventory(){return '<div class="inventory">'+packKeys.map(k=>'<span>'+icon(k,19)+names[k]+' '+s.inv[k]+'</span>').join('')+'</div>'}
function costLabel(cost){return Object.entries(cost).map(([k,n])=>'<i style="font-style:normal" class="'+(s.inv[k]>=n?'':'bad')+'">'+names[k]+' '+s.inv[k]+'/'+n+'</i>').join('　')}
function planText(k,desc){
 if(w.landing)return desc;
 return ({pump:'排干周围 5 格内连通的积水。',mill:'居民轮流踩踏发电，耗体力。共用电网可暂存 20 电量。',battery:'增加 100 储电上限，供生长灯和缺煤的机械使用。',lamp:'每秒用电 0.5，照亮附近五格，令田圃生长加快 35%。',vent:'向通路补充氧气，自带 120 秒燃料。靠近按 E 加煤。',turret:'自动射击视线内的敌人。自带 120 秒燃料，按 E 加煤。'})[k]||desc
}
function listPlans(){
 if(Colony.planning)return ColonyUI.blueprints();
 return inventory()+'<h3>据点设施</h3><p>选择蓝图后点击身旁空格。按 1 换回镐，按住 X 点建筑拆除。</p>'+grid(Object.entries(plans).filter(([k])=>w.landing||!planetPlan(k)).map(([k,[cost,desc,tech]])=>{
  let locked=tech&&!s.foundry;
  return choice(k,names[k],planText(k,desc),'tool-'+k,locked?'需要先建工坊':k==='ladder'&&s.stock?'背包还有 '+s.stock+' 节':costLabel(cost),locked||!canAfford(k))
 }).join(''))+button('remove','切换拆除模式','option wide')
}
function bag(){
 return inventory()+'<h3>开拓者 · '+s.level+' 级　'+(s.level>=5?'天赋经验已满':s.xp+' / '+needXP()+' 经验')+'　可用天赋 '+s.points+'</h3>'+
 grid(Object.entries(traits).map(([k,[n,i,d]])=>choice(i,n,d,'trait-'+k,s.skills[k]?'已掌握':'消耗 1 点天赋',s.skills[k]||!s.points)).join(''))+
 '<h3>小狐 · 小雪</h3>'+choice('pet','默契 '+s.fox.bond+' / 3','喂养后，小雪会帮你咬击靠近的敌人。','feed',s.fox.bond===3?'亲密无间':'喂食 2 份口粮',s.inv.food<2||s.fox.bond===3)+
 '<h3>工坊装备</h3><p>'+(workshopReady()?'点击装备即可制作，制作后自动穿戴。':w.landing&&Colony.planning?'请先建造一座干燥、通风的工坊。':'要制作装备，请站在工坊四格以内。')+'</p>'+
 grid(Object.entries(gears).map(([k,[cost,n,i,d]])=>choice(i,n,d,'gear-'+k,s.gear[k]?'已装备':costLabel(cost),s.gear[k]||!workshopReady()||shortage(cost).length)).join(''))
}
function book(){
 return '<h3>星球远征</h3><p>着陆舱会供氧。开局能看到附近地层。气室随星球和种子变化，先看 M 地图图例，再规划挖掘。按 Q 再点一格持续监测气体，按 V 加深颜色。迷雾内只有模糊信号。先在地图上找到氧泉，再框选同侧铜壁底部两格高的通道。建造工坊后准备 4 铜矿和 2 煤炭，按 T 前往其他星球。队员与库存随行，原星球暂停模拟。</p><h3>三颗星球的古印</h3><p>每颗星球都要连通氧泉，再完成一项目标。苔海星在着陆舱六格内种田并收获。赤锈星建供氧机和踏轮发电机，运转供氧机并储电 8 点。霜环星建灶台，备好 1 煤炭和至少 3 份口粮。按 R 打开自动备货，居民会做饭、发电、收田。每颗星球首次完成可得一枚古印、两颗晶石和一块金矿。</p>'+ColonyUI.guide()+'<h3>单人冒险 · 地表建家</h3><p>长按树干和石块采集。攒够 6 木、4 石，按 6 在出生点附近的平地建木屋。别把井口选在屋子正下方。草皮往下四五格有橙色铜矿，矿道另一侧有煤。</p>'+
 '<h3>挖掘与通行</h3><p>A / D 移动，空格跳跃。选 1 号镐，长按目标挖掘或采集。E 与最近的物件互动，S + E 挖脚下，W + E 挖头顶。按 3 在井内连续铺梯，W 上爬、S 下爬。水里按住 W 或空格上浮。井太深时要边挖边铺梯，长距离坠落会受伤。</p>'+
 '<h3>建设与成长</h3><p>B 打开建造，选好蓝图再点击空格。按 1 退出建造。按住 X 点建筑可拆除，部分材料会返还。木屋需三格净高。建工坊解锁机械设施，站在旁边按 C 打造装备。C 还可选择天赋、喂养小狐。F 吃口粮，靠近篝火时回复更多。</p>'+
 '<h3>据点运输</h3><p>木屋边按 E 管理据点。建过工坊后能将木屋改造成驿站。两站之间须有至少两格净高的干燥通道，竖井也可通行。每 55 格行程消耗一份煤，不足 55 格按一份计。若矿道淹没，修墙或排水来恢复通行。</p>'+
 '<h3>温度图 · Y</h3><p>按 Y 查看热量分布，按 Q 监测一格的温度。岩浆会持续加热附近岩层和空气，热量也会随流体进入据点。低于 −15℃ 或高于 52℃ 的区域会伤害队长，居民会尝试撤离。隔热衣能保护队长，遇到岩浆或热蒸汽仍会受伤。</p>'+
 '<h3>隔热与制冷</h3><p>按 B 安排居民建隔热墙，减缓热量传入。制冷机需接通热管和散热器，运行耗电 3 kW。散热器会释放移走的热量和耗电产生的热，放在室内会使房间回温。按 Q 点选制冷机，设定 −10、8、22 或 30℃。冷风沿通道最远吹 4 格，可冷却池面，无法穿墙。达到目标后自动待机。</p>'+
 '<h3>冰与蒸汽</h3><p>淡水在 0℃ 及以下能冻结，升温后融化，开挖冰块也会放出原来的水。水达到 100℃ 可以沸腾，每份水产生 12 份蒸汽。蒸汽冷却会凝结，密闭高压环境可能阻碍继续蒸发。</p>'+
 '<h3>气压与流动</h3><p>每格常压为 100。挖通真空室会带走氧气。高压气体会涌向低压区，超过 125 会造成伤害。氢气和甲烷上浮，二氧化碳和氯气下沉。石墙、岩石和深水隔气，木门通气。</p>'+
 '<h3>呼吸与净化</h3><p>氧气和污染氧合计至少 28 才能呼吸。二氧化碳达到 38、可燃气体合计达到 45、氯气达到 6 或蒸汽达到 25 时也无法呼吸。吸入污染氧会生病，居民工作变慢，队长更快饥饿。回到洁净空气中可恢复。氯气能消毒污染氧，残留过多会中毒。净化器能处理污染氧、氯气和二氧化碳。田圃吸收二氧化碳并释放氧气。</p>'+
 '<h3>地下液池</h3><p>每格能装 8 份液体，石油浮在水面，盐水更重。涨到 6 份时会挤压周围气体，密室要预留排气口。按 Q 查看液体成分。按 P 铺管，再按 Q 分别设置水泵的抽取种类和排口的专用种类。专用排口堵塞时，该液体暂停输送。</p>'+
 '<h3>提纯与冷却</h3><p>污水接触氧气会产生污染氧，氯气能净化污水。盐水加热至 103℃ 后会蒸发，可收集蒸汽冷凝出淡水。岩浆遇到水、污水或盐水会放出蒸汽，在空格冷却成玄武岩。用铜芯镐开采，注意高压和灼伤。</p>'+
 '<h3>石油与供电</h3><p>石油遇上明火或岩浆，有氧时会燃爆并释放二氧化碳和蒸汽。可用水泵把石油送到多燃料机相邻的格子，补氧发电。把排气口留在低处，及时抽走废气。</p>'+
 '<h3>明火与蒸汽</h3><p>氢气、天然气或甲烷混入氧气后，靠近长明灯或篝火可能燃爆。密闭区优先使用电力驱动的生长灯。冷水能帮助蒸汽降温凝结，隔热衣可减轻烫伤。多燃料机可用蒸汽直接发电并排水，或消耗氧气燃烧可燃气体。按 L 分流，按 Q 设置过滤器，按 P 抽水。</p>'+
 '<h3>黑夜与战斗</h3><p>按住 J 或鼠标右键挥剑，也可以选剑后长按。敌人身上出现红光时后退躲开。险境模式倒下后在已绑定的木屋重生，丢失约半数物资，沿地图上的金色标记找回背包。绝境模式死亡后该局存档终结。</p>'+
 '<h3>远征 · 点亮天穹信标</h3><p>在同一颗星球的地表和深度 12 格以下各建至少一座木屋。集齐三枚古印。单人也可以在工坊做寻迹仪，沿标记找到石碑，击败守卫后按 E 取得古印。进入高温或严寒地带前记得穿隔热衣。最后在据点旁建造信标，之后可继续经营。</p>'+
 '<h3>地图与操控</h3><p>按 M 或点小地图查看已探明的区域，点击地图放置路标。滚轮缩放，Esc 暂停。触屏可长按地块，左下移动与下爬，右下采集、挥剑和跳跃。单人打开菜单会暂停，联机请使用画面上方的暂停按钮。</p>'
}
function atlas(){
 return '<p>点击任意位置设置路标。暗色区域尚未探索。'+(s.gear.compass?' 紫色标记指向未取走的古印。':'')+'</p><canvas id="big" width="896" height="456"></canvas>'+
 (w.landing&&ColonyUI.thermal?'<p>温度图 · Y　'+ColonyUI.thermalBands.map(([t,name])=>'<b style="color:'+Thermal.color(t)+'">■ '+name+'℃</b>').join('　')+'</p>':
 w.landing?'<p>'+Object.values(Gas.types).map(g=>'<b style="color:'+g.color+'">■ '+g.name+'</b>').join('　')+
  '<br>'+Object.values(Liquid.types).map(t=>'<b style="color:'+t.color+'">◆ '+t.name+'</b>').join('　')+
  '<br><b style="color:#ffae67">● 铜矿</b>　● 煤层　<b style="color:#89ffde">◆ 氧泉</b>　<b style="color:#ffdb91">▨ 高压</b></p>':'')+
 '<p><b style="color:#fffde3">■ 自己</b>　<b style="color:#ffb33d">⚑ 据点</b>　<b class="good">■ 供氧机</b>　<b style="color:#ffdf80">■ 背包</b>　<b class="bad">■ 敌人</b>　<b style="color:#fc8ab2">⚑ 路标</b></p>'+
 row((w.landing?button('v-thermal',ColonyUI.thermal?'关闭温度图':'查看温度图'):'')+button('air',w.landing?(mapMode?'恢复地层配色':'高亮气体分布'):(mapMode?'隐藏通风范围':'查看通风范围'))+button('unpin','清除路标'))+
 '<p>世界种子 '+s.seed+'　最深 '+s.deep+' 格　已击败 '+s.kills+' 只敌人</p>'
}
function campPanel(o){
 let path=routesFrom(o);
 let connected=s.buildings.map((b,i)=>{
  if(b===o||b.kind!=='camp')return '';
  let steps=path[b.y*w.w+b.x]-1,n=Math.ceil(steps/55);
  let lock=!b.station?'目的地尚未升级':steps<=0?'通道不通或积水太深':s.inv.coal<n?'煤炭不足':'';
  return choice('camp',nameCamp(b),lock||'搭乘矿车前往','ride-'+i,steps>0?steps+' 格 · 消耗 '+n+' 煤炭':'暂时无法通行',!!lock)
 }).join('');
 let status=(Geology.freshAir(w,o.x,o.y-1)?'通风良好':'空气不足')+'　·　'+(o.active?'地面干燥':'木屋被淹')+'　·　深度 '+dep(o.y+1)+' 格';
 return inventory()+'<h3>'+status+'</h3><p>饱食高于 42、储氧高于 65 时，在木屋旁休息可恢复生命。</p>'+
 (homeAt(o)?'<p class="good">这是你的归还点。</p>':button('bind','设为归还点','option wide'))+
 (o.station?'<h3>矿车线路</h3><p>两站之间需要两格净高的干燥通道，竖井也能通行。</p>'+(connected||'<p>再建一座驿站就能往返运输。</p>'):
 '<h3>升级据点</h3>'+choice('camp','改造为驿站','两处驿站之间可沿挖好的通道往返，每 55 格消耗 1 份煤。','station',s.foundry?costLabel(stationCost):'建造工坊后解锁',!s.foundry||!!shortage(stationCost).length))
}
function pauseMenu(){
 return '<p>第 '+day()+' 天 · '+(s.hard?'绝境':'险境')+'　存活 '+floor(s.elapsed/60)+' 分 '+floor(s.elapsed%60)+' 秒</p><p>世界种子 '+s.seed+'　最深 '+s.deep+' 格　倒下 '+s.deaths+' 次</p>'+
 button('back','继续游戏','go wide')+
 row(button('guide','生存手册')+button('air',mapMode?'关闭通风图':'打开通风图'))+
 row(button('out','缩小')+button('in','放大')+button('rescue','应急归还'))+
 (!inPractice()&&!saveProblem?button('heattrial','地热演练 · 不占存档','option wide'):'')+
 row(button('export','导出存档')+button('title',inPractice()?'退出演练':'保存并回到标题'))+
 (inPractice()?'<p>演练不会覆盖本机进度。可导出现场，稍后从新世界菜单导入。</p>':
 '<p style="margin-top:14px">'+(saveProblem?'浏览器无法保存，请先导出存档。':'每 9 秒自动保存在当前浏览器，换浏览器前请导出存档。')+'</p>')
}
function openPanel(k){
 if(k==='pause'&&Coop.live)k='net';
 if(k==='guide')returnPanel=panel==='pause'?'pause':'';
 if(k==='pause'&&page==='run')save();
 let scroll=panel===k?$('content').scrollTop:0;
 panel=k;clearInput();$('hint').hidden=true;
 let title='',body='',pic='book';
 switch(k){
  case 'camp':title=nameCamp(inspecting);pic='camp';body=campPanel(inspecting);break;
  case 'world':
   title='新世界';pic='map';
   body='<p>相同的种子会生成相同的地形。改变种子，山脉、洞室和遗迹的位置也会改变。</p>'+
    row('<input id="seed" aria-label="地图种子" inputmode="numeric" maxlength="9" value="'+storedSeed+'">'+button('random','随机'))+
    '<h3>选择生存难度</h3>'+choice('camp','险境','倒下后损失约半数物资，可返回原处找回。','normal','',false,!formHard)+
    choice('sword','绝境','消耗更快，敌人更强。死亡后该世界终结。','hard','',false,formHard)+
    (readSave()?'<p class="bad">建立世界将替换本机进度，建议先导出原存档。</p>'+button('export','导出原存档','option wide'):'')+
    button('create','选择星球','go wide')+button('heattrial','地热演练 · 不占存档','option wide')+button('powertrial','电力演练 · 不占存档','option wide')+button('gastrial','气路演练 · 不占存档','option wide')+button('watertrial','水利演练 · 不占存档','option wide')+button('outpost','接手苔海星据点 · 可直接起飞','option wide')+button('example','体验旧版山谷聚落','option wide')+button('import','从文件导入存档','option wide')+'<input type="file" accept=".json" hidden id="file">';
   break;
  case 'planets':title='选择降落星球';pic='map';body=Orbit.chart(false);break;
  case 'chart':title='航行星图';pic='map';body=Orbit.chart(true);break;
  case 'founder':title=Expedition.worlds[Orbit.selected].name+' · 选择居民';pic='camp';body=Orbit.crew();break;
  case 'net':title='双人共建';pic='camp';body=Coop.panelBody();break;
  case 'confirm':title='替换本机世界？';body='<p>当前世界的本机进度会被替换。你可以先返回导出原存档。</p>'+row(button('world','返回')+button('replace','确认替换','go'));break;
  case 'map':title='探索地图';pic='map';body=atlas();break;
  case 'crew':title='居民与聚落';pic='bed';body=ColonyUI.roster();break;
  case 'orders':title='工单与房间';pic='desk';body=ColonyUI.orders();break;
  case 'bag':title='背包与成长';pic='bag';body=bag();break;
  case 'build':title=Colony.planning?'设施蓝图':'据点建造';pic='craft';body=listPlans();break;
  case 'pause':title='旅途暂停';pic='camp';body=pauseMenu();break;
  case 'rescue':title='应急归还';body='<p>返回绑定的木屋，损失 20 点生命、22 点饱食。约三分之一物资会落在原地的背包里，古印保留。</p>'+row(button('pause','取消')+button('recall','立即返回','go'));break;
  case 'death':title=s.hard?'旅程终结':'倒在荒野';pic='heart';body='<p>第 '+day()+' 天，因'+killCause+'倒下。最深 '+s.deep+' 格，已击败 '+s.kills+' 只敌人。</p>'+
   (s.hard?'<p>绝境世界已终结。</p>'+button('end','回到标题','go wide'):'<p>约半数物资会留在原地，古印、装备与成长保留。沿金色方块找回背包。</p>'+button('respawn','返回据点','go wide'));break;
  case 'victory':title='天穹信标已点亮';pic='beacon';body='<p>三枚古印重新相连。地底的微光穿过云层，照亮了归途。</p><p>第 '+day()+' 天 · '+s.buildings.filter(o=>o.kind==='camp').length+' 处据点 · 击败 '+s.kills+' 只敌人</p>'+button('back','继续经营家园','go wide');break;
  default:title='生存手册';body=book()
 }
 if(['pause','net','planets','founder'].includes(k))body+=audioControls();
 $('heading').innerHTML=icon(pic,28)+title;$('content').innerHTML=body;$('window').classList.toggle('compact',!['build','bag','map','guide','crew','orders','net','planets','chart','founder'].includes(k));
 $('overlay').hidden=false;$('close').hidden=k==='death';$('content').scrollTop=scroll;icons($('window'));
 if(['crew','founder','net'].includes(k))ColonyUI.portraits($('window'));
 if(k==='crew')PeopleUI.prepare();
 if(k==='chart'||k==='planets')Orbit.draw();
 if(k==='net'&&$('networkStatus'))$('networkStatus').textContent=Coop.error;
 if(k==='map')drawMap($('big'),true);
 if(k==='world')$('file').onchange=importSave
}
function closePanel(){
 panel='';clearInput();$('overlay').hidden=true;
 if(page==='run')updateHud()
}
function back(){
 if(Coop.live&&page==='title'){Coop.leave();return}
 if(panel==='founder')return openPanel('planets');
 if(Coop.live&&panel==='victory')return Coop.submit({type:'continue'});
 if(panel==='death')return;
 if(panel==='guide'&&returnPanel)return openPanel(returnPanel);
 if(panel==='rescue')return openPanel('pause');
 closePanel()
}
let loaded=null,demolish=false;
function exportSave(){
 let state=page==='run'?s:readSave();
 if(!state)return;
 let blob=new Blob([JSON.stringify(state)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download='深境纪元-'+state.seed+'-'+(1+floor(state.elapsed/DAY))+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)
}
// Validate each visited planet before importing, including its dormant atmosphere.
function validatePlanet(data,buildings){
 const cell=p=>p&&Number.isInteger(p.x)&&Number.isInteger(p.y)&&p.x>=0&&p.y>=0&&p.x<data.w&&p.y<data.h;
 const markers=points=>Array.isArray(points)&&points.length<=data.w*data.h&&points.every(cell);
 if(!data||data.w!==224||data.h!==114||!Expedition.valid(data.planet)||!cell(data.landing)||
    !markers(data.springs)||!data.springs.length||!Array.isArray(buildings))throw Error();
 if(data.pockets!==undefined&&!markers(data.pockets))throw Error();
 if(data.pools!==undefined&&!markers(data.pools))throw Error();
 if(data.reservoir!==undefined&&!cell(data.reservoir))throw Error();
 if(data.springSide!==undefined&&![1,-1].includes(data.springSide))throw Error();
 if(data.springReached!==undefined&&typeof data.springReached!=='boolean')throw Error();
 const length=data.w*data.h;
 if(data.gas!==undefined&&(!Array.isArray(data.gas)||data.gas.length!==length||!data.gas.every(Gas.valid)))throw Error();
 if(data.blasts!==undefined&&(!Array.isArray(data.blasts)||data.blasts.length>length||
   !data.blasts.every(e=>e&&Number.isInteger(e.i)&&e.i>=0&&e.i<length&&Number.isInteger(e.life)&&e.life>=1&&e.life<=5&&
    Number.isInteger(e.power)&&e.power>0&&e.power<=60)))throw Error();
 for(const b of buildings)if(b.kind==='gasgen'||b.kind==='turbine'){
  if(b.reserve!==undefined&&(b.kind==='turbine'||!Number.isInteger(b.reserve)||b.reserve<0||b.reserve>(b.fuelKind==='oil'?3:1)))throw Error();
  if(b.condensate!==undefined&&![0,4,8].includes(b.condensate))throw Error();
  if(b.fuelKind!==undefined&&(b.kind==='turbine'?b.fuelKind!=='steam':!['methane','natural','hydrogen','steam','oil'].includes(b.fuelKind)))throw Error()
 }
 if(!Power.valid(data,buildings)||!Ducts.valid(data,buildings)||!Plumbing.valid(data,buildings)||
    !Liquid.valid(data)||!Thermal.valid(data,buildings)||!Heat.valid(data,buildings))throw Error();
 if(!Array.isArray(data.water)||data.water.length!==length||data.water.some((v,i)=>!Number.isInteger(v)||v<0||v>8||v&&data.tiles[i]))throw Error()
}
function cleanSave(z){
 if(!z||z.version!==1||z.dead||z.w?.w!==224||z.w.h!==114||!Array.isArray(z.seen)||z.seen.length!==25536)throw Error();
 function inspect(obj,depth=0){
  if(depth>8)throw Error();
  for(let [k,v] of Object.entries(obj)){
   if(['__proto__','constructor','prototype','toString','valueOf'].includes(k))throw Error();
   if(v&&typeof v==='object')inspect(v,depth+1);
   if(typeof v==='string'&&!/^[a-z]+$/.test(v))throw Error();
   if(typeof v==='number'&&(!Number.isFinite(v)||Math.abs(v)>1e10))throw Error()
  }
 }
 inspect(z);if(!Colony.validate(z.colony))throw Error();
 if(z.w.landing){
  if(!Array.isArray(z.outposts)||z.outposts.length!==3)throw Error();
  validatePlanet(z.w,z.buildings);
  for(const a of [z.p,...(z.colony?.crew||[])]){
   if(a.exposure!==undefined&&(!Number.isFinite(a.exposure)||a.exposure<0||a.exposure>15))throw Error();
   if(a.sick!==undefined&&typeof a.sick!=='boolean')throw Error()
  }
  for(let [i,site] of z.outposts.entries())if(site){
   validatePlanet(site.w,site.buildings);
   if(site.w.planet!==i||!Array.isArray(site.orders)||!Array.isArray(site.mobs)||![site.w.tiles,site.w.water,site.seen].every(v=>Array.isArray(v)&&v.length===25536))throw Error()
  }
 }
 if(![z.elapsed,z.seed,z.level,z.xp,z.p.x,z.p.y,z.p.hp,z.fox.bond,...packKeys.map(k=>z.inv[k])].every(Number.isFinite))throw Error();
 if(![z.buildings,z.w.props,z.mobs].every(a=>Array.isArray(a)&&a.length<=10000&&a.every(b=>Object.hasOwn(names,b.kind)&&Number.isFinite(b.x)&&Number.isFinite(b.y))))throw Error();
 if(![z.w.tiles,z.w.water].every(a=>Array.isArray(a)&&a.length===25536)||z.w.surface.length!==224)throw Error();
 if(!z.w.landing&&(!z.w.tiles.every(v=>Number.isInteger(v)&&v>=0&&v<=10)||!z.w.water.every(v=>Number.isInteger(v)&&v>=0&&v<=8)))throw Error();
 if(!z.skills||!z.gear||!Number.isFinite(z.well)||!Number.isFinite(z.p.food)||!Number.isFinite(z.p.air))throw Error();
 return z
}
async function importSave(e){
 let file=e.target.files[0];if(!file)return;
 try{
  if(file.size>4e6)throw Error();
  loaded=cleanSave(JSON.parse(await file.text()));
  if(readSave())openPanel('confirm');else establish()
 }catch{loaded=null;alert('文件无效，请选择从《深境纪元》导出的 JSON 存档。')}
}
function establish(){
 ColonyUI.cleanup();
 if(loaded){s=loaded;w=s.w;loaded=null;begin()}
 else Orbit.start(false)
}
function randomSeed(){return 10000+floor(Math.random()*899990000)}
function seedInput(){return clamp(floor(Number($('seed')?.value))||storedSeed,1,999999999)}
function zoomBy(f,anchor=null){
 const chart=Colony.planning&&w?.landing;
 const x=anchor?anchor.clientX/innerWidth:.5,y=anchor?anchor.clientY/innerHeight:.5;
 const keepX=cam.x+cw*x,keepY=cam.y+ch*y;
 zoom=clamp(zoom*f,chart?.62:.75,chart?2.65:1.64);resize();
 if(Colony.planning){cam.x=keepX-cw*x;cam.y=keepY-ch*y}
}
function act(op){
 if(op==='music')return setMusic(musicLevel?0:lastLevel);
 if(op!=='sound')sound('ui');
 if(op.startsWith('net-'))return Coop.act(op);
 if(op.startsWith('pick-'))return Orbit.recruit({type:'pick',look:+op.slice(5)});
 if(op.startsWith('draft-'))return Orbit.recruit({type:op.slice(6)});
 if(op.startsWith('orbit-'))return Orbit.select(+op.slice(6));
 if(op.startsWith('p-'))return PeopleUI.act(op);
 if(op==='chart'&&w?.landing)return openPanel('chart');
 if(Coop.live){
  if(op==='respawn')return Coop.submit({type:'recover'});
  if(op==='end'||op==='title')return Coop.leave();
  if(op==='feed')return Coop.submit({type:'feed'});
  if(op.startsWith('gear-')||op.startsWith('trait-')){let [type,key]=op.split('-');return Coop.submit({type,key})}
 }
 if(op.startsWith('v-'))return ColonyUI.command(op);
 if(op.startsWith('ride-'))return trip(inspecting,s.buildings[Number(op.slice(5))]);
 if(op.startsWith('tool-')){closePanel();choose(op.slice(5));return}
 if(op.startsWith('gear-'))return craft(op.slice(5));
 if(op.startsWith('trait-'))return upgrade(op.slice(6));
 switch(op){
  case 'hallclose':window.DeepwildHall?.close();break;
  case 'continue':resumeGame();break;
  case 'heattrial':if(!Coop.live)heatTrial();break;
  case 'powertrial':powerTrial();break;
  case 'gastrial':gasTrial();break;
  case 'watertrial':waterTrial();break;
  case 'outpost':case 'example':
   loaded=cleanSave(JSON.parse(JSON.stringify(op==='outpost'?planetExample:villageExample)));
   if(readSave())openPanel('confirm');else establish();
   break;
  case 'start':storedSeed=randomSeed();formHard=false;loaded=null;Orbit.start(false);break;
  case 'world':storedSeed=randomSeed();loaded=null;openPanel('world');break;
  case 'normal':case 'hard':storedSeed=seedInput();formHard=op==='hard';openPanel('world');break;
  case 'random':$('seed').value=randomSeed();break;
  case 'create':storedSeed=seedInput();if(readSave())openPanel('confirm');else establish();break;
  case 'replace':establish();break;
  case 'feed':feed();break;
  case 'bind':s.home={x:inspecting.x,y:inspecting.y};openPanel('camp');save();break;
  case 'station':
   if(!inspecting.station&&s.foundry&&!shortage(stationCost).length){
    spend(stationCost);inspecting.station=true;learn(22);sound('build');openPanel('camp');save()
   }
   break;
  case 'recall':recover(false);break;
  case 'respawn':recover(true);break;
  case 'remove':closePanel();choose('pick');keys.KeyX=true;demolish=true;break;
  case 'import':$('file').click();break;
  case 'export':exportSave();break;
  case 'unpin':s.pin=null;openPanel('map');break;
  case 'sound':setAudio(muted);break;
  case 'air':if(ColonyUI.thermal)ColonyUI.command('v-thermal');mapMode=!mapMode;redrawMap=true;if(panel==='map')openPanel('map');else{closePanel();tell(mapMode?(w.landing?'气体分布 · 按 Q 检查气压与成分':'青绿色显示通风区域'):w.landing?'恢复地层配色':'通风显示已关闭')}break;
  case 'overview':zoomBy(.93/zoom);ColonyUI.focus();break;
  case 'out':zoomBy(.86);break;
  case 'in':zoomBy(1.16);break;
  case 'title':if(save())showTitle();else openPanel('pause');break;
  case 'end':showTitle();break;
  case 'back':back();break;
  case 'crew':case 'orders':case 'guide':case 'pause':case 'map':case 'bag':case 'build':case 'rescue':openPanel(op);break
 }
}
function pointerPos(e){pointer.x=e.clientX;pointer.y=e.clientY;pointer.aim=e.pointerType!=='touch'||e.buttons>0}
view.onpointerdown=e=>{
 if(page!=='run'||panel||pointer.down)return;
 e.preventDefault();pointerPos(e);view.setPointerCapture(e.pointerId);
 pointer.button=e.button;pointer.down=true;pointer.id=e.pointerId;
 if(Colony.planning)return ColonyUI.down(e);
 let {x,y}=aimTile();
 hit(x,y,false,e.button===2);
 if(demolish){keys.KeyX=false;demolish=false;pointer.down=false}
};
view.onpointermove=e=>{if(!pointer.down||e.pointerId===pointer.id){pointerPos(e);if(Colony.planning)ColonyUI.drag(e)}};
view.onpointerleave=()=>{pointer.aim=false};
view.onpointerup=view.onpointercancel=e=>{if(e.pointerId===pointer.id){if(pointer.down&&Colony.planning)ColonyUI.up(e);pointer.down=false;if(e.pointerType==='touch')pointer.aim=false}};
view.oncontextmenu=e=>e.preventDefault();
view.onwheel=e=>{if(!panel&&page==='run'&&e.deltaY){zoomBy(e.deltaY<0?1.09:1/1.09,e);e.preventDefault()}};
for(let b of document.querySelectorAll('[data-hold]')){
 b.onpointerdown=e=>{e.preventDefault();keys[b.dataset.hold]=true;b.setPointerCapture(e.pointerId)};
 b.onpointercancel=b.onpointerup=b.onlostpointercapture=()=>{keys[b.dataset.hold]=false};
 b.oncontextmenu=e=>e.preventDefault()
}
document.addEventListener('input',e=>{
 if(e.target.matches('.audio-mix input'))setMusic(e.target.valueAsNumber)
});
document.addEventListener('click',e=>{
 let b=e.target.closest('[data-op]');
 if(b&&!b.disabled){act(b.dataset.op);return}
 if(e.target.id==='overlay')back();
 if(e.target.id==='big'){
  let a=e.target.getBoundingClientRect();
  s.pin={x:clamp(floor((e.clientX-a.left)/a.width*w.w),0,w.w-1),y:clamp(floor((e.clientY-a.top)/a.height*w.h),0,w.h-1)};
  drawMap($('big'),true);sound('ui')
 }
});
window.addEventListener('keydown',e=>{
 let k=e.code;
 if(e.metaKey||e.ctrlKey||e.altKey)return;
 if(k==='Escape'){
  if(!e.repeat){if(panel)back();else if(page==='run')openPanel('pause')}
  return
 }
 if(page!=='run')return;
 let dest=({KeyM:'map',KeyR:'crew',KeyO:'orders',KeyC:'bag',KeyB:'build',KeyH:'guide'})[k];
 if(panel){
  if(dest===panel&&!e.repeat)back();
  return
 }
 if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(k))e.preventDefault();
 keys[k]=true;
 if(e.repeat)return;
 if(dest)return openPanel(dest);
 if(k==='KeyT'&&w.landing)return openPanel('chart');
 if(k==='KeyF')return Coop.live?Coop.submit({type:'eat'}):eat();
 if(k==='KeyV')return act('air');
 if(k==='Minus'||k==='Equal')return zoomBy(k==='Minus'?.88:1.12);
 if(k==='KeyY'&&w.landing)return ColonyUI.command('v-thermal');
 if(k==='KeyG')return ColonyUI.command('v-mode');
 if(Colony.planning)return ColonyUI.key(k);
 if(/^Digit[1-7]$/.test(k))choose(quick[+k[5]-1])
});
window.addEventListener('keyup',e=>{keys[e.code]=false});
function blurPause(){
 clearInput();
 if(!Coop.live&&page==='run'&&!s.dead){save();if(!panel)openPanel('pause')}
}
window.addEventListener('blur',blurPause);
document.addEventListener('visibilitychange',()=>{if(document.hidden)blurPause()});
window.addEventListener('pagehide',()=>{if(page==='run')save()});
window.addEventListener('resize',()=>zoomBy(1));
function scoreScene(){
 if(page!=='run')return Sound.scene(0,0,false,Orbit.selected,false);
 const p=s.p;
 const x=Colony.planning?(cam.x+cw/2)/16:p.x;
 const y=Colony.planning?(cam.y+ch/2)/16:p.y;
 const depth=Math.max(0,y-w.surface[clamp(floor(x),0,w.w-1)]);
 const danger=p.air<28||p.hp<22||p.food<24||!s.gear.coat&&(w.landing?Thermal.unsafe(w,floor(p.y-.05)*w.w+floor(p.x)):p.y>87)||
  s.colony.crew.some(a=>a.air<35||wet(a.x,a.y-1));
 const quiet=panel==='pause'||panel==='net'||panel==='death'||panel==='victory';
 Sound.scene(depth,nightAt(),danger,w.planet,quiet)
}
let lastFrame=performance.now(),remainder=0,nextAudio=0;
function loop(now){
 let dt=Math.min(.1,Math.max(0,(now-lastFrame)/1000));lastFrame=now;
 if(!panel||Coop.live)realT+=dt*(page==='run'?ColonyUI.speed:1);
 if(page==='title')cover(realT);
 else{
  if(!Coop.live)remainder+=dt*ColonyUI.speed;else remainder=0;
  while(remainder>=1/60){tick(1/60);remainder-=1/60}
  if(Coop.live)toastTime-=dt;
  render(realT,dt);
  uiClock-=dt;if(uiClock<=0){updateHud();uiClock=.12}
 }
 if(now>=nextAudio){scoreScene();nextAudio=now+90}
 requestAnimationFrame(loop)
}
try{
 muted=localStorage.getItem('deepwild.sound')==='off';
 const saved=localStorage.getItem('deepwild.music');
 const level=Number(saved),previous=Number(localStorage.getItem('deepwild.lastLevel'));
 if(previous>0&&previous<=100)lastLevel=previous;
 if(saved!==null&&level>=0&&level<=100)musicLevel=level;
 else if(muted)musicLevel=0
}catch{}
showTitle();if(window.DeepwildHall)window.DeepwildHall.start();else if(location.search==='?demo=heat')heatTrial();else if(location.search==='?demo=power')powerTrial();else if(location.search==='?demo=gas')gasTrial();else if(location.search==='?demo=water')waterTrial();setAudio(!muted);requestAnimationFrame(loop);
