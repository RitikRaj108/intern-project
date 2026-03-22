'use client';

import { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useDebounceValue } from 'usehooks-ts';
import { motion, AnimatePresence } from 'framer-motion';
import {
    UserCheck,
    Calendar,
    MapPin,
    Phone,
    ShieldCheck,
    ShieldAlert,
    Image as ImageIcon,
    X,
    Loader2,
    Hash,
    Navigation,
    ChevronDown,
    Search,
} from 'lucide-react';
import { attendanceApi, AttendanceResponse } from '@/services/attendance.service';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { RefreshTableButton } from '@/components/RefreshTableButton';
import { ClearFiltersButton } from '@/components/ClearFiltersButton';

// ========== Animation Variants ==========
const tableRowVariants = {
    hidden: { opacity: 0, y: 12 },
    visible: (i: number) => ({
        opacity: 1,
        y: 0,
        transition: { delay: Math.min(i * 0.03, 0.5), duration: 0.3, ease: 'easeOut' as const },
    }),
    exit: {
        opacity: 0,
        x: -20,
        transition: { duration: 0.15 },
    },
};

const PAGE_SIZE = 20;

function formatDate(dateString: string): string {
    return new Date(dateString).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

function formatDateShort(dateString: string): string {
    return new Date(dateString).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    });
}

function AttendanceSkeleton() {
    return (
        <div className="space-y-0">
            {Array.from({ length: 10 }).map((_, i) => (
                <div
                    key={i}
                    className="flex items-center gap-4 px-5 py-4 border-b border-slate-100 dark:border-slate-800/50 animate-pulse"
                    style={{ animationDelay: `${i * 80}ms` }}
                >
                    <div className="w-8">
                        <Skeleton className="h-4 w-6 rounded-md" />
                    </div>
                    <div className="flex-[1.5] flex items-center gap-2">
                        <Skeleton className="h-8 w-8 rounded-full" />
                        <Skeleton className="h-4 w-28 rounded-md" />
                    </div>
                    <div className="flex-1">
                        <Skeleton className="h-4 w-24 rounded-md" />
                    </div>
                    <div className="flex-1">
                        <Skeleton className="h-6 w-20 rounded-full" />
                    </div>
                    <div className="flex-1">
                        <Skeleton className="h-6 w-18 rounded-full" />
                    </div>
                    <div className="flex-[0.8]">
                        <Skeleton className="h-4 w-16 rounded-md" />
                    </div>
                    <div className="flex-[0.6]">
                        <Skeleton className="h-4 w-14 rounded-md" />
                    </div>
                    <div className="flex-[0.6]">
                        <Skeleton className="h-10 w-10 rounded-lg" />
                    </div>
                    <div className="flex-1">
                        <Skeleton className="h-4 w-28 rounded-md" />
                    </div>
                </div>
            ))}
        </div>
    );
}

export default function OfficerAttendancePage() {
    const [dateFilter, setDateFilter] = useState<string>('');
    const [locationTypeFilter, setLocationTypeFilter] = useState<string>('all');
    const [geofenceFilter, setGeofenceFilter] = useState<string>('all');
    const [lightboxImage, setLightboxImage] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useDebounceValue('', 500);

    const hasLoadedOnce = useRef(false);

    // Fetch attendance with infinite query
    const {
        data,
        isLoading,
        isFetching,
        isFetchingNextPage,
        error,
        hasNextPage,
        fetchNextPage,
    } = useInfiniteQuery<AttendanceResponse>({
        queryKey: ['officer-attendance', dateFilter, locationTypeFilter, geofenceFilter, debouncedSearch],
        queryFn: ({ pageParam = 0 }) =>
            attendanceApi.getAll(
                PAGE_SIZE,
                pageParam as number,
                dateFilter || undefined,
                locationTypeFilter !== 'all' ? locationTypeFilter : undefined,
                geofenceFilter !== 'all' ? geofenceFilter : undefined,
                debouncedSearch || undefined,
            ),
        getNextPageParam: (lastPage, allPages) => {
            if (!lastPage.hasMore) return undefined;
            return allPages.length * PAGE_SIZE;
        },
        initialPageParam: 0,
        maxPages: 5,
        placeholderData: (prev) => prev,
    });

    // Flatten all pages
    const allRecords = useMemo(() => {
        return data?.pages.flatMap((page) => page.data) ?? [];
    }, [data]);

    const total = data?.pages[0]?.total ?? 0;

    useEffect(() => {
        if (allRecords.length > 0 || (!isLoading && data)) {
            hasLoadedOnce.current = true;
        }
    }, [allRecords.length, isLoading, data]);

    const handleLoadMore = useCallback(() => {
        if (hasNextPage && !isFetchingNextPage) {
            fetchNextPage();
        }
    }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

    // Close lightbox on Escape
    useEffect(() => {
        const handleKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setLightboxImage(null);
        };
        window.addEventListener('keydown', handleKey);
        return () => window.removeEventListener('keydown', handleKey);
    }, []);

    const hasActiveFilters = dateFilter || locationTypeFilter !== 'all' || geofenceFilter !== 'all' || searchQuery;

    const clearFilters = () => {
        setDateFilter('');
        setLocationTypeFilter('all');
        setGeofenceFilter('all');
        setSearchQuery('');
        setDebouncedSearch('');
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
                        className="p-2 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-lg"
                        whileHover={{ scale: 1.05, rotate: 3 }}
                        whileTap={{ scale: 0.95 }}
                    >
                        <UserCheck className="h-5 w-5 text-white" />
                    </motion.div>
                    <div>
                        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Officer Attendance</h1>
                        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                            Attendance records marked by NBSE/SEBA officers
                            {total > 0 && (
                                <span className="ml-2 inline-flex items-center rounded-full bg-blue-100 dark:bg-blue-900/30 px-2.5 py-0.5 text-xs font-medium text-blue-800 dark:text-blue-300">
                                    {total} records
                                </span>
                            )}
                        </p>
                    </div>
                </div>
                <RefreshTableButton queryKey={['officer-attendance', dateFilter, locationTypeFilter, geofenceFilter, debouncedSearch]} isFetching={isFetching} />
            </div>

            {/* Filters */}
            <motion.div
                className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1, duration: 0.3 }}
            >
                <div className="flex flex-wrap gap-4 items-end">
                    {/* Search */}
                    <div className="flex-[1.5] min-w-[220px]">
                        <label className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5 block uppercase tracking-wider">Search Officer</label>
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                            <Input
                                placeholder="Name, email, or phone..."
                                value={searchQuery}
                                onChange={(e) => {
                                    setSearchQuery(e.target.value);
                                    setDebouncedSearch(e.target.value);
                                }}
                                className="pl-9 bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400"
                            />
                        </div>
                    </div>
                    <div className="flex-1 min-w-[180px]">
                        <label className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5 block uppercase tracking-wider">Date</label>
                        <div className="relative">
                            <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                            <Input
                                type="date"
                                value={dateFilter}
                                onChange={(e) => setDateFilter(e.target.value)}
                                className="pl-9 bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                            />
                        </div>
                    </div>

                    <div className="flex-1 min-w-[160px]">
                        <label className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5 block uppercase tracking-wider">Location Type</label>
                        <Select value={locationTypeFilter} onValueChange={setLocationTypeFilter}>
                            <SelectTrigger className="bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white">
                                <SelectValue placeholder="All Types" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All Types</SelectItem>
                                <SelectItem value="PICKUP">Pickup</SelectItem>
                                <SelectItem value="DESTINATION">Destination</SelectItem>
                                <SelectItem value="SELFIE">Daily Selfie</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="flex-1 min-w-[160px]">
                        <label className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5 block uppercase tracking-wider">Geofence</label>
                        <Select value={geofenceFilter} onValueChange={setGeofenceFilter}>
                            <SelectTrigger className="bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white">
                                <SelectValue placeholder="All" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">All</SelectItem>
                                <SelectItem value="true">Within Geofence</SelectItem>
                                <SelectItem value="false">Outside Geofence</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    <ClearFiltersButton
                        hasActiveFilters={!!hasActiveFilters}
                        onClear={clearFilters}
                    />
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
                    <AttendanceSkeleton />
                ) : (
                    <>
                        <div className="relative">
                            {isFetching && !isLoading && !isFetchingNextPage && (
                                <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/60 dark:bg-slate-900/60 z-10 backdrop-blur-[2px]">
                                    <Loader2 className="h-10 w-10 animate-spin text-blue-500" />
                                    <span className="mt-2 text-sm font-medium text-blue-600 dark:text-blue-400">Refreshing...</span>
                                </div>
                            )}

                            <table className="w-full">
                                <thead>
                                    <tr className="bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-700 dark:to-indigo-700">
                                        <th className="text-left py-3.5 px-5 text-white font-semibold text-xs uppercase tracking-wider whitespace-nowrap">
                                            <Hash className="w-3.5 h-3.5 inline mr-1" />
                                            #
                                        </th>
                                        <th className="text-left py-3.5 px-5 text-white font-semibold text-xs uppercase tracking-wider">
                                            Officer
                                        </th>
                                        <th className="text-left py-3.5 px-5 text-white font-semibold text-xs uppercase tracking-wider">
                                            <Phone className="w-3.5 h-3.5 inline mr-1" />
                                            Phone
                                        </th>
                                        <th className="text-left py-3.5 px-5 text-white font-semibold text-xs uppercase tracking-wider">
                                            Task Code
                                        </th>
                                        <th className="text-left py-3.5 px-5 text-white font-semibold text-xs uppercase tracking-wider">
                                            Location Type
                                        </th>
                                        <th className="text-left py-3.5 px-5 text-white font-semibold text-xs uppercase tracking-wider">
                                            <ShieldCheck className="w-3.5 h-3.5 inline mr-1" />
                                            Geofence
                                        </th>
                                        <th className="text-left py-3.5 px-5 text-white font-semibold text-xs uppercase tracking-wider">
                                            <Navigation className="w-3.5 h-3.5 inline mr-1" />
                                            Distance
                                        </th>
                                        <th className="text-left py-3.5 px-5 text-white font-semibold text-xs uppercase tracking-wider">
                                            <ImageIcon className="w-3.5 h-3.5 inline mr-1" />
                                            Photo
                                        </th>
                                        <th className="text-left py-3.5 px-5 text-white font-semibold text-xs uppercase tracking-wider">
                                            <Calendar className="w-3.5 h-3.5 inline mr-1" />
                                            Date
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <AnimatePresence mode="popLayout">
                                        {allRecords.length === 0 && !isLoading ? (
                                            <tr>
                                                <td colSpan={9} className="px-4 py-16 text-center">
                                                    <motion.div
                                                        initial={{ opacity: 0, scale: 0.9 }}
                                                        animate={{ opacity: 1, scale: 1 }}
                                                    >
                                                        <UserCheck className="w-12 h-12 mx-auto text-slate-300 dark:text-slate-700 mb-3" />
                                                        <p className="text-slate-500 dark:text-slate-400 font-medium">
                                                            No attendance records found
                                                        </p>
                                                        <p className="text-slate-400 dark:text-slate-500 text-sm mt-1">
                                                            {dateFilter
                                                                ? `No records for ${formatDateShort(dateFilter)}`
                                                                : 'Attendance records will appear here once officers mark attendance'}
                                                        </p>
                                                    </motion.div>
                                                </td>
                                            </tr>
                                        ) : (
                                            allRecords.map((record, index) => (
                                                <motion.tr
                                                    key={record.id}
                                                    custom={index}
                                                    variants={tableRowVariants}
                                                    initial="hidden"
                                                    animate="visible"
                                                    exit="exit"
                                                    className={`border-b border-slate-100 dark:border-slate-800/50 hover:bg-blue-50/50 dark:hover:bg-blue-500/5 transition-colors duration-150 ${index % 2 === 0 ? 'bg-white dark:bg-slate-900' : 'bg-slate-50/70 dark:bg-slate-800/40'}`}
                                                >
                                                    {/* Sl No */}
                                                    <td className="px-5 py-4 text-sm text-slate-500 dark:text-slate-400 font-mono text-center">
                                                        {index + 1}
                                                    </td>

                                                    {/* Officer Name */}
                                                    <td className="px-5 py-4">
                                                        <div className="flex items-center gap-2.5">
                                                            {record.officer_profile_image ? (
                                                                <img
                                                                    src={record.officer_profile_image}
                                                                    alt={record.officer_name}
                                                                    className="w-8 h-8 rounded-full object-cover ring-2 ring-blue-100 dark:ring-blue-900/30"
                                                                />
                                                            ) : (
                                                                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-sm">
                                                                    <span className="text-xs font-bold text-white">
                                                                        {record.officer_name.charAt(0)}
                                                                    </span>
                                                                </div>
                                                            )}
                                                            <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                                                                {record.officer_name}
                                                            </span>
                                                        </div>
                                                    </td>

                                                    {/* Phone */}
                                                    <td className="px-5 py-4 text-sm text-slate-600 dark:text-slate-300 font-mono">
                                                        {record.officer_phone}
                                                    </td>

                                                    {/* Task Code */}
                                                    <td className="px-5 py-4">
                                                        {record.task_code ? (
                                                            <span className="inline-flex items-center rounded-md bg-violet-50 dark:bg-violet-900/20 px-2.5 py-1 text-xs font-semibold text-violet-700 dark:text-violet-300 ring-1 ring-inset ring-violet-700/10 dark:ring-violet-500/20">
                                                                {record.task_code}
                                                            </span>
                                                        ) : (
                                                            <span className="text-slate-400 dark:text-slate-600">&mdash;</span>
                                                        )}
                                                    </td>

                                                    {/* Location Type */}
                                                    <td className="px-5 py-4">
                                                        <span
                                                            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${record.location_type === 'SELFIE'
                                                                ? 'bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 ring-1 ring-inset ring-blue-600/20 dark:ring-blue-500/20'
                                                                : record.location_type === 'PICKUP'
                                                                    ? 'bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 ring-1 ring-inset ring-amber-600/20 dark:ring-amber-500/20'
                                                                    : 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 ring-1 ring-inset ring-emerald-600/20 dark:ring-emerald-500/20'
                                                                }`}
                                                        >
                                                            <MapPin className="w-3 h-3" />
                                                            {record.location_type === 'SELFIE' ? 'Daily Selfie' : record.location_type}
                                                        </span>
                                                    </td>

                                                    {/* Geofence */}
                                                    <td className="px-5 py-4">
                                                        {record.location_type === 'SELFIE' ? (
                                                            <span className="text-slate-400 dark:text-slate-600">&mdash;</span>
                                                        ) : record.is_within_geofence ? (
                                                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-green-600 dark:text-green-400 bg-green-50 dark:bg-green-900/20 px-2.5 py-1 rounded-full ring-1 ring-inset ring-green-600/20 dark:ring-green-500/20">
                                                                <ShieldCheck className="w-3.5 h-3.5" />
                                                                Within
                                                            </span>
                                                        ) : (
                                                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-500 dark:text-red-400 bg-red-50 dark:bg-red-900/20 px-2.5 py-1 rounded-full ring-1 ring-inset ring-red-600/20 dark:ring-red-500/20">
                                                                <ShieldAlert className="w-3.5 h-3.5" />
                                                                Outside
                                                            </span>
                                                        )}
                                                    </td>

                                                    {/* Distance */}
                                                    <td className="px-5 py-4 text-sm font-medium text-slate-600 dark:text-slate-300">
                                                        {record.distance_from_target
                                                            ? <span className="font-mono">{record.distance_from_target} m</span>
                                                            : <span className="text-slate-400 dark:text-slate-600">&#8212;</span>}
                                                    </td>

                                                    {/* Photo */}
                                                    <td className="px-5 py-4">
                                                        {record.image_url ? (
                                                            <button
                                                                onClick={() => setLightboxImage(record.image_url)}
                                                                className="group relative w-10 h-10 rounded-lg overflow-hidden border-2 border-slate-200 dark:border-slate-600 hover:border-blue-400 dark:hover:border-blue-500 hover:ring-2 hover:ring-blue-500/30 transition-all shadow-sm"
                                                            >
                                                                <img
                                                                    src={record.image_url}
                                                                    alt="Attendance"
                                                                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-200"
                                                                />
                                                            </button>
                                                        ) : (
                                                            <span className="text-slate-400 dark:text-slate-600 text-xs italic">No photo</span>
                                                        )}
                                                    </td>

                                                    {/* Date */}
                                                    <td className="px-5 py-4 text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap">
                                                        {formatDate(record.created_at)}
                                                    </td>
                                                </motion.tr>
                                            ))
                                        )}
                                    </AnimatePresence>
                                </tbody>
                            </table>
                        </div>

                        {/* Load More */}
                        {hasNextPage && (
                            <div className="flex justify-center px-4 py-5 border-t border-blue-100 dark:border-slate-700 bg-gradient-to-r from-blue-50/50 to-indigo-50/50 dark:from-slate-800/20 dark:to-slate-800/10">
                                <motion.button
                                    onClick={handleLoadMore}
                                    disabled={isFetchingNextPage}
                                    className="inline-flex items-center gap-2 px-8 py-2.5 rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 disabled:opacity-50 text-white text-sm font-semibold transition-all shadow-md shadow-blue-500/25 hover:shadow-lg hover:shadow-blue-500/30 border-0"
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
                        )}

                        {/* Summary */}
                        {allRecords.length > 0 && (
                            <div className="px-5 py-3 bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-slate-800/30 dark:to-slate-800/20 border-t border-blue-100 dark:border-slate-700 text-sm text-blue-700 dark:text-blue-400 font-medium">
                                Showing {allRecords.length} of {total} record{total !== 1 ? 's' : ''}
                            </div>
                        )}
                    </>
                )}
            </motion.div>

            {/* Error */}
            {error && (
                <div className="rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 p-4 text-center">
                    <p className="text-sm text-red-600 dark:text-red-400">
                        Failed to load attendance records. Please try again.
                    </p>
                </div>
            )}

            {/* Lightbox */}
            <AnimatePresence>
                {lightboxImage && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
                        onClick={() => setLightboxImage(null)}
                    >
                        <motion.div
                            initial={{ scale: 0.8, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.8, opacity: 0 }}
                            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
                            className="relative max-w-2xl max-h-[80vh] rounded-xl overflow-hidden shadow-2xl"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <button
                                onClick={() => setLightboxImage(null)}
                                className="absolute top-3 right-3 z-10 p-1.5 rounded-full bg-black/40 hover:bg-black/60 text-white transition-colors"
                            >
                                <X className="w-5 h-5" />
                            </button>
                            <img
                                src={lightboxImage}
                                alt="Attendance Photo"
                                className="w-full h-full object-contain bg-white dark:bg-slate-900"
                            />
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </motion.div>
    );
}
