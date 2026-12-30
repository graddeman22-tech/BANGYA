import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#fff7ed',
          100: '#ffedd5',
          200: '#fed7aa',
          300: '#fdba74',
          400: '#fb923c',
          500: '#ea580c',
          600: '#c2410c',
          700: '#9a3412',
          800: '#7c2d12',
          900: '#431407',
        },
        canvas: '#fbf9f6',
        surface: '#ffffff',
        sand: '#f3ede4',
        line: '#e6ddd0',
        ink: {
          DEFAULT: '#1c1917',
          muted: '#57534e',
          soft: '#78716c',
        },
        sage: {
          50: '#ecfdf5',
          100: '#d1fae5',
          600: '#047857',
          700: '#15803d',
        },
        turmeric: {
          50: '#fffbeb',
          100: '#fef3c7',
          700: '#b45309',
        },
      },
      fontFamily: {
        display: ['var(--font-fraunces)', 'Georgia', 'serif'],
        sans: ['var(--font-plus-jakarta)', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        warm: '0 2px 12px -2px rgba(28, 25, 23, 0.06), 0 1px 3px 0 rgba(28, 25, 23, 0.04)',
        'warm-lg': '0 18px 42px -12px rgba(28, 25, 23, 0.14), 0 4px 12px -2px rgba(28, 25, 23, 0.06)',
      },
      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.5rem',
      },
    },
  },
  plugins: [],
};

export default config;
