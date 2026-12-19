// Atlas specimens. The glass tint comes from the simulation's map palette.
// All geometry is in a 200 × 200 view box, including the loose highlights.
const FluidArt=(()=>{
  'use strict';
  const {sin,cos,PI}=Math,tau=2*PI;
  const ink='#2a1e32',cream='#fff5cd',light='#fffff5';
  const copper=['#fff1ab','#ffbd52','#c56534','#793438','#fdad4e'];
  const curves=new Map();
  function path(d){
    if(!curves.has(d))curves.set(d,new Path2D(d));
    return curves.get(d)
  }
  function gradient(g,colors){
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
    return g
  }
  function paint(c,p,fill,stroke,w){
    if(fill){c.fillStyle=fill;c.fill(p)}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke(p)}
  }
  function shape(c,d,fill,stroke,w=4){paint(c,path(d),fill,stroke,w)}
  function oval(c,x,y,rx,ry,fill,stroke,w=4,tilt=0){
    const p=new Path2D();p.ellipse(x,y,rx,ry,tilt,0,tau);
    paint(c,p,fill,stroke,w);return p
  }
  function sparkle(c,x,y,r){
    c.save();c.translate(x,y);c.scale(r,r);
    shape(c,'M0 -1 Q.13 -.13 .8 0 Q.13 .13 0 1 Q-.13 .13 -.8 0 Q-.13 -.13 0 -1',light);
    c.restore()
  }
  function bubbles(c,t,top,bottom,color,seed){
    for(let i=0;i<16;i++){
      const phase=(seed*.39+i*.61+t*(.12+.033*(i%4)))%1;
      const x=100+sin(seed+3.7*i)*58+4*cos(phase*7+i),y=bottom-(bottom-top)*phase;
      const r=1.7+i%5;
      c.save();c.globalAlpha=.85*sin(phase*PI);
      oval(c,x,y,r,r,color+'55',color,1.6);
      oval(c,x-r*.32,y-r*.4,r*.4,r*.29,light);
      c.restore()
    }
  }

  // Each gauge carries a different enamel emblem, readable without its label.
  const emblems={
    oxygen:['#075357','M-25 21 Q-43 -11 -6 -21 Q19 -26 29 -35 Q38 18 0 22 Q-6 22 -10 20 L15 -10 Q-8 6 -25 21 Z M-29 32 Q-22 14 1 0'],
    carbon:['#742440','M-29 -30 L0 -14 L29 -30 V-13 L0 4 L-29 -13 Z M-29 0 L0 16 L29 0 V17 L0 34 L-29 17 Z'],
    methane:['#92411a','M1 -36 C14 -20 9 -9 19 -4 Q24 -9 22 -16 C54 16 12 45 -14 29 Q-42 16 -24 -11 Q-22 -3 -17 0 Q-18 -20 1 -36 Z M2 -6 Q-22 19 1 24 Q16 23 2 -6 Z'],
    hydrogen:['#902974','M-28 -1 Q-29 -28 -3 -31 C17 -34 33 -20 29 0 Q26 13 7 24 H-6 Q-23 15 -28 -1 Z M-6 32 H7 M-3 -30 Q-22 -5 -4 23 M2 -30 Q21 -5 5 23'],
    chlorine:['#455e18','M-18 26 V15 Q-31 10 -30 -7 Q-29 -32 0 -32 Q32 -30 30 -4 Q29 11 18 15 V26 Q0 32 -18 26 Z M-21 -5 Q-14 -6 -5 1 Q-20 13 -21 -5 Z M21 -5 Q14 -6 5 1 Q20 13 21 -5 Z M-5 29 V21 M5 29 V21'],
    natural:['#92331f','M6 -36 L-28 5 L-7 5 L-14 36 L29 -8 L8 -8 L20 -36 Z'],
    steam:['#456085','M-19 26 C-42 6 -7 0 -24 -19 M2 31 C-24 5 18 -6 -1 -32 M24 20 C4 2 39 -3 21 -23'],
    polluted:['#65511a','M-23 5 L-35 12 M-20 -11 L-33 -16 M-10 -22 L-11 -34 M10 -22 L16 -33 M21 -8 L34 -12 M20 10 L32 19 M8 21 L12 33 M-11 20 L-17 32 M-24 0 A24 23 0 1 0 24 0 A24 23 0 1 0 -24 0 M-10 -8 L-6 -6 M7 4 L6 7'],
    nitrogen:['#333978','M0 -33 Q10 -24 28 -22 Q30 19 0 33 Q-28 21 -28 -22 Q-11 -23 0 -33 Z M0 -18 V17 Q13 7 14 -9 Z'],
    sulfide:['#71311a','M0 -35 L35 27 H-35 Z M0 -10 V5 M0 16 V17'],
    ammonia:['#802057','M-27 15 Q-39 4 -28 -10 L-6 -31 H7 L30 -10 Q40 6 28 15 Q19 22 8 31 H-8 Z M-28 -9 L-9 -7 L0 -27 L8 -7 L29 -9 M-9 -7 L0 28 L8 -7']
  };
  function emblem(c,key,y,tint){
    const [dark,d]=emblems[key];
    const width=key==='steam'||key==='polluted'?8:5;
    const fill=key==='steam'?null:gradient(c.createLinearGradient(0,-30,0,30),[light,cream,tint]);
    c.save();c.translate(100,y+3);
    shape(c,d,null,ink+'70',width+2);
    c.translate(0,-3);
    shape(c,d,fill,dark,width);
    if(key==='steam')shape(c,d,null,light,4);
    c.restore()
  }
  function gauge(c,key,t,{color,map}){
    const [dark]=emblems[key];
    const bevel=gradient(c.createLinearGradient(56,18,135,182),copper);
    const bezel=gradient(c.createLinearGradient(0,29,0,175),['#7a3940','#a04128','#ffbb50','#fff8ac']);
    oval(c,100,103,86,86,'#713b37',ink,5);
    oval(c,100,99,86,86,bevel,ink,5);
    oval(c,100,99,74,74,bezel,ink,3);
    for(let i=0;i<8;i++){
      c.save();c.translate(100,99);c.rotate((i+.5)*PI/4);c.translate(0,-80);
      oval(c,0,0,4.5,4.5,'#ffda82','#5f3033',2);
      shape(c,'M-2 -1 L2 1',null,'#904433',2);c.restore()
    }
    shape(c,'M49 34 Q70 17 94 17 M26 64 Q18 79 18 94',null,cream,3);
    const cloud=gradient(c.createRadialGradient(92,111,11,100,99,71),[color,map,dark]);
    const lens=oval(c,100,99,68,68,cloud,ink,4);
    c.save();c.clip(lens);
    // Curling wisps move behind the fixed reflections on the glass.
    for(let i=0;i<3;i++){
      c.save();c.translate(100,99);c.rotate(t*.18+i*2.11+key.length);
      c.translate(0,sin(t*1.6+i)*4);
      shape(c,'M-78 11 Q-58 -26 -30 -16 C-5 -9 0 -45 34 -32 Q62 -21 64 -55 Q65 -87 -15 -83 Z',color+'63');
      shape(c,'M-66 -5 Q-51 -26 -30 -19 Q-16 -16 -9 -33 Q-2 -51 20 -48 Q-8 -61 -17 -37 Q-21 -25 -33 -27 Q-52 -32 -66 -5',light+'4d');
      c.restore()
    }
    bubbles(c,t,34,164,color,Gas.species.indexOf(key));
    emblem(c,key,99+sin(t*1.3)*2,color);
    shape(c,'M44 90 Q47 57 81 45 M90 43 L99 42',null,light+'a8',7);
    shape(c,'M156 102 Q156 140 113 155 Q155 153 156 102',color);
    oval(c,58,61,12,5,light,null,0,-.74);
    sparkle(c,144,70,9);sparkle(c,63,138,6);
    c.restore()
  }

  // Side profiles start and finish under the stopper. Vary the neck width,
  // fill height and silhouette as well as the material inside the vessel.
  const flasks={
    water:    [24,95,'#145099','M76 37 V57 C-6 87 14 182 83 184 H117 C190 182 203 86 124 57 V37 Z'],
    sewage:   [36,86,'#394621','M64 37 V52 Q23 62 23 87 L28 159 Q30 182 52 183 H148 Q170 183 172 159 L177 87 Q177 62 136 52 V37 Z'],
    brine:    [23,95,'#116575','M77 37 V60 L28 96 Q19 103 25 116 L58 174 Q62 183 75 183 H125 Q138 183 142 174 L175 116 Q181 103 172 96 L123 60 V37 Z'],
    oil:      [29,88,'#251a3a','M71 37 Q72 53 54 61 Q14 82 26 117 L48 169 Q55 184 76 184 H124 Q145 184 152 169 L174 117 Q186 82 146 61 Q128 53 129 37 Z'],
    lava:     [42,91,'#921933','M58 37 V58 L24 77 L18 145 L47 182 H153 L182 145 L176 77 L142 58 V37 Z'],
    lox:      [26,85,'#243f98','M74 37 V51 L38 75 V159 L57 182 H143 L162 159 V75 L126 51 V37 Z'],
    lhydrogen:[20,99,'#653b9a','M80 37 V61 C80 74 27 78 27 120 Q27 151 68 172 L81 184 H119 L132 172 Q173 151 173 120 C173 78 120 74 120 61 V37 Z'],
    acid:     [23,108,'#357120','M77 37 V58 L20 153 Q7 181 40 183 H160 Q193 181 180 153 L123 58 V37 Z'],
    metal:    [38,96,'#9e432b','M62 37 V56 Q16 57 16 111 Q15 168 59 170 L67 183 H133 L141 170 Q185 168 184 111 Q184 57 138 56 V37 Z']
  };
  const marks={
    water:'M0 -26 C-4 -14 -22 -3 -19 10 Q-16 25 0 25 Q20 24 19 5 Q18 -3 0 -26 Z M-11 7 Q-11 15 -3 17',
    sewage:'M-17 -21 L17 18 M20 -19 L-19 17 M-9 -3 Q-26 -3 -28 -18 L-17 -21 L-14 -30 Q-2 -26 -9 -3 Z M8 6 Q23 1 28 16 L17 18 L14 27 Q2 26 8 6 Z',
    brine:'M-21 -10 L0 -23 L22 -11 V12 L0 24 L-21 12 Z M-21 -10 L0 1 L22 -11 M0 1 V24',
    oil:'M-27 7 Q-15 -9 0 -1 Q16 7 27 -10 M-24 21 Q-12 7 0 15 Q14 22 25 7 M0 -29 Q19 -10 0 -10 Q-17 -10 0 -29 Z',
    lava:'M-30 21 L-10 -12 H9 L30 21 Z M-18 3 L-9 1 L-4 7 L4 -3 L13 4 L18 1 M0 -21 V-29 M-13 -19 L-21 -26 M14 -20 L21 -26',
    lox:'M0 -25 V25 M-21 -13 L21 13 M-21 13 L21 -13 M-7 -20 L0 -14 L7 -20 M-7 20 L0 14 L7 20 M-21 -5 L-13 -8 L-12 -17 M21 5 L13 8 L12 17 M-21 5 L-13 8 L-12 17 M21 -5 L13 -8 L12 -17',
    lhydrogen:'M0 -27 Q3 -4 22 0 Q5 5 0 27 Q-5 4 -22 0 Q-4 -4 0 -27 Z',
    acid:'M0 -23 L25 19 H-25 Z M0 -7 V3 M0 11 V12',
    metal:'M-26 8 L-18 -9 L8 -19 L25 -10 L28 5 L0 19 Z M-18 -9 L0 -1 L25 -10 M0 -1 V19'
  };
  function stopper(c,w){
    c.save();c.translate(100,0);
    const metal=gradient(c.createLinearGradient(-w,0,w,0),copper);
    c.scale(w/30,1);
    shape(c,'M-25 33 L-27 19 Q-26 12 -18 12 H18 Q27 12 27 19 L25 33 Z',metal,ink,5);
    shape(c,'M-14 18 V27 M-4 18 V27 M6 18 V27 M16 18 V27',null,'#693638',3);
    shape(c,'M-32 29 Q0 24 32 29 Q39 30 38 41 Q38 48 32 48 Q3 45 -32 48 Q-39 48 -38 37 Q-38 30 -32 29 Z',metal,ink,5);
    shape(c,'M-30 34 L-12 33 M-4 33 H2',null,cream,4);
    c.restore()
  }
  function flask(c,key,t,{color,map}){
    const [neck,level,dark,d]=flasks[key];
    const glass=gradient(c.createLinearGradient(22,90,178,104),['#487e96','#d6feff','#73b0ca','#315574','#68b6c7']);
    shape(c,d,glass,ink,6);
    c.save();c.clip(path(d));
    shape(c,d,null,'#16334e95',21);
    shape(c,d,null,'#c1fcff',13);
    c.save();
    c.translate(0,level+sin(2*t)*2);
    const liquid=gradient(c.createLinearGradient(0,0,0,183-level),[color,map,dark]);
    c.translate(sin(t)*11,0);
    shape(c,'M0 0 Q35 -10 86 0 Q118 8 144 -1 Q176 -10 200 0 V110 H0 Z',liquid);
    shape(c,'M0 0 Q35 -10 86 0 Q118 8 144 -1 Q176 -10 200 0 Q174 -17 144 -11 Q93 -2 58 -10 Q26 -16 0 0',color);
    shape(c,'M0 0 Q35 -10 86 0 Q118 8 144 -1 Q176 -10 200 0',null,light,3);
    c.restore();
    bubbles(c,t,level+3,181,color,Liquid.keys.indexOf(key));
    shape(c,'M9 152 Q55 175 95 165 T196 135 V190 H9 Z',dark+'59');
    shape(c,d,null,'#17223688',17);
    shape(c,d,null,'#d3ffffa8',11);
    shape(c,d,null,ink,6);
    const x=100-neck*.82;
    oval(c,x,66,10,4,light,null,0,-.6);
    oval(c,x-12,76,4,3,light,null,0,-.6);
    sparkle(c,149,level+23,8);
    sparkle(c,54,level+40,5);
    c.restore();
    c.save();c.translate(100,level+42);
    shape(c,marks[key],null,dark,9);
    shape(c,marks[key],null,light,4);
    c.restore();
    stopper(c,neck)
  }
  function draw(ctx,category,key,time=0){
    ctx.save();ctx.lineJoin=ctx.lineCap='round';
    if(category==='gas')gauge(ctx,key,time,Gas.types[key==='oxygen'?'air':key]);
    if(category==='liquid')flask(ctx,key,time,Liquid.types[key]);
    ctx.restore()
  }
  return {draw}
})();
