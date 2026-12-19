reset(2);
function walkTo(x,duration=300){
 const p=s.p;
 while(Math.abs(x+.5-p.x)>.06&&duration-- >0)run(1,[p.x>x+.5?'A':'D']);
 assert(Math.abs(x+.5-p.x)<.2,JSON.stringify({x,here:here()}));
}
function work(x,y,k='pick',n=1){
 while(n--) {
   run(Math.max(1,Math.ceil(s.p.cool*60)+1));
   choose(k);hit(x,y);
   if(k!=='pick'&&!at(x,y))throw new Error(JSON.stringify({x,y,k,here:here(),toast,inv:s.inv}));
 }
}
walkTo(109);work(109,23,'pick',2);work(107,23,'pick',3);work(105,23);walkTo(106);work(104,23);
walkTo(112);work(110,23,'camp');
walkTo(117);work(116,23,'pick',3);work(118,23,'pick',2);work(120,23,'pick',3);work(115,23);
walkTo(122);run(24,['D','Space']);walkTo(124);run(50);work(125,20,'pick',3);
log('first camp',here(),s.inv,s.home,toast);
walkTo(112);
for(let y=24;y<=28;y++){
 while(block(112,y)){work(112,y);if(panel)throw new Error(panel)}
 run(20);work(112,y,'ladder');
}
work(111,28,'pick',3);work(111,27,'pick',3);work(110,28,'pick',3);work(109,28,'pick',3);
log('ore',here(),s.inv,s.stock,toast);
run(74,['W']);run(20,['W','D']);walkTo(114);run(35);log('back',here(),toast);
work(114,23,'bench');craft('axe');assert(s.gear.axe);closePanel();
log('bench & axe',here(),s.inv,s.level,s.points,toast);
upgrade('miner');closePanel();
function report(t){log(t,here(),Math.floor(s.elapsed),s.inv,toast)}
function check(){
 const p=s.p;
 if(panel)throw new Error(JSON.stringify({msg:'panel',panel,h:here(),toast,killCause}));
 if(s.points&&!s.skills.guard){upgrade("guard");closePanel();}
 if((p.hp<78 || p.food<36)&&s.inv.food>0)eat();
}
function trek(x) {
 const p=s.p;
 let count=2400,last=p.x,stall=0;
 while(Math.abs(x+.5-p.x)>.07&&count-- >0){
 check();
 for(const v of w.props)if(v.kind==="berry"&&!v.ready&&gap(v)<2.1&&p.cool<=0&&canReach(v.x,v.y)){choose("pick");hit(v.x,v.y)}
 let step=[p.x>x+.5?'A':'D'];
 if(stall>8&&p.y<33&&wet(p.x,p.y+.3)) {
  let ax=floor(p.x),ay=floor(p.y);
  if(!at(ax,ay))work(ax,ay,"ladder");
  run(10,["W"]);continue;
 }
 if((Math.abs(x+.5-p.x)>2 && p.y<33 && (Math.abs(p.x-112)<3 || Math.abs(p.x-100)<4)) || stall>4 || wet(p.x,p.y-.45))step.push('Space');
 if(s.mobs.some(m=>dist(m.x,m.y,p.x,p.y)<2.4))step.push('J');
 run(1,step);
 if(Math.abs(last-p.x)<.02)stall++;else stall=0;last=p.x;
 }
 if(Math.abs(x+.5-p.x)>.2)throw new Error(JSON.stringify({msg:'walk',x,h:here(),toast}));
 run(70,['J']);check();
}
function descend(depth) {
 let count=4500;
 while(s.p.y<depth-.1&&count-- >0) {
  const p=s.p;check();
  if(s.mobs.some(m=>dist(m.x,m.y,p.x,p.y)<2.6&&canSee(p.x,p.y-.8,m.x,m.y-.5))){run(1,['J']);continue}
  const x=floor(p.x),y=floor(p.y-.01)+1;
  const prop=thing(x,y-1);
  if(p.ground&&prop&&!(prop.ready>s.elapsed)){
    if(!p.cool || p.cool<=0)hit(x,y-1);
    run(1);
  }else run(1,['S','E']);
 }
 if(count<1)throw new Error(JSON.stringify({msg:'descend',depth,h:here(),toast}));
 run(100,['J']);check();
}
function retrieve(x) {
 const o=w.props.find(a=>a.kind==='relic');
 trek(x);report('near surface');
 descend(o.y+1);report('reached relic depth');
 trek(o.x+2);run(240,['J']);check();
 while(s.p.cool>0)run(1);
 choose('pick');hit(o.x,o.y);
 if(w.props.includes(o))throw new Error(JSON.stringify({msg:'collect',o,h:here(),toast}));
 report('got seal');
 recover(false);run(60); if(s.p.hp<56){if(s.inv.food)eat();run(60*29,["J"]);check();}
}
retrieve(39);retrieve(212);retrieve(123);
log('got all',s.inv,here());
trek(96);work(94,19,'pick',2);work(98,22,'pick',1);report('wood');
trek(112);run(72,['S']);report('at copper');
for(let x=111;x>=108;--x)for(let y=28;y<=29;y++){
 if(block(x,y))work(x,y,'pick',2);
}
report('extra copper');
descend(40);
for(let x=113;x<=115;x++)work(x,40,'pick',2);report('at camp');
function buildNear(kind) {
 for(let x=floor(s.p.x)-4;x<=floor(s.p.x)+4;x++) for(let y=floor(s.p.y)-4;y<=floor(s.p.y)+4;y++) {
  if(!placeReason(kind,x,y)){work(x,y,kind);return}
 }
 throw new Error(JSON.stringify({kind,h:here(),toast,inv:s.inv}))
}
buildNear('camp');
assert(hasCamp()&&hasCamp(true));
buildNear('beacon');
report('win');
assert(s.won&&panel==='victory');
