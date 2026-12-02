import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        eneam: {
          navy: "#0f2d52",
          blue: "#1d4ed8",
          sky: "#eff6ff",
          gold: "#d97706",
        },
      },
    },
  },
  plugins: [],
};

export default config;
