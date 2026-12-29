/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        slate: { 100: '#f4f4f5', 200: '#e4e4e7', 300: '#d4d4d8', 400: '#a5a6ae', 500: '#90929b', 600:'#686972', 700:'#393a3e', 800:'#292a2e', 900:'#191a1d', 950:'#0a0b0c' },
        sky: { 200:'#affecc', 300:'#86eabb', 400:'#63dfac', 500:'#46cc91', 600:'#178050', 950:'#0d372a' },
        indigo: { 300:'#d2d4da', 400:'#adb2be', 500:'#535964', 600:'#373940' },
        dark: {
          900: '#090d16',
          850: '#0c1220',
          800: '#111827',
          700: '#1e293b',
          600: '#334155',
        },
        brand: {
          50: '#f0f9ff',
          100: '#e0f2fe',
          400: '#38bdf8',
          500: '#0ea5e9',
          600: '#0284c7',
        }
      },
      fontFamily: {
        sans: ['"Geist Variable"', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['"Geist Mono Variable"', 'monospace'],
      }
    },
  },
  plugins: [],
}
