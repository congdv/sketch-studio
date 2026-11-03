// Button looks from the design system.
export const Variant = { Primary: 'primary', Success: 'success', Ghost: 'ghost', Text: 'text' } as const;
export type Variant = typeof Variant[keyof typeof Variant];
