import { RESIDENT_STATUS_LABELS } from '@brgy/shared';
import { Badge } from '@/components/ui/badge';
import { useEligibilityTypes } from '@/hooks/useEligibilityTypes';
import { cn } from '@/lib/utils';

const SECTOR_STYLE = {
  senior: 'bg-gold/25 text-gold-foreground',
  pwd: 'bg-chart-5/15 text-[color:var(--chart-5)]',
  solo_parent: 'bg-chart-4/15 text-[color:var(--chart-4)]',
  four_ps: 'bg-chart-3/15 text-[color:var(--chart-3)]',
  ip: 'bg-primary/10 text-primary',
};

export const SECTOR_SHORT = { senior: 'Senior', pwd: 'PWD', solo_parent: 'Solo Parent', four_ps: '4Ps', ip: 'IP' };

/** Sectors are configurable: known codes get their own colour and short name, new ones a neutral style. */
export function SectorBadge({ sector, short = true, className }) {
  const { labelOf } = useEligibilityTypes();
  const label = labelOf(sector);
  return (
    <Badge
      variant="outline"
      title={label}
      className={cn('border-transparent', SECTOR_STYLE[sector] ?? 'bg-muted text-foreground', className)}
    >
      {short ? (SECTOR_SHORT[sector] ?? label) : label}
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

const ELIGIBILITY_VARIANT = { active: 'success', expired: 'destructive', revoked: 'muted' };
const ELIGIBILITY_LABEL = { active: 'Active', expired: 'Expired', revoked: 'Revoked' };

/** Status of an eligibility record; pass `effectiveStatus` so lapsed IDs show as expired before the nightly job. */
export function EligibilityStatusBadge({ status }) {
  return (
    <Badge variant={ELIGIBILITY_VARIANT[status] ?? 'outline'}>
      <span className="size-1.5 rounded-full bg-current" /> {ELIGIBILITY_LABEL[status] ?? status}
    </Badge>
  );
}

/** "Oct 9, 2031" plus a hint when it's close or past. */
export function ExpiryCell({ date, days, status }) {
  if (!date) return <span className="text-muted-foreground">No expiry</span>;
  const label = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
  const hint =
    status === 'revoked' ? null : days < 0 ? `${Math.abs(days)} days ago` : days === 0 ? 'today' : days <= 30 ? `in ${days} days` : null;
  return (
    <div className="leading-tight">
      <p className={cn(days !== null && days < 0 && status !== 'revoked' && 'text-destructive')}>{label}</p>
      {hint && <p className={cn('text-xs', days < 0 ? 'text-destructive' : 'text-gold-foreground font-medium')}>{hint}</p>}
    </div>
  );
}
