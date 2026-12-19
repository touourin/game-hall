for(let seed=1;seed<=+(process.env.NUM||5);seed++){
 reset(seed,false,[0,1]);
 s.seen.fill(1);
 Colony.enable();Colony.planning=true;
 assert(Colony.starter());
 for(let i=0;i<90&&s.colony.orders.length;i++){
  run(60);
  if(process.env.DEBUG)log(i,s.colony.orders.length,s.colony.crew.map(a=>[a.x,a.y,Colony.status(a),Colony.active[a.id].job?.x,Colony.active[a.id].job?.y]))
 }
 Colony.scan();
 let room=Habitat.rooms().find(r=>r.kind==='dorm');
 if(!room||s.colony.orders.length){
  log(seed,s.colony.orders.map(j=>[j.kind,j.x,j.y,Colony.reason(j)]),s.colony.crew,Colony.active,s.inv,s.buildings.map(b=>[b.kind,b.x,b.y]));
  throw Error('incomplete')
 }
 assert.equal(room.area,21);
 assert.equal(s.buildings.filter(b=>b.kind==='bed').length,2);
 assert(s.colony.crew.some(a=>a.level>1));
 assert(s.colony.crew.every(a=>CrewPaths.standable(w,s.buildings,a.x,a.y)));
 assert(s.inv.wood>=0);
 if(seed<=5)log(seed,s.elapsed,room.name,s.inv,s.colony.crew.map(a=>a.level));
}
