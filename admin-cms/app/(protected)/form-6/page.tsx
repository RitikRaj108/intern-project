'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Download, FileText, Check, X, Loader2, AlertTriangle, Eye, RefreshCw, Search, ChevronLeft, ChevronRight, AlertCircle } from 'lucide-react';
import { formSubmissionsApi, FormSubmission } from '@/services/paper-setter.service';
import { masterDataApi } from '@/services/api';
import { toast } from 'sonner';
import { RetryButton } from '@/components/RetryButton';
import { RefreshTableButton } from '@/components/RefreshTableButton';
import { TableRowsSkeleton } from '@/components/TableSkeleton';
import { ApproveFormButton } from '@/components/ApproveFormButton';
import { RejectFormButton } from '@/components/RejectFormButton';
import { ClearFiltersButton } from '@/components/ClearFiltersButton';
import { MissingFormsTable } from '@/components/MissingFormsTable';
import { twMerge } from 'tailwind-merge';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useDebounceValue } from 'usehooks-ts';

// Animation variants for table rows
const tableRowVariants = {
  hidden: { opacity: 0, x: -20 },
  visible: (i: number) => ({
    opacity: 1,
    x: 0,
    transition: {
      delay: i * 0.03,
      duration: 0.3
    }
  }),
  exit: { opacity: 0, x: 20, transition: { duration: 0.2 } }
};

const formTypes = [
  { value: '6A', label: 'Form 6A (Teaching Staff Pre-Primary to Class 10)' },
  { value: '6B', label: 'Form 6B (Non-Teaching Staff)' },
  { value: '6C_LOWER', label: 'Form 6C Lower (Students Pre-Primary to Class 10)' },
  { value: '6C_HIGHER', label: 'Form 6C Higher (Students Class 11 & 12)' },
  { value: '6D', label: 'Form 6D (Teaching Staff Class 11 & 12)' },
];

const classNames: Record<number, string> = {
  0: 'Pre-Primary',
  1: 'Class 1',
  2: 'Class 2',
  3: 'Class 3',
  4: 'Class 4',
  5: 'Class 5',
  6: 'Class 6',
  7: 'Class 7',
  8: 'Class 8',
  9: 'Class 9',
  10: 'Class 10',
  11: 'Class 11',
  12: 'Class 12',
};

export default function Form6Page() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<'submissions' | 'missing'>('submissions');
  const [formType, setFormType] = useState('all');
  const [districtId, setDistrictId] = useState('all');
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useDebounceValue('', 500);
  const [missingTotal, setMissingTotal] = useState(0);
  const [missingFormsCount, setMissingFormsCount] = useState(0);
  const handleMissingTotalChange = useCallback((total: number) => setMissingTotal(total), []);
  const handleMissingFormsCountChange = useCallback((count: number) => setMissingFormsCount(count), []);

  // Refs for auto-scrolling pagination without scrolling the whole page
  const activePageBtnRef = useRef<HTMLButtonElement>(null);
  const paginationScrollRef = useRef<HTMLDivElement>(null);

  const [viewDialog, setViewDialog] = useState<{ open: boolean; schoolId: string | null; formType: string | null; schoolName: string }>({
    open: false,
    schoolId: null,
    formType: null,
    schoolName: ''
  });
  const [downloadingXlsx, setDownloadingXlsx] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadingSingleId, setDownloadingSingleId] = useState<string | null>(null);
  const [downloadingSingleDialog, setDownloadingSingleDialog] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');
  const [completionStatus, setCompletionStatus] = useState('all');

  // Fetch districts for filter
  const { data: districts = [] } = useQuery({
    queryKey: ['districts'],
    queryFn: masterDataApi.getDistricts,
  });

  // Fetch form submission stats for dashboard cards
  const { data: stats } = useQuery({
    queryKey: ['form-submission-stats'],
    queryFn: formSubmissionsApi.getStats,
    refetchInterval: 30000, // Refetch every 30 seconds to keep stats fresh
    refetchIntervalInBackground: false, // Stop polling when tab is hidden
  });

  const ITEMS_PER_PAGE = 20;

  // Fetch all submissions with filters (server-side search + filtering)
  const { data, isFetching, isLoading, error } = useQuery({
    queryKey: ['form-submissions', formType, districtId, statusFilter, debouncedSearch, page],
    queryFn: () => formSubmissionsApi.getAll(
      formType !== 'all' ? formType : undefined,
      page,
      ITEMS_PER_PAGE,
      districtId !== 'all' ? districtId : undefined,
      statusFilter !== 'all' ? statusFilter : undefined,
      debouncedSearch || undefined
    ),
    placeholderData: (previousData) => previousData,
    enabled: activeTab === 'submissions',
  });


  const totalPages = data ? Math.ceil((data.total || 0) / ITEMS_PER_PAGE) : 1;

  // Auto-scroll only the horizontal pagination container (not the whole page)
  useEffect(() => {
    const container = paginationScrollRef.current;
    const activeBtn = activePageBtnRef.current;
    if (container && activeBtn) {
      const btnRect = activeBtn.getBoundingClientRect();
      const containerRect = container.getBoundingClientRect();
      const scrollLeft = container.scrollLeft + (btnRect.left - containerRect.left) - container.clientWidth / 2 + btnRect.width / 2;
      container.scrollTo({ left: scrollLeft, behavior: 'smooth' });
    }
  }, [page, totalPages]);

  // Prefetch next page
  useEffect(() => {
    if (page < totalPages) {
      queryClient.prefetchQuery({
        queryKey: ['form-submissions', formType, districtId, statusFilter, debouncedSearch, page + 1],
        queryFn: () => formSubmissionsApi.getAll(
          formType !== 'all' ? formType : undefined,
          page + 1,
          ITEMS_PER_PAGE,
          districtId !== 'all' ? districtId : undefined,
          statusFilter !== 'all' ? statusFilter : undefined,
          debouncedSearch || undefined
        ),
      });
    }
  }, [page, totalPages, formType, districtId, statusFilter, debouncedSearch, queryClient]);

  // Fetch form details for viewing
  const { data: viewData, isLoading: viewLoading } = useQuery({
    queryKey: ['form-details', viewDialog.formType, viewDialog.schoolId],
    queryFn: async () => {
      if (!viewDialog.schoolId || !viewDialog.formType) return null;
      switch (viewDialog.formType) {
        case '6A':
          return formSubmissionsApi.getForm6ADetails(viewDialog.schoolId);
        case '6B':
          return formSubmissionsApi.getForm6BDetails(viewDialog.schoolId);
        case '6C_LOWER':
          return formSubmissionsApi.getForm6CLowerDetails(viewDialog.schoolId);
        case '6C_HIGHER':
          return formSubmissionsApi.getForm6CHigherDetails(viewDialog.schoolId);
        case '6D':
          return formSubmissionsApi.getForm6DDetails(viewDialog.schoolId);
        default:
          return null;
      }
    },
    enabled: viewDialog.open && !!viewDialog.schoolId && !!viewDialog.formType,
  });

  const handleDownloadXlsx = async () => {
    if (downloadingXlsx || submissions.length === 0) return;
    setDownloadingXlsx(true);

    try {
      // Create worksheet data
      const wsData = submissions.map((sub, index) => ({
        'Sl No.': index + 1,
        'School Name': sub.school?.name || '-',
        'Registration Code': sub.school?.registration_code || '-',
        'District': sub.school?.district?.name || '-',
        'Form Type': formTypes.find(f => f.value === sub.form_type)?.label || sub.form_type,
        'Submitted At': sub.submitted_at
          ? new Date(sub.submitted_at).toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })
          : '-',
        'Status': sub.status,
      }));

      // Create workbook and worksheet
      const ws = XLSX.utils.json_to_sheet(wsData);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Form Submissions');

      // Download
      XLSX.writeFile(wb, `form-submissions-${new Date().toISOString().split('T')[0]}.xlsx`);
      toast.success('Downloaded successfully');
    } catch (err) {
      toast.error('Failed to download');
    } finally {
      setDownloadingXlsx(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (downloadingPdf || submissions.length === 0) return;
    setDownloadingPdf(true);

    try {
      const doc = new jsPDF();

      // Title
      doc.setFontSize(18);
      doc.text('Form 6 Submissions Report', 14, 22);

      // Date
      doc.setFontSize(10);
      doc.text(`Generated: ${new Date().toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })}`, 14, 30);

      // Table data
      const tableData = submissions.map((sub, index) => [
        index + 1,
        sub.school?.name || '-',
        sub.school?.registration_code || '-',
        sub.school?.district?.name || '-',
        formTypes.find(f => f.value === sub.form_type)?.label?.replace(/Form \d[A-Z]? \(|\)/g, '') || sub.form_type,
        sub.submitted_at
          ? new Date(sub.submitted_at).toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          })
          : '-',
        sub.status,
      ]);

      autoTable(doc, {
        head: [['#', 'School Name', 'Reg. Code', 'District', 'Form Type', 'Submitted', 'Status']],
        body: tableData,
        startY: 35,
        styles: { fontSize: 8 },
        headStyles: { fillColor: [59, 130, 246] },
      });

      doc.save(`form-submissions-${new Date().toISOString().split('T')[0]}.pdf`);
      toast.success('PDF downloaded successfully');
    } catch (err) {
      console.error('PDF Error:', err);
      toast.error('Failed to download PDF');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleView = (submission: FormSubmission) => {
    setViewDialog({
      open: true,
      schoolId: submission.school_id,
      formType: submission.form_type,
      schoolName: `${submission.school?.registration_code || ''} - ${submission.school?.name || 'School'}`
    });
  };

  // Generate XLSX from form data
  const generateFormXlsx = (data: any, fType: string, schoolName: string) => {
    let wsData: Record<string, any>[] = [];
    let sheetName = 'Form Data';

    if (fType === '6A' || fType === '6D') {
      const staffData = data as { school: any; staff: any[] };
      sheetName = fType === '6A' ? 'Teaching Staff (Pre-Primary to 10)' : 'Teaching Staff (11 & 12)';
      wsData = staffData.staff.map((staff, index) => {
        const subjectsByClass: Record<number, string[]> = {};
        staff.teaching_assignments?.forEach((ta: any) => {
          if (!subjectsByClass[ta.class_level]) subjectsByClass[ta.class_level] = [];
          subjectsByClass[ta.class_level].push(ta.subject);
        });

        const row: Record<string, any> = {
          'Sl No.': index + 1,
          'Name': staff.user?.name || '-',
          'Designation': staff.designation || 'Teacher',
          'Experience (Years)': staff.years_of_experience || 0,
        };

        if (fType === '6A') {
          row['Class 8 Subject'] = subjectsByClass[8]?.join(', ') || '';
          row['Class 9 Subject'] = subjectsByClass[9]?.join(', ') || '';
          row['Class 10 Subject'] = subjectsByClass[10]?.join(', ') || '';
        } else {
          row['Class 11 Subject'] = subjectsByClass[11]?.join(', ') || '';
          row['Class 12 Subject'] = subjectsByClass[12]?.join(', ') || '';
        }

        row['Phone Number'] = staff.user?.phone || '-';
        return row;
      });
    } else if (fType === '6B') {
      const staffData = data as { school: any; staff: any[] };
      sheetName = 'Non-Teaching Staff';
      wsData = staffData.staff.map((staff, index) => ({
        'Sl No.': index + 1,
        'Full Name': staff.full_name || '-',
        'Qualification': staff.qualification || '-',
        'Nature of Work': staff.nature_of_work || '-',
        'Years of Service': staff.years_of_service || 0,
        'Phone Number': staff.phone || '-',
      }));
    } else if (fType === '6C_LOWER' || fType === '6C_HIGHER') {
      const strengthData = data as { school: any; strengths: any[] };
      sheetName = fType === '6C_LOWER' ? 'Students (Pre-Primary to 10)' : 'Students (11 & 12)';
      wsData = strengthData.strengths.map((strength) => ({
        'Class': classNames[strength.class_level] || `Class ${strength.class_level}`,
        'Boys': strength.boys,
        'Girls': strength.girls,
        'Total': strength.boys + strength.girls,
        'Sections': strength.sections,
      }));

      // Add totals row
      const totals = strengthData.strengths.reduce(
        (acc: any, s: any) => ({
          boys: acc.boys + s.boys,
          girls: acc.girls + s.girls,
          sections: acc.sections + s.sections,
        }),
        { boys: 0, girls: 0, sections: 0 }
      );
      wsData.push({
        'Class': 'TOTAL',
        'Boys': totals.boys,
        'Girls': totals.girls,
        'Total': totals.boys + totals.girls,
        'Sections': totals.sections,
      });
    }

    if (wsData.length === 0) return false;

    const ws = XLSX.utils.json_to_sheet(wsData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));

    const safeSchoolName = schoolName.replace(/[^a-zA-Z0-9\s-]/g, '').slice(0, 40);
    XLSX.writeFile(wb, `Form-${fType}-${safeSchoolName}-${new Date().toISOString().split('T')[0]}.xlsx`);
    return true;
  };

  // Fetch data and download single form XLSX from table row
  const handleDownloadSingleForm = async (submission: FormSubmission) => {
    if (downloadingSingleId) return;
    setDownloadingSingleId(submission.id);
    try {
      let data: any = null;
      switch (submission.form_type) {
        case '6A':
          data = await formSubmissionsApi.getForm6ADetails(submission.school_id);
          break;
        case '6B':
          data = await formSubmissionsApi.getForm6BDetails(submission.school_id);
          break;
        case '6C_LOWER':
          data = await formSubmissionsApi.getForm6CLowerDetails(submission.school_id);
          break;
        case '6C_HIGHER':
          data = await formSubmissionsApi.getForm6CHigherDetails(submission.school_id);
          break;
        case '6D':
          data = await formSubmissionsApi.getForm6DDetails(submission.school_id);
          break;
      }
      if (data) {
        const schoolName = `${submission.school?.registration_code || ''}-${submission.school?.name || 'School'}`;
        const success = generateFormXlsx(data, submission.form_type, schoolName);
        if (success) toast.success('Downloaded successfully');
        else toast.error('No data to download');
      } else {
        toast.error('Failed to fetch form data');
      }
    } catch {
      toast.error('Failed to download');
    } finally {
      setDownloadingSingleId(null);
    }
  };

  // Download XLSX from view dialog (data already loaded)
  const handleDownloadSingleFromDialog = () => {
    if (!viewData || !viewDialog.formType) return;
    setDownloadingSingleDialog(true);
    try {
      const success = generateFormXlsx(viewData, viewDialog.formType, viewDialog.schoolName);
      if (success) toast.success('Downloaded successfully');
      else toast.error('No data to download');
    } catch {
      toast.error('Failed to download');
    } finally {
      setDownloadingSingleDialog(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'APPROVED':
        return <Badge className="bg-emerald-500/20 text-emerald-400 border-emerald-500">Approved</Badge>;
      case 'REJECTED':
        return <Badge className="bg-red-500/20 text-red-400 border-red-500">Rejected</Badge>;
      case 'SUBMITTED':
        return <Badge className="bg-orange-500/20 text-orange-400 border-orange-500">Pending</Badge>;
      default:
        return <Badge variant="outline" className="text-slate-400 border-slate-400">Draft</Badge>;
    }
  };

  const allSubmissions = data?.data || [];
  const total = data?.total || 0;

  // Submissions are now server-side searched, no client-side filtering needed
  const submissions = allSubmissions;

  // Render view dialog content based on form type
  const renderViewDialogContent = () => {
    if (viewLoading) {
      return (
        <div className="flex items-center justify-center h-32">
          <Loader2 className="h-8 w-8 animate-spin text-blue-500" />
        </div>
      );
    }

    if (!viewData) {
      return <p className="text-slate-500 text-center py-8">No data available</p>;
    }

    // Form 6A or 6D - Teaching Staff
    if (viewDialog.formType === '6A' || viewDialog.formType === '6D') {
      const staffData = viewData as { school: any; staff: any[] };
      return (
        <div className="max-h-[60vh]">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-slate-700 dark:text-slate-300">Sl No.</TableHead>
                <TableHead className="text-slate-700 dark:text-slate-300">Name</TableHead>
                <TableHead className="text-slate-700 dark:text-slate-300">Designation</TableHead>
                <TableHead className="text-slate-700 dark:text-slate-300">Experience</TableHead>
                {viewDialog.formType === '6A' && (
                  <>
                    <TableHead className="text-slate-700 dark:text-slate-300">Class 8 Subject</TableHead>
                    <TableHead className="text-slate-700 dark:text-slate-300">Class 9 Subject</TableHead>
                    <TableHead className="text-slate-700 dark:text-slate-300">Class 10 Subject</TableHead>
                  </>
                )}
                {viewDialog.formType === '6D' && (
                  <>
                    <TableHead className="text-slate-700 dark:text-slate-300">Class 11 Subject</TableHead>
                    <TableHead className="text-slate-700 dark:text-slate-300">Class 12 Subject</TableHead>
                  </>
                )}
                <TableHead className="text-slate-700 dark:text-slate-300">Phone Number</TableHead>
                <TableHead className="text-slate-700 dark:text-slate-300">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {staffData.staff.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={viewDialog.formType === '6A' ? 9 : 8} className="text-center py-8 text-slate-500">
                    No teaching staff found
                  </TableCell>
                </TableRow>
              ) : (
                staffData.staff.map((staff, index) => {
                  const subjectsByClass: Record<number, string[]> = {};
                  staff.teaching_assignments?.forEach((ta: any) => {
                    if (!subjectsByClass[ta.class_level]) subjectsByClass[ta.class_level] = [];
                    subjectsByClass[ta.class_level].push(ta.subject);
                  });

                  return (
                    <TableRow key={staff.id}>
                      <TableCell className="text-slate-700 dark:text-slate-300">{index + 1}</TableCell>
                      <TableCell className="text-slate-700 dark:text-slate-300">{staff.user?.name || '-'}</TableCell>
                      <TableCell className="text-slate-700 dark:text-slate-300">{staff.designation || 'Teacher'}</TableCell>
                      <TableCell className="text-slate-700 dark:text-slate-300">{staff.years_of_experience || 0}</TableCell>
                      {viewDialog.formType === '6A' && (
                        <>
                          <TableCell className="text-slate-700 dark:text-slate-300">{subjectsByClass[8]?.join(', ') || ''}</TableCell>
                          <TableCell className="text-slate-700 dark:text-slate-300">{subjectsByClass[9]?.join(', ') || ''}</TableCell>
                          <TableCell className="text-slate-700 dark:text-slate-300">{subjectsByClass[10]?.join(', ') || ''}</TableCell>
                        </>
                      )}
                      {viewDialog.formType === '6D' && (
                        <>
                          <TableCell className="text-slate-700 dark:text-slate-300">{subjectsByClass[11]?.join(', ') || ''}</TableCell>
                          <TableCell className="text-slate-700 dark:text-slate-300">{subjectsByClass[12]?.join(', ') || ''}</TableCell>
                        </>
                      )}
                      <TableCell className="text-slate-700 dark:text-slate-300">{staff.user?.phone || '-'}</TableCell>
                      <TableCell>
                        {staff.approval_status === 'APPROVED' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-400">✅ Verified</span>
                        ) : staff.approval_status === 'REJECTED' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-400">❌ Rejected</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-700 dark:bg-yellow-500/15 dark:text-yellow-400">⏳ Pending</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      );
    }

    // Form 6B - Non-Teaching Staff
    if (viewDialog.formType === '6B') {
      const staffData = viewData as { school: any; staff: any[] };
      return (
        <div className="max-h-[60vh]">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-slate-700 dark:text-slate-300">Sl No.</TableHead>
                <TableHead className="text-slate-700 dark:text-slate-300">Full Name</TableHead>
                <TableHead className="text-slate-700 dark:text-slate-300">Qualification</TableHead>
                <TableHead className="text-slate-700 dark:text-slate-300">Nature of Work</TableHead>
                <TableHead className="text-slate-700 dark:text-slate-300">Years of Service</TableHead>
                <TableHead className="text-slate-700 dark:text-slate-300">Phone Number</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {staffData.staff.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-slate-500">
                    No non-teaching staff found
                  </TableCell>
                </TableRow>
              ) : (
                staffData.staff.map((staff, index) => (
                  <TableRow key={staff.id}>
                    <TableCell className="text-slate-700 dark:text-slate-300">{index + 1}</TableCell>
                    <TableCell className="text-slate-700 dark:text-slate-300">{staff.full_name}</TableCell>
                    <TableCell className="text-slate-700 dark:text-slate-300">{staff.qualification}</TableCell>
                    <TableCell className="text-slate-700 dark:text-slate-300">{staff.nature_of_work}</TableCell>
                    <TableCell className="text-slate-700 dark:text-slate-300">{staff.years_of_service}</TableCell>
                    <TableCell className="text-slate-700 dark:text-slate-300">{staff.phone}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      );
    }

    // Form 6C Lower/Higher - Student Strength
    if (viewDialog.formType === '6C_LOWER' || viewDialog.formType === '6C_HIGHER') {
      const strengthData = viewData as { school: any; strengths: any[] };
      const totals = strengthData.strengths.reduce(
        (acc, s) => ({
          boys: acc.boys + s.boys,
          girls: acc.girls + s.girls,
          sections: acc.sections + s.sections,
        }),
        { boys: 0, girls: 0, sections: 0 }
      );

      return (
        <div className="max-h-[60vh]">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="text-slate-700 dark:text-slate-300">Class</TableHead>
                <TableHead className="text-slate-700 dark:text-slate-300">Boys</TableHead>
                <TableHead className="text-slate-700 dark:text-slate-300">Girls</TableHead>
                <TableHead className="text-slate-700 dark:text-slate-300">Sections</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {strengthData.strengths.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center py-8 text-slate-500">
                    No student strength data found
                  </TableCell>
                </TableRow>
              ) : (
                <>
                  {strengthData.strengths.map((strength) => (
                    <TableRow key={strength.id}>
                      <TableCell className="text-slate-700 dark:text-slate-300 font-medium">
                        {classNames[strength.class_level] || `Class ${strength.class_level}`}
                      </TableCell>
                      <TableCell className="text-slate-700 dark:text-slate-300">{strength.boys}</TableCell>
                      <TableCell className="text-slate-700 dark:text-slate-300">{strength.girls}</TableCell>
                      <TableCell className="text-slate-700 dark:text-slate-300">{strength.sections}</TableCell>
                    </TableRow>
                  ))}
                  <TableRow className="bg-slate-100 dark:bg-slate-800 font-bold">
                    <TableCell className="text-slate-900 dark:text-white">Total</TableCell>
                    <TableCell className="text-slate-900 dark:text-white">{totals.boys}</TableCell>
                    <TableCell className="text-slate-900 dark:text-white">{totals.girls}</TableCell>
                    <TableCell className="text-slate-900 dark:text-white">{totals.sections}</TableCell>
                  </TableRow>
                </>
              )}
            </TableBody>
          </Table>
        </div>
      );
    }

    return null;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-lg">
            <FileText className="h-6 w-6 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Form 6 Approvals</h1>
            <p className="text-slate-500 dark:text-slate-400 text-sm">Review and approve form submissions</p>
          </div>
        </div>
        <div className="flex gap-3">
          <RefreshTableButton queryKey={activeTab === 'submissions' ? ['form-submissions', formType, districtId, statusFilter, debouncedSearch, page] : ['form-submissions-missing']} isFetching={activeTab === 'submissions' ? isFetching : false} />
          <button
            type="button"
            onClick={handleDownloadXlsx}
            aria-busy={downloadingXlsx}
            disabled={downloadingXlsx || submissions.length === 0}
            className={twMerge(
              "group gap-3 hover:-translate-y-1 cursor-pointer relative overflow-hidden border-slate-600 bg-blue-600 text-white flex items-center justify-center px-7 py-2 rounded-lg hover:opacity-90 duration-200 font-semibold text-lg",
              (downloadingXlsx || submissions.length === 0) ? "pointer-events-none opacity-50 cursor-not-allowed hover:translate-y-0" : ""
            )}
          >
            {!downloadingXlsx && (
              <span
                className="pointer-events-none absolute inset-0 bg-linear-to-r from-transparent via-white/30 to-transparent -skew-x-12 -translate-x-full group-hover:translate-x-[200%] transition-transform duration-700"
                style={{ width: "50%" }}
              />
            )}
            <span
              className={
                "relative z-10 inline-flex items-center gap-2 " +
                "motion-reduce:transform-none " +
                (downloadingXlsx ? "opacity-80" : "")
              }
            >
              <span
                className={
                  "grid place-items-center rounded-md bg-[#A9C8FB] p-2 border " +
                  "transition-transform duration-200 group-hover:scale-105 group-active:scale-100 " +
                  "motion-reduce:transition-none"
                }
              >
                {downloadingXlsx ? (<RefreshCw className="animate-spin size-5" />) : (<Download className="size-5" />)}
              </span>
              <span className="tracking-tight">{downloadingXlsx ? "Downloading…" : "Download XLSX"}</span>
            </span>
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            aria-busy={downloadingPdf}
            disabled={downloadingPdf || submissions.length === 0}
            className={twMerge(
              "group gap-3 hover:-translate-y-1 cursor-pointer relative overflow-hidden border-slate-600 bg-slate-800 text-white flex items-center justify-center px-7 py-2 rounded-lg hover:bg-slate-700 duration-200 font-semibold text-lg",
              (downloadingPdf || submissions.length === 0) ? "pointer-events-none opacity-50 cursor-not-allowed hover:translate-y-0" : ""
            )}
          >
            {!downloadingPdf && (
              <span
                className="pointer-events-none absolute inset-0 bg-linear-to-r from-transparent via-white/30 to-transparent -skew-x-12 -translate-x-full group-hover:translate-x-[200%] transition-transform duration-700"
                style={{ width: "50%" }}
              />
            )}
            <span
              className={
                "relative z-10 inline-flex items-center gap-2 " +
                "motion-reduce:transform-none " +
                (downloadingPdf ? "opacity-80" : "")
              }
            >
              <span
                className={
                  "grid place-items-center rounded-md bg-slate-700 p-2 " +
                  "transition-transform duration-200 group-hover:scale-105 group-active:scale-100 " +
                  "motion-reduce:transition-none"
                }
              >
                {downloadingPdf ? (<RefreshCw className="animate-spin size-5" />) : (<FileText className="size-5" />)}
              </span>
              <span className="tracking-tight">{downloadingPdf ? "Downloading…" : "Download PDF"}</span>
            </span>
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm dark:shadow-none">
          <p className="text-slate-500 dark:text-slate-400 text-sm">Pending</p>
          <p className="text-2xl font-bold text-orange-500 dark:text-orange-400">{stats?.pending ?? total}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm dark:shadow-none">
          <p className="text-slate-500 dark:text-slate-400 text-sm">Approved Today</p>
          <p className="text-2xl font-bold text-emerald-500 dark:text-emerald-400">{stats?.approvedToday ?? 0}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm dark:shadow-none">
          <p className="text-slate-500 dark:text-slate-400 text-sm">Rejected Today</p>
          <p className="text-2xl font-bold text-red-500 dark:text-red-400">{stats?.rejectedToday ?? 0}</p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm dark:shadow-none">
          <p className="text-slate-500 dark:text-slate-400 text-sm">Total Processed</p>
          <p className="text-2xl font-bold text-blue-500 dark:text-blue-400">{stats?.totalProcessed ?? 0}</p>
        </div>
      </div>

      {/* Tab Switcher */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/60 rounded-xl p-1 w-fit">
          <button
            onClick={() => { setActiveTab('submissions'); setPage(1); }}
            className={`relative px-5 py-2.5 rounded-lg text-sm font-semibold transition-all duration-200 cursor-pointer ${activeTab === 'submissions'
              ? 'text-white shadow-md'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/50 dark:hover:bg-slate-700/50'
              }`}
          >
            {activeTab === 'submissions' && (
              <motion.div
                className="absolute inset-0 rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600"
                layoutId="formTabHighlight"
                transition={{ type: 'spring', stiffness: 380, damping: 30 }}
              />
            )}
            <span className="relative z-10 flex items-center gap-2">
              <FileText className="h-4 w-4" />
              Submissions
            </span>
          </button>
          <button
            onClick={() => { setActiveTab('missing'); }}
            className={`relative px-5 py-2.5 rounded-lg text-sm font-semibold transition-all duration-200 cursor-pointer ${activeTab === 'missing'
              ? 'text-white shadow-md'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/50 dark:hover:bg-slate-700/50'
              }`}
          >
            {activeTab === 'missing' && (
              <motion.div
                className="absolute inset-0 rounded-lg bg-gradient-to-r from-orange-500 to-red-500"
                layoutId="formTabHighlight"
                transition={{ type: 'spring', stiffness: 380, damping: 30 }}
              />
            )}
            <span className="relative z-10 flex items-center gap-2">
              <AlertCircle className="h-4 w-4" />
              Missing Forms
              {missingTotal > 0 && (
                <span className={`text-xs px-1.5 py-0.5 rounded-full ${activeTab === 'missing' ? 'bg-white/20' : 'bg-orange-100 text-orange-600 dark:bg-orange-900/30 dark:text-orange-400'}`}>{missingTotal}</span>
              )}
            </span>
          </button>
        </div>
        {missingFormsCount > 0 && (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-orange-50 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-800/50">
            <AlertCircle className="h-3.5 w-3.5 text-orange-500" />
            <span className="text-sm font-semibold text-orange-600 dark:text-orange-400">
              {missingFormsCount} Total Missing
            </span>
          </div>
        )}
      </div>

      {/* Filters Card */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm dark:shadow-none">
        {/* Search Bar */}
        <div className="mb-4">
          <label className="text-sm text-slate-500 dark:text-slate-400 mb-1 flex items-center gap-2">
            <Search className="h-4 w-4" />
            Search School
          </label>
          <Input
            placeholder="Search by school name or registration code..."
            value={searchInput}
            onChange={(e) => {
              setSearchInput(e.target.value);
              setDebouncedSearch(e.target.value);
              setPage(1);
            }}
            className="bg-slate-50 dark:bg-slate-800 border-blue-400 dark:border-blue-500 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500"
          />
        </div>

        {/* Filter Dropdowns */}
        <div className="flex flex-wrap gap-4 items-end mb-6">
          <div className="flex-1 min-w-[200px]">
            <label className="text-sm text-slate-500 dark:text-slate-400 mb-1 block">Form Type</label>
            <Select value={formType} onValueChange={(v) => { setFormType(v); setPage(1); }}>
              <SelectTrigger className="bg-slate-50 dark:bg-slate-800 border-blue-400 dark:border-blue-500 text-slate-900 dark:text-white">
                <SelectValue placeholder="All Form Types" />
              </SelectTrigger>
              <SelectContent className="bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700">
                <SelectItem value="all" className="text-slate-900 dark:text-white">All Form Types</SelectItem>
                {formTypes.map((f) => (
                  <SelectItem key={f.value} value={f.value} className="text-slate-900 dark:text-white">{f.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex-1 min-w-[200px]">
            <label className="text-sm text-slate-500 dark:text-slate-400 mb-1 block">District</label>
            <Select value={districtId} onValueChange={(v) => { setDistrictId(v); setPage(1); }}>
              <SelectTrigger className="bg-slate-50 dark:bg-slate-800 border-blue-400 dark:border-blue-500 text-slate-900 dark:text-white">
                <SelectValue placeholder="All Districts" />
              </SelectTrigger>
              <SelectContent className="bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700">
                <SelectItem value="all" className="text-slate-900 dark:text-white">All Districts</SelectItem>
                {districts.map((d) => (
                  <SelectItem key={d.id} value={d.id} className="text-slate-900 dark:text-white">{d.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {activeTab === 'submissions' && (
            <div className="flex-1 min-w-[180px]">
              <label className="text-sm text-slate-500 dark:text-slate-400 mb-1 block">Status</label>
              <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setPage(1); }}>
                <SelectTrigger className="bg-slate-50 dark:bg-slate-800 border-blue-400 dark:border-blue-500 text-slate-900 dark:text-white">
                  <SelectValue placeholder="All Status" />
                </SelectTrigger>
                <SelectContent className="bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700">
                  <SelectItem value="all" className="text-slate-900 dark:text-white">All Status</SelectItem>
                  <SelectItem value="SUBMITTED" className="text-slate-900 dark:text-white">Pending</SelectItem>
                  <SelectItem value="APPROVED" className="text-slate-900 dark:text-white">Approved</SelectItem>
                  <SelectItem value="REJECTED" className="text-slate-900 dark:text-white">Rejected</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
          {activeTab === 'missing' && (
            <div className="flex-1 min-w-[180px]">
              <label className="text-sm text-slate-500 dark:text-slate-400 mb-1 block">Completion</label>
              <Select value={completionStatus} onValueChange={(v) => { setCompletionStatus(v); setPage(1); }}>
                <SelectTrigger className="bg-slate-50 dark:bg-slate-800 border-blue-400 dark:border-blue-500 text-slate-900 dark:text-white">
                  <SelectValue placeholder="All Schools" />
                </SelectTrigger>
                <SelectContent className="bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700">
                  <SelectItem value="all" className="text-slate-900 dark:text-white">All Schools</SelectItem>
                  <SelectItem value="missing" className="text-slate-900 dark:text-white">Missing Forms</SelectItem>
                  <SelectItem value="completed" className="text-slate-900 dark:text-white">All Submitted</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          <ClearFiltersButton
            hasActiveFilters={!!(formType !== 'all' || districtId !== 'all' || statusFilter !== 'all' || completionStatus !== 'all' || searchInput)}
            onClear={() => {
              setFormType('all');
              setDistrictId('all');
              setStatusFilter('all');
              setCompletionStatus('all');
              setSearchInput('');
              setDebouncedSearch('');
              setPage(1);
            }}
          />
        </div>

        {/* Submissions Table */}
        {activeTab === 'submissions' && (
          <>
            {error ? (
              <RetryButton
                queryKey={['form-submissions']}
                message="Failed to load form submissions"
              />
            ) : (
              <div className={`relative transition-opacity duration-200 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] ${isFetching && !isLoading ? 'opacity-60' : ''}`}>
                {isFetching && !isLoading && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/60 dark:bg-slate-900/60 z-10 rounded-xl backdrop-blur-[2px]">
                    <Loader2 className="h-16 w-16 animate-spin text-blue-700" />
                    <span className="mt-2 text-sm font-medium text-blue-600 dark:text-blue-400">Refreshing...</span>
                  </div>
                )}
                <table className={`w-full border-collapse border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden transition-opacity duration-200 ${isFetching && !isLoading ? 'pointer-events-none select-none' : ''}`}>
                  <thead>
                    <tr className="bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-700 dark:to-indigo-700">
                      <th className="text-left py-3.5 px-5 text-white font-semibold text-sm tracking-wide border-r border-blue-500/30 last:border-r-0 whitespace-nowrap">Sl No.</th>
                      <th className="text-left py-3.5 px-5 text-white font-semibold text-sm tracking-wide border-r border-blue-500/30 last:border-r-0">School</th>
                      <th className="text-left py-3.5 px-5 text-white font-semibold text-sm tracking-wide border-r border-blue-500/30 last:border-r-0">Form Type</th>
                      <th className="text-left py-3.5 px-5 text-white font-semibold text-sm tracking-wide border-r border-blue-500/30 last:border-r-0 whitespace-nowrap">Submitted At</th>
                      <th className="text-left py-3.5 px-5 text-white font-semibold text-sm tracking-wide border-r border-blue-500/30 last:border-r-0">Status</th>
                      <th className="text-left py-3.5 px-5 text-white font-semibold text-sm tracking-wide">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {isLoading ? (
                      <TableRowsSkeleton rows={10} columns={6} />
                    ) : (
                      <AnimatePresence mode="popLayout">
                        {submissions.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="text-center py-12 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700">
                              <div className="flex flex-col items-center gap-2">
                                <FileText className="h-10 w-10 text-slate-300 dark:text-slate-600" />
                                <span className="text-base">No form submissions found</span>
                              </div>
                            </td>
                          </tr>
                        ) : (
                          submissions.map((submission, index) => (
                            <motion.tr
                              key={submission.id}
                              custom={index}
                              variants={tableRowVariants}
                              initial="hidden"
                              animate="visible"
                              exit="exit"
                              layout
                              className={`border-b border-slate-200 dark:border-slate-700 transition-colors duration-150 hover:bg-blue-50/60 dark:hover:bg-blue-950/20 ${index % 2 === 0 ? 'bg-white dark:bg-slate-900' : 'bg-slate-50/70 dark:bg-slate-800/40'}`}
                            >
                              <td className="py-4 px-5 text-slate-600 dark:text-slate-400 font-medium text-center border-r border-slate-100 dark:border-slate-800 w-16">{(page - 1) * 20 + index + 1}</td>
                              <td className="py-4 px-5 border-r border-slate-100 dark:border-slate-800">
                                <div>
                                  <p className="text-blue-600 dark:text-blue-400 font-semibold text-[0.94rem]">
                                    {submission.school?.name || 'School Name'}
                                  </p>
                                  <p className="text-slate-400 dark:text-slate-500 text-xs mt-0.5">
                                    {submission.school?.district?.name || 'District'}
                                  </p>
                                </div>
                              </td>
                              <td className="py-4 px-5 text-slate-700 dark:text-slate-300 border-r border-slate-100 dark:border-slate-800 text-sm">
                                {formTypes.find(f => f.value === submission.form_type)?.label || submission.form_type}
                              </td>
                              <td className="py-4 px-5 border-r border-slate-100 dark:border-slate-800 whitespace-nowrap">
                                {submission.submitted_at
                                  ? <span className="text-slate-700 dark:text-slate-300 text-sm">{new Date(submission.submitted_at).toLocaleDateString('en-IN', {
                                    day: '2-digit',
                                    month: 'short',
                                    year: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}</span>
                                  : <span className="text-slate-300 dark:text-slate-600 text-sm italic">—</span>
                                }
                              </td>
                              <td className="py-4 px-5 border-r border-slate-100 dark:border-slate-800">
                                {getStatusBadge(submission.status)}
                              </td>
                              <td className="py-4 px-5">
                                <div className="flex items-center gap-2">
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="text-blue-500 border-blue-300 hover:bg-blue-50 dark:text-blue-400 dark:border-blue-600 dark:hover:bg-blue-950/30"
                                    onClick={() => handleView(submission)}
                                  >
                                    <Eye className="h-4 w-4 mr-1" /> View
                                  </Button>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="text-emerald-500 border-emerald-300 hover:bg-emerald-50 dark:text-emerald-400 dark:border-emerald-600 dark:hover:bg-emerald-950/30"
                                    onClick={() => handleDownloadSingleForm(submission)}
                                    disabled={downloadingSingleId === submission.id}
                                  >
                                    {downloadingSingleId === submission.id ? (
                                      <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : (
                                      <Download className="h-4 w-4" />
                                    )}
                                  </Button>
                                  {submission.status === 'SUBMITTED' && (
                                    <>
                                      <ApproveFormButton
                                        submissionId={submission.id}
                                        formType={submission.form_type}
                                      />
                                      <RejectFormButton
                                        submissionId={submission.id}
                                        formType={submission.form_type}
                                      />
                                    </>
                                  )}
                                </div>
                              </td>
                            </motion.tr>
                          ))
                        )}
                      </AnimatePresence>
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* Submissions Pagination */}
            {total > ITEMS_PER_PAGE && submissions.length > 0 && (
              <div className="flex items-center justify-between mt-4">
                <p className="text-slate-500 dark:text-slate-400 text-sm">
                  Showing {(page - 1) * ITEMS_PER_PAGE + 1} to {Math.min(page * ITEMS_PER_PAGE, total)} of {total}
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page === 1 || isFetching}
                    onClick={() => setPage(p => p - 1)}
                    className="gap-1 shrink-0"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Previous
                  </Button>
                  <div ref={paginationScrollRef} className="flex items-center gap-1 overflow-x-auto max-w-[250px] md:max-w-[400px] scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700 scrollbar-track-transparent py-1">
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
                      <button
                        key={pageNum}
                        ref={page === pageNum ? activePageBtnRef : undefined}
                        onClick={() => setPage(pageNum)}
                        disabled={isFetching}
                        className={`relative flex-shrink-0 h-9 min-w-[36px] px-2.5 rounded-lg text-sm font-medium transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed ${page === pageNum
                          ? 'text-white dark:text-slate-900'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/50 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800/50'
                          }`}
                      >
                        {page === pageNum && (
                          <motion.div
                            className="absolute inset-0 rounded-lg bg-gradient-to-r from-blue-600 to-blue-600 dark:from-white dark:to-white shadow-md shadow-blue-500/20 dark:shadow-white/10"
                            layoutId="activeFormPage"
                            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                          />
                        )}
                        <span className="relative z-10">{pageNum}</span>
                      </button>
                    ))}
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages || isFetching}
                    onClick={() => setPage(p => p + 1)}
                    className="gap-1 shrink-0"
                  >
                    Next
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}

        {/* Missing Forms Table */}
        {activeTab === 'missing' && (
          <MissingFormsTable
            formType={formType}
            districtId={districtId}
            searchQuery={debouncedSearch}
            completionStatus={completionStatus}
            onTotalChange={handleMissingTotalChange}
            onMissingFormsCountChange={handleMissingFormsCountChange}
          />
        )}
      </div>

      {/* View Form Details Dialog */}
      <Dialog open={viewDialog.open} onOpenChange={(open) => setViewDialog({ ...viewDialog, open })}>
        <DialogContent className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 max-w-6xl w-[95vw] max-h-[90vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle className="text-slate-900 dark:text-white">
              {formTypes.find(f => f.value === viewDialog.formType)?.label || 'Form'} Details
            </DialogTitle>
            <DialogDescription className="text-slate-600 dark:text-slate-400">
              {viewDialog.schoolName} | {formTypes.find(f => f.value === viewDialog.formType)?.label || viewDialog.formType}
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 flex-1 overflow-auto min-h-0">
            {renderViewDialogContent()}
          </div>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              className="text-emerald-600 border-emerald-300 hover:bg-emerald-50 dark:text-emerald-400 dark:border-emerald-600 dark:hover:bg-emerald-900/20"
              onClick={handleDownloadSingleFromDialog}
              disabled={downloadingSingleDialog || viewLoading || !viewData}
            >
              {downloadingSingleDialog ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : (
                <Download className="h-4 w-4 mr-2" />
              )}
              Download XLSX
            </Button>
            <Button variant="outline" onClick={() => setViewDialog({ open: false, schoolId: null, formType: null, schoolName: '' })}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
