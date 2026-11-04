import { z } from 'zod';

export const createReviewSchema = z.object({
  body: z
    .object({
      bookingId: z
        .string({ required_error: 'Booking ID is required' })
        .regex(/^[0-9a-fA-F]{24}$/, 'Invalid Booking ID format'),
      rating: z
        .number({ required_error: 'Rating is required' })
        .min(1, 'Rating must be at least 1 star')
        .max(5, 'Rating cannot exceed 5 stars'),
      comment: z
        .string()
        .trim()
        .max(1000, 'Review comment cannot exceed 1000 characters')
        .optional(),
    })
    .strict(),
});
