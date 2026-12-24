// Template bingkai 600×1800 px. Foto: [x, y, lebar, tinggi, rotasi°]
const stack = (n, x, y, w, h, gap, tilt = 0) =>
  Array.from({ length: n }, (_, i) => [x, y + i * (h + gap), w, h, i % 2 ? -tilt : tilt]);

const SERIF = '"Playfair Display", Georgia, serif';
const MONO = '"Sometype Mono", monospace';
const HAND = '"Caveat", cursive';
const DISPLAY = '"Boogaloo", sans-serif';

const FRAMES = [
  { id: 'koran', name: 'Koran', bg: '#F7F3EA', text: '#2E2823', accent: '#55603F', font: SERIF, title: 'KABAR KITA',
    slots: [[40, 260, 520, 330], [40, 610, 250, 330], [310, 610, 250, 330], [40, 1080, 520, 450]] },
  { id: 'musik', name: 'Majalah Musik', bg: '#EFE8D8', text: '#181614', accent: '#181614', font: SERIF, title: 'LAGU KITA',
    slots: stack(3, 90, 270, 420, 390, 40) },
  { id: 'kamera', name: 'Kamera Saku', bg: '#F1EFEA', text: '#151515', accent: '#232326', font: DISPLAY, title: 'momen favorit',
    slots: stack(3, 70, 230, 350, 320, 140), deco: 'camera' },
  { id: 'tik', name: 'Mesin Tik', bg: '#FFFDF6', text: '#2D2A26', accent: '#7FA6B8', font: MONO, title: 'cerita kita',
    slots: stack(3, 100, 230, 400, 340, 50, 3), deco: 'typewriter' },
  { id: 'koboi', name: 'Koboi', bg: '#E9DFCD', text: '#5A1620', accent: '#5A1620', font: HAND, title: 'Cerita Koboi',
    slots: stack(4, 110, 250, 420, 310, 30), deco: 'western' },
  { id: 'catatan', name: 'Buku Catatan', bg: '#5B4636', text: '#FFF4DC', accent: '#FFF9EC', font: DISPLAY, title: 'Berkas Kenangan',
    slots: stack(3, 80, 240, 440, 380, 75, 4), deco: 'paper' },
  { id: 'tiket', name: 'Tiket Polkadot', bg: '#5E0E0E', text: '#FFF3DF', accent: '#FFF3DF', font: SERIF, title: 'Sudah Sampai',
    slots: stack(4, 60, 200, 480, 320, 24), deco: 'dots' },
  { id: 'bioskop', name: 'Bioskop', bg: '#111111', text: '#FFF1D6', accent: '#B3121B', font: DISPLAY, title: 'MALAM PREMIERE',
    slots: stack(3, 95, 240, 410, 400, 34), deco: 'cinema' },
];

export const FRAME_TEMPLATES = FRAMES.map((f) => ({
  ...f, label: f.name, count: f.slots.length, topTag: f.title, hasSprockets: false,
}));
export const getFrame = (id) => FRAME_TEMPLATES.find((f) => f.id === id);

const box = (ctx, x, y, w, h, color, r = 0) => {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
};
const circle = (ctx, x, y, r, color) => {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
};
const write = (ctx, str, x, y, size, font, color, max = 520) => {
  ctx.fillStyle = color;
  ctx.font = `700 ${size}px ${font}`;
  ctx.textAlign = 'center';
  ctx.fillText(str, x, y, max);
};

// Hiasan di belakang tiap foto
function backing(ctx, f, w, h) {
  if (f.deco === 'camera') {
    box(ctx, -30, -40, w + 160, h + 75, f.accent, 26);
    box(ctx, 30, -62, 90, 26, '#55555A', 8);
    [50, 130, 210].forEach((y) => circle(ctx, w + 75, y, 27, '#8B8B91'));
  } else if (f.deco === 'paper') {
    box(ctx, -35, -22, w + 55, h + 48, f.accent, 4);
    for (let y = 10; y < h; y += 42) box(ctx, -26, y, 14, 18, f.bg, 3);
  } else {
    box(ctx, -10, -10, w + 20, h + 20, f.accent, 8);
  }
}

function decorate(ctx, f) {
  if (f.deco === 'dots' || f.deco === 'cinema') {
    for (let y = 30; y < 1800; y += 55) {
      [24, 576].forEach((x) =>
        f.deco === 'dots' ? circle(ctx, x, y, 8, f.text) : box(ctx, x - 12, y, 24, 30, f.text, 5));
    }
  } else if (f.deco === 'western') {
    box(ctx, 0, 0, 70, 1800, f.accent);
    for (let y = 60; y < 1800; y += 130) write(ctx, '★', 35, y, 40, SERIF, f.bg);
  } else if (f.deco === 'typewriter') {
    box(ctx, 30, 1560, 540, 210, f.accent, 36);
    box(ctx, 60, 1545, 480, 30, '#343434', 12);
    for (let r = 0; r < 3; r++)
      for (let i = 0; i < 9; i++) circle(ctx, 90 + i * 52 + r * 8, 1625 + r * 52, 19, '#F4F1EA');
  }
}

export function drawFrame(ctx, f, images, { title, subtitle, names, date, sticker }) {
  box(ctx, 0, 0, 600, 1800, f.bg);
  decorate(ctx, f);

  const head = title || f.title;
  write(ctx, head, 300, 115, 68, f.font, f.text, 500);
  write(ctx, subtitle, 300, 170, 26, MONO, f.text, 480);
  if (f.id === 'koran' || f.id === 'musik') {
    box(ctx, 40, 195, 520, 6, f.text);
    box(ctx, 40, 208, 520, 2, f.text);
  }
  if (f.id === 'koran') {
    box(ctx, 40, 965, 520, 90, f.accent);
    write(ctx, `${names} jadi berita utama`, 300, 1020, 30, SERIF, f.bg, 490);
  }

  f.slots.forEach(([x, y, w, h, deg = 0], i) => {
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.rotate((deg * Math.PI) / 180);
    ctx.translate(-w / 2, -h / 2);
    backing(ctx, f, w, h);
    box(ctx, 0, 0, w, h, '#B9B4A8');
    const img = images[i];
    if (img) {
      const s = Math.max(w / img.width, h / img.height);
      const sw = w / s, sh = h / s;
      if (f.id === 'koran' || f.id === 'musik') ctx.filter = 'grayscale(100%)';
      ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, w, h);
      ctx.filter = 'none';
    } else {
      write(ctx, String(i + 1), w / 2, h / 2 + 25, 72, DISPLAY, '#FFFFFF');
    }
    ctx.restore();
  });

  const footY = f.deco === 'typewriter' ? 1460 : 1690;
  write(ctx, `${names} ${sticker}`, 300, footY, 48, HAND, f.text, 480);
  write(ctx, date, 300, footY + 48, 24, MONO, f.text, 480);
}