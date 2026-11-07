"use client";

import { useEffect, useState, useRef } from "react";
import ScrollReveal from "@/components/common/ScrollReveal";

export interface Branch {
  id: string;
  name: string;
  address: string;
  hours: string;
  phone: string;
  phones: string[];
  lat: number;
  lng: number;
  mapsUrl: string;
}

const SUPPORT_PHONES = [
  "+91 84893 24697",
  "+91 96558 88829",
  "+91 73737 37810",
];

const BRANCHES: Branch[] = [
  {
    id: "b1",
    name: "Lollipop The Cake Shop — Branch 1 (Sanjeevi Nagar)",
    address: "Sanjeevi Nagar Main Rd, Saravana Nagar, Sanjeevi Nagar, Tiruchirappalli, Tamil Nadu 620002",
    hours: "10:00 AM – 10:00 PM (Open Daily)",
    phone: "+91 84893 24697",
    phones: SUPPORT_PHONES,
    lat: 10.835,
    lng: 78.702,
    mapsUrl: "https://maps.app.goo.gl/ngnZyn7GuqFfxaaw5",
  },
  {
    id: "b2",
    name: "Lollipop The Cake Shop — Branch 2 (Andar Veedhi)",
    address: "150, N Andar St, Tiruchirappalli, Tamil Nadu 620002",
    hours: "10:00 AM – 10:00 PM (Open Daily)",
    phone: "+91 84893 24697",
    phones: SUPPORT_PHONES,
    lat: 10.8285,
    lng: 78.6948,
    mapsUrl: "https://maps.app.goo.gl/JbPYv92uBmfUy9RY9",
  },
];

export default function BranchSection() {
  const [selectedBranchId, setSelectedBranchId] = useState<string>("b1");
  const mapRef = useRef<HTMLDivElement>(null);
  const leafletMapInstance = useRef<any>(null);
  const markersRef = useRef<{ [key: string]: any }>({});
  const [mapLoaded, setMapLoaded] = useState<boolean>(false);

  useEffect(() => {
    // Dynamically load Leaflet CSS & JS
    if (typeof window === "undefined") return;

    if (!document.getElementById("leaflet-css")) {
      const link = document.createElement("link");
      link.id = "leaflet-css";
      link.rel = "stylesheet";
      link.href = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css";
      document.head.appendChild(link);
    }

    const initMap = () => {
      const L = (window as any).L;
      if (!L || !mapRef.current || leafletMapInstance.current) return;

      try {
        const map = L.map(mapRef.current, { scrollWheelZoom: false });
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        }).addTo(map);

        const customIcon = L.divIcon({
          className: "",
          html: '<div style="width:34px;height:34px;border-radius:50% 50% 50% 0;background:#962854;transform:rotate(-45deg);border:3px solid #fff;box-shadow:0 6px 14px rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center;"><span style="transform:rotate(45deg);font-size:14px;color:#fff;" class="material-symbols-outlined">cake</span></div>',
          iconSize: [34, 34],
          iconAnchor: [17, 34],
          popupAnchor: [0, -32],
        });

        const bounds = L.latLngBounds(BRANCHES.map((b) => [b.lat, b.lng]));
        map.fitBounds(bounds.pad(0.5));

        BRANCHES.forEach((b) => {
          const marker = L.marker([b.lat, b.lng], { icon: customIcon, title: b.name }).addTo(map);
          marker.bindPopup(`<strong>${b.name}</strong><br>${b.address}`);
          marker.on("click", () => {
            setSelectedBranchId(b.id);
          });
          markersRef.current[b.id] = marker;
        });

        leafletMapInstance.current = map;
        setMapLoaded(true);

        // Open first popup
        if (markersRef.current["b1"]) {
          markersRef.current["b1"].openPopup();
        }
      } catch (err) {
        console.error("Leaflet init error:", err);
      }
    };

    if ((window as any).L) {
      initMap();
    } else {
      const script = document.createElement("script");
      script.id = "leaflet-js";
      script.src = "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js";
      script.onload = () => {
        initMap();
      };
      document.body.appendChild(script);
    }
  }, []);

  const handleSelectBranch = (branch: Branch) => {
    setSelectedBranchId(branch.id);
    if (leafletMapInstance.current && markersRef.current[branch.id]) {
      leafletMapInstance.current.flyTo([branch.lat, branch.lng], 16, { duration: 0.8 });
      markersRef.current[branch.id].openPopup();
    }
  };

  const currentBranch = BRANCHES.find((b) => b.id === selectedBranchId) || BRANCHES[0];

  return (
    <section className="bg-[#250527] text-white py-10 sm:py-14 scroll-mt-20 overflow-hidden" id="branches">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div>
          <h2 className="font-display font-bold text-2xl sm:text-4xl text-white">
            Visit either of our two branches
          </h2>
          <p className="text-[#D8C3B3] text-xs sm:text-sm mt-2 max-w-xl">
            Pick a branch below to see it on the interactive map, then get turn-by-turn directions in Google Maps.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 mt-7">
          {/* Branch List Cards */}
          <ScrollReveal direction="left" distance={50} duration={850} className="lg:col-span-5 space-y-3">
            {BRANCHES.map((b) => {
              const isSelected = b.id === selectedBranchId;
              return (
                <div
                  key={b.id}
                  onClick={() => handleSelectBranch(b)}
                  className={`p-4 sm:p-4.5 rounded-[6px] border transition-all cursor-pointer ${
                    isSelected
                      ? "border-[#E6C184] bg-[#2A082C] shadow-lg opacity-100 ring-1 ring-[#E6C184]/50"
                      : "border-white/20 bg-white/5 opacity-85 hover:opacity-100 hover:border-[#E6C184]/60 hover:bg-white/10"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-display font-bold text-lg sm:text-xl text-white">
                      {b.name}
                    </h3>
                  </div>
                  <p className="text-xs sm:text-sm text-[#D8C3B3] mt-1.5 leading-relaxed">
                    {b.address}
                  </p>

                  <dl className="mt-3 text-xs sm:text-sm space-y-1 text-[#E5D2E7] pt-2.5 border-t border-white/20">
                    <div className="flex gap-2">
                      <dt className="font-bold text-white">Hours:</dt>
                      <dd>{b.hours}</dd>
                    </div>
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                      <dt className="font-bold text-white shrink-0">Phone:</dt>
                      <dd className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        {b.phones.map((phone, idx) => (
                          <span key={phone} className="inline-flex items-center">
                            <a
                              href={`tel:${phone.replace(/\s/g, "")}`}
                              onClick={(e) => e.stopPropagation()}
                              className="text-[#E6C184] hover:underline font-bold whitespace-nowrap"
                            >
                              {phone}
                            </a>
                            {idx < b.phones.length - 1 && (
                              <span className="text-white/40 ml-2" aria-hidden="true">
                                /
                              </span>
                            )}
                          </span>
                        ))}
                      </dd>
                    </div>
                  </dl>

                  <a
                    href={b.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="mt-3.5 inline-flex items-center gap-2 py-2 px-4 !rounded-[4px] bg-white text-[#2A082C] font-bold text-xs hover:bg-[#E6C184] transition-colors !shadow-none border border-white/20 active:scale-95"
                  >
                    <span>Open in Google Maps</span>
                    <span className="material-symbols-outlined text-sm">east</span>
                  </a>
                </div>
              );
            })}
          </ScrollReveal>

          {/* Interactive Leaflet / OpenStreetMap Map Container */}
          <ScrollReveal direction="right" distance={50} duration={850} className="lg:col-span-7">
            <div className="rounded-[6px] overflow-hidden border border-white/25 bg-[#E8E0D8] min-h-[380px] h-full shadow-lg relative">
              <div ref={mapRef} id="branch-map" className="w-full h-full min-h-[380px] z-10" />

              {!mapLoaded && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#2A082C] text-white p-6 text-center z-20">
                  <span className="material-symbols-outlined text-3xl text-[#E6C184] animate-spin mb-2">
                    refresh
                  </span>
                  <h4 className="font-bold text-base mb-1">{currentBranch.name}</h4>
                  <p className="text-xs text-[#D8C3B3] mb-3">{currentBranch.address}</p>
                  <a
                    href={currentBranch.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-2 px-5 rounded-[4px] bg-[#E6C184] text-[#1C0D0A] font-bold text-xs"
                  >
                    Open Directions in Google Maps
                  </a>
                </div>
              )}
            </div>
          </ScrollReveal>
        </div>
      </div>
    </section>
  );
}
