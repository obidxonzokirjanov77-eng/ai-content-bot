import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        void: "#000000",
        chalk: "#F7F5FF",
        mist: "#A29FB5",
        haze: "#6E6A82",
        uv: { DEFAULT: "#9B6CFF", soft: "#C4AAFF", deep: "#5B2FD6" },
        plum: "#2A1060",
        line: "rgba(255,255,255,0.09)",
        glass: "rgba(255,255,255,0.045)",
        danger: "#FF6B8B",
        ok: "#7CE3B5",
        warn: "#FFD27A",
      },
      fontFamily: {
        display: ['"Unbounded Variable"', "system-ui", "sans-serif"],
        sans: ['"Manrope Variable"', "system-ui", "sans-serif"],
      },
      borderRadius: {
        panel: "28px",
        card: "18px",
        ctl: "12px",
      },
      keyframes: {
        sweep: { "0%": { left: "0%" }, "100%": { left: "100%" } },
        rise: { "0%": { opacity: "0", transform: "translateY(14px)" }, "100%": { opacity: "1", transform: "none" } },
        pop: { "0%": { opacity: "0", transform: "scale(.97)" }, "100%": { opacity: "1", transform: "none" } },
        blink: { "0%,100%": { opacity: "1" }, "50%": { opacity: "0" } },
        grow: { "0%": { transform: "scaleX(0)" }, "100%": { transform: "scaleX(1)" } },
      },
      animation: {
        sweep: "sweep 6s cubic-bezier(.6,.05,.3,1) 0.6s infinite",
        rise: "rise .7s cubic-bezier(.2,.7,.2,1) both",
        pop: "pop .22s cubic-bezier(.2,.7,.2,1) both",
        blink: "blink 1s steps(1) infinite",
        grow: "grow 1.1s cubic-bezier(.2,.7,.2,1) both",
      },
    },
  },
  plugins: [],
};
export default config;
