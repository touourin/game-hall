// Render normal wiring behind furniture, or call after the water/duct pass
// when the electrical overlay is selected. R and B are exclusive cell bounds.
function drawWires(c,L,R,T,B) {
  if(!w.landing)return;
  const focus=ColonyUI.electrical();
  if(!focus&&!w.wires)return;
  const W=w.w, wires=w.wires||{}, trips=w.trips||{}, time=s.elapsed||0;
  const visibleCell=i=>s.seen[i]&&i%W>=L-1&&i%W<=R&&i>=(T-1)*W&&i<(B+1)*W;
  const ports=new Map(), notes=new Map(), cells=[];
  const dirs=[1,-1,W,-W];
  if(focus)for(const b of s.buildings){
    const i=b.y*W+b.x;
    if(visibleCell(i)&&Power.device(b))ports.set(i,b)
  }
  const empty={}, circuit=i=>w.circuits?.[w.powerNet?.[i]]||empty;
  const shade='#24192c', edge='#27182b';
  const scale=focus?1:.69;
  // A low cable tray leaves the tile centre free for overlapping fluid lines.
  const X=i=>px(i%W+(focus?.5:.36)), Y=i=>py(Math.floor(i/W)+(focus?.69:.75));
  const palette=[
    ['#af8c60','#946045'], // no supply
    ['#ffda4a','#ff963b'], // live
    ['#ff6c56','#ff574a']  // tripped
  ];
  const state=(i,net)=>trips[i]||net.tripped?2:net.live?1:0;
  const pathGroups=[];
  const glints=new Path2D(),flecks=new Path2D();
  const join=(p,x,y,u,v)=>{p.moveTo(x,y);p.lineTo(u,v)};
  // Show one warning per circuit. Prefer a clear span near the middle of
  // the visible run, so the badge stays in frame as the camera moves.
  function warn(i,x,y,status) {
    if(x<0||x>cw||y<0||y>ch)return;
    const key=w.powerNet?.[i]??i;
    const score=Math.abs(x-cw/2)+Math.abs(y-ch/2)+(ports.has(i)?cw:0)+(y<20?ch:0);
    if(!notes.has(key)||score<notes.get(key).score)notes.set(key,{x,y,status,score})
  }
  function wireCell(i) {
    const net=circuit(i),status=state(i,net),heavy=wires[i]===2;
    const x=X(i),y=Y(i),p=pathGroups[status*2+Number(heavy)]??=new Path2D();
    let count=0,sum=0;
    for(const d of dirs){
      const next=i+d;
      if(!s.seen[next]||Math.abs(next%W-i%W)>1||!wires[next])continue;
      // Two half-spans permit transitions between regular and double-core wire.
      const span=8;
      const dx=Math.abs(d)===1?d:0,dy=dx?0:d/W;
      join(p,x,y,x+dx*span,y+dy*span);
      count++;sum+=d;
      if(status!==1||!(net.generated>0||net.draw>0))continue;
      // A pulse on each half-span signals current without implying direction.
      const a=(time*(1.5+Math.min(.9,(net.load||0)/(net.limit||1)))+i*.381966)%1;
      if(a>.52)continue;
      const pos=a*span*1.86,trail=Math.min(span,pos+1.75*scale);
      join(glints,x+dx*pos,y+dy*pos,x+dx*trail,y+dy*trail)
    }
    if(!count)join(p,x-2.5,y,x+2.5,y);
    const hub=count!==2||sum!==0||ports.has(i);
    if(hub)cells.push({x,y,heavy,status});
    if(status===0&&focus)join(flecks,x-.5,y,x+.5,y);
    if(status===2||focus&&status===0&&net.load>0&&!ports.get(i)?.overheated)warn(i,x,y,status)
  }
  for(const key in wires){
    const i=Number(key);
    if(visibleCell(i))wireCell(i)
  }
  if(!ports.size&&!pathGroups.length)return;
  c.save();c.lineJoin=c.lineCap='round';
  const alpha=c.globalAlpha;
  const stroke=(p,col,width)=>{c.lineWidth=width;c.strokeStyle=col;c.stroke(p)};
  const circle=(x,y,r,col,border,width=.65)=>{
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=col;c.fill();
    if(border){c.lineWidth=width;c.strokeStyle=border;c.stroke()}
  };
  const box=(x,y,width,height,r,color,border)=>{
    c.beginPath();c.roundRect(x,y,width,height,r);c.fillStyle=color;c.fill();
    if(border){c.strokeStyle=border;c.lineWidth=.64;c.stroke()}
  };
  if(!focus)c.globalAlpha=alpha*.76;
  // Batch strokes by current state, preserving an unbroken contour at corners.
  for(let n=0;n<6;n++)if(pathGroups[n])stroke(pathGroups[n],edge,(n%2?5.7:3.95)*scale);
  for(let n=0;n<6;n++)if(pathGroups[n]){
    const p=pathGroups[n],k=n>>1,h=n%2;
    stroke(p,palette[k][h],(h?4.02:2.34)*scale);
    if(h)stroke(p,shade,1.05*scale);
    else if(k===1)stroke(p,'#fff6af',.61*scale)
  }
  stroke(flecks,shade,1.1);stroke(glints,'#fffcdb',1.23*scale);
  for(const {x,y,heavy,status} of cells){
    const r=scale*(heavy?3.22:2.55);
    circle(x,y,r,palette[status][+heavy],edge,.84*scale);
    circle(x,y,r*.51,status===1?'#ffffd0':shade,shade,.41*scale)
    if(focus)circle(x-r*.46,y-r*.55,r*.16,'#fff2be')
  }
  c.globalAlpha=alpha;
  const batteries=[];
  if(focus)for(const [i,b] of ports){
    const x=X(i),y=Y(i),net=circuit(i),status=state(i,net);
    const linked=!!wires[i];
    const color=status===2?'#ff7461':status===1?'#ffdf56':'#ceb393';
    if(!linked){
      c.setLineDash([1.8,1.5]);circle(x,y,3.38,shade,'#e5deca',.73);c.setLineDash([])
    }else circle(x,y,3.47,shade,color,.92);
    const bolt=new Path2D();
    bolt.moveTo(x-.12,y-2.48);bolt.lineTo(x+1.61,y-2.48);
    bolt.lineTo(x+.39,y-.52);bolt.lineTo(x+1.74,y-.52);
    bolt.lineTo(x-1.3,y+2.57);bolt.lineTo(x-.39,y+.48);bolt.lineTo(x-1.72,y+.48);
    bolt.closePath();c.fillStyle=color;c.fill(bolt);
    if(b.kind==='battery')batteries.push({x,y:py(b.y)-17,charge:b.charge||0,capacity:Power.capacity([b])});
    if(!status&&!b.overheated&&!b.off&&!b.closed&&Power.electrical(b)&&(!linked||b.state==='power'))warn(i,x,y,0)
  }
  // Use world coordinates for placement but keep captions legible at survey zoom.
  const textSize=Math.min(9,Math.max(4.3,11/Math.max(.4,artScale)));
  const occupied=[];
  function badge(x,y,text,tint,battery=-1) {
    const f=textSize,h=f*1.48,bar=battery>=0;
    const width=c.measureText(text).width+(bar?2.14:1.82)*f;
    const center=Math.min(cw-width/2-1,Math.max(width/2+1,x));
    if(x<0||x>cw||y<0||y>ch)return;
    const v=y-h*.5;
    if(occupied.some(q=>Math.abs(center-q.x)<(width+q.w)/2+1&&Math.abs(v-q.v)<h+1))return;
    occupied.push({x:center,v,w:width});
    const l=center-width*.5;
    box(l,v,width,h,h*.26,'#201928ef',tint);
    if(bar){
      box(l+f*.35,y-f*.32,f*1.09,f*.64,.51,'#272432',tint);
      c.fillStyle=tint;
      c.fillRect(l+f*1.46,y-f*.15,f*.16,f*.3);
      if(battery>0)c.fillRect(l+f*.46,y-f*.21,f*.88*battery,f*.42)
    }else{
      circle(l+f*.76,y,f*.45,tint);
      c.strokeStyle=shade;c.lineWidth=f*.17;
      c.beginPath();c.moveTo(l+f*.76,y-f*.23);c.lineTo(l+f*.76,y+.02*f);c.stroke();
      circle(l+f*.76,y+f*.22,f*.09,shade)
    }
    c.fillStyle=tint;c.fillText(text,l+(bar?1.84:1.48)*f,y+.03*f)
  }
  c.font='bold '+textSize+'px "PingFang SC",sans-serif';
  c.textBaseline='middle';c.textAlign='left';
  for(const {x,y,status} of notes.values()){
    const tripped=status===2,tint=tripped?'#ff8971':'#ffcd76';
    if(tripped){
      circle(x,y,3.2+.34*Math.sin(time*5),shade,tint,.87);
      c.beginPath();c.moveTo(x-1.2,y+1.2);c.lineTo(x+1.2,y-1.2);
      c.strokeStyle=tint;c.lineWidth=1.1;c.stroke()
    }
    if(focus){
      const d=5+textSize*.78;
      badge(x,y<d+textSize?y+d:y-d,tripped?'跳闸':'缺电',tint)
    }
  }
  for(const {x,y,charge,capacity} of batteries){
    const ratio=Math.min(1,Math.max(0,charge/capacity));
    badge(x,y,Math.floor(charge+1e-7)+' kJ',ratio>.25?'#a4ffcc':'#ffbd65',ratio)
  }
  c.restore()
}
