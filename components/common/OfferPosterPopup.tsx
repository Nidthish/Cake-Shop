"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useRouter, usePathname } from "next/navigation";

interface CelebrationParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  type: "confetti" | "star" | "spark";
  alpha: number;
  fadeRate: number;
  rotation: number;
  rotSpeed: number;
  tilt: number;
  tiltSpeed: number;
  gravity: number;
  drag: number;
}

const CELEBRATION_COLORS = [
  "#962854", // Lollipop Dark Pink
  "#be185d", // Deep Magenta-Pink
  "#e11d48", // Vivid Pink-Red
  "#f43f5e", // Hot Pink
  "#fb7185", // Soft Rose
  "#fbbf24", // Royal Celebration Gold
  "#f59e0b", // Warm Amber
  "#fde047", // Sparkling Yellow
  "#ffffff", // Crisp White
];

function CelebrationCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener("resize", handleResize);

    const particles: CelebrationParticle[] = [];

    function spawnPopperBurst(originX: number, originY: number, baseAngleRad: number, spreadRad: number, count: number) {
      for (let i = 0; i < count; i++) {
        const angle = baseAngleRad + (Math.random() - 0.5) * spreadRad;
        const speed = 12 + Math.random() * 18;
        const color = CELEBRATION_COLORS[Math.floor(Math.random() * CELEBRATION_COLORS.length)];
        const r = Math.random();
        const type: "confetti" | "star" | "spark" = r < 0.55 ? "confetti" : r < 0.85 ? "star" : "spark";

        particles.push({
          x: originX,
          y: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: type === "confetti" ? 8 + Math.random() * 6 : type === "star" ? 9 + Math.random() * 7 : 3 + Math.random() * 3,
          color,
          type,
          alpha: 1,
          fadeRate: 0.007 + Math.random() * 0.009,
          rotation: Math.random() * Math.PI * 2,
          rotSpeed: (Math.random() - 0.5) * 0.18,
          tilt: Math.random() * Math.PI,
          tiltSpeed: 0.05 + Math.random() * 0.08,
          gravity: type === "spark" ? 0.45 : 0.32,
          drag: 0.975,
        });
      }
    }

    function spawnCenterCrackers(originX: number, originY: number, count: number) {
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 6 + Math.random() * 14;
        const color = CELEBRATION_COLORS[Math.floor(Math.random() * CELEBRATION_COLORS.length)];
        const type: "confetti" | "star" | "spark" = Math.random() < 0.5 ? "star" : "spark";

        particles.push({
          x: originX,
          y: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: type === "star" ? 8 + Math.random() * 6 : 3 + Math.random() * 3,
          color,
          type,
          alpha: 1,
          fadeRate: 0.009 + Math.random() * 0.012,
          rotation: Math.random() * Math.PI * 2,
          rotSpeed: (Math.random() - 0.5) * 0.2,
          tilt: Math.random() * Math.PI,
          tiltSpeed: 0.06,
          gravity: 0.28,
          drag: 0.965,
        });
      }
    }

    // Wave 1: Immediate party poppers bursting from left & right sides
    const leftX = width * 0.18;
    const rightX = width * 0.82;
    const bottomY = height * 0.72;
    const centerY = height * 0.45;

    spawnPopperBurst(leftX, bottomY, -Math.PI / 3.2, Math.PI / 3.5, 45); // Left popper shooting up-right
    spawnPopperBurst(rightX, bottomY, (-Math.PI * 2.2) / 3.2, Math.PI / 3.5, 45); // Right popper shooting up-left
    spawnCenterCrackers(width * 0.5, centerY, 35); // Center cracker pops

    // Wave 2: Secondary cracker pop burst after 220ms for festive celebration feel
    const wave2Timer = setTimeout(() => {
      spawnPopperBurst(leftX + 20, bottomY - 30, -Math.PI / 3, Math.PI / 4, 30);
      spawnPopperBurst(rightX - 20, bottomY - 30, (-Math.PI * 2) / 3, Math.PI / 4, 30);
      spawnCenterCrackers(width * 0.5, centerY - 20, 25);
    }, 220);

    let animationFrameId: number;

    function drawStar(c: CanvasRenderingContext2D, size: number) {
      c.beginPath();
      const spikes = 4;
      const outerRadius = size;
      const innerRadius = size * 0.35;
      for (let i = 0; i < spikes * 2; i++) {
        const r = i % 2 === 0 ? outerRadius : innerRadius;
        const angle = (i * Math.PI) / spikes;
        const sx = Math.cos(angle) * r;
        const sy = Math.sin(angle) * r;
        if (i === 0) c.moveTo(sx, sy);
        else c.lineTo(sx, sy);
      }
      c.closePath();
      c.fill();
    }

    function render() {
      if (!ctx || !canvas) return;
      ctx.clearRect(0, 0, width, height);

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];

        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.gravity;
        p.vx *= p.drag;
        p.tilt += p.tiltSpeed;
        p.rotation += p.rotSpeed;
        p.alpha -= p.fadeRate;

        if (p.alpha <= 0 || p.y > height + 50) {
          particles.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.color;

        if (p.type === "confetti") {
          const tiltCos = Math.cos(p.tilt);
          ctx.fillRect(-p.size / 2, (-p.size * tiltCos) / 2, p.size, p.size * tiltCos);
        } else if (p.type === "star") {
          drawStar(ctx, p.size);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      }

      if (particles.length > 0) {
        animationFrameId = requestAnimationFrame(render);
      }
    }

    animationFrameId = requestAnimationFrame(render);

    return () => {
      clearTimeout(wave2Timer);
      window.removeEventListener("resize", handleResize);
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none z-[55] w-full h-full"
      aria-hidden="true"
    />
  );
}

export default function OfferPosterPopup() {
  const router = useRouter();
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);

  useEffect(() => {
    // Do not show popup on admin or checkout / order-complete pages
    if (
      pathname?.startsWith("/admin") ||
      pathname?.startsWith("/delivery") ||
      pathname?.startsWith("/checkout") ||
      pathname?.startsWith("/order")
    ) {
      return;
    }

    try {
      // Check query param for instant preview during testing
      const hasForcedParam =
        typeof window !== "undefined" &&
        (window.location.search.includes("ad=1") ||
          window.location.search.includes("popup=true") ||
          window.location.search.includes("offer_ad=true"));

      const hasSeen = sessionStorage.getItem("lollipop_ad_poster_seen");
      if (!hasSeen || hasForcedParam) {
        // Show after 1.5 seconds for instant, smooth page entrance
        const timer = setTimeout(() => {
          setIsOpen(true);
          sessionStorage.setItem("lollipop_ad_poster_seen", "true");
        }, 1500);
        return () => clearTimeout(timer);
      }
    } catch {
      // Fallback if sessionStorage is inaccessible
    }
  }, [pathname]);

  const handleClose = useCallback(() => {
    setIsClosing(true);
    setTimeout(() => {
      setIsOpen(false);
      setIsClosing(false);
    }, 250);
  }, []);

  const handlePosterClick = useCallback(() => {
    setIsClosing(true);
    setTimeout(() => {
      setIsOpen(false);
      setIsClosing(false);
      router.push("/cakes?offer=1kg-half-kg");
    }, 200);
  }, [router]);

  // Listen for Escape key
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, handleClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="1Kg + 1/2Kg Free Special Offer Poster"
      className={`fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 md:p-8 transition-all duration-300 ${
        isClosing ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      {/* Celebration Cracker & Confetti Animation Canvas */}
      <CelebrationCanvas />

      {/* Backdrop overlay */}
      <div
        onClick={handleClose}
        className={`absolute inset-0 bg-black/75 backdrop-blur-sm transition-opacity duration-300 ${
          isClosing ? "opacity-0" : "opacity-100"
        }`}
      />

      {/* Modal Poster Container - Properly sized card with thick dark pink framing border (no glow) */}
      <div
        className={`relative z-10 w-[82vw] max-w-[310px] xs:max-w-[330px] aspect-[682/1024] max-h-[78vh] sm:w-[82vw] sm:max-w-lg md:max-w-xl sm:aspect-[1024/682] sm:max-h-[75vh] border-4 sm:border-[5px] border-[#962854] rounded-xl sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col transition-all duration-300 ${
          isClosing
            ? "scale-95 opacity-0 translate-y-4"
            : "popup-ad-animate"
        }`}
      >
        {/* Floating Close Button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleClose();
          }}
          aria-label="Close offer announcement"
          className="absolute top-2 right-2 sm:top-3 sm:right-3 z-30 w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-black/60 hover:bg-[#962854] text-white flex items-center justify-center backdrop-blur-md shadow-lg border border-white/30 hover:scale-110 active:scale-95 transition-all duration-200 cursor-pointer group"
        >
          <span className="material-symbols-outlined text-base sm:text-lg font-bold group-hover:rotate-90 transition-transform duration-200">
            close
          </span>
        </button>

        {/* Poster Image - Sharp borders, edge-to-edge inside frame, bright crisp image, 100% clickable */}
        <div
          onClick={handlePosterClick}
          className="relative cursor-pointer group w-full h-full block select-none bg-[#FAF5F0]"
          title="Click to explore 1Kg + 1/2Kg Free Cakes!"
        >
          <picture className="w-full h-full block">
            {/* Desktop Landscape Poster */}
            <source
              media="(min-width: 640px)"
              srcSet="/images/offers/offer-poster-landscape.jpg"
            />
            {/* Mobile Portrait Poster */}
            <img
              src="/images/offers/offer-poster-portrait.jpg"
              alt="1Kg + 1/2Kg Free Special Offer - Lollipop The Cake Shop"
              className="w-full h-full object-cover block mx-auto brightness-[1.03] contrast-[1.02] transition-transform duration-500 group-hover:scale-[1.015]"
              loading="eager"
              decoding="async"
            />
          </picture>

          {/* Subtle hover gleam effect */}
          <div className="absolute inset-0 bg-[#962854]/0 group-hover:bg-[#962854]/5 transition-colors duration-300 pointer-events-none" />
        </div>
      </div>
    </div>
  );
}
