const feedback=$('feedback'),labels=feedback.getContext('2d'),view=$('view'),ctx=view.getContext('2d',{alpha:false}),{rect,gradient,noise,sky,drawTree,surface,ellipse,brush}=Landscape,
 shade=surface(2,2),mask=shade.getContext('2d'),veil=surface(224,114),veilCtx=veil.getContext('2d');
let cw=0,ch=0,cam={x:0,y:0},visible=new Set(),mapMode=false,redrawMap=true,realT=0,artScale=1;
const round=Math.round,px=x=>x*16-cam.x,py=y=>y*16-cam.y;
function resize(){
 let W=innerWidth,H=innerHeight;
 let crisp=Math.min(2,devicePixelRatio||1);
 feedback.width=round(W*crisp);feedback.height=round(H*crisp);
 labels.setTransform(crisp,0,0,crisp,0,0);
 // Keep the camera in world units and paint directly at the device resolution.
 let size=Math.max(1.45,Math.min(4.5,Math.max(Math.min(W/435,H/237),H/385,W/715)))*zoom;
 if(s?.w?.landing&&Colony.planning){
  const cell=H>W*1.18?W/42:Math.min(W/54,Math.max(H/32,W/64));
  size=cell/16*zoom/.93
 }
 cw=W/size;ch=H/size;artScale=size;
 view.width=feedback.width;view.height=feedback.height;
 ctx.setTransform(view.width/cw,0,0,view.height/ch,0,0);
 ctx.imageSmoothingEnabled=true;ctx.lineJoin='round';ctx.lineCap='round';
 shade.width=Math.ceil(cw*.53);shade.height=Math.ceil(ch*.53);
 mask.setTransform(shade.width/cw,0,0,shade.height/ch,0,0);
 if(s){if(!Colony.planning)resetView();reveal()}
}
function resetView(){
 cam.x=round(s.p.x*16-cw*.5);cam.y=round(s.p.y*16-ch*(dep()<3?.56:.51));
 redrawMap=true;visible.clear()
}
function aimTile(){
 let x=floor((cam.x+pointer.x*cw/innerWidth)/16),y=floor((cam.y+pointer.y*ch/innerHeight)/16);
 return {x,y}
}
function glow(c,x,y,r,rgb,a=.72){
 let g=c.createRadialGradient(x,y,0,x,y,r);
 g.addColorStop(0,'rgba('+rgb+','+a+')');g.addColorStop(.52,'rgba('+rgb+','+a*.34+')');g.addColorStop(1,'rgba('+rgb+',0)');
 rect(c,g,x-r,y-r,r*2,r*2)
}
function atmosphere(i,u,v,t){
 const strong=ColonyUI.probing||mapMode;
 const kind=Gas.kind(w,i),type=Gas.types[kind];
 const high=Gas.volume(w.gas[i])>100;
 const alpha=strong?'cb':kind==='air'?'5e':kind==='vacuum'?'e0':'a6';
 rect(ctx,type.map+alpha,u,v,16.18,16.18);
 // Hatching marks high pressure without hiding the gas underneath.
 if(high){
  ctx.beginPath();ctx.moveTo(u,v+8);ctx.lineTo(u+8,v);
  ctx.moveTo(u+8,v+16);ctx.lineTo(u+16,v+8);
  ctx.strokeStyle=strong?'#ffd48da8':'#ffd48d6e';ctx.lineWidth=1.25;ctx.stroke()
 }
 if(!type.density||(kind==='air'&&!strong))return;
 const h=noise(i,51),phase=(h+t*.33)%1;
 if(h>.54)return;
 const dir=Math.sign(Gas.types.air.density-type.density);
 const a=u+2+noise(i,22)*12+Math.sin(6*phase+h),b=v+2+12*(dir<0?phase:1-phase);
 ctx.save();ctx.globalAlpha=Math.sin(Math.PI*phase)*.77;
 if(kind==='sulfide'||kind==='ammonia'){
  // Twin drifting droplets and curling ribbons make the two vapours
  // recognisable against the high-pressure hatch even without a tooltip.
  if(kind==='sulfide'){
   ellipse(ctx,a,b,1,.76,type.map,0,type.color,.38);
   ellipse(ctx,a-1.2,b-1,.52,.41,type.color)
  }else{
   ctx.beginPath();ctx.moveTo(a-1.7,b+.25);ctx.bezierCurveTo(a-1,b-1.8,a+.8,b+1.8,a+1.7,b-.25);
   ctx.strokeStyle=type.color;ctx.lineWidth=.64;ctx.stroke()
  }
 }else if(kind==='nitrogen'){
  ellipse(ctx,a,b,1.8,.32,type.color,.22*Math.sin(t+i));
  ellipse(ctx,a-.7,b+1.2,.94,.25,type.color)
 }else ellipse(ctx,a,b,kind==='air'?.5:1.18,.45,type.color);
 if(strong&&dir){
  ctx.beginPath();ctx.moveTo(a-1.4,b+1.7*dir);ctx.lineTo(a,b);ctx.lineTo(a+1.4,b+1.7*dir);
  ctx.strokeStyle=type.color;ctx.lineWidth=.55;ctx.stroke()
 }
 ctx.restore()
}
// One sample per surveyed cell, interpolated in world space. Paint behind
// the people and machinery so inspection never hides the workplace.
const temperatureWash=(()=>{
 const sheet=surface(1,1),c=sheet.getContext('2d');
 let world,seen,epoch,left,top,right,bottom;
 return (x0,y0,x1,y1)=>{
  const tick=floor((w.heatTick||0)/3);
  if(world!==w||seen!==s.seen||epoch!==tick||x0<left||y0<top||x1>right||y1>bottom){
   if(sheet.width!==w.w||sheet.height!==w.h){sheet.width=w.w;sheet.height=w.h}
   world=w;seen=s.seen;epoch=tick;
   left=Math.max(0,x0-3);top=Math.max(0,y0-3);
   right=Math.min(w.w,x1+3);bottom=Math.min(w.h,y1+3);
   c.clearRect(0,0,sheet.width,sheet.height);
   for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
    const i=y*w.w+x;
    if(!seen[i])continue;
    const degrees=Thermal.at(w,i),tile=w.tiles[i];
    const extreme=degrees>52||degrees<=0;
    const alpha=tile===9||tile===11?'56':tile?(extreme?'8a':'55'):(extreme?'cd':'ae');
    rect(c,Thermal.color(degrees)+alpha,x,y,1,1)
   }
  }
  ctx.drawImage(sheet,left,top,right-left,bottom-top,px(left),py(top),16*(right-left),16*(bottom-top))
 }
})();
function gasBlasts(){
 for(const {i,life,power} of w.blasts){
  if(!s.seen[i])continue;
  const x=px(i%w.w+.5),y=py(floor(i/w.w)+.5);
  const age=clamp((5-life+s.well*6)/5,0,1),radius=(16+power*.32)*Math.sqrt(age+.05);
  ctx.save();ctx.translate(x,y);ctx.globalAlpha=1-age;
  glow(ctx,0,0,radius*1.9,'255,115,32',1);
  glow(ctx,0,0,radius,'255,242,161',1);
  ctx.beginPath();ctx.arc(0,0,radius,0,Math.PI*2);
  ctx.strokeStyle='#ffc678';ctx.lineWidth=1.5*(1-age);ctx.stroke();
  for(let j=0;j<14;j++){
   const angle=noise(i,j)*Math.PI*2,r=radius*(.68+noise(i,j+20)*.85);
   ellipse(ctx,r*Math.cos(angle),r*Math.sin(angle)+age*age*9,2.5,.7,j%2?'#ffe490':'#ff9753',angle)
  }
  ctx.restore()
 }
}
// The pipe layer is behind the furniture. Each moving glint follows the
// actual transfer, so a dry line or a disconnected branch stays still.
function pipework(gas=false){
 const layer=gas?'duct':'pipe',lines=gas?w.ducts:w.pipes;
 if(!w.landing||!lines)return;
 const ports=new Set(s.buildings.filter(gas?Ducts.port:Plumbing.port).map(o=>o.y*w.w+o.x));
 const W=w.w,phase=(s.elapsed*2.4)%1,contents=w[layer+'Contents'];
 ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
 for(let key in lines){
  const i=+key,x=px(i%W+.5),y=py(floor(i/W)+.5),flow=lines[key];
  if(x<-20||y<-20||x>cw+20||y>ch+20||!s.seen[i])continue;
  const kind=Thermal.lineKind(w,layer,i),insulated=kind.startsWith('insulated'),radiant=kind.startsWith('radiant');
  const parcel=contents?.[i],temp=ColonyUI.thermal?Thermal.lineTemp(w,layer,i):null;
  const tint=temp!=null?Thermal.color(temp):gas?Ducts.color(parcel?.gas||w.ductFlow?.[i]||0):
    Liquid.types[parcel?.key||w.pipeFlow?.[i]]?.color||'#1dadd9';
  const casing=insulated?'#a9bef0':radiant?'#fd8b44':gas?'#9aba9f':'#c2915a';
  ctx.save();ctx.translate(x,y);
  const line=new Path2D(),arms=[];
  for(let d of [1,-1,W,-W]){
   if(!(i+d in lines)&&!ports.has(i+d))continue;
   const dx=Math.abs(d)===1?d:0,dy=dx?0:d/W;
   const n=ports.has(i+d)?gas?9:14:8.25;
   line.moveTo(0,0);line.lineTo(dx*n,dy*n);
   arms.push([dx,dy])
  }
  if(!arms.length){line.moveTo(-5,0);line.lineTo(5,0)}
  const width=insulated?6.25:radiant?5.2:4.35;
  brush(ctx,line,null,'#132234',width+1.65);
  brush(ctx,line,null,casing,width);
  brush(ctx,line,null,parcel||flow?tint:gas?'#23534b':'#345668',3.1);
  if(arms.length!==2||arms[0][0]+arms[1][0]!==0||arms[0][1]+arms[1][1]!==0){
   ellipse(ctx,0,0,3.5,3.5,kind===layer?'#dba86c':casing,0,'#312133',.72);
   ellipse(ctx,0,0,1.97,1.97,parcel||flow?tint:'#47627b',0,'#574232',.48)
  }else{
   ctx.save();if(arms[0][1])ctx.rotate(Math.PI/2);
   if(radiant){
    const fins='M-2 -4V4 M2 -4V4';
    brush(ctx,fins,null,'#512833',2.5);
    brush(ctx,fins,null,'#ff8742',1.45);
    brush(ctx,'M-2 -3.8V-2 M2 -3.8V-2',null,'#ffeba4',.77)
   }else if(insulated){
    brush(ctx,'M-3 -3.4H3L1 3.4H-5Z','#a1b8eb','#394365',.65);
    brush(ctx,'M-2 -2.4H1.8L1.3 -.9H-2.5Z','#e4f6ff')
   }else{
    brush(ctx,'M-1.3 -2.6L1.3 -2.6L1.3 2.6L-1.3 2.6Z','#cf9654','#473035',.55);
    brush(ctx,'M-.8 -1.7L.8 -1.7',null,'#ffe5a3',.73)
   }
   ctx.restore()
  }
  if(flow&&!parcel?.phase){
   ctx.rotate(Math.atan2(Math.abs(flow)===1?0:flow,Math.abs(flow)===1?flow:0));
   ctx.translate(phase*9-4.5,0);
   brush(ctx,'M-2.1 -1.5L.4 0L-2.1 1.5',null,gas?'#134337':'#16466f',1.9);
   brush(ctx,'M-2.1 -1.5L.4 0L-2.1 1.5',null,'#c4fcff',1.13)
  }
  ctx.restore()
 }
 ctx.restore()
}
// Faults stay visible above furniture even when neither utility layer is selected.
function drawLineAlerts(){
 for(const {i,faults} of Orbit.lineAlerts.values()){
  const x=px(i%w.w+.5),y=py(floor(i/w.w)+.5);
  if(x<-15||y<-15||x>cw+15||y>ch+15)continue;
  for(const {layer,phase} of faults){
   const shift=faults.length===1?0:layer==='pipe'?-3:3;
   drawLineFault(x+shift,y+shift,i,phase,shift?0.72:1)
  }
 }
}
function drawLineFault(x,y,i,phase,scale){
 ctx.save();ctx.translate(x,y);
 ctx.scale(scale,scale);
 if(!phase){
  const pulse=.62+.2*Math.sin(s.elapsed*4+i);
  glow(ctx,0,0,13,'255,95,34',pulse);
  brush(ctx,'M-8 -2L-3 -3L-4 -.6L-2 1L-3 3L-8 2Z M8 -2L4 -3L2 -.6L4 1L3 3L8 2Z','#d47946','#452129',1);
  brush(ctx,'M-6 -1.8L-6 2 M6 -1.8L6 2 M-5 -5L-6 -6 M4 -5L5 -7',null,'#ffca77',1.15);
  brush(ctx,'M0 -5.7L5.3 .4L.2 5.7L-5.3 .2Z','#a7372b','#40182b',2);
  brush(ctx,'M0 -5.7L5.3 .4L.2 5.7L-5.3 .2Z',null,'#ffb481',.8);
  brush(ctx,'M0 -2.5V.5M0 2.6V2.65',null,'#fff8cf',1.5)
 }else if(phase==='ice'){
  brush(ctx,'M-6 -3L-.6 -6.3L5.4 -3.4L6 2.9L0 6.1L-5.7 3.3Z','#368fcd','#163357',1.3);
  brush(ctx,'M0 -4.3V4.3M-3.7 -2.2L3.7 2.2M3.7 -2.2L-3.7 2.2M-1.5 -3.6L0 -2.4L1.5 -3.6M-1.5 3.6L0 2.4L1.5 3.6',null,'#cdfdff',1.1)
 }else if(phase==='solid'){
  brush(ctx,'M-6 0L-2.6 -5L3 -4L5 2L.5 5L-4 4Z','#86513c','#361d28',1.3);
  brush(ctx,'M-5.4 -.4L-2.5 -4.8L2.6 -4L1 0Z','#ffd68e')
 }else{
  brush(ctx,'M0 -6Q6 0 4.4 3Q.4 8 -4 3Q-6 0 0 -6Z','#50d2e5','#123451',1.4);
  brush(ctx,'M-1.3 -1Q-3 1 -1.4 2',null,'#ffffff',1.35)
 }
 ctx.restore()
}
// Heat pipes use the top of each tile, above fluid lines and the wiring
// tray. Paint entire edges so the glints continue across tile boundaries.
function drawHeatPipes(focus){
 const pipes=w.heatPipes;
 if(!w.landing||!pipes&&!focus)return;
 const W=w.w,flow=w.heatFlow||{},ink='#381e31',rim='#ff9c70';
 const X=i=>px(i%W+.72),Y=i=>py(floor(i/W)+.21);
 const onscreen=(x,y)=>x>=-16&&y>=-16&&x<=cw+16&&y<=ch+16;
 const jacket=new Path2D(),core=new Path2D(),arrows=new Path2D(),joints=[];
 const collars=new Path2D(),glints=new Path2D();
 const line=(p,x,y,u,v)=>{p.moveTo(x,y);p.lineTo(u,v)};
 const phase=(s.elapsed*1.8)%1;
 for(const key in pipes){
  const i=+key,x=X(i),y=Y(i);
  if(!s.seen[i]||!onscreen(x,y))continue;
  let count=0,axis=0,active=false,vertical=false;
  for(const d of [1,W,-1,-W]){
   const j=i+d;
   if(!pipes[j]||!s.seen[j]||Math.abs(i%W-j%W)>1)continue;
   count++;axis+=d;
   if(d===W)vertical=true;
   if(d>0)line(jacket,x,y,X(j),Y(j));
   if(flow[i]===d||flow[j]===-d)active=true;
   if(flow[i]!==d)continue;
   const u=X(j),v=Y(j);
   line(core,x,y,u,v);
   const dx=(u-x)/16,dy=(v-y)/16;
   const a=x+dx*(4+9*phase),b=y+dy*(4+9*phase);
   if(!focus){line(glints,a,b,a-dx*1.8,b-dy*1.8);continue}
   arrows.moveTo(a-2*dx+1.4*dy,b-2*dy-1.4*dx);
   arrows.lineTo(a,b);
   arrows.lineTo(a-2*dx-1.4*dy,b-2*dy+1.4*dx)
  }
  if(count!==2||axis!==0)joints.push({x,y,active});
  else if(vertical)line(collars,x-2,y,x+2,y);
  else line(collars,x,y-2,x,y+2)
 }
 ctx.save();ctx.lineJoin=ctx.lineCap='round';
 const scale=focus?1:.62;
 if(!focus)ctx.globalAlpha*=.78;
 brush(ctx,jacket,null,ink,5.45*scale);
 brush(ctx,jacket,null,'#ce8160',3.98*scale);
 brush(ctx,jacket,null,'#713a49',2.47*scale);
 brush(ctx,core,null,'#ff653f',3.68*scale);
 brush(ctx,core,null,'#ffb752',1.59*scale);
 ctx.save();ctx.translate(-.87*scale,-.87*scale);
 brush(ctx,jacket,null,'#ffe7aa99',.53*scale);
 ctx.restore();
 if(focus){
  brush(ctx,collars,null,ink,2.54);
  brush(ctx,collars,null,'#d48054',1.58);
  brush(ctx,collars,null,'#ffdb8e',.54)
 }else brush(ctx,glints,null,'#fff3bb',.85);
 for(const {x,y,active} of joints){
  const r=3.14*scale;
  ellipse(ctx,x,y,r,r,rim,0,ink,.8*scale);
  ellipse(ctx,x,y,r*.59,r*.59,active?'#ffe184':'#733644',0,ink,.4*scale)
 }
 if(focus){
  brush(ctx,arrows,null,'#8f2543',2.23);
  brush(ctx,arrows,null,'#fffad9',1.13);
  for(const b of s.buildings){
   if(!Heat.device(b))continue;
   const i=b.y*W+b.x,x=X(i),y=Y(i);
   if(!s.seen[i]||!onscreen(x,y))continue;
   // A broken ring is the exact tile where the player must lay a segment.
   if(!pipes?.[i])ctx.setLineDash([1.47,1.12]);
   ellipse(ctx,x,y,3.66,3.66,ink,0,b.active?'#ffde8e':rim,.83);
   ctx.setLineDash([]);
   const p=new Path2D();
   p.moveTo(x-1.69,y);p.lineTo(x+1.69,y);
   if(b.kind!=='radiator'){p.moveTo(x,y-1.69);p.lineTo(x,y+1.69)}
   brush(ctx,p,null,b.active?'#fff4bd':rim,1.03)
  }
 }
 ctx.restore()
}
// Keep oil slicks, brine and sediment in their physical order, even when
// several liquids share a single partly filled cell.
const liquidLayers=Liquid.keys.slice().sort((a,b)=>Liquid.types[a].density-Liquid.types[b].density);
const steamIndex=Gas.species.indexOf('steam');
const washes={
 water:['#52d4ffeb','#238ce1e6','#1a64c4dc','#114d9eda','#183b83db'],
 sewage:['#b0c650ec','#839934e6','#526624eb','#3e5026e0','#303820ed'],
 brine:['#76f8faed','#23c5d0eb','#1297a4e7','#10758ce8','#0d576eea'],
 oil:['#9163bde9','#573574f6','#33214df4','#261834f5','#160f22f2'],
 lava:['#ffdd57ff','#ff811bff','#ff4c1cfe','#cb2b18fd','#951324fa'],
 lox:['#bfebffff','#78a8fffa','#456df4ef','#5046cde9','#222980f2'],
 lhydrogen:['#f7e3ffff','#e2bdfff9','#bd90fdef','#9066c8e9','#603baaf2'],
 acid:['#e7ff8bfe','#b9f32af8','#7ec518f6','#4b980df0','#266118ec'],
 metal:['#ffffdeff','#ffdf8aff','#ffae4eff','#d87845ff','#974635ff']
};
function stream(c,i,x,y,n,t){
 const type=Liquid.types[Liquid.kind(w,i)],swirl=.48*Math.sin(t*4+(y+cam.y)*.28);
 const drop=(t*3.4+noise(i,11))%1,width=2+Math.min(6,n*1.3);
 c.save();c.translate(x+8,y);
 c.beginPath();c.moveTo(0,-1);c.quadraticCurveTo(swirl*2,9,0,17);
 c.strokeStyle=type.map+'da';c.lineWidth=width+1;c.stroke();
 c.strokeStyle=type.color+'bc';c.lineWidth=width*.54;c.stroke();
 ellipse(c,swirl-width*.32,drop*14+1,width*.18,1.8,type.color);
 c.restore()
}
function liquidSurface(c,i,key,x,v,t){
 const type=Liquid.types[key],seed=noise(i,26);
 const wave=(key==='oil'?.48:1.2)*Math.cos((x+cam.x)*.29-t*4);
 const edge=new Path2D();
 edge.moveTo(x,v);edge.quadraticCurveTo(x+4,v-wave,x+8,v);edge.quadraticCurveTo(x+12,v+wave,x+16.14,v);
 brush(c,edge,null,type.map+'dc',1.8);brush(c,edge,null,type.color,.62);
 ellipse(c,x+7+wave*3,v+.32,2.67,.39,key==='oil'?'#f9afed':'#faf7dd');
 if(key==='oil'){
  // Thin-film glints run along the very top of an oil slick.
  ellipse(c,x+9+wave,v+1.3,5,.29,'#66e3e5c4',wave*.28);
  ellipse(c,x+4+wave,v+.93,2,.26,'#ff96cbc4')
 }
 if(!w.landing||!s.seen[i])return;
 if(key==='lava')glow(c,x+8,v,35+wave,'255,92,16',.48);
 if(key==='metal')glow(c,x+8,v,26+wave,'255,184,73',.5);
 const above=i-w.w;
 if(above<0||w.tiles[above]||w.water[above]>=6||!s.seen[above])return;
 const rise=(seed+t*.61)%1,rx=x+2+seed*10+1.5*Math.sin(t*3+seed*5),ry=v-1-rise*12;
 if(key==='lava'){
  ellipse(c,rx,ry,.7*(1-rise),1.34*(1-rise),'#ffe37c',wave*.25)
 }else if(key==='metal'){
  // A white-hot sheen and a pinprick of light above the crucible.
  ellipse(c,x+8,v+.7,6,.52,'#fff6cb',.04*wave);
  ellipse(c,rx,ry,.64*(1-rise),1.4*(1-rise),'#fffbd7',wave*.38)
 }else if(key==='lox'||key==='lhydrogen'){
  const oxygen=key==='lox';
  c.save();c.globalAlpha=.54*Math.sin(rise*Math.PI);
  // Keep the condensation low on the pool instead of drawing steam.
  ellipse(c,rx,v-1.2-rise*4,2+rise*4,.6+rise,oxygen?'#c9f2ff':'#fff2ff',wave*.12);
  ellipse(c,x+8,v-.6,6,.58,'#ffffff');
  c.restore()
 }else if(key==='acid'){
  ellipse(c,rx,v-.32,.7+rise,.4+rise*.72,'#dbff75ab',0,'#f2ffca',.32)
 }
 // Mist is driven by the gas actually touching this surface.
 const steam=Gas.amount(w.gas[above],steamIndex);
 if(steam){
  c.save();c.globalAlpha=Math.min(.55,steam/36)*Math.sin(rise*Math.PI);
  glow(c,rx,ry,5+rise*5,'242,252,255',1);c.restore()
 }
}
// Blend the tint across an uneven ceiling so a one-cell recess does not
// produce a dark vertical stripe down the whole pool.
function washDepth(i,depth){
 let sum=2*depth,count=2;
 for(const j of [i-1,i+1]){
  if(!w.water[j]||Math.abs(j%w.w-i%w.w)>1)continue;
  let d=0;
  while(d<5&&w.water[j-(d+1)*w.w])d++;
  sum+=d;count++
 }
 return sum/count
}
function liquidCell(c,i,x,y,t,depth,falling){
 const level=w.water[i];
 if(falling)return stream(c,i,x,y,level,t);
 const seed=noise(i,27),surface=y+16-level*2,offset=16*washDepth(i,Math.min(depth,5));
 let filled=0;
 for(const key of w.liquid?.[i]?liquidLayers:['water']){
  const n=Liquid.amount(w,i,key);
  if(!n)continue;
  const v=surface+filled*2,h=n*2,top=!depth&&!filled;
  c.save();
  if(w.landing&&ColonyUI.thermal)c.globalAlpha=.22;
  else if(!w.landing)c.globalAlpha=.65;
  else if(ColonyUI.plumbing)c.globalAlpha=.73;
  rect(c,gradient(c,v-(filled?0:offset),72,washes[key]),x,v,16.23,h+.24);
  c.restore();
  if(top)liquidSurface(c,i,key,x,v,t);
  else if(filled)rect(c,Liquid.types[key].color+'73',x,v,16,.47);
  if(n>=3){
   const phase=(seed+t*(key==='lava'?.29:.17))%1;
   const u=x+3+seed*10+1.3*Math.sin(t+i),a=v+1+(h-2)*(1-phase);
   if(key==='lava'){
    // Uneven cooling crust with molten edges and slow-rising bubbles.
    if(noise(i,5)<.48)ellipse(c,u,v+h*.55,2.3+seed*3,1.25,'#7e2018a6',.6-seed,'#ffd04398',.48);
    ellipse(c,u,a,.5+seed,.37+seed*.5,'#ffdc4a99',0,'#fffba9b5',.35)
   }else if(key==='metal'){
    ellipse(c,u,a,1.7+seed*2.3,.44,'#fff6bfda',.26*Math.sin(t+i));
    ellipse(c,x+6,v+h*.53,2.1+seed,.56,'#7b433ba1',seed*.5-.34)
   }else if(key==='lox'||key==='lhydrogen'){
    const oxygen=key==='lox';
    ellipse(c,u,a,oxygen?.72:1.1,oxygen?.94:.63,oxygen?'#3879ec74':'#8b62ee83',seed,'#f1fcffaf',.34);
    if(seed<.4)ellipse(c,u+1.5,a-1.4,.38,.47,'#f2faffc6');
    if(!oxygen)ellipse(c,x+6,v+h*.57,3.1,.38,'#fff1ffd3',.24*Math.sin(t+i))
   }else if(key==='acid'){
    ellipse(c,u,a,1.1,1.1,'#68951472',0,'#f3ff8bd6',.43);
    ellipse(c,u-.36,a-.43,.36,.3,'#fbffe1ef');
    if(seed<.35)ellipse(c,u+1.7,a+1,.6,.6,'#e5ff8f9f')
   }else if(key==='brine'){
    ellipse(c,u,a,.65,.65,'#dcffffa8');
    if(seed<.26){
     rect(c,'#fffffc9d',u-.21,a-1.68,.42,3.36);rect(c,'#fffffc9d',u-1.25,a-.22,2.5,.44)
    }
   }else if(key==='sewage'){
    ellipse(c,u,a,1.3,.7,'#cce34b87',seed-.4,'#3b4119b0',.44);
    if(seed<.4)ellipse(c,x+4,v+2,.76,.65,'#effb9458',0,'#edffafcc',.39)
   }else if(key==='oil'){
    if(seed<.45)ellipse(c,u,v+h*.4,2.8,.48,'#ac8dc960',.28*Math.sin(t+i))
   }else ellipse(c,u,a,.51,.64,'#a7f2ff79',.12,'#97fbfdab',.2)
  }
  filled+=n;
  if(filled===level)break
 }
}
function flit(t,x,y,width,height,count){
 for(let j=0;j<count;j++){
  const a=noise(j,247)*6.28,u=x+width*noise(j,3)+12*Math.sin(a+t*.36),v=y+height*noise(j,32)+6*Math.sin(a+t*.75);
  let strength=Math.sin(a+t*1.29);
  if(strength>.14){
   ellipse(ctx,u,v,.45+.35*strength,.39+.31*strength,'#fff5ac',.29);
   if(j%3===0)glow(ctx,u,v,5.5,'255,209,80',.38*strength)
  }
 }
}
function cover(t){
 Landscape.menu(ctx,cw,ch,t);
 SpaceArt.planet(ctx,2,cw*.58,ch*.16,Math.min(ch*.10,cw*.09),t);
 flit(t,0,ch*.4,cw,ch*.65,67);
}
function station(u,v){
 ctx.save();ctx.translate(u-23,v);
 brush(ctx,'M-4 0L-1 -3L-.7 -32Q0 -34 2 -32L1.4 -2L5 .8Z','#935531','#31212b',.7);
 brush(ctx,'M-.6 -30Q3 -39 10 -31Q8 -28 7 -31',null,'#2d1b22',.8);
 brush(ctx,'M2 -27L6 -30L10 -27L9 -19Q6 -17 3 -19Z','#d8a456','#281a28',.7);
 brush(ctx,'M3 -26L9 -26L8 -20L4 -20Z','#b4fff4','#263a37',.58);
 glow(ctx,6,-23,17,'83,255,223',.67);
 ctx.restore()
}
function haze(left,top,right,bottom,night,depth,light,ax,ay){
 const chart=w.landing&&Colony.planning;
 mask.clearRect(0,0,cw,ch);mask.globalCompositeOperation='source-over';
 const fog=mask.createLinearGradient(0,py(22),0,py(36));
 fog.addColorStop(0,'rgba(10,13,42,'+(night*.47)+')');fog.addColorStop(1,chart?'#080f2126':'#080f21d2');
 rect(mask,fog,0,0,cw,ch);
 mask.globalCompositeOperation='destination-out';
 let r=night>.45||depth>4?168:265;
 glow(mask,ax,ay-12,r+(s.skills.scout?32:0),'0,0,0',1);
 glow(mask,ax,ay-12,107,'0,0,0',.97);
 for(let [u,v,rr] of light)glow(mask,u,v,rr,'0,0,0',.95);
 mask.globalCompositeOperation='source-over';
 // Smoothly interpolate the explored edge across the logical cells, preserving the atlas data.
 veilCtx.clearRect(left,top,right-left,bottom-top);
 for(let y=top;y<bottom;y++){
  let a=left,previous=0;
  for(let x=left;x<=right;x++){
   let i=y*w.w+x;
   let style=x===right||visible.has(i)||!w.landing&&y<w.surface[x]?0:!s.seen[i]?1:2;
   if(style!==previous){
    if(previous)rect(veilCtx,previous===1?'#091622':chart?'#1219301e':'#12193066',a,y,x-a,1);
    a=x;previous=style
   }
  }
 }
 mask.drawImage(veil,left,top,right-left,bottom-top,px(left),py(top),16*(right-left),16*(bottom-top));
 ctx.drawImage(shade,0,0,cw,ch);
}
function produceMarker(kind,x,y,t){
 ctx.save();ctx.translate(x,y+Math.sin(t*4)*.73);ctx.scale(.6,.6);
 glow(ctx,0,0,13,'255,196,56',.47);
 InkIcons.icon(ctx,kind,0,0);ctx.restore()
}
// Use the same foot position for the sprite, Q hit testing and the order
// badge. An animal coming out of fog first appears in its visible cell.
function wildPosition(a){
 if(!a||!s.seen[a.y*w.w+a.x])return null;
 // The ecology ticks six times a second. Include the fractional time
 // since the last tick so the half-second step is smooth in solo play.
 const move=a.move<1&&s.seen[a.fromY*w.w+a.fromX]?Math.min(1,a.move+(s.well||0)*2):1;
 if(move===1)return {x:a.x+.5,y:a.y+1,move};
 return {x:a.fromX+.5+(a.x-a.fromX)*move,y:a.fromY+1+(a.y-a.fromY)*move,move}
}
function drawWildlife(t){
 if(!w.wildlife?.length)return;
 for(const a of w.wildlife){
  const point=wildPosition(a);
  if(!point)continue;
  const x=px(point.x),y=py(point.y);
  if(x<-16||x>cw+16||y<-5||y>ch+24)continue;
  AgroArt.wild(ctx,a.species,x,y,t+a.id*.79,a.dir,a.young>0,point.move)
 }
}
function render(t,dt){
 let p=s.p,night=nightAt(),d=dep(),fr=1-Math.exp(-dt*10);
 if(Colony.planning)ColonyUI.camera(dt);else{cam.x+=((p.x*16-cw*.5)-cam.x)*fr;cam.y+=((p.y*16-ch*(d<3?.56:.51))-cam.y)*fr;}
 let x0=Math.max(0,floor(cam.x/16)-1),y0=Math.max(0,floor(cam.y/16)-1),
 x1=Math.min(w.w,Math.ceil((cam.x+cw)/16)+1),y1=Math.min(w.h,Math.ceil((cam.y+ch)/16)+1);
 let base=py(24);
 if(y0<32)sky(ctx,cw,ch,base,cam.x,t,night,clamp(1-Math.abs(phase()-.505)*11,0,1));
 else rect(ctx,'#101c28',0,0,cw,ch);
 Landscape.cavern(ctx,cw,ch,cam.x,cam.y,x0,x1);
 if(w.landing){
  rect(ctx,['#12877827','#d5543847','#5045c64a'][w.planet],0,0,cw,ch);
  for(let dx=104;dx<121;dx+=4)glow(ctx,px(dx),py(36),75,['37,194,162','253,88,42','122,113,251'][w.planet],.33)
 }
 Landscape.ground(ctx,x0,y0,x1,y1,cam,view.width/cw);
 Habitat.paint(ctx,px,py,t,Colony.planning);
 const thermal=w.landing&&ColonyUI.thermal;
 const roof=w.landing&&!thermal?Gas.skyline(w):w.surface;
 let light=[],waterCells=[];
 for(let x=x0;x<x1;x++){
  let depth=0;
  while(depth<5&&w.water[(y0-depth-1)*w.w+x])depth++;
  for(let y=y0;y<y1;y++){
   let u=px(x),v=py(y),i=y*w.w+x,id=w.tiles[i];
   if(w.landing&&!thermal&&s.seen[i]&&!id&&y>=roof[x]&&w.water[i]<6)atmosphere(i,u,v,t);
   else if(!w.landing&&!id&&y>=roof[x]&&mapMode&&Geology.freshAir(w,x,y))rect(ctx,'#3cf1d252',u,v,16.2,16.2);
   if(s.chip?.i===i&&id){
    ctx.save();ctx.translate(u,v);
    const crack='M-1 1L4 5L3 7L9 8L8 11L14 16M8 8L10 4L12 5L14 1M3 7L.5 10';
    brush(ctx,crack,null,'#ffcf8754',1.55);brush(ctx,crack,null,'#201823',.74);ctx.restore()
   }
   if(w.water[i]){
    let falling=w.landing&&!w.tiles[i+w.w]&&w.water[i+w.w]<8&&w.water[i]<7;
    waterCells.push([i,u,v,depth,falling]);
    if(!depth&&s.seen[i]){
     if(Liquid.amount(w,i,'metal'))light.push([u+8,v+8,40,'255,193,86']);
     else if(Liquid.hot(w,i))light.push([u+8,v+8,48,'255,100,25'])
    }
    depth=falling?0:depth+1
   }else depth=0
  }
 }
 if(thermal)temperatureWash(x0,y0,x1,y1);
 Orbit.base(t,light);
 if(!ColonyUI.plumbing)pipework();
 if(!ColonyUI.ducting)pipework(true);
 if(!ColonyUI.electrical())drawWires(ctx,x0,x1,y0,y1);
 const heatFocus=thermal||ColonyUI.heating;
 if(!heatFocus)drawHeatPipes(false);
 for(let pass=0;pass<2;pass++)for(let o of pass?s.buildings:w.props){
  let {x,y,kind:k}=o;
  if(x<x0-5||x>x1+5||y<y0-1||y>y1+11)continue;
  let u=px(x+.5),v=py(y+1),stage=o.ready>s.elapsed||o.active===false?0:1;
  if(k==='tree'){
   if(stage&&o.alien){
    ctx.save();ctx.translate(u,v);ctx.scale(1.8,1.95);SpaceArt.plant(ctx,w.planet,0,0,t,x%3);ctx.restore();light.push([u,v-14,72,'88,255,204'])
   }else if(stage)drawTree(ctx,u,v,Math.floor(noise(x,150)*20),.81+noise(x,18)*.29);
   else Landscape.stump(ctx,u,v)
  }else{
   if(k==='mushroom'&&!stage)continue;
   if(k==='farm'){
    const growth=o.age/Husbandry.ripe,crop=o.crop||'grain';
    InkProps.prop(ctx,k,u,v,t+x,growth,true,crop);
    if(crop==='cap'&&growth>.15)light.push([u,v-8,14+growth*19,'94,255,232']);
    if(growth>=1)produceMarker(crop==='ember'?'coal':crop==='fodder'?'seed':'food',u,v-21,t)
   }else if(k==='ranch'){
    FacilityArt.prop(ctx,k,u,v,t+x,1,o);
    if(o.batch)produceMarker(o.species==='beetle'?'coal':o.species==='glider'?'egg':'milk',u,v-37,t)
   }else ColonyUI.prop(ctx,k,u,v,t,stage);
   if(k==='camp'&&o.station)station(u,v);
   if(o.fuel===0&&!o.active&&!Power.electrical(o)&&(!['pump','gaspump'].includes(k)||!w.landing||o.state==='power')){
    ctx.save();ctx.translate(u,v-24+Math.sin(t*4));ctx.scale(.72,.72);
    InkIcons.icon(ctx,'coal',0,0);ctx.restore()
   }
   if(['camp','torch','fire','beacon','lamp'].includes(k)&&stage)light.push([u,v-15,k==='camp'?125:94,'255,174,73']);
   if(k==='cooler'&&stage)light.push([u,v-8,45,'103,238,255']);
   if((k==='collector'||k==='radiator')&&stage)light.push([u,v-8,31,'255,106,47']);
   if(k==='turbine'&&stage)light.push([u,v-10,34,'126,251,230']);
   if(['mushroom','relic','crystal'].includes(k))light.push([u,v-11,k==='relic'?68:36,'77,252,227'])
  }
 }
 drawWildlife(t);
 ColonyUI.actors(t,light);
 let ax=px(p.x),ay=py(p.y);
 for(let m of s.mobs){
  let x=px(m.x),y=py(m.y);
  if(m.warning>0)glow(ctx,x,y-8,28,'255,65,28',.88);
  InkActors.actor(ctx,m.kind,x,y,t,m.dir,1,+!!m.warning);
  let h=m.kind==='golem'?38:26;
  let hp=new Path2D();hp.roundRect(x-11,y-h,22,2.9,1.4);
  brush(ctx,hp,'#2c161f','#2c161f',.55);
  hp=new Path2D();hp.roundRect(x-10.8,y-h+.22,21.6*m.hp/m.max,2.44,1.1);brush(ctx,hp,m.warning>0?'#ffe377':'#f05e55');
  if(m.warning>0){
   ellipse(ctx,x,y-h-4,1.15,1.15,'#ffe772',0,'#4c241b');
   ellipse(ctx,x,y-h-8.8,1.2,3.1,'#ffe772',0,'#4c241b')
  }
 }
 if(p.climb&&!p.ground){
  ctx.save();ctx.translate(ax-11*p.f,ay-7);ctx.scale(.59,.59);InkActors.actor(ctx,'pet',0,0,t,p.f);ctx.restore()
 }else InkActors.actor(ctx,'pet',px(s.fox.x),py(s.fox.y),t,p.f,p.dx?1:0,0);
 if(p.ifr>0&&Math.sin(t*38)>0)ctx.globalAlpha=.58;
 const sword=p.sword>0||chosen==='sword';
 let shot=null;
 if(!sword&&p.anim>0&&p.laser&&laserReach(p.laser.x,p.laser.y)){
  const tx=px(p.laser.x+.5),ty=py(p.laser.y+.5);
  shot=LaserArt.aim(ax,ay,tx,ty,p.f,t,s.gear.axe);
  light.push([tx,ty,32,'54,231,255'])
 }
 InkActors.actor(ctx,'hero',ax,ay,t,shot?.dir||p.f,p.dx?1:0,p.anim?1-p.anim/.24:0,sword?'sword':'laser',p.climb&&!p.ground?p.y:null,shot);
 ctx.globalAlpha=1;
 if(p.sword>0){
  ctx.save();ctx.translate(ax,ay-12);ctx.scale(p.f,1);ctx.rotate(.6-p.sword*4);
  brush(ctx,'M4 -21C27 -20 34 2 16 19C28 -4 20 -15 4 -21','#ffe6abbe','#fff6db9b',.4);ctx.restore()
 }
 for(let [i,u,v,depth,falling] of waterCells)liquidCell(ctx,i,u,v,t,depth,falling);
 if(ColonyUI.plumbing)pipework();
 if(ColonyUI.ducting)pipework(true);
 if(ColonyUI.electrical())drawWires(ctx,x0,x1,y0,y1);
 if(heatFocus)drawHeatPipes(true);
 for(let q of motes){
  if(q.to){
   let hit=new Path2D();hit.moveTo(px(q.x),py(q.y));hit.lineTo(px(q.to.x),py(q.to.y)-8);brush(ctx,hit,null,q.col,1)
  }else ellipse(ctx,px(q.x),py(q.y),1.03,.66,q.col,t*3+q.u,'#39272a',.21)
 }
 if(w.blasts?.length)gasBlasts();
 haze(x0,y0,x1,y1,night,d,light,ax,ay);
 for(let [u,v,rr,col] of light)if(visible.has(floor((v+cam.y)/16)*w.w+floor((u+cam.x)/16)))glow(ctx,u,v,rr*.58,col,.22);
 if(d>4||night>.4)glow(ctx,ax,ay-13,49,'255,199,102',.15);
 if(d<5)flit(t,-12,base-78,cw+12,81,52);
 if(d>13)flit(t,ax-90,ay-56,180,102,15);
 if(x0===0)rect(ctx,'#0a1021',0,0,Math.max(0,px(0)),ch);
 if(cam.y<0)rect(ctx,'#091622',0,0,cw,1-cam.y);
 if(x1===w.w)rect(ctx,'#0a1021',px(w.w),0,cw,ch);
 if(y1===w.h)rect(ctx,'#0a1021',0,py(w.h),cw,ch);
 Orbit.decorate(t);
 if(w.landing)drawLineAlerts();
 ColonyUI.drawOrders(t);
 ColonyUI.overlay(t);
 drawText()
}
function drawText(){
 labels.clearRect(0,0,innerWidth,innerHeight);labels.save();labels.textAlign='center';
 labels.font='bold 14px "PingFang SC",sans-serif';labels.lineJoin='round';labels.lineWidth=4;labels.strokeStyle='#101928';
 function label(x,y,text,color){labels.strokeText(text,x,y);labels.fillStyle=color;labels.fillText(text,x,y)}
 Orbit.labels();ColonyUI.labels(label);
 let j=0;
 for(let n of numbers.slice(-6)){
  labels.globalAlpha=clamp(n.a*3,0,1);
  label(px(n.x)*innerWidth/cw,py(n.y)*innerHeight/ch-15-(j++%3)*15,n.msg,n.col)
 }
 labels.globalAlpha=1;
 labels.restore()
}
// A travelling sketch map, drawn from explored cell boundaries and live markers.
let cartography;
function drawMap(el,full=false){
 if(!s)return;
 let c=el.getContext('2d'),ww=el.width,hh=el.height,p=s.p;
 let z=full?ww/w.w:ww/48,u=full?0:ww/2-p.x*z,v=full?0:hh/2-(p.y-1)*z;
 const x0=full?0:Math.max(0,Math.floor(p.x-26)),x1=full?w.w:Math.min(w.w,Math.ceil(p.x+26)),
 y0=full?0:Math.max(0,Math.floor(p.y-15)),y1=full?w.h:Math.min(w.h,Math.ceil(p.y+14));
 const thermal=!!w.landing&&ColonyUI.thermal;
 if(redrawMap||!cartography||cartography.full!==full||cartography.thermal!==thermal){
  const cut=predicate=>Landscape.outline(x0,y0,x1,y1,(x,y)=>s.seen[y*w.w+x]&&predicate(x,y));
  const gases=new Map(),liquids=new Map(),heat=new Map(),pressure=new Path2D(),roof=w.landing&&!thermal?Gas.skyline(w):w.surface;
  function tint(paths,key,x,y){
   if(!paths.has(key))paths.set(key,new Path2D());
   paths.get(key).rect(x*16,y*16,16,16)
  }
  for(let x=x0;x<x1;x++)for(let y=y0;y<y1;y++){
   const i=y*w.w+x;
   if(!s.seen[i])continue;
   if(thermal){tint(heat,Thermal.color(Thermal.at(w,i)),x,y);continue}
   if(w.tiles[i])continue;
   if(w.water[i])tint(liquids,Liquid.kind(w,i),x,y);
   if(!w.landing||y<roof[x]||w.water[i]>=6)continue;
   tint(gases,Gas.kind(w,i),x,y);
   if(Gas.volume(w.gas[i])>100){
    pressure.moveTo(x*16,y*16+16);pressure.lineTo(x*16+16,y*16)
   }
  }
  cartography={full,thermal,heat,territory:cut(()=>true),sky:!thermal&&cut((x,y)=>y<roof[x]),earth:cut((x,y)=>w.tiles[y*w.w+x]),liquids,
   ice:w.ice&&cut((x,y)=>w.tiles[y*w.w+x]===11),insulated:w.insulation&&cut((x,y)=>w.insulation[y*w.w+x]),
   gases,pressure,air:mapMode&&!w.landing?cut((x,y)=>y>=w.surface[x]&&Geology.freshAir(w,x,y)):null};
  redrawMap=false
 }
 c.save();c.lineJoin='round';c.lineCap='round';
 rect(c,gradient(c,0,hh,['#18262e','#101b25']),0,0,ww,hh);
 const graticule=new Path2D();
 for(let x=x0;x<x1;x+=1)if(!(x%8)){graticule.moveTo(u+x*z,0);graticule.lineTo(u+x*z,hh)}
 for(let y=y0;y<y1;y++)if(!(y%8)){graticule.moveTo(0,v+y*z);graticule.lineTo(ww,v+y*z)}
 brush(c,graticule,null,'#c8b89523',1);
 c.save();c.translate(u,v);c.scale(z/16,z/16);
 const q=cartography;
 brush(c,q.territory,w.landing?Gas.types.thin.map:'#203440','#b59b67',1.9);
 if(thermal){
  for(const [color,path] of q.heat)brush(c,path,color);
  brush(c,q.earth,'#1624354f','#142138b8',2.6);
  if(q.insulated)brush(c,q.insulated,null,'#e3ffff',4);
  if(q.ice)brush(c,q.ice,null,'#e3ffff',3);
  if(full&&w.heatPipes){
   const network=new Path2D();
   for(const key in w.heatPipes){
    const i=+key;
    if(!s.seen[i])continue;
    const x=(i%w.w+.5)*16,y=(floor(i/w.w)+.5)*16;
    for(const d of [1,w.w])if(w.heatPipes[i+d]&&s.seen[i+d]){
     network.moveTo(x,y);network.lineTo(x+(d===1?16:0),y+(d===1?0:16))
    }
   }
   brush(c,network,null,'#431f31',7);
   brush(c,network,null,'#ffb275',3.9)
  }
 }else{
  for(const [kind,path] of q.gases)brush(c,path,mapMode?Gas.types[kind].color:Gas.types[kind].map);
  brush(c,q.pressure,null,'#ffdb91',2.6);
  brush(c,q.sky,'#93b6ac');
  if(q.air)brush(c,q.air,mapMode?'#65ffd3':'#36b49c');
  brush(c,q.earth,mapMode&&w.landing?'#4b4652':'#956c4d','#503933',2.4);
  if(q.ice)brush(c,q.ice,'#bff8ff','#67bde7',2.4);
  if(q.insulated)brush(c,q.insulated,'#7adcd9','#164557',2.4);
  for(const [key,path] of q.liquids)brush(c,path,Liquid.types[key].map);
  let ridge=new Path2D(),started=false;
  for(let x=x0;x<x1;x++){
   let y=w.surface[x];
   if(!s.seen[y*w.w+x]||!block(x,y)){started=false;continue}
   if(!started)ridge.moveTo(x*16,y*16);else ridge.lineTo(x*16,y*16);
   ridge.lineTo(x*16+16,y*16);started=true
  }
  brush(c,ridge,null,'#72833d',8);
  const ores={3:'#332638',4:'#ffab5b',5:'#6ce5d8',8:'#ffe782'};
  for(let x=x0;x<x1;x++)for(let y=y0;y<y1;y++){
   let i=y*w.w+x;
   if(s.seen[i]&&ores[w.tiles[i]])ellipse(c,x*16+8,y*16+8,6.7,5.3,ores[w.tiles[i]],-.48)
  }
  for(let o of w.props)if(o.kind==='tree'&&o.x>=x0&&o.x<x1&&s.seen[o.y*w.w+o.x]&&!(o.ready>s.elapsed)){
   c.save();c.translate(o.x*16+8,(o.y+1)*16);
   brush(c,'M0 -52L-14 -26L-8 -28L-19 -10L-3 -13L-2 0L2 0L3 -13L19 -10L8 -28L14 -26Z','#285745','#25372b',1.2);c.restore()
  }
 }
 c.restore();
 let e=full?4.6:6;
 function mark(x,y,color,r,flag=false){
  let a=u+(x+.5)*z,b=v+(y+.5)*z;
  if(flag){
   c.save();c.translate(a,b);c.scale(r/3,r/3);
   brush(c,'M0 4L0 -9L12 -7L8 -4L12 -1L0 -2Z',color,'#221824',1.2);c.restore()
  }else ellipse(c,a,b,r,r,color,0,'#241e28',1.44)
 }
 for(let b of s.buildings){
  if(b.kind==='cooler'&&s.seen[b.y*w.w+b.x])mark(b.x,b.y,b.active?'#b7ffff':'#87a7bf',e*.6);
  else if(thermal&&s.seen[b.y*w.w+b.x]&&['collector','radiator','turbine'].includes(b.kind))
   mark(b.x,b.y,b.kind==='collector'?'#ff7954':b.kind==='radiator'?'#ffd381':'#7ff6e9',e*.6);
  else if(['camp','vent','ladder','torch','beacon'].includes(b.kind))mark(b.x,b.y,b.kind==='camp'?'#ffb33d':b.kind==='vent'?'#71f4dc':'#e9ca91',b.kind==='camp'?e:1.9,b.kind==='camp')
 }
 if(w.landing)for(const {i,color} of Orbit.lineAlerts.values())mark(i%w.w,floor(i/w.w),color,full?3.7:2.3);
 if(w.wildlife&&(full||ColonyUI.probing)){
  for(const a of w.wildlife)if(s.seen[a.y*w.w+a.x])mark(a.x,a.y,'#f6bd83',full?3:2)
 }
 if(w.landing)for(const {x,y} of w.springs)if(s.seen[y*w.w+x]){
  c.save();c.translate(u+(x+.5)*z,v+(y+.5)*z);c.scale(e,e);
  brush(c,'M0 -1.3L1 0L0 1.3L-1 0Z','#89ffde','#112935',.32);c.restore()
 }
 for(let o of w.props)if(o.kind==='relic'&&(s.gear.compass||s.seen[o.y*w.w+o.x])||o.kind==='chest')mark(o.x,o.y,o.kind==='relic'?'#e5a1ff':'#ffdf80',e);
 for(let m of s.mobs)if(visible.has(floor(m.y-.5)*w.w+floor(m.x)))mark(m.x,m.y-1,'#ff645b',e-1);
 for(let a of s.colony.crew)mark(a.x,a.y,'#99ffe1',e*.79);
 if(s.pin)mark(s.pin.x,s.pin.y,'#fc8ab2',e,true);
 c.translate(u+p.x*z,v+(p.y-.6)*z);c.scale(e/4,e/4);
 ellipse(c,0,0,8.6,8.6,'#16273568',0,'#fffade',1.4);
 brush(c,'M0 -7L5.8 5L0 2.9L-5.8 5Z','#fffbde','#182332',1);c.restore()
}
