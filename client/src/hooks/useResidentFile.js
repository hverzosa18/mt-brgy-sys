import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';
import { residentsApi } from '@/api/endpoints';

/**
 * Resident files are served only to signed-in users, so <img src="/api/..."> can't be used
 * (no Authorization header). Fetch as a blob and expose an object URL instead.
 * `version` (e.g. resident.updatedAt) busts the cache after a replace.
 */
export function useResidentFile(residentId, kind, { enabled = true, version } = {}) {
  const query = useQuery({
    queryKey: ['residents', residentId, 'file', kind, version],
    queryFn: () => residentsApi.fileBlob(residentId, kind),
    enabled: Boolean(residentId) && enabled,
    staleTime: 5 * 60_000,
    gcTime: 60_000,
  });
  const url = useMemo(() => (query.data ? URL.createObjectURL(query.data) : null), [query.data]);
  useEffect(() => () => url && URL.revokeObjectURL(url), [url]);
  return { url, type: query.data?.type ?? null, isLoading: query.isLoading && enabled, isError: query.isError };
}
