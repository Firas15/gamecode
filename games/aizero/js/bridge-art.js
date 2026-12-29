/* Пиксельный город. Координаты в пикселях мира, ось y направлена вниз.
   Статичные планы города рисуются один раз при смене пролёта. */
(function () {
  'use strict';

  const ink = '#09132f', steel = '#233963', ice = '#bafaff', cyan = '#30edff',
    gold = '#ffdf50', coral = '#ff6680', mint = '#69ffb7';
  const skies = [
    ['#251967','#7a48b6','#ef7ca7','#ffb478','#ffdc91','#925585','#563974','#30295d','#ffac96'],
    ['#091346','#21378b','#297abd','#42c1cd','#adffe7','#35649c','#263e80','#16285c','#65fbef'],
    ['#211458','#993f99','#ff756c','#ffa655','#fff595','#ac5071','#743764','#361e54','#ffc05b'],
  ];
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const sin = Math.sin, round = Math.round;

  function create(canvas) {
    let g, view, theme, far, near, skyline, sky, time, motion;
    const screen = canvas.getContext('2d', {alpha:false});
    function rect(x,y,w,h,c) {
      g.fillStyle = c;
      g.fillRect(round(x), round(y), round(w), round(h));
    }
    function line(x,y,a,b,c,n=1) {
      const len = Math.ceil(Math.max(Math.abs(a-x),Math.abs(b-y))) || 1;
      for (let i=0; i<=len; i++) rect(x+(a-x)*i/len,y+(b-y)*i/len,n,n,c);
    }
    function disc(x,y,r,c) {
      for (let j=-r; j<=r; j++) {
        const w = Math.floor(Math.sqrt(r*r-j*j));
        rect(x-w,y+j,2*w+1,1,c);
      }
    }
    function glow(x,y,r,col) {
      const grad = g.createRadialGradient(x,y,0,x,y,r);
      grad.addColorStop(0,col); grad.addColorStop(1,col.slice(0,7)+'00');
      rect(x-r,y-r,2*r,2*r,grad);
    }
    function box(x,y,w,h,c,edge=ink) {
      rect(x+2,y,w-4,h,edge); rect(x,y+2,w,h-4,edge);
      rect(x+2,y+2,w-4,h-4,c);
    }
    function type(str,x,y,color,size=8) {
      g.fillStyle = color;
      g.font = size + 'px "Press Start 2P",monospace';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(str,round(x),round(y)+1);
    }
    function fruit(item,x,y,unit) {
      const sp = AIZScanner.sprite(item.sprite || item.kind);
      g.save();
      g.translate(round(x),round(y)); g.scale(unit,unit);
      for (const [i,j,c] of sp.px.concat(sp.extra)) rect(i-8,j-8,1,1,c);
      g.restore();
    }
    function layer(w,h,draw) {
      const c = document.createElement('canvas');
      c.width=w; c.height=h;
      g=c.getContext('2d'); draw();
      return c;
    }
    function build(index) {
      theme=index;
      let seed=25+index;
      const rand = n => { seed=(seed*16807)%2147483647; return Math.floor(seed/2147483647*n); };
      const p=skies[index];
      sky=layer(1000,320,()=>{
        const grad=g.createLinearGradient(0,0,0,216);
        p.slice(0,5).forEach((col,i)=>grad.addColorStop(i/4,col));
        rect(0,0,1000,320,grad);
        for (let i=0;i<320;i++) {
          const x=rand(1000), y=rand(123);
          rect(x,y,1,1,'#ffecffad');
          if (i%15===0) { rect(x-1,y,3,1,'#fff5ffb0'); rect(x,y-2,1,5,'#fff5ff90'); }
        }
        for (let i=0;i<45;i++) {
          const x=rand(1040)-70, y=57+rand(118);
          for (let j=0;j<5;j++) rect(x+rand(60), y+rand(8),15+rand(57),1+rand(3),'#fff3ff21');
        }
      });
      const city = (level,base,spread,color) => layer(1190,320,()=>{
        for (let x=0;x<1190;) {
          const w=12+rand(20+level*9), y=base-rand(spread);
          rect(x,y,w,320-y,color);
          rect(x+3,y-4,w-8,6,color);
          rect(x+w-3,y+1,3,320-y,'#1b10412b');
          rect(x,y,1,320-y,'#ffa77861');
          if (rand(3)===0) {
            const h=12+rand(23);
            rect(x+6,y-h,1,h,color); rect(x+5,y-h,3,2,p[8]);
            rect(x+4,y-8,5,8,color);
          }
          if (w>28) {
            rect(x+5,y-12,9,10,color); rect(x+1,y+4,w-2,1,'#fff9ce48');
            rect(x+1,y+6,w-2,1,'#fff9ce26');
          }
          const windows = rand(3);
          for (let j=y+10;j<310;j+=6) for (let i=x+3;i<x+w-4;i+=5) {
            if (rand(4)) rect(i,j,windows ? 2 : 3,windows===1 ? 3 : 1,rand(6) ? '#fbbef32b' : p[8]+'bd');
          }
          if (level && w>27 && rand(3)===0) {
            rect(x+w-9,y+8,4,36,color); rect(x+w-8,y+9,2,32,p[8]);
          }
          x+=w+rand(8);
        }
      });
      far=city(0,205,61,p[5]); skyline=city(1,238,79,p[6]); near=city(2,289,89,p[7]);
    }
    function background(cam) {
      const p=skies[theme], t=motion;
      g.drawImage(sky,-round(cam*.04),0);
      const sun=round(view*.68+(480-view/2-cam)*.08);
      glow(sun,110,130,p[4]+'aa');
      disc(sun,110,38,p[4]); disc(sun,109,35,theme===1?'#e1fff9':'#fff4bf');
      if (theme===1) {
        disc(sun-16,92,7,'#c7faeb'); disc(sun+19,117,6,'#c7faeb'); disc(sun+11,127,3,'#c7faeb');
      } else {
        for(let i=0;i<5;i++) rect(sun-39,113+i*8,79,i+1,p[3]);
      }
      for(let i=0;i<7;i++) {
        const x=((i*189+t*4)%1323)-150-cam*.1, y=75+(i*31)%81;
        for(let j=0;j<5;j++) rect(x+j*7,y+j*2,50+sin(i+j)*36,2,p[8]+'85');
      }
      // Силуэты перелётных птиц.
      for(let i=0;i<6;i++) {
        const x=view+70-(t*12+cam*.18)%(view+190)-i*11, y=61+Math.abs(3-i)*5+sin(i+t)*3;
        const wing=round(sin(t*6+i)*2);
        line(x-3,y-wing,x,y,p[6]); line(x+3,y-wing,x,y,p[6]);
      }
      g.drawImage(far,-round(cam*.16),0);
      g.drawImage(skyline,-round(cam*.31),0);
      // Поезд на дальней эстакаде.
      const rail=193;
      for(let i=-1;i<10;i++) rect(i*118-round(cam*.39)%118,rail,5,130,p[7]);
      rect(0,rail,view,4,p[7]); rect(0,rail+6,view,1,p[7]);
      for(let i=0;i<4;i++) {
        const x=round((t*32+280)%(view+290))-i*46-55;
        rect(x,rail-8,45,8,p[6]); rect(x+3,rail-10,38,2,p[7]);
        for(let j=0;j<8;j++) rect(x+3+5*j,rail-6,3,2,p[4]);
        rect(x,rail-2,45,1,p[8]);
      }
      g.drawImage(near,-round(cam*.48),0);
      const fog=g.createLinearGradient(0,203,0,320);
      fog.addColorStop(0,'#1f154400'); fog.addColorStop(1,'#091336');
      rect(0,203,view,117,fog);
      for(let i=0;i<50;i++) {
        const x=((i*73+cam*.65+t*7)%view),y=310-(i*41+t*8)%210;
        rect(view-x,y,1,1,ice+'af');
      }
    }
    function arrow(x,y,dir,c) {
      for (let i=-4;i<=4;i++) rect(x-Math.abs(i)*dir,y+i,3,1,c);
    }
    function beacon(x,y,c) {
      glow(x,y,15+2*sin(5*motion),c+'88');
      rect(x-2,y-2,5,5,c); rect(x-1,y-1,3,2,ice);
    }
    function deck(x,y,w,c,solid=false) {
      box(x,y,w,solid?22:14,steel);
      rect(x+2,y,w-4,2,c); rect(x+3,y+2,w-6,2,'#6483a8');
      for (let i=x+6;i<x+w-8;i+=13) {
        rect(i,y+6,8,4,ink); rect(i,y+6,6,1,'#485c85');
      }
      rect(x+4,y+6,2,3,c); rect(x+w-6,y+6,2,3,c);
      if (solid) {
        rect(x+2,y+13,w-4,4,'#101c3d');
        for (let j=x;j<x+w-38;j+=38) {
          rect(j+5,y+22,27,32,ink);
          rect(j+8,y+22,21,32,steel);
          rect(j+12,y+22,3,32,'#334d76');
          rect(j+9,y+26,19,3,ink);
          rect(j+9,y+43,19,3,ink);
          rect(j+7,y+14,21,1,c+'a0');
        }
      } else {
        rect(x+9,y+14,w-18,3,ink);
        for (const i of [x+12,x+w-20]) {
          rect(i,y+14,8,3,c); glow(i+4,y+17,10,c+'63');
          rect(i+1,y+17,6,2+sin(motion*15+i)*2,c+'aa');
        }
      }
    }
    function plants(x,y,seed) {
      for(let i=0;i<23;i++) {
        const h=4+round(10*(1+sin(seed+i*11))), u=x+i*2;
        const dx=round(sin(motion*2+i*.4)*2);
        line(u,y,u+dx,y-h,'#173552',2);
        rect(u+dx-2,y-h,6,4,i%2 ? '#237275' : '#1a5162');
        rect(u+dx-1,y-h-1,4,2,i%2 ? '#66d891' : '#3daba2');
        if (i%4===0) rect(u+dx,y-h-3,3,3,i%8 ? gold : coral);
      }
      box(x-3,y-6,53,8,steel);
    }
    function station(x,y,n) {
      box(x-30,y-81,60,82,steel); box(x-24,y-74,48,74,'#142143');
      for (let j=0;j<12;j++) rect(x-19,y-61+j*5,38,2,'#24365c');
      box(x-34,y-89,68,12,steel);
      rect(x-28,y-86,56,2,cyan);
      box(x-14,y-72,28,18,ink);
      type('0'+n,x,y-63,ice,9);
      for (const a of [-28,25]) rect(x+a,y-64,3,58,'#5989a9');
      rect(x-18,y-92,1,4,ink); beacon(x-18,y-93,coral);
    }
    function portal(open,progress) {
      const x=466;
      g.save();
      g.beginPath(); g.rect(x-12,106,24,164); g.clip();
      g.translate(0,-round(163*progress));
      rect(x-3,105,6,162,ink); rect(x-1,105,2,162,steel);
      for(let j=0;j<4;j++) {
        const y=114+j*40;
        box(x-8,y,16,30,steel);
        rect(x-4,y+3,8,24,ink);
        rect(x-2,y+6,4,18,open?mint:coral);
      }
      g.restore();
      box(x-13,91,26,23,ink);
      if(open) {
        arrow(x,101,1,mint); arrow(x+6,101,1,mint);
      } else {
        line(x-5,97,x+4,106,coral,3); line(x+4,97,x-5,106,coral,3);
      }
      beacon(x,88,open?mint:coral);
    }
    function crate(item,x,y) {
      box(x-19,y-34,38,34,'#bd582f');
      rect(x-15,y-31,30,27,'#633253'); rect(x-14,y-30,28,25,'#1c2546');
      for (const i of [-32,-5]) {
        rect(x-17,y+i,34,3,'#ffa544');
        rect(x-15,y+i,2,2,gold); rect(x+13,y+i,2,2,gold);
      }
      fruit(item,x,y-18,1.5);
    }
    function marker(x,y,c) {
      y+=sin(motion*5)*3;
      glow(x,y,15,c+'70');
      for(let i=0;i<6;i++) rect(x-7+i,y+i,15-2*i,2,ink);
      for(let i=0;i<5;i++) rect(x-5+i,y+i,11-2*i,1,c);
    }
    function instrument(x,field,active) {
      const c=active ? mint : cyan;
      box(x-42,251,84,17,steel); rect(x-39,251,78,3,c);
      for(let i=0;i<7;i++) rect(x-33+i*10,258,5,i%2 ? 3 : 5,c);
      for (const a of [-40,34]) {
        box(x+a,198,7,56,steel); rect(x+a+2,203,2,42,c);
      }
      box(x-43,186,86,17,ink,c);
      type(field,x,194,c,8);
      rect(x-33,205,66,45,c+'15');
      rect(x-33,226+sin(motion*4)*20,66,1,c+'bc');
    }
    function gem(x,y) {
      y+=sin(motion*4+x)*3;
      glow(x,y,16,'#00eaff80');
      const w=5+round(sin(motion*4)*2);
      for(let j=-9;j<=9;j++) {
        const a=round((9-Math.abs(j))*w/9);
        rect(x-a-1,y+j,a*2+3,1,ink);
        rect(x-a,y+j,a+1,1,j<0?ice:cyan);
        rect(x+1,y+j,a,1,j<0?cyan:'#2879ff');
      }
    }

    // НУЛИК на гусеницах. Отдельно двигаются подвеска, антенна и захваты.
    function robot(x,y,h,carry,face) {
      const run=Math.abs(h.vx)>15 && h.on, air=!h.on;
      const bounce=round(run ? sin(motion*25)*1.3 : sin(motion*3));
      g.save(); g.translate(round(x),round(y)); g.scale(h.dir,1);
      if(air) {
        for(const i of [-10,6]) {
          rect(i,-2,5,4+sin(motion*40)*2,cyan); rect(i+1,-1,3,7+sin(motion*40)*3,ice);
          glow(i+2,1,10,'#33efff55');
        }
      }
      box(-15,-9,30,9,steel);
      for(let i=0;i<4;i++) {
        const a=i*6-10;
        rect(a,-6,4,4,ink); rect(a+1+(run?round(sin(motion*32)):0),-5,2,2,cyan);
      }
      g.translate(0,bounce+round(h.squash*3));
      box(-11,-22,22,15,'#2c5591'); rect(-8,-18,16,9,ink);
      rect(-3,-17,6,7,cyan); rect(-1,-16,2,5,ink); rect(1,-16,1,2,ice);
      for (const dir of [-1,1]) {
        const dx=dir*(carry?20:15);
        const ay=carry?-34:air||face==='joy'?-22:-11+round(sin(motion*15)*dir*(run?2:0));
        line(9*dir,-17,dx,ay,ink,3); line(9*dir,-17,dx,ay,'#5180ae');
        box(dx-3,ay-3,7,8,'#5089c3'); rect(dx-1,ay,3,2,cyan);
      }
      disc(0,-37,8,ink); disc(0,-37,6,'#803fde');
      rect(-3,-42,5,2,'#ee91ff'); rect(-1,-46,2,5,ice);
      if(!carry) {
        const ant=run?-3:0;
        line(0,-45,ant,-49,ink,2); beacon(ant,-49,face==='oops'?coral:cyan);
      }
      box(-17,-39,34,21,'#386ab0'); rect(-13,-37,26,1,'#93c4ff');
      rect(-14,-35,28,14,'#030e25'); rect(-12,-34,24,1,'#132956');
      for (const a of [-19,16]) rect(a,-33,3,9,ink);
      for (const a of [-18,16]) rect(a,-31,2,5,cyan);
      const c=face==='oops'?coral:cyan;
      for(const a of [-7,6]) {
        if(face==='joy') {
          rect(a,-32,4,2,c); rect(a-1,-31,2,2,c); rect(a+3,-31,2,2,c);
        } else if (motion%4>3.84) rect(a,-30,4,1,c);
        else {
          rect(a,-32,4,5,c); rect(a+1,-32,2,1,ice);
          glow(a+2,-30,6,c+'60');
        }
      }
      rect(-1,-25,5,1,c); rect(-2,-26,1,1,c); rect(4,-26,1,1,c);
      if (carry) crate(carry,0,-45);
      g.restore();
    }

    function paint(s) {
      const {play:p,hero:h,platforms,cam}=s;
      if (theme!==p.index) build(p.index);
      g=screen; time=s.time; motion=s.reduced?0:time;
      view=s.view;
      g.setTransform(canvas.width/view,0,0,canvas.height/320,0,0);
      g.imageSmoothingEnabled=false;
      background(cam);
      g.save(); g.translate(-round(cam),0);
      const cross=['cross','review','done'].includes(p.phase);
      const search=p.phase==='search', pickup=p.phase==='pickup', carry=p.phase==='dock';
      const open=cross && (p.phase!=='cross'||s.age>.85);
      const size=p.missing==='size';
      const unit=size?' см':' г';
      const item=p.target;
      // Трос над пролётом и опоры грузовой дороги.
      rect(367,82,511,2,ink); rect(367,85,511,1,'#7e6084');
      rect(362,77,8,190,'#172648'); rect(365,82,2,180,'#48608c');
      for(const x of [366,875]) {
        box(x-11,75,22,15,steel);
        rect(x-7,79,14,2,gold); rect(x-7,84,14,2,gold);
      }
      rect(871,90,8,176,steel);
      station(54,268,p.index+1);
      plants(4,268,1); plants(172,268,2); plants(278,268,4); plants(912,268,5);
      deck(-8,268,238,cyan,true); deck(275,268,218,cyan,true);
      deck(797,268,180,mint,true);
      for(const x of [230,278,487,802]) {
        rect(x-4,267,7,35,steel); rect(x-2,270,3,23,gold);
      }
      // Стрелки транспортёра.
      for(let i=0;i<6;i++) arrow(133+i*15,281,1,(i+Math.floor(motion*6))%3===0?ice:cyan);
      portal(open,cross?clamp((s.age-.32)/.53,0,1):0);
      if (pickup || carry) {
        box(226,117,56,19,ink);
        type('ПРЫЖОК',254,126,ice,7);
        marker(254,143,cyan);
      }
      if (search||cross) {
        box(323,251,86,17,steel); rect(326,251,80,3,open?mint:cyan);
        type(cross?'ПУСК':size?'? см':'? г',366,260,ice,8);
      } else instrument(366,'СКАНЕР',false);
      if (pickup) {
        crate(item,150,268); marker(150,212,gold);
      } else if (carry) marker(366,170,gold);
      else {
        const v=cross ? (p.phase==='cross'?clamp((s.age-.5)/2.8,0,1):1) : 0;
        const drop=search && !s.reduced ? clamp(1-s.age/.38,0,1) : 0;
        const x=366+509*(.5-.5*Math.cos(v*Math.PI))+(s.unloadFrom-366)*drop;
        const y=251-107*clamp(Math.min(v,1-v)*5,0,1)-28*drop;
        rect(x-2,89,4,y-122,ink); rect(x,89,1,y-122,'#7992b3');
        box(x-13,78,26,13,ink); rect(x-8,82,16,3,gold);
        crate(item,x,y);
        if(search && s.age<1.1) {
          const scanY=y-33+31*Math.abs(sin(s.age*6));
          rect(x-22,scanY,44,2,ice);
          glow(x,scanY,25,'#30faff99');
        }
        if(cross && v<1) {
          box(x-36,y+3,72,16,ink);
          type('≈'+p.estimate+unit,x,y+11,gold,8);
        }
        if(cross && v>=1) marker(875,166,mint);
      }
      instrument(875,size?'ЛИНЕЙКА':'ВЕСЫ',cross);
      for(const b of platforms) {
        if(b.kind==='floor') continue;
        if(b.kind==='sample') {
          const i=b.id, ex=p.examples[i], selected=p.chosen.includes(i);
          const near=search && h.on===b.key, wrong=s.wrong===i;
          const c=selected?mint:wrong?coral:near?gold:cyan;
          const x=b.x+b.w/2,y=b.y;
          const drop=search?Math.max(0,1-s.age*2+i*.12):0;
          g.save(); g.translate(0,-round(drop*170));
          for(const d of [-35,34]) {
            rect(x+d,y-58,2,58,ink);
            rect(x+d,y-58,1,58,c);
          }
          g.translate(0,-51);
          box(x-41,y-83,82,76,'#0d1a39',c);
          rect(x-36,y-77,72,36,'#1c3151');
          glow(x,y-59,25,c+'35');
          fruit(ex,x,y-60,ex.kind==='lemon'?1.3+ex.m.size/10:ex.sprite==='banana-long'?2.15:1.9);
          const a=ex.m.size+' см', d=ex.m.weight+' г';
          type(size?d:a,x,y-32,ice,9); type(size?a:d,x,y-17,gold,8);
          rect(x-34,y-40,68,1,steel);
          if(selected) {
            disc(x+30,y-74,8,ink);
            line(x+26,y-74,x+29,y-71,mint,2); line(x+29,y-71,x+34,y-77,mint,2);
          }
          if (wrong) type('!',x-30,y-69,coral,11);
          g.translate(0,51);
          deck(b.x,y,b.w,c);
          g.restore();
        } else if(b.kind==='lift') {
          for(const d of [6,b.w-10]) {
            rect(b.x+d,165,3,103,steel);
            for(let j=170;j<262;j+=7) rect(b.x+d,j,3,1,ice);
          }
          deck(b.x,b.y,b.w,gold);
          for(let i=0;i<3;i++) {
            const x=b.x+b.w/2-5, y=b.y-12-i*10;
            line(x,y,x+5,y-5,ink,3); line(x+5,y-5,x+10,y,ink,3);
            line(x+1,y,x+5,y-4,gold,2); line(x+5,y-4,x+9,y,gold,2);
          }
        } else {
          const k=clamp((s.age-.56-b.id*.22)*3,0,1);
          deck(b.x,b.y+round((1-k)*170),b.w,mint);
        }
      }
      for(const gemItem of s.gems) if(!gemItem.taken && gemItem.active) gem(gemItem.x,gemItem.y);
      if(s.tag && time-s.tag.start<.7) {
        const t=clamp((time-s.tag.start)/.7,0,1);
        const x=s.tag.x+(366-s.tag.x)*t, y=s.tag.y+(212-s.tag.y)*t-60*sin(t*Math.PI);
        glow(x,y,18,'#66ffcdac');
        const value=p.examples[p.chosen[p.chosen.length-1]].m[p.missing];
        box(x-27,y-9,54,18,ink,mint); type(value+unit,x,y,mint,8);
      }
      for(const a of s.particles) {
        g.globalAlpha=clamp(a.life*4,0,1);
        rect(a.x,a.y,a.w,a.w,a.c);
      }
      g.globalAlpha=1;
      if (h.on) rect(h.x-18,h.y-2,36,3,'#050a2280');
      robot(h.x,h.y,h,carry?item:null,s.face);
      g.restore();
    }
    return paint;
  }
  window.AIZBridgeArt={create};
})();
