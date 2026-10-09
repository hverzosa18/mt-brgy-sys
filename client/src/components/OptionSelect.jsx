import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';

const NONE = '__none__';

/**
 * Select over a list of values + labels where "" / null means "not specified".
 * Radix Select can't use "" as an item value, so a sentinel stands in for it.
 */
export function OptionSelect({
  value,
  onChange,
  options,
  labels = {},
  placeholder = 'Select…',
  noneLabel = 'Not specified',
  allowNone = true,
  disabled,
  className,
  id,
  'aria-invalid': ariaInvalid,
}) {
  return (
    <Select
      value={value ? String(value) : allowNone ? NONE : ''}
      onValueChange={(v) => onChange(v === NONE ? '' : v)}
      disabled={disabled}
    >
      <SelectTrigger id={id} aria-invalid={ariaInvalid} className={cn('w-full', className)}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {allowNone && (
          <SelectItem value={NONE}>
            <span className="text-muted-foreground">{noneLabel}</span>
          </SelectItem>
        )}
        {options.map((o) => (
          <SelectItem key={o} value={String(o)}>
            {labels[o] ?? o}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
