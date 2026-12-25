'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');

const files=['liquid','gas','thermal','heat','ducts','plumbing','power','game','husbandry','wildlife',
 'residents','people-ui','resident-book','fluid-guide','strata-guide',
 'blueprints','facility-notes','facility-guide','field-guide'];
const source=files.map(file=>readFileSync(__dirname+'/../'+file+'.js','utf8')).join('\n;\n');

function guide(){
 const noop=()=>{};
 const env={
  Expedition:{protectedCell:()=>false},Geology:{refreshAir:noop},Colony:{changed:noop},Sound:{play:noop},
  document:{getElementById:()=>({querySelector:noop})},openPanel:k=>assert.equal(k,'book'),icon:key=>'<i>'+key+'</i>'
 };
 env.window=env;
 return vm.runInNewContext(source+'\n;({FieldGuide,FluidGuide,StrataGuide,Gas,Liquid,Thermal,LineStore,tiles,names,Residents,'+
  'FacilityNotes,BlueprintGroups,plans,bundles,Power,Husbandry,Wildlife,world:()=>s,work:'+work.toString()+'})',env)
}

test('all pages and related links work before choosing a planet or creating a save',()=>{
 const {FieldGuide:book,FluidGuide,Gas,Liquid,Thermal,StrataGuide,tiles,Residents,world}=guide();
 assert.deepEqual(Object.keys(FluidGuide.gas),[...Gas.species]);
 assert.deepEqual(Object.keys(FluidGuide.liquid),[...Liquid.keys]);
 const rockKeys=Object.keys(tiles).slice(1).concat('insulated','boulder','crystal');
 assert.deepEqual(Array.from(StrataGuide,e=>e.key).sort(),rockKeys.sort());
 const categories={gas:[...Gas.species],liquid:[...Liquid.keys],rock:rockKeys};
 book.open('resident');
 assert.match(book.body(),/rb-person/);
 assert.ok(book.body().includes('居民<b>'+Residents.roster.length+'</b>'));
 for(const [category,keys] of Object.entries(categories)){
  book.choose('book-tab-'+category);
  const cards=Array.from(book.body().matchAll(/data-op="book-entry-([^"]+)"/g),m=>m[1]);
  assert.deepEqual(cards.sort(),keys.map(k=>category+':'+k).sort());
  for(const id of cards){
   book.choose('book-entry-'+id);
   const html=book.body();
   assert.doesNotMatch(html,/undefined|NaN|disabled/);
   const rate=Thermal.materialRate(...id.split(':'));
   assert.ok(html.includes(rate==null?'没有独立的导热系数':rate.toFixed(3)),id);
   const links=Array.from(html.matchAll(/data-op="book-link-([^"]+)"/g),m=>m[1]);
   assert.equal(new Set(links).size,links.length);
   for(const link of links){
    const [kind,key]=link.split(':');
    assert.ok(categories[kind].includes(key),id+' → '+link);
    book.choose('book-link-'+link);
    const selected=book.body().match(/data-op="book-entry-([^"]+)"\s+aria-pressed="true"/);
    assert.equal(selected?.[1],link)
   }
  }
 }
 assert.equal(world(),null)
});

test('crop and animal entries expose live requirements, cycles and returns before launch',()=>{
 const {FieldGuide:book,Husbandry,Wildlife,world,names}=guide();
 const entries={...Husbandry.crops,...Husbandry.animals};
 assert.equal(Object.keys(Husbandry.crops).length,6);
 assert.equal(Object.keys(Husbandry.animals).length,3);
 book.open('agri');
 const cards=Array.from(book.body().matchAll(/data-op="book-entry-agri:([^"]+)"/g),m=>m[1]);
 assert.deepEqual(cards,Object.keys(entries));
 assert.match(book.body(),/农牧<b>9<\/b>/);
 for(const [key,item] of Object.entries(entries)){
  book.choose('book-entry-agri:'+key);
  const article=book.body().split('<article')[1];
  assert.doesNotMatch(article,/undefined|NaN|导热系数|地图颜色/);
  const facility=Object.hasOwn(Husbandry.crops,key)?'farm':'ranch';
  for(const text of [item.name,item.needs,item.yield,item.tip,item.min+'～'+item.max+'℃',item.seconds+' 秒',names[facility]]){
   assert.ok(text&&article.includes(text),key+' '+text)
  }
  assert.ok(article.includes('book-link-facility:'+facility+'"'));
  if(facility==='ranch'){
   assert.match(article,/本队同种牧场.*空位.*按 Q.*野外成体.*捕捉回牧场.*本队居民.*1 份饲料.*亲自送回/s);
   assert.match(article,/同种成体.*视线相通.*幼崽受保护.*成年才能捕捉/s);
   for(const detail of [Wildlife.pairDistance+' 格',Wildlife.interval+' 秒',Math.round(Wildlife.birthChance*100)+'%',
    Husbandry.juvenileTime+' 秒','1 份'+names[item.feed]]){
    assert.ok(article.includes(detail),key+' '+detail)
   }
   assert.doesNotMatch(article,/诱饵|诱捕|作饵/)
  }else assert.doesNotMatch(article,/捕捉回牧场|野外繁殖/);
  for(const [,id] of article.matchAll(/data-op="book-link-([^"]+)"/g)){
   book.choose('book-link-'+id);
   const selected=book.body().match(/data-op="book-entry-([^"]+)"\s+aria-pressed="true"/);
   assert.equal(selected?.[1],id,key+' → '+id)
  }
 }
 assert.equal(world(),null)
});

test('the planet farm and ranch explain worker controls and link to exactly their own varieties',()=>{
 const {FieldGuide:book,Husbandry,BlueprintGroups,world}=guide();
 assert.ok(!BlueprintGroups.valley.some(g=>g.keys.includes('ranch')));
 for(const [key,source] of [['farm',Husbandry.crops],['ranch',Husbandry.animals]]){
  book.choose('book-entry-facility:'+key);
  const article=book.body().split('<article')[1];
  assert.match(article,/按 B.*按 Q.*按 R.*自动备货.*农务/s);
  if(key==='ranch'){
   assert.match(article,/占地 1 格.*2 格净高.*野外成体.*捕捉回牧场.*幼崽受保护.*预留.*本队居民.*1 份饲料.*亲自送回.*喂养.*收取/s);
   assert.doesNotMatch(article,/诱饵|诱捕|作饵/);
   assert.ok(article.includes('最多养 '+Husbandry.capacity+' 只同种动物'));
   for(const duration of ['mealTime','gestation','juvenileTime']){
    assert.ok(article.includes(Husbandry[duration]+' 秒'),duration)
   }
   assert.match(article,/施肥.*25%.*蜜翅鸟.*8 秒/)
  }else{
   assert.match(article,/灌溉.*1 份.*水管穿过田圃底格.*上下左右/s);
   for(const k of ['mill','wire','lamp','pump','pipe','outlet']){
    assert.ok(article.includes('book-link-facility:'+k+'"'),k)
   }
  }
  const menu=Array.from(article.matchAll(/data-op="book-link-agri:([^"]+)"/g),m=>m[1]);
  assert.deepEqual(menu,Object.keys(source));
  for(const id of menu){
   book.choose('book-link-agri:'+id);
   assert.ok(book.body().split('<article')[1].includes('<strong>'+source[id].name+'</strong>'))
  }
 }
 assert.equal(world(),null)
});

test('each planet blueprint has one readable page with its actual recipe and connections',()=>{
 const {FieldGuide:book,FacilityNotes,BlueprintGroups,plans,bundles,Power,Thermal,names,world}=guide();
 const expected=Object.keys(plans).sort();
 assert.deepEqual(Object.keys(FacilityNotes).sort(),expected);
 assert.deepEqual(Array.from(BlueprintGroups.planet).flatMap(g=>g.keys).sort(),expected);
 book.open('facility');
 const cards=Array.from(book.body().matchAll(/data-op="book-entry-facility:([^"]+)"/g),m=>m[1]);
 assert.deepEqual(cards.sort(),expected);
 for(const key of cards){
  book.choose('book-entry-facility:'+key);
  const html=book.body().split('<article')[1];
  assert.doesNotMatch(html,/undefined|NaN|disabled/);
  assert.ok(html.includes('<strong>'+names[key]+'</strong>'));
  const spec=Thermal.machine(key);
  if(spec){
   assert.ok(html.includes(spec.joules?spec.joules+' J':spec.watts+' W'),key);
   if(spec.stop==null)assert.match(html,/明火无过热保护/);
   else{
    assert.ok(html.includes('≥ '+spec.stop+'℃'),key);
    assert.ok(html.includes('≤ '+spec.resume+'℃'),key)
   }
  }else assert.match(html,/自身不发热/);
  const [materials,,workshop]=plans[key];
  assert.equal(html.includes('需工坊'),!!workshop,key);
  for(const [material,amount] of Object.entries(materials)){
   assert.ok(html.includes(names[material]+' <b>×'+amount+'</b>'),key+' '+material)
  }
  if(bundles[key])assert.ok(html.includes('每份制 '+bundles[key].size+' 节'),key);
  const {use,setup,tip,route}=FacilityNotes[key];
  for(const text of [use,setup,tip])assert.ok(text&&html.includes(text),key);
  for(const node of route)assert.ok(Object.hasOwn(plans,node),node);
  const demand=Power.demand({kind:key});
  if(demand){
   assert.ok(html.includes('用电 '+demand),key);
   assert.ok(html.includes('电路连接示例'),key)
  }
  for(const [,id] of html.matchAll(/data-op="book-link-facility:([^"]+)"/g)){
   book.choose('book-link-facility:'+id);
   assert.ok(book.body().includes('<strong>'+names[id]+'</strong>'))
  }
 }
 assert.equal(world(),null)
});

test('the pipe guide compares actual rates on the same layer and links the cooling loop',()=>{
 const {FieldGuide:book,Thermal,names}=guide();
 const pipes=Object.keys(Thermal.lines);
 assert.equal(pipes.length,6);
 book.open('facility');
 for(const key of pipes){
  book.choose('book-entry-facility:'+key);
  const html=book.body().split('<article')[1];
  const layer=Thermal.lineLayer(key),links=html.match(/<nav class="fb-lines".*?<\/nav>/)[0];
  assert.ok(html.includes((layer==='duct'?'气路':'水路')+'连接示例'),key);
  assert.equal(links.match(/aria-pressed="true"/g).length,1);
  for(const id of pipes){
   const same=Thermal.lineLayer(id)===layer;
   assert.equal(links.includes('book-link-facility:'+id+'"'),same,id);
   if(same)assert.ok(links.includes('aria-pressed="'+(id===key)+'">'+names[id]+'<b>'+Thermal.lineRate(id)*100+'%</b>'),id)
  }
  if(key==='radiantpipe'){
   assert.match(html,/水冷演练/);
   for(const id of ['pump','outlet','cooler','heatpipe','radiator'])assert.ok(html.includes('book-link-facility:'+id+'"'),id)
  }
 }
});

test('the guide shows the actual in-pipe phase thresholds and recovery steps before launch',()=>{
 const {FieldGuide:book,Thermal,LineStore,world}=guide();
 const degrees=t=>String(t).replace('-','−')+'℃';
 book.open('facility');
 for(const [key,{layer}] of Object.entries(Thermal.lines)){
  book.choose('book-entry-facility:'+key);
  const html=book.body();
  assert.match(html,/停泵、断电或堵塞时仍与所在格换热/);
  assert.match(html,/拆管会向周围排放/);
  assert.ok(html.includes(layer==='pipe'?'每节可存 1 份液体':'每节可存 12 份气体'),key);
  const phases=html.split('<section class="fb-phases"')[1];
  for(const rule of Object.values(LineStore.rules)){
   if((rule.condense!=null)!==(layer==='duct'))continue;
   for(const field of ['freeze','melt','condense','boil']){
    if(rule[field]!=null)assert.ok(phases.includes(degrees(rule[field])),key+' '+field)
   }
  }
  if(layer==='pipe'){
   assert.match(phases,/汽化爆管/);
   assert.match(phases,/按 P 补铺/)
  }else assert.match(phases,/蒸汽.*冷凝.*结冰/s)
 }
 for(const category of ['liquid','gas']){
  for(const [key,rule] of Object.entries(LineStore.rules)){
   if((rule.condense!=null)!==(category==='gas'))continue;
   book.choose('book-entry-'+category+':'+key);
   assert.match(book.body().split('<article')[1],/堵管|爆管/)
  }
 }
 assert.equal(world(),null)
});

// Exercise actual worker payouts without relying on a particular random map.
function work(key,axe){
 const id=key==='insulated'?9:Number(key);
 w={w:3,h:3,tiles:Array(9).fill(0),water:Array(9).fill(0),props:[]};
 s={gear:{axe},buildings:[],elapsed:0,inv:Object.fromEntries(packKeys.map(k=>[k,0]))};
 if(gatherLoot[key]){
  w.props.push({kind:key,x:1,y:1});
  collect(w.props[0],true)
 }else{
  w.tiles[4]=id;
  if(key==='insulated')w.insulation={4:true};
  if(id===11)w.ice={4:5};
  mine(1,1,true)
 }
 return {blocked:!!w.tiles[4],water:w.water[4],items:Object.entries(s.inv).filter(([,n])=>n)}
}

test('rock entries agree with the tools, water and resources from mining and gathering',()=>{
 const {work,StrataGuide,names}=guide();
 for(const entry of StrataGuide){
  const {key,tag,interaction}=entry;
  const basic=work(key,false);
  assert.equal(basic.blocked,tag==='铜芯激光器'||tag==='不可开挖',entry.name);
  const result=work(key,true);
  assert.equal(result.blocked,key==='7',entry.name);
  if(key==='11'){
   assert.equal(result.water,5);
   assert.match(interaction,/淡水/)
  }else if(key==='7')assert.match(interaction,/无法/);
  else{
   const expected=result.items.map(([k,n])=>names[k]+' ×'+n).join('、');
   assert.equal(interaction,expected,entry.name)
  }
 }
});
