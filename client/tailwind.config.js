/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      screens: { xs: '380px', '3xl': '1920px' },
      colors: {
        // PakSafar identity v2 — Jaka's direction (from his reference image,
        // colours sampled from the image itself):
        //   DEEP NAVY #0A223C  +  BRIGHT YELLOW #FDE428  +  white bold type.
        // `brand` IS the navy scale, so every existing brand-* class is navy.
        // `sun` is the yellow accent scale. No green / terracotta / pink left.
        brand: { 50: '#EEF2F8', 100: '#D9E2F0', 200: '#B3C6DE', 300: '#8AA5C9', 400: '#5C7FAE', 500: '#3A5E92', 600: '#23477C', 700: '#16315C', 800: '#0F2547', 900: '#0A223C', 950: '#061527' },
        sun: { 100: '#FFFBE0', 200: '#FFF3A3', 300: '#FFEC5C', 400: '#FDE428', 500: '#F5D90A', 600: '#D9BC00', 700: '#B89E00' },
      },
      fontFamily: { display: ['Sora', 'Poppins', 'sans-serif'], sans: ['Inter', 'system-ui', 'sans-serif'] },
      boxShadow: { soft: '0 10px 30px -12px rgba(6,21,39,0.28)', lift: '0 18px 40px -16px rgba(6,21,39,0.38)' },
    },
  },
  plugins: [],
};
