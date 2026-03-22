'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import {
  Search,
  UserPlus,
  Users,
  ChevronDown,
  Loader2,
  Shield,
  Eye,
  EyeOff,
  BookOpen,
  Pencil,
  UserX,
} from 'lucide-react';
import { usersApi, masterDataApi } from '@/services/api';
import { useCreateUser, useUpdateUser } from '@/services/user.service';
import { UserStatusToggle } from '@/components/UserStatusToggle';
import { ResetDeviceButton } from '@/components/ResetDeviceButton';
import { RefreshTableButton } from '@/components/RefreshTableButton';
import { RetryButton } from '@/components/RetryButton';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import {
  createCoordinatorSchema,
  updateCoordinatorSchema,
  type CreateCoordinatorSchema,
  type UpdateCoordinatorSchema,
} from '@/lib/zod';
import type { User } from '@/types';
import { showErrorToast, showSuccessToast } from '@/components/ui/custom-toast';

const classGroups = [
  { value: '8-10', label: 'Class 8\u201310' },
  { value: '11-12', label: 'Class 11\u201312' },
];

const tableRowVariants = {
  hidden: { opacity: 0, y: 12 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: Math.min(i * 0.03, 0.3), duration: 0.3, ease: 'easeOut' as const },
  }),
  exit: { opacity: 0, x: -20, transition: { duration: 0.15 } },
};

function CoordinatorSkeleton() {
  return (
    <div className="space-y-0">
      {Array.from({ length: 15 }).map((_, i) => (
        <div
          key={i}
          className="flex items-center gap-4 px-5 py-4 border-b border-slate-100 dark:border-slate-800/50 animate-pulse"
          style={{ animationDelay: `${i * 80}ms` }}
        >
          <div className="flex-[0.3]"><Skeleton className="h-4 w-8 rounded-md" /></div>
          <div className="flex-[1.5] space-y-1.5">
            <Skeleton className="h-4 w-32 rounded-md" />
            <Skeleton className="h-3 w-24 rounded-md" />
          </div>
          <div className="flex-1"><Skeleton className="h-4 w-28 rounded-md" /></div>
          <div className="flex-1"><Skeleton className="h-4 w-24 rounded-md" /></div>
          <div className="flex-1"><Skeleton className="h-6 w-20 rounded-full" /></div>
          <div className="flex-1"><Skeleton className="h-6 w-20 rounded-full" /></div>
          <div className="flex-[0.8] flex gap-2">
            <Skeleton className="h-8 w-8 rounded-md" />
            <Skeleton className="h-8 w-8 rounded-md" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function CoordinatorsPage() {
  const queryClient = useQueryClient();
  const [roleFilter, setRoleFilter] = useState<'all' | 'SUBJECT_COORDINATOR' | 'ASSISTANT'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [showDeactivatedOnly, setShowDeactivatedOnly] = useState(false);
  const limit = 15;

  // Track if data has ever been loaded — skeletons only show before this becomes true
  const hasLoadedOnce = useRef(false);

  // Dialog state
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const createUserMutation = useCreateUser();
  const updateUserMutation = useUpdateUser();

  // Create form
  const createForm = useForm<CreateCoordinatorSchema>({
    resolver: zodResolver(createCoordinatorSchema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      password: '',
      gender: undefined,
      role: 'SUBJECT_COORDINATOR',
      coordinator_subject: '',
      coordinator_class_group: '',
    },
  });

  // Update form
  const updateForm = useForm<UpdateCoordinatorSchema>({
    resolver: zodResolver(updateCoordinatorSchema),
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      gender: undefined,
      role: 'SUBJECT_COORDINATOR',
      coordinator_subject: '',
      coordinator_class_group: '',
    },
  });

  const watchCreateRole = createForm.watch('role');
  const watchUpdateRole = updateForm.watch('role');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const { data: subjects = [] } = useQuery<string[]>({
    queryKey: ['subjects'],
    queryFn: () => masterDataApi.getSubjects(),
  });

  // Build query params - when "all", don't send role, only use exclude_roles
  const {
    data,
    isLoading,
    isFetching,
    isFetchingNextPage,
    error,
    hasNextPage,
    fetchNextPage,
  } = useInfiniteQuery({
    queryKey: ['coordinators', roleFilter, debouncedSearch, showDeactivatedOnly, limit],
    queryFn: ({ pageParam = 1 }) =>
      usersApi.getAll({
        ...(roleFilter !== 'all' ? { role: roleFilter } : {}),
        search: debouncedSearch || undefined,
        page: pageParam,
        limit,
        sort_order: 'asc',
        is_active: showDeactivatedOnly ? false : undefined,
        exclude_roles: [
          'ADMIN',
          'SUPER_ADMIN',
          'SEBA_OFFICER',
          'HEADMASTER',
          'TEACHER',
          'CENTER_SUPERINTENDENT',
        ],
      }),
    getNextPageParam: (lastPage) =>
      lastPage.page < lastPage.totalPages ? lastPage.page + 1 : undefined,
    initialPageParam: 1,
    placeholderData: prev => prev
  });

  // Flatten all pages into a single array
  const users = useMemo(() => {
    return data?.pages.flatMap((p) => p.data) || [];
  }, [data]);

  const total = data?.pages[0]?.total || 0;

  // Mark data as loaded once we get results
  useEffect(() => {
    if (!isLoading && data) {
      hasLoadedOnce.current = true;
    }
  }, [isLoading, data]);

  // Create form submit
  const onCreateSubmit = async (values: CreateCoordinatorSchema) => {
    try {
      await createUserMutation.mutateAsync({
        name: values.name.trim(),
        email: values.email.trim(),
        phone: values.phone.trim(),
        password: values.password,
        role: values.role,
        gender: values.gender,
        coordinator_subject:
          values.role === 'SUBJECT_COORDINATOR'
            ? values.coordinator_subject
            : undefined,
        coordinator_class_group:
          values.role === 'SUBJECT_COORDINATOR'
            ? values.coordinator_class_group
            : undefined,
      });
      toast.success(
        `${values.role === 'SUBJECT_COORDINATOR' ? 'Subject Coordinator' : 'Assistant'} created successfully`
      );
      setCreateDialogOpen(false);
      createForm.reset();
      setShowPassword(false);
      queryClient.invalidateQueries({ queryKey: ['coordinators'] });
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Failed to create user');
    }
  };

  // Edit form submit
  const onUpdateSubmit = async (values: UpdateCoordinatorSchema) => {
    if (!editingUser) return;
    try {
      await updateUserMutation.mutateAsync({
        userId: editingUser.id,
        data: {
          name: values.name.trim(),
          email: values.email.trim(),
          phone: values.phone.trim(),
          gender: values.gender,
          role: values.role,
          coordinator_subject:
            values.role === 'SUBJECT_COORDINATOR'
              ? values.coordinator_subject
              : undefined,
          coordinator_class_group:
            values.role === 'SUBJECT_COORDINATOR'
              ? values.coordinator_class_group
              : undefined,
        },
      });
      showSuccessToast('User updated successfully');
      setEditDialogOpen(false);
      setEditingUser(null);
      queryClient.invalidateQueries({ queryKey: ['coordinators'] });
    } catch (err: any) {
      showErrorToast(err?.response?.data?.message || 'Failed to update user');
    }
  };

  const openEditDialog = (user: User) => {
    setEditingUser(user);
    updateForm.reset({
      name: user.name || '',
      email: user.email || '',
      phone: user.phone || '',
      gender: (user.gender as 'MALE' | 'FEMALE') || undefined,
      role:
        (user.role as 'SUBJECT_COORDINATOR' | 'ASSISTANT') ||
        'SUBJECT_COORDINATOR',
      coordinator_subject: user.coordinator_subject || '',
      coordinator_class_group: user.coordinator_class_group || '',
    });
    setEditDialogOpen(true);
  };

  const getRoleBadge = (role: string) => {
    if (role === 'SUBJECT_COORDINATOR') {
      return (
        <Badge className="bg-violet-500/15 text-violet-600 dark:text-violet-400 border-violet-500/30 font-medium">
          <Shield className="h-3 w-3 mr-1" />
          Subject Coordinator
        </Badge>
      );
    }
    return (
      <Badge className="bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border-cyan-500/30 font-medium">
        Assistant
      </Badge>
    );
  };

  if (error) {
    return (
      <div className="flex items-center justify-center h-64">
        <RetryButton queryKey={['coordinators']} message="Failed to load coordinators" />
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
      <div className="flex items-center justify-between bg-slate-50 dark:bg-transparent border border-slate-200 dark:border-transparent rounded-xl px-5 py-4">
        <div className="flex items-center gap-3">
          <motion.div
            className="p-2.5 bg-linear-to-br from-violet-500 to-purple-600 rounded-xl shadow-lg shadow-violet-500/20"
            whileHover={{ scale: 1.05, rotate: 3 }}
            whileTap={{ scale: 0.95 }}
          >
            <Shield className="h-7 w-7 text-white" />
          </motion.div>
          <div className="flex items-center gap-3">
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
                Coordinators & Assistants
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                Manage subject coordinators and assistants
              </p>
            </div>
            {total > 0 && (
              <Badge className="bg-violet-500/15 text-violet-600 dark:text-violet-400 border border-violet-500/30 px-3 py-1 text-sm font-semibold tabular-nums">
                {total} record{total !== 1 ? 's' : ''}
              </Badge>
            )}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <RefreshTableButton
            queryKey={['coordinators', roleFilter, debouncedSearch, showDeactivatedOnly, limit]}
            isFetching={isFetching && !isFetchingNextPage}
          />
          <motion.div whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.95 }} transition={{ type: 'spring', stiffness: 400, damping: 17 }}>
            <Button
              onClick={() => {
                createForm.reset();
                setShowPassword(false);
                setCreateDialogOpen(true);
              }}
              className="bg-linear-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white shadow-md hover:shadow-lg transition-shadow"
            >
              <UserPlus className="h-4 w-4 mr-2" />
              Create User
            </Button>
          </motion.div>
        </div>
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
            <label className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5 block uppercase tracking-wider">
              Search
            </label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search by name, phone, or email..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400"
              />
            </div>
          </div>
          <div className="flex-1 min-w-40">
            <label className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5 block uppercase tracking-wider">
              Role
            </label>
            <Select
              value={roleFilter}
              onValueChange={(v) => {
                setRoleFilter(v as any);
              }}
            >
              <SelectTrigger className="bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white">
                <SelectValue placeholder="All Roles" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Roles</SelectItem>
                <SelectItem value="SUBJECT_COORDINATOR">Subject Coordinators</SelectItem>
                <SelectItem value="ASSISTANT">Assistants</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-end">
            <Button
              variant={showDeactivatedOnly ? 'default' : 'outline'}
              size="sm"
              onClick={() => setShowDeactivatedOnly(!showDeactivatedOnly)}
              className={showDeactivatedOnly
                ? 'bg-red-600 hover:bg-red-700 text-white border-red-600 gap-2'
                : 'text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-red-50 dark:hover:bg-red-500/10 hover:text-red-600 dark:hover:text-red-400 hover:border-red-300 dark:hover:border-red-500/30 gap-2'
              }
            >
              <UserX className="h-4 w-4" />
              {showDeactivatedOnly ? 'Showing Deactivated' : 'Show Deactivated'}
            </Button>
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
          <CoordinatorSkeleton />
        ) : (
          <>
            <div className="relative">
              {isFetching && !isFetchingNextPage && (
                <div className="absolute inset-0 flex items-center justify-center bg-white/50 dark:bg-slate-900/50 z-10 backdrop-blur-[2px]">
                  <div className="flex flex-col items-center gap-2">
                    <Loader2 className="h-14 w-14 animate-spin text-violet-500" />
                    <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Refreshing...</span>
                  </div>
                </div>
              )}

              <table
                className={`w-full transition-opacity duration-200 ${isFetching && !isFetchingNextPage
                    ? 'opacity-50 pointer-events-none'
                    : ''
                  }`}
              >
                <thead>
                  <tr className="bg-linear-to-r from-slate-50 to-slate-100 dark:from-slate-800/80 dark:to-slate-800/50 border-b-2 border-slate-200 dark:border-slate-700">
                    <th className="text-left py-3.5 px-5 text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider w-12">
                      #
                    </th>
                    <th className="text-left py-3.5 px-5 text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                      Name
                    </th>
                    <th className="text-left py-3.5 px-5 text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                      Contact
                    </th>
                    <th className="text-left py-3.5 px-5 text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                      Role
                    </th>
                    <th className="text-left py-3.5 px-5 text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                      Subject / Class
                    </th>
                    <th className="text-left py-3.5 px-5 text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                      Status
                    </th>
                    <th className="text-left py-3.5 px-5 text-xs font-semibold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {users.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-16">
                        <motion.div
                          initial={{ opacity: 0, scale: 0.9 }}
                          animate={{ opacity: 1, scale: 1 }}
                        >
                          <Users className="h-12 w-12 text-slate-300 dark:text-slate-700 mx-auto mb-3" />
                          <div className="text-slate-500 dark:text-slate-400 font-medium">
                            No coordinators or assistants found
                          </div>
                          <p className="text-slate-400 dark:text-slate-500 text-sm mt-1">
                            Create one using the button above
                          </p>
                        </motion.div>
                      </td>
                    </tr>
                  ) : (
                    <AnimatePresence mode="popLayout">
                      {users.map((user, index) => (
                        <motion.tr
                          key={user.id}
                          custom={index}
                          variants={tableRowVariants}
                          initial="hidden"
                          animate="visible"
                          exit="exit"
                          className="border-b border-slate-100 dark:border-slate-800/50 hover:bg-violet-50/50 dark:hover:bg-violet-500/5 transition-colors duration-150"
                        >
                          <td className="py-4 px-5">
                            <span className="bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 px-2 py-0.5 rounded-full text-xs font-mono">
                              {index + 1}
                            </span>
                          </td>
                          <td className="py-4 px-5">
                            <div className="font-medium text-slate-800 dark:text-slate-200">
                              {user.name}
                            </div>
                            {user.gender && (
                              <span className="text-xs text-slate-500 dark:text-slate-400">
                                {user.gender === 'MALE' ? 'Male' : 'Female'}
                              </span>
                            )}
                          </td>
                          <td className="py-4 px-5">
                            <div className="text-sm text-slate-700 dark:text-slate-300">
                              {user.phone}
                            </div>
                            {user.email && (
                              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                {user.email}
                              </div>
                            )}
                          </td>
                          <td className="py-4 px-5">{getRoleBadge(user.role)}</td>
                          <td className="py-4 px-5">
                            {user.role === 'SUBJECT_COORDINATOR' &&
                              user.coordinator_subject ? (
                              <div className="space-y-1">
                                <span className="inline-flex items-center px-2 py-1 rounded-md bg-violet-100 dark:bg-violet-500/15 text-violet-700 dark:text-violet-400 text-sm font-medium">
                                  <BookOpen className="h-3 w-3 mr-1.5" />
                                  {user.coordinator_subject}
                                </span>
                                {user.coordinator_class_group && (
                                  <div className="text-xs text-slate-500 dark:text-slate-400">
                                    Class {user.coordinator_class_group}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="text-slate-400 dark:text-slate-600 text-sm italic">
                                N/A
                              </span>
                            )}
                          </td>
                          <td className="py-4 px-5">
                            <UserStatusToggle
                              userId={user.id}
                              isActive={user.is_active}
                            />
                          </td>
                          <td className="py-4 px-5">
                            <div className="flex items-center gap-1.5">
                              <Button
                                variant="outline"
                                size="icon"
                                className="h-8 w-8 text-violet-500 border-violet-200 hover:bg-violet-50 dark:border-violet-800 dark:hover:bg-violet-900/30"
                                onClick={() => openEditDialog(user)}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <ResetDeviceButton
                                userId={user.id}
                                userName={user.name}
                              />
                            </div>
                          </td>
                        </motion.tr>
                      ))}
                    </AnimatePresence>
                  )}
                </tbody>
              </table>
            </div>

            {/* Load More */}
            {hasNextPage && (
              <div className="flex justify-center px-5 py-5 border-t border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/20">
                <Button
                  onClick={() => fetchNextPage()}
                  disabled={isFetchingNextPage}
                  className="bg-linear-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white shadow-md px-8"
                >
                  {isFetchingNextPage ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Loading...
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-4 w-4 mr-2" />
                      Load More ({total - users.length} remaining)
                    </>
                  )}
                </Button>
              </div>
            )}

            {/* Summary */}
            {total > 0 && (
              <div className="text-sm text-slate-500 dark:text-slate-400 py-3 text-center border-t border-slate-100 dark:border-slate-800/50">
                Showing {users.length} of {total} record{total !== 1 ? 's' : ''}
              </div>
            )}
          </>
        )}
      </motion.div>

      {/* Create User Dialog */}
      <Dialog
        open={createDialogOpen}
        onOpenChange={(open) => {
          setCreateDialogOpen(open);
          if (!open) {
            createForm.reset();
            setShowPassword(false);
          }
        }}
      >
        <DialogContent className="max-w-lg bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <UserPlus className="h-5 w-5 text-violet-500" />
              Create{' '}
              {watchCreateRole === 'SUBJECT_COORDINATOR'
                ? 'Subject Coordinator'
                : 'Assistant'}
            </DialogTitle>
            <DialogDescription className="text-slate-500">
              Fill in the details to create a new CMS user
            </DialogDescription>
          </DialogHeader>

          <Form {...createForm}>
            <form
              onSubmit={createForm.handleSubmit(onCreateSubmit)}
              className="space-y-5 py-2"
            >
              {/* Role Selection */}
              <FormField
                control={createForm.control}
                name="role"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Role</FormLabel>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => field.onChange('SUBJECT_COORDINATOR')}
                        className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-medium border-2 transition-all cursor-pointer ${field.value === 'SUBJECT_COORDINATOR'
                            ? 'border-violet-500 bg-violet-50 dark:bg-violet-500/10 text-violet-700 dark:text-violet-400'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600'
                          }`}
                      >
                        <Shield className="h-4 w-4 inline mr-1.5" />
                        Subject Coordinator
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          field.onChange('ASSISTANT');
                          createForm.setValue('coordinator_subject', '');
                          createForm.setValue('coordinator_class_group', '');
                        }}
                        className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-medium border-2 transition-all cursor-pointer ${field.value === 'ASSISTANT'
                            ? 'border-cyan-500 bg-cyan-50 dark:bg-cyan-500/10 text-cyan-700 dark:text-cyan-400'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600'
                          }`}
                      >
                        Assistant
                      </button>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Name */}
              <FormField
                control={createForm.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      Full Name <span className="text-red-500">*</span>
                    </FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        placeholder="Enter full name"
                        className="bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Email */}
              <FormField
                control={createForm.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email <span className="text-red-500">*</span></FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        type="email"
                        placeholder="Enter email address"
                        className="bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Phone & Password */}
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={createForm.control}
                  name="phone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        Phone <span className="text-red-500">*</span>
                      </FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          placeholder="10-digit phone"
                          className="bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={createForm.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        Password <span className="text-red-500">*</span>
                      </FormLabel>
                      <FormControl>
                        <div className="relative">
                          <Input
                            {...field}
                            type={showPassword ? 'text' : 'password'}
                            placeholder="Min 8 chars"
                            className="bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 pr-10"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 cursor-pointer"
                          >
                            {showPassword ? (
                              <EyeOff className="h-4 w-4" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              {/* Gender - Buttons */}
              <FormField
                control={createForm.control}
                name="gender"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      Gender <span className="text-red-500">*</span>
                    </FormLabel>
                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => field.onChange('MALE')}
                        className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-medium border-2 transition-all cursor-pointer ${field.value === 'MALE'
                            ? 'border-blue-500 bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 shadow-sm'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600'
                          }`}
                      >
                        Male
                      </button>
                      <button
                        type="button"
                        onClick={() => field.onChange('FEMALE')}
                        className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-medium border-2 transition-all cursor-pointer ${field.value === 'FEMALE'
                            ? 'border-pink-500 bg-pink-50 dark:bg-pink-500/10 text-pink-700 dark:text-pink-400 shadow-sm'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600'
                          }`}
                      >
                        Female
                      </button>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Subject Coordinator specific fields */}
              <AnimatePresence>
                {watchCreateRole === 'SUBJECT_COORDINATOR' && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-4 overflow-hidden"
                  >
                    <div className="border-t border-slate-200 dark:border-slate-700 pt-4">
                      <p className="text-xs font-medium text-violet-600 dark:text-violet-400 uppercase tracking-wider mb-3">
                        Coordinator Configuration
                      </p>
                      <div className="grid grid-cols-2 gap-4">
                        <FormField
                          control={createForm.control}
                          name="coordinator_subject"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>
                                Subject <span className="text-red-500">*</span>
                              </FormLabel>
                              <Select
                                value={field.value}
                                onValueChange={field.onChange}
                              >
                                <FormControl>
                                  <SelectTrigger className="bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700">
                                    <SelectValue placeholder="Select subject" />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                  {subjects.map((s) => (
                                    <SelectItem key={s} value={s}>
                                      {s}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={createForm.control}
                          name="coordinator_class_group"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>
                                Class Group{' '}
                                <span className="text-red-500">*</span>
                              </FormLabel>
                              <Select
                                value={field.value}
                                onValueChange={field.onChange}
                              >
                                <FormControl>
                                  <SelectTrigger className="bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700">
                                    <SelectValue placeholder="Select class group" />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                  {classGroups.map((g) => (
                                    <SelectItem key={g.value} value={g.value}>
                                      {g.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <DialogFooter className="gap-2 mt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setCreateDialogOpen(false);
                    createForm.reset();
                    setShowPassword(false);
                  }}
                  className="border-slate-300 dark:border-slate-600"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={createUserMutation.isPending}
                  className="bg-linear-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white"
                >
                  {createUserMutation.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    <>
                      <UserPlus className="h-4 w-4 mr-2" />
                      Create
                    </>
                  )}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* Edit User Dialog */}
      <Dialog
        open={editDialogOpen}
        onOpenChange={(open) => {
          setEditDialogOpen(open);
          if (!open) setEditingUser(null);
        }}
      >
        <DialogContent className="max-w-lg bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Pencil className="h-5 w-5 text-violet-500" />
              Edit{' '}
              {editingUser?.role === 'SUBJECT_COORDINATOR'
                ? 'Subject Coordinator'
                : 'Assistant'}
            </DialogTitle>
            <DialogDescription className="text-slate-500">
              Update the details for {editingUser?.name}
            </DialogDescription>
          </DialogHeader>

          <Form {...updateForm}>
            <form
              onSubmit={updateForm.handleSubmit(onUpdateSubmit)}
              className="space-y-5 py-2"
            >
              {/* Role Selection */}
              <FormField
                control={updateForm.control}
                name="role"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Role</FormLabel>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => field.onChange('SUBJECT_COORDINATOR')}
                        className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-medium border-2 transition-all cursor-pointer ${field.value === 'SUBJECT_COORDINATOR'
                            ? 'border-violet-500 bg-violet-50 dark:bg-violet-500/10 text-violet-700 dark:text-violet-400'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600'
                          }`}
                      >
                        <Shield className="h-4 w-4 inline mr-1.5" />
                        Subject Coordinator
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          field.onChange('ASSISTANT');
                          updateForm.setValue('coordinator_subject', '');
                          updateForm.setValue('coordinator_class_group', '');
                        }}
                        className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-medium border-2 transition-all cursor-pointer ${field.value === 'ASSISTANT'
                            ? 'border-cyan-500 bg-cyan-50 dark:bg-cyan-500/10 text-cyan-700 dark:text-cyan-400'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600'
                          }`}
                      >
                        Assistant
                      </button>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Name */}
              <FormField
                control={updateForm.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      Full Name <span className="text-red-500">*</span>
                    </FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        placeholder="Enter full name"
                        className="bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Email */}
              <FormField
                control={updateForm.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email <span className="text-red-500">*</span></FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        type="email"
                        placeholder="Enter email address"
                        className="bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Phone */}
              <FormField
                control={updateForm.control}
                name="phone"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      Phone <span className="text-red-500">*</span>
                    </FormLabel>
                    <FormControl>
                      <Input
                        {...field}
                        placeholder="10-digit phone"
                        className="bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Gender - Buttons */}
              <FormField
                control={updateForm.control}
                name="gender"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      Gender <span className="text-red-500">*</span>
                    </FormLabel>
                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => field.onChange('MALE')}
                        className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-medium border-2 transition-all cursor-pointer ${field.value === 'MALE'
                            ? 'border-blue-500 bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 shadow-sm'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600'
                          }`}
                      >
                        Male
                      </button>
                      <button
                        type="button"
                        onClick={() => field.onChange('FEMALE')}
                        className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-medium border-2 transition-all cursor-pointer ${field.value === 'FEMALE'
                            ? 'border-pink-500 bg-pink-50 dark:bg-pink-500/10 text-pink-700 dark:text-pink-400 shadow-sm'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600'
                          }`}
                      >
                        Female
                      </button>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />

              {/* Subject Coordinator specific fields */}
              <AnimatePresence>
                {watchUpdateRole === 'SUBJECT_COORDINATOR' && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2 }}
                    className="space-y-4 overflow-hidden"
                  >
                    <div className="border-t border-slate-200 dark:border-slate-700 pt-4">
                      <p className="text-xs font-medium text-violet-600 dark:text-violet-400 uppercase tracking-wider mb-3">
                        Coordinator Configuration
                      </p>
                      <div className="grid grid-cols-2 gap-4">
                        <FormField
                          control={updateForm.control}
                          name="coordinator_subject"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>
                                Subject{' '}
                                <span className="text-red-500">*</span>
                              </FormLabel>
                              <Select
                                value={field.value}
                                onValueChange={field.onChange}
                              >
                                <FormControl>
                                  <SelectTrigger className="bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700">
                                    <SelectValue placeholder="Select subject" />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                  {subjects.map((s) => (
                                    <SelectItem key={s} value={s}>
                                      {s}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={updateForm.control}
                          name="coordinator_class_group"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>
                                Class Group{' '}
                                <span className="text-red-500">*</span>
                              </FormLabel>
                              <Select
                                value={field.value}
                                onValueChange={field.onChange}
                              >
                                <FormControl>
                                  <SelectTrigger className="bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700">
                                    <SelectValue placeholder="Select class group" />
                                  </SelectTrigger>
                                </FormControl>
                                <SelectContent>
                                  {classGroups.map((g) => (
                                    <SelectItem key={g.value} value={g.value}>
                                      {g.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <DialogFooter className="gap-2 mt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setEditDialogOpen(false);
                    setEditingUser(null);
                  }}
                  className="border-slate-300 dark:border-slate-600"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={updateUserMutation.isPending}
                  className="bg-linear-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white"
                >
                  {updateUserMutation.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Pencil className="h-4 w-4 mr-2" />
                      Save Changes
                    </>
                  )}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}
