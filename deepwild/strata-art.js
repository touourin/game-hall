// Cutaway specimens for the field guide. Colours follow the veins in landscape.js
// and the exposed rocks and crystals in structures.js. No world state is needed.
const StrataArt=(()=>{
  'use strict';
  const ink='#291c29',cream='#fff3d1',paths=new Map();
  function path(d){
    if(typeof d!=='string')return d;
    if(!paths.has(d))paths.set(d,new Path2D(d));
    return paths.get(d);
  }
  function draw(c,key,time=0){
    c.save();
    // Artwork is inked at 100 units within the guide's 200-unit view box.
    c.scale(2,2);
    c.lineJoin=c.lineCap='round';
    function line(d,color,width=1.4){
      c.strokeStyle=color;c.lineWidth=width;c.stroke(path(d));
    }
    function paint(d,color,width=0,edge=ink){
      c.fillStyle=color;c.fill(path(d));
      if(width)line(d,edge,width);
    }
    function oval(x,y,rx,ry,...style){
      const d=new Path2D();
      d.ellipse(x,y,rx,ry,0,0,Math.PI*2);paint(d,...style);
    }
    function slab(x,y,w,h,r,...style){
      const d=new Path2D();
      d.roundRect(x,y,w,h,r);paint(d,...style);
    }
    function wash(y,end,...colors){
      const g=c.createLinearGradient(0,y,0,end);
      colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));
      return g;
    }
    function local(x,y,angle,size,fn){
      c.save();c.translate(x,y);c.rotate(angle);c.scale(size,size);fn();c.restore();
    }
    function glint(x,y,r,color=cream){
      local(x,y,.11,r*(.91+.09*Math.cos(time*3+x)),()=>{
        paint('M0 -1Q.11 -.08 .78 0Q.11 .09 0 1Q-.11 .09 -.78 0Q-.11 -.08 0 -1Z',color);
      });
    }

    function soil(turf){
      paint('M10 41Q6 30 17 26L36 15Q47 11 58 16L81 20Q94 22 91 38L87 62Q89 72 79 75L62 85Q54 91 44 86L20 80Q10 79 12 67Z',wash(22,91,'#e89950','#a95432','#593032'),3.5);
      paint('M12 44L39 49L59 46L83 35L84 55L69 54Q66 65 56 62L35 65L27 60L15 60Z','#bf6f40');
      paint('M11 33Q18 22 43 16L80 22Q89 24 87 31L60 45Q49 49 17 39Z','#e69552');
      paint('M86 32L87 50L84 68L60 83L65 66L59 57L62 46Z','#55283182');
      line('M14 40Q20 45 28 42L40 47L45 46M14 63L29 67L39 65L41 70M55 85L62 72L75 67M84 48L76 51L72 58','#703636',1.8);
      line('M13 34L15 30L32 21M43 17L51 18M18 48L26 49M33 70L38 69','#ffd68a',2.1);
      for(const [x,y,r] of [[21,56,3],[31,29,4],[46,36,2],[51,57,5],[65,26,3],[74,43,2],[77,62,3],[27,74,2],[46,78,2]]){
        oval(x,y,r,r*.83,'#773839',.9,'#542b2a');
        oval(x-.5,y-.7,r*.8,r*.43,'#ecab6c');
      }
      if(!turf)return;
      line('M30 47L35 55L33 63M35 55L40 58M63 50L66 58L62 67','#47282b',2);
      paint('M10 26L34 16Q46 11 57 15L86 21Q97 27 90 38L83 40Q77 53 69 47Q65 56 59 54L56 60Q50 62 47 54Q40 59 34 50L23 49Q18 53 15 45Q4 46 8 35Z',wash(20,59,'#eada51','#84ae32','#355535'),2.8);
      paint('M10 32L28 22L41 17L74 23L89 26L59 43L36 42L16 36Z','#bbd746');
      for(const [x,y,s] of [[18,35,.9],[29,29,.7],[46,27,1.2],[66,33,.8],[81,27,1],[50,45,.8]]){
        local(x,y,-.1,s,()=>{
          paint('M-7 0Q-8 -7 -12 -10Q-5 -10 -2 -5L1 -15Q5 -11 4 -6L10 -10L6 0',wash(-13,1,'#f4eb72','#77b82f'),1.6,'#405222');
          line('M0 -3L1 -9','#ffffac',1.5);
        });
      }
      line('M18 39L26 41M38 45L43 46M69 39L73 36','#e9f57e',2.4);
      for(const [x,y] of [[30,35],[59,21],[76,33]]){
        for(let i=0;i<5;i++)oval(x+2.9*Math.cos(i*1.257),y+2.9*Math.sin(i*1.257),2,2,cream);
        oval(x,y,2,2,'#fe9b21');
      }
    }

    function rock(){
      paint('M8 58L15 32L37 14L62 12L85 28L92 54L86 72L60 88L24 80L14 74Z',wash(14,86,'#d4c0ab','#978c8b','#655d70'),3.6);
      paint('M10 58L17 33L38 16L61 14L49 30L26 39Z','#e7d7b9');
      paint('M26 39L49 30L66 40L48 62L22 68L13 58Z','#c4b8ae');
      paint('M49 30L61 14L83 29L67 42Z','#a59a96');
      paint('M60 86L68 62L65 41L84 30L90 55L84 71Z',wash(34,86,'#867d82','#40394c'));
      paint('M25 79L21 67L48 62L66 42L57 67L59 86Z','#82777e');
      line('M12 56L26 39L48 31L61 15M49 31L54 41L48 45L48 51M16 74L22 67L35 65M58 85L67 64L79 58L81 51M72 61L74 67','#584958',1.7);
      line('M17 37L20 31L38 17L46 17M29 42L45 36M59 68L61 62M69 43L81 34',cream,2);
      line('M24 73L27 69M29 74L33 69M75 73L82 64M79 73L83 68M66 24L69 22M70 26L72 24','#493849',1.2);
    }
    function seam([deep,mid,lit,spec],nodes){
      rock();
      paint('M10 64L23 56L32 55L42 43L54 42L68 31L77 33L83 29L79 37L72 36L55 50L46 50L33 61L23 61Z',deep);
      paint('M34 51L33 35L42 22L38 36L45 50ZM49 53L56 49L65 67L55 83L58 68Z',deep);
      line('M19 60L29 57L45 46L56 46L70 34L76 35M55 54L61 69L57 77M38 49L36 35L39 30',mid,1.7);
      for(const [x,y,size,angle] of nodes)local(x,y,angle,size,()=>{
        paint('M-15 6L-12 -6L-5 -13L7 -14L15 -4L13 8L2 15L-10 12Z',wash(-11,9,lit,mid,deep),2.7);
        paint('M-14 4L-11 -6L-5 -12L6 -13L1 -4Z',lit);
        paint('M1 -4L6 -13L14 -4L10 1Z',mid);
        paint('M-12 5L1 -4L10 1L0 8Z',mid);
        paint('M-9 11L0 8L10 1L12 7L2 13Z',deep);
        line('M-11 -3L-5 -10L3 -11M-6 2L0 -2',spec,2.3);
        line('M-5 10L1 12L9 7',lit,1.2);
      });
    }
    function basalt(){
      for(const [x,y,h] of [[51,10,52],[25,32,33],[75,28,39],[48,46,32]])local(x,y,0,1,()=>{
        local(0,8,0,1,()=>{
          c.scale(1,h/32);
          paint('M-16 0L16 0L15 28L9 33L-3 36L-16 31Z',wash(0,36,'#726378','#453b53','#312d48'),2.8);
          paint('M-15 4L-2 9L-3 34L-15 30Z',wash(7,34,'#968799','#6e607b'));
          line('M-12 10L-12 28M-8 13L-8 19M-1 9L-2 28','#cbb0ad',1.4);
          line('M2 25L11 21L15 15M8 22L6 27M-14 18L-9 20L-7 24','#37283b',1.5);
        });
        paint('M-16 7L-5 0L9 1L16 8L11 14L-2 18L-16 12Z',wash(1,17,'#b6a3a5','#655d77'),2.4);
        line('M-12 7L-5 3L7 4M-11 11L-4 13','#f8d4b3',1.6);
      });
    }
    function bedrock(){
      for(const [x,y,a,s] of [[9,62,-.05,1],[13,42,.02,.96],[8,27,-.04,1],[16,13,.03,.85]])local(x,y,a,s,()=>{
        paint('M0 16L5 5L23 0L65 2L79 8L82 21L64 28L8 26Z',wash(1,26,'#a58381','#675261','#30263d'),3);
        paint('M3 15L8 6L24 2L64 4L76 8L53 15L35 12L19 15Z','#927780');
        paint('M58 25L65 13L77 9L80 20L63 26Z','#342a40');
        line('M4 16L23 18L33 15L51 18L64 15M40 16L45 23M13 20L26 21','#392839',1.7);
        line('M9 9L25 5L44 6M35 12L53 14L61 12M14 23L18 23','#e6b48f',1.7);
      });
    }
    function boulder(){
      for(const [x,y,s,a] of [[49,47,1.04,.02],[25,67,.49,-.25],[72,68,.57,.22]])local(x,y,a,s,()=>{
        paint('M-36 12L-28 -14L-14 -27L8 -29L26 -17L36 8L30 22L-21 25Z',wash(-27,25,'#e6cfae','#9e94a0','#454764'),3.6);
        paint('M-33 10L-26 -14L-13 -25L7 -27L-6 -13L-21 -10Z','#eadcc4');
        paint('M3 22L18 6L24 -16L34 8L29 20Z','#454158');
        paint('M-20 -9L-7 -12L9 9L-22 14Z','#b8afb0');
        line('M-28 -6L-22 -15L-12 -23L-3 -24M-18 -7L-9 -9',cream,2);
        line('M-5 -12L-9 -6L-4 -2L-6 3M-8 -5L-15 -4M22 7L26 1M24 10L28 4','#564457',1.7);
      });
    }
    function crystals(){
      for(const [x,y,a,s,violet] of [[41,78,-.45,.9,true],[59,73,.52,.93],[51,84,-.08,1.18],[40,82,-.71,.6],[62,84,.32,.61,true]]){
        local(x,y,a,s,()=>{
          const [tip,lit,mid,shade]=violet?['#fde1ff','#e990ff','#9652c5','#472961']:['#deffef','#55f4de','#1ab4c8','#165287'];
          paint('M-12 -40L0 -61L12 -41L10 -7L0 0L-11 -6Z',wash(-60,0,tip,lit,mid,shade),3);
          paint('M-10 -41L0 -58L2 -36Z',tip);
          paint('M2 -36L11 -41L9 -8L1 -2Z',shade);
          paint('M2 -36L11 -41L3 -24L0 -2Z',mid);
          paint('M-10 -30L1 -35L0 -26L-9 -20Z','#ffffff77');
          line('M-8 -39L-7 -20M1 -56L6 -46M0 -35L0 -24','#fffefa',1.8);
        });
      }
      for(const [x,y,r] of [[20,79,8],[32,81,11],[50,85,9],[62,84,6],[75,81,12]]){
        local(x,y,-.1,r/10,()=>{
          paint('M-10 2L-5 -6L2 -8L10 -2L8 4L-7 6Z',wash(-7,7,'#9e9194','#44374a'),2.4);
          line('M-6 0L-3 -4L2 -5','#cfeee1',1.5);
        });
      }
      glint(36,25,8,'#e3fffe');glint(78,46,5,'#e3fffe');
    }
    function ice(){
      const d='M10 29L36 12L75 14L90 25L89 66L69 87L25 86L10 75Z';
      paint(d,wash(14,86,'#eeffff','#7fdcf2','#498bc9'),3.4);
      paint('M12 29L36 14L74 16L88 25L66 37L27 36Z','#dafcff');
      paint('M66 37L88 25L87 65L68 84Z',wash(26,88,'#72d9ee','#365caa'));
      paint('M12 37L24 42L28 84L13 74Z','#3576bc82');
      paint('M28 36L41 37L14 66L14 53ZM54 37L64 37L26 78L23 70Z','#eaffff80');
      line('M42 16L36 20L48 23L50 31L55 35L46 52L51 60L42 75M46 52L34 55L30 62M49 61L57 64M88 51L78 61L80 67','#2069a6',1.8);
      line('M39 19L50 22L52 30L57 35L48 52L53 60L44 74M13 32L28 38L44 38M61 39L66 39L84 28M68 42L69 72','#efffff',2.2);
      for(const [x,y,r] of [[19,65,3],[24,59,1.7],[58,74,3.5],[61,65,1.5],[78,47,2]])
        oval(x,y,r,r,'#4797c699',1.3,'#d4ffff');
      glint(29,35,9,'#fff');glint(65,57,5,'#fff');
    }
    function wall(){
      slab(9,14,82,72,5,'#563a3b',3.4);
      for(let i=0;i<3;i++){
        const split=i===1?35:52;
        for(const [x,w] of [[9,split-9],[split,91-split]]){
          const y=14+i*24;
          slab(x,y,w,24,4,wash(y,y+24,'#efc48a','#ba8866','#9b735f','#624039'),2.8);
          local(x,y,0,1,()=>{
            line('M4 9L6 5L17 4',cream,2);
            line('M5 18L12 19L18 17M14 14L17 11M19 14L21 12','#754d43',1.3);
          });
          slab(x+6,y+17,w-10,3,1.4,'#69433f');
          slab(x+6,y+4,w-10,1.7,.8,'#ffe4ad');
        }
      }
    }
    function insulated(){
      slab(10,10,80,80,8,wash(10,90,'#738492','#142636'),3.2);
      slab(14,24,72,52,3,wash(23,77,'#144359','#6ed6cf','#43a4af','#164b65'),2.5);
      for(const y of [38,54])local(14,y,0,1,()=>{
        line('M1 16L18 0L36 16L54 0L71 16','#154860',3.8);
        line('M2 13L18 -3L36 13L54 -3L70 13','#c0ffea',1.8);
      });
      for(const y of [10,70]){
        slab(10,y,80,20,5,wash(y,y+20,'#f8ffeb','#94b0bc','#53607a'),2.9);
        slab(30,y+4,40,2,1,'#eafff4');
        for(const x of [21,79]){
          oval(x,y+10,4.8,4.8,wash(y+5,y+15,'#fff6af','#fdab3f','#b55934'),1.9);
          oval(x-1.1,y+8.5,1.6,1.2,cream);
        }
      }
    }

    switch(String(key)){
      case '1':soil(false);break;
      case '2':rock();break;
      case '3':
        seam(['#111020','#262338','#57617a','#b4c5da'],[[31,57,1,-.6],[49,41,.98,.2],[61,60,.8,-.35],[69,32,.6,.41],[28,40,.5,0]]);
        break;
      case '4':
        seam(['#67272a','#ce5632','#ff9b4e','#ffe3a1'],[[30,60,.68,.3],[42,37,.57,-.4],[72,34,.7,.18],[51,51,1.04,-.18],[60,71,.43,.6]]);
        glint(42,41,7);break;
      case '5':
        seam(['#123859','#1c99aa','#4ce5de','#ddfff7'],[[28,57,.75,-.4],[62,35,.89,.4],[46,46,.97,.1],[62,64,.74,-.54]]);
        glint(58,27,7,'#efffff');break;
      case '6':basalt();break;
      case '7':bedrock();break;
      case '8':
        seam(['#913a26','#ef901c','#ffcf32','#fffbc9'],[[26,60,.58,.2],[40,38,.77,.47],[54,60,.86,.4],[66,41,.94,-.35],[39,56,.42,.12]]);
        glint(58,31,9);glint(35,56,5);break;
      case '9':wall();break;
      case '10':soil(true);break;
      case '11':ice();break;
      case 'insulated':insulated();break;
      case 'boulder':boulder();break;
      case 'crystal':crystals();break;
    }
    c.restore();
  }
  return {draw};
})();
