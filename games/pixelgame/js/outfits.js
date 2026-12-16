// Костюмы адвента используют исходные кадры шага во всех направлениях.
const palettes = {
  galaxy: [0x201152, 0x46218f, 0x7434c3],
  sweater: [0x4f122b, 0x9b1d3c, 0xe83e53]
};
const white = 0xfffcf0;
const sweaterPattern = ['...k.k...', '.k..k..k.', '..k.k.k..', 'k..kkk..k', '.kkkkkkk.', 'k..kkk..k', '..k.k.k..', '.k..k..k.', '...k.k...'];

// Сетка худи. Нулевая колонка проходит по центру молнии.
// Каждый рукав при повороте следует за своим кадром шага.
function embroidery(id, side, frame, phase) {
  const back = side === 'up', profile = side === 'left' || side === 'right';
  const arm = [-2,-1,0,0][frame];
  const tiles = new Int32Array(32 * 18);
  const mark = (x,y,c) => { tiles[(y+2)*32+x+16] = c; };
  const rect = (x,y,w,h,c) => {
    for(let i=0;i<w;i++) for(let j=0;j<h;j++) mark(x+i,y+j,c);
  };
  const stamp = (x,y,rows,key) => rows.forEach((row,j) => {
    for(let i=0;i<row.length;i++) if (key[row[i]]) mark(x+i,y+j,key[row[i]]);
  });
  const edge = (c,offset=0) => {
    for(let x=-12;x<=12;x++) {
      const y = profile ? 1 + Math.floor((x+7)/4)
        : back ? 4 - Math.floor(Math.abs(x)/3) : 5 - Math.floor((Math.abs(x)+1)/2);
      mark(x,y+offset,c);
    }
  };
  const cuffs = c => {
    if (profile) {
      for(let x=-2;x<=2;x++) mark(arm+x,frame<2 ? 10 : 9-x,c);
    } else {
      rect(-11,8,4,1,c);
      rect(8,8,4,1,c);
    }
  };
  const hem = c => rect(-7,12,15,1,c);
  const sparkle = (x,y,c) => {
    rect(x-1,y,3,1,c);
    rect(x,y-1,1,3,c);
    mark(x,y,white);
  };

  if (id === 'sweater') {
    edge(0x235c49);
    cuffs(0x4ee1a0);
    hem(0x235c49);
    const wool = 0xffe6c6;
    for (let x = -12; x <= 12; x++) {
      if (x % 3 === 0) mark(x, 4, wool);
      if (x % 2 === 0) mark(x, 11, wool);
    }
    if (profile) {
      stamp(arm - 2, 5, ['..k..', '.kkk.', 'kkkkk', '.kkk.', '..k..'], {k: wool});
    } else {
      stamp(-4, 3, sweaterPattern, {k: wool});
    }
  }

  if(id === 'galaxy') {
    edge(0xb678ff);
    for(let x=-11;x<=11;x++) {
      const y=8-Math.floor((x+1)/3);
      rect(x,y-1,1,4,0xa43fe9);
      mark(x,y+1,0xf173fc);
      if (x%3) mark(x,y,0x7271ff);
    }
    for (const [j,[x,y]] of [[-8,3],[-4,4],[1,2],[5,4],[6,9],[4,12],[-5,11],[-8,7],[9,6],[1,8]].entries()) {
      if((j+phase)%4 === 0) sparkle(x,y,0x7be6ff);
      else mark(x,y,j%2 ? white : 0x97eaff);
    }
    if(profile) sparkle(arm,7,white);
    else if(back) stamp(-6,5,['....vvv......','...vaabb...ww','..vaabbb.ww..','..vabbwwwb...','..bwwwbbbv...','www.bbbvv....','.....vvv.....'], {v:0x3e1f87,a:0xff9fdf,b:0xff5dac,w:0xfff397});
    else sparkle(0,8,0xffde9d);
    cuffs(0x80eaff);
  }

  return tiles;
}

const sizes = {down:[62,62,60,60],up:[60,60,60,60],right:[76,76,76,76],left:[76,76,76,76]};

// Размеры и привязка визора заданы в координатах исходных кадров.
function drawVisor(ctx, side, stride, phase) {
  if (side === 'up') return;
  const front = side === 'down';
  const rim = '#80f6ff';
  for (let frame=0; frame<4; frame++) {
    ctx.save();
    ctx.translate(frame*stride + (side==='left' ? stride : 0), 0);
    if (side==='left') ctx.scale(-1,1);
    ctx.translate(front ? [62,62,60,60][frame] : [98,98,96,96][frame], 26);
    const bar = (x,y,w,h,color) => {
      ctx.fillStyle = color;
      ctx.fillRect(x,y,w,h);
    };
    if (!front) {
      bar(-51,12,35,13,'#100d2e');
      bar(-51,20,8,7,'#100d2e');
      bar(-47,15,28,5,rim);
    }
    const rows = front ? [46,53,57,57,57,57,57,54,51,46,38] : [16,21,24,24,24,24,24,23,21,17,13];
    const shades = ['#100d2e',rim,'#224a7e','#16325e','#121d48','#101633','#191442','#302064','#513091',rim,'#100d2e'];
    for(let j=0;j<rows.length;j++) {
      const w=rows[j];
      const gap=front && j>=7 ? (j-6)*4 : 0;
      const edge=gap ? gap+4 : 0;
      for(const s of [-1,1]) {
        const part = (a,b,c) => bar(s===1?a:-b,j*4,b-a,4,c);
        part(gap,w,'#100d2e');
        if(j>0 && j<10) part(edge,w-3,rim);
        if(j>1 && j<9) part(front && j>=6 ? (j-5)*4+4 : 0,w-6,shades[j]);
      }
    }
    if(front) {
      bar(-8,24,16,4,rim);
      bar(-4,28,8,4,'#100d2e');
    }
    for(const x of (front ? [-40,18] : [-13])) {
      bar(x,12,12,4,'#b3fcff');
      bar(x-4,16,8,4,'#638ad9');
    }
    bar(front ? 36 : 8,26,8,4,phase===2 ? '#f6ffff' : '#bd90ff');
    ctx.restore();
  }
}

// Узор накладывается только на фиолетовую ткань базового худи.
function makeSheet(image, id, palette, side, phase) {
  const sheet = document.createElement('canvas');
  sheet.width = image.width;
  sheet.height = image.height;
  const ctx = sheet.getContext('2d');
  ctx.drawImage(image,0,0);
  const pixels = ctx.getImageData(0,82,sheet.width,84);
  const data = pixels.data;
  const [shadow,mid,light] = palette;
  const stride = sheet.width / 4;
  for(let f=0;f<4;f++) {
    const tiles = embroidery(id,side,f,phase);
    for(let j=0;j<pixels.height;j++) {
      const y = Math.floor((j-6)/5);
      for(let i=0;i<stride;i++) {
        const k = (j*sheet.width+f*stride+i)*4;
        const b = data[k+2];
        if(!data[k+3] || b < 32 || b < data[k]+9 || b < data[k+1]+10) continue;
        const x = Math.round((i-sizes[side][f])/5) * (side==='left' ? -1 : 1);
        const thread = tiles[(y+2)*32+x+16];
        const color = thread || (b<75 ? shadow : b<117 ? mid : light);
        const accent = thread && b>80;
        const shade = accent ? 1 : Math.min(1.05, b/(thread ? 83 : b<75 ? 60 : b<117 ? 106 : 149));
        data[k] = (color>>16)*shade;
        data[k+1] = ((color>>8)&255)*shade;
        data[k+2] = (color&255)*shade;
      }
    }
  }
  ctx.putImageData(pixels,0,82);
  if (id === 'galaxy') drawVisor(ctx,side,stride,phase);
  return sheet;
}

// Кэш ограничен четырьмя фазами подсветки для каждого направления.
export function outfit(id) {
  const palette = Object.hasOwn(palettes, id) ? palettes[id] : null;
  if (!palette) return null;
  const cache = new Map();
  return (image,side,time) => {
    const step = id === 'sweater' ? 0 : Math.floor(time/215)%6;
    const phase = step > 3 ? 6-step : step;
    const key = side+phase;
    if(!cache.has(key)) cache.set(key,makeSheet(image,id,palette,side,phase));
    return cache.get(key);
  };
}
