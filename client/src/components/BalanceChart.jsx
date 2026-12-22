import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { STRATEGY_INFO, formatINR, formatINRShort, planMonthLabel } from '../lib/format.js';

const BASELINE_COLOR = '#8a94a6';
const SERIES_ORDER = ['avalanche', 'snowball', 'smart', 'baseline'];

// Total balance left after each month, one line per strategy, plus "minimums only".
export default function BalanceChart({ plan }) {
  const keys = ['avalanche', 'snowball', 'smart'];
  const longest = Math.max(...keys.map((k) => plan.strategies[k].monthsToDebtFree));
  // Show a year past the slowest strategy so the minimum-only line is visibly still going
  const lastMonth = Math.min(longest + 12, Math.max(longest, plan.baseline.series.length - 1));

  const data = Array.from({ length: lastMonth + 1 }, (_, month) => {
    const point = { month };
    for (const k of keys) point[k] = plan.strategies[k].series[month]?.balance ?? 0;
    point.baseline = plan.baseline.series[month]?.balance;
    return point;
  });

  // Smart drawn dashed on top, so it stays visible when it is the same line as Avalanche
  const smartDashed = Boolean(plan.strategies.smart.sameAs);

  return (
    <figure className="chart">
      <figcaption className="sr-only">
        Total balance over time. Avalanche reaches zero in month {plan.strategies.avalanche.monthsToDebtFree},
        Snowball in month {plan.strategies.snowball.monthsToDebtFree}, Smart in month{' '}
        {plan.strategies.smart.monthsToDebtFree}. The full numbers are in the schedule table below.
      </figcaption>
      <ResponsiveContainer width="100%" height={320}>
        <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="#e8ebf1" />
          <XAxis
            dataKey="month"
            tickFormatter={(m) => planMonthLabel(plan.startMonth, m)}
            tick={{ fontSize: 12, fill: '#5b6475' }}
            tickLine={false}
            axisLine={{ stroke: '#d5dae3' }}
            minTickGap={24}
          />
          <YAxis
            tickFormatter={formatINRShort}
            tick={{ fontSize: 12, fill: '#5b6475' }}
            tickLine={false}
            axisLine={false}
            width={60}
          />
          <Tooltip
            formatter={(value, name) => [formatINR(value), name]}
            labelFormatter={(m) => planMonthLabel(plan.startMonth, m)}
            contentStyle={{ borderRadius: 8, borderColor: '#d5dae3', fontSize: 13 }}
            itemStyle={{ color: '#141a26' }}
            itemSorter={(item) => SERIES_ORDER.indexOf(item.dataKey)}
          />
          {/* Labels stay in text colour; the small line marker next to each carries the series colour */}
          <Legend
            wrapperStyle={{ fontSize: 13 }}
            formatter={(value) => <span style={{ color: '#3d4657' }}>{value}</span>}
          />
          <Line
            name="Minimums only"
            dataKey="baseline"
            stroke={BASELINE_COLOR}
            strokeDasharray="2 4"
            strokeWidth={2}
            dot={false}
            isAnimationActive={false}
          />
          {keys.map((k) => (
            <Line
              key={k}
              name={STRATEGY_INFO[k].label}
              dataKey={k}
              stroke={STRATEGY_INFO[k].color}
              strokeWidth={2}
              strokeDasharray={k === 'smart' && smartDashed ? '6 5' : undefined}
              dot={false}
              activeDot={{ r: 4 }}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </figure>
  );
}
