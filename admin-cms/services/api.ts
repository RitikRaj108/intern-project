'use client';

import axios, { AxiosInstance, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import { LoginResponse, Task, TaskEvent, AuditLog, User, CreateTaskDto, District, School, Subject, Circular, CreateCircularDto } from '@/types';
import { toast } from 'sonner';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;
console.log('API BASE URL:', API_BASE_URL);

const ADMIN_DEVICE_ID = process.env.NEXT_PUBLIC_DEVICE_ID || 'admin-web-001';

export const api: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true, // Send HttpOnly cookies with every request
});

// ============================
// TOKEN REFRESH LOGIC
// ============================
let isRefreshing = false;
let failedQueue: { resolve: () => void; reject: (err: unknown) => void }[] = [];

const processQueue = (error: unknown) => {
  failedQueue.forEach(({ resolve, reject }) => {
    if (!error) {
      resolve();
    } else {
      reject(error);
    }
  });
  failedQueue = [];
};

/**
 * Clears all auth data and redirects to login.
 * Calls the server-side API route to clear HttpOnly cookies
 * (JavaScript cannot clear HttpOnly cookies via document.cookie).
 * Also clears localStorage user info.
 */
function forceLogout() {
  if (typeof window === 'undefined') return;

  // Clear all auth-related localStorage (must match store.logout)
  localStorage.removeItem('userRole');
  localStorage.removeItem('userName');
  localStorage.removeItem('userEmail');
  localStorage.removeItem('userProfilePic');

  // Clear the userRole cookie (non-HttpOnly, managed by frontend)
  document.cookie = 'userRole=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';

  // Clear HttpOnly cookies via backend clear-session endpoint
  // Uses plain fetch (NOT the api axios instance) to avoid the response interceptor,
  // which could cause a cascade: 401 → refresh → forceLogout → clear-session → ...
  const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:3001/api';
  fetch(`${baseUrl}/auth/clear-session`, {
    method: 'POST',
    credentials: 'include', // Send cookies for cross-origin
  })
    .catch(() => { /* ignore errors during logout */ })
    .finally(() => {
      // Don't redirect if already on login page (prevents infinite reload loop)
      if (!window.location.pathname.includes('/login')) {
        window.location.href = '/login';
      }
    });
}

// No request interceptor needed — accessToken is sent automatically
// as an HttpOnly cookie via withCredentials: true

api.interceptors.response.use(
  (response: AxiosResponse) => response,
  async (error) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };
    const url = originalRequest?.url || '';
    // Skip refresh for login, refresh, and clear-session endpoints
    const skipRefresh = url.includes('/auth/admin/login') || url.includes('/auth/refresh') || url.includes('/auth/clear-session');

    // Only attempt refresh on 401, not on auth routes that shouldn't refresh, and not already retried
    if (error.response?.status === 401 && !skipRefresh && !originalRequest._retry && typeof window !== 'undefined') {

      if (isRefreshing) {
        // Queue this request until refresh completes
        return new Promise<void>((resolve, reject) => {
          failedQueue.push({ resolve: () => resolve(), reject });
        }).then(() => {
          // Retry — the new accessToken cookie is already set by the backend
          return api(originalRequest);
        }).catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        // Both refreshToken (sent) and new accessToken (received) are HttpOnly cookies.
        // The backend sets the new accessToken cookie in the response automatically.
        await api.post('/auth/refresh');

        // Renew userRole cookie expiry to match refresh token expiry (7 days from now)
        // This ensures the SSR auth check continues to pass as long as tokens are being refreshed
        const role = localStorage.getItem('userRole');
        if (role) {
          const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toUTCString();
          document.cookie = `userRole=${encodeURIComponent(role)}; expires=${expires}; path=/; SameSite=Lax`;
        }

        // Retry the original request — cookies are now updated
        processQueue(null);
        return api(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError);
        forceLogout();
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

// ============================
// AUTH API
// ============================
/**
 * Auth API
 * @see Backend Controller: backend/src/auth/auth.controller.ts
 * @see Backend Service:    backend/src/auth/auth.service.ts
 */
export const authApi = {
  // Admin-only login for CMS (only ADMIN/SUPER_ADMIN can login)
  login: async (email: string, password: string, phone?: string, subject?: string, classGroup?: string): Promise<LoginResponse> => {
    const payload: Record<string, string> = {
      email,
      password,
      device_id: ADMIN_DEVICE_ID,
    };
    // Only include phone if provided
    if (phone && phone.trim() !== '') {
      payload.phone = phone;
    }
    // SUBJECT_COORDINATOR specific fields
    if (subject) {
      payload.subject = subject;
    }
    if (classGroup) {
      payload.classGroup = classGroup;
    }
    // Use admin-specific login endpoint
    const response = await api.post<LoginResponse>('/auth/admin/login', payload);
    return response.data;
  },
  // Logout - logs the action to audit logs. Backend clears HttpOnly cookies.
  logout: async (): Promise<void> => {
    try {
      await api.post('/auth/logout');
    } catch (error) {
      // Logout should succeed even if API call fails
      console.error('Failed to log logout action:', error);
    }
  },
  // Get current user profile — validates session by checking accessToken cookie
  getMe: async (): Promise<{
    id: string;
    name: string;
    email: string;
    phone: string;
    role: string;
    gender: string;
    profile_image_url: string | null;
    is_active: boolean;
  }> => {
    const response = await api.get('/auth/me');
    return response.data;
  },
}

export interface UserFilterParams {
  page?: number;
  limit?: number;
  role?: string;
  district_id?: string;
  school_id?: string;
  class_level?: number;
  class_levels?: number[]; // Array of class levels (for SUBJECT_COORDINATOR filtering)
  subject?: string;
  search?: string;
  is_active?: boolean;
  approval_status?: string;
  exclude_roles?: string[];
  is_center_superintendent?: boolean;
  sort_order?: 'asc' | 'desc';
}

export interface PaginatedUsersResponse {
  data: User[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface PaginatedSchoolsResponse {
  data: School[];
  total: number;
  hasMore: boolean;
}

/**
 * Users API
 * @see Backend Controller: backend/src/users/users.controller.ts
 * @see Backend Service:    backend/src/users/users.service.ts
 */
export const usersApi = {
  getAll: async (filters?: UserFilterParams): Promise<PaginatedUsersResponse> => {
    const params: Record<string, string> = {};
    if (filters?.page) params.page = String(filters.page);
    if (filters?.limit) params.limit = String(filters.limit);
    if (filters?.role) params.role = filters.role;
    if (filters?.district_id) params.district_id = filters.district_id;
    if (filters?.school_id) params.school_id = filters.school_id;
    if (filters?.class_level) params.class_level = String(filters.class_level);
    if (filters?.class_levels && filters.class_levels.length > 0) {
      params.class_levels = filters.class_levels.join(',');
    }
    if (filters?.subject) params.subject = filters.subject;
    if (filters?.search) params.search = filters.search;
    if (filters?.is_active !== undefined) params.is_active = String(filters.is_active);
    if (filters?.approval_status) params.approval_status = filters.approval_status;
    if (filters?.exclude_roles && filters.exclude_roles.length > 0) {
      params.exclude_roles = filters.exclude_roles.join(',');
    }
    if (filters?.is_center_superintendent) params.is_center_superintendent = 'true';
    if (filters?.sort_order) params.sort_order = filters.sort_order;

    const response = await api.get<PaginatedUsersResponse>('/admin/users', { params });
    return response.data;
  },
  createUser: async (data: {
    name: string;
    email?: string;
    phone: string;
    password: string;
    role: string;
    gender?: string;
    coordinator_subject?: string;
    coordinator_class_group?: string;
  }): Promise<User> => {
    const response = await api.post<User>('/admin/users', data);
    return response.data;
  },
  toggleStatus: async (userId: string, isActive: boolean): Promise<User> => {
    const response = await api.patch<User>(`/admin/users/${userId}/status`, {
      is_active: isActive,
    });
    return response.data;
  },
  approveUser: async (userId: string, status: 'APPROVED' | 'REJECTED', rejectionReason?: string): Promise<User> => {
    const response = await api.patch<User>(`/admin/users/${userId}/approve`, {
      status,
      rejection_reason: rejectionReason,
    });
    return response.data;
  },
  getTeachingAssignments: async (userId: string): Promise<{ class_level: number; subject: string }[]> => {
    const response = await api.get<{ class_level: number; subject: string }[]>(`/admin/users/${userId}/teaching-assignments`);
    return response.data;
  },
  updateProfilePhoto: async (profileImageUrl: string): Promise<User> => {
    const response = await api.patch<User>('/admin/users/me/profile-photo', {
      profile_image_url: profileImageUrl,
    });
    return response.data;
  },
  uploadProfilePhoto: async (
    file: File,
    onProgress?: (progress: number) => void
  ): Promise<{ user: User; photoUrl: string }> => {
    const formData = new FormData();
    formData.append('file', file);

    const response = await api.post<{ user: User; photoUrl: string }>(
      '/admin/users/me/profile-photo/upload',
      formData,
      {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
        onUploadProgress: (progressEvent) => {
          if (progressEvent.total && onProgress) {
            const percentCompleted = Math.round(
              (progressEvent.loaded * 100) / progressEvent.total
            );
            onProgress(percentCompleted);
          }
        },
      }
    );
    return response.data;
  },
  resetDevice: async (userId: string): Promise<User> => {
    const response = await api.patch<User>(`/admin/users/${userId}/reset-device`);
    return response.data;
  },
  updateUser: async (userId: string, data: {
    name?: string;
    email?: string;
    phone?: string;
    gender?: string;
    role?: string;
    coordinator_subject?: string;
    coordinator_class_group?: string;
  }): Promise<User> => {
    const response = await api.patch<User>(`/admin/users/${userId}`, data);
    return response.data;
  },
};

// ============================
// MASTER DATA API
// ============================
/**
 * Master Data API
 * @see Backend Controller: backend/src/master-data/master-data.controller.ts
 * @see Backend Service:    backend/src/master-data/master-data.service.ts
 */
export const masterDataApi = {
  getDistricts: async (): Promise<District[]> => {
    const response = await api.get<District[]>('/admin/master-data/districts');
    return response.data;
  },
  getSchools: async (districtId?: string): Promise<School[]> => {
    const params = districtId ? { districtId } : {};
    const response = await api.get<School[]>('/admin/master-data/schools', { params });
    return response.data;
  },
  getSchoolsPaginated: async (params: {
    limit?: number;
    offset?: number;
    districtId?: string;
    search?: string;
  }): Promise<PaginatedSchoolsResponse> => {
    const queryParams: Record<string, string> = {};
    if (params.limit) queryParams.limit = String(params.limit);
    if (params.offset) queryParams.offset = String(params.offset);
    if (params.districtId) queryParams.districtId = params.districtId;
    if (params.search) queryParams.search = params.search;
    const response = await api.get<PaginatedSchoolsResponse>('/admin/master-data/schools/paginated', { params: queryParams });
    return response.data;
  },
  getClasses: async (): Promise<number[]> => {
    const response = await api.get<number[]>('/admin/master-data/classes');
    return response.data;
  },
  getSubjects: async (classLevel?: number): Promise<string[]> => {
    const params = classLevel ? { classLevel: String(classLevel) } : {};
    const response = await api.get<string[]>('/admin/master-data/subjects', { params });
    return response.data;
  },
  getSubjectsDetailed: async (classLevel?: number): Promise<Subject[]> => {
    const params = classLevel ? { classLevel: String(classLevel) } : {};
    const response = await api.get<Subject[]>('/admin/master-data/subjects/detailed', { params });
    return response.data;
  },
};

// ============================
// ADMIN MANAGE API (Schools & Subjects CRUD)
// ============================
/**
 * Admin Manage API (Schools & Subjects CRUD)
 * @see Backend Controller: backend/src/master-data/master-data.controller.ts (AdminManageController, line 71)
 * @see Backend Service:    backend/src/master-data/master-data.service.ts
 */
export const adminManageApi = {
  // School CRUD
  createSchool: async (data: { name: string; registration_code: string; district_id: string }): Promise<School> => {
    const response = await api.post<School>('/admin/manage/schools', data);
    return response.data;
  },
  updateSchool: async (id: string, data: { name?: string; registration_code?: string; district_id?: string }): Promise<School> => {
    const response = await api.patch<School>(`/admin/manage/schools/${id}`, data);
    return response.data;
  },
  deleteSchool: async (id: string): Promise<void> => {
    await api.delete(`/admin/manage/schools/${id}`);
  },

  // Subject CRUD
  createSubject: async (data: { name: string; class_level: number }): Promise<Subject> => {
    const response = await api.post<Subject>('/admin/manage/subjects', data);
    return response.data;
  },
  createSubjectBulk: async (data: { name: string; class_levels: number[] }): Promise<{ created: Subject[]; errors: string[] }> => {
    const response = await api.post<{ created: Subject[]; errors: string[] }>('/admin/manage/subjects/bulk', data);
    return response.data;
  },
  updateSubject: async (id: string, data: { name?: string; class_level?: number; is_active?: boolean }): Promise<Subject> => {
    const response = await api.patch<Subject>(`/admin/manage/subjects/${id}`, data);
    return response.data;
  },
  deleteSubject: async (id: string): Promise<void> => {
    await api.delete(`/admin/manage/subjects/${id}`);
  },
};

// ============================
// TASKS API
// ============================
export interface TaskFilterParams {
  exam_type?: 'REGULAR' | 'COMPARTMENTAL';
  status?: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'SUSPICIOUS';
  date?: string;  // YYYY-MM-DD format
  page?: number;
  limit?: number;
}

export interface PaginatedTasksResponse {
  data: Task[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

/**
 * Tasks API
 * @see Backend Controller: backend/src/tasks/tasks.controller.ts
 * @see Backend Service:    backend/src/tasks/tasks.service.ts
 */
export const tasksApi = {
  getAll: async (filters?: TaskFilterParams): Promise<PaginatedTasksResponse> => {
    const params: Record<string, string> = {};
    if (filters?.exam_type) params.exam_type = filters.exam_type;
    if (filters?.status) params.status = filters.status;
    if (filters?.date) params.date = filters.date;
    if (filters?.page) params.page = String(filters.page);
    if (filters?.limit) params.limit = String(filters.limit);
    const response = await api.get<PaginatedTasksResponse>('/admin/tasks', { params });
    return response.data;
  },

  getById: async (taskId: string): Promise<Task> => {
    const response = await api.get<Task>(`/admin/tasks/${taskId}`);
    return response.data;
  },

  getTaskEvents: async (taskId: string): Promise<TaskEvent[]> => {
    const response = await api.get<TaskEvent[]>(
      `/admin/tasks/${taskId}/events`
    );
    return response.data;
  },

  /**
   * Get all tasks with their events for overview display.
   * Used by Question Paper Tracking pages.
   */
  getOverview: async (filters?: TaskFilterParams): Promise<Task[]> => {
    const params: Record<string, string> = {};
    if (filters?.exam_type) params.exam_type = filters.exam_type;
    if (filters?.date) params.date = filters.date;
    const response = await api.get<Task[]>('/admin/tasks/overview', { params });
    return response.data;
  },

  create: async (data: CreateTaskDto): Promise<Task> => {
    const response = await api.post<Task>('/admin/tasks', data);
    return response.data;
  },
};

// ============================
// AUDIT LOGS API
// ============================
export interface AuditLogsResponse {
  data: AuditLog[];
  total: number;
  hasMore: boolean;
}

export interface CursorAuditLogsResponse {
  data: AuditLog[];
  total: number;
  nextCursor: string | null;
  hasMore: boolean;
}

/**
 * Audit Logs API
 * @see Backend Controller: backend/src/audit-logs/audit-logs.controller.ts
 * @see Backend Service:    backend/src/audit-logs/audit-logs.service.ts
 */
export const auditLogsApi = {
  getAll: async (limit = 50, offset = 0): Promise<AuditLogsResponse> => {
    const response = await api.get<AuditLogsResponse>('/admin/audit-logs', {
      params: { limit, offset },
    });
    return response.data;
  },
  getAllCursor: async (limit = 50, cursor?: string): Promise<CursorAuditLogsResponse> => {
    const params: Record<string, string | number> = { limit };
    if (cursor) params.cursor = cursor;
    const response = await api.get<CursorAuditLogsResponse>('/admin/audit-logs/cursor', {
      params,
    });
    return response.data;
  },
};

// ============================
// CIRCULARS API
// ============================
export interface CircularsResponse {
  data: Circular[];
  total: number;
  hasMore: boolean;
}

/**
 * Circulars API
 * @see Backend Controller: backend/src/circulars/circulars.controller.ts
 * @see Backend Service:    backend/src/circulars/circulars.service.ts
 */
export const circularsApi = {
  getAll: async (limit = 20, offset = 0, search?: string): Promise<CircularsResponse> => {
    const params = new URLSearchParams();
    params.append('limit', limit.toString());
    params.append('offset', offset.toString());
    if (search) params.append('search', search);

    const response = await api.get<CircularsResponse>(`/circulars?${params}`);
    return response.data;
  },
  getById: async (circularId: string): Promise<Circular> => {
    const response = await api.get<Circular>(`/circulars/${circularId}`);
    return response.data;
  },
  search: async (query: string): Promise<Circular[]> => {
    const response = await api.get<Circular[]>('/circulars/search', {
      params: { q: query },
    });
    return response.data;
  },
  create: async (data: CreateCircularDto, file?: File): Promise<Circular> => {
    const formData = new FormData();
    formData.append('title', data.title);
    formData.append('issued_by', data.issued_by);
    formData.append('issued_date', data.issued_date);
    if (data.description) formData.append('description', data.description);
    if (data.effective_date) formData.append('effective_date', data.effective_date);
    if (data.district_id) formData.append('district_id', data.district_id);
    // Support multiple school_ids
    if (data.school_ids && data.school_ids.length > 0) {
      data.school_ids.forEach((schoolId) => {
        formData.append('school_ids[]', schoolId);
      });
    }
    // Recipient filtering
    if (data.recipient_type && data.recipient_type !== 'ALL') {
      formData.append('target_role', data.recipient_type); // Maps to backend field name
    }
    if (data.target_subject) {
      formData.append('target_subject', data.target_subject);
    }
    if (file) formData.append('file', file);

    const response = await api.post<Circular>('/circulars', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },
  delete: async (circularId: string, reason?: string): Promise<void> => {
    await api.delete(`/circulars/delete/${circularId}`, {
      data: { reason },
    });
  }
};

// ============================
// EVENTS API
// ============================
export type SchoolEventType = 'MEETING' | 'EXAM' | 'HOLIDAY' | 'SEMINAR' | 'WORKSHOP' | 'SPORTS' | 'CULTURAL' | 'OTHER';

export interface CreateEventPayload {
  title: string;
  description?: string;
  event_type: SchoolEventType;
  event_date: string;
  event_end_date?: string;
  event_time?: string;
  location?: string;
  activity_type?: string;
  male_participants?: number;
  female_participants?: number;
  district_id?: string;
  school_id?: string;
  invited_user_ids?: string[];
}

export interface EventFilterParams {
  from_date?: string;
  to_date?: string;
  district_id?: string;
  event_type?: SchoolEventType;
  search?: string;
}

export interface EventWithStats {
  id: string;
  title: string;
  description: string | null;
  event_date: string;
  event_end_date: string | null;
  event_time: string | null;
  location: string | null;
  event_type: SchoolEventType;
  activity_type: string | null;
  flyer_url: string | null;
  male_participants: number | null;
  female_participants: number | null;
  is_active: boolean;
  created_at: string;
  creator: { id: string; name: string } | null;
  school: { id: string; name: string } | null;
  district: { id: string; name: string } | null;
  invitation_stats: {
    total: number;
    accepted: number;
    rejected: number;
    pending: number;
  };
}

export interface EventInvitation {
  id: string;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED';
  rejection_reason: string | null;
  responded_at: string | null;
  user: {
    id: string;
    name: string;
    email: string | null;
    phone: string;
    role: string;
  };
}

export interface EventDetails extends EventWithStats {
  invitations: EventInvitation[];
}

export interface InvitableUser {
  id: string;
  name: string;
  email: string | null;
  phone: string;
  role: string;
  faculty: {
    school: {
      id: string;
      name: string;
      district: { id: string; name: string } | null;
    } | null;
  } | null;
}

export interface EventsResponse {
  data: EventWithStats[];
  total: number;
  hasMore: boolean;
}

/**
 * Events API
 * @see Backend Controller: backend/src/events/events.controller.ts (AdminEventsController, line 25)
 * @see Backend Service:    backend/src/events/events.service.ts
 */
export const eventsApi = {
  getAll: async (filters?: EventFilterParams, limit = 20, offset = 0): Promise<EventsResponse> => {
    const params: Record<string, string> = {};
    if (filters?.from_date) params.from_date = filters.from_date;
    if (filters?.to_date) params.to_date = filters.to_date;
    if (filters?.district_id) params.district_id = filters.district_id;
    if (filters?.event_type) params.event_type = filters.event_type;
    if (filters?.search) params.search = filters.search;
    params.limit = limit.toString();
    params.offset = offset.toString();

    const response = await api.get<EventsResponse>('/admin/events', { params });
    return response.data;
  },
  getById: async (eventId: string): Promise<EventDetails> => {
    const response = await api.get<EventDetails>(`/admin/events/${eventId}`);
    return response.data;
  },
  create: async (data: CreateEventPayload, flyer?: File): Promise<EventDetails> => {
    const formData = new FormData();
    formData.append('title', data.title);
    formData.append('event_type', data.event_type);
    formData.append('event_date', data.event_date);
    if (data.description) formData.append('description', data.description);
    if (data.event_time) formData.append('event_time', data.event_time);
    if (data.location) formData.append('location', data.location);
    if (data.district_id) formData.append('district_id', data.district_id);
    if (data.school_id) formData.append('school_id', data.school_id);
    if (data.invited_user_ids && data.invited_user_ids.length > 0) {
      formData.append('invited_user_ids', JSON.stringify(data.invited_user_ids));
    }
    if (flyer) formData.append('flyer', flyer);

    const response = await api.post<EventDetails>('/admin/events', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },
  update: async (eventId: string, data: Partial<CreateEventPayload>, flyer?: File): Promise<EventDetails> => {
    const formData = new FormData();
    if (data.title) formData.append('title', data.title);
    if (data.event_type) formData.append('event_type', data.event_type);
    if (data.event_date) formData.append('event_date', data.event_date);
    if (data.description !== undefined) formData.append('description', data.description || '');
    if (data.event_time !== undefined) formData.append('event_time', data.event_time || '');
    if (data.location !== undefined) formData.append('location', data.location || '');
    if (flyer) formData.append('flyer', flyer);

    const response = await api.patch<EventDetails>(`/admin/events/${eventId}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },
  delete: async (eventId: string): Promise<void> => {
    await api.delete(`/admin/events/${eventId}`);
  },
  inviteUsers: async (eventId: string, userIds: string[]): Promise<{ invited_count: number; already_invited_count: number }> => {
    const response = await api.post(`/admin/events/${eventId}/invite`, { user_ids: userIds });
    return response.data;
  },
  getInvitableUsers: async (filters?: {
    role?: string;
    district_id?: string;
    school_id?: string;
    exclude_event_id?: string;
  }): Promise<InvitableUser[]> => {
    const response = await api.get<InvitableUser[]>('/admin/events/invitable-users', { params: filters });
    return response.data;
  },
};

// ============================
// EXAM TRACKER API (QPT)
// ============================
import type { ExamTrackerEvent, ExamTrackerEventType, QPTGroupedResponse } from '@/types';

/**
 * Exam Tracker API (QPT)
 * @see Backend Controller: backend/src/exam-tracker/exam-tracker.controller.ts
 * @see Backend Service:    backend/src/exam-tracker/exam-tracker.service.ts
 */
export const examTrackerApi = {
  /**
   * Get all exam tracker events across all exam centers.
   * Admin only. Used by QPT overview page.
   */
  getAll: async (filters?: {
    date?: string;
    eventType?: ExamTrackerEventType;
    schoolId?: string;
  }): Promise<ExamTrackerEvent[]> => {
    const params: Record<string, string> = {};
    if (filters?.date) params.date = filters.date;
    if (filters?.eventType) params.eventType = filters.eventType;
    if (filters?.schoolId) params.schoolId = filters.schoolId;
    const response = await api.get('/exam-tracker/all', { params });
    return response.data.data;
  },

  /**
   * Get exam tracker events grouped by school with pagination.
   * Used by QPT overview page with infinite scroll.
   */
  getAllGrouped: async (filters: {
    date?: string;
    status?: 'all' | 'pending' | 'completed';
    search?: string;
    totalSteps?: number;
    limit?: number;
    offset?: number;
    eventTypes?: string[];
    examType?: 'REGULAR' | 'COMPARTMENTAL';
  }): Promise<QPTGroupedResponse> => {
    const params: Record<string, string> = {};
    if (filters.date) params.date = filters.date;
    if (filters.status && filters.status !== 'all') params.status = filters.status;
    if (filters.search) params.search = filters.search;
    if (filters.totalSteps) params.totalSteps = String(filters.totalSteps);
    if (filters.limit) params.limit = String(filters.limit);
    if (filters.offset != null) params.offset = String(filters.offset);
    if (filters.eventTypes?.length) params.eventTypes = filters.eventTypes.join(',');
    if (filters.examType) params.examType = filters.examType;
    const response = await api.get('/exam-tracker/all/grouped', { params });
    return response.data;
  },
};

export default api;
