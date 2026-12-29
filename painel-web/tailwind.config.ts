import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        cream: '#faf7f2',
        sidebar: '#f2ebe1',
        subtle: '#f8f3ec',
        line: '#e6dcce',
        'line-strong': '#d5c5b2',
        ink: '#3b2f2f',
        'ink-soft': '#594943',
        muted: '#85746c',
        gold: {
          DEFAULT: '#c59b27',
          hover: '#b3891f',
          light: '#f9f2de',
          border: '#e0c885',
        },
        success: {
          DEFAULT: '#3c734b',
          bg: '#edf7ef',
        },
        danger: {
          DEFAULT: '#b24135',
          bg: '#fdf0ed',
        },
      },
      fontFamily: {
        serif: ['var(--font-playfair)', 'Georgia', 'serif'],
        sans: ['var(--font-inter)', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        gold: '0 4px 14px rgba(197, 155, 39, 0.25)',
        card: '0 1px 3px rgba(59, 47, 47, 0.06), 0 1px 2px rgba(59, 47, 47, 0.04)',
      },
    },
  },
  plugins: [],
};

export default config;
