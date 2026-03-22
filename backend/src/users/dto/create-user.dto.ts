import { z } from 'zod';
import { UserRole, Gender } from '@prisma/client';
import { createZodDto } from 'nestjs-zod';

/**
 * Zod schema for creating a new user.
 * Used by admin to create users (including Subject Coordinators & Assistants).
 */
export const CreateUserSchema = z.object({
  /**
   * Full name of the user.
   */
  name: z
    .string()
    .min(2, 'Name must be at least 2 characters')
    .max(255, 'Name must be at most 255 characters'),

  /**
   * Email address of the user.
   */
  email: z
    .string()
    .email('Must be a valid email address')
    .optional(),

  /**
   * Phone number (unique identifier for login).
   * Must be a valid phone number format.
   */
  phone: z
    .string()
    .regex(
      /^[+]?[\d\s-]{10,15}$/,
      'Phone must be a valid phone number (10–15 digits)',
    ),

  /**
   * Password for the user.
   * Must be at least 6 characters.
   */
  password: z
    .string()
    .min(6, 'Password must be at least 6 characters')
    .max(100, 'Password must be at most 100 characters'),

  /**
   * User role.
   */
  role: z.enum(UserRole, {
    message: 'Invalid role',
  }),

  /**
   * Gender of the user.
   */
  gender: z.enum(Gender).optional(),

  /**
   * Subject for Subject Coordinators.
   */
  coordinator_subject: z.string().max(100).optional(),

  /**
   * Class group for Subject Coordinators (e.g. "8-10" or "11-12").
   */
  coordinator_class_group: z.string().max(10).optional(),

  /**
   * Whether the user is active.
   * Defaults to true if not provided.
   */
  is_active: z.boolean().optional().default(true),
}).refine((data) => {
  // If role is SUBJECT_COORDINATOR, coordinator_subject and coordinator_class_group are required
  if (data.role === 'SUBJECT_COORDINATOR') {
    return !!data.coordinator_subject && !!data.coordinator_class_group;
  }
  return true;
}, {
  message: 'Subject and Class Group are required for Subject Coordinators',
  path: ['coordinator_subject'],
});

export type CreateUserInput = z.infer<typeof CreateUserSchema>;
export class CreateUserDto extends createZodDto(CreateUserSchema) {}
