import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { User, UserRole, Gender } from '@prisma/client';
import { Prisma } from '@prisma/client';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma';
import { CreateUserDto } from './dto/create-user.dto';
import { AuditLogsService, AuditAction } from '../audit-logs/audit-logs.service';
import { NotificationsService, NotificationType } from '../notifications/notifications.service';
import * as bcrypt from 'bcrypt';

/**
 * Registration data interface.
 */
export interface RegisterUserData {
    name: string;
    email: string;
    password: string; // Already hashed
    phone: string;
    role: UserRole;
    gender: Gender;
    profile_image_url?: string;
    is_active: boolean;
}

/**
 * Users Service.
 * Handles all user-related business logic.
 * All sensitive operations are logged to audit_logs.
 */
@Injectable()
export class UsersService {
    constructor(
        private readonly db: PrismaService,
        private readonly auditLogsService: AuditLogsService,
        private readonly notificationsService: NotificationsService,
        private readonly configService: ConfigService,
    ) { }

    /**
     * Create a new user.
     * Phone must be unique across all users.
     * 
     * @param createUserDto - User creation data
     * @param creatorId - ID of the admin creating the user
     * @param ipAddress - IP address of the request
     * @returns Created user
     * @throws ConflictException if phone already exists
     */
    async create(
        createUserDto: CreateUserDto,
        creatorId: string,
        ipAddress: string | null,
    ): Promise<User> {
        // Check if phone already exists
        const existingUser = await this.db.user.findUnique({
            where: { phone: createUserDto.phone },
        });

        if (existingUser) {
            throw new ConflictException('User with this phone number already exists');
        }

        // Also check email uniqueness if provided
        if (createUserDto.email) {
            const existingEmail = await this.db.user.findFirst({
                where: { email: createUserDto.email },
            });
            if (existingEmail) {
                throw new ConflictException('User with this email already exists');
            }
        }

        // Hash the password (skip in development)
        const isDev = this.configService.get<string>('NODE_ENV') === 'development';
        const hashedPassword = isDev ? createUserDto.password : await bcrypt.hash(createUserDto.password, 10);

        // Build creation data
        const userData: Prisma.UserCreateInput = {
            name: createUserDto.name,
            phone: createUserDto.phone,
            password: hashedPassword,
            role: createUserDto.role as UserRole,
            is_active: createUserDto.is_active ?? true,
            device_id: null,
        };

        if (createUserDto.email) {
            userData.email = createUserDto.email;
        }
        if (createUserDto.gender) {
            userData.gender = createUserDto.gender as Gender;
        }
        if (createUserDto.coordinator_subject) {
            userData.coordinator_subject = createUserDto.coordinator_subject;
        }
        if (createUserDto.coordinator_class_group) {
            userData.coordinator_class_group = createUserDto.coordinator_class_group;
        }

        // Create user
        const savedUser = await this.db.user.create({
            data: userData,
        });

        // Log to audit trail
        await this.auditLogsService.log(
            AuditAction.USER_CREATED,
            'User',
            savedUser.id,
            creatorId,
            ipAddress,
        );

        return savedUser;
    }

    /**
     * Find all users.
     * Used by admin to list all users.
     * Includes faculty and related data for display.
     */
    async findAll(): Promise<User[]> {
        return this.db.user.findMany({
            include: {
                faculty: {
                    include: {
                        school: {
                            include: {
                                district: true,
                            },
                        },
                        teaching_assignments: true,
                    },
                },
            },
            orderBy: { created_at: 'desc' },
        });
    }

    /**
     * Find users with pagination and filters.
     * Server-side pagination - only fetches data for the requested page.
     */
    async findAllPaginated(params: {
        page: number;
        limit: number;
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
    }): Promise<{
        data: User[];
        total: number;
        page: number;
        limit: number;
        totalPages: number;
    }> {
        const { page, limit, role, district_id, school_id, class_level, class_levels, subject, search, is_active, approval_status, exclude_roles, is_center_superintendent, sort_order } = params;

        // Build the list of roles to exclude (always exclude ADMIN and SUPER_ADMIN)
        const rolesToExclude: UserRole[] = [UserRole.ADMIN, UserRole.SUPER_ADMIN];
        if (exclude_roles && exclude_roles.length > 0) {
            exclude_roles.forEach(r => {
                if (Object.values(UserRole).includes(r as UserRole)) {
                    rolesToExclude.push(r as UserRole);
                }
            });
        }

        // Build where clause
        const where: any = {
            // Exclude specified roles
            role: {
                notIn: rolesToExclude,
            },
        };

        // Role filter
        if (role === 'TEACHERS_AND_HEADMASTERS') {
            where.role = { in: [UserRole.HEADMASTER, UserRole.TEACHER], notIn: rolesToExclude };
        } else if (role && Object.values(UserRole).includes(role as UserRole)) {
            where.role = role as UserRole;
        }

        // Center Superintendent filter - show headmasters/teachers who are assigned as CS
        if (is_center_superintendent) {
            where.is_center_superintendent = true;
            // Don't filter by role if looking for center superintendents
            // (they can be either HEADMASTER or TEACHER)
            if (!role || role === 'TEACHERS_AND_HEADMASTERS') {
                where.role = { in: [UserRole.HEADMASTER, UserRole.TEACHER], notIn: rolesToExclude };
            }
        }

        // Active status filter
        if (is_active !== undefined) {
            where.is_active = is_active;
        }

        // Approval status filter (through faculty)
        if (approval_status) {
            where.faculty = {
                ...where.faculty,
                approval_status: approval_status,
            };
        }

        // Search filter (name, phone, email)
        if (search) {
            where.OR = [
                { name: { contains: search, mode: 'insensitive' } },
                { phone: { contains: search, mode: 'insensitive' } },
                { email: { contains: search, mode: 'insensitive' } },
            ];
        }

        // District filter (through faculty -> school -> district)
        if (district_id) {
            where.faculty = {
                ...where.faculty,
                school: {
                    district_id,
                },
            };
        }

        // School filter
        if (school_id) {
            where.faculty = {
                ...where.faculty,
                school_id,
            };
        }

        // Class level filter (through teaching_assignments)
        if (class_level) {
            where.faculty = {
                ...where.faculty,
                teaching_assignments: {
                    some: {
                        class_level,
                    },
                },
            };
        }

        // Class levels array filter (for SUBJECT_COORDINATOR - filters by multiple class levels)
        // Combined with subject filter below when both are present
        if (class_levels && class_levels.length > 0 && subject) {
            // When BOTH class_levels and subject are provided, find teachers who teach:
            // this subject AND at least one of the class levels
            where.faculty = {
                ...where.faculty,
                teaching_assignments: {
                    some: {
                        class_level: { in: class_levels },
                        subject: { equals: subject, mode: 'insensitive' },
                    },
                },
            };
        } else if (class_levels && class_levels.length > 0) {
            // Only class_levels filter
            where.faculty = {
                ...where.faculty,
                teaching_assignments: {
                    some: {
                        class_level: { in: class_levels },
                    },
                },
            };
        } else if (subject) {
            // Only subject filter (through teaching_assignments)
            where.faculty = {
                ...where.faculty,
                teaching_assignments: {
                    some: {
                        subject: { equals: subject, mode: 'insensitive' },
                    },
                },
            };
        }

        // Custom role priority: Headmasters first, then Teachers, then SEBA/NBSE Officers
        const ROLE_PRIORITY: Record<string, number> = {
            HEADMASTER: 1,
            TEACHER: 2,
            SEBA_OFFICER: 3,
        };

        // Step 1: Fetch lightweight IDs with role/active/date for custom sorting
        const allMatching = await this.db.user.findMany({
            where,
            select: { id: true, role: true, is_active: true, created_at: true },
        });

        // Step 2: Sort with custom role ordering
        allMatching.sort((a, b) => {
            // Active users first
            if (a.is_active !== b.is_active) return a.is_active ? -1 : 1;
            // Custom role order
            const roleA = ROLE_PRIORITY[a.role] ?? 99;
            const roleB = ROLE_PRIORITY[b.role] ?? 99;
            if (roleA !== roleB) return roleA - roleB;
            // Sort by created_at (configurable direction)
            if (sort_order === 'asc') {
                return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
            }
            return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        });

        // Step 3: Paginate the sorted IDs
        const total = allMatching.length;
        const skip = (page - 1) * limit;
        const paginatedIds = allMatching.slice(skip, skip + limit).map(u => u.id);

        // Step 4: Fetch full records for the current page
        const records = await this.db.user.findMany({
            where: { id: { in: paginatedIds } },
            include: {
                faculty: {
                    include: {
                        school: {
                            include: {
                                district: true,
                            },
                        },
                        teaching_assignments: true,
                    },
                },
            },
        });

        // Step 5: Preserve the custom sort order
        const idOrder = new Map(paginatedIds.map((id, i) => [id, i]));
        const data = records.sort((a, b) => (idOrder.get(a.id) ?? 0) - (idOrder.get(b.id) ?? 0));

        return {
            data,
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit),
        };
    }

    /**
     * Find a user by ID.
     * 
     * @param id - User UUID
     * @throws NotFoundException if user not found
     */
    async findById(id: string): Promise<User> {
        const user = await this.db.user.findUnique({ where: { id } });

        if (!user) {
            throw new NotFoundException(`User with ID ${id} not found`);
        }

        return user;
    }

    /**
     * Get user's teaching assignments.
     * Returns class levels and subjects the user teaches.
     * 
     * @param userId - User ID
     * @returns Teaching assignments array
     */
    async getTeachingAssignments(userId: string): Promise<{ class_level: number; subject: string }[]> {
        const faculty = await this.db.faculty.findFirst({
            where: { user_id: userId },
            include: { teaching_assignments: true },
        });

        if (!faculty) {
            return [];
        }

        return faculty.teaching_assignments.map((ta) => ({
            class_level: ta.class_level,
            subject: ta.subject,
        }));
    }

    /**
     * Find a user by phone number.
     * Used for authentication.
     * 
     * @param phone - User phone number
     * @returns User or null if not found
     */
    async findByPhone(phone: string): Promise<User | null> {
        return this.db.user.findUnique({ where: { phone } });
    }

    /**
     * Find a user by email.
     * Used for admin authentication.
     * 
     * @param email - User email
     * @returns User or null if not found
     */
    async findByEmail(email: string): Promise<User | null> {
        return this.db.user.findUnique({ where: { email } });
    }

    /**
     * Register a new user (self-registration from mobile app).
     * 
     * SECURITY NOTES:
     * - Only for non-admin roles
     * - User is created as inactive (requires admin approval)
     * - Password should already be hashed
     * 
     * @param data - Registration data
     * @param ipAddress - Client IP for logging
     * @returns Created user
     */
    async registerUser(data: RegisterUserData, ipAddress: string | null): Promise<User> {
        const user = await this.db.user.create({
            data: {
                name: data.name,
                email: data.email,
                password: data.password,
                phone: data.phone,
                role: data.role,
                gender: data.gender,
                profile_image_url: data.profile_image_url,
                is_active: data.is_active,
                device_id: null,
            },
        });

        return user;
    }

    /**
     * Update user's device_id.
     * Used when DELIVERY user logs in for the first time.
     * 
     * SECURITY: Once device_id is set, it cannot be changed.
     * 
     * @param userId - User ID
     * @param deviceId - Device ID to bind
     * @param ipAddress - IP address of the request
     */
    async bindDeviceId(
        userId: string,
        deviceId: string,
        ipAddress: string | null,
    ): Promise<User> {
        // Update device_id (only if not already set - checked in auth service)
        const updatedUser = await this.db.user.update({
            where: { id: userId },
            data: { device_id: deviceId },
        });

        // Log device binding
        await this.auditLogsService.log(
            AuditAction.DEVICE_ID_BOUND,
            'User',
            userId,
            userId,
            ipAddress,
        );

        return updatedUser;
    }

    /**
     * Reset user's device_id.
     * Used by admin to allow user to login from a new device.
     * 
     * @param userId - User ID
     * @param adminId - Admin performing the action
     * @param ipAddress - IP address of the request
     */
    async resetDeviceId(
        userId: string,
        adminId: string,
        ipAddress: string | null,
    ): Promise<User> {
        const user = await this.findById(userId);

        const updatedUser = await this.db.user.update({
            where: { id: userId },
            data: { device_id: null },
        });

        await this.auditLogsService.log(
            AuditAction.USER_UPDATED,
            'User',
            userId,
            adminId,
            ipAddress,
        );

        return updatedUser;
    }

    /**
     * Deactivate a user.
     * Prevents the user from logging in.
     * 
     * @param userId - User ID to deactivate
     * @param adminId - Admin performing the action
     * @param ipAddress - IP address of the request
     */
    async deactivate(
        userId: string,
        adminId: string,
        ipAddress: string | null,
    ): Promise<User> {
        const updatedUser = await this.db.user.update({
            where: { id: userId },
            data: { is_active: false },
        });

        await this.auditLogsService.log(
            AuditAction.USER_DEACTIVATED,
            'User',
            userId,
            adminId,
            ipAddress,
        );

        return updatedUser;
    }

    /**
     * Toggle user active status.
     * Used by admin to activate or deactivate users.
     * 
     * @param userId - User ID to toggle
     * @param isActive - New active status
     * @param adminId - Admin performing the action
     * @param ipAddress - IP address of the request
     */
    async toggleActiveStatus(
        userId: string,
        isActive: boolean,
        adminId: string,
        ipAddress: string | null,
    ): Promise<User> {
        const user = await this.findById(userId);

        const updatedUser = await this.db.user.update({
            where: { id: userId },
            data: { is_active: isActive },
        });

        await this.auditLogsService.log(
            isActive ? AuditAction.USER_ACTIVATED : AuditAction.USER_DEACTIVATED,
            'User',
            userId,
            adminId,
            ipAddress,
        );

        // Send notification to user
        if (isActive) {
            await this.notificationsService.notifyAccountActivated(userId);
        } else {
            await this.notificationsService.notifyAccountDeactivated(userId);
        }

        return updatedUser;
    }

    /**
     * Update user's profile photo URL.
     * Used by admin CMS to update their profile photo.
     * 
     * @param userId - User ID
     * @param profileImageUrl - New profile image URL
     * @param ipAddress - IP address of the request
     */
    async updateProfilePhoto(
        userId: string,
        profileImageUrl: string,
        ipAddress: string | null,
    ): Promise<User> {
        const updatedUser = await this.db.user.update({
            where: { id: userId },
            data: { profile_image_url: profileImageUrl },
        });

        await this.auditLogsService.log(
            AuditAction.PROFILE_PHOTO_UPDATED,
            'User',
            userId,
            userId,
            ipAddress,
        );

        return updatedUser;
    }

    /**
     * Update a coordinator/assistant's details.
     * Admin only - updates name, email, phone, gender, role, coordinator fields.
     */
    async updateCoordinator(
        userId: string,
        data: {
            name?: string;
            email?: string;
            phone?: string;
            gender?: string;
            role?: string;
            coordinator_subject?: string;
            coordinator_class_group?: string;
        },
        adminId: string,
        ipAddress: string | null,
    ): Promise<User> {
        const user = await this.db.user.findUnique({ where: { id: userId } });
        if (!user) {
            throw new NotFoundException('User not found');
        }

        // Check phone uniqueness if changing
        if (data.phone && data.phone !== user.phone) {
            const existingPhone = await this.db.user.findUnique({ where: { phone: data.phone } });
            if (existingPhone) {
                throw new ConflictException('Phone number already in use');
            }
        }

        // Check email uniqueness if changing
        if (data.email && data.email !== user.email) {
            const existingEmail = await this.db.user.findFirst({ where: { email: data.email } });
            if (existingEmail && existingEmail.id !== userId) {
                throw new ConflictException('Email already in use');
            }
        }

        const updateData: Prisma.UserUpdateInput = {};
        if (data.name) updateData.name = data.name;
        if (data.email !== undefined) updateData.email = data.email || null;
        if (data.phone) updateData.phone = data.phone;
        if (data.gender) updateData.gender = data.gender as Gender;
        if (data.role) updateData.role = data.role as UserRole;
        if (data.coordinator_subject !== undefined) updateData.coordinator_subject = data.coordinator_subject || null;
        if (data.coordinator_class_group !== undefined) updateData.coordinator_class_group = data.coordinator_class_group || null;

        const updatedUser = await this.db.user.update({
            where: { id: userId },
            data: updateData,
        });

        await this.auditLogsService.log(
            AuditAction.USER_UPDATED,
            'User',
            userId,
            adminId,
            ipAddress,
        );

        return updatedUser;
    }

    /**
     * Update personal details (name, phone, gender).
     * Used by mobile app users to update their basic info.
     * 
     * @param userId - User ID
     * @param data - Personal details to update
     * @param ipAddress - IP address of the request
     */
    async updatePersonalDetails(
        userId: string,
        data: { name?: string; phone?: string; gender?: Gender },
        ipAddress: string | null,
    ): Promise<User> {
        // Check if phone is being changed and if it's already taken
        if (data.phone) {
            const existingUser = await this.db.user.findUnique({
                where: { phone: data.phone },
            });
            if (existingUser && existingUser.id !== userId) {
                throw new ConflictException('Phone number already in use');
            }
        }

        const updatedUser = await this.db.user.update({
            where: { id: userId },
            data: {
                ...(data.name && { name: data.name }),
                ...(data.phone && { phone: data.phone }),
                ...(data.gender && { gender: data.gender }),
            },
        });

        await this.auditLogsService.log(
            AuditAction.USER_UPDATED,
            'User',
            userId,
            userId,
            ipAddress,
        );

        return updatedUser;
    }

    /**
     * Update approval status of a user's faculty record.
     * Admin only - approves or rejects faculty members.
     * 
     * @param userId - User ID whose faculty to update
     * @param status - APPROVED or REJECTED
     * @param adminId - Admin performing the action
     * @param ipAddress - IP address of the request
     * @param rejectionReason - Optional reason for rejection
     */
    async updateApprovalStatus(
        userId: string,
        status: 'APPROVED' | 'REJECTED',
        adminId: string,
        ipAddress: string | null,
        rejectionReason?: string,
    ): Promise<User> {
        // Find user with faculty
        const user = await this.db.user.findUnique({
            where: { id: userId },
            include: { faculty: true },
        });

        if (!user) {
            throw new NotFoundException('User not found');
        }

        if (!user.faculty) {
            throw new NotFoundException('User does not have a faculty profile');
        }

        // Update faculty approval status
        await this.db.faculty.update({
            where: { id: user.faculty.id },
            data: {
                approval_status: status,
                approved_by: adminId,
            },
        });

        // Log the action
        await this.auditLogsService.log(
            status === 'APPROVED'
                ? AuditAction.USER_APPROVED
                : AuditAction.USER_REJECTED,
            'Faculty',
            user.faculty.id,
            adminId,
            ipAddress,
        );

        // Send notification to user
        const notificationTitle = status === 'APPROVED'
            ? 'Profile Approved'
            : 'Profile Rejected';
        const notificationBody = status === 'APPROVED'
            ? 'Your profile has been approved. You now have full access to the app.'
            : `Your profile has been rejected.${rejectionReason ? ` Reason: ${rejectionReason}` : ''}`;

        await this.notificationsService.sendToUser({
            userId,
            title: notificationTitle,
            body: notificationBody,
            type: status === 'APPROVED' ? NotificationType.PROFILE_APPROVED : NotificationType.PROFILE_REJECTED,
        });

        // Return updated user
        return this.db.user.findUnique({
            where: { id: userId },
            include: {
                faculty: {
                    include: {
                        school: {
                            include: {
                                district: true,
                            },
                        },
                        teaching_assignments: true,
                    },
                },
            },
        }) as Promise<User>;
    }
}
