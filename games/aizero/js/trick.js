/* Перехитри Нулика. Стреляем через кольца, разбираем ошибки, проверяем навык. */
(() => {
  'use strict';
  const sideName=d=>d<0?'влево':'вправо';
  const name=c=>c==='blue'?'Синяя':'Красная';
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const gold='#ffe56b', mint='#7effb5';

  function start(ctx,play) {
    ctx.work.innerHTML=`
      <div class="hk-status trick-status">
        <div id="trick-stage"></div>
        <div id="trick-steps"></div>
      </div>
      <div class="hk-field">
        <canvas id="rink" tabindex="0" aria-label="Направь шайбу в кольцо. Стрелки выбирают цель, пробел бьёт."></canvas>
        <div id="hk-shade">
          <section id="hk-talk" role="dialog" aria-labelledby="hk-words">
            <div class="hk-speaker"><canvas id="hk-portrait"></canvas><div><b>НУЛИК</b><p id="hk-words"></p></div></div>
            <div id="hk-demo"></div>
            <button type="button" id="hk-go"></button>
          </section>
        </div>
      </div>
      <div class="hk-controls trick-controls">
        <button type="button" data-side="-1" aria-label="Влево">←</button>
        <div id="hk-hint" aria-live="polite"></div>
        <button type="button" data-side="1" aria-label="Вправо">→</button>
      </div>`;
    const el=id=>document.getElementById('hk-'+id);
    const canvas=document.getElementById('rink'), field=canvas.parentElement;
    const rink=AIZRink.create(canvas,true);
    rink.setReach(20);
    const portrait=ZeroBot.create(el('portrait'), {sleepAfter:600000});
    const listeners=new AbortController();
    const on=(target,type,fn)=>target.addEventListener(type,fn,{signal:listeners.signal});
    const s={mode:'dialog',time:0,age:0,after:1,x:0,vx:0,memory:.6,mood:'idle',auto:true,
      board:'ДУЭЛЬ',sub:'АРЕНА 02',rings:[],start:0,aim:0,focus:-1,gate:0,progress:0,color:play.color,
      reduced:matchMedia('(prefers-reduced-motion: reduce)').matches};
    let frameId, last=0, next=null, pointer=null, keyboard=-1, attempt=0, locked=false;
    const sides=[...ctx.work.querySelectorAll('[data-side]')];
    function mode(m) {
      s.mode=m; s.age=0; s.drag=false; pointer=null;
      ctx.work.dataset.phase=m;
      for(const b of sides) b.disabled=m!=='aim' && m!=='label';
    }
    function hint(str) {el('hint').textContent=str;}
    function board(title,sub,c) {s.board=title;s.sub=sub;s.boardColor=c;}
    function status() {
      const test=play.step>=3 && s.mode!=='learning';
      document.getElementById('trick-stage').textContent=test?'ПОПАДАНИЯ В ЦЕЛЬ':'ИСПРАВЛЕНО ОШИБОК';
      const n=test?4:2, filled=test?play.botSaves:play.learned;
      document.getElementById('trick-steps').innerHTML=Array.from({length:n},(_,i)=>
        '<i class="'+(i<filled?'lit':'')+'"></i>').join('')+' '+filled+' / '+n;
      s.memory=.6+.2*play.learned;portrait.brain(s.memory);
    }
    function talk(words,button,fn,face='curious',extra='') {
      mode('dialog'); next=fn; el('shade').hidden=false;
      el('words').textContent=words; el('go').textContent=button+'  ›';
      el('demo').innerHTML=extra;
      portrait.set(face);portrait.draw();
      el('go').focus({preventScroll:true});
      hint('Нажми кнопку в окне или пробел');
      ctx.beep(640,.08,'triangle',.1);
      ctx.beep(860,.1,'triangle',.1,.07);
    }
    function advance() {
      if(!next||locked) return;
      const fn=next; next=null; el('shade').hidden=true;
      ctx.sfx.click(); fn();
    }
    function comparison(color) {
      const d=color==='blue'?-1:1;
      return '<div class="hk-examples">'+[false,true].map(bolt=>{
        const dir=bolt?-d:d;
        return `<div class="hk-snapshot"><div class="hk-snap"><i class="${color}"></i></div>
          <span class="${color}">${bolt?'С молнией':'Без молнии'}</span>
          <b>${dir<0?'← ВЛЕВО':'ВПРАВО →'}</b></div>`;
      }).join('')+'</div>';
    }
    async function send(body,ok) {
      mode('sync'); locked=true;
      try {
        const response=await ctx.act(body);
        if(!ctx.alive()) return;
        play=response.play;
      } catch {
        if(ctx.alive()) talk('Связь пропала. Продолжим с того же места?', 'ПОВТОРИТЬ',()=>send(body,ok),'confused');
        return;
      } finally { locked=false; }
      ok();
    }
    function aim() {
      mode('aim');status();
      sides.forEach(b=>b.hidden=play.step<2);
      s.step=play.step;s.color=play.color;s.target=play.target;
      s.shot=null;s.mood='idle';s.saved=false;s.after=1;s.replay=false;
      s.start=play.step<3?0:(Math.random()-.5)*.49;
      s.aim=0;s.focus=keyboard=-1;
      const single=play.step<2;
      const first=play.step===1||(!single && Math.random()<.5);
      s.rings=(single?[first]:[first,!first]).map((bolt,i)=>({
        bolt,x:single?0:i===0?-.44:.44,glow:0
      }));
      if(!single) sides.forEach((b,i)=>{
        const label=s.rings[i].bolt?'МОЛНИЯ':'ЛЁД';
        b.classList.add('ring-key');
        b.classList.toggle('bolt',s.rings[i].bolt);
        b.textContent=label;b.setAttribute('aria-label','Бросить через кольцо «'+label+'»');
      });
      if(single) {
        board('ТВОЙ БРОСОК',first?'МОЛНИЯ':'ЛЁД',first?gold:null);
        hint('Проведи шайбу к кольцу и отпусти');
      } else if(!s.target) {
        board('ЗАБЕЙ ГОЛ','КРАСНАЯ',gold);
        hint(attempt?'Через лёд я отбил! Попробуй молнию.':'Выбери кольцо, чтобы обмануть Нулика');
      } else {
        const dir=sideName(s.target);
        board('ЦЕЛЬ',dir.toUpperCase(),gold);
        hint(name(s.color)+' должна полететь '+dir+'. Выбери кольцо!');
        if(attempt) {
          const bolt=(s.color==='blue'?-1:1)!==s.target;
          hint(name(s.color)+' обычно летит '+sideName(s.color==='blue'?-1:1)+'. '+(bolt?'Молния меняет сторону.':'Лёд сохраняет сторону.'));
        }
      }
    }
    function shoot(i) {
      if(s.mode!=='aim') return;
      if(i<0) {
        hint('Попади в кольцо. Можно нажать прямо на него!');
        ctx.beep(180,.13,'triangle',.09);
        return;
      }
      s.selected=i;s.gate=s.rings[i].x;s.aim=s.gate;
      send({do:'shoot',rev:play.rev,bolt:s.rings[i].bolt},()=>{
        s.shot=play.last;
        launch(false);
      });
    }
    function launch(replay) {
      mode('flight');s.replay=replay;s.progress=0;s.mood='idle';s.after=1;
      s.saved=false;s.read=false;s.x=0;s.vx=0;
      board(replay?'ПОВТОР':'БРОСОК',name(s.color).toUpperCase(),replay?mint:null);
      hint(replay?'Та же шайба. Смотри, куда я поеду!':'Смотри, куда поедет Нулик');
      ctx.noise(.17,{freq:2300,to:260,vol:.2});
      ctx.beep(135,.15,'triangle',.17);
    }
    function prediction() {
      s.read=true;
      const a=s.shot;
      board('МОЙ ПРОГНОЗ',sideName(a.prediction).toUpperCase(),gold);
      const what=name(a.color)+(a.bolt && (s.replay||s.target)?' с молнией':'');
      hint(what+'! Еду '+sideName(a.prediction)+'!');
      ctx.beep(a.bolt?960:670,.14,'triangle',.12);
      if(a.bolt) ctx.beep(1320,.16,'triangle',.1,.08);
    }
    function impact() {
      mode('impact');
      const a=s.shot;
      s.saved=a.prediction===a.side;s.after=0;
      s.mood=s.saved?'happy':'sad';
      board(s.saved?'СЕЙВ!':'ГОЛ!',sideName(a.side).toUpperCase(),s.saved?mint:gold);
      if(s.target) {
        board(a.hit?'В ЦЕЛЬ!':'МИМО ЦЕЛИ',a.hit?'НУЛИК ОТБИЛ':'НУЖНО '+sideName(s.target).toUpperCase(),a.hit?mint:'#ff7996');
        hint(a.hit?'Ты попал в цель, а я угадал сторону!':'Ты бросил '+sideName(a.side)+'. Цель — '+sideName(s.target)+'.');
      } else if(!s.saved) hint('Я поехал '+sideName(a.prediction)+', а шайба — '+sideName(a.side)+'!');
      else if(s.replay) hint('Исправил ошибку! Теперь я успел.');
      else hint(name(a.color)+' без молнии. Я помню этот бросок!');
      if(s.target && a.hit) status();
      ctx.noise(.2,{freq:4600,to:500,vol:.2});
      const success=s.target?a.hit:s.saved;
      ctx.beep(success?590:290,.18,'triangle',.16);
      ctx.beep(success?890:460,.22,'square',.05,.11);
    }
    function review() {
      sides.forEach((b,i)=>{
        b.hidden=false;b.classList.remove('ring-key','bolt');
        b.textContent=i?'→':'←';b.setAttribute('aria-label',i?'Вправо':'Влево');
      });
      mode('label');board('ГДЕ ШАЙБА?','ПОКАЖИ МНЕ',gold);
      hint('Нажми на ту половину ворот, куда попала шайба');
    }
    function label(side) {
      if(s.mode!=='label') return;
      send({do:'label',rev:play.rev,side},()=>{
        if(play.phase==='label') {
          review();hint('Там был я. Посмотри, где осталась шайба!');
          ctx.beep(185,.15,'triangle',.11);return;
        }
        mode('learning');status();board('УЧУСЬ','НОВЫЙ ПРИМЕР',mint);
        hint(name(s.color)+' с молнией летит '+sideName(side)+'. Запомнил!');
        ctx.beep(660,.1,'triangle',.1);ctx.beep(990,.15,'triangle',.1,.16);
      });
    }
    function after() {
      if(s.replay) {
        attempt=0;
        if(play.step===2) talk('Теперь я ловлю синюю и с молнией, и без неё! А сможешь забить красной?', 'БЕРУ КРАСНУЮ',aim,'happy',comparison('blue'));
        else talk('Целься в жёлтую часть ворот. Я попробую отбить. Даже если поймаю, тебе засчитают попадание!', 'ПРОВЕРИТЬ',aim,'happy',comparison('red'));
      } else if(play.phase==='label') {
        if(s.step===1) talk('Я смотрел только на цвет. А молния повернула шайбу! Покажи, куда она попала.', 'ПОКАЗАТЬ',review,'confused');
        else review();
      } else if(s.step===0) {
        talk('Синяя полетела влево, как раньше. А теперь брось такую же через молнию!', 'ПОПРОБОВАТЬ',aim,'hello');
      } else if(play.phase==='done') {
        board('ДУЭЛЬ','ЗАВЕРШЕНА',mint);
        talk('Ты показал мне ошибки. Теперь я смотрю на цвет и на молнию. Старые броски я тоже помню!', 'ИТОГИ',finish,'happy',
          '<div class="hk-tip">Отбил все четыре броска в цель!</div>');
      } else {
        attempt=s.shot.hit?0:attempt+1;aim();
      }
    }
    async function finish() {
      mode('sync');hint('Сохраняю примеры…');
      await ctx.finish();
      if(ctx.alive()) talk('Не удалось сохранить результат.', 'ПОВТОРИТЬ',finish,'confused');
    }
    function drive(dt) {
      s.time+=dt;s.age+=dt;
      if(s.mode==='aim') {
        const speed=s.step<3||s.reduced?0:1.35+(s.step-3)*.28;
        if(speed) s.rings.forEach((r,i)=>{
          r.x=(i===0?-.44:.44)+.145*Math.sin(s.age*speed*(i?1.18:1));
        });
        if(keyboard>=0) s.aim=s.rings[keyboard].x;
        s.focus=nearest(s.aim);
        s.rings.forEach((r,i)=>{r.glow+=((s.focus===i?1:0)-r.glow)*(1-Math.exp(-dt*13));});
      } else if(s.mode==='flight') {
        const slower=s.step<3;
        const wait=slower ? .84 : .43;
        // Короткое замедление внутри кольца оставляет время на прогноз.
        s.progress=s.age<.52 ? .44*s.age/.52:.44+.56*clamp((s.age-.52-wait)/.78,0,1);
        if(s.progress>=.44 && !s.read) prediction();
        if(s.read) {
          const q=clamp((s.age-.52-wait*.5)/.83,0,1);
          const old=s.x;
          s.x=46*s.shot.prediction*q*q*(3-2*q);s.vx=(s.x-old)/dt;
        }
        if(s.progress>=1) impact();
      } else if(s.mode==='impact') {
        s.after=s.age;
        if(s.age>(s.target&&s.shot.hit?1.12:1.75)) after();
      } else if(s.mode==='learning') {
        const q=clamp((s.age-.7)/.7,0,1);
        s.x=46*s.shot.prediction*(1-q*q*(3-2*q));
        if(s.age>1.75) {
          s.shot={...play.last,prediction:play.last.replay};launch(true);
        }
      }
      if(s.mode==='aim' && Math.abs(s.x)>.01) {
        const old=s.x;
        s.x*=Math.exp(-dt*8);
        s.vx=(s.x-old)/dt;
      }
    }
    function nearest(x) {
      return s.rings.findIndex(r=>Math.abs(r.x-x)<.25);
    }
    function point(e) {
      const rect=canvas.getBoundingClientRect();
      return {x:clamp(rink.pointerX(e.clientX,296)/100,-.9,.9),y:(e.clientY-rect.top)*360/rect.height};
    }
    function aimAt(e) {
      const {x}=point(e);
      s.aim=x;keyboard=-1;s.focus=nearest(x);
    }
    function choose(d) {
      if(s.mode==='label') {label(d);return;}
      if(s.mode!=='aim') return;
      keyboard=d<0?0:s.rings.length-1;
      s.focus=keyboard;s.aim=s.rings[keyboard].x;
      hint('Кольцо «'+(s.rings[keyboard].bolt?'Молния':'Лёд')+'». Нажми пробел для удара');
    }
    on(canvas,'pointerdown',e=>{
      if(pointer!==null || e.button!==0) return;
      const {x,y}=point(e);
      if(s.mode==='label') {
        if(y<153 && Math.abs(x)>.05) label(Math.sign(x));
        else hint('Покажи левую или правую половину ворот наверху');
        return;
      }
      if(s.mode!=='aim') return;
      pointer=e.pointerId;canvas.setPointerCapture(pointer);
      s.drag=true;aimAt(e);
    });
    on(canvas,'pointermove',e=>{
      if(s.mode==='aim' && (pointer===e.pointerId||e.pointerType==='mouse')) aimAt(e);
    });
    on(canvas,'pointerup',e=>{
      if(s.mode!=='aim'||pointer!==e.pointerId) return;
      const {y}=point(e);aimAt(e);
      pointer=null;s.drag=false;
      if(y<273) shoot(s.focus);
      else hint('Веди шайбу вверх к кольцу и отпусти');
    });
    const cancel=()=>{pointer=null;s.drag=false;};
    on(canvas,'pointercancel',cancel);on(window,'blur',cancel);
    on(el('go'),'click',advance);
    for(const b of sides) on(b,'click',()=>{
      const d=Number(b.dataset.side);
      if(s.mode==='label') label(d);
      else if(s.mode==='aim') shoot(d<0?0:s.rings.length-1);
    });
    on(document,'keydown',e=>{
      if(e.altKey||e.ctrlKey||e.metaKey||e.target.id==='btn-esc') return;
      if(e.code==='Space'||e.code==='Enter') {
        e.preventDefault();
        if(e.repeat) return;
        if(next) advance();
        else if(s.mode==='aim') shoot(s.rings.length===1?0:s.focus);
      } else if(e.code==='ArrowLeft'||e.code==='ArrowRight') {
        e.preventDefault();
        if(!e.repeat) choose(e.code==='ArrowLeft'?-1:1);
      }
    });
    function resize() {
      const width=field.clientWidth;
      const h=Math.min(field.clientHeight,width*360/272);
      canvas.style.height=h+'px';canvas.style.width=Math.min(width,h*960/360)+'px';
      rink.resize();
    }
    function frame(now) {
      if(!ctx.alive()) return;
      const elapsed=last?Math.min(.06,(now-last)/1000):0;
      last=now;
      if(elapsed>0 && !document.hidden) drive(elapsed);
      AIZTrickArt.draw(rink,s);
      frameId=requestAnimationFrame(frame);
    }
    const observer=new ResizeObserver(resize);observer.observe(field);
    ctx.work.classList.add('trick');
    resize();status();
    talk('Теперь ты нападаешь! Я помню, что синяя летит влево. Брось её через ледяное кольцо!', 'ВЗЯТЬ КЛЮШКУ',aim,'hello');
    frameId=requestAnimationFrame(frame);
    return {stop(){
      cancelAnimationFrame(frameId);observer.disconnect();listeners.abort();portrait.destroy();
      ctx.work.replaceChildren();ctx.work.classList.remove('trick');delete ctx.work.dataset.phase;
    }};
  }
  window.AIZ_LEVELS[2]={start};
})();
