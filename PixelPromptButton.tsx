import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import {
  motion,
  useReducedMotion,
  type HTMLMotionProps,
  type MotionStyle,
} from "motion/react";
import { twMerge } from "tailwind-merge";

export interface PixelPromptButtonProps
  extends Omit<HTMLMotionProps<"button">, "children"> {
  /** Visual preset variant: dark "primary" (default), light "secondary", or translucent glass "tertiary" */
  variant?: "primary" | "secondary" | "tertiary";
  /** Button label or custom inner content */
  children?: ReactNode;
  /** Optional trailing icon rendered to the right of children */
  icon?: ReactNode;
  /** Square pixel size in CSS pixels (default: 4) */
  pixelSize?: number;
  /** Gap between adjacent pixels in CSS pixels (default: 1) */
  pixelGap?: number;
  /** Base surface & grid gap background color (default: "#19191A") */
  backgroundColor?: string;
  /** Pointer illumination radius in CSS pixels (default: 56) */
  glowRadius?: number;
  /** Idle pixel twinkling frequency (default: 0.08) */
  sparkRate?: number;
  /** Click illumination wave duration in seconds (default: 1.8) */
  duration?: number;
  /** Color used to illuminate active pixels (default: "#FFFFFF") */
  illuminationColor?: string;
  /** Multiplier for pixel luminance across idle, hover, and wave states (default: 1) */
  pixelBrightness?: number;
}

interface ClickWave {
  x: number;
  y: number;
  startTime: number;
  maxRadius: number;
}

interface GridState {
  cols: number;
  rows: number;
  count: number;
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
  /** Center X of each pixel */
  px: Float32Array;
  /** Center Y of each pixel */
  py: Float32Array;
  /** Deterministic resting shade variation [0, 1] */
  baseNoise: Float32Array;
  /** Per-pixel sensitivity multiplier for non-uniform illumination */
  sensitivity: Float32Array;
  /** Ambient phase offset for gentle idle shimmer */
  phase: Float32Array;
  /** Current transient spark impulse [0, 1] */
  spark: Float32Array;
  /** Decay rate per second for each pixel's spark */
  sparkDecay: Float32Array;
  /** Smoothed current illumination alpha */
  current: Float32Array;
}

interface RGB {
  r: number;
  g: number;
  b: number;
}

function parseColorToRgb(color: string, fallback: RGB): RGB {
  const trimmed = color.trim();
  if (trimmed.startsWith("#")) {
    let hex = trimmed.slice(1);
    if (hex.length === 3) {
      hex = hex
        .split("")
        .map((c) => c + c)
        .join("");
    }
    if (hex.length === 6 || hex.length === 8) {
      const int = parseInt(hex.slice(0, 6), 16);
      if (!Number.isNaN(int)) {
        return {
          r: (int >> 16) & 255,
          g: (int >> 8) & 255,
          b: int & 255,
        };
      }
    }
  }

  const rgbMatch = trimmed.match(
    /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i
  );
  if (rgbMatch) {
    return {
      r: Math.min(255, Number(rgbMatch[1])),
      g: Math.min(255, Number(rgbMatch[2])),
      b: Math.min(255, Number(rgbMatch[3])),
    };
  }

  return fallback;
}

/** Fast deterministic hash in [0, 1) for stable per-cell randomness across resizes */
function cellHash(col: number, row: number, seed: number): number {
  let n = Math.imul(col + 1, 374761393) + Math.imul(row + 1, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function buildGrid(width: number, height: number, pixelSize: number, pixelGap: number): GridState {
  const safeSize = Math.max(1, pixelSize);
  const safeGap = Math.max(0, pixelGap);
  const step = safeSize + safeGap;

  // Overscan by 1 cell on edges so the pill clip never leaves an empty gap at the curve
  const cols = Math.max(1, Math.ceil((width + safeGap) / step) + 2);
  const rows = Math.max(1, Math.ceil((height + safeGap) / step) + 2);
  const count = cols * rows;

  const totalGridW = cols * step - safeGap;
  const totalGridH = rows * step - safeGap;
  const offsetX = Math.floor((width - totalGridW) / 2);
  const offsetY = Math.floor((height - totalGridH) / 2);

  const px = new Float32Array(count);
  const py = new Float32Array(count);
  const baseNoise = new Float32Array(count);
  const sensitivity = new Float32Array(count);
  const phase = new Float32Array(count);
  const spark = new Float32Array(count);
  const sparkDecay = new Float32Array(count);
  const current = new Float32Array(count);

  const half = safeSize / 2;

  for (let r = 0; r < rows; r++) {
    const cy = offsetY + r * step + half;
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      px[idx] = offsetX + c * step + half;
      py[idx] = cy;

      const h1 = cellHash(c, r, 11);
      const h2 = cellHash(c, r, 37);
      const h3 = cellHash(c, r, 73);
      const h4 = cellHash(c, r, 109);

      // Quantized + continuous noise gives that authentic digital matrix texture
      baseNoise[idx] = Math.pow(h1, 1.35);
      // Distinct per-pixel response intensity so nearby pixels vary noticeably
      sensitivity[idx] = 0.28 + 0.72 * Math.pow(h2, 0.85);
      phase[idx] = h3 * Math.PI * 2;
      sparkDecay[idx] = 1.6 + h4 * 2.2;
      spark[idx] = 0;
      current[idx] = 0;
    }
  }

  return {
    cols,
    rows,
    count,
    offsetX,
    offsetY,
    width,
    height,
    px,
    py,
    baseNoise,
    sensitivity,
    phase,
    spark,
    sparkDecay,
    current,
  };
}

export const PixelPromptButton = forwardRef<HTMLButtonElement, PixelPromptButtonProps>(
  function PixelPromptButton(
    {
      variant = "primary",
      children = "Copy prompt",
      icon,
      pixelSize = 4,
      pixelGap = 1,
      backgroundColor,
      glowRadius = 56,
      sparkRate = 0.08,
      duration = 1.8,
      illuminationColor,
      pixelBrightness = 1,
      className = "",
      style,
      onPointerEnter,
      onPointerMove,
      onPointerLeave,
      onClick,
      disabled = false,
      type = "button",
      ...rest
    },
    forwardedRef
  ) {
    const isSecondary = variant === "secondary";
    const isTertiary = variant === "tertiary";
    const resolvedBackgroundColor =
      backgroundColor ?? (isSecondary ? "#F6F8FB" : isTertiary ? "#141822" : "#19191A");
    const resolvedIlluminationColor =
      illuminationColor ?? (isSecondary ? "#64748B" : isTertiary ? "#C7D2FE" : "#FFFFFF");
    const buttonRef = useRef<HTMLButtonElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const prefersReducedMotion = useReducedMotion();

    useImperativeHandle(forwardedRef, () => buttonRef.current as HTMLButtonElement);

    const gridRef = useRef<GridState | null>(null);
    const drawStaticRef = useRef<(() => void) | null>(null);
    const wavesRef = useRef<ClickWave[]>([]);
    const pointerRef = useRef<{
      x: number;
      y: number;
      active: boolean;
      hoverStrength: number;
    }>({
      x: 0,
      y: 0,
      active: false,
      hoverStrength: 0,
    });

    const parsedGlowRgb = useMemo(
      () =>
        parseColorToRgb(
          resolvedIlluminationColor,
          isSecondary
            ? { r: 100, g: 116, b: 139 }
            : isTertiary
              ? { r: 199, g: 210, b: 254 }
              : { r: 255, g: 255, b: 255 }
        ),
      [resolvedIlluminationColor, isSecondary, isTertiary]
    );

    const configRef = useRef({
      pixelSize,
      pixelGap,
      backgroundColor: resolvedBackgroundColor,
      glowRadius,
      sparkRate,
      duration,
      pixelBrightness,
      glowRgb: parsedGlowRgb,
      reducedMotion: Boolean(prefersReducedMotion),
      isSecondary,
      isTertiary,
    });

    configRef.current = {
      pixelSize: Math.max(1, pixelSize),
      pixelGap: Math.max(0, pixelGap),
      backgroundColor: resolvedBackgroundColor,
      glowRadius: Math.max(1, glowRadius),
      sparkRate: Math.max(0, sparkRate),
      duration: Math.max(0.1, duration),
      pixelBrightness: Math.max(0, pixelBrightness),
      glowRgb: parsedGlowRgb,
      reducedMotion: Boolean(prefersReducedMotion),
      isSecondary,
      isTertiary,
    };

    const syncCanvasSize = useCallback(() => {
      const button = buttonRef.current;
      const canvas = canvasRef.current;
      if (!button || !canvas) return;

      const rect = button.getBoundingClientRect();
      const width = Math.max(1, Math.round(rect.width));
      const height = Math.max(1, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 3);

      const targetW = Math.round(width * dpr);
      const targetH = Math.round(height * dpr);

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      const { pixelSize: pSize, pixelGap: pGap, reducedMotion } = configRef.current;
      gridRef.current = buildGrid(width, height, pSize, pGap);
      if (reducedMotion) {
        drawStaticRef.current?.();
      }
    }, []);

    // Rebuild grid when pixel geometry or button dimensions change
    useEffect(() => {
      syncCanvasSize();
      const button = buttonRef.current;
      if (!button || typeof ResizeObserver === "undefined") return;

      const observer = new ResizeObserver(() => {
        syncCanvasSize();
      });
      observer.observe(button);
      return () => observer.disconnect();
    }, [syncCanvasSize, pixelSize, pixelGap]);

    // Main animation loop
    useEffect(() => {
      let rafId = 0;
      let lastTime = performance.now();

      const drawFrame = (now: number) => {
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        const canvas = canvasRef.current;
        const grid = gridRef.current;
        if (!canvas || !grid) {
          rafId = requestAnimationFrame(drawFrame);
          return;
        }

        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        const {
          pixelSize: pSize,
          pixelGap: pGap,
          backgroundColor: bg,
          glowRadius: radius,
          sparkRate: sRate,
          duration: waveDuration,
          pixelBrightness: brightness,
          glowRgb,
          reducedMotion,
          isSecondary: secondaryTone,
          isTertiary: tertiaryTone,
        } = configRef.current;

        const ptr = pointerRef.current;
        // Smooth hover strength: brisk enter, gentle fade back to idle on leave
        if (ptr.active && !reducedMotion) {
          ptr.hoverStrength = Math.min(1, ptr.hoverStrength + dt * 6.5);
        } else {
          ptr.hoverStrength = Math.max(0, ptr.hoverStrength - dt * 2.8);
        }

        // Prune expired click waves
        const waveDurationMs = waveDuration * 1000;
        const waves = wavesRef.current;
        for (let w = waves.length - 1; w >= 0; w--) {
          if (now - waves[w].startTime >= waveDurationMs) {
            waves.splice(w, 1);
          }
        }

        // Clip to exact pill radius so edge pixels never bleed past curved borders
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(0, 0, grid.width, grid.height, grid.height / 2);
        ctx.clip();

        // Fill base surface
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, grid.width, grid.height);

        const step = pSize + pGap;
        const {
          cols,
          rows,
          offsetX,
          offsetY,
          px,
          py,
          baseNoise,
          sensitivity,
          phase,
          spark,
          sparkDecay,
          current,
        } = grid;

        const hoverRadiusSq = radius * radius;
        const ringWidth = Math.max(22, radius * 0.85);
        const timeSec = now * 0.001;

        // Per-frame spark ignition probability scaled cleanly by sparkRate & dt
        const sparkProb = reducedMotion ? 0 : Math.min(0.4, sRate * dt * 2.6);
        const fastAttack = 1 - Math.exp(-32 * dt);
        const smoothDecay = 1 - Math.exp(-9 * dt);

        const rCol = glowRgb.r;
        const gCol = glowRgb.g;
        const bCol = glowRgb.b;

        for (let r = 0; r < rows; r++) {
          const y = offsetY + r * step;
          for (let c = 0; c < cols; c++) {
            const idx = r * cols + c;
            const cx = px[idx];
            const cy = py[idx];

            // 1. Base matrix luminance (slight variation across every square)
            const base = (0.014 + baseNoise[idx] * 0.088) * brightness;

            // 2. Idle twinkling
            let idleTwinkle = 0;
            if (!reducedMotion && sRate > 0) {
              if (spark[idx] > 0.001) {
                spark[idx] = Math.max(0, spark[idx] - sparkDecay[idx] * dt * 0.38);
              }
              if (spark[idx] < 0.05 && Math.random() < sparkProb) {
                spark[idx] = 0.25 + Math.random() * 0.75;
              }
              // Gentle organic breath modulated by sparkRate + transient glints
              const breath = 0.5 + 0.5 * Math.sin(timeSec * 1.45 + phase[idx]);
              const ambientFactor = Math.min(1, sRate / 0.12);
              idleTwinkle =
                (breath * 0.032 * ambientFactor + spark[idx] * 0.16 * (0.4 + 0.6 * sensitivity[idx])) *
                brightness;
            }

            // 3. Pointer proximity illumination
            let pointerGlow = 0;
            if (ptr.hoverStrength > 0.001) {
              const dx = cx - ptr.x;
              const dy = cy - ptr.y;
              const distSq = dx * dx + dy * dy;
              if (distSq < hoverRadiusSq) {
                const dist = Math.sqrt(distSq);
                const t = 1 - dist / radius;
                const falloff = t * t * (2.2 - 1.2 * t);
                pointerGlow = falloff * ptr.hoverStrength * sensitivity[idx] * 0.52 * brightness;
              }
            }

            // 4. Expanding click illumination wave(s)
            let waveGlow = 0;
            for (let w = 0; w < waves.length; w++) {
              const wave = waves[w];
              const progress = Math.min(1, (now - wave.startTime) / waveDurationMs);
              const easedProgress = 1 - Math.pow(1 - progress, 2.35);
              const waveRadius = easedProgress * wave.maxRadius;

              const dx = cx - wave.x;
              const dy = cy - wave.y;
              const dist = Math.sqrt(dx * dx + dy * dy);
              const delta = Math.abs(dist - waveRadius);

              if (delta < ringWidth) {
                const band = Math.pow(1 - delta / ringWidth, 1.45);
                // Fast attack at origin, smooth fade as wave finishes
                const envelope = Math.min(1, progress * 9) * Math.pow(1 - progress, 1.15);
                const pixelWave =
                  band * envelope * (0.48 + 0.52 * sensitivity[idx]) * 0.68 * brightness;
                if (pixelWave > waveGlow) {
                  waveGlow = pixelWave;
                }
              }
            }

            const baseScale = secondaryTone ? 0.34 : tertiaryTone ? 0.55 : 1;
            const maxAlpha = secondaryTone ? 0.24 : tertiaryTone ? 0.48 : 0.92;
            const toneScale = secondaryTone ? 0.36 : tertiaryTone ? 0.56 : 1;
            const targetAlpha = Math.min(
              maxAlpha,
              base * baseScale + (idleTwinkle + pointerGlow + waveGlow) * toneScale
            );

            let alpha: number;
            if (reducedMotion) {
              alpha = targetAlpha;
            } else {
              const rate = targetAlpha >= current[idx] ? fastAttack : smoothDecay;
              current[idx] += (targetAlpha - current[idx]) * rate;
              alpha = current[idx];
            }

            if (alpha > 0.004) {
              ctx.fillStyle = `rgba(${rCol},${gCol},${bCol},${alpha.toFixed(3)})`;
              ctx.fillRect(offsetX + c * step, y, pSize, pSize);
            }
          }
        }

        ctx.restore();

        if (!reducedMotion) {
          rafId = requestAnimationFrame(drawFrame);
        }
      };

      drawStaticRef.current = () => drawFrame(performance.now());
      rafId = requestAnimationFrame(drawFrame);
      return () => {
        cancelAnimationFrame(rafId);
        drawStaticRef.current = null;
      };
    }, [prefersReducedMotion]);

    // Redraw static frame when visual props change under prefers-reduced-motion
    useEffect(() => {
      if (prefersReducedMotion) {
        drawStaticRef.current?.();
      }
    }, [
      prefersReducedMotion,
      variant,
      pixelSize,
      pixelGap,
      resolvedBackgroundColor,
      resolvedIlluminationColor,
      pixelBrightness,
    ]);

    const updatePointerCoords = (clientX: number, clientY: number) => {
      const button = buttonRef.current;
      if (!button) return;
      const rect = button.getBoundingClientRect();
      pointerRef.current.x = clientX - rect.left;
      pointerRef.current.y = clientY - rect.top;
    };

    const handlePointerEnter = (e: PointerEvent<HTMLButtonElement>) => {
      if (!disabled) {
        updatePointerCoords(e.clientX, e.clientY);
        pointerRef.current.active = true;
      }
      onPointerEnter?.(e);
    };

    const handlePointerMove = (e: PointerEvent<HTMLButtonElement>) => {
      if (!disabled) {
        updatePointerCoords(e.clientX, e.clientY);
        if (!pointerRef.current.active) {
          pointerRef.current.active = true;
        }
      }
      onPointerMove?.(e);
    };

    const handlePointerLeave = (e: PointerEvent<HTMLButtonElement>) => {
      pointerRef.current.active = false;
      onPointerLeave?.(e);
    };

    const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
      const button = buttonRef.current;
      if (button && !disabled && !configRef.current.reducedMotion) {
        const rect = button.getBoundingClientRect();
        // Handle keyboard activation (detail === 0) from center
        const isKeyboard = e.detail === 0 || (e.clientX === 0 && e.clientY === 0);
        const clickX = isKeyboard ? rect.width / 2 : e.clientX - rect.left;
        const clickY = isKeyboard ? rect.height / 2 : e.clientY - rect.top;

        const maxDx = Math.max(clickX, rect.width - clickX);
        const maxDy = Math.max(clickY, rect.height - clickY);
        const maxRadius = Math.hypot(maxDx, maxDy) + Math.max(24, configRef.current.glowRadius * 0.85);

        wavesRef.current.push({
          x: clickX,
          y: clickY,
          startTime: performance.now(),
          maxRadius,
        });
      }
      onClick?.(e);
    };

    const shellStyle: MotionStyle = {
      backgroundColor: resolvedBackgroundColor,
      boxShadow: isSecondary
        ? "0 8px 20px -6px rgba(15, 23, 42, 0.14), 0 2px 6px -1px rgba(15, 23, 42, 0.08)"
        : isTertiary
          ? "0 6px 18px -6px rgba(0, 0, 0, 0.35), 0 1px 4px rgba(0, 0, 0, 0.2)"
          : "0 12px 26px -6px rgba(0, 0, 0, 0.34), 0 4px 10px -2px rgba(0, 0, 0, 0.22), 0 1px 2px rgba(0, 0, 0, 0.18)",
      ...style,
    };

    return (
      <motion.button
        ref={buttonRef}
        type={type}
        disabled={disabled}
        onPointerEnter={handlePointerEnter}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onClick={handleClick}
        whileTap={disabled || prefersReducedMotion ? undefined : { scale: 0.985, y: 1 }}
        transition={{ type: "spring", stiffness: 520, damping: 32, mass: 0.7 }}
        style={shellStyle}
        className={twMerge(
          "group relative inline-flex items-center justify-between gap-6 overflow-hidden rounded-full",
          "border px-6 py-3 min-h-[48px]",
          isSecondary
            ? "border-slate-300/90 text-slate-900 focus-visible:ring-slate-900/25"
            : isTertiary
              ? "border-white/15 text-slate-200 hover:text-white focus-visible:ring-white/30"
              : "border-[#09090B] text-white focus-visible:ring-neutral-900/40",
          "font-['Bricolage_Grotesque',system-ui,-apple-system,sans-serif] text-[15px] font-medium tracking-normal select-none cursor-pointer",
          "focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
          "disabled:opacity-50 disabled:cursor-not-allowed",
          className
        )}
        {...rest}
      >
        {/* Pixel matrix canvas layer */}
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full rounded-full"
        />

        {/* Tactile inner bezel: top-edge highlight & soft bottom/edge depth */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-full"
          style={
            isSecondary
              ? {
                  boxShadow:
                    "inset 0 1.5px 0 0 rgba(255, 255, 255, 0.92), inset 0 -1px 0 0 rgba(15, 23, 42, 0.08), inset 0 0 0 1px rgba(255, 255, 255, 0.45)",
                  background:
                    "linear-gradient(180deg, rgba(255, 255, 255, 0.4) 0%, rgba(255, 255, 255, 0) 35%, rgba(15, 23, 42, 0.04) 100%)",
                }
              : isTertiary
                ? {
                    boxShadow:
                      "inset 0 1px 0 0 rgba(255, 255, 255, 0.16), inset 0 -1px 0 0 rgba(0, 0, 0, 0.35), inset 0 0 0 1px rgba(255, 255, 255, 0.05)",
                    background:
                      "linear-gradient(180deg, rgba(255, 255, 255, 0.06) 0%, rgba(255, 255, 255, 0) 35%, rgba(0, 0, 0, 0.14) 100%)",
                  }
                : {
                    boxShadow:
                      "inset 0 1.5px 0 0 rgba(255, 255, 255, 0.26), inset 0 -1px 0 0 rgba(0, 0, 0, 0.65), inset 0 0 0 1px rgba(255, 255, 255, 0.08)",
                    background:
                      "linear-gradient(180deg, rgba(255, 255, 255, 0.08) 0%, rgba(255, 255, 255, 0) 28%, rgba(0, 0, 0, 0.16) 100%)",
                  }
          }
        />

        {/* Crisp foreground label + optional trailing icon */}
        <span
          className={[
            "relative z-10 inline-flex items-center gap-[inherit] pointer-events-none",
            isSecondary ? "" : "[text-shadow:0_1px_2px_rgba(0,0,0,0.65)]",
          ]
            .filter(Boolean)
            .join(" ")}
        >
          <span>{children}</span>
          {icon ? <span className="inline-flex shrink-0 items-center justify-center">{icon}</span> : null}
        </span>
      </motion.button>
    );
  }
);

export default PixelPromptButton;
