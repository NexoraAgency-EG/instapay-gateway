import type { Config } from "tailwindcss";

// Tailwind v4 uses CSS @import "tailwindcss"; in globals.css, this file kept minimal if needed
const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
};

export default config;
