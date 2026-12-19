// Ink-and-wash artwork. Physics stays in cells, all figures and scenery are in continuous world coordinates.
const Landscape = (() => {
 const art = {};
 for(const [name,src] of Object.entries(plates)){
  const img=art[name]=new Image();
  img.src=src;
 }
 const surface=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
 const rng=s=>()=>((s=Math.imul(1664525,s)+1013904223|0)>>>0)/4294967296;
 const noise=(x,y)=>{let a=Math.imul(x+7,1597334677)^Math.imul(y+43,3812015801);a=Math.imul(a^(a>>>16),0x45d9f3b);return ((a^(a>>>16))>>>0)/4294967296};
 function gradient(c,y,h,colors){
  let g=c.createLinearGradient(0,y,0,y+h);
  colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));return g
 }
 function rect(c,f,x,y,w,h){c.fillStyle=f;c.fillRect(x,y,w,h)}
 function ellipse(c,x,y,a,b,f,angle=0,stroke,line=.42){
  c.beginPath();c.ellipse(x,y,a,b,angle,0,Math.PI*2);c.fillStyle=f;c.fill();
  if(stroke){c.lineWidth=line;c.strokeStyle=stroke;c.stroke()}
 }
 function brush(c,path,fill,stroke,width=.48){
  const d=typeof path==='string'?new Path2D(path):path;
  if(fill){c.fillStyle=fill;c.fill(d)}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke(d)}
 }
 function mirror(c,img,u,v,width,height,flipX=false,flipY=false,sy=0,sh=img.height){
  if(!img.naturalWidth)return;
  c.save();c.translate(u+(flipX?width:0),v+(flipY?height:0));c.scale(flipX?-1:1,flipY?-1:1);
  c.drawImage(img,0,sy,img.width,sh,0,0,width+.1,height+.1);c.restore()
 }
 function menu(c,W,H,t){
  let img=art.title;
  if(!img.naturalWidth){rect(c,'#192d2d',0,0,W,H);return}
  const z=Math.max(W/img.width,H/img.height),w=img.width*z,h=img.height*z;
  const portrait=W/H<.9;
  let x=portrait?W*.53-w*.682:Math.min(0,(W-w)*.43);
  c.drawImage(img,Math.max(W-w,x),(H-h)*.5,w,h);
 }
 function sky(c,W,H,base,cx,t,night,dusk){
  let img=art.valley, h=Math.max(H*.78,W*.45),dw=h*2.4;
  let start=(W-dw)*.47-(cx+W/2-1800)*.095, y=(base-H*.56)*.275-H*.055;
  rect(c,gradient(c,0,H,['#7fbeb6','#ffe8ac','#254c4a']),0,0,W,H);
  if(img.naturalWidth){
   if(y>0)rect(c,gradient(c,0,y,['#5796a1','#91c7ba']),0,0,W,y+1);
   for(let i=-1;i<=1;i++)if(start+dw*i<W&&start+dw*(i+1)>0){
    mirror(c,img,start+dw*i,y,dw,h,!!i);
    if(y+h<H)mirror(c,img,start+dw*i,y+h,dw,H-y-h,!!i,false,img.height-2,2)
   }
   if(y>0)rect(c,gradient(c,y,24,['#91c7ba','#91c7ba00']),0,y,W,24)
  }
  rect(c,gradient(c,y+h*.67,h*.37,['#16555600','#19444474','#153539e0']),0,0,W,H);
  if(dusk)rect(c,'rgba(255,113,50,'+dusk*.29+')',0,0,W,H);
  if(night>0){
   rect(c,'rgba(8,21,61,'+night*.82+')',0,0,W,H);
   c.globalAlpha=night;
   for(let i=0;i<80;i++)ellipse(c,noise(i,51)*W,noise(i,77)*Math.max(H*.27,y+h*.3),.24+.13*Math.sin(t+i),.32,'#fff0be');
   c.globalAlpha=1
  }
  if(night<.75){
   for(let i=0;i<6;i++){
    let bx=W+24-((t*7.5+i*13+W*.215)%(W+52)),by=H*.15+Math.sin(i)*5+Math.sin(t*.7+i)*2+11;
    let wing=Math.sin(t*6+i)*1.9-.35;
    c.save();c.translate(bx,by);c.scale(.6+noise(i,9)*.46,.85);
    brush(c,'M-4 '+wing+' Q-1.8 '+(wing-1.4)+' 0 0 Q1.2 '+(wing-1.1)+' 4 '+(wing+.5)+' Q1 '+wing+' 0 1 Q-1 '+wing+' -4 '+wing,'#453630');c.restore()
   }
  }
 }
 function cavern(c,W,H,cx,cy,x0,x1){
  let y0=16*w.surface[x0]-cy;
  c.save();c.beginPath();c.moveTo(16*x0-cx,H);c.lineTo(16*x0-cx,y0);
  for(let x=x0;x<x1;x++){
   let y=w.surface[x];while(y<32&&!block(x,y)&&!w.water[y*w.w+x])y++;
   let v=16*y-cy,u=16*x-cx;
   c.lineTo(u,v);c.lineTo(u+16,v)
  }
  c.lineTo(16*x1-cx,H);c.closePath();c.clip();
  rect(c,gradient(c,16*21-cy,1460,['#31242a','#153744','#1c2b42','#1b1b31','#482634']),0,0,W,H);
  const plate=art.cave,z=Math.max(W*1.3,H*2.24);
  if(plate.naturalWidth){
   let h=z*plate.height/plate.width;
   let y=(H-h)*.5+Math.sin(cy*.002)*h*.045;
   c.globalAlpha=.68;
   mirror(c,plate,(W-z)*(.5+Math.sin(cx*.002)*.24),y,z,h);
   c.globalAlpha=1
  }
  rect(c,gradient(c,16*20-cy,1200,['#180d1b80','#0b162613','#00394e33','#00193322','#170b2533','#731c193e']),0,0,W,H);
  c.restore()
 }
 // The three crowns share one transparent illustration sheet. Contours select a single tree at a time.
 const woods=[
  [266,645,'M0 0H662V305L645 375L650 484L615 532L623 646L596 887H0Z'],
  [895,575,'M662 0H1167L1164 338L1212 455L1211 580L1180 887H596L623 646L615 532L650 484L645 375L662 305Z'],
  [1409,596,'M1167 0H1774V887H1180L1211 580L1212 455L1164 338Z']
 ];
 function drawTree(c,u,v,k,sz){
  let img=art.trees;
  if(!img.naturalWidth)return;
  let type=(k%7===0)?2:(k%3===0||k%3===1?0:1);
  let [anchor,width,clip]=woods[type],h=(type===1?144:119)*sz;
  c.save();c.translate(u,v+3.8);c.scale(k%2?-1:1,1);
  c.scale(h/887*(type===1?.86:1),h/887);
  c.translate(-anchor,-884);c.clip(new Path2D(clip));c.drawImage(img,0,0);c.restore()
 }
 function stump(c,x,y){
  c.save();c.translate(x,y);
  brush(c,'M-9 0 Q-4 -1 -4.8 -6 L4.6 -6 Q4.5 -1 9 .4 L4.2 0 5 1 -1 .2 -6 1 -5 -.4Z','#804325','#27181c',.85);
  brush(c,'M-4 -5Q-3 -1.5 -5 0M2 -4L3.2 -.5M-.8 -4L-1 -.7',null,'#c48d52',.74);
  ellipse(c,0,-5.8,5,1.72,'#e8b76b',-.09,'#392425',.7);ellipse(c,.1,-5.82,2.9,.79,'#efc581',-.08,'#a8582f',.32);c.restore()
 }
 // Trace the exterior of connected terrain just once per edit. Adjacent blocks share a painting
 // and a winding silhouette. Concave and convex turns are rounded separately.
 function outline(left,top,right,bottom,predicate=block){
  const edges=new Map(),dirs=[[1,0],[0,1],[-1,0],[0,-1]],path=new Path2D();
  const inside=(x,y)=>x>=left&&x<right&&y>=top&&y<bottom&&predicate(x,y);
  function add(x,y,d){let k=y*512+x;let a=edges.get(k);if(!a)edges.set(k,a=[]);a.push(d)}
  for(let y=top;y<bottom;y++)for(let x=left;x<right;x++)if(inside(x,y)){
   if(!inside(x,y-1))add(x,y,0);
   if(!inside(x+1,y))add(x+1,y,1);
   if(!inside(x,y+1))add(x+1,y+1,2);
   if(!inside(x-1,y))add(x,y+1,3)
  }
  while(edges.size){
   let start=edges.keys().next().value,k=start,points=[],last=0;
   do{
    let arr=edges.get(k),d=arr.includes((last+1)%4)?(last+1)%4:arr[0];
    arr.splice(arr.indexOf(d),1);if(!arr.length)edges.delete(k);
    let x=k%512,y=Math.floor(k/512),[a,b]=dirs[d];
    points.push([x*16,y*16,d]);last=d;k+=a+b*512;
   }while(k!==start&&edges.has(k));
   for(let i=0;i<points.length;i++){
    let [x,y,d]=points[i],[dx,dy]=dirs[d],prev=points[(i+points.length-1)%points.length][2],[ax,ay]=dirs[prev];
    let jitter=noise(x,y)*1.55-.78,twist=noise(y+21,x)*1.4-.7;
    if(!i)path.moveTo(x-ax*8,y-ay*8);
    path.quadraticCurveTo(x-ax*5-ay*twist,y-ay*5+ax*twist,x-ax*3.45,y-ay*3.45);
    path.quadraticCurveTo(x+twist,y+jitter,x+dx*3.45,y+dy*3.45);
    path.quadraticCurveTo(x+dx*6-dy*jitter,y+dy*6+dx*jitter,x+dx*8,y+dy*8)
   }
   path.closePath()
  }
  return path
 }
 function grass(c,x,y,a,b){
  let rand=rng((x*1823+y*199995)|0);
  let left=x*16+(a?1:-.5),right=(x+1)*16-(b?1:-.5),v=y*16;
  c.save();c.translate(0,v);
  for(let j=0;j<4;j++){
   let u=left+rand()*14,h=rand()*11+3;
   brush(c,'M'+u+' 2q-1 5 1 '+(h*.54)+'t-.5 '+(h*.51)+'q3 -3 1 -7L'+(u+1.8)+' 2Z',j%2?'#433720':'#553b23','#322520',.25)
  }
  let q=new Path2D();q.moveTo(left,0);q.lineTo(right,0);q.lineTo(right,4.2);
  for(let n=0;n<=8;n++){
   let u=right-(right-left)*n/8;q.quadraticCurveTo(u+.3,4+rand()*4,u,4.5+rand()*1.2)
  }
  q.lineTo(left,0);q.closePath();
  brush(c,q,'#435126','#30291e',.6);
  for(let n=0;n<27;n++){
   let u=left+(right-left)*rand(),dy=2.3+rand()*3.8;
   ellipse(c,u,dy,1.2+rand(),.7+rand(),'#384320');
   ellipse(c,u,dy-.6,.6+rand(),.6+rand(),rand()<.44?'#65712b':'#75872e')
  }
  c.lineWidth=3.7;c.strokeStyle='#8a9e36';c.beginPath();c.moveTo(left,.65);c.quadraticCurveTo(left+7,1.1,right,.65);c.stroke();
  for(let i=0;i<53;i++){
   let u=left+rand()*(right-left),h=rand()**3*5+1,slant=rand()*5-2.5,up=rand()*1.5;
   let path=new Path2D();path.moveTo(u,up+1);path.quadraticCurveTo(u,0,u+slant,-h);path.quadraticCurveTo(u+1,-h*.38,u+.69,up+1);
   brush(c,path,['#aec144','#687f25','#cecd4b','#505c22','#e5da67'][Math.floor(rand()*5)],'#44531b',.12)
  }
  for(let n=0;n<4;n++){
   let u=left+(right-left)*rand(),h=2.6+rand()*5;
   if(rand()>.24)continue;
   brush(c,'M'+u+' 1q-1 -2 0 -'+h,null,'#444e26',.36);
   for(let i=0;i<5;i++)ellipse(c,u+Math.sin(i*1.256)*.92,1-h+Math.cos(i*1.256)*.91,.86,.5,n%2?'#f7eebc':'#ffbf47',1.56-i*1.256);
   ellipse(c,u,1-h,.56,.59,'#ad5527')
  }
  c.restore()
 }
 function veins(c,x,y,id){
  const colors={
   3:['#141521','#23202b','#46505e','#92a1b5','#0d0c17'],
   4:['#572c22','#ae4723','#f18b44','#ffdd88','#6a3923'],
   5:['#124964','#248494','#53e0df','#e1ffec','#114c51'],
   8:['#703526','#ef9425','#ffce42','#fff5bd','#995e23']
  }[id];
  let r=rng(x*4567+y*127),cx=16*x+8,cy=16*y+8;
  c.save();c.translate(cx,cy);
  const [shade,mid,lit,spec,rim]=colors;
  for(let [a,b] of [[1,0],[-1,0],[0,1],[0,-1]])if(block(x+a,y+b)===id){
   let path='M0 0Q'+(a*3+1.5)+' '+(b*3+1.7)+' '+a*9+' '+b*9;
   brush(c,path,null,shade,1.7);brush(c,path,null,mid,.53)
  }
  for(let i=0;i<6;i++){
   c.save();
   let angle=r()*Math.PI*2;
   let rx=(i===5?0:Math.sin(angle)*5.5),ry=(i===5?0:Math.cos(angle)*5.5);
   c.translate(rx,ry);
   let size=i===5?1:.57+r()*.24;
   c.rotate(angle*.7);c.scale(size,size*(id===5?1.32:.93));
   brush(c,'M-4 1L-2 -3L1 -4L4 -1L3 3L-1 4Z',shade,'#251520',.84);
   brush(c,'M-3.5 .2L-2 -3L.9 -3.7L3.7 -1L.7 1.8L-1.4 1.7Z',mid);
   brush(c,'M-3.5 .2L-2 -3L.9 -3.7L1.4 -1L-1 .2Z',lit);
   brush(c,'M-.8 1L1.4 -1L3.5 -.8L2.4 1.9Z',rim);
   brush(c,'M-2.7 -1.9L-1.9 -3L.9 -3.6',null,spec,.65);
   brush(c,'M-1.7 1.8L1.4 -1L.9 -3.5',null,lit,.42);c.restore()
  }
  c.restore()
 }
 function wall(c,u,v){
  c.save();c.translate(u,v);
  for(let i=0;i<3;i++){
   let offset=i%2===0?8:5;
   for(let [x,ww] of [[0,offset],[offset,16-offset]]){
    let path=new Path2D();path.roundRect(x,i*5.33,ww,5.33,1.14);
    brush(c,path,i===2?'#826456':'#a07b62','#39292a',.66);
    brush(c,'M'+(x+1)+' '+(i*5.33+1.05)+'h'+(ww-2),null,'#e1bb88',.65);
    brush(c,'M'+(x+.7)+' '+(i*5.33+4.2)+'q3 -.65 '+(ww-1.8)+' -.4',null,'#593e39',.59)
   }
  }
  c.restore()
 }
 // A band of quilted insulation sits between riveted metal caps. Keep the
 // centre line clear enough that a conduit is legible on top of the block.
 function insulated(c,u,v){
  c.save();c.translate(u,v);
  const panel=new Path2D();panel.roundRect(.1,.14,15.8,15.75,1.57);
  brush(c,panel,gradient(c,0,16,['#677888','#293c52','#122939']),'#1f1b30',.75);
  const quilt=new Path2D();quilt.roundRect(.9,3,14.2,10,1.14);
  brush(c,quilt,gradient(c,3,10,['#2d6679','#86ded8','#4aadb4','#236376']),'#16243a',.55);
  brush(c,'M1 9L4 5L8 9L12 5L15 9M1 11L4 8L8 12L12 8L15 11',null,'#174955a6',.66);
  brush(c,'M1.3 8L4 4.4L8 8.3L12 4.4L14.7 8',null,'#d0fff3',.47);
  for(const y of [.37,12.39]){
   const cap=new Path2D();cap.roundRect(.37,y,15.26,3.22,.91);
   brush(c,cap,gradient(c,y,3.2,['#e0f4e3','#9bbac3','#546882']),'#272139',.46);
   for(const x of [2.54,13.46])ellipse(c,x,y+1.52,.79,.81,'#ffcc78',0,'#52353d',.46)
  }
  c.restore()
 }
 // Paint connected ice as one sheet. Cracks and inclusions cross cell edges,
 // but the clip keeps them inside the contour next to stone and open water.
 function glacier(c,left,top,right,bottom){
  const ice=outline(left,top,right,bottom,(x,y)=>block(x,y)===11);
  c.save();c.clip(ice);
  brush(c,ice,'#61add5');
  for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
   if(block(x,y)!==11)continue;
   c.save();c.translate(x*16,y*16);
   const r=rng(x*5591+y*12457),u=r()*13+1,v=r()*10+3;
   if(block(x,y-1)!==11){
    const shine=c.createRadialGradient(8,0,1,8,0,21);
    shine.addColorStop(0,'#e1fffee6');shine.addColorStop(1,'#96edff00');
    rect(c,shine,-13,-21,42,42)
   }
   c.translate(u,v);if(r()<.46)c.scale(-1,1);
   c.rotate(r()*1.1-.55);
   brush(c,'M-13 -6L0 0L-3 10L4 4L14 -15L1 -4Z',r()<.5?'#f3ffff38':'#19509329');
   brush(c,'M0 0L4 4L-3 10Z','#27629145');
   if(r()<.59){
    brush(c,'M-13 -6L0 0L-1 4L-3 10M0 0L1 -4L6 -8',null,'#285e9088',.58);
    brush(c,'M-9 -4.55L.25 -.24L1.42 -4.14L4 -6.35',null,'#e1ffffd4',.38)
   }
   for(let j=0;j<3;j++){
    const a=.28+.53*r();
    ellipse(c,6*r()-7,5*r()-3,a,a*.85,'#35739988',.2,'#efffff94',.26)
   }
   if(r()<.16)brush(c,'M0 -3Q.36 -.26 2.48 0Q.4 .26 0 3Q-.45 .22 -2.48 0Q-.34 -.25 0 -3Z','#f3ffff');
   c.restore()
  }
  brush(c,ice,null,'#31669391',4.1);
  brush(c,ice,null,'#cdfaff',1.87);
  c.restore();brush(c,ice,null,'#172e54',.51)
 }
 // A normal wall can be replaced by an insulated one between two frames.
 // Both have the same collision tile, so the art cache also tracks the lining.
 const material=i=>w.tiles[i]===9&&w.insulation?.[i]? -9:w.tiles[i];
 function drip(c,x,y){
  let r=rng(55177*x+631*y);
  let long=r()*1.7+.62;
  c.save();c.translate(x*16+8,(y+1)*16-.35);
  if(r()>.54){
   for(let j=0;j<4;j++){
    let dx=r()*14-7,len=r()*12;
    brush(c,'M'+(dx-2.2)+' 0l1.7 '+len+'l2.1 -'+len,'#5e4944','#211d22',.44);
    brush(c,'M'+(dx-1.6)+' .1l1.3 '+len*.7,null,'#bf9472',.56)
   }
  }else if(y<71){
   c.scale((r()<.5?1:-1)*(.58+r()*.55),.57+long*.52);
   const len=8+18*r(),a=r()*2;
   let lastX=-3;
   for(let j=0;j<len;j+=1.95){
    const u=-3+Math.sin(j*.35+a)*1.9;
    brush(c,'M'+lastX+' '+(j-.1)+'L'+u+' '+(j+2),null,'#142f2b',.68);
    if(j>0){
     c.save();c.translate(u,j+.7);c.rotate(Math.sin(a+j)*.35);c.scale(j%3.9>1?-1:1,.78+r()*.65);
     brush(c,'M0 0Q2.5 -.7 3.5 3.2Q1 3.4 0 0Z',r()<.42?'#58aa85':'#407967','#193634',.36);
     brush(c,'M.2 .2Q1.4 .7 2.2 2',null,'#9fce8a',.23);c.restore()
    }
    lastX=u
   }
  }
  c.restore()
 }
 let cache;
 function ground(c,left,top,right,bottom,cam,scale){
  const quality=Math.min(6,Math.max(2,Math.ceil(scale)));
  if(!cache||cache.world!==w||cache.left>left||cache.right<right||cache.top>top||cache.bottom<bottom||cache.quality!==quality||!cache.img.width||cache.pending){
   cache=drawEarth(Math.max(0,left-4),Math.max(0,top-4),Math.min(w.w,right+4),Math.min(w.h,bottom+4),quality)
  }else{
   let i=0;
   for(let y=cache.top;y<cache.bottom;y++)for(let x=cache.left;x<cache.right;x++){
    if(material(y*w.w+x)!==cache.values[i++]){
     cache=drawEarth(cache.left,cache.top,cache.right,cache.bottom,quality);
     y=cache.bottom;break
    }
   }
  }
  c.drawImage(cache.img,cache.left*16-cam.x,cache.top*16-cam.y,cache.img.width/quality,cache.img.height/quality)
 }
 function drawEarth(left,top,right,bottom,quality){
  let img=surface((right-left)*16*quality,(bottom-top)*16*quality),c=img.getContext('2d');
  let X=left*16,Y=top*16,W=(right-left)*16,H=(bottom-top)*16,values=[];
  c.setTransform(quality,0,0,quality,-X*quality,-Y*quality);c.lineCap='round';c.lineJoin='round';
  let rim=outline(left,top,right,bottom);
  c.save();c.clip(rim);
  rect(c,'#4e3837',X,Y,W,H);
  let tex=art.soil;
  if(tex.naturalWidth){
   for(let i=Math.floor((left+5)/26);i<=Math.floor((right+5)/26);i++){
    let xx=i*416-80;
    // Mirror across natural seams with the brown soil aligned to valley elevation.
    mirror(c,tex,xx,378,416,208,!!(i%2));
    mirror(c,tex,xx,170,416,208,!!(i%2),true,0,tex.height*.52);
    mirror(c,tex,xx,-38,416,208,!!(i%2),false,0,tex.height*.52);
    for(let y=586,n=0;y<bottom*16;y+=91,n++)if(y+91>Y)
     mirror(c,tex,xx,y,416,91,!!(i%2),!(n%2),tex.height*.56,tex.height*.44)
   }
  }
  rect(c,gradient(c,16*24,1200,['#2e1c2c0f','#1b192353','#39365e44','#004b5b36','#29263e55','#341b375e','#630d1964']),X,Y,W,H);
  brush(c,rim,null,'#100d1f61',6.5);brush(c,rim,null,'#2c1924a3',2.7);
  brush(c,rim,null,'#daab7cca',1.3);
  let frozen=false;
  for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
   let id=material(y*w.w+x);
   values.push(id);
   if(id===11)frozen=true;
   if(id===-9)insulated(c,x*16,y*16);
   else if(id===9)wall(c,x*16,y*16);
   if(id===3||id===4||id===5||id===8)veins(c,x,y,id)
  }
  if(frozen)glacier(c,left,top,right,bottom);
  c.restore();
  brush(c,rim,null,'#281b21',.74);
  for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
   let id=block(x,y);if(!id)continue;
   if(id===10&&!block(x,y-1))grass(c,x,y,!block(x-1,y),!block(x+1,y));
   else if(id!==9&&id!==11&&!block(x,y+1)&&noise(x,y)<.42)drip(c,x,y)
  }
  return {left,top,right,bottom,quality,values,img,world:w,pending:!tex.naturalWidth}
 }
 return {outline,art,rect,gradient,noise,sky,ground,drawTree,surface,ellipse,brush,stump,cavern,menu,wall}
})();
