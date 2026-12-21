// Original ink-and-wash illustrations. Local origin is the contact point with the ground.
(() => {
  'use strict';
  let c;
  const ink='#382334', soot='#211e30', pale='#ffe3ae', gold='#ffbd52',
    denim='#226276', teal='#4cddb5', sin=Math.sin, cos=Math.cos, tau=Math.PI*2;
  const cache=new Map();
  function paint(shape,fill,edge,width) {
    if(fill){c.fillStyle=fill; c.fill(shape)}
    if(edge&&width){c.strokeStyle=edge; c.lineWidth=width; c.stroke(shape)}
  }
  const path=(d,fill,edge=ink,width=.64)=>paint(new Path2D(d),fill,edge,width);
  const wash=(d,color)=>path(d,color,null);
  const pen=(d,color=ink,width=.38)=>path(d,null,color,width);
  function oval(x,y,rx,ry,fill,edge=null,width=.56,angle=0) {
    let p=new Path2D();p.ellipse(x,y,rx,ry,angle,0,tau);paint(p,fill,edge,width)
  }
  function box(x,y,w,h,r,fill,edge=ink,width=.56) {
    let p=new Path2D();p.roundRect(x,y,w,h,r);paint(p,fill,edge,width)
  }
  function grad(x,y,u,v,...colors) {
    let g=c.createLinearGradient(x,y,u,v);
    colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));return g
  }
  function glow(x,y,r,rgb,a) {
    let g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,'rgba('+rgb+','+a+')');
    g.addColorStop(1,'rgba('+rgb+',0)');oval(x,y,r,r,g)
  }
  function local(x,y,degrees,sx,sy,draw) {
    c.save();c.translate(x,y);c.rotate(degrees*tau/360);c.scale(sx,sy);draw();c.restore()
  }
  function rivet(x,y,r=.43) {
    oval(x,y,r,r,'#b66b37',ink,.29);oval(x-.1,y-.14,r*.58,r*.46,pale)
  }
  function beam(d,w=2,tint='#96542e') {
    pen(d,ink,w+.78);pen(d,tint,w);pen(d,'#ffb95788',w*.33)
  }
  function timber(x,y,w,h) {
    box(x,y,w,h,.46,grad(x,y,x,y+h,'#ffc172','#b26736','#87412a','#55292a'));
    pen('M'+(x+.7)+' '+(y+.54)+'q'+(w*.42)+' -.32 '+(w-.97)+' .1','#ffe09c',.23);
    if(w>5){
      pen('M'+(x+.65)+' '+(y+h-.62)+'q'+(w*.29)+' -.42 '+(w*.68)+' 0','#642e28',.25);
      rivet(x+.96,y+h*.55);rivet(x+w-1,y+h*.55)
    }
  }
  function slab(x,y,w,h) {
    local(x,y,0,w/10,h/4,()=>{
      path('M.22 3.6L.1 1.1Q.52 .18 1.7 .17L8.5 .05L9.72 .96 9.8 3.5Q7.16 4.18 .22 3.6Z',
        grad(1,0,3,4,'#e8d7ac','#9f9793','#675f6b','#51465a'),ink,.46);
      wash('M.5 1L1.6 .32L8 .3L6.8 1.21L2 1.46Z','#ffeab57c');
      pen('M2.1 3L2.85 2.3M7 3.4L7.8 2.2M7.8 3.2L8.5 2.3','#55414b',.22)
    })
  }
  function leaf(x,y,a,s,tone=0) {
    const colors=[['#275749','#a1c45a'],['#539149','#d4e972'],['#16645d','#6ec27b'],['#827233','#ffc653']];
    local(x,y,a,s,s,()=>{
      path('M0 0Q-2.48 -2.24 -.62 -4.15L.32 -5.74Q2.98 -2.76 0 0Z',colors[tone][0],'#293938',.34);
      wash('M0 -.2Q-1.96 -2.36 .29 -5.6Q.78 -3.2 0 -.2',colors[tone][1]);
      pen('M0 0L.16 -3.2','#f8f6a5',.18)
    })
  }
  function tuft(x,y,s,tone=0) {
    for(const [ang,ds] of [[-59,.82],[51,.83],[-18,1.1],[22,.68]]) leaf(x,y,ang,s*ds,tone)
  }
  function flower(x,y,r,red=false) {
    for(let i=0;i<5;i++){
      const a=i*tau/5;oval(x+.62*r*cos(a),y+.62*r*sin(a),.56*r,.43*r,red?'#ff7a48':'#fffad4','#63352e',.13,a)
    }
    oval(x,y,.46*r,.46*r,'#ffc133','#983929',.15)
  }
  function star(x,y,s,col='#fffdd6') {
    local(x,y,0,s,s,()=>wash('M0 -3Q.14 -.3 2.24 0Q.28 .17 0 3Q-.19 .16 -2.24 0Q-.16 -.21 0 -3',col))
  }
  function lantern(x,y,s,on) {
    local(x,y,0,s,s,()=>{
      oval(0,-5.9,.8,1.1,null,ink,.52);
      path('M-1.82 -4.83L1.82 -4.83 1.5 -.94 0 -.52 -1.4 -.94Z',
        on?grad(0,-5,0,0,'#ff892e','#fffcbc','#ffbe32'):'#527170');
      pen('M-.45 -4.72L-.34 -.88M1 -4.7L.68 -.99','#702d22',.28);
      path('M-2.2 -4.67L-.65 -5.99H.66L2.2 -4.67ZM-1.6 -.89L-1 .04H1L1.6 -.89Z','#80533c',ink,.46);
      pen('M-1.35 -5L-.49 -5.66M-1 -.46L0 -.42',pale,.27)
    })
  }
  function smoke(x,y,t,size) {
    if(!size)return;
    for(let i=0;i<7;i++){
      const a=(t*.28+i/7)%1,b=sin(a*Math.PI),r=(1.55+3.1*a)*size;
      c.save();c.globalAlpha*=b*.39;
      const u=x+size*(a*a*13+sin(7*a+t)*1.3),v=y-a*22*size;
      oval(u,v,r,r*.93,'#fff5df');
      oval(u-r*.58,v+r*.1,r*.62,r*.59,'#f0e6db');
      c.restore()
    }
  }
  function chimney(){
    path('M9 -34L8.1 -46.7 14.45 -47.3 15.1 -40 15.56 -31.36 11.5 -31Z',
      grad(8,-41,16,-41,'#f7b476','#ce7651','#65383a'));
    pen('M8.65 -44.14L14.5 -44.7M8.9 -41.7L14.8 -42.1M9 -39.2L15 -39.5M11 -46.4L11.22 -44.4M12.6 -44.34L12.78 -42M10.4 -41.69L10.6 -39.5','#713539',.4);
    pen('M9.2 -44.6L10.6 -44.69M9.2 -42.1L12 -42.3M9.4 -39.8L10.1 -39.9',pale,.29);
    path('M7.05 -48.2Q10.32 -49.59 15.5 -48.86L15.74 -46.66 7.52 -45.86Z','#805054',ink,.72);
    oval(11.23,-48.36,4.12,.9,'#4c3137',ink,.52,-.07);
    pen('M7.91 -47.22L12.52 -47.53','#f6c695',.62)
  }
  // Layer the curved courses of the tiled roof from the eaves towards the ridge.
  function roof(){
    path('M-27.6 -20.5C-18 -26.4 -18 -37.3 -9.72 -43.7L10.6 -41.63Q15.42 -27.2 27.8 -23.5L26.28 -20.7Q13 -18.75 3.97 -18.3L-10.46 -39.54Q-15.58 -24.77 -26.29 -18.7Z','#57302f',ink,1);
    const silhouette='M-10.34 -43.65Q-.63 -41.1 10.61 -41.87C15.8 -31.55 19.16 -26.1 28.28 -23.05Q18.8 -19.89 5.63 -20.27Q-3.62 -25.24 -10.34 -43.65Z';
    path(silhouette,grad(-4,-39,5,-17,'#ffd070','#d4572d','#932e30'),ink,.75);
    c.save();c.clip(new Path2D(silhouette));
    const edge=(v,u)=>[-10.61+15.8*v-4.9*sin(v*Math.PI)+u*(21.3+1.8*v),
      -43.8+v*23.44+u*(2.6-5.64*v)+1.02*sin(u*Math.PI)];
    const swatch=['#d85029','#e96a32','#b9382a','#ee7233','#d04a27','#c5442f','#e85c31','#e87b3b'];
    for(let j=5;j>=0;j--) {
      const v=j/6,offset=.49*(j%2);
      for(let i=6;i>=-1;i--) {
        const u=(i+offset)/5.8,d=1/5.8,z=v+.18+.012*sin(i*7+j*8);
        const a=edge(v-.06,u),b=edge(v-.06,u+d),e=edge(z,u),f=edge(z,u+d),m=edge(z+.085,u+d/2);
        const hue=swatch[(i*3+j*5+61)%swatch.length];
        path('M'+a+'L'+b+'L'+f+'Q'+m+' '+e+'Z',grad(a[0],a[1],e[0],e[1],'#832833',hue,hue,'#ff8640'),'#722035',.39);
        const l=edge(z-.052,u+.026),r=edge(z-.052,u+d-.025);
        pen('M'+l+'Q'+edge(z+.023,u+d/2)+' '+r,'#ffd572b7',.31);
        if((i+j)%2)pen('M'+edge(v+.037,u+.037)+'L'+edge(z-.067,u+.035),'#ffc567aa',.31)
      }
    }
    c.restore();
    pen(silhouette,'#632330',.63);
    // Copper ridge and carved bargeboards curl out at the eaves.
    beam('M-11 -43.54Q-.8 -41.71 11.01 -41.69',2,'#aa4130');
    pen('M-9.2 -44.55Q-2.78 -42.99 10.34 -42.57','#ffc465',.6);
    for(let i=0;i<5;i++){
      const x=i*4.11-7,y=-43.2+Math.sqrt(i)*.7;
      pen('M'+x+' '+(y-1.1)+'q1.32 1 .76 2.01','#6f2b2f',.33)
    }
    beam('M-26.4 -20Q-23.32 -20.55 -18.38 -28Q-13.25 -36.27 -10.04 -43.8C-5 -32.75 -2.07 -25.2 5.33 -20.6',2.36,'#a54a27');
    pen('M-26.42 -20.69C-19.2 -24.05 -15.3 -36.71 -10.04 -44.6Q-2.04 -25.97 5.01 -21.85','#ffd478',.65);
    pen('M-24.36 -19.96Q-19.03 -23.37 -14.99 -31.72M-6.77 -33.43Q-2.49 -24.69 3.97 -20.28','#662231',.45);
    for(const [x,y] of [[-26,-19.7],[5.5,-20.34],[-10.15,-43.54]])rivet(x,y,.9)
  }
  function windowRound(x,y,r,on){
    oval(x,y,r+.9,r+.99,'#733329',ink,.75);
    oval(x,y,r,r,on?grad(x,y-r,x,y+r,'#ff9b34','#fffcb0','#ffd34f'):'#426276',ink,.48);
    pen('M'+x+' '+(y-r)+'v'+2*r+'M'+(x-r)+' '+y+'h'+2*r,'#7a3b2d',.52);
    pen('M'+(x-r-.32)+' '+(y-.52)+'a'+(r+.58)+' '+(r+.6)+' 0 0 1 '+(r+.35)+' '+(-r),'#ffc475',.36)
  }
  function camp(on){
    oval(0,-.52,26.2,1.85,'#20152f66');
    chimney();
    // Curved plastered walls and the band of foundation stones.
    path('M-22.17 -2.17L-21.7 -23.6 -10.23 -41.23 3 -28.7 22.35 -23.55 21.66 -2.58 2.02 -.91Z',
      grad(-16,-31,-5,-2,'#b15c33','#ffe4ac','#ffe0a0','#cc754f'),ink,1.05);
    path('M1.86 -22L22 -24 21.61 -3.04 2.02 -1.43Z',
      grad(10,-23,12,0,'#571f27','#ad5434','#e39153','#a04831'),ink,.81);
    wash('M-20.8 -23.9L-10 -40 -1 -26 -6 -29 -9 -35.5 -14.7 -26.2 -21 -20.4Z','#893b3370');
    for(let x=-23;x<=17;x+=6.4)slab(x,-4.37,6.67,4.1);
    for(const d of ['M-20.85 -22.4L-20.34 -4','M1.39 -23.2Q.2 -15 1.2 -3','M21 -22.2L20.48 -4',
      'M-20 -20Q-11 -19.03 .4 -20.41L21 -21.27','M-9.98 -40L-9.32 -20',
      'M-20 -5Q-15 -5.66 1 -5.21L20.47 -6.11'])beam(d,1.67);
    for(const d of ['M-20 -20L-15 -25','M-3 -25L1 -20','M2 -15L7 -20.5','M16 -20L21 -15','M16 -5.75L21 -11'])beam(d,1.26);
    pen('M-18 -21.3L-17 -22.69M-16.94 -21.3L-15.62 -23.2M-15.7 -21.4L-14.26 -23.35M-3.1 -21.2L-2.79 -22.15M3.5 -7.12L5.28 -9.07M4.6 -6.94L6.15 -8.54','#b053374f',.49);
    windowRound(-9.6,-27.12,3.77,on);
    roof();
    // Shutters and honey-lit mullions.
    box(6.46,-17.7,10.1,10.6,1.05,'#793626',ink,.81);
    box(7.44,-16.82,8.09,8.15,.45,on?grad(8,-16,15,-9,'#fc8c24','#fff8a1','#ffc031'):'#516a7e');
    pen('M11.4 -16.8V-8.5M7.4 -13.93L15.4 -14M7.4 -11.04L15.4 -11.1','#813d23',.57);
    pen('M7.83 -16.32V-14.41M12 -16.35V-14.44','#fff8cc',.36);
    for(const x of [3.42,16.62]){
      box(x,-17.53,2.95,9.83,.49,grad(x,-17,x+3,-9,'#599083','#235557'));
      pen('M'+(x+.79)+' -16.94v8.39M'+(x+1.95)+' -16.76v8.22','#93b881',.29);
      for(const y of [-16.2,-9.44])box(x-.08,y,3.16,.95,.17,'#967046',ink,.33)
    }
    timber(5.39,-8.61,12.38,1.66);
    // Oak door, wrought iron hinges, stone stoop.
    path('M-15.3 -3.1L-15.5 -12.25C-15 -19.39 -4.74 -19.9 -3.91 -12.35L-3.47 -3Z',
      '#8a4827',ink,.85);
    path('M-14.19 -3.25L-14.32 -11.98C-14.4 -17.2 -5.27 -18.4 -5.12 -12.33L-4.83 -3.21Z',
      grad(-14,-15,-5,-3,'#a5532f','#bd6732','#e88738','#853328'));
    pen('M-12.59 -14.91L-12.42 -3.14M-10.31 -15.93L-10.21 -3.21M-7.93 -15.89L-7.83 -3.29M-6.22 -14.89L-6.04 -3.3','#754030',.4);
    pen('M-12 -8.13L-11.94 -5.25M-7.5 -8.2L-7.37 -3.79M-9.81 -7.74L-9.74 -6.91','#f8b258',.38);
    windowRound(-9.6,-11.72,1.87,on);
    pen('M-13.98 -9L-12.33 -8.87M-13.86 -5.49L-11.81 -5.5',ink,.9);rivet(-6.59,-7.61,.73);
    slab(-16.3,-3.86,13.47,2.09);slab(-17.7,-2.18,16.1,2.15);
    // A deep green porch under the terracotta main roof.
    beam('M-18.14 -17.2L-17.96 -2.38',1.32);beam('M-1.11 -17.62L-.82 -2.71',1.34);
    for(let i=0;i<6;i++){
      const u=-18.4+i*2.8;
      path('M'+u+' -20.78l3.18 -.04l1.11 3.2q-1.58 1.46 -3.78 .47Z',
        grad(u,-20.83,u,-16.84,'#366456',i%2?'#528161':'#629575','#24453f'),ink,.41)
    }
    beam('M-19.5 -16.76Q-13 -15.95 .82 -17.53',1.1);
    pen('M-17.8 -16.44L-19.74 -14.23M-.96 -16.25L-2.4 -14.14','#653529',.83);
    lantern(-19.58,-9.76,.92,on);
    // Creeper over the right eave and a small kitchen garden.
    pen('M4.3 -19.55Q11.18 -15.93 17.15 -19.83C26 -22 20.1 -14.77 23.57 -11.64','#3d5032',.53);
    for(const [x,y,a] of [[18,-19,27],[21,-20,69],[22,-19.31,116],[23,-16.8,148],[21.42,-15,-150],[22,-13,142],[23,-11,168],[17,-18,-141],[14,-18.24,148],[7,-18.86,-134],[4,-19.27,154]])leaf(x,y,a,.64,a>0?1:2);
    for(const [x,y] of [[-22,-1],[-18,-1],[2,-.7],[18,-1],[23,-.65],[25,-.5]])tuft(x,y,.84,x<0?1:0);
    for(const [x,y] of [[-23,-4.42],[-20,-3.11],[-18.2,-4.22],[2.81,-4.26],[19,-4.4],[24,-3.5],[22,-2.3]])flower(x,y,.93,x>0);
    for(const [x,y] of [[6,-2.15],[10,-2],[14,-2.57],[7.9,-5],[12,-5.22]]) {
      oval(x,y,2.16,1.8,'#c98342',ink,.49);
      oval(x-.12,y-.2,1.76,1.28,'#f3b863','#815126',.32);
      oval(x-.17,y-.17,.93,.71,null,'#a7632d',.26)
    }
    pen('M-10.59 -43.72L-11.16 -54.14',ink,1.11);pen('M-10.89 -44.38L-11.47 -53.61','#ecac57',.33);
    rivet(-11.16,-54.14,.79)
  }
  function cottageLife(t,on) {
    const a=1.03*sin(3*t), b=.73*sin(3*t-1.1);
    path('M-11 -53.43C-6 '+(-55+a)+' -4 '+(-50+b)+' 2 '+(-52.24+b)+'L-.46 '+(-49.65+b)+' 1.64 '+(-47.32+b)+'C-4 '+(-45.14+b)+' -6 '+(-49.19+a)+' -11 -47.77Z',
      grad(-10,-52,2,-50,'#2b6a6b','#53bea1','#117273','#61cba2'),ink,.57);
    pen('M-10.5 -52.93Q-8 '+(-53.54+a*.5)+' -5.7 '+(-52.1+a*.5),'#d7ef9e',.45);
    star(-7.49,-50.48+a*.36,.78,'#ffef99');
    if(!on)return;
    smoke(11.1,-48.81,t,.98);
    glow(-9.6,-27.12,6,'255,191,39',.26);
    glow(11.4,-13.1,11,'255,181,36',.28+.038*sin(3*t));
    glow(-19.6,-12.45,8,'255,158,35',.55+.12*sin(6*t));
    glow(-19.6,-12.45,2.6,'255,246,157',.8)
  }
  // Forest floor.
  function berry(on) {
    oval(0,-.5,9.7,1.12,'#20203177');
    beam('M-.52 -.75Q-1.09 -3.45 -4 -5.1M-.56 -2.26L3.9 -6',1.45);
    path('M-8.95 -3.48Q-13.01 -5.18 -10.02 -8.96Q-10.98 -13.54 -6 -12.7Q-4.7 -17.41 -.51 -15.36Q4.44 -17.71 6.97 -12.86Q10.7 -13.2 9.87 -9.39C14.01 -3.61 7.84 -2.33 5.75 -3.13Q3.96 -.75 .14 -2.44Q-4.31 -1 -5.88 -3.19Z',
      grad(-2,-15,3,-2,'#a1c348','#4c8b42','#164b44','#19403b'),'#26332d',.75);
    for(let i=0;i<21;i++){
      const a=tau*i/21,x=7.3*cos(a),y=-8.4+4.1*sin(a);
      leaf(x,y,a*180/Math.PI+86+23*sin(i*28),.67+.2*sin(4*i),y<-10?1:i%2?0:2)
    }
    for(const [x,y,a] of [[-5,-8,-17],[-5,-8,42],[1,-9,-30],[2,-11,40],[4,-6,73],[-3,-4,-55],[-1,-6,28],[.73,-3.43,49],[5.41,-9,17],[2,-4,20]])leaf(x,y,a,.78,x<0?1:0);
    if(on){
      for(const [x,y,r] of [[-7.87,-9.26,1.55],[-3.93,-12,1.77],[-1.81,-11.1,1.32],[4.57,-12.16,1.61],[.63,-7,1.83],[7.39,-6.66,1.85],[-5.23,-6.21,1.68],[-3.51,-5.23,1.23],[4.71,-4.85,1.32]]){
        oval(x,y,r,r*1.06,grad(x-.8,y-1,x+.76,y+1.2,'#ff9263','#ff433e','#b40c3a','#771e35'),ink,.42);
        oval(x-r*.36,y-r*.43,r*.35,r*.24,'#fff0b7',null,0,-.53);
        pen('M'+(x-.45)+' '+(y-r-.23)+'l.33 .36 .74 -.53','#203936',.34)
      }
    }
    tuft(-7,0,.52);tuft(7.51,0,.67,1)
  }
  function rock(x,y,s,angle=0) {
    local(x,y,angle,s,s,()=>{
      path('M-9 -.87L-10.24 -3.41 -8.14 -8.48 -4.19 -12.17 1.54 -12.42 6.41 -10.58 9.75 -4.51 8.63 -.72 1.26 -.09Z',
        grad(-6,-12,5,-.31,'#ecd7af','#adaaa7','#77727a','#434258'),ink,.74);
      wash('M-10 -3.34L-7.98 -8.31 -4.23 -11.82 1.36 -12.06 -1.14 -9.13 -5.86 -8.24 -9.1 -2.14Z','#feeacd9e');
      wash('M5.91 -10.26L9.33 -4.53 8.28 -.89 1.24 -.55 -2.56 -1.37 3.24 -4.57Z','#342f487b');
      wash('M-6.89 -3.16L-5.43 -6.97 -1.15 -8.47 1.14 -4.83 -3.87 -3.05Z','#e0cdc841');
      pen('M-8.79 -4.24L-7.14 -7.73 -4.06 -10.78M-3.42 -11.22L.32 -11.36','#fff1cf',.59);
      pen('M-.14 -8.61L-1.58 -7.26 -.62 -5.36 -2.41 -4.38M-1.58 -7.26L-3.43 -7.1M1.73 -12.12L2.59 -10.65 2.24 -9.62M6.67 -6.55L5.27 -4.48M7.35 -5.33L6.01 -3.5M8.1 -4.21L6.83 -2.57M-7.43 -1.22L-6.12 -2.99M-6.24 -1.02L-5.23 -2.56','#53485a',.36)
    })
  }
  function boulder(){
    rock(-.15,-1.05,.96);rock(-4.31,.04,.42,-5);rock(6.48,-.11,.36,8);
    tuft(-9,-.14,.51,0);tuft(8.54,-.47,.49,1)
  }
  function fern() {
    oval(0,-.22,7.23,.68,'#18243959');
    for(const [dx,h,tilt,tone] of [[-9,6.2,-8,2],[9,7,8,2],[-6.1,10,-4,0],[5.2,11,0,1],[-.85,14,-3,1]]){
      const center=u=>[dx*(1.64*u-.64*u*u),-h*(2*u-u*u)+u*u*(Math.abs(dx)>.7*h?1.6:0)];
      pen('M0 0Q'+[dx*.82,-h]+' '+center(1),'#20443a',.74);
      for(let j=0;j<5;j++)for(const d of [-1,1]){
        const [x,y]=center(.22+.143*j+(d>0?.061:0));
        const angle=d*(58-j*5)+Math.sign(dx)*(j*8+Math.abs(dx)*2)+tilt;
        leaf(x,y,angle,.59-.056*j,d===1?tone:0)
      }
      pen('M0 0Q'+[dx*.82,-h]+' '+center(1),'#d5d45b',.29)
    }
    tuft(0,0,.73,0)
  }
  function shroom(x,y,s,tilt,violet=false) {
    local(x,y,tilt,s,s,()=>{
      const outline=violet?'#472054':'#123a51';
      path('M-1.73 -.1Q.27 -4.2 -1.21 -10L1.41 -10.19Q.48 -4.71 2.94 -.43Q1.18 .43 -1.73 -.1Z',
        grad(-1,0,2,0,'#59afb0','#d5f9d5','#92c6b5','#557593'),outline,.53);
      oval(-.22,-8.31,5.46,1.65,violet?'#ffc6e3':'#ceffde',outline,.45);
      for(let i=-4;i<=4;i++)pen('M-.26 -9.17L'+[i*1.09-.22,-6.92-i*i*.043],violet?'#c67ebd':'#39a8ad',.18);
      path('M-5.74 -8.13C-6.42 -11.53 -2.68 -15.21 -.18 -15.23Q4.44 -15.24 5.44 -8.61Q5.66 -7.32 3.81 -8.07C.44 -9.1 -2.32 -7.54 -5.74 -8.13Z',
        grad(0,-15,1,-8,...(violet?['#ffdee8','#d690ee','#9456be','#4b2567']:['#daffd9','#69f3d7','#2abcd1','#1e5486'])),outline,.63);
      pen('M-4.48 -10.46Q-3.1 -13.61 -.54 -14.41',violet?'#ffe9fa':'#eaffec',.66);
      for(const [x,y,r] of [[-3.12,-10.45,.74],[-1.33,-12.35,.6],[1.17,-11.08,.86],[3.2,-10,.37],[1.34,-13.14,.36]])
        oval(x,y,r,r*.88,'#fff8de')
    })
  }
  function mushroom() {
    glow(3,-10,12,'68,250,239',.29);
    shroom(2,0,1,7);shroom(-3,.13,.68,-16,true);
    tuft(-7,0,.5,2);tuft(6,0,.53,2)
  }
  function gem(x,y,s,a,hue=0) {
    const colors=[['#11335d','#08769b','#28d8d3','#c6ffed'],['#321d55','#7e45b2','#cc66e5','#ffd0fa'],['#782448','#db5726','#ffae2b','#fff691']][hue];
    local(x,y,a,s,s,()=>{
      path('M0 .21L-3.18 -2.24 -3.76 -10.78 -.31 -16.76 3.67 -11.13 3.22 -2.47Z',grad(-1,-16,1,0,colors[3],colors[2],colors[1]),colors[0],.72);
      wash('M-.3 -16.3L.3 -10.03 -3.29 -10.79Z',colors[3]);
      wash('M.3 -10.03L3.28 -11.08 2.83 -2.44 0 -.24Z',colors[1]);
      wash('M.3 -10.03L3.28 -11.08 .93 -8.81 -.05 -.25Z',colors[0]+'89');
      wash('M-3.34 -10.37L.3 -10.03 -.1 -2.76 -2.57 -4.81Z',colors[3]+'88');
      pen('M-.22 -15.41L-2.57 -10.82 -2.2 -5.08M.06 -10.04L.13 -6.85','#ffffffc7',.51)
    })
  }
  function crystal(){
    glow(0,-14,14,'77,236,239',.28);
    gem(-3,-.68,.92,-21,1);gem(3,-.54,.91,22);
    gem(-.23,-.35,1.27,-4);gem(-3,-.34,.51,-32);
    gem(2.45,-.21,.64,16,1);
    for(let i=0;i<4;i++)rock(-8+i*4.9,-.19,.24+.04*(i%2),3*i-5)
  }
  function shrine(on,beacon) {
    glow(0,-21,19,beacon?'255,194,39':'81,222,252',on?.29:0);
    const light=on?beacon?'#ffcd51':'#7aebd7':'#636478';
    const block=grad(-10,-22,12,-14,'#dfc690','#957873','#4e5666','#262942');
    if(!beacon){
      path('M-8 -5L-8.7 -29 -5.41 -34.28 -.31 -40.68 5.92 -34.07 8.52 -28.42 7.92 -6Z',block,soot,.87);
      path('M-6.17 -6L-6.51 -27.6 0 -36.06 6.17 -27.62 5.91 -6Z',grad(-6,-28,6,-10,'#2e5267','#1a2a43','#3a3457'),ink,.58);
      pen('M-6 -6L-6.51 -27.6 0 -36.06 6.17 -27.62M-7.61 -29.01L-3.88 -34.49','#dcc591',.52);
      pen('M-4.45 -10L-4.6 -26.25 0 -32.71 4.52 -26.68 4.44 -11.3M0 -25V-29M0 -17V-8.12M-2.42 -14.02V-9M2.17 -14.92V-11.22',light,.49);
      pen('M-8.34 -23L-6.44 -22.39M-7.9 -17.1L-6.32 -16.58M-.1 -39.83L1.16 -37.66 .24 -35.68M6.51 -20.38L8.18 -21.25M6.18 -19.34L8.18 -20.23','#221d35',.5);
      oval(0,-21.26,5.63,5.75,'#17374b','#9b884f',.68);
      oval(0,-21.26,4.87,4.97,null,light,.3)
    } else {
      oval(0,-22,10.27,10.27,null,ink,1.66);
      oval(0,-22,10.27,10.27,null,'#d6914e',.8);
      pen('M-5 -11.12L-2.41 -15.47 0 -13.18 2.65 -15.55 5 -11.12',gold,1.04)
    }
    for(const dir of [-1,1])local(0,0,0,dir,1,()=>{
      if(beacon){
        path('M3.25 -6Q14.1 -17.2 10 -26.44L14.68 -29.11C17.7 -21.33 12.61 -10.41 9.48 -5Z',
          grad(11,-23,14,-18,'#f7c571','#9f522c','#572535'),ink,.93);
        pen('M7.39 -9.31Q15.74 -22.98 12.77 -26.3',light,.7);
        gem(12.17,-26.25,.59,-5,2)
      }else{
        path('M8.75 -4L9.09 -18.69 14.4 -19.61 13.78 -4Z',block,soot,.64);
        slab(8.12,-21.11,7.27,3.48);gem(11.72,-20.77,.45,0);
        pen('M11.56 -15.98L11.31 -8.83',ink,1.53);pen('M11.56 -15.98L11.31 -8.83',light,.68)
      }
    });
    slab(-11.21,-8.68,22.37,4.91);slab(-15.47,-4.93,30.85,4.87);
    path('M-7.1 -7.91L7.22 -7.97 6.61 -4.41 -6.58 -4.5Z',soot,ink,.34);
    for(const x of [-4.54,0,4.54])local(x,-6.2,0,.47,.47,()=>wash('M0 -3L3 0 0 3 -3 0Z',light));
    for(const x of [-13,-8,12])tuft(x,0,.68,2)
  }
  function brass(x,y,w,h) {
    box(x,y,w,h,.51,grad(x,y,x,y+h,'#fff1a1','#ebb95e','#b66029','#793729'),ink,.49)
  }
  function metal(x,y,w,h) {
    box(x,y,w,h,.53,grad(x,y,x,y+h,'#ecdfbd','#85a2a6','#526775','#38334a'),ink,.53)
  }
  function wheel(x,y,s,a) {
    local(x,y,a,s,s,()=>{
      oval(0,0,4.72,4.72,'#202843',ink,1);
      for(let i=0;i<8;i++)local(0,0,i*45,1,1,()=>{
        brass(-1.21,-6.27,2.42,2.7);pen('M0 0V-4.4','#c6803f',.77)
      });
      oval(0,0,4.45,4.45,null,ink,1.98);oval(0,0,4.45,4.45,null,'#e59d4f',1.11);
      oval(0,0,1.67,1.67,'#b56532',ink,.53);rivet(0,0,.91)
    })
  }
  function machine(vent,on) {
    slab(-14.37,-4.68,28.51,4.82);
    metal(-11.35,-14,22.53,11.25);
    for(const x of [-11,8.3])brass(x,-7.06,3.33,5.08);
    if(vent) {
      // Compressed-air canisters, brass collars and a curved flue.
      for(const x of [-10.91,-3.35]){
        metal(x+1.63,-25.17,3.94,4.48);brass(x+.89,-25.44,5.52,1.4);
        box(x,-22.56,7.22,16.77,2.9,grad(x,-15,x+7.22,-15,...(on?['#164456','#76eddd','#2ea4ae','#135564']:['#434351','#8995a0','#566879','#333347'])),ink,.76);
        pen('M'+(x+1.65)+' -18.9v5.85m-.06 1.04v1.36','#dbffef',.44);
        for(const y of [-21.13,-9.46])brass(x-.16,y,7.5,1.92);
        pen('M'+x+' -14.42q3.73 .56 7.1 -.03',ink,.62)
      }
      path('M5.7 -10.2L7.32 -20.52 5.25 -24.53 13.64 -24.53 11.24 -20.52 12.04 -9.35Z',grad(6,-20,12,-20,'#c55f28','#ffbd52','#86452d'),ink,.76);
      metal(4.73,-25.33,9.06,2.26);
      pen('M8.01 -21.8L7.91 -15.04',pale,.42);
      box(-9,-5.39,10.1,1.74,.5,on?'#8bfdcb':'#43455f')
    }else{
      // Raised handle and a low intake strainer.
      beam('M-3 -6L.19 -22.06 4.3 -7.21',2.44);
      box(-12,-18.47,6.02,13.84,1.25,grad(-12,0,-6,0,'#a45633','#ffbe63','#713020'));
      metal(-13.23,-18.59,8.46,2.81);
      pen('M-11.52 -12.93L-11.49 -10.45',pale,.47);
      const pipe='M2.56 -14.98Q12.67 -16.74 11.61 -11.18L11.62 -6.25';
      pen(pipe,ink,5.63);pen(pipe,'#54727b',4.48);pen('M4 -16.04Q10.78 -17.26 10.63 -12.35L10.55 -8.4','#d8e0cf',.98);
      box(8.8,-6.3,5.6,4.3,.8,soot);
      for(const x of [9.9,11.6,13.3])box(x-.38,-5.2,.8,2.6,.35,on?'#58e9fa':'#899499',null);
      brass(8.21,-7.45,6.7,2.22);metal(2.44,-18.64,2.08,7.24);
      box(1.63,-12.24,5.82,9.1,2,grad(2,-9,8,-9,'#153a42',on?'#51d9d6':'#808991','#175467'));
      pen('M3.14 -10.43V-6.65','#d2fff1',.55);
      pen('M3.2 -8.6L4.6 -10.3L6 -8.6','#e2fffa',.59)
    }
  }
  function waterLine(d,on,w=5){
    pen(d,ink,w+1.4);pen(d,'#456880',w);
    pen(d,on?'#259dcc':'#657789',w*.68);pen(d,on?'#82f4ff':'#afbbc0',w*.25)
  }
  // Cool quilted insulation and copper fins leave a sight glass at each elbow.
  function sleeve(x,y,angle,radiant){
    local(x,y,angle,1,1,()=>{
      if(radiant){
        for(const dx of [-.84,.84]){
          box(dx-.56,-4.86,1.12,9.72,.38,grad(0,-4.8,0,4.8,'#ffdd99','#ec7033','#ffb764','#903326'),ink,.5);
          pen('M'+(dx-.1)+' -4.12v2.35','#ffebba',.35)
        }
      }else{
        box(-1.73,-3.61,3.46,7.22,.85,grad(0,-3.6,0,3.6,'#747ab7','#f2f5ff','#a3c3fa','#51527d'),ink,.57);
        pen('M-1.33 -1.12L0 0L1.33 -1.12M-1.33 .68L0 1.8L1.33 .68','#52678d',.39)
      }
    })
  }
  function waterPipe(on,radiant){
    c.save();c.lineCap='butt';
    waterLine('M-6.8 -4.6H-.3Q3.7 -4.6 3.7 -8.6V-14',on,5.2);
    c.restore();
    if(radiant!==undefined){
      sleeve(-2.3,-4.6,0,radiant);sleeve(3.7,-10.3,90,radiant)
    }
    brass(.1,-15.3,7.2,2.7);
    local(-5.9,-4.6,90,1,1,()=>brass(-3.6,-1.4,7.2,2.8));
    rivet(1.1,-14,.34);rivet(-6,-2.2,.34)
  }
  function outlet(on){
    slab(-8.9,-3.3,17.8,3.45);
    metal(-5.3,-11,10.6,8.6);
    brass(-6.1,-5.8,12.2,2.3);
    metal(-1.6,-20.4,3.2,6.4);
    box(-5.7,-20.7,11.4,2.8,1.3,grad(0,-21,0,-18,'#ffbf70','#ee6d33','#a72d2d'),ink,.74);
    rivet(0,-19.32,.82);
    for(const side of [-1,1])local(0,0,0,side,1,()=>{
      waterLine('M3 -11.2H7.5Q10.7 -11.2 11.5 -7.2',on);
      local(11.5,-7,-21,1,1,()=>{
        brass(-3.8,-1.35,7.6,2.44);
        oval(0,1.05,3.2,.85,on?'#68efff':'#334a5f',ink,.48)
      })
    });
    oval(0,-11.6,6.4,6.35,grad(0,-18,2,-6,pale,gold,'#a2522b'),ink,.85);
    oval(0,-11.6,4.95,4.87,'#173553',ink,.49);
    path('M0 -15.7Q1 -14 2.6 -11.9C5 -7.7 -3.2 -6.3 -3.1 -10.8Q-3.1 -12.2 0 -15.7Z',
      on?grad(0,-15,0,-8,'#f0fff6','#68e6ff','#2284d6'):'#7ca0ae',ink,.38);
    pen('M-1.77 -11.8Q-2.51 -10.16 -1 -9.81',pale,.48)
  }
  // The air-line fittings share the gas overlay's oxygen, carbon and methane colours.
  const gasGlass=['#54edbb','#ff799a','#ffae37'];
  function gasPump(on) {
    metal(-7.25,-3.9,14.65,3.65);
    const line='M-3 -10V-15Q-3 -17 1 -17H4';
    pen(line,ink,2.5);pen(line,gold,1.36);
    brass(2.6,-20.2,3.1,4.3);metal(1.7,-20.7,4.8,1.7);
    box(.55,-17.9,6.85,15.5,3,grad(.6,-12,7.4,-12,
      ...(on?['#237263','#adffcd','#45d5a7','#14605d']:['#435161','#96afa5','#566476','#3b394e'])),ink,.68);
    pen('M2.1 -14.2V-11.8 M2.1 -11.1V-10.3','#f0ffe6',.43);
    for(const y of [-16.4,-5.8])brass(.44,y,7.06,1.6);
    for(let j=0;j<3;j++)box(4.7,-12.8+2*j,2,.68,.22,soot,null);
    oval(-1.85,-7.86,5.77,5.77,grad(-3,-13,0,-3,pale,gold,'#ab5b29'),ink,.7);
    oval(-1.85,-7.86,4.65,4.65,'#122d38',ink,.48);
    pen('M-6.3 -10.1Q-5.4 -12.2 -3.1 -12.8',pale,.52);
    box(-4.4,-2.2,5.5,1.46,.56,on?gasGlass[0]:soot,ink,.42)
  }
  function gasDuct(on,radiant) {
    box(-6.5,-11.45,13,6.9,1.2,grad(0,-11.5,0,-4.6,
      ...(on?['#1b7c5e','#a4fcce','#3bc8a8','#226467']:['#434858','#91a595','#657881','#37334d'])),ink,.74);
    for(const x of [-6.16,6.16])local(x,-8,90,1,1,()=>{
      brass(-4.56,-1.36,9.12,2.72);rivet(-3.42,.08,.36);rivet(3.42,.08,.36)
    });
    if(radiant!==undefined){
      for(const x of [-2.71,2.71])sleeve(x,-8,0,radiant);
      return
    }
    for(const x of [-3.15,0,3.15])local(x,-8,0,1,1,()=>{
      const rib='M-.64 -3.38Q.68 0 -.64 3.38';
      pen(rib,ink,1.38);pen(rib,'#abce99',.65)
    })
  }
  // Isolated blueprint segments. The network overlay draws the joined cables.
  function wireSegment(on,heavy){
    const core=on?(heavy?'#ff8626':'#ffdb37'):'#9e7147';
    const gleam=on?(heavy?'#ffc353':'#fff8a1'):'#cca674';
    for(const y of heavy?[-10.65,-5.35]:[-8])local(0,y,0,1,1,()=>{
      const cable=heavy?'M-5.2 0H5.2':'M-5.2 -.9Q0 1.9 5.2 -.9';
      pen(cable,ink,4.2);pen(cable,core,2.97);
      pen(heavy?'M-5.2 -.68H5.2':'M-5.2 -1.58Q0 1.22 5.2 -1.58',gleam,.76)
    });
    for(const x of [-6.83,6.83]){
      const y=heavy?-13.26:-10.96,h=heavy?10.52:5.22;
      box(x-.88,y,1.76,h,.44,grad(x,y,x,y+h,pale,'#c37931','#80372b'),ink,.52);
      for(const k of heavy?[-10.65,-5.35]:[-8.9]){
        box(x-.89,k-1.28,1.78,2.56,.45,'#423447',ink,.41);
        pen('M'+(x-.32)+' '+(k-.52)+'v.91','#fff3d3',.44)
      }
    }
    local(0,0,0,.82,1,()=>{
      if(heavy)path('M-4.2 -11.1L0 -13.58L4.2 -11.1V-4.9L0 -2.42L-4.2 -4.9Z',
        grad(0,-13.58,0,-2.42,'#f79838','#8d3828','#d36227'),ink,.72);
      else oval(0,-8,4.15,4.15,grad(0,-12,0,-4,pale,gold,'#b96824'),ink,.64);
      oval(0,-8,3.32,3.32,soot,ink,.39);
      path('M-.26 -12.31H2.33L.58 -8.97H2.51L-1.72 -3.64L-.63 -7.04H-2.53Z',gleam,ink,.39)
    })
  }
  function gasFilter(on) {
    for(const x of [-4.72,0,4.72])beam('M'+x+' -12V-16H0V-17.8',1.2);
    brass(-2.4,-18.84,4.8,1.68);
    for(let i=0;i<3;i++){
      const x=(i-1)*4.72;
      box(x-2.17,-14.56,4.34,11.38,1.7,grad(x-2,-10,x+2,-10,
        '#30344c',on?gasGlass[i]:['#69988e','#9d7281','#af8a55'][i],'#343147'),ink,.57);
      pen('M'+(x-.84)+' -11.79v2.2',on?'#fffee7':'#c1b8ac',.43);
      brass(x-2.25,-14.45,4.5,1.56);brass(x-2.25,-5.16,4.5,1.53)
    }
    metal(-7.35,-3.64,14.7,3.31);
    box(-5.73,-3.11,11.46,1.97,.46,soot,ink,.35);
    for(let i=0;i<3;i++)box(i*3.52-4.88,-2.67,2.67,1.01,.34,on?gasGlass[i]:'#676878',null)
  }
  function gasOut(on) {
    brass(-6.72,-3.24,13.44,2.94);
    box(-7.32,-11.75,14.64,10.64,1.6,grad(-4,-12,3,-1,pale,'#e69a49','#8d4829'),ink,.73);
    box(-5.8,-10.46,11.6,8.08,.97,soot,ink,.41);
    for(let i=0;i<3;i++){
      const y=-9.93+i*2.51;
      box(-5.19,y,10.38,on?1.37:2.02,.54,
        grad(0,y,0,y+1.8,...(on?['#f1ffdb','#71f2bf','#168a78']:['#b8b9ac','#738284','#4c5467'])),null)
    }
    for(const x of [-6.58,6.58])for(const y of [-10.1,-2.96])rivet(x,y,.39)
  }
  function airJet(t) {
    for(let j=-1;j<=1;j++){
      const a=(t*.87+(j+1)/3)%1;
      c.save();c.globalAlpha*=sin(a*Math.PI);
      local(j*3.4,-10.4-a*2.3,3*sin(t*4+j),j===1?-.85:.85,.52,()=>{
        const trail='M0 0C-2 -2.4 2.2 -3.3 .2 -5.7Q-.82 -6.76 -1.72 -5.48';
        pen(trail,'#31ecba7a',1.66);pen(trail,'#ddffe4',.62)
      });
      c.restore()
    }
  }
  function scrubber(on) {
    slab(-12.5,-4.1,25.8,4.1);
    metal(-8,-13,19.6,9.6);
    const clean=on?'#77f5e7':'#8c99aa',raw=on?'#ffabc7':'#938093';
    // The low bell mouth feeds the lower half of the filter column.
    const duct='M1 -17H6Q9 -17 9 -20V-23';
    pen(duct,ink,5.7);pen(duct,'#397986',4.4);pen(duct,clean,1.8);
    path('M6.6 -21L4.9 -25H13.1L11.4 -21Z',grad(6,-23,12,-23,'#995036',gold,'#97512f'));
    metal(4.3,-25.8,9.4,2.1);oval(9,-25.4,4,.74,clean,ink,.43);
    box(-7.4,-22.4,11.9,18.3,3,grad(0,-21,0,-5,clean,'#286378','#773c65',raw),ink,.85);
    pen('M-5.5 -19V-15 M-5.5 -10V-8','#fff3f5',.57);
    for(const y of [-21.9,-14.8,-6.9])brass(-8.1,y,13.2,2.35);
    box(-7.5,-13.5,12,2.2,.65,soot);
    for(let i=0;i<5;i++)oval(-5.4+2*i,-12.4,.46,.62,clean);
    path('M-4.5 -9.6L-8.1 -9.8L-13.4 -12.3L-13.8 -.8L-8.2 -4L-4.6 -4.1Z',grad(-9,-11,-9,-3,pale,'#d27566','#783b4e'));
    oval(-13.6,-6.6,2.44,5.87,'#c27569',ink,.68);
    oval(-13.7,-6.6,1.51,4.53,raw,ink,.51);
    box(6.3,-11.8,4.1,6.8,1,soot);
    for(let i=0;i<3;i++)box(7,-10.8+1.78*i,2.65,.81,.33,i===2?raw:clean,null)
  }
  function gasgen(on) {
    slab(-14,-4.2,28,4.2);metal(-10.8,-12.6,22,9.7);
    beam('M-7 -20V-22Q-7 -24 3 -24Q8 -24 8 -20V-12',2.56);
    metal(4.4,-21,7.1,7.2);
    for(let i=0;i<4;i++)brass(3.95,-20.8+i*1.82,8,1.31);
    brass(-10.2,-25.8,6.7,3.8);
    box(-13,-23.4,12.4,20.3,4.6,grad(-13,0,0,0,...(on?['#b16423','#ffe269','#ffbc24','#a54924']:['#77563d','#c5a269','#a08352','#633e32'])),ink,.88);
    pen('M-10.8 -17.3V-12.4 M-10.8 -11.1V-9',pale,.57);
    for(const y of [-20.9,-7.5])metal(-13.4,y,13.2,2.35);
    path('M-6.9 -18L-3.7 -18.2L-6 -14.6L-3.2 -14.5L-8.3 -8.2L-7.3 -12.4L-10.1 -12.3Z',on?'#fffea7':'#89705d',ink,.64);
    oval(7,-10.3,7.4,7.4,denim,ink,.84);
    box(2.7,-4.1,8.8,2.8,.78,soot);
    for(let i=0;i<3;i++)box(3.6+i*2.57,-3.53,1.76,1.56,.3,on?'#ffd956':'#565777',null)
  }
  // The collector and radiator both fit a single tile, including in a
  // vertical shaft. The copper jaws and the ribbed sink have distinct profiles.
  function heatpipe(on){
    box(-7,-10.6,14,5.2,1,grad(0,-10.6,0,-5.4,pale,'#bf6746','#793d41'),ink,.8);
    pen('M-6 -8H6',soot,3.36);
    pen('M-6 -8H6',on?'#ff7353':'#a86b58',2.39);
    pen('M-6 -8.38H6',on?'#fff0a5':'#eaa278',.67);
    for(const x of [-5.82,5.82])local(x,-8,90,1,1,()=>brass(-3.7,-1.37,7.4,2.74))
  }
  function collector(on){
    local(0,-8,0,1,1,()=>{
      oval(0,0,6.95,6.95,grad(-4,-6,4,7,'#fff1cd','#a46749','#602d42'),ink,.8);
      oval(0,0,5.58,5.58,soot,ink,.4);
      for(let j=0;j<4;j++)local(0,0,90*j,1,1,()=>{
        path('M-6.65 -3.18L-7.47 -6.11Q-7.4 -7.46 -6 -7.44L-3 -6.6L-3.86 -5.18L-2.34 -3.54L-3.55 -2.34L-5.26 -3.92Z',
          grad(-5,-7,-3,-2,pale,'#d17b40','#844335'),ink,.58);
        rivet(-5.76,-5.7,.79);
        pen('M-1.2 -5.99L0 -4.98L1.2 -5.99',on?gold:'#b48062',.52)
      });
      path('M-4 0L0 -4.6L4 0L0 4.6Z',grad(0,-4,0,4,...(on?['#ffbd55','#ff553c','#af2640']:['#c79274','#955155','#562f49'])),ink,.63);
      wash('M-3.4 0L0 -3.88L.84 -.86L0 3.96Z',on?'#ffb13b':'#bc6950');
      wash('M-2.84 -.4L0 -3.8L-1.4 -.4Z',pale)
    })
  }
  function radiator(on){
    box(-6.7,-12.5,13.4,9.6,1.34,soot,ink,.63);
    for(const y of [-12.88,-4.97])brass(-7.48,y,14.96,2.51);
    const colors=on?['#fff8b4','#ffb146','#f65731','#a43538']:['#ebe2c7','#cc8a66','#94525b','#563348'];
    for(let j=-2;j<=2;j++){
      const x=j*2.8,top=-14+Math.abs(j)*.49;
      box(x-1.2,top,2.4,-top-1.5,1.12,grad(x,top,x,-1,...colors),ink,.5);
      pen('M'+(x-.44)+' -11.4v5.52',on?'#fffac1':'#f4bd8d',.44)
    }
    metal(-7.45,-4.68,14.9,2.06);
    for(const x of [-6.36,6.36])rivet(x,-3.67,.54)
  }
  function heatWave(t){
    glow(0,-9,10.4,'255,108,43',.34+.06*sin(t*4.3));
    for(let j=-1;j<=1;j++){
      const a=(t*.93+(j+1)*.33)%1;
      local(j*3.8,-13-6*a,0,1,1,()=>{
        c.globalAlpha*=sin(a*Math.PI);
        const wisp='M0 0C-2.46 -2.34 2.32 -3.5 0 -6.1';
        pen(wisp,'#f04f36a3',1.67);pen(wisp,'#fff0b2',.64)
      })
    }
  }
  function turbine(on){
    // Capped steam inlet, enamel flywheel housing and brass dynamo.
    metal(-7.65,-3.04,15.3,3.02);
    for(const x of [-6.48,6.48])rivet(x,-1.65,.59);
    const feed='M-4.33 -23.6V-20Q-4.33 -17.7 -.54 -17.7V-13.3';
    pen(feed,ink,4.7);pen(feed,'#4c8e98',3.48);pen(feed,'#a6e4df',1.26);
    brass(-7.41,-24.05,6.21,2.56);
    box(1.31,-21.01,5.36,16.53,2.4,grad(1.3,-16,6.7,-16,pale,'#e49b3d','#773539'),ink,.72);
    for(const y of [-19.88,-17.76,-15.64])metal(.91,y,6.17,1.6);
    oval(-.12,-9.6,7.46,7.46,grad(-5,-16,5,-2,'#f5fddc','#78ccc1','#33829a','#194461'),ink,.79);
    oval(-.12,-9.6,6.17,6.17,soot,ink,.55);
    pen('M-6.55 -11Q-5.75 -14.57 -2.27 -15.89',on?'#eefff0':'#bdd2c6',.58)
  }
  function turbineRotor(t,on){
    local(-.12,-9.6,on?131*t:11,1,1,()=>{
      for(let j=0;j<8;j++)local(0,0,j*45,1,1,()=>{
        path('M-.25 -2.08Q-3.98 -4.53 -.43 -5.69L1.32 -5.5Q-.47 -4.46 .84 -2.1Z',
          on?'#a6fff3':'#87acb5',soot,.31)
      })
    });
    oval(-.12,-9.6,2.53,2.53,on?gold:'#d77f41',ink,.44);
    path('M-.49 -11.72H.99L.03 -9.98H1.47L-.9 -7.42L-.52 -9.11H-1.68Z',on?'#ffffde':pale,ink,.28);
    if(!on)return;
    glow(0,-9.6,8,'121,249,249',.23);
    for(let j=0;j<5;j++){
      const a=(t*1.07+j/5)%1,r=1.3+a*2.58;
      local(-4.29+1.52*sin(5*a+j*4),-24.23-a*8.84,0,r,r,()=>{
        c.globalAlpha*=.53*sin(a*Math.PI);
        oval(0,0,1,.75,'#dcffff')
      })
    }
  }
  function cooler(on){
    const cool=on?'#97f7ff':'#607488';
    // A low enamel compressor with a brass scroll and louvred cold outlet.
    metal(-10.48,-2.63,20.96,2.62);
    box(-10.08,-14.18,20.16,12.57,2.1,grad(0,-14,0,-2,'#f4fff6','#86cfd5','#43728a','#1e435f'),ink,.86);
    pen('M-8.3 -13.15H7.7','#f6ffff',.71);
    box(3.4,-12.34,5.52,9.4,1.1,soot,ink,.56);
    for(let n=0;n<4;n++){
      const y=-11.4+n*1.46;
      pen('M4.44 '+y+'l3.32 -.25',cool,.72)
    }
    box(4.26,-5.37,3.77,1.51,.5,on?'#7fffd8':'#b4744a',null);
    for(const x of [-8.66,8.77])rivet(x,-1.51,.59);
    oval(-3.21,-8.27,6.93,6.93,grad(-9,-13,1,-3,'#fff6b7','#d48136','#754034','#f6b565'),ink,.8);
    oval(-3.21,-8.27,5.62,5.62,on?'#124465':'#2b374a',ink,.57);
    pen('M-9.2 -10.1Q-7.76 -14.6 -2.95 -14.48',pale,.54)
  }
  function chill(t,on){
    local(-3.21,-8.27,on?t*147:14,1,1,()=>{
      for(let j=0;j<5;j++)local(0,0,j*72,1,1,()=>{
        path('M-.74 -.73Q-3.91 -4.11 -.58 -5.03Q.95 -5.4 2.17 -4.17Q.35 -3.28 .75 -.68Z',
          on?grad(0,-5,0,0,'#f4ffff','#61e0fe','#1680bf'):'#7090a5',soot,.33)
      })
    });
    oval(-3.21,-8.27,1.89,1.89,gold,ink,.41);rivet(-3.21,-8.27,.91);
    if(!on)return;
    glow(5.55,-8.82,7.2,'96,241,255',.28);
    for(let j=0;j<6;j++){
      const a=(t*.78+j/6)%1,x=4.4+j%3+4.4*sin(4*a+j*.4),y=-10-15*a;
      const fade=sin(a*Math.PI);
      glow(x,y,2.2+3.7*a,'157,241,255',.54*fade);
      if(j%2===0)star(x,y,1.04*fade,'#ebfffe')
    }
  }
  function bench() {
    for(const x of [-10.46,10.45])beam('M'+x+' -1L'+x*.81+' -11',3.42);
    timber(-10.61,-5.87,21.38,2.52);
    for(const x of [1,10])beam('M'+x+' -21L'+x+' -11',1.38);
    timber(-1,-20,13.53,3.66);
    for(const [x,a] of [[2,9],[6,-12],[10,7]])local(x,-18.6,a,1,1,()=>{
      beam('M0 0V4.94',.86);metal(-1.45,3.52,2.96,2.73);rivet(0,.19,.47)
    });
    timber(-14.59,-12.62,29.24,4.51);
    path('M-13 -12.56L-12.23 -14.13Q-8.68 -16.78 -14.56 -18.08L-15.17 -19.6 -1.65 -20.44Q-2.83 -17.4 -6.18 -16.66L-6.32 -14.9 -4 -12.68Z',
      grad(-10,-20,-10,-12,'#ebe5cb','#74959e','#3d435b','#29334e','#93a6ac'),ink,.69);
    pen('M-14.12 -18.65L-4.15 -19.1M-11.84 -13.68H-6','#ecdcbc',.49);
    local(5,-12.45,-33,1,1,()=>{beam('M0 -1L9 -1',1.21);brass(-1.81,-3.47,3.94,5.17)})
  }
  function turret(on) {
    slab(-12.04,-4.43,24.44,4.52);
    for(const d of [-1,1])beam('M'+(d*8)+' -4.21L'+(-d*5.3)+' -15.76',3.71);
    metal(-9.58,-17.4,19.53,3.38);
    path('M-7.72 -17.2C-9.68 -30.65 5.94 -31.2 7.17 -22.03L6.52 -17.1Z',grad(-5,-27,1,-16,'#dad5b6','#80979b','#394359','#1d2537'),ink,.78);
    brass(-8.01,-19.27,16.22,2.02);
    oval(-2.23,-22.71,3.06,3.09,'#542638',ink,.7);
    oval(-2.23,-22.71,2.23,2.23,on?'#ff5c24':'#797e8a',ink,.48);
    oval(-2.73,-23.4,.99,.74,on?'#ffed90':'#aaa6aa');
    local(4,-22.3,-7,1,1,()=>{
      metal(0,-2.91,9.99,5.71);brass(7.62,-3.64,3.47,7.16);
      oval(10.73,0,1.48,3.52,'#592d31',ink,.48);oval(10.78,0,.79,2.44,soot)
    });
    pen('M-6.03 -24.44Q-3.48 -27.2 -.25 -26.75','#cad6c5',.51)
  }
  function chest() {
    box(-10.45,-9.16,20.61,8.92,1.18,grad(-10,-10,-2,0,'#9a4d2a','#c0682d','#683324'));
    path('M-10.54 -7.28Q-11.78 -13.4 -6.2 -13.48L6.66 -13.48Q11.21 -13.23 10.4 -7.19Z',
      grad(0,-13.44,0,-7.39,'#ffd784','#db833e','#8e3a20'),ink,.74);
    pen('M-10.01 -4.06H9.86M-9.69 -10.26H9.54','#673427',.44);
    for(const x of [-8.33,5.55]){
      brass(x,-13.44,2.69,13.04);rivet(x+1.36,-2,.59);rivet(x+1.36,-11.74,.59)
    }
    pen('M-10.66 -7.22H10.59',ink,1.01);
    brass(-2.94,-9.32,5.88,5.85);
    oval(0,-7.08,.83,.83,ink);pen('M0 -7.11V-5.12',ink,.83)
  }
  function farm(_,stage,crop) {
    // Adjacent beds can grow different crops, so keep the frame inside one tile.
    timber(-7.47,-4.58,14.94,2.84);
    box(-7.3,-4.04,14.6,1.78,.68,'#663328');
    AgroArt.crop(c,crop,stage);
    timber(-7.61,-2.92,15.22,2.78);
    for(const x of [-5.87,5.87]){brass(x-.72,-3.53,1.44,3.38);rivet(x,-1.82)}
  }
  function pollen(crop,t,stage){
    if(stage<.5)return;
    if(crop==='cap')glow(0,-10,8.2,'99,255,226',stage*(.24+.08*sin(t*3)));
    const color=crop==='cap'?'#94ffff':crop==='ember'?'#ffa442':crop==='frost'?'#ffffff':pale;
    for(let i=0;i<3;i++){
      const f=(t*.32+i/3)%1;
      star(6.4*sin(i*2.64+t*.9),-4-stage*(6+6*f),(.15+.41*stage)*sin(f*Math.PI),color)
    }
  }
  function steps(){
    for(const x of [-4.63,4.63])beam('M'+x+' -15.63L'+x+' -.37',1.78);
    for(let j=0;j<4;j++){
      const y=-15+j*4;
      timber(-6.04,y,12.08,1.98)
    }
  }
  function logs(torch) {
    if(torch){
      beam('M.62 -.79L-.4 -13.31',2.17);brass(-1.79,-9.36,3.57,1.42);
      path('M-1.91 -10.75L-3.21 -14.36 2.8 -14.57 1.78 -10.8Z','#556171');
      brass(-3.77,-15.39,7.21,1.44)
    }else{
      for(let i=0;i<5;i++)rock(-9.77+i*4.96,-.38,.32+.064*(i%2));
      for(const angle of [-22,23])local(0,-5.34,angle,1,1,()=>{
        timber(-8.3,-1.38,16.63,3.42);
        oval(angle>0?8:-8,.26,1.04,1.73,'#ffb75c',ink,.51)
      })
    }
  }
  function flame(x,y,t,s){
    local(x,y,0,s,s,()=>{
      const u=1.61*sin(6.41*t),v=.8*sin(12.1*t);
      glow(0,-4.4,12.7,'255,141,28',.42+.11*v);
      path('M-1.18 0Q-5.28 -.72 -4.02 -7.1L-2.42 -5.67Q-3.15 -8.73 '+[u,-13.26+v]+'Q.24 -10.28 2.21 -7.03L3.59 -9.15Q6.18 -1.68 1.06 0Z',
        grad(0,-12,0,0,'#ff3514','#ff6a16','#ffc214'),'#c33015',.43);
      wash('M0 -.2Q-3.87 -.77 -2.2 -4.92L-1 -4.35Q-1.19 -6.73 '+[u*.37,-8.75-v]+'Q5 -2.02 0 -.2Z','#ffec55');
      wash('M0 -.27Q-2.3 -.59 .08 -5.46Q2.78 -.63 0 -.27Z','#fffede');
      for(let i=0;i<4;i++){
        let a=(t*.83+.25*i)%1;
        oval(sin(t*2+i*5)*3.74,-4.76-a*14,.29,.45,gold)
      }
    })
  }
  const staticArt={
    camp,berry,boulder,fern,mushroom,crystal,bench,turret,chest,scrubber,gasgen,cooler,outlet,
    pipe:on=>waterPipe(on),insulatedpipe:on=>waterPipe(on,false),radiantpipe:on=>waterPipe(on,true),
    duct:on=>gasDuct(on),insulatedduct:on=>gasDuct(on,false),radiantduct:on=>gasDuct(on,true),
    gaspump:gasPump,gasfilter:gasFilter,gasout:gasOut,
    collector,radiator,turbine,heatpipe,
    wire:on=>wireSegment(on,false),heavywire:on=>wireSegment(on,true),
    relic:on=>shrine(on,false),beacon:on=>shrine(on,true),
    pump:on=>machine(false,on),vent:on=>machine(true,on),
    fire:()=>logs(false),torch:()=>logs(true),ladder:steps,farm
  };
  function effects(kind,t,on) {
    switch(kind){
      case 'camp':cottageLife(t,on);break;
      case 'cooler':chill(t,on);break;
      case 'turbine':turbineRotor(t,on);break;
      case 'radiator':if(on)heatWave(t);break;
      case 'collector':
        if(on){
          glow(0,-8,7.2,'255,85,20',.41+.1*sin(t*5));
          star(0,-8,.64+.29*sin(t*5))
        }
        break;
      case 'wire':
      case 'heavywire':
        if(on)glow(0,-8,4.2,kind==='wire'?'255,225,67':'255,147,42',.19+.14*sin(t*4.7));
        break;
      case 'gaspump':
        for(let i=0;i<3;i++)local(-1.85,-7.86,i*120+(on?t*169:0),1,1,()=>{
          path('M-.48 .1Q-3.75 -1.91 -1.9 -3.52Q-.83 -4.44 1.47 -3.79Q-.24 -2.1 .6 -.12Z',
            on?grad(-.64,-4,0,0,'#dcffca',gasGlass[0],'#197b75'):'#75858d',soot,.32)
        });
        oval(-1.85,-7.86,1.17,1.17,gold,ink,.42);rivet(-1.85,-7.86,.54);
        break;
      case 'duct':
        if(on){
          const a=(t*1.21)%1;
          oval(-4.3+8.6*a,-8,.68,.64,'#f2ffcf')
        }
        break;
      case 'gasfilter':
        if(on)for(let j=0;j<6;j++){
          const a=(t*.71+j/6)%1;
          oval((j%3-1)*4.72+.52*sin(a*tau),-5.88-6.39*a,.41,.47,'#fffce1')
        }
        break;
      case 'gasout':if(on)airJet(t);break;
      case 'scrubber':
        if(on)for(let i=0;i<5;i++){
          const a=(t*.64+i/5)%1,r=.24+.65*sin(a*Math.PI);
          oval(-22+8.2*a,-5.4-1.5*a+1.55*sin(i*5+t*3),r,r,'#ffafcb','#fff0f1',.19);
          oval(9+1.85*sin(t*2+3*i),-25.9-9.5*a,r*.8,r*.8,'#62f1ee','#c5ffff',.21);
          oval(-3.8+1.2*i,-15.3-4*a,.43,.46,'#adfff5')
        }
        break;
      case 'gasgen':
        wheel(7,-10.3,.99,on?t*95:0);
        if(on){
          glow(-6.3,-13.2,5.4,'255,201,41',.25+.18*sin(t*5.7));
          star(9.7,-23.3,.42+.29*sin(t*7),'#ffffae')
        }
        break;
      case 'crystal':
        star(-1.02,-16.7,.46+.33*sin(4*t));break;
      case 'mushroom':
      case 'vent':
        if(kind==='vent')wheel(7.37,-11,.87,on?t*48:0);
        if(on)for(let i=0;i<4;i++){
          let a=(t*.44+i*.25)%1;
          let x=(kind==='vent'?9.06:3)+2.38*sin(t*2+4*i);
          let y=-(kind==='vent'?25.43:12.5)-11*a;
          oval(x,y,.62*(1-a),.62*(1-a),'#7df9ed','#dcfff2',.23)
        }
        break;
      case 'relic':
      case 'beacon': {
        const big=kind==='beacon';
        gem(0,(big?-12.72:-14.69)+(on?sin(t*2.42)*1.1:0),big?1.24:.8,0,big?2:0);
        if(on){
          for(let i=0;i<6;i++){
            const a=i*tau/6+t*.9;
            star(cos(a)*(big?8.9:5.7),-21.4+sin(a)*11.6,.25+.21*cos(a+t*3),big?'#fff49e':'#c3fff2')
          }
          glow(0,-21.1,8.3,big?'255,221,66':'80,248,244',.35+.09*sin(t*4.4))
        }
        break
      }
      case 'turret':
        wheel(.07,-9.11,.78,on?t*22:0);
        if(on)glow(-2.3,-22.84,4.4,'255,81,24',.46+.17*sin(4*t));
        break;
      case 'outlet':
        if(on)for(const side of [-1,1])local(0,0,0,side,1,()=>{
          const pulse=.25*sin(t*9+side),jet='M12 -6Q14.6 -4.4 15.1 -.92';
          pen(jet,'#146eae',2.66+pulse);pen(jet,'#64ddff',1.9+pulse);
          oval(15.1,-.45,2.66+pulse,.54,'#72e9ffaf');
          for(let i=0;i<3;i++){
            const a=(t*1.7+i/3)%1;
            oval(12+5.2*a-2.1*a*a,-6+3.2*a+1.9*a*a,.34,.62,'#ebffff',null,0,-.44);
            oval(15.2+(i===1?-3:3)*a,-.6-7*a*(1-a),.35,.46,'#99f7ff')
          }
        });
        break;
      case 'pipe':
        if(on){
          const a=(t*1.2)%1;
          oval(-4+7.7*(1-(1-a)**3),-4.6-7.9*a**3,.49,.49,'#efffff')
        }
        break;
      case 'pump': {
        const angle=on?9*sin(t*4):8;
        metal(-10.24,-23-angle*.15,2.58,5+angle*.15);
        local(0,-22.38,angle,1,1,()=>{
          beam('M-10.86 0H10.55',1.81);
          box(6.85,-1.56,6.12,3.2,1.15,grad(0,-1.53,0,1.57,'#ff9654','#d14a2a','#80202c'));
          rivet(-9.06,0,.71);rivet(0,0,1.23)
        });
        wheel(-3.58,-10.47,.89,on?t*75:0);
        if(on)for(let i=0;i<3;i++){
          const a=(t*1.33+i/3)%1;
          oval(11.6+(i-1)*3*(1-a),.1-a*2.7,.42,.66,'#91f3ff','#2988ac',.16);
          oval(4.72+sin(5*a),-4.4-4*a,.4,.41,'#e5ffff')
        }
        break
      }
      case 'fire':
        if(on){
          smoke(0,-13.91,t,.72);flame(-3.01,-4.41,t+.45,.71);
          flame(2.79,-4.04,t+.27,.83);flame(.06,-4.11,t,1.2)
        }
        break;
      case 'torch':if(on)flame(-.24,-14.76,t,.69);break
    }
  }
  function prop(ctx,kind,x,y,t=0,stage=1,active=true,crop='grain') {
    const draw=staticArt[kind];
    if(!draw)return;
    const line=Thermal.lineLayer(kind);
    const networkDevice=line||kind==='wire'||kind==='heavywire'||kind==='pump'||kind==='outlet'||
      kind==='gaspump'||kind==='gasfilter'||kind==='gasout';
    const level=kind==='farm'?Math.round(Math.max(0,Math.min(1,stage))*12):+(stage>0&&(!networkDevice||active));
    const on=level>0,big=kind==='camp';
    // Resolve the lines again at higher zoom, keeping the cache bounded for long games.
    const transform=ctx.getTransform();
    const zoom=Math.hypot(transform.a,transform.b);
    const scale=zoom<=4?5:zoom<=8?8:12;
    const key=kind+':'+level+'/'+scale+(kind==='farm'?':'+crop:'');
    const width=big?62:kind==='farm'?18:36;
    const height=big?61:kind==='farm'?20:kind==='relic'||kind==='beacon'?47:35;
    let sheet=cache.get(key);
    if(!sheet){
      sheet=document.createElement('canvas');sheet.width=width*scale;sheet.height=height*scale;
      c=sheet.getContext('2d');
      c.setTransform(scale,0,0,scale,width*scale/2,(height-3)*scale);
      c.lineJoin=c.lineCap='round';draw(on,level/12,crop);cache.set(key,sheet)
    }
    c=ctx;c.save();c.translate(x,y);c.lineJoin=c.lineCap='round';c.imageSmoothingEnabled=true;
    // Ports may be stacked without clearance, even on a vertical duct run.
    if(kind==='gaspump')c.scale(.75,.75);
    if(kind==='cooler')c.scale(.82,.82);
    if(kind==='gasfilter')c.scale(1,.82);
    if(kind==='fern')c.transform(1,0,sin(t*1.73+x*.04)*.053,1,0,0);
    c.drawImage(sheet,-width/2,3-height,width,height);effects(line||kind,t,on);
    if(kind==='farm')pollen(crop,t,stage);
    c.restore();c=null
  }
  window.InkProps={prop}
})();
