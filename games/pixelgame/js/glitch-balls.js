// Все координаты в мире игры, таймеры в мс игрового времени.
const GlitchBalls = (() => {
  const INTERVAL = 5000, CHARGE = 700, RADIUS = 7;
  const colors = ['#42ff87', '#ff56b4', '#28eaff'];
  const shots = [], effects = [];
  let time = 0, hitAge = Infinity;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  function reset() {
    shots.length = effects.length = 0;
    time = 0;
    hitAge = Infinity;
    GlitchAudio.sync();
  }

  function burst(kind, point, angle) {
    const count = { fire: 10, wall: 19, hit: 26, fade: 8 }[kind];
    const fragments = [];
    for (let i = 0; i < count; i++) {
      const direction = kind === 'wall' ? angle + (Math.random() - 0.5) * 2.65 : Math.random() * Math.PI * 2;
      const speed = (kind === 'fade' ? 14 : 38) * (0.25 + Math.random());
      fragments.push({
        dx: Math.cos(direction) * speed, dy: Math.sin(direction) * speed,
        size: 1 + Math.floor(Math.random() * 3), life: 0.4 + Math.random() * 0.6
      });
    }
    const duration = { fire: 270, wall: 570, hit: 580, fade: 320 }[kind];
    effects.push({ x: point.x, y: point.y, color: point.color, kind, angle, fragments, duration, age: 0 });
    GlitchAudio.burst(kind, point);
  }

  // Круг против ближайших клеток. Нормаль задаёт направление отскока осколков.
  function wallNormal(x, y) {
    for (let row = Math.floor((y - RADIUS) / TILE); row <= Math.floor((y + RADIUS) / TILE); row++) {
      for (let col = Math.floor((x - RADIUS) / TILE); col <= Math.floor((x + RADIUS) / TILE); col++) {
        const left = col * TILE, top = row * TILE;
        if (!isWall(left, top)) continue;
        const dx = x - Math.max(left, Math.min(x, left + TILE));
        const dy = y - Math.max(top, Math.min(y, top + TILE));
        if (dx * dx + dy * dy <= RADIUS * RADIUS) return Math.atan2(dy, dx);
      }
    }
    return null;
  }

  function advance(shot, distance) {
    // Малые шаги также проверяют путь от центра глюка до точки выстрела.
    while (distance > 0) {
      const step = Math.min(3, distance, 8 * TILE + 20 - shot.travel);
      shot.x += shot.dx * step;
      shot.y += shot.dy * step;
      shot.travel += step;
      distance -= step;
      const normal = wallNormal(shot.x, shot.y);
      if (normal !== null) {
        burst('wall', shot, normal);
        return false;
      }
      const dx = shot.x - state.player.x - TILE / 2;
      const dy = shot.y - state.player.y - TILE / 2;
      if (Math.hypot(dx, dy) <= RADIUS + 15) {
        if (state.invincible > 0) {
          burst('fade', shot);
        } else {
          burst('hit', shot);
          hitAge = 0;
          state.invincible = 1500;
          loseHP(1, 'glitch');
        }
        return false;
      }
      if (shot.travel >= 8 * TILE + 20) {
        burst('fade', shot);
        return false;
      }
    }
    return true;
  }

  function initEnemy(enemy, index) {
    enemy.stagger = (index * 347) % 850;
    enemy.cooldown = CHARGE + 250 + enemy.stagger;
    enemy.recoil = 0;
  }

  function aim(enemy, dt) {
    enemy.recoil = Math.max(0, enemy.recoil - dt);
    enemy.cooldown -= dt;
    if (enemy.cooldown > CHARGE) return;
    const x = enemy.x + TILE / 2, y = enemy.y + TILE / 2;
    const px = state.player.x + TILE / 2, py = state.player.y + TILE / 2;
    const distance = Math.hypot(px - x, py - y);
    if (distance > AGGRO_RANGE || distance < TILE * 0.8 || !hasLineOfSight(x, y, px, py)) {
      enemy.charge = null;
      enemy.cooldown = CHARGE + enemy.stagger;
      return;
    }
    const dx = (px - x) / distance, dy = (py - y) / distance;
    const color = colors[enemy.type];
    enemy.charge = { x: x + dx * 20, y: y + dy * 20, color, progress: 1 - enemy.cooldown / CHARGE };
    if (enemy.cooldown > 0) return;
    const shot = { x, y, dx, dy, color, travel: 0 };
    burst('fire', enemy.charge, Math.atan2(dy, dx));
    enemy.recoil = 180;
    enemy.kickX = -dx;
    enemy.kickY = -dy;
    enemy.cooldown += INTERVAL;
    enemy.charge = null;
    if (advance(shot, 20)) shots.push(shot);
  }

  function tick(dt) {
    time += dt;
    hitAge += dt;
    for (let i = effects.length - 1; i >= 0; i--) {
      const effect = effects[i];
      effect.age += dt;
      if (effect.age >= effect.duration) effects.splice(i, 1);
    }
    if (!state.gameActive) return;
    for (let i = shots.length - 1; i >= 0 && state.gameActive; i--) {
      if (!advance(shots[i], TILE * 4 * dt / 1000)) shots.splice(i, 1);
    }
    for (const enemy of state.enemies) {
      if (!state.gameActive) break;
      if (!enemy.defeated) aim(enemy, dt);
    }
  }

  function sound() {
    if (state.gameActive && !document.hidden) GlitchAudio.sync(state.enemies, shots);
    else GlitchAudio.sync();
  }

  function shake(cam) {
    if (hitAge >= 190 || reducedMotion.matches) return;
    const amplitude = 3.2 * (1 - hitAge / 190);
    cam.x += Math.sin(hitAge * 0.19) * amplitude;
    cam.y += Math.sin(hitAge * 0.13) * amplitude;
  }

  function glow(x, y, radius, color, strength) {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, color);
    gradient.addColorStop(0.35, color + '80');
    gradient.addColorStop(1, color + '00');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha *= strength;
    ctx.fillStyle = gradient;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    ctx.restore();
  }

  function ring(radius, color, width, rotation = 0) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const start = rotation + i * Math.PI / 2;
      ctx.moveTo(Math.cos(start) * radius, Math.sin(start) * radius);
      ctx.arc(0, 0, radius, start, start + 1.23);
    }
    ctx.stroke();
  }

  // Дискретные полосы помех, расхождение каналов и вращающиеся сегменты оболочки.
  function orb(x, y, color, size) {
    ctx.save();
    ctx.translate(x, y);
    const pulse = size * (1 + 0.065 * Math.sin(time / 39));
    ctx.scale(pulse, pulse);
    glow(0, 0, 23, color, 0.77);
    const phase = Math.floor(time / 56);
    const widths = [4, 6, 8, 8, 8, 8, 6, 4];
    for (let i = 0; i < widths.length; i++) {
      const half = widths[i], top = i * 2 - 8;
      const shift = (phase + i * 5) % 13 === 0 ? 3 : 0;
      ctx.fillStyle = '#ff327f';
      ctx.fillRect(-half - 1 + shift, top, half, 2);
      ctx.fillStyle = '#16edff';
      ctx.fillRect(shift, top, half + 1, 2);
      ctx.fillStyle = color;
      ctx.fillRect(-half + shift, top, half * 2, 2);
      if (i > 0 && i < 7) {
        ctx.fillStyle = '#0a1039';
        ctx.fillRect(2 - half + shift, top, half * 2 - 4, 2);
      }
    }
    ring(10, color, 1, time / 150);
    // Белый разряд со ступенчатым изломом на тёмном ядре.
    ctx.fillStyle = color;
    ctx.fillRect(-4, -3, 7, 6);
    ctx.fillRect(-1, -5, 6, 3);
    ctx.fillRect(-5, 3, 6, 2);
    ctx.fillStyle = '#fff';
    ctx.fillRect(1, -6, 3, 2);
    ctx.fillRect(-1, -4, 4, 2);
    ctx.fillRect(-3, -2, 4, 2);
    ctx.fillRect(-4, 0, 8, 1.5);
    ctx.fillRect(0, 1, 3, 2);
    ctx.fillRect(-2, 3, 4, 2);
    ctx.fillRect(-4, 5, 3, 1);
    if (phase % 4 === 1) ctx.fillRect(-12, -3, 17, 1);
    if (phase % 5 === 0) {
      ctx.fillStyle = '#ff327f';
      ctx.fillRect(3, 2, 10, 1);
    }
    ctx.restore();
  }

  function drawCharge(enemy, cam) {
    const { x, y, progress, color } = enemy.charge;
    const cx = x - cam.x, cy = y - cam.y;
    glow(enemy.x + TILE / 2 - cam.x, enemy.y + TILE / 2 - cam.y, 36, color, progress * 0.62);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalAlpha = 0.36 + progress * 0.64;
    ring(25 - 14 * progress, color, 1.2, -progress * 3);
    for (let i = 0; i < 14; i++) {
      const fraction = (i / 14 + progress * 1.6) % 1;
      const angle = i * 2.4 + progress * 2;
      const radius = (1 - fraction) * 25 + 4;
      ctx.fillStyle = i % 3 ? color : '#fff';
      ctx.fillRect(Math.cos(angle) * radius, Math.sin(angle) * radius, 2, 2);
    }
    ctx.restore();
    orb(cx, cy, color, 0.14 + 0.86 * progress);
  }

  function drawShot(shot, cam) {
    const x = shot.x - cam.x, y = shot.y - cam.y;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(shot.dy, shot.dx));
    const length = Math.min(42, shot.travel);
    const trail = ctx.createLinearGradient(-length, 0, 0, 0);
    trail.addColorStop(0, shot.color + '00');
    trail.addColorStop(1, shot.color);
    ctx.fillStyle = trail;
    ctx.fillRect(-length, -2, length, 4);
    for (let i = 0; i < 13; i++) {
      const age = (time / 250 + i / 13) % 1;
      const offset = Math.sin(i * 19) * (4 + 8 * age);
      ctx.globalAlpha = 1 - age;
      ctx.fillStyle = i % 3 === 0 ? '#fff' : shot.color;
      ctx.fillRect(-age * length, offset, i % 4 + 2, 1.5);
    }
    ctx.restore();
    ctx.save();
    ctx.font = 'bold 7px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = shot.color;
    for (let i = 0; i < 3; i++) {
      const age = (time / 390 + i / 3) % 1;
      const behind = Math.min(shot.travel, 12 + age * 45);
      const side = (i % 2 ? -1 : 1) * (5 + age * 11);
      ctx.globalAlpha = 0.95 * (1 - age);
      ctx.fillText(i % 2 ? '0' : '1', x - shot.dx * behind - shot.dy * side, y - shot.dy * behind + shot.dx * side);
    }
    ctx.restore();
    orb(x, y, shot.color, 1);
  }

  function drawBurst(effect, cam) {
    const { kind, age, duration, color, angle } = effect;
    const t = age / duration;
    ctx.save();
    ctx.translate(effect.x - cam.x, effect.y - cam.y);
    const flash = Math.max(0, 1 - age / 130);
    glow(0, 0, 20 + 20 * flash, color, flash);
    if (kind === 'wall') {
      ctx.save();
      ctx.rotate(angle);
      ctx.globalAlpha = (1 - t) ** 2;
      ctx.fillStyle = color;
      for (let i = -3; i <= 3; i++) ctx.fillRect(-7, i * 3, 1 + (i * i % 4), 2);
      if (age < 95) {
        ctx.scale(0.45, 1.45);
        orb(0, 0, color, 1 - age / 130);
      }
      ctx.restore();
    } else if (kind !== 'fade') {
      ctx.globalAlpha = (1 - t) ** 3;
      ring(7 + (kind === 'fire' ? 23 : 42) * (1 - (1 - t) ** 3), color, 2, t);
    }
    ctx.fillStyle = '#fff';
    ctx.globalAlpha = flash;
    ctx.fillRect(-14 * flash, -1, 28 * flash, 2);
    ctx.fillRect(-1, -8 * flash, 2, 16 * flash);
    effect.fragments.forEach((bit, i) => {
      if (t >= bit.life) return;
      const distance = 1 - (1 - t) ** 3;
      ctx.globalAlpha = 1 - t / bit.life;
      ctx.fillStyle = i % 4 === 0 ? '#fff' : color;
      ctx.fillRect(bit.dx * distance, bit.dy * distance + t * t * 10, bit.size, bit.size);
    });
    ctx.restore();
  }

  const tint = document.createElement('canvas');
  const mask = tint.getContext('2d');
  function distort(image, sourceX, frameWidth, frameHeight, x, y, w, h) {
    if (hitAge >= 230) return;
    if (tint.width !== frameWidth) tint.width = frameWidth;
    if (tint.height !== frameHeight) tint.height = frameHeight;
    mask.globalCompositeOperation = 'source-over';
    mask.clearRect(0, 0, frameWidth, frameHeight);
    mask.drawImage(image, sourceX, 0, frameWidth, frameHeight, 0, 0, frameWidth, frameHeight);
    mask.globalCompositeOperation = 'source-in';
    const fade = 1 - hitAge / 230;
    ctx.save();
    ctx.globalAlpha = fade * 0.76;
    for (const [color, side] of [['#21faff', -1], ['#ff244e', 1]]) {
      mask.fillStyle = color;
      mask.fillRect(0, 0, frameWidth, frameHeight);
      if (side > 0) ctx.drawImage(tint, x, y, w, h);
      if (reducedMotion.matches) continue;
      for (let i = 0; i < 4; i++) {
        const row = (i * 0.27 + Math.floor(hitAge / 42) * 0.17) % 0.9;
        ctx.drawImage(tint, 0, row * frameHeight, frameWidth, frameHeight * 0.08,
          x + side * (3 + 5 * fade), y + row * h, w, h * 0.08);
      }
    }
    ctx.restore();
  }

  function draw(cam) {
    for (const enemy of state.enemies) {
      if (!enemy.defeated && enemy.charge) drawCharge(enemy, cam);
    }
    for (const shot of shots) drawShot(shot, cam);
    for (const effect of effects) drawBurst(effect, cam);
    if (hitAge >= 740) return;
    ctx.save();
    const cx = state.player.x - cam.x + TILE / 2, cy = state.player.y - cam.y;
    if (hitAge < 320) {
      const radius = Math.max(viewport.width, viewport.height) / 2;
      const edge = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
      edge.addColorStop(0.28, '#ff184000');
      edge.addColorStop(1, '#ff184075');
      ctx.globalAlpha = 1 - hitAge / 320;
      ctx.fillStyle = edge;
      ctx.fillRect(0, 0, viewport.width, viewport.height);
    }
    ctx.globalAlpha = Math.min(1, (740 - hitAge) / 260);
    ctx.font = 'bold 10px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    const y = cy - 6 - 24 * Math.sqrt(hitAge / 740);
    ctx.fillStyle = '#090919';
    ctx.fillText('−1 HP', cx + 1, y + 1);
    ctx.fillStyle = '#ff5278';
    ctx.fillText('−1 HP', cx, y);
    ctx.restore();
  }

  return { reset, initEnemy, tick, sound, shake, draw, distort, get flashing() { return hitAge < 230; } };
})();
