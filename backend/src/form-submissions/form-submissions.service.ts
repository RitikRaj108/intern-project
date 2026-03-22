import {
    Injectable,
    NotFoundException,
    BadRequestException,
    ForbiddenException,
} from '@nestjs/common';
import { FormSubmission, FormSubmissionStatus } from '@prisma/client';
import { PrismaService } from '../prisma';
import { NotificationsService, NotificationType } from '../notifications/notifications.service';

/**
 * Form Submissions Service
 * 
 * Handles the form approval workflow for Form 6:
 * 1. User submits form
 * 2. Admin reviews and approves/rejects with remarks
 * 3. User gets notified of status change
 * 
 * WORKFLOW:
 * - DRAFT: Form saved but not submitted
 * - SUBMITTED: Pending admin review
 * - APPROVED: Admin approved the form
 * - REJECTED: Admin rejected with remarks
 */
@Injectable()
export class FormSubmissionsService {
    constructor(
        private readonly db: PrismaService,
        private readonly notificationsService: NotificationsService,
    ) { }

    /**
     * Create a new form submission (DRAFT or SUBMITTED)
     */
    async create(
        schoolId: string,
        submittedBy: string,
        formType: string,
        status: FormSubmissionStatus = FormSubmissionStatus.DRAFT,
    ): Promise<FormSubmission> {
        // Check if submission already exists for this school and form type
        const existing = await this.db.formSubmission.findUnique({
            where: {
                school_id_form_type: {
                    school_id: schoolId,
                    form_type: formType,
                },
            },
        });

        if (existing) {
            throw new BadRequestException(`Form ${formType} already exists for this school`);
        }

        return this.db.formSubmission.create({
            data: {
                school_id: schoolId,
                submitted_by: submittedBy,
                form_type: formType,
                status,
                submitted_at: status === FormSubmissionStatus.SUBMITTED ? new Date() : null,
            },
        });
    }

    /**
     * Submit a draft form for approval
     */
    async submit(
        formId: string,
        userId: string,
    ): Promise<FormSubmission> {
        const form = await this.findById(formId);

        if (form.submitted_by !== userId) {
            throw new ForbiddenException('You can only submit your own forms');
        }

        if (form.status !== FormSubmissionStatus.DRAFT) {
            throw new BadRequestException('Only draft forms can be submitted');
        }

        return this.db.formSubmission.update({
            where: { id: formId },
            data: {
                status: FormSubmissionStatus.SUBMITTED,
                submitted_at: new Date(),
            },
        });
    }

    /**
     * Admin approves a form submission
     */
    async approve(
        formId: string,
        adminId: string,
    ): Promise<FormSubmission> {
        const form = await this.findById(formId);

        if (form.status !== FormSubmissionStatus.SUBMITTED) {
            throw new BadRequestException('Only submitted forms can be approved');
        }

        const updatedForm = await this.db.formSubmission.update({
            where: { id: formId },
            data: {
                status: FormSubmissionStatus.APPROVED,
                approved_by: adminId,
                approved_at: new Date(),
            },
        });

        // Send notification to submitter
        try {
            await this.notificationsService.sendToUser({
                userId: form.submitted_by,
                title: 'Form Approved',
                body: `Your ${form.form_type} form has been approved.`,
                type: NotificationType.FORM_APPROVAL,
            });
        } catch (error) {
            console.error('Failed to send notification:', error);
        }

        return updatedForm;
    }

    /**
     * Admin rejects a form submission with remarks
     */
    async reject(
        formId: string,
        adminId: string,
        reason: string,
    ): Promise<FormSubmission> {
        const form = await this.findById(formId);

        if (form.status !== FormSubmissionStatus.SUBMITTED) {
            throw new BadRequestException('Only submitted forms can be rejected');
        }

        if (!reason || reason.trim() === '') {
            throw new BadRequestException('Rejection reason is required');
        }

        const updatedForm = await this.db.formSubmission.update({
            where: { id: formId },
            data: {
                status: FormSubmissionStatus.REJECTED,
                rejection_reason: reason,
                approved_by: adminId, // Using same field to track who reviewed
                approved_at: new Date(),
            },
        });

        // Send notification to submitter
        try {
            await this.notificationsService.sendToUser({
                userId: form.submitted_by,
                title: 'Form Requires Revision',
                body: `Your ${form.form_type} form needs changes. Reason: ${reason}`,
                type: NotificationType.FORM_REJECTION,
            });
        } catch (error) {
            console.error('Failed to send notification:', error);
        }

        return updatedForm;
    }

    /**
     * Get form by ID
     */
    async findById(formId: string): Promise<FormSubmission> {
        const form = await this.db.formSubmission.findUnique({
            where: { id: formId },
        });

        if (!form) {
            throw new NotFoundException('Form submission not found');
        }

        return form;
    }

    /**
     * Get forms by school
     */
    async findBySchool(schoolId: string): Promise<FormSubmission[]> {
        return this.db.formSubmission.findMany({
            where: { school_id: schoolId },
            orderBy: { created_at: 'desc' },
        });
    }

    /**
     * Get user's form submissions
     */
    async findByUser(
        userId: string,
        status?: FormSubmissionStatus,
    ): Promise<FormSubmission[]> {
        return this.db.formSubmission.findMany({
            where: {
                submitted_by: userId,
                ...(status && { status }),
            },
            orderBy: { created_at: 'desc' },
        });
    }

    /**
     * Get all form submissions with optional filters (for admin)
     */
    async findAll(
        formType?: string,
        page: number = 1,
        limit: number = 20,
        districtId?: string,
        status?: FormSubmissionStatus,
        search?: string,
    ): Promise<{ data: any[]; total: number }> {
        const skip = (page - 1) * limit;

        const where: any = {
            ...(formType && { form_type: formType }),
            // Exclude DRAFT records (forms go directly to SUBMITTED, DRAFTs are unused)
            // When a specific status filter is provided, use that; otherwise exclude DRAFT
            status: status ? status : { not: FormSubmissionStatus.DRAFT },
        };

        // Add district filter if provided
        if (districtId) {
            where.school = {
                is: {
                    district_id: districtId,
                },
            };
        }

        // Add search filter (by school name or registration code)
        if (search) {
            where.school = {
                is: {
                    ...(where.school?.is || {}),
                    OR: [
                        { name: { contains: search, mode: 'insensitive' } },
                        { registration_code: { contains: search, mode: 'insensitive' } },
                    ],
                },
            };
        }

        const [data, total] = await Promise.all([
            this.db.formSubmission.findMany({
                where,
                skip,
                take: limit,
                orderBy: { submitted_at: 'desc' },
                include: {
                    school: {
                        include: {
                            district: true,
                        },
                    },
                },
            }),
            this.db.formSubmission.count({ where }),
        ]);

        return { data, total };
    }

    /**
     * Get all pending form submissions (for admin)
     */
    async findPending(
        formType?: string,
        page: number = 1,
        limit: number = 20,
        districtId?: string,
    ): Promise<{ data: any[]; total: number }> {
        const skip = (page - 1) * limit;

        const where: any = {
            status: FormSubmissionStatus.SUBMITTED,
            ...(formType && { form_type: formType }),
        };

        // Add district filter if provided
        if (districtId) {
            where.school = {
                is: {
                    district_id: districtId,
                },
            };
        }

        const [data, total] = await Promise.all([
            this.db.formSubmission.findMany({
                where,
                skip,
                take: limit,
                orderBy: { submitted_at: 'asc' }, // FIFO order
                include: {
                    school: {
                        include: {
                            district: true,
                        },
                    },
                },
            }),
            this.db.formSubmission.count({ where }),
        ]);

        return { data, total };
    }

    /**
     * Update a rejected form and resubmit
     */
    async resubmit(
        formId: string,
        userId: string,
    ): Promise<FormSubmission> {
        const form = await this.findById(formId);

        if (form.submitted_by !== userId) {
            throw new ForbiddenException('You can only resubmit your own forms');
        }

        if (form.status !== FormSubmissionStatus.REJECTED) {
            throw new BadRequestException('Only rejected forms can be resubmitted');
        }

        return this.db.formSubmission.update({
            where: { id: formId },
            data: {
                status: FormSubmissionStatus.SUBMITTED,
                submitted_at: new Date(),
                rejection_reason: null, // Clear previous reason
            },
        });
    }

    /**
     * Get form by school and type
     */
    async findBySchoolAndType(
        schoolId: string,
        formType: string,
    ): Promise<FormSubmission | null> {
        return this.db.formSubmission.findUnique({
            where: {
                school_id_form_type: {
                    school_id: schoolId,
                    form_type: formType,
                },
            },
        });
    }

    /**
     * Delete a draft form
     */
    async deleteDraft(
        formId: string,
        userId: string,
    ): Promise<void> {
        const form = await this.findById(formId);

        if (form.submitted_by !== userId) {
            throw new ForbiddenException('You can only delete your own forms');
        }

        if (form.status !== FormSubmissionStatus.DRAFT) {
            throw new BadRequestException('Only draft forms can be deleted');
        }

        await this.db.formSubmission.delete({
            where: { id: formId },
        });
    }

    /**
     * Get form submission stats for admin dashboard
     * Returns counts for: pending, approved today, rejected today, total processed
     */
    async getStats(): Promise<{
        pending: number;
        approvedToday: number;
        rejectedToday: number;
        totalProcessed: number;
    }> {
        // Get start of today (midnight)
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const [pending, approvedToday, rejectedToday, totalProcessed] = await Promise.all([
            // Count pending (submitted) forms
            this.db.formSubmission.count({
                where: { status: FormSubmissionStatus.SUBMITTED },
            }),
            // Count forms approved today
            this.db.formSubmission.count({
                where: {
                    status: FormSubmissionStatus.APPROVED,
                    approved_at: { gte: today },
                },
            }),
            // Count forms rejected today
            this.db.formSubmission.count({
                where: {
                    status: FormSubmissionStatus.REJECTED,
                    approved_at: { gte: today },
                },
            }),
            // Count total processed (approved + rejected all time)
            this.db.formSubmission.count({
                where: {
                    status: {
                        in: [FormSubmissionStatus.APPROVED, FormSubmissionStatus.REJECTED],
                    },
                },
            }),
        ]);

        return {
            pending,
            approvedToday,
            rejectedToday,
            totalProcessed,
        };
    }

    /**
     * Get all schools with their form submission status (for admin "Forms Report").
     * Cross-references all schools against FormSubmission records.
     * Schools with missing forms are sorted first, then completed ones.
     * 
     * A form is considered "missing" if:
     * - No FormSubmission record exists for that school+formType, OR
     * - The record exists but is still in DRAFT status
     */
    async findMissing(
        formType?: string,
        page: number = 1,
        limit: number = 20,
        districtId?: string,
        search?: string,
        completionStatus: 'all' | 'missing' | 'completed' = 'all',
    ): Promise<{
        data: Array<{
            id: string;
            name: string;
            registration_code: string;
            district: { id: string; name: string } | null;
            headmaster: { name: string; phone: string } | null;
            missingForms: string[];
            totalForms: number;
            submittedForms: number;
        }>;
        total: number;
        totalMissing: number;
        totalMissingForms: number;
    }> {
        const ALL_FORM_TYPES = ['6A', '6B', '6C_LOWER', '6C_HIGHER', '6D'];

        // Build the school where clause
        const schoolWhere: any = {};
        if (districtId) {
            schoolWhere.district_id = districtId;
        }
        if (search) {
            schoolWhere.OR = [
                { name: { contains: search, mode: 'insensitive' } },
                { registration_code: { contains: search, mode: 'insensitive' } },
            ];
        }

        // If filtering by a specific form type, only check THAT form
        const targetFormTypes = formType ? [formType] : ALL_FORM_TYPES;

        // Step 1: Get all schools with their form submissions
        const allSchools = await this.db.school.findMany({
            where: schoolWhere,
            include: {
                district: true,
                faculties: {
                    where: {
                        user: {
                            role: 'HEADMASTER',
                        },
                    },
                    include: {
                        user: {
                            select: { name: true, phone: true },
                        },
                    },
                    take: 1,
                },
                formSubmissions: {
                    where: {
                        form_type: { in: targetFormTypes },
                        // Only count SUBMITTED and APPROVED forms as "submitted"
                        // DRAFT and REJECTED forms are treated as missing
                        // (rejected forms need resubmission by headmaster)
                        status: { in: [FormSubmissionStatus.SUBMITTED, FormSubmissionStatus.APPROVED] },
                    },
                    select: { form_type: true, status: true },
                },
            },
            orderBy: { name: 'asc' },
        });

        // Step 2: Map all schools with their submission status
        const allSchoolsMapped = allSchools
            .map((school) => {
                const submittedTypes = new Set(
                    school.formSubmissions.map((fs) => fs.form_type),
                );
                const missingForms = targetFormTypes.filter(
                    (ft) => !submittedTypes.has(ft),
                );

                return {
                    id: school.id,
                    name: school.name,
                    registration_code: school.registration_code,
                    district: school.district
                        ? { id: school.district.id, name: school.district.name }
                        : null,
                    headmaster:
                        school.faculties.length > 0
                            ? {
                                name: school.faculties[0].user.name,
                                phone: school.faculties[0].user.phone,
                            }
                            : null,
                    missingForms,
                    totalForms: ALL_FORM_TYPES.length,
                    submittedForms: ALL_FORM_TYPES.length - missingForms.length,
                };
            })
            // Sort: schools with missing forms first, then completed ones
            .sort((a, b) => {
                if (a.missingForms.length > 0 && b.missingForms.length === 0) return -1;
                if (a.missingForms.length === 0 && b.missingForms.length > 0) return 1;
                // Within same group, sort by most missing first
                return b.missingForms.length - a.missingForms.length;
            });

        // Step 3: Count schools with missing forms and total missing form entries (always from full list)
        const totalMissing = allSchoolsMapped.filter((s) => s.missingForms.length > 0).length;
        const totalMissingForms = allSchoolsMapped.reduce((sum, s) => sum + s.missingForms.length, 0);

        // Step 4: Apply completion status filter
        const filtered = completionStatus === 'missing'
            ? allSchoolsMapped.filter((s) => s.missingForms.length > 0)
            : completionStatus === 'completed'
                ? allSchoolsMapped.filter((s) => s.missingForms.length === 0)
                : allSchoolsMapped;

        // Step 5: Paginate the results
        const total = filtered.length;
        const skip = (page - 1) * limit;
        const data = filtered.slice(skip, skip + limit);

        return { data, total, totalMissing, totalMissingForms };
    }
}
