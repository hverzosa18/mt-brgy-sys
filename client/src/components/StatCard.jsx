import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn, formatNumber } from '@/lib/utils';

export function StatCard({ label, value, hint, icon: Icon, loading, accent = false, className }) {
  return (
    <Card className={cn('gap-0 py-5', accent && 'border-gold/50 bg-gold/[0.07]', className)}>
      <div className="flex items-start justify-between gap-3 px-5">
        <div className="min-w-0 space-y-1.5">
          <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">{label}</p>
          {loading ? (
            <Skeleton className="h-8 w-20" />
          ) : (
            <p className="tabular text-3xl font-bold tracking-tight">{value == null ? '—' : formatNumber(value)}</p>
          )}
          {hint && <p className="text-muted-foreground text-xs">{hint}</p>}
        </div>
        {Icon && (
          <div className="bg-secondary text-primary flex size-9 shrink-0 items-center justify-center rounded-lg">
            <Icon className="size-4" />
          </div>
        )}
      </div>
    </Card>
  );
}
