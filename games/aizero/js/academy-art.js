/* Академия. Тренировочная площадка и приёмы вратаря в координатах арены. */
(() => {
  'use strict';
  const ink='#071630',white='#efffff',gold='#ffdf55',mint='#72ffb3',aqua='#54f7ff';
  const colors={dash:'#ff9d42',shield:'#43ebff',jump:'#ce9cff'};
  const names={dash:'РЫВОК',shield:'ЩИТ',jump:'ПРЫЖОК'};
  const labels={fast:'БЫСТРАЯ',heavy:'ТЯЖЁЛАЯ',high:'ВЫСОКАЯ'};
  const clamp=x=>Math.min(1,Math.max(0,x));
  const ease=x=>clamp(x)**2*(3-2*clamp(x));
  const tau=Math.PI*2;
  const center=(w,n,i)=>Math.round(w/2+(i-(n-1)/2)*Math.min(125,(w-8)/3));

  function sprites({g,px,line,disk,panel,light,puck},t) {
    function star(x,y,r,lit=true) {
      g.save();g.translate(x,y);
      const c=lit?gold:'#374d73';
      if(lit) light(0,0,r*2,c+'83');
      for(const [size,color] of [[r+2,ink],[r,c]]) {
        g.beginPath();
        for(let i=0;i<10;i++) {
          const a=tau*i/10-Math.PI/2,d=i%2?size*.54:size;
          g.lineTo(Math.round(d*Math.cos(a)),Math.round(d*Math.sin(a)));
        }
        g.closePath();g.fillStyle=color;g.fill();
      }
      if(lit) px(-2,-3,3,3,white);
      g.restore();
    }
    function shield(x,y,k) {
      g.save();g.translate(x,y);g.scale(k,k);
      for(let j=0;j<20;j++) {
        const w=Math.min(10,20-j,6+j*2);
        px(-w,j-10,w*2+1,1,ink);
        if(w>=3 && j>1) px(-w+2,j-10,w*2-3,1,aqua);
        if(w>=5 && j>3) px(-w+4,j-10,w*2-7,1,'#2373d8');
      }
      px(-1,-5,2,10,white);px(-4,-2,8,2,white);g.restore();
    }
    function jet(x,y,c) {
      panel(x-5,y-7,11,15,'#526998');
      px(x-3,y-5,7,5,c);px(x-2,y+5,5,3,ink);
      const n=7+Math.sin(t*23+x)*2;
      px(x-2,y+8,5,n,c);px(x-1,y+8,3,n*.7,white);
    }
    function coach(id,x,y,k=1) {
      g.save();g.translate(x,y+Math.sin(t*3+x)*1.3);g.scale(k,k);
      const c=colors[id],wide=id==='shield';
      light(0,0,35,c+'55');
      if(id==='jump') {
        px(-1,-24,3,9,ink);
        const span=5+16*Math.abs(Math.cos(t*9));
        px(-span,-24,span*2,3,c);panel(-4,-26,9,7,white);
      }
      for(const d of [-1,1]) {
        if(id==='dash') {
          jet(d*17,-2,c);
          for(let j=0;j<3;j++) px(d*(11+j*3)-2,-15-j*2,5,9,c);
        }
        if(id==='jump') {
          for(let i=0;i<3;i++) {
            const h=-9+i*5+Math.sin(t*7)*2;
            line(11*d,h,d*(24-i*3),h-6,ink,5);
            line(11*d,h+1,d*(24-i*3),h-5,i%2?c:white,3);
          }
        }
        if(wide) {
          panel(d*17-7,-9,15,20,'#317ad3');px(d*17-4,-6,9,4,c);
        }
        panel(d*8-5,10,11,9,'#3f64a3');px(d*8-3,12,7,3,white);
      }
      panel(-13,0,27,15,id==='dash'?'#d15121':wide?'#3672aa':'#8654da');
      panel(-16,-17,33,23,c);px(-11,-15,22,2,white);
      panel(-13,-12,27,15,ink);
      for(const d of [-1,1]) {
        const a=d*6;
        px(a-2,-8,5,6,c);px(a-1,-8,2,2,white);
        if(id==='dash') line(a-3*d,-6,a+2*d,-9,ink,2);
      }
      if(wide) shield(0,10,.87);
      else if(id==='jump') {px(-1,6,3,6,white);px(-3,7,7,2,white);}
      else {px(-5,7,10,3,gold);px(-2,6,4,5,white);}
      g.restore();
    }
    function sample(a,x,y,k=1) {
      g.save();g.translate(x,y);g.scale(k,k);
      if(a.kind==='fast') {
        for(let i=-1;i<=1;i++) {
          const l=12+(i===0?6:1)+Math.sin(t*12+i)*3;
          px(-l-8,i*5,l,2,i===0?gold:white);
        }
      } else if(a.kind==='heavy') {
        disk(0,2,17,14,ink);disk(0,1,15,13,'#6d87aa');
        for(let j=0;j<8;j++) px(13*Math.cos(j*tau/8)-1,10*Math.sin(j*tau/8)-1,3,3,white);
      } else {
        for(const d of [-1,1]) for(let i=0;i<3;i++) {
          const h=i*4-2;
          line(d*9,h,d*(21-i*3),h-7,ink,4);
          line(d*9,h+1,d*(21-i*3),h-6,i===1?'#cc97fe':white,2);
        }
      }
      puck(0,0,a.color);
      if(a.bolt) {
        panel(9,-17,13,16,gold);
        line(16,-14,13,-9,ink,2);line(13,-9,17,-9,ink,2);line(17,-9,14,-5,ink,2);
      }
      g.restore();
    }
    return {star,shield,jet,coach,sample};
  }
  function draw(rink,s) {
    const frame=rink.arenaFrame(s);
    const {g,cx,side,px,line,disk,panel,light,text,puck,keeper,launcher}=frame;
    const t=s.reduced?0:s.time;
    const X=d=>cx+side*.55*d;
    const {star,shield,jet,coach,sample}=sprites(frame,t);
    function pad(x,y,c,r=32) {
      disk(x,y+3,r,9,ink);disk(x,y,r,8,c);disk(x,y,r-3,6,'#172a51');
      disk(x,y,r-10,3,c+'60');
    }
    function title(a,b,c=gold) {
      text(a,cx,23,Math.min(9,113/a.length),c);
      text(b,cx,39,Math.min(7,113/b.length),white);
    }
    function plan() {
      const test=s.test;
      px(0,54,2*cx,286,'#06152cce');
      const w=Math.min(211,cx-7);
      for(let j=0;j<14;j++) px(cx-w,65+j*20,w*2,1,'#73bcff14');
      for(let j=-10;j<=10;j++) px(cx+j*w/10,64,1,269,'#73bcff12');
      title(test?'ЭКЗАМЕН':'АКАДЕМИЯ',test?'НУЛИК ИГРАЕТ':'ТЫ ТРЕНЕР');
      const targets=s.slots;
      if(s.quiz!==null) {
        const a=targets[s.quiz];
        sample(a,cx,102,1.56);
        text(labels[a.kind],cx,133,10,white);
        text('ЧТО ВЫБЕРЕТ НУЛИК?',cx,158,9,gold);
        s.coaches.forEach((id,i)=>{
          const x=center(cx*2,3,i),on=s.over===i||s.keySlot===i;
          panel(x-39,178,78,111,on?'#294372':'#0e2243',on?gold:colors[id]);
          pad(x,247,colors[id],28);coach(id,x,225,1.15);
          text(names[id],x,270,9,white);
        });
        return;
      }
      targets.forEach((a,i)=>{
        const x=center(cx*2,targets.length,i);
        const selected=s.over===i||s.keySlot===i;
        const id=s.plan[i],done=!!a.fixed;
        const c=done?mint:selected?gold:id?colors[id]:aqua;
        const y=test?180:95;
        if(test) {
          panel(x-39,129,78,105,done?'#10213b':'#163767',c);
          light(x,178,42,c+'40');
          if(done) {
            px(x-1,234,3,14,mint);
            coach(id,x,270,.86);
            text(names[id],x,300,8,colors[id]);
          }
        }
        const dy=a.kind==='high'?-4+Math.sin(t*4)*4:0;
        const dx=a.kind==='fast'?Math.sin(t*5)*3:0;
        pad(x,y+14,c,27);
        if(test && done) star(x,y-5,18);
        else sample(a,x+dx,y-3+dy,test?1.32:1.04);
        text(labels[a.kind],x,y+32,8,done?mint:white);
        if(test) return;
        px(x-1,134,3,14,c);
        panel(x-34,147,68,71,selected?'#294372':'#0e2243',c);
        if(id) {
          coach(id,x,178,.9);
          text(names[id],x,206,7,c);
          if(done) star(x+27,153,9);
        } else {
          const glow=.5+.5*Math.sin(t*5);
          light(x,182,32,'#55dfff55');
          px(x-10,180,21,4,selected?gold:aqua);px(x-2,172,4,21,selected?gold:aqua);
          g.globalAlpha=.4+glow*.6;
          for(let j=0;j<3;j++) px(x-5+j*4,206-Math.sin(t*4)*2,2,2,c);
          g.globalAlpha=1;
        }
      });
      if(test) {
        text('ВЫБЕРИ БРОСОК',cx,94,10,gold);
        return;
      }
      px(cx-w,236,w*2,1,'#3a638b');
      panel(cx-46,227,92,18,'#0e1e3c');text('ТРЕНЕРЫ',cx,236,8,'#b1cef3');
      s.coaches.forEach((id,i)=>{
        const x=center(cx*2,s.coaches.length,i);
        const c=colors[id], on=s.selected===id, used=s.plan.includes(id);
        pad(x,303,on?gold:c);
        if(on) light(x,283,45,c+'88');
        if(used||s.drag?.id===id) g.globalAlpha=.25;
        coach(id,x,282,1.22);
        g.globalAlpha=1;
        text(names[id],x,324,9,on?gold:c);
        if(on) {
          for(const d of [-1,1]) px(x+d*34-2,273+Math.sin(t*5)*2,4,16,gold);
        }
      });
      if(s.drag) {
        const {id,x,y}=s.drag;
        light(x,y-9,43,colors[id]+'97');
        coach(id,x,y-9,1.28);
      }
    }
    function pairing(a,after) {
      const k=s.reduced?1:ease((after-.28)/.26);
      if(!k) return;
      const c=a.saved?mint:'#ff799c';
      g.save();g.globalAlpha=k;
      g.translate(cx,145+(1-k)*7);
      panel(-104,-40,208,80,'#091b3a',c);
      sample(a,-54,-2,1.14);
      coach(a.move,54,-3,.88);
      text(labels[a.kind],-54,24,8,white);
      text(names[a.move],54,24,8,colors[a.move]);
      if(!a.saved) {
        line(-7,-8,7,6,c,4);line(-7,6,7,-8,c,4);
      }
      if(s.test) {
        const count=s.record.filter(r=>r.saved&&r.kind===a.kind&&r.move===a.move).length;
        panel(-95,42,190,26,ink);
        text('НА ТРЕНИРОВКЕ',-27,55,8,white);
        for(let i=0;i<count;i++) star(38+i*20,55,7);
      }
      g.restore();
    }
    function match() {
      const a=s.shot, p=s.p, hit=p===1, after=hit?s.after:0;
      const direct=!a.first;
      const start=cx;
      const y0=87, y1=278;
      const stretch=a.kind==='high'?ease(p/.75)*48:0;
      const push=after && !a.saved && a.reached && a.height?ease(after/.34)*25:0;
      const jumping=a.move==='jump',dashing=a.move==='dash';
      const lift=jumping?ease((p-.52)/.36)*(1-ease(after/.48))*48:0;
      const x=X(a.target), mx=X(a.prediction);
      const who=s.demo?'НУЛИК':names[a.move];
      if(hit) title(a.saved?'СЕЙВ!':'ГОЛ!',s.demo?'НЕ УСПЕЛ':a.saved?(s.test?'САМ НУЛИК':'+ ЗВЕЗДА'):'ПРОБУЕМ ЕЩЁ',a.saved?mint:'#ff799c');
      else title(who,labels[a.kind],colors[a.move]||gold);
      const hue=a.color==='blue'?'#317aff':'#ff3269';
      launcher(start,s.mode==='ready',hue,clamp(s.age/.7));
      function route(v) {
        if(direct) return [start+(x-start)*v,y0+(y1-y0)*v];
        if(v<.32) return [cx+side*a.first/100*v/.32,y0+(148-y0)*v/.32];
        const q=(v-.32)/.34;
        return [cx+side*(a.first+(a.second-a.first)*q)/100,148+65*q];
      }
      if(!direct) {
        const [u,v]=route(.32);
        for(let i=-13;i<=13;i++) {
          const r=13-Math.abs(i);
          px(u+Math.sign(a.first)*13-r,v+i,r*2+1,1,r<5?gold:'#993876');
        }
        light(u,v,24,'#ffb0219c');
        if(p>.66 && !hit) {
          for(const k of [.32,.66]) {
            const [sx,sy]=route(k);
            g.globalAlpha=.5;puck(sx,sy,a.color);g.globalAlpha=1;
          }
          for(let i=0;i<9;i++){
            const [sx,sy]=route(.34+i*.035);
            px(sx,sy,2,2,white);
          }
        }
      }
      if(!hit) disk(mx,286,side*.17,6,'#43efd477');
      const gx=cx+side*.98275*s.x/100;
      if(lift) disk(gx,296,22,4,'#10245066');
      if(dashing && p>.21 && !hit && !s.reduced) {
        for(let j=0;j<9;j++) {
          const k=(j/9+t*2)%1;
          g.globalAlpha=1-k;
          px(gx-a.prediction*(14+k*38),260+(j*9)%30,10,2,j%2?white:gold);
        }
        g.globalAlpha=1;
      }
      g.save();g.translate(0,push-lift);
      keeper(s);
      if(dashing || jumping) {
        for(const d of [-1,1]) {
          g.save();g.translate(gx+d*17,282);g.scale(.8,.8);
          jet(0,0,colors[a.move]);g.restore();
        }
      } else if(a.move==='shield') {
        const k=.58+.98*ease(p/.65)*(1-ease(after/.65));
        shield(gx,280,k);light(gx,280,29,'#57eeff5a');
      }
      g.restore();
      if(s.mode==='flight') {
        const [u,v]=route(p);
        if(!s.reduced) {
          for(let j=7;j>0;j--){
            const [tx,ty]=route(Math.max(0,p-.016*j));
            g.globalAlpha=.07*(8-j);disk(tx,ty-stretch,9-j,5,hue);
          }
          g.globalAlpha=1;
        }
        if(stretch) disk(u,v,12,4,'#152c6088');
        sample(a,u,v-stretch,.8);
      }
      if(hit) {
        const k=clamp(after/.64),y=y1-stretch;
        g.globalAlpha=1-ease((k-.53)/.47);
        if(a.saved) puck(x-k*45*a.target,y-k*98,a.color);
        else puck(x,y+k*(43+stretch),a.color);
        g.globalAlpha=1;
        if(!s.reduced && k<1){
          g.globalAlpha=1-k;
          for(let i=0;i<28;i++) {
            const r=14+(i%7*4+33)*Math.sqrt(k),theta=i*tau/28;
            px(x+Math.cos(theta)*r,y+Math.sin(theta)*r*.78,3,3,i%2?white:a.saved?gold:'#ff416e');
          }
          g.globalAlpha=1;
        }
        if(!s.demo) pairing(a,after);
        if(a.saved) {
          const q=s.reduced?1:ease((after-.05)/.68);
          star(x+(cx-x)*q, y-18+(162-y)*q-Math.sin(q*Math.PI)*29,11+Math.sin(q*Math.PI)*7);
        }
      }
      if(s.mode==='ready' && !s.demo) {
        const c=colors[a.move];
        panel(cx-68,143,136,68,'#091b3a',c);
        coach(a.move,cx-37,177,.92);
        text(names[a.move],cx+25,168,8,c);
        text(s.test?'МОЙ ВЫБОР':'ТРЕНЕР',cx+25,187,6,white);
      }
    }
    if(s.mode==='plan'||s.mode==='sending') plan();
    else if(s.shot) match();
    else { title('АКАДЕМИЯ','АРЕНА 04');keeper(s); }
  }
  window.AIZAcademyArt={draw,center,names,labels,sprites};
})();
