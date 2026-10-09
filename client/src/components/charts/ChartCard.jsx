import { BarChart3, Table2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn, formatNumber } from '@/lib/utils';

/**
 * Card wrapper for every dashboard chart: title, optional legend, loading/empty states, and a
 * "Table" toggle so the numbers are always readable without the graphic (accessibility, printing).
 *
 * @param table  { columns: [{ key, label, numeric? }], rows: [...] }
 * @param legend [{ label, color }] — shown when a chart has two or more series
 */
export function ChartCard({ title, description, table, legend, loading, empty, height = 260, className, children }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <Card className={cn('gap-4', className)}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
        {table && (
          <CardAction>
            <Button variant="ghost" size="sm" onClick={() => setAsTable((v) => !v)} aria-pressed={asTable}>
              {asTable ? <BarChart3 /> : <Table2 />} {asTable ? 'Chart' : 'Table'}
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        {legend?.length > 1 && !asTable && (
          <ul className="text-muted-foreground mb-3 flex flex-wrap gap-4 text-xs">
            {legend.map((l) => (
              <li key={l.label} className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-sm" style={{ background: l.color }} />
                {l.label}
              </li>
            ))}
          </ul>
        )}
        {loading ? (
          <Skeleton className="w-full" style={{ height }} />
        ) : empty ? (
          <div className="text-muted-foreground flex items-center justify-center rounded-md border border-dashed text-sm" style={{ height }}>
            No data yet
          </div>
        ) : asTable && table ? (
          <div className="max-h-80 overflow-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  {table.columns.map((c) => (
                    <TableHead key={c.key} className={c.numeric ? 'text-right' : undefined}>
                      {c.label}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {table.rows.map((r, i) => (
                  <TableRow key={i}>
                    {table.columns.map((c) => (
                      <TableCell key={c.key} className={c.numeric ? 'tabular text-right' : undefined}>
                        {c.numeric ? formatNumber(r[c.key]) : r[c.key]}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <div style={{ height }}>{children}</div>
        )}
      </CardContent>
    </Card>
  );
}

/** Tooltip body in app tokens (text never wears the series colour; a swatch carries identity). */
export function ChartTooltip({ active, payload, label, labelFormatter, valueFormatter = formatNumber }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-popover text-popover-foreground rounded-md border px-3 py-2 text-xs shadow-md">
      <p className="mb-1 font-semibold">{labelFormatter ? labelFormatter(label) : label}</p>
      {payload.map((p) => (
        <p key={p.dataKey} className="flex items-center gap-2">
          <span className="size-2 rounded-sm" style={{ background: p.color ?? p.fill }} />
          <span className="text-muted-foreground">{p.name}</span>
          <span className="tabular ml-auto pl-3 font-medium">{valueFormatter(Math.abs(p.value))}</span>
        </p>
      ))}
    </div>
  );
}

/** Recessive axis styling shared by all charts. */
export const axisProps = {
  tick: { fill: 'var(--muted-foreground)', fontSize: 11 },
  axisLine: false,
  tickLine: false,
};
