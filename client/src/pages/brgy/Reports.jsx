import { CERTIFICATE_LABELS, CERTIFICATE_TYPES } from '@brgy/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { BadgeCheck, FileText, Home, Plus, Printer, ScrollText, Users } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { certificatesApi, statsApi } from '@/api/endpoints';
import { EmptyState } from '@/components/EmptyState';
import { ExportButton } from '@/components/ExportButton';
import { PageHeader } from '@/components/PageHeader';
import { Pagination } from '@/components/Pagination';
import { IssueCertificateDialog, openCertificatePdf } from '@/components/reports/IssueCertificateDialog';
import { SearchInput } from '@/components/SearchInput';
import { TableSkeleton } from '@/components/TableSkeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/context/AuthContext';
import { useListParams } from '@/hooks/useListParams';
import { useSearchBox } from '@/hooks/useSearchBox';
import { formatDate, formatDateTime, formatPeso } from '@/lib/utils';

function CertificatesTab({ canWrite, missingSignatory }) {
  const [params, setParams] = useListParams();
  const search = useSearchBox(params.search, (v) => setParams({ search: v }));
  const [issuing, setIssuing] = useState(false);

  const query = { page: params.page, search: params.search, type: params.type };
  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['certificates', query],
    queryFn: () => certificatesApi.list(query),
    placeholderData: keepPreviousData,
  });
  const rows = data?.data ?? [];

  return (
    <Card className="gap-0 py-0">
      <div className="flex flex-col gap-3 border-b p-4 lg:flex-row lg:items-center">
        <SearchInput placeholder="Search name, control no., purpose…" className="lg:w-80" {...search} />
        <Select value={params.type ?? 'all'} onValueChange={(v) => setParams({ type: v })}>
          <SelectTrigger className="w-full lg:w-60">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All certificates</SelectItem>
            {CERTIFICATE_TYPES.map((t) => (
              <SelectItem key={t} value={t}>
                {CERTIFICATE_LABELS[t]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {canWrite && (
          <Button className="lg:ml-auto" onClick={() => setIssuing(true)}>
            <Plus /> Issue certificate
          </Button>
        )}
      </div>

      <Table className={isFetching && !isLoading ? 'opacity-60 transition-opacity' : undefined}>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">Control no.</TableHead>
            <TableHead>Certificate</TableHead>
            <TableHead>Resident</TableHead>
            <TableHead>Purpose</TableHead>
            <TableHead>Issued</TableHead>
            <TableHead className="text-right">Fee</TableHead>
            <TableHead className="pr-4" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {isLoading ? (
            <TableSkeleton cols={7} />
          ) : rows.length === 0 ? (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={7}>
                <EmptyState
                  icon={FileText}
                  title={params.search || params.type ? 'No matching certificates' : 'No certificates issued yet'}
                  description="Issued certificates are listed here with their control numbers, ready to reprint."
                />
              </TableCell>
            </TableRow>
          ) : (
            rows.map((c) => (
              <TableRow key={c.id}>
                <TableCell className="pl-4 font-mono text-xs font-medium">{c.controlNo}</TableCell>
                <TableCell>
                  <Badge variant="secondary">{c.typeLabel}</Badge>
                </TableCell>
                <TableCell>
                  <Link to={`/brgy/residents/${c.residentId}`} className="hover:underline">
                    {c.residentName}
                  </Link>
                </TableCell>
                <TableCell className="text-muted-foreground max-w-56 truncate">{c.purpose}</TableCell>
                <TableCell className="text-xs">
                  <p>{formatDateTime(c.issuedAt)}</p>
                  <p className="text-muted-foreground">
                    {c.issuedByName ?? '—'} · valid to {formatDate(c.validUntil)}
                  </p>
                </TableCell>
                <TableCell className="tabular text-right">
                  {formatPeso(c.amount)}
                  {c.orNumber && <p className="text-muted-foreground text-xs">OR {c.orNumber}</p>}
                </TableCell>
                <TableCell className="pr-4 text-right">
                  <Button variant="ghost" size="sm" onClick={() => openCertificatePdf(c.id, { controlNo: c.controlNo })}>
                    <Printer /> Print
                  </Button>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
      <Pagination meta={data?.meta} onPageChange={(page) => setParams({ page })} />

      <IssueCertificateDialog open={issuing} onOpenChange={setIssuing} missingSignatory={missingSignatory} />
    </Card>
  );
}

function ExportCard({ icon: Icon, title, description, children }) {
  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Icon className="text-primary size-4" /> {title}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">{children}</CardContent>
    </Card>
  );
}

function ExportsTab({ isBrgyAdmin }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <ExportCard icon={Users} title="Residents" description="Full profiles, household, sectors and status. Opens in Excel or Google Sheets.">
          <ExportButton dataset="residents" params={{ status: 'active' }} label="Active residents" variant="default" />
          <ExportButton dataset="residents" params={{ status: 'all' }} label="All, incl. deceased & transferred" />
        </ExportCard>
        <ExportCard icon={Home} title="Households" description="Address, head, member count and dwelling information.">
          <ExportButton dataset="households" label="All households" variant="default" />
        </ExportCard>
        <ExportCard icon={BadgeCheck} title="Eligibility" description="Sector records with ID numbers, validity and status.">
          <ExportButton dataset="eligibilities" label="All records" variant="default" />
          <ExportButton dataset="eligibilities" params={{ status: 'expiring' }} label="Expiring in 30 days" />
          <ExportButton dataset="eligibilities" params={{ status: 'expired' }} label="Expired" />
        </ExportCard>
        {isBrgyAdmin && (
          <ExportCard icon={ScrollText} title="Activity logs" description="Changes and sign-ins in this barangay, for audits.">
            <ExportButton dataset="audit-logs" label="Change log" variant="default" />
            <ExportButton dataset="login-logs" label="Sign-in log" />
          </ExportCard>
        )}
      </div>
      <p className="text-muted-foreground text-xs">
        Exports contain personal information protected by the Data Privacy Act (RA 10173). Every download is recorded in the
        activity log. The list pages also have an <strong>Export CSV</strong> button that uses your current filters.
      </p>
    </div>
  );
}

export default function BrgyReports() {
  const { canWrite, isBrgyAdmin } = useAuth();
  const [params, setParams] = useListParams({ tab: 'certificates' });
  const { data: summary } = useQuery({ queryKey: ['stats', 'summary'], queryFn: statsApi.summary });
  const missingSignatory = summary?.barangay && !summary.barangay.punongBarangay;

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Records" title="Reports" description="Printable certificates and data exports for this barangay." />
      <Tabs value={params.tab} onValueChange={(tab) => setParams({ tab, page: undefined, search: undefined, type: undefined })}>
        <TabsList>
          <TabsTrigger value="certificates">Certificates</TabsTrigger>
          {canWrite && <TabsTrigger value="exports">Exports</TabsTrigger>}
        </TabsList>
        <TabsContent value="certificates" className="mt-2">
          <CertificatesTab canWrite={canWrite} missingSignatory={missingSignatory} />
        </TabsContent>
        {canWrite && (
          <TabsContent value="exports" className="mt-2">
            <ExportsTab isBrgyAdmin={isBrgyAdmin} />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
