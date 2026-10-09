import { PHOTO_MIME_TYPES, UPLOAD_MAX_BYTES, VALID_ID_MIME_TYPES } from '@brgy/shared';
import { ExternalLink, FileText, IdCard, ImagePlus, Loader2, Trash2, Upload, UserRound } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { getErrorMessage } from '@/api/client';
import { residentsApi } from '@/api/endpoints';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { useResidentFile } from '@/hooks/useResidentFile';
import { cn } from '@/lib/utils';

const KINDS = {
  photo: {
    title: 'Photo',
    accept: PHOTO_MIME_TYPES,
    hint: 'JPG, PNG or WEBP · up to 5 MB',
    column: 'hasPhoto',
    empty: UserRound,
  },
  'valid-id': {
    title: 'Valid ID',
    accept: VALID_ID_MIME_TYPES,
    hint: 'Photo or PDF of a government ID · up to 5 MB',
    column: 'hasValidId',
    empty: IdCard,
  },
};

/** Client-side pre-check; the server re-checks the actual bytes. */
export function checkFile(file, kind) {
  const spec = KINDS[kind];
  if (!spec.accept.includes(file.type)) return `Unsupported file type. ${spec.hint}.`;
  if (file.size > UPLOAD_MAX_BYTES) return 'File is too large (max 5 MB).';
  return null;
}

/**
 * Photo / valid-ID panel.
 *  - Saved resident: uploads, replaces and removes immediately.
 *  - New resident (no id yet): holds the chosen file as `pending` until the profile is saved.
 */
export function ResidentFileCard({ kind, resident, pending, onPendingChange, onUploaded, readOnly = false }) {
  const spec = KINDS[kind];
  const inputRef = useRef(null);
  const [progress, setProgress] = useState(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [removing, setRemoving] = useState(false);

  const saved = Boolean(resident?.id);
  const hasFile = saved && resident[spec.column];
  const { url, type, isLoading } = useResidentFile(resident?.id, kind, { enabled: Boolean(hasFile), version: resident?.updatedAt });

  const pendingUrl = useMemo(() => (pending ? URL.createObjectURL(pending) : null), [pending]);
  useEffect(() => () => pendingUrl && URL.revokeObjectURL(pendingUrl), [pendingUrl]);

  const previewUrl = pendingUrl ?? url;
  const previewType = pending?.type ?? type;
  const isPdf = previewType === 'application/pdf';

  const pick = () => inputRef.current?.click();

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const problem = checkFile(file, kind);
    if (problem) return toast.error(problem);

    if (!saved) return onPendingChange?.(file);

    try {
      setProgress(0);
      const updated = await residentsApi.uploadFile(resident.id, kind, file, setProgress);
      toast.success(`${spec.title} uploaded`);
      onUploaded?.(updated);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Upload failed'));
    } finally {
      setProgress(null);
    }
  };

  const remove = async () => {
    if (!saved) {
      onPendingChange?.(null);
      return setConfirmRemove(false);
    }
    setRemoving(true);
    try {
      const updated = await residentsApi.removeFile(resident.id, kind);
      toast.success(`${spec.title} removed`);
      onUploaded?.(updated);
      setConfirmRemove(false);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setRemoving(false);
    }
  };

  const Empty = spec.empty;
  const busy = progress !== null;
  const showSomething = Boolean(previewUrl) || isLoading;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold">{spec.title}</p>
        {pending && <span className="text-gold-foreground text-xs font-medium">Uploads when you save</span>}
      </div>

      <div
        className={cn(
          'bg-muted/40 relative flex items-center justify-center overflow-hidden rounded-lg border',
          kind === 'photo' ? 'aspect-square' : 'aspect-[1.586]'
        )}
      >
        {isLoading ? (
          <Loader2 className="text-muted-foreground size-5 animate-spin" />
        ) : previewUrl && isPdf ? (
          <div className="flex flex-col items-center gap-2 p-4 text-center">
            <FileText className="text-primary size-8" />
            <p className="text-sm font-medium">PDF document</p>
            <Button variant="outline" size="sm" asChild>
              <a href={previewUrl} target="_blank" rel="noreferrer">
                <ExternalLink /> Open
              </a>
            </Button>
          </div>
        ) : previewUrl ? (
          <a href={previewUrl} target="_blank" rel="noreferrer" className="size-full" title="Open full size">
            <img src={previewUrl} alt={spec.title} className="size-full object-cover" />
          </a>
        ) : (
          <div className="text-muted-foreground flex flex-col items-center gap-1.5 p-4 text-center">
            <Empty className="size-8 opacity-60" />
            <p className="text-xs">No {spec.title.toLowerCase()} yet</p>
          </div>
        )}

        {busy && (
          <div className="bg-background/80 absolute inset-0 flex flex-col items-center justify-center gap-2 backdrop-blur-sm">
            <Loader2 className="text-primary size-5 animate-spin" />
            <div className="bg-muted h-1.5 w-2/3 overflow-hidden rounded-full">
              <div className="bg-primary h-full transition-[width]" style={{ width: `${progress}%` }} />
            </div>
          </div>
        )}
      </div>

      {!readOnly && (
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" className="flex-1" disabled={busy} onClick={pick}>
            {showSomething || pending ? <Upload /> : <ImagePlus />}
            {showSomething || pending ? 'Replace' : 'Upload'}
          </Button>
          {(hasFile || pending) && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => (saved ? setConfirmRemove(true) : onPendingChange?.(null))}
            >
              <Trash2 />
              <span className="sr-only">Remove {spec.title.toLowerCase()}</span>
            </Button>
          )}
        </div>
      )}
      <p className="text-muted-foreground text-xs">{spec.hint}</p>

      <input ref={inputRef} type="file" accept={spec.accept.join(',')} className="hidden" onChange={onFile} />

      <ConfirmDialog
        open={confirmRemove}
        onOpenChange={setConfirmRemove}
        title={`Remove ${spec.title.toLowerCase()}?`}
        description="The file is deleted from storage. The change is recorded in the activity log."
        confirmLabel="Remove"
        destructive
        loading={removing}
        onConfirm={remove}
      />
    </div>
  );
}
