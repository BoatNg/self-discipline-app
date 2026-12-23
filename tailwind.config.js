/** @type {import('tailwindcss').Config} */
export default {
  future: {
    hoverOnlyWhenSupported: true
  },
  content: ['./index.html', './src/**/*.{vue,js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // 青绿：清透、偏冷，像清晨的植物；600 用于实心按钮（白字对比 > 5:1）
        primary: {
          50: '#eff8f4',
          100: '#dcf0e7',
          200: '#b9e1d0',
          300: '#8acbb4',
          400: '#56af93',
          500: '#2f8f73',
          600: '#22755d',
          700: '#1b5f4b',
          800: '#164c3c',
          900: '#113b2f'
        },
        // 冷中性：干净的灰，带一点绿调，不用米黄
        calm: {
          50: '#f7f8f7',
          100: '#eff1f0',
          200: '#e3e6e4',
          300: '#cbd1cd',
          400: '#98a09b',
          500: '#6e7772',
          600: '#545c57',
          700: '#3b423d',
          800: '#262b28',
          900: '#151917'
        },
        // 语义色只用于状态点缀，不做大面积铺色
        clay: {
          50: '#faf3ee',
          100: '#f3e3d7',
          200: '#e6c6b0',
          300: '#d3a184',
          400: '#b87c5b',
          500: '#9a5f41',
          600: '#7d4b33'
        }
      },
      fontFamily: {
        sans: [
          '-apple-system',
          'BlinkMacSystemFont',
          '"PingFang SC"',
          '"Hiragino Sans GB"',
          '"Microsoft YaHei"',
          '"Segoe UI"',
          'Roboto',
          'sans-serif'
        ]
      },
      borderRadius: {
        xl: '12px',
        '2xl': '16px'
      },
      boxShadow: {
        lift: '0 2px 12px rgba(26, 26, 24, 0.06)',
        press: '0 1px 2px rgba(26, 26, 24, 0.08)'
      },
      transitionTimingFunction: {
        swift: 'cubic-bezier(0.22, 0.61, 0.36, 1)'
      },
      animation: {
        breathing: 'breathing 8s ease-in-out infinite',
        'pulse-slow': 'pulse 3s ease-in-out infinite',
        'page-enter': 'pageEnter 0.45s cubic-bezier(0.22, 0.61, 0.36, 1) both'
      },
      keyframes: {
        breathing: {
          '0%, 100%': { transform: 'scale(1)' },
          '50%': { transform: 'scale(1.6)' }
        },
        pageEnter: {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'none' }
        }
      }
    }
  },
  plugins: []
}
