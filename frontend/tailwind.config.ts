import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#202747",
        muted: "#69718a",
        paper: "#fbfaf6",
        plum: "#7052e6",
        mint: "#5bd5aa",
        coral: "#ff786c",
        gold: "#ffc857",
        sky: "#5aafff"
      },
      boxShadow: {
        card: "0 18px 60px rgba(32, 39, 71, 0.09)",
        lift: "0 10px 24px rgba(112, 82, 230, 0.24)"
      },
      fontFamily: {
        sans: ["Trebuchet MS", "Avenir Next", "Segoe UI", "sans-serif"]
      }
    }
  },
  plugins: []
} satisfies Config;
