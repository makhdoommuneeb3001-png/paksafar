/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      screens: { xs: '380px', '3xl': '1920px' },
      colors: {
        // PakSafar identity v3 — "Alpine Slate & Warm Ochre" (Jaka's
        // critique, 2026-12-03): the bright yellow #FDE428 was too sharp
        // and fintech-like for a mountain-travel brand. Deep navy stays
        // the anchor (#0B192C / #0F1E36); the accent is now a warm
        // amber/ochre (#D99B26 / #E0A82E). `brand` IS the navy scale and
        // `sun` IS the ochre scale, so every existing brand-*/sun-* class
        // follows the new palette with no per-file edits.
        brand: { 50: '#EEF2F7', 100: '#D8E1EC', 200: '#B2C3D8', 300: '#89A3C2', 400: '#5E7FA9', 500: '#3E6191', 600: '#26497B', 700: '#17325B', 800: '#0F1E36', 900: '#0B192C', 950: '#071120' },
        sun: { 100: '#FBF3DF', 200: '#F6E3B0', 300: '#EFCF7D', 400: '#E0A82E', 500: '#D99B26', 600: '#B97F1B', 700: '#966313' },
      },
      fontFamily: { display: ['Sora', 'Poppins', 'sans-serif'], sans: ['Inter', 'system-ui', 'sans-serif'] },
      boxShadow: { soft: '0 10px 30px -12px rgba(11,25,44,0.28)', lift: '0 18px 40px -16px rgba(11,25,44,0.38)' },
    },
  },
  plugins: [],
};
