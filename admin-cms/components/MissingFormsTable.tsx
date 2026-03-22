'use client';

import { useState, useRef, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Loader2, Check, ChevronLeft, ChevronRight, Phone } from 'lucide-react';
import { formSubmissionsApi } from '@/services/paper-setter.service';
import { RetryButton } from '@/components/RetryButton';
import { TableRowsSkeleton } from '@/components/TableSkeleton';

const ITEMS_PER_PAGE = 20;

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

interface MissingFormsTableProps {
    formType: string;
    districtId: string;
    searchQuery: string;
    completionStatus: string;
    onTotalChange?: (total: number) => void;
    onMissingFormsCountChange?: (count: number) => void;
}

export function MissingFormsTable({ formType, districtId, searchQuery, completionStatus, onTotalChange, onMissingFormsCountChange }: MissingFormsTableProps) {
    const queryClient = useQueryClient();
    const [page, setPage] = useState(1);

    // Refs for auto-scrolling pagination
    const activePageBtnRef = useRef<HTMLButtonElement>(null);
    const paginationScrollRef = useRef<HTMLDivElement>(null);

    // Fetch missing forms data
    const { data: missingData, isFetching, isLoading, error } = useQuery({
        queryKey: ['form-submissions-missing', formType, districtId, searchQuery, completionStatus, page],
        queryFn: () => formSubmissionsApi.getMissing(
            formType !== 'all' ? formType : undefined,
            page,
            ITEMS_PER_PAGE,
            districtId !== 'all' ? districtId : undefined,
            searchQuery || undefined,
            completionStatus !== 'all' ? completionStatus : undefined
        ),
        placeholderData: (previousData) => previousData,
    });

    const missingSchools = missingData?.data || [];
    const missingTotal = missingData?.total || 0;
    const totalMissing = missingData?.totalMissing ?? 0;
    const totalMissingForms = missingData?.totalMissingForms ?? 0;
    const totalPages = missingData ? Math.ceil((missingData.total || 0) / ITEMS_PER_PAGE) : 1;

    // Reset to page 1 when filters change
    useEffect(() => {
        setPage(1);
    }, [formType, districtId, searchQuery, completionStatus]);

    // Notify parent of total missing count (only schools with missing forms)
    useEffect(() => {
        onTotalChange?.(totalMissing);
    }, [totalMissing, onTotalChange]);

    // Notify parent of total missing forms count (individual form entries)
    useEffect(() => {
        onMissingFormsCountChange?.(totalMissingForms);
    }, [totalMissingForms, onMissingFormsCountChange]);

    // Prefetch next page
    useEffect(() => {
        if (page < totalPages) {
            queryClient.prefetchQuery({
                queryKey: ['form-submissions-missing', formType, districtId, searchQuery, completionStatus, page + 1],
                queryFn: () => formSubmissionsApi.getMissing(
                    formType !== 'all' ? formType : undefined,
                    page + 1,
                    ITEMS_PER_PAGE,
                    districtId !== 'all' ? districtId : undefined,
                    searchQuery || undefined,
                    completionStatus !== 'all' ? completionStatus : undefined
                ),
            });
        }
    }, [page, totalPages, formType, districtId, searchQuery, completionStatus, queryClient]);

    // Auto-scroll pagination container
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

    return (
        <>
            {error ? (
                <RetryButton
                    queryKey={['form-submissions-missing']}
                    message="Failed to load missing forms data"
                />
            ) : (
                <div className={`relative transition-opacity duration-200 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] ${isFetching && !isLoading ? 'opacity-60' : ''}`}>
                    {isFetching && !isLoading && (
                        <div className="absolute inset-0 flex items-center justify-center bg-white/80 dark:bg-slate-900/80 z-10 rounded-xl">
                            <Loader2 className="h-16 w-16 animate-spin text-orange-500" />
                        </div>
                    )}
                    <table className={`w-full border-collapse border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden transition-opacity duration-200 ${isFetching && !isLoading ? 'pointer-events-none select-none' : ''}`}>
                        <thead>
                            <tr className="bg-gradient-to-r from-orange-500 to-red-500 dark:from-orange-600 dark:to-red-600">
                                <th className="text-left py-3.5 px-5 text-white font-semibold text-sm tracking-wide border-r border-orange-400/30 whitespace-nowrap">Sl No.</th>
                                <th className="text-left py-3.5 px-5 text-white font-semibold text-sm tracking-wide border-r border-orange-400/30">School</th>
                                <th className="text-left py-3.5 px-5 text-white font-semibold text-sm tracking-wide border-r border-orange-400/30">Headmaster</th>
                                <th className="text-left py-3.5 px-5 text-white font-semibold text-sm tracking-wide border-r border-orange-400/30">Missing Forms</th>
                                <th className="text-left py-3.5 px-5 text-white font-semibold text-sm tracking-wide">Progress</th>
                            </tr>
                        </thead>
                        <tbody>
                            {isLoading ? (
                                <TableRowsSkeleton rows={10} columns={5} />
                            ) : (
                                <AnimatePresence mode="popLayout">
                                    {missingSchools.length === 0 ? (
                                        <tr>
                                            <td colSpan={5} className="text-center py-12 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700">
                                                <div className="flex flex-col items-center gap-2">
                                                    <Check className="h-10 w-10 text-emerald-400" />
                                                    <span className="text-base">
                                                        {completionStatus === 'completed'
                                                            ? 'No schools with all forms submitted yet'
                                                            : completionStatus === 'missing'
                                                                ? 'No schools with missing forms! 🎉'
                                                                : 'All schools have submitted their forms! 🎉'}
                                                    </span>
                                                </div>
                                            </td>
                                        </tr>
                                    ) : (
                                        missingSchools.map((school, index) => (
                                            <motion.tr
                                                key={school.id}
                                                custom={index}
                                                variants={tableRowVariants}
                                                initial="hidden"
                                                animate="visible"
                                                exit="exit"
                                                layout
                                                className={`border-b border-slate-200 dark:border-slate-700 transition-colors duration-150 hover:bg-orange-50/60 dark:hover:bg-orange-950/10 ${index % 2 === 0 ? 'bg-white dark:bg-slate-900' : 'bg-slate-50/70 dark:bg-slate-800/40'}`}
                                            >
                                                <td className="py-4 px-5 text-slate-600 dark:text-slate-400 font-medium text-center border-r border-slate-100 dark:border-slate-800 w-16">
                                                    {(page - 1) * ITEMS_PER_PAGE + index + 1}
                                                </td>
                                                <td className="py-4 px-5 border-r border-slate-100 dark:border-slate-800">
                                                    <div>
                                                        <p className="text-blue-600 dark:text-blue-400 font-semibold text-[0.94rem]">
                                                            {school.name}
                                                        </p>
                                                        <p className="text-slate-400 dark:text-slate-500 text-xs mt-0.5">
                                                            {school.district?.name || 'No District'} • {school.registration_code}
                                                        </p>
                                                    </div>
                                                </td>
                                                <td className="py-4 px-5 border-r border-slate-100 dark:border-slate-800">
                                                    {school.headmaster ? (
                                                        <div>
                                                            <p className="text-slate-700 dark:text-slate-300 font-medium text-sm">
                                                                {school.headmaster.name}
                                                            </p>
                                                            <p className="text-slate-400 dark:text-slate-500 text-xs mt-0.5 flex items-center gap-1">
                                                                <Phone className="h-3 w-3" />
                                                                {school.headmaster.phone}
                                                            </p>
                                                        </div>
                                                    ) : (
                                                        <span className="text-slate-300 dark:text-slate-600 text-sm italic">No Headmaster</span>
                                                    )}
                                                </td>
                                                <td className="py-4 px-5 border-r border-slate-100 dark:border-slate-800">
                                                    <div className="flex flex-wrap gap-1.5">
                                                        {school.missingForms.length === 0 ? (
                                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-emerald-50 text-emerald-600 border border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-800">
                                                                <Check className="h-3 w-3" />
                                                                All Submitted
                                                            </span>
                                                        ) : (
                                                            school.missingForms.map((form) => (
                                                                <span
                                                                    key={form}
                                                                    className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-medium bg-red-50 text-red-600 border border-red-200 dark:bg-red-950/30 dark:text-red-400 dark:border-red-800"
                                                                >
                                                                    {form.replace('_', ' ')}
                                                                </span>
                                                            ))
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="py-4 px-5">
                                                    <div className="flex items-center gap-3">
                                                        <div className="flex-1 h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden min-w-[80px]">
                                                            <div
                                                                className={`h-full rounded-full transition-all duration-500 ${school.submittedForms === school.totalForms
                                                                    ? 'bg-emerald-500'
                                                                    : school.submittedForms === 0
                                                                        ? 'bg-red-500'
                                                                        : school.submittedForms >= 3
                                                                            ? 'bg-yellow-500'
                                                                            : 'bg-orange-500'
                                                                    }`}
                                                                style={{ width: `${(school.submittedForms / school.totalForms) * 100}%` }}
                                                            />
                                                        </div>
                                                        <span className={`text-sm font-semibold whitespace-nowrap ${school.submittedForms === school.totalForms
                                                            ? 'text-emerald-500 dark:text-emerald-400'
                                                            : school.submittedForms === 0
                                                                ? 'text-red-500 dark:text-red-400'
                                                                : 'text-orange-500 dark:text-orange-400'
                                                            }`}>
                                                            {school.submittedForms}/{school.totalForms}
                                                        </span>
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

            {/* Pagination with page numbers */}
            {missingTotal > ITEMS_PER_PAGE && (
                <div className="flex items-center justify-between mt-4">
                    <p className="text-slate-500 dark:text-slate-400 text-sm">
                        Showing {(page - 1) * ITEMS_PER_PAGE + 1} to {Math.min(page * ITEMS_PER_PAGE, missingTotal)} of {missingTotal} schools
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
                                            className="absolute inset-0 rounded-lg bg-gradient-to-r from-orange-500 to-red-500 dark:from-orange-400 dark:to-red-400 shadow-md shadow-orange-500/20 dark:shadow-orange-400/10"
                                            layoutId="activeMissingPage"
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
    );
}
