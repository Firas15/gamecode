// Анимации справки рисуются отдельно от игрового поля и не запускают партию.
(() => {
  const screen = document.getElementById('screen-how');
  const route = document.getElementById('guide-route').getContext('2d');
  const attacks = Array.from(screen.querySelectorAll('.guide-attacks canvas'), cv => cv.getContext('2d'));
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const colors = ['#42ff87', '#ff56b4', '#28eaff'];
  let frame;

  function halo(c, x, y, radius, color) {
    const gradient = c.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, color + '55');
    gradient.addColorStop(1, color + '00');
    c.fillStyle = gradient;
    c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  function drawCorridor(c) {
    c.fillStyle = '#09162a';
    c.fillRect(0, 0, 960, 152);
    for (let i = 0; i < 30; i++) {
      const x = i * 32;
      c.fillStyle = '#10203a';
      c.fillRect(x, 0, 1, 152);
      for (const y of [44, 76, 108]) c.fillRect(x, y, 32, 1);
      // Сегменты стен с проёмами и неоновыми кромками.
      for (const bottom of [false, true]) {
        const col = bottom ? 29 - i : i;
        if ([6, 7, 17, 18, 19, 26, 27].includes(col)) continue;
        const height = [0, 1, 10, 11, 12, 21, 22, 23].includes(col) ? 31 : 14;
        const y = bottom ? 152 - height : 0;
        c.fillStyle = '#192849';
        c.fillRect(x, y, 31, height);
        c.fillStyle = '#293862';
        c.fillRect(x + 4, y + 3, 23, height - 7);
        c.fillStyle = '#8058c4';
        c.fillRect(x, bottom ? y : y + height - 2, 32, 2);
        if (col % 4 === 0) {
          c.fillStyle = '#5cf2ff';
          c.fillRect(x + 9, bottom ? y + 5 : y + height - 7, 12, 2);
        }
      }
    }
  }

  function drawRoute(t) {
    const c = route;
    c.imageSmoothingEnabled = false;
    drawCorridor(c);
    const phase = t % 9000;
    const opened = phase > 3650;
    const x = phase < 3400 ? 105 + 310 * phase / 3400 :
      415 + 325 * Math.max(0, Math.min(1, (phase - 4650) / 3400));
    const walking = phase < 3400 || (phase > 4650 && phase < 8050);
    for (let i = 0; i < 20; i++) {
      const cx = 180 + i * 32;
      if (Math.abs(cx - 480) < 55 || Math.abs(cx - x) < 40) continue;
      c.fillStyle = cx < x ? '#21697c' : '#4082a4';
      c.fillRect(cx, 83, 6, 4);
      if (i % 5 === 3) {
        c.fillStyle = '#6ceafa';
        for (let j = -2; j <= 2; j++) c.fillRect(cx - 4 * Math.abs(j), 81 + j * 4, 5, 5);
      }
    }

    halo(c, 480, 81, 76, '#ffb924');
    c.fillStyle = '#030913';
    c.fillRect(444, 110, 72, 5);
    c.fillStyle = '#58300f';
    c.fillRect(445, 72, 70, 38);
    c.fillStyle = '#af6114';
    c.fillRect(450, 76, 60, 25);
    c.fillStyle = '#ffd150';
    for (const edge of [449, 503]) c.fillRect(edge, 74, 8, 33);
    c.fillRect(445, 103, 70, 6);
    const lid = opened ? 46 : 57;
    c.fillStyle = '#814315';
    c.fillRect(445, lid, 70, 17);
    c.fillStyle = '#ffcb36';
    c.fillRect(445, lid, 70, 4);
    c.fillRect(445, lid + 14, 70, 4);
    c.fillStyle = '#fff299';
    c.fillRect(469, 69, 22, 18);
    c.fillStyle = '#44240d';
    c.fillRect(477, 74, 6, 9);
    c.textAlign = 'center';
    c.font = '18px "Press Start 2P", monospace';
    c.fillStyle = '#ffe46b';
    if (opened) {
      c.fillRect(447, 64, 66, 6);
      c.fillStyle = '#8affbe';
      c.fillText('</>', 480, 36 + Math.sin(t / 250) * 3);
    } else c.fillText('?', 480, 46 + Math.sin(t / 250) * 3);

    halo(c, 816, 78, 77, '#29ffc2');
    if (finishIcon.complete && finishIcon.naturalWidth) c.drawImage(finishIcon, 769, 27, 94, 94);
    if (phase > 8050) {
      c.fillStyle = '#9affbb';
      c.fillText('OK', 818, 31);
    }
    const sprite = playerSprites[walking ? 'right' : 'down'];
    if (!sprite.complete || !sprite.naturalWidth) return;
    const frameWidth = sprite.naturalWidth / animState.frameCount;
    const index = walking ? Math.floor(t / 125) % animState.frameCount : 0;
    const width = Math.round(frameWidth * 84 / sprite.naturalHeight);
    halo(c, x, 79, 74, '#24baff');
    c.fillStyle = '#020912';
    c.fillRect(x - 24, 114, 48, 5);
    c.drawImage(sprite, frameWidth * index, 0, frameWidth, sprite.naturalHeight,
      Math.round(x - width / 2), 33, width, 84);
  }

  function pathY(progress, bounce) {
    if (!bounce) return 39;
    const wave = (progress * 3 + 0.5) % 2;
    return 39 + 52 * (0.5 - Math.abs(wave - 1));
  }

  function drawAttack(c, type, t) {
    const color = colors[type];
    const phase = (t % 3200) / 3200;
    const progress = Math.max(0, Math.min(1, (phase - 0.18) / 0.56));
    const bounce = type === 1;
    const bomb = type === 0;
    const x = 56 + 168 * progress;
    const y = pathY(progress, bounce);
    c.clearRect(0, 0, 256, 78);
    c.fillStyle = '#101e34';
    c.fillRect(0, 5, 256, 68);
    c.fillStyle = '#283957';
    c.fillRect(0, 4, 256, 3);
    c.fillRect(0, 72, 256, 3);
    c.fillRect(233, 7, 5, 65);
    c.fillStyle = color + '66';
    c.fillRect(233, 12, 2, 53);
    halo(c, 27, 40, 35, color);
    drawMonster(c, 6, 21 + Math.sin(t / 215) * 3, type, Math.floor(t / 260) % 2, false, false, t);

    // Точки показывают всю траекторию даже в режиме уменьшенного движения.
    for (let i = 0; i <= 28; i++) {
      const fraction = i / 28;
      const py = pathY(fraction, bounce);
      c.fillStyle = color + (Math.abs(fraction - progress) < 0.12 ? 'bf' : '58');
      c.fillRect(56 + i * 6, Math.round(py) - 1, 2, 2);
    }
    if (phase < 0.74) {
      const radius = phase < 0.18 ? 3 + phase * 26 : 8;
      halo(c, x, y, 24, color);
      c.strokeStyle = color;
      c.lineWidth = 2;
      c.beginPath();
      c.arc(x, y, radius, 0, 2 * Math.PI);
      c.stroke();
      c.fillStyle = '#faffff';
      c.fillRect(x - 4, y - 2, 8, 4);
      c.fillRect(x - 2, y - 4, 4, 8);
    } else {
      const age = (phase - 0.74) / 0.26;
      c.save();
      c.beginPath();
      c.rect(0, 7, 233, 65);
      c.clip();
      c.globalAlpha = Math.min(1, (1 - age) * 4);
      const radius = bomb ? 44 : 24;
      halo(c, x, y, radius, color);
      c.strokeStyle = color;
      c.setLineDash([5, 3]);
      c.beginPath();
      c.arc(x, y, radius * Math.min(1, age * 4), 0, Math.PI * 2);
      c.stroke();
      for (let i = 0; i < 18; i++) {
        const distance = radius * ((age + i * 0.37) % 1);
        c.fillStyle = color;
        c.fillRect(x + distance * Math.cos(i * 2.4), y + distance * Math.sin(i * 2.4), 3, 3);
      }
      c.restore();
    }
  }

  function paint(t) {
    if (!screen.classList.contains('active')) return;
    drawRoute(t);
    drawAttack(attacks[0], 2, t);
    drawAttack(attacks[1], 1, t + 300);
    drawAttack(attacks[2], 0, t + 1200);
  }

  function start() {
    cancelAnimationFrame(frame);
    const startTime = performance.now();
    function animate(now) {
      if (!screen.classList.contains('active')) return;
      if (motion.matches) {
        paint(1500);
        return;
      }
      paint(now - startTime);
      frame = requestAnimationFrame(animate);
    }
    animate(startTime);
  }

  screen.querySelectorAll('.guide-hearts canvas, #guide-life').forEach(cv => drawPixelHeart(cv, false));
  document.getElementById('btn-how').addEventListener('click', () => {
    screen.scrollTop = 0;
    start();
  });
  document.getElementById('guide-done').addEventListener('click', () => document.getElementById('btn-back').click());
  motion.addEventListener('change', start);
  for (const img of [playerSprites.right, finishIcon]) {
    img.addEventListener('load', () => { if (motion.matches) paint(1500); });
  }
})();
