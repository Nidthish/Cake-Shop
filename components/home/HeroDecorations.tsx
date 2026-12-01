export const DoodleHeart = ({ className = "w-6 h-6", filled = false }: { className?: string; filled?: boolean }) => (
  <svg viewBox="0 0 36 34" fill="none" className={className} aria-hidden="true">
    <path
      d="M18 30.5C18 30.5 4.5 21.8 3.2 12.2C2.3 5.8 7.8 2 13.1 3.6C15.8 4.4 17.4 6.8 18 8.7C18.6 6.8 20.2 4.4 22.9 3.6C28.2 2 33.7 5.8 32.8 12.2C31.5 21.8 18 30.5 18 30.5Z"
      fill={filled ? "#EB3A7E" : "none"}
      stroke="#EB3A7E"
      strokeWidth="2.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const SparkleStar = ({ className = "w-6 h-6" }: { className?: string }) => (
  <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
    <path
      d="M16 1C17.5 10.5 21.5 14.5 31 16C21.5 17.5 17.5 21.5 16 31C14.5 21.5 10.5 17.5 1 16C10.5 14.5 14.5 10.5 16 1Z"
      fill="#F9C74F"
    />
  </svg>
);

export const BurstDashes = ({ className = "w-9 h-9", flip = false }: { className?: string; flip?: boolean }) => (
  <svg
    viewBox="0 0 42 42"
    fill="none"
    className={`${className} ${flip ? "-scale-x-100" : ""}`}
    aria-hidden="true"
  >
    <path d="M8 20L10 6" stroke="#EB3A7E" strokeWidth="4.2" strokeLinecap="round" />
    <path d="M18 24L27 11" stroke="#EB3A7E" strokeWidth="4.2" strokeLinecap="round" />
    <path d="M24 33L37 28" stroke="#EB3A7E" strokeWidth="4.2" strokeLinecap="round" />
  </svg>
);

export const MiniCupcakeIcon = ({ className = "w-8 h-8" }: { className?: string }) => (
  <svg viewBox="0 0 44 44" fill="none" className={className} aria-hidden="true">
    <path
      d="M11 24H33L30 38C29.7 39.2 28.7 40 27.5 40H16.5C15.3 40 14.3 39.2 14 38L11 24Z"
      fill="#FCE7D6"
      stroke="#5A2720"
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
    <path d="M17 24L18.2 39.5M22 24V40M27 24L25.8 39.5" stroke="#D7A78A" strokeWidth="1.6" />
    <path
      d="M9 24C7.5 24 7 21.2 9.2 19.6C9.5 15.5 13 13 16.5 13C18 10.5 26 10.5 27.5 13C31 13 34.5 15.5 34.8 19.6C37 21.2 36.5 24 35 24H9Z"
      fill="#FF9CC2"
      stroke="#5A2720"
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
    <circle cx="22" cy="9.5" r="3.6" fill="#EB3A7E" stroke="#5A2720" strokeWidth="1.8" />
    <path d="M22.5 6.2C23.5 3.8 25.5 3 27 3.5" stroke="#5A2720" strokeWidth="1.8" strokeLinecap="round" />
    <circle cx="15" cy="19" r="1.2" fill="#FFF8F3" />
    <circle cx="22" cy="17.5" r="1.2" fill="#F9C74F" />
    <circle cx="29" cy="19.5" r="1.2" fill="#EB3A7E" />
  </svg>
);

export const MiniStarIcon = ({ className = "w-8 h-8" }: { className?: string }) => (
  <svg viewBox="0 0 44 44" fill="none" className={className} aria-hidden="true">
    <path
      d="M22 4.5L27.3 15.2L39.2 16.9L30.6 25.3L32.6 37.1L22 31.5L11.4 37.1L13.4 25.3L4.8 16.9L16.7 15.2L22 4.5Z"
      fill="#F9C74F"
      stroke="#5A2720"
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
    <path d="M22 9.5L25 15.5" stroke="#FFF7D6" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

export const MiniClockIcon = ({ className = "w-8 h-8" }: { className?: string }) => (
  <svg viewBox="0 0 44 44" fill="none" className={className} aria-hidden="true">
    <circle cx="22" cy="22" r="16.5" fill="#FDE4B8" stroke="#5A2720" strokeWidth="2.3" />
    <circle cx="22" cy="22" r="13" fill="#FFF8F3" />
    <path d="M22 12V22L28.5 25.5" stroke="#5A2720" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="22" cy="22" r="2" fill="#EB3A7E" />
    <circle cx="22" cy="10" r="1.1" fill="#5A2720" />
    <circle cx="34" cy="22" r="1.1" fill="#5A2720" />
    <circle cx="22" cy="34" r="1.1" fill="#5A2720" />
    <circle cx="10" cy="22" r="1.1" fill="#5A2720" />
  </svg>
);

export const FrostedCupcakeArt = ({ className = "w-36 h-40" }: { className?: string }) => (
  <svg viewBox="0 0 180 200" fill="none" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="cupcakeWrapper" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="#F5B971" />
        <stop offset="35%" stopColor="#FCE0A6" />
        <stop offset="70%" stopColor="#F3B86B" />
        <stop offset="100%" stopColor="#DF9A4E" />
      </linearGradient>
      <linearGradient id="frostingGrad" x1="0.2" y1="0" x2="0.8" y2="1">
        <stop offset="0%" stopColor="#FFE0EC" />
        <stop offset="45%" stopColor="#FFA7C9" />
        <stop offset="100%" stopColor="#F178AA" />
      </linearGradient>
      <radialGradient id="cherryGrad" cx="35%" cy="30%" r="65%">
        <stop offset="0%" stopColor="#FF6B7A" />
        <stop offset="45%" stopColor="#E11D3F" />
        <stop offset="100%" stopColor="#990A24" />
      </radialGradient>
    </defs>

    <path d="M28 122L42 196H138L152 122H28Z" fill="url(#cupcakeWrapper)" />
    {[42, 56, 70, 84, 98, 112, 126, 138].map((x, idx) => (
      <path
        key={idx}
        d={`M${x} 123L${x + (90 - x) * 0.16} 196`}
        stroke="#D48B3E"
        strokeWidth="2.5"
        strokeOpacity="0.45"
      />
    ))}
    <ellipse cx="90" cy="122" rx="64" ry="15" fill="#C9733C" />
    <ellipse cx="90" cy="119" rx="61" ry="12" fill="#DE894E" />

    <path
      d="M25 110C22 92 42 84 62 84H118C138 84 158 92 155 110C152 124 130 128 90 128C50 128 28 124 25 110Z"
      fill="url(#frostingGrad)"
    />
    <path
      d="M36 108C58 117 122 117 144 108"
      stroke="#E6699C"
      strokeWidth="3"
      strokeLinecap="round"
      strokeOpacity="0.45"
    />

    <path
      d="M38 89C35 72 52 63 72 62H108C128 63 145 72 142 89C139 102 120 105 90 105C60 105 41 102 38 89Z"
      fill="url(#frostingGrad)"
    />
    <path
      d="M48 86C68 95 112 95 132 86"
      stroke="#E6699C"
      strokeWidth="2.8"
      strokeLinecap="round"
      strokeOpacity="0.4"
    />

    <path
      d="M54 68C52 52 70 38 90 36C110 38 128 52 126 68C123 78 108 82 90 82C72 82 57 78 54 68Z"
      fill="url(#frostingGrad)"
    />
    <path d="M64 56C72 48 84 46 94 48" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" strokeOpacity="0.7" />
    <path d="M48 79C60 73 74 72 86 73" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" strokeOpacity="0.65" />

    <rect x="52" y="96" width="8" height="3.2" rx="1.6" transform="rotate(-24 52 96)" fill="#F9C74F" />
    <rect x="74" y="108" width="8" height="3.2" rx="1.6" transform="rotate(18 74 108)" fill="#EB3A7E" />
    <rect x="115" y="94" width="8" height="3.2" rx="1.6" transform="rotate(32 115 94)" fill="#7AD7F0" />
    <rect x="128" y="108" width="7.5" height="3.2" rx="1.6" transform="rotate(-15 128 108)" fill="#F9C74F" />
    <rect x="68" y="75" width="7.5" height="3.2" rx="1.6" transform="rotate(28 68 75)" fill="#FF6B9D" />
    <rect x="108" y="73" width="7.5" height="3.2" rx="1.6" transform="rotate(-28 108 73)" fill="#96E6B3" />
    <circle cx="96" cy="95" r="2.6" fill="#FFFFFF" />
    <circle cx="44" cy="108" r="2.4" fill="#EB3A7E" />

    <path d="M93 26C95 14 108 6 122 10" stroke="#4D8B31" strokeWidth="3.5" strokeLinecap="round" />
    <path d="M107 12C113 5 123 6 126 11C120 15 112 15 107 12Z" fill="#6AB04C" />
    <circle cx="92" cy="36" r="17" fill="url(#cherryGrad)" />
    <ellipse cx="86" cy="30" rx="5.5" ry="3.2" transform="rotate(-30 86 30)" fill="#FFFFFF" fillOpacity="0.65" />
  </svg>
);

export const HeroBackgroundLayers = ({ subtle = false }: { subtle?: boolean }) => {
  return (
    <div
      className={`pointer-events-none select-none fixed inset-0 overflow-hidden z-0 transform-gpu ${
        subtle ? "opacity-80" : ""
      }`}
      aria-hidden="true"
    >
      {/* Top-Left Pastel Pink Organic Cloud Corner */}
      <svg
        viewBox="0 0 420 260"
        fill="none"
        className="absolute top-0 left-0 w-44 sm:w-80 lg:w-[400px] opacity-90"
      >
        <path
          d="M0 0H400C360 40 310 68 250 72C195 76 160 115 115 148C78 175 38 190 0 225V0Z"
          fill="#FFD6E6"
        />
        <path
          d="M0 0H320C285 30 245 48 195 54C145 60 110 92 72 118C44 138 18 148 0 165V0Z"
          fill="#FFC4DC"
          fillOpacity="0.65"
        />
      </svg>

      {/* Top-Right Pastel Pink Organic Cloud Corner */}
      <svg
        viewBox="0 0 360 220"
        fill="none"
        className="absolute top-0 right-0 w-36 sm:w-64 lg:w-80 opacity-85"
      >
        <path
          d="M360 0H40C85 32 140 42 195 62C248 82 292 128 360 165V0Z"
          fill="#FFD6E6"
        />
      </svg>

      {/* Bottom 3-Layer Overlapping Pastel Pink Wavy Ribbons */}
      <div className="absolute bottom-0 left-0 right-0 w-full leading-none">
        <svg
          viewBox="0 0 1440 160"
          fill="none"
          preserveAspectRatio="none"
          className="w-full h-20 sm:h-32 lg:h-36"
        >
          <path
            d="M0 95C130 45 260 50 390 88C520 125 660 58 800 68C940 78 1060 122 1200 84C1310 56 1390 52 1440 66V160H0V95Z"
            fill="#FFD6E6"
          />
          <path
            d="M0 118C150 76 290 124 440 106C590 88 710 74 870 108C1030 142 1160 82 1310 96C1375 102 1415 112 1440 118V160H0V118Z"
            fill="#FFC4DC"
          />
          <path
            d="M0 136C170 112 320 148 490 132C660 116 790 108 950 132C1110 156 1260 118 1440 134V160H0V136Z"
            fill="#FFB0D0"
          />
        </svg>
      </div>

      {/* Scattered Floating Doodle Hearts & Golden Sparkles */}
      <SparkleStar className="absolute top-24 left-2.5 sm:top-28 sm:left-4 lg:top-36 lg:left-7 w-4 h-4 sm:w-5 sm:h-5 lg:w-6 lg:h-6 animate-float-slow opacity-90" />
      <DoodleHeart className="hidden lg:block absolute top-[26%] left-[50%] w-6 h-6 animate-float-med -rotate-12 opacity-85" />
      <SparkleStar className="hidden lg:block absolute top-[38%] left-[48%] w-5 h-5 animate-float-fast opacity-85" />
      <DoodleHeart className="hidden lg:block absolute bottom-24 left-[47%] w-6 h-6 animate-float-slow rotate-12 opacity-85" />
      <SparkleStar className="absolute top-40 right-2.5 sm:top-48 sm:right-4 lg:top-[32%] lg:right-8 w-4 h-4 sm:w-6 sm:h-6 animate-float-med opacity-90" />
      <DoodleHeart className="hidden lg:block absolute bottom-28 right-8 w-6 h-6 animate-float-fast -rotate-12 opacity-85" />

      {/* Illustrated Frosted Cupcake (Home page hero only) */}
      {!subtle && (
        <div className="hidden lg:block absolute bottom-0 left-2 xl:left-4 z-10">
          <FrostedCupcakeArt className="w-28 h-32 xl:w-32 xl:h-36 animate-float-slow" />
        </div>
      )}
    </div>
  );
};
