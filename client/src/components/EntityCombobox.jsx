import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Check, ChevronsUpDown, Loader2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { barangaysApi, citiesApi, provincesApi, residentsApi } from '@/api/endpoints';
import { Button } from '@/components/ui/button';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useDebounce } from '@/hooks/useDebounce';
import { cn } from '@/lib/utils';

/**
 * Searchable, server-backed select (shadcn Combobox pattern).
 * Search happens on the API, so it scales to 42k barangays.
 */
export function EntityCombobox({
  value,
  onChange,
  queryKey,
  fetcher,
  params = {},
  placeholder = 'Select…',
  searchPlaceholder = 'Search…',
  emptyText = 'No results.',
  getSublabel,
  getLabel = (item) => item.name,
  renderItemExtra,
  initialLabel,
  clearable = false,
  disabled = false,
  className,
  'aria-invalid': ariaInvalid,
  id,
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [label, setLabel] = useState(initialLabel ?? '');
  const debounced = useDebounce(search, 250);

  useEffect(() => {
    if (!value) setLabel('');
    else if (initialLabel) setLabel(initialLabel);
  }, [value, initialLabel]);

  const { data, isFetching } = useQuery({
    queryKey: [...queryKey, 'options', params, debounced],
    queryFn: () => fetcher({ ...params, search: debounced || undefined, pageSize: 50 }),
    enabled: open && !disabled,
    placeholderData: keepPreviousData,
  });
  const items = data?.data ?? [];

  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-invalid={ariaInvalid}
          disabled={disabled}
          className={cn('w-full justify-between font-normal', !value && 'text-muted-foreground', className)}
        >
          <span className="truncate">{value ? label || 'Selected' : placeholder}</span>
          <span className="flex items-center gap-1">
            {clearable && value && (
              <X
                className="size-4 opacity-60 hover:opacity-100"
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onChange(null, null);
                }}
              />
            )}
            <ChevronsUpDown className="size-4 opacity-50" />
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-(--radix-popover-trigger-width) min-w-72 p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput placeholder={searchPlaceholder} value={search} onValueChange={setSearch} />
          <CommandList>
            {isFetching && items.length === 0 ? (
              <div className="text-muted-foreground flex items-center justify-center gap-2 py-6 text-sm">
                <Loader2 className="size-4 animate-spin" /> Loading…
              </div>
            ) : (
              <CommandEmpty>{emptyText}</CommandEmpty>
            )}
            <CommandGroup>
              {items.map((item) => (
                <CommandItem
                  key={item.id}
                  value={item.id}
                  onSelect={() => {
                    setLabel(getLabel(item));
                    onChange(item.id, item);
                    setOpen(false);
                  }}
                >
                  <Check className={cn('size-4', value === item.id ? 'opacity-100' : 'opacity-0')} />
                  <div className="min-w-0">
                    <p className="truncate">{getLabel(item)}</p>
                    {getSublabel && <p className="text-muted-foreground truncate text-xs">{getSublabel(item)}</p>}
                  </div>
                  {renderItemExtra?.(item)}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

export const ProvinceCombobox = (props) => (
  <EntityCombobox
    queryKey={['provinces']}
    fetcher={provincesApi.list}
    placeholder="Select province"
    searchPlaceholder="Search province…"
    getSublabel={(p) => p.region}
    {...props}
  />
);

export const CityCombobox = ({ provinceId, ...props }) => (
  <EntityCombobox
    queryKey={['cities']}
    fetcher={citiesApi.list}
    params={{ provinceId: provinceId || undefined }}
    placeholder="Select city / municipality"
    searchPlaceholder="Search city or municipality…"
    getSublabel={(c) => `${c.type === 'city' ? 'City' : 'Municipality'} · ${c.province?.name ?? ''}`}
    {...props}
  />
);

export const BarangayCombobox = ({ cityId, ...props }) => (
  <EntityCombobox
    queryKey={['barangays']}
    fetcher={barangaysApi.list}
    params={{ cityId: cityId || undefined }}
    placeholder="Select barangay"
    searchPlaceholder="Search barangay…"
    getSublabel={(b) => `${b.city?.name ?? ''}, ${b.city?.province?.name ?? ''}`}
    {...props}
  />
);

export const ResidentCombobox = ({ unassignedOnly = false, ...props }) => (
  <EntityCombobox
    queryKey={['residents', 'picker']}
    fetcher={residentsApi.list}
    params={{ status: 'active', ...(unassignedOnly && { unassigned: 'true' }) }}
    placeholder="Select resident"
    searchPlaceholder="Search name…"
    emptyText="No matching residents."
    getLabel={(r) => r.fullName}
    getSublabel={(r) =>
      [`${r.age} yrs`, r.sex === 'male' ? 'M' : 'F', r.household ? `Household ${r.household.householdNo}` : 'No household']
        .filter(Boolean)
        .join(' · ')
    }
    {...props}
  />
);
