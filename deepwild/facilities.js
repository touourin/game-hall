// Hand-drawn furnishings for Deepwild. Units are 1/16 of a block, anchored at the floor.
(() => {
  'use strict';
  const ink='#382334', iron='#202740', walnut='#70342b', brass='#ffbc56',
    cream='#fff0c2', sea='#62e6d5', sin=Math.sin, cos=Math.cos, tau=Math.PI*2;
  const sheets=new Map();
  let c;

  function paint(p,fill,edge,width) {
    if(fill){c.fillStyle=fill;c.fill(p)}
    if(edge&&width){c.strokeStyle=edge;c.lineWidth=width;c.stroke(p)}
  }
  const path=(d,fill,edge=ink,width=.62)=>paint(new Path2D(d),fill,edge,width);
  const line=(d,edge=ink,width=.38)=>path(d,null,edge,width);
  const wash=(d,fill)=>path(d,fill,null);
  function oval(x,y,rx,ry,fill,edge=null,width=.54,angle=0) {
    const p=new Path2D();p.ellipse(x,y,rx,ry,angle,0,tau);paint(p,fill,edge,width)
  }
  function box(x,y,w,h,r,fill,edge=ink,width=.58) {
    const p=new Path2D();p.roundRect(x,y,w,h,r);paint(p,fill,edge,width)
  }
  function grad(x,y,u,v,...cols) {
    const g=c.createLinearGradient(x,y,u,v);
    cols.forEach((col,i)=>g.addColorStop(i/(cols.length-1),col));return g
  }
  function light(x,y,r,rgb,amount) {
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,'rgba('+rgb+','+amount+')');g.addColorStop(1,'rgba('+rgb+',0)');
    oval(x,y,r,r,g)
  }
  function local(x,y,a,sx,sy,fn) {
    c.save();c.translate(x,y);c.rotate(a);c.scale(sx,sy);fn();c.restore()
  }
  function star(x,y,size,col=cream) {
    local(x,y,0,size,size,()=>wash('M0 -1.26Q.09 -.14 1 0Q.1 .1 0 1.3Q-.1 .1 -1 0Q-.1 -.09 0 -1.26',col))
  }
  const gild=(x,y,w,h)=>grad(x,y,x+w,y+h,'#fff3ad','#ffb343','#b7652d','#763526');
  const alloy=(x,y,w,h)=>grad(x,y,x+w,y+h,'#d4d9c4','#7a99a3','#526578','#3e3b55');
  const wood=(x,y,w,h)=>grad(x,y,x+w,y+h,'#ffd28b','#c2703c','#993e26','#5c2826');
  function stud(x,y,r=.49) {
    oval(x,y,r,r,'#db843a',ink,.25);oval(x-r*.28,y-r*.31,r*.56,r*.44,cream)
  }
  function rod(d,w,color='#8f4e30',highlight='#f4b260') {
    line(d,ink,w+.85);line(d,color,w);line(d,highlight,w*.29)
  }
  function brace(x,y,w,h,metal=false) {
    box(x,y,w,h,.52,(metal?alloy:wood)(x,y,0,h));
    line('M'+(x+.54)+' '+(y+.58)+'h'+(w-.99),metal?'#d3e7d4':'#ffd58f',.35);
    if(w>5&&h>=2.2){stud(x+1.13,y+h*.54);stud(x+w-1.17,y+h*.54)}
  }
  function rim(x,y,w,h) {
    box(x,y,w,h,Math.min(.52,h*.27),gild(x,y,0,h),ink,.45)
  }
  function foot(x,y,w,h) {
    box(x,y,w,h,.58,wood(x,y,w,0));
    line('M'+(x+.67)+' '+(y+.43)+'v'+(h-1.29),'#ffcf83',.32)
  }

  function bed(on) {
    // Birch frame, bolster and a patchwork sun quilt.
    foot(-13.2,-12.16,2.82,12.02);foot(10.3,-9.34,2.98,9.26);
    for(const [x,y] of [[-11.83,-12.65],[11.83,-9]]){
      rim(x-1.78,y+.53,3.58,1.34);
      oval(x,y,1.66,1.67,wood(x-1.31,y-1.47,2.34,2.81),ink,.61);
      oval(x-.46,y-.73,.74,.36,cream,null,0,-.52)
    }
    path('M-11.41 -4L-11.08 -9.9L10.26 -8.64 11.27 -3.95Z',grad(0,-10,0,-4,'#633132','#ae4829','#6d292d'));
    box(-10.94,-9.37,21.9,4.92,1.33,grad(0,-9.37,0,-4.45,'#fff6cb','#dfb68f','#b1735d'));
    brace(-12.7,-5.89,25.63,3.3);
    path('M-11.46 -10.04Q-12.09 -10.66 -10.54 -11.26C-9.72 -14.31 -3.02 -14.6 -1.99 -10.45Q-.64 -10.08 -1.2 -9.08Q-7 -8.55 -11.49 -9.24Z',
      grad(-8,-13.34,-7.25,-8.8,'#fffbe2','#ffedb6','#d19368'),ink,.55);
    line('M-10.92 -10.34L-9.74 -10.62M-9 -12.02Q-6.45 -13.02 -5.04 -12.12','#fffef1',.51);
    line('M-8.26 -9.2L-9 -9.84M-4.44 -9.28L-4 -10.02','#b9714e',.29);
    const cloth='M-4.6 -10.49Q-1.26 -12.18 2.18 -11.3Q5.58 -10.67 7.36 -10.84Q10.39 -10.74 10.74 -8.64L10.99 -4.47Q11.31 -2.9 9.83 -3.24Q8.71 -1.73 4.65 -2.34C1.12 -2.91 -.62 -1.45 -4.47 -2.36L-4.96 -5.21Z';
    path(cloth,on?grad(1,-11.6,2,-2.1,'#fff29d','#ffce4d','#f9aa2e','#cf6223','#91312a'):
      grad(1,-11.6,2,-2.1,'#ffe5a2','#df9844','#a05136','#6d303c'));
    line('M-2.58 -10.37Q2.25 -11.27 6.57 -9.7M7.63 -9.9Q9.71 -9.78 9.83 -8.59',cream,.43);
    line('M-2.28 -3.98Q3.96 -4.86 9.43 -3.98M-2 -4.93Q4.3 -5.8 9.09 -4.83','#8f3929',.4);
    line('M-1.74 -4.56Q4.53 -5.23 8.83 -4.49','#ffcf6a',.39);
    path('M-6.19 -3.07Q-5.87 -6.92 -6.04 -9.19Q-5.6 -11.85 -3.57 -11.53Q-2 -11.48 -1.6 -10.59C-3.87 -9.62 -1.41 -4.65 -2.46 -2.64Q-3.69 -1.67 -6.19 -3.07Z',
      grad(-6,-10,-1.72,-5,'#ffefad','#fff0b8','#f7c875','#cc8051'),walnut,.48);
    line('M-4.87 -4.33L-5 -8.48Q-5.13 -10.18 -4.29 -10.58','#fffdf1',.51);
    for(const [x,y,r] of [[2.42,-7.42,1.68],[6.87,-7.45,.91],[.25,-8.62,.62]])star(x,y,r,'#fff4ae')
  }
  function kitchen(on) {
    for(const x of [-11.64,8.37])foot(x,-4.2,3.1,4.04);
    box(7.27,-24.42,4.59,11.13,.82,alloy(7,-21,5,0));
    for(const y of [-24.58,-18.56])brace(6.61,y,6.17,1.97,true);
    box(-12.73,-14.28,25.47,11.91,1.28,grad(-10,-14,9,-2,'#ef7941','#cb542f','#843032','#652634'),ink,.76);
    brace(-13.32,-3.36,26.6,2.14,true);
    path('M-10.63 -4.05V-8.08C-10.58 -13.46 2.38 -13.57 2.42 -8.14L2.62 -4.05Z',alloy(-8,-12,1,8),ink,.68);
    path('M-9.33 -5V-7.56C-8.88 -12.17 .87 -11.99 1.02 -7.88L1.29 -5Z',on?grad(0,-10,0,-5,'#3e2033','#9c2a1d','#f75416'):'#2b2130',ink,.48);
    for(const x of [5.12,9.66])stud(x,-9.72,1.41);
    line('M5.12 -10.82L5.3 -9.74M9.79 -10.73L9.59 -9.65',ink,.37);
    for(let i=0;i<3;i++)line('M4.51 '+(-6.84+i*1.11)+'h5.86',ink,.56);
    brace(-14.17,-15.77,28.39,3.21,true);rim(-11.46,-16.9,15.54,1.52);
    // Enamel stewpot with two loop handles.
    for(const x of [-10.74,3.33])oval(x,-20.76,2.31,1.49,null,ink,1.13);
    path('M-11.13 -22.04Q-12.09 -17.52 -8.44 -16.64Q-3.03 -15.7 1.12 -16.52Q4.26 -17.17 3.71 -22.21Z',
      grad(-11,-21,3.87,-20,'#55323b','#e58140','#fbb769','#ae4629','#613037'),ink,.74);
    line('M-9.72 -20.52Q-10.13 -18.17 -7.46 -17.71M-6.65 -17.68L-5.92 -17.59','#ffe7a5',.46);
    oval(-3.72,-22.02,7.91,1.93,'#f7ae54',ink,.57);
    oval(-3.72,-21.94,6.95,1.35,on?'#cc4622':'#76402c',walnut,.38);
    for(const [x,y,color] of [[-8,-21.87,'#fff08c'],[-6,-22.4,'#a7ca56'],[-3.18,-21.77,'#fee3a3'],[-.83,-22.35,'#81be4d']])
      oval(x,y,.86,.47,color,walnut,.23,.12);
    rod('M-.3 -21.72L3.81 -26.63',.86);
    oval(4.08,-26.72,.93,1.17,'#bc642f',ink,.43,.53)
  }
  function stoveFire(t,on,small) {
    if(on){
      light(-4,-7.4,7.81,'255,115,14',.36+.08*sin(t*9));
      for(let i=0;i<3;i++){
        const x=-7.02+3*i,a=sin(7*t+i*2);
        local(x,-5.22,0,.79,i===1?1:.79,()=>{
          path('M-.21 0Q-2.74 -.37 -1.19 -3.26L-.7 -2.3L'+[a*.72,-4.78+.43*a]+'Q3.19 -.22 .65 0Z',
            grad(0,-4.31,0,0,'#f64c12','#ffca1d','#fff7a6'),'#e35015',.24);
          wash('M-1 -.13Q-1 -1.02 .19 -2.63Q1.46 -.62 .74 -.05Z','#fffde0')
        })
      }
      for(let i=0;i<4;i++){
        const a=(t*.98+i*.25)%1,r=.28+.43*sin(a*Math.PI);
        c.save();c.globalAlpha*=1-a*.89;
        oval(-7.84+i*1.87+.32*sin(t*6+i),-21.86-a*3.05,r,r,'#ff9d29','#fff0bd',.23);
        c.restore()
      }
      for(let i=0;!small&&i<6;i++){
        const a=(t*.43+i/6)%1,r=.87+a*1.82;
        c.save();c.globalAlpha*=.43*sin(Math.PI*a);
        oval(9.58+3.28*a*a+sin(t*1.83+i)*.42,-24.63-a*12.36,r,r*.86,'#fff2df');
        c.restore()
      }
      for(let j=0;!small&&j<2;j++){
        const x=-7+j*4.03,a=sin(2.51*t+j);
        line('M'+x+' -23.3q'+[a*2.1,-1.63,-.25,-3.68]+'t'+[a*.8,-3.28],'#fff4dd94',.47)
      }
    }
    for(let i=0;i<4;i++)line('M'+(-8.15+2.76*i)+' -4.72v-3.22',ink,.54)
  }
  function door(open) {
    path('M-7.65 -.59L-7.59 -23.61C-7.42 -34.02 7.38 -34.45 7.68 -23.72L7.65 -.59Z',
      wood(-7,-24,15,13),ink,.75);
    path('M-6.01 -1.1L-5.97 -23.45C-5.76 -31.99 5.72 -32.2 6.02 -23.52L6.07 -1.11Z',
      grad(-4,-26,4,-1,'#151829','#28243a','#4b3c45','#a06642'),ink,.54);
    line('M-6.96 -2.46L-6.85 -23.58Q-6.73 -29.44 -1.38 -30.18','#f8c678',.46);
    rim(-1.74,-31.77,3.41,2.88);
    for(const y of [-24.38,-12.22,-3.72]){stud(-6.87,y,.55);stud(6.91,y,.46)}
    if(open){
      wash('M-2.83 -1.43L6.65 -1.43 3.72 -7.57 -1.23 -7.48Z',grad(0,-7.57,0,-1.43,'#ffce6d00','#ffce6da4'));
      line('M1.91 -1.73L2.45 -5.53M4.69 -1.73L3.54 -4.11','#57312c',.29)
    }
    c.save();c.translate(-5.77,0);
    if(open)c.transform(.285,-.05,0,.962,0,0);
    c.translate(5.77,0);
    path('M-5.7 -1.16L-5.73 -23.42C-5.54 -31.24 5.53 -31.74 5.64 -23.4L5.72 -1.13Z',
      grad(-5,-25,5,-2,'#dd8a43','#a8562c','#d88039','#8a3525'),ink,.54);
    for(const x of [-3.5,-1.18,1.15,3.58]){
      const y=Math.abs(x)>3?-27.21:-28.32;
      line('M'+x+' '+y+'V-2.3','#703328',.37);
      line('M'+(x+.34)+' -15.27v9.38','#ffbf65',.25)
    }
    line('M-4.52 -24Q-3.85 -27.63 -.24 -28.05M-2.42 -14.53V-9.38M.15 -6.32V-9.34','#ffe5a4',.38);
    oval(-.09,-20.92,4.48,4.51,gild(-3,-25,6,8),ink,.62);
    oval(-.09,-20.92,3.45,3.45,grad(-2,-24,1,-18,'#f4ffe0','#8aded0','#357b85','#263f61'),ink,.49);
    line('M-3.24 -20.97L3.12 -20.98M-.08 -24.13V-17.65','#6f3d32',.51);
    line('M-2.72 -21.79Q-2.43 -23.13 -1.16 -23.47','#fff4cd',.41);
    for(let i=0;i<6;i++)stud(-.09+3.94*cos(i*tau/6),-20.92+3.94*sin(i*tau/6),.27);
    for(const y of [-14.18,-5.88]){
      path('M-5.66 '+y+'h3.53l1.11 .97 -1.11 .98h-3.53Z',alloy(-5.6,y,0,2),ink,.41);stud(-4.52,y+.92,.41)
    }
    box(2.15,-13.4,2.55,5.57,.95,gild(2,-13,2.35,4.3),ink,.51);
    oval(3.33,-9.29,.44,.54,ink);
    oval(3.29,-11.71,1.51,1.4,gild(2,-13,2.2,2.3),ink,.53);
    oval(2.86,-12.23,.59,.35,cream);
    c.restore();brace(-7.76,-1.82,15.52,1.77)
  }
  function locker(on) {
    for(const x of [-10.78,7.39])foot(x,-4.47,3.61,4.31);
    box(-11.92,-24,23.78,22.39,.92,wood(-9,-22,13,20),ink,.81);
    brace(-12.67,-25.21,25.32,2.81);rim(-11.34,-26.03,22.62,1.33);
    for(const d of [-1,1])local(0,0,0,d,1,()=>{
      box(.18,-22.33,10.16,14.91,.48,grad(0,-22,10,-8,'#b3c884','#5b9986','#2b7067','#184b51'));
      box(1.14,-20.77,8.01,11.62,.41,grad(1,-12,9,-18,'#317367','#2c615e','#597b5b'),ink,.41);
      line('M.83 -8.28V-21.71H9.44','#ccdc9c',.38);
      for(let j=0;j<3;j++){
        const y=-19.72+j*1.38;
        line('M2.66 '+y+'h5.31','#152d36',.81);
        line('M2.72 '+(y+.48)+'h5.21','#aab978',.21)
      }
      for(const y of [-20.73,-11.56]){
        rim(8.84,y,2.78,1.61);stud(10.12,y+.73,.37)
      }
      rim(3.11,-15.12,4.82,2.83);
      box(3.81,-14.56,3.38,1.57,.13,cream,walnut,.25);
      line('M4.56 -13.73h1.86',walnut,.33);
      rod('M1.52 -14Q2.41 -12.63 1.52 -11.31',.93,'#dd852f','#ffea99');
      box(.14,-6.84,10.19,4.19,.42,wood(3,-6.8,0,4.1));
      rim(3.21,-5.81,4.14,1.47);
      line('M3.97 -5.03H6.55',walnut,.34)
    });
    brace(-12.38,-3.1,24.81,1.53);
    oval(.01,-23.96,1.32,1.32,gild(-1,-25,1,2),ink,.53);
    oval(0,-23.93,.68,.68,on?'#7df4cb':'#693236',ink,.34)
  }
  function bolt(x,y,s,on) {
    local(x,y,0,s,s,()=>path('M-.21 -5.3L-3.79 .63 -.64 .61 -1.62 5.26 3.87 -1.04 .68 -1.09 2.11 -5.3Z',
      on?grad(0,-4,0,5,'#fffaab','#ffc13c','#ff8316'):'#a49d80',ink,.68))
  }
  function mill(on) {
    // Treadle, saddle, copper wound dynamo and starboard guard.
    brace(-14,-3.41,28.22,3.12,true);
    rod('M-8.7 -3.02L-7.22 -23.28Q-7.37 -25.02 -5.05 -24.38L-.86 -22.1',1.65,'#647584','#c1cbbb');
    rod('M-3.39 -23.43L-.69 -22.13',1.89);
    rod('M-1.77 -5.41L9.26 -20.41M9.25 -20.35L10.85 -4.44',1.95,'#587681','#a7c3c1');
    path('M3.41 -21.14Q3.47 -23.42 11.83 -23.03Q15.11 -22.73 13.29 -20.01L8 -19.23Q7.01 -20.58 3.41 -21.14Z',
      wood(6,-23,1,3),ink,.7);
    line('M5.41 -21.85L11.74 -22.33','#f7be74',.48);
    box(2.72,-13.26,10.88,10.38,1.83,alloy(4,-13,1,11));
    for(let j=0;j<6;j++)box(3+j*1.28,-12.82,1.4,9.24,.66,grad(0,-13,0,-4,'#8e352c','#dc6536','#ffb14b','#b64431','#652134'),ink,.29);
    brace(10.29,-13.69,3.69,10.98,true);
    oval(11.99,-10.12,1.04,1.11,on?'#7dffce':'#754142',ink,.38);
    line('M11.92 -7.32V-5.01',ink,.64);
    box(4.71,-11.26,4.88,6.98,.71,'#27525e',ink,.52);bolt(7.19,-7.8,.58,on);
    oval(-5.27,-10.88,8.85,8.82,'#293b48',ink,.82);
    oval(-5.27,-10.88,8.16,8.19,gild(-12,-18,11,13),ink,.59);
    oval(-5.27,-10.88,6.79,6.79,'#22283c',ink,.53);
    line('M-12.5 -12.67A7.4 7.4 0 0 1 -2.89 -17.97','#fff7bc',.44)
  }
  function flywheel(t,on) {
    const a=on?t*3.95:.44;
    local(-5.27,-10.88,a,1,1,()=>{
      for(let i=0;i<6;i++)local(0,0,i*tau/6,1,1,()=>{
        path('M-.7 -.5Q-2.39 -4.16 -.61 -6.78L.72 -6.77Q-.33 -4.11 .88 -.42Z',alloy(-1,-6,2,5),ink,.46);
        line('M-.31 -1.55Q-1.37 -4.14 -.52 -6.13','#c6e1d7',.28);
        stud(0,-7.54,.38)
      });
      oval(0,0,2.64,2.64,'#36616c',ink,.52);
      rod('M-4.52 0H4.52',1,'#c87d2b','#fddb71');
      stud(0,0,1.26)
    });
    for(const d of [-1,1]){
      const x=-5.27+d*cos(a)*4.52,y=-10.88+d*sin(a)*4.52;
      box(x-2.23,y-.73,4.46,1.46,.48,grad(x,y-.73,x,y+.77,'#ffe49d','#d68038','#74372b'),ink,.46)
    }
    if(on)light(12,-10.24,3.43,'82,255,217',.41+.16*sin(5*t))
  }
  function battery(on) {
    for(const x of [-5.61,5.61]){
      box(x-1.97,-25.8,3.95,4.1,.68,x<0?'#d94d31':'#45819a');
      rim(x-2.42,-24.01,4.87,2.11);
      line('M'+(x-1.11)+' -25.23h1.23',cream,.46)
    }
    box(-9.29,-22.68,18.58,21.48,1.75,grad(-10,-18,10,-11,'#658384','#355568','#24364a','#151d30'),ink,.78);
    brace(-9.81,-23.19,19.62,2.44,true);
    for(const d of [-1,1]){
      rim(d*8.32-.81,-20.92,1.62,18.88);
      for(const y of [-19.32,-4.19])stud(d*8.32,y,.46)
    }
    brace(-9.91,-3.14,19.82,2.98,true);
    path('M-6.63 -12.37L-6.66 -17.27C-4.2 -20.99 4.07 -21.18 6.67 -17.37V-12.37Z',
      gild(0,-20,0,7.8),ink,.63);
    path('M-5.49 -13.53V-16.87C-3.44 -19.76 3.74 -19.83 5.53 -16.84V-13.53Z',
      grad(0,-18.58,0,-13.33,'#d89958','#ffeeba','#fbdb91'),ink,.43);
    line('M2.38 -17.6L4.28 -16.23','#e34332',.94);
    for(let j=-3;j<=3;j++)local(0,-13.99,j*.33,1,1,()=>{
      line('M0 -4.34V-3.56',j<2?ink:'#94251f',.39)
    });
    for(const d of [-1,1])for(let j=0;j<3;j++){
      const x=5.23*d;
      box(x-1.15,-6.1-j*2.39,2.32,1.85,.32,
        on?['#67e9ac','#67f7ce','#ceff96'][j]:'#526174',ink,.39)
    }
    bolt(0,-7.85,.78,on)
  }
  function needle(t,on) {
    const angle=on?.45+.083*sin(t*2.9)+.025*cos(16*t):-.96;
    local(0,-13.89,angle,1,1,()=>path('M-.41 0L0 -3.94 .42 0Z','#e23e16','#6f2b22',.27));
    stud(0,-13.89,.66);
    if(on)light(-.06,-7.27,6.11,'164,255,167',.17+.05*sin(t*4))
  }
  function leaf(x,y,a,s) {
    local(x,y,a,s,s,()=>{
      path('M0 0Q-3.79 -3.68 .12 -7.09Q3.49 -3.81 0 0Z',
        grad(0,-7,1,-.2,'#e6ee6d','#77b747','#288449','#265d45'),'#293d37',.44);
      line('M0 -.4L.07 -5.91M.02 -2.14L-.74 -3.05M.02 -3.47L.91 -4.47','#fff2a5',.27)
    })
  }
  function lamp(on) {
    // Suspended horticultural shade; front edge and bulb sit over the light cone.
    rod('M5.41 -3.12L5.37 -24.12Q5.28 -29.31 -1.11 -28.47V-26.45',1.42,'#5c8181','#cbe6c1');
    for(const y of [-19.27,-10.63])rim(4.27,y,2.32,1.53);
    brace(-6.73,-3.27,13.94,3.14,true);
    rim(-3.13,-28.29,4.1,2.48);
    if(on){
      const cone=grad(0,-22.46,0,-3.76,'#f4ffb9ed','#edff9473','#beff724b','#cffe670b');
      wash('M-6 -22.26H4.54L9.72 -2.36H-11.02Z',cone);
      wash('M-3.86 -22.31L-1.64 -22.91 -3.13 -2.16 -7.39 -2.13Z','#fdffab2b')
    }
    path('M-7.21 -22.2Q-5.6 -23.17 -4.13 -26.14Q-1.45 -27.65 1.47 -26.4Q2.94 -23.23 5.64 -22.21Z',
      grad(-6,-25,5,-22,'#205459','#49aa8f','#3a8c76','#195557'),ink,.66);
    line('M-4.76 -23.49L-3.1 -25.54 -.12 -25.92','#afffd2',.52);
    oval(-.79,-21.84,6.92,1.9,gild(-5,-23,5,3),ink,.56);
    oval(-.86,-21.48,5.74,1.16,on?'#fdffb7':'#5b5450',walnut,.35);
    oval(-.92,-20.75,2.5,1.47,on?'#fffce6':'#8c9690',on?'#fffbbb':ink,.31);
    rod('M-1.51 -5.09L-1.25 -11.29',.53,'#52954b','#c1e857');
    leaf(-1.31,-8.69,-.94,.9);leaf(-1.14,-9.08,.78,.92);leaf(-1.19,-11.01,-.18,.84);
    path('M-6.06 -7.16L3.68 -7.24 2.43 -3.15 -5.12 -3.08Z',grad(-5,-6,2,-4,'#ffe28b','#dc733a','#8c402a'),ink,.52);
    rim(-6.54,-8.08,10.69,1.73)
  }
  function desk(on) {
    for(const x of [-12.07,8.91])foot(x,-10.12,3.17,9.93);
    brace(-10.26,-5.28,20.38,1.78);
    brace(-13.11,-10.46,26.13,4.47);
    rim(7.32,-9.14,3.65,1.84);line('M8.14 -8.29H10.17',walnut,.37);
    brace(-14.24,-12.37,28.6,3.21);
    // Leather-bound folios, folding lens and peacock quill.
    for(let i=0;i<3;i++)local(-9.8,-13.19-i*1.84,[.01,-.045,.05][i],1,1,()=>{
      box(-3.85,-1.08,7.7,1.88,.43,['#843442','#30766b','#956034'][i],ink,.44);
      box(-2.71,-.72,6.35,1.03,.18,'#ffe7ae',walnut,.13);
      line('M-3.14 -.78V.4','#ffc674',.24)
    });
    rod('M-7.51 -18L-7.86 -21.03 -4.85 -21.91',.92,'#596570','#d6c890');
    oval(-2.21,-21.35,3.69,3.72,gild(-5,-24,7,6),ink,.53);
    oval(-2.21,-21.35,2.95,2.92,on?grad(-4,-22,0,-19,'#ddfdf2','#79d2c8','#40668a'):'#749497',ink,.29);
    line('M-4.15 -21.36Q-4.03 -23.21 -2.61 -23.41','#fffdea',.54);
    path('M8.44 -15.66C8.36 -22.82 13.61 -24.25 14.38 -24.97L13.68 -21.35 12.11 -20.13 13.2 -20.31Q11.61 -16.78 8.44 -15.66Z',
      grad(9,-22,13,-19,'#ffca69','#ee613a','#922635'),ink,.48);
    line('M8.32 -14.14L12.83 -22.49',cream,.4);
    box(6.92,-15.81,4.43,3.57,.96,'#35465d',ink,.47);rim(7.35,-16.52,3.71,1.28);
    // Open field notes and a blueprint hanging down the front.
    path('M-7.26 -11.03L-5.74 -16.18Q-2.53 -17.57 -.04 -15.69Q2.58 -17.62 5.72 -16.55L7.33 -11.44Q2.93 -12.2 .14 -10.14Q-2.19 -11.94 -7.26 -11.03Z',
      grad(-5,-16,5,-11,'#ffedbc','#fffccf','#efc27b'),ink,.52);
    line('M0 -15.61L.06 -10.66M-4.64 -15.11L-1.17 -14.67M-4.86 -13.99L-2.05 -13.63M1.44 -14.56L4.87 -15.08M1.41 -13.42L4.02 -14.06','#86514b',.3);
    path('M-7.71 -10.52L4.63 -10.37 5.29 -2.93 -6.37 -2.12Z',grad(-7,-10,4,-2,'#73bbce','#377fa1','#274873'),ink,.54);
    line('M-6.53 -9.75L3.88 -9.66 4.34 -3.78 -5.67 -3.14ZM-5.2 -8.32H-2.36M-5 -7.27H-3.42M-4.64 -6.29H-3.27M-.41 -4.32V-9.06M-2.41 -6.37H2.8','#c5f5e9',.26);
    oval(.01,-6.58,1.97,1.96,null,'#c7fff3',.35);
    rim(-8.28,-11.17,13.65,1.36)
  }
  function ranch(){
    // Cedar rafters, a scalloped copper roof and two straw-lined roosts.
    box(-6.96,-23.98,13.92,23.64,.91,grad(0,-24,0,0,'#351f34','#794036','#542533'));
    for(let x=-5;x<=5;x+=2.5)line('M'+x+' -22V-2','#341f30',.37);
    for(const x of [-6.68,6.68]){
      foot(x-.82,-24.54,1.64,24.38);
      for(const y of [-21.85,-13.59,-3.83])rim(x-1,y,2,1.02)
    }
    for(const y of [-14,-2.4])local(0,y,0,1,1,()=>{
      path('M-6.55 .43L-6.91 -1.56L-5.07 -.81L-4.76 -2.17L-2.83 -.84L-1.93 -1.55L-.04 -.47L1.34 -1.52L3.39 -.67L4.87 -2.05L5.19 -1L6.52 -1.64L6 .47Z',
        grad(0,-2,0,.4,'#fff4a7','#e99326'),walnut,.29);
      brace(-7.39,0,14.78,2.06)
    });
    path('M-7 -23V-25L0 -30L7 -25V-23Z',wood(-5,-30,0,7));
    path('M-7.49 -23.75Q-5.48 -28.54 0 -31.4Q5.45 -28.6 7.49 -23.75Q5.28 -21.92 3.92 -23.72Q1.89 -21.96 0 -23.66Q-2.31 -21.92 -3.72 -23.72Q-5.91 -21.88 -7.49 -23.75Z',
      grad(-4,-30,0,-22,'#ffe16f','#ef693a','#bd4136','#752636'));
    line('M-6.9 -24.3Q-5.62 -27.19 -.21 -30.81M3.66 -27.64L5.58 -25.59','#ffe899',.42);
    oval(0,-25.99,3.12,3.12,gild(-1,-29,2,6),ink,.52);
    oval(0,-25.99,2.48,2.48,'#285363',walnut,.34);
    oval(0,-25.14,1.23,.84,cream);
    for(const d of [-1,0,1])oval(d*1.36,d?-26.54:-27.26,.49,.67,cream,null,0,d*.32)
  }
  function ranchLife(t,b){
    const {species='puff',count=0,young=0}=b||{count:2,young:1};
    if(!count){
      // The open roost has a vacancy sign and an empty straw nest.
      local(0,-22.84,.057*sin(t*2),1,1,()=>{
        line('M-2.64 0V2.75M2.64 0V2.75',brass,.4);
        box(-4.97,1.68,9.94,6.24,.8,'#194c4e',brass,.54);
        oval(-2.24,5.63,1.53,1.04,cream);
        for(const d of [-1,0,1])oval(-2.24+d*1.42,d?4:3.32,.55,.73,cream,null,0,d*.34);
        line('M2.45 3.24V6.31M.91 4.77H3.98',sea,1.08)
      });
      path('M-4.81 -5.61Q0 -4.26 4.81 -5.61L3.54 -2.86Q0 -1.75 -3.54 -2.86Z',wood(0,-5,0,3));
      oval(0,-5.53,4.73,1.35,'#593431','#f8bb59',.75);
      line('M-4.26 -5.26L-5.11 -6.75M-3.4 -4.42L-3.13 -5.69M2.85 -4.62L4.88 -6.99',cream,.46);
      return
    }
    const draw=(x,y,scale,i)=>{
      const juvenile=young>0&&i===count-1;
      AgroArt.animal(c,species,x,y,scale*(juvenile ? .68:1),t+1.17*i);
      if(juvenile)local(x+scale*58,y-scale*103,0,scale*19,scale*19,()=>{
        path('M0 1Q-1.8 -.45 -.9 -1Q-.36 -1.45 0 -.75Q.45 -1.5 1 -1Q1.8 -.45 0 1Z','#ff9891',ink,.33)
      })
    };
    draw(-.27,-2.42,.068,0);
    if(count===2)draw(0,-14.07,.05,1);
    if(count===3){draw(-3.18,-14.07,.037,1);draw(3.08,-14.07,.037,2)}
  }
  const drawings={bed,kitchen,door,locker,mill,battery,lamp,desk,ranch};
  const size={bed:[28,15],kitchen:[29,27],door:[16,32],locker:[26,26],mill:[29,26],battery:[20,26],lamp:[16,30],desk:[29,25],ranch:[16,32]};
  function effects(kind,t,on,small) {
    if(kind==='mill')flywheel(t,on);
    if(kind==='battery')needle(t,on);
    if(kind==='kitchen')stoveFire(t,on,small);
    if(!on||small)return;
    switch(kind){
      case 'bed':
        star(2.42,-7.42,.91+.19*sin(t*2.47),'#fff8d0');
        break;
      case 'door':
        light(1.73,-2.51,5.71,'255,183,52',.23);
        break;
      case 'lamp':
        light(-1,-20.42,10.89,'225,255,123',.51+.03*sin(t*3));
        light(-1,-17.11,14.21,'201,255,138',.19);
        for(let i=0;i<5;i++){
          const a=(t*.22+i/5)%1,u=sin(i*4+t*1.21)*4-1;
          star(u,-8.17-11.36*a,sin(a*Math.PI)*.62,'#fffde2')
        }
        break;
      case 'desk':
        light(-2.37,-21.44,6.33,'106,255,237',.23+.052*sin(t*3.33));
        star(-3.56,-22.28,.48+.44*sin(t*3.87));
        break;
      case 'locker':
        light(0,-23.94,2.86,'106,255,174',.29+.08*sin(t*2.17));
        break
    }
  }
  function draw(ctx,kind,x,y,t,on,small,building) {
    if(!Object.prototype.hasOwnProperty.call(drawings,kind))return;
    const m=ctx.getTransform(),zoom=Math.hypot(m.a,m.b);
    const scale=zoom<=4?5:zoom<=8?8:12,key=kind+':'+Number(on)+'@'+scale;
    const width=size[kind][0]+4,height=size[kind][1]+4;
    let sheet=sheets.get(key);
    if(!sheet){
      sheet=document.createElement('canvas');sheet.width=width*scale;sheet.height=height*scale;
      c=sheet.getContext('2d');c.setTransform(scale,0,0,scale,width*scale/2,(height-2)*scale);
      c.lineJoin=c.lineCap='round';
      drawings[kind](on);sheets.set(key,sheet)
    }
    c=ctx;c.save();c.translate(x,y);c.imageSmoothingEnabled=true;c.lineJoin=c.lineCap='round';
    if(small){
      c.clip(new Path2D('M-8 -8H8V8H-8Z'));
      const s=15/Math.max(...size[kind]);
      c.scale(s,s);c.translate(0,size[kind][1]*.5)
    }
    c.drawImage(sheet,-width*.5,2-height,width,height);
    effects(kind,t,on,small);
    if(kind==='ranch')ranchLife(t,building);
    c.restore();c=null
  }
  function prop(ctx,kind,x,y,t=0,stage=1,building){draw(ctx,kind,x,y,t,stage>0,false,building)}
  function icon(ctx,kind,x,y){
    if(kind==='ranch')return InkIcons.icon(ctx,kind,x,y);
    draw(ctx,kind,x,y,1.06,kind!=='door',true)
  }
  window.FacilityArt={prop,icon}
})();
