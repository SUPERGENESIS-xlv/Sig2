'use client';
/**
 * Glass-tube studio (English UI), two ways to present the same scene:
 *  - Golden relay: a phone-shaped (1 : 1.618) frame with golden guide lines, and a LOCAL preview of the canvas stream. No phone transport is built:
 *    nothing here sends video anywhere.
 *  - Yamato flip-book: records 12 frames into a contact sheet on a 1 : 1.414 page and lets you download it as a PNG (your click, your file).
 * Scene data is toy data unless you pass your own. No camera, no network, no storage.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import GlassTubeKnot, { type GlassTubeScene } from './GlassTubeKnot';
import { GOLDEN_LINES, PHI, YAMATO, coverCrop, sheetSize, tiles } from './flipbookLayout';

const FRAMES = 12;

export default function GlassTubeStudio({ scene }: { scene: GlassTubeScene }) {
  const [tab, setTab] = useState<'relay' | 'flipbook'>('relay');
  const [guides, setGuides] = useState(true);
  const [previewing, setPreviewing] = useState(false);
  const [recording, setRecording] = useState<number | null>(null);
  const [interval, setIntervalMs] = useState(500);
  const [ready, setReady] = useState(false);
  const cvRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sheetRef = useRef<HTMLCanvasElement>(null);
  const alive = useRef(true);

  const stopPreview = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setPreviewing(false);
  }, []);
  useEffect(() => { alive.current = true; return () => { alive.current = false; stopPreview(); }; }, [stopPreview]);
  useEffect(() => { if (tab !== 'relay') stopPreview(); }, [tab, stopPreview]);

  const startPreview = () => {
    const c = cvRef.current;
    if (!c || typeof c.captureStream !== 'function') return;
    streamRef.current = c.captureStream(30);
    if (videoRef.current) { videoRef.current.srcObject = streamRef.current; void videoRef.current.play().catch(() => {}); }
    setPreviewing(true);
  };

  const record = () => {
    const c = cvRef.current, sheet = sheetRef.current;
    if (!c || !sheet || recording !== null) return;
    const { w, h } = sheetSize();
    sheet.width = w; sheet.height = h;
    const g = sheet.getContext('2d'); if (!g) return;
    g.fillStyle = '#f4efe3'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1b2233'; g.font = '600 44px system-ui, sans-serif'; g.fillText('ChartUI glass-tube flip-book', 60, 100);
    g.font = '24px system-ui, sans-serif'; g.fillStyle = '#4a5368';
    g.fillText(`${FRAMES} frames, one every ${interval} ms. Page ratio 1 : ${YAMATO.toFixed(3)}.`, 60, 140);
    g.fillText('Toy data unless you supplied your own. Not market data, not a signal, not advice.', 60, h - 70);
    const cells = tiles(w, h, 3, 4);
    let k = 0;
    const step = () => {
      if (!alive.current) return;
      const cell = cells[k], src = coverCrop(c.width, c.height, cell);
      g.drawImage(c, src.x, src.y, src.w, src.h, cell.x, cell.y, cell.w, cell.h);
      g.fillStyle = '#1b2233'; g.font = '20px ui-monospace, monospace'; g.fillText(String(k + 1).padStart(2, '0'), cell.x + 8, cell.y + cell.h - 8);
      k++; setRecording(k);
      if (k < FRAMES) {
        window.setTimeout(step, interval);
      } else {
        setRecording(null);
        setReady(true);
      }
    };
    setReady(false); setRecording(0);
    window.setTimeout(step, interval);
  };

  const download = () => {
    sheetRef.current?.toBlob((b) => {
      if (!b) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(b); a.download = `chartui-flipbook-${new Date().toISOString().slice(0, 10)}.png`; a.click();
      window.setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, 'image/png');
  };

  const btn = 'rounded-lg border px-2.5 py-1.5 text-xs uppercase transition';
  const on = 'border-cyan-400/60 bg-cyan-500/10 text-cyan-200', off = 'border-white/10 bg-black/50 text-stone-400';
  return (
    <div className="space-y-2 text-stone-200">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={`${btn} ${tab === 'relay' ? on : off}`} onClick={() => setTab('relay')}>Golden relay (1 : {PHI.toFixed(3)})</button>
        <button type="button" className={`${btn} ${tab === 'flipbook' ? on : off}`} onClick={() => setTab('flipbook')}>Yamato flip-book (1 : {YAMATO.toFixed(3)})</button>
      </div>

      <div className="mx-auto" style={{ width: tab === 'relay' ? 'min(100%, 320px)' : '100%' }}>
        <div className="relative">
          <GlassTubeKnot scene={scene} aspect={tab === 'relay' ? 1 / PHI : YAMATO / 2} onCanvas={(el) => { cvRef.current = el; }} />
          {tab === 'relay' && guides && (
            <div className="pointer-events-none absolute inset-0" aria-hidden>
              {GOLDEN_LINES.map((f) => (
                <div key={`v${f}`}><div className="absolute top-0 h-full w-px bg-amber-300/40" style={{ left: `${f * 100}%` }} /><div className="absolute left-0 h-px w-full bg-amber-300/40" style={{ top: `${f * 100}%` }} /></div>
              ))}
            </div>
          )}
        </div>
      </div>

      {tab === 'relay' ? (
        <div className="space-y-2 text-xs">
          <div className="flex flex-wrap gap-2">
            <button type="button" className={`${btn} ${guides ? on : off}`} onClick={() => setGuides((v) => !v)}>Golden guides {guides ? 'ON' : 'OFF'}</button>
            <button type="button" className={`${btn} ${previewing ? on : off}`} onClick={previewing ? stopPreview : startPreview}>{previewing ? 'Stop local preview' : 'Start local preview'}</button>
          </div>
          <video ref={videoRef} muted playsInline className={previewing ? 'mx-auto w-40 rounded-md border border-white/10' : 'hidden'} />
          <p className="text-stone-400">Phone link: not connected. This build only shows the stream in this page; it sends nothing to a phone or a server.</p>
        </div>
      ) : (
        <div className="space-y-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1 text-stone-400">Frame every
              <select className="rounded border border-white/10 bg-black/60 px-1 py-0.5" value={interval} onChange={(e) => setIntervalMs(+e.target.value)}>
                {[300, 500, 800].map((v) => <option key={v} value={v}>{v} ms</option>)}
              </select>
            </label>
            <button type="button" className={`${btn} ${recording !== null ? on : off}`} disabled={recording !== null} onClick={record}>
              {recording === null ? `Record ${FRAMES} frames` : `Recording ${recording} / ${FRAMES}`}
            </button>
            <button type="button" className={`${btn} ${ready ? on : off}`} disabled={!ready} onClick={download}>Download PNG</button>
          </div>
          <canvas ref={sheetRef} className={ready || recording !== null ? 'mx-auto w-48 rounded-md border border-white/10' : 'hidden'} style={{ aspectRatio: `1 / ${YAMATO}` }} />
          <p className="text-stone-400">The sheet is made in this page and saved only when you press Download. Toy data unless you supplied your own.</p>
        </div>
      )}
    </div>
  );
}
