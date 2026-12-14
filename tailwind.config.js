/** @type {import('tailwindcss').Config} */
module.exports = {
  // NOTE: Update this to include the paths to all files that contain Nativewind classes.
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
    "./app/**/*.{js,jsx,ts,tsx}",
    "./components/**/*.{js,jsx,ts,tsx}",
  ],
  presets: [require("nativewind/preset")],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        background: {
          light: "#FDF6E9",
          dark: "#01081c",
          DEFAULT: "#FDF6E9",
        },
        bgLight: "#FDF6E9",
        bgDark: "#01081c",
        textLight: "#191828",
        textDark: "#FDF6E9",
        brown: "#5C4033",
        orangeRed: "#e08b65",
        actionDark: "#C73D17", // Orange-red action shade with readable white text.
        surfaceLight: "rgba(255, 252, 246, 0.90)",
        surfaceDark: "rgba(7, 19, 45, 0.90)",
        surfaceBorderLight: "rgba(255, 255, 255, 0.88)",
        surfaceBorderDark: "rgba(255, 255, 255, 0.28)",
        mutedLight: "#5D5B62",
        mutedDark: "#C6D2E1",
        beige: {
          DEFAULT: "#FDF6E9",
          50: "#FFFCF6",
          100: "#FEF9F0",
          200: "#FDF6E9",
          300: "#FBF0DC",
          400: "#FDF6E9",
          500: "#F5E5C9",
        },
        navy: {
          DEFAULT: "#0A1634",
          800: "#102047",
          900: "#0A1634",
        },
      },
    },
  },
  plugins: [],
};
