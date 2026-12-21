// Catalogue costs describe one recipe, even when a save has spare segments.
// No inventory or world is needed to read the blueprints.
const FacilityGuide=(()=>{
 const groups=BlueprintGroups.planet;
 function index(selected){
  const tabs=groups.map(({label,keys})=>{
   const active=keys.includes(selected);
   return `<button data-op="book-link-facility:${active?selected:keys[0]}" aria-pressed="${active}">${label}</button>`
  }).join('');
  const rows=groups.map(({title,label,keys,hotkey})=>{
   const cards=keys.map(k=>`<button data-op="book-entry-facility:${k}" aria-pressed="${selected===k}">
     ${icon(k,38)}<span>${names[k]}</span></button>`).join('');
   return `<div class="fb-row" role="group" aria-label="${title}" style="--items:${keys.length}">
    <div class="fb-label">${label}<kbd>${hotkey||'B'}</kbd></div>${cards}</div>`
  }).join('');
  return `<section class="fb-index"><nav aria-label="设施分类">${tabs}</nav>${rows}</section>`
 }
 function power(key){
  if(Power.cable(key))return '电力传输';
  const kw=Power.demand({kind:key});
  if(kw){
   const peak=key==='cooler'?Power.demand({kind:key,target:-200}):kw;
   return '用电 '+kw+(peak===kw?'':' / '+peak)+' kW'
  }
  if(key==='battery')return '储电 '+Power.capacity([{kind:key}])+' kJ';
  if(Power.device({kind:key}))return '发电设备';
  return '无需接电'
 }
 function costs(items){
  return Object.entries(items).map(([k,n])=>`<span>${icon(k,22)}${names[k]} <b>×${n}</b></span>`).join('')
 }
 function recipe(key){
  const count=bundles[key]?.size;
  return `<div class="fb-cost">
   <div><b>建造材料</b>${count?'<em>每份制 '+count+' 节</em>':''}${costs(plans[key][0])}</div>
   ${key==='camp'?'<div><b>驿站升级</b>'+costs(stationCost)+'</div>':''}
  </div>`
 }
 function varieties(key){
  if(key!=='farm'&&key!=='ranch')return '';
  const crops=key==='farm',list=crops?Husbandry.crops:Husbandry.animals;
  const links=Object.entries(list).map(([id,item])=>
   `<button data-op="book-link-agri:${id}">${item.name} <span aria-hidden="true">›</span></button>`).join('');
  return `<nav class="fg-links fb-varieties" aria-label="${crops?'田圃作物':'牧场动物'}">${links}</nav>`
 }
 function diagram(keys,key){
  const layer=keys.map(conduitLayer).find(Boolean);
  const label={duct:'气路',pipe:'水路',heatpipe:'热管',wire:'电路'}[layer];
  const links=keys.map(k=>{
   const content=icon(k,26)+names[k];
   return k===key?`<strong>${content}</strong>`:`<button data-op="book-link-facility:${k}">${content}</button>`
  }).join('<span aria-hidden="true">→</span>');
  return `<div class="fb-route" role="group" aria-label="${label}连接示例"><b>${label}</b>${links}</div>`
 }
 function connections(key,route){
  if(!route.length)return '';
  const electric=Power.demand({kind:key})&&!route.some(Power.cable);
  // The deep-cooling settings exceed the limit of ordinary wire.
  const supply=electric?diagram(['mill',key==='cooler'?'heavywire':'wire',key],key):'';
  const cooling=key==='radiantpipe'?diagram(['cooler','heatpipe','radiator'],key):'';
  const irrigation=key==='farm'?diagram(['pump','pipe','outlet'],key):'';
  return `<div class="fb-routes">${supply}${diagram(route,key)}${cooling}${irrigation}</div>`
 }
 function lineComparison(key,group){
  const layer=Thermal.lineLayer(key);
  const links=group.keys.filter(k=>Thermal.lineLayer(k)===layer).map(k=>{
   const percent=Number((Thermal.lineRate(k)*100).toFixed(2));
   return `<button data-op="book-link-facility:${k}" aria-pressed="${k===key}">${names[k]}<b>${percent}%</b></button>`
  }).join('');
  const capacity=layer==='pipe'?'1 份液体':'12 份气体';
  return `<nav class="fb-lines" aria-label="管材换热率对比"><span>管材<span>换热率</span></span>${links}</nav>
   <div class="fb-passive"><b>每节可存 ${capacity}</b>。开泵后逐节输送。停泵、断电或堵塞时仍与所在格换热，换热率越高，温差缩小越快。管道自身不发热。</div>`
 }
 function phaseGuide(layer){
  if(!layer)return '';
  const gas=layer==='duct',rules=LineStore.rules;
  const degrees=t=>String(t).replace('-','−')+'℃';
  const keys=gas?['steam','oxygen','hydrogen']:['water','lava','metal'];
  const rows=keys.map(key=>{
   const rule=rules[key],name=gas?Ducts.names[key]:Plumbing.names[key];
   const stop=degrees(gas?rule.condense:rule.freeze),resume=degrees(gas?rule.boil:rule.melt);
   const phase=gas?(key==='steam'?'冷凝':'液化'):(key==='water'?'结冰':'凝固');
   return `<tr><th scope="row">${name}</th><td>${key==='steam'?'&lt;':'≤'} ${stop} ${phase}</td><td>≥ ${resume}</td></tr>`
  }).join('');
  const warning=gas?
   `混合气中一种成分冷凝就能堵住整节。蒸汽凝成的水降到 ${degrees(rules.water.freeze)} 还会结冰。融冰后须继续加热到 ${degrees(rules.steam.boil)}，水重新汽化才能通气。`:
   `<b>汽化爆管</b>　淡水 ${degrees(rules.water.boil)}、污水 ${degrees(rules.sewage.boil)}、盐水 ${degrees(rules.brine.boil)}、液氧 ${degrees(rules.lox.boil)}、液氢 ${degrees(rules.lhydrogen.boil)}。达到该温度时，1 份液体变成 12 份气体，撑破管段。停泵降温，排气后按 P 补铺。`;
  return `<section class="fb-phases" aria-label="管内相变与处理">
   <table><thead><tr><th>管内物质</th><th>低温堵塞</th><th>升温疏通</th></tr></thead><tbody>${rows}</tbody></table>
   <div>${warning}</div>
  </section>`
 }
 const heatLabels={
  battery:'充放电发热',mill:'发电时发热',desk:'研究时发热',kitchen:'烹饪时发热',
  gasfilter:'过滤时发热',turret:'值守时发热',bench:'每次制作'
 };
 function temperature(key,group){
  if(Thermal.lineLayer(key))return lineComparison(key,group);
  const spec=Thermal.machine(key);
  if(!spec){
   const rate=Thermal.materialRate('rock',key==='wall'?'9':key);
   const label=rate?'导热系数 '+rate.toFixed(3)+' · ':'';
   return `<div class="fb-passive">${label}自身不发热，无过热停机。</div>`
  }
  const label=heatLabels[key]||(spec.watts?'运行发热':'本格发热');
  const amount=spec.joules?spec.joules+' J':spec.watts+' W';
  const note={
   cooler:'制冷机移走的热量和耗电产生的热量都由热管送往散热器。',
   collector:'只转移热源已有的热量。测温和停机判定看集热器底格。',
   radiator:'散热器将热管送来的热量排入周围的液体或气体。'
  }[key];
  const limits=spec.stop==null?'<span>明火无过热保护</span>':
   `<span>过热停机<b>≥ ${spec.stop}℃</b></span><span>自动恢复<b>≤ ${spec.resume}℃</b></span>`;
  return `<div class="fb-heat"><span>${label}<b>${amount}</b></span>${limits}</div>`+
   (note?`<div class="fb-heat-note">${note}</div>`:'')
 }
 function body(key){
  const {use,setup,tip,hint,route}=FacilityNotes[key];
  const group=groups.find(g=>g.keys.includes(key));
  const placement=needsFloor(key)?'需要地面':conduitLayer(key)?'拖动铺设':'可悬空';
  const tipLabel=({radiantpipe:'冷水循环',farm:'灌溉',ranch:'喂食与繁殖'})[key]||'操作提示';
  return `<div class="fb-layout">
   ${index(key)}
   <article class="fb-detail" aria-live="polite">
    <div class="fb-head">
     <div class="fg-sample"><canvas id="fgSpecimen" width="200" height="200" aria-hidden="true"></canvas></div>
     <div class="fb-name">
      <small>${group.title}　<kbd>${group.hotkey||'B'}</kbd></small>
      <strong>${names[key]}</strong>
      <div>${plans[key][2]?'<b>需工坊</b>':''}<span>${placement}</span><span>${power(key)}</span></div>
     </div>
    </div>
    ${recipe(key)}
    ${temperature(key,group)}
    <p class="fb-use">${use}</p>
    ${connections(key,route)}
    <div class="fb-notes"><strong>${route.length?'安装与连接':'建造与使用'}</strong>${setup}</div>
    <div class="fb-notes"><strong>${tipLabel}</strong>${tip}</div>
    ${hint?`<div class="fb-heat-note">${hint}</div>`:''}
    ${varieties(key)}
    ${Thermal.lineLayer(key)?'<div class="fb-heat-note">按 Q 查存量、管温和堵塞位置。同类管道可混接。拖过旧管保留原材质，换管请先拆除。拆管会向周围排放存量，空间不足时需等待。</div>':''}
    ${Thermal.machine(key)?.stop!=null?'<div class="fb-heat-note">按 Q 点选设备底格，查看温度与发热。降温解除保护后，手动关闭的设备仍会保持关闭。</div>':''}
   </article>
   ${phaseGuide(Thermal.lineLayer(key))}
  </div>`
 }
 return {body}
})();
