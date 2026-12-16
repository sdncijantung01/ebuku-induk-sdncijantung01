/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: {
          50: '#eef6ff',
          100: '#d9ebff',
          200: '#bcddff',
          300: '#8ec7ff',
          400: '#59a7ff',
          500: '#3384fc',
          600: '#1d63f1',
          700: '#154dde',
          800: '#183fb4',
          900: '#19398e',
          950: '#142456',
        },
      },
    },
  },
  plugins: [],
};
