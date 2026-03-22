'use client';

import { useState, useMemo, useEffect, useRef } from 'react';
import { useAuthStore } from '@/lib/store';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { AnimatedCheckbox } from '@/components/AnimatedCheckbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Search,
  Mail,
  Loader2,
  Users,
  Filter,
  Hash,
  Building2,
  GraduationCap,
  Briefcase,
  BookOpen,
  Bell,
  Eye,
  Phone,
  User as UserIcon,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { useDebounceValue, useLocalStorage } from 'usehooks-ts';
import {
  useGetUsers,
  useGetDistricts,
  useGetSchools,
  useGetClasses,
  useGetSubjects,
} from '@/services/user.service';
import { userStarsApi } from '@/services/paper-setter.service';
import { usersApi } from '@/services/api';
import { UserRole, User } from '@/types';
import { UserStatusToggle } from '@/components/UserStatusToggle';
import { DownloadXlsxButton } from '@/components/DownLoadXlxsButton';
import { StarButton } from '@/components/StarButton';
import { SendNotificationDialog } from '@/components/SendNotificationDialog';
import { RetryButton } from '@/components/RetryButton';
import { TableRowsSkeleton } from '@/components/TableSkeleton';
import { RefreshTableButton } from '@/components/RefreshTableButton';
import { ResetDeviceButton } from '@/components/ResetDeviceButton';
import { ClearFiltersButton } from '@/components/ClearFiltersButton';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import CopyEmailButton from '@/components/CopyEmailButton';

// Animation variants
const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1
    }
  }
};

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 }
};

const tableRowVariants = {
  hidden: { opacity: 0, x: -20 },
  visible: (i: number) => ({
    opacity: 1,
    x: 0,
    transition: {
      delay: i * 0.02,
      duration: 0.15,
      ease: "easeOut" as const
    }
  }),
};

const cardVariants = {
  hidden: { opacity: 0, scale: 0.95 },
  visible: {
    opacity: 1,
    scale: 1,
    transition: { duration: 0.3 }
  }
};

// Role display labels
const roleLabels: Record<string, string> = {
  [UserRole.HEADMASTER]: 'Headmasters',
  [UserRole.TEACHER]: 'Teachers',
  [UserRole.SEBA_OFFICER]: 'NBSE Officers',
  [UserRole.CENTER_SUPERINTENDENT]: 'Center Superintendents (CS)',
  'TEACHERS_AND_HEADMASTERS': 'Teachers & Headmasters',
};

// Filter out admin roles for display
const displayRoles = [
  UserRole.HEADMASTER,
  UserRole.TEACHER,
  UserRole.SEBA_OFFICER,
  UserRole.CENTER_SUPERINTENDENT,
  'TEACHERS_AND_HEADMASTERS',
];

// Subject coordinators can only see Teachers and Center Superintendent
const subjectCoordinatorRoles = [
  UserRole.TEACHER,
  UserRole.CENTER_SUPERINTENDENT,
];

export default function UsersPage() {
  // Filter states (persisted in localStorage)
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useDebounceValue('', 500);
  const [roleFilter, setRoleFilter, removeRole] = useLocalStorage('users-roleFilter', 'all');
  const [districtFilter, setDistrictFilter, removeDistrict] = useLocalStorage('users-districtFilter', 'all');
  const [schoolFilter, setSchoolFilter] = useLocalStorage('users-schoolFilter', 'all');
  const [schoolSearchQuery, setSchoolSearchQuery] = useState('');
  const [classFilter, setClassFilter] = useLocalStorage('users-classFilter', 'all');
  const [subjectFilter, setSubjectFilter] = useLocalStorage('users-subjectFilter', 'all');
  const [showOnlyInactive, setShowOnlyInactive] = useLocalStorage('users-showOnlyInactive', false);
  const [currentPage, setCurrentPage] = useLocalStorage('users-currentPage', 1);
  const itemsPerPage = 25;

  // Dialogs state
  const [userDetailDialogOpen, setUserDetailDialogOpen] = useState(false);
  const [selectedUserForDetail, setSelectedUserForDetail] = useState<User | null>(null);

  // Debounce search input using useDebounceValue — page reset handled in onChange

  // Build API filters (excluding SUBJECT_COORDINATOR and ASSISTANT roles)
  // For SUBJECT_COORDINATOR: apply implicit class and subject filtering
  const role = useAuthStore((s) => s.role);
  const coordinatorSubject = useAuthStore((s) => s.coordinatorSubject);
  const coordinatorClassGroup = useAuthStore((s) => s.coordinatorClassGroup);

  // Check if current user is a SUBJECT_COORDINATOR
  const isSubjectCoordinator = role === UserRole.SUBJECT_COORDINATOR;

  // Get class levels from class group (e.g., '8-10' -> [8, 9, 10])
  const getClassLevelsFromGroup = (group: string | null): number[] => {
    if (!group) return [];
    if (group === '8-10') return [8, 9, 10];
    if (group === '11-12') return [11, 12];
    return [];
  };


  // API filters for fetching users (server side filtering)
  const apiFilters = useMemo(() => {
    const filters: any = {
      page: currentPage,
      limit: itemsPerPage,
      exclude_roles: ['SUBJECT_COORDINATOR', 'ASSISTANT'],
    };

    // For SUBJECT_COORDINATOR: apply implicit filters from login
    if (isSubjectCoordinator) {
      // Always filter by coordinator's subject
      if (coordinatorSubject) {
        filters.subject = coordinatorSubject;
      }
      // Filter by class levels from class group
      const classLevels = getClassLevelsFromGroup(coordinatorClassGroup);
      if (classLevels.length > 0) {
        filters.class_levels = classLevels; // Backend should accept array of class levels
      }
    } else {
      // For other roles: use manual filter selections
      if (classFilter !== 'all') filters.class_level = parseInt(classFilter);
      if (subjectFilter !== 'all') filters.subject = subjectFilter;
    }

    if (roleFilter !== 'all') {
      if (roleFilter === UserRole.CENTER_SUPERINTENDENT) {
        // CENTER_SUPERINTENDENT is not a real role - filter by is_center_superintendent flag
        filters.is_center_superintendent = true;
      } else if (roleFilter === 'TEACHERS_AND_HEADMASTERS') {
        // Composite filter: exclude SEBA_OFFICER to show only Teachers & Headmasters
        filters.exclude_roles = ['SUBJECT_COORDINATOR', 'ASSISTANT', 'SEBA_OFFICER'];
      } else {
        filters.role = roleFilter;
      }
    }
    if (districtFilter !== 'all') filters.district_id = districtFilter;
    if (schoolFilter !== 'all') filters.school_id = schoolFilter;
    if (debouncedSearch) filters.search = debouncedSearch;
    if (showOnlyInactive) filters.is_active = false;
    return filters;
  }, [currentPage, roleFilter, districtFilter, schoolFilter, classFilter, subjectFilter, debouncedSearch, showOnlyInactive, isSubjectCoordinator, coordinatorSubject, coordinatorClassGroup]);


  // ❌ Never use useInfiniteQuery for textbook-style paginated tables
  //    (Page numbers: 1, 2, 3, jump to page N)
  //
  // ✅ useQuery → classic pagination
  //    - Server-side pagination (page, limit)
  //    - Direct page jumps
  //    - Predictable cache per page
  //
  // ✅ useInfiniteQuery → infinite scroll / "Load more"
  //    - Sequential data loading
  //    - Cursor-based pagination
  //    - Appends data instead of replacing
  //
  // Rule of thumb:
  // If users can jump to a specific page → useQuery
  // If users only scroll forward → useInfiniteQuery

  // Never use useInfiniteQuery for textbook paginated tables
  // useQuery -> textbook paginated tables
  // useInfiniteQuery -> infinite scroll / load more -> sequential data loading
  // Infinite scroll -> audit logs,( load more button OR auto load on scroll )

  // Never do overfetching Fetch what frontend needs

  // server side filtering always if there is pagination 
  // client side filtering if no pagination (eg. subjects table)

  // Fetch data with server-side pagination
  const { data: usersResponse, isLoading, isFetching, isError, error } = useGetUsers(apiFilters);
  const users = usersResponse?.data || [];
  const totalPages = usersResponse?.totalPages || 1;
  const totalUsers = usersResponse?.total || 0;

  const { data: districts = [] } = useGetDistricts();
  const { data: schools = [], isFetching: isFetchingSchools } = useGetSchools(districtFilter !== 'all' ? districtFilter : undefined);
  const { data: classes = [] } = useGetClasses();
  const { data: subjects = [] } = useGetSubjects();

  // Fetch starred user IDs
  const { data: starredUserIds = [] } = useQuery({
    queryKey: ['starred-users'],
    queryFn: userStarsApi.getStarredIds,
  });

  const queryClient = useQueryClient();

  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
  const [notificationDialogOpen, setNotificationDialogOpen] = useState(false);
  const [currentUserForNotification, setCurrentUserForNotification] = useState<string | null>(null);

  // Track if this is the initial mount to prevent resetting school filter on page load
  const isInitialMount = useRef(true);
  const prevDistrictFilter = useRef(districtFilter);

  // Track if data has ever been loaded — skeletons only show before this becomes true
  const hasLoadedOnce = useRef(false);

  // Refs for auto-scrolling pagination without scrolling the whole page
  const activePageBtnRef = useRef<HTMLButtonElement>(null);
  const paginationScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isLoading && users.length > 0) {
      hasLoadedOnce.current = true;
    }
  }, [isLoading, users.length]);

  // Reset school filter when district changes (but not on initial mount)
  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      prevDistrictFilter.current = districtFilter;
      return;
    }
    // Only reset if district actually changed
    if (prevDistrictFilter.current !== districtFilter) {
      setSchoolFilter('all');
      prevDistrictFilter.current = districtFilter;
    }
  }, [districtFilter, setSchoolFilter]);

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
  }, [currentPage, totalPages]);

  // Prefetch next page
  useEffect(() => {
    if (currentPage < totalPages) {
      const nextFilters = { ...apiFilters, page: currentPage + 1 };
      queryClient.prefetchQuery({
        queryKey: ['users', nextFilters],
        queryFn: () => usersApi.getAll(nextFilters),
      });
    }
  }, [currentPage, totalPages, apiFilters, queryClient]);

  // Reset page when filters change
  const resetPage = () => setCurrentPage(1);

  // Helper to get school and district info
  const getSchoolAndDistrict = (user: User) => {
    if (user.faculty?.school) {
      const school = user.faculty.school;
      const district = school.district?.name || '';
      return `${school.name}${district ? ` - ${district}` : ''}`;
    }
    return '-';
  };

  // Helper to get classes and subjects
  const getClassesAndSubjects = (user: User) => {
    if (!user.faculty?.teaching_assignments?.length) return '-';

    const assignments = user.faculty.teaching_assignments;
    const formatted = assignments.map(ta => `Class ${ta.class_level} (${ta.subject})`);
    return formatted.join(', ');
  };

  const handleSelectUser = (userId: string, checked: boolean) => {
    if (checked) {
      setSelectedUsers([...selectedUsers, userId]);
    } else {
      setSelectedUsers(selectedUsers.filter((id) => id !== userId));
    }
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedUsers(users.map((user) => user.id));
    } else {
      setSelectedUsers([]);
    }
  };

  const openNotificationDialog = (userId?: string) => {
    setCurrentUserForNotification(userId || null);
    setNotificationDialogOpen(true);
  };

  // Export users as CSV and trigger download
  const exportUsersAsCSV = (usersToExport: User[]) => {
    if (!usersToExport || usersToExport.length === 0) return;

    const headers = [
      'Name',
      'Phone',
      'Email',
      'Role',
      'School',
      'District',
      'ClassesAndSubjects',
      'Active',
    ];

    const rows = usersToExport.map((u) => {
      const schoolAndDistrict = getSchoolAndDistrict(u).replace(/,/g, '');
      const classesSubjects = getClassesAndSubjects(u).replace(/,/g, '');
      return [
        u.name,
        u.phone,
        u.email || '',
        u.role,
        schoolAndDistrict,
        u.faculty?.school?.district?.name || '',
        classesSubjects,
        u.is_active ? 'Yes' : 'No',
      ];
    });

    const csvContent = [headers, ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `users-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  // Define table loading/error content
  const tableContent = () => {
    // Only show skeletons on the very first load ever (before any data has been fetched)
    // After that, the pulse overlay handles all subsequent loading states
    if (isLoading && !hasLoadedOnce.current) {
      return (
        <tbody>
          <TableRowsSkeleton rows={15} columns={8} />
        </tbody>
      );
    }

    if (isError) {
      return (
        <tbody>
          <tr>
            <td colSpan={8} className="py-16">
              <RetryButton
                queryKey={['users', apiFilters]}
                message="Failed to load users"
                subMessage={typeof error?.message === 'string' ? error.message : undefined}
              />
            </td>
          </tr>
        </tbody>
      );
    }

    if (users.length === 0 && !isFetching) {
      return (
        <tbody>
          <tr>
            <td colSpan={8} className="py-16 bg-white dark:bg-transparent">
              <motion.div
                className="text-center"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
              >
                <Users className="h-16 w-16 text-slate-400 dark:text-slate-700 mx-auto mb-4" />
                <div className="text-slate-600 dark:text-slate-400 text-lg">No users found</div>
                <p className="text-slate-500 text-sm mt-2">Try adjusting your filters</p>
              </motion.div>
            </td>
          </tr>
        </tbody>
      );
    }

    return (
      <AnimatePresence mode="popLayout">
        {users.map((user, index) => {
          const isHeadmaster = user.role === 'HEADMASTER';
          return (
            <motion.tr
              key={user.id}
              custom={index}
              variants={tableRowVariants}
              initial="hidden"
              animate="visible"
              className={`border-b cursor-pointer transition-colors duration-150 ${selectedUsers.includes(user.id)
                ? 'bg-blue-50/80 dark:bg-blue-500/10 border-slate-100 dark:border-slate-800/50 hover:bg-blue-100/80 dark:hover:bg-blue-500/15'
                : 'border-slate-100 dark:border-slate-800/50 hover:bg-blue-50/50 dark:hover:bg-blue-500/5'
                }`}
            >
              <td className="py-4 px-5">
                <div className="flex items-center gap-3">
                  <AnimatedCheckbox
                    checked={selectedUsers.includes(user.id)}
                    onCheckedChange={(checked) => handleSelectUser(user.id, checked as boolean)}
                  />
                  <span className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 px-2.5 py-1 rounded-full text-sm font-mono">
                    {(currentPage - 1) * itemsPerPage + index + 1}
                  </span>
                </div>
              </td>
              <td className="py-4 px-5">
                <div className="flex items-center gap-2">
                  <span className={`font-medium ${isHeadmaster ? 'text-blue-700 dark:text-blue-400' : 'text-blue-600 dark:text-blue-400'}`}>{user.name}</span>
                  {isHeadmaster && (
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-100 dark:bg-blue-500/20 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30 uppercase tracking-wide">
                      HM
                    </span>
                  )}
                </div>
              </td>
              <td className="py-4 px-5 text-slate-700 dark:text-slate-300">
                {user.faculty?.highest_qualification || '-'}
              </td>
              <td className="py-4 px-5 text-slate-700 dark:text-slate-300">
                {user.faculty?.years_of_experience
                  ? `${user.faculty.years_of_experience} Years`
                  : '-'}
              </td>
              <td className="py-4 px-5 text-slate-700 dark:text-slate-300 max-w-xs">
                <span className="line-clamp-2">{getSchoolAndDistrict(user)}</span>
              </td>
              <td className="py-4 px-5 text-slate-700 dark:text-slate-300 max-w-xs">
                <span>{getClassesAndSubjects(user)}</span>
              </td>
              <td className="py-4 px-5">
                <div className="flex items-center gap-2">
                  {/* View Details Button */}
                  <motion.button
                    onClick={() => {
                      setSelectedUserForDetail(user);
                      setUserDetailDialogOpen(true);
                    }}
                    className="p-2 text-slate-500 dark:text-slate-400 hover:text-purple-500 dark:hover:text-purple-400 hover:bg-slate-100 dark:hover:bg-slate-700/50 rounded-lg transition-all"
                    title="View Details"
                    whileHover={{ scale: 1.1 }}
                    whileTap={{ scale: 0.9 }}
                  >
                    <Eye className="h-5 w-5" />
                  </motion.button>

                  <UserStatusToggle userId={user.id} isActive={user.is_active} />
                  <motion.button
                    onClick={() => openNotificationDialog(user.id)}
                    className="p-2 text-slate-500 dark:text-slate-400 hover:text-blue-500 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-700/50 rounded-lg transition-all"
                    title="Send Notification"
                    whileHover={{ scale: 1.1 }}
                    whileTap={{ scale: 0.9 }}
                  >
                    <Mail className="h-5 w-5" />
                  </motion.button>
                  <ResetDeviceButton userId={user.id} userName={user.name} />
                  <StarButton
                    userId={user.id}
                    isStarred={starredUserIds.includes(user.id)}
                  />
                </div>
              </td>
            </motion.tr>
          );
        })}
      </AnimatePresence>
    );
  };

  return (
    <motion.div
      className="space-y-8 p-2"
      variants={containerVariants}
      initial="hidden"
      animate="visible"
    >
      {/* Header */}
      <motion.div variants={itemVariants}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <motion.div
              className="p-2 bg-linear-to-br from-blue-500 to-purple-600 rounded-lg"
              whileHover={{ scale: 1.05, rotate: 5 }}
              whileTap={{ scale: 0.95 }}
            >
              <Users className="h-6 w-6 text-white" />
            </motion.div>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white">User Management</h1>
              <p className="text-slate-500 dark:text-slate-400 text-sm">Manage all users and their permissions</p>
            </div>
            <Badge className="bg-blue-500/20 text-blue-400 border border-blue-500/30 px-3 py-1 text-sm font-medium">
              {totalUsers} users
            </Badge>
          </div>
          <div className="flex items-center gap-3">
            <RefreshTableButton queryKey={['users', apiFilters]} isFetching={isFetching} />
            <DownloadXlsxButton
              onDownload={() => exportUsersAsCSV(users)}
              disabled={users.length === 0}
            />
          </div>
        </div>
      </motion.div>

      {/* Filters Card */}
      <motion.div
        className="bg-linear-to-br from-white via-slate-50 to-slate-100 dark:from-slate-900 dark:via-slate-900 dark:to-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700/50 p-6 shadow-xl"
        variants={cardVariants}
      >
        <div className="flex items-center gap-2 mb-4">
          <Filter className="h-5 w-5 text-blue-500 dark:text-blue-400" />
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white">Filters</h3>
        </div>

        {/* Search */}
        <motion.div className="mb-4" variants={itemVariants}>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-slate-500" />
            <Input
              placeholder="Search by Name / Email / Phone Number"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setDebouncedSearch(e.target.value);
                setCurrentPage(1);
              }}
              className="bg-slate-100 dark:bg-slate-800/50 border-slate-300 dark:border-slate-600 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 pl-10 focus:border-blue-500 focus:ring-blue-500/20 transition-all"
            />
          </div>
        </motion.div>

        {/* Filter Dropdowns */}
        <motion.div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4" variants={itemVariants}>
          <Select value={roleFilter} onValueChange={(v) => { setRoleFilter(v); resetPage(); }}>
            <SelectTrigger className="bg-slate-100 dark:bg-slate-800/50 border-slate-300 dark:border-slate-600 text-slate-900 dark:text-white focus:border-blue-500 transition-all">
              <SelectValue placeholder="User Type" />
            </SelectTrigger>
            <SelectContent className="bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700">
              <SelectItem value="all" className="text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-700">All User Types</SelectItem>
              {(isSubjectCoordinator ? subjectCoordinatorRoles : displayRoles).map((role) => (
                <SelectItem key={role} value={role} className="text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-700">
                  {roleLabels[role]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={districtFilter} onValueChange={(v) => { setDistrictFilter(v); resetPage(); }}>
            <SelectTrigger className="bg-slate-100 dark:bg-slate-800/50 border-slate-300 dark:border-slate-600 text-slate-900 dark:text-white focus:border-blue-500 transition-all">
              <SelectValue placeholder="District" />
            </SelectTrigger>
            <SelectContent className="bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700">
              <SelectItem value="all" className="text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-700">All Districts</SelectItem>
              {districts.map((district) => (
                <SelectItem key={district.id} value={district.id} className="text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-700">
                  {district.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={schoolFilter} onValueChange={(v) => { setSchoolFilter(v); setSchoolSearchQuery(''); resetPage(); }}>
            <SelectTrigger className="bg-slate-100 dark:bg-slate-800/50 border-slate-300 dark:border-slate-600 text-slate-900 dark:text-white focus:border-blue-500 transition-all">
              {isFetchingSchools ? (
                <span className="flex items-center gap-2 text-black dark:text-white">
                  All Schools
                </span>
              ) : (
                <SelectValue placeholder="School" />
              )}
            </SelectTrigger>
            <SelectContent className="bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 p-0" position="popper" sideOffset={4}>
              {isFetchingSchools ? (
                <div className="flex items-center justify-center gap-2 py-6 text-slate-400">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span className="text-sm">Loading schools...</span>
                </div>
              ) : (
                <>
                  <div className="bg-white dark:bg-slate-800 p-2 border-b border-slate-200 dark:border-slate-700">
                    <input
                      type="text"
                      placeholder="Search schools..."
                      value={schoolSearchQuery}
                      onChange={(e) => setSchoolSearchQuery(e.target.value)}
                      className="w-full px-3 py-1.5 text-sm bg-slate-100 dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded-md text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      onKeyDown={(e) => e.stopPropagation()}
                    />
                  </div>
                  <div className="max-h-60 overflow-y-auto p-1">
                    <SelectItem value="all" className="text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-700">All Schools</SelectItem>
                    {(() => {
                      const filtered = schoolSearchQuery
                        ? schools.filter(s => s.name?.toLowerCase().includes(schoolSearchQuery.toLowerCase()))
                        : schools;
                      const capped = filtered.slice(0, 50);
                      return (
                        <>
                          {capped.map((school) => (
                            <SelectItem key={school.id} value={school.id} className="text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-700">
                              {school.name?.trim()}
                            </SelectItem>
                          ))}
                          {filtered.length > 50 && (
                            <div className="px-3 py-2 text-xs text-slate-400 text-center">
                              Showing 50 of {filtered.length} — type to search
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </>
              )}
            </SelectContent>
          </Select>

          {/* Class Filter - hidden for SUBJECT_COORDINATOR (implicit from login) */}
          {!isSubjectCoordinator && (
            <Select value={classFilter} onValueChange={(v) => { setClassFilter(v); resetPage(); }}>
              <SelectTrigger className="bg-slate-100 dark:bg-slate-800/50 border-slate-300 dark:border-slate-600 text-slate-900 dark:text-white focus:border-blue-500 transition-all">
                <SelectValue placeholder="Class" />
              </SelectTrigger>
              <SelectContent className="bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700">
                <SelectItem value="all" className="text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-700">All Classes</SelectItem>
                {classes.map((cls) => (
                  <SelectItem key={cls} value={cls.toString()} className="text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-700">
                    Class {cls}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {/* Subject Filter - for SUBJECT_COORDINATOR, show locked to their subject */}
          {isSubjectCoordinator ? (
            <>
              <div className="bg-blue-500/20 border border-blue-500/30 rounded-lg px-3 py-2 text-sm text-blue-400">
                <span className="font-medium">Subject:</span> {coordinatorSubject || 'Not set'}
              </div>
              {coordinatorClassGroup && (
                <div className="bg-blue-500/20 border border-blue-500/30 rounded-lg px-3 py-2 text-sm text-blue-400">
                  <span className="font-medium">Class:</span> {coordinatorClassGroup}
                </div>
              )}
            </>
          ) : (
            <Select value={subjectFilter} onValueChange={(v) => { setSubjectFilter(v); resetPage(); }}>
              <SelectTrigger className="bg-slate-100 dark:bg-slate-800/50 border-slate-300 dark:border-slate-600 text-slate-900 dark:text-white focus:border-blue-500 transition-all">
                <SelectValue placeholder="Subject" />
              </SelectTrigger>
              <SelectContent className="bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700">
                <SelectItem value="all" className="text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-700">All Subjects</SelectItem>
                {subjects.map((subject: string) => {
                  // Handle both string and object formats
                  return (
                    <SelectItem key={subject} value={subject} className="text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-slate-700">
                      {subject}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          )}

          <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
            <button
              className={`w-full p-2 text-white rounded-lg duration-300 ${showOnlyInactive
                ? "bg-linear-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white border border-transparent"
                : "bg-blue-500 border-slate-300 dark:border-transparent hover:border-slate-400 dark:hover:border-slate-600 hover:bg-blue-600 dark:hover:text-white"
                }`}
              onClick={() => {
                setShowOnlyInactive(!showOnlyInactive);
                resetPage();
              }}
            >
              {showOnlyInactive ? 'Show All' : 'Show Inactive Only'}
            </button>
          </motion.div>

          <ClearFiltersButton
            hasActiveFilters={!!(searchQuery || debouncedSearch || roleFilter !== 'all' || districtFilter !== 'all' || schoolFilter !== 'all' || classFilter !== 'all' || subjectFilter !== 'all' || showOnlyInactive)}
            onClear={() => {
              setSearchQuery('');
              setDebouncedSearch('');
              setRoleFilter('all');
              setDistrictFilter('all');
              setSchoolFilter('all');
              setClassFilter('all');
              setSubjectFilter('all');
              setShowOnlyInactive(false);
              resetPage();
            }}
          />
        </motion.div>

        {/* Bulk Actions */}
        <AnimatePresence mode="wait">
          {selectedUsers.length > 0 && (
            <motion.div
              className="mt-4 p-3 bg-blue-500/10 border border-blue-500/30 rounded-xl flex items-center justify-between"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              <div className="flex items-center gap-2">
                <span className="bg-blue-500/20 text-blue-400 px-2 py-1 rounded-full text-sm font-medium">
                  {selectedUsers.length} selected
                </span>
              </div>
              <div className="flex items-center gap-2">
                <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                  <Button
                    variant="outline"
                    onClick={() => setSelectedUsers([])}
                    className="border-blue-500/30 text-blue-400 hover:bg-blue-500/10 hover:text-blue-300"
                  >
                    <X className="h-4 w-4 mr-2" />
                    Deselect All
                  </Button>
                </motion.div>
                <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                  <Button
                    onClick={() => openNotificationDialog()}
                    className="bg-linear-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white shadow-lg shadow-blue-500/20"
                  >
                    <Bell className="h-4 w-4 mr-2" />
                    Send Notification
                  </Button>
                </motion.div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* Users Table */}
      <motion.div
        className="bg-linear-to-br from-white via-slate-50 to-slate-100 dark:from-slate-900 dark:via-slate-900 dark:to-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700/50 overflow-hidden shadow-xl"
        variants={cardVariants}
      >
        <div className="relative [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
          {/* Centered loader — shown during page changes / refetch / filtering */}
          {isFetching && hasLoadedOnce.current && (
            <div className="absolute inset-0 flex items-center justify-center bg-white/50 dark:bg-slate-900/50 z-10">
              <Loader2 className="h-16 w-16 animate-spin text-blue-500" />
            </div>
          )}

          <table className={`w-full transition-opacity duration-200 ${isFetching && hasLoadedOnce.current ? 'opacity-60 pointer-events-none select-none' : ''}`}>
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-700">
                <th className="text-left py-4 px-5 text-slate-600 dark:text-slate-400 font-medium text-sm">
                  <div className="flex items-center gap-3">
                    <AnimatedCheckbox
                      checked={selectedUsers.length === users.length && users.length > 0}
                      onCheckedChange={handleSelectAll}
                    />
                    <Hash className="h-4 w-4" />
                    Sl No.
                  </div>
                </th>
                <th className="text-left py-4 px-5 text-slate-600 dark:text-slate-400 font-medium text-sm">Full Name</th>
                <th className="text-left py-4 px-5 text-slate-600 dark:text-slate-400 font-medium text-sm">
                  <GraduationCap className="h-4 w-4 inline mr-1" />
                  Qualification
                </th>
                <th className="text-left py-4 px-5 text-slate-600 dark:text-slate-400 font-medium text-sm">
                  <Briefcase className="h-4 w-4 inline mr-1" />
                  Experience
                </th>
                <th className="text-left py-4 px-5 text-slate-600 dark:text-slate-400 font-medium text-sm">
                  <Building2 className="h-4 w-4 inline mr-1" />
                  School & District
                </th>
                <th className="text-left py-4 px-5 text-slate-600 dark:text-slate-400 font-medium text-sm">
                  <BookOpen className="h-4 w-4 inline mr-1" />
                  Classes & Subjects
                </th>
                <th className="text-left py-4 px-5 text-slate-600 dark:text-slate-400 font-medium text-sm">Actions</th>
              </tr>
            </thead>
            {tableContent()}
          </table>
        </div>

        {/* Pagination Controls */}
        <motion.div
          className="flex flex-col items-center gap-3 p-4 border-t border-slate-200 dark:border-slate-700/50 bg-slate-50 dark:bg-slate-800/30"
          variants={itemVariants}
        >
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1 || isFetching}
              className="gap-1 shrink-0 bg-white dark:bg-slate-800/50 border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/50 hover:text-slate-900 dark:hover:text-white disabled:opacity-50"
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </Button>
            <div ref={paginationScrollRef} className="flex items-center gap-1 overflow-x-auto max-w-[250px] md:max-w-[400px] scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-700 scrollbar-track-transparent py-1">
              {Array.from({ length: totalPages || 1 }, (_, i) => i + 1).map((pageNum) => (
                <button
                  key={pageNum}
                  ref={currentPage === pageNum ? activePageBtnRef : undefined}
                  onClick={() => setCurrentPage(pageNum)}
                  disabled={isFetching}
                  className={`relative flex-shrink-0 h-9 min-w-[36px] px-2.5 rounded-lg text-sm font-medium transition-colors duration-150 cursor-pointer disabled:cursor-not-allowed ${currentPage === pageNum
                    ? 'text-white dark:text-slate-900'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/50 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800/50'
                    }`}
                >
                  {currentPage === pageNum && (
                    <motion.div
                      className="absolute inset-0 rounded-lg bg-gradient-to-r from-blue-600 to-purple-600 dark:from-white dark:to-white shadow-md shadow-blue-500/20 dark:shadow-white/10"
                      layoutId="activeUserPage"
                      transition={{ type: 'spring', stiffness: 380, damping: 30, y: { duration: 0 } }}
                    />
                  )}
                  <span className="relative z-10">{pageNum}</span>
                </button>
              ))}
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentPage(p => Math.min(totalPages || 1, p + 1))}
              disabled={currentPage === (totalPages || 1) || isFetching}
              className="gap-1 shrink-0 bg-white dark:bg-slate-800/50 border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700/50 hover:text-slate-900 dark:hover:text-white disabled:opacity-50"
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          <div className="text-sm text-slate-500 dark:text-slate-400">
            Page <span className="text-slate-900 dark:text-white font-medium">{currentPage}</span> of{' '}
            <span className="text-slate-900 dark:text-white font-medium">{totalPages || 1}</span>
            {' '}• Showing {totalUsers > 0 ? (currentPage - 1) * itemsPerPage + 1 : 0} to{' '}
            {Math.min(currentPage * itemsPerPage, totalUsers)} of {totalUsers} users
          </div>
        </motion.div>
      </motion.div>

      {/* Send Notification Dialog */}
      <SendNotificationDialog
        open={notificationDialogOpen}
        onOpenChange={setNotificationDialogOpen}
        recipientUserIds={currentUserForNotification ? [currentUserForNotification] : selectedUsers}
        selectedUsers={
          currentUserForNotification
            ? users.filter(u => u.id === currentUserForNotification)
            : users.filter(u => selectedUsers.includes(u.id))
        }
        singleUser={!!currentUserForNotification}
      />

      {/* User Detail Dialog */}
      <Dialog open={userDetailDialogOpen} onOpenChange={setUserDetailDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <UserIcon className="h-5 w-5" />
              User Details
            </DialogTitle>
            <DialogDescription className="text-slate-500">
              Review complete user profile information before approving or rejecting
            </DialogDescription>
          </DialogHeader>

          {selectedUserForDetail && (
            <div className="space-y-6">
              {/* Profile Photo */}
              {selectedUserForDetail.profile_image_url && (
                <div className="flex justify-center">
                  <div className="relative group">
                    <div className="w-24 h-24 rounded-full overflow-hidden border-4 border-slate-200 dark:border-slate-700 shadow-lg">
                      <img
                        src={selectedUserForDetail.profile_image_url}
                        alt={selectedUserForDetail.name}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          (e.target as HTMLImageElement).style.display = 'none';
                        }}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Basic Info */}
              <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg p-4 space-y-3">
                <h3 className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <UserIcon className="h-4 w-4 text-blue-500" />
                  Basic Information
                </h3>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm text-slate-500">Full Name</label>
                    <p className="text-slate-900 dark:text-white font-medium">{selectedUserForDetail.name}</p>
                  </div>
                  <div>
                    <label className="text-sm text-slate-500">Role</label>
                    <p className="text-slate-900 dark:text-white font-medium">{selectedUserForDetail.role}</p>
                  </div>
                  <div>
                    <label className="text-sm text-slate-500">Phone</label>
                    <p className="text-slate-900 dark:text-white font-medium flex items-center gap-1">
                      <Phone className="h-4 w-4" />
                      {selectedUserForDetail.phone}
                    </p>
                  </div>
                  <div>
                    <label className="text-sm text-slate-500">Email</label>
                    <div className='flex items-center gap-2'>
                      <p className="text-slate-900 dark:text-white font-medium">{selectedUserForDetail.email || '-'}</p>
                      {selectedUserForDetail.email && (
                        <CopyEmailButton email={selectedUserForDetail.email} />
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* School Info */}
              {selectedUserForDetail.faculty?.school && (
                <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg p-4 space-y-3">
                  <h3 className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-green-500" />
                    School Information
                  </h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-sm text-slate-500">School Name</label>
                      <p className="text-slate-900 dark:text-white font-medium">{selectedUserForDetail.faculty.school.name}</p>
                    </div>
                    <div>
                      <label className="text-sm text-slate-500">District</label>
                      <p className="text-slate-900 dark:text-white font-medium">{selectedUserForDetail.faculty.school.district?.name || '-'}</p>
                    </div>
                    <div>
                      <label className="text-sm text-slate-500">Registration Code</label>
                      <p className="text-slate-900 dark:text-white font-medium">{selectedUserForDetail.faculty.school.registration_code || '-'}</p>
                    </div>
                  </div>
                </div>
              )}

              {/* Professional Info */}
              <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg p-4 space-y-3">
                <h3 className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <GraduationCap className="h-4 w-4 text-purple-500" />
                  Professional Information
                </h3>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm text-slate-500">Highest Qualification</label>
                    <p className="text-slate-900 dark:text-white font-medium">{selectedUserForDetail.faculty?.highest_qualification || '-'}</p>
                  </div>
                  <div>
                    <label className="text-sm text-slate-500">Years of Experience</label>
                    <p className="text-slate-900 dark:text-white font-medium">
                      {selectedUserForDetail.faculty?.years_of_experience ? `${selectedUserForDetail.faculty.years_of_experience} Years` : '-'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Teaching Assignments */}
              {selectedUserForDetail.faculty?.teaching_assignments && selectedUserForDetail.faculty.teaching_assignments.length > 0 && (
                <div className="bg-slate-50 dark:bg-slate-800/50 rounded-lg p-4 space-y-3">
                  <h3 className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-orange-500" />
                    Teaching Assignments
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {selectedUserForDetail.faculty.teaching_assignments.map((ta, idx) => (
                      <Badge key={idx} className="bg-blue-500/20 text-blue-600 dark:text-blue-400 border border-blue-500/30">
                        Class {ta.class_level} - {ta.subject}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <DialogFooter className="flex gap-2 mt-4">
            <Button
              variant="outline"
              onClick={() => setUserDetailDialogOpen(false)}
              className="border-slate-300 dark:border-slate-600"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}

