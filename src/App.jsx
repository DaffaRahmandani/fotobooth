import React, { useState, useRef, useEffect, useCallback } from 'react';
import { FRAME_TEMPLATES, getFrame, drawFrame } from './bingkaiBaru';
import { PNG_FRAMES, drawPng } from './framePng';

const POSE_PROMPTS = [
  'Pose 1: Senyum paling manis 😊',
  'Pose 2: Gaya hati berdua ♡',
  'Pose 3: Muka konyol / bebas 😜',
  'Pose 4: Peluk atau sandaran ✨',
];

const TEMPLATES = [
  { id: 'film35', name: '35mm Film', label: '35mm Film Strip', bg: '#2B2226', text: '#F8ECEF', topTag: 'KODAK 400', hasSprockets: true },
  ...FRAME_TEMPLATES.filter((t) => t.id === 'koboi'),
  ...PNG_FRAMES,
];

const LAYOUTS = [
  ['4cut', 'Classic 4-Cut'], ['3cut', 'Mini 3-Cut'], ['grid2x2', 'Grid 2×2'],
];
// 35mm cocok untuk semua layout; frame lain sesuai jumlah & susunan kotaknya
const fits = (t, id) =>
  t.id === 'film35' || id === (t.id.startsWith('frame_2x2') ? 'grid2x2' : t.count === 3 ? '3cut' : '4cut');
const INPUT = 'mt-1 w-full rounded-[12px] border border-[#E0BEC3] bg-[#FFF0F1] px-3.5 py-2.5 text-xs font-medium focus:outline-none focus:border-[#9F0045]';
const MAIN_BTN = 'w-full py-3.5 rounded-full bg-[#9F0045] text-white font-semibold text-sm';
const pill = (on) => `px-3 py-1.5 rounded-full text-xs font-semibold border ${on ? 'bg-[#9F0045] text-white border-[#9F0045]' : 'bg-white text-[#26181A] border-[#E0BEC3]'}`;

const getNowStamp = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${p(d.getFullYear() % 100)} · ${p(d.getHours())}:${p(d.getMinutes())}`;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const loadImage = (src) =>
  new Promise((res) => {
    if (!src) return res(null);
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => res(null);
    img.src = src;
  });

function drawCover(ctx, img, x, y, w, h, radius = 10, grayscale = false) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.clip();
  if (img) {
    if (grayscale) ctx.filter = 'grayscale(100%) contrast(1.25)';
    const s = Math.max(w / img.width, h / img.height);
    const dw = img.width * s, dh = img.height * s;
    ctx.drawImage(img, x - (dw - w) / 2, y - (dh - h) / 2, dw, dh);
  } else {
    ctx.fillStyle = grayscale ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.18)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = grayscale ? 'rgba(0,0,0,0.45)' : 'rgba(255,255,255,0.65)';
    ctx.font = 'bold 24px "Bricolage Grotesque", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Foto Kosong', x + w / 2, y + h / 2 + 8);
  }
  ctx.restore();
}

const text = (ctx, str, x, y, font, align = 'left') => {
  ctx.font = font;
  ctx.textAlign = align;
  ctx.fillText(str, x, y);
};

export default function App() {
  const [view, setView] = useState('editor');
  const [photos, setPhotos] = useState([]);
  const [takesHistory, setTakesHistory] = useState([]);
  const [selectedSlot, setSelectedSlot] = useState(0);
  const [captureMode, setCaptureMode] = useState('manual');
  const [layout, setLayout] = useState('4cut');
  const [themeId, setThemeId] = useState('film35');
  const [mirrored, setMirrored] = useState(true);
  const [facingMode, setFacingMode] = useState('user');
  const [coupleName, setCoupleName] = useState('Raka & Nadia');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('Edisi spesial kita');
  const [timestamp, setTimestamp] = useState(getNowStamp());
  const [fontStyle, setFontStyle] = useState('mono');
  const [sticker, setSticker] = useState('♡');
  const [previewMode, setPreviewMode] = useState('1strip');
  const [countdown, setCountdown] = useState(null);
  const [flash, setFlash] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [dpiText, setDpiText] = useState('');
  const [geser, setGeser] = useState(0); // geser teks di frame PNG (% tinggi)
  const [missing, setMissing] = useState([]); // frame yang file-nya belum ada

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const previewCanvasRef = useRef(null);
  const timer = 3;

  const currentTheme = TEMPLATES.find((t) => t.id === themeId) || TEMPLATES[0];
  const frame = getFrame(themeId) || PNG_FRAMES.find((f) => f.id === themeId);
  const neededCount = frame ? frame.count : layout === '3cut' || layout === 'reel' ? 3 : layout === 'polaroid' ? 2 : 4;
  const filledCount = photos.slice(0, neededCount).filter(Boolean).length;

  const playShutterSound = () => {
    try {
      const a = new (window.AudioContext || window.webkitAudioContext)();
      const osc = a.createOscillator();
      const gain = a.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(900, a.currentTime);
      osc.frequency.exponentialRampToValueAtTime(120, a.currentTime + 0.08);
      gain.gain.setValueAtTime(0.25, a.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, a.currentTime + 0.09);
      osc.connect(gain);
      gain.connect(a.destination);
      osc.start();
      osc.stop(a.currentTime + 0.1);
    } catch {}
  };

  const stopCamera = () => streamRef.current?.getTracks().forEach((t) => t.stop());

  const startCamera = useCallback(async () => {
    stopCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode, width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
    } catch {
      alert('Kamera tidak bisa dibuka. Cek izin kamera di browser.');
    }
  }, [facingMode]);

  useEffect(() => {
    if (view === 'camera') startCamera();
    return stopCamera;
  }, [view, startCamera]);

  const snap = () => {
    setFlash(true);
    setTimeout(() => setFlash(false), 130);
    playShutterSound();
    const video = videoRef.current;
    const c = document.createElement('canvas');
    c.width = video?.videoWidth || 800;
    c.height = video?.videoHeight || 1000;
    const ctx = c.getContext('2d');
    if (mirrored) {
      ctx.translate(c.width, 0);
      ctx.scale(-1, 1);
    }
    if (video) ctx.drawImage(video, 0, 0, c.width, c.height);
    const img = c.toDataURL('image/jpeg', 0.95);
    setTakesHistory((prev) => [img, ...prev]);
    setTimestamp(getNowStamp());
    return img;
  };

  const runCountdown = async () => {
    for (let t = timer; t >= 1; t--) {
      setCountdown(t);
      await sleep(1000);
    }
    setCountdown(null);
  };

  const putPhoto = (idx, img) =>
    setPhotos((prev) => {
      const next = [...prev];
      next[idx] = img;
      return next;
    });

  const handleManualSnap = async () => {
    if (isCapturing) return;
    setIsCapturing(true);
    await runCountdown();
    putPhoto(selectedSlot, snap());
    if (selectedSlot < neededCount - 1) setSelectedSlot(selectedSlot + 1);
    setIsCapturing(false);
  };

  const handleAutoBurst = async () => {
    if (isCapturing) return;
    setIsCapturing(true);
    for (let i = 0; i < neededCount; i++) {
      setSelectedSlot(i);
      await runCountdown();
      putPhoto(i, snap());
      if (i < neededCount - 1) await sleep(1200);
    }
    setIsCapturing(false);
    setView('editor');
  };

  const handleFileUpload = (e) => {
    Array.from(e.target.files).slice(0, neededCount).forEach((file, idx) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = ev.target.result;
        setTakesHistory((prev) => [img, ...prev]);
        putPhoto(selectedSlot + idx < neededCount ? selectedSlot + idx : idx, img);
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const buildStripCanvas = useCallback(async () => {
    const isNewspaper = themeId === 'zine';
    const isReel = layout === 'reel';
    const isGrid = layout === 'grid2x2';
    const isPolaroid = layout === 'polaroid';
    const frame = getFrame(themeId) || PNG_FRAMES.find((f) => f.id === themeId);
    const W = frame ? 600 : isNewspaper ? 1000 : isReel ? 1500 : isGrid || isPolaroid ? 1200 : 600;
    const H = frame ? 1800 : isNewspaper ? 1300 : isReel ? 900 : isGrid ? 1500 : isPolaroid ? 950 : 1800;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');
    const loaded = await Promise.all(Array.from({ length: 4 }, (_, i) => loadImage(photos[i])));
    await document.fonts.ready;

    if (frame?.src) {
      await drawPng(c, frame, loaded, drawCover, { names: coupleName, date: timestamp, geser });
      return c;
    }

    if (frame) {
      drawFrame(ctx, frame, loaded, { title, subtitle, names: coupleName, date: timestamp, sticker });
      return c;
    }

    const serif = '"Playfair Display", Georgia, serif';
    const mono = '"Sometype Mono", monospace';

    if (isNewspaper) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = '#26181A';
      ctx.lineWidth = 6;
      ctx.strokeRect(20, 20, W - 40, H - 40);
      ctx.fillStyle = '#26181A';
      text(ctx, 'EDISI NO. 01', 50, 72, `600 22px ${mono}`);
      text(ctx, timestamp, W / 2, 72, `600 22px ${mono}`, 'center');
      text(ctx, 'GRATIS', W - 50, 72, `600 22px ${mono}`, 'right');
      ctx.fillRect(50, 90, W - 100, 3);
      text(ctx, 'THE DAILY LOVE', W / 2, 180, `900 84px ${serif}`, 'center');
      ctx.fillRect(50, 205, W - 100, 4);
      text(ctx, `BREAKING: ${coupleName.toUpperCase()} TERTANGKAP SERASI`, W / 2, 250, `700 30px ${serif}`, 'center');
      ctx.fillRect(50, 270, W - 100, 4);
      ctx.lineWidth = 3;
      [[50, 300, 520, 440], [620, 300, 330, 280], [620, 610, 330, 280]].forEach((s, i) => {
        drawCover(ctx, loaded[i], ...s, 0, true);
        ctx.strokeRect(...s);
      });
      text(ctx, 'Fig 1. Momen manis hari ini.', 50, 780, `italic 24px ${serif}`);
      ['DuaFrame News — Pasangan ini', 'terlihat kompak mengabadikan pose', 'terbaik mereka di edisi spesial', 'malam ini.']
        .forEach((line, i) => text(ctx, line, 50, 840 + i * 38, '400 26px "Bricolage Grotesque", sans-serif'));
      ctx.fillRect(595, 300, 2, 820);
      ctx.strokeRect(620, 920, 330, 90);
      text(ctx, '100% CINTA', 785, 975, `600 28px ${mono}`, 'center');
      ctx.fillRect(50, 1150, W - 100, 4);
      text(ctx, coupleName, 50, 1215, `700 42px ${serif}`);
      text(ctx, `${timestamp}  ${sticker}`, W - 50, 1212, `600 26px ${mono}`, 'right');
      return c;
    }

    ctx.fillStyle = currentTheme.bg;
    ctx.beginPath();
    ctx.roundRect(0, 0, W, H, 28);
    ctx.fill();

    if (themeId === 'receipt') {
      ctx.strokeStyle = '#8C7075';
      ctx.lineWidth = 4;
      ctx.setLineDash([12, 10]);
      ctx.strokeRect(12, 12, W - 24, H - 24);
      ctx.setLineDash([]);
    } else if (themeId === 'y2k') {
      ctx.strokeStyle = '#9F0045';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.roundRect(8, 8, W - 16, H - 16, 22);
      ctx.stroke();
    }

    const film = currentTheme.hasSprockets;
    if (film) {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      const holes = isReel ? 12 : isGrid ? 10 : 7;
      const spacing = (W - 64) / holes;
      for (let i = 0; i < holes; i++) {
        const hx = 32 + i * spacing + (spacing - 28) / 2;
        [22, H - 38].forEach((hy) => {
          ctx.beginPath();
          ctx.roundRect(hx, hy, 28, 16, 6);
          ctx.fill();
        });
      }
    }

    ctx.fillStyle = currentTheme.text;
    text(ctx, currentTheme.topTag, 42, film ? 82 : 68, `600 26px ${mono}`);
    text(ctx, sticker, W - 42, film ? 82 : 68, `600 26px ${mono}`, 'right');

    const top = film ? 112 : 102;
    const bottom = film ? 195 : 170;

    if (isReel || isPolaroid) {
      const n = isReel ? 3 : 2, pad = isReel ? 42 : 48, gap = isReel ? 24 : 32;
      const bw = (W - pad * 2 - gap * (n - 1)) / n;
      for (let i = 0; i < n; i++) drawCover(ctx, loaded[i], pad + i * (bw + gap), top, bw, H - top - bottom, 14);
    } else if (isGrid) {
      const bw = (W - 108) / 2;
      for (let i = 0; i < 4; i++) drawCover(ctx, loaded[i], 42 + (i % 2) * (bw + 24), top + Math.floor(i / 2) * 584, bw, 560, 16);
    } else {
      const n = layout === '3cut' ? 3 : 4;
      const bh = (H - top - bottom - 22 * (n - 1)) / n;
      for (let i = 0; i < n; i++) drawCover(ctx, loaded[i], 40, top + i * (bh + 22), W - 80, bh, 12);
    }

    const nameFont = fontStyle === 'hand' ? '700 44px "Caveat", cursive'
      : fontStyle === 'serif' ? `italic 700 32px ${serif}` : `600 28px ${mono}`;
    const nameY = H - (film ? 108 : 96);
    ctx.fillStyle = currentTheme.text;
    text(ctx, coupleName || 'Raka & Nadia', 42, nameY, nameFont);
    text(ctx, timestamp, 42, nameY + 40, `500 22px ${mono}`);
    text(ctx, sticker, W - 42, nameY + 12, 'bold 38px sans-serif', 'right');
    return c;
  }, [layout, themeId, currentTheme, photos, fontStyle, coupleName, timestamp, sticker, title, subtitle, geser]);

  const build4RCanvas = useCallback(async () => {
    const strip = await buildStripCanvas();
    const c = document.createElement('canvas');
    c.width = 1200;
    c.height = 1800;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, 1200, 1800);
    ctx.drawImage(strip, 0, 0, 600, 1800);
    ctx.drawImage(strip, 600, 0, 600, 1800);
    ctx.strokeStyle = '#E0BEC3';
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 12]);
    ctx.beginPath();
    ctx.moveTo(600, 0);
    ctx.lineTo(600, 1800);
    ctx.stroke();
    return c;
  }, [buildStripCanvas]);

  const canUse4R = themeId !== 'zine' && !frame?.src && (!!frame || layout === '4cut' || layout === '3cut');

  useEffect(() => {
    if (view !== 'editor') return;
    let cancelled = false;
    (async () => {
      const is4R = previewMode === 'grid4r' && canUse4R;
      const out = is4R ? await build4RCanvas() : await buildStripCanvas();
      const pv = previewCanvasRef.current;
      if (cancelled || !pv) return;
      setDpiText(`300 DPI • ${out.width}×${out.height} px${is4R ? ' (4R)' : ''}`);
      pv.width = out.width;
      pv.height = out.height;
      pv.getContext('2d').drawImage(out, 0, 0);
    })();
    return () => { cancelled = true; };
  }, [view, previewMode, canUse4R, buildStripCanvas, build4RCanvas]);

  const download = async (build, name) => {
    const link = document.createElement('a');
    link.download = `${name}-${Date.now()}.png`;
    link.href = (await build()).toDataURL('image/png');
    link.click();
  };

  return (
    <div className="min-h-screen flex justify-center bg-[#FFF8F7] text-[#26181A]" style={{ fontFamily: '"Bricolage Grotesque", sans-serif' }}>
      <style>{`
        #root { width: 100%; max-width: none; margin: 0; padding: 0; border: 0; text-align: left; }
        body { margin: 0; background: #FFF8F7; }
        .booth h1, .booth h2 { color: #26181A; margin: 0; line-height: 1.3; letter-spacing: 0; }
        .booth h2 { margin-bottom: 8px; }
        .booth button { cursor: pointer; }
        .booth button:disabled { cursor: not-allowed; }
      `}</style>
      {flash && <div className="fixed inset-0 bg-white z-50 pointer-events-none" />}
      <div className="booth w-full max-w-[440px] min-h-screen flex flex-col">
        <header className="sticky top-0 z-30 bg-[#FFF8F7] px-4 py-3 flex items-center justify-between border-b border-[#FCE2E5]">
          <div className="flex items-center gap-3">
            <button onClick={() => setView(view === 'editor' ? 'camera' : 'editor')} className="w-9 h-9 rounded-full border border-[#E0BEC3] bg-white">←</button>
            <h1 className="text-[24px]" style={{ fontFamily: '"Boogaloo", sans-serif' }}>
              {view === 'camera' ? 'Kamera Booth' : 'Editor Strip'}
            </h1>
          </div>
          {view === 'editor' ? (
            <div className="flex gap-1">
              <button onClick={() => setPreviewMode('1strip')} className={pill(previewMode === '1strip')}>1 Strip</button>
              <button onClick={() => setPreviewMode('grid4r')} className={pill(previewMode === 'grid4r')}>Grid 4R</button>
            </div>
          ) : (
            <span className="px-3 py-1 rounded-full bg-[#9AF2EF] text-[#00504E] text-[11px] font-bold">{filledCount} / {neededCount} Foto</span>
          )}
        </header>

        {view === 'camera' && (
          <main className="flex-1 flex flex-col p-4 gap-3.5">
            <div className="grid grid-cols-2 gap-1">
              <button onClick={() => setCaptureMode('manual')} className={pill(captureMode === 'manual')}>Manual (per Slot)</button>
              <button onClick={() => setCaptureMode('auto')} className={pill(captureMode === 'auto')}>Otomatis (Burst)</button>
            </div>
            <div className="relative w-full aspect-[3/4] max-h-[52vh] rounded-[18px] overflow-hidden bg-[#26181A]">
              <video ref={videoRef} autoPlay playsInline muted className={`w-full h-full object-cover ${mirrored ? '-scale-x-100' : ''}`} />
              <div className="absolute top-3 left-1/2 -translate-x-1/2 bg-white/90 px-3.5 py-1.5 rounded-full text-[11px] font-semibold text-[#9F0045] whitespace-nowrap">
                Slot #{selectedSlot + 1} • {POSE_PROMPTS[selectedSlot % POSE_PROMPTS.length]}
              </div>
              {countdown !== null && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/25">
                  <span className="text-white font-bold text-7xl">{countdown}</span>
                </div>
              )}
              <div className="absolute bottom-3 right-3 flex gap-2">
                <button onClick={() => setMirrored((m) => !m)} className={pill(false)}>Mirror</button>
                <button onClick={() => setFacingMode((f) => (f === 'user' ? 'environment' : 'user'))} className={pill(false)}>Putar</button>
              </div>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {Array.from({ length: neededCount }).map((_, i) => (
                <button key={i} onClick={() => setSelectedSlot(i)} className={`aspect-square rounded-[12px] overflow-hidden bg-white border-2 ${selectedSlot === i ? 'border-[#9F0045]' : 'border-[#E0BEC3]'}`}>
                  {photos[i] ? <img src={photos[i]} alt="" className="w-full h-full object-cover" /> : <span className="text-xs font-bold">#{i + 1}</span>}
                </button>
              ))}
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {takesHistory.map((img, idx) => (
                <button key={idx} onClick={() => putPhoto(selectedSlot, img)} className="shrink-0 w-12 h-12 rounded-[10px] overflow-hidden border border-[#E0BEC3]">
                  <img src={img} alt="" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
            <div className="mt-auto sticky bottom-0 bg-[#FFF8F7] py-2 flex flex-col gap-2">
              {captureMode === 'manual' ? (
                <button onClick={handleManualSnap} disabled={isCapturing} className={MAIN_BTN}>
                  📸 {photos[selectedSlot] ? 'Retake' : 'Jepret'} Foto Slot #{selectedSlot + 1}
                </button>
              ) : (
                <button onClick={handleAutoBurst} disabled={isCapturing} className={MAIN_BTN}>⚡ Mulai Foto Otomatis ({neededCount} Foto)</button>
              )}
              <div className="grid grid-cols-2 gap-2.5">
                <label className={`${pill(false)} text-center cursor-pointer`}>
                  Upload Galeri
                  <input type="file" accept="image/*" multiple onChange={handleFileUpload} className="hidden" />
                </label>
                <button onClick={() => setView('editor')} className={pill(false)}>Lanjut ke Editor →</button>
              </div>
            </div>
          </main>
        )}

        {view === 'editor' && (
          <main className="flex-1 flex flex-col p-4 gap-4 pb-8">
            <div className="rounded-[24px] bg-[#FFF0F1] border border-[#E0BEC3] p-4 flex flex-col items-center gap-3">
              <div className="w-full flex justify-between text-[11px] font-semibold">
                <span>{dpiText}</span>
                <span>{currentTheme.label}</span>
              </div>
              <canvas ref={previewCanvasRef} className="max-h-[420px] max-w-full w-auto rounded-[14px] shadow-md" />
              <button onClick={() => setView('camera')} className={MAIN_BTN}>📷 Ambil atau upload foto ({filledCount}/{neededCount})</button>
            </div>

              <div>
                <h2 className="text-[14px] font-bold mb-2">1. Pilih susunan</h2>
                <div className="grid grid-cols-3 gap-2">
                  {LAYOUTS.map(([id, name]) => (
                    <button key={id} onClick={() => { setLayout(id); setSelectedSlot(0); if (!fits(currentTheme, id)) setThemeId(TEMPLATES.find((t) => fits(t, id) && !missing.includes(t.id)).id); }} className={`${pill(layout === id)} py-2.5`}>{name}</button>
                  ))}
                </div>
              </div>

            <div>
              <div className="flex justify-between mb-2">
                <h2 className="text-[14px] font-bold">2. Pilih template</h2>
                <span className="text-[11px] text-[#594045]">{TEMPLATES.filter((t) => fits(t, layout) && !missing.includes(t.id)).length} tema siap pakai</span>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                {TEMPLATES.filter((t) => fits(t, layout) && !missing.includes(t.id)).map((tpl) => (
                  <button key={tpl.id} onClick={() => { setThemeId(tpl.id); setSelectedSlot(0); setGeser(0); }} className={`p-1.5 rounded-[14px] bg-white border-2 flex flex-col items-center gap-1.5 ${themeId === tpl.id ? 'border-[#9F0045]' : 'border-[#E0BEC3]'}`}>
                    <div className="w-full h-[96px] rounded-[8px] flex items-center justify-center text-[11px] font-bold overflow-hidden" style={{ backgroundColor: tpl.bg, color: tpl.text }}>
                      {tpl.src ? <img src={tpl.src} alt="" onError={() => setMissing((m) => [...m, tpl.id])} className="w-full h-full object-contain" /> : tpl.topTag}
                    </div>
                    <span className="text-[11px] font-semibold">{tpl.name}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-[20px] border border-[#E0BEC3] bg-white p-3.5 space-y-3">
              {[
                ['Nama Pasangan', coupleName, setCoupleName],
                ...(frame && !frame.src ? [['Judul strip', title, setTitle], ['Subjudul', subtitle, setSubtitle]] : []),
                ['Tanggal', timestamp, setTimestamp],
              ].map(([label, value, set]) => (
                <label key={label} className="block text-[13px] font-bold">
                  {label}
                  <input value={value} placeholder={label === 'Judul strip' ? frame?.title : ''} onChange={(e) => set(e.target.value)} className={INPUT} />
                </label>
              ))}
              {frame?.src && (
                <label className="block text-[13px] font-bold">
                  Posisi nama & tanggal (geser ke kiri untuk naik)
                  <input type="range" min="-92" max="3" step="0.5" value={geser} onChange={(e) => setGeser(Number(e.target.value))} className="mt-2 w-full accent-[#9F0045]" />
                </label>
              )}
              <div className="flex flex-wrap justify-between gap-2">
                {!frame && (
                  <div className="flex gap-1.5">
                    {[['mono', 'Mono'], ['hand', 'Handwriting'], ['serif', 'Klasik']].map(([id, name]) => (
                      <button key={id} onClick={() => setFontStyle(id)} className={pill(fontStyle === id)}>{name}</button>
                    ))}
                  </div>
                )}
                <div className="flex gap-1.5">
                  {['♡', '☆', '✿'].map((s) => (
                    <button key={s} onClick={() => setSticker(s)} className={pill(sticker === s)}>{s}</button>
                  ))}
                </div>
              </div>
            </div>

            <div className="sticky bottom-0 -mx-4 px-4 py-3 bg-[#FFF8F7] border-t border-[#FCE2E5] grid grid-cols-2 gap-2.5">
              <button onClick={() => download(buildStripCanvas, 'duaframe-strip')} className="py-3 rounded-full border border-[#E0BEC3] bg-white text-xs font-bold">↓ Download strip</button>
              <button onClick={() => download(build4RCanvas, 'duaframe-4R-double')} disabled={!canUse4R} className="py-3 rounded-full bg-[#9F0045] text-white text-xs font-bold disabled:opacity-40">↓ Cetak 4R (2 strip)</button>
            </div>
          </main>
        )}
      </div>
    </div>
  );
}