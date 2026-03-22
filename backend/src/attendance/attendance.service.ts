import {
    Injectable,
    BadRequestException,
    ConflictException,
    NotFoundException,
    ForbiddenException,
} from '@nestjs/common';
import { Attendance } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAttendanceDto } from './dto/create-attendance.dto';
import { AuditLogsService, AuditAction } from '../audit-logs/audit-logs.service';
import { AppwriteService } from '../appwrite/appwrite.service';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Attendance Service.
 * 
 * Handles geo-fenced attendance marking for NBSE officers.
 * 
 * FEATURES:
 * - Photo capture with SHA-256 hash for integrity
 * - GPS location validation using Haversine formula
 * - Geo-fence check against task pickup/destination coordinates
 * - Attendance records are immutable (no update/delete)
 */
@Injectable()
export class AttendanceService {
    constructor(
        private readonly db: PrismaService,
        private readonly auditLogsService: AuditLogsService,
        private readonly appwriteService: AppwriteService,
    ) { }

    /**
     * Mark attendance for a task at a specific location.
     * 
     * @param taskId - Task UUID
     * @param createDto - Attendance data (location type, coordinates)
     * @param imageFile - Photo file from officer
     * @param userId - Officer's user ID
     * @param ipAddress - Client IP address
     * @returns Created attendance record
     */
    async markAttendance(
        taskId: string,
        createDto: CreateAttendanceDto,
        imageFile: Express.Multer.File,
        userId: string,
        ipAddress: string | null,
    ): Promise<Attendance> {
        // 1. Validate task exists and user is assigned
        const task = await this.db.task.findUnique({
            where: { id: taskId },
            include: { assigned_user: true },
        });

        if (!task) {
            throw new NotFoundException('Task not found');
        }

        if (task.assigned_user_id !== userId) {
            throw new ForbiddenException('You are not assigned to this task');
        }

        // 2. Check if attendance already marked for this location
        const existingAttendance = await this.db.attendance.findUnique({
            where: {
                task_id_location_type: {
                    task_id: taskId,
                    location_type: createDto.location_type,
                },
            },
        });

        if (existingAttendance) {
            throw new ConflictException(
                `Attendance already marked for ${createDto.location_type} location`,
            );
        }

        // 3. Get target coordinates based on location type
        let targetLat: number | null = null;
        let targetLng: number | null = null;

        if (createDto.location_type === 'PICKUP') {
            targetLat = task.pickup_latitude ? Number(task.pickup_latitude) : null;
            targetLng = task.pickup_longitude ? Number(task.pickup_longitude) : null;
        } else {
            targetLat = task.destination_latitude ? Number(task.destination_latitude) : null;
            targetLng = task.destination_longitude ? Number(task.destination_longitude) : null;
        }

        // 4. Calculate distance and check geo-fence
        let distance: number | null = null;
        let isWithinGeofence = true; // Default to true if no coordinates set

        if (targetLat !== null && targetLng !== null) {
            distance = this.calculateDistance(
                createDto.latitude,
                createDto.longitude,
                targetLat,
                targetLng,
            );
            isWithinGeofence = distance <= task.geofence_radius;
        }
        // If no target coordinates are defined, consider within geofence by default

        // 5. Calculate image hash for integrity
        const imageHash = this.calculateSHA256(imageFile.buffer);

        // 6. Save image to storage
        const imageUrl = await this.saveImage(imageFile, taskId, createDto.location_type);

        // 7. Create attendance record
        const attendance = await this.db.attendance.create({
            data: {
                task_id: taskId,
                user_id: userId,
                image_url: imageUrl,
                image_hash: imageHash,
                latitude: createDto.latitude,
                longitude: createDto.longitude,
                is_within_geofence: isWithinGeofence,
                distance_from_target: distance,
                location_type: createDto.location_type,
                server_timestamp: new Date(),
            },
        });

        // 8. Log to audit trail
        await this.auditLogsService.log(
            userId,
            `ATTENDANCE_MARKED: ${createDto.location_type}` as AuditAction,
            'Attendance',
            attendance.id,
            ipAddress,
        );

        console.log(`[Attendance] Officer ${userId} marked ${createDto.location_type} attendance for task ${taskId}`);
        console.log(`[Attendance] Distance: ${distance?.toFixed(2)}m, Within geofence: ${isWithinGeofence}`);

        return attendance;
    }

    /**
     * Get all attendance records for a task.
     * Used by admin CMS to view attendance.
     * 
     * @param taskId - Task UUID
     * @returns Array of attendance records
     */
    async findByTaskId(taskId: string): Promise<Attendance[]> {
        return this.db.attendance.findMany({
            where: { task_id: taskId },
            orderBy: { created_at: 'asc' },
        });
    }

    /**
     * Get all attendance records for admin CMS.
     * Merges BOTH task-based attendance and standalone faculty attendance.
     * Supports pagination, date filtering, and search by officer name/phone/email.
     *
     * @param limit - Max records to return
     * @param offset - Records to skip
     * @param date - Optional date filter (YYYY-MM-DD) — returns records from that day only
     * @param search - Optional search term to filter by officer name, phone, or email
     */
    async findAll(limit: number, offset: number, date?: string, location_type?: 'PICKUP' | 'DESTINATION' | 'SELFIE', geofence?: boolean, search?: string) {
        const taskWhere: any = {};
        const facultyWhere: any = {};

        // Determine if we should skip faculty records (task-specific filters)
        const isTaskOnlyFilter = (location_type && location_type !== 'SELFIE') || geofence !== undefined;
        const isFacultyOnlyFilter = location_type === 'SELFIE';

        if (date) {
            const start = new Date(date);
            start.setHours(0, 0, 0, 0);
            const end = new Date(date);
            end.setHours(23, 59, 59, 999);
            taskWhere.created_at = { gte: start, lte: end };
            facultyWhere.created_at = { gte: start, lte: end };
        }

        if (location_type && location_type !== 'SELFIE') {
            taskWhere.location_type = location_type;
        }

        if (geofence !== undefined) {
            taskWhere.is_within_geofence = geofence;
        }

        // Search by officer name, phone, or email
        if (search) {
            taskWhere.task = {
                assigned_user: {
                    OR: [
                        { name: { contains: search, mode: 'insensitive' } },
                        { phone: { contains: search, mode: 'insensitive' } },
                        { email: { contains: search, mode: 'insensitive' } },
                    ],
                },
            };
            facultyWhere.user = {
                OR: [
                    { name: { contains: search, mode: 'insensitive' } },
                    { phone: { contains: search, mode: 'insensitive' } },
                    { email: { contains: search, mode: 'insensitive' } },
                ],
            };
        }

        // Query task-based attendance (skip if SELFIE-only filter)
        const taskPromise = isFacultyOnlyFilter
            ? Promise.resolve({ data: [] as any[], count: 0 })
            : this.db.attendance.findMany({
                where: taskWhere,
                include: {
                    task: {
                        select: {
                            id: true,
                            sealed_pack_code: true,
                            source_location: true,
                            destination_location: true,
                            assigned_user: {
                                select: {
                                    id: true,
                                    name: true,
                                    phone: true,
                                    profile_image_url: true,
                                },
                            },
                        },
                    },
                },
                orderBy: { created_at: 'desc' },
            }).then(async (data) => ({
                data,
                count: await this.db.attendance.count({ where: taskWhere }),
            }));

        // Query faculty attendance (skip if task-specific filters active)
        const facultyPromise = isTaskOnlyFilter
            ? Promise.resolve({ data: [] as any[], count: 0 })
            : this.db.facultyAttendance.findMany({
                where: facultyWhere,
                include: {
                    user: {
                        select: {
                            id: true,
                            name: true,
                            phone: true,
                            profile_image_url: true,
                        },
                    },
                },
                orderBy: { created_at: 'desc' },
            }).then(async (data) => ({
                data,
                count: await this.db.facultyAttendance.count({ where: facultyWhere }),
            }));

        const [taskResult, facultyResult] = await Promise.all([taskPromise, facultyPromise]);

        // Map task-based records
        const taskRecords = taskResult.data.map((r: any) => ({
            id: r.id,
            officer_name: r.task.assigned_user.name,
            officer_phone: r.task.assigned_user.phone,
            officer_profile_image: r.task.assigned_user.profile_image_url,
            image_url: r.image_url,
            latitude: Number(r.latitude),
            longitude: Number(r.longitude),
            is_within_geofence: r.is_within_geofence,
            distance_from_target: r.distance_from_target
                ? Number(r.distance_from_target).toFixed(2)
                : null,
            location_type: r.location_type,
            task_code: r.task.sealed_pack_code,
            task_source: r.task.source_location,
            task_destination: r.task.destination_location,
            created_at: r.created_at,
        }));

        // Map faculty attendance records
        const facultyRecords = facultyResult.data.map((r: any) => ({
            id: r.id,
            officer_name: r.user.name,
            officer_phone: r.user.phone,
            officer_profile_image: r.user.profile_image_url,
            image_url: r.image_url,
            latitude: Number(r.latitude),
            longitude: Number(r.longitude),
            is_within_geofence: true,
            distance_from_target: null,
            location_type: 'SELFIE',
            task_code: null,
            task_source: null,
            task_destination: null,
            created_at: r.created_at,
        }));

        // Merge and sort by created_at descending
        const allRecords = [...taskRecords, ...facultyRecords]
            .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

        // Manual pagination on merged results
        const total = taskResult.count + facultyResult.count;
        const paginated = allRecords.slice(offset, offset + limit);

        return {
            data: paginated,
            total,
            hasMore: offset + limit < total,
        };
    }

    /**
     * Calculate distance between two GPS coordinates using Haversine formula.
     * 
     * @param lat1 - Latitude of first point
     * @param lon1 - Longitude of first point
     * @param lat2 - Latitude of second point
     * @param lon2 - Longitude of second point
     * @returns Distance in meters
     */
    private calculateDistance(
        lat1: number,
        lon1: number,
        lat2: number,
        lon2: number,
    ): number {
        const R = 6371e3; // Earth's radius in meters
        const φ1 = (lat1 * Math.PI) / 180;
        const φ2 = (lat2 * Math.PI) / 180;
        const Δφ = ((lat2 - lat1) * Math.PI) / 180;
        const Δλ = ((lon2 - lon1) * Math.PI) / 180;

        const a =
            Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
            Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

        return R * c; // Distance in meters
    }

    /**
     * Calculate SHA-256 hash of image buffer.
     * Used for integrity verification.
     */
    private calculateSHA256(buffer: Buffer): string {
        return crypto.createHash('sha256').update(buffer).digest('hex');
    }

    /**
     * Save image to storage and return URL/path.
     * Creates attendance-specific subfolder.
     */
    private async saveImage(
        file: Express.Multer.File,
        taskId: string,
        locationType: string,
    ): Promise<string> {
        const uploadsDir = path.join(process.cwd(), 'uploads', 'attendance', taskId);

        // Create directory if it doesn't exist
        if (!fs.existsSync(uploadsDir)) {
            fs.mkdirSync(uploadsDir, { recursive: true });
        }

        // Generate filename
        const timestamp = Date.now();
        const extension = file.originalname.split('.').pop() || 'jpg';
        const filename = `${locationType.toLowerCase()}_${timestamp}.${extension}`;
        const filepath = path.join(uploadsDir, filename);

        // Write file
        fs.writeFileSync(filepath, file.buffer);

        // Return relative URL
        return `/uploads/attendance/${taskId}/${filename}`;
    }

    // ================================================================
    // FACULTY ATTENDANCE (Standalone daily selfie — no task required)
    // ================================================================

    /**
     * Save a faculty selfie image to Appwrite Storage.
     * Uses AppwriteService for cloud storage to ensure reliable access.
     */
    private async saveFacultyImage(
        file: Express.Multer.File,
        userId: string,
    ): Promise<string> {
        const timestamp = Date.now();
        const extension = file.originalname?.split('.').pop() || 'jpg';
        const filename = `faculty-attendance/${userId}/selfie_${timestamp}.${extension}`;

        const appwriteUrl = await this.appwriteService.uploadFile(
            file.buffer,
            filename,
            file.mimetype || 'image/jpeg',
        );

        if (!appwriteUrl) {
            throw new BadRequestException('Failed to upload attendance photo. Please try again.');
        }

        return appwriteUrl;
    }

    /**
     * Mark daily faculty attendance with selfie + GPS.
     * One attendance per officer per day.
     */
    async markFacultyAttendance(
        userId: string,
        imageFile: Express.Multer.File,
        latitude: number,
        longitude: number,
    ) {
        // Get today's date (start of day, UTC)
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        // Check if already marked today
        const existing = await this.db.facultyAttendance.findUnique({
            where: {
                user_id_date: {
                    user_id: userId,
                    date: today,
                },
            },
        });

        if (existing) {
            throw new ConflictException('Attendance already marked for today');
        }

        // Calculate image hash
        const imageHash = this.calculateSHA256(imageFile.buffer);

        // Save image
        const imageUrl = await this.saveFacultyImage(imageFile, userId);

        // Create record
        const attendance = await this.db.facultyAttendance.create({
            data: {
                user_id: userId,
                image_url: imageUrl,
                image_hash: imageHash,
                latitude,
                longitude,
                date: today,
            },
        });

        console.log(`[Faculty Attendance] Officer ${userId} marked attendance on ${today.toISOString().split('T')[0]}`);

        return attendance;
    }

    /**
     * Get today's faculty attendance for an officer.
     */
    async getFacultyAttendanceToday(userId: string) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        return this.db.facultyAttendance.findUnique({
            where: {
                user_id_date: {
                    user_id: userId,
                    date: today,
                },
            },
        });
    }

    /**
     * Get recent faculty attendance history for an officer.
     */
    async getFacultyAttendanceHistory(userId: string, days: number = 7) {
        const since = new Date();
        since.setDate(since.getDate() - days);
        since.setHours(0, 0, 0, 0);

        return this.db.facultyAttendance.findMany({
            where: {
                user_id: userId,
                date: { gte: since },
            },
            orderBy: { date: 'desc' },
        });
    }
}
