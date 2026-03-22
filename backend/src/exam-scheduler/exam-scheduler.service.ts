import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { ExamSchedule, SubjectCategory as PrismaSubjectCategory, ExamClass as PrismaExamClass, ExamType as PrismaExamType } from '@prisma/client';
import { PrismaService } from '../prisma';
import { CreateExamScheduleDto, UpdateExamScheduleDto, SubjectCategory, ExamClass, ExamType } from './dto/create-exam-schedule.dto';
import { env } from '@/env.validation';

/**
 * Time windows for QPT tracker events.
 * These vary based on subject category (CORE vs VOCATIONAL) and exam type (REGULAR vs COMPARTMENTAL).
 * 
 * REGULAR exam day (one exam in the morning):
 *   CORE subject (3 hours: 9:00 AM - 12:00 PM):
 *     - Packing/Sealing: 12:00 PM - 2:00 PM
 *     - Post Office Delivery: 12:00 PM - 2:00 PM
 *   VOCATIONAL subject (2 hours: 9:00 AM - 11:00 AM):
 *     - Packing/Sealing: 11:00 AM - 2:00 PM  
 *     - Post Office Delivery: 11:00 AM - 2:00 PM
 * 
 * COMPARTMENTAL exam day (two exams: morning + afternoon):
 *   Morning: same times as regular
 *   Afternoon CORE: 1:00 PM - 4:00 PM
 *   Afternoon VOCATIONAL: 1:00 PM - 3:00 PM
 *   Packing/Delivery: After last exam ends (CS delivers BOTH answer sheets at once)
 *     - If afternoon CORE: 4:00 PM - 6:00 PM
 *     - If afternoon VOCATIONAL: 3:00 PM - 6:00 PM
 */
export interface TimeWindow {
  start_hour: number;
  start_minute: number;
  end_hour: number;
  end_minute: number;
  label: string;
}

export interface TrackerTimeWindows {
  TREASURY_ARRIVAL: TimeWindow;
  CUSTODIAN_HANDOVER: TimeWindow;
  OPENING: TimeWindow;
  OPENING_AFTERNOON?: TimeWindow; // Only present for compartmental exam days
  PACKING: TimeWindow;
  DELIVERY: TimeWindow;
}

@Injectable()
export class ExamSchedulerService {
  constructor(private readonly db: PrismaService) { }

  /**
   * Get time windows for tracker events based on exam type and subject category.
   * 
   * For REGULAR exams:
   *   - Packing/delivery starts after exam ends (11 AM for vocational, 12 PM for core)
   * 
   * For COMPARTMENTAL exams:
   *   - Packing/delivery starts after the LAST exam ends (afternoon exam)
   *   - CS delivers answer sheets of BOTH exams at once
   */
  getTimeWindows(subjectCategory: SubjectCategory | string, examType?: ExamType | string, afternoonSubjectCategory?: SubjectCategory | string): TrackerTimeWindows {
    const isCompartmental = examType === ExamType.COMPARTMENTAL || examType === 'COMPARTMENTAL';
    const isVocational = subjectCategory === SubjectCategory.VOCATIONAL || subjectCategory === 'VOCATIONAL';

    // For compartmental, packing and delivery happen after the LAST (afternoon) exam
    // The afternoon subject category determines when the last exam ends
    if (isCompartmental) {
      const afternoonIsVocational = afternoonSubjectCategory === SubjectCategory.VOCATIONAL || afternoonSubjectCategory === 'VOCATIONAL';
      // Afternoon CORE ends at 4:00 PM, Afternoon VOCATIONAL ends at 3:00 PM
      const packingStartHour = afternoonIsVocational ? 15 : 16;

      return {
        TREASURY_ARRIVAL: {
          start_hour: 7, start_minute: 30,
          end_hour: 8, end_minute: 40,
          label: '7:30 AM to 8:40 AM',
        },
        CUSTODIAN_HANDOVER: {
          start_hour: 7, start_minute: 30,
          end_hour: 8, end_minute: 40,
          label: '7:30 AM to 8:40 AM',
        },
        OPENING: {
          start_hour: 8, start_minute: 30,
          end_hour: 9, end_minute: 0,
          label: '8:30 AM to 9:00 AM',
        },
        OPENING_AFTERNOON: {
          start_hour: 12, start_minute: 0,
          end_hour: 13, end_minute: 0,
          label: '12:00 Noon to 1:00 PM',
        },
        PACKING: {
          start_hour: packingStartHour, start_minute: 0,
          end_hour: 18, end_minute: 0,
          label: `${packingStartHour === 15 ? '3:00 PM' : '4:00 PM'} to 6:00 PM`,
        },
        DELIVERY: {
          start_hour: packingStartHour, start_minute: 0,
          end_hour: 18, end_minute: 0,
          label: `${packingStartHour === 15 ? '3:00 PM' : '4:00 PM'} to 6:00 PM`,
        },
      };
    }

    // Regular exam day  
    return {
      TREASURY_ARRIVAL: {
        start_hour: 7, start_minute: 30,
        end_hour: 8, end_minute: 40,
        label: '7:30 AM to 8:40 AM',
      },
      CUSTODIAN_HANDOVER: {
        start_hour: 7, start_minute: 30,
        end_hour: 8, end_minute: 40,
        label: '7:30 AM to 8:40 AM',
      },
      OPENING: {
        start_hour: 8, start_minute: 30,
        end_hour: 9, end_minute: 0,
        label: '8:30 AM to 9:00 AM',
      },
      PACKING: {
        start_hour: isVocational ? 11 : 12, start_minute: 0,
        end_hour: 14, end_minute: 0,
        label: isVocational ? '11:00 AM to 2:00 PM' : '12:00 Noon to 2:00 PM',
      },
      DELIVERY: {
        start_hour: isVocational ? 11 : 12, start_minute: 0,
        end_hour: 14, end_minute: 0,
        label: isVocational ? '11:00 AM to 2:00 PM' : '12:00 Noon to 2:00 PM',
      },
    };
  }

  /**
   * Check if current time is within allowed window for a tracker event type.
   */
  isWithinTimeWindow(
    eventType: string,
    subjectCategory: SubjectCategory | string,
    currentTime?: Date,
    examType?: ExamType | string,
    afternoonSubjectCategory?: SubjectCategory | string,
  ): { allowed: boolean; timeWindow: TimeWindow; message: string } {
    const now = currentTime || new Date();
    const hours = now.getHours();
    const minutes = now.getMinutes();
    const currentMinutes = hours * 60 + minutes;

    const windows = this.getTimeWindows(subjectCategory, examType, afternoonSubjectCategory);

    // In testing environment, bypass time window validation
    if (env.NODE_ENV === 'testing') {
      // Still resolve the correct window key for the response
      let windowKey: keyof TrackerTimeWindows;
      switch (eventType) {
        case 'TREASURY_ARRIVAL': windowKey = 'TREASURY_ARRIVAL'; break;
        case 'CUSTODIAN_HANDOVER': windowKey = 'CUSTODIAN_HANDOVER'; break;
        case 'OPENING_MORNING': windowKey = 'OPENING'; break;
        case 'OPENING_AFTERNOON': windowKey = 'OPENING_AFTERNOON'; break;
        case 'PACKING_MORNING': case 'PACKING_AFTERNOON': windowKey = 'PACKING'; break;
        case 'DELIVERY_MORNING': case 'DELIVERY_AFTERNOON': windowKey = 'DELIVERY'; break;
        default: windowKey = 'TREASURY_ARRIVAL';
      }
      return {
        allowed: true,
        timeWindow: windows[windowKey]!,
        message: `[Testing] Time window validation bypassed. Normal window: ${windows[windowKey]!.label}`,
      };
    }

    // Map exam tracker event types to time window keys
    let windowKey: keyof TrackerTimeWindows;
    switch (eventType) {
      case 'TREASURY_ARRIVAL':
        windowKey = 'TREASURY_ARRIVAL';
        break;
      case 'CUSTODIAN_HANDOVER':
        windowKey = 'CUSTODIAN_HANDOVER';
        break;
      case 'OPENING_MORNING':
        windowKey = 'OPENING';
        break;
      case 'OPENING_AFTERNOON':
        windowKey = 'OPENING_AFTERNOON';
        break;
      case 'PACKING_MORNING':
      case 'PACKING_AFTERNOON':
        windowKey = 'PACKING';
        break;
      case 'DELIVERY_MORNING':
      case 'DELIVERY_AFTERNOON':
        windowKey = 'DELIVERY';
        break;
      default:
        windowKey = 'TREASURY_ARRIVAL';
    }

    const window = windows[windowKey]!;
    const windowStart = window.start_hour * 60 + window.start_minute;
    const windowEnd = window.end_hour * 60 + window.end_minute;

    const allowed = currentMinutes >= windowStart && currentMinutes <= windowEnd;

    return {
      allowed,
      timeWindow: window!,
      message: allowed
        ? `Within allowed time window: ${window!.label}`
        : `This event can only be submitted between ${window!.label}. Current time is outside the allowed window.`,
    };
  }

  /**
   * Get exam schedule for a specific date.
   */
  async getScheduleByDate(examDate: string): Promise<ExamSchedule[]> {
    return this.db.examSchedule.findMany({
      where: {
        exam_date: new Date(examDate),
        is_active: true,
      },
      orderBy: [
        { class: 'asc' },
        { subject: 'asc' },
      ],
    });
  }

  /**
   * Get exam info for a date — returns subject category, exam type,
   * and afternoon subject category (for compartmental days).
   */
  async getExamInfoForDate(examDate: string): Promise<{
    subjectCategory: SubjectCategory;
    examType: ExamType;
    afternoonSubjectCategory?: SubjectCategory;
  }> {
    const schedules = await this.getScheduleByDate(examDate);

    if (schedules.length === 0) {
      return {
        subjectCategory: SubjectCategory.CORE,
        examType: ExamType.REGULAR,
      };
    }

    // Check if any schedule on this date is compartmental
    const hasCompartmental = schedules.some(s => s.exam_type === 'COMPARTMENTAL');

    if (hasCompartmental) {
      // Find morning (earlier start time) and afternoon schedules
      const sorted = [...schedules].sort((a, b) => a.exam_start_time.localeCompare(b.exam_start_time));
      const morningSchedule = sorted[0];
      const afternoonSchedule = sorted.length > 1 ? sorted[sorted.length - 1] : null;

      return {
        subjectCategory: morningSchedule.subject_category as unknown as SubjectCategory,
        examType: ExamType.COMPARTMENTAL,
        afternoonSubjectCategory: afternoonSchedule
          ? afternoonSchedule.subject_category as unknown as SubjectCategory
          : undefined,
      };
    }

    // Regular day
    const hasVocational = schedules.some(s => s.subject_category === 'VOCATIONAL');
    return {
      subjectCategory: hasVocational ? SubjectCategory.VOCATIONAL : SubjectCategory.CORE,
      examType: ExamType.REGULAR,
    };
  }

  /**
   * Get the subject category for a date.
   * If multiple exams on the same date, use the one that affects time windows.
   * For vocational subjects, packing/delivery starts earlier.
   */
  async getSubjectCategoryForDate(examDate: string): Promise<SubjectCategory> {
    const info = await this.getExamInfoForDate(examDate);
    return info.subjectCategory;
  }

  /**
   * Validate that a specific exam center exists and is active.
   */
  private async validateExamCenter(examCenterId: string): Promise<void> {
    const center = await this.db.examCenter.findUnique({
      where: { id: examCenterId },
    });

    if (!center) {
      throw new BadRequestException(
        'Exam center not found. Please select a valid exam center.',
      );
    }

    if (!center.is_active) {
      throw new BadRequestException(
        'The selected exam center is inactive. Only active exam centers can have exams scheduled.',
      );
    }
  }


  /**
   * Validate that no exams are already scheduled at a specific exam center on the given date.
   * For REGULAR exams: throws if ANY exams exist on that date at the center.
   * For COMPARTMENTAL exams: allows up to 1 existing exam (so a morning+afternoon pair can be created).
   */
  private async validateNoExamsOnDate(
    examCenterId: string,
    examDate: string,
    examType: string = 'REGULAR',
    excludeId?: string,
  ): Promise<void> {
    const where: any = {
      exam_center_id: examCenterId,
      exam_date: new Date(examDate),
      is_active: true,
    };

    if (excludeId) {
      where.id = { not: excludeId };
    }

    const existing = await this.db.examSchedule.findMany({
      where,
      select: { id: true, subject: true, class: true, exam_start_time: true },
    });

    // Compartmental allows up to 2 exams per day (morning + afternoon)
    const maxAllowed = examType === 'COMPARTMENTAL' ? 1 : 0;

    if (existing.length > maxAllowed) {
      const examList = existing
        .map(e => `${e.class.replace('_', ' ')} - ${e.subject} (${e.exam_start_time})`)
        .join(', ');
      throw new ConflictException(
        `Cannot schedule exams at this exam center on ${examDate}: ${existing.length} exam(s) already scheduled (${examList}). Please delete existing exams first or choose a different date.`,
      );
    }
  }

  /**
   * Get default exam start/end times based on exam_type and subject_category.
   * 
   * If regular exam or first compartmental exam of the day → morning slot
   * If second compartmental exam of the day → afternoon slot
   */
  private async getDefaultTimes(
    examDate: string,
    examCenterId: string,
    subjectCategory: string,
    examType: string,
  ): Promise<{ startTime: string; endTime: string }> {
    const isVocational = subjectCategory === 'VOCATIONAL';

    if (examType === 'COMPARTMENTAL') {
      // Check if there's already a compartmental exam on this date for this center
      const existingCompartmental = await this.db.examSchedule.findFirst({
        where: {
          exam_center_id: examCenterId,
          exam_date: new Date(examDate),
          exam_type: 'COMPARTMENTAL' as PrismaExamType,
          is_active: true,
        },
      });

      if (existingCompartmental) {
        // Second exam → afternoon slot
        return {
          startTime: '13:00',
          endTime: isVocational ? '15:00' : '16:00',
        };
      }
    }

    // Regular or first compartmental exam → morning slot
    return {
      startTime: '09:00',
      endTime: isVocational ? '11:00' : '12:00',
    };
  }

  /**
   * Create a new exam schedule entry.
   * Validates that the exam center is active and no duplicate schedule exists.
   */
  async create(createDto: CreateExamScheduleDto, userId?: string): Promise<ExamSchedule> {
    // Validate exam date is not in the past
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const todayUtc = new Date(todayStr + 'T00:00:00.000Z');
    const examDateUtc = new Date(createDto.exam_date + 'T00:00:00.000Z');

    if (examDateUtc < todayUtc) {
      throw new BadRequestException(
        'Exam date cannot be set to a past date. Please select today or a future date.',
      );
    }

    // Validate the specific exam center
    await this.validateExamCenter(createDto.exam_center_id);

    const examType = (createDto as any).exam_type || 'REGULAR';

    // Check if this exam center already has exams on this date
    // Compartmental allows 1 existing exam (for the morning+afternoon pair)
    await this.validateNoExamsOnDate(createDto.exam_center_id, createDto.exam_date, examType);

    // Set default times based on exam type and subject category
    const defaults = await this.getDefaultTimes(
      createDto.exam_date,
      createDto.exam_center_id,
      createDto.subject_category,
      examType,
    );
    const startTime = createDto.exam_start_time || defaults.startTime;
    const endTime = createDto.exam_end_time || defaults.endTime;

    try {
      return await this.db.examSchedule.create({
        data: {
          exam_date: new Date(createDto.exam_date),
          class: createDto.class as unknown as PrismaExamClass,
          subject: createDto.subject,
          subject_category: createDto.subject_category as unknown as PrismaSubjectCategory,
          exam_type: examType as PrismaExamType,
          exam_start_time: startTime,
          exam_end_time: endTime,
          exam_center_id: createDto.exam_center_id,
          compartmental_group_id: (createDto as any).compartmental_group_id || null,
          is_active: createDto.is_active ?? true,
          created_by: userId || null,
        },
        include: {
          exam_center: {
            include: {
              school: true,
            },
          },
        },
      });
    } catch (error: any) {
      if (error.code === 'P2002') {
        throw new ConflictException(
          `An exam is already scheduled on ${createDto.exam_date} for ${createDto.class} - ${createDto.subject} at this exam center`,
        );
      }
      throw error;
    }
  }

  /**
   * Bulk create exam schedule entries.
   * Validates each exam center individually.
   * For compartmental pairs, auto-assigns a shared compartmental_group_id.
   * Returns per-entry error details instead of throwing on first error.
   */
  async createBulk(entries: CreateExamScheduleDto[], userId?: string): Promise<{
    created: number;
    skipped: number;
    errors: { index: number; subject: string; class: string; exam_date: string; message: string }[];
  }> {

    let created = 0;
    let skipped = 0;
    const errors: { index: number; subject: string; class: string; exam_date: string; message: string }[] = [];

    // Detect compartmental pairs: groups of 2 entries with same date, center, and COMPARTMENTAL type
    // Assign a shared compartmental_group_id to link them
    const processedEntries = [...entries] as any[];

    // Group compartmental entries by (date, center) and assign group IDs
    const compartmentalGroups = new Map<string, number[]>();
    processedEntries.forEach((e, idx) => {
      if ((e.exam_type || 'REGULAR') === 'COMPARTMENTAL') {
        const key = `${e.exam_date}|${e.exam_center_id}`;
        if (!compartmentalGroups.has(key)) {
          compartmentalGroups.set(key, []);
        }
        compartmentalGroups.get(key)!.push(idx);
      }
    });

    for (const [, indices] of compartmentalGroups) {
      if (indices.length === 2) {
        const groupId = randomUUID();
        processedEntries[indices[0]].compartmental_group_id = groupId;
        processedEntries[indices[1]].compartmental_group_id = groupId;
      }
    }

    for (let i = 0; i < processedEntries.length; i++) {
      const entry = processedEntries[i];
      try {
        await this.create(entry, userId);
        created++;
      } catch (error) {
        if (error instanceof ConflictException) {
          skipped++;
          errors.push({
            index: i,
            subject: entry.subject,
            class: entry.class,
            exam_date: entry.exam_date,
            message: error.message,
          });
        } else if (error instanceof BadRequestException) {
          errors.push({
            index: i,
            subject: entry.subject,
            class: entry.class,
            exam_date: entry.exam_date,
            message: error.message,
          });
        } else {
          errors.push({
            index: i,
            subject: entry.subject,
            class: entry.class,
            exam_date: entry.exam_date,
            message: error instanceof Error ? error.message : 'Unknown error occurred',
          });
        }
      }
    }

    return { created, skipped, errors };
  }

  /**
 * Get all exam schedules with optional filters and pagination.
 */
  async findAll(filters?: {
    exam_date?: string;
    class?: ExamClass;
    subject_category?: SubjectCategory;
    exam_type?: ExamType;
    is_active?: boolean;
    exam_center_id?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ data: ExamSchedule[]; total: number; hasMore: boolean }> {
    const where: any = {};

    if (filters?.exam_date) {
      where.exam_date = new Date(filters.exam_date);
    }
    if (filters?.class) {
      where.class = filters.class;
    }
    if (filters?.subject_category) {
      where.subject_category = filters.subject_category;
    }
    if (filters?.exam_type) {
      where.exam_type = filters.exam_type;
    }
    if (filters?.is_active !== undefined) {
      where.is_active = filters.is_active;
    }
    if (filters?.exam_center_id) {
      where.exam_center_id = filters.exam_center_id;
    }

    const limit = filters?.limit || 20;
    const offset = filters?.offset || 0;

    const [data, total] = await Promise.all([
      this.db.examSchedule.findMany({
        where,
        include: {
          exam_center: {
            include: {
              school: true,
            },
          },
        },
        orderBy: [
          { created_at: 'desc' },
        ],
        take: limit,
        skip: offset,
      }),
      this.db.examSchedule.count({ where }),
    ]);

    return {
      data,
      total,
      hasMore: offset + data.length < total,
    };
  }
  /**
   * Get a single schedule by ID.
   */
  async findById(id: string): Promise<ExamSchedule> {
    const schedule = await this.db.examSchedule.findUnique({
      where: { id },
      include: {
        exam_center: {
          include: {
            school: true,
          },
        },
      },
    });

    if (!schedule) {
      throw new NotFoundException('Exam schedule not found');
    }

    return schedule;
  }

  /**
   * Update an exam schedule.
   */
  async update(id: string, updateDto: UpdateExamScheduleDto): Promise<ExamSchedule> {
    const existing = await this.findById(id); // Ensure it exists

    // If exam_center_id is being changed, validate the new one
    if (updateDto.exam_center_id && updateDto.exam_center_id !== (existing as any).exam_center_id) {
      await this.validateExamCenter(updateDto.exam_center_id);
    }

    // Validate exam date is not in the past (if being changed)
    if (updateDto.exam_date) {
      const now = new Date();
      const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const todayUtc = new Date(todayStr + 'T00:00:00.000Z');
      const newDateUtc = new Date(updateDto.exam_date + 'T00:00:00.000Z');

      if (newDateUtc < todayUtc) {
        throw new BadRequestException(
          'Exam date cannot be set to a past date. Please select today or a future date.',
        );
      }
    }

    // If exam_date or exam_center_id is being changed, check for date conflicts at the target center
    const targetCenterId = updateDto.exam_center_id || (existing as any).exam_center_id;
    const targetDate = updateDto.exam_date || (existing as any).exam_date?.toISOString().split('T')[0];
    const targetExamType = (updateDto as any).exam_type || (existing as any).exam_type || 'REGULAR';
    if (updateDto.exam_date || updateDto.exam_center_id) {
      await this.validateNoExamsOnDate(targetCenterId, targetDate, targetExamType, id);
    }

    const data: any = {};
    if (updateDto.exam_date) data.exam_date = new Date(updateDto.exam_date);
    if (updateDto.class) data.class = updateDto.class;
    if (updateDto.subject) data.subject = updateDto.subject;
    if (updateDto.subject_category) data.subject_category = updateDto.subject_category;
    if ((updateDto as any).exam_type) data.exam_type = (updateDto as any).exam_type;
    if (updateDto.exam_start_time) data.exam_start_time = updateDto.exam_start_time;
    if (updateDto.exam_end_time) data.exam_end_time = updateDto.exam_end_time;
    if (updateDto.exam_center_id) data.exam_center_id = updateDto.exam_center_id;
    if (updateDto.is_active !== undefined) data.is_active = updateDto.is_active;

    return this.db.examSchedule.update({
      where: { id },
      data,
      include: {
        exam_center: {
          include: {
            school: true,
          },
        },
      },
    });
  }

  /**
   * Delete an exam schedule.
   * If the schedule is part of a compartmental group, deletes both paired exams atomically.
   */
  async remove(id: string): Promise<void> {
    const schedule = await this.findById(id); // Ensure it exists

    if ((schedule as any).compartmental_group_id) {
      // Delete both exams in the compartmental group atomically
      await this.db.examSchedule.deleteMany({
        where: { compartmental_group_id: (schedule as any).compartmental_group_id },
      });
    } else {
      await this.db.examSchedule.delete({ where: { id } });
    }
  }

  /**
   * Check if today is an exam day for a specific exam center.
   * Used to enforce date-based access control for QPT.
   * Returns the exam date if access is allowed, null if not.
   */
  async isExamDayForCenter(examCenterId: string): Promise<{
    isExamDay: boolean;
    nextExamDate: string | null;
    todaySchedules: ExamSchedule[];
    upcomingSchedules: ExamSchedule[];
  }> {
    // Build today as UTC midnight from local date parts
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const today = new Date(todayStr + 'T00:00:00.000Z');
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    // Check if there's an active exam scheduled for today at this center
    const todaySchedules = await this.db.examSchedule.findMany({
      where: {
        exam_center_id: examCenterId,
        exam_date: today,
        is_active: true,
      },
      orderBy: { exam_start_time: 'asc' },
    });

    // Fetch upcoming schedules (next 5 after today) for this center
    const upcomingSchedules = await this.db.examSchedule.findMany({
      where: {
        exam_center_id: examCenterId,
        exam_date: { gte: tomorrow },
        is_active: true,
      },
      orderBy: { exam_date: 'asc' },
      take: 5,
    });

    if (todaySchedules.length > 0) {
      return {
        isExamDay: true,
        nextExamDate: today.toISOString().split('T')[0],
        todaySchedules,
        upcomingSchedules,
      };
    }

    // Find the next upcoming exam date for this center
    const nextSchedule = upcomingSchedules[0] || null;

    return {
      isExamDay: false,
      nextExamDate: nextSchedule ? nextSchedule.exam_date.toISOString().split('T')[0] : null,
      todaySchedules: [],
      upcomingSchedules,
    };
  }

  /**
   * Get the exam center ID for a Center Superintendent user.
   * Looks up by superintendent_id.
   */
  async getExamCenterForSuperintendent(userId: string): Promise<string | null> {
    const center = await this.db.examCenter.findUnique({
      where: { superintendent_id: userId },
    });
    return center?.id || null;
  }
}
