// Money has 2 decimals. These two helpers keep it that way.

export const roundToCents = (n) => Math.round(n * 100) / 100; // stops 0.1 + 0.2 surprises

export const formatMoney = (n) => n.toFixed(2);
