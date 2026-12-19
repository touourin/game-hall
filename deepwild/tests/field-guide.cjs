'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');

const files=['liquid','gas','thermal','heat','ducts','plumbing','power','game',
 'residents','people-ui','resident-book','fluid-guide','strata-guide','field-guide'];
const source=files.map(file=>readFileSync(__dirname+'/../'+file+'.js','utf8')).join('\n;\n');

function guide(){
 const noop=()=>{};
 const env={
  Expedition:{protectedCell:()=>false},Geology:{refreshAir:noop},Colony:{changed:noop},Sound:{play:noop},
  document:{getElementById:()=>({querySelector:noop})},openPanel:k=>assert.equal(k,'book')
 };
 env.window=env;
 return vm.runInNewContext(source+'\n;({FieldGuide,FluidGuide,StrataGuide,Gas,Liquid,tiles,names,Residents,world:()=>s,work:'+work.toString()+'})',env)
}

test('all pages and related links work before choosing a planet or creating a save',()=>{
 const {FieldGuide:book,FluidGuide,Gas,Liquid,StrataGuide,tiles,Residents,world}=guide();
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
  assert.equal(basic.blocked,tag==='铜芯镐'||tag==='不可开挖',entry.name);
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
