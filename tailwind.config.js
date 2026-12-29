/** @type {import('tailwindcss').Config} */
// Efsane Baharat paleti: krem zemin, koyu yeşil, kiremit, altın.
const warmNeutral = {
  50: '#faf5ea', 100: '#f3ecde', 200: '#decfc0', 300: '#cbb8a4',
  400: '#9b8679', 500: '#75604f', 600: '#6b5446', 700: '#5c4a3e',
  800: '#4c3d33', 900: '#2b3f34', 950: '#233c30',
}
const leaf = {
  50: '#eef3e9', 100: '#e2efe1', 200: '#cfdcc7', 300: '#aab6a8',
  400: '#7d9a84', 500: '#4b7f60', 600: '#2f6b47', 700: '#183f32',
  800: '#14352a', 900: '#102b22', 950: '#0b1f18',
}
const terracotta = {
  50: '#fcf3ec', 100: '#f8e7dc', 200: '#edccb9', 300: '#dda384',
  400: '#c4714f', 500: '#ab4c31', 600: '#993b24', 700: '#842f1b',
  800: '#6d2616', 900: '#551d11', 950: '#33100a',
}

const saffron = {
  50: '#fbf3df', 100: '#f6e2b3', 200: '#ecd193', 300: '#dcb768',
  400: '#c79a45', 500: '#ab7a2c', 600: '#8a5a1b', 700: '#6f410c',
  800: '#5d360b', 900: '#4a2b09', 950: '#2d1a05',
}
const brick = {
  50: '#fdf1ec', 100: '#f8e0d8', 200: '#efc3b5', 300: '#e09a86',
  400: '#cc6550', 500: '#b3402b', 600: '#a12f1e', 700: '#8e2416',
  800: '#741d12', 900: '#5a170f', 950: '#360d08',
}

module.exports = {
	darkMode: ['class'],
	content: [
		'./pages/**/*.{ts,tsx}',
		'./components/**/*.{ts,tsx}',
		'./app/**/*.{ts,tsx}',
		'./src/**/*.{ts,tsx}',
	],
	theme: {
		container: {
			center: true,
			padding: '2rem',
			screens: {
				'2xl': '1400px',
			},
		},
		extend: {
			fontFamily: {
				sans: ['"DM Sans"', 'Arial', 'sans-serif'],
				display: ['Cormorant', 'Georgia', 'serif'],
			},
			colors: {
				white: '#fffdf7',
				zinc: warmNeutral, gray: warmNeutral, slate: warmNeutral, stone: warmNeutral, neutral: warmNeutral,
				emerald: leaf, green: leaf, blue: leaf, indigo: leaf, violet: leaf,
				orange: terracotta, purple: terracotta, pink: terracotta,
				yellow: saffron, amber: saffron, red: brick, teal: leaf, sky: leaf,
				brand: {
					DEFAULT: 'var(--site-primary-contrast-color)',
					ink: '#233c30', paper: '#fffdf7', cream: '#fffbf2', soft: '#f3ecde',
					line: '#decfc0', muted: '#6b5446', clay: 'var(--site-secondary-contrast-color)',
				},
				border: 'hsl(var(--border))',
				input: 'hsl(var(--input))',
				ring: 'hsl(var(--ring))',
				background: 'hsl(var(--background))',
				foreground: 'hsl(var(--foreground))',
				primary: {
					DEFAULT: 'var(--site-primary-contrast-color)',
					foreground: 'hsl(var(--primary-foreground))',
				},
				secondary: {
					DEFAULT: 'var(--site-secondary-contrast-color)',
					foreground: 'hsl(var(--secondary-foreground))',
				},
				accent: {
					DEFAULT: '#993b24',
					foreground: 'hsl(var(--accent-foreground))',
				},
				destructive: {
					DEFAULT: 'hsl(var(--destructive))',
					foreground: 'hsl(var(--destructive-foreground))',
				},
				muted: {
					DEFAULT: 'hsl(var(--muted))',
					foreground: 'hsl(var(--muted-foreground))',
				},
				popover: {
					DEFAULT: 'hsl(var(--popover))',
					foreground: 'hsl(var(--popover-foreground))',
				},
				card: {
					DEFAULT: 'hsl(var(--card))',
					foreground: 'hsl(var(--card-foreground))',
				},
			},
			borderRadius: {
				xl: 'var(--radius)',
				'2xl': 'calc(var(--radius) + 4px)',
				lg: 'var(--radius)',
				md: 'calc(var(--radius) - 2px)',
				sm: 'calc(var(--radius) - 4px)',
			},
			boxShadow: {
				sm: '0 1px 3px rgb(74 42 20 / 0.04)',
				DEFAULT: '0 3px 12px rgb(74 42 20 / 0.06)',
				md: '0 5px 18px rgb(74 42 20 / 0.07)',
				lg: '0 8px 28px rgb(74 42 20 / 0.08)',
				xl: '0 14px 40px rgb(74 42 20 / 0.10)',
			},
			keyframes: {
				'accordion-down': {
					from: { height: 0 },
					to: { height: 'var(--radix-accordion-content-height)' },
				},
				'accordion-up': {
					from: { height: 'var(--radix-accordion-content-height)' },
					to: { height: 0 },
				},
			},
			animation: {
				'accordion-down': 'accordion-down 0.2s ease-out',
				'accordion-up': 'accordion-up 0.2s ease-out',
			},
		},
	},
	plugins: [require('tailwindcss-animate')],
}
