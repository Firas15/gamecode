/* Ледовая лига • вид со стороны нападающего. Все размеры в координатах арены. */
(() => {
  'use strict';
  const ink='#071431', ice='#efffff', aqua='#55faff', gold='#ffe56b', mint='#7effb5';
  const tau=Math.PI*2;
  const clamp=x=>Math.max(0,Math.min(x,1));
  const ease=x=>x*x*(3-2*x);

  function draw(rink,s) {
    const {g,cx,side,px,line,disk,panel,light,arrow,puck,text,goalie}=rink.attackFrame(s);
    const t=s.reduced?0:s.time;
    const X=n=>cx+side*n;
    const hue=s.color==='blue'?'#327aff':'#ff3259';
    const shot=s.shot;
    const aiming=s.mode==='aim';
    const flight=s.mode==='flight';
    const review=s.mode==='label'||s.mode==='learning';
    const impact=s.mode==='impact';
    const p=s.progress;
    const start=X(s.start), gate=X(s.gate), finish=X(.455*(shot?.side||0));
    const caught=shot && shot.prediction===shot.side;
    function bolt(x,y,k=1) {
      g.save();g.translate(x,y);g.scale(k,k);
      for(const [delta,c] of [[2,ink],[0,gold]]) {
        for(let i=0;i<6;i++) {
          px(-2-i-delta,-11+2*i-delta,10+delta*2,2+delta*2,c);
          px(-1-i*.45-delta,1+2*i-delta,9-i*1.6+delta*2,2+delta*2,c);
        }
      }
      px(-1,-10,5,2,ice);px(-6,-1,12,2,ice);
      g.restore();
    }
    function snow() {
      for(let j=0;j<6;j++) {
        g.rotate(tau/6);
        px(-1,-12,2,12,aqua);
        line(-4,-10,0,-6,ice,2);line(3,-10,0,-6,ice,2);
      }
      disk(0,0,3,3,ice);
    }
    function ring(item,i) {
      const x=X(item.x), y=195, c=item.bolt?gold:aqua;
      const focus=s.focus===i;
      const active=flight && s.selected===i;
      const wave=active?clamp(1-Math.abs(p-.44)*6):0;
      g.save();g.translate(x,y);
      const k=1+item.glow*.09+wave*.15;
      g.scale(k,k);
      const color=item.bolt?'#fb860d':'#006ad4';
      disk(0,6,30,22,'#1b498660');
      light(0,0,47,color+'aa');
      disk(0,3,28,23,ink);disk(0,2,26,22,color);
      disk(0,0,28,22,ink);disk(0,0,26,20,c);
      disk(0,0,23,18,color);disk(0,0,21,17,item.bolt?'#492450':'#0a3768');
      disk(0,-2,17,13,item.bolt?'#80323c':'#13508d');
      for(let j=0;j<8;j++) {
        const a=t*(item.bolt?1:-1)+j*tau/8;
        px(24*Math.cos(a)-1,19*Math.sin(a)-1,3,3,ice);
      }
      if(item.bolt) bolt(0,0); else snow();
      if(aiming && (focus||s.rings.length===1)) {
        const r=32+Math.sin(t*5)*2;
        for(const d of [-1,1]) {
          arrow(-d*r-1,0,d,ink,6);
          arrow(-d*(r+2)-1,0,d,c,5);
        }
      }
      g.restore();
      if(aiming) {
        panel(x-30,224,60,15,focus?c:ink);
        text(item.bolt?'МОЛНИЯ':'ЛЁД',x,231,7,focus?ink:c);
      }
    }
    // Клюшка с обмоткой, ледяная крошка и замах при натяжении.
    function stick() {
      const q=flight?clamp(s.age/.28):0;
      const pull=aiming && s.drag?6:0;
      g.save();
      g.translate(start,317+pull-24*Math.sin(q*Math.PI));
      g.rotate((s.aim-s.start)*.21-.1+q*.5);
      g.globalAlpha=1-q;
      for(const [size,c] of [[10,ink],[6,'#688dc5'],[2,ice]]) {
        line(18-size/2,-size/2,171-size/2,84-size/2,c,size);
      }
      for(let j=0;j<5;j++) line(40+j*4,5+j*1.85,37+j*4,14+j*1.85,j%2?aqua:ink,3);
      panel(-24,-6,47,13,'#254073');
      px(-20,-4,40,2,'#83bcff');
      for(let i=0;i<6;i++) px(-18+i*5,-4,3,9,i%2?ice:'#a6c4df');
      px(14,-4,4,9,gold);g.restore();
    }
    function trail(q) {
      if(q<.44) {
        const a=q/.44;
        return [start+(gate-start)*a,300-105*a];
      }
      const a=(q-.44)/.56;
      return [gate+(finish-gate)*ease(a),195-a*103];
    }
    function glowBurst(x,y,k,c) {
      if(s.reduced || k>=1 || k<0) return;
      g.save();g.globalAlpha=1-k;
      for(let j=0;j<26;j++) {
        const a=j*tau/26, r=13+Math.sqrt(k)*(20+(j%5)*7);
        px(x+Math.cos(a)*r,y+Math.sin(a)*r*.62+k*k*16,3,3,j%2?c:ice);
      }
      g.restore();
    }

    text(s.board,cx,16,9,s.boardColor||aqua);
    text(s.sub,cx,30,7,ice);
    for(const d of [-1,1]) {
      const x=X(.455*d);
      const marked=review?d===shot.side:s.target===d;
      if(marked) {
        const r=side*.29;
        g.globalAlpha=.45+.12*Math.sin(t*5);
        px(x-r,54,r*2,39,review?mint:gold);
        g.globalAlpha=1;
        light(x,90,42,(review?mint:gold)+'80');
        for(let j=-1;j<=1;j++) arrow(x+j*9,70,d,ink,5);
      }
      if(s.replay && (impact || (flight && p>.75))) {
        const before=d!==shot.side;
        panel(x-30,115,60,17,before?'#3f5277':mint);
        text(before?'БЫЛО':'ТЕПЕРЬ',x,123,7,before?ice:ink);
        if(before) {
          g.save();g.globalAlpha=.32;
          goalie({...s,x:d*46,mood:'sad',saved:false,after:1,vx:0});
          g.restore();
        }
      }
      if(review || (aiming && marked)) {
        const c=review?(s.mode==='learning' && marked?mint:aqua):gold;
        panel(x-34,115,68,22,c);
        text(d<0?'← ЛЕВО':'ПРАВО →',x,126,8,ink);
      }
    }
    if(aiming) {
      const end=X(s.aim);
      for(let i=0;i<9;i++) {
        const k=((i+t*2)%9)/10;
        disk(start+(end-start)*k,289-84*k,2,2,s.focus<0?'#266699':ink);
      }
      if(s.focus<0) {
        const x=X(s.aim);
        for(const d of [-1,1]) arrow(x+d*10,195,-d,ink);
      }
    }
    s.rings.forEach(ring);
    if(aiming||flight) stick();
    if(aiming || s.mode==='sync') {
      light(start,300,42,hue+'99');
      for(let j=0;j<4;j++) {
        const a=t*1.4+j*tau/4;
        px(start+Math.cos(a)*25-1,300+Math.sin(a)*20-1,3,3,ice);
      }
      g.save();g.translate(start,300);g.scale(1.48,1.48);puck(0,0,s.color);g.restore();
    }
    if(review) {
      for(let j=0;j<22;j++) {
        const [x,y]=trail((j+((t*3)%1))/22);
        if(y<112||y>141) disk(x,y,2,2,j%2?hue:ice);
      }
      if(s.mode==='learning') {
        const q=ease(clamp(s.age/1.05)), x=finish+(X(s.x*.98275)-finish)*q;
        const y=85-Math.sin(q*Math.PI)*42-29*q;
        light(x,y,24,'#a352ffcc');bolt(x,y,.76);
      }
    }
    goalie();
    if(flight) {
      for(let j=9;j>0;j--) {
        const [x,y]=trail(Math.max(0,p-j*.011));
        g.globalAlpha=.65-j*.065;
        disk(x,y,10-j*.6,6,p>.44 && shot.bolt?gold:hue);
      }
      g.globalAlpha=1;
      const [x,y]=trail(p);
      const k=1.48-.63*p;
      g.save();g.translate(x,y);g.scale(k,k);puck(0,0,s.color);
      if(p>.44 && shot.bolt) bolt(0,-13,.55);
      g.restore();
      if(shot.bolt && p>=.44 && p<.64 && !s.reduced) {
        for(const d of [-1,1]) {
          let prev=gate;
          for(let j=1;j<=6;j++) {
            const nx=gate+d*(17+7*Math.sin(t*23+j*8));
            line(prev,201-j*5,nx,196-j*5,gold,2);
            prev=nx;
          }
        }
      }
      glowBurst(gate,195,(p-.44)*3,shot.bolt?gold:aqua);
    }
    if(impact||review) {
      const y=caught?92+Math.min(1,s.age*2)*62:82;
      if(!caught || s.age<.72) {
        const x=finish-(caught?Math.sign(shot.side)*Math.min(1,s.age*3)*side*.37:0);
        puck(x,y,s.color);
        if(shot.bolt && !caught) bolt(x,y-16,.6);
      }
      if(impact) {
        const missed=s.target&&!shot.hit;
        const c=missed?'#ff739e':caught?mint:gold;
        glowBurst(finish,92,s.age/.72,c);
        if(s.target) {
          panel(finish-28,115,56,19,c);
          text(missed?'МИМО':'В ЦЕЛЬ',finish,124,7,ink);
          if(missed) {
            panel(X(.455*s.target)-28,115,56,19,gold);
            text('ЦЕЛЬ',X(.455*s.target),124,7,ink);
          }
        }
      }
    }
  }
  window.AIZTrickArt={draw};
})();
