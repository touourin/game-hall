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
  const label=keys.includes('duct')?'气路':keys.includes('pipe')?'水路':keys.includes('heatpipe')?'热管':'电路';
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
  return `<div class="fb-routes">${supply}${diagram(route,key)}</div>`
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
    <p class="fb-use">${use}</p>
    ${connections(key,route)}
    <div class="fb-notes"><strong>${route.length?'安装与连接':'建造与使用'}</strong>${setup}</div>
    <div class="fb-notes"><strong>操作提示</strong>${tip}</div>
   </article>
  </div>`
 }
 return {body}
})();
