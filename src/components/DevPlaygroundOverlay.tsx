import React, { useEffect, useRef, useState } from 'react';
import { Activity, EyeOff, RotateCcw, Wifi, WifiOff, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage, pickLang } from '../context/LanguageContext';
import { isDevUser } from '../utils/devModeration';
import { getRuntimeApiOrigin } from '../utils/apiOrigin';
import {
  hasActiveVisualChaos,
  useLocalDevMode,
} from '../utils/localDevMode';
import { showGlobalToast } from '../utils/toast';

export const BOSS_KEY_TOGGLE_EVENT = 'clsend-dev-toggle-boss-key';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  hue: number;
}

export const DevPlaygroundOverlay: React.FC = () => {
  const { currentUser } = useAuth();
  const { currentLang } = useLanguage();
  const pick = (vi: string, en: string, zh?: string) => pickLang(currentLang, vi, en, zh);
  const isDev = isDevUser(currentUser?.email);
  const { canAccessDevTab, settings, resetAll, updateSettings } = useLocalDevMode(isDev);

  const atmoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cursorCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Boss Key Privacy Cover state
  const [bossKeyActive, setBossKeyActive] = useState(false);

  // Draggable Performance HUD state
  const [hudPos, setHudPos] = useState<{ x: number; y: number }>({ x: 16, y: 74 });
  const dragRef = useRef<{ dragging: boolean; offsetX: number; offsetY: number }>({
    dragging: false,
    offsetX: 0,
    offsetY: 0,
  });
  const [hudStats, setHudStats] = useState<{
    fps: number;
    ramMb: string;
    pingMs: string;
    online: boolean;
  }>({
    fps: 60,
    ramMb: 'N/A',
    pingMs: '—',
    online: typeof navigator !== 'undefined' ? navigator.onLine : true,
  });

  // Shift + Esc Boss Key listener
  useEffect(() => {
    if (!canAccessDevTab || !settings.bossKeyEnabled) {
      setBossKeyActive(false);
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.shiftKey && e.key === 'Escape') {
        e.preventDefault();
        setBossKeyActive((prev) => !prev);
      }
    };
    const onCustomToggle = () => {
      setBossKeyActive((prev) => !prev);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener(BOSS_KEY_TOGGLE_EVENT, onCustomToggle);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener(BOSS_KEY_TOGGLE_EVENT, onCustomToggle);
    };
  }, [canAccessDevTab, settings.bossKeyEnabled]);

  // Draggable HUD metrics (real FPS, JS Heap, real /api/health ping)
  useEffect(() => {
    if (!canAccessDevTab || !settings.floatingHud) return;

    let rafId = 0;
    let frames = 0;
    let lastSample = performance.now();

    const loop = (now: number) => {
      frames += 1;
      const elapsed = now - lastSample;
      if (elapsed >= 600) {
        const fps = Math.round((frames * 1000) / elapsed);
        frames = 0;
        lastSample = now;
        const mem = (performance as any).memory;
        const ramMb =
          mem && typeof mem.usedJSHeapSize === 'number'
            ? `${(mem.usedJSHeapSize / (1024 * 1024)).toFixed(0)} MB`
            : 'N/A';

        setHudStats((prev) => ({
          ...prev,
          fps,
          ramMb,
          online: navigator.onLine,
        }));
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);

    const measurePing = async () => {
      const origin = getRuntimeApiOrigin();
      const t0 = performance.now();
      try {
        const res = await fetch(`${origin}/api/health`, { cache: 'no-store' });
        const dt = Math.round(performance.now() - t0);
        setHudStats((prev) => ({
          ...prev,
          pingMs: res.ok ? `${dt}ms` : `${res.status}`,
        }));
      } catch {
        setHudStats((prev) => ({ ...prev, pingMs: 'ERR' }));
      }
    };

    void measurePing();
    const pingTimer = window.setInterval(() => void measurePing(), 5000);

    return () => {
      cancelAnimationFrame(rafId);
      window.clearInterval(pingTimer);
    };
  }, [canAccessDevTab, settings.floatingHud]);

  // HUD drag handlers
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      if (!dragRef.current.dragging) return;
      const maxX = Math.max(8, window.innerWidth - 230);
      const maxY = Math.max(8, window.innerHeight - 100);
      setHudPos({
        x: Math.max(8, Math.min(maxX, e.clientX - dragRef.current.offsetX)),
        y: Math.max(8, Math.min(maxY, e.clientY - dragRef.current.offsetY)),
      });
    };
    const onPointerUp = () => {
      dragRef.current.dragging = false;
    };
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, []);

  // Atmospheric Canvas Overlay (Matrix / Snow / Stars)
  useEffect(() => {
    if (!canAccessDevTab || settings.atmosphereEffect === 'none') return;
    const canvas = atmoCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const effect = settings.atmosphereEffect;
    const chars = '01CLSEND⚡アイウエオカキクケコABCDEF';
    const fontSize = 14;
    let columns = Math.ceil(canvas.width / fontSize);
    let drops = Array.from({ length: columns }, () => Math.random() * -40);

    const flakes = Array.from({ length: 75 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: 1.2 + Math.random() * 2.6,
      vx: -0.4 + Math.random() * 0.8,
      vy: 0.7 + Math.random() * 1.6,
      alpha: 0.25 + Math.random() * 0.55,
    }));

    const stars = Array.from({ length: 90 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height,
      r: 0.7 + Math.random() * 1.6,
      phase: Math.random() * Math.PI * 2,
      speed: 0.02 + Math.random() * 0.04,
    }));

    let frameTick = 0;
    const draw = () => {
      frameTick += 1;
      if (effect === 'matrix') {
        if (frameTick % 2 === 0) {
          if (Math.ceil(canvas.width / fontSize) !== columns) {
            columns = Math.ceil(canvas.width / fontSize);
            drops = Array.from({ length: columns }, () => Math.random() * -20);
          }
          ctx.fillStyle = 'rgba(2, 6, 23, 0.14)';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.fillStyle = 'rgba(16, 185, 129, 0.55)';
          ctx.font = `${fontSize}px monospace`;
          for (let i = 0; i < drops.length; i++) {
            const txt = chars[Math.floor(Math.random() * chars.length)];
            ctx.fillText(txt, i * fontSize, drops[i] * fontSize);
            if (drops[i] * fontSize > canvas.height && Math.random() > 0.975) {
              drops[i] = 0;
            }
            drops[i] += 0.9;
          }
        }
      } else if (effect === 'snow') {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        for (const f of flakes) {
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(226, 232, 240, ${f.alpha})`;
          ctx.fill();
          f.x += f.vx;
          f.y += f.vy;
          if (f.y > canvas.height + 6) {
            f.y = -6;
            f.x = Math.random() * canvas.width;
          }
          if (f.x < -6) f.x = canvas.width + 6;
          if (f.x > canvas.width + 6) f.x = -6;
        }
      } else if (effect === 'stars') {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        for (const s of stars) {
          s.phase += s.speed;
          const opacity = 0.18 + ((Math.sin(s.phase) + 1) / 2) * 0.65;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(167, 243, 208, ${opacity.toFixed(2)})`;
          ctx.fill();
        }
      }
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [canAccessDevTab, settings.atmosphereEffect]);

  // Cursor Trail & Click Fireworks Canvas
  useEffect(() => {
    if (!canAccessDevTab || settings.cursorTrailMode === 'off') return;
    const canvas = cursorCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const particles: Particle[] = [];
    let hueBase = 155;

    const spawnBurst = (x: number, y: number, count: number, speedMult = 1) => {
      hueBase = (hueBase + 18) % 360;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
        const speed = (0.8 + Math.random() * 2.8) * speedMult;
        particles.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 1,
          maxLife: 24 + Math.random() * 20,
          size: 1.8 + Math.random() * 2.4,
          hue: (hueBase + Math.random() * 40) % 360,
        });
      }
      if (particles.length > 260) {
        particles.splice(0, particles.length - 260);
      }
    };

    const onMove = (e: PointerEvent) => {
      spawnBurst(e.clientX, e.clientY, 2, 0.55);
    };

    const onDown = (e: PointerEvent) => {
      if (settings.cursorTrailMode === 'fireworks') {
        spawnBurst(e.clientX, e.clientY, 18, 1.45);
      } else {
        spawnBurst(e.clientX, e.clientY, 6, 0.9);
      }
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });

    let rafId = 0;
    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.05;
        p.life += 1;
        const alpha = Math.max(0, 1 - p.life / p.maxLife);
        if (alpha <= 0) {
          particles.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
        ctx.fillStyle = `hsla(${p.hue}, 90%, 65%, ${alpha.toFixed(2)})`;
        ctx.fill();
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [canAccessDevTab, settings.cursorTrailMode]);

  if (!canAccessDevTab) return null;

  const chaosActive = hasActiveVisualChaos(settings);

  return (
    <>
      {/* Atmospheric Effects Canvas */}
      {settings.atmosphereEffect !== 'none' && (
        <canvas
          ref={atmoCanvasRef}
          className="fixed inset-0 pointer-events-none z-[9988]"
          aria-hidden="true"
        />
      )}

      {/* Subtle CRT Scanlines Overlay */}
      {settings.screenFilter === 'crt' && (
        <div
          className="fixed inset-0 pointer-events-none z-[9989]"
          aria-hidden="true"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg, rgba(0, 0, 0, 0.22) 0px, rgba(0, 0, 0, 0.22) 1px, transparent 1px, transparent 3px)',
          }}
        />
      )}

      {/* Cursor Trail / Fireworks Canvas */}
      {settings.cursorTrailMode !== 'off' && (
        <canvas
          ref={cursorCanvasRef}
          className="fixed inset-0 pointer-events-none z-[9991]"
          aria-hidden="true"
        />
      )}

      {/* Draggable Floating Performance HUD */}
      {settings.floatingHud && !bossKeyActive && (
        <div
          style={{ left: `${hudPos.x}px`, top: `${hudPos.y}px` }}
          className="fixed z-[9995] select-none w-[224px] rounded-xl bg-slate-950/92 backdrop-blur-md border border-emerald-500/40 shadow-2xl text-[11px] font-mono text-slate-200 overflow-hidden"
        >
          <div
            onPointerDown={(e) => {
              dragRef.current = {
                dragging: true,
                offsetX: e.clientX - hudPos.x,
                offsetY: e.clientY - hudPos.y,
              };
            }}
            className="px-2.5 py-1.5 bg-slate-900/95 border-b border-slate-800 flex items-center justify-between cursor-grab active:cursor-grabbing"
          >
            <div className="flex items-center gap-1.5 text-emerald-400 font-bold">
              <Activity className="w-3.5 h-3.5" />
              <span>CLSEND HUD</span>
            </div>
            <button
              type="button"
              onClick={() => updateSettings({ floatingHud: false })}
              className="p-0.5 rounded hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
              title={pick('Ẩn HUD', 'Hide HUD', '隐藏 HUD')}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-2.5 grid grid-cols-2 gap-1.5">
            <div className="bg-slate-900/80 rounded-lg px-2 py-1 border border-slate-800/80">
              <div className="text-[9px] text-slate-400">FPS</div>
              <div className={`font-bold ${hudStats.fps >= 50 ? 'text-emerald-400' : hudStats.fps >= 30 ? 'text-amber-400' : 'text-rose-400'}`}>
                {hudStats.fps} fps
              </div>
            </div>
            <div className="bg-slate-900/80 rounded-lg px-2 py-1 border border-slate-800/80">
              <div className="text-[9px] text-slate-400">API PING</div>
              <div className="font-bold text-sky-400">{hudStats.pingMs}</div>
            </div>
            <div className="bg-slate-900/80 rounded-lg px-2 py-1 border border-slate-800/80">
              <div className="text-[9px] text-slate-400">JS HEAP</div>
              <div className="font-bold text-purple-300">{hudStats.ramMb}</div>
            </div>
            <div className="bg-slate-900/80 rounded-lg px-2 py-1 border border-slate-800/80">
              <div className="text-[9px] text-slate-400">NET</div>
              <div className={`font-bold flex items-center gap-1 ${hudStats.online && !settings.simulateOffline ? 'text-emerald-400' : 'text-rose-400'}`}>
                {hudStats.online && !settings.simulateOffline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                <span>{settings.simulateOffline ? 'SIM OFF' : hudStats.online ? 'OK' : 'OFF'}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Emergency Panic Reset Button (Always upright outside transformed stage when chaos is active) */}
      {chaosActive && !bossKeyActive && (
        <div className="fixed bottom-4 right-4 z-[9996]">
          <button
            type="button"
            onClick={() => {
              resetAll();
              showGlobalToast(
                pick(
                  'Đã khôi phục toàn bộ giao diện & mạng về mặc định!',
                  'All visual & network tweaks restored to default!',
                  '已将所有界面与网络调试恢复默认！'
                ),
                'success'
              );
            }}
            className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-xl border border-rose-400/50 flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{pick('Khôi phục mặc định', 'Panic Reset UI', '一键恢复默认')}</span>
          </button>
        </div>
      )}

      {/* Boss Key Privacy Cover Screen (Shift + Esc) */}
      {bossKeyActive && (
        <div className="fixed inset-0 z-[10050] bg-[#0b1120] text-slate-200 flex flex-col font-sans select-none">
          <div className="h-12 px-5 bg-slate-900 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <EyeOff className="w-4 h-4 text-slate-400" />
              <span>Q4 Operations Summary — Worksheet 02</span>
            </div>
            <button
              type="button"
              onClick={() => setBossKeyActive(false)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 cursor-pointer"
            >
              {pick('Quay lại (Shift + Esc)', 'Return (Shift + Esc)', '返回（Shift + Esc）')}
            </button>
          </div>
          <div className="flex-1 p-6 max-w-4xl w-full mx-auto space-y-4 overflow-auto">
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: 'Quarter Target', value: '98.4%' },
                { label: 'Open Tickets', value: '14' },
                { label: 'Sync Status', value: 'Nominal' },
              ].map((row) => (
                <div key={row.label} className="p-4 rounded-xl bg-slate-900/80 border border-slate-800">
                  <div className="text-xs text-slate-400">{row.label}</div>
                  <div className="text-lg font-bold text-white mt-1">{row.value}</div>
                </div>
              ))}
            </div>
            <div className="rounded-xl bg-slate-900/70 border border-slate-800 overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900 text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="p-3">Task ID</th>
                    <th className="p-3">Department</th>
                    <th className="p-3">Schedule</th>
                    <th className="p-3">Owner</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-slate-300">
                  <tr><td className="p-3 font-mono">OPS-204</td><td className="p-3">Logistics Review</td><td className="p-3">On Track</td><td className="p-3">Team A</td></tr>
                  <tr><td className="p-3 font-mono">OPS-209</td><td className="p-3">Quarterly Audit</td><td className="p-3">In Progress</td><td className="p-3">Team B</td></tr>
                  <tr><td className="p-3 font-mono">OPS-215</td><td className="p-3">Asset Inventory</td><td className="p-3">Completed</td><td className="p-3">Operations</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
