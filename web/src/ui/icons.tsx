// Small stroke icons (24x24 grid, currentColor). Decorative: always aria-hidden.
const base = {
  width: 18,
  height: 18,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  'stroke-width': 1.7,
  'stroke-linecap': 'round',
  'stroke-linejoin': 'round',
  'aria-hidden': true,
} as const

export const BrushIcon = () => (
  <svg {...base}>
    <path d="M14.5 4.5l5 5L11 18a3 3 0 0 1-2 .9H5.1V15a3 3 0 0 1 .9-2z" />
    <path d="M12.5 6.5l5 5" />
  </svg>
)
export const EraserIcon = () => (
  <svg {...base}>
    <path d="M8.5 19.5l-4-4a2 2 0 0 1 0-2.8l8.7-8.7a2 2 0 0 1 2.8 0l4 4a2 2 0 0 1 0 2.8L13 19.5z" />
    <path d="M9 9.5l6.5 6.5M8.5 19.5H20" />
  </svg>
)
export const UndoIcon = () => (
  <svg {...base}>
    <path d="M9 14L4 9l5-5" />
    <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
  </svg>
)
export const RedoIcon = () => (
  <svg {...base}>
    <path d="M15 14l5-5-5-5" />
    <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
  </svg>
)
export const ClearIcon = () => (
  <svg {...base}>
    <path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l.9 12a1.5 1.5 0 0 0 1.5 1.4h6.2a1.5 1.5 0 0 0 1.5-1.4l.9-12" />
  </svg>
)
export const StreakIcon = () => (
  <svg {...base} width={16} height={16}>
    <path d="M12 3c.5 3.5 4.5 5.2 4.5 10a4.5 4.5 0 0 1-9 0c0-2.2 1-3.6 2-4.6.3 1.6 1.2 2.5 2.2 2.8C11 9.2 11 6 12 3z" />
  </svg>
)
export const ArrowIcon = () => (
  <svg {...base} width={16} height={16}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
)
export const CheckIcon = () => (
  <svg {...base} width={12} height={12} stroke-width={2.4}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
)
