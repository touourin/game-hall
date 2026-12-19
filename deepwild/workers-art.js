// Hand-inked settlers. All outlines are continuous curves in tenths of a world unit.
// Portraits and action poses share the same facial expressions and costume details.
(() => {
  'use strict';
  const {sin,cos,PI}=Math, tau=2*PI, black='#281a25', ink='#362029', butter='#ffedb8';
  const paths=new Map();
  const designs=[
    {light:'#b3df74',main:'#4da364',dark:'#1d5e48',trim:'#ffab34',iris:'#388e72',skin:'#ffce85',shade:'#eb874c'},
    {light:'#89d9ff',main:'#317dc4',dark:'#194772',trim:'#74eff2',iris:'#4f98c1',skin:'#ffc787',shade:'#cf7244'},
    {light:'#fffcd7',main:'#ffdc85',dark:'#b26736',trim:'#ee6536',iris:'#864e25',skin:'#ffe1a2',shade:'#ff9d6e'},
    {light:'#fb9558',main:'#c34127',dark:'#762435',trim:'#ffd45c',iris:'#cf6f25',skin:'#e99756',shade:'#b55134'}
  ];
  // Appearance numbers, unlike frame time or recruitment order, stay stable on both
  // clients. Each set of twenty has a different permutation of the same silhouettes.
  const fabrics=[
    ['#ffa292','#dc3b4d','#882136','#ffda69'],['#71eee4','#17959b','#105564','#ffb636'],
    ['#f4d8ff','#9357bb','#533776','#fbe487'],['#d3ee7d','#69a43e','#265539','#ffe081'],
    ['#ffd9e6','#ed7095','#ac3255','#fff7b7'],['#ffb354','#dd6529','#842722','#adead3'],
    ['#bdd9ff','#4a80ca','#233e77','#f8ac4d'],['#fffbe8','#ebddbd','#8c6558','#fd6143'],
    ['#fff493','#eca32f','#924b22','#a6f3ed'],['#a6ebff','#5795ac','#284767','#ff8f46'],
    ['#ddbda5','#ab6644','#622d30','#a2e877'],['#cfbdff','#6256aa','#312f6e','#fcbe48']
  ];
  const hairColours=[
    ['#677597','#2b3757','#1e1d30'],['#ffe499','#ffc852','#a6582c'],['#d294e9','#864ca0','#462454'],
    ['#bb7540','#7a4125','#461f23'],['#fffef3','#c3dae7','#73819a'],['#fea654','#c74325','#721e28'],
    ['#81c9c8','#217881','#193548'],['#fff8be','#ffe69e','#bd7545'],['#f9a2af','#dd6177','#7d304d'],
    ['#c3ab9f','#726067','#43333b'],['#bd9576','#583928','#2e1c23'],['#aab9ff','#6557a4','#36296b']
  ];
  const complexions=[
    ['#ffdea4','#fb9461','#ffedc3'],['#e89458','#ab5034','#f4ae6e'],['#a55940','#6e312d','#ca7754'],
    ['#fcc881','#dd7c49','#ffe1a1'],['#c07445','#893736','#e49353'],['#ffc8a1','#e28563','#ffe5c1']
  ];
  // Fringe, hair colour, coat/hat colour, complexion and accessory.
  const cuts=[
    [0,6,0,0,1],[1,1,1,1,2],[2,2,2,2,3],[3,3,3,3,0],[4,4,4,5,1],
    [0,5,10,1,4],[1,0,4,0,3],[2,10,7,4,0],[3,8,8,3,2],[4,7,6,2,1],
    [1,4,5,4,0],[3,11,11,0,2],[4,0,1,1,1],[2,5,5,5,2],[0,9,9,3,4],
    [3,7,2,2,0],[4,6,7,0,2],[2,3,0,3,4],[1,8,11,5,1],[0,10,8,1,3]
  ];
  const appearanceCache=new Map();
  function uniform(id) {
    if(id<4)return designs[id];
    let d=appearanceCache.get(id);
    if(d)return d;
    const slot=(id-4)%20,wave=Math.floor((id-4)/20);
    const [fringe,hair,coat,skin,extra]=cuts[slot];
    const [light,main,dark,trim]=fabrics[(coat+wave*5+Math.floor(wave/12))%fabrics.length];
    const [gloss,lock,root]=hairColours[(hair+wave*7+Math.floor(wave/9))%hairColours.length];
    const [cheek,shadow,chin]=complexions[(skin+wave+Math.floor(wave/6))%complexions.length];
    d={light,main,dark,trim,gloss,lock,root,skin:cheek,shade:shadow,chin,
       hat:(slot+(wave%20)*7)%20,cut:(fringe+wave*3+Math.floor(wave/5))%5,
       extra:(extra+wave*2+Math.floor(wave/7))%5,iris:['#356969','#317e9e','#9c5023','#623d8a','#7a482a'][id%5]};
    if(appearanceCache.size>=128)appearanceCache.delete(appearanceCache.keys().next().value);
    appearanceCache.set(id,d);return d
  }
  function sideLocks(d){
    const {cut,gloss,root,lock}=d;
    const dye=wash(-66,-35,-51,60,gloss,lock,root);
    if(cut===0){
      stroke('M-58 -43 C-92 -39 -67 19 -88 41 Q-73 45 -66 40 Q-63 55 -49 58 L-50 48 Q-7 72 64 46 L64 35 L81 40 Q68 17 68 -24Z',dye,black,6);
      line('M-69 18 Q-69 31 -74 33 M-62 24 L-61 34',3,gloss)
    }else if(cut===1){
      stroke('M-57 -53 C-100 -68 -101 -27 -89 -11 Q-79 6 -95 31 L-83 27 L-89 52 Q-68 51 -64 25 Q-60 36 -61 48 Q-38 23 -53 -29Z',dye,black,6);
      stroke('M-75 -29 L-61 -41 L-52 -29 L-65 -17Z',d.trim,ink,3.4);
      line('M-90 -32 Q-88 -50 -75 -46 M-78 -14 Q-68 5 -75 18',3,gloss)
    }else if(cut===2){
      stroke('M-59 -43 C-82 -49 -96 -20 -84 -8 C-105 14 -80 39 -67 34 Q-58 58 -34 51 Q-18 68 12 56 Q61 68 71 44 Q93 39 75 12 L65 -33Z',dye,black,5.6);
      line('M-78 5 Q-86 14 -78 20 M-67 29 L-64 34',3,gloss)
    }else if(cut===3){
      stroke('M-59 -37 Q-75 -31 -86 5 L-72 0 Q-84 23 -66 39 L-77 48 L-47 45 L-56 53 Q-20 64 41 47 L68 -11 L67 -48Z',dye,black,5)
    }else{
      stroke('M-73 -34 Q-78 29 -63 38 Q23 81 72 36 L70 -30Z',dye,black,6);
      for(const side of [1,-1]){
        layer(side*66,16,-side*.18,()=>{
          stroke('M-12 26 Q-24 46 -12 62 L-8 53 L4 63 Q13 50 10 30Z',lock,ink,4);
          dot(0,15,15,23,dye,ink,4);line('M-9 -1 L-3 7 M7 9 L0 15 M-7 15 L1 22',3,gloss);
          stroke('M-14 27 L13 26 L11 37 L-10 38Z',d.trim,ink,3.2)
        })
      }
    }
  }
  const fringes=[
    'M-72 12 Q-83 -26 -55 -53 Q-2 -89 51 -60 Q81 -46 70 -3 L56 -4 L52 -16 L46 -5 L20 -5 L16 -16 L12 -4 L-21 0 L-26 34 Q-48 32 -46 6 L-54 -2Z',
    'M-68 15 Q-89 -26 -51 -61 Q12 -86 56 -56 Q75 -42 71 -9 Q51 -13 52 -28 Q40 -5 16 -4 L23 -17 Q4 2 -18 6 L-11 -6 Q-28 3 -32 24 Q-45 16 -43 1 L-59 7Z',
    'M-69 20 C-95 -1 -85 -29 -74 -34 Q-72 -60 -52 -59 C-38 -80 -20 -70 -11 -75 C13 -91 26 -61 42 -66 Q66 -69 71 -40 Q85 -13 66 -9 Q52 0 42 -14 Q23 2 14 -14 Q-2 8 -19 -4 Q-20 12 -37 8 Q-49 -4 -55 9Z',
    'M-62 19 L-77 -1 L-82 -32 Q-70 -55 -41 -58 L-50 -73 Q-15 -61 4 -76 Q32 -84 44 -61 Q74 -61 72 -12 L58 -20 L65 -6 L36 -11 L35 -20 L5 -7 L14 -18 L-18 4 L-23 -9 L-33 21 L-45 -1 L-55 7Z',
    'M-65 13 Q-86 -31 -58 -49 Q5 -86 58 -49 Q75 -43 72 -5 Q56 -1 35 -26 Q12 -1 -12 -1 L-1 -12 Q-34 -4 -30 18 Q-45 17 -43 3 L-53 0Z'
  ];
  function fringe(d){
    stroke(fringes[d.cut],wash(-15,-69,-7,20,d.gloss,d.lock,d.root),black,5.6);
    line('M-60 -14 L-55 -23 M-51 -17 L-46 -24 M-42 -21 L-37 -26',3.1,d.gloss);
    line('M-25 -47 Q-12 -61 17 -60 M25 -58 L35 -56',4,d.gloss)
  }
  function accessory(d){
    if(d.extra===1){
      line('M-41 2 L-11 13 M24 14 Q32 9 40 12',4.4,ink);
      for(const [x,y,r] of [[7,16,18.5],[55,12,16.8]]){
        dot(x,y,r,r,'#73e6f51f',black,4.1);
        layer(x,y,0,()=>line('M-12 -6 L-8 -11 M-8 -6 L-4 -11',2.2,'#fffde5'))
      }
    }else if(d.extra===2){
      stroke('M-50 27 L-41 28 L-39 39 L-47 46 L-54 38Z',d.trim,black,3);
      dot(-48,33,2,3,butter)
    }else if(d.extra===3){
      line('M-60 0 L-46 -11 M-53 2 L-39 -10',5.6,'#ffe173');
      dot(-47,30,5.2,6.3,d.trim,ink,2.7)
    }else if(d.extra===4){
      stroke('M33 26 Q20 20 9 30 Q-1 40 -12 34 Q-7 54 12 46 Q24 42 33 36 C46 50 69 45 75 30 Q66 35 56 27 Q43 21 33 26Z',
        d.lock,ink,4);
      line('M1 41 L11 36 M48 30 L56 35',2,d.gloss)
    }
  }
  function headwear(d){
    const {hat,light,main,dark,trim,gloss,lock,root}=d;
    const cloth=wash(-33,-105,-10,-22,light,main,dark);
    const band=wash(-44,-45,-37,-11,light,main,dark);
    const ribbon=()=>stroke('M-76 -41 Q-14 -60 74 -47 L74 -27 Q-5 -40 -75 -17Z',band,black,4.4);
    const bow=()=>layer(-48,-47,-.27,()=>{
      stroke('M-3 -5 Q-20 -25 -35 -18 Q-44 -6 -32 17 Q-19 22 -4 9 L6 10 Q23 24 36 15 Q42 -12 33 -20 Q14 -20 7 -5Z',cloth,ink,4.6);
      line('M-24 -8 L-9 -1 M12 4 L22 7',3.4,light);
      dot(0,0,9,10,trim,ink,3)
    });
    const feather=(x,y,a)=>layer(x,y,a,()=>{
      stroke('M0 0 Q-20 -29 -3 -68 Q22 -55 17 -26 L8 -22 L15 -18Z',trim,ink,4.1);
      line('M0 3 L0 -42',2.5,ink)
    });
    const star=(x,y)=>layer(x,y,-.12,()=>{
      stroke('M0 -16 L5 -6 L17 -5 L8 4 L10 15 L0 9 L-11 15 L-8 3 L-16 -5 L-5 -6Z',trim,black,3.4);
      dot(-2,-2,3.2,3.2,butter)
    });
    switch(hat){
      case 0: // pom-pom
        stroke('M-77 -36 Q-65 -95 -18 -97 Q64 -106 74 -39Z',cloth,black,6);
        line('M-44 -49 Q-38 -78 -27 -82 M0 -51 Q-1 -76 -10 -81 M34 -53 L20 -77',3,dark);
        dot(-22,-96,18,17,trim,ink,4.3);dot(-28,-103,6,4,butter);
        ribbon();
        line('M-61 -31 L-48 -38 L-35 -32 L-22 -41 L-11 -35 L1 -43 L14 -35 L26 -42 L39 -36 L49 -42 L62 -37',3.4,butter);
        break;
      case 1: // sports headband
        stroke('M-64 -57 C-99 -68 -73 -118 -32 -100 Q-19 -90 4 -98 Q19 -73 -38 -61Z',wash(-35,-108,-40,-61,gloss,lock,root),black,5.6);
        line('M-65 -78 Q-64 -99 -35 -91',4,gloss);
        stroke('M-70 -54 L-62 -72 L-34 -80 L-28 -66Z',trim,ink,4);
        ribbon();line('M-71 -33 Q-11 -54 70 -40',4.2,butter);star(37,-39);break;
      case 2: // fluted crown of curls
        for(const x of [-53,44]) {
          dot(x,-68,36,35,wash(x,-105,x,-39,gloss,lock,root),black,5.3);
          layer(x,-69,0,()=>line('M-23 -6 Q-15 -28 10 -22 M14 -14 L20 -7',3.6,gloss))
        }
        ribbon();star(-42,-37);star(39,-40);break;
      case 3: // forest ranger
        stroke('M-69 -32 Q-52 -100 0 -100 Q48 -97 63 -48Z',cloth,ink,5.7);
        stroke('M-57 -66 Q5 -84 59 -60 L64 -46 Q5 -66 -65 -44Z','#7c4127',ink,3.4);
        stroke('M-99 -56 Q-57 -34 22 -56 Q60 -67 96 -64 Q74 -33 -2 -29 L-82 -13Z',band,ink,5.2);
        line('M-81 -44 Q-44 -29 -12 -41 M41 -52 L78 -57',3.5,light);
        feather(-48,-42,-.62);rivet(-48,-40,6);break;
      case 4: // winged bow
        stroke('M-73 -18 Q-60 -77 -6 -77 Q43 -77 62 -46 Q13 -80 -20 -53 Q-58 -32 -66 -12Z',main,ink,3.6);
        layer(13,-12,.18,bow,1.36);break;
      case 5: // pilot's hood and ear pads
        stroke('M-78 -6 Q-99 -81 -34 -89 Q58 -106 77 -37 L36 -38 Q0 -48 -42 -34 L-55 -5Z',cloth,ink,5);
        line('M-40 -47 Q-43 -64 -28 -83 M-36 -43 Q-39 -66 -23 -83',2.4,'#ffdf8b');
        dot(-65,0,25,29,'#ffb760',black,5);dot(-65,1,17,19,dark,ink,3);rivet(-65,1,7);
        lens(48,-47,-.05,.95);lens(-5,-48,-.05,1.02);break;
      case 6: // pointed hood
        stroke('M-79 -19 L-82 -104 Q-54 -102 -27 -75 Q6 -82 32 -76 L67 -107 Q84 -72 75 -31 Q26 -62 -42 -32Z',cloth,ink,5.6);
        fill('M-70 -88 L-48 -71 L-65 -56Z M64 -91 L65 -62 L45 -71Z',trim);
        line('M-9 -56 L-2 -52 L5 -58 M-30 -59 L-29 -55 M24 -64 L23 -60',4,black);break;
      case 7: // baker
        stroke('M-71 -40 C-102 -54 -91 -102 -46 -92 C-25 -125 24 -115 43 -94 C77 -105 100 -63 68 -40Z',cloth,ink,5.4);
        line('M-51 -75 Q-49 -60 -40 -53 M40 -78 Q42 -62 29 -51',3.6,dark);
        ribbon();line('M-62 -33 Q-19 -44 36 -40',3.3,trim);break;
      case 8: // riveted hard hat
        stroke('M-79 -29 Q-69 -91 -6 -96 Q68 -100 72 -44Z',cloth,black,5.3);
        stroke('M-31 -42 Q-32 -78 -18 -98 L2 -101 Q-13 -73 -8 -46Z',light,ink,3.8);
        stroke('M-89 -32 Q-38 -54 72 -54 L92 -48 Q66 -31 -83 -16Z',band,ink,5);rivet(-67,-29,4);
        stroke('M3 -78 L33 -77 L29 -51 L17 -46 L6 -53Z',dark,ink,3);line('M11 -66 L26 -66 M18 -73 L18 -58',5,trim);break;
      case 9: // fisher
        stroke('M-68 -46 Q-65 -87 -54 -89 Q15 -97 55 -83 L76 -39Z',cloth,black,5.4);
        ribbon();
        stroke('M-75 -46 Q0 -57 72 -43 L94 -20 Q37 -36 -93 -8Z',band,black,4.8);
        line('M-81 -19 Q-48 -37 54 -31',3.4,light);rivet(-46,-66,5);rivet(-24,-67,5);break;
      case 10: // swept crest
        stroke('M-60 -62 Q-84 -76 -80 -96 L-46 -83 Q-33 -108 6 -108 L-7 -90 Q25 -99 51 -87 L37 -72 L66 -57 Q45 -37 3 -44 Q-39 -24 -60 -62Z',
          wash(-6,-104,0,-40,gloss,lock,root),ink,5.2);
        line('M-51 -65 Q-37 -59 -17 -70 M-6 -61 L15 -71',3.4,gloss);
        line('M-71 -23 L-55 -38 M-61 -20 L-45 -35',5.4,main);break;
      case 11: // moonlight hat
        stroke('M-62 -42 Q-42 -81 -71 -108 Q-17 -114 2 -89 Q53 -88 67 -50Z',cloth,black,5.2);
        stroke('M-90 -55 Q-57 -33 7 -43 Q62 -56 89 -40 Q44 -26 -78 -17Z',band,black,5.3);
        star(-43,-46);fill('M-4 -83 Q-27 -47 17 -63 C3 -43 -34 -67 -4 -83Z',trim);break;
      case 12: // broad beret
        stroke('M-21 -82 L-30 -103 L-19 -108 L-11 -90Z',dark,ink,3.3);
        stroke('M-70 -24 Q-113 -65 -57 -86 Q8 -106 67 -76 Q86 -64 67 -45 Q-12 -55 -70 -24Z',cloth,black,5.5);
        stroke('M-73 -43 Q4 -66 70 -49 L67 -37 Q5 -45 -66 -22Z',dark,ink,3.6);
        line('M-65 -66 Q-45 -85 -18 -84',4,light);star(-57,-56);break;
      case 13: // sunburst comb
        for(let i=-2;i<3;i++)feather(-49+i*6,-39,i*.36-.13);
        ribbon();dot(-46,-41,17,16,trim,ink,4);dot(-46,-41,10,9,light,ink,3);break;
      case 14: // captain
        stroke('M-74 -50 Q-98 -74 -38 -84 Q18 -117 76 -84 L69 -44Z',cloth,black,5.8);
        ribbon();stroke('M-41 -33 Q8 -58 89 -40 Q54 -24 -30 -22Z',dark,black,4);
        line('M-32 -29 Q6 -47 67 -40',3,trim);star(12,-62);break;
      case 15: // bunny tie
        stroke('M-32 -61 Q-80 -59 -71 -104 Q-37 -111 -32 -61 Q-20 -110 6 -107 Q24 -80 -32 -61Z',cloth,black,5.1);
        line('M-58 -95 L-42 -73 M-21 -73 L-6 -91',4.5,trim);
        stroke('M-76 -36 Q-38 -82 18 -70 Q-34 -62 -68 -19Z',main,black,3.5);
        dot(-34,-63,10,10,trim,ink,3);break;
      case 16: // first aid
        stroke('M-53 -42 L-68 -87 Q-4 -116 59 -89 L54 -46 Q-7 -60 -53 -42Z',cloth,black,5.5);
        line('M-50 -53 Q-21 -67 40 -60',3.2,dark);
        fill('M-4 -66 C-39 -83 -16 -101 -4 -86 C8 -101 31 -83 -4 -66Z',trim);break;
      case 17: // travelling mask pushed up
        stroke('M-81 -29 Q-21 -88 73 -50 L71 -33 Q-10 -41 -79 -14Z',band,ink,4.3);
        layer(-32,-58,-.31,()=>{
          stroke('M-28 11 L-35 -35 L-12 -23 L10 -24 L33 -40 L32 5 Q22 30 1 32Z',butter,ink,5);
          fill('M-27 -24 L-16 -12 L-25 -9Z M16 -13 L25 -28 L26 -9Z',main);
          line('M-21 1 L-10 8 M19 1 L8 9 M-4 17 L4 17',4.8,dark)
        });break;
      case 18: // leaf garland
        for(let i=0;i<7;i++){
          layer(-64+20*i,-41-13*sin(i*.5),i*.26-.71,()=>{
            stroke('M0 5 Q-22 -13 0 -36 Q21 -14 0 5Z',i%2?trim:light,ink,3.8);
            line('M0 1 L0 -21',2.4,dark)
          })
        }
        ribbon();bow();break;
      case 19: // forge bonnet
        stroke('M-75 -34 Q-79 -93 -9 -94 Q61 -87 74 -49 L61 -34Z',cloth,black,5.6);
        stroke('M-32 -51 L-72 -98 Q-82 -56 -52 -33Z M23 -53 L64 -91 Q69 -60 54 -45Z',trim,black,4.4);
        ribbon();dot(-6,-50,16,21,trim,ink,4);dot(-6,-50,9,13,dark,ink,3);
        break
    }
  }
  let g;
  function stroke(path,fill,border=ink,w=5) {
    let p=paths.get(path);
    if(!p){p=new Path2D(path);paths.set(path,p)}
    if(fill){g.fillStyle=fill;g.fill(p)}
    if(border){g.strokeStyle=border;g.lineWidth=w;g.stroke(p)}
  }
  const fill=(path,col)=>stroke(path,col,null);
  const line=(path,w=3,col=ink)=>stroke(path,null,col,w);
  function dot(x,y,a,b,col,border=null,w=3,rot=0) {
    g.beginPath();g.ellipse(x,y,a,b,rot,0,tau);
    if(col){g.fillStyle=col;g.fill()}
    if(border){g.strokeStyle=border;g.lineWidth=w;g.stroke()}
  }
  function layer(x,y,angle,fn,sx=1,sy=sx) {
    g.save();g.translate(x,y);if(angle)g.rotate(angle);if(sx!==1||sy!==1)g.scale(sx,sy);
    fn();g.restore()
  }
  function wash(x,y,u,v,...cols) {
    const gr=g.createLinearGradient(x,y,u,v);
    for(let i=0;i<cols.length;i++)gr.addColorStop(i/(cols.length-1),cols[i]);
    return gr;
  }
  function rivet(x,y,r=3) {
    dot(x,y,r,r,'#d5822e',ink,2);
    dot(x-r*.26,y-r*.32,r*.54,r*.44,'#fffcaf')
  }
  const skin=(id,d)=>wash(10,-16,20,56,d.shade,d.skin,d.chin||(id===3?'#fabe77':'#ffe7b5'));

  // 阿榛. Loose locks, bright ochre twin buns and a brass miner's lamp.
  function bun(x,y,side,t) {
    layer(x,y,.05*sin(t*4+side),()=>{
      stroke('M-23 -12 C-34 -16 -35 -28 -32 -34 Q-25 -28 -17 -30 C-6 -44 27 -36 28 -18 C43 -8 33 22 23 25 Q-2 43 -24 20 Q-31 19 -36 8 L-29 8 Q-37 -6 -23 -12Z',
        wash(5,-32,0,30,'#ffbf44','#fb6627','#952631'),ink,6);
      fill('M-22 -19 Q0 -39 17 -21 Q-3 -29 -21 -12Z','#ffe786');
      line('M11 -16 Q25 -13 23 5 M-18 16 Q-5 25 10 12 M-10 7 Q1 13 11 4',3,'#9d3020');
      line('M-23 4 Q-15 -6 -8 -5 M-11 -9 Q-4 -15 2 -14',2.8,'#ffc253');
      stroke('M-18 17 Q-1 26 13 25 L11 36 Q-11 37 -24 26Z','#7dc87a',ink,3.8)
    },side*.94,.94)
  }
  function redhead(t,behind) {
    if(behind){
      bun(51,-54,1,t);bun(-58,-50,-1,t);
      stroke('M-72 -13 C-92 -2 -71 34 -87 38 L-74 40 Q-73 52 -62 61 L-59 49 Q-40 74 -3 51 L44 39 Q73 14 70 -14 Q36 -98 -72 -13Z',
        '#b83423',black,6);return
    }
    stroke('M-64 29 Q-71 24 -72 8 Q-89 16 -93 5 C-73 3 -89 -19 -73 -33 C-62 -65 -20 -82 14 -76 Q58 -74 69 -42 Q84 -28 72 -11 Q50 -7 44 -33 Q40 -12 14 -7 L19 -19 Q5 -1 -19 3 L-13 -8 L-30 1 Q-32 26 -20 37 Q-40 36 -45 5 L-54 8Z',
      wash(-34,-68,-12,31,'#ffb235','#fc6b25','#c73422'),black,5.5);
    fill('M-69 -8 Q-60 -23 -42 -25 L-57 -12 L-40 -18 Q-49 -12 -58 -10Z M-18 -45 Q-4 -58 17 -46 L9 -41Z','#ffbe57');
    line('M-55 -3 L-48 -7 M-40 7 Q-39 20 -34 23 M-6 -15 Q11 -26 12 -33 M-1 -11 L4 -15',2.8,'#b52d1a');
    line('M-36 -16 L-29 -23 M-29 -16 L-23 -22 M26 -18 L32 -26',3.6,'#ffcf67');
    stroke('M-76 -36 Q-18 -73 65 -55 L71 -42 Q-2 -58 -72 -23Z','#73462b',ink,4);
    line('M-67 -34 Q-27 -55 9 -55',3,'#ed9946');
    dot(28,-52,23,23,'#f59b27',black,5.4);dot(28,-52,16,16,'#663521',ink,2);
    dot(30,-53,13,13,wash(26,-65,34,-41,'#fffedd','#fff6a0','#ffc335'));
    dot(26,-57,5,4,'#ffffff');
    rivet(-46,-46,3.6);
    stroke('M-78 -27 L-63 -40 L-60 -34 L-76 -20Z','#96e09f',ink,2.7)
  }

  // 朔风. Blue-sheened hair, double brass hinges and turquoise glass.
  function lens(x,y,a,k) {
    layer(x,y,a,()=>{
      dot(0,1,24,23,'#ad5e28',black,5.4);
      dot(2,-1,22,21,wash(4,-24,-5,19,'#ffef91','#f5a039','#a24d22'),ink,2.8);
      dot(3,-1,15.6,15.8,wash(-7,-17,10,13,'#0a2343','#0588ab','#63fbf1'),black,4);
      fill('M-11 2 Q-10 -17 10 -14 L3 -10 L-6 1Z','#93f6ff');
      line('M-5 10 L11 -10 M5 10 L16 -3',2.7,'#b3feff');
      dot(-2,-9,4.2,2.5,'#fffed2',null,0,-.5);
      rivet(-19,0)
    },k)
  }
  function blackhair(behind) {
    if(behind){
      stroke('M-55 -47 Q-82 -41 -78 -15 L-93 -5 L-78 -4 Q-89 10 -72 38 L-83 42 Q-61 52 -56 45 L-57 58 Q-15 74 38 43 L51 23 L70 24 L73 -24Z',
        '#23334d',black,5.4);return
    }
    stroke('M-63 25 L-73 2 L-88 6 Q-79 -3 -85 -24 C-85 -53 -59 -60 -44 -62 Q-69 -65 -77 -82 Q-41 -72 -14 -86 Q17 -95 36 -73 Q61 -79 75 -51 Q86 -33 69 -16 L52 -24 L62 -9 Q38 -9 25 -27 Q18 -10 0 -6 L6 -18 Q-5 1 -23 0 L-26 31 Q-40 25 -45 6 L-56 13Z',
      wash(-37,-89,-13,21,'#547493','#243956','#182339','#192136'),black,6);
    fill('M-58 -49 Q-27 -62 -4 -70 Q-21 -56 -45 -54 L-32 -53 L-63 -42Z M-17 -80 Q10 -88 27 -72 Q3 -80 -18 -72Z','#689dc3');
    line('M-80 -18 L-67 -22 M-34 -3 L-31 12 M-15 -7 L-9 -16 M24 -20 L34 -13',2.7,'#577ba1');
    stroke('M-78 -33 L-19 -49 L49 -66 L69 -57 L-14 -32 L-74 -18Z','#774632',black,4.2);
    stroke('M-58 -39 L-44 -41 L-40 -23 L-54 -20Z','#e4a240',black,3.9);
    line('M-52 -34 L-50 -27',3);rivet(-67,-27);
    stroke('M17 -55 L47 -63 L48 -49 L16 -42Z','#da8d29',ink,3);
    lens(55,-52,-.2,.87);lens(1,-44,-.3,1.15)
  }

  // 芽芽. Wide straw brim, plaits, daisy and a sprig of growing wheat.
  function braid(x,y,a) {
    layer(x,y,a,()=>{
      stroke('M-6 39 Q-19 53 -15 67 Q-5 65 2 60 L8 64 L11 55 Q15 47 4 39Z','#f1ba54',ink,4);
      for(let i=0;i<3;i++){
        const k=i%2?1:-1;dot(k*3,i*13,14-i,16-i,'#ffd982',ink,4,.65*k)
      }
      line('M-4 -4 L5 5 M5 10 L-5 18 M-5 23 L4 32',2.3,'#c67b36');
      stroke('M-11 34 L9 32 L12 42 L-9 46Z','#ea5335',ink,3.6)
    })
  }
  function straw(t,behind){
    if(behind){
      dot(-5,-6,81,64,'#e7a148',black,6);
      braid(59,21,-.12+.1*sin(t*3.8));braid(-59,15,.14+.12*sin(t*4));return
    }
    stroke('M-70 21 Q-81 7 -70 -21 Q-24 -67 61 -39 Q73 -15 72 -4 Q53 -1 39 -18 Q40 -5 28 -3 L26 -16 Q20 1 -13 1 L-1 -11 Q-24 7 -36 4 L-37 23 Q-52 19 -53 1Z',
      wash(-3,-40,-3,22,'#c27a32','#ffda70','#fff9bc'),ink,5);
    line('M-54 -5 Q-49 -16 -33 -19 M-25 -3 Q-10 -10 -6 -15 M9 -11 L14 -17',3.3,'#fffcc3');
    layer(-3,-39,-.088,()=>{
      stroke('M-68 -5 Q-58 -53 -43 -61 Q-2 -76 39 -58 Q62 -43 68 -6Z',
        wash(-55,-37,60,-36,'#c27e35','#ffe188','#ffce5b'),ink,5.7);
      fill('M-32 -56 Q2 -66 23 -52 L-14 -52 L-8 -46 L-39 -46Z','#fff8ba');
      line('M-51 -30 Q-31 -39 24 -37 M34 -36 L47 -31 M-43 -43 L-33 -45 M23 -48 L36 -44',2.6,'#ac672c');
      stroke('M-64 -24 Q-7 -36 63 -22 L68 -6 L-66 -6Z','#639e4c',ink,3.5);
      stroke('M-99 3 Q-68 -16 -22 -17 Q55 -19 100 0 Q109 14 73 11 Q26 1 -38 11 C-100 21 -118 12 -99 3Z',
        wash(-5,-14,0,14,'#fff6ab','#ffc844','#b96b30'),ink,5.8);
      line('M-93 4 L-69 -2 M-49 2 Q-21 -7 48 -3 M53 -5 L81 2',2.7,'#fff9bd');
      line('M-81 6 L-78 9 M-73 6 L-70 8 M65 1 L70 7 M76 3 L80 7',2.1,'#a66928');
      stroke('M-53 -8 Q-91 -16 -86 -39 Q-61 -40 -53 -8Z','#93ca52',ink,3.4);
      stroke('M-46 -18 Q-58 -42 -37 -55 Q-24 -29 -46 -18Z','#add759',ink,3.4);
      line('M-77 -32 L-61 -21 M-42 -42 L-44 -32',2.4,'#4b7434');
      layer(-56,-22,t*.09,()=>{
        for(let i=0;i<6;i++)dot(sin(i*PI/3)*13,cos(i*PI/3)*13,7.7,11,'#fffced',ink,2.8,-i*PI/3);
        dot(0,0,9,9,'#ffad28',ink,2.7);dot(-2,-3,4,3,'#fff398')
      })
    })
  }

  // 铁杉. Knotted bandana and a flared beard.
  function beard(t,behind,open) {
    if(behind){
      stroke('M-47 -70 Q-91 -47 -74 -14 L-85 13 L-71 12 L-61 33 L-75 46 L-12 46 L53 35 L77 -13 Q77 -75 14 -77Z',
        '#632f25',black,5.7);
      layer(-72,-24,sin(t*4.6)*.09,()=>{
        stroke('M7 10 Q-14 32 -35 27 L-24 20 L-35 13 L-6 -4 Q-21 -4 -26 -18 L-27 -32 Q3 -26 7 10Z','#cc372c',black,5);
        line('M-19 17 L-9 13 M-17 -22 L-6 -11',3,'#ff8940')
      });
      return
    }
    stroke('M-66 -27 Q-55 -66 -37 -63 Q-63 -83 -12 -77 Q14 -92 46 -66 Q78 -60 74 -20 L58 -15 L-31 -4 L-35 22 L-50 30 L-54 -16Z',
      wash(-36,-70,-24,-8,'#a3542f','#733320','#532424'),ink,4.7);
    line('M-33 -70 Q-15 -65 2 -67 L16 -70 M29 -68 L40 -60',3.7,'#cd6e36');
    stroke('M-78 -46 Q-11 -77 72 -45 L78 -19 Q27 -33 -72 -7 Q-81 -15 -78 -46Z',
      wash(-9,-55,-2,-11,'#ff7135','#ed3b22','#981628'),ink,5.8);
    fill('M-72 -40 Q-13 -63 37 -47 Q-38 -49 -70 -28Z','#ff9944');
    line('M-61 -23 Q-32 -35 1 -33 M-70 -18 L-48 -29 M31 -34 L67 -29',3,'#962327');
    fill('M17 -48 L23 -42 L18 -36 L12 -42Z M33 -44 L39 -39 L34 -34 L28 -39Z M1 -48 L6 -43 L1 -37 L-4 -42Z','#fff2a5');
    stroke('M-50 0 L-25 2 Q-21 26 -4 29 L10 24 L51 24 Q61 34 72 16 L71 38 L79 47 L67 50 L66 68 L52 66 L32 83 L24 76 L9 86 L-1 74 L-16 76 L-24 63 L-42 64 L-40 51 L-57 48 L-50 35 Q-57 15 -50 0Z',
      wash(-22,13,0,83,'#853e23','#62301f','#3f2223'),ink,5.3);
    line('M-38 22 Q-35 38 -20 49 M-30 49 L-22 55 M-13 58 L-5 63 M10 62 L16 71 M51 56 L44 64',
      3.5,'#aa5530');
    stroke('M9 42 Q31 48 49 39 Q42 61 27 60 Q14 60 9 42Z',open?'#9b3833':'#fff5c2',black,3.9);
    stroke('M30 22 Q15 16 3 27 Q-6 39 -17 34 Q-14 51 2 49 Q15 49 31 35 Q52 53 66 38 L73 29 Q62 31 55 26 Q42 16 30 22Z',
      '#78361f',black,4.2);
    dot(31,23,14,9,'#f39a5c',ink,3.6);dot(28,20,6,3,'#ffce8e')
  }
  function head(id,t,expression,phase){
    const d=uniform(id),sleep=expression==='sleep',chomp=expression==='eat'&&phase>.5,focused=expression==='dig'||expression==='build';
    function coiffure(back){
      if(id>=4){
        if(back)sideLocks(d);
        else {fringe(d);headwear(d);accessory(d)}
      }
      else if(id===0)redhead(t,back);
      else if(id===1)blackhair(back);
      else if(id===2)straw(t,back);
      else beard(t,back,chomp)
    }
    coiffure(true);
    stroke('M-54 -32 Q-17 -66 58 -39 Q70 -28 69 -2 C70 12 83 22 66 39 C48 65 -14 64 -38 42 L-56 17Z',skin(id,d),black,5.6);
    fill('M-41 -22 L67 -29 L69 -8 Q29 -18 10 0 L-15 8 L-27 25 L-44 13Z','#9a313128');
    dot(-44,17,15,16,d.skin,ink,4.4,-.32);
    line('M-51 15 Q-48 6 -39 16 Q-49 15 -42 24',2.5,'#a64d31');
    for(const side of [-1,1]){
      const x=side>0?55:8,y=(id===3?8:14)-side*2;
      layer(x,y,0,()=>{
        const wink=sleep||chomp||((id<4||t!==0)&&(t+.4*(id%109)+.31)%4.43<.118);
        if(wink)line(sleep?'M-10 3 Q0 12 10 3':'M-10 3 Q-1 -9 10 3',4.6,black);
        else{
          dot(0,0,id===3?6.8:8.8,id===3?10:13.6,black);
          dot(.5,5,5.4,5,d.iris);
          dot(2,-5.4,3.7,3.9,'#fffefa');dot(-2.7,7.7,1.9,1.6,butter);
          if(id===0||id===2||d.cut===1||d.cut===4)line('M6 -9 Q11 -8 14 -13',3,black)
        }
        if(id===3||focused)line('M-9 -11 L10 -17',id===3?6:4,ink);
        else line('M-8 -18 Q0 -23 9 -18',3.4,id===2?'#9c5929':ink)
      },side,1);
      dot(x+side*10,y+15,side===1?8:12,6,'#ec6b4d8e',null,0,-.09);
    }
    if(id!==3){
      if(id===0||id===2||d.extra===0)for(const [x,y] of [[-11,29],[-6,33],[-1,28],[62,25],[67,29]])dot(x,y,1.6,1.4,'#aa4628');
      line('M33 18 Q42 21 35 23',2.1,'#ba6239');
      if(sleep)dot(34,38,5.7,5,'#673429',ink,2);
      else if(chomp||id===1||d.cut===3||focused)line(focused?'M25 35 Q31 33 42 34':'M21 34 Q34 43 46 32',3.6);
      else {
        stroke('M17 33 Q30 38 47 30 Q41 46 30 45 Q20 45 17 33Z','#9a3832',ink,3);
        fill('M24 42 Q31 36 39 41 Q31 48 24 42Z','#ff8a65')
      }
    }
    coiffure(false);
    if(id===0||id===2)dot(-45,31,4,5,id===0?'#b1ffc0':'#ffcd38',ink,2.7)
  }
  function torso(id) {
    const d=uniform(id);
    stroke('M-46 -101 Q-36 -117 0 -117 Q32 -120 40 -97 L42 -61 L48 -42 Q27 -36 5 -39 Q-6 -34 -43 -40 L-42 -78Z',
      wash(-20,-109,7,-42,d.light,d.main,d.dark),black,6);
    if(id%4===3){
      line('M-27 -88 L-25 -46 M-9 -88 L-9 -46 M15 -85 L15 -45 M34 -86 L34 -47 M-36 -76 L39 -76 M-40 -60 L40 -62',4,id===3?'#731f2b':d.dark);
      stroke('M-16 -96 L-6 -93 L-4 -42 L-15 -43Z M22 -94 L33 -94 L30 -43 L19 -45Z','#774629',ink,3)
    }else{
      stroke('M-25 -106 Q-2 -98 1 -78 L24 -78 L24 -98 L35 -98 L36 -73 L41 -47 Q3 -38 -20 -45 L-14 -76 Q-19 -93 -29 -96Z',
        id%4===2?'#fff8d6':d.dark,ink,3.9);
      stroke('M-6 -67 L30 -68 L28 -54 Q11 -44 -5 -55Z',id%4===2?'#ebac51':d.main,ink,3);
      line('M0 -62 L25 -63',2,d.light);rivet(-5,-75);rivet(29,-75);
      if(id%4===2)line('M5 -57 L11 -54 L17 -59',2.5,'#c45130')
    }
    stroke('M-43 -55 Q-12 -48 42 -54 L44 -43 Q6 -37 -44 -44Z','#7b3d22',ink,3.5);
    stroke('M9 -54 L29 -56 L30 -41 L9 -40Z','#ffad3b',ink,3.5);line('M15 -48 L24 -48',3);
    stroke('M-35 -112 Q1 -99 41 -111 L40 -96 L10 -84 Q-15 -88 -36 -101Z',d.trim,black,4.4);
    line('M-23 -101 Q-2 -91 19 -96',2.4,butter);
    stroke('M-63 -83 L-36 -84 L-35 -48 Q-47 -38 -65 -47Z','#8f482b',ink,5);
    stroke('M-65 -85 L-36 -87 L-37 -69 L-52 -64 L-66 -71Z','#c97835',ink,3.5);rivet(-53,-68,4)
  }
  function boot(id,near){
    const d=uniform(id);
    stroke('M-14 -52 L14 -50 L9 -19 L-12 -19Z',near?d.dark:'#283246',black,4.3);
    stroke('M-15 -30 L14 -30 L14 -20 Q30 -17 28 -5 Q24 0 -14 -3 Q-19 -6 -15 -30Z',
      near?wash(-6,-28,15,-2,'#bf6634','#723525'):'#5a2f27',black,5.2);
    stroke('M-16 -34 Q0 -29 15 -35 L16 -25 Q6 -21 -16 -25Z',near?d.main:d.dark,ink,3);
    line('M-15 -9 Q0 -5 26 -8',3,black);line('M8 -21 L16 -18 M6 -16 L14 -13',2.3,'#f1b25a')
  }
  function gear(type) {
    stroke('M-25 -5 L87 -6 L88 6 L-25 6 Q-32 3 -25 -5Z',
      wash(0,-6,0,6,'#f7be6d','#aa5222','#753920'),ink,4.3);
    line('M24 -2 L66 -3',2.4,'#ffdb87');
    const steel=wash(72,-24,96,25,'#f6f6da','#81a1ac','#3c536c','#d8eee0');
    if(type===0) {
      stroke('M77 -44 Q115 1 72 47 Q80 15 73 6 L73 -7 L57 -27Z',steel,black,5);
      line('M65 -26 L76 -37 M87 -20 L89 -14 M85 22 L81 30',3,'#fffdea');
      stroke('M69 -10 L93 -11 L93 10 L69 10Z','#f29926',ink,4);rivet(81,-1,4)
    }else if(type===1){
      stroke('M63 -21 L66 -35 L94 -34 L98 -21 L92 -18 L94 10 L87 19 L69 17 L62 11 L67 -18 Z',steel,black,5);
      stroke('M65 9 Q47 18 55 36 L64 26 L77 24 L84 33 L80 42 Q100 34 95 17 L89 8Z',steel,black,4);
      line('M71 -28 L89 -28 M72 0 L87 -1',2.7,'#fffde8')
    }else if(type===2){
      stroke('M75 -12 C116 -10 111 64 42 59 C79 47 87 22 72 6 Z',steel,black,5);
      line('M87 -2 Q116 37 61 54',3,'#fafbe8');
      stroke('M69 -14 L90 -11 L90 9 L70 9Z','#cb8032',ink,3.4);rivet(80,-3)
    }else{
      stroke('M65 -17 L101 -21 L91 2 Q93 24 106 37 Q72 54 43 26 Q71 10 65 -17Z',steel,black,5);
      line('M53 28 Q76 43 96 36',4,'#fffbed');
      stroke('M60 -14 L94 -15 L89 7 L60 12Z','#804526',ink,4);rivet(76,-4,4.5)
    }
  }
  function snack(){
    stroke('M-12 -18 C-27 -34 -5 -47 7 -32 Q21 -41 27 -30 Q32 -16 14 -4 Q-1 0 -12 -18Z','#f84a22',ink,4);
    stroke('M7 -31 Q9 -47 23 -47 Q23 -33 7 -31Z','#96c73d',ink,3);
    line('M6 -32 Q6 -41 2 -43 M-10 -26 L-5 -30',3,butter)
  }
  function arm(id,x,y,back,tool,angle) {
    const d=uniform(id),u=back?27:-26,v=-85;
    const reach=Math.hypot(x-u,y-v),dir=Math.atan2(y-v,x-u);
    layer(u,v,dir,()=>{
      stroke('M-8 -13 Q3 -20 24 -7 L42 -11 L51 9 Q18 23 -6 13 Q-20 2 -8 -13Z',
        back?d.dark:wash(4,-12,4,18,d.light,d.main,d.dark),black,4.5);
      line('M-6 -7 Q7 -11 15 -5 M23 0 L20 8',2.2,d.light);
      stroke('M36 -11 L47 -14 L53 9 L41 14Z',id%4===2?'#ffeac0':'#eba848',ink,3.2)
    },Math.max(.4,reach/56),id%4===3?1.18:1);
    layer(x,y,0,()=>{
      if(tool==='snack')snack();
      else if(tool!==null)layer(0,0,angle,()=>gear(tool));
      stroke('M-11 -7 Q-8 -19 0 -13 Q11 -18 13 -8 Q19 2 10 9 Q1 15 -10 11 Q-18 7 -11 -7Z',
        back?'#905138':wash(0,-13,1,12,'#ffb664','#a05025'),black,4);
      line('M6 -6 L11 -4 M5 -1 L12 2',2.2,'#6b311f')
    })
  }
  const clamp=x=>Math.max(0,Math.min(1,x));
  const ease=x=>{x=clamp(x);return x*x*(3-2*x)};
  function zzz(t) {
    for(let i=0;i<2;i++){
      const u=(t*.72+i*.5)%1;
      layer(103+17*u,-144-47*u,.1*sin(t*3+i),()=>{
        g.globalAlpha*=sin(u*PI);
        stroke('M-10 -10 L10 -10 L-10 10 L10 10',null,black,9);
        line('M-10 -10 L10 -10 L-10 10 L10 10',5,'#fffce0')
      },.6+.64*u)
    }
  }
  function pose(id,t,moving,job,p){
    const sleep=job==='sleep',climb=job==='climb',eat=job==='eat',collect=job==='gather';
    const work=job==='dig'||job==='build',build=job==='build';
    const walk=!climb&&!sleep&&(job==='walk'||moving&&!work&&!collect&&!eat);
    const step=climb?p*tau:t*12.4+(id%211)*1.1,cycle=sin(step),lift=cos(step),breath=sin(t*3.8+id%211);
    const swing=(ease(p/.28)-ease((p-.27)/.34)),strike=ease((p-.29)/.29)-ease((p-.63)/.37);
    const bend=sleep?27:collect?20+8*sin(p*tau):work?strike*8:0;
    const tilt=sleep?.19:climb?-.055:walk?.13:work?.07+strike*.21:collect?.18+.06*sin(p*tau):.013;
    const bob=walk?-Math.abs(lift)*7:climb?cycle*4:1.55*breath;
    if(!climb){dot(0,-2,52,8,'#24192256');dot(0,-1,33,4,'#21162a51')}
    for(const side of [1,-1]){
      const dx=side*(walk?24*cycle:0),h=climb?19+17*side*cycle:walk?Math.max(0,lift*side)*13:0;
      if(sleep||collect){
        layer(side*16+38,-8,-1.06,()=>boot(id,side<0),1,.87)
      }else{
        layer(16*side,-47+bend+bob,-side*(walk?cycle*.62:0),()=>{
          dot(0,9,15,22,'#244051',black,4)
        });
        layer(16*side+dx+(climb?15:0),-h,(walk?.19*lift*side:0),()=>boot(id,side<0))
      }
    }
    layer(0,-45+bob+bend,tilt,()=>{
      g.translate(0,45);
      if(!work&&!collect)layer(-47,-61,-2.05,()=>gear(id%4),.92);
      if(climb)arm(id,70,-113+cycle*46,true,null,0);
      else if(eat)arm(id,44,-87,true,null,0);
      else if(walk)arm(id,39-cycle*21,-57,true,null,0);
      else if(!sleep)arm(id,43,-57,true,null,0);
      layer(0,0,0,()=>torso(id),id%4===3?1.19:1,1);
      const nod=sleep?.44+.034*breath:collect?.135:work?.05*strike:walk?lift*.05:.021*breath;
      layer(sleep?8:1,-166+(sleep?16:0)+2*breath,nod,()=>head(id,t,job,p));
      if(work){
        const high=build?-.99:-1.15,low=build?.02:-.03;
        arm(id,45+35*swing+32*strike,-68-30*swing-11*strike,false,build?1:0,-.50+(high+.50)*swing+(low+.50)*strike)
      }else if(climb){
        arm(id,71,-114-49*cycle,false,null,0)
      }else if(eat){
        const mouth=ease(p/.46)-ease((p-.68)/.32);
        arm(id,56-21*mouth,-64-45*mouth,false,'snack',0)
      }else if(collect){
        arm(id,42+13*cos(tau*p),-73+6*sin(tau*p),false,id%4===3?3:2,-.76+.28*sin(tau*p))
      }else if(sleep){
        arm(id,25,-69,false,null,0)
      }else if(walk){
        arm(id,-14+cycle*36,-53-14*cycle*cycle,false,null,0)
      }else{
        arm(id,-19,-61+2.5*breath,false,null,0)
      }
    });
    if(sleep)zzz(t)
  }
  const pickId=n=>Number.isFinite(+n)?Math.max(0,Math.floor(+n)):0;
  function actor(ctx,id,x,y,t=0,dir=1,move=false,job='idle',phase=0) {
    g=ctx;g.save();g.translate(x,y);g.scale(dir<0?-.1:.1,.1);g.lineJoin=g.lineCap='round';
    pose(pickId(id),t,!!move,job,clamp(phase||0));
    g.restore();g=null
  }
  function portrait(ctx,id,x,y,size){
    g=ctx;g.save();g.translate(x,y);g.lineJoin=g.lineCap='round';
    const n=pickId(id),s=size/(n<4?[196,190,220,202][n]:222);
    g.scale(s,s);
    const xOffset=n<4?[4,6,4,13][n]:uniform(n).hat===13?12:3;
    layer(xOffset,n<4?[13,15,10,-1][n]:17,0,()=>head(n,0,'idle',0));
    g.restore();g=null
  }
  window.CrewArt={actor,portrait};
})();
