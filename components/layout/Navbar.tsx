"use client";

import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useCart } from "@/components/cart/CartProvider";
import { PRODUCTS_DATA, getCardPrice } from "@/lib/products";

const NAV_LINKS: { href: string; label: string; icon?: string }[] = [
  { href: "/", label: "Home" },
  { href: "/cakes", label: "Cakes" },
  { href: "/dry-cakes", label: "Dry Cakes" },
  { href: "/custom-cake", label: "Customized Cakes" },
  { href: "/first-birthday", label: "1st Birthday" },
  { href: "/wedding-cakes", label: "Wedding" },
  { href: "/bento-cake", label: "Bento Cake" },
  { href: "/snacks", label: "Snacks" },
  { href: "/about", label: "About Us" },
];

const SHOP_LINKS = [
  { href: "/cakes", label: "All cakes", icon: "cake" },
  { href: "/dry-cakes", label: "Dry cakes", icon: "bakery_dining" },
  { href: "/bento-cake", label: "Bento cakes", icon: "lunch_dining" },
  { href: "/snacks", label: "Snacks", icon: "cookie" },
];

const OCCASION_LINKS = [
  { href: "/custom-cake", label: "Customised cakes", icon: "cake" },
  { href: "/first-birthday", label: "1st birthday cakes", icon: "child_care" },
  { href: "/wedding-cakes", label: "Wedding cakes", icon: "favorite" },
];

const UTILITY_LINKS = [
  { href: "/track-order", label: "Track my order", icon: "local_shipping" },
  { href: "/about", label: "About us", icon: "info" },
];

export default function Navbar() {
  const pathname = usePathname();
  const { itemCount } = useCart();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const isPanelOpen = drawerOpen || searchOpen;
    document.body.style.overflow = isPanelOpen ? "hidden" : "";
    document.body.classList.toggle("slide-panel-open", isPanelOpen);
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("lollipop:slide-panel", {
          detail: { open: isPanelOpen },
        })
      );
    }
    return () => {
      document.body.style.overflow = "";
      document.body.classList.remove("slide-panel-open");
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("lollipop:slide-panel", {
            detail: { open: false },
          })
        );
      }
    };
  }, [drawerOpen, searchOpen]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return PRODUCTS_DATA.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.subCategory.toLowerCase().includes(q)
    ).slice(0, 8);
  }, [query]);

  function goToProduct(id: string) {
    setSearchOpen(false);
    setQuery("");
    router.push(`/products/${id}`);
  }

  if (pathname?.startsWith("/admin")) {
    return null;
  }

  const isTrackActive =
    pathname === "/track-order" || pathname?.startsWith("/search-order");

  const isProductPage =
    pathname === "/cakes" ||
    pathname === "/dry-cakes" ||
    pathname === "/custom-cake" ||
    pathname === "/first-birthday" ||
    pathname === "/wedding-cakes" ||
    pathname === "/bento-cake" ||
    pathname === "/snacks" ||
    pathname?.startsWith("/products");

  return (
    <>
      <header
        id="main-header"
        className={`${
          isProductPage ? "relative" : "relative lg:sticky lg:top-2.5"
        } z-50 w-full px-0 pt-0 lg:px-10 lg:pt-2.5 pointer-events-none bg-transparent`}
      >
        <div className="pointer-events-auto w-full bg-white/85 lg:bg-white/80 backdrop-blur-xl shadow-[0_4px_16px_-4px_rgba(158,16,63,0.10)] lg:shadow-[0_12px_32px_-8px_rgba(158,16,63,0.18),0_4px_12px_-2px_rgba(90,39,32,0.08)] rounded-none lg:rounded-full border-b border-[#F5D6E4]/80 lg:border lg:border-[#F5D6E4] lg:max-w-[1380px] lg:mx-auto px-3 min-[380px]:px-4 sm:px-6 lg:px-7 py-2.5 sm:py-3 flex items-center justify-between gap-2 sm:gap-4 transition-all duration-300">
          <Link
            href="/"
            className="relative flex items-center gap-0.5 sm:gap-1 group min-w-0 lg:flex-shrink-0 focus:outline-none"
          >
            {/* Animated Cherry/Berry accent perched top-left of 'L' */}
            <svg
              viewBox="0 0 24 24"
              className="w-4 h-4 sm:w-5 sm:h-5 -mr-1.5 sm:-mr-2 -mt-2.5 sm:-mt-3.5 lg:-mt-4 shrink-0 animate-cherry-bob group-hover:scale-125 transition-transform duration-300"
              aria-hidden="true"
            >
              <circle cx="11" cy="14" r="6.5" fill="#EB3A7E" />
              <circle cx="15" cy="12" r="5" fill="#FF7EB3" />
              <path d="M10 7.5C11 4 14 3 16 4" stroke="#4D8B31" strokeWidth="2.2" strokeLinecap="round" fill="none" />
            </svg>
            <span className="font-display font-semibold text-[15px] min-[360px]:text-base min-[400px]:text-lg sm:text-xl text-[#5A2720] tracking-tight leading-none group-hover:text-[#EB3A7E] transition-colors truncate">
              Lollipop Cake Shop
            </span>
            {/* Animated Heart top-right of 'Shop' */}
            <span className="text-[#EB3A7E] text-xs sm:text-sm -mt-2.5 sm:-mt-3.5 lg:-mt-4 ml-0.5 shrink-0 animate-float-fast group-hover:scale-125 transition-transform duration-300">
              ♥
            </span>
          </Link>

          <nav aria-label="Main Navigation" className="hidden lg:flex items-center gap-1.5 xl:gap-2.5 text-[12px] xl:text-[13px] uppercase tracking-wider font-semibold whitespace-nowrap">
            {NAV_LINKS.map((l) => {
              const isActive =
                l.href === "/"
                  ? pathname === "/"
                  : pathname === l.href || pathname?.startsWith(l.href);
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  className={`relative px-2.5 py-1.5 rounded-full flex items-center gap-1 transition-all duration-200 whitespace-nowrap focus:outline-none ${isActive
                      ? "bg-[#EB3A7E]/12 text-[#EB3A7E] shadow-2xs"
                      : "text-[#5A2720] hover:text-[#EB3A7E] hover:bg-white/60"
                    }`}
                >
                  {l.icon && (
                    <span className="material-symbols-outlined text-base xl:text-lg leading-none">
                      {l.icon}
                    </span>
                  )}
                  <span>{l.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-0.5 min-[380px]:gap-1.5 sm:gap-2.5 flex-shrink-0">
            <button
              className="search-toggle-btn p-1.5 min-[380px]:p-2 text-[#5A2720] hover:text-[#EB3A7E] hover:bg-[#FCECF0] rounded-full transition-colors flex items-center justify-center"
              aria-label="Search"
              onClick={() => setSearchOpen(true)}
              suppressHydrationWarning
            >
              <span className="material-symbols-outlined text-[22px] sm:text-2xl">search</span>
            </button>
            <Link
              href="/cart"
              className="relative p-1.5 min-[380px]:p-2 text-[#5A2720] hover:text-[#EB3A7E] hover:bg-[#FCECF0] rounded-full transition-colors flex items-center justify-center"
              aria-label="Cart"
              title="View Cart"
            >
              <span className="material-symbols-outlined text-[22px] sm:text-2xl">shopping_bag</span>
              <span
                className={`cart-badge-count absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] sm:min-w-[20px] sm:h-5 px-1 bg-[#EB3A7E] text-white text-[10px] sm:text-[11px] font-bold rounded-full flex items-center justify-center shadow-sm transition-transform ${
                  itemCount > 0 ? "scale-105" : "scale-100"
                }`}
              >
                {itemCount}
              </span>
            </Link>
            <Link
              href="/track-order"
              className={`hidden sm:flex p-2 rounded-full transition-colors items-center justify-center ${isTrackActive
                  ? "text-[#EB3A7E] bg-[#FCECF0]"
                  : "text-[#5A2720] hover:text-[#EB3A7E] hover:bg-[#FCECF0]"
                }`}
              aria-label="Track My Order"
              title="Track My Order"
            >
              <span className="material-symbols-outlined text-2xl">local_shipping</span>
            </Link>
            <button
              className="mobile-menu-toggle lg:hidden p-1.5 min-[380px]:p-2 text-[#5A2720] hover:text-[#EB3A7E] hover:bg-[#FCECF0] rounded-full transition-colors flex items-center justify-center"
              aria-label="Open Menu"
              onClick={() => setDrawerOpen(true)}
              suppressHydrationWarning
            >
              <span className="material-symbols-outlined text-[22px] sm:text-2xl">menu</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Floating Menu Backdrop */}
      <div
        className={`lg:hidden fixed inset-0 bg-[#36130D]/30 backdrop-blur-[2px] z-50 transition-opacity duration-300 ${
          drawerOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        }`}
        onClick={() => setDrawerOpen(false)}
      />

      {/* Floating Mobile Menu Card (Drops down from top) */}
      <aside
        className={`lg:hidden fixed top-3.5 right-3 sm:right-5 w-[calc(100vw-24px)] max-w-[300px] max-h-[calc(100dvh-1.75rem)] bg-[#FFF9F6] border border-[#EBC9C4] rounded-2xl z-50 shadow-[0_22px_50px_-10px_rgba(54,19,13,0.28)] flex flex-col overflow-hidden transition-all duration-300 ease-out origin-top-right ${
          drawerOpen
            ? "opacity-100 translate-y-0 scale-100 pointer-events-auto"
            : "opacity-0 -translate-y-6 scale-95 pointer-events-none"
        }`}
      >
        {/* Drawer Header */}
        <div className="flex-shrink-0 flex items-center justify-between gap-2 border-b border-[#EBC9C4]/60 px-4 py-3.5 bg-[#FFF9F6]">
          <Link
            href="/"
            onClick={() => setDrawerOpen(false)}
            className="flex items-center gap-1.5 min-w-0 font-display font-semibold text-base min-[360px]:text-lg text-[#5A2720] tracking-tight hover:text-[#A71349] transition-colors"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
              <circle cx="9" cy="15" r="4.5" fill="#A71349" />
              <circle cx="15" cy="14" r="4" fill="#EB3A7E" />
              <path d="M9 10.5C10 6 13 4 16 4" stroke="#4D8B31" strokeWidth="2" strokeLinecap="round" fill="none" />
              <path d="M15 10C14.5 7 14 5.5 16 4" stroke="#4D8B31" strokeWidth="1.8" strokeLinecap="round" fill="none" />
            </svg>
            <span className="truncate">Lollipop Cake Shop</span>
          </Link>
          <button
            className="p-1.5 text-[#75534F] hover:text-[#36130D] rounded-full hover:bg-[#FAE6E6] transition-colors cursor-pointer flex items-center justify-center"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close menu"
            suppressHydrationWarning
          >
            <span className="material-symbols-outlined text-xl">close</span>
          </button>
        </div>

        {/* Drawer Scrollable Links Container */}
        <nav aria-label="Mobile Navigation" className="flex-1 min-h-0 overflow-y-auto px-3 py-3 space-y-3 overscroll-contain">
          {/* Home Link */}
          <Link
            href="/"
            onClick={() => setDrawerOpen(false)}
            className={`px-3 py-2.5 rounded-xl flex items-center gap-3 text-sm transition-colors ${
              pathname === "/"
                ? "bg-[#FCECF0] text-[#A71349] font-semibold"
                : "text-[#36130D] hover:bg-[#FAE6E6]/60 font-medium"
            }`}
          >
            <span className={`material-symbols-outlined text-lg ${pathname === "/" ? "text-[#A71349]" : "text-[#75534F]"}`}>
              home
            </span>
            <span>Home</span>
          </Link>

          {/* SHOP Section */}
          <div>
            <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#75534F]">
              Shop
            </p>
            <div className="space-y-0.5">
              {SHOP_LINKS.map((l) => {
                const isActive = pathname === l.href || pathname?.startsWith(l.href);
                return (
                  <Link
                    key={l.href}
                    href={l.href}
                    onClick={() => setDrawerOpen(false)}
                    className={`px-3 py-2 rounded-xl flex items-center gap-3 text-sm transition-colors ${
                      isActive
                        ? "bg-[#FCECF0] text-[#A71349] font-semibold"
                        : "text-[#36130D] hover:bg-[#FAE6E6]/60 font-medium"
                    }`}
                  >
                    <span className={`material-symbols-outlined text-lg ${isActive ? "text-[#A71349]" : "text-[#75534F]"}`}>
                      {l.icon}
                    </span>
                    <span>{l.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>

          {/* SPECIAL OCCASIONS Section */}
          <div>
            <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#75534F]">
              Special Occasions
            </p>
            <div className="space-y-0.5">
              {OCCASION_LINKS.map((l) => {
                const isActive = pathname === l.href || pathname?.startsWith(l.href);
                return (
                  <Link
                    key={l.href}
                    href={l.href}
                    onClick={() => setDrawerOpen(false)}
                    className={`px-3 py-2 rounded-xl flex items-center gap-3 text-sm transition-colors ${
                      isActive
                        ? "bg-[#FCECF0] text-[#A71349] font-semibold"
                        : "text-[#36130D] hover:bg-[#FAE6E6]/60 font-medium"
                    }`}
                  >
                    <span className={`material-symbols-outlined text-lg ${isActive ? "text-[#A71349]" : "text-[#75534F]"}`}>
                      {l.icon}
                    </span>
                    <span>{l.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Divider & Utility Links */}
          <div className="pt-2 border-t border-[#EBC9C4]/60 space-y-0.5">
            {UTILITY_LINKS.map((l) => {
              const isActive = pathname === l.href || pathname?.startsWith(l.href);
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  onClick={() => setDrawerOpen(false)}
                  className={`px-3 py-2 rounded-xl flex items-center gap-3 text-sm transition-colors ${
                    isActive
                      ? "bg-[#FCECF0] text-[#A71349] font-semibold"
                      : "text-[#36130D] hover:bg-[#FAE6E6]/60 font-medium"
                  }`}
                >
                  <span className={`material-symbols-outlined text-lg ${isActive ? "text-[#A71349]" : "text-[#75534F]"}`}>
                    {l.icon}
                  </span>
                  <span>{l.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>

        {/* Drawer Footer - Berry View Cart Button */}
        <div className="flex-shrink-0 px-3.5 pb-3.5 pt-2 bg-[#FFF9F6]">
          <Link
            href="/cart"
            onClick={() => setDrawerOpen(false)}
            className="w-full bg-[#A71349] hover:bg-[#86103B] text-white py-3 px-4 rounded-xl flex items-center justify-center gap-2 font-semibold text-sm shadow-sm active:scale-[0.98] transition-all"
          >
            <span className="material-symbols-outlined text-lg">shopping_bag</span>
            <span>View cart</span>
            {itemCount > 0 && (
              <span className="ml-1 bg-white/20 text-white text-xs font-bold px-2 py-0.5 rounded-full">
                {itemCount}
              </span>
            )}
          </Link>
        </div>
      </aside>

      {/* Search Modal */}
      {searchOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-50 backdrop-blur-sm flex items-start justify-center pt-16 sm:pt-24 px-3 sm:px-4"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="bg-[#FFF9F5] w-full max-w-2xl rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-2xl border border-[#E6C184]/40 relative"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-[#E6C184]/30 pb-4">
              <span className="material-symbols-outlined text-2xl text-[#962854]">search</span>
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search Belgian Truffle, Bento Cakes, Pastries..."
                className="w-full bg-transparent text-base text-[#1C0D0A] font-medium focus:outline-none placeholder-[#5C524E]"
                suppressHydrationWarning
              />
              <button
                className="p-2 text-[#5C524E] hover:text-[#1C0D0A]"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
                suppressHydrationWarning
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <div className="mt-4 max-h-80 overflow-y-auto space-y-2">
              {query.trim().length < 2 ? (
                <p className="text-xs text-[#5C524E] text-center py-6 font-medium">
                  Start typing to search delicious cakes & treats...
                </p>
              ) : results.length === 0 ? (
                <p className="text-xs text-[#5C524E] text-center py-6 font-medium">
                  No products found for &ldquo;{query}&rdquo;.
                </p>
              ) : (
                results.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => goToProduct(p.id)}
                    className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-[#FAF3EC] transition-colors text-left"
                  >
                    <div className="w-12 h-12 rounded-lg overflow-hidden bg-[#F1E6DF] flex-shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.image} alt={p.name} className="w-full h-full object-cover" />
                    </div>
                    <div className="min-w-0 flex-grow">
                      <p className="text-sm font-semibold text-[#1C0D0A] truncate">{p.name}</p>
                      <p className="text-xs text-[#5C524E]">₹{getCardPrice(p)}</p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
