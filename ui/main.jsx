import React from "react";
import { createRoot } from "react-dom/client";
import FloatingMenu, { menuGroups } from "./FloatingMenu";
import photo from "./mango.webp";
import "./demo.css";

const path = window.location.pathname;
const pages = menuGroups.flatMap(group => group.links);
const title = path === "/cart" ? "Your cart" : pages.find(link => link[1] === path)?.[0];
function Demo() {
  return <><header className="demo-bar"><strong>Lollipop Cake Shop</strong><FloatingMenu /></header>
    <main className="demo-main"><h1>{path === "/" ? "Mango cake" : title}</h1>
      {path === "/" ? <img src={photo} alt="Mango cake on a wooden cake stand" /> :
        <p>{path === "/cart" ? "Your cart is empty." : "Sample navigation destination."}</p>}
    </main></>;
}
createRoot(document.getElementById("root")).render(<Demo />);
