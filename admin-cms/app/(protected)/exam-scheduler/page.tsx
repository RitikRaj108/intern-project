'use client';

import { useState, useRef, useEffect, useMemo } from 'react';
import { useQuery, useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { examSchedulerApi, CreateExamSchedulePayload, BulkCreateError } from '@/services/exam-scheduler.service';
import { examCentersApi } from '@/services/exam-center.service';
import { ExamSchedule, ExamCenter } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from '@/components/ui/dialog';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { CalendarClock, Plus, Loader2, Trash2, Pencil, Eye, Upload, X, Search, Check, ChevronsUpDown, AlertCircle, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { showSuccessToast, showErrorToast } from '@/components/ui/custom-toast';
import { motion, AnimatePresence } from 'framer-motion';
import { RefreshTableButton } from '@/components/RefreshTableButton';
import { ClearFiltersButton } from '@/components/ClearFiltersButton';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
    createExamScheduleSchema,
    editExamScheduleSchema,
    type CreateExamScheduleSchema,
    type EditExamScheduleSchema,
    EXAM_CLASSES,
    SUBJECT_CATEGORIES,
    EXAM_TYPES,
} from '@/lib/zod';
import { useGetSubjects } from '@/services/user.service';
import {
    Form,
    FormField,
    FormItem,
    FormLabel,
    FormControl,
    FormMessage,
} from '@/components/ui/form';

// ============================
// SEARCHABLE EXAM CENTER SELECT
// ============================

function SearchableExamCenterSelect({
    value,
    onChange,
    examCenters,
    placeholder = 'Select exam center',
    allowClear = false,
}: {
    value: string;
    onChange: (value: string) => void;
    examCenters: ExamCenter[];
    placeholder?: string;
    allowClear?: boolean;
}) {
    const [open, setOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const containerRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    // Close on outside click
    useEffect(() => {
        const handleClick = (e: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
                setOpen(false);
            }
        };
        if (open) document.addEventListener('mousedown', handleClick);
        return () => document.removeEventListener('mousedown', handleClick);
    }, [open]);

    // Auto-focus search when opened
    useEffect(() => {
        if (open) {
            setTimeout(() => inputRef.current?.focus(), 50);
        }
    }, [open]);

    const filtered = searchQuery
        ? examCenters.filter((c) =>
            (c.school?.name || '').toLowerCase().includes(searchQuery.toLowerCase())
        )
        : examCenters;

    const selectedCenter = examCenters.find((c) => c.id === value);

    return (
        <div className="relative w-80" ref={containerRef}>
            <button
                type="button"
                role="combobox"
                aria-expanded={open}
                onClick={() => { setOpen(!open); setSearchQuery(''); }}
                className={cn(
                    'flex h-10 w-full items-center justify-between rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm ring-offset-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
                    !value && 'text-slate-500'
                )}
            >
                <span className="truncate">
                    {selectedCenter ? (selectedCenter.school?.name || 'Unknown School') : placeholder}
                </span>
                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </button>

            {open && (
                <div className="absolute z-[100] top-full mt-1 w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg">
                    {/* Search input */}
                    <div className="flex items-center border-b border-slate-200 dark:border-slate-700 px-3">
                        <Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
                        <input
                            ref={inputRef}
                            type="text"
                            placeholder="Search school..."
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            className="flex h-9 w-full bg-transparent py-3 text-sm outline-none placeholder:text-slate-400 dark:text-white"
                        />
                    </div>

                    {/* Options */}
                    <div className="max-h-48 overflow-y-auto p-1">
                        {filtered.length === 0 ? (
                            <div className="py-4 text-center text-sm text-slate-400">
                                No exam centers found
                            </div>
                        ) : (
                            <>
                                {allowClear && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            onChange('');
                                            setOpen(false);
                                            setSearchQuery('');
                                        }}
                                        className={cn(
                                            'relative flex w-full cursor-pointer select-none items-center rounded-sm px-2 py-2 text-sm outline-none transition-colors',
                                            !value
                                                ? 'bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400'
                                                : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400'
                                        )}
                                    >
                                        <Check
                                            className={cn(
                                                'mr-2 h-4 w-4',
                                                !value ? 'opacity-100' : 'opacity-0'
                                            )}
                                        />
                                        <span className="italic">All Centers</span>
                                    </button>
                                )}
                                {filtered.map((center) => (
                                    <button
                                        key={center.id}
                                        type="button"
                                        onClick={() => {
                                            onChange(center.id);
                                            setOpen(false);
                                            setSearchQuery('');
                                        }}
                                        className={cn(
                                            'relative flex w-full cursor-pointer select-none items-center rounded-sm px-2 py-2 text-sm outline-none transition-colors',
                                            value === center.id
                                                ? 'bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400'
                                                : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                                        )}
                                    >
                                        <Check
                                            className={cn(
                                                'mr-2 h-4 w-4',
                                                value === center.id ? 'opacity-100' : 'opacity-0'
                                            )}
                                        />
                                        <span className="truncate">{center.school?.name || 'Unknown School'}</span>
                                    </button>
                                ))}
                            </>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

// ============================
// HELPERS
// ============================

function formatExamClass(cls: string): string {
    switch (cls) {
        case 'CLASS_10': return 'Class 10';
        case 'CLASS_12': return 'Class 12';
        default: return cls;
    }
}

function formatSubjectCategory(cat: string): string {
    switch (cat) {
        case 'CORE': return 'Core';
        case 'VOCATIONAL': return 'Vocational';
        default: return cat;
    }
}

function formatExamType(type: string): string {
    switch (type) {
        case 'REGULAR': return 'Regular';
        case 'COMPARTMENTAL': return 'Compartmental';
        default: return type;
    }
}

function formatDate(dateStr: string): string {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });
}

function getExamStatus(dateStr: string): { label: string; className: string } {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const examDate = new Date(dateStr);
    examDate.setHours(0, 0, 0, 0);

    if (examDate.getTime() === today.getTime()) {
        return { label: 'Today', className: 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30' };
    } else if (examDate > today) {
        return { label: 'Upcoming', className: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30' };
    } else {
        return { label: 'Completed', className: 'bg-slate-500/15 text-slate-600 dark:text-slate-400 border-slate-500/30' };
    }
}

// ============================
// TABLE SKELETON
// ============================

function TableSkeleton() {
    return (
        <div>
            <Table>
                <TableHeader>
                    <TableRow className="bg-slate-50 dark:bg-slate-800/50">
                        {['Date', 'Class', 'Subject', 'Subject Type', 'Exam Type', 'Exam Center', 'Timing', 'Status', 'Actions'].map((h) => (
                            <TableHead key={h} className="text-sm font-medium text-slate-600 dark:text-slate-400">{h}</TableHead>
                        ))}
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {[...Array(15)].map((_, i) => (
                        <TableRow key={i}>
                            <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                            <TableCell><Skeleton className="h-4 w-20" /></TableCell>
                            <TableCell><Skeleton className="h-4 w-32" /></TableCell>
                            <TableCell><Skeleton className="h-6 w-24 rounded-full" /></TableCell>
                            <TableCell><Skeleton className="h-6 w-28 rounded-full" /></TableCell>
                            <TableCell><Skeleton className="h-4 w-36" /></TableCell>
                            <TableCell><Skeleton className="h-4 w-28" /></TableCell>
                            <TableCell><Skeleton className="h-6 w-20 rounded-full" /></TableCell>
                            <TableCell><Skeleton className="h-8 w-24" /></TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </div>
    );
}

// ============================
// MAIN PAGE
// ============================

const ITEMS_PER_PAGE = 20;

const tableRowVariants = {
    hidden: { opacity: 0, y: 12 },
    visible: (i: number) => ({
        opacity: 1,
        y: 0,
        transition: { delay: i * 0.03, duration: 0.3, ease: 'easeOut' as const },
    }),
    exit: { opacity: 0, x: -20, transition: { duration: 0.15 } },
};

export default function ExamSchedulerPage() {
    const queryClient = useQueryClient();

    // Filters
    const [dateFilter, setDateFilter] = useState('');
    const [classFilter, setClassFilter] = useState<string>('');
    const [categoryFilter, setCategoryFilter] = useState<string>('');
    const [statusFilter, setStatusFilter] = useState<string>('');
    const [examTypeFilter, setExamTypeFilter] = useState<string>('');
    const [subjectTypeFilter, setSubjectTypeFilter] = useState<string>('');
    const [examCenterFilter, setExamCenterFilter] = useState<string>('');

    // Dialogs
    const [showCreateDialog, setShowCreateDialog] = useState(false);
    const [showEditDialog, setShowEditDialog] = useState(false);
    const [showViewDialog, setShowViewDialog] = useState(false);
    const [showDeleteDialog, setShowDeleteDialog] = useState(false);
    const [showBulkDialog, setShowBulkDialog] = useState(false);
    const [selectedSchedule, setSelectedSchedule] = useState<ExamSchedule | null>(null);

    // Bulk scheduling state
    const [bulkEntries, setBulkEntries] = useState<CreateExamScheduleSchema[]>([]);

    const [bulkErrors, setBulkErrors] = useState<BulkCreateError[]>([]);

    // Compartmental second exam state (for create dialog)
    const [createExam2Subject, setCreateExam2Subject] = useState<string>('');
    const [createExam2Category, setCreateExam2Category] = useState<string>('');
    const [createExam2Class, setCreateExam2Class] = useState<string>('');

    // Inline error for create dialog
    const [createError, setCreateError] = useState<string>('');

    // Compartmental second exam state (for bulk dialog)
    const [bulkExam2Subject, setBulkExam2Subject] = useState<string>('');
    const [bulkExam2Category, setBulkExam2Category] = useState<string>('');
    const [bulkExam2Class, setBulkExam2Class] = useState<string>('');

    // Create form
    const createForm = useForm<CreateExamScheduleSchema>({
        resolver: zodResolver(createExamScheduleSchema),
        defaultValues: {
            exam_date: '',
            class: undefined,
            subject: undefined,
            subject_category: undefined,
            exam_type: 'REGULAR',
            exam_center_id: '',
        },
    });

    // Edit form
    const editForm = useForm<EditExamScheduleSchema>({
        resolver: zodResolver(editExamScheduleSchema),
        defaultValues: {
            exam_date: '',
            class: undefined,
            subject: undefined,
            subject_category: undefined,
            exam_type: 'REGULAR',
            exam_center_id: '',
            exam_start_time: '',
            exam_end_time: '',
        },
    });

    // Bulk add form (single entry to add into bulk list)
    const bulkForm = useForm<CreateExamScheduleSchema>({
        resolver: zodResolver(createExamScheduleSchema),
        defaultValues: {
            exam_date: '',
            class: undefined,
            subject: undefined,
            subject_category: undefined,
            exam_type: 'REGULAR',
            exam_center_id: '',
        },
    });

    // ============================
    // QUERIES
    // ============================

    const {
        data: schedulesInfiniteData,
        isLoading,
        isFetching,
        isFetchingNextPage,
        hasNextPage,
        fetchNextPage,
    } = useInfiniteQuery({
        queryKey: ['exam-schedules', dateFilter, classFilter, categoryFilter, statusFilter, examTypeFilter, subjectTypeFilter, examCenterFilter],
        queryFn: ({ pageParam = 0 }) => examSchedulerApi.getAll({
            date: dateFilter || undefined,
            class: classFilter || undefined,
            category: categoryFilter || undefined,
            exam_type: examTypeFilter || undefined,
            active: statusFilter === 'active' ? true : statusFilter === 'inactive' ? false : undefined,
            exam_center_id: examCenterFilter || undefined,
            limit: ITEMS_PER_PAGE,
            offset: pageParam,
        }),
        getNextPageParam: (lastPage, allPages) => {
            if (!lastPage.hasMore) return undefined;
            const totalLoaded = allPages.reduce((sum, p) => sum + p.data.length, 0);
            return totalLoaded;
        },
        initialPageParam: 0,
    });

    const schedules = useMemo(() => {
        return schedulesInfiniteData?.pages.flatMap(page => page.data) || [];
    }, [schedulesInfiniteData]);

    const totalSchedules = schedulesInfiniteData?.pages[0]?.total || 0;

    // ============================
    // GROUP COMPARTMENTAL PAIRS
    // ============================
    // Merge compartmental exam pairs (same compartmental_group_id) into a single display row
    type DisplaySchedule = ExamSchedule & {
        /** If this is a grouped compartmental pair, the afternoon exam */
        pairedExam?: ExamSchedule;
    };

    const groupedSchedules: DisplaySchedule[] = (() => {
        const grouped: DisplaySchedule[] = [];
        const usedGroupIds = new Set<string>();

        for (const schedule of schedules) {
            const groupId = schedule.compartmental_group_id;
            if (groupId && !usedGroupIds.has(groupId)) {
                usedGroupIds.add(groupId);
                // Find the pair partner
                const pair = schedules.filter(s => s.compartmental_group_id === groupId);
                if (pair.length === 2) {
                    // Sort by start time so morning is first
                    const sorted = [...pair].sort((a, b) => a.exam_start_time.localeCompare(b.exam_start_time));
                    grouped.push({ ...sorted[0], pairedExam: sorted[1] });
                } else {
                    // Orphaned or single — show as-is
                    grouped.push(schedule);
                }
            } else if (!groupId) {
                // Regular exam or old compartmental without group ID
                grouped.push(schedule);
            }
            // else: groupId already processed, skip the second entry
        }
        return grouped;
    })();

    // Fetch active exam centers for the exam center dropdown
    const { data: examCentersData } = useQuery({
        queryKey: ['exam-centers-active'],
        queryFn: () => examCentersApi.getAll({ is_active: true, limit: 500 }),
        staleTime: 0,
        refetchOnMount: 'always',
    });

    const activeExamCenters: ExamCenter[] = examCentersData?.data || [];

    // Fetch subjects from DB
    const { data: subjectNames = [] } = useGetSubjects();

    // ============================
    // MUTATIONS
    // ============================

    // createMutation kept for type compatibility but single creates now go through onCreateSubmit directly

    const updateMutation = useMutation({
        mutationFn: ({ id, data }: { id: string; data: Partial<CreateExamSchedulePayload> }) =>
            examSchedulerApi.update(id, data),
        onSuccess: (res) => {
            queryClient.invalidateQueries({ queryKey: ['exam-schedules'] });
            showSuccessToast(res.message || 'Exam schedule updated successfully');
            setShowEditDialog(false);
            editForm.reset();
            setSelectedSchedule(null);
        },
        onError: (error: any) => {
            const msg = error?.response?.data?.message || 'Failed to update exam schedule';
            showErrorToast(msg);
        },
    });

    const deleteMutation = useMutation({
        mutationFn: (id: string) => examSchedulerApi.delete(id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['exam-schedules'] });
            showSuccessToast('Exam schedule deleted successfully');
            setShowDeleteDialog(false);
            setSelectedSchedule(null);
        },
        onError: (error: any) => {
            const msg = error?.response?.data?.message || 'Failed to delete exam schedule';
            showErrorToast(msg);
        },
    });

    // bulkMutation replaced by per-entry iteration in handleBulkSubmit
    const [isBulkSubmitting, setIsBulkSubmitting] = useState(false);

    // ============================
    // HANDLERS
    // ============================

    const onCreateSubmit = async (data: CreateExamScheduleSchema) => {
        setCreateError('');

        // Frontend duplicate prevention: check if exam center already has exams on this date
        const existingOnDate = schedules.filter(
            (s) => s.exam_center_id === data.exam_center_id
                && new Date(s.exam_date).toISOString().split('T')[0] === data.exam_date
                && s.is_active
        );

        if (data.exam_type === 'REGULAR' && existingOnDate.length > 0) {
            const examList = existingOnDate.map(e => `${e.class.replace('_', ' ')} - ${e.subject}`).join(', ');
            setCreateError(`This exam center already has ${existingOnDate.length} exam(s) scheduled on ${data.exam_date}: ${examList}. Delete existing exams first or choose a different date.`);
            return;
        }

        if (data.exam_type === 'COMPARTMENTAL' && existingOnDate.length >= 2) {
            const examList = existingOnDate.map(e => `${e.class.replace('_', ' ')} - ${e.subject}`).join(', ');
            setCreateError(`This exam center already has ${existingOnDate.length} exams scheduled on ${data.exam_date}: ${examList}. Compartmental exams allow max 2 per day.`);
            return;
        }

        const basePayload: CreateExamSchedulePayload = {
            exam_date: data.exam_date,
            class: data.class,
            subject: data.subject,
            subject_category: data.subject_category,
            exam_type: data.exam_type,
            exam_center_id: data.exam_center_id,
        };

        try {
            if (data.exam_type === 'COMPARTMENTAL') {
                // Validate second exam fields
                if (!createExam2Subject || !createExam2Category || !createExam2Class) {
                    setCreateError('Please fill in Exam 2 class, subject and subject type');
                    return;
                }
                // Use createBulk so the backend properly assigns compartmental_group_id
                const payloads: CreateExamSchedulePayload[] = [
                    basePayload,
                    { ...basePayload, class: createExam2Class as any, subject: createExam2Subject, subject_category: createExam2Category },
                ];
                const result = await examSchedulerApi.createBulk(payloads);
                const { created, errors: serverErrors } = result.data;
                if (serverErrors && serverErrors.length > 0) {
                    setCreateError(serverErrors.map(e => e.message).join('; '));
                    if (created > 0) {
                        showSuccessToast(`${created} exam schedule${created !== 1 ? 's' : ''} created`);
                    }
                    queryClient.invalidateQueries({ queryKey: ['exam-schedules'] });
                    return;
                }
                showSuccessToast(`${created} compartmental exams scheduled successfully`);
            } else {
                // Regular exam: single create
                await examSchedulerApi.create(basePayload);
                showSuccessToast('Exam schedule created successfully');
            }

            queryClient.invalidateQueries({ queryKey: ['exam-schedules'] });
            setShowCreateDialog(false);
            createForm.reset();
            setCreateError('');
            setCreateExam2Subject('');
            setCreateExam2Category('');
            setCreateExam2Class('');
        } catch (error: any) {
            const msg = error?.response?.data?.message || 'Failed to create exam schedule';
            setCreateError(msg);
        }
    };

    const onEditSubmit = (data: EditExamScheduleSchema) => {
        if (!selectedSchedule) return;
        updateMutation.mutate({
            id: selectedSchedule.id,
            data: {
                exam_date: data.exam_date,
                class: data.class,
                subject: data.subject,
                subject_category: data.subject_category,
                exam_type: data.exam_type,
                exam_center_id: data.exam_center_id,
                exam_start_time: data.exam_start_time,
                exam_end_time: data.exam_end_time,
            },
        });
    };

    const handleEditClick = (schedule: ExamSchedule) => {
        setSelectedSchedule(schedule);
        const examDate = new Date(schedule.exam_date).toISOString().split('T')[0];
        editForm.reset({
            exam_date: examDate,
            class: schedule.class as typeof EXAM_CLASSES[number],
            subject: schedule.subject,
            subject_category: schedule.subject_category as typeof SUBJECT_CATEGORIES[number],
            exam_type: (schedule.exam_type || 'REGULAR') as typeof EXAM_TYPES[number],
            exam_center_id: schedule.exam_center_id,
            exam_start_time: schedule.exam_start_time || '',
            exam_end_time: schedule.exam_end_time || '',
        });
        setShowEditDialog(true);
    };

    const handleAddBulkEntry = (data: CreateExamScheduleSchema) => {
        if (data.exam_type === 'COMPARTMENTAL') {
            // Validate second exam fields
            if (!bulkExam2Subject || !bulkExam2Category || !bulkExam2Class) {
                showErrorToast('Please fill in Exam 2 class, subject and subject type');
                return;
            }
            // Check for duplicates for both entries
            const isDuplicate1 = bulkEntries.some(
                (e) => e.exam_date === data.exam_date && e.class === data.class && e.subject === data.subject && e.exam_center_id === data.exam_center_id
            );
            const isDuplicate2 = bulkEntries.some(
                (e) => e.exam_date === data.exam_date && e.class === bulkExam2Class && e.subject === bulkExam2Subject && e.exam_center_id === data.exam_center_id
            );
            if (isDuplicate1 || isDuplicate2) {
                showErrorToast('Duplicate entry — one or both of these exams are already in the list');
                return;
            }
            // Add 2 different entries for the same day
            setBulkEntries((prev) => [
                ...prev,
                { ...data },
                { ...data, class: bulkExam2Class as any, subject: bulkExam2Subject as any, subject_category: bulkExam2Category as any },
            ]);
            // Reset second exam fields
            setBulkExam2Subject('');
            setBulkExam2Category('');
            setBulkExam2Class('');
        } else {
            // Check for duplicate in current bulk list
            const isDuplicate = bulkEntries.some(
                (e) => e.exam_date === data.exam_date && e.class === data.class && e.subject === data.subject && e.exam_center_id === data.exam_center_id
            );
            if (isDuplicate) {
                showErrorToast('Duplicate entry — this exam is already in the list');
                return;
            }
            setBulkEntries((prev) => [...prev, data]);
        }

        // Clear errors when adding new entries
        setBulkErrors([]);

        // Reset the form completely after adding
        bulkForm.reset({
            exam_date: '',
            class: '' as any,
            subject: '' as any,
            subject_category: '' as any,
            exam_type: 'REGULAR',
            exam_center_id: '',
        });
    };

    const handleBulkSubmit = async () => {
        if (bulkEntries.length === 0) {
            showErrorToast('Add at least one exam to the bulk list');
            return;
        }
        setBulkErrors([]);
        setIsBulkSubmitting(true);

        const payloads: CreateExamSchedulePayload[] = bulkEntries.map((e) => ({
            exam_date: e.exam_date,
            class: e.class,
            subject: e.subject,
            subject_category: e.subject_category,
            exam_type: e.exam_type,
            exam_center_id: e.exam_center_id,
        }));

        try {
            const result = await examSchedulerApi.createBulk(payloads);

            queryClient.invalidateQueries({ queryKey: ['exam-schedules'] });
            setIsBulkSubmitting(false);

            const { created, errors: serverErrors } = result.data;

            if (serverErrors && serverErrors.length > 0) {
                setBulkErrors(serverErrors);
                if (created > 0) {
                    showSuccessToast(`Created ${created} schedule${created !== 1 ? 's' : ''}`);
                }
            } else {
                setBulkErrors([]);
                showSuccessToast(`${created} exam schedule${created !== 1 ? 's' : ''} created successfully`);
                setShowCreateDialog(false);
                setShowBulkDialog(false);
                createForm.reset();
                setBulkEntries([]);
            }
        } catch (error: any) {
            setIsBulkSubmitting(false);
            const msg = error?.response?.data?.message || 'Failed to create exam schedules';
            showErrorToast(msg);
        }
    };

    // Update the bulk dialog open handler to reset errors
    const handleOpenBulkDialog = () => {
        setShowBulkDialog(true);
        setBulkEntries([]);
        setBulkErrors([]);

        bulkForm.reset();
    };

    const clearFilters = () => {
        setDateFilter('');
        setClassFilter('');
        setCategoryFilter('');
        setStatusFilter('');
        setExamTypeFilter('');
        setSubjectTypeFilter('');
        setExamCenterFilter('');
    };

    const hasActiveFilters = dateFilter || classFilter || categoryFilter || statusFilter || examTypeFilter || subjectTypeFilter || examCenterFilter;

    // ============================
    // RENDER
    // ============================

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <CalendarClock className="w-7 h-7 text-blue-600" />
                        Exam Scheduler
                    </h1>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                        Schedule and manage exams for classes 10 and 12
                    </p>
                </div>
                <div className="flex items-center gap-3">
                    <RefreshTableButton queryKey={['exam-schedules', dateFilter, classFilter, categoryFilter, statusFilter, examTypeFilter, subjectTypeFilter, examCenterFilter]} isFetching={isFetching} />
                    <motion.div whileHover="hover" whileTap={{ scale: 0.97 }}>
                        <Button
                            onClick={handleOpenBulkDialog}
                            className="gap-2 bg-gradient-to-r from-violet-500 to-purple-600 hover:from-violet-600 hover:to-purple-700 text-white shadow-md shadow-violet-500/25 hover:shadow-lg hover:shadow-violet-500/30 transition-all duration-300 border-0"
                        >
                            <motion.div variants={{ hover: { y: [0, -3, 0], transition: { repeat: Infinity, duration: 0.8 } } }}>
                                <Upload className="w-4 h-4" />
                            </motion.div>
                            Bulk Schedule
                        </Button>
                    </motion.div>
                    <motion.div whileHover="hover" whileTap={{ scale: 0.97 }}>
                        <Button
                            onClick={() => { setShowCreateDialog(true); createForm.reset(); }}
                            className="gap-2 bg-blue-600 hover:bg-blue-700 text-white shadow-md shadow-blue-500/25 hover:shadow-lg hover:shadow-blue-500/30 transition-all duration-300 border-0"
                        >
                            <motion.div variants={{ hover: { rotate: 90, transition: { duration: 0.3 } } }}>
                                <Plus className="w-4 h-4" />
                            </motion.div>
                            Schedule Exam
                        </Button>
                    </motion.div>
                </div>
            </div>

            {/* Filters */}
            <div className="flex flex-wrap items-center gap-3 p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
                <Input
                    type="date"
                    value={dateFilter}
                    onChange={(e) => setDateFilter(e.target.value)}
                    className="w-44"
                    placeholder="Filter by date"
                />
                <Select value={classFilter} onValueChange={setClassFilter}>
                    <SelectTrigger className="w-40">
                        <SelectValue placeholder="All Classes" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="CLASS_10">Class 10</SelectItem>
                        <SelectItem value="CLASS_12">Class 12</SelectItem>
                    </SelectContent>
                </Select>
                <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                    <SelectTrigger className="w-40">
                        <SelectValue placeholder="Subject Type" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="CORE">Core</SelectItem>
                        <SelectItem value="VOCATIONAL">Vocational</SelectItem>
                    </SelectContent>
                </Select>
                <Select value={examTypeFilter} onValueChange={setExamTypeFilter}>
                    <SelectTrigger className="w-44">
                        <SelectValue placeholder="Exam Type" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="REGULAR">Regular</SelectItem>
                        <SelectItem value="COMPARTMENTAL">Compartmental</SelectItem>
                    </SelectContent>
                </Select>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger className="w-36">
                        <SelectValue placeholder="Status" />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="active">Active</SelectItem>
                        <SelectItem value="inactive">Inactive</SelectItem>
                    </SelectContent>
                </Select>
                <SearchableExamCenterSelect
                    value={examCenterFilter}
                    onChange={setExamCenterFilter}
                    examCenters={activeExamCenters}
                    placeholder="Exam Center"
                    allowClear
                />
                <ClearFiltersButton
                    hasActiveFilters={!!hasActiveFilters}
                    onClear={clearFilters}
                />
            </div>

            {/* Table */}
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
                {isLoading ? (
                    <TableSkeleton />
                ) : schedules.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-16 text-slate-500">
                        <CalendarClock className="w-12 h-12 mb-3 text-blue-400/60" />
                        <p className="text-lg font-medium text-slate-700 dark:text-slate-300">No exams scheduled</p>
                        <p className="text-sm mt-1 text-slate-500 dark:text-slate-400">Click &ldquo;Schedule Exam&rdquo; to create a new schedule</p>
                    </div>
                ) : (
                    <div className="relative">
                        {isFetching && !isLoading && !isFetchingNextPage && (
                            <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/60 dark:bg-slate-900/60 z-10 backdrop-blur-[2px]">
                                <Loader2 className="h-10 w-10 animate-spin text-blue-500" />
                                <span className="mt-2 text-sm font-medium text-blue-600 dark:text-blue-400">Refreshing...</span>
                            </div>
                        )}
                        <Table>
                            <TableHeader>
                                <TableRow className="bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-slate-800/80 dark:to-slate-800/50 border-b border-blue-100 dark:border-slate-700">
                                    <TableHead className="text-blue-700 dark:text-blue-400 font-semibold">Date</TableHead>
                                    <TableHead className="text-blue-700 dark:text-blue-400 font-semibold">Class</TableHead>
                                    <TableHead className="text-blue-700 dark:text-blue-400 font-semibold">Subject</TableHead>
                                    <TableHead className="text-blue-700 dark:text-blue-400 font-semibold">Subject Type</TableHead>
                                    <TableHead className="text-blue-700 dark:text-blue-400 font-semibold">Exam Type</TableHead>
                                    <TableHead className="text-blue-700 dark:text-blue-400 font-semibold">Exam Center</TableHead>
                                    <TableHead className="text-blue-700 dark:text-blue-400 font-semibold">Timing</TableHead>
                                    <TableHead className="text-blue-700 dark:text-blue-400 font-semibold">Status</TableHead>
                                    <TableHead className="text-blue-700 dark:text-blue-400 font-semibold">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                <AnimatePresence mode="popLayout">
                                    {groupedSchedules.map((schedule, index) => {
                                        const status = getExamStatus(schedule.exam_date);
                                        const isPair = !!schedule.pairedExam;
                                        return (
                                            <motion.tr
                                                key={schedule.id}
                                                custom={index}
                                                variants={tableRowVariants}
                                                initial="hidden"
                                                animate="visible"
                                                exit="exit"
                                                className="border-b border-slate-100 dark:border-slate-800 hover:bg-blue-50/50 dark:hover:bg-blue-500/5 transition-colors duration-150"
                                            >
                                                <TableCell className="font-medium text-slate-800 dark:text-slate-200">
                                                    {formatDate(schedule.exam_date)}
                                                </TableCell>
                                                <TableCell>
                                                    <Badge className={schedule.class === 'CLASS_10'
                                                        ? 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border-cyan-500/30'
                                                        : 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30'
                                                    }>{formatExamClass(schedule.class)}</Badge>
                                                </TableCell>
                                                <TableCell className="text-slate-700 dark:text-slate-300 font-medium">
                                                    {isPair ? (
                                                        <div className="space-y-1">
                                                            <div className="flex items-center gap-1.5">
                                                                <span className="text-[10px] font-semibold text-purple-500 uppercase">Morning</span>
                                                                <span>{schedule.subject}</span>
                                                            </div>
                                                            <div className="flex items-center gap-1.5">
                                                                <span className="text-[10px] font-semibold text-purple-500 uppercase">Afternoon</span>
                                                                <span>{schedule.pairedExam!.subject}</span>
                                                            </div>
                                                        </div>
                                                    ) : schedule.subject}
                                                </TableCell>
                                                <TableCell>
                                                    {isPair ? (
                                                        <div className="space-y-1">
                                                            <Badge className={schedule.subject_category === 'CORE'
                                                                ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30'
                                                                : 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
                                                            }>
                                                                {formatSubjectCategory(schedule.subject_category)}
                                                            </Badge>
                                                            <Badge className={schedule.pairedExam!.subject_category === 'CORE'
                                                                ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30'
                                                                : 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
                                                            }>
                                                                {formatSubjectCategory(schedule.pairedExam!.subject_category)}
                                                            </Badge>
                                                        </div>
                                                    ) : (
                                                        <Badge className={schedule.subject_category === 'CORE'
                                                            ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30'
                                                            : 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
                                                        }>
                                                            {formatSubjectCategory(schedule.subject_category)}
                                                        </Badge>
                                                    )}
                                                </TableCell>
                                                <TableCell>
                                                    <Badge className={schedule.exam_type === 'COMPARTMENTAL'
                                                        ? 'bg-purple-500/15 text-purple-600 dark:text-purple-400 border-purple-500/30'
                                                        : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                                                    }>
                                                        {formatExamType(schedule.exam_type)}
                                                    </Badge>
                                                </TableCell>
                                                <TableCell className="text-sm text-slate-600 dark:text-slate-400">
                                                    {schedule.exam_center?.school?.name || '—'}
                                                </TableCell>
                                                <TableCell>
                                                    {isPair ? (
                                                        <div className="space-y-0.5">
                                                            <span className="text-sm font-medium text-violet-600 dark:text-violet-400">
                                                                {schedule.exam_start_time} – {schedule.exam_end_time}
                                                            </span>
                                                            <br />
                                                            <span className="text-sm font-medium text-violet-600 dark:text-violet-400">
                                                                {schedule.pairedExam!.exam_start_time} – {schedule.pairedExam!.exam_end_time}
                                                            </span>
                                                        </div>
                                                    ) : (
                                                        <span className="text-sm font-medium text-violet-600 dark:text-violet-400">
                                                            {schedule.exam_start_time} – {schedule.exam_end_time}
                                                        </span>
                                                    )}
                                                </TableCell>
                                                <TableCell>
                                                    <Badge className={status.className}>{status.label}</Badge>
                                                </TableCell>
                                                <TableCell>
                                                    <div className="flex items-center gap-1">
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            onClick={() => { setSelectedSchedule(schedule); setShowViewDialog(true); }}
                                                            className="h-8 w-8 p-0 text-blue-500 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-500/10"
                                                        >
                                                            <Eye className="w-4 h-4" />
                                                        </Button>
                                                        {/* Edit button - commented out, use delete + recreate instead
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            onClick={() => handleEditClick(schedule)}
                                                            className="h-8 w-8 p-0 text-amber-500 hover:text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-500/10"
                                                        >
                                                            <Pencil className="w-4 h-4" />
                                                        </Button>
                                                        */}
                                                        <Button
                                                            variant="ghost"
                                                            size="sm"
                                                            onClick={() => { setSelectedSchedule(schedule); setShowDeleteDialog(true); }}
                                                            className="h-8 w-8 p-0 text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-500/10"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </Button>
                                                    </div>
                                                </TableCell>
                                            </motion.tr>
                                        );
                                    })}
                                </AnimatePresence>
                            </TableBody>
                        </Table>
                    </div>
                )}
                {/* Load More */}
                {(hasNextPage || isFetchingNextPage) && !isLoading && (
                    <div className="flex flex-col items-center gap-3 px-4 py-5 border-t border-blue-100 dark:border-slate-700 bg-gradient-to-r from-blue-50/50 to-indigo-50/50 dark:from-slate-800/20 dark:to-slate-800/10">
                        <motion.div whileHover="hover" whileTap={{ scale: 0.97 }}>
                            <Button
                                onClick={() => fetchNextPage()}
                                disabled={isFetchingNextPage}
                                className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-md shadow-blue-500/25 hover:shadow-lg hover:shadow-blue-500/30 transition-all duration-300 border-0 px-8"
                            >
                                {isFetchingNextPage ? (
                                    <>
                                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                        Loading...
                                    </>
                                ) : (
                                    <>
                                        <motion.div variants={{ hover: { y: [0, 3, 0], transition: { repeat: Infinity, duration: 0.8 } } }}>
                                            <ChevronDown className="h-4 w-4 mr-2" />
                                        </motion.div>
                                        Load More ({totalSchedules - schedules.length} remaining)
                                    </>
                                )}
                            </Button>
                        </motion.div>
                    </div>
                )}
                {/* Summary */}
                {!isLoading && groupedSchedules.length > 0 && (
                    <div className="px-4 py-3 bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-slate-800/30 dark:to-slate-800/20 border-t border-blue-100 dark:border-slate-700 text-sm text-blue-700 dark:text-blue-400 font-medium">
                        Showing {schedules.length} of {totalSchedules} exam{totalSchedules !== 1 ? 's' : ''} scheduled
                    </div>
                )}
            </div>

            {/* ============================
                CREATE DIALOG
            ============================ */}
            <Dialog open={showCreateDialog} onOpenChange={(open) => { setShowCreateDialog(open); if (!open) { setCreateError(''); } }}>
                <DialogContent className={cn('overflow-visible transition-all duration-300 max-h-[90vh] overflow-y-auto', createForm.watch('exam_type') === 'COMPARTMENTAL' ? 'max-w-lg' : 'max-w-md')}>
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <CalendarClock className="w-5 h-5 text-blue-600" />
                            Schedule New Exam
                        </DialogTitle>
                        <DialogDescription>
                            Fill in the details to schedule an exam. Select Compartmental to schedule two exams on the same day.
                        </DialogDescription>
                    </DialogHeader>
                    <Form {...createForm}>
                        <form onSubmit={createForm.handleSubmit(onCreateSubmit)} className="space-y-4">
                            {/* Exam Type Toggle */}
                            <FormField
                                control={createForm.control}
                                name="exam_type"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Exam Type</FormLabel>
                                        <div className="flex gap-2">
                                            {EXAM_TYPES.map((type) => (
                                                <button
                                                    key={type}
                                                    type="button"
                                                    onClick={() => field.onChange(type)}
                                                    className={cn(
                                                        'flex-1 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 border',
                                                        field.value === type
                                                            ? type === 'REGULAR'
                                                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/50 shadow-sm'
                                                                : 'bg-purple-500/15 text-purple-700 dark:text-purple-400 border-purple-500/50 shadow-sm'
                                                            : 'bg-white dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                                                    )}
                                                >
                                                    {formatExamType(type)}
                                                </button>
                                            ))}
                                        </div>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={createForm.control}
                                name="exam_date"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Exam Date</FormLabel>
                                        <FormControl>
                                            <Input type="date" min={new Date().toISOString().split('T')[0]} {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            {/* Regular: class field shown normally */}
                            {createForm.watch('exam_type') !== 'COMPARTMENTAL' && (
                                <FormField
                                    control={createForm.control}
                                    name="class"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Class</FormLabel>
                                            <Select onValueChange={field.onChange} value={field.value}>
                                                <FormControl>
                                                    <SelectTrigger>
                                                        <SelectValue placeholder="Select class" />
                                                    </SelectTrigger>
                                                </FormControl>
                                                <SelectContent>
                                                    <SelectItem value="CLASS_10">Class 10</SelectItem>
                                                    <SelectItem value="CLASS_12">Class 12</SelectItem>
                                                </SelectContent>
                                            </Select>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            )}

                            {/* Regular: subject fields shown normally */}
                            {createForm.watch('exam_type') !== 'COMPARTMENTAL' && (
                                <>
                                    <FormField
                                        control={createForm.control}
                                        name="subject"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>Subject</FormLabel>
                                                <Select onValueChange={field.onChange} value={field.value}>
                                                    <FormControl>
                                                        <SelectTrigger>
                                                            <SelectValue placeholder="Select subject" />
                                                        </SelectTrigger>
                                                    </FormControl>
                                                    <SelectContent>
                                                        {subjectNames.map((subj) => (
                                                            <SelectItem key={subj} value={subj}>{subj}</SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                    <FormField
                                        control={createForm.control}
                                        name="subject_category"
                                        render={({ field }) => (
                                            <FormItem>
                                                //this is a subject type
                                                <FormLabel>Subject Type</FormLabel>
                                                <Select onValueChange={field.onChange} value={field.value}>
                                                    <FormControl>
                                                        <SelectTrigger>
                                                            <SelectValue placeholder="Select type" />
                                                        </SelectTrigger>
                                                    </FormControl>
                                                    <SelectContent>
                                                        <SelectItem value="CORE">Core</SelectItem>
                                                        <SelectItem value="VOCATIONAL">Vocational</SelectItem>
                                                    </SelectContent>
                                                </Select>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                </>
                            )}

                            {/* Compartmental: Exam 1 (Morning) in purple dashed border */}
                            {createForm.watch('exam_type') === 'COMPARTMENTAL' && (
                                <div className="border border-dashed border-purple-300 dark:border-purple-700 rounded-lg p-3 space-y-3">
                                    <p className="text-xs font-semibold text-purple-600 dark:text-purple-400 uppercase tracking-wider">Exam 1 — Morning</p>
                                    <div className="grid grid-cols-2 gap-3">
                                        <FormField
                                            control={createForm.control}
                                            name="class"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>Class</FormLabel>
                                                    <Select onValueChange={field.onChange} value={field.value}>
                                                        <FormControl>
                                                            <SelectTrigger>
                                                                <SelectValue placeholder="Select class" />
                                                            </SelectTrigger>
                                                        </FormControl>
                                                        <SelectContent>
                                                            <SelectItem value="CLASS_10">Class 10</SelectItem>
                                                            <SelectItem value="CLASS_12">Class 12</SelectItem>
                                                        </SelectContent>
                                                    </Select>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                        <FormField
                                            control={createForm.control}
                                            name="subject"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>Subject</FormLabel>
                                                    <Select onValueChange={field.onChange} value={field.value}>
                                                        <FormControl>
                                                            <SelectTrigger>
                                                                <SelectValue placeholder="Select subject" />
                                                            </SelectTrigger>
                                                        </FormControl>
                                                        <SelectContent>
                                                            {subjectNames.map((subj) => (
                                                                <SelectItem key={subj} value={subj}>{subj}</SelectItem>
                                                            ))}
                                                        </SelectContent>
                                                    </Select>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                    </div>
                                    <FormField
                                        control={createForm.control}
                                        name="subject_category"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>Subject Type</FormLabel>
                                                <Select onValueChange={field.onChange} value={field.value}>
                                                    <FormControl>
                                                        <SelectTrigger>
                                                            <SelectValue placeholder="Select type" />
                                                        </SelectTrigger>
                                                    </FormControl>
                                                    <SelectContent>
                                                        <SelectItem value="CORE">Core</SelectItem>
                                                        <SelectItem value="VOCATIONAL">Vocational</SelectItem>
                                                    </SelectContent>
                                                </Select>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                </div>
                            )}

                            {/* Compartmental: Exam 2 (Afternoon) in purple dashed border */}
                            {createForm.watch('exam_type') === 'COMPARTMENTAL' && (
                                <div className="border border-dashed border-purple-300 dark:border-purple-700 rounded-lg p-3 space-y-3">
                                    <p className="text-xs font-semibold text-purple-600 dark:text-purple-400 uppercase tracking-wider">Exam 2 — Afternoon</p>
                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <label className="text-sm font-medium leading-none">Class</label>
                                            <Select onValueChange={setCreateExam2Class} value={createExam2Class}>
                                                <SelectTrigger className="mt-2">
                                                    <SelectValue placeholder="Select class" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="CLASS_10">Class 10</SelectItem>
                                                    <SelectItem value="CLASS_12">Class 12</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <div>
                                            <label className="text-sm font-medium leading-none">Subject</label>
                                            <Select onValueChange={setCreateExam2Subject} value={createExam2Subject}>
                                                <SelectTrigger className="mt-2">
                                                    <SelectValue placeholder="Select subject" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {subjectNames.map((subj) => (
                                                        <SelectItem key={subj} value={subj}>{subj}</SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    </div>
                                    <div>
                                        <label className="text-sm font-medium leading-none">Subject Type</label>
                                        <Select onValueChange={setCreateExam2Category} value={createExam2Category}>
                                            <SelectTrigger className="mt-2">
                                                <SelectValue placeholder="Select type" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="CORE">Core</SelectItem>
                                                <SelectItem value="VOCATIONAL">Vocational</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </div>
                            )}
                            <FormField
                                control={createForm.control}
                                name="exam_center_id"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Exam Center</FormLabel>
                                        <FormControl>
                                            <SearchableExamCenterSelect
                                                value={field.value}
                                                onChange={field.onChange}
                                                examCenters={activeExamCenters}
                                            />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />

                            {/* Inline error from backend */}
                            {createError && (
                                <motion.div
                                    initial={{ opacity: 0, y: -8, scale: 0.95 }}
                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                    transition={{ duration: 0.2, ease: 'easeOut' }}
                                    className="flex items-start gap-2 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-3 text-sm text-red-600 dark:text-red-400"
                                >
                                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                                    <span>{createError}</span>
                                </motion.div>
                            )}


                            <div className="flex justify-end gap-2 pt-2">
                                <Button type="button" variant="outline" onClick={() => setShowCreateDialog(false)} disabled={createForm.formState.isSubmitting}>
                                    Cancel
                                </Button>
                                <Button type="submit" disabled={createForm.formState.isSubmitting} className="bg-blue-600 hover:bg-blue-700">
                                    {createForm.formState.isSubmitting && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
                                    {createForm.formState.isSubmitting ? 'Scheduling...' : 'Schedule'}
                                </Button>
                            </div>
                        </form>
                    </Form>
                </DialogContent>
            </Dialog>

            {/* ============================
                EDIT DIALOG
            ============================ */}
            <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <Pencil className="w-5 h-5 text-amber-600" />
                            Edit Exam Schedule
                        </DialogTitle>
                        <DialogDescription>
                            Update the exam schedule details.
                        </DialogDescription>
                    </DialogHeader>
                    <Form {...editForm}>
                        <form onSubmit={editForm.handleSubmit(onEditSubmit)} className="space-y-4">
                            <FormField
                                control={editForm.control}
                                name="exam_date"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Exam Date</FormLabel>
                                        <FormControl>
                                            <Input type="date" min={new Date().toISOString().split('T')[0]} {...field} />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={editForm.control}
                                name="class"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Class</FormLabel>
                                        <Select onValueChange={field.onChange} value={field.value}>
                                            <FormControl>
                                                <SelectTrigger>
                                                    <SelectValue placeholder="Select class" />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                <SelectItem value="CLASS_10">Class 10</SelectItem>
                                                <SelectItem value="CLASS_12">Class 12</SelectItem>
                                            </SelectContent>
                                        </Select>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={editForm.control}
                                name="subject"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Subject</FormLabel>
                                        <Select onValueChange={field.onChange} value={field.value}>
                                            <FormControl>
                                                <SelectTrigger>
                                                    <SelectValue placeholder="Select subject" />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                {subjectNames.map((subj) => (
                                                    <SelectItem key={subj} value={subj}>{subj}</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={editForm.control}
                                name="subject_category"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Subject Type</FormLabel>
                                        <Select onValueChange={field.onChange} value={field.value}>
                                            <FormControl>
                                                <SelectTrigger>
                                                    <SelectValue placeholder="Select type" />
                                                </SelectTrigger>
                                            </FormControl>
                                            <SelectContent>
                                                <SelectItem value="CORE">Core</SelectItem>
                                                <SelectItem value="VOCATIONAL">Vocational</SelectItem>
                                            </SelectContent>
                                        </Select>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <FormField
                                control={editForm.control}
                                name="exam_center_id"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Exam Center</FormLabel>
                                        <FormControl>
                                            <SearchableExamCenterSelect
                                                value={field.value}
                                                onChange={field.onChange}
                                                examCenters={activeExamCenters}
                                            />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <div className="grid grid-cols-2 gap-3">
                                <FormField
                                    control={editForm.control}
                                    name="exam_start_time"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Start Time</FormLabel>
                                            <FormControl>
                                                <Input type="time" {...field} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                <FormField
                                    control={editForm.control}
                                    name="exam_end_time"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>End Time</FormLabel>
                                            <FormControl>
                                                <Input type="time" {...field} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            </div>
                            <div className="flex justify-end gap-2 pt-2">
                                <Button type="button" variant="outline" onClick={() => setShowEditDialog(false)}>
                                    Cancel
                                </Button>
                                <Button type="submit" disabled={updateMutation.isPending} className="bg-amber-600 hover:bg-amber-700">
                                    {updateMutation.isPending && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
                                    Update
                                </Button>
                            </div>
                        </form>
                    </Form>
                </DialogContent>
            </Dialog>

            {/* ============================
                VIEW DIALOG
            ============================ */}
            <Dialog open={showViewDialog} onOpenChange={setShowViewDialog}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <div className="p-1.5 bg-blue-500/10 rounded-lg">
                                <Eye className="w-5 h-5 text-blue-600" />
                            </div>
                            Exam Schedule Details
                        </DialogTitle>
                    </DialogHeader>
                    {selectedSchedule && (
                        <div className="space-y-4">
                            <div className="grid grid-cols-2 gap-3">
                                <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg p-3">
                                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Date</p>
                                    <p className="font-semibold text-slate-800 dark:text-slate-200">{formatDate(selectedSchedule.exam_date)}</p>
                                </div>
                                <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg p-3">
                                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Class</p>
                                    <p className="font-semibold text-slate-800 dark:text-slate-200">{formatExamClass(selectedSchedule.class)}</p>
                                </div>
                            </div>

                            {/* Exam Type badge */}
                            <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg p-3">
                                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Exam Type</p>
                                <Badge className={selectedSchedule.exam_type === 'COMPARTMENTAL'
                                    ? 'bg-purple-500/15 text-purple-600 dark:text-purple-400 border-purple-500/30'
                                    : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                                }>
                                    {formatExamType(selectedSchedule.exam_type)}
                                </Badge>
                            </div>

                            {/* Compartmental: show both exams, Regular: show single exam */}
                            {(selectedSchedule as any).pairedExam ? (
                                <>
                                    {/* Morning Exam */}
                                    <div className="border border-purple-200 dark:border-purple-800 rounded-lg p-3 space-y-2">
                                        <p className="text-xs font-semibold text-purple-600 dark:text-purple-400 uppercase tracking-wider">Exam 1 — Morning</p>
                                        <div className="grid grid-cols-2 gap-3">
                                            <div>
                                                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-0.5">Subject</p>
                                                <p className="font-semibold text-slate-800 dark:text-slate-200">{selectedSchedule.subject}</p>
                                            </div>
                                            <div>
                                                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-0.5">Subject Type</p>
                                                <Badge className={selectedSchedule.subject_category === 'CORE'
                                                    ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30'
                                                    : 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
                                                }>
                                                    {formatSubjectCategory(selectedSchedule.subject_category)}
                                                </Badge>
                                            </div>
                                            <div>
                                                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-0.5">Timing</p>
                                                <p className="font-semibold text-slate-800 dark:text-slate-200">{selectedSchedule.exam_start_time} – {selectedSchedule.exam_end_time}</p>
                                            </div>
                                        </div>
                                    </div>
                                    {/* Afternoon Exam */}
                                    <div className="border border-purple-200 dark:border-purple-800 rounded-lg p-3 space-y-2">
                                        <p className="text-xs font-semibold text-purple-600 dark:text-purple-400 uppercase tracking-wider">Exam 2 — Afternoon</p>
                                        <div className="grid grid-cols-2 gap-3">
                                            <div>
                                                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-0.5">Subject</p>
                                                <p className="font-semibold text-slate-800 dark:text-slate-200">{(selectedSchedule as any).pairedExam.subject}</p>
                                            </div>
                                            <div>
                                                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-0.5">Subject Type</p>
                                                <Badge className={(selectedSchedule as any).pairedExam.subject_category === 'CORE'
                                                    ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30'
                                                    : 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
                                                }>
                                                    {formatSubjectCategory((selectedSchedule as any).pairedExam.subject_category)}
                                                </Badge>
                                            </div>
                                            <div>
                                                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-0.5">Timing</p>
                                                <p className="font-semibold text-slate-800 dark:text-slate-200">{(selectedSchedule as any).pairedExam.exam_start_time} – {(selectedSchedule as any).pairedExam.exam_end_time}</p>
                                            </div>
                                        </div>
                                    </div>
                                </>
                            ) : (
                                <div className="grid grid-cols-2 gap-3">
                                    <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg p-3">
                                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Subject</p>
                                        <p className="font-semibold text-slate-800 dark:text-slate-200">{selectedSchedule.subject}</p>
                                    </div>
                                    <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg p-3">
                                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Subject Type</p>
                                        <Badge className={selectedSchedule.subject_category === 'CORE'
                                            ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30'
                                            : 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
                                        }>
                                            {formatSubjectCategory(selectedSchedule.subject_category)}
                                        </Badge>
                                    </div>
                                    <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg p-3">
                                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Start Time</p>
                                        <p className="font-semibold text-slate-800 dark:text-slate-200">{selectedSchedule.exam_start_time || 'Default'}</p>
                                    </div>
                                    <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg p-3">
                                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">End Time</p>
                                        <p className="font-semibold text-slate-800 dark:text-slate-200">{selectedSchedule.exam_end_time || 'Default'}</p>
                                    </div>
                                </div>
                            )}

                            {/* Exam Center */}
                            <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg p-3">
                                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Exam Center</p>
                                <p className="font-semibold text-slate-800 dark:text-slate-200">{selectedSchedule.exam_center?.school?.name || '—'}</p>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg p-3">
                                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Status</p>
                                    {(() => {
                                        const s = getExamStatus(selectedSchedule.exam_date);
                                        return <Badge className={s.className}>{s.label}</Badge>;
                                    })()}
                                </div>
                                <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg p-3">
                                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">Active</p>
                                    <Badge className={selectedSchedule.is_active
                                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                                        : 'bg-slate-500/15 text-slate-600 dark:text-slate-400 border-slate-500/30'
                                    }>
                                        {selectedSchedule.is_active ? 'Yes' : 'No'}
                                    </Badge>
                                </div>
                            </div>
                            <div className="text-xs text-slate-400 pt-1">
                                Created: {new Date(selectedSchedule.created_at).toLocaleString('en-IN')}
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>

            {/* ============================
                DELETE DIALOG
            ============================ */}
            <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
                <DialogContent className="max-w-sm">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-red-600">
                            <Trash2 className="w-5 h-5" />
                            Delete Exam Schedule
                        </DialogTitle>
                        <DialogDescription>
                            {(selectedSchedule as any)?.pairedExam
                                ? 'Are you sure you want to delete this compartmental exam pair? Both morning and afternoon exams will be removed. This action cannot be undone.'
                                : 'Are you sure you want to delete this exam schedule? This action cannot be undone.'}
                        </DialogDescription>
                    </DialogHeader>
                    {selectedSchedule && (
                        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-3 text-sm">
                            <p><strong>{formatDate(selectedSchedule.exam_date)}</strong> — {formatExamClass(selectedSchedule.class)}</p>
                            {(selectedSchedule as any).pairedExam ? (
                                <>
                                    <p className="mt-1"><span className="text-[10px] font-semibold text-purple-500 uppercase">Morning</span> {selectedSchedule.subject} ({formatSubjectCategory(selectedSchedule.subject_category)})</p>
                                    <p><span className="text-[10px] font-semibold text-purple-500 uppercase">Afternoon</span> {(selectedSchedule as any).pairedExam.subject} ({formatSubjectCategory((selectedSchedule as any).pairedExam.subject_category)})</p>
                                </>
                            ) : (
                                <p>{selectedSchedule.subject} ({formatSubjectCategory(selectedSchedule.subject_category)})</p>
                            )}
                        </div>
                    )}
                    <div className="flex justify-end gap-2">
                        <Button variant="outline" onClick={() => setShowDeleteDialog(false)}>
                            Cancel
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={() => selectedSchedule && deleteMutation.mutate(selectedSchedule.id)}
                            disabled={deleteMutation.isPending}
                        >
                            {deleteMutation.isPending && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
                            Delete
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>

            {/* ============================
                BULK SCHEDULING DIALOG
            ============================ */}
            <Dialog open={showBulkDialog} onOpenChange={(open) => { setShowBulkDialog(open); if (!open) { setBulkErrors([]); } }}>
                <DialogContent className="max-w-4xl max-h-[85vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <Upload className="w-5 h-5 text-blue-600" />
                            Bulk Schedule Exams
                        </DialogTitle>
                        <DialogDescription>
                            Add multiple exam schedules at once. Build your list below and submit all at once.
                        </DialogDescription>
                    </DialogHeader>

                    {/* Add entry form */}
                    <Form {...bulkForm}>
                        <form onSubmit={bulkForm.handleSubmit(handleAddBulkEntry)} className="space-y-3 border border-slate-200 dark:border-slate-700 rounded-lg p-4">
                            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">Add Exam Entry</p>
                            {/* Exam Type Toggle */}
                            <FormField
                                control={bulkForm.control}
                                name="exam_type"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Exam Type</FormLabel>
                                        <div className="flex gap-2">
                                            {EXAM_TYPES.map((type) => (
                                                <button
                                                    key={type}
                                                    type="button"
                                                    onClick={() => field.onChange(type)}
                                                    className={cn(
                                                        'flex-1 px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 border',
                                                        field.value === type
                                                            ? type === 'REGULAR'
                                                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/50 shadow-sm'
                                                                : 'bg-purple-500/15 text-purple-700 dark:text-purple-400 border-purple-500/50 shadow-sm'
                                                            : 'bg-white dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                                                    )}
                                                >
                                                    {formatExamType(type)}
                                                </button>
                                            ))}
                                        </div>
                                        {field.value === 'COMPARTMENTAL' && (
                                            <p className="text-xs text-purple-600 dark:text-purple-400 mt-1">
                                                Two exams (morning + afternoon) will be added for the same day.
                                            </p>
                                        )}
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <div className="grid grid-cols-2 gap-3">
                                <FormField
                                    control={bulkForm.control}
                                    name="exam_date"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Date</FormLabel>
                                            <FormControl>
                                                <Input type="date" min={new Date().toISOString().split('T')[0]} {...field} />
                                            </FormControl>
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                                {/* Regular: class in grid */}
                                {bulkForm.watch('exam_type') !== 'COMPARTMENTAL' && (
                                    <FormField
                                        control={bulkForm.control}
                                        name="class"
                                        render={({ field }) => (
                                            <FormItem>
                                                <FormLabel>Class</FormLabel>
                                                <Select onValueChange={field.onChange} value={field.value}>
                                                    <FormControl>
                                                        <SelectTrigger>
                                                            <SelectValue placeholder="Select" />
                                                        </SelectTrigger>
                                                    </FormControl>
                                                    <SelectContent>
                                                        <SelectItem value="CLASS_10">Class 10</SelectItem>
                                                        <SelectItem value="CLASS_12">Class 12</SelectItem>
                                                    </SelectContent>
                                                </Select>
                                                <FormMessage />
                                            </FormItem>
                                        )}
                                    />
                                )}
                                {/* Regular: subject fields in grid */}
                                {bulkForm.watch('exam_type') !== 'COMPARTMENTAL' && (
                                    <>
                                        <FormField
                                            control={bulkForm.control}
                                            name="subject"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>Subject</FormLabel>
                                                    <Select onValueChange={field.onChange} value={field.value}>
                                                        <FormControl>
                                                            <SelectTrigger>
                                                                <SelectValue placeholder="Select subject" />
                                                            </SelectTrigger>
                                                        </FormControl>
                                                        <SelectContent>
                                                            {subjectNames.map((subj) => (
                                                                <SelectItem key={subj} value={subj}>{subj}</SelectItem>
                                                            ))}
                                                        </SelectContent>
                                                    </Select>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                        <FormField
                                            control={bulkForm.control}
                                            name="subject_category"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>Subject Type</FormLabel>
                                                    <Select onValueChange={field.onChange} value={field.value}>
                                                        <FormControl>
                                                            <SelectTrigger>
                                                                <SelectValue placeholder="Select" />
                                                            </SelectTrigger>
                                                        </FormControl>
                                                        <SelectContent>
                                                            <SelectItem value="CORE">Core</SelectItem>
                                                            <SelectItem value="VOCATIONAL">Vocational</SelectItem>
                                                        </SelectContent>
                                                    </Select>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                    </>
                                )}
                            </div>

                            {/* Compartmental: Exam 1 (Morning) in purple dashed border */}
                            {bulkForm.watch('exam_type') === 'COMPARTMENTAL' && (
                                <div className="border border-dashed border-purple-300 dark:border-purple-700 rounded-lg p-3 space-y-3">
                                    <p className="text-xs font-semibold text-purple-600 dark:text-purple-400 uppercase tracking-wider">Exam 1 — Morning</p>
                                    <div className="grid grid-cols-2 gap-3">
                                        <FormField
                                            control={bulkForm.control}
                                            name="class"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>Class</FormLabel>
                                                    <Select onValueChange={field.onChange} value={field.value}>
                                                        <FormControl>
                                                            <SelectTrigger>
                                                                <SelectValue placeholder="Select" />
                                                            </SelectTrigger>
                                                        </FormControl>
                                                        <SelectContent>
                                                            <SelectItem value="CLASS_10">Class 10</SelectItem>
                                                            <SelectItem value="CLASS_12">Class 12</SelectItem>
                                                        </SelectContent>
                                                    </Select>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                        <FormField
                                            control={bulkForm.control}
                                            name="subject"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>Subject</FormLabel>
                                                    <Select onValueChange={field.onChange} value={field.value}>
                                                        <FormControl>
                                                            <SelectTrigger>
                                                                <SelectValue placeholder="Select subject" />
                                                            </SelectTrigger>
                                                        </FormControl>
                                                        <SelectContent>
                                                            {subjectNames.map((subj) => (
                                                                <SelectItem key={subj} value={subj}>{subj}</SelectItem>
                                                            ))}
                                                        </SelectContent>
                                                    </Select>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                        <FormField
                                            control={bulkForm.control}
                                            name="subject_category"
                                            render={({ field }) => (
                                                <FormItem>
                                                    <FormLabel>Subject Type</FormLabel>
                                                    <Select onValueChange={field.onChange} value={field.value}>
                                                        <FormControl>
                                                            <SelectTrigger>
                                                                <SelectValue placeholder="Select" />
                                                            </SelectTrigger>
                                                        </FormControl>
                                                        <SelectContent>
                                                            <SelectItem value="CORE">Core</SelectItem>
                                                            <SelectItem value="VOCATIONAL">Vocational</SelectItem>
                                                        </SelectContent>
                                                    </Select>
                                                    <FormMessage />
                                                </FormItem>
                                            )}
                                        />
                                    </div>
                                </div>
                            )}

                            {/* Compartmental: Exam 2 (Afternoon) in purple dashed border */}
                            {bulkForm.watch('exam_type') === 'COMPARTMENTAL' && (
                                <div className="border border-dashed border-purple-300 dark:border-purple-700 rounded-lg p-3 space-y-3">
                                    <p className="text-xs font-semibold text-purple-600 dark:text-purple-400 uppercase tracking-wider">Exam 2 — Afternoon</p>
                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <label className="text-sm font-medium leading-none">Class</label>
                                            <Select onValueChange={setBulkExam2Class} value={bulkExam2Class}>
                                                <SelectTrigger className="mt-2">
                                                    <SelectValue placeholder="Select class" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="CLASS_10">Class 10</SelectItem>
                                                    <SelectItem value="CLASS_12">Class 12</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <div>
                                            <label className="text-sm font-medium leading-none">Subject</label>
                                            <Select onValueChange={setBulkExam2Subject} value={bulkExam2Subject}>
                                                <SelectTrigger className="mt-2">
                                                    <SelectValue placeholder="Select subject" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {subjectNames.map((subj) => (
                                                        <SelectItem key={subj} value={subj}>{subj}</SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <div>
                                            <label className="text-sm font-medium leading-none">Subject Type</label>
                                            <Select onValueChange={setBulkExam2Category} value={bulkExam2Category}>
                                                <SelectTrigger className="mt-2">
                                                    <SelectValue placeholder="Select" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="CORE">Core</SelectItem>
                                                    <SelectItem value="VOCATIONAL">Vocational</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    </div>
                                </div>
                            )}

                            <FormField
                                control={bulkForm.control}
                                name="exam_center_id"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Exam Center</FormLabel>
                                        <FormControl>
                                            <SearchableExamCenterSelect
                                                value={field.value}
                                                onChange={field.onChange}
                                                examCenters={activeExamCenters}
                                            />
                                        </FormControl>
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                            <div className="flex justify-end">
                                <Button type="submit" size="sm" variant="outline" className="gap-1">
                                    <Plus className="w-4 h-4" />
                                    Add to List
                                </Button>
                            </div>
                        </form>
                    </Form>

                    {/* Bulk entries list */}
                    {bulkEntries.length > 0 && (() => {
                        // Group compartmental entries together for display
                        type BulkDisplayEntry = CreateExamScheduleSchema & { pairedEntry?: CreateExamScheduleSchema; originalIndices: number[] };
                        const displayEntries: BulkDisplayEntry[] = [];
                        const used = new Set<number>();

                        for (let i = 0; i < bulkEntries.length; i++) {
                            if (used.has(i)) continue;
                            const entry = bulkEntries[i];
                            if (entry.exam_type === 'COMPARTMENTAL') {
                                // Find the pair: same date, same center, compartmental, not yet used
                                const pairIdx = bulkEntries.findIndex(
                                    (e, j) => j > i && !used.has(j)
                                        && e.exam_type === 'COMPARTMENTAL'
                                        && e.exam_date === entry.exam_date
                                        && e.exam_center_id === entry.exam_center_id
                                );
                                if (pairIdx !== -1) {
                                    used.add(i);
                                    used.add(pairIdx);
                                    displayEntries.push({ ...entry, pairedEntry: bulkEntries[pairIdx], originalIndices: [i, pairIdx] });
                                } else {
                                    used.add(i);
                                    displayEntries.push({ ...entry, originalIndices: [i] });
                                }
                            } else {
                                used.add(i);
                                displayEntries.push({ ...entry, originalIndices: [i] });
                            }
                        }

                        return (
                            <div className="space-y-2">
                                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                                    Entries to Schedule ({bulkEntries.length})
                                </p>
                                <div className="border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden max-h-[250px] overflow-y-auto">
                                    <Table>
                                        <TableHeader className="sticky top-0 z-10">
                                            <TableRow className="bg-slate-50 dark:bg-slate-800/50">
                                                <TableHead className="text-xs">Date</TableHead>
                                                <TableHead className="text-xs">Class</TableHead>
                                                <TableHead className="text-xs">Subject</TableHead>
                                                <TableHead className="text-xs">Subject Type</TableHead>
                                                <TableHead className="text-xs">Exam Type</TableHead>
                                                <TableHead className="text-xs">Exam Center</TableHead>
                                                <TableHead className="text-xs w-10"></TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            <AnimatePresence initial={false}>
                                                {displayEntries.map((entry, idx) => {
                                                    const isPair = !!entry.pairedEntry;
                                                    return (
                                                        <motion.tr
                                                            key={`bulk-${entry.exam_date}-${entry.subject}-${idx}`}
                                                            initial={{ opacity: 0, y: -10, height: 0 }}
                                                            animate={{ opacity: 1, y: 0, height: 'auto' }}
                                                            exit={{ opacity: 0, x: -20, height: 0 }}
                                                            transition={{ duration: 0.25, ease: 'easeOut' }}
                                                            className="border-b border-slate-100 dark:border-slate-800"
                                                        >
                                                            <TableCell className="text-sm">{entry.exam_date}</TableCell>
                                                            <TableCell className="text-sm">
                                                                {isPair ? (
                                                                    <div className="space-y-1">
                                                                        <div>{formatExamClass(entry.class)}</div>
                                                                        <div>{formatExamClass(entry.pairedEntry!.class)}</div>
                                                                    </div>
                                                                ) : formatExamClass(entry.class)}
                                                            </TableCell>
                                                            <TableCell className="text-sm">
                                                                {isPair ? (
                                                                    <div className="space-y-1">
                                                                        <div className="flex items-center gap-1.5">
                                                                            <span className="text-[10px] font-semibold text-purple-500 uppercase">AM</span>
                                                                            <span>{entry.subject}</span>
                                                                        </div>
                                                                        <div className="flex items-center gap-1.5">
                                                                            <span className="text-[10px] font-semibold text-purple-500 uppercase">PM</span>
                                                                            <span>{entry.pairedEntry!.subject}</span>
                                                                        </div>
                                                                    </div>
                                                                ) : entry.subject}
                                                            </TableCell>
                                                            <TableCell>
                                                                {isPair ? (
                                                                    <div className="space-y-1">
                                                                        <Badge variant={entry.subject_category === 'CORE' ? 'default' : 'secondary'} className="text-xs">
                                                                            {formatSubjectCategory(entry.subject_category)}
                                                                        </Badge>
                                                                        <Badge variant={entry.pairedEntry!.subject_category === 'CORE' ? 'default' : 'secondary'} className="text-xs">
                                                                            {formatSubjectCategory(entry.pairedEntry!.subject_category)}
                                                                        </Badge>
                                                                    </div>
                                                                ) : (
                                                                    <Badge variant={entry.subject_category === 'CORE' ? 'default' : 'secondary'} className="text-xs">
                                                                        {formatSubjectCategory(entry.subject_category)}
                                                                    </Badge>
                                                                )}
                                                            </TableCell>
                                                            <TableCell>
                                                                <Badge className={entry.exam_type === 'COMPARTMENTAL'
                                                                    ? 'bg-purple-500/15 text-purple-600 dark:text-purple-400 border-purple-500/30 text-xs'
                                                                    : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 text-xs'
                                                                }>
                                                                    {formatExamType(entry.exam_type)}
                                                                </Badge>
                                                            </TableCell>
                                                            <TableCell className="text-sm text-slate-600 dark:text-slate-400">
                                                                {activeExamCenters.find((c) => c.id === entry.exam_center_id)?.school?.name || '—'}
                                                            </TableCell>
                                                            <TableCell>
                                                                <Button
                                                                    variant="ghost"
                                                                    size="sm"
                                                                    onClick={() => {
                                                                        // Remove all original indices (removes both entries for compartmental pairs)
                                                                        setBulkEntries((prev) => prev.filter((_, i) => !entry.originalIndices.includes(i)));
                                                                    }}
                                                                    className="h-7 w-7 p-0 text-red-500 hover:text-red-700"
                                                                >
                                                                    <X className="w-4 h-4" />
                                                                </Button>
                                                            </TableCell>
                                                        </motion.tr>
                                                    );
                                                })}
                                            </AnimatePresence>
                                        </TableBody>
                                    </Table>
                                </div>

                                {/* Error box below entries table */}
                                {bulkErrors.length > 0 && (
                                    <motion.div
                                        initial={{ opacity: 0, y: -8, scale: 0.95 }}
                                        animate={{ opacity: 1, y: 0, scale: 1 }}
                                        transition={{ duration: 0.25, ease: 'easeOut' }}
                                        className="border border-red-200 dark:border-red-800 rounded-lg overflow-hidden"
                                    >
                                        <div className="flex items-center gap-2 bg-red-100 dark:bg-red-900/30 px-3 py-2 border-b border-red-200 dark:border-red-800">
                                            <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                                            <span className="text-sm font-semibold text-red-700 dark:text-red-400">
                                                {bulkErrors.length} Error{bulkErrors.length !== 1 ? 's' : ''} Occurred
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => setBulkErrors([])}
                                                className="ml-auto text-red-400 hover:text-red-600 transition-colors"
                                            >
                                                <X className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                        <div className="bg-red-50 dark:bg-red-900/15 divide-y divide-red-100 dark:divide-red-800/50 max-h-[180px] overflow-y-auto">
                                            {bulkErrors.map((err, i) => (
                                                <div key={i} className="flex items-start gap-2 px-3 py-2 text-sm">
                                                    <span className="text-red-500 font-mono text-xs mt-0.5 shrink-0">
                                                        {err.subject ? `${formatExamClass(err.class)} — ${err.subject}` : 'Error'}
                                                    </span>
                                                    <span className="text-red-600 dark:text-red-400">{err.message}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </motion.div>
                                )}
                            </div>
                        );
                    })()}

                    {/* Indeterminate progress bar while submitting */}
                    {isBulkSubmitting && (
                        <motion.div
                            initial={{ opacity: 0, y: -4 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="relative overflow-hidden bg-blue-50 dark:bg-blue-900/20 rounded-lg p-4 border border-blue-200 dark:border-blue-800"
                        >
                            {/* Shimmer overlay */}
                            <motion.div
                                className="absolute inset-0 bg-gradient-to-r from-transparent via-blue-200/30 dark:via-blue-400/10 to-transparent"
                                animate={{ x: ['-100%', '100%'] }}
                                transition={{ repeat: Infinity, duration: 1.8, ease: 'easeInOut' }}
                            />
                            <div className="relative flex items-center gap-2 text-sm">
                                <Loader2 className="w-4 h-4 animate-spin text-blue-600 dark:text-blue-400" />
                                <span className="text-blue-700 dark:text-blue-300 font-medium">
                                    Scheduling exams...
                                </span>
                            </div>
                            <div className="relative h-2 bg-blue-200 dark:bg-blue-800 rounded-full overflow-hidden mt-3">
                                <motion.div
                                    className="h-full w-1/3 bg-gradient-to-r from-blue-500 to-indigo-500 rounded-full"
                                    animate={{ x: ['-100%', '300%'] }}
                                    transition={{ repeat: Infinity, duration: 1.2, ease: 'easeInOut' }}
                                />
                            </div>
                        </motion.div>
                    )}

                    {/* Standalone error box — shown even after entries are submitted/cleared */}
                    {bulkErrors.length > 0 && bulkEntries.length === 0 && (
                        <motion.div
                            initial={{ opacity: 0, y: -8, scale: 0.95 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            transition={{ duration: 0.25, ease: 'easeOut' }}
                            className="border border-red-200 dark:border-red-800 rounded-lg overflow-hidden"
                        >
                            <div className="flex items-center gap-2 bg-red-100 dark:bg-red-900/30 px-3 py-2 border-b border-red-200 dark:border-red-800">
                                <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                                <span className="text-sm font-semibold text-red-700 dark:text-red-400">
                                    {bulkErrors.length} Error{bulkErrors.length !== 1 ? 's' : ''} Occurred
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setBulkErrors([])}
                                    className="ml-auto text-red-400 hover:text-red-600 transition-colors"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            </div>
                            <div className="bg-red-50 dark:bg-red-900/15 divide-y divide-red-100 dark:divide-red-800/50 max-h-[180px] overflow-y-auto">
                                {bulkErrors.map((err, i) => (
                                    <div key={i} className="flex items-start gap-2 px-3 py-2 text-sm">
                                        <span className="text-red-500 font-mono text-xs mt-0.5 shrink-0">
                                            {err.subject ? `${formatExamClass(err.class)} — ${err.subject}` : 'Error'}
                                        </span>
                                        <span className="text-red-600 dark:text-red-400">{err.message}</span>
                                    </div>
                                ))}
                            </div>
                        </motion.div>
                    )}

                    <div className="flex justify-end gap-2 pt-2">
                        <Button variant="outline" onClick={() => setShowBulkDialog(false)} disabled={isBulkSubmitting}>
                            Cancel
                        </Button>
                        <Button
                            onClick={handleBulkSubmit}
                            disabled={bulkEntries.length === 0 || isBulkSubmitting}
                            className="bg-blue-600 hover:bg-blue-700 gap-2"
                        >
                            {isBulkSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                            Schedule {bulkEntries.length} Exam{bulkEntries.length !== 1 ? 's' : ''}
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div >
    );
}
