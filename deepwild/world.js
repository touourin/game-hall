// Deepwild • all coordinates are in tiles, with +y going down. No DOM required.
(() => {
  'use strict';
  const W = 224, H = 114, SPAWN = W / 2;
  const DIRT = 1, ROCK = 2, COAL = 3, COPPER = 4, GEM = 5, BASALT = 6, BED = 7, GOLD = 8, TURF = 10;
  // A separate roll for each site keeps the terrain and mineral stream intact.
  function wildPlant(world,x,y,round=0) {
    let h = world.seed ^ Math.imul(y*world.w+x,0x9e3779b1) ^ Math.imul(round,0x85ebca6b);
    h = Math.imul(h ^ h>>>16,0x7feb352d);
    h = Math.imul(h ^ h>>>15,0x846ca68b);
    return ((h ^ h>>>16)>>>0) / 4294967296 < .35;
  }
  function regrowthDelay(world,plant) {
    const tree = plant.kind==='tree';
    const base = plant.alien ? (tree ? 95 : 120) : (tree ? 420 : 170);
    // The original valley has three starter trees and no timber in storage
    // after building its first rooms. Keep their first replacement on time.
    if(tree && !world.landing && !plant.ready && Math.abs(plant.x-SPAWN)<=8 &&
       plant.y===world.surface?.[plant.x]-1)return base;
    // Resolve the entire wait once at harvest. The saved ready time already
    // carries it across reloads, trips to other planets and resident bonuses.
    const cycle = Math.floor(plant.ready || 0);
    for(let n=0; n<3; n++){
      if(wildPlant(world,plant.x,plant.y,cycle+n+1))return base+n*30;
    }
    return base+90;
  }
  function generate(seed,{valleyTrails=true}={}) {
    let s = Math.imul(seed, 2654435761) >>> 0;
    const random = () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
    const int = (a, b) => a + Math.floor(random() * (b - a + 1));
    const chance = p => random() < p;
    const tiles = new Array(W * H).fill(0), water = tiles.slice();
    const surface = new Array(W).fill(24), props = [];
    const world = {w:W, h:H, spawn:SPAWN, surface, tiles, water, props, seed, phase:0};
    const index = (x, y) => y * W + x;
    const entrance = int(0, 1) ? 1 : -1;
    const fromCamp = d => SPAWN + entrance * d;
    const lakes = [];

    // One descending trail, one forested ridge. Valleys and peaks beyond vary independently.
    for (const dir of [-1, 1]) {
      const lake = int(43, 65), half = int(5, 9), level = int(23, 27);
      const slope = dir === entrance ? [[9,24],[10,25],[11,26],[12,26],[13,24],[16,20]]
        : [[8,24],[12,int(21,24)],[15,int(18,23)]];
      const points = [[0,24],[7,24], ...slope, [int(20,25),int(12,19)],
        [lake-half-4,level-3],[lake-half,level],[lake-2,level+int(2,4)],
        [lake+1,level+int(2,4)],[lake+half,level],[lake+half+5,level-4],
        [int(84,90),int(8,15)], [99,int(22,28)], [112,int(11,27)]];
      let prev = 24;
      for (let i = 1; i < points.length; ++i) {
        const [a, low] = points[i-1], [b, high] = points[i];
        for (let d = a+1; d <= b; ++d) {
          const x = SPAWN+dir*d;
          if (x >= W) continue;
          const t = (d-a)/(b-a);
          const ripple = d > 16 && Math.abs(lake-d) > half+2 ? Math.sin(d * .83) * .83 : 0;
          const y = Math.round(low + (high-low) * t*t*(3-2*t) + ripple);
          prev = surface[x] = Math.max(prev-2, Math.min(prev+2, y));
        }
      }
      lakes.push({x:SPAWN + dir*lake, half, level});
    }
    for (let x = 0; x < W; ++x) {
      const soil = 4 + Math.round(Math.sin(x*.26) * 1.5) + int(-1,1);
      const hard = 73 + Math.floor(Math.sin(x*.1)*4 + Math.cos(x*.27)*2);
      for (let y = surface[x]; y < H; ++y) {
        tiles[index(x,y)] = x === 0 || x === W-1 || y === H-1 ? BED :
          y === surface[x] ? TURF : y < surface[x]+soil ? DIRT : y >= hard ? BASALT : ROCK;
      }
    }
    for (const {x, half, level} of lakes) {
      for (let u = x-half; u <= x+half; u++)
        for (let y = level; y < surface[u]; y++) water[index(u,y)] = 8;
    }

    // Lobed karst chambers linked by interrupted, winding tubes.
    function oval(cx, cy, rx, ry) {
      for (let x = Math.max(2,Math.ceil(cx-rx)); x <= Math.min(W-3, cx+rx); ++x) {
        const span = Math.sqrt(Math.max(0, 1 - ((x-cx)/rx)**2))*ry;
        for (let y = Math.max(surface[x]+5, Math.ceil(cy-span)); y <= Math.min(H-4, cy+span); ++y)
          tiles[index(x,y)] = 0;
      }
    }
    function chamber(x,y,rx,ry) {
      oval(x,y,rx,ry);
      for (let i=0; i<4; ++i) {
        oval(x+int(-rx+1,rx-1), y+int(1-ry,ry-1), rx*random()*.44+1.7, ry*.53+random());
      }
    }
    function tube(a,b) {
      const steps = Math.ceil(Math.hypot(b.x-a.x, b.y-a.y));
      const bendX = int(-4,4), bendY = int(-4,4);
      for (let i = 0; i <= steps; ++i) {
        const f = i / steps, arc = Math.sin(Math.PI*f);
        oval(a.x + (b.x-a.x)*f + arc*bendX, a.y + (b.y-a.y)*f + arc*bendY,
          1.58 + random()*.6, 1.5 + random()*.65);
      }
    }
    let last = [];
    for (const [y,count,spread] of [[36,8,3],[54,6,4],[71,8,4],[88,7,3],[101,6,2]]) {
      const row = [];
      for (let k = 0; k < count; ++k) {
        const p = {x:Math.round((k+.5)*W/count) + int(-5,5), y:y+int(-spread,spread)};
        if (y === 36 && Math.abs(SPAWN - p.x) < 28) continue;
        chamber(p.x,p.y,int(6,y===54 ? 14 : 10),int(3,y===54 ? 7 : 5));
        const neighbor = row[row.length-1];
        if (neighbor && p.x-neighbor.x < 46 && chance(.43)) tube(neighbor,p);
        const above = last.find(q => Math.abs(q.x-p.x) <= 16);
        if (above && chance(y === 88 ? .12 : .34)) tube(above,p);
        row.push(p);
      }
      last = row;
    }
    const hollow = fromCamp(int(-5,-1));
    chamber(hollow,36,int(7,10),4);
    chamber(fromCamp(23),29,6,4);

    // The crevice can be jumped across or followed downhill. Keep the return path clear.
    for (let d = 10; d <= 25; ++d) {
      const x = fromCamp(d), floor = d <= 10 ? 25 : d <= 12 ? 27 : 27+Math.floor((d-12)/2);
      const ceiling = d < 13 ? surface[x] : Math.max(surface[x]+1, floor - (d < 16 ? 4 : 6));
      for (let y = ceiling; y < floor; ++y) tiles[index(x,y)] = 0;
      tiles[index(x,floor)] = d < 13 ? TURF : ROCK;
      tiles[index(x,floor+1)] = ROCK;
    }

    // Each basin is sealed, apart from the two surface lakes. A single break can flood a lower cavern.
    const tanks = [];
    for (const [y,count] of [[43,5],[63,4],[82,5],[97,4]]) {
      for (let k=0; k<count; ++k) {
        const cx = Math.round((k+.5)*W/count) + int(-9,9), cy = y+int(-2,2);
        const rx = int(4,9), ry = int(2,4);
        if (y === 43 && Math.abs(cx-SPAWN) < rx+11) continue;
        tanks.push({cx,cy,rx,ry});
        for (let dx = -rx-1; dx <= rx+1; ++dx) {
          for (let dy = -ry-1; dy <= ry+1; ++dy) {
            const x = cx+dx, h = cy+dy, i = index(x,h);
            if (x < 1 || x >= W-1) continue;
            if ((dx/rx)**2 + (dy/ry)**2 <= 1.05) {
              water[i] = 8;
              tiles[i] = 0;
            } else if (!tiles[i]) tiles[i] = h < 74 ? ROCK : BASALT;
          }
        }
      }
    }

    // Three dry chambers on separate horizons. Choose sites before laying the ore, so no ruin is flooded.
    const ruinXs = [int(25,56),int(94,130),int(167,201)];
    for (const depth of [56,76,103]) {
      const target = ruinXs.splice(int(0,ruinXs.length-1),1)[0];
      let cx, floor, best = -Infinity;
      for (let x = Math.max(11,target-21); x <= Math.min(W-12,target+21); ++x) for (let y = depth-2; y <= depth+2; ++y) {
        let gap = Infinity;
        for (const t of tanks) {
          gap = Math.min(gap, Math.max(Math.abs(t.cx-x)-t.rx-7,Math.abs(t.cy-(y-3))-t.ry-4));
        }
        const score = Math.min(3, gap)*12 - Math.abs(target-x) - Math.abs(y-depth)*2 + random();
        if (score > best) { best=score; cx=x; floor=y; }
      }
      const stone = floor >= 74 ? BASALT : ROCK;
      for (let u = -7; u <= 7; ++u) {
        const roof = floor - 7 + Math.floor(Math.abs(u)*.5);
        const base = floor + (Math.abs(u) > 3 ? 1 : 0);
        for (let y = roof-1; y <= base; ++y) {
          const i = index(cx+u,y);
          if (water[i] || water[i-1] || water[i+1] || water[i-W] || water[i+W]) continue;
          if (y >= roof) tiles[i] = y === base ? stone : 0;
        }
      }
      props.push({kind:'relic', x:cx, y:floor-1});
    }

    // Ore veins replace rock, never a cave, lake floor of turf, or the outer shell.
    function vein(x,y,kind,size) {
      for (let k=0;k<size;++k) {
        const i = index(x,y);
        if (tiles[i] === DIRT || tiles[i] === ROCK || tiles[i] === BASALT) tiles[i] = kind;
        if (chance(.63)) x += chance(.5) ? 1 : -1;
        else y += chance(.5) ? 1 : -1;
        if (x<1 || x>=W-1 || y<3 || y>=H-1) return;
      }
    }
    for (const [kind,n,minY,maxY] of [[COAL,152,15,76],[COPPER,145,22,84],[GEM,95,46,111],[GOLD,54,64,111]]) {
      for (let i=0;i<n;i++) vein(int(2,W-3),int(minY,maxY),kind,int(3,9));
    }
    for (const [dx,dy,kind] of [[-4,27,COAL],[-5,27,COAL],[-4,28,COAL],[3,28,COPPER],
      [4,28,COPPER],[4,29,COPPER],[13,27,COAL],[14,28,COAL],[16,29,COPPER],[17,29,COPPER],
      [18,30,COPPER],[-2,40,COPPER],[-3,40,COPPER]]) {
      const i=index(fromCamp(dx),dy);
      if (tiles[i]) tiles[i]=kind;
    }

    const used = new Set(props.map(p => index(p.x,p.y)));
    const place = (kind,x,y) => {
      const i = index(x,y);
      if (used.has(i) || tiles[i] || water[i] || !tiles[i+W]) return;
      used.add(i);
      props.push({kind,x,y});
    };
    const scatter = (kind,x,y) => {
      // Keep one existing berry stop per stretch of the old valley's overland
      // route. Planets start underground and do not use this supply trail.
      const trail = valleyTrails && kind==='berry' &&
        !props.some(p=>p.kind==='berry' && Math.floor(p.x/24)===Math.floor(x/24));
      if(trail || kind==='crystal' || kind==='boulder' || wildPlant(world,x,y))place(kind,x,y);
    };
    for (const [d,kind] of [[-8,'tree'],[-6,'boulder'],[-4,'tree'],[-3,'berry'],
      [3,'boulder'],[5,'tree'],[7,'berry'],[8,'fern']]) {
      const x=fromCamp(d);
      place(kind,x,surface[x]-1);
    }
    let previousTree = -6;
    for (let x=2; x<W-2; ++x) {
      const d = (x-SPAWN)*entrance, y = surface[x]-1;
      if ((d>-13 && d<14) || water[index(x,y)]) continue;
      if (x - previousTree >= 4 && chance(.46)) {
        scatter('tree',x,y);
        previousTree = x;
      } else if (chance(.43)) {
        scatter(chance(.32)?'berry':chance(.43)?'boulder':'fern',x,y);
      }
    }
    for (let y=18; y<H-3; ++y) for (let x=2; x<W-2; ++x) {
      const i = index(x,y);
      if (y < surface[x]+2 || !tiles[i+W] || tiles[i] || water[i] || tiles[i-W] || tiles[i-2*W]) continue;
      if (props.slice(0,3).some(p => Math.abs(p.x-x)<3 && Math.abs(p.y-y)<3)) continue;
      if (y >= 43 && y <= 65) {
        if (chance(.46)) scatter(chance(.78)?'mushroom':'fern',x,y);
      } else if (y > 65) {
        if (chance(.26)) place(chance(.77)?'crystal':'boulder',x,y);
      } else if (chance(.21)) scatter(chance(.51)?'mushroom':'boulder',x,y);
    }
    place('mushroom',fromCamp(20),30);
    refreshAir(world,[]);
    return world;
  }

  // Transient simulation buffers never end up in a save file.
  const buffers = new WeakMap();
  function getBuffers(world) {
    let cache = buffers.get(world);
    if (!cache) {
      const n = world.w * world.h;
      cache = {
        air:new Uint8Array(n), queue:new Int32Array(n*2),
        pump:new Uint8Array(n), directions:[world.w,-world.w,-1,1]
      };
      buffers.set(world,cache);
    }
    return cache;
  }

  // Atmospheric oxygen reaches 14 walkable cells from open sky, and 9 from a live ventilator.
  function refreshAir(world,buildings=[]) {
    if(world.landing&&world.gas){window.Thermal?.init(world);return}
    const {w,h,tiles,water,surface} = world;
    const {air,queue,directions} = getBuffers(world);
    air.fill(0);
    let end=0;
    for (let x=0; x<w; ++x) {
      for (let y=0; y<surface[x]; ++y) {
        const i=y*w+x;
        if (tiles[i] || water[i]>=6) break;
        air[i]=15;
        queue[end++]=i;
      }
    }
    if(world.landing){
      for(const o of [world.landing,...world.springs]){
        const i=o.y*w+o.x,n=o===world.landing?[16,14,15][world.planet]:10;
        if(!tiles[i]&&water[i]<6&&air[i]<n){air[i]=n;queue[end++]=i}
      }
    }
    for (const b of buildings) {
      if (b.kind!=='vent' || !b.active) continue;
      const i=b.y*w+b.x;
      if (!tiles[i] && water[i]<6 && air[i]<10) {
        air[i]=10;
        queue[end++]=i;
      }
    }
    for (let head=0; head<end; ++head) {
      const i = queue[head], value=air[i]-1;
      if (!value) continue;
      for (let d=0; d<4; ++d) {
        const j=i+directions[d];
        if (j<0 || j>=w*h || air[j]>=value || tiles[j] || water[j]>=6) continue;
        if ((d===2 && i%w===0) || (d===3 && i%w===w-1)) continue;
        air[j]=value;
        queue[end++]=j;
      }
    }
    if(world.landing){window.Gas.init(world,air);window.Thermal?.init(world)}
  }
  function freshAir(world,x,y) {
    if (x<0 || y<0 || x>=world.w || y>=world.h) return false;
    if(world.landing){
      if(!world.gas)refreshAir(world);
      return window.Gas.breathable(world,y*world.w+x)
    }
    if (!buffers.has(world)) refreshAir(world);
    return buffers.get(world).air[y*world.w+x]>0;
  }

  // Drain only connected water within 5 cells. A wall blocks pumps and air alike.
  function drain(world,b) {
    const {w,h,tiles,water}=world;
    const {queue,pump,directions}=getBuffers(world);
    const start = b.y*w+b.x;
    if (tiles[start]) return;
    let left=8, end=1;
    queue[0]=start;
    pump[start]=6;
    for (let head=0; head<end && left>0; ++head) {
      const i=queue[head], value=pump[i]-1;
      const take=Math.min(left,water[i]);
      water[i]-=take;
      left-=take;
      if (!value) continue;
      for (let d=0; d<4; ++d) {
        const j=i+directions[d];
        if (j<0 || j>=w*h || pump[j] || tiles[j]) continue;
        if ((d===2 && i%w===0) || (d===3 && i%w===w-1)) continue;
        queue[end++]=j;
        pump[j]=value;
      }
    }
    for (let i=0; i<end; ++i) pump[queue[i]]=0;
  }
  // Push a wall's water out through the neighbouring liquid. Find all the
  // capacity first: a failed placement (or a preview) must change nothing.
  function displace(world,x,y,commit=false) {
    const {w,h,tiles,water}=world, n=w*h, start=y*w+x;
    if (!Number.isInteger(x)||!Number.isInteger(y)||x<0||x>=w||y<0||y>=h||tiles[start]) return false;
    if (!water[start]) return true;
    const cache=getBuffers(world), {queue}=cache, mark=cache.wet??=new Uint8Array(n);
    const dirs=[w,-1,1,-w];
    mark.fill(0);
    mark[start]=1;
    queue[0]=start;
    let end=1, need=water[start];
    for (let head=0; head<end && need>0; ++head) {
      const i=queue[head], col=i%w;
      for (let d=0; d<4 && need>0; ++d) {
        if ((d===1 && !col)||(d===2 && col===w-1)) continue;
        const j=i+dirs[d];
        if (j<0||j>=n||tiles[j]||mark[j]) continue;
        mark[j]=1;
        queue[end++]=j;
        need-=8-water[j];
      }
    }
    if (need>0) return false;
    if (commit) {
      for (let k=1; k<end && water[start]; ++k) {
        const i=queue[k], amount=Math.min(water[start],8-water[i]);
        window.Liquid.transfer(world,start,i,amount);
      }
    }
    return true;
  }

  // A single eighth cannot split. Let a thin film creep along a flat ledge
  // only when the path ends at a real drop, otherwise it would jitter forever.
  function runoff(world,queue,end) {
    const {w,h,tiles,water}=world;
    for (let k=0; k<end; ++k) {
      const i=queue[k];
      if (water[i]!==1 || i+w>=w*h) continue;
      const left=i-i%w;
      for (let dir=-1; dir<=1; dir+=2) {
        for (let j=i+dir; j>=left && j<left+w && !tiles[j] && !water[j]; j+=dir) {
          if (!tiles[j+w] && water[j+w]<8) {
            window.Liquid.flow(world,i,i+dir,1);
            return;
          }
        }
      }
    }
  }

  function flow(world) {
    const {w,h,tiles,water}=world, n=w*h;
    const cache=getBuffers(world), {queue,directions}=cache, mark=cache.wet??=new Uint8Array(n);
    mark.fill(0);
    // One tile of free fall per tick. Keep a list of grounded water in the
    // second half of the queue. Falling streams cannot transmit pressure.
    let count=n;
    for (let i=n-1; i>=0; --i) {
      if (!water[i] || tiles[i]) continue;
      const b=i+w;
      if (b<n && !tiles[b] && water[b]<8) {
        const fall=Math.min(water[i],8-water[b]);
        if (!water[b] && (b+w>=n || tiles[b+w] || (water[b+w]===8 && mark[b+w]))) {
          mark[b]=1;
          queue[count++]=b;
        }
        window.Liquid.flow(world,i,b,fall);
      }
      if (world.liquid && b<n && water[b]===8) window.Liquid.settle(world,i,b);
      if (water[i] && (b>=n || tiles[b] || (water[b]===8 && mark[b]))) {
        mark[i]=1;
        queue[count++]=i;
      }
    }
    // A connected pool can push water up the other arm of a flooded tunnel.
    // Measure both free surfaces in eighths of a tile, +y down. Limit the
    // transfer to one tile per pool so a breach fills visibly over time.
    for (let k=n; k<count; ++k) {
      const start=queue[k];
      if (mark[start]!==1) continue;
      let end=1, from=start, to=start, high=Infinity, low=-Infinity;
      mark[start]=2;
      queue[0]=start;
      for (let head=0; head<end; ++head) {
        const i=queue[head], col=i%w, floor=((i/w|0)+1)*8, level=floor-water[i];
        if (level<high) { high=level; from=i; }
        if (water[i]<8 && level>low) { low=level; to=i; }
        for (let d=0; d<4; ++d) {
          const dir=d>=2 ? d^world.phase : d;
          if ((dir===2 && !col)||(dir===3 && col===w-1)) continue;
          const j=i+directions[dir];
          if (j<0 || j>=n || tiles[j] || mark[j]===2) continue;
          if (mark[j]===1) {
            mark[j]=2;
            queue[end++]=j;
          } else if (!water[j] && dir!==0) {
            const drop=dir>=2 && j+w<n && !tiles[j+w] && water[j+w]<8;
            const target=dir===1 ? floor-8 : floor+(drop?8:0);
            if (target>low) { low=target; to=j; }
          }
        }
      }
      if (low-high>=2) {
        const amount=Math.min(water[from],8-water[to],(low-high)>>1);
        window.Liquid.flow(world,from,to,amount);
      } else if (low-high===1 && water[from]===1) runoff(world,queue,end);
    }
  }
  function step(world,buildings=[]) {
    const {w,h,tiles,water}=world;
    world.phase = (world.phase || 0)^1;
    if (world.landing) return flow(world);
    // Scan bottom-up to cap descent at one tile per tick. Alternate pairs for unbiased spreading.
    for (let y=h-2; y>=0; --y) {
      const start=y*w;
      for (let i=start; i<start+w; ++i) {
        if (!water[i] || tiles[i] || tiles[i+w] || water[i+w]===8) continue;
        const fall=Math.min(water[i],8-water[i+w]);
        water[i]-=fall;
        water[i+w]+=fall;
      }
      for (let i=start+((y+world.phase)&1); i<start+w-1; i+=2) {
        if (water[i]===water[i+1] || tiles[i] || tiles[i+1]) continue;
        const a = water[i]>water[i+1] ? i : i+1;
        const b = a===i ? i+1 : i;
        if (!tiles[a+w] && water[a+w]<8) continue;
        const spill = (water[a]-water[b])>>1;
        const flow = spill || (!tiles[b+w] && water[b+w]<8 ? 1 : 0);
        water[a]-=flow;
        water[b]+=flow;
      }
    }
    for (const b of buildings) if (b.kind==='pump' && b.active) drain(world,b);
    refreshAir(world,buildings);
  }
  window.Geology = {generate,step,refreshAir,freshAir,displace,wildPlant,regrowthDelay};
})();
