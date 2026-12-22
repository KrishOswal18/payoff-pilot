import { createState, cloneState, payOffTarget, scoreOf, compareScores } from './simulate.js';

// Up to 8 debts we try every priority order (8! = 40,320 at most). Beyond that the
// search could take seconds, so Smart falls back to the Avalanche order.
export const SMART_SEARCH_LIMIT = 8;

const factorial = (n) => (n <= 1 ? 1 : n * factorial(n - 1));

/*
 Depth-first search over priority orders with branch-and-bound.

 A node is a partial order, e.g. [card, bike]. Its state is the simulation paused right
 after the last debt in that order is paid off. Everything up to that moment depends only
 on the partial order, so the interest accrued so far is fixed, and later months can only
 add more interest. So if that interest is already above the best full plan found, no order
 that starts this way can win, and the whole branch is skipped.

 Debts that were already paid off by their own minimums are not branched on: putting them
 anywhere in the rest of the order changes nothing.

 `seeds` are finished simulations (Avalanche, Snowball) used as the first "best", which
 gives the pruning a good bound from the very first branch.
 `childOrder` is the order in which to try children (Avalanche order finds good plans early).
*/
export function smartSearch(ctx, { seeds, childOrder }) {
  const started = performance.now();
  const stats = {
    debts: ctx.debts.length,
    totalOrders: factorial(ctx.debts.length),
    ordersEvaluated: 0,
    branchesPruned: 0,
    nodesVisited: 0,
  };

  let best = null;
  const consider = (order, state) => {
    if (state.capped) return;
    const score = scoreOf(state);
    if (!best || compareScores(score, best.score) < 0) best = { order, score };
  };
  for (const seed of seeds) consider(seed.order, seed.state);

  const visit = (state, path) => {
    stats.nodesVisited += 1;
    if (state.capped) {
      stats.branchesPruned += 1;
      return;
    }
    const open = childOrder.filter((i) => state.balances[i] > 0 && !path.includes(i));
    if (open.length === 0) {
      stats.ordersEvaluated += 1;
      const rest = childOrder.filter((i) => !path.includes(i)); // already closed, any order
      consider([...path, ...rest], state);
      return;
    }
    if (best && state.interest > best.score[0]) {
      stats.branchesPruned += 1;
      return;
    }
    for (const next of open) {
      const child = cloneState(state);
      payOffTarget(ctx, child, next);
      visit(child, [...path, next]);
    }
  };

  visit(createState(ctx), []);
  stats.searchMs = Math.round((performance.now() - started) * 100) / 100;
  return { order: best ? best.order : null, stats };
}
