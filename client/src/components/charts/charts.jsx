import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatNumber } from '@/lib/utils';
import { axisProps, ChartCard, ChartTooltip } from './ChartCard';

const C1 = 'var(--chart-1)';
const C2 = 'var(--chart-2)';
const GRID = 'var(--border)';
const hoverCursor = { fill: 'var(--muted)', opacity: 0.6 };

const monthLabel = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  return new Intl.DateTimeFormat('en-PH', { month: 'short', year: '2-digit', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, 1)));
};

/** Population pyramid: 5-year age bands, males to the left, females to the right. */
export function AgeSexPyramid({ data = [], loading }) {
  const rows = data.map((d) => ({ band: d.band, male: -d.male, female: d.female }));
  const max = Math.max(1, ...data.map((d) => Math.max(d.male, d.female)));
  const total = data.reduce((n, d) => n + d.male + d.female, 0);
  return (
    <ChartCard
      title="Population by age and sex"
      description="Active residents in 5-year age bands."
      loading={loading}
      empty={!loading && total === 0}
      height={360}
      legend={[
        { label: 'Male', color: C1 },
        { label: 'Female', color: C2 },
      ]}
      table={{
        columns: [
          { key: 'band', label: 'Age' },
          { key: 'male', label: 'Male', numeric: true },
          { key: 'female', label: 'Female', numeric: true },
        ],
        rows: data,
      }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} layout="vertical" stackOffset="sign" barCategoryGap={2} margin={{ left: 0, right: 8 }}>
          <CartesianGrid horizontal={false} stroke={GRID} />
          <XAxis type="number" domain={[-max, max]} tickFormatter={(v) => formatNumber(Math.abs(v))} {...axisProps} />
          <YAxis type="category" dataKey="band" width={44} {...axisProps} />
          <Tooltip cursor={hoverCursor} content={<ChartTooltip labelFormatter={(l) => `Age ${l}`} />} />
          <Bar dataKey="male" name="Male" stackId="pyramid" fill={C1} radius={[4, 0, 0, 4]} maxBarSize={14} />
          <Bar dataKey="female" name="Female" stackId="pyramid" fill={C2} radius={[0, 4, 4, 0]} maxBarSize={14} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

/**
 * Single-series ranked bars (one hue: the bars differ in magnitude, not identity), direct-labelled
 * because there are few of them.
 */
export function RankedBars({ title, description, data = [], categoryKey, categoryLabel = 'Category', valueKey = 'residents', valueLabel = 'Residents', loading, className }) {
  const height = Math.max(160, data.length * 30 + 20);
  return (
    <ChartCard
      title={title}
      description={description}
      loading={loading}
      empty={!loading && !data.some((d) => d[valueKey] > 0)}
      height={height}
      className={className}
      table={{
        columns: [
          { key: categoryKey, label: categoryLabel },
          { key: valueKey, label: valueLabel, numeric: true },
        ],
        rows: data,
      }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ left: 0, right: 40 }} barCategoryGap={6}>
          <CartesianGrid horizontal={false} stroke={GRID} />
          <XAxis type="number" allowDecimals={false} tickFormatter={formatNumber} {...axisProps} />
          <YAxis type="category" dataKey={categoryKey} width={140} interval={0} {...axisProps} />
          <Tooltip cursor={hoverCursor} content={<ChartTooltip />} />
          <Bar dataKey={valueKey} name={valueLabel} fill={C1} radius={[0, 4, 4, 0]} maxBarSize={18}>
            <LabelList dataKey={valueKey} position="right" formatter={formatNumber} fill="var(--muted-foreground)" fontSize={11} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

/** New registrations per month (last 12 months) — change over time, so a line. */
export function RegistrationsLine({ data = [], loading, description = 'Residents added per month, last 12 months.' }) {
  return (
    <ChartCard
      title="New registrations"
      description={description}
      loading={loading}
      empty={!loading && !data.some((d) => d.residents > 0)}
      table={{
        columns: [
          { key: 'label', label: 'Month' },
          { key: 'residents', label: 'Residents added', numeric: true },
        ],
        rows: data.map((d) => ({ ...d, label: monthLabel(d.month) })),
      }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ left: 0, right: 12, top: 8 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="month" tickFormatter={monthLabel} interval="preserveStartEnd" minTickGap={16} {...axisProps} />
          <YAxis allowDecimals={false} width={40} tickFormatter={formatNumber} {...axisProps} />
          <Tooltip cursor={{ stroke: 'var(--muted-foreground)', strokeDasharray: '3 3' }} content={<ChartTooltip labelFormatter={monthLabel} />} />
          <Line
            type="monotone"
            dataKey="residents"
            name="Residents added"
            stroke={C1}
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4, stroke: 'var(--card)', strokeWidth: 2 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
