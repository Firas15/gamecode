/* Академия роботов. Тренер составляет программу, Нулик учится по наградам. */
(() => {
  'use strict';
  const {draw,center,names,labels}=AIZAcademyArt;
  const tip={fast:'За быстрой шайбой нужен рывок.',heavy:'Тяжёлую шайбу остановит щит.',high:'За высокой шайбой нужно прыгнуть.'};
  const clamp=x=>Math.max(0,Math.min(1,x));

  function start(ctx,play) {
    ctx.work.classList.add('academy');
    ctx.work.innerHTML=`
      <div class="hk-status ac-status"><span id="hk-stage"></span><div id="hk-stars"></div></div>
      <div class="hk-field">
        <canvas id="rink" tabindex="0" aria-label="Выбери тренера и место под шайбой. Стрелки для выбора, пробел для подтверждения."></canvas>
        <div id="hk-shade">
          <section id="hk-talk" role="dialog" aria-labelledby="hk-words">
            <div class="hk-speaker"><canvas id="hk-portrait"></canvas><div><b>НУЛИК</b><p id="hk-words"></p></div></div>
            <div id="hk-demo"></div>
            <button type="button" id="hk-go"></button>
          </section>
        </div>
      </div>
      <div class="hk-controls ac-controls">
        <div id="hk-hint" aria-live="polite"></div>
        <button id="hk-run" type="button" hidden>НА ЛЁД ▶</button>
      </div>`;
    const el=id=>document.getElementById('hk-'+id);
    const canvas=document.getElementById('rink'),field=canvas.parentElement;
    const rink=AIZRink.create(canvas);
    rink.setReach(20);
    const portrait=ZeroBot.create(el('portrait'), {sleepAfter:600000});
    const listeners=new AbortController();
    const on=(target,type,fn)=>target.addEventListener(type,fn,{signal:listeners.signal});
    const s={mode:'dialog',time:0,age:0,x:0,vx:0,memory:.75,mood:'idle',auto:true,after:1,
      record:[],quiz:null,guesses:0,
      reduced:matchMedia('(prefers-reduced-motion: reduce)').matches};
    let frameId, last=0, next=null, busy=false, pointer=null, queue=[];
    function mode(m) {
      s.mode=m;s.age=0;ctx.work.dataset.phase=m;
      pointer=null;s.drag=null;s.over=null;
      el('run').hidden=m!=='plan'||s.test||!s.plan.every(Boolean);
    }
    function hint(str) {el('hint').textContent=str;}
    function status() {
      const n=s.test?3:6;
      el('stage').textContent=s.test?'ЭКЗАМЕН':'ТРЕНИРОВКА '+(s.round+1)+' / 3';
      el('stars').innerHTML=Array.from({length:n},(_,i)=>'<i class="'+(i<s.stars?'lit':'')+'"></i>').join('');
      el('stars').setAttribute('aria-label','Звёзды '+s.stars+' из '+n);
      s.memory=.75+.25*(s.test?1:s.stars/6);portrait.brain(s.memory);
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
    async function send(body) {
      mode('sending');busy=true;
      try {
        const response=await ctx.act(body);
        if(!ctx.alive()) return;
        play=response.play;
      } catch {
        if(ctx.alive()) talk('Связь пропала. Повторим эту серию?', 'ПОВТОРИТЬ',()=>send(body),'confused');
        return;
      } finally {busy=false;}
      queue=play.last.slice();
      launch(queue.shift());
    }
    function openPlan(message) {
      s.demo=false;s.test=play.phase==='test';s.round=play.round;
      s.slots=play.slots;s.coaches=play.coaches;
      s.stars=s.test?play.botSaves:play.saves;
      s.plan=s.slots.map(a=>a.fixed);
      s.selected=null;s.keySlot=null;s.quiz=null;
      mode('plan');status();
      hint(message||(s.test?'Выбери шайбу для проверки':
        'Перетащи тренера на «+» под шайбой'));
    }
    function assign(i) {
      if(i===null) return;
      if(s.quiz!==null) {
        // Прогноз игрока остаётся в браузере. Вратарь решает по своим оценкам.
        s.guess=s.coaches[i];
        send({do:'test',rev:play.rev,slot:s.quiz});return;
      }
      if(s.slots[i].fixed) return;
      if(s.test) {
        s.quiz=i;s.keySlot=null;s.over=null;
        hint('Какой приём я выберу? Нажми на тренера.');
        ctx.sfx.click();return;
      }
      if(!s.selected) {
        if(s.plan[i]) select(s.plan[i]);
        else hint('Сначала выбери тренера внизу');
        return;
      }
      const prev=s.plan.indexOf(s.selected);
      if(prev!==-1) s.plan[prev]=s.plan[i];
      s.plan[i]=s.selected;
      s.selected=null;s.keySlot=null;
      const ready=s.plan.every(Boolean);
      el('run').hidden=!ready;
      hint(ready?'Команда готова! Нажми «На лёд».':'Теперь заполни остальные места');
      ctx.beep(820,.11,'triangle',.11);
    }
    function select(id) {
      const index=s.plan.indexOf(id);
      if(index!==-1 && s.slots[index].fixed) {
        hint('Этот тренер уже заработал звезду!');
        return;
      }
      s.selected=id;s.keySlot=null;
      hint(names[id]+' · Выбери место под шайбой');
      ctx.sfx.click();
    }
    function run() {
      if(s.mode==='plan'&&!s.test&&s.plan.every(Boolean)) {
        s.selected=null;s.keySlot=null;
        send({do:'coach',rev:play.rev,plan:s.plan.slice()});
      }
    }
    function launch(a) {
      s.shot=a;s.p=0;s.x=0;s.vx=0;s.after=1;s.saved=false;s.mood='idle';
      mode('ready');
      if(s.demo) hint('Синяя! Жду её слева.');
      else if(s.test) {
        if(s.guess===a.move) s.guesses++;
        hint(s.guess===a.move?'Угадал! Я тоже выбрал '+names[a.move]+'!':'Твой прогноз — '+names[s.guess]+'. Мой выбор — '+names[a.move]+'.');
      }
      else hint('Пробую приём «'+names[a.move]+'»');
      ctx.beep(520,.09,'triangle',.1);
    }
    function demo() {
      s.demo=true;
      launch({kind:'fast',color:'blue',bolt:false,target:-1,prediction:-1,first:0,move:'basic',saved:false,reached:false});
    }
    function impact() {
      mode('impact');s.after=0;s.saved=s.shot.saved;
      if(!s.test&&!s.demo) s.record.push(s.shot);
      s.mood=s.saved?'happy':'sad';
      ctx.noise(.17,{freq:3400,to:260,vol:.18});
      if(s.saved) {
        s.stars++;status();
        hint(s.test?'Я выбрал приём, который приносил звёзды за такие шайбы.':'Запомню эту пару. Она принесла мне звезду!');
        ctx.beep(740,.12,'triangle',.12);ctx.beep(1120,.14,'triangle',.11,.11);
      } else {
        hint(s.demo?'Угадал сторону, но не успел!':tip[s.shot.kind]);
        ctx.beep(180,.18,'triangle',.12);
      }
    }
    function after() {
      if(s.demo) {
        talk('Я знал, куда ехать, но опоздал. Дай мне тренера для быстрого рывка!', 'ВЫБРАТЬ ТРЕНЕРА',openPlan,'confused');
      } else if(queue.length) launch(queue.shift());
      else if(play.phase==='done') {
        talk('Совпало прогнозов — '+s.guesses+' из 3. Я выбирал приёмы по наградам. Так работает обучение с подкреплением!', 'ИТОГИ',finish,'happy');
      } else if(s.test) openPlan();
      else if(play.round===s.round) {
        const failed=play.last.find(a=>!a.saved);
        talk('Я снизил оценку приёма «'+names[failed.move]+'» для этой шайбы. '+tip[failed.kind]+' Попробуем ещё?', 'ЗАМЕНИТЬ ТРЕНЕРА',()=>openPlan(tip[failed.kind]),'confused');
      } else if(play.round===1) {
        talk('За рывок я получил звезду. Теперь чаще буду выбирать его для быстрых шайб. А что остановит тяжёлую?', 'ДВЕ ШАЙБЫ',openPlan,'happy');
      } else if(play.round===2) {
        talk('Новый бросок! Шайба летит над льдом. У нас есть третий тренер. Расставь всех троих!', 'РАССТАВИТЬ',openPlan,'hello');
      } else {
        talk('Теперь выбираю я! Нажми на шайбу и попробуй угадать мой приём. Твой ответ я не увижу.', 'ПРОВЕРИТЬ',openPlan,'hello');
      }
    }
    async function finish() {
      mode('sync');hint('Сохраняю приёмы…');
      await ctx.finish();
      if(ctx.alive()) talk('Не удалось сохранить результат.', 'ПОВТОРИТЬ',finish,'confused');
    }
    function drive(dt) {
      s.time+=dt;s.age+=dt;
      if(s.mode==='ready' && s.age>(s.test?2.1:1.04)) {
        mode('flight');
        ctx.noise(.16,{freq:2150,to:320,vol:.16});
        if(s.shot.bolt) hint('Молния меняет сторону!');
      } else if(s.mode==='flight') {
        const a=s.shot,prev=s.p;
        s.p=clamp(s.age/(a.kind==='fast' ? .92 : 1.68));
        if(a.first && prev<.32 && s.p>=.32) {
          ctx.beep(1110,.11,'triangle',.1);
          hint('Отскок! Сравниваю два кадра.');
        }
        const start=a.first ? .65 : .19;
        const q=clamp((s.p-start)/(a.first ? .32 : .7));
        const old=s.x;
        s.x=a.prediction*(a.reached?56:21)*q*q*(3-2*q);s.vx=(s.x-old)/dt;
        if(s.p===1) impact();
      } else if(s.mode==='impact') {
        s.after=s.age;s.vx=0;
        if(s.age>1.9) after();
      }
    }
    function point(e) {
      const r=canvas.getBoundingClientRect();
      return {x:(e.clientX-r.left)*canvas.width/(2*r.width),y:(e.clientY-r.top)*360/r.height};
    }
    function hit(x,n) {
      const w=canvas.width/2;
      for(let i=0;i<n;i++) if(Math.abs(x-center(w,n,i))<Math.min(55,w/6)) return i;
      return null;
    }
    function slot(p) {
      if(s.quiz!==null) return p.y>=166 && p.y<=305?hit(p.x,3):null;
      return p.y>=57 && p.y<=(s.test?248:232)?hit(p.x,s.slots.length):null;
    }
    function cancel() {
      pointer=null;s.drag=null;s.over=null;
    }
    on(canvas,'pointerdown',e=>{
      if(s.mode!=='plan'||e.button!==0||pointer!==null) return;
      e.preventDefault();canvas.focus({preventScroll:true});
      const p=point(e),i=slot(p);
      s.keySlot=null;
      if(!s.test && p.y>=244) {
        const c=hit(p.x,s.coaches.length);
        if(c===null) return;
        select(s.coaches[c]);
        if(s.selected!==s.coaches[c]) return;
      } else if(i!==null && (s.quiz!==null||!s.slots[i].fixed)) {
        if(!s.selected && s.plan[i] && !s.test) select(s.plan[i]);
      } else return;
      pointer=e.pointerId;canvas.setPointerCapture(pointer);
    });
    on(canvas,'pointermove',e=>{
      if(s.mode!=='plan') return;
      const p=point(e),i=slot(p);
      s.over=i!==null&&(s.quiz!==null||!s.slots[i].fixed)?i:null;
      if(pointer===e.pointerId && s.selected) s.drag={...p,id:s.selected};
    });
    on(canvas,'pointerup',e=>{
      if(e.pointerId!==pointer) return;
      const i=slot(point(e));cancel();
      if(s.mode==='plan') assign(i);
    });
    on(canvas,'pointerleave',()=>{s.over=null;});
    on(canvas,'pointercancel',cancel);on(window,'blur',cancel);
    on(canvas,'contextmenu',e=>e.preventDefault());
    on(el('go'),'click',advance);on(el('run'),'click',run);
    on(document,'keydown',e=>{
      if(e.altKey||e.ctrlKey||e.metaKey||e.target.id==='btn-esc') return;
      if(e.code==='Space'||e.code==='Enter') {
        e.preventDefault();if(e.repeat) return;
        if(next) advance();
        else if(s.mode==='plan') {
          if(s.keySlot!==null) assign(s.keySlot);
          else if(!s.test && s.selected) {
            s.keySlot=s.slots.findIndex((a,i)=>!a.fixed&&!s.plan[i]);
            if(s.keySlot<0) s.keySlot=s.slots.findIndex(a=>!a.fixed);
            hint('Стрелками выбери шайбу, пробелом подтверди');
          } else if(!s.test && s.plan.every(Boolean)) run();
          else if(s.test) s.keySlot=s.quiz!==null?0:s.slots.findIndex(a=>!a.fixed);
          else select(s.coaches.find(id=>!s.plan.includes(id)));
        }
      } else if(s.mode==='plan'&&['ArrowLeft','ArrowRight'].includes(e.code)) {
        e.preventDefault();const d=e.code==='ArrowRight'?1:-1;
        if(s.keySlot!==null || s.test) {
          const ids=s.quiz!==null?[0,1,2]:s.slots.map((a,i)=>a.fixed?-1:i).filter(i=>i>=0);
          const i=ids.indexOf(s.keySlot);
          s.keySlot=ids[i<0?0:(i+d+ids.length)%ids.length];
          hint((s.quiz!==null?names[s.coaches[s.keySlot]]:labels[s.slots[s.keySlot].kind])+' · Пробел для выбора');
        } else {
          const ids=s.coaches.filter(id=>!s.slots.some(a=>a.fixed===id));
          const i=ids.indexOf(s.selected);
          select(ids[i<0?0:(i+d+ids.length)%ids.length]);
        }
      }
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
      draw(rink,s);
      frameId=requestAnimationFrame(frame);
    }
    const observer=new ResizeObserver(resize);observer.observe(field);
    s.round=0;s.stars=0;
    resize();status();
    talk('Добро пожаловать в Академию! Я умею предсказывать путь шайбы. А успею ли я её поймать?', 'ПЕРВЫЙ БРОСОК',demo,'hello');
    frameId=requestAnimationFrame(frame);
    return {stop(){
      cancelAnimationFrame(frameId);observer.disconnect();listeners.abort();portrait.destroy();
      ctx.work.replaceChildren();ctx.work.classList.remove('academy');delete ctx.work.dataset.phase;
    }};
  }
  window.AIZ_LEVELS[4]={start};
})();
