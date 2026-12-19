// Opportunistic mining never queues tunnel excavation. Orders and route
// ownership stay with Colony; these short-lived proposals are not save data.
(() => {
 'use strict';
 const RADIUS=22, MAX_TARGETS=64, CHUNK=8;
 const valuable=(id,axe)=>id===3||id===4||!!axe&&(id===5||id===8);

 // Rebuild once per survey, then again at the instant of a strike. In
 // particular a newly placed ladder or an approaching worker takes priority.
 function reserved(w,s){
  const occupied=new Set(),width=w.w;
  function protect(o){
   const i=o.y*width+o.x;
   occupied.add(i);occupied.add(i+width);
   if(o.kind==='camp'||o.plan==='camp'){
    occupied.add(i+width-1);occupied.add(i+width+1);
   }
  }
  for(const b of s.buildings)protect(b);
  for(const j of s.colony.orders)protect(j);
  for(const p of w.props)protect(p); // Regrowing trees and bushes still own their ground.
  const crew=s.colony.crew, active=typeof Colony==='undefined'?null:Colony.active;
  for(const a of crew){
   protect(a);
   const next=active?.[a.id]?.path[0];
   if(next)protect(next);
  }
  // Player coordinates are fractional and refer to the feet. The sprite can
  // straddle two pieces of ground, whereas workers occupy integer cells.
  const p=s.p,y=Math.ceil(p.y-.001);
  for(let x=Math.floor(p.x-.33);x<=Math.floor(p.x+.33);x++)occupied.add(y*width+x);
  return occupied;
 }

 function exposed(w,s,x,y,avoid){
  const width=w.w,i=y*width+x;
  if(!s.seen[i]||!valuable(w.tiles[i],s.gear.axe)||avoid.has(i)||w.tiles[i-width]===9)return false;
  // A trickle today can turn into an inundation by the next simulation step.
  for(let row=i-width;row<=i+width;row+=width){
   if(w.water[row-1]||w.water[row]||w.water[row+1])return false;
  }
  const airy=(x,y)=>!w.tiles[y*width+x]&&Geology.freshAir(w,x,y);
  const stand=(x,y)=>CrewPaths.standable(w,s.buildings,x,y,{safe:true});
  const interior=(x,y)=>{
   const room=Habitat.at(x,y);
   return room&&(room.built||room.kind!=='empty');
  };
  if(interior(x,y-1)||interior(x,y+1)||interior(x-1,y)||interior(x+1,y))return false;
  // Neighbouring air must open into a two-cell-high working space. Precise
  // paths and tool reach are checked by the job allocator for each resident.
  for(const u of [x-1,x+1]){
   if(airy(u,y)&&(stand(u,y)||stand(u,y+1)))return true;
  }
  if(airy(x,y-1)&&(stand(x-1,y-1)||stand(x+1,y-1)))return true;
  return airy(x,y+1)&&(stand(x,y+2)||stand(x,y+3));
 }

 function safe(w,s,x,y){
  if(!Number.isInteger(x)||!Number.isInteger(y)||x<1||x>=w.w-1||y<2||y>=w.h-1)return false;
  if(typeof Colony!=='undefined')Colony.scan();
  return exposed(w,s,x,y,reserved(w,s));
 }

 function targets(w,s){
  if(typeof Colony!=='undefined')Colony.scan();
  const avoid=reserved(w,s), chunks=new Map(), origins=new Set(), found=[];
  // Merge overlapping neighbourhoods. Even a large team at the same base
  // scans each nearby cell just once, and never searches remote map regions.
  for(const a of s.colony.crew){
   const key=a.y*w.w+a.x;
   if(origins.has(key))continue;
   origins.add(key);
   const x0=Math.floor(Math.max(1,a.x-RADIUS)/CHUNK),x1=Math.floor(Math.min(w.w-2,a.x+RADIUS)/CHUNK);
   const y0=Math.floor(Math.max(2,a.y-RADIUS)/CHUNK),y1=Math.floor(Math.min(w.h-2,a.y+RADIUS)/CHUNK);
   for(let v=y0;v<=y1;v++)for(let u=x0;u<=x1;u++){
    const id=v*w.w+u;
    let area=chunks.get(id);
    if(!area)chunks.set(id,area={left:u*CHUNK,top:v*CHUNK,crew:[]});
    area.crew.push(a);
   }
  }
  for(const {left,top,crew} of chunks.values()){
   const right=Math.min(w.w-1,left+CHUNK),bottom=Math.min(w.h-1,top+CHUNK);
   for(let y=Math.max(2,top);y<bottom;y++)for(let x=Math.max(1,left);x<right;x++){
    const i=y*w.w+x;
    if(!s.seen[i]||!valuable(w.tiles[i],s.gear.axe))continue;
    let d=Infinity;
    for(const a of crew)d=Math.min(d,(x-a.x)**2+(y-a.y)**2);
    if(d<=RADIUS*RADIUS&&exposed(w,s,x,y,avoid))found.push({x,y,d});
   }
  }
  found.sort((a,b)=>a.d-b.d||a.y-b.y||a.x-b.x);
  return found.slice(0,MAX_TARGETS).map(({x,y})=>({kind:'dig',ore:true,x,y}));
 }
 window.OreSurvey={targets,safe};
})();
