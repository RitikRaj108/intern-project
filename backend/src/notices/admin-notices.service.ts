import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma';
import { CreateNoticeDto, UpdateNoticeDto, SendNoticeDto } from './dto/notice.dto';
import { NoticeType, SelectionStatus, User, UserRole } from '@prisma/client';

// Max file size: 5MB
const MAX_FILE_SIZE = 5 * 1024 * 1024;

@Injectable()
export class AdminNoticesService {
    constructor(private readonly db: PrismaService) { }

    /**
     * Get all notices with optional filters and pagination.
     * Subject Coordinators only see notices they created.
     */
    async getAllNotices(filters: {
        priority?: string;
        isActive?: boolean;
        schoolId?: string;
        type?: string;
        search?: string;
        limit?: number;
        offset?: number;
    }, currentUser?: User) {
        const where: any = {};

        // Subject Coordinators only see notices they created
        if (currentUser?.role === UserRole.SUBJECT_COORDINATOR) {
            where.created_by = currentUser.id;
        }

        if (filters.priority) {
            where.priority = filters.priority;
        }

        if (filters.isActive !== undefined) {
            where.is_active = filters.isActive;
        }

        if (filters.schoolId) {
            where.school_id = filters.schoolId;
        }

        if (filters.type) {
            where.type = filters.type;
        }

        if (filters.search) {
            where.OR = [
                { title: { contains: filters.search, mode: 'insensitive' } },
                { content: { contains: filters.search, mode: 'insensitive' } },
                { school: { name: { contains: filters.search, mode: 'insensitive' } } },
            ];
        }

        const [notices, total] = await Promise.all([
            this.db.notice.findMany({
                where,
                include: {
                    school: {
                        select: {
                            id: true,
                            name: true,
                            district: {
                                select: {
                                    id: true,
                                    name: true,
                                },
                            },
                        },
                    },
                    creator: {
                        select: {
                            id: true,
                            name: true,
                            email: true,
                        },
                    },
                    _count: {
                        select: { recipients: true },
                    },
                },
                orderBy: [
                    { created_at: 'desc' },
                ],
                ...(filters.limit && { take: filters.limit }),
                ...(filters.offset && { skip: filters.offset }),
            }),
            this.db.notice.count({ where }),
        ]);

        console.log('Total notices found:', total);

        return { data: notices, total };
    }

    /**
     * Get all notices using cursor-based pagination.
     * Uses the notice `id` as cursor for efficient keyset pagination.
     */
    async getAllNoticesCursor(filters: {
        type?: string;
        search?: string;
        limit?: number;
        cursor?: string;
    }, currentUser?: User) {
        const where: any = {};

        // Subject Coordinators only see notices they created
        if (currentUser?.role === UserRole.SUBJECT_COORDINATOR) {
            where.created_by = currentUser.id;
        }

        if (filters.type) {
            where.type = filters.type;
        }

        if (filters.search) {
            where.OR = [
                { title: { contains: filters.search, mode: 'insensitive' } },
                { content: { contains: filters.search, mode: 'insensitive' } },
                { school: { name: { contains: filters.search, mode: 'insensitive' } } },
            ];
        }

        const limit = filters.limit || 50;

        const queryArgs: any = {
            where,
            include: {
                school: {
                    select: {
                        id: true,
                        name: true,
                        district: {
                            select: {
                                id: true,
                                name: true,
                            },
                        },
                    },
                },
                creator: {
                    select: {
                        id: true,
                        name: true,
                        email: true,
                    },
                },
                _count: {
                    select: { recipients: true },
                },
            },
            orderBy: [{ created_at: 'desc' as const }],
            take: limit,
        };

        if (filters.cursor) {
            queryArgs.cursor = { id: filters.cursor };
            queryArgs.skip = 1; // skip the cursor item itself
        }

        const [data, total] = await Promise.all([
            this.db.notice.findMany(queryArgs),
            this.db.notice.count({ where }),
        ]);

        const hasMore = data.length === limit;
        const nextCursor = hasMore && data.length > 0
            ? data[data.length - 1].id
            : null;

        return {
            data,
            total,
            nextCursor,
            hasMore,
        };
    }

    /**
     * Get a single notice by ID.
     */
    async getNoticeById(noticeId: string) {
        const notice = await this.db.notice.findUnique({
            where: { id: noticeId },
            include: {
                school: {
                    select: {
                        id: true,
                        name: true,
                        district: {
                            select: {
                                id: true,
                                name: true,
                            },
                        },
                    },
                },
                creator: {
                    select: {
                        id: true,
                        name: true,
                        email: true,
                    },
                },
                recipients: {
                    select: {
                        user: {
                            select: {
                                id: true,
                                name: true,
                                email: true,
                                phone: true,
                                role: true,
                            },
                        },
                        is_read: true,
                        read_at: true,
                    },
                },
            },
        });

        if (!notice) {
            throw new NotFoundException('Notice not found');
        }

        return notice;
    }

    /**
     * Create a new notice.
     */
    async createNotice(dto: CreateNoticeDto) {
        return this.db.notice.create({
            data: {
                title: dto.title,
                content: dto.content,
                expires_at: dto.expires_at ? new Date(dto.expires_at) : null,
                school_id: dto.school_id || null,
                created_by: dto.created_by || null,
                is_active: true,
            },
            include: {
                school: {
                    select: {
                        id: true,
                        name: true,
                    },
                },
            },
        });
    }

    /**
     * Update an existing notice.
     */
    async updateNotice(noticeId: string, dto: UpdateNoticeDto) {
        const existing = await this.db.notice.findUnique({
            where: { id: noticeId },
        });

        if (!existing) {
            throw new NotFoundException('Notice not found');
        }

        return this.db.notice.update({
            where: { id: noticeId },
            data: {
                ...(dto.title && { title: dto.title }),
                ...(dto.content && { content: dto.content }),
                ...(dto.priority && { priority: dto.priority }),
                ...(dto.expires_at !== undefined && {
                    expires_at: dto.expires_at ? new Date(dto.expires_at) : null
                }),
                ...(dto.is_active !== undefined && { is_active: dto.is_active }),
                ...(dto.school_id !== undefined && { school_id: dto.school_id || null }),
            },
            include: {
                school: {
                    select: {
                        id: true,
                        name: true,
                    },
                },
            },
        });
    }

    /**
     * Delete a notice.
     */
    async deleteNotice(noticeId: string) {
        const existing = await this.db.notice.findUnique({
            where: { id: noticeId },
        });

        if (!existing) {
            throw new NotFoundException('Notice not found');
        }

        await this.db.notice.delete({
            where: { id: noticeId },
        });

        return { success: true, message: 'Notice deleted successfully' };
    }

    /**
     * Toggle the active status of a notice.
     */
    async toggleActive(noticeId: string) {
        const existing = await this.db.notice.findUnique({
            where: { id: noticeId },
        });

        if (!existing) {
            throw new NotFoundException('Notice not found');
        }

        return this.db.notice.update({
            where: { id: noticeId },
            data: {
                is_active: !existing.is_active,
            },
        });
    }

    /**
     * Send a notice to specific users.
     * Creates a global notice that is visible to all users.
     * For Paper Setter/Checker types, also creates PaperSetterSelection records.
     */
    async sendNotice(dto: SendNoticeDto, createdBy: string) {
        // Validate file size if provided
        if (dto.file_size && dto.file_size > MAX_FILE_SIZE) {
            throw new BadRequestException('File size must be less than 5MB');
        }

        // Validate class_level for Paper Setter/Checker types
        const isPaperSetterType = dto.type === NoticeType.PAPER_SETTER || dto.type === NoticeType.PAPER_CHECKER;
        if (isPaperSetterType) {
            if (!dto.subject) {
                throw new BadRequestException('Subject is required for Paper Setter/Checker notices');
            }
            if (!dto.class_level) {
                throw new BadRequestException('Class level is required for Paper Setter/Checker notices');
            }
        }

        // Verify that all user IDs exist
        const users = await this.db.user.findMany({
            where: { id: { in: dto.user_ids } },
            select: { id: true },
        });

        if (users.length !== dto.user_ids.length) {
            throw new BadRequestException('One or more user IDs are invalid');
        }

        // Create a TARGETED notice (only visible to specific users)
        const notice = await this.db.notice.create({
            data: {
                title: dto.title,
                content: dto.message,
                type: dto.type ?? NoticeType.GENERAL,
                subject: dto.subject,
                venue: dto.venue,
                event_time: dto.event_time,
                event_date: dto.event_date ? new Date(dto.event_date) : null,
                is_active: true,
                is_targeted: true, // Mark as targeted notice
                created_by: createdBy,
                file_url: dto.file_url,
                file_name: dto.file_name,
                // Create recipient records for each user
                recipients: {
                    createMany: {
                        data: dto.user_ids.map(userId => ({ user_id: userId })),
                    },
                },
            },
            include: {
                creator: {
                    select: {
                        id: true,
                        name: true,
                        email: true,
                    },
                },
                recipients: {
                    select: { user_id: true },
                },
            },
        });

        // If Paper Setter or Paper Checker, create PaperSetterSelection records
        let selectionsCreated = 0;
        let selectionsSkipped = 0;
        if (isPaperSetterType && dto.subject && dto.class_level) {
            const selectionType = dto.type === NoticeType.PAPER_SETTER ? 'PAPER_SETTER' : 'EXAMINER';

            for (const userId of dto.user_ids) {
                try {
                    // Check if selection already exists for this teacher
                    const existingSelection = await this.db.paperSetterSelection.findFirst({
                        where: { teacher_id: userId },
                    });

                    if (existingSelection) {
                        selectionsSkipped++;
                        continue;
                    }

                    // Create paper setter selection with file URL if provided
                    await this.db.paperSetterSelection.create({
                        data: {
                            teacher_id: userId,
                            coordinator_id: createdBy,
                            subject: dto.subject,
                            class_level: dto.class_level,
                            selection_type: selectionType,
                            invitation_message: dto.message,
                            official_order_url: dto.file_url,
                            status: SelectionStatus.INVITED,
                        },
                    });
                    selectionsCreated++;
                } catch (error) {
                    // If it's a unique constraint error, skip this user
                    selectionsSkipped++;
                }
            }
        }

        return {
            success: true,
            message: `Notice sent to ${dto.user_ids.length} user${dto.user_ids.length === 1 ? '' : 's'} successfully`,
            notice,
            details: {
                total: dto.user_ids.length,
                success: dto.user_ids.length,
                failed: 0,
                selectionsCreated,
                selectionsSkipped,
            },
        };
    }
}
