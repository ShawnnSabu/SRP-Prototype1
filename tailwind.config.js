/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        cream: '#FFFDF7',
        ink: '#1E293B',
        appu: '#7C8FA8',
      },
      fontFamily: {
        mal: ['"Noto Sans Malayalam"', '"Nirmala UI"', '"Manjari"', '"AnjaliOldLipi"', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
