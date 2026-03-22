'use client';

import { api } from './api';

// ============================
// ATTENDANCE TYPES
// ============================
export interface AttendanceRecord {
    id: string;
    officer_name: string;
    officer_phone: string;
    officer_profile_image: string | null;
    image_url: string;
    latitude: number;
    longitude: number;
    is_within_geofence: boolean;
    distance_from_target: string | null;
    location_type: 'PICKUP' | 'DESTINATION' | 'SELFIE';
    task_code: string | null;
    task_source: string | null;
    task_destination: string | null;
    created_at: string;
}

export interface AttendanceResponse {
    data: AttendanceRecord[];
    total: number;
    hasMore: boolean;
}

// ============================
// ATTENDANCE API
// ============================
/**
 * Officer Attendance API
 * @see Backend Controller: backend/src/attendance/admin-attendance.controller.ts
 * @see Backend Service:    backend/src/attendance/attendance.service.ts
 */
export const attendanceApi = {
    /**
     * Get all officer attendance records with pagination and optional filters.
     */
    getAll: async (limit = 20, offset = 0, date?: string, location_type?: string, geofence?: string, search?: string): Promise<AttendanceResponse> => {
        const params = new URLSearchParams();
        params.append('limit', limit.toString());
        params.append('offset', offset.toString());
        if (date) params.append('date', date);
        if (location_type) params.append('location_type', location_type);
        if (geofence) params.append('geofence', geofence);
        if (search) params.append('search', search);

        const response = await api.get<AttendanceResponse>(`/admin/attendance?${params}`);
        return response.data;
    },
};
