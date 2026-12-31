/* AI ZERO • ледовая арена. Отдельный статичный слой для трибун и льда.
   Игровые координаты X от -100 до 100 совпадают с координатами API. */
(() => {
  'use strict';
  const ink = '#071431', steel = '#2c477f', ice = '#e6feff', cyan = '#37faff',
    pink = '#ff456f', violet = '#985fff', gold = '#ffdc56';
  const round = Math.round, sin = Math.sin, abs = Math.abs;

  function create(canvas, attack=false) {
    const screen = canvas.getContext('2d', {alpha:false});
    const bg = document.createElement('canvas');
    let g, W, cx, side, reach, clock, t, reduced;
    const px = (x,y,w,h,c) => {
      g.fillStyle = c;
      g.fillRect(round(x), round(y), round(w), round(h));
    };
    function line(x,y,x2,y2,c,n=1) {
      const steps = Math.ceil(Math.max(abs(x2-x),abs(y2-y))) || 1;
      for(let i=0;i<=steps;i++) px(x+(x2-x)*i/steps,y+(y2-y)*i/steps,n,n,c);
    }
    function disk(x,y,w,h,c) {
      for(let j=-h;j<=h;j++) {
        const d = round(w*Math.sqrt(1-(j/h)**2));
        px(x-d,y+j,2*d+1,1,c);
      }
    }
    function panel(x,y,w,h,c,b=ink) {
      px(x+2,y,w-4,h,b); px(x,y+2,w,h-4,b);
      px(x+2,y+2,w-4,h-4,c);
    }
    function text(str,x,y,size,c) {
      g.font = size+'px "Press Start 2P",monospace';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle=c; g.fillText(str,round(x),round(y+1));
    }
    function light(x,y,r,c) {
      const grad=g.createRadialGradient(x,y,0,x,y,r);
      grad.addColorStop(0,c); grad.addColorStop(1,c.slice(0,7)+'00');
      px(x-r,y-r,r*2,r*2,grad);
    }
    function shade(y,h,colors) {
      const grad=g.createLinearGradient(0,y,0,y+h);
      colors.forEach((c,i)=>grad.addColorStop(i/(colors.length-1),c));
      return grad;
    }
    function arrow(x,y,d,c,n=4) {
      for(let i=-n;i<=n;i++) px(x-abs(i)*d,y+i,3,1,c);
    }
    const rink = y => round(side*(.76+y*.00081));
    const pos = (x,y) => cx+x*side*(.76+y*.00081)/100;
    const unit = () => rink(275)/100;
    function build() {
      g=bg.getContext('2d');
      let seed=812;
      const rand=n=>{ seed=(seed*16807)%2147483647; return Math.floor(seed*n/2147483647); };
      // Приглушённые ряды сидений и свет под крышей арены.
      px(0,0,W,360,shade(0,360,['#090f28','#17335a','#0d2044','#070f25']));
      for(let y=35;y<340;y+=37) {
        px(0,y+7,W,27,shade(y+7,27,['#07142aaa','#0d224400']));
        px(0,y+4,W,2,'#34568b4d');
        for(let x=cx%30-30;x<W;x+=30) {
          px(x+3,y-10,23,11,'#08143288');
          px(x+5,y-12,19,3,'#30518755');
          px(x+1,y-2,27,4,'#10234c');
        }
      }
      for(const d of [-1,1]) {
        const x=cx+d*round(W*.36);
        const hue=d<0?'#2798ff':'#8c69ff';
        light(x,32,175,hue+'33');
        g.fillStyle=shade(13,238,['#8eeaff42','#8eeaff0d','#8eeaff00']);
        g.beginPath(); g.moveTo(x-15,13);g.lineTo(x+15,13);
        g.lineTo(x-d*88+72,251);g.lineTo(x-d*88-72,251);g.fill();
        panel(x-22,4,44,13,steel);
        for(let i=-2;i<=2;i++) px(x+i*8-3,7,6,6,'#a8defa');
        light(x,13,52,'#65cfff70');
      }
      px(0,57,W,3,'#09162e');
      px(0,58,W,1,'#467ba8');
      // Перспектива ледовой площадки и бортов.
      const surface=shade(78,265,['#6295c9','#a2e3ed','#c1eff1','#99d9ed','#82bde0']);
      for(let y=77;y<351;y++) {
        const r=rink(y);
        px(cx-r-16,y,2*r+32,1,ink);
        px(cx-r-12,y,2*r+24,1,steel);
        px(cx-r-8,y,2*r+16,1,ice);
        px(cx-r-4,y,2*r+8,1,'#376699');
        px(cx-r,y,2*r,1,surface);
      }
      for(let i=0;i<680;i++) {
        const y=83+rand(256), r=rink(y)-10,x=cx-r+rand(r*2);
        line(x,y,x+rand(9)-4,y+rand(6)-3,rand(2)?'#ffffff26':'#2369a11a');
      }
      for(const d of [-1,1]) {
        const edge=d===1?pink:cyan;
        for(let y=84;y<345;y+=32) {
          const x=cx+d*(rink(y)+11);
          line(x,y,x+d*4,y+26,edge,2); px(x-3,y,8,2,ink);
        }
        // Тени бортов, разметка вбрасывания.
        for(let y=82;y<337;y++) {
          const r=rink(y);
          px(d===1?cx+r-7:cx-r,y,7,1,'#14549b32');
        }
        const x=pos(d*69,231);
        disk(x,231,20,13,'#c063895e'); disk(x,231,18,12,'#abe3ef');
        disk(x,231,3,2,'#bb648d91'); px(x-15,230,8,1,'#c4567d9a'); px(x+7,230,8,1,'#c4567d9a');
        for (const z of [-1,1]) px(pos(d*70,139)+z*3,138,3,3,'#467eb9');
      }
      for(const y of [128,250]) px(cx-rink(y),y,rink(y)*2,2,'#306db866');
      px(cx-rink(181),181,rink(181)*2,3,'#da638077');
      for(let y=105;y<274;y+=7) px(cx-1,y,2,3,'#598cc15a');
      disk(cx,182,45,29,'#447eba66'); disk(cx,182,42,27,'#b3eaf0');
      disk(cx,182,37,23,'#609aca55'); disk(cx,182,36,22,'#b0e6f0');
      for(const d of [-1,1]) {
        for(let i=0;i<3;i++) px(cx+d*(27-i*4)-6,176+i*4,12,3,'#559bc6');
        px(cx+(d<0?-13:2),172,11,20,'#5196be');
        px(cx+(d<0?-10:5),176,5,12,'#b0e6f0');
      }
      if(attack) {
        const w=round(side*.77);
        disk(cx,96,w,24,'#438bc6');
        disk(cx,96,w-2,22,'#60cce6');
        panel(cx-w,48,2*w,46,'#10204a');
        for(let x=cx-w+4;x<cx+w-7;x+=8) {
          for(let y=53;y<89;y+=8) {
            line(x,y,x+7,y+7,'#305184');
            line(x+7,y,x,y+7,'#274374');
          }
        }
        panel(cx-w-4,45,2*w+8,9,'#fe4677');
        px(cx-w,47,2*w,2,'#ffd7da');
        for(const d of [-1,1]) {
          const x=cx+w*d;
          panel(x-5,46,11,54,'#ec3366');
          px(x-2,50,3,45,'#ffb3af');
          disk(x,99,5,3,ink);disk(x,99,3,2,pink);
          light(x,97,26,'#ff247261');
        }
        panel(cx-76,4,152,37,steel);
        panel(cx-72,7,144,31,'#041128');
        px(0,342,W,18,'#071630');
        for(let x=0;x<W;x+=20) px(x,344,16,2,'#34527e');
        return;
      }
      // Тёмная сеть, красная рама и голубая площадь ворот.
      const goal=round(side*.84);
      disk(cx,295,goal,28,'#408dbb'); disk(cx,295,goal-2,27,'#52bfe2');
      px(cx-goal,297,goal*2,32,ink);
      for(let x=cx-goal+3;x<cx+goal-6;x+=8) {
        for(let j=0;j<4;j++) {
          const y=298+j*8;
          line(x,y,x+7,y+7,'#36527b');line(x,y+7,x+7,y,'#48608b');
        }
      }
      for(const d of [-1,1]) {
        const x=cx+d*goal;
        panel(x-5,289,11,45,'#eb3857');
        px(x-2,291,3,40,'#ffb3af');
        disk(x,290,5,3,ink);disk(x,290,3,2,'#ff5d66');
      }
      panel(cx-goal-5,327,goal*2+10,9,'#e6425b'); px(cx-goal,329,goal*2,2,'#ffcccc');
      px(0,340,W,20,ink); px(0,341,W,2,steel);
      for(let i=0;i<W;i+=18) {px(i,346,15,3,'#22477d');px(i,351,15,1,steel);}
      const r=rink(80)+16;
      panel(cx-r,60,2*r,27,steel);
      px(cx-r+3,63,2*r-6,19,'#101d44');
      for(let i=-r+6;i<r-6;i+=9) {
        px(cx+i,66,6,3,i>0?'#cc668a':'#46a6df');
        px(cx+i,73,6,5,'#294a79');
      }
      px(cx-r+4,82,2*r-8,3,ice);
      panel(cx-68,7,136,46,steel); panel(cx-64,10,128,40,'#041128');
      for(let d of [-1,1]) {
        px(cx+d*63,15,2,30,d<0?cyan:pink);
      }
    }

    function launcher(x,active,color,power) {
      disk(x,87,20,6,'#28498285');
      panel(x-17,55,34,32,steel); panel(x-13,52,26,17,'#4872b2');
      px(x-10,55,20,3,'#93b7ed');px(x-8,60,16,3,ink);
      for(const d of [-1,1]) {
        panel(x+d*16-4,63,9,20,'#49659a');
        px(x+d*16-2,66,4,12,active?color:'#122448');
      }
      panel(x-13,66,26,23,'#122044');
      disk(x,78,10,8,'#38557e');disk(x,79,8,6,ink);
      if(active) {
        light(x,79,32,color+'aa');
        disk(x,79,7,5,color);disk(x,78,4,3,ice);
        px(x-8,60,power*16,3,gold);
      }
    }
    function puck(x,y,col) {
      g.save(); g.translate(x,y);
      x=0; y=0;
      const c=col==='red'?'#ff254b':'#2551fc';
      const glow=col==='red'?'#ff2b66':'#198fff';
      g.scale(1.16,1.16);
      light(x,y,20,glow+'b8');
      disk(x+1,y+6,10,4,'#0c254455');
      disk(x,y+2,10,8,ink); disk(x,y,10,8,ink);
      disk(x,y,8,6,c); disk(x,y-1,6,4,col==='red'?'#ff5164':'#3b85ff');
      px(x-4,y-4,5,2,ice);
      if(col==='red') px(x-3,y,7,2,ice);
      else {px(x-1,y-2,2,5,ice);px(x-3,y,6,1,ice);}
      g.restore();
    }

    function lens(s,y) {
      const x=pos(s.lens,y), goal=pos(s.shot.x,y), locked=s.lock>0;
      const pulse=sin(t*4);
      const c=locked?'#8bff9a':cyan;
      if(!locked) {
        const d=Math.sign(goal-x);
        const distance=abs(goal-x);
        if(distance>62) {
          const mid=(x+goal)/2+d*(3+pulse*2);
          for(let i=-1;i<=1;i++) arrow(mid+i*7,y,d,ink,5);
        }
        g.beginPath();g.arc(goal,y,18+pulse*2,0,Math.PI*2);
        g.lineWidth=2;g.strokeStyle='#ffffffdf';g.stroke();
      }
      g.save();g.translate(x,y);
      const radius=23-3*s.lock;
      g.beginPath();g.arc(0,0,radius,0,Math.PI*2);
      g.lineWidth=4;g.strokeStyle=ink;g.stroke();
      g.lineWidth=1.5;g.strokeStyle=c;g.stroke();
      for(const d of [-1,1]) for(const h of [-1,1]) {
        px(d*24-1,h*24-1,2,-h*9,ink);
        px(d*24-1,h*24-1,-d*9,2,ink);
      }
      if(locked) {
        g.beginPath();g.arc(0,0,26,-Math.PI/2,Math.PI*(2*s.lock-.5));
        g.lineWidth=3;g.strokeStyle='#137650';g.stroke();
      } else {
        px(-6,-1,12,2,ink);px(-1,-6,2,12,ink);
        px(-1,-1,2,2,ice);
      }
      g.restore();
    }

    function keeper(s) {
      const x=pos(s.x,275), y=291;
      const lunge=reduced?0:Math.sin(Math.PI*Math.min(1,s.after/.5));
      const stride=reduced?0:Math.min(1,abs(s.vx)/180);
      const lean=reduced?0:s.vx*.015, happy=s.saved && lunge>0;
      const radius=round(reach*unit());
      if(stride>.05) {
        const sign=Math.sign(s.vx);
        for(let i=0;i<6;i++) {
          const p=(t*2+i/6)%1;
          g.globalAlpha=(1-p)*stride;
          px(x-sign*(15+30*p),y+4-10*sin(p*Math.PI),3,2,ice);
        }
        g.globalAlpha=1;
      }
      disk(x,y+5,radius,6,'#17598070');
      light(x,y,38,'#4efbff80');
      g.save();g.translate(x,y);
      for(const d of [-1,1]) {
        const a=d*(11+stride*3);
        g.save();g.translate(0,stride*sin(t*16)*d*2);
        panel(a-8,-10,16,13,steel);
        px(a-6,-7,11,3,ice);px(a-5,-3,10,2,cyan);
        px(a-8,3,16,2,ink);
        px(a-5,5,12,1,ice);g.restore();
      }
      g.translate(lean,lunge*3+sin(t*3)+stride*1.6);
      panel(-15,-25,30,20,'#345db1');
      px(-12,-19,24,4,'#98c9ff');panel(-8,-19,16,14,ink);
      px(-3,-17,6,9,cyan); px(-1,-16,2,7,ink);px(0,-16,2,2,ice);
      if(!s.ceremony) for(const d of [-1,1]) {
        const a=d*(radius-6)-lean, b=-13-lunge*(happy?13:4)-stride*d*Math.sign(s.vx)*4;
        line(d*11,-20,a,b,ink,6); line(d*12,-20,a,b,'#4567b1',3);
        panel(a-8,b-8,17,18,'#afdaf6');
        px(a-5,b-6,11,5,ice);px(a-6,b+1,13,5,'#3b5ea3');
        px(a-4,b+2,9,2,cyan);
      }
      disk(0,-44,11,8,ink);disk(0,-44,9,7,'#422469');
      px(-1,-56,2,6,steel);disk(0,-56,3,3,ink);
      disk(0,-56,2,2,s.auto?gold:cyan);
      for(let i=0;i<8;i++) {
        const a=(i%4)*4-7,b=-48+Math.floor(i/4)*3;
        px(a,b,2,2,i<s.memory*8?(i%2?'#ff8bdf':'#cc93ff'):'#613899');
      }
      px(-5,-50,5,1,ice);
      panel(-21,-44,42,25,'#3662aa');px(-17,-42,34,2,'#83bcff');
      for(const d of [-1,1]) panel(d*21-3,-38,7,13,cyan);
      panel(-18,-40,36,19,'#051327');
      px(-14,-38,28,1,'#183659');
      const c=s.mood==='sad'?pink:cyan;
      for(const d of [-1,1]) {
        const a=8*d+lean;
        if(s.mood==='sleep'||t%4.5>4.36) px(a-3,-31,6,1,c);
        else if(happy||s.mood==='happy') {
          px(a-2,-35,5,2,c);px(a-3,-34,2,3,c);px(a+2,-34,2,3,c);
        } else {
          px(a-2,-35,5,6,c);px(a-1,-35,2,2,ice);
          if(s.mood==='sad') line(a-3*d,-35,a+3*d,-38,ink,2);
        }
        light(a,-32,7,c+'55');
      }
      px(-2,-26,5,1,c);
      const z=s.mood==='sad'?-25:-27;
      px(-3,z,1,1,c);px(3,z,1,1,c);
      g.restore();
    }

    function draw(s) {
      clock=s.time; reduced=s.reduced; t=reduced ? .5 : clock;
      g=screen;g.setTransform(2,0,0,2,0,0);
      g.imageSmoothingEnabled=false;
      g.drawImage(bg,0,0);
      text(s.board,cx,23,9,s.boardColor||cyan);
      text(s.sub,cx,39,7,ice);
      const a=s.shot, col=a.color==='red'?'#ff4269':'#3976ff';
      for(const k of [-55,0,55]) launcher(pos(k,90),s.mode==='charge' && a.from===k,col,s.power);
      const snapY=90+185*s.camera, r=rink(snapY);
      for(let i=-r+3;i<r-4;i+=9) px(cx+i,snapY,5,1,'#234482a6');
      for(const d of [-1,1]) {
        const x=cx+d*(r+7);
        panel(x-10,snapY-9,21,17,steel); px(x-5,snapY-11,7,3,ink);
        disk(x,snapY,6,6,ink);disk(x,snapY,4,4,cyan);disk(x,snapY,2,2,'#186bb4');
        px(x-2,snapY-2,2,2,ice);
      }
      if(s.flash>0) {
        g.globalAlpha=s.flash;
        px(cx-r,snapY-2,r*2,4,ice);light(pos(a.x,snapY),snapY,38,'#f8ffffb0');
        g.globalAlpha=1;
      }
      if(s.help || s.decision) {
        const aim=s.help ? a.to : s.decision*52;
        const x=pos(aim,275);
        const b=round(reach*unit());
        const c=s.help?'#067c97':'#17639e';
        disk(x,281,b,9,c); disk(x,280,b-3,7,gold);
        for(let i=0;i<3;i++) arrow(x+(i-1)*8,280,Math.sign(aim),ink);
        for(let i=0;i<5;i++) {
          const y=243+round(sin(t*6)*3);
          px(x-8+i,y+i,17-i*2,2,c);
        }
        if(s.help) {
          for(let j=0;j<8;j++) {
            const y=188+j*7;
            const p=(y-90)/185;
            px(pos(a.from+(a.to-a.from)*p,y)-1,y,3,3,'#00688a');
          }
        }
      }
      if(['flight','hold','think','aim','photo'].includes(s.mode)) {
        for(let j=8;j>=1;j--) {
          const p=Math.max(0,s.progress-j*.015), y=90+185*p;
          g.globalAlpha=(9-j)*.075;
          disk(pos(a.from+(a.to-a.from)*p,y),y,8-j/2,4,col);
        }
        g.globalAlpha=1;
        const y=90+185*s.progress;
        puck(pos(a.from+(a.to-a.from)*s.progress,y),y,a.color);
        if(s.mode==='aim') lens(s,y);
        if(s.mode==='photo' && !reduced) {
          g.globalAlpha=s.flash*.55;
          px(0,0,W,360,ice);
          g.globalAlpha=1;
        }
      }
      if(s.streak>=3 && abs(s.vx)>10 && !reduced) {
        for(let j=1;j<=6;j++) {
          const x=pos(s.x,275)-Math.sign(s.vx)*(12+j*4);
          px(x,283+j,5,2,j%2?gold:cyan);
        }
      }
      keeper(s);
      if(s.mode==='impact' && !reduced) {
        // Волна от удара зажигает бортовые огни и уходит к трибунам.
        const k=Math.min(1,s.after/.72), c=s.saved?'#7dffb0':'#ff4767';
        for(const d of [-1,1]) {
          for(let j=0;j<10;j++) {
            const y=320-round(k*222)-j*5;
            if(y<90) continue;
            g.globalAlpha=(1-j/10)*(1-k);
            px(cx+d*(rink(y)+10)-3,y,6,6,c);
          }
          g.globalAlpha=1;
        }
        if(s.saved) {
          const x=pos(a.to,275);
          for(let j=0;j<48;j++) {
            const theta=j*Math.PI/24, radius=8+43*k;
            g.globalAlpha=1-k;
            px(x+Math.cos(theta)*radius,275+sin(theta)*radius*.6,3,2,ice);
          }
          g.globalAlpha=1;
        }
      }
      if(s.mode==='impact' && s.after<.68) {
        const x=pos(a.to,275), dt=s.after;
        const y=s.saved?275-dt*280+dt*dt*132:275+Math.min(43,dt*205);
        g.globalAlpha=Math.min(1,(.68-dt)*5);
        puck(x-(s.saved?dt*69*Math.sign(a.to):0),y,a.color);
        g.globalAlpha=1;
        if(!reduced) for(let j=0;j<24;j++) {
          const theta=j*2.4, r=dt*(30+(j%8)*20);
          g.globalAlpha=Math.max(0,1-dt*1.65);
          px(x+Math.cos(theta)*r,275+sin(theta)*r+dt*dt*65,3,3,j%2?ice:s.saved?cyan:pink);
        }
        g.globalAlpha=1;
        if(dt<.5 && s.saved) light(x,272,42,'#ffffff95');
        if(!s.demo && !s.auto && dt>.12) {
          const u=(dt-.12)/.56;
          const tx=x+(pos(s.x,275)-x)*u, ty=264-24*u-60*sin(u*Math.PI);
          light(tx,ty,16,'#af57ffbb');disk(tx,ty,4,4,violet);px(tx-1,ty-1,3,3,ice);
        }
      }
    }

    // Общий слой арены для дуэли и повтора.
    function arenaFrame(s) {
      t=s.reduced ? .5 : s.time; reduced=s.reduced; g=screen;
      g.setTransform(2,0,0,2,0,0);
      g.imageSmoothingEnabled=false;
      g.drawImage(bg,0,0);
      return {
        g,cx,side,px,line,disk,panel,light,arrow,puck,text,launcher,keeper,
        onLayer(context,paint) {
          const previous=g;
          g=context;
          try { paint(); } finally { g=previous; }
        },
        goalie(pose=s) {
          const x=pos(pose.x,275);
          g.save();g.translate(x,101);g.scale(.83,.83);g.translate(-x,-291);
          keeper(pose);g.restore();
        }
      };
    }

    function resize() {
      const rect=canvas.getBoundingClientRect();
      W=Math.max(272,Math.min(960,round(360*rect.width/rect.height)));
      cx=round(W/2); side=Math.min(210,cx-17);
      canvas.width=W*2; canvas.height=720;
      bg.width=W; bg.height=360;
      build();
    }
    function pointerX(x,y=275) {
      const b=canvas.getBoundingClientRect();
      return ((x-b.left)*W/b.width-cx)*100/(side*(.76+y*.00081));
    }
    return {resize, draw, attackFrame:arenaFrame, arenaFrame, pointerX, setReach(v){reach=v;}};
  }
  window.AIZRink={create};
})();
