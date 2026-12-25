// The lander's geological survey supplies a map for planning. Optical sight
// travels through connected chambers and determines when the spring is reached.
(() => {
  'use strict';
  const ranges={camp:14,torch:8,fire:9,lamp:10,beacon:14};
  const buffers=new WeakMap();
  function scan(w,seen,cx,cy,rx,ry){
    const x0=Math.max(0,cx-rx-1),x1=Math.min(w.w-1,cx+rx+1);
    const y0=Math.max(0,cy-ry-1),y1=Math.min(w.h-1,cy+ry+1);
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const i=y*w.w+x;
      if(seen[i])continue;
      const distance=((x-cx)/rx)**2+((y-cy)/ry)**2;
      // Stable edge, gently uneven even when viewed at high magnification.
      if(distance<=1+.064*Math.sin(.78*x+.51*y)+.055*Math.cos(1.1*y-.26*x))seen[i]=1;
    }
  }
  // Sonar updates the survey map only. It cannot grant sight or connect a spring.
  function chartPocket(w,seen,from){
    let nearest,distance=Infinity;
    for(const p of w.pockets||[]){
      if(seen[p.y*w.w+p.x])continue;
      const d=(from.x-p.x)**2+(from.y-p.y)**2;
      if(d<distance){nearest=p;distance=d}
    }
    if(!nearest)return false;
    scan(w,seen,nearest.x,nearest.y,5,4);
    return true
  }
  function reveal(w,s,visible){
    const {w:width,h:height,tiles:rock}=w,n=width*height;
    let buf=buffers.get(w);
    if(!buf||buf.mark.length!==n){
      buf={mark:new Uint32Array(n),base:0,bands:Array.from({length:21},()=>[])};
      buffers.set(w,buf);
    }
    const spring=w.springs[0],target=spring.y*width+spring.x;
    // In older saves an explored spring was necessarily reached in person.
    w.springReached??=!!s.seen[target];
    if(buf.chart!==s.seen){
      scan(w,s.seen,w.landing.x,w.landing.y-1,23,13);
      buf.chart=s.seen;
    }
    // A generation counter avoids clearing a whole planet on each survey.
    if((buf.base+=32)>0xffffffc0){buf.base=32;buf.mark.fill(0)}
    const {base,bands,mark}=buf, layers=s.skills?.scout?3:2;
    function add(i,r){
      if(mark[i]>=base+r)return;
      mark[i]=base+r;
      bands[r].push(i);
    }
    function source(x,y,r){
      x=Math.floor(x);y=Math.floor(y);
      if(x>=0&&y>=0&&x<width&&y<height&&!rock[y*width+x])add(y*width+x,r);
    }
    if(s.p){
      source(s.p.x,s.p.y-1,20);
      scan(w,s.seen,Math.floor(s.p.x),Math.floor(s.p.y-1),9,7);
    }
    if(w.landing)source(w.landing.x,w.landing.y,20);
    for(const a of s.colony?.crew||[]){
      source(a.x,a.y,14);
      scan(w,s.seen,Math.floor(a.x),Math.floor(a.y),7,6);
    }
    for(const b of s.buildings||[]){
      if(b.active&&Object.hasOwn(ranges,b.kind))source(b.x,b.y,ranges[b.kind]);
    }
    function visit(i,r,solid){
      if(rock[i])add(i,Math.min(r,layers-1));
      else if(!solid)add(i,r);
    }
    // Process the strongest remaining radius first, even where sources overlap.
    for(let r=20;r>=0;r--){
      const band=bands[r];
      for(let k=0;k<band.length;k++){
        const i=band[k];
        if(mark[i]!==base+r)continue;
        s.seen[i]=1;
        visible.add(i);
        if(!r)continue;
        const x=i%width, solid=rock[i];
        if(x>0)visit(i-1,r-1,solid);
        if(x+1<width)visit(i+1,r-1,solid);
        if(i>=width)visit(i-width,r-1,solid);
        if(i+width<n)visit(i+width,r-1,solid);
      }
      band.length=0;
    }
    if(visible.has(target))w.springReached=true;
  }

  const signals={
    water:{kind:'water',text:'地下液流',color:'#78dfff'},
    ore:{kind:'ore',text:'金属反应',color:'#ffbb71'},
    mineral:{kind:'ore',text:'矿脉反应',color:'#ffcc92'},
    hollow:{kind:'hollow',text:'空腔回声',color:'#dfbbff'},
    air:{kind:'air',text:'氧气流',color:'#82f2c8'},
    heat:{kind:'heat',text:'地热信号',color:'#ff9173'}
  };
  function fresh(w,x,y){
    return window.Geology?.freshAir(w,x,y);
  }
  // The instrument only works within two steps of the survey boundary.
  function frontier(w,seen,x,y){
    const known=!!seen[y*w.w+x];
    for(let v=Math.max(0,y-2);v<=Math.min(w.h-1,y+2);v++){
      const half=2-Math.abs(v-y);
      for(let u=Math.max(0,x-half);u<=Math.min(w.w-1,x+half);u++){
        if(!!seen[v*w.w+u]!==known)return true;
      }
    }
    return false;
  }
  function signal(w,s,x,y){
    x=Math.floor(x);y=Math.floor(y);
    if(!(x>=0&&x<w.w&&y>=0&&y<w.h)||!frontier(w,s.seen,x,y))return null;
    let water=0,metal=0,mineral=0,air=0,empty=0,hot=0;
    for(let v=Math.max(0,y-5);v<=Math.min(w.h-1,y+5);v++){
      const half=Math.floor(Math.sqrt(25-(v-y)**2));
      for(let u=Math.max(0,x-half);u<=Math.min(w.w-1,x+half);u++){
        const j=v*w.w+u;
        if(s.seen[j])continue;
        const id=w.tiles[j];
        if(!id&&w.water[j]>=4){
          if(w.liquid&&Liquid.hot(w,j))hot++;else water++;
          continue
        }
        if(v<(w.surface?.[u]??0))continue; // Open sky isn't an underground echo.
        if(!id){
          empty++;
          if(air<3&&fresh(w,u,v))air++;
        }else if(id===4||id===8)metal++;
        else if(id===3||id===5)mineral++;
        else if(id===6&&Thermal.at(w,j)>=48)hot++;
      }
    }
    // Ignore isolated drips and single holes. Report a broad nearby feature,
    // never a location, material grade or precise reading of the hidden tile.
    if(water>=2)return signals.water;
    if(air>=3)return signals.air;
    if(metal)return signals.ore;
    if(mineral)return signals.mineral;
    if(empty>=5)return signals.hollow;
    if(hot>=4)return signals.heat;
    return null;
  }

  const fallback=['空地','泥土','岩石','煤层','铜脉','晶矿','玄武岩','基岩','金脉','石墙','草土','冰层'];
  // The map and the pinned monitor both flag hazardous traces in a mixture.
  const liquidNotes=[
    {key:'lava',risk:'岩浆烫伤危险',hint:'遇水产生蒸汽'},
    {key:'metal',risk:'高温烫伤危险',hint:'冷却至 650℃ 可凝成铜脉'},
    {key:'acid',risk:'腐蚀危险',hint:'腐蚀铜脉 · 氨气可中和'},
    {key:'lhydrogen',risk:'深冷冻伤危险',hint:'−250℃ 起可汽化为氢气'},
    {key:'lox',risk:'深冷冻伤危险',hint:'−180℃ 起可汽化为氧气'},
    {key:'oil',hint:'遇氧及明火可燃烧'},
    {key:'sewage',hint:'污染氧气 · 氯气可净化'},
    {key:'brine',hint:'接触高温蒸汽可蒸馏'}
  ];
  function liquidNote(w,i){
    if(w.water[i])return liquidNotes.find(({key})=>Liquid.amount(w,i,key));
  }
  function readout(w,s,x,y,details=true){
    x=Math.floor(x);y=Math.floor(y);
    if(!(x>=0&&x<w.w&&y>=0&&y<w.h))return '星图边界';
    const i=y*w.w+x;
    if(!s.seen[i])return '未勘探 · '+(signal(w,s,x,y)?.text||'暂无信号');
    const id=w.tiles[i], temp=Thermal.label(w,i);
    if(id){
      const name=id===9&&w.insulation?.[i]?'隔热墙':(typeof tiles==='undefined'?fallback:tiles)[id]||'岩层';
      const hint=id===7?'不可开挖':id===9?'可回收':id===11?'凿开化水':
        ((id===5||id===6||id===8)&&!s.gear?.axe)?'需铜芯激光器':'可开挖';
      const amount=id===11?' · '+w.ice[i]+'/8':'';
      return name+(details?amount+' · '+temp:'')+' · '+hint;
    }
    const level=w.water[i], gas=level>=6?'淹没':w.gas?Gas.describe(w,i):fresh(w,x,y)?'氧气充足':'缺氧';
    const liquid=level?' · '+Liquid.label(w,i)+' · 液位 '+Math.round(level*12.5)+'%':'';
    const risk=liquidNote(w,i)?.risk;
    return temp+' · '+gas+liquid+(risk?' · '+risk:'');
  }
  window.Survey={reveal,chartPocket,signal,readout,liquidNote};
})();
