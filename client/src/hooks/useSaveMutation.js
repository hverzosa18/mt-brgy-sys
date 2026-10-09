import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { applyServerErrors, getErrorMessage } from '@/api/client';

/**
 * useMutation + toast + cache invalidation + server-side field errors.
 *   const save = useSaveMutation({ mutationFn, invalidate: [['users']], success: 'Saved', setError })
 */
export function useSaveMutation({ mutationFn, invalidate = [], success, onSuccess, setError }) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: async (data, variables) => {
      await Promise.all(invalidate.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
      if (success) toast.success(typeof success === 'function' ? success(data, variables) : success);
      onSuccess?.(data, variables);
    },
    onError: (error) => {
      const mapped = setError ? applyServerErrors(error, setError) : false;
      if (!mapped) toast.error(getErrorMessage(error));
    },
  });
}
