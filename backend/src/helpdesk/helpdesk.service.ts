import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma';
import { CreateHelpdeskDto } from './dto';
import { User } from '@prisma/client';

@Injectable()
export class HelpdeskService {
    constructor(private readonly db: PrismaService) { }

    /**
     * Create a new helpdesk ticket.
     * Uses the logged-in user's name and phone.
     */
    async createTicket(user: User, dto: CreateHelpdeskDto) {
        const ticket = await this.db.helpdesk.create({
            data: {
                user_id: user.id,
                full_name: user.name,
                phone: user.phone,
                message: dto.message,
            },
            include: {
                user: {
                    select: {
                        name: true,
                        phone: true,
                        email: true,
                    },
                },
            },
        });

        return ticket;
    }

    /**
     * Get all helpdesk tickets with pagination (Admin only).
     * Returns tickets sorted by creation date (newest first).
     */
    async getAllTickets(limit = 20, offset = 0, status?: string, search?: string) {
        const where: any = {};

        if (status === 'pending') {
            where.is_resolved = false;
        } else if (status === 'resolved') {
            where.is_resolved = true;
        }

        // Add search filter (by name, phone, or message)
        if (search) {
            where.OR = [
                { full_name: { contains: search, mode: 'insensitive' } },
                { phone: { contains: search, mode: 'insensitive' } },
                { message: { contains: search, mode: 'insensitive' } },
            ];
        }

        const [data, total] = await Promise.all([
            this.db.helpdesk.findMany({
                where,
                orderBy: { created_at: 'desc' },
                take: limit,
                skip: offset,
                include: {
                    user: {
                        select: {
                            name: true,
                            phone: true,
                            email: true,
                            role: true,
                        },
                    },
                },
            }),
            this.db.helpdesk.count({ where }),
        ]);

        return {
            data,
            total,
            hasMore: offset + data.length < total,
        };
    }

    /**
     * Get all helpdesk tickets using cursor-based pagination (Admin only).
     * Uses the ticket `id` as cursor for efficient keyset pagination.
     *
     * @param limit - Maximum number of records to return
     * @param cursor - ID of the last item from the previous page (omit for first page)
     * @param status - Filter by status ('pending' or 'resolved')
     * @param search - Search by name, phone, or message
     */
    async getAllTicketsCursor(limit = 20, cursor?: string, status?: string, search?: string) {
        const where: any = {};

        if (status === 'pending') {
            where.is_resolved = false;
        } else if (status === 'resolved') {
            where.is_resolved = true;
        }

        if (search) {
            where.OR = [
                { full_name: { contains: search, mode: 'insensitive' } },
                { phone: { contains: search, mode: 'insensitive' } },
                { message: { contains: search, mode: 'insensitive' } },
            ];
        }

        const queryArgs: any = {
            where,
            orderBy: { created_at: 'desc' as const },
            take: limit,
            include: {
                user: {
                    select: {
                        name: true,
                        phone: true,
                        email: true,
                        role: true,
                    },
                },
            },
        };

        if (cursor) {
            queryArgs.cursor = { id: cursor };
            queryArgs.skip = 1; // skip the cursor item itself
        }

        const [data, total] = await Promise.all([
            this.db.helpdesk.findMany(queryArgs),
            this.db.helpdesk.count({ where }),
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
     * Get user's own helpdesk tickets.
     */
    async getUserTickets(userId: string) {
        return this.db.helpdesk.findMany({
            where: { user_id: userId },
            orderBy: { created_at: 'desc' },
        });
    }

    /**
     * Delete a helpdesk ticket (Admin only).
     */
    async deleteTicket(ticketId: string) {
        const ticket = await this.db.helpdesk.findUnique({
            where: { id: ticketId },
        });

        if (!ticket) {
            throw new NotFoundException('Ticket not found');
        }

        await this.db.helpdesk.delete({
            where: { id: ticketId },
        });

        return { message: 'Ticket deleted successfully' };
    }

    /**
     * Mark a ticket as resolved (Admin only).
     */
    async resolveTicket(ticketId: string) {
        const ticket = await this.db.helpdesk.findUnique({
            where: { id: ticketId },
        });

        if (!ticket) {
            throw new NotFoundException('Ticket not found');
        }

        return this.db.helpdesk.update({
            where: { id: ticketId },
            data: { is_resolved: true },
        });
    }

    /**
     * Toggle ticket status between resolved and pending (Admin only).
     */
    async toggleStatus(ticketId: string) {
        const ticket = await this.db.helpdesk.findUnique({
            where: { id: ticketId },
        });

        if (!ticket) {
            throw new NotFoundException('Ticket not found');
        }

        return this.db.helpdesk.update({
            where: { id: ticketId },
            data: { is_resolved: !ticket.is_resolved },
        });
    }
}
