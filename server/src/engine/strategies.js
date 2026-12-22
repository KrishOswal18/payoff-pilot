// Priority orders for the extra money. Each returns a list of debt indexes.
// Ties are broken by the original position, so the result never depends on sort stability.

// Avalanche: highest APR first (costliest money first). Tie: smaller balance first.
export function avalancheOrder(debts) {
  return debts
    .map((_, i) => i)
    .sort((a, b) => debts[b].apr - debts[a].apr || debts[a].balance - debts[b].balance || a - b);
}

// Snowball: smallest balance first (quick wins). Tie: higher APR first.
export function snowballOrder(debts) {
  return debts
    .map((_, i) => i)
    .sort((a, b) => debts[a].balance - debts[b].balance || debts[b].apr - debts[a].apr || a - b);
}

export const STRATEGIES = ['avalanche', 'snowball', 'smart'];
