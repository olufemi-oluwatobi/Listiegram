import { fileURLToPath } from 'node:url';
const here = fileURLToPath(new URL('.', import.meta.url));

/** Listiegram: ink, paper and holo foil. */
export default {
  content: [here + 'index.html', here + 'src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: '#0d0c14', 2: '#15131e', 3: '#1d1a2b', 4: '#24202f' },
        line: { DEFAULT: '#2a2736', 2: '#34303f' },
        paper: '#f4f1ea', mute: '#a7a3b5', dim: '#75718a',
        pink: '#ff9ad5', butter: '#ffd59a', lime: '#c9ff9e', sky: '#8fe9ff', lilac: '#b9a4ff', bad: '#ff8a8a',
      },
      fontFamily: {
        display: ['Anton', 'Impact', 'sans-serif'],
        serif: ['"Instrument Serif"', 'Georgia', 'serif'],
        sans: ['"Inter Tight"', 'system-ui', 'sans-serif'],
        mono: ['"Space Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: { pop: '0 24px 60px -20px rgb(0 0 0 / .7)' },
    },
  },
};
