/* Матч за кубок. Сервер ведёт счёт, на льду игрок и обученный вратарь. */
(() => {
  'use strict';
  const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(n,b));
  const ease=n=>clamp(n)**2*(3-2*clamp(n));
  const side=d=>d<0?'влево':'вправо';
  const {names}=AIZAcademyArt;
  const lane=d=>['слева','по центру','справа'][d+1];

  function start(ctx,play) {
    ctx.work.classList.add('final');
    ctx.work.innerHTML=`
      <div class="hk-status cup-score" aria-live="polite">
        <span>МЫ</span><strong id="hk-us">0</strong>
        <span id="hk-round"></span>
        <strong id="hk-them">0</strong><span>БУРЯ</span>
      </div>
      <div class="hk-field">
        <canvas id="rink" tabindex="0" aria-label="Веди игрока пальцем, мышью или стрелками. Отпусти или нажми пробел для броска."></canvas>
        <div id="hk-shade" hidden>
          <section id="hk-talk" role="dialog" aria-labelledby="hk-words">
            <div class="hk-speaker"><canvas id="hk-portrait"></canvas><div><b>НУЛИК</b><p id="hk-words"></p></div></div>
            <button type="button" id="hk-go"></button>
          </section>
        </div>
      </div>
      <div class="hk-controls cup-controls">
        <div id="hk-hint" aria-live="polite"></div>
        <div id="hk-pad">
          <button type="button" data-dir="-1" aria-label="Влево">←</button>
          <button type="button" id="hk-shot">БРОСОК</button>
          <button type="button" data-dir="1" aria-label="Вправо">→</button>
        </div>
        <button type="button" id="hk-end" hidden></button>
      </div>`;
    const el=id=>document.getElementById('hk-'+id);
    const canvas=document.getElementById('rink'),field=canvas.parentElement;
    const rink=AIZRink.create(canvas);
    rink.setReach(20);
    const portrait=ZeroBot.create(el('portrait'), {sleepAfter:600000});
    portrait.brain(1);
    const events=new AbortController();
    const on=(target,type,fn)=>target.addEventListener(type,fn,{signal:events.signal});
    const arrows=Array.from(el('pad').querySelectorAll('[data-dir]'));
    const s={mode:'intro',time:0,age:0,after:1,x:0,vx:0,memory:1,mood:'idle',auto:true,
      player:0,keeper:0,guard:null,ours:0,theirs:0,p:0,limit:0,
      reduced:matchMedia('(prefers-reduced-motion: reduce)').matches};
    let frameId,last=0,next=null,held=null,pointer=null,opening=true,ending=null;
    const playable=()=>s.mode==='attack'||s.mode==='cover';
    function release() {
      pointer=null;held=null;
      for(const b of arrows) b.classList.remove('pressed');
    }
    function mode(m,words) {
      release();
      s.mode=m;s.age=0;s.p=0;s.limit=0;
      ctx.work.dataset.phase=m;
      el('pad').hidden=!playable();
      el('shot').hidden=m==='cover';
      el('hint').textContent=words;
    }
    function score() {
      s.ours=play.ours;s.theirs=play.theirs;
      el('us').textContent=s.ours;el('them').textContent=s.theirs;
      el('round').textContent=s.ours===play.goal?'КУБОК НАШ!':s.theirs===play.goal?'МАТЧ ОКОНЧЕН':
        Math.min(s.ours,s.theirs)===play.goal-1?'РЕШАЮЩИЙ ГОЛ':
        s.ours===play.goal-1?'ЕЩЁ ОДИН!':s.theirs===play.goal-1?'НУЖЕН БЛОК!':'ДО '+play.goal+' ГОЛОВ';
    }
    function talk(words,button,fn,face='hello') {
      next=fn;el('shade').hidden=false;
      el('words').textContent=words;el('go').textContent=button+'  ›';
      portrait.set(face);portrait.draw();
      el('go').focus({preventScroll:true});
    }
    function advance() {
      if(!next) return;
      const fn=next;next=null;el('shade').hidden=true;
      ctx.sfx.click();fn();
    }
    function hit(good) {
      ctx.noise(.17,{freq:3400,to:260,vol:.22});
      ctx.beep(good?820:170,.15,'triangle',.15);
    }
    function horn(good) {
      const tone=good?380:190;
      for(const f of [tone,tone*1.012]) ctx.beep(f,.65,'sawtooth',.047);
      ctx.noise(.95,{freq:780,to:1400,vol:.23});
    }
    function rivalX(t) {
      return play.line.read!==null?47*play.line.read:Math.round(54*Math.sin(play.line.start+t));
    }
    function lineup(ms) {
      const l=play.line, t=ms*.001*l.speed;
      s.keeper=rivalX(t);
      s.guard=l.guard?Math.round(60*Math.sin(l.offset-1.23*t)):null;
      s.clear=Math.abs(s.player-s.keeper)>24 && (s.guard===null || Math.abs(s.player-s.guard)>16);
    }
    function serve() {
      s.shot=play.incoming;s.counter=play.phase==='cover';
      s.saved=false;s.after=1;s.mood='idle';
      s.fromX=s.x;s.fromPlayer=s.player;s.fromKeeper=s.keeper;
      const a=s.shot;
      const color=a.color==='blue'?'Синяя':'Красная';
      const initial=a.first||a.prediction;
      const words=a.bolt?color+' с молнией! Меняю сторону, еду '+side(initial)+'!':
        color+'! Еду '+side(initial)+'.';
      mode('serve',s.counter?'«Буря» атакует! Я беру первый бросок. Ты — второй!':words);
      s.call=words;
      ctx.beep(1280,.14,'triangle',.1);
    }
    function save() {
      s.after=0;s.vx=0;s.saved=s.shot.saved;s.mood=s.saved?'happy':'sad';
      mode('save',s.saved?names[s.shot.move]+'! '+(s.counter?'Встань в жёлтый круг!':'Лови мой пас!'):'Не успел!');
      hit(s.saved);
    }
    function pass() {
      mode('pass',opening?'Веди шайбу в сторону. Отпусти, когда линия зелёная!':'Твой бросок! Ищи просвет в воротах.');
      s.fromX=s.x;s.fromPlayer=s.player;
      ctx.noise(.26,{freq:2800,to:480,vol:.16});
    }
    function control(cover) {
      s.read=play.line.read;
      mode(cover?'cover':'attack',cover?'Зажми стрелку или коснись жёлтого круга!':
        s.read!==null?'Два броска подряд '+lane(s.read)+'! Вратарь ждёт там. Бей в другое место!':
        opening?'Двигайся вбок. Зелёная линия? Бросай!':'Найди просвет и брось до конца жёлтой полоски!');
      s.limit=cover?play.line.coverMs:play.line.limit;
      s.corner=play.corner;s.radius=play.line.radius;s.onTarget=false;s.warned=false;
      if(!cover) lineup(0);
      else ctx.beep(460,.23,'square',.07);
    }
    function shoot() {
      if(s.mode!=='attack') return;
      const ms=Math.round(s.age*1000);
      s.player=Math.round(s.player);lineup(ms);
      send({do:'attack',rev:play.rev,x:s.player,ms});
    }
    async function send(body) {
      mode('sync','');
      try {
        const response=await ctx.act(body);
        if(!ctx.alive()) return;
        play=response.play;
      } catch {
        if(ctx.alive()) talk('Связь пропала. Продолжим с того же момента?', 'ПОВТОРИТЬ',()=>send(body),'confused');
        return;
      }
      const a=play.last;
      s.event=a.event;
      if(s.event==='miss') return result();
      if(body.do==='attack') {
        s.keeper=a.keeper;s.guard=a.guard;
        mode('shoot',s.event==='steal'?'Время вышло! Шайбу перехватили.':'Бросок!');
        ctx.noise(.24,{freq:3800,to:360,vol:.25});
      } else {
        mode('rebound',s.event==='block'?'Успели!':'Добивание!');
      }
    }
    function result() {
      score();
      const words={
        goal:s.read!==null?'Обманули вратаря! Он ждал шайбу '+lane(s.read)+'.':'Гол! Вот это бросок!',against:'«Буря» забила на добивании.',
        miss:'Шайба в наших воротах.',stop:'Вратарь отбил. Готовься к контратаке!',
        guard:'Защитник перехватил шайбу!',steal:'«Буря» забрала шайбу.',block:'Ты прикрыл угол! Снова атакуем.'
      };
      mode('result',words[s.event]);
      if(s.event==='goal'||s.event==='against') {
        const score=el(s.event==='goal'?'us':'them');
        score.animate?.([{transform:'scale(1.7)',color:'#fff'},{transform:'scale(1)'}],
          {duration:s.reduced?0:450,easing:'ease-out'});
      }
      if(s.event==='goal'||s.event==='against'||s.event==='miss') {
        s.mood=s.event==='goal'?'happy':'sad';
        horn(s.event==='goal');
      } else hit(s.event==='block');
      opening=false;
    }
    async function record() {
      let ok=false;
      await ctx.finish(null,(data,show)=>{
        ok=true;
        ending=data.won?show:ctx.replay;
        if(!data.won) showEnd();
        else if(s.age>=3) showEnd();
      });
      if(!ok && ctx.alive()) talk('Не удалось записать счёт. Повторить?', 'СОХРАНИТЬ',record,'confused');
    }
    function showEnd() {
      el('hint').textContent=s.mode==='cup'?'Спасибо за тренировки! Без тебя я бы не справился. Это наш кубок!':
        'В следующий раз прикроем дальний угол. Сыграем ещё?';
      el('end').textContent=s.mode==='cup'?'ИТОГИ ›':'РЕВАНШ';
      el('end').hidden=false;
    }
    function end() {
      const win=play.phase==='done';
      mode(win?'cup':'loss',win?'Мы чемпионы!':'У «Бури» больше голов. Навыки на месте!');
      if(win) {ctx.sfx.win();ctx.noise(1.7,{freq:1210,to:510,vol:.3});}
      record();
    }
    function drive(dt) {
      s.time+=dt;
      if(next) return;
      s.age+=dt;s.after+=dt;
      const a=s.shot;
      if(s.mode==='serve') {
        const k=1-ease(s.age/.62);
        s.x=s.fromX*k;s.player=s.fromPlayer*k;
        s.keeper=s.fromKeeper*k-a.target*41*(1-k);s.guard=null;
        if(s.age>(opening?1.52:1.04)) {
          mode('incoming',s.call);
          ctx.noise(.21,{freq:2900,to:540,vol:.16});
        }
      } else if(s.mode==='incoming') {
        const prev=s.p;
        s.p=clamp(s.age/(a.first?1.92:a.kind==='fast'?1.03:1.42));
        if(a.first && prev<.32 && s.p>=.32) {
          ctx.beep(1130,.1,'triangle',.13);
          el('hint').textContent='Отскок! По двум кадрам вижу, куда летит шайба.';
        }
        const old=s.x;
        s.x=a.prediction*(a.reached?56:21)*ease(a.first?(s.p-.64)/.32:(s.p-.15)/.73);
        s.vx=(s.x-old)/dt;
        if(s.p===1) save();
      } else if(s.mode==='save' && s.age>.72) {
        if(!s.saved) send({do:play.phase,rev:play.rev,x:0,ms:0});
        else if(s.counter) control(true);
        else pass();
      } else if(s.mode==='pass'||s.mode==='recover') {
        s.p=clamp(s.age/(s.mode==='pass'?.83:.55));
        s.x=s.fromX*(1-ease(s.p));s.player=s.fromPlayer*(1-ease(s.p));
        s.keeper=rivalX(0)*ease(s.p)-a.target*41*(1-ease(s.p));
        if(play.line.guard) s.guard=90+(60*Math.sin(play.line.offset)-90)*ease(s.p);
        if(s.p===1) {
          if(opening) talk('Я отдал тебе пас! Веди шайбу вбок. Как только линия станет зелёной, отпусти палец или нажми пробел.', 'В АТАКУ',()=>control(false));
          else control(false);
        }
      } else if(playable()) {
        if(held) {
          const x=s.player+held*dt*119;
          // При удержании стрелки тормозим в центре зоны, чтобы не проскочить её.
          const reached=s.mode==='cover' && (s.corner-s.player)*held>=0 && (x-s.corner)*held>=0;
          s.player=reached?s.corner:clamp(x,-70,70);
        }
        const ms=Math.round(s.age*1000);
        s.p=s.limit?clamp(ms/s.limit):0;
        if(s.p>.75&&!s.warned) {
          s.warned=true;
          if(!s.onTarget) ctx.beep(570,.09,'triangle',.1);
        }
        if(s.mode==='attack') {
          lineup(ms);
          if(s.p===1) shoot();
        } else {
          const on=Math.abs(Math.round(s.player)-s.corner)<=s.radius;
          if(on!==s.onTarget) {
            s.onTarget=on;
            el('hint').textContent=on?'Стой здесь до удара!':'Вернись в жёлтый круг!';
            if(on) ctx.beep(850,.1,'triangle',.1);
          }
          if(s.p===1) send({do:'cover',rev:play.rev,x:Math.round(s.player),ms:s.limit});
        }
      } else if(s.mode==='shoot'||s.mode==='rebound') {
        s.p=clamp(s.age/(s.mode==='shoot'?.49:.32));
        if(s.p===1) result();
      } else if(s.mode==='result' && s.age>1.3) {
        if(play.phase==='done'||play.phase==='lost') end();
        else if(s.event==='block') {
          s.fromX=s.x;s.fromPlayer=s.player;s.mood='happy';
          mode('recover','Шайба у тебя!');
        } else serve();
      } else if(s.mode==='cup' && s.age>=3 && ending && el('end').hidden) showEnd();
    }
    function point(e) {
      const r=canvas.getBoundingClientRect();
      const w=canvas.width/2;
      s.player=clamp(Math.round(((e.clientX-r.left)*w/r.width-w/2)*100/Math.min(210,Math.round(w/2)-17)),-70,70);
    }
    on(canvas,'pointerdown',e=>{
      if(!playable()||e.button!==0||pointer!==null) return;
      e.preventDefault();pointer=e.pointerId;canvas.setPointerCapture(pointer);point(e);
    });
    on(canvas,'pointermove',e=>{
      if(playable()&&(pointer===e.pointerId||e.pointerType==='mouse'&&pointer===null)) point(e);
    });
    on(canvas,'pointerup',e=>{
      if(pointer!==e.pointerId) return;
      point(e);pointer=null;shoot();
    });
    on(canvas,'pointercancel',release);
    on(canvas,'contextmenu',e=>e.preventDefault());
    for(const b of arrows) {
      on(b,'pointerdown',e=>{
        if(!playable()) return;
        e.preventDefault();b.setPointerCapture(e.pointerId);
        held=Number(b.dataset.dir);b.classList.add('pressed');
      });
      on(b,'lostpointercapture',release);
    }
    on(el('go'),'click',advance);
    on(el('shot'),'click',shoot);
    on(el('end'),'click',()=>{if(ending) ending();});
    on(window,'blur',release);
    on(document,'keydown',e=>{
      if(e.altKey||e.ctrlKey||e.metaKey||e.target.id==='btn-esc') return;
      if(e.code==='Space'||e.code==='Enter') {
        e.preventDefault();if(e.repeat) return;
        if(next) advance();
        else if(!el('end').hidden) el('end').click();
        else shoot();
      } else if(playable() && ['ArrowLeft','ArrowRight'].includes(e.code)) {
        e.preventDefault();
        held=e.code==='ArrowLeft'?-1:1;
      }
    });
    on(document,'keyup',e=>{
      if(e.code===(held<0?'ArrowLeft':'ArrowRight')) held=null;
    });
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
      if(s.mode!=='sync') AIZFinalArt.draw(rink,s);
      frameId=requestAnimationFrame(frame);
    }
    const observer=new ResizeObserver(resize);observer.observe(field);
    resize();score();mode('intro','Финал ледовой лиги');
    talk('Играем до четырёх голов! Я в воротах. Ты забиваешь и помогаешь мне в защите. Осторожно, «Буря» запоминает твои броски!', 'НА ЛЁД',serve);
    frameId=requestAnimationFrame(frame);
    return {stop(){
      cancelAnimationFrame(frameId);observer.disconnect();events.abort();portrait.destroy();
      ctx.work.replaceChildren();ctx.work.classList.remove('final');delete ctx.work.dataset.phase;
    }};
  }
  window.AIZ_LEVELS[5]={start};
})();
