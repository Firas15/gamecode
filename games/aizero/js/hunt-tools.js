/* AI ZERO: ручное измерение образца на лабораторном столе. */
(function () {
  'use strict';

  const COLORS = { 'жёлтый': '#f5d800', 'красный': '#e8344e', 'оранжевый': '#ff8c1a', 'зелёный': '#8fd61a' };
  const STEPS = [
    { field: 'color', title: 'КАМЕРА', prompt: 'Наведи рамку на фрукт и щёлкни по нему.', action: 'СДЕЛАТЬ СНИМОК', next: 'К ВЕСАМ', done: 'Есть снимок! Теперь узнаем вес.' },
    { field: 'weight', title: 'ВЕСЫ', prompt: 'Возьми фрукт и положи его на весы.', action: 'ПОЛОЖИТЬ НА ВЕСЫ', next: 'К ЛИНЕЙКЕ', done: 'Взвесили! Теперь узнаем размер.' },
    { field: 'size', title: 'ЛИНЕЙКА', prompt: 'Возьми линейку и приложи к фрукту.', action: 'ПРИЛОЖИТЬ ЛИНЕЙКУ', next: 'НАЗВАТЬ ФРУКТ', done: 'Измерили! Скажи Нулику, что это за фрукт.' },
  ];

  function visualReadout(m) {
    const color = COLORS[m.color] || 'transparent';
    const weight = Math.min(100, parseInt(m.weight, 10) / 2);
    const size = Math.min(100, parseInt(m.size, 10) * 5);
    return `<div class="hunt-readings">
      <span aria-label="Цвет: ${m.color}">ЦВЕТ <i class="hunt-swatch" style="--swatch:${color}"></i></span>
      <span aria-label="Вес: ${m.weight}">ВЕС <i class="hunt-bar" style="--reading:${weight}%"></i></span>
      <span aria-label="Размер: ${m.size}">РАЗМЕР <i class="hunt-bar ruler" style="--reading:${size}%"></i></span>
    </div>`;
  }

  function progress(field) {
    const current = STEPS.findIndex(step => step.field === field);
    return `<ol class="hunt-tool-steps" aria-label="Датчики">${STEPS.map((step, index) =>
      `<li class="${index < current ? 'done' : ''}" ${index === current ? 'aria-current="step"' : ''}>
        <i aria-hidden="true">${index < current ? '✓' : ''}</i>${step.title}
      </li>`).join('')}</ol>`;
  }

  function setup(panel, item, pic, field, callbacks) {
    const info = STEPS.find(step => step.field === field);
    const fruit = `<span class="hunt-specimen" data-fruit="${item.id}">${pic(item.sprite || item.kind)}</span>`;
    const ruler = '<span class="hunt-ruler-tool" aria-hidden="true"></span>';
    let drag = null;
    let pending = false;
    let closed = false;
    let aim = { x: 25, y: 34 };
    let match = false;
    let tap = null;
    let tapTimer = 0;

    const total = field === 'color'
      ? `<button class="hunt-viewfinder hunt-guide pixel-text" data-tool="lens" type="button" aria-label="Видоискатель. Наведи рамку мышью, касанием или стрелками. Нажми Enter для снимка.">
           ${fruit}<span class="hunt-reticle" aria-hidden="true"></span><span class="hunt-photo-flash" aria-hidden="true"></span>
         </button>`
      : field === 'weight'
        ? `<div class="hunt-tool-bays">
            <button type="button" class="hunt-tool-token hunt-guide" aria-label="Взять фрукт">${fruit}</button>
            <button type="button" class="hunt-tool-target hunt-scale pixel-text" aria-label="Площадка весов">
              <span class="hunt-scale-platform"></span><span class="hunt-scale-display" data-reading>—</span>
            </button>
          </div>`
        : `<div class="hunt-tool-bays hunt-ruler-bays">
            <button type="button" class="hunt-tool-token hunt-guide" aria-label="Взять линейку">${ruler}</button>
            <button type="button" class="hunt-tool-target hunt-ruler-target pixel-text" aria-label="Фрукт для измерения">
              ${fruit}<span class="hunt-ruler-base">${ruler}<span data-reading>—</span></span>
            </button>
          </div>`;

    panel.innerHTML = `${progress(field)}
      <section class="hunt-instrument hunt-instrument--${field}" aria-label="${info.title}">
        ${total}
        <div class="hunt-tool-result" aria-live="polite">${field === 'color' ? '<span data-reading></span>' : ''}</div>
        <button type="button" class="btn-prim pixel-text hunt-device-action" data-tool="use" ${field === 'color' ? 'disabled' : ''}>${info.action}</button>
      </section>
      <button type="button" class="hunt-back pixel-text" data-tool="back">К ФРУКТАМ</button>`;
    const device = panel.querySelector('.hunt-instrument');
    const use = device.querySelector('[data-tool="use"]');
    const lens = device.querySelector('[data-tool="lens"]');
    const focus = el => el?.focus({ preventScroll: true });

    function moveAim(x, y) {
      aim = { x: Math.max(12, Math.min(88, x)), y: Math.max(15, Math.min(85, y)) };
      match = Math.abs(aim.x - 50) <= 16 && Math.abs(aim.y - 50) <= 22;
      lens.style.setProperty('--aim-x', aim.x + '%');
      lens.style.setProperty('--aim-y', aim.y + '%');
      lens.classList.toggle('on-target', match);
      use.disabled = !match;
    }

    function pointAim(event) {
      const area = lens.getBoundingClientRect();
      moveAim((event.clientX - area.left) / area.width * 100, (event.clientY - area.top) / area.height * 100);
    }

    async function measure() {
      if (closed || pending || (lens && !match)) return;
      pending = true;
      device.setAttribute('aria-busy', 'true');
      use.disabled = true;
      drag?.drop();
      const value = await callbacks.measure(field);
      if (closed) return;
      if (value == null) {
        pending = false;
        device.setAttribute('aria-busy', 'false');
        use.disabled = false;
        return;
      }

      drag?.destroy();
      drag = null;
      device.querySelector('.hunt-guide')?.classList.remove('hunt-guide');
      device.classList.add('has-reading');
      device.setAttribute('aria-busy', 'false');
      const reading = device.querySelector('[data-reading]');
      reading.textContent = value;
      if (field === 'color') reading.style.setProperty('--swatch', COLORS[value] || 'transparent');
      if (field === 'size') device.style.setProperty('--measured-length', Math.min(100, parseInt(value, 10) * 5) + '%');
      use.disabled = false;
      use.dataset.tool = 'next';
      use.textContent = info.next;
      use.classList.add('hunt-guide');
      callbacks.done(info.title, info.done);
      focus(use);
    }

    if (lens) {
      moveAim(aim.x, aim.y);
      lens.addEventListener('pointermove', event => { if (!pending) pointAim(event); });
      lens.addEventListener('click', event => {
        if (pending) return;
        if (event.detail) pointAim(event);
        measure();
      });
      lens.addEventListener('keydown', event => {
        if (pending) return;
        const arrow = { ArrowLeft: [-7, 0], ArrowRight: [7, 0], ArrowUp: [0, -7], ArrowDown: [0, 7] }[event.key];
        if (!arrow) return;
        event.preventDefault();
        moveAim(aim.x + arrow[0], aim.y + arrow[1]);
      });
      focus(lens);
    } else {
      drag = AIZDrag.create({
        root: device, item: '.hunt-tool-token', target: '.hunt-tool-target',
        onDrop: measure,
      });
      focus(use);
    }

    function onClick(event) {
      const target = event.target.closest('button');
      if (!target || target.disabled || closed) return;
      const tool = target.dataset.tool;
      if (tool === 'back') {
        if (!pending || use.dataset.tool === 'next') callbacks.back();
      } else if (tool === 'next') {
        callbacks.next();
      } else if (tool === 'use') {
        measure();
      } else if (target.matches('.hunt-tool-token') && event.detail === 0) {
        focus(device.querySelector('.hunt-tool-target'));
      } else if (target.matches('.hunt-tool-target') && event.detail === 0) {
        measure();
      }
    }

    function onPointerDown(event) {
      if (event.pointerType === 'touch' && event.target.closest('[data-tool="next"]') === use) {
        tap = { id: event.pointerId, x: event.clientX, y: event.clientY };
      }
    }

    function onPointerUp(event) {
      const start = tap;
      tap = null;
      if (!start || start.id !== event.pointerId || use.disabled || closed) return;
      if (event.target.closest('[data-tool="next"]') !== use ||
          Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) return;
      // После сенсорного перетаскивания браузер может не отправить click.
      clearTimeout(tapTimer);
      tapTimer = setTimeout(() => {
        if (!closed && use.isConnected) callbacks.next();
      }, 240);
    }

    panel.addEventListener('click', onClick);
    panel.addEventListener('pointerdown', onPointerDown);
    panel.addEventListener('pointerup', onPointerUp);
    return {
      title: info.title, prompt: info.prompt,
      destroy() {
        closed = true;
        clearTimeout(tapTimer);
        drag?.destroy();
        panel.removeEventListener('click', onClick);
        panel.removeEventListener('pointerdown', onPointerDown);
        panel.removeEventListener('pointerup', onPointerUp);
      },
    };
  }

  window.AIZHuntTools = { setup, visualReadout };
})();
