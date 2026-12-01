"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export default function Footer() {
  const pathname = usePathname();
  if (pathname?.startsWith("/admin")) return null;

  return (
    <footer className="bg-[#36130D] text-[#FFF9F6] pt-10 pb-6 border-t border-[#EBC9C4]/30 mt-auto relative z-10 w-full font-sans">
      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Compact 3-Column Footer Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-12 gap-8 pb-8 border-b border-white/10 text-xs">
          {/* Brand & Address */}
          <div className="md:col-span-5 space-y-2.5">
            <span className="font-display font-semibold text-xl text-white block tracking-tight">
              Lollipop Cake Shop
            </span>
            <p className="leading-relaxed text-[#EBC9C4] max-w-sm">
              Handcrafted fresh cakes, custom celebration tiers, and pastries baked daily in Tiruchirappalli.
            </p>
            <p className="text-[11.5px] text-[#D8B6AE] pt-1">
              150, N Andar St, Tiruchirappalli, TN 620002 • Open 10:00 AM – 10:00 PM
            </p>
          </div>

          {/* Essential Shop Links */}
          <div className="md:col-span-3">
            <h4 className="font-semibold text-white uppercase tracking-wider mb-3 text-[11px]">
              Explore
            </h4>
            <ul className="space-y-2 text-[#EBC9C4]">
              <li><Link href="/cakes" className="hover:text-white transition-colors">Cakes</Link></li>
              <li><Link href="/custom-cake" className="hover:text-white transition-colors">Custom Cakes</Link></li>
              <li><Link href="/track-order" className="hover:text-[#FF85B3] text-[#FFD6E6] font-medium transition-colors">Track Order</Link></li>
              <li><Link href="/about" className="hover:text-white transition-colors">About Us</Link></li>
              <li><Link href="/contact-us" className="hover:text-white transition-colors">Contact Us</Link></li>
            </ul>
          </div>

          {/* Legal & Contact */}
          <div className="md:col-span-4">
            <h4 className="font-semibold text-white uppercase tracking-wider mb-3 text-[11px]">
              Support & Policies
            </h4>
            <ul className="space-y-2 text-[#EBC9C4]">
              <li><Link href="/terms-and-conditions" className="hover:text-white transition-colors">Terms & Conditions</Link></li>
              <li><Link href="/privacy-policy" className="hover:text-white transition-colors">Privacy Policy</Link></li>
              <li><Link href="/refund-policy" className="hover:text-white transition-colors">Refund & Cancellation</Link></li>
              <li><Link href="/shipping-policy" className="hover:text-white transition-colors">Shipping & Delivery</Link></li>
              <li className="pt-1 text-[#FFD6E6] flex flex-wrap items-center gap-x-2 gap-y-1">
                <a href="tel:+918489324697" className="hover:text-white whitespace-nowrap">+91 84893 24697</a>
                <span>•</span>
                <a href="tel:+919655888829" className="hover:text-white whitespace-nowrap">+91 96558 88829</a>
                <span>•</span>
                <a href="tel:+917373737810" className="hover:text-white whitespace-nowrap">+91 73737 37810</a>
                <span>•</span>
                <a href="mailto:trichylollipop@gmail.com" className="hover:text-white">trichylollipop@gmail.com</a>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright */}
        <div className="pt-5 flex flex-col sm:flex-row items-center justify-between text-[11px] text-[#D8B6AE] gap-2">
          <p>© 2019 Lollipop Cake Shop. Made for Moments. Baked for Memories.</p>
          <p>Freshly Baked Daily in Trichy</p>
        </div>
      </div>
    </footer>
  );
}
