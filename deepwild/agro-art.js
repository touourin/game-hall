// Botanical plates and pasture animals. Each drawing is rooted at (0, 0)
// and faces right. The atlas and the live colony use the same ink drawings.
const AgroArt=(()=>{
  'use strict';
  const {sin,cos,PI}=Math;
  const ink='#291e30',ivory='#fff8d7',white='#fffef5',gold='#ffca57';
  const leafGreen=['#ecfc89','#9dd546','#279864','#146454'];
  const leafBlue=['#bffbef','#57d4bf','#22839c','#24446d'];
  const leafFire=['#ffc666','#ef6531','#90354d','#462b4b'];
  const leafRose=['#ffc396','#f87e80','#b63764','#7b316c'];
  const paths=new Map();
  let c;
  function stroke(d,fill,edge=ink,width=4){
    // Only constant outlines are cached. Animate with local transforms.
    if(!paths.has(d))paths.set(d,new Path2D(d));
    const p=paths.get(d);
    if(fill){c.fillStyle=fill;c.fill(p)}
    if(edge){c.lineWidth=width;c.strokeStyle=edge;c.stroke(p)}
  }
  const wash=(d,fill)=>stroke(d,fill,null);
  const line=(d,edge,width=2)=>stroke(d,null,edge,width);
  function oval(x,y,rx,ry,fill,edge,width=3,angle=0){
    const p=new Path2D();p.ellipse(x,y,rx,ry,angle,0,PI*2);
    if(fill){c.fillStyle=fill;c.fill(p)}
    if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke(p)}
  }
  function tint(top,bottom,...colors){
    const g=c.createLinearGradient(0,top,0,bottom);
    colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));return g
  }
  function local(x,y,a,s,fn){
    c.save();c.translate(x,y);c.rotate(a);c.scale(s,s);fn();c.restore()
  }
  function shine(x,y,r,color=white){
    local(x,y,0,r,()=>wash('M0 -1Q.1 -.11 .79 0Q.11 .09 0 1Q-.1 .09 -.79 0Q-.1 -.1 0 -1',color))
  }
  function light(x,y,r,color){
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');
    oval(x,y,r,r,g)
  }
  function stem(d,color='#7eba50',w=5){
    line(d,ink,w+5);line(d,color,w);line(d,ivory,1.4)
  }
  function leaf(x,y,a,s,palette=leafGreen){
    local(x,y,a,s,()=>{
      stroke('M0 0C-19 -14 -16 -36 3 -54Q5 -43 11 -34Q22 -15 0 0Z',tint(-54,0,...palette),ink,3);
      wash('M1 -48Q-13 -27 -3 -4Q-6 -24 1 -48',ivory+'73');
      line('M0 0Q-3 -20 2 -41M-1 -11L6 -21M-1 -22L-7 -30',palette[0],1.8)
    })
  }
  function grain(t){
    function ear(x,y,a,s){
      local(x,y,a,s,()=>{
        stem('M0 0V-112','#ffe278',4);
        line('M0 -108V-144M-6 -105L-12 -134M6 -105L13 -129','#f5d873',2);
        for(let i=0;i<9;i++){
          const d=i%2?1:-1;
          local(0,-52-7*i,i===8?0:d*.6,.96-i*.015,()=>{
            line('M0 -18L-3 -36','#f8cf65',1.9);
            stroke('M0 0C-12 -7 -8 -19 0 -26Q14 -12 0 0Z',
              tint(-27,0,'#fff6a3',d>0?'#fad34c':'#ffb12e','#c95919'),'#693b27',2.7);
            line('M-3 -10Q-4 -14 -1 -18',ivory,2.6)
          })
        }
      })
    }
    ear(-15,-6,-.44+.04*sin(t*2),.86);
    ear(16,-7,.44+.04*sin(t*2+.8),.8);
    leaf(0,-6,-.48,1.55);leaf(8,-7,.35,1.46);
    ear(1,-5,.035+.04*sin(t*2.1+.5),1.04);
    for(const d of [-1,1])local(2*d,-4,0,1,()=>{
      c.scale(d,1);
      stroke('M0 0Q4 -43 70 -55Q42 -45 35 -31Q23 -9 0 0Z',tint(-55,0,...leafGreen));
      line('M4 -4Q22 -36 54 -48','#ecff99',2.3)
    });
    leaf(-5,-4,-1.22,.97);leaf(0,-2,1.32,.8)
  }
  function frost(t){
    stem('M0 -4Q-21 -56 15 -112M-5 -43Q34 -51 46 -92M-8 -55Q-9 -95 -44 -102','#a5b878',6);
    leaf(5,-103,-.26,1.03,leafBlue);leaf(5,-100,.84,1.05,leafBlue);
    leaf(-26,-73,-.64,1.18,leafBlue);leaf(-36,-67,-1.16,.83,leafBlue);
    leaf(28,-65,.6,1.28,leafBlue);leaf(39,-57,1.23,.8,leafBlue);
    function berry(x,y,s,a){
      local(x,y,a,s,()=>{
        oval(0,0,24,23,tint(-24,22,'#b6fafa','#619ff7','#4054c6','#292a77'),ink,3.5);
        wash('M-22 1Q-22 -29 12 -18Q19 -13 21 -5Q3 -15 -7 -6L-10 -10Z','#d1ffff92');
        stroke('M-6 -16L-12 -21L-4 -19L1 -25L4 -19L13 -21L8 -16L10 -12L1 -14L-6 -10Z','#316498','#192f60',2.1);
        line('M-17 -4Q-19 1 -16 7M8 16L15 11','#d4ffff',3);
        oval(-11,-6,3,3,white);oval(14,3,1.7,2.1,'#9cefff')
      })
    }
    berry(13,-104,.97,.24);berry(-33,-83,1.05,-.42);
    berry(40,-74,.93,.49);berry(3,-66,1.15,.04);
    leaf(-6,-11,-1.06,1.32,leafBlue);leaf(-4,-6,.91,1.07,leafBlue);leaf(0,0,1.45,.9,leafBlue);
    shine(-44,-80,6+sin(2*t)*3);shine(31,-117,9-sin(2*t)*4)
  }
  function cap(t){
    light(0,-82,91,'#49eaff80');
    function umbrella(x,y,a,s,colors){
      local(x,y,a,s,()=>{
        stroke('M-20 -5Q-6 -23 -10 -81L14 -80Q4 -28 23 -6Q2 1 -20 -5Z',
          tint(-73,0,'#167aa7','#adfffa','#7ec4db','#524e97'));
        line('M-1 -55Q0 -24 -8 -12','#e8ffff',3);
        stroke('M-14 -64Q1 -57 17 -64L22 -52L12 -54L10 -48L3 -53L-4 -47L-9 -54L-18 -51Z','#95f5ef',ink,2.5);
        oval(1,-76,53,17,tint(-90,-56,'#45378c','#95f7ff','#1c8a9a'),ink,4);
        for(let j=-3;j<=3;j++)local(1,-80,j*.37,1,()=>{
          c.scale(2.2,1);line('M0 0V16','#31578d',1.2)
        });
        stroke('M-54 -76Q-50 -128 -10 -140L1 -148L11 -141Q48 -130 55 -76Q12 -92 -54 -76Z',
          tint(-146,-77,...colors));
        wash('M-46 -94Q-37 -130 -6 -136Q-30 -125 -35 -107Z','#fffeefa3');
        line('M-47 -81Q9 -97 48 -81','#c9ffed',5);
        for(const [u,v,r] of [[0,-121,8],[-25,-103,5],[21,-109,5],[37,-96,3],[-13,-97,2.5]]){
          light(u,v,r*2.1,'#b0fffab0');oval(u,v,r,r*.86,white)
        }
      })
    }
    umbrella(5,-1,.07,.98,['#a6ffd4','#23e8bf','#0c8aba','#453684']);
    umbrella(-27,-3,-.32,.58,['#ffcef0','#cb7ef7','#844cd4','#42378c']);
    umbrella(28,0,.32,.48,['#b8faff','#5dddeb','#5068c9','#47327b']);
    for(let j=0;j<5;j++){
      const f=(t*.23+j*.2)%1;
      shine((j%2?1:-1)*(51+sin(t+j*4)*9),-50-f*94,6*sin(f*PI),'#cbfffb')
    }
  }
  function salt(t){
    // The pink bracts of a salt spike are dotted with white crystals.
    stem('M0 -2Q-21 -8 -24 -26M0 -2Q23 -8 26 -28','#76c6ae');
    for(const [x,a,s] of [[-19,-.5,.71],[21,.46,.79],[0,-.07,1]])local(x,-8,a+.025*sin(t+x),s,()=>{
      stem('M0 0Q8 -69 0 -134','#faaca0');
      for(let j=0;j<5;j++){
        const y=-38-j*19;
        for(const d of [-1,1])local(j===4?d*2:3,y,d*(.82-.11*j),1.04-.074*j,()=>{
          stroke('M0 0Q-17 -7 -9 -26Q-6 -33 0 -39Q17 -27 12 -12Q8 -3 0 0Z',
            tint(-39,0,...(j>=2?['#ffe6ac','#ff7c79','#bc325b']:['#ffb38f','#e0576e','#7b316c'])),ink,3.3);
          line('M-6 -18Q-7 -24 -2 -29','#ffecb6',3);
          oval(3,-12,2,2,'#fff2e7')
        })
      }
    });
    for(const d of [-1,1]){
      leaf(d*12,-9,d*1.04,1,leafBlue);leaf(d*15,-3,d*1.43,.85,leafBlue)
    }
    for(const [x,y,s] of [[-28,-42,.78],[23,-93,.8],[50,-49,.55],[0,-116,.53],[5,-29,1]]){
      local(x,y,.12,s,()=>{
        stroke('M0 0L-11 -11L0 -26L10 -11Z',tint(-26,0,white,'#c1f5ef','#61a3cc'),ink,2.7);
        line('M0 -22V-5M-7 -11H7',white,2.6)
      })
    }
    shine(21,-112,8+sin(3*t)*3)
  }
  function fodder(t){
    stem('M0 0Q44 -87 -12 -131M13 -43Q-16 -86 -42 -87M15 -83Q33 -110 53 -116');
    for(const [x,y,a,s] of [[-32,-82,-.96,.79],[3,-13,-1.1,1.28],[3,-15,.96,1.38],[7,-82,-1.12,1.1],[12,-78,.15,1.19]]){
      leaf(x,y,a,s)
    }
    function pod(x,y,a,s){
      local(x,y,a,s,()=>{
        stroke('M0 1C-48 -2 -45 -61 -19 -80Q-22 -64 -9 -47Q7 -27 0 1Z',
          tint(-75,0,'#e7ff99','#8ac835','#258d53','#215442'));
        for(let i=0;i<3;i++){
          const u=[-24,-22,-15][i],v=-49+16*i;
          oval(u,v,9,9,tint(v-9,v+9,'#ffffa9','#b2ec54','#5bac35'),'#3f6a2c',2);
          oval(u-1.5,v-4,3.5,2,ivory)
        }
        line('M-26 -64Q-7 -32 -5 -8','#e0f886',2.5)
      })
    }
    pod(-11,-8,-.18,.9);pod(38,-19,.32,1.03);
    for(const [x,y,s] of [[-44,-92,.83],[48,-115,.8],[-11,-130,1.13]]){
      local(x,y+.9*sin(t*2+x),0,s,()=>{
        stroke('M-16 8Q-29 -8 -12 -14Q-5 -28 9 -18Q24 -19 22 -4Q33 8 13 15Q1 29 -10 16Q-25 18 -16 8Z',
          tint(-20,18,white,'#fffcce','#ebbd87'),ink,3.5);
        line('M-10 -2Q1 -17 9 -5Q14 -1 7 5M-12 10Q-6 16 1 11','#d88d59',2.6);
        oval(-5,-7,5,3,white)
      })
    }
  }
  function ember(t){
    stem('M3 0C-73 -53 60 -63 3 -138M-16 -38Q-65 -58 -43 -94M4 -65Q42 -57 49 -97','#bc6431',7);
    for(const [x,y,a,s] of [[-37,-91,-.4,.92],[-31,-81,-1.12,.82],[38,-89,.64,1.16],[4,-119,-.87,.94],[12,-107,.4,.88],[-8,-9,-1.13,1.08],[0,-1,.97,1.24]]){
      leaf(x,y,a,s,leafFire)
    }
    for(const [x,y,a,s] of [[-42,-72,-.46,.83],[42,-80,.36,.84],[5,-110,.09,1.06],[-1,-47,.35,.95]]){
      local(x,y,a,s,()=>{
        light(0,0,43,'#ff5b2480');
        stroke('M-18 -17Q-12 -24 3 -24Q27 -22 20 1Q19 16 1 27Q-24 11 -18 -17Z',
          tint(-23,26,'#ffed94','#ff9732','#ca4417','#6a2133'),ink,3.5);
        wash('M-17 -9L-6 1L-4 13L2 4L13 -2L7 11L1 23Q-10 17 -17 -9','#802638');
        line('M3 -17L-3 -7L5 -4L0 6M-11 -11L-10 -7','#fff3a1',3.2);
        stroke('M-23 -10L-14 -22L-23 -28L-5 -27L0 -36L5 -26L19 -30L16 -20L24 -16L8 -15L0 -21L-8 -15Z',
          tint(-31,-13,'#944438','#362031'),ink,2.7)
      })
    }
    for(let j=0;j<4;j++){
      const f=(t*.43+.25*j)%1;
      shine((j%2?1:-1)*(53+sin(t*3+j)*9),-43-f*106,6*sin(PI*f),'#ffcc66')
    }
  }

  function eye(x,y,r,t,color='#654134'){
    if(cos(t*1.85)>.995){
      local(x,y,0,r,()=>line('M-1 0Q0 .6 1 -.1',ink,.42));return
    }
    oval(x,y,r,r*1.19,ink);
    oval(x+r*.04,y+.52*r,r*.64,r*.39,color);
    oval(x-.32*r,y-.37*r,.35*r,.38*r,white);
    oval(x+.3*r,y+.31*r,.14*r,.14*r,white)
  }
  function puff(t,hop=0){
    const coat=tint(-109,-10,white,'#fff1cd','#f0bc86','#b76045');
    for(const x of [-34,-13,21,42]){
      local(x-8*hop,-8-5*hop,.35*hop,1,()=>{
        stroke('M-8 -21Q-17 -3 -9 4Q-5 8 7 5Q12 2 7 -5L6 -22Z',coat);
        line('M-5 1L-4 4M1 1L2 4','#a9613c',1.7)
      })
    }
    local(-48,-51,.14*sin(t*3),1,()=>{
      stroke('M2 10Q-21 14 -19 -2Q-35 -16 -16 -22Q-16 -35 2 -29Q14 -35 17 -14Z',coat)
    });
    local(0,-2+sin(t*3)*1.2,0,1,()=>{
      stroke('M-54 -55Q-64 -83 -37 -84Q-24 -108 3 -96Q38 -98 45 -72Q65 -52 48 -34Q53 -11 26 -13Q7 -1 -10 -12Q-29 -5 -37 -20Q-62 -16 -58 -39Q-70 -49 -54 -55Z',coat);
      line('M-45 -46Q-49 -34 -37 -37Q-32 -26 -25 -32M-23 -21Q-14 -15 -10 -22','#c4754d',2.4);
      local(18,-55,.048*sin(t*1.42),1,()=>{
        for(const d of [-1,1])local(26*d,-27,d*(.13+.16*sin(t*3+d)*Math.max(0,cos(t*1.2))),1,()=>{
          c.scale(d,1);
          stroke('M-11 6C-29 -32 4 -76 21 -65Q33 -52 27 -33L33 -39Q32 -5 9 6Z',
            tint(-68,4,'#79423b','#d07a49','#ffeac0','#ecc68d'));
          wash('M-4 -4Q-17 -26 15 -53Q27 -21 4 -4Z','#f49086');
          line('M0 -9Q-4 -20 8 -35','#ffd0a0',3)
        });
        stroke('M-48 -8Q-48 -46 -14 -50Q-18 -56 -13 -60Q-9 -54 0 -56Q19 -64 18 -49Q50 -40 49 -11L57 -3L49 -1L54 9Q44 32 13 32Q-8 48 -24 30Q-46 28 -53 13L-47 8L-57 4Z',
          tint(-52,35,white,'#ffeec4','#f5c081'));
        wash('M-46 -10Q-38 -40 -17 -29Q-9 -21 -16 -6Q-25 8 -46 -10M46 -10Q38 -40 21 -29Q13 -18 25 -6Q36 4 46 -10','#dd8956');
        line('M-14 -37Q-9 -31 -2 -37Q3 -29 13 -35','#d18d50',2.2);
        for(const d of [-1,1]){
          eye(22*d+3,-11,8,t+1.9);
          oval(31*d+3,3,8,4,'#ef9580',null,0,d*.1)
        }
        oval(5,10,19,15,'#fff6df');
        stroke('M-1 1Q4 -2 11 1Q12 6 5 8Q-1 6 -1 1Z','#703538',ink,1.9);
        line('M5 8Q3 15 -3 12M5 8Q8 15 13 11',ink,2.2);
        line('M-33 10L-49 7M-33 15L-47 17M37 10L50 6M36 15L48 17','#914432',1.7)
      })
    })
  }
  function beetle(t,lift=0,step=1){
    const shell=tint(-121,-27,'#c9f3d6','#5bafb0','#4a5186','#29263f');
    for(let j=-1;j<=1;j++){
      const stride=(j===0?-1:1)*lift*sin(2*PI*step);
      local(j*35-6+9*stride,-9-.9*sin(t*4+j)-8*Math.max(0,stride),.12*j-.24*stride,1,()=>{
        stroke('M-7 -34L11 -32L8 -12L17 1L10 5L-11 4L-15 -12Z',tint(-30,7,'#85989a','#4b4768','#312642'));
        line('M-9 -12L6 -13','#eb9c5b',4);
        line('M-6 0L-3 -4M2 0L4 -4','#98e8ce',2.8)
      })
    }
    local(0,2*sin(t*2.7),0,1,()=>{
      stroke('M-77 -42L-72 -88L-48 -119L-18 -132L14 -124L41 -96L50 -51L31 -32L-14 -23L-61 -28Z',shell,ink,5);
      stroke('M-74 -77L-40 -96L-18 -132L-47 -120L-71 -88Z','#7dccc0');
      stroke('M-40 -96L-18 -132L14 -123L29 -96L-4 -87Z','#73abbf');
      stroke('M-40 -96L-3 -87L-8 -48L-34 -33L-49 -64Z',tint(-94,-40,'#89bfc0','#3c4973'));
      line('M-67 -84L-49 -112L-27 -124M-34 -98L-19 -123L9 -117','#dbfff3',3.6);
      line('M-69 -60L-50 -74M-38 -80L-12 -74L-14 -54M-61 -40L-46 -46','#ffb44a',4.5);
      line('M-54 -98L-64 -86M-32 -66L-36 -56M-26 -63L-31 -51','#213054',2.3);
      stroke('M-76 -54Q-22 -22 41 -56L38 -39Q-30 -7 -80 -38Z',tint(-56,-27,'#ffdd88','#dd8c31','#a7432f'));
      for(const x of [-66,-47,-28])oval(x,-34-.005*(x+25)**2,3,3,ivory,ink,1.9);
      local(37,-62,-.06*sin(t*2),1,()=>{
        for(const d of [-1,1])local(d*14,-24,d*(.27+sin(t*3+d)*.09),1,()=>{
          c.scale(d,1);stem('M0 0Q-12 -23 13 -38','#714452',4);
          oval(13,-38,6,8,gold,ink);oval(14,-41,2.3,2,ivory)
        });
        stroke('M-33 -17Q-19 -39 9 -33Q39 -27 39 6Q37 34 3 37Q-29 44 -37 14L-43 2Z',tint(-35,39,'#486482','#273149','#35253e'));
        stroke('M-7 -17Q4 -36 4 -66L-6 -77L-2 -92L11 -80L26 -87L25 -69L15 -61L16 -32L11 -17Z',
          tint(-87,-17,'#fff5a5','#f0b13f','#af542a'),ink,3.7);
        line('M7 -65L3 -42','#fff4ad',3);
        for(const d of [-1,1]){
          oval(d*18+3,2,11,15,'#ffa640',ink,3.2);
          eye(d*18+3,2,8,t+.9,'#af5731');
          local(d*19+4,32,d*.27,1,()=>{
            c.scale(d,1);stroke('M8 -12Q14 10 -15 13L-8 6L-13 3L-5 -6Z',tint(-11,12,'#ffd173','#d47028'),ink,3)
          })
        }
        line('M-3 19Q3 24 9 18','#a7e1d6',2.5)
      })
    })
  }
  function glider(t,lift=0){
    const wing=tint(-80,10,'#ecffc7','#56e3c9','#3182a9','#443668');
    const flap=(.44+.2*lift)*sin(t*10)+.09*cos(t*20);
    local(8,-71+sin(t*3)*4,.035*sin(t*2),.85,()=>{
      function fan(x,y,a,s){
        local(x,y,a,s,()=>{
          stroke('M4 5Q-38 12 -47 -16L-33 -14Q-54 -28 -51 -47L-36 -38Q-52 -56 -40 -78Q-26 -57 -5 -45Q19 -25 4 5Z',wing);
          line('M-24 -36L-10 -20M-29 -23L-16 -14M-24 -10L-12 -6','#185b83',3);
          line('M-40 -64Q-28 -46 -14 -40M-42 -37L-33 -31M-36 -11L-31 -8','#c7fff4',3.6)
        })
      }
      fan(-7,-8,.49-flap*.55,.92);
      for(const [x,y,a,s] of [[-19,22,-.32,1.19],[-6,21,-.59,.96]])local(x,y,a+.08*sin(t*3),s,()=>{
        stroke('M3 -15Q-26 11 -60 17Q-39 32 -18 22Q-26 30 -44 35Q9 44 12 -6Z',
          tint(-9,38,'#383466','#1ea2b1','#7aefc2'));
        line('M3 2Q-11 20 -43 20','#c6ffdd',2.9)
      });
      stroke('M-45 -4Q-31 -39 -4 -35C17 -49 48 -19 34 16Q15 51 -33 29L-46 33L-41 17Q-50 9 -45 -4Z',
        tint(-34,40,'#ffb133','#f58123','#ffe481','#fff7d2'));
      line('M-3 15L4 20L10 14M4 6L14 10L20 3','#dc6e25',3.6);
      for(const x of [-7,11])local(x,32,0,1,()=>{
        line('M0 -2Q-5 10 5 6M0 0Q1 9 10 4',ink,4)
      });
      fan(-15,12,-.26+flap,.98);
      local(24,-26,.08*sin(2*t),1,()=>{
        stroke('M-12 -17Q-47 -23 -53 -60Q-37 -42 -19 -48Q-30 -52 -30 -67Q-3 -66 6 -35L10 -48Q28 -31 12 -20Z',
          tint(-67,-17,'#c8ffaf','#36cbae','#264377'));
        line('M-37 -49Q-28 -37 -17 -38M-22 -60L-11 -52','#f1ffe1',3.2);
        stroke('M-31 -7Q-28 -34 -2 -35Q27 -37 31 -10Q35 18 10 27Q-20 37 -33 17L-42 11L-33 7L-39 0Z',
          tint(-32,27,'#ffdb59','#ff9021','#d04522'));
        wash('M-26 -11Q-13 -20 0 -8Q22 -24 30 -7Q35 15 12 24Q-10 32 -30 12L-20 9Z','#fff4c5');
        stroke('M20 -4L53 4L24 10L17 5Z','#ffb433',ink,3);
        line('M24 4L45 4','#a75221',2);
        eye(5,-4,10,t+1.8,'#138279');
        oval(-9,7,7,4,'#ff9470',null,0,.2);
        line('M-7 -22L-1 -25M-15 -18L-11 -21',ivory,3)
      })
    })
  }

  const crops={grain,frost,cap,salt,fodder,ember},animals={puff,beetle,glider};
  function draw(ctx,x,y,scale,fn){
    c=ctx;c.save();c.lineCap=c.lineJoin='round';
    c.translate(x,y);c.scale(scale,scale);
    fn();c.restore();c=null
  }
  function sample(ctx,key,t=0){
    if(Object.hasOwn(animals,key))draw(ctx,key==='puff'?94:100,180,1.04,()=>animals[key](t));
    if(Object.hasOwn(crops,key))draw(ctx,100,179,1.04,()=>{
      c.rotate(.018*sin(t*1.5));crops[key](t)
    })
  }
  function seedling(key,stage){
    const palette=key==='ember'?leafFire:key==='frost'?leafBlue:leafGreen;
    const s=.35+stage*1.3;
    if(key==='fodder'){
      stem('M0 0Q9 -29 0 -47');
      leaf(0,-24,-1.23,s*.82);leaf(0,-29,1.07,s*.84);
      if(stage>.25)oval(0,-50,10,10,ivory,ink);
      return
    }
    const a=key==='grain' ? .52 : 1.12;
    leaf(0,0,-a,s,palette);leaf(0,0,a*.91,s,palette);
    if(stage>.25||key==='salt')leaf(0,0,-.06,s*1.36,key==='salt'?leafRose:palette)
  }
  function crop(ctx,key,stage){
    const paint=Object.hasOwn(crops,key)?crops[key]:grain;
    draw(ctx,0,-3,.081,()=>{
      if(stage===0){
        for(let d=-1;d<=1;d++)oval(d*44,-7,8,6,gold,ink,3,-.55);
        return
      }
      // Buds above the first pair of leaves swell into the mature crown.
      if(stage<.5&&key!=='cap')seedling(key,stage);
      else{
        const s=.22+.78*stage;
        c.scale(s,s);paint(0)
      }
    })
  }
  function animal(ctx,key,x,y,scale,t){
    draw(ctx,x,y,scale,()=>Object.hasOwn(animals,key)?animals[key](t):puff(t))
  }
  // The simulation interpolates the feet. Keep hops and wing beats local
  // to the body so the contact shadow and the selectable cell stay fixed.
  function wild(ctx,key,x,y,t,dir,juvenile,step=1){
    const lift=4*step*(1-step),size=juvenile ? .7:1;
    const height=key==='puff'?lift*2.1:key==='glider'?lift+.45+.36*sin(t*4):0;
    draw(ctx,x,y,size,()=>{
      oval(0,-.4,6.4-height*.72,.97,'#120f2575');
      c.scale(dir<0?-1:1,1);
      local(0,-height,lift*(step-.5)*.4,.09,()=>animals[key](t,lift,step));
      if(juvenile)local(-6,-15.2-height+.36*sin(t*4),-.12,2.05,()=>{
        stroke('M0 1.25C-2.8 -.3 -1 -2.16 0 -.94C1 -2.16 2.8 -.3 0 1.25Z','#ff8a94',ink,.4);
        oval(-.68,-.62,.32,.22,ivory)
      })
    })
  }
  function carrier(ctx,key,x,y,t,dir){
    draw(ctx,x,y,1,()=>{
      c.scale(dir<0?-1:1,1);
      // Suspend the basket from the near wrist, clear of the resident's face.
      local(3.3,-6.6,.044*sin(7*t),1,()=>{
        line('M-1 0Q4 -6 9.7 1',ink,1.32);
        line('M-1 0Q4 -6 9.7 1',gold,.68);
        oval(5.1,.72,4.83,1.47,'#6c3635',ink,.59);
        local(5,1.8,0,.048,()=>animals[key](t));
        stroke('M.38 .71Q5 2.21 9.82 .71L9 4Q5.2 5.4 1.27 4Z',tint(1,4.5,'#ffdd87','#d78b40','#884536'),ink,.59);
        line('M2.43 1.8L3.1 4M7.7 1.8L7 4M1.1 2.62Q5 3.78 9.22 2.59','#87442e',.39);
        line('M.32 .68Q5 2.21 9.85 .68','#ffe196',.57);
        oval(5.1,2.8,.98,1.1,'#6af3cb',ink,.39)
      })
    })
  }
  function captureMark(ctx,x,y,t,priority,carrying){
    const rim=priority?'#ff9166':carrying?'#7bffd1':gold;
    draw(ctx,x,y+.35*sin(4*t),1,()=>{
      oval(0,0,4.4,4.4,ink,ink,1);
      oval(0,0,4,4,carrying?'#104741':'#563732',rim,.87);
      if(carrying){
        line('M-2.7 0L0 -2.45L2.7 0',ivory,1);
        wash('M-2 -.27L0 -1.99L2 -.27V2.13H.63V.5H-.63V2.13H-2Z',ivory)
      }else{
        oval(0,-1.81,.79,1,ivory);
        for(const d of [-1,1])oval(d*1.94,-.91,.73,.95,ivory,null,0,d*.43);
        wash('M-1.8 .92Q0 -1.99 1.8 .92Q2.98 3.19 0 2.13Q-2.98 3.19 -1.8 .92Z',ivory)
      }
    })
  }
  return {sample,crop,animal,wild,carrier,captureMark}
})();
