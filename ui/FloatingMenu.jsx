import React, { useEffect, useId, useRef, useState } from "react";
import {
  Cake, CakeSlice, Cherry, Cookie, Croissant, Gift, Heart, House,
  Info, Menu, PartyPopper, ShoppingBag, Truck, X
} from "lucide-react";
import "./FloatingMenu.css";

export const menuGroups = [
  { links: [["Home", "/", House]] },
  { title: "Shop", links: [
    ["All cakes", "/cakes", CakeSlice], ["Dry cakes", "/dry-cakes", Croissant],
    ["Bento cakes", "/bento-cakes", Cake], ["Snacks", "/snacks", Cookie]
  ] },
  { title: "Special occasions", links: [
    ["Customised cakes", "/customised-cakes", Gift],
    ["1st birthday cakes", "/first-birthday", PartyPopper],
    ["Wedding cakes", "/wedding-cakes", Heart]
  ] },
  { links: [["Track my order", "/track-order", Truck], ["About us", "/about", Info]] }
];

export default function FloatingMenu({
  groups = menuGroups, brand = "Lollipop Cake Shop", cartHref = "/cart",
  cartCount = 0, currentPath = window.location.pathname, onNavigate
}) {
  const dialog = useRef(null);
  const trigger = useRef(null);
  const id = useId();
  const [open, setOpen] = useState(false);

  function positionMenu() {
    const rect = trigger.current.getBoundingClientRect();
    dialog.current.style.setProperty("--fm-top", Math.max(12, rect.bottom + 8) + "px");
    dialog.current.style.setProperty("--fm-right", Math.max(12, window.innerWidth - rect.right) + "px");
  }

  function show() {
    positionMenu();
    dialog.current.showModal();
    setOpen(true);
  }

  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const original = root.style.overflow;
    root.style.overflow = "hidden";
    window.addEventListener("resize", positionMenu);
    return () => {
      root.style.overflow = original;
      window.removeEventListener("resize", positionMenu);
    };
  }, [open]);

  function follow(event, href) {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    dialog.current.close();
    if (onNavigate) {
      event.preventDefault();
      onNavigate(href);
    }
  }

  return <>
    <button type="button" className="fm-trigger" ref={trigger} onClick={show}
      aria-haspopup="dialog" aria-expanded={open} aria-controls={id} aria-label="Open menu">
      <Menu aria-hidden="true" />
    </button>
    <dialog id={id} className="fm-panel" ref={dialog} aria-labelledby={id + "-title"}
      onClose={() => setOpen(false)}
      onClick={event => {
        if (event.target !== dialog.current) return;
        const r = dialog.current.getBoundingClientRect();
        if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.current.close();
      }}>
      <header className="fm-heading">
        <strong id={id + "-title"}><Cherry aria-hidden="true" />{brand}</strong>
        <button type="button" aria-label="Close menu" onClick={() => dialog.current.close()}><X /></button>
      </header>
      <nav className="fm-links" aria-label="Main navigation">
        {groups.map(group => <div className="fm-group" key={group.links[0][1]}>
          {group.title && <h2>{group.title}</h2>}
          {group.links.map(([label, href, Icon]) => (
            <a key={href} href={href} onClick={e => follow(e, href)}
              aria-current={href === currentPath ? "page" : undefined}>
              <Icon aria-hidden="true" />{label}
            </a>
          ))}
        </div>)}
      </nav>
      <footer className="fm-footer">
        <a href={cartHref} onClick={e => follow(e, cartHref)}>
          <ShoppingBag aria-hidden="true" />View cart{cartCount > 0 && " (" + cartCount + ")"}
        </a>
      </footer>
    </dialog>
  </>;
}
