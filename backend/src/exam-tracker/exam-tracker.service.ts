import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ExamTrackerEvent, ExamTrackerEventType as PrismaExamTrackerEventType, UserRole } from '@prisma/client';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { Decimal } from '@prisma/client/runtime/library';
import { PrismaService } from '../prisma';
import { CreateExamTrackerEventDto, ExamTrackerEventType } from './dto/create-exam-tracker-event.dto';
import { ExamSchedulerService } from '../exam-scheduler/exam-scheduler.service';
import { AppwriteService } from '../appwrite/appwrite.service';

/**
 * Exam Tracker Service.
 * 
 * Handles exam center event tracking for Center Superintendents.
 * These events track the lifecycle of question papers at exam centers:
 * - Treasury arrival
 * - Custodian handover
 * - Question paper opening (per shift)
 * - Answer sheet packing (per shift)
 * - Post office delivery (per shift)
 * 
 * Time-frame restrictions are enforced based on exam scheduler.
 */
@Injectable()
export class ExamTrackerService {
  constructor(
    private readonly db: PrismaService,
    private readonly examSchedulerService: ExamSchedulerService,
    private readonly appwriteService: AppwriteService,
  ) { }

  /**
   * Create a new exam tracker event.
   * 
   * SECURITY:
   * - Only users with is_center_superintendent flag can submit events
   * - User must have an associated school (exam center)
   * - Each event type can only be submitted once per exam date
   * - Image hash is calculated for integrity verification
   * - Current date must be >= exam date (server-side date validation)
   */
  async create(
    createDto: CreateExamTrackerEventDto,
    imageFile: Express.Multer.File,
    userId: string,
  ): Promise<ExamTrackerEvent> {
    // Get user and verify they are a Center Superintendent
    const user = await this.db.user.findUnique({
      where: { id: userId },
      include: {
        faculty: {
          select: { school_id: true },
        },
        exam_center_assignment: {
          select: { id: true, school_id: true },
        },
      },
    });

    if (!user || !user.is_center_superintendent) {
      throw new ForbiddenException('You must be assigned as a Center Superintendent to submit tracker events');
    }

    // Use the exam center assignment school, falling back to faculty school
    const schoolId = user.exam_center_assignment?.school_id || user.faculty?.school_id;
    const examCenterId = user.exam_center_assignment?.id;

    if (!schoolId) {
      throw new ForbiddenException('You must be associated with an exam center to submit tracker events');
    }

    // Server-side exam date validation: current date must match exam date
    // Use UTC midnight to avoid timezone mismatches with @db.Date
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const today = new Date(todayStr + 'T00:00:00.000Z');
    const examDate = new Date(createDto.exam_date + 'T00:00:00.000Z');

    if (today < examDate) {
      throw new ForbiddenException(
        `Question Paper Tracking is not available yet. It will be accessible on ${createDto.exam_date}.`,
      );
    }

    // Additionally verify this exam date exists in the schedule for this center
    if (examCenterId) {
      const schedulesForDate = await this.db.examSchedule.findMany({
        where: {
          exam_center_id: examCenterId,
          exam_date: new Date(createDto.exam_date),
          is_active: true,
        },
      });

      if (schedulesForDate.length === 0) {
        throw new BadRequestException(
          `No exam is scheduled for ${createDto.exam_date} at your exam center.`,
        );
      }
    }

    // Check if this event type has already been submitted for this date
    const existingEvent = await this.db.examTrackerEvent.findUnique({
      where: {
        user_id_school_id_event_type_exam_date: {
          user_id: userId,
          school_id: schoolId,
          event_type: createDto.event_type as PrismaExamTrackerEventType,
          exam_date: examDate,
        },
      },
    });

    if (existingEvent) {
      throw new BadRequestException(
        `Event ${createDto.event_type} has already been submitted for ${createDto.exam_date}`,
      );
    }

    // Enforce sequential order: previous event must be completed first
    const EVENT_SEQUENCE: PrismaExamTrackerEventType[] = [
      'TREASURY_ARRIVAL' as PrismaExamTrackerEventType,
      'CUSTODIAN_HANDOVER' as PrismaExamTrackerEventType,
      'OPENING_MORNING' as PrismaExamTrackerEventType,
      'PACKING_MORNING' as PrismaExamTrackerEventType,
      'DELIVERY_MORNING' as PrismaExamTrackerEventType,
    ];

    const currentIndex = EVENT_SEQUENCE.indexOf(createDto.event_type as PrismaExamTrackerEventType);
    if (currentIndex > 0) {
      const previousEventType = EVENT_SEQUENCE[currentIndex - 1];
      const previousEvent = await this.db.examTrackerEvent.findUnique({
        where: {
          user_id_school_id_event_type_exam_date: {
            user_id: userId,
            school_id: schoolId,
            event_type: previousEventType,
            exam_date: examDate,
          },
        },
      });

      if (!previousEvent) {
        const eventLabels: Record<string, string> = {
          TREASURY_ARRIVAL: 'Treasury / Bank Arrival',
          CUSTODIAN_HANDOVER: 'Custodian Handover',
          OPENING_MORNING: 'Opening of Question Paper',
          PACKING_MORNING: 'Packing & Sealing of Answerbooks',
          DELIVERY_MORNING: 'Delivery at Post Office',
        };
        throw new BadRequestException(
          `You must complete "${eventLabels[previousEventType] || previousEventType}" before submitting "${eventLabels[createDto.event_type] || createDto.event_type}". Photos must be uploaded in sequence.`,
        );
      }
    }

    // Validate time window based on exam schedule
    const examInfo = await this.examSchedulerService.getExamInfoForDate(createDto.exam_date);
    const timeValidation = this.examSchedulerService.isWithinTimeWindow(
      createDto.event_type,
      examInfo.subjectCategory,
      undefined,
      examInfo.examType,
      examInfo.afternoonSubjectCategory,
    );

    if (!timeValidation.allowed) {
      throw new BadRequestException(timeValidation.message);
    }

    // Calculate image hash for integrity
    const imageHash = crypto.createHash('sha256').update(imageFile.buffer).digest('hex');

    // Upload image to Appwrite bucket (server-side)
    const fileExtension = path.extname(imageFile.originalname) || '.jpg';
    const filename = `qpt_${userId}_${createDto.event_type}_${Date.now()}${fileExtension}`;

    let imageUrl: string;
    const appwriteUrl = await this.appwriteService.uploadFile(
      imageFile.buffer,
      filename,
      imageFile.mimetype,
    );

    if (appwriteUrl) {
      imageUrl = appwriteUrl;
    } else {
      // Fallback: save to local disk if Appwrite upload fails
      console.warn('[ExamTracker] Appwrite upload failed, falling back to local storage');
      const uploadsDir = path.join(process.cwd(), 'uploads', 'exam-tracker');
      if (!fs.existsSync(uploadsDir)) {
        fs.mkdirSync(uploadsDir, { recursive: true });
      }
      const filePath = path.join(uploadsDir, filename);
      fs.writeFileSync(filePath, imageFile.buffer);
      imageUrl = `/uploads/exam-tracker/${filename}`;
    }

    // Determine shift based on event type
    let shift = createDto.shift;
    if (!shift) {
      if (createDto.event_type.includes('MORNING')) {
        shift = 'MORNING';
      } else if (createDto.event_type.includes('AFTERNOON')) {
        shift = 'AFTERNOON';
      } else {
        shift = 'GENERAL';
      }
    }

    // Create the event
    const event = await this.db.examTrackerEvent.create({
      data: {
        user_id: userId,
        school_id: schoolId,
        event_type: createDto.event_type as PrismaExamTrackerEventType,
        exam_date: examDate,
        shift,
        image_url: imageUrl,
        image_hash: imageHash,
        latitude: new Decimal(createDto.latitude),
        longitude: new Decimal(createDto.longitude),
        captured_at: createDto.captured_at ? new Date(createDto.captured_at) : new Date(),
      },
    });

    return event;
  }

  /**
   * Get all tracker events for a school on a specific date.
   * Used by headmaster to view their exam center's status.
   */
  async getEventsBySchool(
    schoolId: string,
    examDate?: string,
  ): Promise<ExamTrackerEvent[]> {
    const whereClause: any = { school_id: schoolId };

    if (examDate) {
      whereClause.exam_date = new Date(examDate);
    }

    return this.db.examTrackerEvent.findMany({
      where: whereClause,
      orderBy: { submitted_at: 'desc' },
    });
  }

  /**
   * Get today's tracker events for the current user's school.
   * Used by headmaster to view their own exam center status.
   * Only accessible to Center Superintendents.
   * Server-side date validation: only allows access on or after exam date.
   */
  async getMySchoolEvents(userId: string, examDate?: string): Promise<{
    events: ExamTrackerEvent[];
    school_id: string;
    school_name: string;
  }> {
    // Get user's school
    const user = await this.db.user.findUnique({
      where: { id: userId },
      include: {
        faculty: {
          include: {
            school: true,
          },
        },
        exam_center_assignment: {
          select: { id: true },
        },
      },
    });

    if (!user || !user.faculty || !user.faculty.school_id) {
      throw new ForbiddenException('You must be associated with a school');
    }

    // Server-side check: user must be a Center Superintendent
    if (!user.is_center_superintendent) {
      throw new ForbiddenException('You must be assigned as a Center Superintendent to access Question Paper Tracking');
    }

    // Server-side exam date validation
    const examCenterId = user.exam_center_assignment?.id;
    if (examCenterId) {
      const examDayCheck = await this.examSchedulerService.isExamDayForCenter(examCenterId);
      if (!examDayCheck.isExamDay) {
        throw new ForbiddenException(
          examDayCheck.nextExamDate
            ? `Question Paper Tracking will be available on ${examDayCheck.nextExamDate}. Please come back on the exam date.`
            : 'No upcoming exams scheduled for your exam center.',
        );
      }
    }

    const schoolId = user.faculty.school_id;
    const schoolName = user.faculty.school.name;

    const events = await this.getEventsBySchool(
      schoolId,
      examDate || new Date().toISOString().split('T')[0],
    );

    return {
      events,
      school_id: schoolId,
      school_name: schoolName,
    };
  }

  /**
   * Get tracker events across all schools for admin.
   * Optionally filter by date and event type.
   */
  async getAllEvents(filters?: {
    examDate?: string;
    eventType?: ExamTrackerEventType;
    schoolId?: string;
  }): Promise<ExamTrackerEvent[]> {
    const whereClause: any = {};

    if (filters?.examDate) {
      whereClause.exam_date = new Date(filters.examDate);
    }

    if (filters?.eventType) {
      whereClause.event_type = filters.eventType;
    }

    if (filters?.schoolId) {
      whereClause.school_id = filters.schoolId;
    }

    return this.db.examTrackerEvent.findMany({
      where: whereClause,
      include: {
        user: {
          select: { id: true, name: true, phone: true },
        },
        school: {
          select: { id: true, name: true, registration_code: true },
        },
      },
      orderBy: { submitted_at: 'desc' },
    });
  }

  /**
   * Get tracker events grouped by school with pagination, search, and status filtering.
   * Used by admin CMS for QPT overview pages.
   * 
   * Pagination is at the school level — each page contains N school rows,
   * each with their associated events for the given date.
   */
  async getAllEventsGrouped(filters: {
    examDate?: string;
    status?: 'all' | 'pending' | 'completed';
    search?: string;
    totalSteps?: number;
    limit?: number;
    offset?: number;
    eventTypes?: string[];
    examType?: 'REGULAR' | 'COMPARTMENTAL';
  }): Promise<{
    data: Array<{
      schoolId: string;
      schoolName: string;
      registrationCode: string;
      superintendent: { name: string; phone: string } | null;
      events: Record<string, any>;
      completedCount: number;
    }>;
    total: number;
    totalCompleted: number;
    totalEventsSubmitted: number;
    hasMore: boolean;
  }> {
    const limit = filters.limit ?? 20;
    const offset = filters.offset ?? 0;
    const totalSteps = filters.totalSteps ?? 5;
    const eventTypesFilter = filters.eventTypes;

    // Build event WHERE clause for the date
    const eventWhere: any = {};
    if (filters.examDate) {
      eventWhere.exam_date = new Date(filters.examDate);
    }
    if (eventTypesFilter?.length) {
      eventWhere.event_type = { in: eventTypesFilter };
    }

    // If examType filter is provided, restrict to schools that have that exam type scheduled.
    // Also discover "orphaned" schools — those with tracking events but no active schedule
    // (e.g. after exam center deletion). For orphaned schools, infer exam type from
    // the presence of OPENING_AFTERNOON events (compartmental indicator).
    if (filters.examType && filters.examDate) {
      const examDate = new Date(filters.examDate);

      // 1. Schools with active exam schedules of the requested type
      const scheduledCenters = await this.db.examSchedule.findMany({
        where: {
          exam_date: examDate,
          exam_type: filters.examType,
        },
        select: {
          exam_center: {
            select: { school_id: true },
          },
        },
        distinct: ['exam_center_id'],
      });
      const scheduledSchoolIds = scheduledCenters.map(s => s.exam_center.school_id);

      // 2. Find orphaned schools: have tracking events on this date but NO schedule at all
      const allScheduledCenters = await this.db.examSchedule.findMany({
        where: { exam_date: examDate },
        select: { exam_center: { select: { school_id: true } } },
        distinct: ['exam_center_id'],
      });
      const allScheduledSchoolIds = new Set(allScheduledCenters.map(s => s.exam_center.school_id));

      const schoolsWithEvents = await this.db.examTrackerEvent.findMany({
        where: { exam_date: examDate },
        select: { school_id: true },
        distinct: ['school_id'],
      });
      // Orphaned = has events but no schedule at all
      const orphanedSchoolIds = schoolsWithEvents
        .map(e => e.school_id)
        .filter(id => !allScheduledSchoolIds.has(id));

      // 3. For orphaned schools, infer exam type from OPENING_AFTERNOON presence
      let matchingOrphanedIds: string[] = [];
      if (orphanedSchoolIds.length > 0) {
        const orphansWithAfternoon = await this.db.examTrackerEvent.findMany({
          where: {
            exam_date: examDate,
            school_id: { in: orphanedSchoolIds },
            event_type: 'OPENING_AFTERNOON',
          },
          select: { school_id: true },
          distinct: ['school_id'],
        });
        const afternoonSchoolIds = new Set(orphansWithAfternoon.map(e => e.school_id));

        if (filters.examType === 'COMPARTMENTAL') {
          // Include orphaned schools that have OPENING_AFTERNOON events
          matchingOrphanedIds = orphanedSchoolIds.filter(id => afternoonSchoolIds.has(id));
        } else {
          // REGULAR: include orphaned schools that do NOT have OPENING_AFTERNOON events
          matchingOrphanedIds = orphanedSchoolIds.filter(id => !afternoonSchoolIds.has(id));
        }
      }

      const combinedSchoolIds = [...new Set([...scheduledSchoolIds, ...matchingOrphanedIds])];
      if (combinedSchoolIds.length === 0) {
        return { data: [], total: 0, totalCompleted: 0, totalEventsSubmitted: 0, hasMore: false };
      }
      eventWhere.school_id = { in: combinedSchoolIds };
    }

    // Step 1: Get all distinct school IDs that have events for this date + event types
    const schoolIdsWithEvents = await this.db.examTrackerEvent.findMany({
      where: eventWhere,
      select: { school_id: true },
      distinct: ['school_id'],
    });

    const allSchoolIds = schoolIdsWithEvents.map(e => e.school_id);
    if (allSchoolIds.length === 0) {
      return { data: [], total: 0, totalCompleted: 0, totalEventsSubmitted: 0, hasMore: false };
    }

    // Step 2: Get all events for these schools in one query
    const allEvents = await this.db.examTrackerEvent.findMany({
      where: {
        ...eventWhere,
        school_id: { in: allSchoolIds },
      },
      include: {
        user: { select: { id: true, name: true, phone: true } },
        school: { select: { id: true, name: true, registration_code: true } },
      },
      orderBy: { submitted_at: 'desc' },
    });

    // Step 3: Group events by school
    const schoolMap = new Map<string, {
      schoolId: string;
      schoolName: string;
      registrationCode: string;
      superintendent: { name: string; phone: string } | null;
      events: Record<string, any>;
      completedCount: number;
    }>();

    for (const evt of allEvents) {
      const sid = evt.school_id;
      if (!schoolMap.has(sid)) {
        schoolMap.set(sid, {
          schoolId: sid,
          schoolName: evt.school?.name || 'Unknown',
          registrationCode: evt.school?.registration_code || '',
          superintendent: evt.user ? { name: evt.user.name, phone: evt.user.phone } : null,
          events: {},
          completedCount: 0,
        });
      }
      const row = schoolMap.get(sid)!;
      row.events[evt.event_type] = evt;
      if (evt.user) {
        row.superintendent = { name: evt.user.name, phone: evt.user.phone };
      }
    }

    // Calculate completedCount for each school
    for (const row of schoolMap.values()) {
      row.completedCount = Object.keys(row.events).length;
    }

    // Convert to array and sort by school name
    let rows = Array.from(schoolMap.values()).sort((a, b) =>
      a.schoolName.localeCompare(b.schoolName),
    );

    // Step 4: Apply search filter (school name or CS name, case-insensitive)
    if (filters.search) {
      const searchLower = filters.search.toLowerCase();
      rows = rows.filter(
        (r) =>
          r.schoolName.toLowerCase().includes(searchLower) ||
          (r.superintendent?.name?.toLowerCase().includes(searchLower) ?? false),
      );
    }

    // Step 5: Apply status filter
    if (filters.status === 'completed') {
      rows = rows.filter((r) => r.completedCount >= totalSteps);
    } else if (filters.status === 'pending') {
      rows = rows.filter((r) => r.completedCount < totalSteps);
    }

    // Compute stats before pagination
    const total = rows.length;
    const totalCompleted = rows.filter((r) => r.completedCount >= totalSteps).length;
    const totalEventsSubmitted = allEvents.length;

    // Step 6: Apply pagination 
    const paginatedRows = rows.slice(offset, offset + limit);

    return {
      data: paginatedRows,
      total,
      totalCompleted,
      totalEventsSubmitted,
      hasMore: offset + limit < total,
    };
  }

  /**
   * Get a single event by ID.
   */
  async getEventById(eventId: string): Promise<ExamTrackerEvent> {
    const event = await this.db.examTrackerEvent.findUnique({
      where: { id: eventId },
      include: {
        user: {
          select: { id: true, name: true, phone: true },
        },
        school: {
          select: { id: true, name: true, registration_code: true },
        },
      },
    });

    if (!event) {
      throw new NotFoundException('Event not found');
    }

    return event;
  }

  /**
   * Get a summary of all events for a school grouped by date.
   * Returns which events are completed and which are pending.
   * Includes time window information based on exam scheduler.
   */
  async getEventSummary(schoolId: string, examDate: string): Promise<{
    examDate: string;
    subjectCategory: string;
    examType: string;
    completedEvents: ExamTrackerEventType[];
    pendingEvents: ExamTrackerEventType[];
    timeWindows: any;
    eventDetails: Record<string, {
      completed: boolean;
      submitted_at?: Date;
      image_url?: string;
      latitude?: number;
      longitude?: number;
      address?: string;
    }>;
  }> {
    const allEventTypes = Object.values(ExamTrackerEventType);

    const events = await this.db.examTrackerEvent.findMany({
      where: {
        school_id: schoolId,
        exam_date: new Date(examDate),
      },
    });

    // Get subject category, exam type, and time windows from scheduler
    const examInfo = await this.examSchedulerService.getExamInfoForDate(examDate);
    const timeWindows = this.examSchedulerService.getTimeWindows(
      examInfo.subjectCategory,
      examInfo.examType,
      examInfo.afternoonSubjectCategory,
    );

    const completedEventTypes = events.map(e => e.event_type as string);
    const completedEvents = completedEventTypes as ExamTrackerEventType[];
    const pendingEvents = allEventTypes.filter(
      type => !completedEventTypes.includes(type),
    );

    const eventDetails: Record<string, { completed: boolean; submitted_at?: Date; image_url?: string; latitude?: number; longitude?: number }> = {};

    for (const type of allEventTypes) {
      const event = events.find(e => e.event_type === type);
      eventDetails[type] = {
        completed: !!event,
        submitted_at: event?.submitted_at,
        image_url: event?.image_url,
        latitude: event?.latitude ? Number(event.latitude) : undefined,
        longitude: event?.longitude ? Number(event.longitude) : undefined,
      };
    }

    return {
      examDate,
      subjectCategory: examInfo.subjectCategory,
      examType: examInfo.examType,
      completedEvents,
      pendingEvents,
      timeWindows,
      eventDetails,
    };
  }
}
