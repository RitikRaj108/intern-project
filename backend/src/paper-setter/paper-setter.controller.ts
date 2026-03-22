import {
    Controller,
    Get,
    Post,
    Patch,
    Delete,
    Body,
    Param,
    Query,
    UseGuards,
    UseInterceptors,
    UploadedFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { User, UserRole, SelectionStatus } from '@prisma/client';
import { JwtAuthGuard, RolesGuard } from '../shared/guards';
import { Roles, CurrentUser } from '../shared/decorators';
import { PaperSetterService } from './paper-setter.service';

/**
 * Paper Setter Controller
 * 
 * Endpoints for confidential paper setter selection system.
 */
@Controller('paper-setter')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PaperSetterController {
    constructor(private readonly paperSetterService: PaperSetterService) { }

    /**
     * Search teachers for selection
     * GET /api/paper-setter/search?subject=Mathematics&classLevel=10
     */
    @Get('search')
    @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.SUBJECT_COORDINATOR, UserRole.ASSISTANT)
    async searchTeachers(
        @CurrentUser() user: User,
        @Query('subject') subject: string,
        @Query('classLevel') classLevel: string,
        @Query('districtId') districtId?: string,
        @Query('schoolId') schoolId?: string,
        @Query('search') search?: string,
    ) {
        return this.paperSetterService.searchTeachers(
            user.id,
            subject,
            parseInt(classLevel, 10),
            { districtId, schoolId, search },
        );
    }

    /**
     * Select a teacher as paper setter or examiner
     * POST /api/paper-setter/select
     */
    @Post('select')
    @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.SUBJECT_COORDINATOR, UserRole.ASSISTANT)
    async selectTeacher(
        @CurrentUser() user: User,
        @Body() body: {
            teacherId: string;
            subject: string;
            classLevel: number;
            selectionType: 'PAPER_SETTER' | 'EXAMINER';
            invitationMessage?: string;
        },
    ) {
        return this.paperSetterService.selectTeacher(user.id, body.teacherId, {
            subject: body.subject,
            classLevel: body.classLevel,
            selectionType: body.selectionType,
            invitationMessage: body.invitationMessage,
        });
    }

    /**
     * Send reminder to a teacher who hasn't accepted
     * POST /api/paper-setter/remind/:id
     */
    @Post('remind/:id')
    @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.SUBJECT_COORDINATOR, UserRole.ASSISTANT)
    async remindTeacher(
        @CurrentUser() user: User,
        @Param('id') selectionId: string,
    ) {
        return this.paperSetterService.remindTeacher(selectionId, user.id);
    }

    /**
     * Get coordinator's selections
     * GET /api/paper-setter/my-selections
     */
    @Get('my-selections')
    @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.SUBJECT_COORDINATOR, UserRole.ASSISTANT)
    async getMySelections(@CurrentUser() user: User) {
        return this.paperSetterService.getCoordinatorSelections(user.id);
    }

    /**
     * Get teacher's pending invitations
     * GET /api/paper-setter/invitations
     */
    @Get('invitations')
    @Roles(UserRole.TEACHER)
    async getMyInvitations(@CurrentUser() user: User) {
        return this.paperSetterService.getTeacherInvitations(user.id);
    }

    /**
     * Accept invitation (NO REJECT OPTION)
     * POST /api/paper-setter/accept/:id
     */
    @Post('accept/:id')
    @Roles(UserRole.TEACHER)
    async acceptInvitation(
        @CurrentUser() user: User,
        @Param('id') selectionId: string,
    ) {
        return this.paperSetterService.acceptInvitation(user.id, selectionId);
    }

    /**
     * Upload official order PDF
     * POST /api/paper-setter/:id/official-order
     */
    @Post(':id/official-order')
    @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.SUBJECT_COORDINATOR, UserRole.ASSISTANT)
    @UseInterceptors(FileInterceptor('file'))
    async uploadOfficialOrder(
        @CurrentUser() user: User,
        @Param('id') selectionId: string,
        @Body('fileUrl') fileUrl: string,
    ) {
        return this.paperSetterService.uploadOfficialOrder(user.id, selectionId, fileUrl);
    }

    /**
     * Get school selection count (for warning)
     * GET /api/paper-setter/school-count/:schoolId
     */
    @Get('school-count/:schoolId')
    @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.SUBJECT_COORDINATOR, UserRole.ASSISTANT)
    async getSchoolCount(@Param('schoolId') schoolId: string) {
        return this.paperSetterService.getSchoolSelectionCount(schoolId);
    }

    /**
     * Check for duplicate selection (for warning when sending notices)
     * GET /api/paper-setter/check-duplicate
     */
    @Get('check-duplicate')
    @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.SUBJECT_COORDINATOR, UserRole.ASSISTANT)
    async checkDuplicateSelection(
        @Query('schoolId') schoolId: string,
        @Query('subject') subject: string,
        @Query('classLevel') classLevel: string,
        @Query('selectionType') selectionType: 'PAPER_SETTER' | 'EXAMINER',
    ) {
        return this.paperSetterService.checkDuplicateSelection({
            schoolId,
            subject,
            classLevel: parseInt(classLevel, 10),
            selectionType,
        });
    }

    /**
     * Batch check for existing selections across multiple schools
     * POST /api/paper-setter/check-duplicate-batch
     */
    @Post('check-duplicate-batch')
    @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.SUBJECT_COORDINATOR, UserRole.ASSISTANT)
    async checkDuplicateSelectionBatch(
        @Body() body: {
            schoolIds: string[];
        },
    ) {
        return this.paperSetterService.checkDuplicateSelectionBatch({
            schoolIds: body.schoolIds,
        });
    }

    /**
     * Get all selections (Admin view)
     * GET /api/paper-setter/all
     */
    @Get('all')
    @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.SUBJECT_COORDINATOR, UserRole.ASSISTANT)
    async getAllSelections(
        @CurrentUser() user: User,
        @Query('subject') subject?: string,
        @Query('classLevel') classLevel?: string,
        @Query('status') status?: SelectionStatus,
        @Query('selectionType') selectionType?: 'PAPER_SETTER' | 'EXAMINER',
        @Query('search') search?: string,
        @Query('page') page?: string,
        @Query('limit') limit?: string,
    ) {
        return this.paperSetterService.getAllSelections(user.id, {
            subject,
            classLevel: classLevel ? parseInt(classLevel, 10) : undefined,
            status,
            selectionType,
            search,
            page: page ? parseInt(page, 10) : 1,
            limit: limit ? parseInt(limit, 10) : 20,
        });
    }

    /**
     * Get school-wise selection statistics
     * GET /api/paper-setter/school-wise
     */
    @Get('school-wise')
    @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.SUBJECT_COORDINATOR, UserRole.ASSISTANT)
    async getSchoolWiseSelections(
        @Query('subject') subject?: string,
        @Query('status') status?: SelectionStatus,
        @Query('districtId') districtId?: string,
        @Query('search') search?: string,
        @Query('page') page?: string,
        @Query('limit') limit?: string,
    ) {
        return this.paperSetterService.getSchoolWiseSelections({
            subject,
            status,
            districtId,
            search,
            page: page ? parseInt(page, 10) : 1,
            limit: limit ? parseInt(limit, 10) : 10,
        });
    }

    /**
     * Delete all selections for a school (Admin only)
     * DELETE /api/paper-setter/school/:schoolId
     */
    @Delete('school/:schoolId')
    @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.SUBJECT_COORDINATOR, UserRole.ASSISTANT)
    async deleteSchoolSelections(@Param('schoolId') schoolId: string) {
        const count = await this.paperSetterService.deleteSchoolSelections(schoolId);
        return { success: true, message: `${count} selections deleted`, deletedCount: count };
    }

    /**
     * Delete a selection (Admin only)
     * DELETE /api/paper-setter/:id
     */
    @Delete(':id')
    @Roles(UserRole.ADMIN, UserRole.SUPER_ADMIN, UserRole.SUBJECT_COORDINATOR, UserRole.ASSISTANT)
    async deleteSelection(@Param('id') selectionId: string) {
        await this.paperSetterService.deleteSelection(selectionId);
        return { success: true, message: 'Selection deleted' };
    }
}
