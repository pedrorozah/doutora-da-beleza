/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}'],
  theme: {
    extend: {
      colors: {
        gold: {
          light: '#f5eed9',
          DEFAULT: '#b88d1d',
          dark: '#8a6713', // Calibrado para conformidade WCAG AA (>= 4.5:1 com branco)
        },
        ink: {
          DEFAULT: '#3b2f2f',
          light: '#615353',
        },
        sand: {
          light: '#faf7f2',
          DEFAULT: '#f4ede4',
          dark: '#e6dcce',
        },
        nude: {
          DEFAULT: '#ebd9c8',
        }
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
