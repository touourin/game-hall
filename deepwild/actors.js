// Carved-ink characters. Coordinates in the drawings are tenths of a world unit.
// Poses are assembled at the destination scale, never rasterised at tile resolution.
(() => {
  'use strict';
  const umber='#301e22', deep='#241922', cream='#fff0be', aqua='#7dece5',
        tau=2*Math.PI, {sin,cos}=Math;
  const curves=new Map();
  let c;
  function shape(path,fill,edge=umber,w=5) {
    let p=curves.get(path);
    if(!p){p=new Path2D(path);curves.set(path,p)}
    if(fill){c.fillStyle=fill;c.fill(p)}
    if(edge){c.strokeStyle=edge;c.lineWidth=w;c.stroke(p)}
  }
  const wash=(path,fill)=>shape(path,fill,null);
  const ink=(path,w=3,col=umber)=>shape(path,null,col,w);
  function oval(x,y,a,b,fill,edge=null,w=3,rot=0) {
    c.beginPath();c.ellipse(x,y,a,b,rot,0,tau);
    if(fill){c.fillStyle=fill;c.fill()}
    if(edge){c.strokeStyle=edge;c.lineWidth=w;c.stroke()}
  }
  function layer(x,y,angle,paint,sx=1,sy=sx) {
    c.save();c.translate(x,y);if(angle)c.rotate(angle);if(sx!==1||sy!==1)c.scale(sx,sy);
    paint();c.restore();
  }
  function grad(x,y,u,v,...hues) {
    const g=c.createLinearGradient(x,y,u,v);
    hues.forEach((col,i)=>g.addColorStop(i/(hues.length-1),col));return g;
  }
  function glint(x,y,k=1,col='#fffed5'){
    layer(x,y,.1,()=>wash('M-9 0 Q-1 -1 0 -13 Q1 -1 9 0 Q1 1 0 13 Q-1 1 -9 0Z',col),k)
  }
  function stud(x,y,r=3) {
    oval(x,y,r,r,'#df8830',umber,1.7);oval(x-1,y-1,r*.55,r*.42,'#ffffab')
  }
  function shade(width) {
    oval(0,-1,width,width*.135,'#25162846');oval(0,-1,width*.61,width*.083,'#30192540')
  }
  function blink(t,period=4.4){
    const phase=(t+.24)%period;
    return 1-Math.max(0,1-Math.abs(phase-.075)/.074);
  }

  // --- The surveyor --------------------------------------------------------
  function boot(back) {
    shape('M-13 -46 Q3 -52 15 -41 L10 -24 Q4 -19 -10 -23 Z',back?'#24404a':'#345065');
    shape('M-14 -33 Q0 -26 15 -33 L14 -22 Q31 -20 31 -8 Q31 -4 26 -2 L-13 -2 Q-18 -7 -15 -19 Z',
      back?'#5d3532':grad(-11,-30,20,0,'#e48841','#a0512c','#5c3330'));
    shape('M-16 -36 Q-2 -32 16 -38 L17 -29 Q2 -24 -15 -28Z',back?'#8b4732':'#ce7735',umber,3);
    shape('M-16 -9 Q6 -5 31 -9 L31 -4 Q24 1 -13 0 Q-18 -1 -16 -9Z','#3a2426',umber,3);
    ink('M8 -24 L17 -21 M7 -20 L17 -17 M-11 -24 L-11 -14',2.6,back?'#c17240':'#ffca71');
    if(!back){ink('M19 -16 Q26 -16 27 -12',2.7,'#ffd384');stud(-6,-32,2.5)}
  }
  function pack() {
    shape('M-80 -126 Q-73 -143 -42 -135 Q-32 -130 -28 -113 L-30 -55 Q-52 -40 -78 -49 Q-92 -55 -88 -76Z',grad(-79,-125,-46,-45,'#b3572c','#88402a','#60302a'));
    shape('M-85 -105 Q-85 -116 -76 -119 Q-53 -126 -42 -113 L-46 -89 Q-57 -77 -80 -86Q-88 -91 -85 -105Z','#b95b2d',umber,4);
    ink('M-79 -96 Q-72 -86 -54 -89 M-82 -73 L-82 -61 Q-79 -56 -69 -55',2.2,'#f2ab5b');
    shape('M-77 -102 L-66 -101 L-66 -74 Q-72 -71 -77 -77 Z','#643327',umber,2.6);
    shape('M-79 -89 L-65 -88 L-65 -79 L-78 -79 Z','#f3ab42',umber,2.3);ink('M-75 -84 L-69 -84',2);
    layer(-84,-126,-.14,()=>{
      shape('M2 -16 Q24 -20 43 -13 Q54 -4 45 15 L4 16Z',grad(0,-15,0,17,'#ffe4a0','#bf843d','#784126'),umber,4.8);
      oval(0,0,13,16,'#e4ae64',umber,4.5);
      ink('M4 8 Q-5 13 -7 2 Q-8 -7 -1 -9 Q7 -11 8 0 Q8 7 1 6 Q-4 4 0 -1',2.4,'#773f2c');
      ink('M16 -10 Q27 -13 40 -9',2.4,cream);
      shape('M24 -17 Q30 -3 24 15 L31 15 Q37 -1 31 -17Z','#733728',umber,2.5);
      stud(29,0,2.6)
    });
    ink('M-63 -65 L-68 -60 M-60 -60 L-64 -56 M-60 -55 L-57 -58',1.8,'#472026')
  }
  function jacket() {
    shape('M-31 -140 Q-4 -158 25 -139 Q39 -119 40 -84 L47 -58 Q28 -47 1 -50 Q-24 -45 -46 -55 L-38 -87 Q-39 -121 -31 -140Z',
      grad(-27,-131,33,-58,'#14525c','#149797','#23b4a6'),umber,6);
    wash('M-27 -130 Q4 -113 37 -121 L38 -104 Q6 -102 10 -77 L0 -51 L-42 -55Z','#13343e71');
    ink('M20 -117 Q29 -90 23 -60 M-38 -60 Q-11 -55 0 -58 M27 -56 L37 -59',2.6,'#12565c');
    ink('M24 -103 Q30 -86 27 -63 M13 -74 L21 -78 M13 -68 L20 -72',2.5,'#88ddba');
    shape('M-31 -130 Q-25 -131 -20 -135 Q-6 -101 36 -83 L33 -73 Q-10 -87 -31 -130Z','#86582f',umber,3.8);
    ink('M-20 -123 Q-4 -99 32 -81',2.4,'#f3b44e');
    shape('M-39 -74 Q-5 -63 41 -73 L43 -61 Q8 -53 -41 -61Z','#613128',umber,3.3);
    shape('M15 -72 L35 -74 L35 -60 L16 -58Z','#ffa732',umber,2.9);
    shape('M20 -68 L30 -69 L30 -64 L21 -63Z','#622a27',umber,1.6);
    stud(21,-94,3.6)
  }
  function scarf(t,running) {
    const flick=sin(t*5.1);
    layer(-28,-134,.1*flick+(running?.15:.1),()=>{
      layer(-17,-1,.11*sin(t*4.8+2.5)+.18,()=>{
        shape('M26 -14 Q-13 -18 -42 8 C-57 21 -86 4 -106 31 L-84 30 L-88 46 Q-66 37 -49 37 C-17 38 -7 9 19 16Z',
          grad(-30,-12,-64,37,'#b32127','#ff6327','#ce2825'),umber,5.4);
        ink('M-17 6 Q-38 25 -68 23 M-70 21 L-63 34',2.7,'#ffb449');
        ink('M-39 23 L-30 17 M-40 28 L-34 23',2.3,'#992626')
      });
      shape('M11 6 C-44 -10 -48 25 -93 6 Q-116 -5 -132 -1 L-117 -16 L-133 -28 Q-104 -30 -84 -20 C-56 -5 -32 -38 4 -23Z',
        grad(-118,-24,-40,16,'#ffae32','#f44420','#a41725'),umber,6);
      wash('M-125 -25 Q-105 -25 -87 -16 Q-73 -8 -52 -13 Q-68 -2 -87 -9 Q-100 -17 -116 -17Z','#ffb14d');
      ink('M-106 -19 L-102 -4 M-98 -15 L-94 0',3.3,'#ffef94');
      ink('M-62 5 Q-70 8 -82 5 M-56 -6 L-48 -10 M-52 -1 L-44 -6',2.4,'#a72c20')
    })
  }
  function collar() {
    shape('M-52 -151 Q-49 -163 -23 -162 Q18 -145 47 -150 Q57 -135 45 -126 Q32 -112 19 -110 Q-17 -112 -44 -126 Q-57 -131 -52 -151Z',
      grad(-6,-155,-10,-112,'#ff8e2a','#f44220','#b11b26'),umber,6);
    wash('M-40 -143 Q-10 -135 39 -138 Q12 -125 -25 -133Z','#ffbb4b');
    ink('M-20 -124 Q0 -116 25 -121 M-32 -134 Q-26 -123 -15 -117',3.3,'#9e1724');
    ink('M-44 -140 Q-44 -129 -31 -126 M24 -124 Q39 -126 44 -132',2.3,'#ff8d33')
  }
  function goggles(t,x,y,angle,k) {
    layer(x,y,angle,()=>{
      oval(0,1,23,25,'#884626',umber,5);
      oval(2,-1,21,23,grad(-9,-20,13,20,'#ffe497','#e6902c','#ffa735'),umber,3);
      oval(2,0,15.4,17.3,grad(-4,-15,10,15,'#162f46','#0f6f85','#30e2d8'),deep,4.5);
      wash('M-9 8 Q-13 -2 -8 -11 Q-2 -18 7 -13 L-2 -6Z','#b7f5ecbb');
      ink('M-6 13 L9 -10 M3 13 L14 -4',2.8,'#73e6dc');oval(-1,-9,4,2.6,'#fff9d5',null,0,-.42);
      ink('M-14 -15 Q-6 -23 3 -22 M15 13 L19 6',2.7,'#fff6c2');stud(-19,2,2);
      if(sin(t*1.45)>.9)glint(9,-8,Math.min(1,(sin(t*1.45)-.9)*10)*.72)
    },k)
  }
  function helmet(t) {
    shape('M-83 -17 C-88 -57 -65 -91 -26 -99 C14 -109 52 -96 69 -63 Q76 -49 75 -31 Q29 -10 -82 -8Z',
      grad(-82,-50,50,-80,'#914528','#d98a25','#ffc955','#ed9621'),umber,6.7);
    wash('M-67 -46 Q-67 -83 -23 -92 Q-48 -79 -44 -53 Z','#ffb939');
    wash('M-23 -95 Q11 -104 39 -84 L12 -85 Q-14 -86 -40 -68Z','#fff3a0');
    shape('M-54 -48 Q-55 -79 -35 -97 Q-31 -102 -21 -99 Q-39 -80 -40 -48 Z','#de7a19','#7c391f',3.4);
    ink('M-50 -55 Q-48 -84 -31 -96 M-74 -58 L-69 -68',3,'#ffdf7a');
    ink('M-69 -45 L-62 -56 M-64 -44 L-58 -51 M26 -91 L36 -87',2.7,'#8b3d23');
    // Leather strap under the lenses.
    shape('M-83 -41 Q-42 -36 2 -51 L62 -68 Q73 -66 75 -50 L5 -31 Q-38 -16 -83 -22Z',
      '#693328',umber,4.1);
    ink('M-78 -36 Q-49 -32 -21 -39',2.8,'#bc743a');
    shape('M-58 -40 L-44 -42 L-42 -21 L-55 -20 Z','#f9af38',umber,3.8);
    ink('M-52 -36 L-50 -25',3,'#663128');
    stud(-70,-29,3);
    shape('M-82 -27 Q-4 -26 71 -48 Q83 -52 91 -44 Q99 -38 88 -32 C53 -12 -31 -4 -81 -13 Q-96 -14 -92 -22 Q-90 -26 -82 -27Z',
      grad(-4,-42,-2,-9,'#ffd554','#ffc142','#b7601c'),umber,5.4);
    ink('M-80 -23 Q-17 -20 62 -39 M68 -41 L82 -43',2.8,'#fffaca');
    ink('M-72 -15 L-64 -15 M-47 -15 L-37 -16',2.1,'#91451f');
    shape('M29 -68 Q43 -73 54 -67 L54 -53 Q44 -59 32 -53Z','#d99737',umber,3.1);
    goggles(t,61,-63,-.21,.8);
    goggles(t,9,-55,-.26,1.09)
  }
  function face(t,attacking) {
    // Tousled silhouette, a warm bounce light on the fringe, sunburnt freckles.
    shape('M-71 -35 C-100 -7 -79 18 -96 28 Q-80 33 -75 29 Q-78 44 -64 53 Q-62 45 -59 44 Q-44 65 -24 60 C14 74 78 51 75 -7 L60 -48Z',
      grad(-82,-18,-53,61,'#8b422a','#47262a','#2d1d26'),deep,6);
    shape('M-50 -30 Q-6 -6 63 -39 Q71 -29 69 -4 Q69 4 75 13 Q87 30 68 44 C48 62 -13 64 -41 40 Q-57 20 -50 -30Z',
      grad(1,-10,11,65,'#ef914b','#ffcd82','#ffe2a6'),umber,5.6);
    wash('M-41 -14 Q1 -3 68 -30 L69 -8 Q51 -15 2 1 L-8 19 L-26 30Z','#ba513264');
    oval(-34,19,16,17,'#f8a963',umber,4.8,-.42);
    ink('M-41 16 Q-39 7 -30 18 Q-38 15 -33 25',2.7,'#ad5531');
    oval(-3,34,14,7,'#fc7955a8',null,0,-.14);oval(67,29,8,6,'#fc7857ab',null,0,-.32);
    for(const [x,y] of [[-8,30],[-4,34],[0,29],[66,27],[71,26]])oval(x,y,1.35,1.3,'#bd4b31');
    const open=blink(t);
    for(const [x,y,k] of [[14,16,1],[58,11,.86]]){
      layer(x,y,0,()=>{
        if(open<.24){ink('M-8 4 Q-1 -1 9 3',4.4,deep);return}
        oval(0,0,8.1,13.4*open,deep,null,0,-.04);
        oval(1,6*open,5,4.5*open,'#8b522f');
        oval(2,-5*open,3.4,3.6*open,'#fffff1');
        oval(-2,8*open,1.7,1.2*open,'#ffd777');
        ink('M-9 -7 Q-7 -13 -1 -13',2.7,deep)
      },k);
    }
    if(attacking){ink('M1 -4 L22 2 M49 0 L66 -10',4.6,'#442324')}
    else ink('M3 -3 Q10 -9 20 -5 M47 -8 Q56 -14 63 -11',3.8,'#58301e');
    ink('M39 19 Q47 21 41 24',2.7,'#c66034');
    if(attacking){shape('M27 34 Q39 30 48 32 Q42 43 31 41Z',cream,umber,2.8)}
    else{
      shape('M25 34 Q37 39 50 31 Q45 45 36 45 Q29 44 25 34Z','#71312c',umber,2.8);
      wash('M32 42 Q37 37 43 40 Q37 46 32 42Z','#ff8969')
    }
    shape('M-69 -37 Q8 -58 63 -43 Q38 -12 11 -12 L16 -21 Q-1 1 -16 10 L-14 -2 Q-28 11 -24 29 Q-48 15 -46 -7 Q-55 2 -46 11 L-61 15 Q-63 30 -54 36 Q-78 30 -68 4 Q-78 12 -85 8 Q-70 0 -75 -22Z',
      grad(-43,-45,-18,35,'#97452b','#55292a','#35212a'),deep,4.5);
    wash('M-61 -9 Q-52 -8 -45 -12 Q-55 -5 -54 5Z M-38 -13 L-30 -14 L-39 0Z M-18 -16 L-4 -16 L-16 -7Z','#aa5531');
    ink('M-70 19 Q-73 26 -66 30 M-76 6 L-81 12 M-36 3 L-33 12 M-10 -9 L-6 -14',2.5,'#be6732')
  }
  function tool(angle,sword) {
    layer(0,0,angle,()=>{
      shape('M-34 -5 Q1 -4 96 -6 L96 6 Q22 3 -32 7 Q-39 0 -34 -5Z',
        grad(0,-6,0,7,'#f8c064','#9d5524','#743323'),umber,4.1);
      ink('M25 -2 L78 -3 M-29 -2 L-15 -2',1.9,'#ffcf76');
      if(sword) {
        shape('M22 -12 L116 -9 L145 0 L117 11 L23 12Z',
          grad(0,-12,0,11,'#fffef0','#74ffff','#137a9b','#75dada'),deep,5.2);
        wash('M30 -6 L115 -6 L139 0 L94 1 L74 5Z','#bbfeff');
        ink('M35 1 L118 0 M107 -5 L97 7 M92 -5 L87 3',2,'#4598ad');
        shape('M35 -31 Q29 -19 29 -1 Q28 17 38 29 Q20 25 17 2 Q17 -22 35 -31Z',
          '#fdad35',umber,4.5);
        oval(24,0,8,9,'#31cbc8',umber,3);glint(111,-6,.66)
      }else{
        shape('M90 -51 Q108 -32 106 -2 Q104 40 85 55 Q91 27 81 7 L81 -10 L65 -27Z',
          grad(105,-33,77,30,'#f2fcf3','#76889a','#acc7d1','#537282'),umber,5.2);
        wash('M89 -43 Q108 -16 100 16 Q98 -10 91 -34 L70 -27Z','#f4ffed');
        ink('M70 -27 L91 -44 M90 42 Q98 19 96 9',3.6,'#f1f9df');
        ink('M94 -17 L92 -21 M96 -24 L93 -28 M97 13 L91 21 M97 19 L93 26',2.2,'#354354');
        shape('M78 -11 L102 -12 L103 9 L77 10Z','#d78223',umber,3.8);
        ink('M81 -7 L99 -8 M81 0 L80 5',2.7,'#ffeb8a');stud(93,-1,3.5)
      }
    })
  }
  function hand(ax,ay,angle,sword) {
    // Absolute elbow and relative cuff orientation keep the hand on the haft.
    const armDir=Math.atan2(ay+97,ax+26),length=Math.hypot(ax+26,ay+97);
    layer(-26,-97,armDir,()=>{
      shape('M-12 -16 Q10 -25 39 -7 L65 -12 L67 10 Q47 16 31 20 Q11 22 -11 12 Q-22 0 -12 -16Z',
        grad(0,-19,0,22,'#67d0b2','#149998','#14525b'),umber,5.5);
      ink('M-9 -9 Q7 -17 20 -10 M39 -3 L37 7 M4 -2 L8 -7',2.6,'#83e2be');
      ink('M20 13 L28 0 M25 15 L32 6',2.7,'#0f545d');
      shape('M48 -12 L63 -17 L71 10 L56 13Z','#f4aa3b',umber,3.7);
      ink('M54 -10 L60 8',2.2,'#fff69c')
    },length/79,1);
    layer(ax,ay,0,()=>{
      tool(angle,sword);
      shape('M-15 -8 Q-18 -19 -8 -17 Q-3 -17 -2 -13 Q8 -21 13 -11 Q19 -6 13 4 Q11 14 -4 13 Q-13 13 -17 6Z',
        grad(-6,-19,9,14,'#e39148','#974325','#683126'),umber,4.3);
      ink('M-5 -12 Q1 -12 2 -4 M7 -8 L13 -5 M8 -2 L14 1 M5 5 L12 6',2.6,'#5c2d22');
      ink('M-11 -10 Q-12 -17 -7 -14 M3 -12 L8 -12',2.1,'#ffd174')
    })
  }
  function explorer(t,running,action,sword,rung=null) {
    const a=t*12.6,breathe=sin(t*3.65),onLadder=rung!==null,phase=onLadder?sin(rung*Math.PI*4):running?sin(a):0;
    const strike=action?Math.sin(action*Math.PI):0,lean=running?.12:.01;
    const bob=running?-6*Math.abs(cos(a)):-1.75*breathe;
    if(!onLadder)shade(54);
    for(const side of [1,-1]){
      layer(side*15,-57+bob,-side*phase*.78,()=>{
        shape('M-15 -13 L15 -10 Q21 26 0 34 Q-20 26 -15 -13Z','#294451',umber,4.2)
      })
    }
    for(const side of [1,-1]){
      const x=side*(onLadder?22:18+phase*24),lift=onLadder?10+side*phase*9:running?Math.max(0,cos(a)*side)*13:0;
      layer(x,-lift,running?.17*side*cos(a):0,()=>boot(side>0))
    }
    layer(0,-43+bob,lean,()=>{
      c.translate(0,43);
      layer(-3,9,-.045,pack);
      jacket();
      scarf(t,running);
      collar();
      layer(2+strike*4,-203+(running?sin(a)*2:breathe),.028*sin(t*3.5)+strike*.055,()=>{
        face(t,action>.38&&action<.84);helmet(t)
      });
      const wind=Math.min(1,action/.33),release=Math.min(1,Math.max(0,(action-.31)/.49)),drop=Math.min(1,Math.max(0,(action-.8)/.2));
      const ease=u=>u*u*(3-2*u);
      const rest=sword?-.86:-.53;
      const angle=rest-(1.10+rest)*ease(wind)+1.43*ease(release)-(0.33-rest)*ease(drop);
      if(onLadder&&!action){
        // Alternating grips are locked to the rung spacing, so resting on a ladder stays still.
        layer(0,-94,phase*.49-.3,()=>{
          shape('M-19 -19Q9 -23 38 -13L39 8Q15 12 -4 10Q-26 5 -19 -19Z',grad(0,-19,0,10,'#47cbb3','#006471'),umber,4);
          ink('M16 -15L14 9 M22 -15L20 8',2.6,'#063c4a');
          shape('M32 6L34 -15Q31 -30 39 -29L44 -23Q58 -26 63 -16Q66 -6 59 2Q48 11 32 6Z','#a4522b',umber,4);
          ink('M40 -18L55 -12 M39 -11L52 -5',2.2,'#ebad62')
        });
      }else hand(47+10*phase*(1-strike)+strike*35,-72+2.2*breathe-8*phase-24*strike+32*strike*release,angle,sword)
    })
  }

  // --- Hearth fox ----------------------------------------------------------
  function fox(t,run){
    const hop=run?Math.abs(cos(14*t)):0,step=run?sin(t*14):0;
    const white=grad(-23,-96,-17,-26,'#fffff7','#fff1d9','#d7c2bf');
    shade(48);
    for(const q of [-1,1])for(const d of [-1,1]){
      layer(d*25+step*q*13,-(q*step>0?hop*9:0),step*.14,()=>{
        shape('M-10 -32 L10 -34 L8 -13 Q19 -9 13 -2 Q6 2 -8 -1 Q-14 -14 -10 -32Z',q===1?'#b49187':'#fff1cf',umber,4.6);
        ink('M5 -4 L4 -8',2.4,'#91625a')
      })
    }
    layer(-27,-40-hop*7,-.17+.16*sin(t*4.4),()=>{
      shape('M10 6 Q-36 38 -65 -1 L-58 -1 C-93 -15 -91 -64 -69 -102 Q-63 -84 -55 -83 L-50 -99 C-46 -77 -18 -83 -19 -41 Q-14 -20 -4 -30Z',
        grad(-68,-85,-37,17,'#fffff9','#fff8d9','#dcc5c2','#b99897'),umber,5.8);
      wash('M-56 -9 Q-66 -26 -57 -43 Q-58 -33 -45 -26 L-44 -40 Q-33 -13 -18 -13 Q-41 -5 -56 -9Z','#ffe6bd');
      ink('M-70 -70 Q-78 -52 -73 -44 M-76 -36 L-71 -26 M-68 -30 L-64 -19 M-43 -67 Q-37 -64 -34 -56',2.6,'#cdad9c')
    });
    layer(0,-hop*8+1.2*sin(t*3),0,()=>{
      shape('M-42 -30 Q-47 -63 -11 -68 C5 -76 38 -75 46 -50 Q56 -34 28 -19 Q-1 -13 -23 -22 L-31 -15 Q-44 -17 -42 -30Z',white,umber,5.8);
      ink('M-30 -29 Q-34 -35 -27 -45 M-9 -23 L-12 -17 M-4 -22 L-7 -17',2.5,'#bf9781');
      shape('M4 -65 Q22 -42 47 -59 L41 -30 L34 -33 L27 -19 L16 -30 L11 -26Z','#fff3df',umber,4.4);
      layer(23,-87,.055*sin(t*3.4),()=>{
        shape('M-36 -6 C-53 -14 -59 -50 -47 -73 Q-29 -69 -13 -45 L23 -44 Q35 -67 47 -73 C54 -45 51 -24 41 -14Z',
          '#fff5d4',umber,5.8);
        wash('M-37 -22 Q-50 -48 -44 -59 Q-27 -40 -28 -36 L-37 -41 L-32 -33Z M26 -36 L42 -59 Q45 -42 38 -27 L34 -38Z','#f38f78');
        ink('M-47 -31 Q-53 -41 -51 -54 M34 -51 L41 -61',2,'#ce896a');
        shape('M-45 3 Q-37 -31 -16 -34 L-23 -42 Q-9 -45 5 -38 L11 -45 L20 -37 C45 -34 47 -15 48 -7 L56 1 L49 4 L57 11 Q37 33 6 32 Q-28 33 -52 15 L-44 11 L-54 5Z',
          grad(-9,-40,3,25,'#fff8e5','#fffef7','#ffedcf'),umber,5.4);
        wash('M-45 10 L-27 15 Q-18 25 4 28 Q-24 28 -42 14Z M37 19 L47 12 L43 19Z','#dbb896');
        for(const d of [-1,1]){
          const x=8+d*21,b=blink(t*.96,3.4);
          if(b<.24){layer(x,-4,0,()=>ink('M-6 2 Q0 -5 6 2',4),1)}
          else{
            oval(x,-3,5.5,8*b,deep);
            oval(x+1,-5,1.6,2*b,cream)
          }
          oval(x+5*d,6,7,3.7,'#ff9077b8',null,0,-.12);
        }
        shape('M2 4 Q7 1 15 3 Q18 7 10 10 Q4 8 2 4Z',deep,deep,2.3);
        ink('M0 12 Q6 18 10 10 Q15 17 20 12',2.7)
      });
      shape('M-4 -61 Q19 -46 55 -59 L55 -50 Q20 -35 -6 -51Z','#d53522',umber,3.8);
      oval(32,-43,9,9,'#ffc445',umber,3.2);oval(30,-46,3,2.4,cream);
      ink('M32 -35 L32 -43',2.5)
    })
  }

  // --- Dusk hound ----------------------------------------------------------
  function wolf(t,chasing,attack) {
    const phase=t*11.8,step=chasing?sin(phase):0;
    const lunge=attack?sin(attack*Math.PI):0,dy=(chasing?-7*Math.abs(cos(phase)):sin(t*4)*2);
    const coat=grad(-45,-140,15,-35,'#656984','#374058','#22273c');
    shade(90);
    for(const flank of [1,-1])for(const side of [-1,1]){
      const x=side*52+flank*(step*27-2),y=-(chasing?Math.max(0,cos(phase)*flank)*14:0);
      layer(x,y,.14*step,()=>{
        shape('M-21 -72 L16 -66 L10 -19 Q26 -14 21 -3 Q14 1 -10 -2 Q-19 -8 -15 -26Z',flank>0?'#29243a':'#464960',deep,6);
        wash('M-11 -25 Q0 -34 7 -26 L7 -20 L14 -12 L-9 -11Z','#172031');
        ink('M0 -5 L3 -12 M8 -5 L10 -9',2,'#8590a6')
      })
    }
    layer(0,dy-lunge*4,0,()=>{
      layer(-49,-79,.12*sin(t*5),()=>{
        shape('M12 6 C-45 43 -78 18 -98 -19 L-83 -18 Q-104 -37 -105 -65 Q-79 -49 -67 -56 L-76 -69 C-35 -64 -29 -18 6 -28 Z',coat,deep,6);
        wash('M-96 -53 Q-80 -40 -64 -47 Q-49 -42 -39 -25 L-61 -30 L-50 -16 Q-77 -15 -96 -53Z','#8890a0');
        ink('M-87 -43 L-73 -31 M-82 -45 L-70 -37',2,'#424055')
      });
      shape('M-81 -39 C-99 -123 -26 -92 -17 -123 L-15 -113 Q5 -124 11 -142 L15 -132 Q38 -153 66 -136 C92 -112 93 -67 70 -43 L63 -49 L55 -33 Q25 -28 9 -40 L11 -32 Q-24 -34 -44 -54 L-66 -34Z',
        coat,deep,6.3);
      wash('M-72 -74 Q-51 -94 -19 -94 Q8 -107 8 -116 L5 -101 Q-16 -76 -38 -77 L-32 -85Z','#7c839a');
      ink('M-71 -52 Q-73 -61 -58 -68 M-8 -77 L-23 -62 M-1 -75 L-8 -64',3,'#151c31');
      layer(64+lunge*17,-105+.11*dy,.03*sin(t*4),()=>{
        shape('M18 -14 Q21 -55 53 -71 Q56 -35 40 -10Z','#414361',deep,6);
        wash('M34 -23 Q38 -45 48 -53 L43 -19Z','#b84446');
        shape('M-28 -16 Q-56 -26 -55 -73 Q-30 -67 -8 -34 Q20 -45 42 -25 L53 4 Q55 13 83 13 L76 36 Q60 54 29 47 L32 62 L19 58 L13 74 L-3 56 L-15 61 L-17 49 L-38 56 L-34 42 L-57 46 L-48 28 L-68 28 L-50 9 L-61 5Z',
          grad(-30,-60,51,43,'#767993','#353750','#1e263f'),deep,6.7);
        wash('M-45 -58 Q-30 -48 -20 -28 L-29 -30 L-24 -15 Q-42 -19 -45 -58Z','#ab4450');
        wash('M-45 -3 L-16 -20 L-20 -12 Q14 -33 29 -19 L7 -17 L14 -7 L-5 -4 L-20 5 L-17 -5Z','#80839d');
        wash('M-28 17 Q-2 19 20 34 Q30 10 57 15 L72 32 L21 43 L18 52 L7 41 L-5 48 L0 36 L-19 35 L-8 30Z','#9395a1');
        shape('M5 -6 Q20 -3 35 6 Q23 29 5 -6Z','#ff4333',deep,4.5);
        oval(23,7,3,5,'#fff688');ink('M3 -9 L32 2 M43 -3 L47 2',3.3);
        shape('M68 10 Q85 5 86 13 Q85 26 72 26 L65 17Z','#191926',deep,3.7);
        ink('M73 14 L81 13',2,'#7b6d7a');
        shape('M31 26 Q47 31 75 27 Q61 49 26 39Z','#6b1c32',deep,3.7);
        shape('M56 30 L65 29 L60 44Z M34 29 L42 31 L34 40Z',cream,umber,2.4);
        ink('M-31 11 L-39 21 M-23 12 L-30 21 M-3 12 L0 18 M-10 11 L-6 20',2.4,'#101326')
      })
    })
  }

  // --- Cave bat ------------------------------------------------------------
  function bat(t) {
    const f=sin(t*15.5),bend=sin(t*15.5-.7);
    layer(0,-67+f*4,0,()=>{
      for(const d of [-1,1]){
        layer(12*d,3,-f*.62*d,()=>{
          layer(13,-6,-bend*.26,()=>{
            shape('M-4 10 Q21 -40 67 -40 Q102 -27 118 -14 Q82 -11 74 21 Q50 -3 37 36 Q18 17 -1 37Z',
              grad(67,-33,77,28,'#a166cb','#722f95','#381e56'),deep,6);
            ink('M73 19 Q71 -14 66 -39 Q39 -20 37 33 M65 -36 Q64 -8 44 8',3.6,'#43224d');
            wash('M5 14 Q31 -42 61 -36 Q36 -24 27 5 L23 -5Z M77 -28 L104 -15 L84 -16Z','#cc8cd8');
            shape('M-10 7 Q14 -37 57 -42 L60 -54 L68 -40 Q96 -35 119 -14 Q84 -31 65 -31 Q24 -24 1 24Z','#402345',deep,4.7);
            ink('M2 4 Q16 -22 45 -30 M67 -37 L81 -32',2.3,'#cb7ae3')
          });
        },d,1)
      }
      shape('M-30 14 Q-43 44 -16 53 L-10 61 L-6 52 L7 53 L14 62 L19 51 Q38 37 26 14Z',
        '#3c244e',deep,5.1);
      wash('M-17 24 Q-9 61 9 45 L17 23Z','#ce79ac');
      shape('M-34 -18 Q-46 -32 -33 -73 Q-21 -60 -9 -32 L0 -39 L5 -31 L14 -35 Q20 -55 40 -63 Q51 -37 38 -16 C60 52 -53 51 -41 -7 L-46 -7Z',
        grad(-19,-61,9,29,'#ab63af','#57326e','#39234b'),deep,6);
      wash('M-31 -56 Q-36 -34 -29 -24 L-18 -28Z M29 -28 L37 -26 Q42 -35 36 -48Z','#ff919b');
      ink('M-20 -24 L-17 -15 L-12 -20 M-4 -27 L0 -21',2.8,'#cf80cb');
      for(const d of [-1,1]){
        layer(4+17*d,-4,-.13*d,()=>{
          shape('M-11 -3 L10 -11 Q6 13 -11 -3Z','#ff6847',deep,3.9);
          oval(1,-3,2.7,3.6,'#ffed7c')
        },d,1)
      }
      shape('M-10 11 Q2 6 20 8 Q15 25 4 25 Q-4 24 -10 11Z','#9e3247',deep,3);
      shape('M-9 10 L-1 10 L-3 21Z M11 9 L19 8 L15 19Z',cream,umber,1.9)
    })
  }
  // --- The sealed vault's sentinel ----------------------------------------
  function shard(x,y,k,angle) {
    layer(x,y,angle,()=>{
      shape('M0 -41 L17 -16 L16 15 L7 30 L-13 23 L-17 -10Z',
        grad(0,-41,8,22,'#f2fff7','#4fe4db','#169dad','#135766'),deep,4.5);
      wash('M0 -35 L4 -8 L-9 12 L-12 -8Z','#afffef');
      wash('M4 -8 L13 -15 L11 15 L5 22Z','#107284')
    },k)
  }
  function golem(t,run,attack){
    const step=run?sin(t*6):0,sw=sin(t*4.3),smash=sin(attack*Math.PI),rune=sw>-.6?aqua:'#48b7c2';
    const slate=grad(-72,-240,26,-66,'#9da4b3','#637585','#454d69','#282940');
    const edge='#30253a';
    shade(120);
    for(const d of [1,-1]){
      layer(41*d+step*d*14,-(run?Math.max(0,cos(t*6)*d)*14:0),step*d*.1,()=>{
        shape('M-31 -70 L28 -67 L31 -29 L42 -16 L38 -2 L-33 -2 L-40 -16 L-31 -36Z',
          grad(-3,-63,2,0,'#8d91a1','#363950','#536270'),deep,7);
        ink('M-30 -28 L30 -25 L23 -11 M-32 -17 L10 -17',4,deep);
        ink('M-19 -54 L-16 -38 L11 -38',3.8,rune)
      })
    }
    layer(0,-95+sw*4,step*.04,()=>{
      shape('M-82 -80 L66 -74 L78 -26 L50 30 L28 43 L-40 41 L-71 0 Z',slate,edge,8);
      wash('M-69 -67 L-31 -43 L-44 19 L-66 -7Z M63 -63 L40 14 L37 -22Z','#2c344e');
      ink('M-55 -38 L-41 -35 L-44 11 L-21 23 M58 -40 L40 -31 L47 0 L29 18',4,rune);
      shape('M0 -55 L38 -11 L4 34 L-32 -11Z','#ce9045',edge,6);
      shape('M0 -42 L28 -10 L4 23 L-21 -11Z','#152a42',deep,4);
      shard(3,-9+sw*3,.72,0);
      for(const side of [1,-1]){
        layer(side*(103+step*8)+(side>0?45*smash:0),-59+step*side*11,.12*side,()=>{
          shape('M-41 -11 L-20 -40 L23 -43 L44 -21 L44 16 L20 33 L-30 27Z',
            grad(-12,-44,12,32,'#a5aaad','#5c647a','#383e59'),edge,7);
          wash('M-37 -11 L-17 -36 L19 -40 L4 -27Z','#e1c382');
          ink('M-34 -1 L-12 -7 L-8 18 L18 17 L15 5 M33 -19 L30 1',4,rune);
          shape('M-29 43 L31 42 L39 78 L26 103 L-27 106 L-46 78Z','#49516d',deep,7);
          shape('M-35 42 L33 40 L42 55 L-40 58Z','#bc7533',deep,5);
          ink('M-29 47 L23 46',3,'#ffdf78');
          ink('M-27 93 L-29 75 L-13 69 L-10 100 M10 100 L11 71 L28 69 M-37 83 L-35 79',4,deep);
          ink('M-27 61 L31 60',3,rune)
        })
      }
      layer(8,-108+3*sw,-.02*step,()=>{
        shard(-53,-38,1.1,-.42);shard(47,-39,1,.44);shard(-2,-52,1.55,.03);
        shape('M-85 -12 Q-69 -66 -19 -65 L49 -59 L77 -33 L79 24 L55 55 L-33 56 L-80 31Z',
          grad(-23,-58,-5,54,'#a2b0b0','#566275','#37334a'),deep,7.8);
        wash('M-78 -7 L-63 -38 L-35 -55 L39 -54 L-12 -42 L-53 -23 L-51 23Z','#c9c2a0');
        wash('M-65 34 L-34 22 L61 23 L50 46 L-12 47Z','#1e2037');
        shape('M-47 -16 L64 -15 L59 13 L34 33 L-15 30 L-42 15Z','#122234',deep,5.4);
        shape('M-34 -9 L5 5 L1 17 L-21 13Z M18 2 L55 -8 L45 12 L20 17Z',rune,'#0496a6',3);
        ink('M-21 0 L-2 10 M24 9 L44 1',4,'#e4fff1');
        ink('M-50 -28 L-14 -37 L6 -23 L32 -36 L55 -27 M-60 -10 L-53 15 M-35 27 L-25 38 M52 28 L42 39',4,edge);
        shape('M-17 -59 L35 -56 L6 -20Z','#d59d4f',edge,4);
        shape('M-4 -53 L20 -51 L6 -36Z',aqua,deep,3);
        ink('M-2 38 L4 46 L12 38 L22 45 L28 38',2.8,rune);
        if(sw>0)glint(-12,-85,sw*1.6)
      })
    });
  }
  function actor(context,type,x,y,t=0,dir=1,move=0,action=0,weapon='pick',rung=null){
    c=context;c.save();
    c.translate(x,y);c.scale(dir<0?-.1:.1,.1);c.lineJoin=c.lineCap='round';
    const run=!!move,k=Math.max(0,Math.min(1,action||0));
    switch(type){
      case 'hero':explorer(t,run,k,weapon==='sword',rung);break;
      case 'pet':fox(t,run);break;
      case 'wolf':wolf(t,run,k);break;
      case 'bat':bat(t);break;
      case 'golem':golem(t,run,k);break;
    }
    c.restore();c=null
  }
  window.InkActors={actor};
})();
