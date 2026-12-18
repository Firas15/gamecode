// Все координаты в мире игры, таймеры в мс игрового времени.
const GlitchBalls = (() => {
  const INTERVAL = 5000, CHARGE = 700, RADIUS = 7;
  const ZONE_RADIUS_TILES = 1.4, ZONE_DURATION = 4000;
  // Скорости и дальности в клетках.
  const variants = [
    { color: '#42ff87', speed: 3.3, range: 10, bounces: 0, bomb: true },
    { color: '#ff56b4', speed: 4, range: 14, bounces: 3 },
    { color: '#28eaff', speed: 4, range: 8, bounces: 0 }
  ];
  const shots = [], effects = [], zones = [];
  let time = 0, hitAge = Infinity;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  function reset() {
    shots.length = effects.length = zones.length = 0;
    time = 0;
    hitAge = Infinity;
    GlitchAudio.sync();
  }

  function burst(kind, point, angle) {
    const count = { fire: 10, wall: 19, bounce: 12, bomb: 38, hit: 26, fade: 8 }[kind];
    const fragments = [];
    for (let i = 0; i < count; i++) {
      const direction = kind === 'wall' || kind === 'bounce' ? angle + (Math.random() - 0.5) * 2.65 : Math.random() * Math.PI * 2;
      const speed = (kind === 'bomb' ? 70 : kind === 'fade' ? 14 : 38) * (0.25 + Math.random());
      fragments.push({
        dx: Math.cos(direction) * speed, dy: Math.sin(direction) * speed,
        size: 1 + Math.floor(Math.random() * 3), life: 0.4 + Math.random() * 0.6
      });
    }
    const duration = { fire: 270, wall: 570, bounce: 280, bomb: 700, hit: 580, fade: 320 }[kind];
    effects.push({ x: point.x, y: point.y, color: point.color, kind, angle, fragments, duration, age: 0 });
    GlitchAudio.burst(kind, point);
  }

  // Нормаль к ближайшей поверхности, с которой столкнулся круг снаряда.
  function wallNormal(x, y, dx, dy) {
    let normal = null;
    let strongestImpact = -Infinity;
    for (let row = Math.floor((y - RADIUS) / TILE); row <= Math.floor((y + RADIUS) / TILE); row++) {
      for (let col = Math.floor((x - RADIUS) / TILE); col <= Math.floor((x + RADIUS) / TILE); col++) {
        const left = col * TILE, top = row * TILE;
        if (!isWall(left, top)) continue;
        const offsetX = x - Math.max(left, Math.min(x, left + TILE));
        const offsetY = y - Math.max(top, Math.min(y, top + TILE));
        const length = Math.hypot(offsetX, offsetY);
        if (length > RADIUS) continue;

        const nx = length ? offsetX / length : -dx;
        const ny = length ? offsetY / length : -dy;
        const impact = -(dx * nx + dy * ny);
        if (impact > strongestImpact) {
          strongestImpact = impact;
          normal = { x: nx, y: ny };
        }
      }
    }
    return normal;
  }

  function ricochet(shot, normal, step) {
    // Отражаем единичный вектор полёта относительно нормали к стене.
    const impact = shot.dx * normal.x + shot.dy * normal.y;
    let dx = shot.dx - 2 * impact * normal.x;
    let dy = shot.dy - 2 * impact * normal.y;
    // В месте встречи двух стен отражение от одной всё ещё может упираться в другую.
    if (impact >= 0 || wallNormal(shot.x + dx * step, shot.y + dy * step, dx, dy)) {
      dx = -shot.dx;
      dy = -shot.dy;
    }
    shot.dx = dx;
    shot.dy = dy;
    shot.bounces--;
    burst('bounce', shot, Math.atan2(normal.y, normal.x));
  }

  function zoneRadius(zone) {
    const growth = Math.min(1, zone.age / 240);
    return zone.radius * (1 - (1 - growth) ** 3);
  }

  function cellKey(col, row) {
    return row + ',' + col;
  }

  function plantBomb(shot, normal) {
    const radius = TILE * ZONE_RADIUS_TILES;
    // Немного отодвигаем центр от места удара на свободный пол.
    let x = shot.x + normal.x * 10, y = shot.y + normal.y * 10;
    if (isWall(x, y)) {
      x = shot.x;
      y = shot.y;
    }

    // Область распространяется по соседним свободным клеткам, не перетекая сквозь стену.
    const cells = [{ col: Math.floor(x / TILE), row: Math.floor(y / TILE) }];
    const occupied = new Set([cellKey(cells[0].col, cells[0].row)]);
    const directions = [[1, 0], [0, 1], [-1, 0], [0, -1]];

    for (let i = 0; i < cells.length; i++) {
      for (const [dx, dy] of directions) {
        const col = cells[i].col + dx, row = cells[i].row + dy;
        const key = cellKey(col, row);
        if (occupied.has(key) || isWall(col * TILE, row * TILE)) continue;
        const left = col * TILE, top = row * TILE;
        const nearX = Math.max(left, Math.min(x, left + TILE));
        const nearY = Math.max(top, Math.min(y, top + TILE));
        if (Math.hypot(x - nearX, y - nearY) >= radius) continue;
        occupied.add(key);
        cells.push({ col, row });
      }
    }

    zones.push({ x, y, color: shot.color, kind: 'zone', age: 0, duration: ZONE_DURATION, radius, cells, occupied });
    burst('bomb', shot);
  }

  function slowsPlayer() {
    if (state.invincible > 0) return false;
    const px = state.player.x + TILE / 2, py = state.player.y + TILE / 2;
    const key = cellKey(Math.floor(px / TILE), Math.floor(py / TILE));
    return zones.some(zone =>
      zone.occupied.has(key) && Math.hypot(px - zone.x, py - zone.y) < zoneRadius(zone)
    );
  }

  function rememberTrail(shot) {
    shot.trail.push({ x: shot.x, y: shot.y, travel: shot.travel });
    while (shot.trail.length > 2 && shot.trail[1].travel < shot.travel - 50) {
      shot.trail.shift();
    }
  }

  function advance(shot, distance) {
    // Малые шаги не дают шару проскочить через стену между кадрами.
    const limit = shot.variant.range * TILE + 20;
    while (distance > 0) {
      const step = Math.min(3, distance, limit - shot.travel);
      const x = shot.x + shot.dx * step;
      const y = shot.y + shot.dy * step;
      shot.travel += step;
      distance -= step;
      const normal = wallNormal(x, y, shot.dx, shot.dy);
      if (normal) {
        if (shot.bounces > 0) {
          ricochet(shot, normal, step);
        } else if (shot.variant.bomb) {
          plantBomb(shot, normal);
          return false;
        } else {
          burst('wall', { ...shot, x, y }, Math.atan2(normal.y, normal.x));
          return false;
        }
      } else {
        shot.x = x;
        shot.y = y;
      }
      rememberTrail(shot);

      const dx = shot.x - state.player.x - TILE / 2;
      const dy = shot.y - state.player.y - TILE / 2;
      if (Math.hypot(dx, dy) <= RADIUS + 15) {
        if (state.invincible > 0) {
          burst('fade', shot);
        } else {
          burst('hit', shot);
          hitAge = 0;
          state.player.slow = 3000;
        }
        return false;
      }
      if (shot.travel >= limit) {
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
    const variant = variants[enemy.type];
    const color = variant.color;
    enemy.charge = { x: x + dx * 20, y: y + dy * 20, color, progress: 1 - enemy.cooldown / CHARGE };
    if (enemy.cooldown > 0) return;
    const shot = {
      x, y, dx, dy, color, variant, travel: 0, bounces: variant.bounces,
      trail: [{ x, y, travel: 0 }]
    };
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
    for (let i = zones.length - 1; i >= 0; i--) {
      zones[i].age += dt;
      if (zones[i].age >= zones[i].duration) zones.splice(i, 1);
    }
    if (!state.gameActive) return;
    for (let i = shots.length - 1; i >= 0 && state.gameActive; i--) {
      const shot = shots[i];
      if (!advance(shot, TILE * shot.variant.speed * dt / 1000)) shots.splice(i, 1);
    }
    for (const enemy of state.enemies) {
      if (!state.gameActive) break;
      if (!enemy.defeated) aim(enemy, dt);
    }
  }

  function sound() {
    if (state.gameActive && !document.hidden) GlitchAudio.sync(state.enemies, shots, zones);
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

  // Корпус бомбы с четырьмя светящимися скобами и заряженным ядром.
  function drawPayload(x, y, color, size, bomb) {
    orb(x, y, color, size);
    if (!bomb) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    ctx.rotate(time / 330);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.strokeStyle = '#b7ffd4';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-4, -11);
      ctx.lineTo(-4, -14);
      ctx.lineTo(4, -14);
      ctx.lineTo(4, -11);
      ctx.stroke();
      ctx.fillStyle = '#e9fff0';
      ctx.fillRect(-1, -14.5, 2, 2);
    }
    ctx.restore();
  }

  function drawZone(zone, cam) {
    const radius = zoneRadius(zone);
    if (radius < 1) return;
    const fade = Math.min(1, (zone.duration - zone.age) / 650);
    const pulse = reducedMotion.matches ? 1 : 0.91 + 0.09 * Math.sin(zone.age / 150);
    ctx.save();
    ctx.translate(zone.x - cam.x, zone.y - cam.y);

    // Маска совпадает с клетками, на которых действует замедление.
    ctx.beginPath();
    for (const cell of zone.cells) {
      ctx.rect(cell.col * TILE - zone.x, cell.row * TILE - zone.y, TILE, TILE);
    }
    ctx.clip();
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.clip();

    // Полупрозрачное поле с яркой кромкой и электрическим очагом.
    ctx.globalAlpha = fade * pulse;
    const field = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
    field.addColorStop(0, '#53ffab85');
    field.addColorStop(0.19, '#218e5257');
    field.addColorStop(0.62, '#16895838');
    field.addColorStop(0.9, '#1fea8950');
    field.addColorStop(1, '#7affb5a0');
    ctx.fillStyle = field;
    ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
    glow(0, 0, Math.min(27, radius), zone.color, 0.6);

    // Небольшая сетка и сканирующие полосы лежат на полу.
    ctx.strokeStyle = '#78ffc6';
    ctx.globalAlpha = fade * 0.16;
    ctx.lineWidth = 0.7;
    const spacing = 12;
    const scanOffset = reducedMotion.matches ? 0 : (zone.age / 36) % spacing;
    for (let x = -zone.radius; x <= zone.radius; x += spacing) {
      ctx.beginPath();
      ctx.moveTo(x, -radius);
      ctx.lineTo(x, radius);
      ctx.stroke();
    }
    for (let y = -zone.radius; y <= zone.radius; y += spacing) {
      ctx.beginPath();
      ctx.moveTo(-radius, y + scanOffset);
      ctx.lineTo(radius, y + scanOffset);
      ctx.stroke();
    }

    // Кромка у стен: заражение останавливается на границе проходимого пола.
    ctx.globalAlpha = fade * 0.54;
    ctx.strokeStyle = '#66ffc2';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (const { col, row } of zone.cells) {
      const x = col * TILE - zone.x, y = row * TILE - zone.y;
      if (!zone.occupied.has(cellKey(col - 1, row))) {
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + TILE);
      }
      if (!zone.occupied.has(cellKey(col + 1, row))) {
        ctx.moveTo(x + TILE, y);
        ctx.lineTo(x + TILE, y + TILE);
      }
      if (!zone.occupied.has(cellKey(col, row - 1))) {
        ctx.moveTo(x, y);
        ctx.lineTo(x + TILE, y);
      }
      if (!zone.occupied.has(cellKey(col, row + 1))) {
        ctx.moveTo(x, y + TILE);
        ctx.lineTo(x + TILE, y + TILE);
      }
    }
    ctx.stroke();

    // Кольца и остаток времени: верхняя яркая дуга сжимается до исчезновения.
    ctx.globalAlpha = fade * 0.85;
    ring(Math.max(0.5, radius - 1.6), '#6affb7', 1.8, zone.age / 950);
    ctx.strokeStyle = '#c9ffe3';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(0.5, radius - 5), -Math.PI / 2,
      -Math.PI / 2 + Math.PI * 2 * (1 - zone.age / zone.duration));
    ctx.stroke();

    const wave = ((zone.age % 1150) / 1150);
    if (!reducedMotion.matches) {
      ctx.globalAlpha = fade * (1 - wave) * 0.5;
      ring(5 + (radius - 5) * wave, '#a3ffd2', 2, -wave * 1.6);
    }

    // Пиксельные помехи и фрагменты двоичного кода медленно расходятся от очага.
    ctx.font = 'bold 7px monospace';
    ctx.textAlign = 'center';
    for (let i = 0; i < 32; i++) {
      const phase = reducedMotion.matches ? (i * 0.618) % 1 : (i * 0.618 + zone.age / 1800) % 1;
      const angle = i * 2.39996 + (reducedMotion.matches ? 0 : zone.age / 2100);
      const distance = radius * Math.sqrt(phase) * 0.94;
      const x = Math.cos(angle) * distance, y = Math.sin(angle) * distance;
      ctx.globalAlpha = fade * (0.25 + 0.65 * (1 - phase));
      ctx.fillStyle = i % 4 === 0 ? '#defff0' : zone.color;
      if (i % 5 === 0) ctx.fillText(i % 2 ? '0' : '1', x, y);
      else ctx.fillRect(x, y, i % 3 + 1, i % 4 === 0 ? 1 : 2);
    }

    // В центре остаётся рваная метка из четырёх коротких дорожек.
    ctx.globalAlpha = fade * pulse;
    ctx.fillStyle = '#c3ffdc';
    ctx.fillRect(-4, -2, 8, 4);
    ctx.fillStyle = zone.color;
    ctx.fillRect(-10, -5, 5, 2);
    ctx.fillRect(5, 3, 5, 2);
    ctx.fillRect(-2, -9, 2, 5);
    ctx.fillRect(1, 4, 2, 5);
    ctx.restore();
  }

  function drawZones(cam) {
    for (const zone of zones) drawZone(zone, cam);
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
    drawPayload(cx, cy, color, 0.14 + 0.86 * progress, variants[enemy.type].bomb);
  }

  // Берём точки настоящей траектории, чтобы след изгибался при рикошете.
  function trailPoint(shot, behind) {
    const target = shot.travel - behind;
    for (let i = shot.trail.length - 1; i > 0; i--) {
      const newer = shot.trail[i];
      const older = shot.trail[i - 1];
      if (target < older.travel) continue;
      const progress = (target - older.travel) / (newer.travel - older.travel);
      return {
        x: older.x + (newer.x - older.x) * progress,
        y: older.y + (newer.y - older.y) * progress
      };
    }
    return shot.trail[0];
  }

  function drawShot(shot, cam) {
    const length = Math.min(42, shot.travel);
    ctx.save();
    ctx.strokeStyle = shot.color;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (let i = 1; i < shot.trail.length; i++) {
      const older = shot.trail[i - 1];
      const newer = shot.trail[i];
      if (shot.travel - newer.travel > length) continue;
      ctx.globalAlpha = Math.max(0, 1 - (shot.travel - newer.travel) / length) * 0.8;
      ctx.beginPath();
      ctx.moveTo(older.x - cam.x, older.y - cam.y);
      ctx.lineTo(newer.x - cam.x, newer.y - cam.y);
      ctx.stroke();
    }
    for (let i = 0; i < 13; i++) {
      const age = (time / 250 + i / 13) % 1;
      const point = trailPoint(shot, age * length);
      const offset = Math.sin(i * 19) * (4 + 8 * age);
      ctx.globalAlpha = 1 - age;
      ctx.fillStyle = i % 3 === 0 ? '#fff' : shot.color;
      ctx.fillRect(point.x - cam.x - shot.dy * offset, point.y - cam.y + shot.dx * offset, i % 4 + 2, 1.5);
    }
    ctx.font = 'bold 7px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = shot.color;
    for (let i = 0; i < 3; i++) {
      const age = (time / 390 + i / 3) % 1;
      const point = trailPoint(shot, Math.min(length, 12 + age * 45));
      const side = (i % 2 ? -1 : 1) * (5 + age * 11);
      ctx.globalAlpha = 0.95 * (1 - age);
      ctx.fillText(i % 2 ? '0' : '1', point.x - cam.x - shot.dy * side, point.y - cam.y + shot.dx * side);
    }
    ctx.restore();
    drawPayload(shot.x - cam.x, shot.y - cam.y, shot.color, 1, shot.variant.bomb);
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
    } else if (kind === 'bomb') {
      ctx.globalAlpha = (1 - t) ** 2;
      ring(10 + 64 * (1 - (1 - t) ** 3), color, 2.5, -t);
      if (age < 170) {
        ctx.strokeStyle = '#dcffe8';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, 5 + age * 0.28, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (kind === 'bounce') {
      ctx.save();
      ctx.rotate(angle);
      ctx.globalAlpha = (1 - t) ** 2;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(4, -15 * (0.5 + t));
      ctx.lineTo(-4, 0);
      ctx.lineTo(4, 15 * (0.5 + t));
      ctx.stroke();
      ring(10 + 16 * t, color, 1.5, t * 3);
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
    for (const [color, side] of [['#21faff', -1], ['#8266ff', 1]]) {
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
    if (hitAge >= 740) {
      if (slowsPlayer()) {
        const cx = state.player.x - cam.x + TILE / 2;
        const cy = state.player.y - cam.y + TILE / 2;
        ctx.save();
        ctx.font = 'bold 8px "Press Start 2P", monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#071a13';
        ctx.fillText('ЗАМЕДЛЕНИЕ', cx + 1, cy - 29);
        ctx.fillStyle = '#aaffca';
        ctx.fillText('ЗАМЕДЛЕНИЕ', cx, cy - 30);
        ctx.restore();
      }
      return;
    }
    ctx.save();
    const cx = state.player.x - cam.x + TILE / 2, cy = state.player.y - cam.y;
    if (hitAge < 320) {
      const radius = Math.max(viewport.width, viewport.height) / 2;
      const edge = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
      edge.addColorStop(0.28, '#7355ff00');
      edge.addColorStop(1, '#7355ff75');
      ctx.globalAlpha = 1 - hitAge / 320;
      ctx.fillStyle = edge;
      ctx.fillRect(0, 0, viewport.width, viewport.height);
    }
    ctx.globalAlpha = Math.min(1, (740 - hitAge) / 260);
    ctx.font = 'bold 10px "Press Start 2P", monospace';
    ctx.textAlign = 'center';
    const y = cy - 6 - 24 * Math.sqrt(hitAge / 740);
    ctx.fillStyle = '#090919';
    ctx.fillText('ЗАМЕДЛЕНИЕ 3 С', cx + 1, y + 1);
    ctx.fillStyle = '#a795ff';
    ctx.fillText('ЗАМЕДЛЕНИЕ 3 С', cx, y);
    ctx.restore();
  }

  return { reset, initEnemy, tick, sound, shake, draw, drawZones, slowsPlayer, distort, get flashing() { return hitAge < 230; } };
})();
