import {
    Controller,
    Post,
    Get,
    Query,
    UseGuards,
    UseInterceptors,
    UploadedFile,
    ParseFilePipe,
    FileTypeValidator,
    MaxFileSizeValidator,
    Req,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AttendanceService } from './attendance.service';
import { JwtAuthGuard } from '../shared/guards/jwt-auth.guard';
import { RolesGuard } from '../shared/guards/roles.guard';
import { Roles } from '../shared/decorators/roles.decorator';
import { UserRole } from '@prisma/client';

/**
 * Faculty Attendance Controller.
 *
 * Standalone daily selfie attendance for SEBA Officers (no task required).
 *
 * ENDPOINTS:
 * POST /api/faculty/attendance       - Mark daily attendance with selfie
 * GET  /api/faculty/attendance/today  - Get today's attendance status
 * GET  /api/faculty/attendance/history - Get recent attendance history
 */
@Controller('faculty/attendance')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.SEBA_OFFICER)
export class FacultyAttendanceController {
    constructor(private readonly attendanceService: AttendanceService) { }

    /**
     * Mark daily attendance with a selfie photo + GPS coordinates.
     * One attendance per officer per day.
     */
    @Post()
    @UseInterceptors(FileInterceptor('image'))
    async markAttendance(
        @UploadedFile(
            new ParseFilePipe({
                validators: [
                    new MaxFileSizeValidator({ maxSize: 10 * 1024 * 1024 }), // 10MB
                    new FileTypeValidator({ fileType: /(jpg|jpeg|png|webp)$/i }),
                ],
            }),
        )
        image: Express.Multer.File,
        @Req() req: any,
    ) {
        const userId = req.user.id;
        const latitude = parseFloat(req.body.latitude);
        const longitude = parseFloat(req.body.longitude);

        if (isNaN(latitude) || isNaN(longitude)) {
            return { success: false, error: 'Invalid latitude or longitude' };
        }

        const attendance = await this.attendanceService.markFacultyAttendance(
            userId,
            image,
            latitude,
            longitude,
        );

        return {
            success: true,
            message: 'Attendance marked successfully',
            attendance: {
                id: attendance.id,
                image_url: attendance.image_url,
                latitude: Number(attendance.latitude),
                longitude: Number(attendance.longitude),
                timestamp: attendance.created_at,
                date: attendance.date,
            },
        };
    }

    /**
     * Get today's attendance status for the current officer.
     */
    @Get('today')
    async getTodayAttendance(@Req() req: any) {
        const userId = req.user.id;
        const record = await this.attendanceService.getFacultyAttendanceToday(userId);

        return {
            success: true,
            attendance: record
                ? {
                    id: record.id,
                    image_url: record.image_url,
                    latitude: Number(record.latitude),
                    longitude: Number(record.longitude),
                    timestamp: record.created_at,
                    date: record.date,
                }
                : null,
        };
    }

    /**
     * Get recent attendance history for the current officer.
     */
    @Get('history')
    async getAttendanceHistory(
        @Req() req: any,
        @Query('days') days?: string,
    ) {
        const userId = req.user.id;
        const numDays = days ? parseInt(days, 10) : 7;

        const records = await this.attendanceService.getFacultyAttendanceHistory(
            userId,
            numDays,
        );

        return {
            success: true,
            records: records.map((r: any) => ({
                id: r.id,
                image_url: r.image_url,
                latitude: Number(r.latitude),
                longitude: Number(r.longitude),
                timestamp: r.created_at,
                date: r.date,
            })),
        };
    }
}
