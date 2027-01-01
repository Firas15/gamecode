/* Хоккейная телестудия. Время одного отрезка — 100 делений записи. */
(() => {
  'use strict';
  const ink='#071331',ice='#f4ffff',gold='#ffe267',mint='#55ffbb',cyan='#51faff';
  const tau=Math.PI*2;
  const clamp=x=>Math.max(0,Math.min(1,x));

  const smooth=x=>{const p=clamp(x);return p*p*(3-2*p);};

  // В слое шайбы край тумана перекрывает каждый пиксель отдельно.
  // Геометрия льда постоянна по высоте. Маску можно использовать повторно.
  const layer=document.createElement('canvas');
  const top=176,width=128,height=168;
  layer.width=width*2;layer.height=height*2;
  const fx=layer.getContext('2d');
  fx.setTransform(2,0,0,2,0,-top*2);
  const visibility=fx.createLinearGradient(0,200,0,268);
  for(const [y,alpha] of [[200,1],[208,.99],[214,.82],[221,.26],[226,.03],
                           [228,0],[248,0],[251,.1],[257,.66],[263,.97],[268,1]]) {
    visibility.addColorStop((y-200)/68,'rgba(0,0,0,'+alpha+')');
  }

  function draw(rink,s) {
    const {g,cx,side,px,line,panel,light,disk,text,puck,keeper,launcher,onLayer}=rink.arenaFrame(s);
    const t=s.reduced?0:s.time;
    const a=s.shot, col=a.color==='red'?'#ff365a':'#286cff';
    const X=x=>cx+x*side/100;
    const first=X(a.first),second=X(a.second);
    const tracing=s.mode==='trace'||s.mode==='checking'||s.mode==='wrong';
    const seeking=s.mode==='rewind';
    const passing=s.mode==='save'||s.mode==='demo';
    const frames=tracing||s.mode==='lock'||s.mode==='predict'||s.mode==='save';
    const correct=s.framesHelp||s.mode==='save'||s.mode==='predict';
    function path(frame) {
      if(frame<100) return [cx+(first-cx)*frame/100,84+46*frame/100];
      const q=(frame-100)/100;
      return [first+(second-first)*q,130+74*q];
    }
    function diamond(x,y,r,c) {
      for(let j=-r;j<=r;j++) px(x-r+Math.abs(j),y+j,2*(r-Math.abs(j))+1,1,c);
    }
    function prism() {
      const d=Math.sign(a.first);
      const x=first+14*d,y=119;
      light(x,y,39,'#ffb32da0');
      diamond(x,y+3,18,ink);diamond(x,y,17,ink);diamond(x,y,15,gold);
      diamond(x,y,12,'#e47827');diamond(x,y-1,9,'#752778');
      diamond(x,y-1,5,ice);
      line(x-10,y-4,x-2,y-12,ice,2);
      for(const z of [-1,1]) {
        const k=s.reduced?0:(t*.9+.35*z+1)%1;
        px(x+17*z,y-10-10*k,2,2,gold);
      }
    }
    function fog() {
      const r=Math.floor(side*.94);
      const mist=g.createLinearGradient(0,211,0,269);
      ['#29125a00','#392069','#170f3e','#322565','#25195b00'].forEach((v,i)=>mist.addColorStop(i/4,v));
      px(cx-r,211,2*r,58,mist);
      // Три слоя движущейся дымки.
      for(let j=0;j<3;j++) {
        for(let i=-r;i<r;i+=4) {
          const wave=Math.sin(i*.055+t*(j%2?-1:1))*3+Math.sin(i*.112+t+j*3)*2;
          const y=220+j*11+wave;
          px(cx+i,y,4,13,['#9963eb59','#50308892','#7054c456'][j]);
          px(cx+i,y,4,2,'#be9fff3c');
        }
      }
      for(let i=0;i<24;i++) {
        const x=cx-r+8+((i*71+t*12)%(2*r-16));
        px(x,224+(i*17)%30,2,1,i%3?'#ae8bff':'#8cddff');
      }
      for(const d of [-1,1]) {
        const x=cx+d*r;
        panel(x-7,214,15,50,'#413779');
        for(let i=0;i<5;i++) px(x-3,219+i*9,6,4,i===Math.floor(t*4)%5?ice:'#b08aff');
        light(x,236,29,'#9b69ffa4');
      }
    }
    // Небольшие завихрения на границе тумана. Внутри полосы след не виден.
    function wake(frame,sign) {
      if(s.reduced) return;
      const [x,y]=path(frame);
      const age=(s.frame-frame)*.0088+(s.mode==='impact'?s.age:0);
      if(age<-.12 || age>.48) return;
      const u=clamp((age+.12)/.6);
      const strength=Math.sin(Math.PI*u)**2;
      g.save();
      g.globalAlpha=strength*.65;
      light(x,y,28,(a.color==='red'?'#ff8bcd':'#73edff')+'b8');
      for(const d of [-1,1]) {
        for(let i=0;i<5;i++) {
          const q=clamp(u*1.35-i*.085);
          const xx=x+d*(4+(16+i*3)*q);
          const yy=y+sign*(Math.sin(q*Math.PI)*9-i*2);
          g.globalAlpha=strength*(1-q)*.65;
          disk(xx,yy,7-i*.7,3,i%2?'#b499ff':'#8c7add');
          px(xx-2,yy+sign*3,4,1,ice);
        }
      }
      g.restore();
    }
    // Сдвигаем стойку на расстояние до перчатки, чтобы шайба
    // вышла из тумана рядом с Нуликом и не закрывала его лицо.
    function catchPose() {
      const hand=Math.sign(second-X(s.answer*s.spacing))||1;
      const weight=s.mode==='save'?smooth(s.age/.8):1-smooth((s.age-.18)/.56);
      const reach=Math.max(24,Math.round(side*.98*.2)-6);
      g.save();
      g.translate(-hand*reach*weight,0);
      keeper(s);
      g.restore();
    }
    function throughMist() {
      const elapsed=s.mode==='impact'?s.age:0;
      const endX=X(s.answer*s.spacing);
      const [x,y]=path(s.frame);
      const left=Math.round(x)-width/2;
      fx.save();
      fx.clearRect(0,top,width,height);
      fx.translate(-left,0);
      onLayer(fx,()=>{
        if(!s.reduced) {
          const fade=1-smooth(elapsed/.17);
          for(let j=9;j>=1;j--) {
            const f=s.frame-j*2.35+elapsed/.0088;
            if(f<=200||f>300) continue;
            const [u,v]=path(f);
            fx.globalAlpha=fade*(10-j)*.065;
            disk(u,v,9-j*.68,5,col);
          }
        }
        fx.globalAlpha=1;
        if(s.mode!=='impact') {
          puck(x,y,a.color);
        } else if(!s.saved) {
          puck(endX,278+34*clamp(elapsed/.72),a.color);
        } else {
          // После сейва шайба отскакивает обратно под край дымки.
          const k=clamp(elapsed/.5);
          const d=Math.sign(second-endX)||1;
          fx.globalAlpha=1-smooth(k);
          puck(endX+d*42*k,278-57*k,a.color);
        }
      });
      fx.restore();
      fx.save();
      fx.globalCompositeOperation='destination-in';
      fx.fillStyle=visibility;fx.fillRect(0,top,width,height);
      fx.restore();
      g.drawImage(layer,left,top,width,height);
    }
    function frameMark(x,y,n) {
      const c=n===1?gold:cyan;
      for(const d of [-1,1]) for(const h of [-1,1]) {
        px(x+d*16-1,y+h*15-1,-d*7,2,c);
        px(x+d*16-1,y+h*15-1,2,-h*7,c);
      }
      const bx=x+(x>cx?-26:26);
      panel(bx-8,y-9,17,18,c);text(String(n),bx,y,9,ink);
    }
    function beam(x1,y1,x2,y2,c) {
      const n=Math.ceil(Math.hypot(x2-x1,y2-y1)/8);
      for(let j=0;j<n;j++) {
        const k=(j+(t*2)%1)/n;
        disk(x1+(x2-x1)*k,y1+(y2-y1)*k,2,2,c);
      }
    }
    // Сумеречный лёд и свет от камер.
    px(0,0,cx*2+1,360,'#140c4040');
    for(let y=85;y<290;y++) {
      const r=Math.round(side*(.76+y*.00081));
      px(cx-r,y,2*r,1,'#0e28617b');
    }
    text(s.board,cx,23,Math.min(9,115/s.board.length),s.boardColor||cyan);
    text(s.sub,cx,39,Math.min(7,115/s.sub.length),ice);
    launcher(cx,s.mode==='charge',col,clamp(s.age/.7));
    if(a.first) prism();
    if(seeking) {
      const r=side*.865;
      const c=s.inBand?mint:gold;
      px(cx-r,121,2*r,18,s.inBand?'#56ffb95c':'#ffe2673b');
      px(cx-r,129,2*r,2,c);
      for(const d of [-1,1]) {
        const x=cx+d*r;
        panel(x-8,120,17,21,c);
        px(x-3,125,6,11,ink);
        light(x,130,27,c+'a0');
      }
    }
    fog();
    if(['demo','save','predict'].includes(s.mode)) {
      const x=X(s.choice*s.spacing);
      disk(x,281,side*.19,7,'#6bfdeb86');
      if(s.mode==='predict' && s.test) {
        const guess=X(s.guess*s.spacing);
        const same=s.guess===s.choice;
        panel(guess-26,301,52,21,gold);
        text(same?'ОБА':'ТЫ',guess,311,8,ink);
        if(!same) {
          panel(x-26,301,52,21,mint);
          text('НУЛИК',x,311,8,ink);
        }
      }
    }
    // При запуске повтора убираем разметку и снимки до входа в туман.
    g.save();
    if(s.mode==='save') g.globalAlpha=1-smooth(s.age/.32);
    if(frames && a.first) {
      beam(first,130,second,204,ice);
      if(correct) beam(second,204,X(s.choice*s.spacing),278,mint);
      else if(tracing && s.hover!==null) beam(second,204,X(s.hover*s.spacing),278,gold);
      // Два одинаковых шага за одинаковое время. На проверке не раскрываем ответ.
      if(!s.reduced && (tracing || s.mode==='predict')) {
        const extend=correct && s.mode!=='checking';
        const k=(s.age*1.35)%(extend?2:1);
        const u=first+(second-first)*k,v=130+74*k;
        const c=k<1?ice:mint;
        light(u,v,17,c+'bd');disk(u,v,5,4,ink);disk(u,v,4,3,c);
      }
      puck(first,130,a.color);frameMark(first,130,1);
    }
    if(frames && !a.first && s.mode!=='save') {
      puck(second,204,a.color);
      panel(second-35,166,70,19,gold);
      text('МОЛНИЯ',second,175,8,ink);
    }
    if(s.mode!=='save' && (seeking||(frames && a.first))) {
      if(seeking) g.globalAlpha=.55;
      puck(second,204,a.color);frameMark(second,204,2);
      g.globalAlpha=1;
    }
    g.restore();
    if(passing || s.mode==='impact') {
      wake(221,-1);
      wake(271,1);
    }
    if(tracing) {
      for(const d of [-1,0,1]) {
        const x=X(d*s.spacing),r=Math.floor(side*.25);
        const chosen=s.hover===d, wrong=s.mode==='wrong' && s.bad===d;
        const c=wrong?'#ff739e':s.framesHelp && d===s.choice?mint:chosen?gold:cyan;
        if(chosen || (s.framesHelp && d===s.choice)) light(x,281,40,c+'88');
        panel(x-r,268,2*r,47,ink,c);
        px(x-r+3,271,r*2-6,20,wrong?'#702447':'#184368');
        if(d===0) {disk(x,281,6,6,c);disk(x,281,3,3,ink);}
        else {
          px(x-9,280,18,3,c);
          for(let j=-6;j<=6;j++) px(x+d*(8-Math.abs(j))-1,281+j,3,2,c);
        }
        text(['ЛЕВО','ЦЕНТР','ПРАВО'][d+1],x,302,8,c);
      }
    } else if(s.mode==='save'||(s.mode==='impact'&&s.saved)) catchPose();
    else keeper(s);
    if(passing || s.mode==='impact') throughMist();
    if(s.mode==='inbound'||seeking) {
      const [x,y]=path(s.frame);
      if(!seeking && !s.reduced) {
        for(let j=7;j>=1;j--) {
          const [u,v]=path(Math.max(0,s.frame-j*2.7));
          g.globalAlpha=(8-j)*.08;
          disk(u,v,8-j*.6,5,col);
        }
      }
      g.globalAlpha=1;
      if(s.inBand && seeking) light(x,y,35,'#61ffb9de');
      puck(x,y,a.color);
      if(a.bolt && s.frame<100) {
        panel(x+10,y-14,13,16,gold);
        line(x+17,y-11,x+14,y-6,ink,2);line(x+14,y-6,x+18,y-6,ink,2);
        line(x+18,y-6,x+15,y-2,ink,2);
      }
      g.globalAlpha=1;
      if(!s.reduced && s.frame>=100 && s.frame<141 && !seeking && a.first) {
        const k=(s.frame-100)/41;
        for(let i=0;i<17;i++) {
          const theta=tau*i/17;
          px(first+Math.cos(theta)*(10+k*27),130+Math.sin(theta)*(10+k*25),2,2,i%2?gold:ice);
        }
      }
    }
    if(s.mode==='impact') {
      const k=clamp(s.age/.72),x=X(s.answer*s.spacing);
      const c=s.saved?mint:gold;
      if(s.saved && k<1 && !s.reduced) {
        g.globalAlpha=1-k;
        for(let j=0;j<32;j++) {
          const a=tau*j/32,r=14+k*(32+j%5*4);
          px(x+Math.cos(a)*r,278+Math.sin(a)*r*.72,3,3,j%2?c:ice);
        }
        g.globalAlpha=1;
      }
    }
    if(s.mode==='lock') light(first,130,42,'#eaffff'+Math.round(205*(1-clamp(s.age/.5))).toString(16).padStart(2,'0'));
  }
  window.AIZMotionArt={draw};
})();
