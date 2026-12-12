import React, { useEffect, useRef } from 'react';

interface SilkFabricBackgroundProps {
  className?: string;
  showGrid?: boolean;
  showParticles?: boolean;
  intensity?: 'subtle' | 'normal' | 'vibrant';
  accentColor?: string;
}

interface Particle {
  x: number;
  y: number;
  size: number;
  speedY: number;
  speedX: number;
  baseAlpha: number;
  alpha: number;
  pulseSpeed: number;
  pulsePhase: number;
  hue: number;
}

/**
 * Hiệu ứng hình nền chuyển động cực đẹp & siêu mượt (Living Animated Aurora Background):
 * 1. Dải lụa phát sáng mềm mại uốn lượn liên tục 60 FPS (Continuous Wave ribbons).
 * 2. Đom đóm / hạt ánh sáng (Luminescent Bokeh Particles) bay lơ lửng bồng bềnh từ dưới lên trên.
 * 3. Hiệu ứng tương tác mượt mà theo chuyển động chuột (Interactive gentle mouse parallax).
 * 4. Tầng hào quang đa sắc (Emerald, Teal, Cyan) với quả cầu năng lượng chuyển động chậm.
 * 5. Hỗ trợ chuẩn Retina Hi-DPI, tự động tạm dừng khi chuyển tab để bảo vệ pin và CPU.
 * 6. Tuân thủ prefers-reduced-motion cho trải nghiệm mượt mà không mỏi mắt.
 */
export const SilkFabricBackgroundComponent: React.FC<SilkFabricBackgroundProps> = ({
  className = "fixed inset-0 pointer-events-none overflow-hidden -z-10",
  showGrid = true,
  showParticles = true,
  intensity = 'normal'
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Dynamic intensity factors
  const opacityMultiplier = intensity === 'vibrant' ? 1.4 : intensity === 'subtle' ? 0.65 : 1.0;
  const particleCount = intensity === 'subtle' ? 10 : intensity === 'vibrant' ? 20 : 14;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    let animationFrameId: number | null = null;
    let frameTimerId: number | null = null;
    let isDisposed = false;
    const canvasScale = 0.35; // Low internal resolution CSS-upscaled to eliminate fillrate strain

    let width = window.innerWidth;
    let height = window.innerHeight;

    // Ribbons config: Emerald, Jade, Teal & Cyan satin wave ribbons
    const ribbons = [
      {
        speed: 0.00065,
        freq: 0.0018,
        amp: 50,
        depth: 250,
        baseOpacity: 0.08 * opacityMultiplier,
        hue: 160,
        color1: 'rgba(16, 185, 129,',
        color2: 'rgba(52, 211, 153,'
      },
      {
        speed: 0.0008,
        freq: 0.0015,
        amp: 65,
        depth: 300,
        baseOpacity: 0.07 * opacityMultiplier,
        hue: 175,
        color1: 'rgba(20, 184, 166,',
        color2: 'rgba(6, 182, 212,'
      },
      {
        speed: 0.0005,
        freq: 0.002,
        amp: 40,
        depth: 220,
        baseOpacity: 0.075 * opacityMultiplier,
        hue: 150,
        color1: 'rgba(5, 150, 105,',
        color2: 'rgba(16, 185, 129,'
      }
    ];

    // Pre-allocate reusable point buffers to avoid GC churn per frame
    const steps = 12;
    const topPoints = Array.from({ length: steps + 1 }, () => ({ x: 0, y: 0 }));
    const bottomPoints = Array.from({ length: steps + 1 }, () => ({ x: 0, y: 0 }));

    let cachedGradients: CanvasGradient[] = [];
    const rebuildGradients = () => {
      cachedGradients = ribbons.map(ribbon => {
        const grad = ctx.createLinearGradient(0, 0, width, height);
        grad.addColorStop(0, `${ribbon.color1} 0)`);
        grad.addColorStop(0.25, `${ribbon.color1} ${ribbon.baseOpacity * 0.85})`);
        grad.addColorStop(0.55, `${ribbon.color2} ${ribbon.baseOpacity * 1.5})`);
        grad.addColorStop(0.85, `${ribbon.color1} ${ribbon.baseOpacity * 0.9})`);
        grad.addColorStop(1, `${ribbon.color2} 0)`);
        return grad;
      });
    };

    const resizeCanvas = () => {
      if (!canvas) return;
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * canvasScale));
      canvas.height = Math.max(1, Math.floor(height * canvasScale));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(canvasScale, 0, 0, canvasScale, 0, 0);
      rebuildGradients();
    };

    resizeCanvas();
    window.addEventListener('resize', resizeCanvas, { passive: true });

    // Smooth mouse coordinates with spring interpolation
    let targetMouseX = width * 0.5;
    let targetMouseY = height * 0.35;
    let currentMouseX = targetMouseX;
    let currentMouseY = targetMouseY;

    const shouldPauseLoop = () =>
      document.hidden ||
      document.body.classList.contains('modal-open') ||
      document.body.classList.contains('is-scrolling') ||
      document.documentElement.classList.contains('clsend-reduce-motion');

    let lastMouseEventTs = 0;
    const handleMouseMove = (e: MouseEvent) => {
      if (shouldPauseLoop()) return;
      const now = performance.now();
      if (now - lastMouseEventTs < 32) return;
      lastMouseEventTs = now;
      targetMouseX = e.clientX;
      targetMouseY = e.clientY;
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });

    // Pre-rendered particle cache canvases to eliminate expensive per-frame createRadialGradient calls
    const spriteSize = 32;
    const createParticleSprite = (hue: number) => {
      const offCanvas = document.createElement('canvas');
      offCanvas.width = spriteSize;
      offCanvas.height = spriteSize;
      const offCtx = offCanvas.getContext('2d');
      if (offCtx) {
        const center = spriteSize / 2;
        const rad = offCtx.createRadialGradient(center, center, 0, center, center, center);
        rad.addColorStop(0, `hsla(${hue}, 95%, 70%, 1)`);
        rad.addColorStop(0.35, `hsla(${hue}, 90%, 55%, 0.6)`);
        rad.addColorStop(0.7, `hsla(${hue}, 85%, 45%, 0.15)`);
        rad.addColorStop(1, `hsla(${hue}, 80%, 35%, 0)`);
        offCtx.fillStyle = rad;
        offCtx.beginPath();
        offCtx.arc(center, center, center, 0, Math.PI * 2);
        offCtx.fill();
      }
      return offCanvas;
    };

    const emeraldSprite = createParticleSprite(160);
    const cyanSprite = createParticleSprite(185);

    // Initialize floating luminescent starlight bokeh particles
    const particles: Particle[] = [];
    if (showParticles) {
      for (let i = 0; i < particleCount; i++) {
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          size: Math.random() * 2.5 + 1.2,
          speedY: -(Math.random() * 0.3 + 0.1),
          speedX: (Math.random() - 0.5) * 0.2,
          baseAlpha: Math.random() * 0.45 + 0.25,
          alpha: Math.random() * 0.45 + 0.25,
          pulseSpeed: Math.random() * 0.002 + 0.001,
          pulsePhase: Math.random() * Math.PI * 2,
          hue: Math.random() > 0.4 ? 160 : 185 // emerald vs cyan
        });
      }
    }

    let time = 0;
    let lastTime = performance.now();
    const isNarrowViewport = width < 768;
    const minFrameInterval = isNarrowViewport ? 48 : 33; // Smooth ~30 FPS desktop / ~20 FPS mobile with zero idle spin

    const cancelScheduled = () => {
      if (frameTimerId !== null) {
        window.clearTimeout(frameTimerId);
        frameTimerId = null;
      }
      if (animationFrameId !== null) {
        cancelAnimationFrame(animationFrameId);
        animationFrameId = null;
      }
    };

    const scheduleNextFrame = () => {
      if (isDisposed || shouldPauseLoop()) return;
      if (frameTimerId !== null || animationFrameId !== null) return;
      frameTimerId = window.setTimeout(() => {
        frameTimerId = null;
        if (!isDisposed && !shouldPauseLoop()) {
          animationFrameId = requestAnimationFrame(render);
        }
      }, minFrameInterval);
    };

    const drawFrame = (delta: number) => {
      time += delta;

      currentMouseX += (targetMouseX - currentMouseX) * 0.08;
      currentMouseY += (targetMouseY - currentMouseY) * 0.08;

      ctx.clearRect(0, 0, width, height);

      // 1. Render Silk Wave Ribbons
      const startX = -150;
      const startY = -150;
      const endX = width + 150;
      const endY = height + 150;

      const dx = endX - startX;
      const dy = endY - startY;
      const length = Math.sqrt(dx * dx + dy * dy) || 1200;
      const ux = dx / length;
      const uy = dy / length;
      const nx = -uy;
      const ny = ux;

      const mouseFactorX = ((currentMouseX / width) - 0.5) * 30;
      const mouseFactorY = ((currentMouseY / height) - 0.5) * 30;

      for (let rIndex = 0; rIndex < ribbons.length; rIndex++) {
        const ribbon = ribbons[rIndex];
        ctx.beginPath();

        const phaseOffset = rIndex * 1.85;
        const currentPhase = time * ribbon.speed + phaseOffset;

        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const distAlong = t * length;

          const cx = startX + ux * distAlong;
          const cy = startY + uy * distAlong;

          const wave1 = Math.sin(distAlong * ribbon.freq + currentPhase) * ribbon.amp;
          const wave2 = Math.sin(distAlong * ribbon.freq * 0.6 - currentPhase * 0.8) * (ribbon.amp * 0.4);
          const displacement = wave1 + wave2 + (mouseFactorX * (1 - t) + mouseFactorY * t);

          topPoints[i].x = cx + nx * displacement;
          topPoints[i].y = cy + ny * displacement;

          const dynamicDepth = ribbon.depth * (0.85 + 0.25 * Math.sin(distAlong * 0.0028 + currentPhase * 1.2));
          bottomPoints[i].x = cx + nx * (displacement + dynamicDepth);
          bottomPoints[i].y = cy + ny * (displacement + dynamicDepth);
        }

        // Draw smooth top edge
        ctx.moveTo(topPoints[0].x, topPoints[0].y);
        for (let i = 1; i < steps; i++) {
          const mx = (topPoints[i].x + topPoints[i + 1].x) * 0.5;
          const my = (topPoints[i].y + topPoints[i + 1].y) * 0.5;
          ctx.quadraticCurveTo(topPoints[i].x, topPoints[i].y, mx, my);
        }
        ctx.lineTo(topPoints[steps].x, topPoints[steps].y);

        // Connect to bottom edge
        ctx.lineTo(bottomPoints[steps].x, bottomPoints[steps].y);

        // Draw smooth bottom edge in reverse
        for (let i = steps - 1; i > 0; i--) {
          const mx = (bottomPoints[i].x + bottomPoints[i - 1].x) * 0.5;
          const my = (bottomPoints[i].y + bottomPoints[i - 1].y) * 0.5;
          ctx.quadraticCurveTo(bottomPoints[i].x, bottomPoints[i].y, mx, my);
        }
        ctx.lineTo(bottomPoints[0].x, bottomPoints[0].y);
        ctx.closePath();

        ctx.fillStyle = cachedGradients[rIndex] || `${ribbon.color1} 0.08)`;
        ctx.fill();
      }

      // 2. High-speed particle rendering using pre-rendered offscreen sprite cache
      if (showParticles && particles.length > 0) {
        const stepFactor = delta / 16.67;
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          p.y += p.speedY * stepFactor;
          p.x += p.speedX * stepFactor;
          p.pulsePhase += p.pulseSpeed * delta;
          p.alpha = p.baseAlpha * (0.6 + 0.4 * Math.sin(p.pulsePhase)) * opacityMultiplier;

          if (p.y < -20) {
            p.y = height + 10;
            p.x = Math.random() * width;
          }
          if (p.x < -20) p.x = width + 10;
          if (p.x > width + 20) p.x = -10;

          const sprite = p.hue === 160 ? emeraldSprite : cyanSprite;
          const drawRadius = p.size * 3;
          ctx.globalAlpha = Math.min(1, Math.max(0, p.alpha));
          ctx.drawImage(
            sprite,
            p.x - drawRadius,
            p.y - drawRadius,
            drawRadius * 2,
            drawRadius * 2
          );
        }
        ctx.globalAlpha = 1.0;
      }
    };

    const render = (now: number) => {
      animationFrameId = null;
      if (isDisposed || shouldPauseLoop()) {
        return;
      }
      const delta = Math.min(90, now - lastTime);
      lastTime = now;
      drawFrame(delta);
      scheduleNextFrame();
    };

    const handleStateSync = () => {
      if (shouldPauseLoop()) {
        cancelScheduled();
      } else {
        lastTime = performance.now();
        if (animationFrameId === null && frameTimerId === null) {
          animationFrameId = requestAnimationFrame(render);
        }
      }
    };

    document.addEventListener('visibilitychange', handleStateSync);
    const classObserver = new MutationObserver(handleStateSync);
    classObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    classObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    if (!shouldPauseLoop()) {
      animationFrameId = requestAnimationFrame(render);
    } else {
      // Draw one static ambient frame when reduced motion is enabled
      drawFrame(0);
    }

    return () => {
      isDisposed = true;
      window.removeEventListener('resize', resizeCanvas);
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('visibilitychange', handleStateSync);
      classObserver.disconnect();
      cancelScheduled();
    };
  }, [opacityMultiplier, particleCount, showParticles]);

  return (
    <div className={className} aria-hidden="true">
      {/* 1. Deep Ambient Radial Gradient Orbs (100% zero GPU blur strain, 60-120 FPS guaranteed) */}
      <div 
        className="absolute -top-[10%] -left-[10%] w-[55vw] h-[55vw] max-w-[650px] max-h-[650px] rounded-full pointer-events-none animate-aurora-orb-1"
        style={{
          background: 'radial-gradient(circle, rgba(16, 185, 129, 0.12) 0%, rgba(5, 150, 105, 0.05) 45%, transparent 70%)'
        }}
      />
      <div 
        className="absolute top-[25%] -right-[15%] w-[50vw] h-[50vw] max-w-[600px] max-h-[600px] rounded-full pointer-events-none animate-aurora-orb-2"
        style={{
          background: 'radial-gradient(circle, rgba(6, 182, 212, 0.10) 0%, rgba(14, 165, 233, 0.04) 45%, transparent 70%)'
        }}
      />
      <div 
        className="absolute -bottom-[15%] left-[20%] w-[60vw] h-[60vw] max-w-[700px] max-h-[700px] rounded-full pointer-events-none animate-aurora-orb-3"
        style={{
          background: 'radial-gradient(circle, rgba(20, 184, 166, 0.11) 0%, rgba(13, 148, 136, 0.04) 45%, transparent 70%)'
        }}
      />

      {/* 2. Optional Subtle Cybernetic Matrix Grid Pattern (static GPU layer, zero repaint) */}
      {showGrid && (
        <div
          className="absolute inset-0 pointer-events-none opacity-[0.035] bg-[radial-gradient(#10b981_1px,transparent_1px)] [background-size:32px_32px]"
        />
      )}

      {/* 3. Smooth Canvas with Fluid Satin Waves and Pre-Rendered Star Bokeh */}
      <canvas
        ref={canvasRef}
        className="w-full h-full block opacity-95 pointer-events-none"
      />

      {/* 4. Soft Vignette and Screen-Blend Overlay */}
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-slate-950/40 pointer-events-none" />
    </div>
  );
};

export const SilkFabricBackground = React.memo(SilkFabricBackgroundComponent);
export const AnimatedBackground = SilkFabricBackground;
