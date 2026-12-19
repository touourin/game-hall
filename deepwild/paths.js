// Crew coordinates refer to the lower of two empty cells occupied by a worker.
(() => {
  'use strict';
  function inside(w, x, y) {
    return Number.isInteger(x) && Number.isInteger(y) &&
      x >= 0 && x < w.w && y >= 0 && y < w.h;
  }
  function clear(world, i, safe, swim=false) {
    const {w,h,tiles,water}=world;
    return i>=w && i<w*h && !tiles[i] && !tiles[i-w] && (swim||water[i-w]<(safe&&world.landing?5:6)) &&
      (!safe || (!world.liquid||!window.Liquid.lavaContact(world,i))&&
        (!world.temp||!window.Thermal.unsafe(world,i))&&window.Geology.freshAir(world,i%w,Math.floor(i/w)-1));
  }
  function standable(world, buildings, x, y, options={}) {
    if (!inside(world,x,y)) return false;
    const i=y*world.w+x;
    return clear(world,i,options.safe,options.swim) && (!!world.tiles[i+world.w] ||
      (world.landing&&world.water[i+world.w]>=6) || (options.swim&&world.water[i]>=5) ||
      buildings.some(b=>b.kind==='ladder' && b.x===x && (b.y===y || b.y===y+1)));
  }

  // One breadth-first walk serves every job being considered for the worker.
  // Only the queue is shared. Passing a previous field in options.reuse
  // explicitly retires that search; other workers' fields stay independent.
  const queues = new WeakMap(), touched = new WeakMap();
  function field(world, buildings, x, y, options={}) {
    const {w,h,tiles}=world, n=w*h, safe=options.safe,swim=options.swim&&!safe;
    const Index=n<65536?Uint16Array:Uint32Array;
    const start=y*w+x;
    let f=options.reuse, span=touched.get(f);
    if(!span || f.steps.length!==n){
      f={world,ladder:new Uint8Array(n),steps:new Index(n),parent:new Index(n),start};
      span={};
      touched.set(f,span);
    }else{
      // A small camp may reach just a few rows. Clear only the written spans,
      // including any falling prefix that ended before a valid landing.
      if(span.end){
        f.steps.fill(0,span.begin,span.end);
        f.parent.fill(0,span.begin,span.end);
      }
      if(span.last) f.ladder.fill(0,span.first,span.last);
      f.world=world;
      f.start=start;
    }
    const {ladder,steps,parent}=f;
    span.end=span.last=0;
    span.first=n;
    if (!inside(world,x,y) || !clear(world,start,safe,swim)) return f;
    for(const b of buildings) {
      if(b.kind!=='ladder' || !inside(world,b.x,b.y))continue;
      const i=b.y*w+b.x;
      ladder[i]=1;
      span.first=Math.min(span.first,i);
      span.last=Math.max(span.last,i+1);
    }
    // A deep pool supports a swimmer just below the surface. A worker
    // can cross it with a dry head even when the floor is far below.
    const support=i=>tiles[i+w] || ladder[i] || ladder[i+w] ||
      (world.landing&&world.water[i+w]>=6) || (swim&&world.water[i]>=5);
    // If the ground was mined, follow gravity to the first support. Never
    // choose a job from mid-air, or search past a blocked or submerged head.
    let root=start;
    span.begin=start;
    while(!support(root)) {
      root+=w;
      if(!clear(world,root,safe,swim)){span.end=root;return f}
      parent[root]=root-w;
    }
    let queue=queues.get(world);
    if(!queue || queue.length!==n) queues.set(world,queue=new Index(n));
    let tail=1;
    let low=start, high=root;
    queue[0]=root;
    // Distances are stored plus one. Zero marks an unreachable cell.
    steps[root]=1+(root-start)/w;
    function add(i,j) {
      if(steps[j] || !support(j) || !clear(world,j,safe,swim)) return;
      steps[j]=steps[i]+1;
      parent[j]=i;
      queue[tail++]=j;
    }
    function side(i,j) {
      add(i,j);
      // Step up before walking across a rise, walk across before descending.
      // The upper corner must be clear even if both endpoints are open.
      if(clear(world,i-w,safe,swim)) add(i,j-w);
      if(clear(world,j,safe,swim)) add(i,j+w);
    }
    for(let head=0;head<tail;head++){
      const i=queue[head], col=i%w;
      low=Math.min(low,i);
      high=Math.max(high,i);
      if(col>0) side(i,i-1);
      if(col<w-1) side(i,i+1);
      if(ladder[i] || ladder[i-w] || swim&&world.water[i]>=5) add(i,i-w);
      if(ladder[i] || ladder[i+w] || swim&&world.water[i+w]>=5) add(i,i+w);
    }
    span.begin=low;
    span.end=high+1;
    return f;
  }

  // Grid ray from (x+.5,y) to (tx+.5,ty+.5). Compare the next boundary
  // crossing times in integer units. Only the job's own tile may be solid.
  function visible(world,x,y,tx,ty) {
    const sx=Math.sign(tx-x), sy=ty>=y?1:-1;
    const dx=Math.abs(tx-x), dy=Math.abs(2*(ty-y)+1);
    let crossX=dy, crossY=4*dx;
    if(sy<0) y--;
    while(x!==tx || y!==ty) {
      if(crossX<crossY) {x+=sx; crossX+=2*dy}
      else {y+=sy; crossY+=4*dx}
      if((x!==tx || y!==ty) && world.tiles[y*world.w+x]) return false;
    }
    return true;
  }
  function destination(f,tx,ty,range,options) {
    const {world,steps,ladder}=f,{w,h}=world;
    if(!inside(world,tx,ty) || !(range>=0)) return -1;
    const avoid=options.avoidTarget;
    if(range===0) {
      const i=ty*w+tx;
      return !avoid && steps[i]?i:-1;
    }
    const left=Math.max(0,Math.ceil(tx-range)), right=Math.min(w-1,Math.floor(tx+range));
    const top=Math.max(1,Math.ceil(ty+.5-range)), bottom=Math.min(h-1,Math.floor(ty+.5+range));
    let best=-1, cost=Infinity, close=Infinity;
    for(let y=top;y<=bottom;y++){
      const dy=ty+.5-y;
      for(let x=left;x<=right;x++){
        const i=y*w+x, k=steps[i];
        if(!k || k>cost) continue;
        const dx=tx-x, d=dx*dx+dy*dy;
        if(d>range*range || (k===cost && d>=close)) continue;
        if(avoid && !dx && (ty===y || ty===y-1 || (ty===y+1 && !ladder[i]))) continue;
        if(!visible(world,x,y,tx,ty)) continue;
        if(k===1) return i;
        best=i;cost=k;close=d;
      }
    }
    return best;
  }
  function distance(f,tx,ty,range=0,options={}) {
    const end=destination(f,tx,ty,range,options);
    return end<0?Infinity:f.steps[end]-1;
  }
  function route(f,tx,ty,range=0,options={}) {
    let i=destination(f,tx,ty,range,options);
    if(i<0) return null;
    const path=new Array(f.steps[i]-1), w=f.world.w;
    for(let k=path.length-1;k>=0;k--){
      path[k]={x:i%w,y:Math.floor(i/w)};
      i=f.parent[i];
    }
    return path;
  }
  window.CrewPaths={field,route,standable,distance};
})();
