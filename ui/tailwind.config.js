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
        // ADAM dawn palette
        primary: {
          DEFAULT: '#E8540D',
          hover: '#C2400A'
        },
        cream: '#F7F1E8',
        mist: '#EFE6F0',
        peach: '#FBE4D2',
        sage: '#E5EDDF',
        sky: '#E4ECF3',
        ink: {
          DEFAULT: '#2A2440',
          2: '#3D3656'
        },
        mute: '#8A8499',
        evening: '#1F1D38',
        ctx: {
          green: '#5A8A6E',
          indigo: '#6E66C9'
        },
        // Stone retained during pivot, deprecated after step 11
        stone: {
          50:  '#FAFAF9',
          100: '#F5F5F4',
          200: '#E7E5E4',
          300: '#D6D3D1',
          400: '#A8A29E',
          500: '#78716C',
          600: '#57534E',
          700: '#44403C',
          800: '#292524',
          900: '#1C1917'
        },
        brand: {
          dark: '#111827',
          muted: '#6B7280',
          border: '#E5E7EB'
        }
      },
      fontFamily: {
        sans: ['Geist', 'Inter', 'ui-sans-serif', 'system-ui'],
        display: ['Syne', 'ui-sans-serif'],
        serif: ['Fraunces', 'ui-serif'],
        handwritten: ['Caveat', 'cursive'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
        jakarta: ['"Plus Jakarta Sans"', 'ui-sans-serif'],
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
