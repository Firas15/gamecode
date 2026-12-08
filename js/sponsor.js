/* Плашка спонсора («Неймарк»): на главной (.sponsor-card) и в меню
   «Глюк-атаки» (.logo .sponsor). По умолчанию скрыта в CSS; показывается,
   только если в админке (Настройки → Спонсор) включено «Показывать» —
   тогда на <html> ставится класс gc-sponsor-on. Ответ запоминается в
   localStorage, чтобы при следующем открытии плашка не мигала. */
(function () {
  'use strict';
  const KEY = 'gc_sponsor';
  const html = document.documentElement;
  const set = (on) => html.classList.toggle('gc-sponsor-on', !!on);

  try { if (localStorage.getItem(KEY) === '1') set(true); } catch (e) { /* приватный режим */ }

  // api/theme.php лежит на уровень выше папки js/ — считаем от адреса самого скрипта
  const self = document.currentScript && document.currentScript.src;
  const api = self ? new URL('../api/theme.php', self).href : '/api/theme.php';
  fetch(api, { credentials: 'omit', cache: 'no-store' })
    .then((r) => r.json())
    .then((d) => {
      const on = !!(d && d.sponsor);
      set(on);
      try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) { /* ок */ }
    })
    .catch(() => {});
})();
