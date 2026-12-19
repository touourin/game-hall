// The catalogue is available before a world or draft exists. Selection is local
// to this browser and has no dependency on explored cells or player inventory.
const FieldGuide=(()=>{
 function fluids(category,keys,types){
  return keys.map(key=>{
   const {name,color,map,density}=types[key==='oxygen'?'air':key];
   return {key,name:key==='oxygen'?'氧气':name,color,map,density,stat:'模拟密度 '+density,...FluidGuide[category][key]}
  }).sort((a,b)=>a.density-b.density)
 }
 const pages={
  resident:{label:'居民',count:Residents.roster.length},
  facility:{label:'设施',count:Object.keys(plans).length,selected:'pump'},
  gas:{label:'气体',entries:fluids('gas',Gas.species,Gas.types),selected:'oxygen'},
  liquid:{label:'液体',entries:fluids('liquid',Liquid.keys,Liquid.types),selected:'water'},
  rock:{label:'岩石',entries:StrataGuide,selected:'4'}
 };
 const lookup=new Map();
 for(const [category,page] of Object.entries(pages)){
  for(const entry of page.entries||[])lookup.set(category+':'+entry.key,entry)
 }
 let current='gas',nextFrame=0;
 function open(category=current){
  current=category;
  openPanel('book')
 }
 function choose(op){
  const [,type,key]=op.split('-');
  if(type==='group'||type==='person')return ResidentBook.choose(op);
  if(type==='tab'){
   if(key===current)return;
   open(key);
   $('content').scrollTop=0
  }else if(type==='entry'||type==='link'){
   const [category,id]=key.split(':');
   pages[category].selected=id;
   open(category);
   op='book-entry-'+key
  }
  $('content').querySelector(`[data-op="${op}"]`)?.focus({preventScroll:true})
 }
 function body(){
  const tabs=Object.entries(pages).map(([key,p])=>`<button data-op="book-tab-${key}" aria-pressed="${current===key}">
   ${p.label}<b>${p.count??p.entries.length}</b></button>`).join('');
  return `<nav class="fg-tabs" aria-label="图鉴分类">${tabs}</nav>`+
   pageBody()
 }
 function pageBody(){
  if(current==='resident')return ResidentBook.body();
  if(current==='facility')return FacilityGuide.body(pages.facility.selected);
  return specimens(pages[current])
 }
 function conductivity(key){
  const rate=Thermal.materialRate(current,key);
  if(rate==null)return '<div class="fg-transfer">地面采集物与所在格共用温度，没有独立的导热系数。</div>';
  const reference=Thermal.materialRate('rock','2');
  const ratio=Number((rate/reference).toFixed(2));
  const compare=rate===reference?'普通岩石基准':'约为岩石的 '+ratio+' 倍';
  return `<div class="fg-transfer">
   <div>导热系数 <b>${rate.toFixed(3)}</b><i style="--rate:${rate*200}%"></i>${compare}</div>
   <small>相邻格按较小的系数传热，热容量越大，升温越慢。${current==='rock'?'':'混合物按各成分占比计算，同格有液体时以液体为准。'}</small>
  </div>`
 }
 function specimens({entries,selected}){
  const rock=current==='rock',item=lookup.get(current+':'+selected);
  const cards=entries.map(e=>`<button class="fg-card" data-op="book-entry-${current}:${e.key}"
    aria-pressed="${selected===e.key}" style="--tint:${e.color}">
    <canvas width="200" height="200" aria-hidden="true"></canvas>
    <strong>${e.name}</strong><small>${rock?e.tag:'密度 '+e.density}</small>
   </button>`).join('');
  const links=item.related.map(id=>{
   const related=lookup.get(id);
   return `<button data-op="book-link-${id}" style="--tint:${related.color}">${related.name} <span aria-hidden="true">›</span></button>`
  }).join('');
  return `<section class="fg-layout fg-${current}">
   <div class="fg-index">
    <div class="fg-caption">${rock?'地层、墙体与地面资源':'按模拟密度排列 · 从轻到重'}</div>
    <div class="fg-cards">${cards}</div>
   </div>
   <article class="fg-detail" aria-live="polite" style="--tint:${item.color}">
    <div class="fg-hero">
     <div class="fg-sample"><canvas id="fgSpecimen" width="200" height="200" aria-hidden="true"></canvas></div>
     <div class="fg-name">
      <strong>${item.name}</strong>
      <b>${item.tag}</b>
      <span>${item.stat}</span>
      ${rock?'':`<small><i style="background:${item.map}"></i>地图颜色</small>`}
     </div>
    </div>
    ${conductivity(item.key)}
    <p class="fg-intro">${item.summary}</p>
    <div class="fg-notes">
     <div><strong>${rock?'基础产出':'物质交互'}</strong>${item.interaction}</div>
     <div><strong>${rock?'作业建议':'处理与利用'}</strong>${item.tip}</div>
    </div>
    <nav aria-label="关联条目" class="fg-links">${links}</nav>
   </article>
  </section>`
 }
 function paint(canvas,key,t){
  const ctx=canvas.getContext('2d');
  ctx.clearRect(0,0,200,200);
  if(current==='facility')FacilitySpecimen.draw(ctx,key,t);
  else if(current==='rock')StrataArt.draw(ctx,key,t);
  else FluidArt.draw(ctx,current,key,t)
 }
 function draw(now){
  if(current==='resident')return ResidentBook.draw(now);
  if(now&&now<nextFrame)return;
  nextFrame=now+1000/24;
  const {entries,selected}=pages[current];
  if(!now&&entries)$('content').querySelectorAll('.fg-card canvas').forEach((canvas,i)=>paint(canvas,entries[i].key,0));
  paint($('fgSpecimen'),selected,now/1000)
 }
 return {open,body,choose,draw}
})();
