// Спрайты в сетке 64×64. Координаты деталей целые, чтобы сохранить пиксельный край.
const adventArt = (() => {
  const ink = '#100d2e', milk = '#fffaff', gold = '#ffcb39', sun = '#fff79b';
  const blue = '#61ecff';
  const path = (fill, d) => `<path fill="${fill}" d="${d}"/>`;
  const box = (x,y,w,h,c) => path(c, `M${x} ${y}h${w}v${h}h-${w}z`);
  const group = (cls, body, transform = '') => `<g class="${cls}" transform="${transform}">${body}</g>`;
  const put = (x,y,body) => group('',body,`translate(${x} ${y})`);
  const star = (x,y,c = sun) => put(x,y,group('glint',path(c,'M-1 -4h2v3h3v2H1v3h-2V1h-3v-2h3z') + box(-1,-1,2,2,milk)));

  function coins(n) {
    const stack = (x,y,h) => Array.from({length:h},(_,j) =>
      put(x,y-j*4,box(1,1,21,5,ink)+box(0,2,23,3,ink)+box(2,1,19,4,'#ed8309')+
        box(2,1,19,2,gold)+box(4,1,4,3,sun)+box(16,2,3,3,'#c06418'))).join('');
    const extra = n === 4 ? star(49,30) + star(41,12) : '';
    return stack(7,47,n+1) + stack(33,47,n*2+1) + extra +
      group('coin-spin','<image href="../img/pixel_coin.png" x="13" y="5" width="36" height="36" style="image-rendering:pixelated"/>') +
      star(9,24) + star(49,12);
  }

  function coupon(amount) {
    const c = amount === 10 ? blue : gold;
    return group('ticket',path(ink,'M6 14h52v5h4v9h-5v8h5v10h-4v4H6v-4H2V36h5v-8H2v-9h4z') +
      path(c,'M7 16h50v4h3v6h-5v12h5v6h-4v4H8v-4H4v-6h5V26H4v-6h3z') +
      box(11,19,42,26,amount === 10 ? '#153a79' : '#872f56') +
      box(11,19,42,2,milk) + box(11,43,42,2,'#0006') +
      '<text x="32" y="38" fill="'+c+'" font-family="Press Start 2P" font-size="12" text-anchor="middle">'+amount+'%</text>',
      'rotate(-12 32 32)') + star(8,16)+star(57,47);
  }

  const svg = body => `<svg class="prize-art" viewBox="0 0 64 64" aria-hidden="true" shape-rendering="crispEdges">${body}</svg>`;
  const avatar = name => `<img src="../img/avatars/avatar-advent-${name}.png" alt="">`;
  const portrait = name => `<span class="prize-art prize-avatar">${avatar(name)}</span>`;
  const frame = (type, name) => `<span class="prize-art prize-frame" aria-hidden="true">
    <span class="gc-frame--advent-${type}">${avatar(name)}</span>
  </span>`;
  const outfit = skin => `<pixel-outfit-preview class="prize-art" data-skin="${skin}" aria-hidden="true"></pixel-outfit-preview>`;
  const sprites = [
    portrait('pup'), svg(coins(1)), svg(coupon(10)), outfit('sweater'), svg(coins(2)),
    frame('ice','pup'),
    `<span class="prize-art prize-freeze">${window.gcSnowSvg('gc-flame--shop')}</span>`,
    frame('lights','pup'), svg(coins(3)), svg(coupon(20)),
    portrait('deer'), svg(coins(4)), frame('candy','deer'), portrait('cat'), outfit('galaxy')
  ];
  return i => sprites[i];
})();
