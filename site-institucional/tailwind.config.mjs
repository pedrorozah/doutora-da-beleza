/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}'],
  theme: {
    extend: {
      colors: {
        obsidian: {
          DEFAULT: '#0A0A0A',
          soft: '#121212',
          card: '#171717',
          elevated: '#1F1F1F',
          border: '#2B2B2B',
        },
        gold: {
          light: '#F3DC96',
          DEFAULT: '#D4AF37',
          dark: '#B88D1D',
        },
        chalk: {
          DEFAULT: '#FFFFFF',
          soft: '#E5E5E5',
          muted: '#A3A3A3',
        },
      },
      fontFamily: {
        serif: ['"Playfair Display"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
      },
      animation: {
        marquee: 'marquee 28s linear infinite',
      },
      keyframes: {
        marquee: {
          '0%': { transform: 'translateX(0%)' },
          '100%': { transform: 'translateX(-50%)' },
        },
      },
    },
  },
  plugins: [],
};
