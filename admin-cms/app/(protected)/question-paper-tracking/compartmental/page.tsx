'use client';

import { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useDebounceValue } from 'usehooks-ts';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { MapPin, Clock, CheckCircle, XCircle, Loader2, Download, X, ZoomIn, ExternalLink, Camera, Building2, Users, ImageIcon, ArrowLeft, Timer, Search, ChevronDown, RefreshCw } from 'lucide-react';
import { examTrackerApi } from '@/services/api';
import { ExamTrackerEvent, ExamTrackerEventType, QPTGroupedResponse, SchoolRow } from '@/types';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'framer-motion';

// QPT tracking steps aligned with mobile app
const trackingSteps = [
  { key: ExamTrackerEventType.TREASURY_ARRIVAL, label: 'Treasury / Bank', icon: '🏦' },
  { key: ExamTrackerEventType.CUSTODIAN_HANDOVER, label: 'Custodian Handover', icon: '🤝' },
  { key: ExamTrackerEventType.OPENING_MORNING, label: 'Opening (AM)', icon: '📦' },
  { key: ExamTrackerEventType.OPENING_AFTERNOON, label: 'Opening (PM)', icon: '🌅' },
  { key: ExamTrackerEventType.PACKING_MORNING, label: 'Packing', icon: '📦' },
  { key: ExamTrackerEventType.DELIVERY_MORNING, label: 'Delivery', icon: '📮' },
];

const PAGE_SIZE = 20;

/* ── Skeleton for QPT table ──────────────────────────────── */
function QPTTableSkeleton() {
  return (
    <div className="space-y-0">
      {Array.from({ length: 8 }).map((_, i) => (
        <div
          key={i}
          className="flex items-center gap-3 px-5 py-4 border-b border-slate-100 dark:border-slate-800/50 animate-pulse"
          style={{ animationDelay: `${i * 80}ms` }}
        >
          <Skeleton className="h-7 w-7 rounded-lg" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-4 w-40 rounded-md" />
            <Skeleton className="h-3 w-24 rounded-md" />
          </div>
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-28 rounded-md" />
            <Skeleton className="h-3 w-20 rounded-md" />
          </div>
          <div className="w-32">
            <Skeleton className="h-2.5 w-full rounded-full" />
            <Skeleton className="h-3 w-16 rounded-md mt-1.5" />
          </div>
          {Array.from({ length: 5 }).map((_, j) => (
            <div key={j} className="w-16 flex flex-col items-center gap-1.5">
              <Skeleton className="h-16 w-16 rounded-xl" />
              <Skeleton className="h-3 w-10 rounded-md" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

const tableRowVariants = {
  hidden: { opacity: 0, y: 8 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: Math.min(i * 0.025, 0.5), duration: 0.3, ease: 'easeOut' as const },
  }),
};

export default function CompartmentalExamsPage() {
  const [selectedDate, setSelectedDate] = useState(() => {
    const today = new Date();
    return today.toISOString().split('T')[0];
  });
  const [filter, setFilter] = useState<'all' | 'pending' | 'completed'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useDebounceValue('', 500);
  const [selectedEvent, setSelectedEvent] = useState<ExamTrackerEvent | null>(null);
  const [downloading, setDownloading] = useState(false);

  const hasLoadedOnce = useRef(false);
  const loadMoreRef = useRef<HTMLDivElement>(null);

  // Fetch with useInfiniteQuery
  const {
    data,
    isLoading,
    isFetching,
    isFetchingNextPage,
    error,
    hasNextPage,
    fetchNextPage,
    refetch,
  } = useInfiniteQuery<QPTGroupedResponse>({
    queryKey: ['qpt-compartmental', selectedDate, filter, debouncedSearch],
    queryFn: ({ pageParam = 0 }) =>
      examTrackerApi.getAllGrouped({
        date: selectedDate,
        status: filter,
        search: debouncedSearch || undefined,
        totalSteps: trackingSteps.length,
        limit: PAGE_SIZE,
        offset: pageParam as number,
        eventTypes: trackingSteps.map(s => s.key),
        examType: 'COMPARTMENTAL',
      }),
    getNextPageParam: (lastPage, allPages) => {
      if (!lastPage.hasMore) return undefined;
      return allPages.length * PAGE_SIZE;
    },
    initialPageParam: 0,
    placeholderData: (prev) => prev,
  });

  // Flatten all pages into a single array of school rows
  const allRows = useMemo(() => {
    return data?.pages.flatMap((page) => page.data) ?? [];
  }, [data]);

  // Stats from the first page (they contain totals)
  const totalCenters = data?.pages[0]?.total ?? 0;
  const completedCenters = data?.pages[0]?.totalCompleted ?? 0;
  const totalEventsSubmitted = data?.pages[0]?.totalEventsSubmitted ?? 0;

  useEffect(() => {
    if (allRows.length > 0 || (!isLoading && data)) {
      hasLoadedOnce.current = true;
    }
  }, [allRows.length, isLoading, data]);

  // Auto-fetch on scroll (Intersection Observer)
  useEffect(() => {
    const el = loadMoreRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasNextPage && !isFetchingNextPage) {
          fetchNextPage();
        }
      },
      { threshold: 0.1, rootMargin: '200px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const handleLoadMore = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  };

  const getProgress = (row: SchoolRow): number => {
    return Math.round((row.completedCount / trackingSteps.length) * 100);
  };

  const handleDownload = async () => {
    if (allRows.length === 0) {
      toast.error('No data to download');
      return;
    }
    setDownloading(true);
    try {
      const headers = ['Sl.', 'Exam Center', 'Reg Code', 'Superintendent', 'Phone', 'Progress', ...trackingSteps.map(s => s.label), ...trackingSteps.map(s => `${s.label} Time`), 'Status'];
      const rows = allRows.map((row, index) => {
        const stepStatuses = trackingSteps.map(step => row.events[step.key] ? 'Done' : 'Pending');
        const stepTimes = trackingSteps.map(step => {
          const evt = row.events[step.key];
          return evt ? formatTime(evt.submitted_at) : '-';
        });
        const isComplete = row.completedCount >= trackingSteps.length;
        return [
          index + 1,
          `"${row.schoolName}"`,
          row.registrationCode,
          row.superintendent?.name || 'N/A',
          row.superintendent?.phone || 'N/A',
          `${getProgress(row)}%`,
          ...stepStatuses,
          ...stepTimes,
          isComplete ? 'COMPLETED' : 'IN_PROGRESS',
        ];
      });

      const csvContent = [headers, ...rows].map(row => row.join(',')).join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `qpt-compartmental-${selectedDate}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success('Downloaded successfully!');
    } catch (err) {
      console.error('Download failed:', err);
      toast.error('Failed to download');
    } finally {
      setDownloading(false);
    }
  };

  const getImageUrl = (imageUrl: string) => {
    if (imageUrl.startsWith('http')) return imageUrl;
    return `${process.env.NEXT_PUBLIC_API_BASE_URL?.replace('/api', '')}${imageUrl}`;
  };

  return (
    <motion.div
      className="space-y-6"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: 'easeOut' }}
    >
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <motion.div
            className="p-2.5 bg-linear-to-br from-amber-500 to-orange-600 rounded-xl shadow-lg shadow-amber-500/20"
            whileHover={{ scale: 1.05, rotate: 3 }}
            whileTap={{ scale: 0.95 }}
          >
            <Camera className="h-5 w-5 text-white" />
          </motion.div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Question Paper Tracking</h1>
            <p className="text-sm text-amber-600 dark:text-amber-400 mt-0.5 font-medium">
              Compartmental Examinations
              {totalCenters > 0 && (
                <span className="ml-2 inline-flex items-center rounded-full bg-amber-100 dark:bg-amber-900/30 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:text-amber-300">
                  {totalCenters} centers
                </span>
              )}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }}>
            <Button
              onClick={() => refetch()}
              disabled={isFetching}
              className="gap-2 border border-blue-500 text-blue-600 bg-white hover:bg-blue-50 dark:bg-transparent dark:hover:bg-blue-950/30 dark:text-blue-400 dark:border-blue-400 shadow-sm transition-all duration-300 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${isFetching && !isFetchingNextPage ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </motion.div>
          <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }}>
            <Button
              onClick={handleDownload}
              disabled={downloading || allRows.length === 0}
              className="gap-2 bg-linear-to-r from-amber-600 to-orange-600 hover:from-amber-500 hover:to-orange-500 text-white shadow-lg shadow-amber-500/25 transition-all duration-300 disabled:opacity-50"
            >
              {downloading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Downloading...
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" />
                  Download CSV
                </>
              )}
            </Button>
          </motion.div>
          <Link href="/question-paper-tracking">
            <Button variant="outline" className="border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to Regular Exams
            </Button>
          </Link>
        </div>
      </div>

      {/* Summary Stats Cards */}
      {!isLoading && !error && (
        <motion.div
          className="grid grid-cols-3 gap-4"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1, duration: 0.35 }}
        >
          <div className="bg-gradient-to-br from-white to-slate-50 dark:from-slate-900 dark:to-slate-800/80 rounded-xl border-l-4 border-l-slate-400 border border-slate-200 dark:border-slate-700 p-5 shadow-sm hover:shadow-md transition-all duration-300 hover:-translate-y-0.5">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-700 dark:to-slate-800 shadow-sm">
                <Building2 className="h-5 w-5 text-slate-600 dark:text-slate-300" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total Centers</p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white mt-0.5">{totalCenters}</p>
              </div>
            </div>
          </div>
          <div className="bg-gradient-to-br from-white to-green-50/50 dark:from-slate-900 dark:to-green-950/20 rounded-xl border-l-4 border-l-emerald-500 border border-green-200 dark:border-green-800/30 p-5 shadow-sm hover:shadow-md transition-all duration-300 hover:-translate-y-0.5">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-gradient-to-br from-green-100 to-emerald-200 dark:from-green-500/20 dark:to-emerald-500/10 shadow-sm">
                <CheckCircle className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">Fully Completed</p>
                <div className="flex items-baseline gap-2 mt-0.5">
                  <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{completedCenters}</p>
                  {totalCenters > 0 && (
                    <span className="text-xs font-medium text-emerald-500/70 dark:text-emerald-400/60">({Math.round((completedCenters / totalCenters) * 100)}%)</span>
                  )}
                </div>
              </div>
            </div>
          </div>
          <div className="bg-gradient-to-br from-white to-amber-50/50 dark:from-slate-900 dark:to-amber-950/20 rounded-xl border-l-4 border-l-amber-500 border border-amber-200 dark:border-amber-800/30 p-5 shadow-sm hover:shadow-md transition-all duration-300 hover:-translate-y-0.5">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-gradient-to-br from-amber-100 to-orange-200 dark:from-amber-500/20 dark:to-orange-500/10 shadow-sm">
                <ImageIcon className="h-5 w-5 text-amber-600 dark:text-amber-400" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider">Photos Uploaded</p>
                <p className="text-2xl font-bold text-amber-600 dark:text-amber-400 mt-0.5">{totalEventsSubmitted}</p>
              </div>
            </div>
          </div>
        </motion.div>
      )}

      {/* Filters + Table */}
      <motion.div
        className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2, duration: 0.35 }}
      >
        {/* Filters */}
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 bg-gradient-to-r from-slate-50/80 via-white to-slate-50/80 dark:from-slate-800/40 dark:via-slate-900 dark:to-slate-800/40">
          <div className="flex flex-wrap gap-4 items-end">
            {/* Search */}
            <div className="flex-[1.5] min-w-[220px]">
              <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5 block uppercase tracking-wider">
                Search School / CS
              </label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <Input
                  placeholder="School name or superintendent..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setDebouncedSearch(e.target.value);
                  }}
                  className="pl-9 bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 shadow-sm hover:shadow transition-shadow"
                />
              </div>
            </div>
            <div className="flex-1 max-w-xs">
              <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5 block uppercase tracking-wider">
                Select Date
              </label>
              <div className="flex items-center gap-2 h-10 px-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg shadow-sm hover:shadow transition-shadow">
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="bg-transparent text-slate-900 dark:text-white text-sm border-none outline-none flex-1"
                />
              </div>
            </div>
            <div className="flex-1 max-w-xs">
              <label className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5 block uppercase tracking-wider">
                Status
              </label>
              <Select value={filter} onValueChange={(v) => setFilter(v as typeof filter)}>
                <SelectTrigger className="bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white shadow-sm hover:shadow transition-shadow">
                  <SelectValue placeholder="All" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Centers</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        {/* Table Title Banner */}
        <div className="relative text-center py-4 bg-gradient-to-r from-amber-600 via-orange-600 to-amber-700 dark:from-amber-800 dark:via-orange-800 dark:to-amber-900 border-b border-amber-700 dark:border-orange-700 overflow-hidden">
          {/* Decorative elements */}
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_50%,rgba(255,255,255,0.08),transparent_50%)]" />
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_50%,rgba(255,255,255,0.05),transparent_50%)]" />
          <h2 className="relative text-base font-bold text-white tracking-wider drop-shadow-sm">
            COMPARTMENTAL QPT TRACKING — {formatDate(selectedDate)}
          </h2>
          <p className="relative text-sm text-amber-200 dark:text-amber-300 mt-0.5 font-medium">
            Showing {allRows.length} of {totalCenters} center{totalCenters !== 1 ? 's' : ''} • {completedCenters}/{totalCenters} completed
          </p>
        </div>

        <div className="relative">
          {/* Refresh overlay */}
          {isFetching && !isLoading && !isFetchingNextPage && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/60 dark:bg-slate-900/60 z-10 backdrop-blur-[2px]">
              <Loader2 className="h-10 w-10 animate-spin text-amber-500" />
              <span className="mt-2 text-sm font-medium text-amber-600 dark:text-amber-400">Refreshing...</span>
            </div>
          )}

          {isLoading && !hasLoadedOnce.current ? (
            <QPTTableSkeleton />
          ) : error ? (
            <div className="py-16 text-center">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-red-100 dark:bg-red-500/15 mb-4">
                <XCircle className="h-8 w-8 text-red-500 dark:text-red-400" />
              </div>
              <p className="text-red-600 dark:text-red-400 font-semibold text-lg">Failed to load tracking data</p>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5">Please try refreshing the page or selecting a different date</p>
            </div>
          ) : allRows.length === 0 ? (
            <div className="py-16 text-center">
              <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}>
                <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-800 mb-4">
                  <Camera className="h-8 w-8 text-slate-400 dark:text-slate-600" />
                </div>
                <p className="text-slate-700 dark:text-slate-300 font-semibold text-lg">No tracking data found</p>
                <p className="text-sm text-slate-400 dark:text-slate-500 mt-1.5">
                  {debouncedSearch ? `No results matching "${debouncedSearch}"` : 'No compartmental QPT submissions have been recorded for this date'}
                </p>
              </motion.div>
            </div>
          ) : (
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-gradient-to-r from-slate-100 via-slate-50 to-slate-100 dark:from-slate-800/90 dark:via-slate-800/70 dark:to-slate-800/90 border-b-2 border-slate-200 dark:border-slate-700 sticky top-0 z-10 shadow-[0_2px_8px_-2px_rgba(0,0,0,0.08)] dark:shadow-[0_2px_8px_-2px_rgba(0,0,0,0.3)]">
                  <th className="text-left py-4 px-4 text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                    Sl.
                  </th>
                  <th className="text-left py-4 px-4 text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                    Exam Center
                  </th>
                  <th className="text-left py-4 px-4 text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                    Center Superintendent
                  </th>
                  <th className="text-left py-4 px-4 text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                    Progress
                  </th>
                  {trackingSteps.map((step, idx) => (
                    <th
                      key={step.key}
                      className={`text-center py-3.5 px-2 font-bold whitespace-nowrap bg-amber-50/80 dark:bg-amber-900/15 ${idx === 0 ? 'border-l-2 border-l-amber-300 dark:border-l-amber-700' : ''} ${idx < trackingSteps.length - 1 ? 'border-r border-amber-100 dark:border-slate-700/40' : ''}`}
                    >
                      <span className="text-lg block drop-shadow-sm">{step.icon}</span>
                      <span className="text-[10px] leading-tight block mt-0.5 text-amber-700 dark:text-amber-400 font-bold uppercase tracking-wide">
                        {step.label}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <AnimatePresence mode="popLayout">
                  {allRows.map((row, index) => (
                    <motion.tr
                      key={row.schoolId}
                      custom={index}
                      variants={tableRowVariants}
                      initial="hidden"
                      animate="visible"
                      className={`border-b border-slate-100 dark:border-slate-800/60 hover:bg-amber-50/40 dark:hover:bg-slate-800/50 transition-all duration-200 ${row.completedCount >= trackingSteps.length ? 'bg-emerald-50/30 dark:bg-emerald-500/5' : ''}`}
                    >
                      <td className="py-4 px-4">
                        <span className="inline-flex items-center justify-center w-7 h-7 bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 rounded-lg text-xs font-bold font-mono">{index + 1}</span>
                      </td>
                      <td className="py-4 px-4">
                        <span className="text-slate-900 dark:text-white font-semibold text-sm">{row.schoolName}</span>
                        <span className="block text-[11px] text-slate-400 dark:text-slate-500 font-mono mt-0.5">{row.registrationCode}</span>
                      </td>
                      <td className="py-4 px-4">
                        <span className="text-slate-700 dark:text-slate-300 text-sm font-medium">{row.superintendent?.name || 'N/A'}</span>
                        <span className="block text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">{row.superintendent?.phone}</span>
                      </td>
                      <td className="py-4 px-4">
                        <div className="w-32">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-2.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                              <motion.div
                                className={`h-full rounded-full ${row.completedCount >= trackingSteps.length ? 'bg-gradient-to-r from-emerald-500 to-green-400 shadow-[0_0_8px_rgba(16,185,129,0.3)]' : 'bg-gradient-to-r from-amber-500 to-orange-400 shadow-[0_0_8px_rgba(245,158,11,0.25)]'}`}
                                initial={{ width: 0 }}
                                animate={{ width: `${getProgress(row)}%` }}
                                transition={{ duration: 0.6, ease: 'easeOut', delay: index * 0.03 }}
                              />
                            </div>
                            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 w-8 text-right">{getProgress(row)}%</span>
                          </div>
                          <span className="text-[10px] text-slate-400 dark:text-slate-500 mt-1 block">{row.completedCount}/{trackingSteps.length} steps</span>
                        </div>
                      </td>
                      {trackingSteps.map((step, stepIdx) => {
                        const event = row.events[step.key];
                        return (
                          <td
                            key={step.key}
                            className={`text-center py-3 px-2 ${stepIdx === 0 ? 'border-l-2 border-l-amber-200/60 dark:border-l-amber-800/40' : ''} ${stepIdx < trackingSteps.length - 1 ? 'border-r border-slate-100/60 dark:border-slate-800/30' : ''}`}
                          >
                            {event ? (
                              <button
                                onClick={() => setSelectedEvent(event)}
                                className="group relative inline-flex flex-col items-center gap-0.5 cursor-pointer"
                                title={`${step.label} — uploaded at ${formatTime(event.submitted_at)} — Click to view`}
                              >
                                {/* Inline photo thumbnail */}
                                <div className="relative w-16 h-16 rounded-lg overflow-hidden border-2 border-green-400 dark:border-green-500/50 shadow-sm group-hover:border-amber-400 dark:group-hover:border-amber-400 group-hover:shadow-md transition-all duration-200">
                                  {event.image_url ? (
                                    <img
                                      src={getImageUrl(event.image_url)}
                                      alt={step.label}
                                      className="w-full h-full object-cover"
                                      onError={(e) => {
                                        const target = e.target as HTMLImageElement;
                                        target.style.display = 'none';
                                        if (target.nextElementSibling) target.nextElementSibling.classList.remove('hidden');
                                      }}
                                    />
                                  ) : null}
                                  <div className={`absolute inset-0 flex items-center justify-center bg-green-100 dark:bg-green-500/20 ${event.image_url ? 'hidden' : ''}`}>
                                    <CheckCircle className="h-5 w-5 text-green-600 dark:text-green-400" />
                                  </div>
                                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-all duration-200 flex items-center justify-center">
                                    <ZoomIn className="h-5 w-5 text-white opacity-0 group-hover:opacity-100 transition-opacity duration-200 drop-shadow-lg" />
                                  </div>
                                </div>
                                <span className="text-[10px] text-green-600 dark:text-green-400 font-medium leading-tight">
                                  {formatTime(event.submitted_at)}
                                </span>
                              </button>
                            ) : (
                              <div className="inline-flex flex-col items-center gap-0.5">
                                <div className="w-16 h-16 rounded-xl bg-slate-50 dark:bg-slate-800/50 border-2 border-dashed border-slate-200 dark:border-slate-600/50 flex items-center justify-center">
                                  <Timer className="h-4 w-4 text-slate-300 dark:text-slate-600" />
                                </div>
                                <span className="text-[10px] text-slate-300 dark:text-slate-600 font-medium">Pending</span>
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </tbody>
            </table>
          )}
        </div>

        {/* Auto-scroll sentinel + Load More */}
        {hasNextPage && (
          <>
            <div ref={loadMoreRef} className="h-1" />
            <div className="flex justify-center px-4 py-5 border-t border-amber-100 dark:border-slate-700 bg-gradient-to-r from-amber-50/50 to-orange-50/50 dark:from-slate-800/20 dark:to-slate-800/10">
              <motion.button
                onClick={handleLoadMore}
                disabled={isFetchingNextPage}
                className="inline-flex items-center gap-2 px-8 py-2.5 rounded-lg bg-gradient-to-r from-amber-600 to-orange-600 hover:from-amber-700 hover:to-orange-700 disabled:opacity-50 text-white text-sm font-semibold transition-all shadow-md shadow-amber-500/25 hover:shadow-lg hover:shadow-amber-500/30 border-0"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
              >
                {isFetchingNextPage ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Loading...
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-4 h-4" />
                    Load More
                  </>
                )}
              </motion.button>
            </div>
          </>
        )}

        {/* Summary footer */}
        {allRows.length > 0 && (
          <div className="px-5 py-3 bg-gradient-to-r from-amber-50 to-orange-50 dark:from-slate-800/30 dark:to-slate-800/20 border-t border-amber-100 dark:border-slate-700 text-sm text-amber-700 dark:text-amber-400 font-medium">
            Showing {allRows.length} of {totalCenters} center{totalCenters !== 1 ? 's' : ''}
          </div>
        )}
      </motion.div>

      {/* Photo Detail Dialog */}
      <AnimatePresence>
        {selectedEvent && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm"
            onClick={() => setSelectedEvent(null)}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <motion.div
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, scale: 0.92, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92, y: 20 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
            >
              {/* Dialog Header */}
              <div className="flex items-center justify-between p-5 border-b border-slate-200 dark:border-slate-700">
                <div>
                  <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                    {trackingSteps.find(s => s.key === selectedEvent.event_type)?.icon}{' '}
                    {trackingSteps.find(s => s.key === selectedEvent.event_type)?.label || selectedEvent.event_type}
                  </h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                    {selectedEvent.school?.name}
                    {selectedEvent.school?.registration_code && (
                      <span className="ml-1 font-mono text-xs">({selectedEvent.school.registration_code})</span>
                    )}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedEvent(null)}
                  className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-white transition-colors"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Magnified Photo */}
              {selectedEvent.image_url && (
                <div className="p-5 bg-slate-50 dark:bg-slate-800/50">
                  <img
                    src={getImageUrl(selectedEvent.image_url)}
                    alt="Evidence photo"
                    className="w-full max-h-[50vh] object-contain rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    onError={(e) => {
                      const target = e.target as HTMLImageElement;
                      target.style.display = 'none';
                      target.insertAdjacentHTML('afterend', '<div class="p-8 text-center"><p class="text-slate-500">Image unavailable</p></div>');
                    }}
                  />
                </div>
              )}

              {/* Event Details Grid */}
              <div className="p-5 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  {/* Upload Time */}
                  <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg p-3 border border-slate-200 dark:border-slate-700">
                    <div className="flex items-center gap-2 mb-1">
                      <Clock className="h-3.5 w-3.5 text-emerald-500" />
                      <span className="text-xs text-slate-500 dark:text-slate-400">Uploaded At</span>
                    </div>
                    <p className="text-sm font-medium text-slate-900 dark:text-white">
                      {formatTime(selectedEvent.submitted_at)}
                      <span className="text-slate-400 text-xs ml-1.5">
                        {new Date(selectedEvent.submitted_at).toLocaleDateString('en-GB')}
                      </span>
                    </p>
                  </div>

                  {/* Submitted By */}
                  <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg p-3 border border-slate-200 dark:border-slate-700">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs">👤</span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">Submitted By</span>
                    </div>
                    <p className="text-sm font-medium text-slate-900 dark:text-white">
                      {selectedEvent.user?.name || 'Unknown'}
                      <span className="text-slate-400 text-xs ml-1.5">{selectedEvent.user?.phone}</span>
                    </p>
                  </div>
                </div>

                {/* Location */}
                <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg p-3 border border-slate-200 dark:border-slate-700">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 mb-1">
                      <MapPin className="h-3.5 w-3.5 text-blue-500" />
                      <span className="text-xs text-slate-500 dark:text-slate-400">GPS Location</span>
                    </div>
                    <a
                      href={`https://www.google.com/maps?q=${selectedEvent.latitude},${selectedEvent.longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-500 hover:text-blue-400 text-xs flex items-center gap-1"
                    >
                      Open in Maps <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                  <p className="text-sm font-mono text-slate-700 dark:text-slate-300">
                    {Number(selectedEvent.latitude).toFixed(6)}, {Number(selectedEvent.longitude).toFixed(6)}
                  </p>
                </div>

                {/* Image Hash */}
                <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg p-3 border border-slate-200 dark:border-slate-700">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs">🔐</span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">SHA-256 Image Hash</span>
                  </div>
                  <p className="text-xs font-mono text-slate-600 dark:text-slate-400 break-all">
                    {selectedEvent.image_hash}
                  </p>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
