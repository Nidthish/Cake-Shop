import type { Metadata } from "next";
import Link from "next/link";
import { getDbProducts, getProductsByCategory } from "@/lib/products";
import HomeCategoryCard from "@/components/home/HomeCategoryCard";
import CelebrationCardLink from "@/components/home/CelebrationCardLink";
import ScrollReveal from "@/components/common/ScrollReveal";
import {
  BurstDashes,
  DoodleHeart,
  HeroBackgroundLayers,
  MiniClockIcon,
  MiniCupcakeIcon,
  MiniStarIcon,
} from "@/components/home/HeroDecorations";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Lollipop Cake Shop",
  description:
    "Order fresh cakes, birthday cakes, customized cakes, bento cakes, dry cakes and snacks online from Lollipop Cake Shop in Trichy. Handcrafted fresh daily with same-day delivery across Tiruchirappalli.",
  alternates: {
    canonical: SITE_URL,
  },
  keywords: [
    "Lollipop Cake Shop",
    "Lollipop Cake Shop Trichy",
    "Trichy Lollipop The Cake Shop",
    "Lollipop The Cake Shop",
    "Lollipop cakes",
    "Lollipop bakery Trichy",
    "best cake shop in Trichy",
    "fresh cakes in Trichy",
    "online cake shop in Trichy",
    "cake delivery in Trichy",
    "fast cake delivery in Trichy",
    "birthday cakes in Trichy",
    "customized cakes in Trichy",
    "chocolate cake in Trichy",
    "wedding cakes in Trichy",
    "bento cakes in Trichy",
    "dry cakes in Trichy",
    "snacks in Trichy",
    "cake shop Townhall Trichy",
    "cake shop Sanjeevi Nagar Trichy",
    "cake shop Andar Veedhi Trichy",
  ],
  openGraph: {
    title: "Lollipop Cake Shop",
    description:
      "Order fresh cakes, birthday cakes, customized cakes, bento cakes, dry cakes and snacks online from Lollipop Cake Shop in Trichy. Handcrafted fresh daily with same-day delivery across Tiruchirappalli.",
    url: SITE_URL,
    siteName: "Lollipop Cake Shop",
    locale: "en_IN",
    type: "website",
  },
};

const OCCASIONS = [
  {
    id: "first-birthday",
    badge: "Milestone",
    title: "1st Birthday\nSmash",
    tagline: "Pure & Low Sugar",
    desc: "Crafted tenderly with organic, low-sugar ingredients perfect for baby's first celebration.",
    image: "/images/celebration_opt/1st_birthdaycake.png",
    href: "/first-birthday",
    iconType: "cake",
    doodle: null,
    doodleClass: "",
    isPrimary: true,
    archClass: "right-0 top-3 sm:top-4 bottom-0 w-[52%] sm:w-[50%] bg-[#FAF0EB] rounded-tl-full rounded-tr-[28px] rounded-br-[28px]",
  },
  {
    id: "wedding",
    badge: "Luxury",
    title: "Wedding\nCenterpieces",
    tagline: "Multi-tiered Luxury",
    desc: "Bespoke tier architecture decorated with edible gold leaf and delicate sugar flowers.",
    image: "/images/celebration_opt/weddingcake.png",
    href: "/wedding-cakes",
    iconType: "rings",
    doodle: null,
    doodleClass: "",
    isPrimary: false,
    archClass: "right-0 top-3 sm:top-4 bottom-0 w-[52%] sm:w-[50%] bg-[#F6ECE4] rounded-tl-full rounded-tr-[28px] rounded-br-[28px]",
  },
  {
    id: "custom",
    badge: "Personalized",
    title: "Custom 3D\nStudio",
    tagline: "Bespoke Custom Design",
    desc: "You imagine it, our master bakers bring your dream cake concept to sweet reality.",
    image: "/images/celebration_opt/customizecake.png",
    href: "/custom-cake",
    iconType: "cake",
    doodle: null,
    doodleClass: "",
    isPrimary: false,
    archClass: "right-0 top-3 sm:top-4 bottom-0 w-[52%] sm:w-[50%] bg-[#FAF0EB] rounded-tl-full rounded-tr-[28px] rounded-br-[28px]",
  },
  {
    id: "bento",
    badge: "Trending",
    title: "Korean Bento\nBox",
    tagline: "Cute 300g Mini Treats",
    desc: "Adorable mini cakes packed in eco-friendly minimalist bento boxes with wooden cutlery.",
    image: "/images/celebration_opt/betocake.png",
    href: "/bento-cake",
    iconType: "gift",
    doodle: "heart",
    doodleClass: "right-4 sm:right-5 top-4 sm:top-5",
    isPrimary: false,
    archClass: "right-0 top-3 sm:top-4 bottom-0 w-[52%] sm:w-[50%] bg-[#F8EFE7] rounded-tl-full rounded-tr-[28px] rounded-br-[28px]",
  },
];

const CATEGORY_SHOWCASES = [
  {
    id: "cakes",
    slug: "cakes",
    title: "Normal Cakes",
    subtitle: "A SLICE OF SWEET MEMORIES",
    desc: "Classic flavours, baked for every sweet moment.",
    cta: "EXPLORE THE CLASSICS →",
    href: "/cakes",
  },
  {
    id: "first-birthday",
    slug: "first-birthday",
    title: "1st Birthday Cakes",
    subtitle: "A WISH FOR THEIR FIRST",
    desc: "Magical cakes for their very first celebration.",
    cta: "MAKE A WISH →",
    href: "/first-birthday",
  },
  {
    id: "wedding-cakes",
    slug: "wedding-cakes",
    title: "Wedding Cakes",
    subtitle: "LOVE, LAYER BY LAYER",
    desc: "Elegant creations for your forever moment.",
    cta: "EXPLORE THE COLLECTION →",
    href: "/wedding-cakes",
  },
  {
    id: "bento-cake",
    slug: "bento-cake",
    title: "Bento Cakes",
    subtitle: "LITTLE CAKES, BIG LOVE",
    desc: "Tiny treats made for the moments that matter.",
    cta: "DISCOVER LITTLE DELIGHTS →",
    href: "/bento-cake",
  },
  {
    id: "snacks",
    slug: "snacks",
    title: "Snacks & Pastries",
    subtitle: "LITTLE BITES OF HAPPINESS",
    desc: "Freshly baked delights for every little craving.",
    cta: "EXPLORE THE BAKES →",
    href: "/snacks",
  },
  {
    id: "custom-cake",
    slug: "cakes", // fallback catalog products
    title: "Customised Cakes",
    subtitle: "MADE FROM YOUR IMAGINATION",
    desc: "You imagine it. We turn it into cake.",
    cta: "CREATE YOUR DREAM CAKE →",
    href: "/custom-cake",
  },
];

const REVIEWS = [
  {
    name: "Shirly Joeshirly",
    location: "",
    rating: 4.5,
    text: "Ordered for my daughter’s birthday. Loved their service, on-time delivery and the cake was fantastic. The taste was really awesome. My kid and whole family enjoyed the flavour and finishing of the cake.",
    initial: "S",
  },
  {
    name: "Hajira Jagan",
    location: "",
    rating: 5,
    text: "The strawberry pinata choco truffle cake was very tasty and worth the amount. Comfortable payment option and correct-time delivery.",
    initial: "H",
  },
  {
    name: "Christelle Mendoza",
    location: "Philippines",
    rating: 4.5,
    text: "Pastry is very tasty and service is recommendable. I’m ordering all the way from Philippines for my father-in-law. Special thanks to Guru.",
    initial: "C",
  },
  {
    name: "Ramya",
    location: "",
    rating: 5,
    text: "Their food is not only tasty, but the staff is also incredibly friendly and welcoming. I was blown away by the good quantity of food they offer.",
    initial: "R",
  },
];

export default async function HomePage() {
  const allProducts = await getDbProducts();

  return (
    <div className="relative overflow-x-clip min-h-screen bg-[#FFF8F3]">
      <HeroBackgroundLayers />
      <div className="relative z-10">
      {/* ───────────────────────────────────────────────────────────────
         1. HERO SECTION
         ─────────────────────────────────────────────────────────────── */}
      <section
        id="hero-section"
        className="relative bg-transparent -mt-[76px] sm:-mt-[82px] pt-[88px] sm:pt-[96px] pb-8 sm:pb-10 lg:pb-14 lg:min-h-[100vh] lg:flex lg:flex-col lg:justify-center overflow-hidden"
      >

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-8 xl:gap-12 items-center w-full">
          {/* Hero Left Content */}
          <div className="flex flex-col items-center lg:items-start text-center lg:text-left space-y-5 lg:space-y-6 z-10">
            <div className="relative inline-block">
              <BurstDashes className="absolute -top-5 -right-5 sm:-right-8 w-8 h-8 sm:w-10 sm:h-10 animate-float-fast" />

              <h1 className="font-display text-3xl sm:text-5xl lg:text-[48px] xl:text-[54px] font-semibold text-[#5A2720] leading-[1.08] tracking-tight">
                <span className="sr-only">LollipopCakeShop — </span>
                <span className="block -rotate-1 origin-center">Sweet Moments.</span>
                <span className="inline-flex items-center justify-center lg:justify-start flex-wrap gap-x-2.5 mt-0.5">
                  <span className="text-[#EB3A7E] italic font-semibold -rotate-1 inline-block relative">
                    Beautifully
                    <span className="hidden lg:block absolute -bottom-1 left-2 right-1 h-1.5 rounded-full bg-[#FF7EB3]/70" />
                  </span>
                  <span className="text-[#5A2720] inline-block">Baked.</span>
                  <DoodleHeart className="w-6 h-6 sm:w-8 sm:h-8 inline-block -mt-1 rotate-6 animate-float-med" />
                </span>
              </h1>
            </div>

            <p className="text-sm sm:text-base lg:text-[17px] text-[#5A2720]/85 font-medium max-w-md lg:max-w-[460px] leading-relaxed mx-auto lg:mx-0">
              Handcrafted cakes in Trichy, baked fresh daily to make every celebration unforgettable.{" "}
              <span className="text-[#EB3A7E] inline-block">♡</span>
            </p>

            {/* CTA Buttons */}
            <div className="relative flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3 sm:gap-4 w-full max-w-[310px] sm:max-w-none pt-1">
              <BurstDashes
                flip
                className="hidden lg:block absolute -left-11 -top-4 w-9 h-9 animate-float-slow"
              />

              <Link
                href="/cakes"
                className="w-full sm:w-auto min-w-[200px] px-7 py-3.5 rounded-full bg-gradient-to-b from-[#F85E9B] via-[#EB3A7E] to-[#D41F65] text-white font-bold text-sm sm:text-base shadow-[0_8px_22px_rgba(235,58,126,0.38)] hover:shadow-[0_12px_26px_rgba(235,58,126,0.48)] hover:-translate-y-0.5 active:translate-y-0 transition-all flex items-center justify-center gap-2 group"
              >
                <span>View Our Cakes</span>
                <span className="material-symbols-outlined text-base group-hover:translate-x-1 transition-transform">
                  arrow_forward
                </span>
              </Link>

              <Link
                href="/custom-cake"
                className="w-full sm:w-auto min-w-[190px] px-7 py-3.5 rounded-full bg-[#FFF9F5]/95 border-2 border-[#EB3A7E] text-[#EB3A7E] font-bold text-sm sm:text-base shadow-sm hover:bg-[#EB3A7E] hover:text-white hover:-translate-y-0.5 active:translate-y-0 transition-all flex items-center justify-center gap-2 group"
              >
                <span>Custom Cake</span>
                <span className="material-symbols-outlined text-base group-hover:translate-x-1 transition-transform">
                  arrow_forward
                </span>
              </Link>
            </div>

            {/* 3-Column Illustrated Stats Cards */}
            <div className="grid grid-cols-3 gap-2.5 sm:gap-4 w-full max-w-md lg:max-w-[500px] pt-2">
              <div className="rounded-2xl bg-[#FCECF0]/90 backdrop-blur-xs border border-white/90 shadow-[0_6px_16px_rgba(235,58,126,0.08)] px-2 sm:px-3 py-3 sm:py-3.5 flex flex-col items-center justify-center text-center hover:-translate-y-1 transition-transform duration-300">
                <div className="mb-1.5">
                  <MiniCupcakeIcon className="w-7 h-7 sm:w-8 sm:h-8" />
                </div>
                <span className="font-display font-bold text-[#5A2720] text-base sm:text-xl leading-tight">
                  10,000+
                </span>
                <span className="font-semibold text-[#5A2720]/80 text-[10.5px] sm:text-xs mt-0.5 leading-tight">
                  Cakes Delivered
                </span>
              </div>

              <div className="rounded-2xl bg-[#FCECF0]/90 backdrop-blur-xs border border-white/90 shadow-[0_6px_16px_rgba(235,58,126,0.08)] px-2 sm:px-3 py-3 sm:py-3.5 flex flex-col items-center justify-center text-center hover:-translate-y-1 transition-transform duration-300">
                <div className="mb-1.5">
                  <MiniStarIcon className="w-7 h-7 sm:w-8 sm:h-8" />
                </div>
                <span className="font-display font-bold text-[#5A2720] text-base sm:text-xl leading-tight inline-flex items-center gap-1">
                  4.9 <span className="text-[#F59E0B] text-sm sm:text-base">★</span>
                </span>
                <span className="font-semibold text-[#5A2720]/80 text-[10.5px] sm:text-xs mt-0.5 leading-tight">
                  Customer Rating
                </span>
              </div>

              <div className="rounded-2xl bg-[#FCECF0]/90 backdrop-blur-xs border border-white/90 shadow-[0_6px_16px_rgba(235,58,126,0.08)] px-2 sm:px-3 py-3 sm:py-3.5 flex flex-col items-center justify-center text-center hover:-translate-y-1 transition-transform duration-300">
                <div className="mb-1.5">
                  <MiniClockIcon className="w-7 h-7 sm:w-8 sm:h-8" />
                </div>
                <span className="font-display font-bold text-[#5A2720] text-base sm:text-xl leading-tight">
                  2 Hours
                </span>
                <span className="font-semibold text-[#5A2720]/80 text-[10.5px] sm:text-xs mt-0.5 leading-tight">
                  Express Delivery
                </span>
              </div>
            </div>
          </div>

          {/* Hero Right Interactive Graphic (Center Logo Animation Untouched) */}
          <div id="hero-cake-container" className="relative flex justify-center items-center py-4 lg:py-0 order-first lg:order-last">
            <div className="relative w-[280px] h-[280px] xs:w-[320px] xs:h-[320px] sm:w-[400px] sm:h-[400px] md:w-[460px] md:h-[460px] lg:w-[480px] lg:h-[480px] xl:w-[520px] xl:h-[520px] 2xl:w-[550px] 2xl:h-[550px] max-w-[88vw] max-h-[88vw] aspect-square flex items-center justify-center animate-hero-float">
              {/* 3D Glowing Ambient Aura */}
              <div className="absolute inset-4 bg-gradient-to-tr from-[#962854]/25 via-[#E6C184]/35 to-pink-300/40 rounded-full blur-3xl transform scale-105 animate-pulse" />

              {/* 3D Base Shadow */}
              <div className="absolute -bottom-4 w-3/4 h-8 bg-[#5A2720]/15 rounded-full blur-xl transform scale-x-90 animate-bounce-slow" />

              {/* Layer 1: Revolving Hot-Pink Scalloped Border Background */}
              <div
                className="absolute inset-0 w-full h-full flex items-center justify-center z-10 pointer-events-none animate-wave-border-revolve"
                style={{ transformOrigin: "center center", willChange: "transform" }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/logo_master_border_balanced.png?v=3"
                  alt="Revolving Wavy Scalloped Border Badge"
                  className="w-full h-full aspect-square object-contain drop-shadow-xl select-none scale-110"
                />
              </div>

              {/* Layer 2: Master Inner Logo Content (Centered with subtle sway) */}
              <div className="absolute inset-0 w-full h-full flex items-center justify-center z-20 pointer-events-none animate-logo-sway">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  id="hero-cake-img"
                  src="/images/logo_master_inner_balanced.png?v=3"
                  alt="Lollipop The Cake Shop Signature Logo"
                  className="w-[81%] h-[81%] aspect-square object-contain select-none cursor-pointer drop-shadow-sm transition-transform duration-300 translate-x-[1.2%] -translate-y-[0.5%]"
                />
              </div>

              {/* Floating Quality Badge 1 (Responsive on Mobile & Desktop) */}
              <div className="absolute -top-3 left-1 sm:top-2 sm:-left-2 lg:top-2 lg:-left-2 xl:top-3 xl:-left-2 z-30 glass-header px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-full border border-[#E6C184]/60 shadow-xl flex items-center animate-bounce-slow">
                <span className="text-[10px] xs:text-[11px] sm:text-xs font-bold text-[#5A2720] tracking-wide whitespace-nowrap">
                  Official Signature Badge
                </span>
              </div>

              {/* Floating Quality Badge 2 (Responsive on Mobile & Desktop) */}
              <div className="absolute -bottom-3 right-1 sm:bottom-2 sm:-right-2 lg:bottom-2 lg:-right-2 xl:bottom-3 xl:-right-2 z-30 glass-header px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-full border border-[#E6C184]/60 shadow-xl flex items-center">
                <span className="text-[10px] xs:text-[11px] sm:text-xs font-bold text-[#5A2720] tracking-wide whitespace-nowrap">
                  Freshly Baked Daily
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ───────────────────────────────────────────────────────────────
         2. CHOCOLATE DRIP TRANSITION SVG
         ─────────────────────────────────────────────────────────────── */}
      <div className="chocolate-drip-top">
        <svg viewBox="0 0 1200 120" preserveAspectRatio="none" className="w-full h-12">
          <path
            d="M0,0 C150,90 350,-40 500,45 C650,130 900,-20 1200,40 L1200,0 L0,0 Z"
            className="shape-fill"
          />
        </svg>
      </div>

      {/* ───────────────────────────────────────────────────────────────
         3. TRUST BADGES BAR
         ─────────────────────────────────────────────────────────────── */}
      <section className="bg-[#962854] text-white py-6 sm:py-8 shadow-inner">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
          <div className="flex flex-col items-center">
            <h4 className="font-bold text-xs sm:text-sm tracking-wider uppercase">100% Fresh Handcrafted Recipes</h4>
            <p className="text-[11px] text-[#FFF9F5]/80 mt-1">Fresh & Eggless Options Available</p>
          </div>
          <div className="flex flex-col items-center">
            <h4 className="font-bold text-xs sm:text-sm tracking-wider uppercase">Master Craftsmanship</h4>
            <p className="text-[11px] text-[#FFF9F5]/80 mt-1">Baked Daily by Master Chefs</p>
          </div>
          <div className="flex flex-col items-center">
            <h4 className="font-bold text-xs sm:text-sm tracking-wider uppercase">2-Hour Express Delivery</h4>
            <p className="text-[11px] text-[#FFF9F5]/80 mt-1">Fresh & Temperature Controlled</p>
          </div>
          <div className="flex flex-col items-center">
            <h4 className="font-bold text-xs sm:text-sm tracking-wider uppercase">Custom Handcrafted Designs</h4>
            <p className="text-[11px] text-[#FFF9F5]/80 mt-1">Personalized For Your Special Day</p>
          </div>
        </div>
      </section>


      {/* ───────────────────────────────────────────────────────────────
         4. CELEBRATION OCCASIONS SECTION
         ─────────────────────────────────────────────────────────────── */}
      <section className="relative z-10 py-8 sm:py-10 bg-transparent">
        <div className="w-full max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-6">
            <span className="text-[#962854] font-display italic font-semibold text-lg sm:text-xl block">
              Handcrafted For
            </span>
            <h2 className="font-display font-bold text-3xl sm:text-5xl text-[#5A2720] tracking-tight mt-1">
              Explore By Celebration
            </h2>
          </div>

          <div className="flex sm:grid overflow-x-auto sm:overflow-visible no-scrollbar scrollbar-none scroll-touch snap-x snap-mandatory sm:snap-none -mx-4 px-4 sm:mx-0 sm:px-0 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-7 lg:gap-8 xl:gap-9 pt-6 pb-8 scroll-pl-4 sm:scroll-pl-0 overscroll-x-contain">
            {OCCASIONS.map((occ) => (
              <CelebrationCardLink
                key={occ.id}
                href={occ.href}
                className="celebration-3d-wrap group relative min-h-[310px] h-[310px] w-[80vw] xs:w-[290px] max-w-[310px] min-w-[250px] sm:w-auto sm:max-w-none sm:min-w-0 shrink-0 sm:shrink snap-start block"
              >
                {/* Leaning 3D Card Body */}
                <div className="celebration-3d-card relative w-full h-full bg-white rounded-[28px] p-5 sm:p-6 border border-[#F2EAE4] flex flex-col justify-between overflow-hidden shadow-[0_16px_36px_-10px_rgba(140,80,70,0.14),0_6px_16px_-4px_rgba(70,20,30,0.06),0_1px_2px_rgba(0,0,0,0.02)]">
                  {/* Arch Backdrop */}
                  <div
                    className={`absolute pointer-events-none transition-transform duration-500 group-hover:scale-105 ${occ.archClass}`}
                  />

                  {/* Doodle accents */}
                  {occ.doodle === "heart" && (
                    <div className={`absolute pointer-events-none z-10 text-[#9A7067] ${occ.doodleClass}`}>
                      <svg className="w-6 h-6" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M6 10L9 12" />
                        <path d="M8 6L11 9" />
                        <path d="M21 9C19 6 15 7 15 10C15 7 11 6 9 9C6.5 12.8 15 22 15 22C15 22 23.5 12.8 21 9Z" transform="rotate(12 15 15)" />
                      </svg>
                    </div>
                  )}

                  {/* Ground Contact Shadow under cake base */}
                  <div
                    className="celebration-3d-shadow absolute bottom-3 sm:bottom-4 right-1 sm:right-2 w-[48%] h-3.5 rounded-full pointer-events-none"
                    style={{
                      background:
                        "radial-gradient(ellipse at center, rgba(40, 15, 25, 0.28) 0%, rgba(60, 20, 30, 0.10) 45%, transparent 72%)",
                      filter: "blur(3px)",
                    }}
                  />

                  {/* Left Content Column */}
                  <div className="celebration-3d-content relative z-10 max-w-[54%] sm:max-w-[52%] pr-1">
                    {/* Top-left Icon */}
                    <div className="w-9 h-9 rounded-2xl bg-[#FAF0EE] flex items-center justify-center text-[#962854] mb-2.5 shadow-xs">
                      {occ.iconType === "cake" && (
                        <svg className="w-4.5 h-4.5" viewBox="0 0 24 24" fill="currentColor">
                          <circle cx="7.5" cy="3.5" r="1.2" />
                          <circle cx="12" cy="3" r="1.2" />
                          <circle cx="16.5" cy="3.5" r="1.2" />
                          <rect x="7" y="5.5" width="1" height="2" rx="0.5" />
                          <rect x="11.5" y="5" width="1" height="2.5" rx="0.5" />
                          <rect x="16" y="5.5" width="1" height="2" rx="0.5" />
                          <path d="M5.5 9C5.5 8.44772 5.94772 8 6.5 8H17.5C18.0523 8 18.5 8.44772 18.5 9V12C18.5 12.5523 18.0523 13 17.5 13H6.5C5.94772 13 5.5 12.5523 5.5 12V9Z" />
                          <path d="M4 14C4 13.4477 4.44772 13 5 13H19C19.5523 13 20 13.4477 20 14V18.5C20 19.3284 19.3284 20 18.5 20H5.5C4.67157 20 4 19.3284 4 18.5V14Z" />
                        </svg>
                      )}
                      {occ.iconType === "rings" && (
                        <svg className="w-4.5 h-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M8 2.5L9.5 4.5H6.5L8 2.5Z" fill="currentColor" strokeWidth="1.2" />
                          <circle cx="8" cy="12.5" r="5.5" />
                          <circle cx="15.5" cy="14" r="5" />
                        </svg>
                      )}
                      {occ.iconType === "gift" && (
                        <svg className="w-4.5 h-4.5" viewBox="0 0 24 24" fill="currentColor">
                          <path d="M9.5 6.5C8.67 6.5 8 5.83 8 5C8 4.17 8.67 3.5 9.5 3.5C10.5 3.5 11.5 4.5 12 5.5C12.5 4.5 13.5 3.5 14.5 3.5C15.33 3.5 16 4.17 16 5C16 5.83 15.33 6.5 14.5 6.5C13.5 6.5 12.5 5.5 12 5.5C11.5 5.5 10.5 6.5 9.5 6.5Z" />
                          <path d="M4 7C4 6.45 4.45 6 5 6H19C19.55 6 20 6.45 20 7V9C20 9.55 19.55 10 19 10H5C4.45 10 4 9.55 4 9V7Z" />
                          <path d="M5 11H10.5V20H6C5.45 20 5 19.55 5 19V11Z" />
                          <path d="M13.5 11H19V19C19 19.55 18.55 20 18 20H13.5V11Z" />
                        </svg>
                      )}
                    </div>

                    <span className="text-[9.5px] font-bold uppercase tracking-[0.16em] text-[#C07887] block mb-1">
                      {occ.badge}
                    </span>
                    <h3 className="font-display font-bold text-lg sm:text-[21px] text-[#5A2720] leading-[1.12] mb-1 whitespace-pre-line">
                      {occ.title}
                    </h3>
                    <span className="text-[11px] sm:text-xs font-semibold text-[#962854] block mb-1.5">
                      {occ.tagline}
                    </span>
                    <p className="text-[10.5px] text-[#5C524E] leading-relaxed line-clamp-3">
                      {occ.desc}
                    </p>
                  </div>

                  {/* Bottom Button */}
                  <div className="celebration-3d-content relative z-10 pt-2">
                    <span
                      className={`rounded-full px-3.5 py-1.5 text-[9.5px] font-bold tracking-wider inline-flex items-center gap-1.5 transition-all duration-300 ${
                        occ.isPrimary
                          ? "bg-gradient-to-r from-[#8C2346] to-[#711634] text-white shadow-md shadow-[#8C2346]/25 border border-transparent"
                          : "border border-[#C88FA0]/60 text-[#8C2346] bg-transparent group-hover:bg-gradient-to-r group-hover:from-[#8C2346] group-hover:to-[#711634] group-hover:text-white group-hover:border-transparent group-hover:shadow-md"
                      }`}
                    >
                      <span>EXPLORE COLLECTION</span>
                      <span className="transition-transform group-hover:translate-x-1">&rarr;</span>
                    </span>
                  </div>
                </div>

                {/* 3D Pop-Out Cake Layer (sits outside overflow-hidden card so it pops out in 3D!) */}
                <div className="absolute right-2.5 sm:right-3 top-3 sm:top-4 bottom-3 sm:bottom-4 w-[42%] sm:w-[41%] flex items-end justify-center pointer-events-none pb-1 z-20 [transform-style:preserve-3d]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={occ.image}
                    alt={occ.title.replace("\n", " ")}
                    className="celebration-3d-cake max-w-full max-h-[88%] sm:max-h-[90%] object-contain filter drop-shadow-[0_10px_16px_rgba(60,20,30,0.14)] drop-shadow-[0_2px_4px_rgba(0,0,0,0.06)]"
                    loading="eager"
                  />
                </div>
              </CelebrationCardLink>
            ))}
            {/* Trailing spacer to ensure clean right padding on mobile swipe */}
            <div className="sm:hidden shrink-0 w-1 pointer-events-none" aria-hidden="true" />
          </div>
        </div>
      </section>

      {/* ───────────────────────────────────────────────────────────────
         5. ALL VARIETIES DYNAMIC CATEGORY SHOWCASE
         ─────────────────────────────────────────────────────────────── */}
      <section className="relative z-10 py-10 sm:py-14 bg-[#FDECE4]/35 space-y-10 sm:space-y-14">
        {CATEGORY_SHOWCASES.map((sec) => {
          // Retrieve catalog items for each category section
          // Mobile displays up to 8 items in a smooth horizontal scroll; desktop cleanly shows the first 4 in a grid
          let items = getProductsByCategory(sec.slug, allProducts);
          if (sec.id === "custom-cake") {
            const homeWeddingIds = new Set(
              getProductsByCategory("wedding-cakes", allProducts).slice(0, 4).map((p) => p.id)
            );
            const homeBdayIds = new Set(
              getProductsByCategory("first-birthday", allProducts).slice(0, 4).map((p) => p.id)
            );

            const otherWeddingCakes = getProductsByCategory("wedding-cakes", allProducts).filter(
              (p) => !homeWeddingIds.has(p.id)
            );
            const otherBdayCakes = getProductsByCategory("first-birthday", allProducts).filter(
              (p) => !homeBdayIds.has(p.id)
            );

            // Curate premium custom cakes strictly NOT already on the home page with deduplication
            const rawPicks = [
              otherWeddingCakes.find((p) => p.id === "wedding-grand-floating-tier-luxury") || otherWeddingCakes[0],
              otherBdayCakes.find((p) => p.id === "bday-baby-shark-underwater-floating-tier") || otherBdayCakes[0],
              otherWeddingCakes.find((p) => p.id === "wedding-crimson-romance-fondant-2tier") || otherWeddingCakes[1],
              otherBdayCakes.find((p) => p.id === "bday-jungle-safari-adventure-2tier") || otherBdayCakes[1],
              ...otherWeddingCakes,
              ...otherBdayCakes,
            ].filter(Boolean) as typeof allProducts;

            const seenIds = new Set<string>();
            const uniquePicks: typeof allProducts = [];
            for (const p of rawPicks) {
              if (p && !seenIds.has(p.id)) {
                seenIds.add(p.id);
                uniquePicks.push(p);
              }
            }

            items = uniquePicks.slice(0, 8);
          } else {
            const seenIds = new Set<string>();
            const uniqueItems: typeof allProducts = [];
            for (const p of items) {
              if (p && !seenIds.has(p.id)) {
                seenIds.add(p.id);
                uniqueItems.push(p);
              }
            }
            items = uniqueItems.slice(0, 8);
          }

          if (items.length === 0) {
            const seenIds = new Set<string>();
            const uniqueItems: typeof allProducts = [];
            for (const p of allProducts) {
              if (p && !seenIds.has(p.id)) {
                seenIds.add(p.id);
                uniqueItems.push(p);
              }
            }
            items = uniqueItems.slice(0, 8);
          }

          return (
            <ScrollReveal key={sec.id} direction="up" duration={380} distance={24} once>
            <div className="w-full max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8">
              <div className="flex items-center justify-between mb-4 gap-3">
                <div className="min-w-0">
                  <h2 className="font-display font-bold text-2xl sm:text-[34px] text-[#5A2720] leading-tight">
                    {sec.title}
                  </h2>
                </div>
                <Link
                  href={sec.href}
                  className="bg-[#9E103F] hover:bg-[#80102F] text-white rounded-xl py-2 px-3.5 sm:px-5 text-[10.5px] sm:text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5 shrink-0 self-end mb-0.5 transition-colors shadow-xs"
                >
                  <span className="hidden sm:inline">{sec.cta}</span>
                  <span className="sm:hidden">VIEW ALL</span>
                  <span className="material-symbols-outlined text-xs sm:text-sm">east</span>
                </Link>
              </div>

              <div className="flex sm:grid overflow-x-auto sm:overflow-visible no-scrollbar scrollbar-none scroll-touch snap-x snap-mandatory sm:snap-none -mx-4 px-4 sm:mx-0 sm:px-0 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5 pb-3 pt-1 sm:py-0 scroll-pl-4 sm:scroll-pl-0 items-stretch overscroll-x-contain">
                {items.map((prod, idx) => (
                  <div
                    key={`${sec.id}-${prod.id}-${idx}`}
                    className={`shrink-0 sm:shrink w-[62vw] xs:w-[225px] max-w-[240px] min-w-[210px] sm:w-auto sm:max-w-none sm:min-w-0 snap-start flex flex-col h-auto ${
                      idx >= 4 ? "sm:hidden" : ""
                    }`}
                  >
                    <HomeCategoryCard product={prod} />
                  </div>
                ))}

                {/* "View All" card at the end of mobile horizontal scroll */}
                <Link
                  href={sec.href}
                  className="sm:hidden shrink-0 snap-start w-[140px] xs:w-[150px] flex flex-col items-center justify-center text-center bg-white border border-[#E8DBD2] rounded-[6px] p-4 text-[#962854] hover:bg-[#FAF0F2] transition-colors group shadow-xs select-none self-stretch"
                >
                  <div className="w-12 h-12 rounded-full bg-[#FAF0F2] group-hover:bg-[#962854] text-[#962854] group-hover:text-white flex items-center justify-center mb-3 transition-colors shadow-2xs">
                    <span className="material-symbols-outlined text-xl transition-transform group-hover:translate-x-0.5">
                      arrow_forward
                    </span>
                  </div>
                  <span className="text-xs font-bold uppercase tracking-wider text-[#962854] block">
                    View All
                  </span>
                  <span className="text-[11px] font-semibold text-[#736367] mt-1 line-clamp-1 block">
                    {sec.title}
                  </span>
                </Link>

                {/* Trailing spacer to ensure clean right padding on mobile swipe */}
                <div className="sm:hidden shrink-0 w-1 pointer-events-none" aria-hidden="true" />
              </div>
            </div>
            </ScrollReveal>
          );
        })}
      </section>

      {/* ───────────────────────────────────────────────────────────────
         6. CUSTOMER REVIEWS & TESTIMONIALS (LAST SECTION)
         ─────────────────────────────────────────────────────────────── */}
      <section className="relative z-10 py-10 sm:py-14 bg-transparent">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-14">
            <span className="text-[#962854] font-display italic font-semibold text-xl sm:text-2xl block">
              Sweet Words
            </span>
            <h2 className="font-display font-bold text-3xl sm:text-5xl text-[#5A2720] tracking-tight mt-1">
              What Our Customers Say
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 lg:gap-6">
            {REVIEWS.map((rev, idx) => (
              <div
                key={idx}
                className="bg-white border border-[#F1E6DF] rounded-3xl p-5 lg:p-6 shadow-sm hover:shadow-xl transition-all flex flex-col justify-between relative h-full"
              >
                <div className="mb-4">
                  <div className="flex items-center gap-1 mb-3">
                    {Array.from({ length: 5 }).map((_, i) => {
                      const starValue = i + 1;
                      const isFull = rev.rating >= starValue;
                      const isHalf = !isFull && rev.rating >= starValue - 0.5;
                      return (
                        <span
                          key={i}
                          className="material-symbols-outlined text-lg sm:text-xl text-[#D97706]"
                          style={{
                            fontVariationSettings: isFull || isHalf ? "'FILL' 1, 'wght' 400" : "'FILL' 0, 'wght' 400",
                            opacity: isFull || isHalf ? 1 : 0.35,
                          }}
                        >
                          {isHalf ? "star_half" : "star"}
                        </span>
                      );
                    })}
                    <span className="text-xs font-bold text-[#962854] ml-1.5">{rev.rating.toFixed(1)}</span>
                  </div>
                  <p className="text-xs sm:text-sm text-[#4A3E39] italic leading-relaxed font-sans">&ldquo;{rev.text}&rdquo;</p>
                </div>

                <div className="flex items-center gap-3 pt-4 border-t border-[#F1E6DF]">
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#962854] text-white font-bold font-display flex items-center justify-center text-sm sm:text-base shadow-md flex-shrink-0">
                    {rev.initial}
                  </div>
                  <div className="min-w-0">
                    <h4 className="font-bold text-xs sm:text-sm text-[#5A2720] truncate">{rev.name}</h4>
                    <span className="text-[10px] sm:text-[11px] text-[#9C8B84] font-medium flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-[#1B5E20] flex-shrink-0"></span>
                      <span>{rev.location ? `Verified Buyer • ${rev.location}` : "Verified Buyer"}</span>
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
      </div>
    </div>
  );
}
