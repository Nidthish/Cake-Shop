import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import BranchSection from "@/components/about/BranchSection";
import ScrollReveal from "@/components/common/ScrollReveal";
import { HeroBackgroundLayers } from "@/components/home/HeroDecorations";
import { SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "About Us | Lollipop Cake Shop Trichy — Handcrafted Since 2019",
  description:
    "Since 2019, Lollipop The Cake Shop has been making good-quality cakes affordable for Trichy. Our story, our two branches in Sanjeevi Nagar & Andar Veedhi and our Times of India feature.",
  alternates: {
    canonical: `${SITE_URL}/about`,
  },
  keywords: [
    "Lollipop Cake Shop Trichy",
    "about Lollipop Cake Shop",
    "cake shop in Trichy",
    "Sanjeevi Nagar cake shop",
    "Andar Veedhi cake shop",
  ],
  openGraph: {
    title: "About Us | Lollipop Cake Shop Trichy — Handcrafted Since 2019",
    description:
      "Since 2019, Lollipop The Cake Shop has been making good-quality cakes affordable for Trichy. Our story, our two branches and our Times of India feature.",
    url: `${SITE_URL}/about`,
    siteName: "Lollipop Cake Shop",
    type: "website",
  },
};

const TOI_ARTICLE_URL = "https://timesofindia.indiatimes.com/city/trichy/home-bakers-in-trichy-see-rising-demand-for-custom-cakes/amp_articleshow/116636146.cms";

const FAQS = [
  {
    q: "Are your cakes fresh?",
    a: "Yes. Our cakes are prepared with careful attention to freshness, flavour and presentation, and custom orders are baked after you place them.",
  },
  {
    q: "Can I customise a cake design at Lollipop The Cake Shop?",
    a: "Yes, you can order a customised cake from Lollipop The Cake Shop! Use our Custom Cake Studio to upload your reference picture and share the details.",
    linkText: "Custom Cake Studio",
    linkUrl: "/custom-cake",
  },
  {
    q: "Does Lollipop The Cake Shop in Trichy provide vegan cakes?",
    a: "You can get in touch with Lollipop The Cake Shop during our working hours (Monday to Sunday, 8:00 AM – 10:00 PM) to check for custom vegan cake availability.",
  },
  {
    q: "How are cakes stored in shops?",
    a: "The cakes in the shops are stored in temperature-controlled refrigerators for them to last longer and taste good.",
  },
  {
    q: "Where are you located in Trichy?",
    a: "We have two branches in Trichy (Branch 1: Sanjeevi Nagar & Branch 2: Andar Veedhi). See the map above for complete addresses and directions.",
    linkText: "map above",
    linkUrl: "#branches",
  },
  {
    q: "How can I contact Lollipop The Cake Shop for enquiries?",
    a: "You can contact Lollipop The Cake Shop directly at +91 84893 24697 / +91 96558 88829 / +91 73737 37810 or through the contact details available above for all enquiries.",
  },
  {
    q: "What payment methods do you accept?",
    a: "We accept UPI (GPay, PhonePe, Paytm), QR code, credit/debit cards, and net banking via Razorpay secure checkout.",
  },
];

export default function AboutPage() {
  return (
    <div className="relative bg-[#FFF9F6] text-[#1C0D0A] min-h-screen w-full flex-grow overflow-x-clip -mt-[76px] sm:-mt-[82px] pt-[76px] sm:pt-[82px]">
      <HeroBackgroundLayers subtle />
      <div className="relative z-10">
      {/* ───────────────────────────────────────────────────────────────
         1. HERO SECTION
         ─────────────────────────────────────────────────────────────── */}
      <section className="relative py-10 sm:py-14 border-b border-[#E6C184]/30 overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <ScrollReveal direction="left" distance={50} duration={850} className="lg:col-span-7 space-y-4 sm:space-y-5 text-center lg:text-left">

            <h1 className="font-display font-bold text-3xl sm:text-5xl lg:text-6xl text-[#1C0D0A] leading-[1.08] tracking-tight">
              Everyone deserves a <span className="text-[#962854] italic font-semibold">good cake.</span>
            </h1>

            <p className="text-sm sm:text-base text-[#4A3E39] font-normal leading-relaxed max-w-2xl mx-auto lg:mx-0">
              In 2019, Lollipop began with a simple dream: to make good-quality cakes affordable for everyone. Birthdays, surprises, or just a slice on a Tuesday shouldn&apos;t come with a heavy price tag.
            </p>

            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3.5 pt-2">
              <a
                href="#branches"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 !rounded-[4px] bg-[#962854] hover:bg-[#7D1B42] text-white font-bold text-xs uppercase tracking-wider !border !border-[#831F46] !shadow-none hover:!shadow-xs active:scale-95 transition-all"
              >
                <span className="material-symbols-outlined text-sm">location_on</span>
                <span>Find our branches</span>
              </a>
              <Link
                href="/custom-cake"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 !rounded-[4px] bg-white hover:bg-[#FAF3EC] text-[#962854] font-bold text-xs uppercase tracking-wider !border-2 !border-[#962854] !shadow-none hover:!shadow-xs active:scale-95 transition-all"
              >
                <span className="material-symbols-outlined text-sm">cake</span>
                <span>Design a custom cake</span>
              </Link>
            </div>
          </ScrollReveal>

          <ScrollReveal direction="right" distance={50} duration={850} className="lg:col-span-5 flex justify-center">
            <div className="w-full max-w-md aspect-square rounded-[6px] overflow-hidden border border-[#D1C2B4] shadow-lg bg-white relative group p-2">
              <div className="relative w-full h-full rounded-[4px] overflow-hidden border border-[#EDE4DB]">
                <Image
                  src="/images/about/hero-storefront.webp"
                  alt="Lollipop The Cake Shop storefront in Trichy, lit with festive string lights at night"
                  width={600}
                  height={600}
                  priority
                  quality={85}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                  sizes="(max-width: 768px) 100vw, 500px"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#1C0D0A]/60 via-transparent to-transparent opacity-80" />
                <div className="absolute bottom-3 left-3 right-3 text-white font-display font-bold text-sm sm:text-base bg-[#1C0D0A]/85 backdrop-blur-md px-3.5 py-2.5 rounded-[4px] border border-white/20 flex items-center justify-between shadow-md">
                  <span>Lollipop The Cake Shop • Trichy</span>
                  <span className="text-xs font-sans font-semibold text-[#E6C184]">Since 2019</span>
                </div>
              </div>
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* ───────────────────────────────────────────────────────────────
         2. STORY SECTION
         ─────────────────────────────────────────────────────────────── */}
      <section className="py-10 sm:py-14 overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          <ScrollReveal direction="left" distance={50} duration={850} className="lg:col-span-7 space-y-4 text-[#4A3E39] text-sm sm:text-base leading-relaxed">
            <h2 className="font-display font-bold text-2xl sm:text-4xl text-[#1C0D0A]">
              It started with a simple thought.
            </h2>
            <p>
              We believed that celebrating a birthday, surprising someone you love, or simply enjoying a slice of cake shouldn&apos;t come with a heavy price tag. So we started creating cakes with one thing in mind: to make people feel good.
            </p>
            <p>
              From the taste of the first bite to the moment the cake reaches the celebration, we wanted every part of the experience to feel special, comfortable and worth remembering.
            </p>
            <p>
              Over the years, Lollipop has grown alongside the people of Trichy, becoming part of birthdays, anniversaries, family celebrations, surprises and countless little moments of happiness. The reason we started hasn&apos;t changed.
            </p>

            <div className="p-4 sm:p-5 rounded-[6px] bg-[#FAF3EC] border border-[#E6C184] my-3 shadow-2xs">
              <p className="font-display font-semibold text-xl sm:text-2xl text-[#962854] leading-snug">
                Good taste. Fresh cakes. Happy customers.
              </p>
            </div>

            <p>
              We care about how the cake tastes, how it looks, how fresh it is, how comfortably you can order it, and most importantly, how you feel when you share it with the people you love.
            </p>
          </ScrollReveal>

          <ScrollReveal direction="right" distance={50} duration={850} className="lg:col-span-5 sticky top-24 bg-white border border-[#D1C2B4] border-l-4 border-l-[#962854] p-5 sm:p-6 rounded-[6px] shadow-md space-y-4">
            <p className="font-display font-semibold text-xl sm:text-2xl text-[#1C0D0A] leading-tight">
              &ldquo;Because a cake is never just a cake.&rdquo;
            </p>
            <ul className="space-y-2 font-display text-lg sm:text-xl text-[#962854] font-medium">
              <li className="flex items-center gap-2">
                <span>It&apos;s a birthday wish.</span>
              </li>
              <li className="flex items-center gap-2">
                <span>It&apos;s a surprise.</span>
              </li>
              <li className="flex items-center gap-2">
                <span>It&apos;s a family gathering.</span>
              </li>
              <li className="flex items-center gap-2">
                <span>It&apos;s a celebration.</span>
              </li>
              <li className="flex items-center gap-2">
                <span>It&apos;s a memory.</span>
              </li>
            </ul>
            <p className="text-xs text-[#5C524E] font-medium pt-3 border-t border-[#D1C2B4]/40">
              And we&apos;re happy to be a small part of it.
            </p>
          </ScrollReveal>
        </div>
      </section>

      {/* ───────────────────────────────────────────────────────────────
         3. PHOTOS STRIP SECTION
         ─────────────────────────────────────────────────────────────── */}
      <section className="py-8 sm:py-10 overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-12 gap-6">
          <ScrollReveal direction="left" distance={50} duration={850} className="md:col-span-7">
            <figure className="relative rounded-[6px] overflow-hidden border border-[#D1C2B4] shadow-md h-80 sm:h-[420px] md:h-[460px] lg:h-[500px] group p-2 bg-white">
              <div className="relative w-full h-full rounded-[4px] overflow-hidden border border-[#EDE4DB]">
                <Image
                  src="/images/about/counter-display.webp"
                  alt="Display counter with cakes, pastries and fondant cake posters at Lollipop"
                  width={1000}
                  height={750}
                  loading="lazy"
                  quality={90}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                  sizes="(max-width: 768px) 100vw, 750px"
                />
                <figcaption className="absolute bottom-4 left-4 bg-white/95 backdrop-blur-md px-4 py-2 sm:px-5 sm:py-2.5 rounded-[4px] text-sm sm:text-base font-bold text-[#1C0D0A] shadow-md border border-[#D1C2B4] flex items-center gap-2.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#962854] shrink-0 animate-pulse" />
                  <span className="font-display tracking-wide">Fresh cakes and bakes, daily</span>
                </figcaption>
              </div>
            </figure>
          </ScrollReveal>

          <ScrollReveal direction="right" distance={50} duration={850} className="md:col-span-5">
            <figure className="relative rounded-[6px] overflow-hidden border border-[#D1C2B4] shadow-md h-80 sm:h-[420px] md:h-[460px] lg:h-[500px] group p-2 bg-white">
              <div className="relative w-full h-full rounded-[4px] overflow-hidden border border-[#EDE4DB]">
                <Image
                  src="/images/about/seating-area.webp"
                  alt="Seating area inside Lollipop with colourful chairs and framed custom cake photos"
                  width={800}
                  height={750}
                  loading="lazy"
                  quality={90}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                  sizes="(max-width: 768px) 100vw, 550px"
                />
                <figcaption className="absolute bottom-4 left-4 bg-white/95 backdrop-blur-md px-4 py-2 sm:px-5 sm:py-2.5 rounded-[4px] text-sm sm:text-base font-bold text-[#1C0D0A] shadow-md border border-[#D1C2B4] flex items-center gap-2.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#962854] shrink-0 animate-pulse" />
                  <span className="font-display tracking-wide">Sit, taste, celebrate</span>
                </figcaption>
              </div>
            </figure>
          </ScrollReveal>
        </div>
      </section>

      {/* ───────────────────────────────────────────────────────────────
         4. PROMISE + FOCUS BAND SECTION
         ─────────────────────────────────────────────────────────────── */}
      <section className="py-10 sm:py-14 bg-[#FAF3EC]/65 backdrop-blur-[2px] border-y border-[#E6C184]/40 overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
          {/* Promise Column */}
          <ScrollReveal direction="left" distance={50} duration={850} className="lg:col-span-5 space-y-4">
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#1C0D0A]">
              Our promise
            </h2>
            <div className="space-y-2 pt-2 border-t border-[#E6C184]/60">
              {[
                "Taste that makes you come back.",
                "Freshness you can feel.",
                "Prices that make celebrations easier.",
                "Service that puts you first.",
                "Cakes made to make you feel good.",
              ].map((item, idx) => (
                <p
                  key={idx}
                  className="font-display text-lg sm:text-xl text-[#1C0D0A] font-semibold py-2 border-b border-[#E6C184]/40 flex items-center gap-2.5"
                >
                  <span className="text-[#962854] text-sm">✦</span>
                  <span>{item}</span>
                </p>
              ))}
            </div>
          </ScrollReveal>

          {/* Focus Column */}
          <ScrollReveal direction="right" distance={50} duration={850} className="lg:col-span-7 space-y-4">
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#1C0D0A]">
              What we focus on
            </h2>
            <p className="text-xs sm:text-sm text-[#4A3E39] leading-relaxed">
              Whether it&apos;s a birthday cake in Trichy, a customised cake for a special occasion, an anniversary cake, or something sweet for the family, every celebration is different. These five things stay the same.
            </p>

            <div className="space-y-2.5 pt-2">
              {[
                {
                  title: "Great taste",
                  desc: "Cakes that are made to be enjoyed, not just admired.",
                },
                {
                  title: "Customer satisfaction",
                  desc: "Your happiness is at the centre of every order.",
                },
                {
                  title: "Freshness and quality",
                  desc: "Careful preparation with attention to freshness, flavour and presentation.",
                },
                {
                  title: "Comfort and convenience",
                  desc: "A smooth experience from choosing your cake to receiving it.",
                },
                {
                  title: "Affordable cakes",
                  desc: "Our journey began with a simple goal: making good cakes accessible at prices people can feel good about.",
                },
              ].map((f, idx) => (
                <div
                  key={idx}
                  className="p-3.5 sm:p-4 rounded-[6px] bg-white border border-[#D1C2B4] shadow-2xs flex items-start gap-3 hover:shadow-xs hover:border-[#962854] transition-all"
                >
                  <div>
                    <h3 className="font-semibold text-[22px] sm:text-base text-[#24110D]">
                      {f.title}
                    </h3>
                    <p className="text-xs text-[#4A3E39] mt-0.5 leading-relaxed">
                      {f.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </ScrollReveal>
        </div>
      </section>

      {/* ───────────────────────────────────────────────────────────────
         5. JOURNEY SECTION
         ─────────────────────────────────────────────────────────────── */}
      <section className="py-10 sm:py-14 overflow-hidden">
        <div className="max-w-3xl mx-auto px-4 sm:px-6">
          <ScrollReveal direction="up" distance={30} duration={800}>
            <h2 className="font-display font-bold text-2xl sm:text-4xl text-[#1C0D0A] text-center mb-8">
              Our journey
            </h2>
          </ScrollReveal>

          <div className="relative pl-7 border-l-2 border-[#962854]/40 space-y-7">
            <ScrollReveal direction="left" distance={40} delay={100} className="relative">
              <span className="absolute -left-[37px] top-1.5 w-3.5 h-3.5 rounded-[2px] bg-[#962854] border-2 border-[#FFF9F5] shadow-xs" />
              <h3 className="font-display font-bold text-xl text-[#962854]">
                2019: The beginning
              </h3>
              <p className="text-xs sm:text-sm text-[#4A3E39] mt-0.5 leading-relaxed">
                Lollipop started with a simple goal: to provide good cakes at an affordable price.
              </p>
            </ScrollReveal>

            <ScrollReveal direction="right" distance={40} delay={200} className="relative">
              <span className="absolute -left-[37px] top-1.5 w-3.5 h-3.5 rounded-[2px] bg-[#962854] border-2 border-[#FFF9F5] shadow-xs" />
              <h3 className="font-display font-bold text-xl text-[#962854]">
                Growing with Trichy
              </h3>
              <p className="text-xs sm:text-sm text-[#4A3E39] mt-0.5 leading-relaxed">
                With the support of our customers, Lollipop became part of more birthdays, celebrations, family moments and special occasions.
              </p>
            </ScrollReveal>

            <ScrollReveal direction="left" distance={40} delay={300} className="relative">
              <span className="absolute -left-[37px] top-1.5 w-3.5 h-3.5 rounded-[2px] bg-[#E6C184] border-2 border-[#FFF9F5] shadow-xs" />
              <h3 className="font-display font-bold text-xl text-[#962854]">
                Today: two branches
              </h3>
              <p className="text-xs sm:text-sm text-[#4A3E39] mt-0.5 leading-relaxed">
                We continue to create cakes and sweet treats with the same purpose we started with: good taste, freshness, affordability and happy customers.
              </p>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* ───────────────────────────────────────────────────────────────
         6. BRANCHES + MAP SECTION
         ─────────────────────────────────────────────────────────────── */}
      <BranchSection />

      {/* ───────────────────────────────────────────────────────────────
         7. TIMES OF INDIA FEATURE SECTION
         ─────────────────────────────────────────────────────────────── */}
      <section className="py-10 sm:py-14 overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          <ScrollReveal direction="left" distance={50} duration={850} className="lg:col-span-6 space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-0.5 rounded-[4px] bg-[#FAF3EC] border border-[#E6C184] text-xs font-bold text-[#1C0D0A]">
              <span>Media Feature</span>
            </div>
            <h2 className="font-display font-bold text-2xl sm:text-4xl text-[#1C0D0A] leading-tight">
              As featured in The Times of India
            </h2>
            <p className="text-xs sm:text-sm text-[#4A3E39] leading-relaxed">
              Lollipop Cakes was featured in a Times of India article on the growing demand for custom cakes in Trichy. It mentions our proprietor, Rockfort Inba, speaking about freshly prepared, order-based cakes and the rising interest in customised cakes and baked treats.
            </p>

            <div className="p-4 sm:p-5 rounded-[6px] bg-white border-l-4 border-l-[#962854] border border-[#D1C2B4] shadow-xs my-3">
              <p className="font-display font-bold text-lg sm:text-xl text-[#1C0D0A] leading-snug">
                &ldquo;Home bakers in Trichy see rising demand for custom cakes&rdquo;
              </p>
              <span className="text-xs text-[#5C524E] font-bold block mt-1.5">
                The Times of India • Trichy • December 24, 2024
              </span>
            </div>

            <a
              href={TOI_ARTICLE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 py-3 px-6 text-xs font-bold uppercase tracking-wider bg-[#962854] hover:bg-[#7D1B42] text-white !rounded-[4px] !border !border-[#831F46] !shadow-none hover:!shadow-xs active:scale-95 transition-all"
            >
              <span>Read the article ↗</span>
            </a>
          </ScrollReveal>

          <ScrollReveal direction="right" distance={50} duration={850} className="lg:col-span-6">
            <a
              href={TOI_ARTICLE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="block rounded-[6px] overflow-hidden border border-[#D1C2B4] shadow-md bg-white group hover:border-[#962854] transition-colors p-1.5"
            >
              <div className="relative w-full rounded-[4px] overflow-hidden border border-[#EDE4DB]">
                <Image
                  src="/images/about/timesofindia.webp"
                  alt="Times of India article headline: Home Bakers In Trichy See Rising Demand For Custom Cakes, dated Dec 24, 2024"
                  width={700}
                  height={500}
                  loading="lazy"
                  quality={85}
                  className="w-full h-auto object-cover group-hover:scale-105 transition-transform duration-500"
                  sizes="(max-width: 768px) 100vw, 600px"
                />
                <div className="p-3 bg-[#1C0D0A] text-white flex items-center justify-between text-xs font-bold">
                  <span>The Times of India Coverage</span>
                  <span className="text-[#E6C184] flex items-center gap-1">
                    View Clipping <span className="material-symbols-outlined text-sm">east</span>
                  </span>
                </div>
              </div>
            </a>
          </ScrollReveal>
        </div>
      </section>

      {/* ───────────────────────────────────────────────────────────────
         8. CLOSING SECTION
         ─────────────────────────────────────────────────────────────── */}
      <section className="py-10 sm:py-14 bg-[#FAF3EC]/55 backdrop-blur-[2px] text-center border-y border-[#E6C184]/40 overflow-hidden">
        <ScrollReveal direction="up" distance={40} duration={850} className="max-w-4xl mx-auto px-4 sm:px-6 space-y-4">
          <h2 className="font-display font-bold text-2xl sm:text-4xl text-[#1C0D0A]">
            More than just a cake
          </h2>
          <p className="font-display font-medium text-xl sm:text-2xl text-[#4A3E39] leading-relaxed max-w-3xl mx-auto">
            A cake can be a birthday surprise. It can be part of an anniversary. It can bring a family together. It can turn an ordinary day into something a little sweeter.
          </p>
          <p className="text-xs sm:text-sm text-[#4A3E39] max-w-2xl mx-auto leading-relaxed">
            At Lollipop, we don&apos;t just want to make a cake that looks good on the table. We want to make something that tastes good, feels special and becomes part of a memory.
          </p>

          <p className="font-display font-bold text-xl sm:text-2xl text-[#962854] pt-2">
            Your moment. Your taste. Your Lollipop.
          </p>

          <div className="flex flex-wrap justify-center gap-3 pt-3">
            <Link
              href="/cakes"
              className="inline-flex items-center justify-center gap-2 py-3 px-7 text-xs font-bold uppercase tracking-wider bg-[#962854] hover:bg-[#7D1B42] text-white !rounded-[4px] !border !border-[#831F46] !shadow-none hover:!shadow-xs active:scale-95 transition-all"
            >
              <span>Browse cakes</span>
            </Link>
            <Link
              href="/custom-cake"
              className="inline-flex items-center justify-center gap-2 py-3 px-7 text-xs font-bold uppercase tracking-wider bg-white hover:bg-[#FAF3EC] text-[#962854] font-bold !rounded-[4px] !border-2 !border-[#962854] !shadow-none hover:!shadow-xs active:scale-95 transition-all"
            >
              <span>Start a custom cake</span>
            </Link>
          </div>
        </ScrollReveal>
      </section>

      {/* ───────────────────────────────────────────────────────────────
         9. FREQUENTLY ASKED QUESTIONS
         ─────────────────────────────────────────────────────────────── */}
      <section className="py-10 sm:py-14 overflow-hidden">
        <div className="max-w-3xl mx-auto px-4 sm:px-6">
          <ScrollReveal direction="up" distance={30} duration={800}>
            <h2 className="font-display font-bold text-2xl sm:text-4xl text-[#1C0D0A] text-center mb-7">
              Frequently asked questions
            </h2>
          </ScrollReveal>

          <div className="space-y-2.5">
            {FAQS.map((faq, idx) => (
              <ScrollReveal
                key={idx}
                direction={idx % 2 === 0 ? "left" : "right"}
                distance={35}
                delay={idx * 50}
              >
                <details
                  className="group border border-[#D1C2B4] bg-white rounded-[6px] p-4 sm:p-4.5 transition-all hover:border-[#962854] shadow-2xs hover:shadow-xs open:border-[#962854]/70"
                >
                  <summary className="font-display font-bold text-lg sm:text-xl text-[#1C0D0A] cursor-pointer list-none flex items-center justify-between gap-4">
                    <span>{faq.q}</span>
                    <span className="material-symbols-outlined text-[#962854] group-open:rotate-45 transition-transform text-xl">
                      add
                    </span>
                  </summary>
                  <p className="text-xs sm:text-sm text-[#4A3E39] mt-2.5 leading-relaxed border-t border-[#D1C2B4]/40 pt-2.5">
                    {faq.a}{" "}
                    {faq.linkText && faq.linkUrl && (
                      <a href={faq.linkUrl} className="text-[#962854] font-bold underline">
                        {faq.linkText}
                      </a>
                    )}
                  </p>
                </details>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>
      </div>
    </div>
  );
}
