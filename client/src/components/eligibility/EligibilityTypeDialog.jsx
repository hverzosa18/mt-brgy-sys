import {
  AUTO_RULE_FIELD_LABELS,
  AUTO_RULE_FIELDS,
  AUTO_RULE_OPERATORS,
  CIVIL_STATUS_LABELS,
  CIVIL_STATUSES,
  eligibilityTypeCreateSchema,
  eligibilityTypeUpdateSchema,
  SEX_LABELS,
  SEX_OPTIONS,
} from '@brgy/shared';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { eligibilityTypesApi } from '@/api/endpoints';
import { OptionSelect } from '@/components/OptionSelect';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useSaveMutation } from '@/hooks/useSaveMutation';

const FIELD_TYPE_LABELS = { text: 'Text', number: 'Number', select: 'Choice list' };

/** Options are edited as "value: Label" lines. */
const optionsToText = (options = []) => options.map((o) => `${o.value}: ${o.label}`).join('\n');
const textToOptions = (text) =>
  text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const i = l.indexOf(':');
      const value = (i === -1 ? l : l.slice(0, i)).trim().toLowerCase().replace(/\s+/g, '_');
      const label = (i === -1 ? l : l.slice(i + 1)).trim() || value;
      return { value, label };
    });

const emptyState = () => ({
  code: '',
  label: '',
  description: '',
  validityYears: '',
  sortOrder: '0',
  isActive: 'true',
  ruleField: '',
  ruleOperator: '>=',
  ruleValue: '',
  fields: [],
});

function fromType(t) {
  return {
    code: t.code,
    label: t.label,
    description: t.description ?? '',
    validityYears: t.validityYears ? String(t.validityYears) : '',
    sortOrder: String(t.sortOrder ?? 0),
    isActive: t.isActive ? 'true' : 'false',
    ruleField: t.autoRule?.field ?? '',
    ruleOperator: t.autoRule?.operator ?? '>=',
    ruleValue: t.autoRule ? String(t.autoRule.value) : '',
    fields: (t.detailFields ?? []).map((f) => ({ key: f.key, label: f.label, type: f.type, optionsText: optionsToText(f.options) })),
  };
}

function ruleValueInput(state, set) {
  if (state.ruleField === 'sex') {
    return <OptionSelect value={state.ruleValue} onChange={(v) => set({ ruleValue: v })} options={SEX_OPTIONS} labels={SEX_LABELS} allowNone={false} placeholder="Value" />;
  }
  if (state.ruleField === 'civilStatus') {
    return (
      <OptionSelect value={state.ruleValue} onChange={(v) => set({ ruleValue: v })} options={CIVIL_STATUSES} labels={CIVIL_STATUS_LABELS} allowNone={false} placeholder="Value" />
    );
  }
  return <Input type="number" min={0} max={130} value={state.ruleValue} onChange={(e) => set({ ruleValue: e.target.value })} placeholder="60" />;
}

/** Super-admin editor for a configurable sector (spec §12.6 "config-driven eligibility"). */
export function EligibilityTypeDialog({ open, onOpenChange, type }) {
  const isEdit = Boolean(type);
  const [state, setState] = useState(emptyState);
  const [errors, setErrors] = useState([]);
  const set = (patch) => setState((s) => ({ ...s, ...patch }));
  const setField = (i, patch) => setState((s) => ({ ...s, fields: s.fields.map((f, j) => (j === i ? { ...f, ...patch } : f)) }));

  useEffect(() => {
    if (open) {
      setState(type ? fromType(type) : emptyState());
      setErrors([]);
    }
  }, [open, type]);

  const save = useSaveMutation({
    mutationFn: (body) => (isEdit ? eligibilityTypesApi.update(type.code, body) : eligibilityTypesApi.create(body)),
    invalidate: [['eligibility-types'], ['eligibilities']],
    success: isEdit ? 'Sector updated' : (t) => `Sector "${t.label}" added`,
    setError: (path, { message }) => setErrors((e) => [...e, `${path}: ${message}`]),
    onSuccess: () => onOpenChange(false),
  });

  const submit = (e) => {
    e.preventDefault();
    setErrors([]);
    const body = {
      ...(isEdit ? {} : { code: state.code }),
      label: state.label,
      description: state.description,
      validityYears: state.validityYears,
      sortOrder: state.sortOrder,
      isActive: state.isActive === 'true',
      autoRule: state.ruleField
        ? {
            field: state.ruleField,
            operator: state.ruleField === 'age' ? state.ruleOperator : '=',
            value: state.ruleField === 'age' ? Number(state.ruleValue) : state.ruleValue,
          }
        : null,
      detailFields: state.fields.map((f) => ({
        key: f.key.trim(),
        label: f.label,
        type: f.type,
        ...(f.type === 'select' && { options: textToOptions(f.optionsText) }),
      })),
    };
    const parsed = (isEdit ? eligibilityTypeUpdateSchema : eligibilityTypeCreateSchema).safeParse(body);
    if (!parsed.success) {
      setErrors(parsed.error.issues.map((i) => `${i.path.join(' › ') || 'Form'}: ${i.message}`));
      return;
    }
    save.mutate(body);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isEdit ? `Edit sector · ${type.label}` : 'New sector'}</DialogTitle>
          <DialogDescription>Sectors appear in resident filters, eligibility forms and dashboards in every barangay.</DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
          <div className="grid gap-2">
            <Label>Code *</Label>
            <Input
              value={state.code}
              disabled={isEdit}
              onChange={(e) => set({ code: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_') })}
              placeholder="lactating_mother"
              className="font-mono"
            />
            <p className="text-muted-foreground text-xs">{isEdit ? 'Codes cannot change.' : 'Stored on records; cannot be changed later.'}</p>
          </div>
          <div className="grid gap-2">
            <Label>Label *</Label>
            <Input value={state.label} onChange={(e) => set({ label: e.target.value })} placeholder="Lactating Mother" />
          </div>
          <div className="grid gap-2 sm:col-span-2">
            <Label>Description</Label>
            <Input value={state.description} onChange={(e) => set({ description: e.target.value })} placeholder="Legal basis or who qualifies" />
          </div>
          <div className="grid gap-2">
            <Label>ID validity (years)</Label>
            <Input type="number" min={1} max={20} value={state.validityYears} onChange={(e) => set({ validityYears: e.target.value })} placeholder="No fixed validity" />
            <p className="text-muted-foreground text-xs">Pre-fills the expiry date from the issue date.</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label>Order</Label>
              <Input type="number" min={0} value={state.sortOrder} onChange={(e) => set({ sortOrder: e.target.value })} />
            </div>
            <div className="grid gap-2">
              <Label>Status</Label>
              <OptionSelect value={state.isActive} onChange={(v) => set({ isActive: v })} options={['true', 'false']} labels={{ true: 'Active', false: 'Hidden' }} allowNone={false} />
            </div>
          </div>

          {/* Auto rule */}
          <div className="bg-muted/40 grid gap-3 rounded-lg border p-3 sm:col-span-2">
            <div>
              <p className="text-sm font-medium">Automatic tagging</p>
              <p className="text-muted-foreground text-xs">Runs whenever a resident is saved and in the nightly job.</p>
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              <OptionSelect
                value={state.ruleField}
                onChange={(v) => set({ ruleField: v, ruleValue: v === 'age' ? state.ruleValue : '', ruleOperator: v === 'age' ? state.ruleOperator : '=' })}
                options={AUTO_RULE_FIELDS}
                labels={AUTO_RULE_FIELD_LABELS}
                noneLabel="Manual only"
              />
              {state.ruleField && (
                <>
                  {state.ruleField === 'age' ? (
                    <OptionSelect value={state.ruleOperator} onChange={(v) => set({ ruleOperator: v })} options={AUTO_RULE_OPERATORS} allowNone={false} />
                  ) : (
                    <div className="text-muted-foreground flex items-center px-3 text-sm">equals</div>
                  )}
                  {ruleValueInput(state, set)}
                </>
              )}
            </div>
          </div>

          {/* Detail fields */}
          <div className="grid gap-3 sm:col-span-2">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">Extra fields</p>
                <p className="text-muted-foreground text-xs">Shown on this sector’s eligibility form (e.g. disability type, dependents).</p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={state.fields.length >= 10}
                onClick={() => set({ fields: [...state.fields, { key: '', label: '', type: 'text', optionsText: '' }] })}
              >
                <Plus /> Add field
              </Button>
            </div>
            {state.fields.map((f, i) => (
              <div key={i} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_1.4fr_9rem_auto]">
                <Input value={f.key} placeholder="key" className="font-mono" onChange={(e) => setField(i, { key: e.target.value.replace(/[^a-zA-Z0-9_]/g, '') })} />
                <Input value={f.label} placeholder="Label" onChange={(e) => setField(i, { label: e.target.value })} />
                <OptionSelect value={f.type} onChange={(v) => setField(i, { type: v })} options={['text', 'number', 'select']} labels={FIELD_TYPE_LABELS} allowNone={false} />
                <Button type="button" variant="ghost" size="icon" onClick={() => set({ fields: state.fields.filter((_, j) => j !== i) })}>
                  <Trash2 />
                  <span className="sr-only">Remove field</span>
                </Button>
                {f.type === 'select' && (
                  <textarea
                    value={f.optionsText}
                    onChange={(e) => setField(i, { optionsText: e.target.value })}
                    rows={3}
                    placeholder={'One option per line, e.g.\nvisual: Visual\nphysical: Physical (orthopedic)'}
                    className="border-input placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 rounded-md border bg-transparent px-3 py-2 font-mono text-xs outline-none focus-visible:ring-[3px] sm:col-span-4"
                  />
                )}
              </div>
            ))}
          </div>

          {errors.length > 0 && (
            <ul className="border-destructive/30 bg-destructive/5 text-destructive list-inside list-disc rounded-md border px-3 py-2 text-xs sm:col-span-2">
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}

          <DialogFooter className="sm:col-span-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending && <Loader2 className="animate-spin" />}
              {isEdit ? 'Save changes' : 'Add sector'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
