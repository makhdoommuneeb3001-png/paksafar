/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      screens: { xs: '380px', '3xl': '1920px' },
      colors: {
        // PakSafar identity: deep pine (Pakistan flag green, richer/darker than
        // the old emerald) + warm terracotta + marigold + truck-art pink.
        brand: { 50: '#EFFAF4', 100: '#D8F2E4', 200: '#B2E4CC', 300: '#7DD0A9', 400: '#45B787', 500: '#1F9D6D', 600: '#0F7F56', 700: '#0B6547', 800: '#0A4F39', 900: '#073D2C', 950: '#042A1E' },
        terracotta: { 50: '#FEF6EF', 100: '#FCE8D8', 200: '#F9CFAF', 300: '#F3A97E', 400: '#E87A45', 500: '#DE5A24', 600: '#C7471B', 700: '#A63A16', 800: '#7E2E12', 900: '#5C2210' },
        marigold: { 50: '#FFFBEB', 100: '#FDF0CE', 200: '#F9E1A0', 300: '#F5CB63', 400: '#EFB93C', 500: '#E9A319', 600: '#C98710', 700: '#A66E0D' },
        truckpink: { 100: '#FBDCE7', 500: '#D6336C', 600: '#B8285A' },
        sand: { 50: '#FFFBF3', 100: '#FBF3E2', 200: '#F5E7C9', 300: '#EDD7A4', 400: '#E0BE7D', 500: '#C99B4E' },
        mountain: { 50: '#EEF4FA', 100: '#DCE8F3', 200: '#B7CFE6', 300: '#8AADD2', 400: '#5B84B4', 500: '#2E5A88', 600: '#234A73', 700: '#1B3A5C', 800: '#142C49', 900: '#0E1F35' },
      },
      fontFamily: { display: ['Sora', 'Poppins', 'sans-serif'], sans: ['Inter', 'system-ui', 'sans-serif'] },
      boxShadow: { soft: '0 10px 30px -12px rgba(4,42,30,0.28)', lift: '0 18px 40px -16px rgba(4,42,30,0.38)' },
    },
  },
  plugins: [],
};
