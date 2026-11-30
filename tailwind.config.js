/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Figtree', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        display: ['"Bricolage Grotesque"', 'Figtree', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      // Placeholder brand blue and navy; swap for Meridian's brand colours (also in src/index.css).
      colors: {
        brand: {
          50: '#eaf0ff',
          100: '#dbe4ff',
          500: '#4a73ff',
          600: '#2d5bff',
          700: '#1f45d9',
        },
        navy: '#0f1a33',
      },
    },
  },
  plugins: [],
};
