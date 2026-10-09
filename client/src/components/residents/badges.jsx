import { RESIDENT_STATUS_LABELS, SECTOR_LABELS } from '@brgy/shared';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const SECTOR_STYLE = {
  senior: 'bg-gold/25 text-gold-foreground',
  pwd: 'bg-chart-5/15 text-[color:var(--chart-5)]',
  solo_parent: 'bg-chart-4/15 text-[color:var(--chart-4)]',
  four_ps: 'bg-chart-3/15 text-[color:var(--chart-3)]',
  ip: 'bg-primary/10 text-primary',
};

export const SECTOR_SHORT = { senior: 'Senior', pwd: 'PWD', solo_parent: 'Solo Parent', four_ps: '4Ps', ip: 'IP' };

export function SectorBadge({ sector, short = true, className }) {
  return (
    <Badge
      variant="outline"
      title={SECTOR_LABELS[sector]}
      className={cn('border-transparent', SECTOR_STYLE[sector], className)}
    >
      {short ? SECTOR_SHORT[sector] : SECTOR_LABELS[sector]}
    </Badge>
  );
}

export function SectorBadges({ sectors = [], short = true }) {
  if (!sectors.length) return <span className="text-muted-foreground">—</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {sectors.map((s) => (
        <SectorBadge key={s} sector={s} short={short} />
      ))}
    </div>
  );
}

export function ResidentStatusBadge({ status }) {
  const variant = { active: 'success', deceased: 'muted', transferred: 'secondary' }[status] ?? 'outline';
  return (
    <Badge variant={variant}>
      <span className="size-1.5 rounded-full bg-current" /> {RESIDENT_STATUS_LABELS[status] ?? status}
    </Badge>
  );
}
