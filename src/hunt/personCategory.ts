export type HuntPersonCategory = 'member' | 'guest';
export type HuntPersonCategoryTarget = { email: string; userId: string | null } | { rosterId: string };
export const huntPersonCategoryLabel = { member: 'Seltsiliige', guest: 'Külalisjahimees' } as const;
