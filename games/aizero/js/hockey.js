/* Первый сейв. Один бросок — один снимок с правильным ответом.
   Сервер размечает примеры, обучает сеть и выбирает сторону в проверке. */
(() => {
  'use strict';
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const direction=side=>side<0?'ВЛЕВО':'ВПРАВО';
  const colorName=shot=>shot.color==='blue'?'Синяя':'Красная';
  const two=n=>String(n).padStart(2,'0');
  const controls={ArrowLeft:-1, KeyA:-1, ArrowRight:1, KeyD:1};

  function start(ctx,play) {
    ctx.work.innerHTML=`
      <div class="hk-status">
        <div><small>СЕЙВЫ</small><strong id="hk-score">00</strong></div>
        <div class="hk-mem"><small id="hk-label">ПАМЯТЬ НУЛИКА</small><div id="hk-cells"></div></div>
        <div><small>СЕРИЯ</small><strong id="hk-streak">00</strong></div>
      </div>
      <div class="hk-field">
        <canvas id="rink" aria-label="Хоккейная арена. Двигайся вдоль ворот стрелками или пальцем"></canvas>
        <div id="hk-photo" hidden></div>
        <div id="hk-shade">
          <section id="hk-talk" role="dialog" aria-labelledby="hk-words">
            <div class="hk-speaker"><canvas id="hk-portrait"></canvas><div><b>НУЛИК</b><p id="hk-words"></p></div></div>
            <div id="hk-demo"></div>
            <button type="button" id="hk-go"></button>
          </section>
        </div>
      </div>
      <div class="hk-controls">
        <button type="button" data-side="-1" aria-label="Влево">←</button>
        <div id="hk-hint" aria-live="polite"></div>
        <button type="button" data-side="1" aria-label="Вправо">→</button>
      </div>`;
    const el=id=>document.getElementById('hk-'+id);
    const canvas=document.getElementById('rink'), rink=AIZRink.create(canvas);
    const portrait=ZeroBot.create(el('portrait'), {sleepAfter:600000});
    const listeners=new AbortController();
    const on=(target,type,fn)=>target.addEventListener(type,fn,{signal:listeners.signal});
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const field=canvas.parentElement;
    const s={mode:'dialog',time:0,age:0,after:1,x:0,vx:0,memory:0,streak:0,
      mood:'sleep',board:'AI ZERO',sub:'АРЕНА 01',shot:play.shot,camera:play.camera,
      auto:false,demo:false,decision:0,help:false,power:0,flash:0,reduced};
    let frameId, focus=0, last=0, next=null, target=0, pointer=null, busy=false;
    const held=new Map();
    const memories=[];
    const sides=[...ctx.work.querySelectorAll('[data-side]')];
    rink.setReach(play.reach);

    function mode(name) {
      s.mode=name; s.age=0; ctx.work.dataset.phase=name;
    }
    function board(title,sub,color) {
      s.board=title; s.sub=sub; s.boardColor=color;
    }
    function hint(str) { el('hint').textContent=str; }
    function update() {
      el('score').textContent=two(play.saves);
      el('streak').textContent=two(play.streak);
      s.streak=play.streak;
      s.memory=Math.min(1,play.count/play.goal);
      portrait.brain(s.memory);
      const n=s.auto?play.tests:play.goal;
      const filled=s.auto?play.tested:play.count;
      el('label').textContent=s.auto?'САМ НУЛИК · '+play.botSaves+'/'+play.tests:'ПРИМЕРЫ · '+play.count+'/'+Math.max(play.goal,play.count);
      el('cells').innerHTML=Array.from({length:n},(_,i)=>
        '<i class="'+(i<filled?s.auto?'tested':memories[i]?.color:'')+'"></i>').join('');
    }
    function snapshot(shot,side) {
      const answer=side ? (side<0?'← ВЛЕВО':'ВПРАВО →') : 'КУДА?';
      return `<div class="hk-snapshot"><div class="hk-snap"><i class="${shot.color}"></i></div>
        <span class="${shot.color}">${colorName(shot)}</span><b>${answer}</b></div>`;
    }
    function pair() {
      return '<div class="hk-examples">'+memories.slice(0,2).map(m=>snapshot(m,m.side)).join('')+'</div>';
    }
    function showPhoto(html) {
      el('photo').hidden=!html;
      if(html) el('photo').innerHTML=html;
    }
    function clear() {
      held.clear(); pointer=null; target=s.x;
      sides.forEach(b=>b.classList.remove('pressed'));
    }
    function talk(words,button,fn,face='curious',extra='') {
      clear(); showPhoto('');
      mode('dialog');
      el('words').textContent=words;
      el('go').textContent=button+'  ›';
      el('go').disabled=false;
      el('demo').innerHTML=extra;
      el('shade').hidden=false;
      next=fn; portrait.set(face); portrait.draw();
      el('go').focus({preventScroll:true});
      hint('Нажми кнопку в окне или пробел');
      ctx.beep(605,.08,'triangle',.11);
      ctx.beep(780,.09,'triangle',.09,.075);
    }
    function advance() {
      if(!next || busy) return;
      const fn=next; next=null;
      el('shade').hidden=true;
      ctx.sfx.click(); fn();
    }
    function soundShot() {
      ctx.noise(.17,{freq:2300,to:260,vol:.21});
      ctx.beep(130,.15,'triangle',.17);
    }
    function soundImpact() {
      if(s.saved) {
        ctx.noise(.21,{freq:5200,to:450,vol:.21});
        ctx.beep(330+Math.min(play.streak,6)*45,.13,'square',.065);
        ctx.beep(960,.17,'triangle',.11,.07);
      } else {
        ctx.noise(.19,{freq:780,to:180,vol:.24});
        ctx.beep(140,.33,'sawtooth',.07);
      }
    }
    // Не повторяем анимацию при обрыве связи. Одинаковая ревизия
    // безопасно возвращает уже засчитанный результат.
    async function send(body,complete) {
      busy=true;
      try {
        const response=await ctx.act(body);
        if(!ctx.alive()) return;
        play=response.play;
      } catch(err) {
        if(ctx.alive()) talk('Связь с ареной прервалась. Попробуем ещё раз?', 'ПОВТОРИТЬ',()=>{
          if(body.do==='train') train();
          else {
            mode('sync'); hint('Восстанавливаю связь…'); send(body,complete);
          }
        },'confused');
        return;
      } finally { busy=false; }
      complete?.();
    }
    function charge() {
      mode('charge'); showPhoto('');
      s.shot=s.demo?{from:55,to:62,x:58,color:'red'}:play.shot;
      s.saved=false; s.after=1; s.progress=0; s.power=0; s.decision=0; s.help=false;
      s.mood='idle';
      if(s.auto || s.demo) {
        clear(); target=0;
        board(s.demo?'РАЗМИНКА':'НУЛИК',s.demo?'БРОСОК!':(play.tested+1)+' ИЗ '+play.tests,'#ffde54');
        hint(s.demo?'Смотрим, что умеет Нулик':'Смотри, куда прыгнет Нулик');
      } else {
        board('ТВОЙ ХОД','БРОСОК '+two(play.count+1));
        if(play.count>=play.goal) {
          clear(); target=0;
          hint('До цели осталось отбить '+(play.minimum-play.saves));
        } else if(play.count<2) {
          clear(); target=0;
          board('ФОТО '+(play.count+1)+'/2','КАМЕРА');
          hint('Сейчас шайба остановится для фото');
        }
        else hint(play.saves<play.minimum?'Отбей шайбу  •  '+play.saves+' из '+play.minimum+' сейвов':'Собери 12 примеров. Сколько отобьёшь подряд?');
      }
    }
    function shoot() {
      mode('flight'); soundShot();
      s.duration=s.demo?1.32:s.auto?1.8:play.count>=play.goal?2.3:
        play.count<2?2.25:play.count<6?1.55:1.04+Math.random()*.32;
    }
    function shutter() {
      clear();
      s.flash=1;
      ctx.noise(.09,{freq:4500,to:700,vol:.15});
      ctx.beep(1050,.085,'triangle',.1,.05);
      mode('photo');
      board('СНЯТО!',colorName(s.shot).toUpperCase());
      showPhoto(snapshot(s.shot,0));
      hint('Цвет есть! А куда она летит?');
    }
    function guide() {
      s.help=true; mode('hold');
      hint('Подведи Нулика к жёлтой метке '+(s.shot.to<0?'слева':'справа'));
      board('ЛОВИ!', 'ТВОЙ ХОД');
    }
    function camera() {
      if(s.demo) return;
      if(!s.auto && play.count<2) {
        clear(); mode('aim');
        s.lens=focus=0; s.lock=0;
        board('СДЕЛАЙ ФОТО','НАВЕДИ ПРИЦЕЛ');
        hint('Нажми на шайбу или наведи прицел стрелками');
        return;
      }
      s.flash=1;
      ctx.noise(.065,{freq:4500,to:700,vol:.12});
      if(s.auto) {
        s.decision=play.prediction;
        board('ПРОГНОЗ',direction(s.decision),'#ffdf67');
        hint(colorName(s.shot)+'! Двигаюсь '+direction(s.decision).toLowerCase()+'!');
        showPhoto(snapshot(s.shot,s.decision));
        mode('think');
      } else if(play.count>=play.goal) guide();
    }
    function impact() {
      s.saved=Math.abs(Math.round(s.x)-s.shot.to)<=play.reach;
      clear();
      s.mood=s.saved?'happy':'sad';
      s.after=0; s.help=false; s.decision=0;
      mode('impact'); soundImpact();
      const combo=s.saved && !s.auto && play.streak>=2;
      board(s.saved?'СЕЙВ!':'ГОЛ!',s.demo?'УПС...':s.auto?'НУЛИК':combo?'СЕРИЯ ×'+(play.streak+1):s.saved?'ОТЛИЧНО!':'ЕЩЁ РАЗ',s.saved?'#7affb5':'#ff6992');
      if(s.demo) return;
      if(!s.auto) {
        const side=Math.sign(s.shot.to);
        showPhoto(snapshot(s.shot,side));
        hint(s.saved?'Поймали! Запишу цвет и сторону.':'Пропустили, но я видел, куда попала шайба. Запишу!');
        memories.push({...s.shot,side});
        if(memories.length>24) memories.splice(12,1);
      }
      send({do:play.phase,rev:play.rev,keeper:Math.round(s.x)},()=>{
        update();
        if(s.mode==='sync') afterShot();
      });
    }
    function afterShot() {
      if(s.demo) {
        s.demo=false;
        talk('Пропустил! Помоги мне учиться. Сфотографируй шайбу, а потом поймай её.', 'ВЗЯТЬ КАМЕРУ',charge,'confused');
      } else if(play.phase==='done') {
        board('ГОТОВО!',play.botSaves+' ИЗ '+play.tests);
        talk('Сработало! На новых бросках я сам выбирал сторону по цвету шайбы.', 'ИТОГИ',finish,'happy',
          '<div class="hk-tip">Мои сейвы &nbsp; '+play.botSaves+' / '+play.tests+'</div>');
      } else if(play.phase==='train') {
        talk('Примеры собраны! Теперь я буду угадывать по цвету, сверяться с ответами и исправлять ошибки.', 'ОБУЧИТЬ НУЛИКА',train,'curious',pair());
      } else if(play.phase==='play' && play.count===1) {
        talk('На фото синяя шайба. Она полетела влево. Цвет и сторона вместе — мой первый пример!', 'СНЯТЬ КРАСНУЮ',charge,'happy',
          snapshot(memories[0],memories[0].side));
      } else if(play.phase==='play' && play.count===2) {
        talk('А красная полетела вправо! Теперь я сам делаю снимки. Ты лови шайбы!', 'В ВОРОТА',charge,'happy',pair());
      } else if(play.phase==='play' && play.count===6) {
        talk('Три синие шайбы ушли влево. А куда летели красные?', 'ДАЛЬШЕ',charge,'curious',
          '<div class="hk-pick"><button type="button" data-answer="-1">← ВЛЕВО</button><button type="button" data-answer="1">ВПРАВО →</button></div>');
        el('go').hidden=true;
        hint('Выбери сторону кнопкой или стрелкой');
        el('demo').querySelector('button').focus({preventScroll:true});
      } else if(play.phase==='play' && play.count===play.goal) {
        talk('Примеры собраны! Осталось немного потренироваться у ворот. Я замедлю шайбу.', 'ПОПРОБОВАТЬ',charge);
      } else charge();
    }
    function recall(d) {
      if(!el('go').hidden) return;
      const correct=memories.find(m=>m.color==='red').side;
      el('words').textContent=d===correct?'Точно! Теперь попробуй двигаться по цвету, пока шайба ещё далеко.':'Посмотри на снимки. Красные летели вправо. Попробуй встать там заранее!';
      el('demo').innerHTML=pair();
      el('go').hidden=false;el('go').focus({preventScroll:true});
      hint('Нажми «Дальше» или пробел');
      ctx.beep(d===correct?880:330,.12,'triangle',.1);
    }
    on(el('demo'),'click',e=>{if(e.target.dataset.answer) recall(Number(e.target.dataset.answer));});
    function train() {
      mode('train'); clear();
      hint('Смотри, к какой стороне сдвинется каждая шайба');
      board('ОБУЧЕНИЕ','ИЩУ СВЯЗЬ');
      el('shade').hidden=false;
      el('words').textContent='Сначала я не знаю, куда летит шайба. С каждым кругом тренировки мой прогноз меняется.';
      el('go').disabled=true; el('go').textContent='УЧУСЬ…';
      delete el('demo').dataset.frame;
      el('demo').innerHTML='<div class="hk-scale"><span>← ВЛЕВО</span><span>ВПРАВО →</span></div>'+
        ['blue','red'].map(c=>'<div class="hk-snap hk-meter"><i class="'+c+'"></i></div>').join('');
      send({do:play.phase,rev:play.rev},()=>{s.age=0;});
    }
    function trained() {
      s.auto=true; update(); board('НУЛИК','Я ГОТОВ!');
      ctx.work.classList.add('watching');
      talk('Я понял! У нас все синие летели влево, а красные — вправо. Теперь буду выбирать сторону по цвету!', 'СМОТРЕТЬ, КАК Я ЛОВЛЮ',charge,'hello',pair());
    }
    async function finish() {
      mode('sync'); hint('Сохраняю примеры…');
      await ctx.finish();
      if(ctx.alive()) talk('Не удалось сохранить результат.', 'ПОВТОРИТЬ',finish,'confused');
    }
    function drive(dt) {
      s.time+=dt; s.age+=dt;
      s.flash=Math.max(0,s.flash-5*dt);
      if(s.mode==='dialog'||s.mode==='sync') return;
      if(s.mode==='train') {
        if(busy) return;
        const history=play.history;
        const i=Math.min(history.length-1,Math.floor(s.age/.21));
        if(el('demo').dataset.frame!==String(i)) {
          el('demo').dataset.frame=i;
          for(const dot of el('demo').querySelectorAll('.hk-meter i')) {
            dot.style.left=(5+.9*history[i][dot.className])+'%';
          }
          ctx.beep(300+30*i,.08,'triangle',.085);
        }
        if(s.age>history.length*.21+.9) trained();
        return;
      }
      const d=held.size?[...held.values()].at(-1):0;
      if(s.mode==='aim') {
        if(d && !s.lock) focus=clamp(focus+d*dt*124,-90,90);
        const aligned=Math.abs(focus-s.shot.x)<13;
        if(aligned) focus=s.shot.x;
        s.lens+=(focus-s.lens)*(1-Math.exp(-dt*20));
        const near=aligned && Math.abs(s.lens-s.shot.x)<3;
        s.lock=near?Math.min(1,s.lock+dt/.36):0;
        if(s.lock>=1) shutter();
        return;
      }
      if(s.mode==='photo') {
        if(s.age>.95) guide();
        return;
      }
      if(canMove() && d) target=clamp(target+d*dt*212,-84,84);
      if(s.auto && s.mode==='flight' && s.decision) target=s.decision*52;
      if(s.help && s.mode==='flight') target=s.shot.to;
      // Критическое затухание, независимое от частоты кадров.
      const k=s.auto?12:21, decay=Math.exp(-k*dt);
      const dx=clamp(s.x-target,-32,32), speed=s.vx+k*dx;
      s.x=clamp(s.x-dx+(dx+speed*dt)*decay,-84,84);
      s.vx=(s.vx-k*speed*dt)*decay;
      if(s.mode==='charge') {
        s.power=Math.min(1,s.age/(s.auto||s.demo||!play.count ? .92 : .57));
        if(s.power>=1) shoot();
      } else if(s.mode==='flight') {
        const prev=s.progress;
        s.progress=Math.min(1,s.progress+dt/s.duration);
        if(prev<s.camera && s.progress>=s.camera) {
          s.progress=s.camera; camera();
        } else if(s.progress>=1) impact();
      } else if(s.mode==='hold') {
        if(Math.abs(s.x-s.shot.to)<play.reach-3) {
          clear(); target=s.shot.to; mode('flight');
          hint('Отлично! Держи позицию.');
        }
      } else if(s.mode==='think' && s.age>1.3) mode('flight');
      else if(s.mode==='impact') {
        s.after=s.age;
        if(!busy && s.age>(s.demo?1.15:s.auto?1.1:1.04)) afterShot();
      }
    }

    function pause() {
      if(next || !ctx.alive() || s.mode==='train' || s.mode==='sync' || s.mode==='impact') return;
      const previous={mode:s.mode,age:s.age,photo:el('photo').hidden?'':el('photo').innerHTML,hint:el('hint').textContent};
      talk('Поставил игру на паузу. Продолжим?', 'НА ЛЁД',()=>{
        mode(previous.mode); s.age=previous.age; hint(previous.hint); showPhoto(previous.photo);
      });
    }
    function canMove() {
      if(next || s.auto || s.demo) return false;
      if(s.mode==='aim' || s.mode==='hold') return true;
      return play.count>=2 && play.count<play.goal && !s.help && (s.mode==='charge'||s.mode==='flight');
    }
    function point(e) {
      if(!canMove()) return;
      if(s.mode==='aim') {
        focus=clamp(rink.pointerX(e.clientX,90+185*s.camera),-90,90);
      } else target=clamp(rink.pointerX(e.clientX),-84,84);
    }
    on(canvas,'pointerdown',e=>{
      if(!canMove()) return;
      pointer=e.pointerId;
      canvas.setPointerCapture(pointer);
      point(e);
    });
    on(canvas,'pointermove',e=>{
      if(pointer===e.pointerId || e.pointerType==='mouse') point(e);
    });
    on(canvas,'lostpointercapture',()=>{ pointer=null; });
    on(el('go'),'click',advance);
    on(document,'keydown',e=>{
      if(e.altKey||e.ctrlKey||e.metaKey) return;
      if(el('go').hidden) {
        if(controls[e.code]) {e.preventDefault();recall(controls[e.code]);}
        return;
      }
      if(e.code==='Space'||e.code==='Enter') {
        if(e.target.id==='btn-esc') return;
        e.preventDefault();
        if(!e.repeat) {
          if(next) advance();
          else if(s.mode==='aim') {
            if(Math.abs(focus-s.shot.x)<13) shutter();
          } else pause();
        }
      } else if(controls[e.code]) {
        e.preventDefault();
        if(canMove()) held.set(e.code,controls[e.code]);
      }
    });
    on(document,'keyup',e=>held.delete(e.code));
    for(const button of sides) {
      const d=Number(button.dataset.side);
      on(button,'pointerdown',e=>{
        if(!canMove()) return;
        e.preventDefault();button.setPointerCapture(e.pointerId);
        held.set(e.pointerId,d);button.classList.add('pressed');
      });
      on(button,'lostpointercapture',e=>{
        held.delete(e.pointerId);button.classList.remove('pressed');
      });
      on(button,'contextmenu',e=>e.preventDefault());
    }
    on(window,'blur',clear);
    on(document,'visibilitychange',()=>{
      clear();last=0;
      if(document.hidden) pause();
    });
    function resize() {
      const max=field.clientHeight, width=field.clientWidth;
      const h=Math.min(max,width*360/272);
      canvas.style.height=h+'px';
      canvas.style.width=Math.min(width,h*960/360)+'px';
      rink.resize();
    }
    const observer=new ResizeObserver(resize);
    observer.observe(field);
    function frame(now) {
      if(!ctx.alive()) return;
      const elapsed=last?Math.min(.06,(now-last)/1000):0;
      last=now;
      if(elapsed>0 && !document.hidden) drive(elapsed);
      rink.draw(s);
      frameId=requestAnimationFrame(frame);
    }
    resize();update();
    talk('Привет! Я Нулик. Хочу стать вратарём, но ещё не знаю, куда летит шайба.', 'ПЕРВЫЙ БРОСОК',()=>{
      s.demo=true; charge();
    },'hello');
    frameId=requestAnimationFrame(frame);
    return {stop(){
      cancelAnimationFrame(frameId);
      observer.disconnect();listeners.abort();portrait.destroy();
      ctx.work.replaceChildren();
      ctx.work.classList.remove('watching');
      delete ctx.work.dataset.phase;
    }};
  }
  window.AIZ_LEVELS=window.AIZ_LEVELS||{};
  window.AIZ_LEVELS[1]={start};
})();
