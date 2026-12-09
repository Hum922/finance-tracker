/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['Public Sans', 'system-ui', 'sans-serif'] },
      colors: {
        income: { 50: '#f0f8f3', 100: '#dcece1', 900: '#205940' },
        expense: { 50: '#fff3f0', 100: '#f2dfd9', 900: '#873e34' },
        net: { 50: '#eef5fb', 100: '#dce7f1', 900: '#254e75' },
        investment: { 50: '#f4f1fb', 100: '#e6dff2', 900: '#563f7c' },
        savings: { 50: '#f0f7f7', 100: '#dceaea', 900: '#245a5b' },
        loan: { 50: '#fbf4e9', 100: '#eee3d1', 900: '#75552b' },
      },
    },
  },
  plugins: [],
};
