import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-poppins)", "Poppins", "system-ui", "-apple-system", "sans-serif"],
        serif: ["var(--font-poppins)", "Poppins", "Georgia", "serif"],
        display: ["var(--font-poppins)", "Poppins", "system-ui", "-apple-system", "sans-serif"],
        heading: ["var(--font-poppins)", "Poppins", "system-ui", "-apple-system", "sans-serif"],
        body: ["var(--font-poppins)", "Poppins", "system-ui", "-apple-system", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
