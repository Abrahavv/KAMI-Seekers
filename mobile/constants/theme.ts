export const Theme = {
  bgCanvas: '#07080A',
  bgSurface: '#0D0F13',
  bgElevated: '#13161C',
  borderSubtle: '#1C2028',
  borderStrong: '#2C323E',
  textPrimary: '#FFFFFF',
  textSecondary: '#8B929E',
  textMuted: '#565D6A',
  pos: '#22C55E',
  warn: '#EAB308',
  neg: '#EF4444',
} as const

export function tierColor(tier: 'GREEN' | 'YELLOW' | 'RED'): string {
  if (tier === 'GREEN') return Theme.pos
  if (tier === 'YELLOW') return Theme.warn
  return Theme.neg
}

export function tierActionLabel(tier: 'GREEN' | 'YELLOW' | 'RED'): string {
  if (tier === 'GREEN') return 'SAFE'
  if (tier === 'YELLOW') return 'WARN'
  return 'NO TRADE'
}
