import { Download, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { exportsApi } from '@/api/endpoints';
import { Button } from '@/components/ui/button';
import { blobErrorMessage, saveBlob } from '@/lib/utils';

/**
 * Downloads a CSV export with the given filters. Exports are recorded in the audit log.
 * @param dataset  residents | households | eligibilities | audit-logs | login-logs
 */
export function ExportButton({ dataset, params, label = 'Export CSV', variant = 'outline', size, className }) {
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      const { blob, filename } = await exportsApi.download(dataset, params);
      saveBlob(blob, filename);
      toast.success(`Downloaded ${filename}`);
    } catch (err) {
      toast.error(await blobErrorMessage(err, 'Export failed'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button type="button" variant={variant} size={size} className={className} onClick={run} disabled={busy}>
      {busy ? <Loader2 className="animate-spin" /> : <Download />} {label}
    </Button>
  );
}
