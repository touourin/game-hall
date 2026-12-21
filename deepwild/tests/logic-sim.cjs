const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const noop=()=>{};
const context={window:{},console,process,assert,Math,JSON,localStorage:{getItem(k){return this[k]},setItem(k,v){this[k]=v},removeItem(k){delete this[k]}},Sound:{play:noop,scene:noop},reveal:noop,startUI:noop,resetView:noop};
context.window=context;
{let val=+(process.env.FIXED||1); context.Math=Object.create(Math);context.Math.random=()=>((val=(Math.imul(val,1664525)+1013904223)>>>0)/4294967296)}
vm.createContext(context);
const body=['liquid','gas','thermal','heat','ducts','plumbing','power','world','paths','rooms','game','husbandry','expedition','residents','ore','colony'].map(k=>fs.readFileSync(__dirname+'/../'+k+'.js','utf8')).join('\n;\n');
const extra=`
function openPanel(k){panel=k}
function closePanel(){panel=''}
function choose(k){chosen=k}
function run(n,key=[],rate=60){
 keys=Object.fromEntries(key.map(x=>['Key'+x,true])); if(keys.KeySpace)keys.Space=true;
 for(let i=0;i<n;i++){
   tick(1/rate);
   if(!fits(s.p.x,s.p.y))throw new Error(JSON.stringify({msg:'stuck',i,p:s.p,key,rate}));
   if(panel)break;
 }
 keys={};
}
function reset(seed=1,hard=false,founders=[0]){newGame(seed,hard,founders)}
function here(){let p=s.p;return [p.x.toFixed(2),p.y.toFixed(2),p.hp.toFixed(1),p.ground,p.climb,p.air.toFixed(1),panel]}
function log(...args){console.log(...args)}
function click(x,y,k='pick'){choose(k);s.p.cool=0;hit(x,y);run(1)}
function setPos(x,y){Object.assign(s.p,{x:x+.5,y,dx:0,dy:0,ground:true,climb:false,cool:0})}
`;
vm.runInContext(body+'\n'+extra+'\n'+fs.readFileSync(__dirname+'/'+(process.argv[2]||'journey')+'.js','utf8'),context);
