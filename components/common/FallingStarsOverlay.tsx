"use client";

import type { CSSProperties } from "react";
import { usePathname } from "next/navigation";

interface StarParticle {
  left: string;
  size: number;
  duration: string;
  delay: string;
  drift: string;
  opacity: number;
  color: string;
  kind: "star" | "dot";
}

const PARTICLES: StarParticle[] = [
  { left: "4%", size: 10, duration: "11s", delay: "-2s", drift: "16px", opacity: 0.65, color: "#F5B82E", kind: "star" },
  { left: "9%", size: 5, duration: "14s", delay: "-7s", drift: "-14px", opacity: 0.5, color: "#EB3A7E", kind: "dot" },
  { left: "14%", size: 9, duration: "12.5s", delay: "-4s", drift: "20px", opacity: 0.6, color: "#F5B82E", kind: "star" },
  { left: "19%", size: 4, duration: "10s", delay: "-9s", drift: "-12px", opacity: 0.45, color: "#FF85B3", kind: "dot" },
  { left: "24%", size: 11, duration: "15s", delay: "-1s", drift: "18px", opacity: 0.55, color: "#F5B82E", kind: "star" },
  { left: "30%", size: 5, duration: "11.5s", delay: "-5s", drift: "-16px", opacity: 0.5, color: "#EB3A7E", kind: "dot" },
  { left: "35%", size: 8, duration: "13s", delay: "-10s", drift: "14px", opacity: 0.65, color: "#F5B82E", kind: "star" },
  { left: "41%", size: 4, duration: "9.5s", delay: "-3s", drift: "-10px", opacity: 0.45, color: "#FF85B3", kind: "dot" },
  { left: "46%", size: 10, duration: "14.5s", delay: "-8s", drift: "22px", opacity: 0.6, color: "#F5B82E", kind: "star" },
  { left: "52%", size: 5, duration: "12s", delay: "-6s", drift: "-15px", opacity: 0.5, color: "#EB3A7E", kind: "dot" },
  { left: "58%", size: 9, duration: "10.5s", delay: "-1s", drift: "16px", opacity: 0.65, color: "#F5B82E", kind: "star" },
  { left: "63%", size: 4, duration: "13.5s", delay: "-11s", drift: "-14px", opacity: 0.45, color: "#FF85B3", kind: "dot" },
  { left: "69%", size: 11, duration: "15.5s", delay: "-4s", drift: "18px", opacity: 0.55, color: "#F5B82E", kind: "star" },
  { left: "74%", size: 5, duration: "11s", delay: "-9s", drift: "-18px", opacity: 0.5, color: "#EB3A7E", kind: "dot" },
  { left: "79%", size: 9, duration: "12.5s", delay: "-2s", drift: "15px", opacity: 0.65, color: "#F5B82E", kind: "star" },
  { left: "84%", size: 4, duration: "10s", delay: "-7s", drift: "-12px", opacity: 0.45, color: "#FF85B3", kind: "dot" },
  { left: "89%", size: 10, duration: "14s", delay: "-5s", drift: "20px", opacity: 0.6, color: "#F5B82E", kind: "star" },
  { left: "94%", size: 5, duration: "12s", delay: "-8s", drift: "-14px", opacity: 0.5, color: "#EB3A7E", kind: "dot" },
  { left: "12%", size: 8, duration: "16s", delay: "-12s", drift: "14px", opacity: 0.55, color: "#FF85B3", kind: "star" },
  { left: "38%", size: 8, duration: "15s", delay: "-13s", drift: "-16px", opacity: 0.55, color: "#EB3A7E", kind: "star" },
  { left: "66%", size: 8, duration: "14s", delay: "-10s", drift: "12px", opacity: 0.55, color: "#FF85B3", kind: "star" },
  { left: "91%", size: 9, duration: "13s", delay: "-3s", drift: "-16px", opacity: 0.6, color: "#F5B82E", kind: "star" },
];

export default function FallingStarsOverlay() {
  const pathname = usePathname();

  if (pathname?.startsWith("/admin") || pathname?.startsWith("/delivery")) {
    return null;
  }

  return (
    <div
      className="pointer-events-none fixed inset-0 z-40 overflow-hidden"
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

        return (
          <span key={idx} className="falling-star-item" style={style}>
            {p.kind === "star" ? (
              <svg viewBox="0 0 24 24" fill="none" className="w-full h-full">
                <path
                  d="M12 1C13.2 8.2 15.8 10.8 23 12C15.8 13.2 13.2 15.8 12 23C10.8 15.8 8.2 13.2 1 12C8.2 10.8 10.8 8.2 12 1Z"
                  fill={p.color}
                />
              </svg>
            ) : (
              <span
                className="block w-full h-full rounded-full"
                style={{ backgroundColor: p.color }}
              />
            )}
          </span>
        );
      })}
    </div>
  );
}
