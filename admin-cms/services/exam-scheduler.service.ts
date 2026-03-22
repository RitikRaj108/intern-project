import { api } from './api';
import { ExamSchedule } from '@/types';

// ============================
// EXAM SCHEDULER API
// ============================

export interface ExamScheduleFilterParams {
    date?: string;
    class?: string;
    category?: string;
    exam_type?: string;
    active?: boolean;
    exam_center_id?: string;
    limit?: number;
    offset?: number;
}

export interface CreateExamSchedulePayload {
    exam_date: string;
    class: string;
    subject: string;
    subject_category: string;
    exam_type?: string;
    exam_center_id: string;
    exam_start_time?: string;
    exam_end_time?: string;
    compartmental_group_id?: string;
}

export interface BulkCreateError {
    index: number;
    subject: string;
    class: string;
    exam_date: string;
    message: string;
}

export interface BulkCreateResult {
    created: number;
    skipped: number;
    errors: BulkCreateError[];
}

/**
 * Exam Scheduler API
 * @see Backend Controller: backend/src/exam-scheduler/exam-scheduler.controller.ts
 * @see Backend Service:    backend/src/exam-scheduler/exam-scheduler.service.ts
 */
export const examSchedulerApi = {
    getAll: async (filters?: ExamScheduleFilterParams): Promise<{ success: boolean; data: ExamSchedule[]; total: number; hasMore: boolean }> => {
        const params: Record<string, string> = {};
        if (filters?.date) params.date = filters.date;
        if (filters?.class) params.class = filters.class;
        if (filters?.category) params.category = filters.category;
        if (filters?.exam_type) params.exam_type = filters.exam_type;
        if (filters?.active !== undefined) params.active = String(filters.active);
        if (filters?.exam_center_id) params.exam_center_id = filters.exam_center_id;
        if (filters?.limit !== undefined) params.limit = String(filters.limit);
        if (filters?.offset !== undefined) params.offset = String(filters.offset);
        const response = await api.get<{ success: boolean; data: ExamSchedule[]; total: number; hasMore: boolean }>('/exam-scheduler', { params });
        return response.data;
    },

    getById: async (id: string): Promise<{ success: boolean; data: ExamSchedule }> => {
        const response = await api.get(`/exam-scheduler/${id}`);
        return response.data;
    },

    create: async (payload: CreateExamSchedulePayload): Promise<{ success: boolean; message: string; data: ExamSchedule }> => {
        const response = await api.post('/exam-scheduler', payload);
        return response.data;
    },

    createBulk: async (schedules: CreateExamSchedulePayload[]): Promise<{ success: boolean; message: string; data: BulkCreateResult }> => {
        const response = await api.post('/exam-scheduler/bulk', { schedules });
        return response.data;
    },

    update: async (id: string, payload: Partial<CreateExamSchedulePayload>): Promise<{ success: boolean; message: string; data: ExamSchedule }> => {
        const response = await api.patch(`/exam-scheduler/${id}`, payload);
        return response.data;
    },

    delete: async (id: string): Promise<{ success: boolean; message: string }> => {
        const response = await api.delete(`/exam-scheduler/${id}`);
        return response.data;
    },
};
