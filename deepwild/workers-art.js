// Hand-inked settlers. All outlines are continuous curves in tenths of a world unit.
// Portraits and action poses share the same facial expressions and costume details.
(() => {
  'use strict';
  const {sin,cos,PI}=Math, tau=2*PI, black='#281a25', ink='#362029', butter='#ffedb8';
  const paths=new Map();
  // Numbers 0..5 are shared by the original saves and the new starter pool.
  const designs=[
    {hat:'drill',cut:3,tool:0,extra:0,light:'#ffbf69',main:'#e05521',dark:'#7c2331',trim:'#ffce49',
     iris:'#d76221',skin:'#ffcf90',shade:'#c8683e',chin:'#ffe8c4',gloss:'#f09860',lock:'#95301f',root:'#542035'},
    {hat:'square',cut:0,tool:1,extra:3,light:'#83fff4',main:'#138eac',dark:'#193a6c',trim:'#ffc247',
     iris:'#0396b3',skin:'#ebb271',shade:'#b75239',chin:'#ffe5b1',gloss:'#95bdde',lock:'#345279',root:'#192740'},
    {hat:'pod',cut:4,tool:2,extra:0,light:'#cfeb7d',main:'#569145',dark:'#194f41',trim:'#ff9641',
     iris:'#46a552',skin:'#ffdc9c',shade:'#db8147',chin:'#fff2c7',gloss:'#ffe57c',lock:'#f7933c',root:'#92342b'},
    {hat:'wind',cut:1,tool:3,extra:2,light:'#99e8dc',main:'#378b94',dark:'#253a59',trim:'#ff6732',
     iris:'#168c99',skin:'#ba7250',shade:'#753735',chin:'#f6b575',gloss:'#b18758',lock:'#5a3434',root:'#341e2d'},
    {hat:'toque',cut:2,tool:5,extra:0,light:'#ffcb68',main:'#df4923',dark:'#891f29',trim:'#fb512c',
     iris:'#a35427',skin:'#ffbd89',shade:'#cf6240',chin:'#ffebbe',gloss:'#e4814b',lock:'#9c4f32',root:'#472234'},
    {hat:'coil',cut:0,tool:1,extra:2,light:'#dfafff',main:'#8454d8',dark:'#352967',trim:'#7bffed',
     iris:'#a44bd7',skin:'#ffd29e',shade:'#e78165',chin:'#fff1d4',gloss:'#bb94ff',lock:'#624699',root:'#302453'}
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
  // Residents.art gives the new founders a separate set of portrait keys.
  // Procedural settlers keep their old outfits even when their IDs overlap.
  const unique={
    14:{light:'#6fdfe9',main:'#24748c',dark:'#183653',trim:'#65fffa',iris:'#14bcd9',hat:'quartz',tool:0},
    15:{light:'#c3b3ff',main:'#7551bc',dark:'#30275f',trim:'#ffd16a',iris:'#b774e8',hat:'moon',tool:4},
    16:{light:'#ffc958',main:'#d96322',dark:'#713035',trim:'#6aeddd',iris:'#d0801e',hat:'cog',tool:1},
    17:{light:'#d9f781',main:'#6cb342',dark:'#166053',trim:'#ff6781',iris:'#459d53',hat:'garden',tool:2,
        gloss:'#ffbb92',lock:'#b94346',root:'#66283b'},
    18:{hat:'frost',tool:0,cut:3,extra:0,light:'#9feaff',main:'#3874cb',dark:'#20346b',trim:'#69ffff',
        iris:'#188abc',gloss:'#ffffff',lock:'#deeeff',root:'#7486b4'},
    19:{hat:'sun',tool:1,cut:1,extra:3,light:'#fff291',main:'#eda130',dark:'#942e23',trim:'#fc5938',
        iris:'#fbab24',gloss:'#be7259',lock:'#6c3136',root:'#311a34'},
    20:{hat:'lily',tool:5,cut:4,extra:2,light:'#ffa2ab',main:'#e34261',dark:'#822647',trim:'#ffd960',
        iris:'#159589',gloss:'#8bffde',lock:'#30aa8e',root:'#235464'},
    21:{hat:'morel',tool:2,cut:4,extra:0,light:'#daafff',main:'#9560cb',dark:'#453374',trim:'#9dffbd',
        iris:'#288b82',gloss:'#dbf476',lock:'#79b953',root:'#197364'},
    22:{hat:'chili',tool:5,cut:1,extra:3,light:'#ffe478',main:'#ee4724',dark:'#9c1837',trim:'#ffb726',
        iris:'#bf3628',gloss:'#9b5261',lock:'#532447',root:'#281733'},
    23:{hat:'pulse',tool:1,cut:2,extra:0,light:'#74fcff',main:'#3083bf',dark:'#272448',trim:'#ff518c',
        iris:'#4defff',gloss:'#ffe4ef',lock:'#ff8fb1',root:'#923881'},
    24:{hat:'diver',tool:1,cut:3,extra:4,light:'#ffe98b',main:'#ca8236',dark:'#764233',trim:'#52f6ed',
        iris:'#108a9d',gloss:'#74b9bc',lock:'#205979',root:'#193357'},
    25:{hat:'fossil',tool:0,cut:3,extra:0,light:'#ffc56d',main:'#b74229',dark:'#67313c',trim:'#70e4cf',
        iris:'#b16535',gloss:'#ffb769',lock:'#be482e',root:'#6d282b'},
    26:{hat:'origami',tool:4,cut:0,extra:1,light:'#ffbda4',main:'#db529f',dark:'#5b3a99',trim:'#61e6e0',
        iris:'#8a55c1',gloss:'#f2eeff',lock:'#9682d6',root:'#493573'},
    27:{hat:'thunder',tool:1,cut:2,extra:3,light:'#b2a0ff',main:'#6f46be',dark:'#302566',trim:'#ffe63b',
        iris:'#64fff6',gloss:'#d2ffff',lock:'#4fdae5',root:'#176699',skin:'#b96644',shade:'#713134',chin:'#ffbc78'},
    28:{hat:'hart',tool:2,cut:4,extra:0,light:'#c8f684',main:'#399165',dark:'#114339',trim:'#ffac21',
        iris:'#87cd38',gloss:'#ffdc99',lock:'#ca632a',root:'#762e2b'},
    29:{hat:'bat',tool:3,cut:0,extra:2,light:'#8180ef',main:'#372e77',dark:'#181743',trim:'#fe66c6',
        iris:'#f571cf',gloss:'#ffe8fc',lock:'#cfb3ff',root:'#7151b2'},
    30:{hat:'caldera',tool:0,cut:3,extra:0,light:'#807286',main:'#493649',dark:'#251d31',trim:'#ff5c18',
        iris:'#ffac2a',gloss:'#ffdb43',lock:'#ff581f',root:'#8e1b31',skin:'#d78255',shade:'#914331',chin:'#ffcf88'},
    31:{hat:'whale',tool:4,cut:2,extra:1,light:'#8cfaf9',main:'#259dd9',dark:'#2c407e',trim:'#ffd36c',
        iris:'#2278ca',gloss:'#fff7dd',lock:'#efcd92',root:'#9a645b'},
    32:{hat:'tonic',tool:5,cut:0,extra:2,light:'#ffb0ae',main:'#de3145',dark:'#881737',trim:'#61dfba',
        iris:'#36caab',gloss:'#886488',lock:'#442341',root:'#261830'},
    33:{hat:'shuttle',tool:1,cut:1,extra:3,light:'#7effe0',main:'#068882',dark:'#0e325e',trim:'#ffca51',
        iris:'#e8ab36',gloss:'#fffbe8',lock:'#f6d7a8',root:'#bf715f'}
  };
  const appearanceCache=new Map();
  function uniform(id) {
    if(id<designs.length)return designs[id];
    let d=appearanceCache.get(id);
    if(d)return d;
    const founder=id>=Residents.costumeBase?id-Residents.costumeBase:0;
    const base=founder||id,slot=(base-4)%20,wave=Math.floor((base-4)/20);
    const [fringe,hair,coat,skin,extra]=cuts[slot];
    const [light,main,dark,trim]=fabrics[(coat+wave*5+Math.floor(wave/12))%fabrics.length];
    const [gloss,lock,root]=hairColours[(hair+wave*7+Math.floor(wave/9))%hairColours.length];
    const [cheek,shadow,chin]=complexions[(skin+wave+Math.floor(wave/6))%complexions.length];
    d={light,main,dark,trim,gloss,lock,root,skin:cheek,shade:shadow,chin,
       hat:(slot+(wave%20)*7)%20,cut:(fringe+wave*3+Math.floor(wave/5))%5,
       extra:(extra+wave*2+Math.floor(wave/7))%5,iris:['#356969','#317e9e','#9c5023','#623d8a','#7a482a'][id%5]};
    if(founder){
      d.founder=founder;
      if(unique[founder])Object.assign(d,unique[founder])
    }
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
  function gem(x,y,angle,scale){
    layer(x,y,angle,()=>{
      stroke('M-14 -24 L-2 -48 L13 -35 L15 -8 L0 3 L-13 -4Z','#59e9ff',black,4.6);
      fill('M-12 -23 L-2 -44 L3 -20 L0 -5Z','#eaffff');
      fill('M3 -20 L11 -32 L13 -9 L1 0Z','#197cc7');
      line('M-10 -21 L2 -18 L10 -27',2,'#8effff')
    },scale)
  }
  function gearWheel(x,y,scale){
    layer(x,y,.14,()=>{
      const brass=wash(-7,-24,8,23,'#fff498','#f9a22d','#a44321');
      stroke('M-6 -26 H6 L7 -19 L11 -17 L17 -21 L25 -12 L18 -6 L19 -4 L26 -3 V7 L18 8 L16 12 L20 18 L11 25 L6 19 L3 20 L2 27 L-9 26 L-9 18 L-13 16 L-19 20 L-25 10 L-19 6 L-20 2 L-27 1 L-26 -9 L-18 -9 L-16 -13 L-20 -19 L-11 -25 L-7 -18Z',brass,black,3.7);
      dot(0,0,13,13,'#643530',ink,3);dot(0,0,8,8,'#63e9d9',ink,2);
      line('M-5 -2 L1 -5',2.6,butter)
    },scale)
  }
  function blossom(x,y,scale,petals){
    layer(x,y,-.19,()=>{
      stroke('M0 -14 C8 -34 32 -19 17 -6 C38 -5 26 21 11 13 C15 35 -16 33 -11 14 C-29 25 -38 -6 -17 -7 C-34 -21 -4 -36 0 -14Z',petals,ink,4);
      line('M-11 -15 L-4 -7 M10 -14 L4 -6 M17 3 L8 1 M-1 9 L-2 16 M-9 3 L-16 5',3,'#ffe9c4');
      dot(0,0,8,8,'#ffb126',ink,3);dot(-2,-3,3,3,butter)
    },scale)
  }
  function snowflake(x,y,scale){
    layer(x,y,.1,()=>{
      for(let i=0;i<6;i++)layer(0,0,i*PI/3,()=>{
        line('M0 0 V-18 M-5 -15 L0 -10 L5 -15',3.8,'#e9ffff')
      })
    },scale)
  }
  function lilyBell(x,y,angle,scale){
    layer(x,y,angle,()=>{
      dot(0,12,6,7,'#ffbb37',ink,3.4);
      stroke('M-17 10 Q-11 6 -12 -5 C-13 -24 14 -23 12 -4 Q12 5 18 9 L8 9 L1 14 L-6 9Z',
        wash(-6,-15,7,10,'#ffffee','#fff9cf','#e9a674'),black,3.4);
      line('M-6 -8 L-7 -3',3.1,'white')
    },scale)
  }
  function sporeBell(x,y,scale){
    layer(x,y,.14,()=>{
      dot(0,13,5,6,'#ffd53a',ink,3);
      stroke('M-14 10 Q-9 4 -10 -3 C-10 -20 10 -20 10 -3 Q10 4 14 10Z',
        wash(-8,-14,8,10,'#fff99e','#ffca49','#df6b1d'),black,3.4);
      line('M-5 -6 L-6 0 M-7 5 H7',2.5,butter)
    },scale)
  }
  function pepper(x,y,angle,scale){
    layer(x,y,angle,()=>{
      stroke('M-14 -10 C-23 16 11 24 22 13 Q10 11 10 -7 Q6 -27 -14 -10Z',
        wash(-7,-15,6,24,'#ffe449','#f33619','#c10e38'),black,3.6);
      line('M-8 -6 Q-10 3 -3 7',3.4,'#fff59c');
      stroke('M-17 -9 Q-15 -16 -9 -17 L-12 -23 L-6 -24 L-2 -18 Q6 -19 11 -11 L0 -12 L-7 -7 L-8 -12Z','#8eda40',ink,3)
    },scale)
  }
  function soundWave(x,y,scale){
    layer(x,y,0,()=>{
      line('M-16 -5 V5 M0 -18 V18 M16 -13 V13',5.5,'#83fff5');
      line('M-8 -11 V11 M8 -7 V7',5.5,'#ff769f')
    },scale)
  }
  function gauge(x,y,scale){
    layer(x,y,0,()=>{
      dot(0,0,21,21,'#f8b34a',black,4);
      dot(0,0,15,15,'#fff6c8',ink,2.7);
      line('M-10 0 L-8 0 M-7 -9 L-5 -6 M0 -12 V-9 M10 0 L8 0',2.6);
      line('M-4 6 L8 -9',4,'#ed4127');dot(0,1,3.6,3.6,ink)
    },scale)
  }
  function paperCrane(x,y,scale){
    layer(x,y,-.16,()=>{
      stroke('M-27 -4 L-5 0 L14 -15 L21 -14 L27 -6 L17 -8 L11 7 L-5 13Z','#ffce4e',black,3.4);
      stroke('M-7 8 L-19 -20 L2 -10 L8 7Z','#fffcdd',ink,3.3);
      fill('M-13 -13 L4 6 L-5 8Z','#ffac79')
    },scale)
  }
  // Costume emblems are repeated at a smaller scale on coats and packs.
  function stormDrum(x,y,k){
    layer(x,y,-.08,()=>{
      dot(0,0,27,27,'#802347',black,4.6);
      dot(0,0,21,21,wash(-7,-20,9,15,'#fffbd0','#faca54','#c35322'),ink,3.2);
      for(let i=0;i<8;i++)dot(24*cos(i*PI/4),24*sin(i*PI/4),2,2,butter);
      dot(0,0,16,16,'#332369',ink,2);
      fill('M0 -14 L-11 2 H-2 L-6 15 L11 -3 H4 L9 -14Z','#fffc6a')
    },k)
  }
  function sunflower(x,y,k){
    layer(x,y,0,()=>{
      for(let i=0;i<9;i++)layer(0,0,i*tau/9,()=>{
        stroke('M-5 -9 Q-12 -18 0 -27 Q11 -20 5 -9Z','#ffbd23',ink,3);
        line('M0 -20 V-15',2.5,'#fff481')
      });
      dot(0,0,12,12,'#a54a1c',ink,3);
      for(const [u,v] of [[-4,-4],[4,-4],[0,4]])dot(u,v,2.3,2.3,butter)
    },k)
  }
  function flare(x,y,k){
    layer(x,y,0,()=>{
      stroke('M0 26 Q-31 19 -16 -9 L-10 0 Q0 -11 -4 -31 Q12 -20 11 -4 L17 -13 Q31 13 0 26Z',
        wash(0,-27,0,21,'#fff172','#ff8627','#f12416'),black,3.8);
      fill('M0 21 Q-14 15 3 -9 Q2 3 9 7 Q13 17 0 21Z','#fffc89')
    },k)
  }
  function elixir(x,y,k){
    layer(x,y,.21,()=>{
      stroke('M-5 -22 V-14 Q-17 -8 -10 1 Q-28 22 0 25 Q27 22 10 1 Q16 -10 6 -14 V-22Z',
        wash(-14,-4,14,4,'#fffee0','#ffba3d','#bd5b29'),black,4);
      stroke('M-10 -24 H10 V-16 H-10Z M-12 -3 H12 V3 H-12Z','#dc2845',ink,3);
      line('M0 8 V19 M-5 13 H5',4.6,'#88352a')
    },k)
  }
  function comet(x,y,k){
    layer(x,y,.15,()=>{
      stroke('M0 -30 L8 -8 L26 0 L8 7 L0 28 L-8 7 L-27 0 L-8 -8Z',
        wash(-5,-23,5,24,'#fffde4','#ffdd4b','#eb7d29'),black,3.5);
      fill('M0 -19 L5 0 L0 16 L-5 0Z','white')
    },k)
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
      case 'drill': // 砾火 · copper drilling helmet and flip-down monocle
        stroke('M-78 -27 C-80 -87 -36 -99 7 -96 Q62 -95 77 -44Z',cloth,black,6);
        stroke('M-24 -45 Q-38 -79 -11 -101 L16 -99 Q-4 -75 2 -48Z',band,ink,4);
        line('M-11 -91 Q-22 -72 -17 -52 M18 -87 Q43 -83 55 -63',4.5,'#ffda81');
        layer(-38,-61,-.59,()=>{
          stroke('M-23 0 L0 -66 L23 0Z',wash(-24,-35,23,-26,'#4d5064','#fffcd6','#93b6c3','#36425b'),black,5);
          line('M-7 -46 L9 -35 M-13 -33 L14 -20 M-19 -20 L21 -6',4.5,ink);
          stroke('M-27 -7 H27 V9 H-27Z','#ff9d28',ink,5);rivet(-16,1);rivet(15,1)
        });
        stroke('M-85 -44 Q-16 -58 82 -49 L96 -35 Q-10 -40 -84 -18Z',band,black,5);
        line('M-69 -35 Q-2 -50 79 -43',4.2,'#ffcf65');
        stroke('M-79 -27 L-54 -34 L-49 -11 L-60 16 L-80 11Z',dark,ink,4.6);
        rivet(-68,-8,7);
        line('M-54 -16 L-17 10',10,black);line('M-54 -16 L-17 10',5,'#ad6632');
        dot(6,11,22,22,'#2acbec55',black,10);dot(6,11,22,22,null,'#ffb63a',4.5);
        line('M-11 12 Q-10 1 3 -5 M-5 13 L-3 8',3.8,'#cdffff');break;
      case 'square': // 弦尺 · carpenter's square and a twin panoramic visor
        stroke('M-73 -25 Q-101 -76 -30 -91 Q45 -110 64 -40Z',cloth,black,5.8);
        line('M-71 -55 Q-54 -81 -9 -83 M-47 -71 L-39 -60',4,'#93ffea');
        layer(-48,-46,-.12,()=>{
          stroke('M-11 26 V-66 H32 V-47 H10 V26Z',wash(-18,-40,18,-40,butter,'#ffb64c','#b65320'),black,4.6);
          line('M-10 -53 H2 M-10 -42 H-4 M-10 -31 H2 M-10 -20 H-4 M-10 -9 H2',3.2,ink);
          rivet(20,-57,3.7)
        });
        stroke('M-81 -39 L-13 -58 L59 -57 L78 -40 L66 -24 L-24 -22 L-82 -16Z',dark,black,4.4);
        rivet(-65,-29,5);rivet(-48,-32,5);
        layer(23,-51,-.1,()=>{
          stroke('M-24 -8 H27 V8 H-24Z',trim,black,4);
          for(const [x,k] of [[-28,1.04],[33,.83]])layer(x,0,0,()=>{
            stroke('M-26 -19 Q-21 -25 14 -22 Q30 -21 27 -1 Q26 22 9 23 L-20 20 Q-34 19 -26 -19Z',wash(0,-22,0,22,'#fffdd8','#87cecb','#406079'),black,5);
            stroke('M-18 -14 L14 -14 Q22 -14 18 7 Q16 19 -17 12 Q-25 10 -18 -14Z',wash(-4,-14,8,12,'#173e7a','#0b9cbc','#60fffa'),ink,3);
            line('M-16 2 L-3 -10 M-9 7 L8 -11',3.8,'#abfffe')
          },k)
        });break;
      case 'pod': // 桑露 · woven sun hat with sprouting pea pods
        stroke('M-80 -36 Q-71 -96 -21 -95 Q34 -100 63 -54Z',wash(-40,-91,0,-45,'#fff9b0','#f4b747','#ae572e'),ink,5.5);
        line('M-56 -72 Q-11 -95 36 -74 M-48 -64 L-39 -79 M-25 -71 L-20 -87 M0 -72 L4 -86 M20 -67 L22 -80',3.4,'#c0732e');
        stroke('M-72 -58 Q-9 -78 58 -65 L73 -39 L-79 -24Z',cloth,ink,4.1);
        stroke('M-105 -42 Q-15 -65 88 -56 Q115 -54 104 -37 Q98 -29 69 -29 Q-27 -30 -82 -9 Q-115 -9 -105 -42Z',
          wash(0,-54,0,-10,'#fff2a3','#efac49','#be642b'),black,5);
        line('M-88 -26 Q-21 -49 92 -44',4,'#fff4a6');
        layer(-38,-58,-.14,()=>{
          stroke('M0 6 Q-43 -1 -40 -38 Q-4 -38 0 6 Q-14 -45 19 -62 Q33 -26 0 6Z',cloth,ink,4.6);
          line('M-8 -5 L-30 -30 M3 -10 L14 -47',3.5,'#eee671');
          stroke('M-13 -15 Q4 -27 17 -15 Q32 -2 63 -8 Q50 13 25 14 Q-1 14 -13 -15Z','#398446',ink,4);
          for(const [x,y] of [[4,-9],[21,-1],[39,0]]){
            dot(x,y,9,9,'#c7ea58',dark,2.4);dot(x-2,y-2,3,3,butter)
          }
        });
        blossom(-58,-39,.7,'#ff9849');break;
      case 'wind': // 逐风 · airman's ear flaps and a pair of wind feathers
        stroke('M-86 -18 Q-100 -82 -27 -95 Q50 -107 79 -42 L64 -27 Q-2 -52 -43 -9 L-45 22 L-72 36 L-85 23Z',
          wash(-43,-90,-12,3,'#ffa459','#97532e','#4a2b33'),black,6);
        stroke('M-12 -94 L10 -96 Q-10 -70 11 -37 L-8 -31 Q-33 -62 -12 -94Z','#4c3035',ink,3.3);
        line('M-4 -86 Q-14 -67 1 -40 M-72 -60 Q-57 -79 -33 -82',3.2,'#edb375');
        stroke('M-72 -38 Q0 -67 79 -55 L93 -43 Q71 -33 42 -33 Q-22 -32 -68 -13Z',band,black,4.6);
        line('M-51 -30 Q-1 -47 79 -46',3.3,light);
        layer(-60,-26,-.42,()=>feather(0,0,0),1.12);
        layer(-57,-25,-.1,()=>{
          stroke('M0 1 C-19 -16 -17 -56 14 -82 Q27 -62 13 -34 L1 -28 L10 -26Z',wash(0,-80,0,-5,'#effff9','#58dee3','#2074a3'),black,4.3);
          line('M0 -3 L12 -63',3,butter)
        });
        dot(-61,-6,22,23,'#5e3942',ink,5);dot(-61,-6,16,16,'#ffc248',ink,3);
        line('M-70 -9 L-61 -12 L-53 -10 M-66 -3 L-54 -6',3,ink);rivet(62,-43,4);break;
      case 'toque': // 栗酥 · cloud-soft toque with a pair of candied cherries
        stroke('M-72 -39 C-105 -41 -110 -87 -79 -92 Q-65 -97 -52 -90 C-39 -138 31 -140 43 -99 C96 -117 111 -53 72 -41 L64 -25 L-68 -14Z',
          wash(-10,-118,10,-34,'#ffffee','#fff3ca','#f6be74'),black,5.8);
        line('M-54 -87 Q-58 -73 -46 -57 M43 -95 Q48 -84 37 -62 M-24 -74 L-20 -58 M16 -79 L11 -65',4.3,'#d59254');
        stroke('M-77 -46 Q-2 -67 73 -54 L77 -29 Q-7 -38 -72 -16Z',cloth,ink,5);
        line('M-67 -34 Q-5 -55 63 -44',3.5,'#ffe689');
        stroke('M-43 -73 Q-27 -93 -2 -81 Q-16 -61 -43 -73Z','#8cc547',ink,3.8);
        line('M-63 -47 Q-39 -55 -43 -76 L-38 -42',4,ink);
        for(const [x,y] of [[-63,-43],[-39,-38]]){
          dot(x,y,14,14,'#de2740',ink,4.3);dot(x-4,y-5,4,4,'#ffd694')
        }break;
      case 'coil': // 霆光 · high-voltage coils and insulated power muffs
        stroke('M-81 -2 Q-93 -93 -16 -92 Q51 -98 68 -43 L52 -38 Q23 -79 -22 -61 Q-58 -45 -56 -3Z',cloth,black,5.2);
        for(const [x,y,a] of [[-40,-56,-.24],[28,-62,.22]])layer(x,y,a,()=>{
          stroke('M-16 5 L-14 -38 H14 L16 5Z',dark,ink,4);
          dot(0,-43,15,15,wash(-8,-53,9,-32,'#fffef5','#78fff7','#319ebc'),black,4.3);
          dot(-5,-47,4,4,'#fffde5');
          for(let k=0;k<3;k++)layer(0,-9-11*k,-.1,()=>{
            stroke('M-19 -5 Q0 -10 19 -5 V5 Q0 1 -19 5Z','#f19938',ink,3.3);line('M-13 -2 H-5',2.1,butter)
          })
        });
        ribbon();line('M-8 -43 L47 -45',3,trim);
        dot(-64,1,32,34,'#453272',black,5.5);dot(-64,1,25,26,'#8363d1',trim,4.2);
        stroke('M-58 -19 L-79 5 L-65 4 L-70 23 L-47 -5 L-61 -4Z','#fff36d',black,3.2);break;
      case 'quartz': // 曜石 · a prismatic lamp and ore samples in a brass mounting
        stroke('M-78 -29 Q-65 -101 -13 -95 Q46 -100 73 -41Z',cloth,black,6);
        stroke('M-13 -91 Q-26 -78 -24 -44 L-4 -53 Q-3 -84 9 -95Z',dark,ink,4);
        line('M-54 -58 Q-52 -71 -34 -81 M-13 -80 L-17 -61',3.5,light);
        gem(-55,-42,-.98,.81);gem(-27,-54,.14,.98);gem(-43,-55,-.35,1.22);
        stroke('M-84 -44 Q-27 -60 70 -54 L68 -32 Q-25 -34 -81 -16Z','#cf6a24',black,5);
        line('M-74 -39 Q-35 -51 69 -47',4,'#ffdb76');
        stroke('M-28 -34 Q15 -46 97 -47 Q98 -32 72 -30 L-28 -22Z',dark,ink,4);
        rivet(-62,-31,5);rivet(-41,-33,5);
        dot(25,-55,31,30,wash(18,-85,25,-25,'#fff486','#ffb036','#b34523'),black,5);
        dot(25,-55,23,23,'#183353',ink,3);
        layer(25,-55,0,()=>{
          stroke('M0 -22 L16 -12 L19 7 L1 20 L-18 9 L-16 -11Z',wash(-3,-19,3,19,'#f4ffff','#3bffff','#2c9bfe'),ink,2.5);
          fill('M0 -21 L5 -4 L16 5 L4 4 L1 19 L-4 4 L-17 6 L-6 -4Z','#faffff')
        });break;
      case 'moon': // 望舒 · an embroidered night sky and suspended star
        stroke('M-70 -30 Q-49 -72 -52 -96 L-67 -107 Q-34 -121 7 -91 Q49 -92 69 -46Z',cloth,black,6);
        line('M-57 -105 Q-22 -111 4 -83 M-53 -56 Q-32 -83 2 -83',3.5,light);
        stroke('M-66 -51 Q6 -76 67 -55 L71 -38 L-74 -31Z',dark,ink,4);
        line('M-59 -44 Q-5 -63 63 -50',3,trim);
        stroke('M-99 -47 Q-55 -36 7 -47 Q68 -56 97 -33 Q72 -32 49 -27 Q-11 -18 -79 -15Z',band,black,5.7);
        line('M-86 -38 Q-54 -27 12 -39 Q50 -44 73 -37',3.3,trim);
        stroke('M25 -89 C-17 -82 -9 -24 36 -35 Q50 -40 53 -57 Q19 -37 25 -89Z',wash(8,-88,25,-34,'#fff9b0','#ffcf56','#f99739'),ink,4.1);
        star(41,-75);line('M-81 -22 L-81 9',3,trim);
        layer(-81,11,.1,()=>star(0,0),.77);
        line('M-43 -66 L-26 -82 L-10 -70',2.2,light);
        for(const [x,y] of [[-43,-66],[-26,-82],[-10,-70]])dot(x,y,3.2,3.2,butter);
        break;
      case 'cog': // 铆钉 · forge visor, winding key and brass ear protectors
        stroke('M-76 -24 Q-88 -97 2 -94 Q68 -99 75 -37Z',cloth,black,6);
        stroke('M-61 -62 Q-33 -94 7 -93 L29 -90 Q-23 -80 -31 -55Z',dark,ink,4);
        line('M-51 -62 L-37 -74 M-34 -67 L-28 -73',3,'#ffce63');
        stroke('M-58 -62 L-71 -77 Q-90 -76 -89 -97 L-78 -89 L-69 -98 L-76 -109 Q-56 -110 -60 -89 L-35 -66Z',wash(-73,-107,-60,-79,'#fffbdd','#99c5ce','#527493'),black,4);
        stroke('M-84 -43 Q-22 -59 73 -49 L85 -29 Q-9 -39 -80 -16Z','#83432b',black,5);
        stroke('M-73 -32 Q3 -50 87 -42 L91 -27 Q53 -33 -39 -17Z',band,ink,4.2);
        line('M-32 -25 Q11 -33 78 -32',3.9,'#ffcf5e');
        rivet(-33,-37,5);rivet(74,-42,4);lens(32,-59,-.22,1.13);
        gearWheel(-45,-58,.85);
        dot(-65,0,28,29,'#8e3e28',black,5);gearWheel(-65,-2,.97);break;
      case 'garden': // 花汐 · camellia crown, buds and young shoots
        stroke('M-69 -38 Q-45 -96 0 -88 Q55 -91 70 -47Z',cloth,black,5);
        for(const [x,y,a] of [[-54,-37,-1.25],[-35,-60,-.59],[-10,-69,.14],[21,-63,.76],[51,-44,1.1]]){
          layer(x,y,a,()=>{
            stroke('M0 0 Q-28 -21 0 -52 Q26 -32 11 -8Z',cloth,ink,4.4);
            line('M0 -4 L0 -34 M1 -19 L7 -27',3,'#eff780')
          })
        }
        ribbon();line('M-59 -31 Q-12 -49 63 -40',3,'#fcd66a');
        blossom(-67,-29,.79,'#fff6cd');blossom(55,-53,.84,'#fc8193');
        blossom(6,-67,1,'#fff7d0');blossom(-37,-58,1.3,'#ff6590');
        dot(31,-39,8,8,'#ef6644',ink,3);dot(-15,-32,6,6,'#ff9328',ink,3);
        break;
      case 'frost': // 玄霜 · insulated hood, fur band and snowflake ear cup
        stroke('M-89 -15 Q-98 -102 -13 -107 Q65 -115 83 -31 Q-8 -58 -89 -15Z',cloth,black,6);
        stroke('M-20 -106 Q-44 -86 -35 -46 L-19 -54 Q-28 -84 2 -107Z',dark,ink,4);
        line('M-71 -61 Q-63 -76 -48 -85 M9 -94 L35 -86',4,light);
        stroke('M-87 -8 Q-104 -25 -87 -39 Q-84 -56 -61 -54 Q-46 -71 -30 -62 Q-12 -79 7 -66 Q30 -79 46 -64 Q70 -70 74 -52 Q96 -50 86 -24 Q70 -17 58 -27 Q41 -20 32 -31 Q15 -21 1 -29 Q-13 -16 -26 -25 Q-40 -10 -53 -17 Q-71 -3 -87 -8Z',
          wash(-15,-64,-8,-17,'#fffde9','#e5faff','#89bbd8'),black,5);
        stroke('M-13 -71 L64 -70 Q88 -65 75 -41 Q46 -33 -7 -42Z',dark,ink,4);
        line('M5 -57 L62 -56',9,trim);line('M14 -57 L42 -56',4,'#f6ffff');
        dot(-67,-9,31,33,trim,black,5);dot(-67,-9,24,26,cloth,ink,3);
        snowflake(-67,-9,1.17);break;
      case 'sun': // 曦轮 · solar disk and layered brass vanes
        stroke('M-70 -32 Q-65 -94 -3 -94 Q61 -96 74 -45Z',cloth,black,5.5);
        stroke('M-82 -46 Q-10 -68 72 -54 L84 -30 Q-4 -42 -75 -18Z',dark,black,4.8);
        line('M-71 -36 Q-28 -53 64 -46',4,light);
        for(const side of [-1,1])layer(7,-53,0,()=>{
          stroke('M17 -10 Q58 -24 83 -60 Q88 -33 69 -21 L82 -25 Q77 -8 55 -3 L65 2 Q47 12 21 9Z',cloth,black,4.7);
          line('M31 -5 L64 -25 M36 1 L49 -3',3.4,light)
        },side,1);
        layer(9,-57,.15,()=>{
          for(let i=0;i<8;i++)layer(0,0,i*PI/4,()=>stroke('M-10 -25 L0 -45 L10 -25Z',trim,ink,3.4));
          dot(0,0,30,30,cloth,ink,4.7);dot(0,0,22,22,dark,ink,3.5);
          fill('M0 -22 L6 -6 L22 0 L6 6 L0 22 L-6 6 L-22 0 L-6 -6Z','#fff6a4')
        });
        gearWheel(-65,-21,.8);break;
      case 'lily': // 铃兰 · berry beret and a sprig of lily-of-the-valley
        stroke('M-77 -38 Q-105 -75 -58 -99 Q3 -125 58 -90 Q97 -67 69 -43Z',cloth,black,6);
        line('M-65 -80 Q-51 -95 -23 -97 M17 -95 Q40 -89 48 -73',4,light);
        stroke('M-73 -48 Q-4 -69 72 -54 L75 -30 Q20 -41 -69 -22Z',dark,ink,4);
        line('M-44 -37 Q3 -50 66 -43',3.3,trim);
        stroke('M-32 -62 Q-22 -113 43 -115 Q41 -70 -32 -62Z M-33 -61 Q-79 -73 -85 -113 Q-37 -112 -33 -61Z',
          wash(-53,-113,-31,-67,'#e5ff8c','#77ca65','#22766a'),ink,4.7);
        line('M-68 -95 L-31 -61 L18 -100',3.5,'#e1fb91');
        line('M-77 -33 Q-47 -95 25 -68 L54 -53',5,ink);
        lilyBell(-75,-21,.42,.8);lilyBell(-43,-52,.2,1.16);
        lilyBell(-6,-65,-.11,1);lilyBell(26,-61,-.42,.78);
        star(55,-48);break;
      case 'morel': // 苔铃 · a luminous cap with pleated gills and tinkling bells
        stroke('M-100 -28 Q-112 -45 -78 -75 C-58 -95 -46 -115 -18 -112 Q8 -121 39 -99 Q49 -90 78 -73 Q103 -56 99 -39 Q94 -23 64 -25 Q-26 -40 -82 -11Z',
          wash(-24,-115,-4,-22,'#ffd6ec','#bf73dc','#6b449e','#372f69'),black,6);
        line('M-52 -88 Q-36 -107 -9 -104 M1 -106 L14 -102',4.5,'#ffe7ff');
        for(const [x,y,r] of [[-77,-55,8],[-54,-72,6],[-27,-78,15],[3,-65,6],[31,-84,9],[61,-62,12],[83,-49,5]]){
          dot(x,y,r,r*.87,trim,dark,2.6);dot(x-2,y-2,r*.44,r*.38,'#ffffd4')
        }
        stroke('M-96 -36 C-55 -57 64 -67 98 -42 C106 -33 98 -23 81 -23 Q17 -41 -79 -11 Q-112 -6 -96 -36Z',
          wash(0,-61,0,-19,'#ef995a','#fff1a6','#e9a477'),black,4.7);
        line('M-90 -20 L-67 -42 M-66 -20 L-49 -41 M-39 -27 L-32 -45 M-11 -32 L-7 -50 M17 -34 L16 -52 M46 -34 L38 -50 M72 -31 L58 -47 M92 -33 L78 -44',3,'#ae5662');
        stroke('M-70 -26 Q-101 -33 -99 -58 Q-74 -54 -70 -26 Q-68 -61 -47 -58 Q-48 -30 -70 -26Z',
          wash(-83,-57,-70,-26,'#edff95','#7ecf4d','#198870'),ink,4);
        line('M-73 -27 L-83 -1 M-73 -27 L-57 -9',3.8,ink);
        sporeBell(-81,6,.94);sporeBell(-57,-6,.76);break;
      case 'chili': // 椒焰 · a flame crest bound in a double-knotted headband
        stroke('M-70 -30 Q-88 -54 -66 -85 L-53 -63 Q-60 -100 -20 -116 Q-35 -97 -14 -78 Q-13 -95 0 -103 Q1 -82 15 -73 Q30 -59 27 -38Z',
          wash(-52,-107,-21,-27,'#ffbc32','#ff5122','#c30e32'),black,5.4);
        stroke('M-49 -37 Q-64 -54 -41 -82 Q-42 -64 -28 -62 L-22 -72 Q-2 -55 -6 -41Z',
          wash(-37,-81,-27,-37,'#fffacb','#fff342','#ff9627'),'#e83a16',3.5);
        stroke('M-68 -35 Q-99 -17 -106 -48 L-80 -49 Q-106 -60 -99 -74 Q-78 -75 -68 -48Z',cloth,black,4.6);
        stroke('M-82 -42 Q-9 -63 71 -54 L80 -25 Q1 -37 -74 -10Z',band,black,5.6);
        line('M-65 -29 L-44 -37 L-27 -32 L-10 -42 L8 -37 L23 -45 L40 -40 L57 -46 L70 -42',4,'#fff4af');
        pepper(42,-60,.68,1.45);
        dot(-72,-27,14,14,'#ff6936',ink,3.8);
        line('M-78 -24 L-68 -34',3.5,'#fffb90');break;
      case 'pulse': // 磁音 · horseshoe magnet headset, VU meter and boom microphone
        stroke('M-77 -10 C-92 -95 38 -124 80 -45 L69 -31 C29 -91 -62 -72 -56 -8Z',
          wash(-53,-94,7,-28,'#99ffff','#2459a2',dark),black,5.5);
        line('M-68 -46 Q-50 -75 -8 -79',4.5,light);
        layer(-43,-67,-.48,()=>{
          stroke('M-24 -37 H-6 V-5 C-5 6 7 6 7 -5 V-37 H25 V-4 C25 27 -24 27 -24 -4Z',trim,black,4.2);
          stroke('M7 -37 H25 V-5 Q23 15 1 19 V2 Q7 1 7 -5Z',light,ink,3);
          stroke('M-24 -37 H-6 V-22 H-24Z M7 -37 H25 V-22 H7Z','#fffce1',ink,3.6)
        });
        stroke('M-24 -60 L51 -69 Q69 -67 72 -51 L66 -30 L-23 -22Z',dark,black,5);
        layer(21,-46,-.1,()=>soundWave(0,0,.91),1.64,.94);
        dot(-65,2,33,37,'#413567',black,5.3);
        dot(-69,0,28,31,dark,trim,4);
        dot(-69,0,20,21,cloth,black,3.4);
        line('M-63 4 V-12 L-53 -7',5,butter);dot(-68,6,8,6,butter);
        line('M-53 26 Q-35 46 -6 38',8,black);line('M-53 26 Q-35 46 -6 38',3,light);
        dot(-6,38,9,6,trim,black,3.3);break;
      case 'diver': // 澜舟 · riveted pressure hood, round glass and hose
        stroke('M-58 -57 V-93 L-44 -98 L-45 -109 H17 V-96 L36 -91 V-58Z',cloth,black,5.4);
        line('M-32 -100 H6',3.8,butter);
        stroke('M-85 5 Q-104 -93 -16 -95 Q80 -104 85 -5 L73 28 L61 -22 L4 -31 Q-40 -11 -41 33Z',cloth,black,6);
        line('M-56 -67 Q-38 -83 -9 -85 M18 -84 L34 -80',4.5,light);
        stroke('M-91 36 Q-118 -3 -84 -41 L-67 -33 Q-91 5 -76 25Z',dark,black,5);
        line('M-88 18 L-100 20 M-91 7 L-104 7 M-90 -5 L-103 -8 M-84 -17 L-97 -23',4,light);
        dot(-62,-11,28,32,'#93422a',black,5.5);
        lens(-65,-13,.16,.86);
        dot(22,10,69,63,'#1cbcca33',black,17);
        dot(22,10,69,63,null,wash(16,-54,22,71,light,'#d49141',dark),9.8);
        for(let i=0;i<10;i++)rivet(22+69*cos(tau*i/10),10+63*sin(tau*i/10),3.4);
        line('M-32 -7 Q-19 -34 12 -38 M28 -38 L37 -37 M73 27 L63 41',5.6,'#cbffff');
        line('M-3 -14 L15 -27 M22 -21 L31 -27',3.6,'#ecffff');
        gauge(17,-72,.88);break;
      case 'fossil': // 赤砾 · desert wraps, ammonite shell and ivory tusks
        stroke('M-79 -21 Q-127 -62 -72 -84 Q-41 -116 -2 -99 Q38 -111 57 -72 Q81 -65 73 -33Z',cloth,black,5.8);
        line('M-77 -69 Q-58 -91 -19 -93 M-35 -78 Q0 -98 32 -88 M-66 -60 Q-11 -78 51 -69',4.2,'#ffdb87');
        stroke('M-78 -64 Q-23 -51 60 -83 Q83 -70 75 -55 Q35 -30 -79 -30Z',cloth,ink,4.4);
        stroke('M-88 -37 Q-39 -69 71 -42 L76 -21 Q12 -36 -79 -10Z',band,black,5);
        line('M-56 -30 Q-17 -46 67 -32',5.3,trim);
        stroke('M-68 -42 Q-99 -50 -97 -106 Q-78 -75 -49 -75Z M-53 -74 Q-33 -72 -20 -119 Q-8 -76 -34 -49Z',
          wash(-65,-100,-65,-50,'#fffbd9','#ffe08c','#ae6328'),black,4.8);
        dot(-50,-59,30,29,wash(-61,-88,-33,-31,butter,'#f2aa4c','#c2652d'),black,4.5);
        line('M-65 -35 C-22 -26 -19 -83 -50 -81 C-81 -81 -76 -43 -52 -48 C-33 -52 -46 -72 -55 -65 Q-61 -58 -53 -57',3.9);
        line('M-69 -72 L-74 -76 M-61 -80 L-63 -85 M-43 -81 L-42 -86 M-32 -63 L-25 -65 M-36 -52 L-26 -49 M-43 -42 L-38 -35 M-54 -37 L-54 -30',2.6);
        line('M-22 18 L-10 12 M-19 26 L-11 21',3.2,'#faffd8');break;
      case 'origami': // 霓羽 · folded paper fan with a crane fastener
        ribbon();
        for(const [angle,colour,shade] of [[-1.2,'#fe766d','#a82052'],[-.64,'#ffcd5c','#d34d39'],[-.09,'#fff293','#fc983c'],
          [.48,'#72f4cc','#098b9b'],[1.03,'#60d3ff','#4251bf'],[1.5,'#e19dff','#7548c2']]){
          layer(-30,-40,angle,()=>{
            stroke('M0 4 L-18 -44 L0 -78 L18 -48Z',colour,black,4.5);
            fill('M0 0 L0 -72 L15 -48Z',shade);
            line('M-11 -42 L-1 -60',2.8,'#fff7e6')
          })
        }
        stroke('M-73 -27 Q-9 -54 72 -50 L72 -36 Q4 -36 -72 -11Z',band,ink,4);
        line('M-60 -24 L-30 -32 L-8 -34',3.2,butter);
        paperCrane(31,-47,1.42);
        line('M-70 -17 V18',3.8,trim);
        stroke('M-69 12 L-59 26 L-69 45 L-81 25Z',cloth,ink,3.6);
        fill('M-69 18 L-62 26 L-69 37Z',trim);break;
      case 'thunder': // 雷铎 · drum halo, curling thundercloud and forked lightning
        line('M-83 -37 Q-11 -144 72 -51',15,ink);
        line('M-83 -37 Q-11 -144 72 -51',7,trim);
        for(const [x,y] of [[-76,-59],[-42,-93],[2,-101],[45,-88],[75,-57]])stormDrum(x,y,.83);
        stroke('M-69 -48 Q-83 -87 -47 -76 Q-42 -104 -11 -80 Q22 -104 37 -72 Q68 -85 70 -48Z',
          wash(0,-92,0,-36,'#ffffff',gloss,lock,root),black,5);
        line('M-61 -56 Q-51 -71 -39 -59 C-25 -47 -50 -42 -45 -55 M-10 -76 Q-27 -66 -13 -61 M35 -56 Q48 -67 56 -55',4,'#2580ae');
        ribbon();line('M-65 -33 Q-6 -52 63 -42',4,trim);
        stroke('M46 -91 L7 -62 L25 -61 L-5 -20 L29 -45 L48 -45 L66 -71 L43 -70Z',
          wash(23,-84,40,-35,'#fffef1','#ffef24','#f5821c'),black,4.8);
        stormDrum(-67,-12,1.16);break;
      case 'hart': // 鹿葵 · twig antlers, spotted ears and flowers
        for(const side of [-1,1])layer(0,0,0,()=>{
          const twig='M30 -56 Q64 -73 49 -113 M52 -86 Q71 -86 77 -102 M47 -76 Q38 -81 36 -93';
          line(twig,17,black);line(twig,9,'#db863a');
          line('M36 -63 Q46 -70 50 -80 M50 -105 V-98',3,'#ffda6a');
          stroke('M50 -34 Q74 -75 98 -64 Q98 -23 56 -23Z','#c96b26',black,5);
          fill('M63 -33 Q77 -55 92 -56 Q85 -34 63 -33Z','#fff1d7');
          stroke('M46 -87 Q21 -88 19 -114 Q46 -112 46 -87Z',light,ink,3.6)
        },side,1);
        stroke('M-64 -31 Q-5 -75 64 -38 L61 -26 Q-6 -52 -58 -17Z',cloth,black,5);
        line('M-45 -29 Q-4 -52 55 -36',3,light);
        sunflower(-46,-49,1.2);sunflower(52,-52,.7);
        for(const [x,y] of [[-6,-45],[11,-47],[28,-45]])dot(x,y,7,7,'#fffbd0',ink,3);
        line('M-16 30 L-13 27 M-8 28 L-5 25 M-1 32 L2 29',3.8,'#fff6c1');
        break;
      case 'bat': // 夜航 · a winged cowl and luminous echo receiver
        stroke('M-84 12 Q-95 -42 -91 -107 L-48 -75 Q-17 -96 36 -81 L72 -117 Q81 -63 75 -17 L51 -31 L23 -15 L2 -29 L-38 -16 L-55 24Z',
          cloth,black,6);
        fill('M-83 -91 L-54 -69 L-76 -51Z M47 -72 L67 -99 L68 -57Z',trim);
        for(const side of [-1,1])layer(13,-37,0,()=>{
          stroke('M5 -5 C24 -14 48 -35 88 -29 Q66 -13 80 0 Q56 -10 52 7 Q38 -4 24 12Z',dark,black,4.6);
          line('M22 -6 Q49 -21 71 -24 M43 -14 L51 -2',3.6,trim)
        },side,1);
        stroke('M-8 -61 L8 -51 L27 -52 L40 -65 L36 -35 L17 -15 L-4 -30Z',trim,ink,4.3);
        line('M5 -39 L12 -34 M29 -41 L23 -34',4,ink);
        dot(-64,-8,27,27,dark,black,5);
        for(const k of [1,.6])layer(-66,-10,0,()=>line('M-3 -17 Q19 -5 0 18',5.3,trim),k);
        dot(-70,-9,5,5,'#fff5fd');break;
      case 'caldera': // 燧星 · a fractured basalt helm surrounding a molten core
        stroke('M-85 -4 L-89 -66 L-71 -54 L-75 -104 L-39 -87 L-34 -113 L-5 -94 L22 -108 L46 -90 L77 -99 L70 -69 L92 -57 L74 -31 L31 -26 L-10 -31 L-51 -16 L-62 9Z',
          cloth,black,6);
        fill('M-69 -94 L-61 -58 L-35 -62Z M-27 -101 L-7 -72 L-10 -90Z M55 -72 L67 -92 L49 -83Z','#ab96a1');
        const cracks='M-75 -86 L-43 -58 L-36 -76 L-14 -58 M55 -66 L72 -53 L88 -55 M-79 -49 L-63 -37 L-80 -24';
        line(cracks,9,'#ea3517');line(cracks,3.8,'#ffc23a');
        stroke('M-84 -28 Q-27 -63 90 -46 L96 -36 Q-17 -36 -79 -6Z',dark,black,5);
        line('M-74 -21 Q-19 -49 86 -40',4,'#ff7225');
        layer(18,-69,.1,()=>{
          stroke('M-33 -12 L0 -33 L33 -13 L31 11 L0 37 L-33 17Z','#862334',black,4.5);
          flare(0,-11,1.36)
        });
        stroke('M-83 -17 L-67 -29 L-44 -19 L-43 5 L-60 19 L-82 12Z',dark,ink,4);
        line('M-71 -11 L-56 -17 M-71 -1 L-56 -7 M-71 9 L-56 3',4,'#ffa425');break;
      case 'whale': // 云鲸 · whale pup beret with a waterspout and tail
        stroke('M-52 -49 Q-64 -87 -105 -84 Q-107 -60 -90 -47 Q-105 -43 -103 -20 Q-63 -14 -52 -49Z',band,black,5);
        line('M-95 -73 L-72 -53 L-94 -32',4,light);
        stroke('M-74 -47 C-26 -56 -28 -96 19 -97 Q79 -101 89 -55 Q101 -24 42 -26 Q-41 -21 -74 -47Z',
          wash(0,-91,0,-30,light,main,dark),black,5.8);
        stroke('M-46 -43 Q22 -26 89 -55 Q100 -29 52 -23 L-11 -19Z','#fffbe3',ink,4.3);
        line('M28 -32 L27 -24 M47 -37 L46 -26 M65 -42 L63 -29',3,'#cb9c6e');
        stroke('M-6 -52 Q-28 -62 -53 -24 Q-26 -16 -6 -52Z',band,ink,4.4);
        dot(52,-64,7,8,black);dot(54,-67,2.5,2.5,'white');
        stroke('M7 -91 Q-19 -101 -24 -110 Q-23 -127 -7 -118 L8 -103 Q22 -131 35 -118 Q43 -106 7 -91Z','#84fdff',ink,4);
        line('M-3 -103 L-11 -111 M21 -108 L28 -113',3,'#fff');
        dot(-62,-26,19,19,trim,ink,4);
        line('M-72 -29 H-51 M-62 -31 V-15 M-74 -23 Q-62 -8 -51 -23',3.3,dark);
        dot(-62,-37,4,4,null,dark,3);break;
      case 'tonic': // 绯绫 · coiled buns, a red sash and herbal medicine flask
        for(const side of [-1,1])layer(0,0,0,()=>{
          dot(54,-80,32,34,wash(43,-110,68,-60,gloss,lock,root),black,5);
          line('M29 -95 Q53 -107 70 -83 M34 -80 Q59 -95 78 -68',4,'#af789a');
          stroke('M28 -59 Q60 -68 80 -91 L86 -80 Q57 -51 35 -45Z',main,ink,4);
          dot(76,-76,6,6,trim,ink,2.4)
        },side,1);
        stroke('M-77 -40 Q-11 -74 77 -53 L76 -28 Q-2 -42 -75 -14Z',cloth,black,4.7);
        line('M-66 -27 Q-4 -50 66 -36',4.3,butter);
        for(const [x,y,a] of [[-73,-30,-.72],[-57,-27,.02],[-41,-33,.78]]){
          layer(x,y,a,()=>{
            stroke('M0 1 Q-22 -26 -2 -49 Q23 -33 0 1Z',trim,ink,4);
            line('M0 -3 L1 -32',3,'#21736a')
          })
        }
        elixir(-57,-27,1.13);
        blossom(53,-48,.74,'#ff8ca0');
        dot(31,-33,8,8,butter,ink,3);dot(31,-19,5,6,trim,ink,2.5);break;
      case 'shuttle': // 织光 · gilt loom shuttle and a train of star silk
        stroke('M-76 -21 L-66 -75 L-44 -62 L-13 -103 L10 -78 L41 -94 L60 -64 L81 -73 L75 -27 L29 -18 L7 -33 L-20 -26Z',
          cloth,black,5);
        for(const [path,col] of [['M-95 -68 Q-69 -20 70 -60',light],['M-92 -48 Q-60 -83 65 -42',trim],['M-84 -27 Q-22 -24 65 -70','#fff4ca']]){
          line(path,10,ink);line(path,4.8,col)
        }
        layer(-41,-63,-.78,()=>{
          stroke('M0 -72 Q31 -15 0 59 Q-30 -9 0 -72Z',
            wash(-19,-2,19,0,'#da6124','#fff9a1','#ffbc29'),black,4.8);
          stroke('M0 -41 Q13 -8 0 32 Q-13 -9 0 -41Z',dark,ink,3.2);
          for(let i=0;i<4;i++)layer(0,7*i-12,.25,()=>line('M-17 0 H16',6.4,i%2?main:light))
        });
        comet(21,-59,1.5);
        line('M-73 -32 L-77 17 M-88 -36 L-94 1',3.6,trim);
        comet(-77,19,.67);comet(-94,0,.44);
        star(65,-46);break;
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
        if(d.founder){
          line('M-77 -49 Q-57 -73 -25 -72 M18 -73 Q46 -74 69 -56',9,ink);
          line('M-77 -49 Q-57 -73 -25 -72 M18 -73 Q46 -74 69 -56',4.8,trim)
        }
        ribbon();star(-42,-37);star(39,-40);
        if(d.founder){
          stroke('M0 -60 L13 -44 L1 -26 L-12 -43Z','#62e8df',ink,3.5);
          line('M-6 -44 L-1 -51',2.5,'#edffff')
        }break;
      case 3: // forest ranger
        stroke('M-69 -32 Q-52 -100 0 -100 Q48 -97 63 -48Z',cloth,ink,5.7);
        stroke('M-57 -66 Q5 -84 59 -60 L64 -46 Q5 -66 -65 -44Z','#7c4127',ink,3.4);
        stroke('M-99 -56 Q-57 -34 22 -56 Q60 -67 96 -64 Q74 -33 -2 -29 L-82 -13Z',band,ink,5.2);
        line('M-81 -44 Q-44 -29 -12 -41 M41 -52 L78 -57',3.5,light);
        if(d.founder)layer(-51,-42,.03,()=>feather(0,0,-.09),.96);
        feather(-48,-42,-.62);rivet(-48,-40,6);
        if(d.founder)blossom(-52,-44,.62,'#f05038');break;
      case 4: // winged bow
        stroke('M-73 -18 Q-60 -77 -6 -77 Q43 -77 62 -46 Q13 -80 -20 -53 Q-58 -32 -66 -12Z',main,ink,3.6);
        layer(13,-12,.18,bow,1.36);
        if(d.founder){
          for(const [x,y] of [[-82,-88],[-63,-81],[-33,-68],[-25,-83]])dot(x,y,3.5,3.5,butter);
          star(-41,-83)
        }break;
      case 5: // pilot's hood and ear pads
        stroke('M-78 -6 Q-99 -81 -34 -89 Q58 -106 77 -37 L36 -38 Q0 -48 -42 -34 L-55 -5Z',cloth,ink,5);
        line('M-40 -47 Q-43 -64 -28 -83 M-36 -43 Q-39 -66 -23 -83',2.4,'#ffdf8b');
        dot(-65,0,25,29,'#ffb760',black,5);dot(-65,1,17,19,dark,ink,3);rivet(-65,1,7);
        lens(48,-47,-.05,.95);lens(-5,-48,-.05,1.02);
        if(d.founder){
          stroke('M-71 12 Q-95 2 -102 -34 Q-85 -23 -62 -23 Q-70 -8 -55 -3Z',wash(-94,-28,-77,1,'#fff8dd','#b1dce8','#5482a4'),black,4.2);
          line('M-91 -19 L-72 -9 M-82 -4 L-72 2',2.8,'#5c7893');rivet(-63,-2,7)
        }break;
      case 6: // pointed hood
        stroke('M-79 -19 L-82 -104 Q-54 -102 -27 -75 Q6 -82 32 -76 L67 -107 Q84 -72 75 -31 Q26 -62 -42 -32Z',cloth,ink,5.6);
        fill('M-70 -88 L-48 -71 L-65 -56Z M64 -91 L65 -62 L45 -71Z',trim);
        line('M-9 -56 L-2 -52 L5 -58 M-30 -59 L-29 -55 M24 -64 L23 -60',4,black);
        if(d.founder){
          line('M-35 -49 L-52 -44 M-34 -44 L-50 -36 M32 -52 L49 -49 M32 -47 L46 -42',3,ink);
          dot(-67,-18,12,11,'#ffd751',ink,3);line('M-71 -16 H-62 M-67 -15 V-9',2.6)
        }break;
      case 7: // baker
        stroke('M-71 -40 C-102 -54 -91 -102 -46 -92 C-25 -125 24 -115 43 -94 C77 -105 100 -63 68 -40Z',cloth,ink,5.4);
        line('M-51 -75 Q-49 -60 -40 -53 M40 -78 Q42 -62 29 -51',3.6,dark);
        ribbon();line('M-62 -33 Q-19 -44 36 -40',3.3,trim);
        if(d.founder){
          line('M-3 -65 Q-5 -83 3 -96 M23 -66 Q31 -75 29 -85',3,'#cd9860');
          stroke('M-49 -31 Q-66 -47 -53 -55 Q-43 -58 -39 -47 Q-29 -58 -22 -48 Q-17 -39 -43 -25Z','#ee4b3b',ink,3.6);
          line('M-52 -46 L-51 -49',3,butter)
        }break;
      case 8: // riveted hard hat
        stroke('M-79 -29 Q-69 -91 -6 -96 Q68 -100 72 -44Z',cloth,black,5.3);
        stroke('M-31 -42 Q-32 -78 -18 -98 L2 -101 Q-13 -73 -8 -46Z',light,ink,3.8);
        stroke('M-89 -32 Q-38 -54 72 -54 L92 -48 Q66 -31 -83 -16Z',band,ink,5);rivet(-67,-29,4);
        stroke('M3 -78 L33 -77 L29 -51 L17 -46 L6 -53Z',dark,ink,3);line('M11 -66 L26 -66 M18 -73 L18 -58',5,trim);
        if(d.founder){
          stroke('M-75 -35 L-58 -58 L-42 -52 L-41 -29Z',dark,ink,3.5);
          line('M-63 -38 L-54 -48',4,butter);rivet(-49,-34,4);
          line('M-76 -26 Q-2 -46 77 -43',3.4,'#fff7ba')
        }break;
      case 9: // fisher
        stroke('M-68 -46 Q-65 -87 -54 -89 Q15 -97 55 -83 L76 -39Z',cloth,black,5.4);
        ribbon();
        stroke('M-75 -46 Q0 -57 72 -43 L94 -20 Q37 -36 -93 -8Z',band,black,4.8);
        line('M-81 -19 Q-48 -37 54 -31',3.4,light);rivet(-46,-66,5);rivet(-24,-67,5);
        if(d.founder)layer(17,-60,-.04,()=>{
          stroke('M-12 0 L-28 -11 V11Z M-14 0 Q2 -26 27 0 Q4 22 -14 0Z','#ffab36',ink,3.6);
          dot(9,-2,3.2,3.2,ink);line('M-7 -2 L-5 6',3,butter)
        });break;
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
  function head(id,t,expression,phase){
    const d=uniform(id),sleep=expression==='sleep',chomp=expression==='eat'&&phase>.5,focused=expression==='dig'||expression==='build';
    if(d.hat==='wind'){
      layer(-32,43,(sleep?-.18:.07)+sin(t*5)*.09,()=>{
        stroke('M8 4 C-9 -1 -37 -38 -76 -24 L-61 -16 L-78 -2 Q-50 -14 -28 12 Q-45 9 -61 24 L-44 24 L-46 34 Q-9 40 8 15Z',
          wash(-24,-23,-39,37,'#ffbe5c','#fa4c28','#ab2143'),black,5);
        line('M-54 -17 L-47 -10 M-44 -17 L-36 -8 M-35 22 L-30 32',4,'#ffc857')
      });
      stroke('M-48 44 Q-9 53 36 45 L40 64 Q-5 77 -40 64Z',d.trim,ink,4.5);
      line('M-25 59 Q-1 66 28 57',4,'#ffb545')
    }
    if(d.hat==='wind'){
      stroke('M-62 -37 Q-85 -12 -65 8 L-74 25 L-56 23 L-60 35 Q-26 57 48 36 L63 -12 L20 -49Z',
        wash(-45,-25,-40,45,d.gloss,d.lock,d.root),black,5)
    }else sideLocks(d);
    stroke('M-54 -32 Q-17 -66 58 -39 Q70 -28 69 -2 C70 12 83 22 66 39 C48 65 -14 64 -38 42 L-56 17Z',wash(10,-16,20,56,d.shade,d.skin,d.chin),black,5.6);
    fill('M-41 -22 L67 -29 L69 -8 Q29 -18 10 0 L-15 8 L-27 25 L-44 13Z','#9a313128');
    dot(-44,17,15,16,d.skin,ink,4.4,-.32);
    line('M-51 15 Q-48 6 -39 16 Q-49 15 -42 24',2.5,'#a64d31');
    for(const side of [-1,1]){
      const x=side>0?55:8,y=14-side*2;
      layer(x,y,0,()=>{
        const wink=sleep||chomp||(t!==0&&(t+.4*(id%109)+.31)%4.43<.118);
        if(wink)line(sleep?'M-10 3 Q0 12 10 3':'M-10 3 Q-1 -9 10 3',4.6,black);
        else{
          dot(0,0,8.8,13.6,black);
          dot(.5,5,5.4,5,d.iris);
          dot(2,-5.4,3.7,3.9,'#fffefa');dot(-2.7,7.7,1.9,1.6,butter);
          if(d.cut===1||d.cut===4)line('M6 -9 Q11 -8 14 -13',3,black)
        }
        if(focused||d.hat==='drill')line('M-9 -11 L10 -17',4,ink);
        else line('M-8 -18 Q0 -23 9 -18',3.4,ink)
      },side,1);
      dot(x+side*10,y+15,side===1?8:12,6,'#ec6b4d8e',null,0,-.09);
    }
    if(d.extra===0)for(const [x,y] of [[-11,29],[-6,33],[-1,28],[62,25],[67,29]])dot(x,y,1.6,1.4,'#aa4628');
    line('M33 18 Q42 21 35 23',2.1,'#ba6239');
    if(sleep)dot(34,38,5.7,5,'#673429',ink,2);
    else if(chomp||d.cut===3||focused)line(focused?'M25 35 Q31 33 42 34':'M21 34 Q34 43 46 32',3.6);
    else {
      stroke('M17 33 Q30 38 47 30 Q41 46 30 45 Q20 45 17 33Z','#9a3832',ink,3);
      fill('M24 42 Q31 36 39 41 Q31 48 24 42Z','#ff8a65')
    }
    fringe(d);headwear(d);accessory(d)
  }
  // Long pieces swing behind the shoulders, fixed to the torso rather than the face.
  function mantle(d,t,walking){
    const sway=sin(t*(walking?9:4))*(walking ? .15 : .07);
    if(d.hat==='bat')layer(-36,-86,sway,()=>{
      stroke('M0 -8 Q-63 -56 -105 -21 Q-62 -18 -74 25 Q-32 15 -37 59 Q-17 33 -1 50Z',
        wash(-57,-24,-28,50,d.dark,d.main,d.trim),black,5);
      line('M-5 -3 Q-58 -26 -72 19 M-7 -2 Q-36 9 -36 51',4.6,d.light)
    });
    if(d.hat==='tonic')layer(-42,-105,sway,()=>{
      stroke('M15 3 Q-21 -20 -38 4 Q-71 44 -94 9 L-86 38 L-105 44 Q-66 70 -26 26 Q-23 54 -76 77 L-53 80 L-50 94 Q5 70 -1 23Z',
        wash(0,0,-42,82,d.light,d.main,d.dark),black,5);
      line('M-80 37 Q-53 40 -35 19 M-46 73 Q-14 58 -13 31',3,butter)
    });
    if(d.hat==='shuttle')layer(-24,-91,sway,()=>{
      stroke('M9 1 Q-30 28 -103 22 L-71 48 L-95 62 Q-36 70 10 32Z',
        wash(-82,18,-55,57,d.light,d.main,d.dark),black,4.8);
      line('M-75 56 Q-47 58 -20 40 M-84 30 Q-49 37 -26 26',4,d.trim);
      comet(-45,42,.55)
    });
    if(d.hat==='thunder')stormDrum(-71,-83,1.3)
  }
  function torso(id) {
    const d=uniform(id);
    stroke('M-46 -101 Q-36 -117 0 -117 Q32 -120 40 -97 L42 -61 L48 -42 Q27 -36 5 -39 Q-6 -34 -43 -40 L-42 -78Z',
      wash(-20,-109,7,-42,d.light,d.main,d.dark),black,6);
    if(d.hat==='thunder'){
      line('M-34 -95 L23 -48 M-10 -48 L36 -85',11,d.trim);
      stormDrum(14,-72,.8)
    }else if(d.hat==='hart'){
      stroke('M-28 -87 Q-5 -69 36 -87 L41 -44 L-27 -44Z','#ffde8b',ink,4);
      sunflower(14,-68,.78)
    }else if(d.hat==='bat'){
      stroke('M-29 -87 Q0 -99 12 -76 Q31 -98 46 -84 Q30 -82 31 -65 L14 -58 L-4 -65 Q-4 -83 -29 -87Z',d.dark,ink,3);
      stroke('M3 -83 L24 -83 L13 -64Z',d.trim,black,3)
    }else if(d.hat==='caldera'){
      stroke('M-29 -81 L-10 -92 L33 -91 L43 -70 L14 -51 L-11 -56Z',d.dark,ink,3.2);
      flare(13,-74,.81)
    }else if(d.hat==='whale'){
      stroke('M-14 -96 Q20 -75 33 -97 L40 -47 L-9 -46Z','#fff4d9',ink,4);
      line('M-11 -75 Q3 -62 16 -74 Q29 -62 36 -72 M-9 -61 Q1 -51 16 -63 Q26 -51 37 -61',5,d.main)
    }else if(d.hat==='tonic'){
      stroke('M-8 -93 H33 L41 -41 H-17Z','#fff0c9',ink,4);
      line('M-7 -83 L33 -60 M30 -86 L-8 -59',7,d.trim);elixir(15,-71,.7)
    }else if(d.hat==='shuttle'){
      line('M-25 -90 L11 -58 L35 -86 M-31 -78 L5 -51 L33 -76',5,d.trim);
      comet(14,-72,.81)
    }else if(d.hat==='moon'){
      stroke('M-43 -108 Q-26 -94 17 -85 L42 -99 L47 -48 Q20 -39 6 -48 Q-26 -35 -53 -42Z',
        wash(-26,-97,-12,-39,d.dark,d.main,d.dark),black,4.5);
      line('M-41 -94 L4 -69 L3 -51 M6 -69 L35 -89 M-33 -83 L-12 -53',3,d.trim);
      stroke('M6 -92 L12 -80 L24 -75 L12 -69 L6 -56 L0 -69 L-12 -75 L0 -80Z',d.trim,ink,3);
      dot(5,-77,3,3,butter)
    }else if(d.hat==='toque'||d.hat==='lily'||d.hat==='chili'){
      stroke('M-25 -105 Q-3 -93 34 -106 L40 -38 Q8 -30 -30 -38Z',wash(0,-102,0,-36,'#efbe72','#fffbe5','#ffdb92'),ink,4.5);
      for(const x of [-5,22])for(const y of [-81,-67])dot(x,y,3.9,4,d.dark);
      stroke('M3 -93 L-13 -69 L1 -72 L10 -59 L17 -89Z',d.trim,ink,3)
    }else if(id%4===3){
      line('M-27 -88 L-25 -46 M-9 -88 L-9 -46 M15 -85 L15 -45 M34 -86 L34 -47 M-36 -76 L39 -76 M-40 -60 L40 -62',4,d.dark);
      stroke('M-16 -96 L-6 -93 L-4 -42 L-15 -43Z M22 -94 L33 -94 L30 -43 L19 -45Z','#774629',ink,3)
    }else{
      const apron=id%4===2&&d.hat!=='quartz'&&d.hat!=='frost';
      stroke('M-25 -106 Q-2 -98 1 -78 L24 -78 L24 -98 L35 -98 L36 -73 L41 -47 Q3 -38 -20 -45 L-14 -76 Q-19 -93 -29 -96Z',
        apron?'#fff8d6':d.dark,ink,3.9);
      stroke('M-6 -67 L30 -68 L28 -54 Q11 -44 -5 -55Z',id%4===2?'#ebac51':d.main,ink,3);
      line('M0 -62 L25 -63',2,d.light);rivet(-5,-75);rivet(29,-75);
      if(apron)line('M5 -57 L11 -54 L17 -59',2.5,'#c45130')
    }
    stroke('M-43 -55 Q-12 -48 42 -54 L44 -43 Q6 -37 -44 -44Z','#7b3d22',ink,3.5);
    stroke('M9 -54 L29 -56 L30 -41 L9 -40Z','#ffad3b',ink,3.5);line('M15 -48 L24 -48',3);
    stroke('M-35 -112 Q1 -99 41 -111 L40 -96 L10 -84 Q-15 -88 -36 -101Z',d.trim,black,4.4);
    line('M-23 -101 Q-2 -91 19 -96',2.4,butter);
    if(d.hat==='drill'){
      stroke('M-35 -94 L-26 -100 L41 -60 L33 -48Z','#713934',ink,3.6);
      for(let i=0;i<3;i++)layer(-13+14*i,-86+8*i,.46,()=>{
        stroke('M-6 -13 H6 V11 H-6Z','#ffc134',ink,3.6);line('M-5 -6 H5',4,'#f24025')
      })
    }
    if(d.hat==='square'){
      stroke('M-12 -86 V-59 H33 V-69 H-3 V-86Z',d.trim,ink,3.5);
      line('M5 -68 V-64 M15 -68 V-64 M25 -68 V-64',2.7)
    }
    if(d.hat==='pod')blossom(13,-73,.54,'#ff8d32');
    if(d.hat==='wind'){
      dot(14,-74,14,14,'#ffcd60',ink,3.6);
      stroke('M8 -63 L13 -84 L21 -67Z',d.dark,ink,2)
    }
    if(d.hat==='quartz')gem(14,-58,-.12,.61);
    if(d.hat==='cog')gearWheel(18,-69,.55);
    if(d.hat==='frost')snowflake(12,-69,.77);
    if(d.hat==='sun')gearWheel(13,-69,.73);
    if(d.hat==='lily')lilyBell(12,-78,.08,.73);
    if(d.hat==='garden'){
      stroke('M10 -77 Q-22 -55 -23 -90 Q-5 -92 10 -77 Q11 -94 39 -95 Q40 -69 10 -77Z',d.light,ink,3);
      blossom(10,-80,.62,'#ff7296')
    }
    if(d.hat==='morel'){
      stroke('M-42 -97 Q2 -71 44 -103 L42 -78 L10 -82 L-26 -61Z','#348c69',ink,3.6);
      sporeBell(10,-77,1)
    }
    if(d.hat==='chili')pepper(12,-75,-.39,.87);
    if(d.hat==='pulse'){
      stroke('M-13 -89 H45 V-56 H-13Z',d.dark,ink,4);
      soundWave(14,-72,.82)
    }
    if(d.hat==='diver'){
      line('M-27 -66 Q-73 -68 -62 -115',14,black);
      line('M-27 -66 Q-73 -68 -62 -115',8,d.main);
      gauge(18,-73,.89)
    }
    if(d.hat==='fossil'){
      stroke('M-29 -93 L32 -50 L45 -60 L-21 -103Z',d.dark,ink,3.4);
      stroke('M-2 -85 L28 -78 Q6 -71 4 -54 Q-6 -64 -2 -85Z',butter,ink,3.4);
      dot(7,-83,5,5,d.trim,ink,2.8)
    }
    if(d.hat==='origami')paperCrane(17,-72,.86);
    stroke('M-63 -83 L-36 -84 L-35 -48 Q-47 -38 -65 -47Z','#8f482b',ink,5);
    stroke('M-65 -85 L-36 -87 L-37 -69 L-52 -64 L-66 -71Z','#c97835',ink,3.5);rivet(-53,-68,4);
    if(d.hat==='coil'){
      stroke('M-75 -106 H-40 V-50 H-75Z',d.dark,ink,4);
      for(let i=0;i<3;i++)layer(-57,-62-i*14,0,()=>line('M-10 0 H10',7,i===2?butter:d.trim));
      stroke('M19 -86 L0 -64 H12 L9 -48 L29 -72 H17Z','#fff56a',ink,2.8)
    }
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
    if(type===0)return LaserArt.emitter(g);
    if(type===4){ // brass telescope
      stroke('M-33 -9 L-11 -9 L14 -12 L14 -15 L57 -16 L57 -20 L88 -20 L88 20 L57 20 L57 16 L14 15 L14 12 L-11 9 L-33 9Z',
        wash(6,-16,6,18,'#fffaa6','#e89831','#8c3f29'),black,4.7);
      stroke('M15 -15 H52 V15 H15Z','#3d4173',ink,3.4);line('M19 -8 L47 -8',3,'#a4c6ff');
      dot(88,0,7,21,'#63f7ff',black,4);
      return
    }
    stroke('M-25 -5 L87 -6 L88 6 L-25 6 Q-32 3 -25 -5Z',
      wash(0,-6,0,6,'#f7be6d','#aa5222','#753920'),ink,4.3);
    line('M24 -2 L66 -3',2.4,'#ffdb87');
    if(type===5){ // carved serving spoon
      dot(81,0,28,21,wash(77,-20,80,19,'#fff1a9','#eda447','#a54623'),black,4.6);
      dot(84,0,17,12,'#a84b29',ink,2.9);
      line('M73 6 Q81 14 95 6',2.8,'#ffbb72');return
    }
    const steel=wash(72,-24,96,25,'#f6f6da','#81a1ac','#3c536c','#d8eee0');
    if(type===1){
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
  function arm(id,x,y,back,tool,angle,shot=null) {
    const d=uniform(id),u=back?27:-26,v=-85;
    const reach=Math.hypot(x-u,y-v),dir=Math.atan2(y-v,x-u);
    layer(u,v,dir,()=>{
      stroke('M-8 -13 Q3 -20 24 -7 L42 -11 L51 9 Q18 23 -6 13 Q-20 2 -8 -13Z',
        back?d.dark:wash(4,-12,4,18,d.light,d.main,d.dark),black,4.5);
      line('M-6 -7 Q7 -11 15 -5 M23 0 L20 8',2.2,d.light);
      stroke('M36 -11 L47 -14 L53 9 L41 14Z',id%4===2?'#ffeac0':'#eba848',ink,3.2)
    },Math.max(.4,reach/56),id%4===3?1.18:1);
    layer(x,y,0,()=>{
      if(shot)layer(0,0,angle,()=>LaserArt.emitter(g,shot));
      else if(tool==='snack')snack();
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
  function pose(id,t,moving,job,p,shot){
    const sleep=job==='sleep',climb=job==='climb',eat=job==='eat',collect=job==='gather';
    const work=job==='dig'||job==='build';
    const walk=!climb&&!sleep&&(job==='walk'||moving&&!work&&!collect&&!eat);
    const step=climb?p*tau:t*12.4+(id%211)*1.1,cycle=sin(step),lift=cos(step),breath=sin(t*3.8+id%211);
    const swing=(ease(p/.28)-ease((p-.27)/.34)),strike=ease((p-.29)/.29)-ease((p-.63)/.37);
    const bend=sleep?27:collect?20+8*sin(p*tau):shot?3:work?strike*8:0;
    const tilt=sleep?.19:climb?-.055:walk?.13:shot?.045:work?.07+strike*.21:collect?.18+.06*sin(p*tau):.013;
    const bob=walk?-Math.abs(lift)*7:climb?cycle*4:1.55*breath;
    if(!climb){dot(0,-2,52,8,'#24192256');dot(0,-1,33,4,'#21162a51')}
    for(const side of [1,-1]){
      const dx=side*(walk?24*cycle:shot?6:0),h=climb?19+17*side*cycle:walk?Math.max(0,lift*side)*13:0;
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
      mantle(uniform(id),t,walk);
      if(!work&&!collect)layer(-47,-61,-2.05,()=>gear(uniform(id).tool??id%4),.92);
      if(climb)arm(id,70,-113+cycle*46,true,null,0);
      else if(eat)arm(id,44,-87,true,null,0);
      else if(walk)arm(id,39-cycle*21,-57,true,null,0);
      else if(shot)arm(id,shot.x+17,shot.y+12,true,null,0);
      else if(!sleep)arm(id,43,-57,true,null,0);
      layer(0,0,0,()=>torso(id),id%4===3?1.19:1,1);
      const nod=sleep?.44+.034*breath:collect?.135:shot?shot.angle*.10:work?.05*strike:walk?lift*.05:.021*breath;
      layer(sleep?8:1,-166+(sleep?16:0)+2*breath,nod,()=>head(id,t,job,p));
      if(shot)return;
      if(job==='build'){
        arm(id,45+35*swing+32*strike,-68-30*swing-11*strike,false,1,-.50-.49*swing+.52*strike)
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
    // The shot is expressed at the feet, independent of the breathing torso.
    if(shot)arm(id,shot.x,shot.y,false,null,shot.angle,shot);
    if(sleep)zzz(t)
  }
  const pickId=n=>Number.isFinite(+n)?Math.max(0,Math.floor(+n)):0;
  function actor(ctx,id,x,y,t=0,dir=1,move=false,job='idle',phase=0,shot=null) {
    g=ctx;g.save();g.translate(x,y);g.scale(dir<0?-.1:.1,.1);g.lineJoin=g.lineCap='round';
    pose(pickId(id),t,!!move,job,clamp(phase||0),shot);
    g.restore();g=null
  }
  function portrait(ctx,id,x,y,size){
    g=ctx;g.save();g.translate(x,y);g.lineJoin=g.lineCap='round';
    const n=pickId(id),s=size/(n===2||n===3?234:222);
    g.scale(s,s);
    const xOffset=uniform(n).hat===13?12:3;
    layer(xOffset,n<designs.length?24:17,0,()=>head(n,0,'idle',0));
    g.restore();g=null
  }
  window.CrewArt={actor,portrait};
})();
