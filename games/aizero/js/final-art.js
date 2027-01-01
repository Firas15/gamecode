/* Ледовая лига. Площадка с двумя воротами и церемония вручения кубка. */
(() => {
  'use strict';
  const ink='#071532', blue='#40f5ff', red='#ff497c', gold='#ffdc51', snow='#f3ffff', mint='#5affad';
  const pi=Math.PI;
  const {sin,cos,abs,round}=Math;
  const clamp=n=>Math.max(0,Math.min(1,n));
  const ease=n=>clamp(n)**2*(3-2*clamp(n));
  const mix=(a,b,k)=>a+(b-a)*k;
  function draw(rink,s) {
    const frame=rink.arenaFrame(s);
    const {g,cx,side,px,line,disk,panel,light,text,keeper}=frame;
    const t=s.reduced?0:s.time;
    const {shield,jet,star,sample}=AIZAcademyArt.sprites(frame,t);
    const {mode:m,age,p,shot:a,event}=s;
    const X=n=>cx+side*n/100;
    const x=X(s.player), z=X(s.x*.98275);
    const isGoal=event==='goal';
    const conceded=event==='against'||event==='miss';
    const after=m==='result';
    const during=m==='attack'||m==='cover';
    function board(title,sub,c=gold) {
      text(title,cx,23,Math.min(10,115/title.length),c);
      text(sub,cx,39,Math.min(7,115/sub.length),snow);
    }
    function spark(u,v,r,c) {
      px(u-r,v,2*r+1,1,c);px(u,v-r,1,2*r+1,c);
      px(u-1,v-1,3,3,snow);
    }
    function burst(u,v,k,c,n=26,r=48) {
      if(k<0||k>=1||s.reduced) return;
      g.save();g.globalAlpha=1-k*k;
      for(let j=0;j<n;j++) {
        const angle=j*pi*2/n,len=r*(.55+(j*17%11)*.05)*Math.sqrt(k);
        const tx=u+cos(angle)*len,ty=v+sin(angle)*len*.87+14*k*k;
        if(j%5===1) spark(tx,ty,2,c);
        else line(tx,ty,tx+cos(angle)*3,ty+sin(angle)*3,j%3===0?snow:c,2);
      }
      g.restore();
    }
    function stands() {
      for(const d of [-1,1]) {
        const c=d<0?blue:red;
        const x=cx+d*(side+55);
        if(cx-side>55) {
          const y=114;
          light(x,y,68,c+'33');
          panel(x-28,y-29,56,66,'#101d45',c);
          for(let i=0;i<5;i++) px(x-21+i*9,y+29,6,3,c);
          if(d===1) {
            for(let j=0;j<3;j++) line(x-19+j*9,y-12,x-10+j*9,y+1,c,5);
            line(x+10,y-9,x-7,y+16,snow,4);
          } else {
            panel(x-12,y-17,25,34,c);
            panel(x-6,y-11,13,22,ink);
            line(x-6,y+9,x+5,y-9,snow,2);
          }
          text(d<0?'ZERO':'БУРЯ',x,y+52,9,c);
        }
        for(let i=0;i<12;i++) {
          const y=96+i*20, u=cx+d*(side*(.76+y*.00081)+11);
          px(u-2,y,4,10,(i+Math.floor(t*9))%5===0?snow:c);
        }
      }
    }
    function northGoal() {
      const w=round(side*.81);
      disk(cx,91,w,19,'#3172ad');disk(cx,90,w-1,18,'#73cee8');
      panel(cx-w,55,2*w,35,'#0e2243');
      for(let i=-w+3;i<w-9;i+=9) for(let j=59;j<=77;j+=9) {
        line(cx+i,j,cx+i+8,j+8,'#385780');line(cx+i,j+8,cx+i+8,j,'#2d4a75');
      }
      panel(cx-w-4,53,2*w+8,8,red);
      px(cx-w,55,2*w,1,'#ffbace');
      for(const d of [-1,1]) {
        const u=cx+w*d;
        panel(u-5,54,10,42,red);
        px(u-2,57,2,35,'#ffd7da');
        disk(u,94,5,3,ink);disk(u,93,3,2,red);
        if(isGoal && after) light(u,84,48,'#ff386ea0');
      }
    }
    // «Буря». Вратарь с широкими крагами и более лёгкий полевой робот.
    function rival(u,v,goalie) {
      const w=goalie?side*.24:side*.16;
      const c=goalie?red:'#b785ff';
      disk(u,v+9,w,5,'#19355d65');
      g.save();g.translate(u,v+sin(t*5)*.8);
      for(const d of [-1,1]) {
        panel(d*8-5,0,10,11,'#753769');px(d*8-5,8,10,2,snow);
        const b=d*(w-6);
        line(0,-6,b,-1,ink,6);line(0,-6,b,-1,c,3);
        panel(b-6,-10,13,18,'#812751');px(b-4,-7,9,8,c);
        px(b-4,-5,9,2,snow);
      }
      panel(-12,-13,25,18,c);px(-8,-4,17,3,'#541d57');
      panel(-17,-28,35,20,'#732b69');
      for(const d of [-1,1]) {
        line(d*11,-26,d*18,-33,ink,4);line(d*11,-26,d*17,-32,c,2);
      }
      panel(-15,-31,31,20,c);
      panel(-14,-24,29,12,ink);
      for(const d of [-1,1]) line(d*4,-18,d*10,-21,snow,2);
      px(-4,-29,9,3,snow);
      if(!goalie) {
        line(14,-4,0,14,ink,3);px(-11,12,14,5,ink);px(-8,13,8,2,c);
      }
      g.restore();
    }
    function skater(u,y,kick) {
      disk(u,y+4,21,5,'#16355c59');
      g.save();g.translate(u,y);
      const bob=sin(t*6)*.8;
      for(const d of [-1,1]) {
        panel(d*8-5,-8,11,11,'#0454a9');px(d*8-5,2,11,2,snow);
      }
      g.translate(0,bob);
      panel(-12,-21,25,18,'#136cbb');px(-10,-8,21,2,blue);
      text('7',0,-13,8,snow);
      for(const d of [-1,1]) {
        panel(d*14-4,-17,9,12,blue);
        px(d*14-2,-15,5,3,snow);
      }
      panel(-15,-37,31,20,'#f08b25');
      panel(-12,-40,25,6,gold);
      px(-12,-34,25,7,gold);px(-3,-38,6,11,snow);
      px(-15,-26,31,4,ink);px(-7,-25,15,2,blue);
      const d=u>cx+side*.56?-1:1;
      line(d*15,-9,d*21,-47-kick*7,ink,4);
      line(d*15+1,-9,d*21+1,-47-kick*7,snow,2);
      line(d*21,-47-kick*7,d*5,-47-kick*7,ink,5);
      line(d*21+1,-46-kick*7,d*5+1,-46-kick*7,blue,2);
      g.restore();
    }
    function gamePuck(u,v,c=gold) {
      light(u,v,21,c+'a0');
      disk(u,v+3,8,5,'#233c66');disk(u,v,9,6,ink);
      disk(u,v,6,4,c);px(u-3,v-2,5,2,snow);
    }
    function trail(u,v,u2,v2,c) {
      if(s.reduced) return;
      for(let j=1;j<=7;j++) {
        const k=j/7;
        g.globalAlpha=k*.66;
        disk(mix(u,u2,k),mix(v,v2,k),2+j,1+round(j/2),c);
      }
      g.globalAlpha=1;
    }
    function netminder() {
      const active=m==='incoming'||m==='save';
      const k=m==='incoming'?p:1;
      const fade=m==='save'?1-ease(age/.56):1;
      const up=active&&a.move==='jump'?ease((k-.47)/.41)*38*fade:0;
      if(up) disk(z,297,23,5,'#16355c66');
      if(active && a.move==='dash' && !s.reduced) {
        for(let i=0;i<10;i++) {
          const v=(t*2+i/10)%1;
          px(z-a.prediction*(24+v*37),250+(i*11)%42,9,2,i%2?snow:gold);
        }
      }
      g.save();g.translate(0,-up);
      keeper(s);
      if(active && a.move==='shield') shield(z,277,(.6+ease(k/.61))*fade);
      if(active && a.move!=='shield' && fade>.04) for(const d of [-1,1]) {
        g.save();g.translate(z+d*18,282);g.scale(.74*fade,.74*fade);
        jet(0,0,up?'#be81ff':'#ff9227');g.restore();
      }
      g.restore();
    }
    function incoming() {
      const charge=m==='serve';
      const c=a.color==='red'?red:'#2e70ff';
      const height=k=>a.kind==='high'?38*ease(k/.78):0;
      const route=k=>{
        let pos=a.target*55*k;
        if(a.first) pos=k<.32?a.first*k/.32:mix(a.first,a.second,(k-.32)/.34);
        return [X(pos),146+131*k-height(k)];
      };
      if(a.first) {
        const [u,v]=route(.32);
        const j=u+Math.sign(a.first)*12;
        light(j,v,24,'#ff991f94');
        for(let h=-13;h<=13;h++) {
          const r=13-abs(h);px(j-r,v+h,r*2+1,1,r<5?gold:'#a23a78');
        }
        if(p>.32) burst(u,v,(p-.32)*5,gold,16,24);
        if(p>.66) {
          for(const [k,i] of [[.32,1],[.66,2]]) {
            const [bx,by]=route(k);
            g.globalAlpha=.5;disk(bx,by,9,6,c);g.globalAlpha=1;
            panel(bx-6,by-17,13,13,ink);text(''+i,bx,by-11,7,snow);
          }
          for(let j=0;j<10;j++) {
            const [bx,by]=route(.34+.031*j);
            px(bx,by,2,2,snow);
          }
        }
      }
      const [u,v]=route(p);
      if(charge) {
        const r=18+sin(t*7)*2;
        for(const d of [-1,1]) for(const f of [-1,1]) {
          px(u+r*d,v+12*f,2,f*7,ink);px(u+r*d,v+19*f,-d*7,2,ink);
        }
      } else {
        const [bx,by]=route(Math.max(0,p-.19));
        trail(bx,by,u,v,c);
      }
      if(p>(a.first?.66:.15)) {
        const goal=X(a.prediction*55);
        light(goal,302,35,'#38ffcf88');
        for(const d of [-1,1]) {
          px(goal+d*21,303,2,9,mint);
          px(goal+d*21,310,-d*10,2,mint);
        }
      }
      if(height(p)) disk(u,v+height(p),10,3,'#0d235476');
      sample(a,u,v,charge?1.06:.84);
    }
    function attack() {
      const c=s.clear?mint:red;
      const stop=s.guard!==null && abs(s.player-s.guard)<=16?146:90;
      const v=s.clear?74:stop;
      if(s.clear) {
        light(x,82,39,'#39ffb88a');
        panel(x-10,63,21,22,'#106c65',mint);
        line(x-6,73,x-2,77,snow,2);line(x-2,77,x+5,68,snow,2);
      }
      for(let j=v+10;j<176;j+=9) {
        px(x-2,j,5,6,ink);px(x-1,j+1,3,4,c);
      }
      if(!s.clear) {
        panel(x-8,v-8,17,17,'#912846',red);
        line(x-4,v-4,x+3,v+3,snow,2);line(x-4,v+3,x+3,v-4,snow,2);
      }
      gamePuck(x,180);
    }
    function cover() {
      const u=X(s.corner),on=s.onTarget,c=on?mint:gold;
      const r=side*s.radius/100;
      light(u,220,r*1.6,c+'90');
      disk(u,224,r,12,ink);disk(u,224,r-2,10,c);disk(u,224,r-6,7,'#215987');
      for(const d of [-1,1]) {
        const w=u+d*(r+6+sin(t*8)*3);
        if(!on) {
          line(w,211,w-d*6,218,ink,4);line(w-d*6,218,w,225,ink,4);
          line(w,211,w-d*6,218,c,2);line(w-d*6,218,w,225,c,2);
        }
      }
      if(!on) {panel(u-26,169,53,15,ink);text('СЮДА!',u,176,8,gold);}
      const k=ease(p/.7);
      const v=131+18*k+39*ease((p-.8)/.2);
      rival(mix(cx,u,ease(p/.52)),132,false);
      trail(mix(z,u,Math.max(0,k-.18*(1-k))),v-12,mix(z,u,k),v,red);
      gamePuck(mix(z,u,k),v,red);
    }
    function feedback() {
      const k=after?1:p,tx=X(s.corner);
      if(event==='block'||event==='against') {
        const v=188+(event==='block'?17:120)*k;
        gamePuck(tx,v,red);
        if(after) burst(tx,v,age/.7,event==='block'?mint:red);
      } else if(event!=='miss') {
        const goalY=isGoal?72:event==='stop'?91:146;
        const v=mix(180,goalY,k);
        trail(x,v+25,x,v,gold);gamePuck(x,v);
        if(after) burst(x,v,age/.69,isGoal?gold:red,36,64);
      }
      if(!after) return;
      const words={goal:'ГОЛ!',stop:'СЕЙВ',guard:'ПЕРЕХВАТ',steal:'ВРЕМЯ!',block:'БЛОК!',against:'ГОЛ БУРИ',miss:'ГОЛ БУРИ'};
      const c=isGoal?gold:event==='block'?mint:red;
      g.save();g.translate(cx,164);
      const scale=s.reduced?1:1+.16*sin(pi*clamp(age/.3));
      g.scale(scale,scale);
      panel(-74,-20,148,40,'#0a1a39',c);
      text(words[event],0,0,14,c);
      g.restore();
      if(isGoal||conceded) for(const d of [-1,1]) {
        burst(X(d*69),conceded?290:93,(age-.13)/.84,c,32,58);
      }
    }
    function trophy(u,v) {
      g.save();g.translate(u,v);
      light(0,0,54,'#ffc92c7d');
      for(const d of [-1,1]) {
        for(const [w,c] of [[6,ink],[4,'#e18422'],[2,'#fff37c']]) {
          const h=round(w/2);
          line(d*13-h,-15-h,d*25-h,-15-h,c,w);
          line(d*25-h,-15-h,d*25-h,-6-h,c,w);
          line(d*25-h,-6-h,d*11-h,5-h,c,w);
        }
      }
      panel(-5,1,11,18,'#ffb422');px(-2,1,3,15,snow);
      panel(-11,14,23,6,gold);
      panel(-16,18,33,10,'#60406a');px(-12,20,25,5,'#fcaf29');
      px(-8,21,17,2,'#fff494');
      for(let j=0;j<29;j++) {
        const w=round(18-14*(j/29)**3);
        px(-w-1,j-20,2*w+3,1,ink);
        if(j>=27) continue;
        px(-w+1,j-20,2*w-1,1,'#c5721c');
        px(-w+2,j-20,w*1.65,1,'#ffa929');
        px(-w+3,j-20,w*1.25,1,'#ffda40');
        px(-w+5,j-20,2,1,'#fff89d');
      }
      panel(-21,-24,43,8,gold);px(-18,-22,37,2,'#fffcd6');
      star(0,-6,8);spark(-15,-21,round(3+2*sin(t*8)),snow);
      g.restore();
    }
    function podium() {
      const win=m==='cup';
      const k=s.reduced?1:ease((age-.46)/1.17);
      const c=win?gold:red;
      px(0,0,cx*2,360,'#030921ee');
      for(const d of [-1,1]) {
        const x=cx+d*Math.min(cx*.72,215);
        const grad=g.createLinearGradient(0,0,0,307);
        grad.addColorStop(0,d===1?'#c16fff80':'#4bdeff89');grad.addColorStop(1,'#3596ff00');
        g.fillStyle=grad;g.beginPath();g.moveTo(x-9,0);g.lineTo(x+9,0);
        const to=cx+sin(t*1.5+d)*72;
        g.lineTo(to+109,319);g.lineTo(to-109,319);g.fill();
        light(x,0,59,'#a8ddff77');
      }
      light(cx,185,173,win?'#4655c1a8':'#1f4999ab');
      if(win) {
        for(let i=0;i<6;i++) {
          const u=cx+(i%2?1:-1)*Math.min(cx*.74,119+i*15);
          burst(u,83+i*32,(age-.82-i*.21)%2.8/1.26,[blue,gold,red][i%3],38,65);
        }
      }
      disk(cx,313,129,19,'#101438');disk(cx,307,125,18,'#2c5fad');
      disk(cx,303,125,17,c);disk(cx,302,121,15,'#152c65');
      disk(cx,299,98,10,'#234987');disk(cx,297,60,6,'#0c173c');
      const scale=win?1.89:2.1;
      const bounce=win&&!s.reduced?sin(t*4)*2+sin(pi*k)*9:0;
      g.save();g.translate(cx,283-bounce);g.scale(scale,scale);
      const y=-14-70*k;
      if(win) for(const d of [-1,1]) {
        const elbow=d*(30+sin(pi*k)*8);
        for(const [w,col] of [[9,ink],[5,'#578bc7'],[2,blue]]) {
          line(13*d-w/2,-15-w/2,elbow-w/2,y*.5-6-w/2,col,w);
          line(elbow-w/2,y*.5-6-w/2,d*24-w/2,y-6-w/2,col,w);
        }
      }
      g.save();g.translate(-cx,-291);
      keeper({...s,ceremony:win,x:0,vx:0,mood:win?'happy':'sad',after:1});
      g.restore();
      if(win) {
        trophy(0,y);
        for(const d of [-1,1]) {
          const u=d*24;
          panel(u-7,y-11,15,14,'#4381c0');
          px(u-5,y-9,11,5,snow);px(u-4,y-2,9,2,blue);
        }
      }
      g.restore();
      if(win) for(let j=0;j<104;j++) {
        const u=(j*.618034%1)*2*cx+sin(t*3+j)*8;
        const v=(j*37+t*(39+j%7*7))%400-12;
        if(abs(cx-u)<65 && v<300) continue;
        px(u,v,2+round(2*abs(sin(t*4+j))),4,[blue,red,snow,gold,'#a78dff'][j%5]);
      }
      panel(cx-125,9,250,42,ink,c);
      text(win?'КУБОК НАШ!':'ПОБЕДА БУРИ',cx,30,15,c);
      text('МЫ  '+s.ours+' : '+s.theirs+'  БУРЯ',cx,340,10,snow);
    }

    if(m==='cup'||m==='loss') {podium();return;}
    stands();northGoal();
    const defending=['serve','incoming','save'].includes(m);
    const counter=m==='cover'||m==='rebound'||(after&&(event==='against'||event==='block'));
    const shooting=m==='shoot'||(after&&!counter);
    const ready=m==='attack';
    const title=defending?(m==='save'?(s.saved?'СЕЙВ!':'ГОЛ!'):s.counter?'КОНТРАТАКА':'НУЛИК'):
      m==='pass'?'ПАС':counter?'ДОБИВАНИЕ':shooting?'БРОСОК':ready||m==='recover'?'ТВОЯ АТАКА':'ФИНАЛ';
    board(after?'СЧЁТ':title,after?s.ours+' : '+s.theirs:defending?
      (m==='serve'?AIZAcademyArt.labels[a.kind]:AIZAcademyArt.names[a.move]):
      counter?(s.onTarget?'ДЕРЖИ!':'ПРИКРОЙ!'):ready?(s.clear?'БРОСАЙ!':'ИЩИ ПРОСВЕТ'):m==='pass'?'ТЕБЕ':'ЛЕДОВАЯ ЛИГА',counter?red:gold);
    if(ready && s.read!==null) {
      const lane=X(s.read*47),r=side*.24;
      px(lane-r,62,2*r,30,'#ff315270');
      px(lane-r,90,2*r,3,red);
      for(let j=0;j<4;j++) {
        const u=lane-r+r*j/2;
        line(u,87,u+r*.36,64,'#ff789577',3);
      }
    }
    rival(X(s.keeper),87,true);
    if(s.guard!==null&&!defending) rival(X(s.guard),139,false);
    if(defending) rival(cx,132,false);
    if(counter&&m!=='cover') rival(X(s.corner),132,false);
    netminder();
    if(m==='cover') cover();
    const wide=X(-76);
    const u=m==='save'&&s.counter?mix(wide,cx,ease(age/.72)):defending?mix(x,wide,ease(m==='serve'?age/.55:1)):
      m==='pass'?mix(wide,cx,ease(p)):x;
    skater(u,225,m==='shoot'?sin(p*pi):0);
    if(m==='serve'||m==='incoming') incoming();
    if(m==='save') {
      const v=277-(a.kind==='high'?38:0);
      burst(z,v,age/.57,gold);
      if(!s.saved) gamePuck(X(a.target*55),v+(311-v)*ease(age/.51),red);
      else {
        const dest=s.counter?131:265;
        gamePuck(z,mix(v,dest,ease(age/.72)),s.counter?red:gold);
      }
    }
    if(m==='pass') {
      const k=ease(p);
      const v=265-85*k;
      const u=mix(X(s.fromX*.98275),cx,k);
      trail(z,v+14,u,v,blue);gamePuck(u,v);
    }
    if(m==='recover') gamePuck(mix(X(s.corner),cx,ease(p)),205-25*ease(p));
    if(ready) attack();
    if(shooting||m==='rebound'||after) feedback();
    if(during && s.limit) {
      const w=Math.min(side*1.6,251);
      panel(cx-w/2-3,341,w+6,13,ink);
      px(cx-w/2,344,w,7,'#253660');
      px(cx-w/2,344,(1-p)*w,7,s.onTarget?mint:p>.74?red:gold);
    }
  }
  window.AIZFinalArt={draw};
})();
