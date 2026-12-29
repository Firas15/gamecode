/* AI ZERO — Сломанный мост. Прыжки считаем локально с постоянным шагом.
   Сервер подтверждает каждую доставку и вычисляет оценку по соседям. */
(function () {
  'use strict';
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const names={banana:'банан',lemon:'лимон',orange:'апельсин',apple:'яблоко'};
  const keyMap={
    ArrowLeft:'left', KeyA:'left', ArrowRight:'right', KeyD:'right',
    ArrowUp:'jump', KeyW:'jump', Space:'jump', KeyE:'use', Enter:'use',
  };
  const button=(id,key,name)=>`<button type="button" data-move="${id}" aria-label="${name}">
    <kbd>${key}</kbd><span>${name}</span></button>`;

  function start(ctx,play) {
    ctx.stage.classList.add('bridge-stage');
    ctx.work.innerHTML=`
      <div class="br-info">
        <div class="br-cargo"><img alt=""><div><b></b><small></small></div></div>
        <div class="br-order" aria-live="polite"><b></b><span></span></div>
        <div class="br-track"><b></b><div aria-label="Собранные кристаллы"></div></div>
      </div>
      <div class="br-scene">
        <canvas aria-label="НУЛИК на мосту. Двигайся стрелками, прыгай пробелом, действие — E."></canvas>
        <div class="br-panel" hidden></div>
      </div>
      <div class="br-pad">
        ${button('left','←','Влево')}${button('right','→','Вправо')}
        ${button('jump','↑','Прыжок')}${button('use','E','Взять')}
      </div>`;
    const el=sel=>ctx.work.querySelector(sel);
    const canvas=el('canvas'), scene=el('.br-scene'), panel=el('.br-panel');
    const order=el('.br-order'), use=el('[data-move="use"]');
    const paint=AIZBridgeArt.create(canvas);
    const s={
      play, time:0, age:0, hero:{}, cam:0, particles:[], platforms:[],
      reduced:matchMedia('(prefers-reduced-motion: reduce)').matches,
    };
    const h=s.hero, held=new Map(), listeners=new AbortController();
    const listen=(target,type,fn)=>target.addEventListener(type,fn,{signal:listeners.signal});
    let raf, last=0, lag=0, busy=false, jump=0, grace=0, feedback='', hintUntil=0;
    let lastStep=0, lastFx=0, total=0, best=0;
    try { best=Number(localStorage.getItem('gc_aizero_bridge_best')) || 0; } catch (_) {}
    const set=(node,str)=>{ if(node.textContent!==str) node.textContent=str; };
    const isSize=()=>s.play.missing==='size';
    const unit=()=>isSize()?' см':' г';
    const known=it=>isSize()?it.m.weight+' г':it.m.size+' см';
    const number=it=>it.m[s.play.missing]+unit();
    const picture=it=>ctx.fruitPic(it.sprite || it.kind);
    const tune=(freq,to,dur=.1)=>{
      ctx.beep(freq,dur,'triangle',.14);
      ctx.beep(to,dur,'square',.045,.055);
    };
    function resize() {
      const room=ctx.work.clientHeight-el('.br-info').offsetHeight-el('.br-pad').offsetHeight;
      const w=ctx.work.clientWidth;
      const height=Math.max(1,Math.min(room,w*320/290));
      s.view=clamp(Math.round(320*w/height),290,800);
      scene.style.width=Math.floor(height*s.view/320)+'px';
      scene.style.height=height+'px';
      canvas.width=s.view*2; canvas.height=640;
      s.cam=clamp(h.x-s.view*.43,0,960-s.view);
    }
    function burst(x,y,c,n=12) {
      if(s.reduced) return;
      for(let i=0;i<n;i++) s.particles.push({
        x,y,c,vx:Math.random()*106-53,vy:-Math.random()*113,life:.25+Math.random()*.32,w:1+Math.random()*2,
      });
    }
    function place(x,y,key) {
      Object.assign(h,{x,y,on:key,dir:1,vx:0,vy:0,squash:0});
      grace=.1; jump=0;
    }
    function resetRoom() {
      place(60,268,'start');
      s.cam=0; s.particles=[]; s.age=0; s.tag=null; s.wrong=null;
      s.lastBeam=null; s.rewardUntil=0;
      s.gems=[
        {x:253,y:202}, {x:255,y:86}, {x:666,y:128},
      ];
      s.face=''; feedback=''; hintUntil=0;
      panel.hidden=true;
      el('.br-cargo img').src=picture(s.play.target);
      el('.br-track b').textContent='МОСТ '+(s.play.index+1)+'/3';
      scene.dataset.room=s.play.index;
      updateGems();
      layout();
    }
    function updateGems() {
      el('.br-track div').innerHTML=s.gems.map(it=>'<i'+(it.taken?' class="lit"':'')+'></i>').join('');
    }
    function layout() {
      const {phase,index}=s.play;
      const list=s.platforms=[];
      const add=(key,kind,x,y,w,id)=>list.push({key,kind,x,y,w,id});
      add('start','floor',0,268,230);
      add('dock','floor',275,268,218);
      add('end','floor',797,268,163);
      const upper=phase==='search'||phase==='cross';
      if(upper) {
        const lift=index ? Math.sin(s.time*(index===1?2:2.6))*20 : 0;
        add('lift','lift',384,205+lift,65);
        add('step','lift',18,206,64);
        const heights=[[148,148,148],[152,138,152],[138,158,138]][index];
        heights.forEach((y,i)=>add('sample'+i,'sample',25+i*124,y,88,i));
      }
      if(phase==='cross') {
        const t=s.time;
        const a=index===1?Math.sin(t*2.7)*15:0;
        const b=index===2?Math.sin(t*2.3)*18:0;
        add('beam0','bridge',526+a,226+b,66,0);
        add('beam1','bridge',634,205-a+b,64,1);
        add('beam2','bridge',728-a,232-b,59,2);
      }
      s.gems[0].active=true;
      s.gems[1].active=upper;
      s.gems[2].active=phase==='cross';
    }

    function chooseAction() {
      const {phase,chosen}=s.play;
      const on=h.on, here=(x,r)=>Math.abs(h.x-x)<=r && on;
      if(phase==='pickup' && on==='start' && here(150,44)) return {label:'Взять ящик'};
      if(phase==='dock' && on==='dock' && here(366,45)) return {label:'Поставить'};
      if(phase==='search') {
        const b=s.platforms.find(b=>b.key===on && b.kind==='sample');
        if(b && !chosen.includes(b.id)) return {label:'Сравнить',id:b.id};
      }
      if(phase==='cross' && s.age>=3.3 && here(875,45) && on==='end') return {label:'Измерить'};
      if(phase==='review' || phase==='done') return {label:s.play.index===2?'Финиш':'Дальше'};
      return null;
    }
    function guide() {
      const p=s.play, size=isSize(), a=p.target;
      const fruit=names[a.kind];
      const val=a.m[p.missing]!==null?number(a):p.estimate!=null?'≈'+p.estimate+unit():'?'+unit();
      set(el('.br-cargo b'),fruit.toUpperCase());
      set(el('.br-cargo small'),p.phase==='pickup'||p.phase==='dock'?a.m.color:known(a)+' · '+val);
      const action=chooseAction();
      const available=!!action && !busy;
      use.classList.toggle('ready',available);
      use.setAttribute('aria-disabled',String(!available));
      set(use.querySelector('span'),busy?'Жди…':action?.label||'Действие');
      let title,desc;
      if(p.phase==='pickup') {
        title=action?'Возьми ящик':'Подойди к ящику '+(h.x>150?'слева':'справа');
        desc=['Помоги мне запустить мост!','Теперь крану нужен размер лимона.','Финальный рейс! Возьмём два примера.'][p.index];
      } else if(p.phase==='dock') {
        title=action?'Поставь ящик в сканер':h.x<272?'Перепрыгни разрыв':'Довези ящик до сканера';
        desc=h.x<272?'Беги вправо и прыгни у края.':size?'Захвату крана нужен размер лимона.':'Чтобы поднять ящик, крану нужен вес фрукта.';
      } else if(p.phase==='search') {
        const upstairs=h.on?.startsWith('sample');
        const field=size?'Размер':'Вес';
        const near=p.chosen.length;
        title=action?'Сравни с грузом · '+known(a):upstairs?'Прыгни к другому фрукту':
          h.on==='lift'||h.on==='step'?'Прыгни к фруктам '+(h.on==='lift'?'влево':'вправо'):
          'Запрыгни на жёлтый лифт'+(h.x>380||h.x<90?'':h.x<150?' слева':' справа');
        if(p.need===2) desc=(near?'Нужен ещё один пример. ':'Вес пропал. Нужны два примера. ')+'Ищи размеры ближе к '+known(a)+'.';
        else if(p.index===0 && !upstairs) desc='Вес пропал. Это не ноль! Ищи банан такого же размера.';
        else desc=field+' пропал. Ищи '+fruit+' с похожим '+(size?'весом.':'размером.');
        if(s.wrong!==null && s.time<hintUntil) {
          title='Поищи ещё';
          desc=feedback;
        } else if(near && s.time<hintUntil) desc=feedback;
      } else if(p.phase==='cross') {
        title=action?'Проверь мою догадку':h.x<490?'По мосту направо!':h.x<797?'Прыгай к прибору справа':'Подойди к ящику';
        desc='Беру '+(size?'размер':'вес')+' похожего фрукта. Примерно '+p.estimate+unit()+'.';
        if(p.need===2) desc='Среднее между '+p.chosen.map(i=>number(p.examples[i])).join(' и ')+' — '+p.estimate+unit()+'.';
      } else {
        title='Доставка удалась!';
        desc='Теперь у нас есть точное измерение.';
      }
      if(s.time<hintUntil && s.wrong===null && feedback && p.phase!=='search') desc=feedback;
      if(s.rewardUntil>s.time && p.phase==='cross' && !action) desc='Три кристалла! Включаю радужный след!';
      set(order.firstElementChild,title);
      set(order.lastElementChild,desc);
    }
    function review() {
      const p=s.play, actual=p.target.m[p.missing], diff=actual-p.estimate;
      const est=p.estimate+unit(), real=number(p.target);
      const c=p.need===2?'Среднее двух примеров':'По похожему фрукту';
      const detail=diff===0?'Совпало! Но мы узнали это только после проверки.':
        'Разница всего '+Math.abs(diff)+unit()+'. '+(isSize()?'Линейка дала точный размер.':'Весы показали настоящий вес.');
      panel.innerHTML=`<section class="br-result">
        <b>ПРОЛЁТ ${p.index+1} ИЗ 3</b>
        <h3>${diff?'Почти угадал!':'Точно в цель!'}</h3>
        <div class="br-pair">
          <div>${c}<strong>≈${est}</strong></div>
          <img alt="" src="${picture(p.target)}">
          <div>${isSize()?'На линейке':'На весах'}<strong>${real}</strong></div>
        </div>
        <p>${detail}</p>
        ${p.index<2?`<small>КРИСТАЛЛЫ ${total}/9 · ${total>=3?'РАДУЖНЫЙ СЛЕД ОТКРЫТ':'СОБЕРИ 3 ДЛЯ РАДУЖНОГО СЛЕДА'}</small>`:''}
        ${p.index===2?`<small>КРИСТАЛЛЫ ${total}/9 · РЕКОРД ${Math.max(best,total)}/9</small>`:''}
        <button type="button" class="btn-prim btn-prim--green">${p.index===2?'ЗАВЕРШИТЬ':'ДАЛЬШЕ'} →</button>
      </section>`;
      panel.hidden=false;
      panel.querySelector('button').onclick=interact;
      if(p.index===2) {
        try { localStorage.setItem('gc_aizero_bridge_best',String(Math.max(best,total))); } catch (_) {}
      }
    }
    async function interact() {
      if(busy||!ctx.alive()) return;
      const move=chooseAction();
      if(!move) { ctx.sfx.locked(); return; }
      busy=true;
      try {
        const prev=s.play;
        if(prev.phase!=='done') {
          const data=await ctx.act({do:prev.phase,id:move.id,rev:prev.rev});
          if(!ctx.alive()) return;
          s.play=data.play;
        }
        const p=s.play;
        if(p.phase==='done') { await ctx.finish(panel.querySelector('button')); return; }
        if(prev.phase!==p.phase && p.phase!=='review') s.age=0;
        s.wrong=null; feedback=''; hintUntil=0;
        if(p.phase==='pickup') {
          resetRoom(); ctx.sfx.start();
        } else if(p.phase==='dock') {
          tune(330,565); burst(150,247,'#ffc946');
        } else if(p.phase==='search' && prev.phase==='dock') {
          s.unloadFrom=h.x;
          ctx.noise(.26,{freq:2800,to:260}); tune(730,260,.18);
          burst(366,216,'#53f5ff');
        } else if(p.phase==='search' && p.feedback) {
          s.wrong=move.id;
          const item=p.examples[move.id];
          feedback=p.feedback==='kind'?'Это '+names[item.kind]+'. Нужен '+names[p.target.kind]+'.':
            'Здесь '+known(item)+', у нас '+known(p.target)+'. Есть ближе!';
          hintUntil=s.time+4;
          ctx.sfx.locked(); burst(h.x,h.y-26,'#ff577d');
        } else if(p.phase==='search'||p.phase==='cross') {
          s.tag={x:h.x,y:h.y-62,start:s.time};
          burst(h.x,h.y-30,'#56ffbf',24);
          tune(530,840,.17);
          if(p.phase==='search') {
            feedback='Запомнил '+number(p.examples[move.id])+'. Найди ещё один похожий фрукт.';
            hintUntil=s.time+3;
          } else {
            ctx.noise(.52,{freq:180,to:1200});
          }
        } else if(p.phase==='review') {
          clear(); tune(460,780,.23); review();
        }
        layout(); guide();
      } catch(err) {
        if(ctx.alive()) ctx.toast('Попробуй ещё раз. '+err.message,true);
      } finally { busy=false; }
    }

    function drive(dt) {
      const p=s.play, carrying=p.phase==='dock';
      s.time+=dt;
      s.age+=dt;
      const prev=s.platforms.find(b=>b.key===h.on);
      layout();
      const base=s.platforms.find(b=>b.key===h.on);
      if(base && prev) {
        h.x+=base.x-prev.x;
        h.y=base.y;
      }
      const keys=[...held.values()];
      const input=Number(keys.includes('right'))-Number(keys.includes('left'));
      // Освобождаем площадку, чтобы игрок видел сбой датчика.
      const unloading=p.phase==='search' && s.age<.7 && !input && h.on==='dock' && jump<=0;
      const dir=unloading && h.x<407 ? 1 : input;
      const speed=carrying?129:142;
      if(dir) h.dir=dir;
      h.vx+=clamp(dir*speed-h.vx,-1450*dt,1450*dt);
      const oldY=h.y;
      if(h.on) grace=.105;
      if(jump>0 && grace>0) {
        // На верхнем ярусе прыжок ниже, чтобы не вылетать за край кадра.
        h.vy=carrying?-295:oldY<162?-354:-408;
        burst(h.x,h.y,'#77defb',6);
        tune(carrying?200:300,carrying?345:525);
        h.on=null; grace=0; jump=0;
      }
      grace-=dt; jump-=dt;
      const unlocked=p.phase==='cross' && s.age>.85;
      h.x=clamp(h.x+h.vx*dt,20,unlocked?938:441);
      h.vy+=795*dt;
      h.y+=h.vy*dt;
      let landing=null;
      for(const b of s.platforms) {
        if(b.kind==='bridge' && s.age<.9+b.id*.22) continue;
        if(h.x<b.x-6 || h.x>b.x+b.w+6) continue;
        if(h.vy>=0 && oldY<=b.y+1 && h.y>=b.y && (!landing||b.y<landing.y)) landing=b;
      }
      if(landing) {
        if(landing.kind==='bridge') s.lastBeam=landing.key;
        if(!h.on && h.vy>92) {
          ctx.noise(.064,{freq:330,vol:.1});
          burst(h.x,h.y,'#a7f5ff',6);
          h.squash=1;
        }
        h.y=landing.y; h.vy=0; h.on=landing.key;
      } else h.on=null;
      h.squash=Math.max(0,h.squash-dt*7);
      if(h.y>352) {
        const right=h.x>483, middle=p.phase==='cross'||p.phase==='search';
        const safe=right && s.lastBeam && s.platforms.find(b=>b.key===s.lastBeam);
        if(safe) place(safe.x+safe.w/2,safe.y,safe.key);
        else place(right?454:middle?319:185,268,right||middle?'dock':'start');
        clear();
        s.wrong=null; feedback='Ещё раз! Прыгай с края площадки.'; hintUntil=s.time+2.6;
        tune(245,165); burst(h.x,h.y-25,'#88cfff',25);
      }
      if(h.on && dir && s.time-lastStep>.105) {
        lastStep=s.time;
        burst(h.x-dir*12,h.y-3,'#9cc9fa',2);
        ctx.beep(114,.04,'triangle',.04);
      }
      for(const it of s.gems) {
        if(!it.active||it.taken||Math.abs(h.x-it.x)>20||Math.abs(h.y-25-it.y)>28) continue;
        it.taken=true;
        total++;
        if(total===3) s.rewardUntil=s.time+2;
        tune(755,1150,.16); updateGems(); burst(it.x,it.y,'#48fbff',22);
      }
      if(total>=3 && s.time-lastFx>.035 && (dir||!h.on)) {
        const hues=['#ff648a','#ffdf46','#83ff83','#53faff','#af89ff'];
        burst(h.x-h.dir*16,h.y-6,hues[Math.floor(s.time*24)%5],1); lastFx=s.time;
      }
      for(const a of s.particles) {
        a.x+=a.vx*dt; a.vy+=244*dt; a.y+=a.vy*dt; a.life-=dt;
      }
      s.particles=s.particles.filter(a=>a.life>0);
      if(s.wrong!==null && (s.time>hintUntil || h.on!=='sample'+s.wrong)) s.wrong=null;
      s.face=s.wrong!==null?'oops':p.phase==='cross' && s.age<1?'joy':'';
      const center=p.phase==='search' ? .58 : .4;
      const aim=clamp(h.x-s.view*center,0,960-s.view);
      s.cam+=(aim-s.cam)*Math.min(1,dt*7);
    }

    function frame(now) {
      if(!ctx.alive()) return;
      const elapsed=Math.min(.06,(now-last)/1000);
      last=now;
      if(!busy && !document.hidden && panel.hidden) {
        lag+=elapsed;
        while(lag>=1/120) { drive(1/120); lag-=1/120; }
      }
      guide();
      paint(s);
      raf=requestAnimationFrame(frame);
    }
    function showKeys() {
      const down=[...held.values()];
      for(const node of ctx.work.querySelectorAll('[data-move]')) node.classList.toggle('down',down.includes(node.dataset.move));
    }
    function clear() { held.clear(); jump=0; showKeys(); }
    function press(id,cmd) {
      held.set(id,cmd); showKeys();
      if(cmd==='jump') jump=.15;
      if(cmd==='use') interact();
    }
    function release(id) { if(held.delete(id)) showKeys(); }
    listen(window,'blur',clear);
    listen(document,'visibilitychange',clear);
    listen(document,'keydown',e=>{
      const cmd=keyMap[e.code];
      if(!cmd||e.altKey||e.ctrlKey||e.metaKey) return;
      if((e.code==='Space'||e.code==='Enter') && e.target.matches('button:focus-visible') && e.target.closest('#s-game')) return;
      e.preventDefault();
      if(!e.repeat) press(e.code,cmd);
    });
    listen(document,'keyup',e=>release(e.code));
    for(const node of ctx.work.querySelectorAll('[data-move]')) {
      const cmd=node.dataset.move;
      listen(node,'pointerdown',e=>{
        if(e.button!==0) return;
        e.preventDefault();
        node.setPointerCapture(e.pointerId);
        press(e.pointerId,cmd);
      });
      for(const event of ['pointerup','pointercancel','lostpointercapture']) listen(node,event,e=>release(e.pointerId));
      listen(node,'click',e=>{
        if(!e.detail && !e.pointerType) {
          press('keyboard',cmd);
          ctx.later(()=>release('keyboard'),180);
        }
      });
      listen(node,'contextmenu',e=>e.preventDefault());
    }
    resetRoom(); resize(); guide();
    const observer=new ResizeObserver(resize);
    observer.observe(ctx.work);
    raf=requestAnimationFrame(frame);
    return {stop(){
      cancelAnimationFrame(raf);
      observer.disconnect();
      listeners.abort();
      ctx.stage.classList.remove('bridge-stage');
    }};
  }

  window.AIZ_LEVELS=window.AIZ_LEVELS||{};
  window.AIZ_LEVELS[3]={start};
})();
