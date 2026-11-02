export const BadgeMode = { Off: 'off', Order: 'order', OrderTime: 'time' } as const;
export type BadgeMode = typeof BadgeMode[keyof typeof BadgeMode];
