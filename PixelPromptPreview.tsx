import { useState } from "react";
import { ArrowUpRight, Check, RotateCcw, SquareTerminal, Zap } from "lucide-react";
import { PixelPromptButton } from "@/components/ui/PixelPromptButton";

interface PresetVariant {
  id: string;
  label: string;
  kind: "terminal" | "zap" | "arrow";
}

const VARIANTS: PresetVariant[] = [
  { id: "copy", label: "Copy prompt", kind: "terminal" },
  { id: "generate", label: "Generate & copy prompt", kind: "zap" },
  { id: "contact", label: "Get in touch", kind: "arrow" },
];

const ILLUMINATION_SWATCHES = [
  { label: "Neutral White", value: "#FFFFFF" },
  { label: "Aceternity Blue", value: "#2B5CFD" },
  { label: "Soft Indigo", value: "#818CF8" },
  { label: "Mint", value: "#34D399" },
  { label: "Amber", value: "#FBBF24" },
];

const DEFAULTS = {
  pixelSize: 4,
  pixelGap: 1,
  glowRadius: 56,
  sparkRate: 0.08,
  duration: 1.8,
  pixelBrightness: 1,
  backgroundColor: "#19191A",
  illuminationColor: "#FFFFFF",
};

interface SliderRowProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  format?: (v: number) => string;
  onChange: (value: number) => void;
}

function SliderRow({
  id,
  label,
  value,
  min,
  max,
  step,
  unit = "",
  format,
  onChange,
}: SliderRowProps) {
  const display = format ? format(value) : `${value}${unit}`;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <label htmlFor={id} className="font-medium text-neutral-700">
          {label}
        </label>
        <span className="font-mono text-[11px] tabular-nums text-neutral-500">
          {display}
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-neutral-200 accent-neutral-900"
      />
    </div>
  );
}

export default function PixelPromptPreview() {
  const [variantId, setVariantId] = useState<string>("copy");
  const [copiedPrimary, setCopiedPrimary] = useState(false);
  const [copiedSecondary, setCopiedSecondary] = useState(false);
  const [clickCount, setClickCount] = useState(0);

  const [pixelSize, setPixelSize] = useState(DEFAULTS.pixelSize);
  const [pixelGap, setPixelGap] = useState(DEFAULTS.pixelGap);
  const [glowRadius, setGlowRadius] = useState(DEFAULTS.glowRadius);
  const [sparkRate, setSparkRate] = useState(DEFAULTS.sparkRate);
  const [duration, setDuration] = useState(DEFAULTS.duration);
  const [pixelBrightness, setPixelBrightness] = useState(DEFAULTS.pixelBrightness);
  const [backgroundColor, setBackgroundColor] = useState(DEFAULTS.backgroundColor);
  const [illuminationColor, setIlluminationColor] = useState(DEFAULTS.illuminationColor);

  const activeVariant = VARIANTS.find((v) => v.id === variantId) ?? VARIANTS[0];

  const handleReset = () => {
    setPixelSize(DEFAULTS.pixelSize);
    setPixelGap(DEFAULTS.pixelGap);
    setGlowRadius(DEFAULTS.glowRadius);
    setSparkRate(DEFAULTS.sparkRate);
    setDuration(DEFAULTS.duration);
    setPixelBrightness(DEFAULTS.pixelBrightness);
    setBackgroundColor(DEFAULTS.backgroundColor);
    setIlluminationColor(DEFAULTS.illuminationColor);
  };

  const handlePrimaryClick = () => {
    setClickCount((c) => c + 1);
    setCopiedPrimary(true);
    window.setTimeout(() => setCopiedPrimary(false), 1200);
  };

  const handleSecondaryClick = () => {
    setClickCount((c) => c + 1);
    setCopiedSecondary(true);
    window.setTimeout(() => setCopiedSecondary(false), 1200);
  };

  const renderPrimaryIcon = () => {
    if (copiedPrimary && activeVariant.kind !== "arrow") {
      return <Check className="h-[18px] w-[18px] text-emerald-400" strokeWidth={2} />;
    }
    if (activeVariant.kind === "terminal") {
      return <SquareTerminal className="h-[18px] w-[18px]" strokeWidth={1.85} />;
    }
    if (activeVariant.kind === "zap") {
      return <Zap className="h-[18px] w-[18px]" strokeWidth={1.85} />;
    }
    return <ArrowUpRight className="h-[18px] w-[18px]" strokeWidth={2} />;
  };

  const secondaryIlluminationColor =
    illuminationColor.toUpperCase() === "#FFFFFF" ? undefined : illuminationColor;

  return (
    <div className="text-neutral-900 px-4 py-12 sm:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-400">
              Component Preview
            </p>
            <h1 className="mt-1 text-xl font-semibold tracking-tight text-neutral-900">
              Pixel Prompt Button
            </h1>
          </div>

        </header>

        {/* Main stage */}
        <section
          aria-label="Button interactive stage"
          className="relative flex min-h-[300px] flex-col items-center justify-center rounded-2xl border border-neutral-200/90 bg-white p-10 shadow-xs"
        >
          <div className="flex flex-wrap items-center justify-center gap-5">
            <PixelPromptButton
              variant="primary"
              pixelSize={pixelSize}
              pixelGap={pixelGap}
              backgroundColor={backgroundColor}
              glowRadius={glowRadius}
              sparkRate={sparkRate}
              duration={duration}
              illuminationColor={illuminationColor}
              pixelBrightness={pixelBrightness}
              icon={renderPrimaryIcon()}
              onClick={handlePrimaryClick}
              className="min-h-[50px] px-6 py-3 text-[16px]"
            >
              {activeVariant.label}
            </PixelPromptButton>

            <PixelPromptButton
              variant="secondary"
              pixelSize={pixelSize}
              pixelGap={pixelGap}
              glowRadius={glowRadius}
              sparkRate={sparkRate}
              duration={duration}
              illuminationColor={secondaryIlluminationColor}
              pixelBrightness={pixelBrightness}
              icon={
                copiedSecondary ? (
                  <Check className="h-[18px] w-[18px] text-emerald-600" strokeWidth={2} />
                ) : (
                  <ArrowUpRight className="h-[18px] w-[18px]" strokeWidth={2} />
                )
              }
              onClick={handleSecondaryClick}
              className="min-h-[50px] px-6 py-3 text-[16px] font-semibold tracking-normal"
            >
              Get in touch
            </PixelPromptButton>
          </div>

          <p className="mt-8 text-xs text-neutral-400">
            Hover across either pill to illuminate pixels · Click anywhere to trigger a wave
            {clickCount > 0 ? ` · Waves triggered: ${clickCount}` : ""}
          </p>
        </section>

        {/* Live configuration panel */}
        <section
          aria-label="Live configuration panel"
          className="rounded-2xl border border-neutral-200/90 bg-white p-6 shadow-xs"
        >
          <div className="mb-5 flex items-center justify-between border-b border-neutral-100 pb-4">
            <div>
              <h2 className="text-sm font-semibold text-neutral-900">
                Configuration
              </h2>
              <p className="text-xs text-neutral-500">
                Tune the pixel grid, cursor glow, idle twinkle, and click wave in real time.
              </p>
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-1.5 text-xs font-medium text-neutral-700 transition-colors hover:bg-neutral-100 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset defaults
            </button>
          </div>

          <div className="grid gap-6 sm:grid-cols-2">
            <SliderRow
              id="pixel-size"
              label="Pixel Size"
              value={pixelSize}
              min={2}
              max={10}
              step={1}
              unit="px"
              onChange={setPixelSize}
            />
            <SliderRow
              id="pixel-gap"
              label="Pixel Gap"
              value={pixelGap}
              min={0}
              max={4}
              step={1}
              unit="px"
              onChange={setPixelGap}
            />
            <SliderRow
              id="glow-radius"
              label="Glow Radius"
              value={glowRadius}
              min={20}
              max={140}
              step={2}
              unit="px"
              onChange={setGlowRadius}
            />
            <SliderRow
              id="spark-rate"
              label="Spark Rate"
              value={sparkRate}
              min={0}
              max={0.5}
              step={0.01}
              format={(v) => v.toFixed(2)}
              onChange={setSparkRate}
            />
            <SliderRow
              id="animation-duration"
              label="Animation Duration"
              value={duration}
              min={0.4}
              max={4}
              step={0.1}
              format={(v) => `${v.toFixed(1)}s`}
              onChange={setDuration}
            />
            <SliderRow
              id="pixel-brightness"
              label="Pixel Brightness"
              value={pixelBrightness}
              min={0.2}
              max={2}
              step={0.05}
              format={(v) => `${Math.round(v * 100)}%`}
              onChange={setPixelBrightness}
            />
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-neutral-100 pt-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-medium text-neutral-700">
                Illumination Color
              </span>
              {ILLUMINATION_SWATCHES.map((swatch) => {
                const selected =
                  illuminationColor.toUpperCase() === swatch.value.toUpperCase();
                return (
                  <button
                    key={swatch.value}
                    type="button"
                    title={swatch.label}
                    aria-label={swatch.label}
                    onClick={() => setIlluminationColor(swatch.value)}
                    className={[
                      "h-6 w-6 rounded-full border transition-transform cursor-pointer",
                      selected
                        ? "scale-110 border-neutral-900 ring-2 ring-neutral-900/20"
                        : "border-neutral-300 hover:scale-105",
                    ].join(" ")}
                    style={{ backgroundColor: swatch.value }}
                  />
                );
              })}
              <input
                aria-label="Custom illumination color"
                type="color"
                value={illuminationColor}
                onChange={(e) => setIlluminationColor(e.target.value)}
                className="h-6 w-8 cursor-pointer rounded border border-neutral-200 bg-transparent p-0"
              />
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-neutral-700">
                Base Color
              </span>
              <input
                aria-label="Base background color"
                type="color"
                value={backgroundColor}
                onChange={(e) => setBackgroundColor(e.target.value)}
                className="h-6 w-8 cursor-pointer rounded border border-neutral-200 bg-transparent p-0"
              />
              <span className="font-mono text-[11px] text-neutral-500">
                {backgroundColor.toUpperCase()}
              </span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
