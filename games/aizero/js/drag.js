/* ============================================================
   AI ZERO — перетаскивание мышью и пальцем
   Два способа, оба работают везде:
     1) потянуть предмет и бросить на цель;
     2) нажать на предмет (он «поднят»), потом нажать на цель.

     const d = AIZDrag.create({
       root,                       — где искать предметы и цели
       item: '.chip',              — селектор предметов
       target: '.slot',            — селектор целей
       onDrop(item, target),       — бросили на цель
       onMove(item, x, y),         — тянут (координаты экрана)
       onEnd(item),                — отпустили (на цель или мимо)
       ghost: true,                — тянуть копию предмета под пальцем
     });
     d.drop()     — снять «поднятый» предмет
     d.destroy()
   ============================================================ */
(function () {
  'use strict';

  function create(o) {
    const root = o.root;
    let press = null;       // { item, x, y, id }
    let ghost = null, dragging = false, over = null;
    let picked = null;      // предмет, поднятый нажатием
    let zoom = 1;           // CSS zoom предмета: координаты экрана делим на него

    const targetAt = (x, y) => {
      const el = document.elementFromPoint(x, y);
      const t = el && el.closest(o.target);
      return t && root.contains(t) && !t.classList.contains('busy') ? t : null;
    };
    function setOver(t) {
      if (over === t) return;
      if (over) over.classList.remove('over');
      over = t;
      if (over) over.classList.add('over');
    }
    function pick(item) {
      drop();
      picked = item;
      item.classList.add('picked');
      root.classList.add('armed');
    }
    function drop() {
      if (picked) picked.classList.remove('picked');
      picked = null;
      root.classList.remove('armed');
    }

    function onDown(e) {
      if (e.button > 0) return;
      const item = e.target.closest(o.item);
      if (item && root.contains(item) && !item.disabled) {
        press = { item, x: e.clientX, y: e.clientY, id: e.pointerId };
        dragging = false;
        return;
      }
      // нажали на цель, когда предмет поднят
      const t = e.target.closest(o.target);
      if (picked && t && root.contains(t) && !t.classList.contains('busy')) {
        e.preventDefault();
        const it = picked;
        drop();
        o.onDrop(it, t);
        if (o.onEnd) o.onEnd(it);
      }
    }
    function onMove(e) {
      if (!press || e.pointerId !== press.id) return;
      if (!dragging) {
        if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < 7) return;
        dragging = true;
        drop();
        press.item.classList.add('lifted');
        if (o.ghost !== false) {
          const r = press.item.getBoundingClientRect();
          ghost = press.item.cloneNode(true);
          ghost.classList.remove('lifted');
          ghost.classList.add('drag-ghost');
          // копия живёт в body: даём ей тот же масштаб, что у предмета (CSS zoom)
          zoom = press.item.currentCSSZoom || 1;
          ghost.style.zoom = zoom;
          ghost.style.width = r.width / zoom + 'px';
          ghost.style.height = r.height / zoom + 'px';
          document.body.appendChild(ghost);
        }
      }
      e.preventDefault();
      if (ghost) ghost.style.transform = `translate(${e.clientX / zoom - ghost.offsetWidth / 2}px, ${e.clientY / zoom - ghost.offsetHeight / 2}px)`;
      setOver(targetAt(e.clientX, e.clientY));
      if (o.onMove) o.onMove(press.item, e.clientX, e.clientY);
    }
    function onUp(e) {
      if (!press || e.pointerId !== press.id) return;
      const item = press.item;
      press = null;
      if (!dragging) {
        // простое нажатие: поднять / опустить
        if (picked === item) drop(); else pick(item);
        return;
      }
      dragging = false;
      item.classList.remove('lifted');
      if (ghost) { ghost.remove(); ghost = null; }
      const t = e.type === 'pointerup' ? targetAt(e.clientX, e.clientY) : null;
      setOver(null);
      if (t) o.onDrop(item, t);
      if (o.onEnd) o.onEnd(item);
    }

    root.addEventListener('pointerdown', onDown);
    addEventListener('pointermove', onMove, { passive: false });
    addEventListener('pointerup', onUp);
    addEventListener('pointercancel', onUp);

    return {
      drop,
      get picked() { return picked; },
      destroy() {
        drop();
        if (ghost) ghost.remove();
        root.removeEventListener('pointerdown', onDown);
        removeEventListener('pointermove', onMove);
        removeEventListener('pointerup', onUp);
        removeEventListener('pointercancel', onUp);
      },
    };
  }

  window.AIZDrag = { create };
})();
