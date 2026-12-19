// Room membership is independent of air and motion. A door partitions floor
// space in this scan without changing the geology or the worker graph.
(() => {
  'use strict';
  const types = {
    dorm:   ['寝室','休息 +60%','#614355','#ae6754','#733e42','#ffc390'],
    garden: ['花园','生长 +50%','#294645','#6e8558','#345652','#cdee87'],
    shop:   ['工坊','施工 +30%','#333646','#557078','#3a3c52','#9eeedb'],
    dining: ['餐室','饱食 +25%','#6d3e42','#bb6e45','#763f32','#ffbc6e'],
    empty:  ['空房','暂无加成','#47343d','#816151','#503d40','#f2cd96']
  };
  const use={bed:'dorm',farm:'garden',bench:'shop',desk:'shop',kitchen:'dining'};
  const priority=['dorm','garden','shop','dining','empty'];
  let width=0,height=0, ids, list=[], plans=[];
  function at(x,y) {
    if(!(x>=0 && x<width && y>=0 && y<height))return null;
    return list[ids[Math.floor(y)*width+Math.floor(x)]-1] || null;
  }
  function benefit(x,y) {
    const room=at(x,y);
    return room && !room.flooded && room.kind!=='empty' ? room.kind : null;
  }
  // A pocket of water below a dry floor is harmless. Pause the room bonus
  // when a fixture or at least half the floor reaches the 5/8 wet threshold.
  function flood(world) {
    const {water,tiles}=world;
    for(const {room,cells} of plans) {
      let volume=0,floor=0,wetFloor=0;
      for(const i of cells) {
        const depth=Math.max(0,Math.min(8,water?.[i]||0));
        volume+=depth;
        if(tiles[i+width]) {
          floor++;
          if(depth>=5)wetFloor++;
        }
      }
      room.fill=Math.round(volume*100/(8*room.area));
      room.flooded=volume>0 && ((floor>0 && wetFloor*2>=floor) || room.items.some(b=>
        b.kind!=='ladder' && b.kind!=='pump' && b.kind!=='outlet' && water[b.y*width+b.x]>=5
      ));
      room.bonus=room.flooded ? (room.kind==='empty'?'积水':'积水 · 加成暂停') : types[room.kind][1];
    }
  }
  function scan(world, buildings=[]) {
    const {w,h,tiles}=world,n=w*h;
    width=w;height=h;list=[];plans=[];
    ids=new Uint16Array(n);
    const seen=new Uint8Array(n), queue=new Int32Array(n);
    for(const b of buildings){
      if(b.kind!=='door' || b.x<0 || b.y<0 || b.x>=w || b.y>=h) continue;
      const i=b.y*w+b.x;
      seen[i]=2;
      if(b.y>0) seen[i-w]=2;
    }
    let tail, built;
    function visit(j) {
      if(tiles[j]===9 || seen[j]===2) built=true;
      if(tiles[j] || seen[j]) return;
      seen[j]=1;
      queue[tail++]=j;
    }
    for(let i=0;i<n;i++) {
      if(tiles[i] || seen[i]) continue;
      tail=0;built=false;
      let outside=false;
      visit(i);
      for(let k=0;k<tail;k++){
        const j=queue[k], x=j%w;
        if(x===0 || x===w-1 || j<w || j>=n-w) outside=true;
        if(x>0) visit(j-1);
        if(x<w-1) visit(j+1);
        if(j>=w) visit(j-w);
        if(j<n-w) visit(j+w);
      }
      if(outside || tail<4 || tail>128) continue;
      let left=w,right=0,bottom=0,top=Math.floor(i/w);
      const cells=queue.slice(0,tail);
      for(const j of cells) {
        ids[j]=list.length+1;
        left=Math.min(left,j%w);
        right=Math.max(right,j%w);
        bottom=Math.max(bottom,Math.floor(j/w));
      }
      // Anchor the label in the widest ceiling span, including L-shaped rooms.
      let x=left, span=0, run=0;
      for(let u=left;u<=right;u++) {
        if(ids[top*w+u]!==list.length+1){run=0;continue}
        if(++run>span) {span=run;x=u+1-run/2}
      }
      const room={kind:'empty',area:tail,x,y:top+.56,built,items:[]};
      list.push(room);
      plans.push({room,cells,left,top,w:(right-left+1)*16,h:(bottom-top+1)*16});
    }
    for(const b of buildings){
      if(b.kind==='door')continue;
      const room=at(b.x,b.y);
      if(!room)continue;
      room.items.push(b);
      room.built=true;
      const kind=use[b.kind];
      if(kind && priority.indexOf(kind)<priority.indexOf(room.kind))room.kind=kind;
    }
    for(const room of list)room.name=types[room.kind][0];
    for(const plan of plans)plan.tiles=tiles;
    flood(world);
    return list;
  }

  // Build paths lazily, only for visible, inhabited spaces. Insets preserve
  // the wall illustrator's continuous contour and the turf under a house.
  const motifs={
    dorm:'M1 -2.7Q-3.2 -.2 2.2 1.6C-.7 4.5-4.8 -.7 1 -2.7ZM2.3 -2l.4 .85 .8 .29-.8 .29-.4 .81-.32-.83-.7-.26 .72-.32Z',
    garden:'M-.2 3Q-.3 .2-3.4-.4Q-.48-.98 0 1.7Q.6-.97 3.24-.73Q.34 .3 .2 3ZM.1 0Q-2.3-1.9 .03-3.4Q2.18-1.6 .1 0Z',
    shop:'M0 -3.2L2.85 0 0 3.2-2.85 0ZM0-2L-1.65 0 0 2 1.65 0Z',
    dining:'M-.1 3Q-1.8 2.1-2.1 .7Q-.17 1-.1 3M.1 3Q.1 1 2.2 .7Q2 2 .1 3M-.1 1Q-2 .3-2.05-1.4Q0-.8-.1 1M.1 1Q.03-.7 2.13-1.4Q2-0.03 .1 1M0-.8Q-1.8-2.25 0-3.3Q1.66-2.3 0-.8',
    empty:'M0 -2.5Q0 0 2.2 0Q0 0 0 2.5Q0 0-2.2 0Q0 0 0-2.5Z'
  };
  function trace(p) {
    const rim=new Path2D(), clip=new Path2D(), beams=new Path2D(), glints=new Path2D(),
      dark=new Path2D(), pins=new Path2D(), stripes=new Path2D(), motif=new Path2D(),
      moulding=new Path2D(), stamp=new Path2D(motifs[p.room.kind]);
    function line(path,x,y,u,v) {path.moveTo(x,y);path.lineTo(u,v)}
    for(const j of p.cells) {
      const x=(j%width-p.left)*16,y=(Math.floor(j/width)-p.top)*16;
      const l=ids[j-1]!==ids[j],r=ids[j+1]!==ids[j],a=ids[j-width]!==ids[j],b=ids[j+width]!==ids[j];
      const L=x+(l?1.08:0), R=x+16-(r?1.08:0), T=y+(a?1.12:0),
        B=y+16-(b?(p.tiles[j+width]===10?3.6:1.06):0);
      clip.roundRect(L,T,R-L,B-T,[l&&a?2:0,r&&a?2:0,r&&b?2:0,l&&b?2:0]);
      for(let u=x+.12;u<x+16;u+=8)line(stripes,u,T,u,B);
      motif.addPath(stamp,{e:x+8,f:y+8});
      if(!a)motif.addPath(stamp,{e:x+3.9,f:y,a:.45,d:.45});
      for(const side of [-1,1]){
        if(side===-1?!l:!r) continue;
        const edge=side>0?R:L, u=edge-side*1.19;
        line(rim,edge,T,edge,B);
        line(beams,u,T,u,B);
        line(glints,u-side*.68,T,u-side*.68,B);
        if(a){
          line(beams,u,T+7.52,u-side*6.44,T+1.29);
          line(glints,u,T+8,u-side*5.64,T+2.5);
        }
      }
      if(a){
        line(rim,L,T,R,T);
        line(beams,L,T+1.16,R,T+1.16);
        line(glints,L,T+2.08,R,T+2.08);
        line(dark,L+3,T+.78,R-1,T+.54);
      }
      if(b){
        line(rim,L,B,R,B);
        line(moulding,L,B-6.7,R,B-6.7);
        line(beams,L,B-1.33,R,B-1.33);
        line(glints,L,B-2.35,R,B-2.35);
        line(glints,L,B-7.16,R,B-7.16);
        line(dark,L+2,B-1.3,R-3,B-1.04);
        for(const dx of [3.9,11.9])line(dark,x+dx,B-6.12,x+dx+.34,B-2.8);
      }
      if(a||b){
        const v=a?T+1.17:B-1.22;
        pins.moveTo(L+2.8,v);
        pins.arc(L+2.43,v,.37,0,Math.PI*2);
      }
    }
    return {rim,clip,beams,glints,dark,pins,stripes,motif,moulding};
  }
  function paint(c,px,py,t=0,show=false) {
    const m=c.getTransform(), viewW=c.canvas.width/m.a,viewH=c.canvas.height/m.d;
    for(const p of plans) {
      if(!p.room.built)continue;
      const x=px(p.left),y=py(p.top);
      if(x>viewW||y>viewH||x+p.w<0||y+p.h<0)continue;
      const art=p.art||(p.art=trace(p)),colors=types[p.room.kind],wet=p.room.flooded;
      const line=(path,w,col)=>{c.strokeStyle=col;c.lineWidth=w;c.stroke(path)};
      const wash=(path,col)=>{c.fillStyle=col;c.fill(path)};
      c.save();
      c.translate(x,y);c.lineJoin='round';c.lineCap='round';
      c.clip(art.clip);
      const paper=c.createLinearGradient(0,0,0,p.h);
      paper.addColorStop(0,colors[2]);paper.addColorStop(.46,colors[3]);paper.addColorStop(1,colors[4]);
      wash(art.clip,paper);
      line(art.stripes,1.56,'#38153114');line(art.stripes,.25,'#ffe7af28');
      wash(art.motif,wet?'#bcf0ff36':'#ffe3a23d');
      const cx=p.w*.47,cy=p.h*.38;
      const glow=c.createRadialGradient(cx,cy,0,cx,cy,Math.max(12,Math.min(76,p.w*.72)));
      glow.addColorStop(0,wet?'#8fe4fa42':'#ffd57935');glow.addColorStop(1,'#ffbd4e00');wash(art.clip,glow);
      // Cool reflected light on the back wall only. The water renderer
      // draws the actual waterline in front of the furniture.
      if(wet) {
        const reflection=c.createLinearGradient(0,0,p.w*.22,p.h);
        reflection.addColorStop(0,'#142f534b');
        reflection.addColorStop(.45+.08*Math.sin(t*1.9+p.left),'#368ea583');
        reflection.addColorStop(1,'#0b3058b5');
        wash(art.clip,reflection);
      }
      line(art.rim,13,'#20132d29');line(art.rim,8,'#321b283d');
      line(art.moulding,2.08,'#3e2229');line(art.moulding,1.28,'#9d5a39');
      line(art.beams,3.8,'#2e1b27');line(art.beams,2.72,'#714032');
      line(art.glints,.51,'#d29458');line(art.dark,.43,'#44232a');wash(art.pins,'#f7c570');
      if(show){
        c.globalAlpha*=.42+.09*Math.sin(t*2.8);
        line(art.rim,1.9,wet?'#87edff':colors[5]);
      }
      c.restore();
    }
  }
  window.Habitat={scan,at,rooms:()=>list,paint,flood,benefit};
})();
