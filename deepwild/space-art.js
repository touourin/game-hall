// Celestial atlas and the first landing site. All paths use continuous coordinates.
(() => {
  'use strict';
  const {sin,cos,PI}=Math,tau=2*PI;
  const ink='#271e35',steel='#435572',cream='#fff2c9',brass='#ffb039',snow='#fffdec';
  const env=[
    {rim:'#88f4ed',inner:'#ffffb7',leaf:'#59e998',under:'#206871',bud:'#ffcc3f',tip:'#a5ffec',blue:'#41eef0'},
    {rim:'#ffab64',inner:'#fff2b2',leaf:'#f38541',under:'#8e3548',bud:'#ff6757',tip:'#ffc765',blue:'#68e7e6'},
    {rim:'#b1a9ff',inner:'#ffdefd',leaf:'#7accf6',under:'#594c9a',bud:'#fc8aff',tip:'#f8abff',blue:'#94eaff'}
  ];
  const curves=new Map();
  let c;
  function paint(p,f,b,w){
    if(f){c.fillStyle=f;c.fill(p)}
    if(b&&w){c.strokeStyle=b;c.lineWidth=w;c.stroke(p)}
  }
  function path(d,f,b=ink,w=.78){
    let p=curves.get(d);
    if(!p){p=new Path2D(d);curves.set(d,p)}
    paint(p,f,b,w)
  }
  const wash=(d,f)=>path(d,f,null);
  const pen=(d,b,w=.45)=>path(d,null,b,w);
  function oval(x,y,rx,ry,f,b=null,w=.55,a=0){
    const p=new Path2D();p.ellipse(x,y,rx,ry,a,0,tau);paint(p,f,b,w)
  }
  function box(x,y,w,h,k,f,b=ink,l=.68){
    const p=new Path2D();p.roundRect(x,y,w,h,k);paint(p,f,b,l)
  }
  function stops(g,colors){
    for(let i=0;i<colors.length;i++)g.addColorStop(i/(colors.length-1),colors[i]);return g
  }
  const grad=(x,y,u,v,...colors)=>stops(c.createLinearGradient(x,y,u,v),colors);
  const radial=(x,y,r,...colors)=>stops(c.createRadialGradient(x,y,0,x,y,r),colors);
  function halo(x,y,r,color){
    oval(x,y,r,r,radial(x,y,r,color+'8f',color+'30',color+'00'))
  }
  function local(x,y,k,a,fn,sy=k){
    c.save();c.translate(x,y);c.rotate(a);c.scale(k,sy);fn();c.restore()
  }
  function start(ctx,x,y,k=1){
    c=ctx;c.save();c.translate(x,y);c.scale(k,k);c.lineCap=c.lineJoin='round'
  }
  function finish(){c.restore();c=null}
  function star(x,y,k,col=snow){
    local(x,y,k,.08,()=>{
      wash('M-6 0 Q-1.3 -.7 0 -10 Q1.3 -.7 6 0 Q1.3 .7 0 10 Q-1.3 .7 -6 0Z',col)
    })
  }
  function wisps(x,y,k,a,f) {
    local(x,y,k,a,()=>{
      wash('M-50 4 Q-33 -1 -24 0 Q-16 -7 -8 -5 Q3 -15 19 -7 Q29 -2 40 -5 Q29 1 18 0 Q11 7 -1 5 Q-13 10 -33 5Z',f);
      pen('M-27 11 Q-11 13 0 10 M25 4 L40 0 M45 -6 L52 -9',f,2)
    })
  }

  // Shallow continental shelves and drifting cloud banks.
  function ocean(t){
    oval(0,0,102,102,radial(-42,-56,175,'#a3fff9','#31d6d1','#219fc2','#1c608f','#223966'));
    wash('M-117 -5 Q1 -48 94 -64 Q45 -48 20 -30 Q-28 -23 -117 15Z M-70 65 Q6 7 107 0 Q30 23 -52 78Z',
      '#99fff843');
    const coast='M-110 -15 Q-96 -36 -83 -41 L-71 -56 L-50 -55 L-52 -63 L-37 -71 L-14 -77 L1 -73 L10 -78 L22 -71 L10 -58 L-5 -56 L-10 -46 L4 -46 L0 -39 L13 -35 L8 -23 L-2 -18 L-10 -18 L-18 -6 L-29 -3 L-31 8 L-18 14 L-5 10 L9 19 L13 27 L30 31 L29 39 L14 49 L10 66 L-3 71 L-7 83 L-20 88 L-26 76 L-24 62 L-31 54 L-30 39 L-39 34 L-44 24 L-41 15 L-50 8 L-61 8 L-76 0 L-85 -13 L-96 -11Z M30 -94 L54 -76 L56 -66 L70 -64 L76 -53 L71 -44 L82 -39 L86 -26 L73 -14 L58 -20 L42 -14 L33 -18 L38 -30 L29 -36 L40 -54 L32 -65 L20 -79Z M105 0 L84 3 L80 -4 L67 -8 L55 0 L47 13 L57 23 L57 34 L70 36 L73 48 L84 57 L110 50Z';
    local(0,4,1,0,()=>path(coast,'#156980','#16375976',5));
    path(coast,grad(-57,-68,39,77,'#d4ec79','#7dcc67','#46ac6a','#208568'),'#ffeda3',2.5);
    wash('M-81 -33 L-61 -38 L-45 -34 L-38 -47 L-23 -43 L-38 -30 L-39 -23 L-24 -24 L-18 -12 L-34 -12 L-42 -4 L-48 -3 L-63 -12 L-76 -19Z M-37 23 L-17 22 L-12 29 L8 35 L-4 51 L-14 51 L-19 36Z M52 -51 L66 -47 L71 -35 L64 -24 L55 -27 L45 -21 L49 -32 L40 -34Z',
      '#2a9b61');
    wash('M-58 -20 L-48 -42 L-43 -26 L-34 -32 L-26 -22 L-40 -15Z M-20 35 L-11 30 L0 45 L-7 43 L-12 39Z M42 -57 L47 -67 L53 -56Z','#4b9466');
    wash('M-54 -30 L-48 -42 L-45 -34 L-49 -36Z M-40 -28 L-34 -32 L-31 -28Z M-18 34 L-11 30 L-8 35Z M45 -61 L47 -67 L50 -62Z','#fff6ca');
    for(const [x,y,a,b] of [[14,-12,5,3],[24,-15,3,6],[9,-7,2,2],[34,55,4,8],[42,45,2,3],[-59,22,4,2],[-66,31,2,2],[63,-2,4,2],[-78,54,3,7]]){
      oval(x,y,a,b,'#a4d85f','#ffedad',1.4,.6)
    }
    wash('M-76 -79 L-45 -91 L-24 -84 L-6 -90 L10 -88 L24 -97 L54 -82 L76 -111 L-63 -109Z M-74 70 L-54 74 L-44 84 L-31 82 L-22 90 L-4 92 L15 85 L31 90 L49 82 L65 88 L78 111 L-65 111Z','#defcf1');
    const drift=sin(t*.3)*4;
    wisps(-50+drift,-49,.88,-.21,'#fffee9dd');
    wisps(50-drift,-46,.87,-.13,'#edfffae9');
    wisps(-12+drift,4,.65,-.25,'#ffffebe6');
    wisps(25+drift,54,1.16,-.28,'#cdffffbd');
    wisps(-68-drift,41,.63,-.18,'#d2fffde8');
    pen('M-84 0 Q-44 -20 -12 -18 M-54 55 Q-42 50 -34 49 M23 26 Q41 13 68 8 M73 5 L85 1 M-37 -73 Q-25 -80 -12 -81','#defff5bf',2.1);
    pen('M-2 -19 Q-12 -30 -19 -24 L-25 -33 M-24 13 L-29 4 L-43 -9 M-17 78 L-13 70 L-16 54 L-8 50 L-1 55 M-8 50 L-4 40','#b7f9ba',1.2);
    pen('M-77 10 Q-65 18 -58 13 M-77 16 L-69 18 M4 14 L15 16 M27 18 L33 15 M29 64 L21 70 M19 68 L15 70','#e4fffba3',1.5)
  }
  function caldera(x,y,k,a,t){
    local(x,y,k,a,()=>{
      oval(0,2,22,14,'#612035');
      oval(0,0,21,13,grad(-2,-12,6,14,'#ffad57','#b34428','#592035'),'#652539',1.8);
      oval(0,-2,15,8,'#612032','#ec6728',2);
      oval(-1,0,13,5,grad(0,-5,0,4,'#f4461e','#ffad30','#ffde58'));
      pen('M-10 -1 L-4 -3 L4 0 L9 -1','#fff179',1.4);
      halo(0,-2,19+sin(t*1.8)*2,'#ff8328')
    })
  }
  function lava(t){
    oval(0,0,102,102,radial(-43,-58,160,'#ffc265','#f86b26','#ae3628','#742031','#3e1840'));
    const plates='M-99 -14 L-76 -23 L-64 -56 L-49 -53 L-28 -77 L-9 -71 L8 -82 L19 -99 L52 -100 L34 -77 L48 -66 L21 -47 L8 -48 L3 -37 L-10 -39 L-35 -21 L-35 -6 L-62 -6 L-83 11 L-102 4Z M-92 34 L-58 4 L-32 2 L-18 -16 L9 -32 L20 -21 L13 -8 L29 11 L23 26 L15 19 L-8 33 L-29 30 L-36 51 L-55 62 L-73 59Z M24 -46 L54 -66 L61 -79 L84 -74 L77 -55 L90 -39 L76 -32 L67 -18 L43 -13 L27 -20Z M84 -26 L117 -28 L109 37 L80 42 L76 28 L54 35 L36 21 L46 8 L29 -4 L47 -7 L69 -13Z M-44 68 L-31 57 L-17 42 L-2 46 L16 29 L41 43 L56 41 L59 55 L82 62 L52 85 L28 86 L16 103 L-39 99Z';
    path(plates,grad(-50,-71,43,76,'#dc6036','#a5372c','#692a34','#462139'),'#ffd252',3.4);
    wash('M-67 -22 L-61 -38 L-49 -37 L-40 -51 L-22 -54 L-32 -37 L-43 -35 L-53 -18Z M-59 27 L-44 14 L-32 14 L-23 3 L-1 -10 L13 13 L-19 19 L-42 36 L-64 48Z M-21 70 L4 55 L17 54 L36 62 L22 75 L-7 78Z M54 0 L72 -7 L85 14 L74 25 L60 16 L51 24 L46 15Z','#35183380');
    const flow='M-104 27 L-79 15 L-62 0 L-39 -1 L-27 -14 L-17 -27 L0 -34 L12 -42 L23 -40 L36 -54 L51 -60 L68 -87 M10 -39 L25 -21 L22 -10 L35 4 L33 27 L48 39 L69 34 L85 54 M-43 89 L-49 64 L-32 58 L-27 41 L-5 39 L13 24 L34 29 M29 -1 L51 -10 L68 -14 L84 -29 L111 -25 M-29 -10 L-45 -15 L-53 -32 L-62 -36';
    pen(flow,'#ff531166',10);pen(flow,'#ff8e1e',5.8);pen(flow,'#fff18c',2.3);
    pen('M-18 -28 L-14 -43 L-3 -51 M-46 2 L-53 16 L-68 20 M23 20 L11 10 L12 3 M-14 41 L-6 53 L9 57 L20 70 M41 -13 L51 -23 L66 -26 M-76 -34 L-70 -48 L-58 -55','#ffc345',1.8);
    pen('M-44 -19 L-43 -25 L-51 -28 M-38 -3 L-32 9 L-17 10 M4 -14 L8 -19 L7 -26 L11 -30 M35 23 L39 18 L45 17 L49 12 M-7 38 L-19 45 L-23 63 M18 76 L7 68 L-3 67 L-6 77 L-18 86 M40 -49 L47 -44 L44 -37 L53 -32','#ff9765',1.1);
    caldera(-47,-53,1.03,-.4,t);caldera(-15,9,.86,-.16,t);
    caldera(58,-34,.57,-.25,t);caldera(29,64,.9,-.17,t);
    for(let i=0;i<24;i++){
      const x=sin(9*i+5)*86,y=cos(4.2*i+2)*74;
      oval(x,y,1+i%3,.8+i%2,'#ffcc50',null,0,-.3)
    }
    wisps(12,-71,.74,-.27,'#ffd8a396');wisps(-66,36,.68,-.33,'#ffbd9973');
    wisps(75,4,.91,-.26,'#f1ad817b')
  }
  function ice(t){
    oval(0,0,103,103,radial(-45,-64,172,'#f1fcff','#66d7ff','#737bdd','#524095','#402a73'));
    local(0,0,1,-.32,()=>{
      wash('M-98 -68 Q-14 -9 97 -56 L110 -27 Q8 20 -105 -39Z','#716bd0');
      wash('M-108 -15 Q-12 36 106 -9 L98 9 Q-10 50 -102 10Z','#8ee2fa');
      wash('M-96 12 Q-2 57 101 17 L89 46 Q-34 68 -88 37Z','#9986ef');
      wash('M-103 -78 L-42 -110 L41 -104 L99 -76 L68 -59 L57 -61 L46 -41 L35 -48 L23 -38 L17 -47 L-13 -24 L-21 -34 L-44 -28 L-60 -49 L-85 -51Z',
        grad(0,-85,-8,-23,'#f1ffff','#c6ecff','#68cbf8'));
      wash('M-83 -78 L-29 -106 L56 -97 L77 -67 L58 -74 L46 -59 L28 -65 L22 -51 L-1 -40 L1 -60 L-27 -39 L-30 -52 L-55 -51 L-71 -66Z','#e7ffff');
      wash('M-91 55 L-75 43 L-49 63 L-26 50 L-14 65 L4 60 L16 70 L32 53 L59 53 L65 37 L82 49 L93 100 L-64 109Z','#9bcbfa');
      wash('M-77 61 L-54 70 L-33 60 L-21 79 L4 67 L23 79 L42 67 L67 74 L78 103 L-49 110Z','#d4e9ff');
      pen('M-96 -25 Q-47 3 20 0 M46 -5 L69 -10 M-64 13 Q-11 31 32 21 M-44 44 Q-16 52 24 49','#e2f5ffbd',2.3);
      pen('M-67 -64 L-51 -54 L-46 -39 L-38 -34 M-46 -39 L-35 -49 M-26 -65 L-15 -59 L-15 -46 L-8 -28 M15 -59 L29 -77 L49 -78 M-12 66 L-19 76 L-17 90 M38 60 L47 76 L68 86','#adcaff',1.4);
      pen('M-47 -10 Q-14 -2 13 -4 M-37 23 Q8 36 59 24 M3 45 L27 42 M34 38 L43 36','#f7fbff9e',1.25);
      wisps(-38+sin(t*.29)*5,-12,.8,.23,'#eee4ffbf');
      wisps(52,15,.8,-.14,'#f9f3ffd2')
    })
  }
  function rings(front){
    local(0,0,1,-.34,()=>{
      const a=front?0:PI;
      for(const [rx,ry,w,shade] of [[127,35,1.9,'#dae7ff'],[122,32,6.2,'#8075be'],[122,32,3.8,'#f3defe'],[117,27,2.3,'#aaa0ed'],[111,23,2,'#f7dbff']]){
        c.beginPath();c.ellipse(0,0,rx,ry,0,a,a+PI);
        c.strokeStyle=shade;c.lineWidth=w;c.stroke()
      }
      if(front){
        pen('M-122 3 Q-108 24 -23 30 M10 31 L38 30','#fffcef',2.3);
        oval(-76,31,2.6,2.2,'#ffeab7');oval(73,24,1.7,1.5,'#cafbff')
      }
    })
  }
  function planet(ctx,id,x,y,r,t=0){
    start(ctx,x,y,r/100);
    const k=env[id]||env[0];
    oval(0,0,125,125,radial(0,0,125,k.rim+'00',k.rim+'00',k.rim+'29',k.rim+'98',k.rim+'00'));
    if(id===2)rings(false);
    oval(0,0,101.4,101.4,ink,k.rim,3);
    c.save();c.beginPath();c.arc(0,0,99,0,tau);c.clip();
    if(id===1)lava(t);else if(id===2)ice(t);else ocean(t);
    // A transparent twilight crescent, accentuated with edge light.
    oval(0,0,102,102,radial(-42,-52,164,'#ffffcc36','#ffffcc08','#4c276006','#1d143a51','#170e34b7'));
    wash('M24 -101 C126 -15 16 118 -93 46 L-106 117 L108 113 L131 -103Z','#1e124128');
    oval(0,0,99,99,radial(0,0,99,'#ffffff00','#ffffff00','#ffffff00','#ffffff00',k.rim+'65'));
    pen('M-93 -18 Q-81 -74 -26 -91 M-71 -53 L-54 -71 M-16 -94 L-8 -95','#fffad6c9',2.4);
    c.restore();
    oval(0,0,99.2,99.2,null,grad(-60,-85,40,90,'#fffbe4',k.rim,'#31274b'),2.2);
    if(id===2)rings(true);
    for(const [u,v,size] of [[-87,-60,.92],[78,-77,.64],[73,85,.93],[-45,105,.38],[-106,9,.42]]){
      const k=size*(.92+.26*sin(t*2.1+u));
      halo(u,v,k*12,'#ffface');star(u,v,k)
    }
    finish()
  }

  // The shell is suspended on two sprung outriggers. The large glazed hatch opens
  // over a short rung ladder, between the paired vectoring thrusters.
  function rivet(x,y,r=.47){
    oval(x,y,r,r,'#855245',ink,.26);
    oval(x-.1,y-.14,r*.52,r*.46,cream)
  }
  function leg(){
    path('M11 -13.7 L16.4 -16.1 L23.2 -2.2 L18.5 -1.5Z',grad(12,-8,20,-12,'#ffb339','#ae5127','#763729'),ink,1);
    pen('M14.5 -11.6 L19.7 -2.7','#ffe6ab',.66);
    local(18.1,-9.1,1,-.48,()=>{
      box(-1.7,-6.3,3.5,12,.72,grad(-2,0,2,0,'#52556a','#cce5e8','#79849b','#45546c'),ink,.74);
      box(-2.5,-4.7,5,6.6,.7,'#52586c',ink,.8);
      for(let i=0;i<4;i++)pen(['M-2 -3.7 L2 -3.1','M-2 -2.2 L2 -1.6','M-2 -.7 L2 -.1','M-2 .8 L2 1.4'][i],'#efac46',.64)
    });
    path('M15.6 -.4 L16.4 -2.2 Q20.4 -5.2 23.2 -3.8 L25.4 -.8 Q25.6 .1 24.5 .1 L17.2 .1Z',
      grad(19,-4,19,0,'#8799a8','#4b5268','#28213b'),ink,.94);
    pen('M17.1 -1.8 L23.5 -1.8','#ffb54b',.64);rivet(20.4,-3.05,.56)
  }
  function thruster(t,k){
    path('M11.1 -18 Q17.5 -20 19 -15 L17.3 -8.8 L11.5 -8.6Z','#42516b',ink,.94);
    path('M11.2 -11.1 L16.9 -11.4 L18.6 -6 Q14.4 -4.8 9.7 -6Z',
      grad(10,-9,18,-9,'#478098','#aac3c8','#485671','#28283f'),ink,.86);
    oval(14.2,-6.1,4.35,1.14,'#122e42',ink,.74);
    oval(14.2,-6.1,3,.54,k.blue);
    halo(14.2,-6,3.7+.44*sin(t*3),k.blue);
    pen('M12.2 -10 L11.8 -8 M15.5 -10 L15.8 -8',ink,.36)
  }
  function bumper(k,t){
    box(17.5,-30.8,5.6,16.1,2.4,grad(18,-30,24,-22,'#f8edd9','#9396a1','#5a5d79'),ink,1);
    box(20.6,-27.3,3.45,8.85,1.1,grad(20,-28,24,-17,'#ffd583','#ed7229','#ab4227'),ink,.89);
    pen('M22 -26 L22 -23.5','#fff5c2',.72);
    oval(20,-16.8,3.75,3.75,'#67697c',ink,.9);
    oval(20,-16.8,2.27,2.27,'#24314a',ink,.45);
    oval(20,-16.8,1.25,1.25,k.blue);
    halo(20,-16.8,3.2+.72*sin(t*2.6),k.blue)
  }
  function visor(k,t){
    oval(0,-26.3,12.45,12.3,'#745052',ink,.97);
    oval(0,-27.1,12.12,12.02,grad(-5,-39,2,-16,'#fff6c7','#edc269','#d57628','#994534'),ink,.84);
    for(let i=0;i<8;i++)rivet(cos((i+.5)*PI/4)*11.04,-27.1+sin((i+.5)*PI/4)*11.04,.45);
    oval(0,-27.1,9.97,9.97,'#2d374f',ink,.82);
    oval(0,-27,8.79,8.74,radial(-1,-19,15,'#7cfff3','#19c5bf','#098fa9','#12557e','#172f55'),'#13354a',.54);
    wash('M-7.1 -22.3 Q-4 -26 -1 -25.8 Q4 -26.4 8 -30.2 Q8.3 -26.4 6.2 -25.7 Q3 -23.8 -7.1 -22.3Z','#4eddd35e');
    wash('M-7.7 -26.6 Q-7.5 -35.5 1.4 -34.9 L-.2 -33.2 Q-4.8 -32.3 -7.7 -26.6Z','#d6fff4cc');
    pen('M-6.6 -24.8 L2.1 -33.4 M-4.1 -24.9 L-.5 -28.3 M3.1 -30.9 L4.2 -32','#a1f8f39e',.78);
    pen('M2.5 -19.8 Q6.9 -21.4 7.7 -25.1','#9bfff0',.61);
    oval(-3.67,-32.2,1.9,.91,snow,null,0,-.67);
    oval(-6.1,-29.8,.59,.59,'#fffccf');
    halo(.4,-20.7,6.6+.85*sin(1.45*t),k.blue);
    star(4.6,-29.4,.25+.05*sin(t*2.1));
    // Brass dog catches on either side of the hatch.
    for(const x of [-12.7,10.3]){
      box(x,-28.9,2.4,4.5,.61,'#935430',ink,.52);
      box(x+.18,-28.6,1.9,2.85,.44,'#ffcb4e',ink,.31);
      rivet(x+1.2,-27.4,.33)
    }
  }
  function pod(ctx,id,x,y,t=0){
    start(ctx,x,y);
    const k=env[id]||env[0];
    oval(0,-.21,25.8,2.24,'#14112c60');
    // Low-frequency beacon on a flexible antenna.
    pen('M-13 -37 L-16.8 -49.7',ink,1.92);
    pen('M-13.2 -37.7 L-16.8 -49.7','#e7e8d0',.68);
    box(-16.2,-44.4,4.5,6.6,1.2,'#6e6e7f',ink,.85);
    oval(-16.85,-49.8,1.97,2.04,'#e75028',ink,.8);
    oval(-17.2,-50.3,1.1,1.05,sin(t*3.9)>.35?'#fff2a3':'#ff9e41');
    halo(-16.9,-49.7,3.5+1.2*sin(t*3.9),'#ff9f3f');
    path('M8 -41 L9 -45 Q13 -49 15 -45 L14 -38Z','#535e78',ink,.9);
    pen('M10.4 -44.5 L13.1 -45.4','#bdc8c8',.6);
    box(-8,-47.2,16,6.5,2.8,grad(0,-47,0,-41,'#ddf5eb','#9ca9b6','#575272'),ink,1);
    box(-4.6,-48.6,9.2,4.2,1.7,'#f99927',ink,.89);
    pen('M-3.4 -47.3 L2.1 -47.3',cream,.64);
    for(const side of [-1,1])local(0,0,side,0,()=>{leg();thruster(t,k);bumper(k,t)},1);
    path('M-16.1 -17 L16.4 -15.8 L12.8 -8 Q0 -3.3 -12.4 -8Z',
      grad(0,-15,0,-7,'#acafb5','#54586e','#342c47'),ink,1.1);
    pen('M-11 -9.5 L-8 -8.6 M11 -9.5 L8 -8.6','#ffcf62',.6);
    // Molded enamel shell with two warm ceramic heat shields.
    const shell='M-17.4 -33 C-15.3 -40.7 -11 -44 -4.6 -44.1 L6 -44.1 Q14.4 -43.5 17.6 -33.2 L20.8 -18.8 Q21 -14 15.4 -11.9 Q3.3 -8.2 -13.1 -11.4 C-19.3 -12.6 -22 -15.5 -20.4 -21.8Z';
    path(shell,grad(-12,-42,9,-8,'#fffdea','#ffefd0','#e8d3c4','#93a5b1','#6f7b91'),ink,1.26);
    wash('M-16.7 -32.5 Q-15.7 -42.6 -5 -43.1 Q-12.5 -38.9 -13 -30.8 L-18.4 -22Z','#ffffffb7');
    wash('M5 -43.4 Q15 -42.3 17 -32.4 L20.3 -19.6 Q20.9 -15.1 15 -12.8 L8 -11.3 Q16.7 -19.3 14.3 -30.8Z','#55547940');
    for(const side of [-1,1]){
      local(0,0,side,0,()=>{
        path('M5 -44 Q14.2 -43.8 17.4 -33.5 L18 -30.4 L14 -28 L12.1 -31.7 Q9.6 -37.4 6.3 -38.1Z',
          grad(10,-43,14,-29,'#ffd572','#ff9f28','#db5423'),ink,.75);
        pen('M8.4 -42.8 Q14.1 -40.4 15.2 -35',cream,.67);
        path('M13.7 -25.4 L18.4 -29.2 L20.7 -18.6 Q20 -14.2 14.3 -12.4 L8.4 -11.5 L8.7 -15.1 L12.5 -17.3Z',
          grad(14,-26,16,-12,'#ffda67','#ff8b21','#ab4428'),ink,.79);
        pen('M16 -24.8 L17.4 -19.7 M15.5 -17.2 L13.2 -15.9 M16.4 -16.5 L14 -15','#833835',.46);
        box(14,-23.4,4.7,3.4,1,steel,ink,.62);
        pen('M15.1 -21.9 L17.3 -21.9',k.inner,1);
        halo(16.4,-21.8,4.7,k.bud);rivet(16,-14.9)
      },1)
    }
    pen('M-5 -42.3 L4.5 -42.3 M-3.4 -41 L3.1 -41','#7f756a',.53);
    visor(k,t);
    box(-6.8,-14.7,13.6,4.15,1.2,'#364254',ink,.73);
    for(let i=-2;i<=2;i++){
      const lit=sin(t*3.5-i*.9)>-.64;
      box(i*2.5-.74,-13.64,1.56,1.92,.39,lit?k.blue:'#377a83',ink,.24)
    }
    // Folded-down access ladder.
    for(const side of [-1,1]){
      pen(side<0?'M-3.8 -10 L-5.3 -1.5':'M3.8 -10 L5.3 -1.5',ink,1.9);
      pen(side<0?'M-3.8 -10 L-5.3 -1.5':'M3.8 -10 L5.3 -1.5','#bac1bd',.95)
    }
    for(let j=0;j<3;j++){
      const w=4.4+j*.55,v=-9.2+3.06*j;
      box(-w,v,w*2,1.75,.3,'#b47741',ink,.54);
      box(-w+.33,v+.16,2*w-.74,.57,.18,'#ffe7a4',null)
    }
    finish()
  }

  // Cave understory. Swell and sway have intentionally different periods.
  function leaf(k,x,y,size,a){
    local(x,y,size,a,()=>{
      path('M0 0 C-4 -3 -1 -8 0 -11 C2 -9 4 -4 0 0Z',
        grad(0,-11,1,0,k.tip,k.leaf,k.under),ink,.57);
      pen('M0 -1 L.3 -7',k.inner,.31)
    })
  }
  function bulb(k,x,y,size,phase){
    local(x,y,size,.13*sin(phase),()=>{
      halo(0,3,6+.5*cos(phase),k.bud);
      oval(0,3.92,1.34,2.01,k.inner,ink,.37);
      path('M-3.7 3.9 Q-2.5 2 -2.8 .1 Q-1.5 -3.1 1 -2 Q3 -.9 3.2 2 L4 3.8 Q3.1 5 1.5 4.1 Q.2 3.3 -1 4 Q-2.3 4.9 -3.7 3.9Z',
        grad(0,-2,0,4,k.under,k.bud,k.inner),ink,.5);
      pen('M-1.9 1.4 Q-1 -.5 -.2 0 M1.7 2 L2.1 3',cream,.52);
      oval(-1.5,2.2,.3,.37,snow);halo(0,4.8,3.3,k.inner)
    })
  }
  function bells(k,t){
    local(0,0,1,.061*sin(t*1.9),()=>{
      const branch='M-1 -.4 C-1.4 -6 1 -14 -4 -15 Q-6 -15.6 -6 -12 M0 -.1 C-1 -9 -1 -19 3 -20 Q6 -20 6 -18';
      pen(branch,ink,1.23);pen(branch,k.leaf,.58);
      leaf(k,-.6,-11,.77,-.49);
      bulb(k,-5.8,-12,.75,t*2.4);bulb(k,6,-17.3,1,t*2.9+1)
    });
    leaf(k,-1,0,.77,-.97);leaf(k,0,0,.84,.74);leaf(k,-1,0,.52,-.48)
  }
  function fern(k,t){
    for(const side of [-1,1]){
      local(0,0,side>0?1:-.77,.06*sin(t*2.2),()=>{
        pen('M-.6 0 Q-.3 -9 7 -15',ink,1.3);pen('M-.6 0 Q-.3 -9 7 -15',k.leaf,.66);
        for(let i=0;i<4;i++){
          const x=.32*i*i,y=-2.8-3*i;
          leaf(k,x,y,.56-.048*i,-.26+.11*i);
          leaf(k,x,y,.66-.062*i,1.39-.13*i);
        }
        halo(7,-15.1,4.3,k.tip);oval(7,-15.3,1.09,1.61,k.inner,ink,.32,.66)
      },side>0?1:.77)
    }
    leaf(k,-.5,0,.57,-1.2);leaf(k,0,0,.54,.86)
  }
  function fan(k,t){
    for(let i=-1;i<=1;i++){
      local(.65*i,-.6,1-Math.abs(i)*.2,.52*i+.04*sin(1.9*t+i),()=>{
        pen('M0 0 Q-2 -6 0 -11',ink,1.3);pen('M0 0 Q-2 -6 0 -11',k.leaf,.73);
        halo(0,-13.6,5.7+.7*sin(t*2+i),k.tip);
        path('M0 -9 Q-5 -11 -2 -15 L0 -19 Q5 -13 2 -10Z',grad(-1,-18,0,-9,k.inner,k.bud,k.under),ink,.6);
        pen('M-1.4 -12.3 L-.5 -15.4',cream,.59);
        oval(.45,-11.3,.5,.57,k.tip)
      })
    }
    leaf(k,-1,0,.69,-.93);leaf(k,.4,0,.63,.8);leaf(k,.7,0,.53,-.45)
  }
  function plant(ctx,id,x,y,t=0,variant=0){
    start(ctx,x,y);
    const k=env[id]||env[0];
    c.scale(variant%3===1?.91:variant%3===2?.88:.8,1);
    oval(0,-.3,6.5,1.07,'#1d103c50');
    if(variant%3===1)fern(k,t);else if(variant%3===2)fan(k,t);else bells(k,t);
    finish()
  }
  function vent(ctx,id,x,y,t=0){
    start(ctx,x,y);
    c.scale(.96,.93);
    const k=env[id]||env[0];
    oval(0,-.06,9,1.1,'#14132b82');
    path('M-8.7 -3.7 L-6.2 -7.1 L-3.7 -6.3 L-1.2 -10.8 L1 -9.9 L2.9 -6.8 L5 -8 L8.5 -3.4 L7 -.8 L-7 -.7Z',
      grad(-3,-10,0,-1,k.under,steel,'#202237'),ink,.81);
    path('M-5 -4.6 L-6.6 -10.2 L-5.6 -12 L-3.3 -8.8 L-3.3 -4.6Z M3.1 -5 L3.2 -9 L5.7 -10.5 L5 -5Z',
      grad(0,-12,1,-5,k.inner,k.blue,k.under),ink,.44);
    pen('M-5.6 -10.2 L-4.8 -7.5 M4.6 -8.9 L4.2 -7','#ffffffbd',.36);
    oval(0,-3.6,7.1,3.25,'#123752',ink,.65);
    oval(0,-3.9,6.4,2.34,radial(0,-4,5.9,snow,k.blue,'#188eaa'),k.tip,.3);
    oval(0,-4.1,3.1+sin(t*3),.78,null,snow,.32);
    path('M-8 -1.4 L-8.8 -3.5 L-5 -3.4 L-3 -1.9 L1 -2.4 L3.8 -1.7 L6.7 -3.8 L8.2 -2 L7 -.1 L-6.3 0Z',
      grad(-1,-4,0,0,'#83b5bf','#51627a','#35364e'),ink,.63);
    pen('M-6 -2.5 L-4 -1 M1 -1.7 L2 -.6 M5 -1.9 L6.7 -2.9',k.blue,.4);
    halo(0,-5.65,6.2+.45*sin(t*2.2),k.blue);
    for(let i=0;i<6;i++){
      const progress=(t*.42+i/6)%1;
      const u=sin(i*4.6+t*2.5)*2.1+sin(i*23)*1.4,v=-5-progress*16;
      const r=(i%3===0?1.67:i%3===1?.68:1.18)*(.74+progress*.29);
      c.save();c.globalAlpha*=Math.min(1,sin(progress*PI)*1.7);
      halo(u,v,r*1.95,k.blue);
      oval(u,v,r,r,k.blue+'52',k.blue,.43);
      oval(u-.26*r,v-.4*r,r*.41,r*.25,snow,null,0,-.51);c.restore()
    }
    finish()
  }
  window.SpaceArt={planet,pod,plant,vent};
})();
