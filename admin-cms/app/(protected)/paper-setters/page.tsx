'use client';

import { useState, useEffect, useRef } from 'react';
import { useDebounceValue } from 'usehooks-ts';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Search, FileText, Users, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { paperSetterApi, PaperSetterSelection, BankDetailsInfo } from '@/services/paper-setter.service';
import { masterDataApi } from '@/services/api';
import { showPromiseToast } from '@/components/ui/custom-toast';
import { RetryButton } from '@/components/RetryButton';
import { RefreshTableButton } from '@/components/RefreshTableButton';
import { DeleteSchoolRecordButton } from '@/components/DeleteSchoolRecordButton';
import { BellButton } from '@/components/BellButton';
import { motion, AnimatePresence } from 'framer-motion';

const classLevels = ['10', '12'];

const tableRowVariants = {
  hidden: { opacity: 0, y: 12 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.03, duration: 0.3, ease: 'easeOut' as const },
  }),
  exit: { opacity: 0, x: -20, transition: { duration: 0.15 } },
};

function PaperSetterSkeleton() {
  return (
    <div className="space-y-0">
      {Array.from({ length: 8 }).map((_, i) => (
        <div
          key={i}
          className="flex items-center gap-4 px-5 py-4 border-b border-slate-100 dark:border-slate-800/50 animate-pulse"
          style={{ animationDelay: `${i * 80}ms` }}
        >
          <div className="flex-[1.5] space-y-2">
            <Skeleton className="h-4 w-32 rounded-md" />
            <Skeleton className="h-3 w-24 rounded-md" />
          </div>
          <div className="flex-1">
            <Skeleton className="h-4 w-20 rounded-md" />
          </div>
          <div className="flex-[1.5]">
            <Skeleton className="h-4 w-40 rounded-md" />
          </div>
          <div className="flex-[1.2] space-y-1.5">
            <Skeleton className="h-4 w-28 rounded-md" />
            <Skeleton className="h-3 w-20 rounded-md" />
          </div>
          <div className="flex-[1.3] space-y-1.5">
            <Skeleton className="h-4 w-24 rounded-md" />
            <Skeleton className="h-3 w-32 rounded-md" />
            <Skeleton className="h-3 w-28 rounded-md" />
          </div>
          <div className="flex-[0.6]">
            <Skeleton className="h-6 w-16 rounded-full" />
          </div>
          <div className="flex-[0.5] flex gap-2">
            <Skeleton className="h-8 w-8 rounded-md" />
            <Skeleton className="h-8 w-8 rounded-md" />
          </div>
        </div>
      ))}
    </div>
  );
}


export default function PaperSettersPage() {
  const queryClient = useQueryClient();
  const [typeFilter, setTypeFilter] = useState<'all' | 'PAPER_SETTER' | 'EXAMINER'>('all');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'INVITED' | 'ACCEPTED'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useDebounceValue('', 300);
  const [page, setPage] = useState(1);
  const prevPageRef = useRef(1);
  const hasLoadedOnce = useRef(false);
  const paginationRef = useRef<HTMLDivElement>(null);
  const activePageRef = useRef<HTMLButtonElement>(null);
  const limit = 10;

  // Track if this is a sequential page change (next/prev) vs a jump
  const isSequentialNavigation = Math.abs(page - prevPageRef.current) === 1;

  // Update prevPageRef after render
  useEffect(() => {
    prevPageRef.current = page;
  }, [page]);

  // Fetch subjects from API
  const { data: subjects = [] } = useQuery<string[]>({
    queryKey: ['subjects'],
    queryFn: () => masterDataApi.getSubjects(),
  });

  // Fetch all selections with pagination
  // Only use placeholderData for sequential navigation (next/prev page)
  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['paper-setter-selections', typeFilter, subjectFilter, statusFilter, debouncedSearch, page, limit],
    queryFn: () => paperSetterApi.getAllSelections({
      subject: subjectFilter !== 'all' ? subjectFilter : undefined,
      status: statusFilter !== 'all' ? statusFilter : undefined,
      selectionType: typeFilter !== 'all' ? typeFilter : undefined,
      search: debouncedSearch || undefined,
      page,
      limit,
    }),
    placeholderData: (previousData) => previousData,
  });

  const selections = data?.data || [];
  const totalPages = data?.totalPages || 0;
  const total = data?.total || 0;

  useEffect(() => {
    if (data && !hasLoadedOnce.current) hasLoadedOnce.current = true;
  }, [data]);

  // Auto-scroll to active page number
  useEffect(() => {
    if (activePageRef.current) {
      activePageRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
        inline: 'center',
      });
    }
  }, [page]);



  // Prefetch ONLY the next page for instant pagination
  useEffect(() => {
    if (page < totalPages) {
      queryClient.prefetchQuery({
        queryKey: ['paper-setter-selections', typeFilter, subjectFilter, statusFilter, debouncedSearch, page + 1, limit],
        queryFn: () => paperSetterApi.getAllSelections({
          subject: subjectFilter !== 'all' ? subjectFilter : undefined,
          status: statusFilter !== 'all' ? statusFilter : undefined,
          selectionType: typeFilter !== 'all' ? typeFilter : undefined,
          search: debouncedSearch || undefined,
          page: page + 1,
          limit,
        }),
      });
    }
  }, [page, totalPages, typeFilter, subjectFilter, statusFilter, debouncedSearch, queryClient, limit]);

  const getStatusBadge = (status: string) => {
    if (status === 'ACCEPTED') {
      return <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30 font-medium">Accepted</Badge>;
    }
    return <Badge className="bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30 font-medium">Pending</Badge>;
  };

  // Remind mutation
  const remindMutation = useMutation({
    mutationFn: (selectionId: string) => {
      const promise = paperSetterApi.remindTeacher(selectionId);
      showPromiseToast(promise, {
        loading: 'Sending reminder...',
        success: (data: any) => data.message || 'Reminder sent successfully',
        error: (err: any) => err?.response?.data?.message || 'Failed to send reminder',
      });
      return promise;
    },
    onSuccess: () => {
      // queryClient.invalidateQueries({
      //   queryKey: ['paper-setter-selections', typeFilter, subjectFilter, statusFilter, debouncedSearch, page, limit],
      // });
    },
  });

  const handlePageChange = (newPage: number) => {
    if (newPage >= 1 && newPage <= totalPages) {
      setPage(newPage);
    }
  };

  if (error) {
    return (
      <div className="flex items-center justify-center h-64">
        <RetryButton
          queryKey={['paper-setter-selections']}
          message="Failed to load data"
        />
      </div>
    );
  }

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
            className="p-2 bg-linear-to-br from-blue-500 to-indigo-600 rounded-lg"
            whileHover={{ scale: 1.05, rotate: 3 }}
            whileTap={{ scale: 0.95 }}
          >
            <Users className="h-5 w-5 text-white" />
          </motion.div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Paper Setters & Examiners</h1>
            {total > 0 && (
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">{total} total record{total !== 1 ? 's' : ''}</p>
            )}
          </div>
        </div>
        <RefreshTableButton queryKey={['paper-setter-selections', typeFilter, subjectFilter, statusFilter, debouncedSearch, page, limit]} isFetching={isFetching} />
      </div>

      {/* Filters */}
      <motion.div
        className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1, duration: 0.3 }}
      >
        <div className="flex flex-wrap gap-4 items-end">
          <div className="flex-2 min-w-50">
            <label className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5 block uppercase tracking-wider">Search</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search by name or school..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setDebouncedSearch(e.target.value);
                  setPage(1);
                }}
                className="pl-9 bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400"
              />
            </div>
          </div>

          <div className="flex-1 min-w-35">
            <label className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5 block uppercase tracking-wider">Type</label>
            <Select value={typeFilter} onValueChange={(v) => { setTypeFilter(v as any); setPage(1); }}>
              <SelectTrigger className="bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"><SelectValue placeholder="All Types" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                <SelectItem value="PAPER_SETTER">Paper Setters</SelectItem>
                <SelectItem value="EXAMINER">Examiners</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex-1 min-w-35">
            <label className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5 block uppercase tracking-wider">Subject</label>
            <Select value={subjectFilter} onValueChange={(v) => { setSubjectFilter(v); setPage(1); }}>
              <SelectTrigger className="bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"><SelectValue placeholder="All Subjects" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Subjects</SelectItem>
                {subjects.map((s) => (<SelectItem key={s} value={s}>{s}</SelectItem>))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex-1 min-w-35">
            <label className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5 block uppercase tracking-wider">Status</label>
            <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v as any); setPage(1); }}>
              <SelectTrigger className="bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"><SelectValue placeholder="All Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="INVITED">Pending</SelectItem>
                <SelectItem value="ACCEPTED">Accepted</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </motion.div>

      {/* Table */}
      <motion.div
        className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2, duration: 0.3 }}
      >
        {isLoading && !hasLoadedOnce.current ? (
          <PaperSetterSkeleton />
        ) : (
          <>
            <div className="relative">
              {isFetching && hasLoadedOnce.current && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/60 dark:bg-slate-900/60 z-10 backdrop-blur-[2px]">
                  <Loader2 className="h-10 w-10 animate-spin text-blue-500" />
                  <span className="mt-2 text-sm font-medium text-blue-600 dark:text-blue-400">Refreshing...</span>
                </div>
              )}

              <table className={`w-full transition-opacity duration-200 ${isFetching && hasLoadedOnce.current ? 'opacity-50 pointer-events-none' : ''}`}>
                <thead>
                  <tr className="bg-linear-to-r from-slate-50 to-slate-100 dark:from-slate-800/80 dark:to-slate-800/50 border-b-2 border-slate-200 dark:border-slate-700">
                    <th className="text-left py-3.5 px-5 text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">Full Name</th>
                    <th className="text-left py-3.5 px-5 text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">Subject</th>
                    <th className="text-left py-3.5 px-5 text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">Message</th>
                    <th className="text-left py-3.5 px-5 text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">School</th>
                    <th className="text-left py-3.5 px-5 text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">Bank Details</th>
                    <th className="text-left py-3.5 px-5 text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">Status</th>
                    <th className="text-left py-3.5 px-5 text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {selections.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-16">
                        <motion.div
                          initial={{ opacity: 0, scale: 0.9 }}
                          animate={{ opacity: 1, scale: 1 }}
                        >
                          <Users className="h-12 w-12 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
                          <div className="text-slate-500 dark:text-slate-400 font-medium">No selections found</div>
                          <p className="text-slate-400 dark:text-slate-500 text-sm mt-1">Try adjusting your filters</p>
                        </motion.div>
                      </td>
                    </tr>
                  ) : (
                    <AnimatePresence mode="popLayout">
                      {selections.map((selection, index) => (
                        <motion.tr
                          key={selection.id}
                          custom={index}
                          variants={tableRowVariants}
                          initial="hidden"
                          animate="visible"
                          exit="exit"
                          className="border-b border-slate-100 dark:border-slate-800/50 hover:bg-blue-50/50 dark:hover:bg-blue-500/5 transition-colors duration-150"
                        >
                          <td className="py-4 px-5">
                            <div className="font-medium text-slate-800 dark:text-slate-200">
                              {selection.teacher?.name || 'N/A'}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium ${selection.selection_type === 'PAPER_SETTER' ? 'bg-blue-100 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400' : 'bg-purple-100 dark:bg-purple-500/15 text-purple-700 dark:text-purple-400'}`}>
                                {selection.selection_type === 'PAPER_SETTER' ? 'Paper Setter' : 'Examiner'}
                              </span>
                              <span className="ml-1.5">Class {selection.class_level}</span>
                            </div>
                          </td>
                          <td className="py-4 px-5">
                            <span className="inline-flex items-center px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-sm font-medium">
                              {selection.subject}
                            </span>
                          </td>
                          <td className="py-4 px-5 min-w-55">
                            {selection.invitation_message ? (
                              <span className="text-sm text-slate-600 dark:text-slate-400 line-clamp-2">{selection.invitation_message}</span>
                            ) : (
                              <span className="text-slate-400 dark:text-slate-600 italic text-sm">No message</span>
                            )}
                          </td>
                          <td className="py-4 px-5 min-w-45">
                            <div className="text-slate-700 dark:text-slate-300 text-sm font-medium">{selection.teacher?.school?.name || 'N/A'}</div>
                            {selection.teacher?.school?.district && (
                              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{selection.teacher.school.district.name}</div>
                            )}
                          </td>
                          <td className="py-4 px-5 min-w-50">
                            {selection.teacher?.bank_details ? (
                              <div className="text-sm space-y-0.5">
                                <div className="font-medium text-slate-800 dark:text-slate-200">{selection.teacher.bank_details.bank_name}</div>
                                {selection.teacher.bank_details.branch_name && (
                                  <div className="text-slate-500 dark:text-slate-400 text-xs">{selection.teacher.bank_details.branch_name}</div>
                                )}
                                <div className="text-slate-600 dark:text-slate-400 text-xs font-mono">A/C: {selection.teacher.bank_details.account_number}</div>
                                <div className="text-slate-500 text-xs font-mono">IFSC: {selection.teacher.bank_details.ifsc_code}</div>
                              </div>
                            ) : (
                              <span className="text-slate-400 dark:text-slate-600 text-sm italic">Awaiting bank details</span>
                            )}
                          </td>
                          <td className="py-4 px-5">{getStatusBadge(selection.status)}</td>
                          <td className="py-4 px-5">
                            <div className="flex items-center gap-1.5">
                              {selection.official_order_url && (
                                <motion.a
                                  href={selection.official_order_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="p-2 text-slate-400 hover:text-blue-500 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-500/10 rounded-lg transition-all hover:shadow-md hover:shadow-blue-500/10 hover:scale-105 duration-200"
                                  title="View Official Order"
                                  transition={{ type: 'spring', stiffness: 400, damping: 15 }}
                                >
                                  <FileText className="h-[18px] w-[18px]" />
                                </motion.a>
                              )}
                              {selection.status === 'INVITED' && (
                                <>
                                  <BellButton
                                    onClick={() => remindMutation.mutate(selection.id)}
                                    disabled={remindMutation.isPending}
                                  />
                                  <DeleteSchoolRecordButton schoolId={selection.teacher?.school?.id || ''} schoolName={selection.teacher?.school?.name || ''} />
                                </>
                              )}
                            </div>
                          </td>
                        </motion.tr>
                      ))}
                    </AnimatePresence>
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between px-5 py-4 border-t border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/20">
                <div className="text-sm text-slate-500 dark:text-slate-400">
                  Showing <span className="font-medium text-slate-700 dark:text-slate-300">{((page - 1) * limit) + 1}</span> to <span className="font-medium text-slate-700 dark:text-slate-300">{Math.min(page * limit, total)}</span> of <span className="font-medium text-slate-700 dark:text-slate-300">{total}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => handlePageChange(page - 1)} disabled={page === 1 || isFetching} className="bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-white hover:bg-slate-50 dark:hover:bg-slate-700">
                    <ChevronLeft className="h-4 w-4 mr-1" />Prev
                  </Button>
                  <div ref={paginationRef} className="flex items-center gap-1 max-w-80 overflow-x-auto scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700 scrollbar-track-transparent scroll-smooth px-1 py-1">
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                      <button
                        key={p}
                        ref={page === p ? activePageRef : undefined}
                        onClick={() => handlePageChange(p)}
                        disabled={isFetching}
                        className={`relative w-8 h-8 rounded-lg text-sm font-medium shrink-0 cursor-pointer transition-colors ${page === p
                          ? 'text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                      >
                        {page === p && (
                          <motion.div
                            layoutId="active-page-pill"
                            className="absolute inset-0 bg-blue-600 rounded-lg shadow-sm"
                            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                          />
                        )}
                        <span className="relative z-10">{p}</span>
                      </button>
                    ))}
                  </div>
                  <Button variant="outline" size="sm" onClick={() => handlePageChange(page + 1)} disabled={page === totalPages || isFetching} className="bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-white hover:bg-slate-50 dark:hover:bg-slate-700">
                    Next<ChevronRight className="h-4 w-4 ml-1" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </motion.div>
    </motion.div>
  );
}
