/* Слепая зона. Оператор повтора находит пару кадров и продолжает путь шайбы. */
(() => {
  'use strict';
  const gold='#ffe267',mint='#55ffbb';
  const direction=d=>['ВЛЕВО','ПО ЦЕНТРУ','ВПРАВО'][d+1];
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  function start(ctx,play) {
    ctx.work.classList.add('motion');
    ctx.work.innerHTML=`
      <div class="hk-status motion-status">
        <span id="hk-stage"></span><div id="hk-track"></div>
      </div>
      <div class="hk-field">
        <canvas id="rink" aria-label="Повтор броска. Удерживай пробел для перемотки. Выбери участок ворот стрелками и подтверди пробелом."></canvas>
        <div id="hk-shade">
          <section id="hk-talk" role="dialog" aria-labelledby="hk-words">
            <div class="hk-speaker"><canvas id="hk-portrait"></canvas><div><b>НУЛИК</b><p id="hk-words"></p></div></div>
            <div id="hk-demo"></div>
            <button type="button" id="hk-go"></button>
          </section>
        </div>
      </div>
      <div class="hk-controls motion-controls">
        <div id="hk-hint" aria-live="polite"></div>
        <button id="hk-back" type="button" hidden>◀◀ НАЗАД</button>
      </div>`;
    const el=id=>document.getElementById('hk-'+id);
    const canvas=document.getElementById('rink'),field=canvas.parentElement;
    const rink=AIZRink.create(canvas);
    rink.setReach(20);
    const portrait=ZeroBot.create(el('portrait'), {sleepAfter:600000});
    const listeners=new AbortController();
    const on=(target,type,fn)=>target.addEventListener(type,fn,{signal:listeners.signal});
    const s={mode:'dialog',time:0,age:0,x:0,vx:0,memory:.75,mood:'idle',auto:true,after:1,
      board:'СЛЕПАЯ ЗОНА',sub:'АРЕНА 03',shot:play.shot,spacing:play.spacing,frame:0,hover:null,
      reduced:matchMedia('(prefers-reduced-motion: reduce)').matches};
    let frameId, last=0, next=null, busy=false, pointer=null, source=null;
    function mode(m) {
      s.mode=m;s.age=0;s.held=false;source=pointer=null;
      ctx.work.dataset.phase=m;
      el('back').hidden=m!=='rewind';
      el('back').classList.remove('lit');
    }
    function board(title,sub,c) {s.board=title;s.sub=sub;s.boardColor=c;}
    function hint(str) {el('hint').textContent=str;}
    function status() {
      const auto=play.count>=play.lessons;
      const n=auto?play.tests:play.lessons;
      const k=auto?play.count-play.lessons:play.count;
      el('stage').textContent=auto?'ТЫ '+play.guesses+'  :  '+play.botSaves+' НУЛИК':'ПРИМЕРЫ  '+k+' / '+n;
      el('track').innerHTML=Array.from({length:n},(_,i)=>'<i class="'+(i<k?'lit':'')+'"></i>').join('');
      s.memory=.75+.25*Math.min(1,play.count/play.lessons);
      portrait.brain(s.memory);
    }
    function talk(words,button,fn,face='curious') {
      mode('dialog');next=fn;el('shade').hidden=false;
      el('words').textContent=words;el('go').textContent=button+'  ›';
      portrait.set(face);portrait.draw();
      el('go').focus({preventScroll:true});
      hint('Нажми кнопку в окне или пробел');
      ctx.beep(620,.08,'triangle',.1);ctx.beep(840,.1,'triangle',.1,.07);
    }
    function advance() {
      if(!next||busy) return;
      const fn=next;next=null;el('shade').hidden=true;
      ctx.sfx.click();fn();
    }
    async function send(body,ok) {
      // Пока проверяется выбор, блокируем повторный ввод, оставляя ворота на экране.
      mode(body.do==='rewind'?'sync':'checking');busy=true;
      try {
        const response=await ctx.act(body);
        if(!ctx.alive()) return;
        play=response.play;
      } catch {
        if(ctx.alive()) talk('Связь пропала. Продолжим с того же кадра?', 'ПОВТОРИТЬ',()=>send(body,ok),'confused');
        return;
      } finally {busy=false;}
      ok();
    }
    function launch(demo=false) {
      mode('charge');status();
      s.demo=demo;s.test=play.phase==='test';s.shot=play.shot;
      s.frame=0;s.mood='idle';s.saved=false;s.after=1;
      s.hover=null;s.guess=null;s.choice=null;s.framesHelp=false;s.misses=0;s.retries=0;
      const what=(s.shot.color==='blue'?'СИНЯЯ':'КРАСНАЯ')+(s.shot.bolt?' + МОЛНИЯ':'');
      board(what,s.test?'КУДА ПОПАДЁТ?':direction(s.shot.initial),s.shot.bolt?gold:null);
      hint(s.shot.first?'Следи за шайбой после отскока':'Без отбойника! Вспомню цвет и молнию.');
    }
    function rewind() {
      mode('rewind');s.frame=200;s.inBand=false;s.mood='curious';
      board('СТОП-КАДР','ГДЕ БЫЛА ШАЙБА?',gold);
      hint('Зажми «Назад». Отпусти на жёлтой линии.');
    }
    function wind(key) {
      if(s.mode!=='rewind'||s.held) return;
      source=key;s.held=true;s.frame=200;s.inBand=false;s.sign=-1;
      board('ПЕРЕМОТКА','КАДР 1',gold);
      hint('Как только линия станет зелёной, отпусти!');
      ctx.beep(420,.09,'triangle',.1);
    }
    function release(key) {
      if(s.mode!=='rewind'||!s.held||source!==key) return;
      s.held=false;source=null;
      if(!s.inBand) {
        s.retries++;
        board('ЕЩЁ РАЗ','НАЙДИ КАДР',gold);
        hint(s.frame>116?'Рано! Подержи «Назад» чуть дольше.':'Проскочили! Попробуй ещё раз.');
        ctx.beep(195,.15,'triangle',.1);s.frame=200;
        return;
      }
      const frame=Math.round(s.frame);
      s.frame=100;
      send({do:'rewind',rev:play.rev,frame},()=>{
        mode('lock');board('ДВА КАДРА','БЫЛО И СТАЛО',mint);
        hint('От первого кадра ко второму. Куда дальше?');
        ctx.noise(.09,{freq:4400,to:800,vol:.15});ctx.beep(910,.1,'triangle',.1);
      });
    }
    function trace() {
      mode('trace');s.hover=null;
      if(s.test) {
        board('ТВОЙ ПРОГНОЗ',s.shot.first?'ОТ 1 К 2':'БЕЗ ОТСКОКА',gold);
        hint(s.shot.first?'Куда попадёт шайба? Выбери раньше Нулика.':'Красная с молнией. Куда она летит?');
        return;
      }
      board('ПРОДОЛЖИ ПУТЬ','ОТ 1 К 2',gold);
      hint(s.misses?'Продли след ещё на такой же шаг. Нажми на ворота.':'От 1 к 2, потом такой же шаг. Куда? Нажми на ворота.');
    }
    function choose(d) {
      if(s.mode!=='trace') return;
      s.hover=d;
      if(s.test) {
        s.guess=d;
        send({do:'test',rev:play.rev,sector:d},predict);
        return;
      }
      send({do:'trace',rev:play.rev,sector:d},()=>{
        if(play.last.hit) {
          s.choice=d;s.answer=d;
          mode('predict');board('ПРОВЕРИМ',direction(d),mint);
          hint('Смотрим, куда прилетит шайба!');
          ctx.beep(750,.13,'triangle',.11);
        } else {
          s.bad=d;s.misses++;
          s.framesHelp=true;
          s.choice=Math.round((2*s.shot.second-s.shot.first)/s.spacing);
          mode('wrong');board('ПО СЛЕДУ','ОТ 1 К 2',gold);
          hint('Смотри на огонёк. За то же время шайба пройдёт столько же.');
          ctx.beep(180,.18,'triangle',.1);
        }
      });
    }
    function predict() {
      s.choice=play.last.prediction;
      s.answer=play.last.sector;
      mode('predict');
      board('МОЙ ПРОГНОЗ',direction(s.choice),mint);
      hint('ТЫ — '+direction(s.guess)+'   ·   НУЛИК — '+direction(s.choice));
      ctx.beep(830,.13,'triangle',.12);
    }
    function resolve() {
      s.frame=200;
      if(s.demo) {
        s.choice=s.shot.initial;s.answer=1;
        mode('demo');board('МОЙ ПРОГНОЗ','ВЛЕВО');
        hint('Синяя без молнии. Поеду влево!');
      } else mode('save');
    }
    function impact() {
      mode('impact');s.after=0;s.saved=s.choice===s.answer;
      s.mood=s.saved?'happy':'sad';
      board(s.saved?'СЕЙВ!':'ГОЛ!',direction(s.answer),s.saved?mint:gold);
      if(s.test) {
        status();
        board(s.guess===s.answer?'УГАДАЛ!':'НЕ СОВПАЛО',direction(s.answer),s.guess===s.answer?mint:gold);
        hint(s.guess===s.answer?'Точно! По очку за верный прогноз.':
          'Твой прогноз — '+direction(s.guess).toLowerCase()+'. Шайба ушла '+direction(s.answer).toLowerCase()+'.');
      } else hint(s.demo?'Ой! Шайба отскочила и сменила направление.':'Два кадра и ответ — новый пример!');
      ctx.noise(.21,{freq:4100,to:540,vol:.18});
      ctx.beep(s.saved?660:180,.18,'triangle',.15);
      if(s.saved) ctx.beep(940,.15,'triangle',.1,.08);
    }
    function after() {
      if(s.demo) {
        s.demo=false;
        talk('Отбойник изменил путь! У меня остался один кадр. Отмотай запись и найди, где шайба была раньше.', 'К ПОВТОРУ',rewind,'confused');
      } else if(play.phase==='done') {
        status();
        talk('В тумане я не вижу шайбу. Но по двум кадрам могу предсказать, где она появится!', 'ИТОГИ',finish,'happy');
      } else if(play.count===1) {
        status();
        talk('Шайба была слева, потом в центре. Значит, двигалась вправо! Теперь смотри на синюю с молнией.', 'ЕЩЁ БРОСОК',launch,'happy');
      } else if(play.count===2) {
        status();
        talk('Снова центр! Но теперь шайба пришла справа. Один кадр показывает место, два — ещё и движение.', 'ПОТРЕНИРУЕМСЯ',launch,'hello');
      } else if(play.count===3) {
        status();
        talk('От второго кадра до ворот столько же времени, сколько между кадрами. Продолжи след ещё на такой же шаг!', 'ПОПРОБУЮ',launch);
      } else if(play.count===play.lessons) {
        status();
        talk('Сыграем на точность! Четыре новых броска. Каждый из нас получит очко, если верно угадает сторону.', 'НА ЛЁД',launch,'hello');
      } else launch();
    }
    async function finish() {
      mode('sync');hint('Сохраняю примеры…');
      await ctx.finish();
      if(ctx.alive()) talk('Не удалось сохранить результат.', 'ПОВТОРИТЬ',finish,'confused');
    }
    function drive(dt) {
      s.time+=dt;s.age+=dt;
      if(s.mode==='dialog'||s.mode==='sync') return;
      const old=s.x;
      if(s.mode==='charge'||s.mode==='rewind') s.x*=Math.exp(-dt*8);
      if(s.mode==='charge' && s.age>1.05) {
        mode('inbound');ctx.noise(.17,{freq:2300,to:260,vol:.18});
      } else if(s.mode==='inbound') {
        const prev=s.frame;
        s.frame=Math.min(200,s.age*132);
        if(prev<100 && s.frame>=100 && s.shot.first) {
          board('ОТСКОК!','СЛЕДИ ЗА ШАЙБОЙ',gold);
          ctx.beep(1190,.11,'triangle',.14);
        }
        if(s.frame>=200) {
          if(s.demo) resolve();
          else if(s.test) trace();
          else rewind();
        }
      } else if(s.mode==='rewind' && s.held) {
        const assist=play.count===0||s.retries>=2||s.reduced;
        const speed=(80+play.count*12)/(1+.28*s.retries);
        s.frame+=s.sign*dt*speed;
        if(assist && s.frame<100) s.frame=100;
        if(s.frame<54) s.sign=1;
        if(s.frame>=200) s.sign=-1;
        const ok=Math.abs(s.frame-100)<=16;
        if(ok!==s.inBand) {
          s.inBand=ok;
          el('back').classList.toggle('lit',ok);
          if(ok) ctx.beep(990,.08,'triangle',.1);
          board(ok?'ОТПУСКАЙ!':'ПЕРЕМОТКА','КАДР 1',ok?mint:gold);
          hint(ok?'Отпускай! Нашли первый кадр.':'Удерживай до зелёного сигнала');
        }
      } else if(s.mode==='lock' && s.age>.85) trace();
      else if(s.mode==='wrong' && s.age>1.25) trace();
      else if(s.mode==='predict' && s.age>(s.test?1.8:.87)) resolve();
      else if(s.mode==='save'||s.mode==='demo') {
        const q=clamp(s.age/.86,0,1);
        s.x=s.choice*s.spacing*q*q*(3-2*q);
        s.frame=200+100*clamp((s.age-.32)/.88,0,1);
        if(s.frame>=300) impact();
      } else if(s.mode==='impact') {
        s.after=s.age;
        if(s.age>(s.test?1.95:1.28)) after();
      }
      s.vx=(s.x-old)/dt;
    }
    function sector(e) {
      const r=canvas.getBoundingClientRect();
      if((e.clientY-r.top)*360/r.height<245) return null;
      return clamp(Math.round(rink.pointerX(e.clientX,296)/s.spacing),-1,1);
    }
    for(const node of [canvas,el('back')]) {
      on(node,'pointerdown',e=>{
        if(e.button!==0||pointer!==null||s.held) return;
        if(s.mode!=='rewind'&&s.mode!=='trace') return;
        e.preventDefault();pointer=e.pointerId;node.setPointerCapture(pointer);
        if(s.mode==='rewind') wind(pointer);
        else s.hover=sector(e);
      });
      on(node,'pointerup',e=>{
        if(pointer!==e.pointerId) return;
        pointer=null;
        if(s.mode==='rewind') release(e.pointerId);
        else if(s.mode==='trace') {
          const d=sector(e);
          if(d!==null) choose(d);
          else hint('Выбери одно из трёх окошек в воротах.');
        }
      });
      on(node,'pointercancel',cancel);
      on(node,'contextmenu',e=>e.preventDefault());
    }
    function cancel() {
      if(s.mode==='rewind'&&s.held) rewind();
      pointer=null;
    }
    on(canvas,'pointermove',e=>{
      if(s.mode==='trace'&&(e.pointerType==='mouse'||e.pointerId===pointer)) s.hover=sector(e);
    });
    on(window,'blur',cancel);
    on(el('go'),'click',advance);
    on(document,'keydown',e=>{
      if(e.altKey||e.ctrlKey||e.metaKey||e.target.id==='btn-esc') return;
      if(e.code==='Space'||e.code==='Enter') {
        e.preventDefault();
        if(e.repeat) return;
        if(next) advance();
        else if(s.mode==='rewind') wind(e.code);
        else if(s.mode==='trace') choose(s.hover??0);
      } else if(s.mode==='trace'&&['ArrowLeft','ArrowRight','ArrowDown'].includes(e.code)) {
        e.preventDefault();
        s.hover=e.code==='ArrowDown'?0:clamp((s.hover??0)+(e.code==='ArrowLeft'?-1:1),-1,1);
        hint(direction(s.hover)+' · Пробел для выбора');
      }
    });
    on(document,'keyup',e=>release(e.code));
    function resize() {
      const w=field.clientWidth,h=Math.min(field.clientHeight,w*360/272);
      canvas.style.height=h+'px';canvas.style.width=Math.min(w,h*960/360)+'px';
      rink.resize();
    }
    function frame(now) {
      if(!ctx.alive()) return;
      const dt=last?Math.min(.06,(now-last)/1000):0;
      last=now;
      if(dt>0&&!document.hidden) drive(dt);
      AIZMotionArt.draw(rink,s);
      frameId=requestAnimationFrame(frame);
    }
    const observer=new ResizeObserver(resize);observer.observe(field);
    resize();status();
    talk('Туман закрыл часть льда! Синяя без молнии летит влево. Попробую её поймать.', 'СМОТРЕТЬ',()=>launch(true),'hello');
    frameId=requestAnimationFrame(frame);
    return {stop(){
      cancelAnimationFrame(frameId);observer.disconnect();listeners.abort();portrait.destroy();
      ctx.work.replaceChildren();ctx.work.classList.remove('motion');delete ctx.work.dataset.phase;
    }};
  }
  window.AIZ_LEVELS[3]={start};
})();
