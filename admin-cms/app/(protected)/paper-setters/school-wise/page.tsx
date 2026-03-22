'use client';

import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useDebounceValue } from 'usehooks-ts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { School, Loader2, Search, ChevronDown } from 'lucide-react';
import { paperSetterApi } from '@/services/paper-setter.service';
import { masterDataApi } from '@/services/api';
import { RetryButton } from '@/components/RetryButton';
import { RefreshTableButton } from '@/components/RefreshTableButton';
import { DeleteSchoolRecordButton } from '@/components/DeleteSchoolRecordButton';
import { motion, AnimatePresence } from 'framer-motion';

const ITEMS_PER_PAGE = 10;

const tableRowVariants = {
  hidden: { opacity: 0, y: 12 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.03, duration: 0.3, ease: 'easeOut' as const },
  }),
  exit: { opacity: 0, x: -20, transition: { duration: 0.15 } },
};

function SchoolRecordSkeleton() {
  return (
    <div className="space-y-0">
      {Array.from({ length: 8 }).map((_, i) => (
        <div
          key={i}
          className="flex items-center gap-4 px-5 py-4 border-b border-slate-100 dark:border-slate-800/50 animate-pulse"
          style={{ animationDelay: `${i * 80}ms` }}
        >
          <div className="flex-[1.5] space-y-2">
            <Skeleton className="h-4 w-36 rounded-md" />
            <Skeleton className="h-3 w-20 rounded-md" />
          </div>
          <div className="flex-1"><Skeleton className="h-4 w-24 rounded-md" /></div>
          <div className="flex-[0.6]"><Skeleton className="h-4 w-12 rounded-md" /></div>
          <div className="flex-[0.6]"><Skeleton className="h-4 w-12 rounded-md" /></div>
          <div className="flex-[0.6]"><Skeleton className="h-4 w-12 rounded-md" /></div>
          <div className="flex-1"><Skeleton className="h-4 w-28 rounded-md" /></div>
          <div className="flex-[0.5]"><Skeleton className="h-8 w-8 rounded-md" /></div>
        </div>
      ))}
    </div>
  );
}

export default function SchoolWiseRecordsPage() {
  const queryClient = useQueryClient();
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'INVITED' | 'ACCEPTED'>('all');
  const [districtFilter, setDistrictFilter] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useDebounceValue('', 500);
  const loadMoreRef = useRef<HTMLDivElement>(null);

  // Fetch districts
  const { data: districts = [] } = useQuery({
    queryKey: ['districts'],
    queryFn: masterDataApi.getDistricts,
  });

  // Fetch subjects from API
  const { data: subjects = [] } = useQuery<string[]>({
    queryKey: ['subjects'],
    queryFn: () => masterDataApi.getSubjects(),
  });

  // Fetch school-wise data with infinite query
  const {
    data,
    isLoading,
    isFetching,
    isFetchingNextPage,
    error,
    hasNextPage,
    fetchNextPage,
  } = useInfiniteQuery({
    queryKey: ['school-wise-paper-setters', subjectFilter, statusFilter, districtFilter, debouncedSearch],
    queryFn: ({ pageParam = 1 }) => paperSetterApi.getSchoolWiseSelections({
      subject: subjectFilter !== 'all' ? subjectFilter : undefined,
      status: statusFilter !== 'all' ? statusFilter : undefined,
      districtId: districtFilter !== 'all' ? districtFilter : undefined,
      search: debouncedSearch || undefined,
      page: pageParam,
      limit: ITEMS_PER_PAGE,
    }),
    getNextPageParam: (lastPage) => lastPage.hasNextPage ? lastPage.page + 1 : undefined,
    initialPageParam: 1,
    maxPages: 5,
  });

  // Fetch on scroll using IntersectionObserver
  useEffect(() => {
    if (!loadMoreRef.current) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const target = entries[0];
        if (target.isIntersecting && hasNextPage && !isFetchingNextPage) {
          fetchNextPage();
        }
      },
      { threshold: 0.1, rootMargin: '100px' }
    );

    observer.observe(loadMoreRef.current);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  // Prefetch next page when data loads
  useEffect(() => {
    if (hasNextPage && data) {
      const nextPageParam = (data.pages[data.pages.length - 1]?.page || 0) + 1;
      queryClient.prefetchInfiniteQuery({
        queryKey: ['school-wise-paper-setters', subjectFilter, statusFilter, districtFilter, debouncedSearch],
        queryFn: ({ pageParam = 1 }) => paperSetterApi.getSchoolWiseSelections({
          subject: subjectFilter !== 'all' ? subjectFilter : undefined,
          status: statusFilter !== 'all' ? statusFilter : undefined,
          districtId: districtFilter !== 'all' ? districtFilter : undefined,
          search: debouncedSearch || undefined,
          page: pageParam,
          limit: ITEMS_PER_PAGE,
        }),
        initialPageParam: 1,
        getNextPageParam: (lastPage: any) => lastPage.hasNextPage ? lastPage.page + 1 : undefined,
        pages: nextPageParam,
      });
    }
  }, [data, hasNextPage, subjectFilter, statusFilter, districtFilter, debouncedSearch, queryClient]);

  // Prefetch on hover handlers for select filters
  const handleDistrictHover = useCallback((districtId: string) => {
    if (districtId === districtFilter) return;
    queryClient.prefetchInfiniteQuery({
      queryKey: ['school-wise-paper-setters', subjectFilter, statusFilter, districtId, debouncedSearch],
      queryFn: ({ pageParam = 1 }) => paperSetterApi.getSchoolWiseSelections({
        subject: subjectFilter !== 'all' ? subjectFilter : undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        districtId: districtId !== 'all' ? districtId : undefined,
        search: debouncedSearch || undefined,
        page: pageParam,
        limit: ITEMS_PER_PAGE,
      }),
      initialPageParam: 1,
    });
  }, [districtFilter, subjectFilter, statusFilter, debouncedSearch, queryClient]);

  const handleSubjectHover = useCallback((subject: string) => {
    if (subject === subjectFilter) return;
    queryClient.prefetchInfiniteQuery({
      queryKey: ['school-wise-paper-setters', subject, statusFilter, districtFilter, debouncedSearch],
      queryFn: ({ pageParam = 1 }) => paperSetterApi.getSchoolWiseSelections({
        subject: subject !== 'all' ? subject : undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        districtId: districtFilter !== 'all' ? districtFilter : undefined,
        search: debouncedSearch || undefined,
        page: pageParam,
        limit: ITEMS_PER_PAGE,
      }),
      initialPageParam: 1,
    });
  }, [subjectFilter, statusFilter, districtFilter, debouncedSearch, queryClient]);

  const handleStatusHover = useCallback((status: string) => {
    if (status === statusFilter) return;
    queryClient.prefetchInfiniteQuery({
      queryKey: ['school-wise-paper-setters', subjectFilter, status, districtFilter, debouncedSearch],
      queryFn: ({ pageParam = 1 }) => paperSetterApi.getSchoolWiseSelections({
        subject: subjectFilter !== 'all' ? subjectFilter : undefined,
        status: status !== 'all' ? status as 'INVITED' | 'ACCEPTED' : undefined,
        districtId: districtFilter !== 'all' ? districtFilter : undefined,
        search: debouncedSearch || undefined,
        page: pageParam,
        limit: ITEMS_PER_PAGE,
      }),
      initialPageParam: 1,
    });
  }, [statusFilter, subjectFilter, districtFilter, debouncedSearch, queryClient]);

  // Flatten all pages into a single array
  const allRecords = useMemo(() => {
    return data?.pages.flatMap(page => page.data) || [];
  }, [data]);

  const totalRecords = data?.pages[0]?.total || 0;

  if (error) {
    return (
      <div className="flex items-center justify-center h-64">
        <RetryButton
          queryKey={['school-wise-paper-setters']}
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
            className="p-2 bg-linear-to-br from-emerald-500 to-teal-600 rounded-lg"
            whileHover={{ scale: 1.05, rotate: 3 }}
            whileTap={{ scale: 0.95 }}
          >
            <School className="h-5 w-5 text-white" />
          </motion.div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">School-Wise Paper Checkers</h1>
            {totalRecords > 0 && (
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">{totalRecords} total school{totalRecords !== 1 ? 's' : ''}</p>
            )}
          </div>
        </div>
        <RefreshTableButton
          queryKey={['school-wise-paper-setters', subjectFilter, statusFilter, districtFilter, debouncedSearch]}
          isFetching={isFetching && !isFetchingNextPage}
        />
      </div>

      {/* Filters */}
      <motion.div
        className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1, duration: 0.3 }}
      >
        <div className="flex flex-wrap gap-4 items-end">
          {/* Search Input */}
          <div className="flex-2 min-w-50">
            <label className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5 block uppercase tracking-wider">Search</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search by school or district..."
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  setDebouncedSearch(e.target.value);
                }}
                className="pl-9 bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400"
              />
            </div>
          </div>

          <div className="flex-1 min-w-35">
            <label className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5 block uppercase tracking-wider">District</label>
            <Select value={districtFilter} onValueChange={setDistrictFilter}>
              <SelectTrigger className="bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white">
                <SelectValue placeholder="All Districts" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" onMouseEnter={() => handleDistrictHover('all')}>All Districts</SelectItem>
                {districts.map((d) => (
                  <SelectItem key={d.id} value={d.id} onMouseEnter={() => handleDistrictHover(d.id)}>{d.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex-1 min-w-35">
            <label className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5 block uppercase tracking-wider">Subject</label>
            <Select value={subjectFilter} onValueChange={setSubjectFilter}>
              <SelectTrigger className="bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white">
                <SelectValue placeholder="All Subjects" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" onMouseEnter={() => handleSubjectHover('all')}>All Subjects</SelectItem>
                {subjects.map((s) => (
                  <SelectItem key={s} value={s} onMouseEnter={() => handleSubjectHover(s)}>{s}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex-1 min-w-35">
            <label className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5 block uppercase tracking-wider">Status</label>
            <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as 'all' | 'INVITED' | 'ACCEPTED')}>
              <SelectTrigger className="bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white">
                <SelectValue placeholder="All Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all" onMouseEnter={() => handleStatusHover('all')}>All Status</SelectItem>
                <SelectItem value="INVITED" onMouseEnter={() => handleStatusHover('INVITED')}>Pending</SelectItem>
                <SelectItem value="ACCEPTED" onMouseEnter={() => handleStatusHover('ACCEPTED')}>Accepted</SelectItem>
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
        {isLoading ? (
          <SchoolRecordSkeleton />
        ) : (
          <>
            <div className="relative">
              {isFetching && !isFetchingNextPage && (
                <div className="absolute inset-0 flex items-center justify-center bg-white/50 dark:bg-slate-900/50 z-10 backdrop-blur-[1px]">
                  <Loader2 className="h-16 w-16 animate-spin text-emerald-500" />
                </div>
              )}

              <table className={`w-full transition-opacity duration-200 ${isFetching && !isFetchingNextPage ? 'opacity-50 pointer-events-none' : ''}`}>
                <thead>
                  <tr className="bg-linear-to-r from-slate-50 to-slate-100 dark:from-slate-800/80 dark:to-slate-800/50 border-b-2 border-slate-200 dark:border-slate-700">
                    <th className="text-left py-3.5 px-5 text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">School Name</th>
                    <th className="text-left py-3.5 px-5 text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">District</th>
                    <th className="text-left py-3.5 px-5 text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">Total</th>
                    <th className="text-left py-3.5 px-5 text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">Accepted</th>
                    <th className="text-left py-3.5 px-5 text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">Pending</th>
                    <th className="text-left py-3.5 px-5 text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">Subjects</th>
                    <th className="text-left py-3.5 px-5 text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {allRecords.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-16">
                        <motion.div
                          initial={{ opacity: 0, scale: 0.9 }}
                          animate={{ opacity: 1, scale: 1 }}
                        >
                          <School className="h-12 w-12 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
                          <div className="text-slate-500 dark:text-slate-400 font-medium">
                            {debouncedSearch ? 'No schools match your search' : 'No records found'}
                          </div>
                          <p className="text-slate-400 dark:text-slate-500 text-sm mt-1">Try adjusting your filters</p>
                        </motion.div>
                      </td>
                    </tr>
                  ) : (
                    <AnimatePresence mode="popLayout">
                      {allRecords.map((record, index) => (
                        <motion.tr
                          key={record.schoolId}
                          custom={index % ITEMS_PER_PAGE}
                          variants={tableRowVariants}
                          initial="hidden"
                          animate="visible"
                          exit="exit"
                          className="border-b border-slate-100 dark:border-slate-800/50 hover:bg-emerald-50/50 dark:hover:bg-emerald-500/5 transition-colors duration-150"
                        >
                          <td className="py-4 px-5">
                            <div className="font-medium text-slate-800 dark:text-slate-200">{record.schoolName}</div>
                          </td>
                          <td className="py-4 px-5">
                            <span className="inline-flex items-center px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-sm font-medium">
                              {record.district}
                            </span>
                          </td>
                          <td className="py-4 px-5">
                            <span className="font-semibold text-slate-700 dark:text-slate-300">{record.totalSubmissions}</span>
                          </td>
                          <td className="py-4 px-5">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-sm font-medium">
                              {record.accepted}
                            </span>
                          </td>
                          <td className="py-4 px-5">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-sm font-medium">
                              {record.pending}
                            </span>
                          </td>
                          <td className="py-4 px-5">
                            <span className="text-sm text-slate-600 dark:text-slate-400">{record.subjects}</span>
                          </td>
                          <td className="py-4 px-5">
                            <DeleteSchoolRecordButton
                              schoolId={record.schoolId}
                              schoolName={record.schoolName}
                            />
                          </td>
                        </motion.tr>
                      ))}
                    </AnimatePresence>
                  )}
                </tbody>
              </table>
            </div>

            {/* Load More / Fetch on Scroll Sentinel */}
            <div ref={loadMoreRef} className="py-1" />
            {(hasNextPage || isFetchingNextPage) && (
              <div className="flex flex-col items-center gap-3 px-5 py-5 border-t border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/20">
                <Button
                  onClick={() => fetchNextPage()}
                  disabled={isFetchingNextPage}
                  className="bg-linear-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white shadow-md px-8"
                >
                  {isFetchingNextPage ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Loading...
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-4 w-4 mr-2" />
                      Load More ({totalRecords - allRecords.length} remaining)
                    </>
                  )}
                </Button>
              </div>
            )}

            {/* Summary */}
            {totalRecords > 0 && (
              <div className="text-sm text-slate-500 dark:text-slate-400 py-3 text-center border-t border-slate-100 dark:border-slate-800/50">
                Showing {allRecords.length} of {totalRecords} school{totalRecords !== 1 ? 's' : ''}
              </div>
            )}
          </>
        )}
      </motion.div>
    </motion.div>
  );
}
