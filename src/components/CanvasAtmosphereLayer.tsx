import { useEffect, useRef } from "react";
import { SlideMistLayer, SlideParticles } from "../helpers/slideshowStore";

interface ParticleUnit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  speed: number;
  rotation: number;
  spin: number;
  toneIdx: number;
}

interface MistPuff {
  x: number;
  y: number;
  rx: number;
  ry: number;
  vx: number;
  phase: number;
  alpha: number;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
}

interface CanvasAtmosphereLayerProps {
  mistLayer?: SlideMistLayer;
  mistIntensity?: number;
  particles?: SlideParticles;
  particleDensity?: number;
  compact?: boolean;
}

const RUNE_GLYPHS = ["ᚠ", "ᚢ", "ᚦ", "ᚨ", "ᚱ", "ᚲ", "ᚷ", "ᚹ", "ᚺ", "ᛁ", "ᛃ", "ᛇ", "ᛉ", "ᛊ", "ᛏ", "ᛒ", "ᛖ", "ᛗ", "ᛚ", "ᛟ"];

// Module-level sprite cache so switching mist/particles never re-allocates offscreen canvases
const GLOW_SPRITE_CACHE = new Map<string, HTMLCanvasElement>();

function getCachedGlowSprite(
  cacheKey: string,
  size: number,
  stops: Array<[number, string]>
): HTMLCanvasElement {
  const cached = GLOW_SPRITE_CACHE.get(cacheKey);
  if (cached) return cached;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const gctx = c.getContext("2d");
  if (gctx) {
    const half = size / 2;
    const grad = gctx.createRadialGradient(half, half, 0, half, half, half);
    for (const [offset, color] of stops) {
      grad.addColorStop(offset, color);
    }
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, size, size);
  }
  GLOW_SPRITE_CACHE.set(cacheKey, c);
  return c;
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outerR: number,
  alpha: number,
  color: string,
  haloSprite: HTMLCanvasElement
) {
  const innerR = outerR * 0.24;
  const haloR = outerR * 2.1;

  ctx.globalAlpha = Math.min(1, alpha * 0.85);
  ctx.drawImage(haloSprite, x - haloR, y - haloR, haloR * 2, haloR * 2);

  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const ang = (i * Math.PI) / 4;
    const px = Math.cos(ang) * r;
    const py = Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function CanvasAtmosphereLayer({
  mistLayer = "none",
  mistIntensity = 0.7,
  particles = "none",
  particleDensity = 0.65,
  compact = false,
}: CanvasAtmosphereLayerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const resolvedMist: SlideMistLayer =
    mistLayer !== "none"
      ? mistLayer
      : particles === "mist"
      ? "mist"
      : particles === "darkmist"
      ? "darkmist"
      : "none";

  const resolvedParticles: SlideParticles =
    particles === "mist" || particles === "darkmist" ? "none" : particles;

  const isActive = resolvedMist !== "none" || resolvedParticles !== "none";

  // Keep continuous sliders in refs so dragging never tears down the RAF loop or reallocates canvas
  const mistIntensityRef = useRef(mistIntensity);
  mistIntensityRef.current = mistIntensity;
  const particleDensityRef = useRef(particleDensity);
  particleDensityRef.current = particleDensity;

  useEffect(() => {
    if (!isActive) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let width = Math.max(100, canvas.clientWidth);
    let height = Math.max(100, canvas.clientHeight);
    // Keep atmosphere canvas at 1x DPR for low-end GPU fill-rate efficiency
    const dpr = 1;

    const resize = () => {
      width = Math.max(100, canvas.clientWidth);
      height = Math.max(100, canvas.clientHeight);
      const nextW = Math.floor(width * dpr);
      const nextH = Math.floor(height * dpr);
      if (canvas.width !== nextW) canvas.width = nextW;
      if (canvas.height !== nextH) canvas.height = nextH;
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    // Module-cached offscreen glow sprites (zero canvas allocation on effect switches)
    const starHaloSprite = getCachedGlowSprite("starHalo", 48, [
      [0, "rgba(255, 250, 220, 0.92)"],
      [0.35, "rgba(253, 224, 71, 0.34)"],
      [1, "rgba(253, 224, 71, 0)"],
    ]);
    const snowSprite = getCachedGlowSprite("snow", 32, [
      [0, "rgba(255, 255, 255, 0.95)"],
      [0.6, "rgba(255, 255, 255, 0.35)"],
      [1, "rgba(255, 255, 255, 0)"],
    ]);
    const emberSprite = getCachedGlowSprite("ember", 40, [
      [0, "rgba(254, 240, 138, 1)"],
      [0.45, "rgba(249, 115, 22, 0.75)"],
      [1, "rgba(239, 68, 68, 0)"],
    ]);
    const fireflySprite = getCachedGlowSprite("firefly", 40, [
      [0, "rgba(236, 252, 203, 1)"],
      [0.4, "rgba(163, 230, 53, 0.62)"],
      [1, "rgba(132, 204, 22, 0)"],
    ]);
    const dustSprite = getCachedGlowSprite("dust", 32, [
      [0, "rgba(254, 243, 199, 0.9)"],
      [1, "rgba(251, 191, 36, 0)"],
    ]);
    const sporeSprites = [
      getCachedGlowSprite("spore0", 36, [
        [0, "rgba(240, 253, 250, 0.92)"],
        [0.45, "rgba(45, 212, 191, 0.58)"],
        [1, "rgba(45, 212, 191, 0)"],
      ]),
      getCachedGlowSprite("spore1", 36, [
        [0, "rgba(240, 253, 250, 0.92)"],
        [0.45, "rgba(168, 85, 247, 0.58)"],
        [1, "rgba(168, 85, 247, 0)"],
      ]),
      getCachedGlowSprite("spore2", 36, [
        [0, "rgba(240, 253, 250, 0.92)"],
        [0.45, "rgba(56, 189, 248, 0.58)"],
        [1, "rgba(56, 189, 248, 0)"],
      ]),
    ];

    const mistRgb =
      resolvedMist === "darkmist"
        ? "14, 10, 28"
        : resolvedMist === "poisonmist"
        ? "18, 92, 68"
        : "184, 198, 216";
    const mistPuffSprite = getCachedGlowSprite(`mist_${mistRgb}`, 128, [
      [0, `rgba(${mistRgb}, 1)`],
      [0.55, `rgba(${mistRgb}, 0.42)`],
      [1, `rgba(${mistRgb}, 0)`],
    ]);
    const moonPatchSprite = getCachedGlowSprite("moonPatch", 96, [
      [0, "rgba(203, 213, 225, 0.95)"],
      [1, "rgba(148, 163, 184, 0)"],
    ]);

    const puffs: MistPuff[] = Array.from({ length: compact ? 5 : 8 }, (_, i) => ({
      x: (i / (compact ? 5 : 8)) * width * 1.4 - width * 0.2,
      y: height * (0.72 + (i % 3) * 0.11),
      rx: width * (0.34 + (i % 3) * 0.1),
      ry: height * (0.16 + (i % 2) * 0.08),
      vx: (i % 2 === 0 ? 1 : -1) * (6 + (i % 4) * 3.2),
      phase: i * 1.35,
      alpha: 0.13 + (i % 3) * 0.05,
    }));

    const getBaseCount = (): number => {
      if (resolvedParticles === "none") return 0;
      if (resolvedParticles === "blizzard") return 135;
      if (resolvedParticles === "stormrain" || resolvedParticles === "bloodRain") return 115;
      if (resolvedParticles === "rain") return 68;
      if (resolvedParticles === "snow") return 78;
      if (resolvedParticles === "embers" || resolvedParticles === "ash" || resolvedParticles === "sparks") return 56;
      if (resolvedParticles === "starlight" || resolvedParticles === "spores") return 46;
      if (resolvedParticles === "dust" || resolvedParticles === "arcane") return 48;
      if (resolvedParticles === "fireflies" || resolvedParticles === "runes") return 26;
      if (resolvedParticles === "bubbles") return 34;
      if (resolvedParticles === "feathers") return 22;
      if (resolvedParticles === "bats") return 18;
      return 32;
    };

    const maxPoolCount = Math.round(getBaseCount() * (compact ? 0.45 : 1));
    const units: ParticleUnit[] = Array.from({ length: maxPoolCount }, (_, i) => {
      const rand = (seedOffset: number) => {
        const s = Math.sin((i + 1) * 91.7 + seedOffset * 13.3) * 43758.5453;
        return s - Math.floor(s);
      };
      return {
        x: rand(1) * width,
        y: rand(2) * height,
        vx: (rand(3) - 0.5) * 28,
        vy: 18 + rand(4) * 45,
        size: 1.8 + rand(5) * 4.2,
        alpha: 0.35 + rand(6) * 0.65,
        phase: rand(7) * Math.PI * 2,
        speed: 0.6 + rand(8) * 1.4,
        rotation: rand(9) * Math.PI * 2,
        spin: (rand(10) - 0.5) * 2.4,
        toneIdx: i % 3,
      };
    });

    let safeMistInt = Math.max(0.1, Math.min(1, mistIntensityRef.current));
    let activeUnitCount = Math.max(0, Math.min(units.length, Math.round(maxPoolCount * Math.max(0.15, Math.min(1, particleDensityRef.current)))));

    let shootingStar: ShootingStar | null = null;
    let nextStarCooldown = 1.8;
    let prevTime = performance.now();

    const drawMist = (t: number, dt: number) => {
      if (resolvedMist === "none") return;
      safeMistInt = Math.max(0.1, Math.min(1, mistIntensityRef.current));

      if (resolvedMist === "sunbeams") {
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        const beamCount = compact ? 3 : 4;
        for (let i = 0; i < beamCount; i++) {
          const sway = Math.sin(t * 0.28 + i * 1.6) * width * 0.03;
          const bx = width * (0.1 + i * 0.23) + sway;
          const beamW = width * (0.075 + (i % 2) * 0.045);
          const pulse = (0.09 + 0.05 * Math.sin(t * 0.55 + i * 1.7)) * safeMistInt;

          const grad = ctx.createLinearGradient(bx, 0, bx + width * 0.2, height);
          grad.addColorStop(0, `rgba(255, 246, 214, ${pulse * 1.25})`);
          grad.addColorStop(0.5, `rgba(253, 224, 130, ${pulse * 0.45})`);
          grad.addColorStop(1, "rgba(253, 224, 130, 0)");

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(bx, -20);
          ctx.lineTo(bx + beamW, -20);
          ctx.lineTo(bx + beamW + width * 0.24, height + 20);
          ctx.lineTo(bx + width * 0.14, height + 20);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
        return;
      }

      if (resolvedMist === "campfireGlow" || resolvedMist === "goldmist") {
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        const flicker = 0.8 + 0.2 * Math.sin(t * 5.2) * Math.cos(t * 3.1);
        const cx = width * 0.5 + Math.sin(t * 1.3) * width * 0.02;
        const cy = height * 0.92;
        const r = Math.max(width, height) * 0.68;
        const grad = ctx.createRadialGradient(cx, cy, r * 0.04, cx, cy, r);
        grad.addColorStop(0, `rgba(251, 146, 60, ${0.26 * safeMistInt * flicker})`);
        grad.addColorStop(0.42, `rgba(217, 119, 6, ${0.14 * safeMistInt * flicker})`);
        grad.addColorStop(1, "rgba(180, 83, 9, 0)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
        return;
      }

      if (resolvedMist === "moonlight" || resolvedMist === "aurora" || resolvedMist === "caustics") {
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        const mx = width * 0.78 + Math.sin(t * 0.22) * width * 0.03;
        const my = height * 0.08;
        const mainR = Math.max(width, height) * 0.72;
        const moonGrad = ctx.createRadialGradient(mx, my, 0, mx, my, mainR);
        moonGrad.addColorStop(0, `rgba(186, 230, 253, ${0.22 * safeMistInt})`);
        moonGrad.addColorStop(0.45, `rgba(100, 149, 237, ${0.09 * safeMistInt})`);
        moonGrad.addColorStop(1, "rgba(30, 58, 138, 0)");
        ctx.fillStyle = moonGrad;
        ctx.fillRect(0, 0, width, height);

        const pr = width * 0.2;
        ctx.globalAlpha = 0.09 * safeMistInt;
        for (let i = 0; i < 4; i++) {
          const px = ((width * (0.18 + i * 0.24) + Math.sin(t * 0.35 + i * 2) * 32) % width + width) % width;
          const py = height * (0.28 + (i % 2) * 0.34);
          ctx.drawImage(moonPatchSprite, px - pr, py - pr, pr * 2, pr * 2);
        }
        ctx.restore();
        return;
      }

      const isDarkMist = resolvedMist === "darkmist";

      ctx.save();
      ctx.globalCompositeOperation = isDarkMist ? "multiply" : "screen";

      const baseHaze = ctx.createLinearGradient(0, height * 0.45, 0, height);
      baseHaze.addColorStop(0, `rgba(${mistRgb}, 0)`);
      baseHaze.addColorStop(1, `rgba(${mistRgb}, ${(isDarkMist ? 0.52 : 0.24) * safeMistInt})`);
      ctx.fillStyle = baseHaze;
      ctx.fillRect(0, height * 0.45, width, height * 0.55);

      for (let i = 0; i < puffs.length; i++) {
        const p = puffs[i];
        p.x += p.vx * dt;
        if (p.vx > 0 && p.x - p.rx > width + 80) p.x = -p.rx - 40;
        if (p.vx < 0 && p.x + p.rx < -80) p.x = width + p.rx + 40;

        const breathe = 0.8 + 0.2 * Math.sin(t * 0.42 + p.phase);
        const alpha = Math.min(1, p.alpha * safeMistInt * breathe * (isDarkMist ? 1.85 : 1));
        const py = p.y + Math.sin(t * 0.28 + p.phase) * 10;

        ctx.globalAlpha = alpha;
        ctx.drawImage(mistPuffSprite, p.x - p.rx, py - p.ry, p.rx * 2, p.ry * 2);
      }
      ctx.restore();
    };

    const drawParticles = (t: number, dt: number) => {
      if (resolvedParticles === "none") return;

      if (resolvedParticles === "starlight") {
        ctx.save();
        for (let i = 0; i < activeUnitCount; i++) {
          const u = units[i];
          u.x += Math.sin(t * 0.25 + u.phase) * 4 * dt;
          u.y -= (3 + u.speed * 3) * dt;
          if (u.y < -14) {
            u.y = height + 12;
            u.x = ((u.x + width * 0.37) % width + width) % width;
          }
          const twinkle = 0.22 + 0.78 * Math.pow(0.5 + 0.5 * Math.sin(t * (1.2 + u.speed) + u.phase), 2);
          const radius = (compact ? 2.4 : 3.8) + u.size * 0.85;
          const color = u.toneIdx === 0 ? "#ffffff" : u.toneIdx === 1 ? "#fef08a" : "#bae6fd";
          drawFourPointStar(
            ctx,
            u.x,
            u.y,
            radius * (0.7 + twinkle * 0.45),
            u.alpha * twinkle,
            color,
            starHaloSprite
          );
        }

        if (!compact) {
          nextStarCooldown -= dt;
          if (!shootingStar && nextStarCooldown <= 0) {
            shootingStar = {
              x: width * (0.35 + Math.random() * 0.6),
              y: height * (0.04 + Math.random() * 0.25),
              vx: -460 - Math.random() * 180,
              vy: 190 + Math.random() * 90,
              life: 0,
              maxLife: 0.75 + Math.random() * 0.35,
            };
            nextStarCooldown = 3.2 + Math.random() * 3.8;
          }
          if (shootingStar) {
            shootingStar.life += dt;
            shootingStar.x += shootingStar.vx * dt;
            shootingStar.y += shootingStar.vy * dt;
            const prog = shootingStar.life / shootingStar.maxLife;
            if (prog >= 1) {
              shootingStar = null;
            } else {
              const fade = Math.sin(prog * Math.PI);
              const tailX = shootingStar.x - shootingStar.vx * 0.14;
              const tailY = shootingStar.y - shootingStar.vy * 0.14;
              const grad = ctx.createLinearGradient(shootingStar.x, shootingStar.y, tailX, tailY);
              grad.addColorStop(0, `rgba(255, 255, 255, ${fade * 0.95})`);
              grad.addColorStop(0.4, `rgba(254, 240, 138, ${fade * 0.45})`);
              grad.addColorStop(1, "rgba(254, 240, 138, 0)");
              ctx.globalAlpha = 1;
              ctx.strokeStyle = grad;
              ctx.lineWidth = 2;
              ctx.lineCap = "round";
              ctx.beginPath();
              ctx.moveTo(shootingStar.x, shootingStar.y);
              ctx.lineTo(tailX, tailY);
              ctx.stroke();
              drawFourPointStar(ctx, shootingStar.x, shootingStar.y, 4.2, fade, "#ffffff", starHaloSprite);
            }
          }
        }
        ctx.restore();
        return;
      }

      if (
        resolvedParticles === "rain" ||
        resolvedParticles === "stormrain" ||
        resolvedParticles === "bloodRain"
      ) {
        const isStorm = resolvedParticles === "stormrain";
        const isBlood = resolvedParticles === "bloodRain";
        const speedMult = isStorm ? 12.5 : 8.5;
        const windX = isStorm ? -260 : -110;
        const dropLen = compact ? 10 : isStorm ? 26 : 18;

        ctx.save();
        ctx.lineCap = "round";
        ctx.lineWidth = isStorm ? 1.5 : 1.1;
        for (let i = 0; i < activeUnitCount; i++) {
          const u = units[i];
          const vy = u.vy * speedMult;
          u.x += windX * dt;
          u.y += vy * dt;

          if (u.y > height + 30 || u.x < -40) {
            u.y = -20 - Math.random() * 60;
            u.x = Math.random() * (width + 180);
          }

          ctx.strokeStyle = isBlood
            ? `rgba(220, 38, 38, ${u.alpha * 0.65})`
            : `rgba(186, 230, 253, ${u.alpha * (isStorm ? 0.5 : 0.38)})`;
          ctx.beginPath();
          ctx.moveTo(u.x, u.y);
          ctx.lineTo(u.x + (windX / vy) * dropLen, u.y + dropLen);
          ctx.stroke();
        }
        ctx.restore();
        return;
      }

      if (resolvedParticles === "snow" || resolvedParticles === "blizzard") {
        const isBlizzard = resolvedParticles === "blizzard";
        ctx.save();
        for (let i = 0; i < activeUnitCount; i++) {
          const u = units[i];
          u.y += (isBlizzard ? 110 + u.size * 22 : 24 + u.size * 11) * dt;
          u.x += (isBlizzard ? -190 + Math.sin(t * 2 + u.phase) * 35 : Math.sin(t * u.speed + u.phase) * 22 + 10) * dt;
          if (u.y > height + 10) {
            u.y = -10;
            u.x = Math.random() * (width + 120);
          }
          if (u.x < -15) u.x = width + 10;
          if (u.x > width + 15) u.x = -10;

          const r = (compact ? u.size * 0.5 : u.size * (isBlizzard ? 0.95 : 0.82)) * 1.7;
          ctx.globalAlpha = u.alpha * 0.92;
          ctx.drawImage(snowSprite, u.x - r, u.y - r, r * 2, r * 2);
        }
        ctx.restore();
        return;
      }

      if (resolvedParticles === "embers" || resolvedParticles === "sparks") {
        const isSparks = resolvedParticles === "sparks";
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        for (let i = 0; i < activeUnitCount; i++) {
          const u = units[i];
          const vy = isSparks ? -(120 + u.speed * 95) : -(32 + u.speed * 42);
          const vx = isSparks ? Math.sin(t * 5 + u.phase) * 85 : Math.sin(t * 1.8 * u.speed + u.phase) * 32;
          u.y += vy * dt;
          u.x += vx * dt;
          if (u.y < -14) {
            u.y = height + 12;
            u.x = Math.random() * width;
          }
          const flicker = 0.55 + 0.45 * Math.sin(t * 8 + u.phase);
          if (isSparks) {
            ctx.globalAlpha = 1;
            ctx.strokeStyle =
              u.toneIdx === 0
                ? `rgba(254, 249, 195, ${u.alpha * flicker})`
                : `rgba(251, 146, 60, ${u.alpha * flicker})`;
            ctx.lineWidth = 1.6;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(u.x, u.y);
            ctx.lineTo(u.x - vx * 0.04, u.y - vy * 0.04);
            ctx.stroke();
          } else {
            const r = (compact ? u.size * 0.65 : u.size * 1.1) * 2.4;
            ctx.globalAlpha = u.alpha * flicker;
            ctx.drawImage(emberSprite, u.x - r, u.y - r, r * 2, r * 2);
          }
        }
        ctx.restore();
        return;
      }

      if (resolvedParticles === "fireflies" || resolvedParticles === "spores") {
        const isSpores = resolvedParticles === "spores";
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        for (let i = 0; i < activeUnitCount; i++) {
          const u = units[i];
          u.x += Math.cos(t * 0.55 * u.speed + u.phase) * (isSpores ? 14 : 26) * dt;
          u.y += (isSpores ? -(6 + u.speed * 8) : Math.sin(t * 0.8 * u.speed + u.phase * 1.3) * 18) * dt;
          if (u.x < -15) u.x = width + 15;
          if (u.x > width + 15) u.x = -15;
          if (u.y < -15) u.y = height + 15;
          if (u.y > height + 15) u.y = -15;

          const glow = 0.18 + 0.82 * Math.pow(0.5 + 0.5 * Math.sin(t * (1.2 + u.speed) + u.phase), 2);
          const r = (compact ? 2.8 : (isSpores ? 3.2 : 5) + u.size * 0.65) * 2.4;
          const sprite = isSpores ? sporeSprites[u.toneIdx] : fireflySprite;
          ctx.globalAlpha = glow;
          ctx.drawImage(sprite, u.x - r, u.y - r, r * 2, r * 2);
        }
        ctx.restore();
        return;
      }

      if (resolvedParticles === "arcane") {
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        for (let i = 0; i < activeUnitCount; i++) {
          const u = units[i];
          u.y -= (20 + u.speed * 26) * dt;
          u.x += Math.sin(t * u.speed + u.phase) * 14 * dt;
          if (u.y < -15) {
            u.y = height + 15;
            u.x = Math.random() * width;
          }
          const pulse = 0.4 + 0.6 * Math.sin(t * 2.4 + u.phase);
          const r = compact ? 2.5 : 3.5 + u.size * 0.65;
          const col = u.toneIdx === 0 ? "#c084fc" : u.toneIdx === 1 ? "#38bdf8" : "#f0abfc";
          drawFourPointStar(ctx, u.x, u.y, r, u.alpha * pulse, col, starHaloSprite);
        }
        ctx.restore();
        return;
      }

      if (resolvedParticles === "runes") {
        ctx.save();
        ctx.globalCompositeOperation = "screen";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        for (let i = 0; i < activeUnitCount; i++) {
          const u = units[i];
          u.y -= (14 + u.speed * 16) * dt;
          u.x += Math.sin(t * 0.8 + u.phase) * 10 * dt;
          if (u.y < -20) {
            u.y = height + 20;
            u.x = Math.random() * width;
          }
          const pulse = 0.25 + 0.75 * Math.sin(t * 1.6 + u.phase) * Math.sin(t * 1.6 + u.phase);
          const sz = compact ? 10 : Math.round(13 + u.size * 2.1);
          ctx.font = `700 ${sz}px Georgia, serif`;
          ctx.fillStyle =
            u.toneIdx === 0
              ? `rgba(192, 132, 252, ${u.alpha * pulse * 0.82})`
              : u.toneIdx === 1
              ? `rgba(125, 211, 252, ${u.alpha * pulse * 0.82})`
              : `rgba(253, 224, 71, ${u.alpha * pulse * 0.78})`;
          ctx.fillText(RUNE_GLYPHS[i % RUNE_GLYPHS.length], u.x, u.y);
        }
        ctx.restore();
        return;
      }

      if (resolvedParticles === "feathers") {
        for (let i = 0; i < activeUnitCount; i++) {
          const u = units[i];
          u.y += (14 + u.speed * 14) * dt;
          u.x += Math.sin(t * 0.9 * u.speed + u.phase) * 32 * dt;
          u.rotation = Math.sin(t * 1.2 + u.phase) * 0.6;
          if (u.y > height + 24) {
            u.y = -20;
            u.x = Math.random() * width;
          }
          const len = compact ? 9 : 14 + u.size * 2.2;
          ctx.save();
          ctx.translate(u.x, u.y);
          ctx.rotate(u.rotation);
          ctx.fillStyle = `rgba(255, 252, 245, ${u.alpha * 0.86})`;
          ctx.beginPath();
          ctx.ellipse(0, 0, len * 0.55, len * 0.18, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = `rgba(254, 243, 199, ${u.alpha * 0.9})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(-len * 0.65, 0);
          ctx.lineTo(len * 0.55, 0);
          ctx.stroke();
          ctx.restore();
        }
        return;
      }

      if (resolvedParticles === "bats") {
        for (let i = 0; i < activeUnitCount; i++) {
          const u = units[i];
          const dir = i % 2 === 0 ? 1 : -1;
          u.x += dir * (58 + u.speed * 42) * dt;
          u.y += Math.sin(t * 4.5 + u.phase) * 36 * dt;
          if (u.x > width + 30) u.x = -25;
          if (u.x < -30) u.x = width + 25;
          if (u.y < 20) u.y = height * 0.6;
          if (u.y > height - 20) u.y = height * 0.3;

          const wing = Math.sin(t * 15 + u.phase) * 0.55;
          const sz = compact ? 6 : 9 + u.size * 1.6;
          ctx.save();
          ctx.translate(u.x, u.y);
          ctx.fillStyle = `rgba(12, 10, 20, ${u.alpha * 0.85})`;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(-sz * 0.6, -sz * (0.6 + wing), -sz * 1.1, sz * wing * 0.5);
          ctx.quadraticCurveTo(-sz * 0.5, sz * 0.25, 0, sz * 0.35);
          ctx.quadraticCurveTo(sz * 0.5, sz * 0.25, sz * 1.1, sz * wing * 0.5);
          ctx.quadraticCurveTo(sz * 0.6, -sz * (0.6 + wing), 0, 0);
          ctx.fill();
          ctx.restore();
        }
        return;
      }

      if (resolvedParticles === "bubbles") {
        for (let i = 0; i < activeUnitCount; i++) {
          const u = units[i];
          u.y -= (26 + u.speed * 28) * dt;
          u.x += Math.sin(t * 2 + u.phase) * 18 * dt;
          if (u.y < -16) {
            u.y = height + 16;
            u.x = Math.random() * width;
          }
          const r = compact ? 2.4 + u.size * 0.5 : 3.5 + u.size * 1.1;
          ctx.save();
          ctx.strokeStyle = `rgba(186, 230, 253, ${u.alpha * 0.68})`;
          ctx.fillStyle = `rgba(186, 230, 253, ${u.alpha * 0.14})`;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.arc(u.x, u.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = `rgba(255, 255, 255, ${u.alpha * 0.75})`;
          ctx.beginPath();
          ctx.arc(u.x - r * 0.32, u.y - r * 0.32, Math.max(1, r * 0.24), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        return;
      }

      if (resolvedParticles === "leaves" || resolvedParticles === "petals" || resolvedParticles === "ash") {
        const isPetal = resolvedParticles === "petals";
        const isAsh = resolvedParticles === "ash";
        for (let i = 0; i < activeUnitCount; i++) {
          const u = units[i];
          u.y += (isAsh ? 16 : 32) * u.speed * dt;
          u.x += (Math.sin(t * u.speed + u.phase) * 34 + (isAsh ? -8 : 18)) * dt;
          u.rotation += u.spin * dt;
          if (u.y > height + 16) {
            u.y = -14;
            u.x = Math.random() * width;
          }
          if (u.x > width + 20) u.x = -16;
          if (u.x < -20) u.x = width + 16;

          const flipScale = Math.max(0.25, Math.abs(Math.cos(t * 2 + u.phase)));
          const w = compact ? 4 : isAsh ? u.size * 1.1 : u.size * 1.9 + 3;
          const h = compact ? 2.5 : isAsh ? u.size * 0.7 : u.size * 1.1 + 2;

          ctx.save();
          ctx.translate(u.x, u.y);
          ctx.rotate(u.rotation);
          ctx.scale(1, flipScale);
          ctx.fillStyle = isAsh
            ? `rgba(168, 176, 188, ${u.alpha * 0.72})`
            : isPetal
            ? u.toneIdx === 0
              ? `rgba(251, 182, 206, ${u.alpha * 0.88})`
              : `rgba(254, 226, 226, ${u.alpha * 0.88})`
            : u.toneIdx === 0
            ? `rgba(234, 88, 12, ${u.alpha * 0.85})`
            : u.toneIdx === 1
            ? `rgba(217, 119, 6, ${u.alpha * 0.85})`
            : `rgba(180, 83, 9, ${u.alpha * 0.85})`;
          ctx.beginPath();
          ctx.ellipse(0, 0, w * 0.5, h * 0.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        return;
      }

      // Warm floating dust motes using pre-baked sprite
      ctx.save();
      for (let i = 0; i < activeUnitCount; i++) {
        const u = units[i];
        u.x += Math.sin(t * 0.4 + u.phase) * 10 * dt;
        u.y -= (5 + u.speed * 6) * dt;
        if (u.y < -10) {
          u.y = height + 10;
          u.x = Math.random() * width;
        }
        const glow = 0.28 + 0.72 * (0.5 + 0.5 * Math.sin(t * 1.2 + u.phase));
        const r = (compact ? u.size * 0.45 : u.size * 0.75) * 2.2;
        ctx.globalAlpha = u.alpha * glow * 0.85;
        ctx.drawImage(dustSprite, u.x - r, u.y - r, r * 2, r * 2);
      }
      ctx.restore();
    };

    let lastDrawTime = 0;
    const MIN_FRAME_MS = 32; // ~30 FPS cap saves ~65% GPU/CPU on integrated graphics

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      if (now - lastDrawTime < MIN_FRAME_MS) return;
      lastDrawTime = now;

      const dt = Math.min(0.06, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;
      const t = now / 1000;
      activeUnitCount = Math.max(
        0,
        Math.min(
          units.length,
          Math.round(maxPoolCount * Math.max(0.15, Math.min(1, particleDensityRef.current)))
        )
      );

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      drawMist(t, dt);
      drawParticles(t, dt);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [isActive, resolvedMist, resolvedParticles, compact]);

  if (!isActive) return null;

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        zIndex: 8,
      }}
    />
  );
}