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
  return `<div class="fb-routes">${supply}${diagram(route,key)}${cooling}</div>`
 }
 function lineComparison(key,group){
  const layer=Thermal.lineLayer(key);
  const links=group.keys.filter(k=>Thermal.lineLayer(k)===layer).map(k=>{
   const percent=Number((Thermal.lineRate(k)*100).toFixed(2));
   return `<button data-op="book-link-facility:${k}" aria-pressed="${k===key}">${names[k]}<b>${percent}%</b></button>`
  }).join('');
  return `<nav class="fb-lines" aria-label="管材换热率对比"><span>每格<span>换热率</span></span>${links}</nav>
   <div class="fb-passive">流体经过一格，与该格的温差约缩小上述比例。双方的温度变化与各自的热容量有关。管道自身不发热，无过热停机。</div>`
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
  const {use,setup,tip,route}=FacilityNotes[key];
  const group=groups.find(g=>g.keys.includes(key));
  const placement=needsFloor(key)?'需要地面':conduitLayer(key)?'拖动铺设':'可悬空';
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
    <div class="fb-notes"><strong>${key==='radiantpipe'?'冷水循环':'操作提示'}</strong>${tip}</div>
    ${Thermal.lineLayer(key)?'<div class="fb-heat-note">同类管道可混接。拖过旧管保留原材质，换管请先拆除。按 Q 查看管温。停流后不再换热。管内不储存流体，也不发生相变。</div>':''}
    ${Thermal.machine(key)?.stop!=null?'<div class="fb-heat-note">按 Q 点选设备底格，查看温度与发热。降温解除保护后，手动关闭的设备仍会保持关闭。</div>':''}
   </article>
  </div>`
 }
 return {body}
})();
