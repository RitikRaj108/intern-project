import {
    Controller,
    Get,
    Query,
    UseGuards,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { JwtAuthGuard, RolesGuard } from '../shared/guards';
import { Roles } from '../shared/decorators';
import { AttendanceService } from './attendance.service';

/**
 * Admin Attendance Controller.
 *
 * Provides read-only access to all NBSE officer attendance records.
 * Only accessible by ADMIN and SUPER_ADMIN.
 *
 * ENDPOINTS:
 * GET /api/admin/attendance - List all attendance records with filters
 *
 * @see Frontend Service: admin-cms/services/attendance.service.ts
 */
@Controller('admin/attendance')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN)
export class AdminAttendanceController {
    constructor(private readonly attendanceService: AttendanceService) { }

    /**
     * GET /admin/attendance
     * List all officer attendance records with pagination and date filter.
     */
    @Get()
    async getAll(
        @Query('limit') limit?: string,
        @Query('offset') offset?: string,
        @Query('date') date?: string,
        @Query('location_type') location_type?: string,
        @Query('geofence') geofence?: string,
        @Query('search') search?: string,
    ) {
        return this.attendanceService.findAll(
            limit ? parseInt(limit, 10) : 20,
            offset ? parseInt(offset, 10) : 0,
            date || undefined,
            location_type === 'PICKUP' || location_type === 'DESTINATION' ? location_type : undefined,
            geofence === 'true' ? true : geofence === 'false' ? false : undefined,
            search || undefined,
        );
    }
}
