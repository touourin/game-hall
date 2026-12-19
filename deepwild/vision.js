function reveal(){
 visible.clear();
 if(w.landing){Survey.reveal(w,s,visible);redrawMap=true;return}
 let p=s.p,deep=dep()>4,R=(deep?7:nightAt()>.5?9:16)+(s.skills.scout?2:0);
 function discover(x,y,r,surfaceRange){
  for(let b=Math.max(0,floor(y-r));b<=Math.min(w.h-1,y+r);b++)for(let a=Math.max(0,floor(x-r));a<=Math.min(w.w-1,x+r);a++){
   let d=dist(x,y,a+.5,b+.5);
   if(d>r+.5)continue;
   if(surfaceRange&&b>w.surface[a]+Math.max(6,9-Math.abs(x-a)*.5))continue;
   let i=b*w.w+a;
   s.seen[i]=1;visible.add(i)
  }
 }
 discover(p.x,p.y-.8,R,!deep);
 if(s.colony.started)for(let a of s.colony.crew)discover(a.x+.5,a.y,5.5,false);
 if(!deep)for(let a=Math.max(0,floor(p.x-R));a<Math.min(w.w,p.x+R);a++)for(let b=1;b<=w.surface[a];b++)s.seen[b*w.w+a]=1;
 for(let o of s.buildings)if(o.active&&['camp','torch','fire','beacon','lamp'].includes(o.kind))discover(o.x+.5,o.y,o.kind==='camp'?8:6,false);
 redrawMap=true
}
