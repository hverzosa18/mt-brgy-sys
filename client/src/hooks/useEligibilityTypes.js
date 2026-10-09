import { SECTOR_LABELS } from '@brgy/shared';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { eligibilityTypesApi } from '@/api/endpoints';

/**
 * Configurable sectors (eligibility types). Cached for the session; falls back to the
 * seeded labels while loading so badges never flash raw codes.
 */
export function useEligibilityTypes({ includeInactive = false } = {}) {
  const query = useQuery({
    queryKey: ['eligibility-types', { includeInactive }],
    queryFn: () => eligibilityTypesApi.list(includeInactive ? { includeInactive: 'true' } : undefined),
    staleTime: 5 * 60_000,
  });
  const types = query.data ?? [];
  const byCode = useMemo(() => Object.fromEntries(types.map((t) => [t.code, t])), [types]);
  const labelOf = (code) => byCode[code]?.label ?? SECTOR_LABELS[code] ?? code;
  return { ...query, types, byCode, labelOf };
}
