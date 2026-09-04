/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: ['class'],
  content: ['./src/**/*.{ts,tsx,js,jsx}'],
  corePlugins: {
    preflight: false,
  },
  theme: {
    extend: {
      colors: {
        // ADAM Orizuru palette. Paper ground, sumi ink, one vermilion.
        primary: {
          DEFAULT: '#D83A2E',
          hover: '#B92E24'
        },
        paper: {
          DEFAULT: '#F4F4F1',
          2: '#EDEDE9'
        },
        sumi: '#1A1A1A',
        rule: {
          DEFAULT: '#D9D8D3',
          2: '#C4C2BC'
        },
        gold: '#B08A2E',

        // Legacy names kept so unswept markup stays readable. Do not use.
        ground: '#F4F4F1',
        surface: {
          DEFAULT: '#F4F4F1',
          2: '#EDEDE9'
        },
        line: {
          DEFAULT: '#D9D8D3',
          2: '#C4C2BC'
        },
        cream: '#F4F4F1',
        mist: '#EDEDE9',
        peach: '#EDEDE9',
        sage: '#EDEDE9',
        sky: '#EDEDE9',
        ink: {
          DEFAULT: '#1A1A1A',
          2: '#6E6B66'
        },
        mute: '#A5A29B',
        evening: '#1A1A1A',

        ctx: {
          slate: '#6E6B66',
          indigo: '#6E6B66',
          green: '#6E6B66'
        },

        danger: '#C4362B',
        warn: '#B08A2E',
        ok: '#4A7A57',

        stone: {
          50:  '#F4F4F1',
          100: '#EDEDE9',
          200: '#D9D8D3',
          300: '#C4C2BC',
          400: '#A5A29B',
          500: '#6E6B66',
          600: '#57544F',
          700: '#3D3B37',
          800: '#2A2825',
          900: '#1A1A1A'
        },
        brand: {
          dark: '#1A1A1A',
          muted: '#6E6B66',
          border: '#D9D8D3'
        }
      },
      fontFamily: {
        sans: ['"Zen Kaku Gothic New"', 'ui-sans-serif', 'system-ui'],
        serif: ['"Zen Kaku Gothic New"', 'ui-sans-serif', 'system-ui'],
        display: ['"Zen Kaku Gothic New"', 'ui-sans-serif', 'system-ui'],
        handwritten: ['"Zen Kaku Gothic New"', 'ui-sans-serif', 'system-ui'],
        mono: ['"Zen Kaku Gothic New"', 'ui-monospace', 'monospace'],
      },
      borderRadius: {
        lg: '0.5rem',
        md: '0.375rem',
        sm: '0.25rem'
      },
      keyframes: {
        'accordion-down': {
          from: { height: '0' },
          to: { height: 'var(--radix-accordion-content-height)' }
        },
        'accordion-up': {
          from: { height: 'var(--radix-accordion-content-height)' },
          to: { height: '0' }
        },
        'halo-critical': {
          '0%, 100%': { boxShadow: '0 0 0 0 rgba(220,38,38,0), 0 1px 3px rgba(0,0,0,0.08)' },
          '50%':       { boxShadow: '0 0 0 5px rgba(220,38,38,0.12), 0 0 20px rgba(220,38,38,0.22)' },
        },
        'halo-overdue': {
          '0%, 100%': { boxShadow: '0 0 0 0 rgba(220,38,38,0), 0 1px 3px rgba(0,0,0,0.06)' },
          '50%':       { boxShadow: '0 0 0 3px rgba(220,38,38,0.09), 0 0 14px rgba(220,38,38,0.16)' },
        },
        'halo-today': {
          '0%, 100%': { boxShadow: '0 0 0 0 rgba(234,88,12,0), 0 1px 3px rgba(0,0,0,0.06)' },
          '50%':       { boxShadow: '0 0 0 3px rgba(234,88,12,0.1), 0 0 14px rgba(234,88,12,0.18)' },
        },
        // Flame: shift the radial gradient center slightly left/right + scale height to simulate flickering
        'flame-critical': {
          '0%':   { backgroundPosition: '48% 100%', backgroundSize: '90% 75%' },
          '20%':  { backgroundPosition: '52% 100%', backgroundSize: '85% 80%' },
          '45%':  { backgroundPosition: '47% 100%', backgroundSize: '95% 70%' },
          '65%':  { backgroundPosition: '53% 100%', backgroundSize: '88% 82%' },
          '80%':  { backgroundPosition: '49% 100%', backgroundSize: '92% 72%' },
          '100%': { backgroundPosition: '48% 100%', backgroundSize: '90% 75%' },
        },
        'flame-overdue': {
          '0%':   { backgroundPosition: '50% 100%', backgroundSize: '80% 50%' },
          '30%':  { backgroundPosition: '53% 100%', backgroundSize: '75% 55%' },
          '55%':  { backgroundPosition: '47% 100%', backgroundSize: '82% 48%' },
          '80%':  { backgroundPosition: '51% 100%', backgroundSize: '78% 53%' },
          '100%': { backgroundPosition: '50% 100%', backgroundSize: '80% 50%' },
        },
      },
      animation: {
        'accordion-down': 'accordion-down 0.2s ease-out',
        'accordion-up': 'accordion-up 0.2s ease-out',
        'halo-critical': 'halo-critical 1.1s ease-in-out infinite',
        'halo-overdue':  'halo-overdue 2s ease-in-out infinite',
        'halo-today':       'halo-today 3s ease-in-out infinite',
        'flame-critical':   'flame-critical 1.4s ease-in-out infinite',
        'flame-overdue':    'flame-overdue 2.2s ease-in-out infinite',
      }
    }
  },
  plugins: [require('tailwindcss-animate'), require('@tailwindcss/typography')]
};
