"use client";

import type { CSSProperties } from "react";
import { usePathname } from "next/navigation";

interface FestiveParticle {
  left: string;
  size: number;
  duration: string;
  delay: string;
  drift: string;
  opacity: number;
  color: string;
  kind: "snowflake" | "snowdot" | "star";
}

const PARTICLES: FestiveParticle[] = [
  // White Snowflakes & Soft Glowing Snow Dots (visible on light & dark sections)
  { left: "2%", size: 12, duration: "11s", delay: "-1s", drift: "18px", opacity: 0.9, color: "#FFFFFF", kind: "snowflake" },
  { left: "5%", size: 6, duration: "13s", delay: "-6s", drift: "-14px", opacity: 0.85, color: "#FFFFFF", kind: "snowdot" },
  { left: "8%", size: 8, duration: "12s", delay: "-3s", drift: "16px", opacity: 0.88, color: "#E11D48", kind: "star" }, // Christmas Red Star
  { left: "11%", size: 7, duration: "10.5s", delay: "-8s", drift: "-12px", opacity: 0.85, color: "#FFFFFF", kind: "snowdot" },
  { left: "14%", size: 13, duration: "14.5s", delay: "-4s", drift: "20px", opacity: 0.9, color: "#FFFFFF", kind: "snowflake" },
  { left: "17%", size: 8, duration: "11.5s", delay: "-9s", drift: "-16px", opacity: 0.88, color: "#16A34A", kind: "star" }, // Christmas Green Star
  { left: "20%", size: 6, duration: "9.5s", delay: "-2s", drift: "14px", opacity: 0.85, color: "#FFFFFF", kind: "snowdot" },
  { left: "23%", size: 8, duration: "15s", delay: "-7s", drift: "-18px", opacity: 0.9, color: "#F5B82E", kind: "star" }, // Yellow Star
  { left: "26%", size: 12, duration: "12.5s", delay: "-5s", drift: "16px", opacity: 0.9, color: "#FFFFFF", kind: "snowflake" },
  { left: "29%", size: 6, duration: "11s", delay: "-10s", drift: "-12px", opacity: 0.85, color: "#FFFFFF", kind: "snowdot" },
  { left: "32%", size: 8, duration: "13.5s", delay: "-1s", drift: "18px", opacity: 0.9, color: "#FACC15", kind: "star" }, // Yellow Star
  { left: "35%", size: 7, duration: "10s", delay: "-6s", drift: "-14px", opacity: 0.85, color: "#FFFFFF", kind: "snowdot" },
  { left: "38%", size: 14, duration: "16s", delay: "-11s", drift: "22px", opacity: 0.9, color: "#FFFFFF", kind: "snowflake" },
  { left: "41%", size: 8, duration: "12s", delay: "-3s", drift: "-15px", opacity: 0.88, color: "#E11D48", kind: "star" }, // Christmas Red Star
  { left: "44%", size: 6, duration: "14s", delay: "-8s", drift: "12px", opacity: 0.85, color: "#FFFFFF", kind: "snowdot" },
  { left: "47%", size: 11, duration: "11.5s", delay: "-4s", drift: "-16px", opacity: 0.9, color: "#FFFFFF", kind: "snowflake" },
  { left: "50%", size: 8, duration: "13s", delay: "-9s", drift: "16px", opacity: 0.9, color: "#FACC15", kind: "star" }, // Yellow Star
  { left: "53%", size: 7, duration: "10.5s", delay: "-2s", drift: "-14px", opacity: 0.85, color: "#FFFFFF", kind: "snowdot" },
  { left: "56%", size: 13, duration: "15.5s", delay: "-7s", drift: "20px", opacity: 0.9, color: "#FFFFFF", kind: "snowflake" },
  { left: "59%", size: 9, duration: "12.5s", delay: "-5s", drift: "-18px", opacity: 0.78, color: "#16A34A", kind: "star" }, // Christmas Green Star
  { left: "62%", size: 6, duration: "11s", delay: "-10s", drift: "14px", opacity: 0.85, color: "#FFFFFF", kind: "snowdot" },
  { left: "65%", size: 10, duration: "14s", delay: "-1s", drift: "-16px", opacity: 0.8, color: "#EB3A7E", kind: "star" }, // Festive Rose Star
  { left: "68%", size: 12, duration: "12s", delay: "-6s", drift: "18px", opacity: 0.9, color: "#FFFFFF", kind: "snowflake" },
  { left: "71%", size: 7, duration: "10s", delay: "-11s", drift: "-12px", opacity: 0.85, color: "#FFFFFF", kind: "snowdot" },
  { left: "74%", size: 8, duration: "13.5s", delay: "-3s", drift: "16px", opacity: 0.9, color: "#FACC15", kind: "star" }, // Yellow Star
  { left: "77%", size: 6, duration: "14.5s", delay: "-8s", drift: "-14px", opacity: 0.85, color: "#FFFFFF", kind: "snowdot" },
  { left: "80%", size: 13, duration: "11.5s", delay: "-4s", drift: "20px", opacity: 0.9, color: "#FFFFFF", kind: "snowflake" },
  { left: "83%", size: 8, duration: "13s", delay: "-9s", drift: "-18px", opacity: 0.88, color: "#E11D48", kind: "star" }, // Christmas Red Star
  { left: "86%", size: 7, duration: "10.5s", delay: "-2s", drift: "12px", opacity: 0.85, color: "#FFFFFF", kind: "snowdot" },
  { left: "89%", size: 12, duration: "15s", delay: "-7s", drift: "-16px", opacity: 0.9, color: "#FFFFFF", kind: "snowflake" },
  { left: "92%", size: 8, duration: "12s", delay: "-5s", drift: "15px", opacity: 0.9, color: "#F5B82E", kind: "star" }, // Yellow Star
  { left: "95%", size: 6, duration: "11s", delay: "-10s", drift: "-14px", opacity: 0.85, color: "#FFFFFF", kind: "snowdot" },
  { left: "97%", size: 8, duration: "13.5s", delay: "-3s", drift: "-16px", opacity: 0.88, color: "#16A34A", kind: "star" }, // Christmas Green Star
];

export default function FallingStarsOverlay() {
  const pathname = usePathname();

  if (pathname?.startsWith("/admin") || pathname?.startsWith("/delivery")) {
    return null;
  }

  return (
    <div
      className="pointer-events-none select-none fixed inset-0 z-40 overflow-hidden"
      aria-hidden="true"
    >
      {PARTICLES.map((p, idx) => {
        const style = {
          left: p.left,
          width: `${p.size}px`,
          height: `${p.size}px`,
          animationDuration: p.duration,
          animationDelay: p.delay,
          "--star-drift": p.drift,
          "--star-opacity": String(p.opacity),
        } as CSSProperties;

        const mobileHide = idx % 3 === 1 ? "hidden sm:block" : "";
        return (
          <span key={idx} className={`falling-star-item ${mobileHide}`} style={style}>
            {p.kind === "snowflake" ? (
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="w-full h-full drop-shadow-[0_1px_3px_rgba(235,58,126,0.28)]"
              >
                <path
                  d="M12 2V22M2 12H22M4.93 4.93L19.07 19.07M19.07 4.93L4.93 19.07"
                  stroke={p.color}
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <circle cx="12" cy="12" r="2.2" fill={p.color} />
              </svg>
            ) : p.kind === "star" ? (
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="w-full h-full drop-shadow-[0_1px_2px_rgba(0,0,0,0.12)]"
              >
                <path
                  d="M12 1C13.2 8.2 15.8 10.8 23 12C15.8 13.2 13.2 15.8 12 23C10.8 15.8 8.2 13.2 1 12C8.2 10.8 10.8 8.2 12 1Z"
                  fill={p.color}
                />
              </svg>
            ) : (
              <span
                className="block w-full h-full rounded-full shadow-[0_0_6px_rgba(255,255,255,0.95),0_1px_3px_rgba(235,58,126,0.22)]"
                style={{ backgroundColor: p.color }}
              />
            )}
          </span>
        );
      })}
    </div>
  );
}
