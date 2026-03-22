/**
 * SEBA Officer Attendance Service
 * 
 * Handles daily selfie attendance for SEBA Officers.
 * 
 * ENDPOINTS:
 * - POST /api/faculty/attendance - Mark attendance with selfie
 * - GET /api/faculty/attendance/today - Get today's attendance status
 * - GET /api/faculty/attendance/history - Get recent attendance history
 */

import apiClient, { getErrorMessage } from '../api/client';
import * as FileSystem from 'expo-file-system/legacy';

/**
 * Attendance record from the API.
 */
export interface SEBAAttendanceRecord {
    id: string;
    image_url: string;
    latitude: number;
    longitude: number;
    timestamp: string;
    date: string; // YYYY-MM-DD
}

/**
 * Mark attendance result.
 */
export interface MarkSEBAAttendanceResult {
    success: boolean;
    attendance?: SEBAAttendanceRecord;
    message?: string;
    error?: string;
}

/**
 * Mark daily attendance with a selfie photo.
 */
export async function markSEBAAttendance(
    imageUri: string,
    latitude: number,
    longitude: number,
): Promise<MarkSEBAAttendanceResult> {
    try {
        console.log('[SEBA Attendance] Marking attendance...');

        const formData = new FormData();
        formData.append('latitude', String(latitude));
        formData.append('longitude', String(longitude));

        // Get file info
        const fileInfo = await FileSystem.getInfoAsync(imageUri);
        if (!fileInfo.exists) {
            throw new Error('Image file not found');
        }

        const filename = imageUri.split('/').pop() || 'attendance.jpg';
        formData.append('image', {
            uri: imageUri,
            name: filename,
            type: 'image/jpeg',
        } as any);

        const response = await apiClient.post('/faculty/attendance', formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
            timeout: 30000,
        });

        console.log('[SEBA Attendance] Success:', response.data.message);

        return {
            success: true,
            attendance: response.data.attendance,
            message: response.data.message,
        };
    } catch (error: any) {
        console.log('[SEBA Attendance] Failed:', error);
        return {
            success: false,
            error: getErrorMessage(error),
        };
    }
}

/**
 * Get today's attendance status.
 */
export async function getTodayAttendance(): Promise<{
    success: boolean;
    attendance?: SEBAAttendanceRecord | null;
    error?: string;
}> {
    try {
        const response = await apiClient.get('/faculty/attendance/today');
        return {
            success: true,
            attendance: response.data.attendance || null,
        };
    } catch (error) {
        return {
            success: false,
            error: getErrorMessage(error),
        };
    }
}

/**
 * Get attendance history.
 */
export async function getAttendanceHistory(days: number = 7): Promise<{
    success: boolean;
    records?: SEBAAttendanceRecord[];
    error?: string;
}> {
    try {
        const response = await apiClient.get('/faculty/attendance/history', {
            params: { days },
        });
        return {
            success: true,
            records: response.data.records || [],
        };
    } catch (error) {
        return {
            success: false,
            error: getErrorMessage(error),
        };
    }
}
