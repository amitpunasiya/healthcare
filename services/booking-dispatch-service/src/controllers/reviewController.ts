import { PrismaClient } from '@prisma/client';
import { writeOutboxEvent } from '@vitlojas/shared-messaging';
import { NextFunction, Response } from 'express';
import { BookingAuthRequest } from '../middlewares/contextAuth';
import { UUID_REGEX } from '../utils/bookingUtils';

export class ReviewController {
  constructor(private readonly prisma: PrismaClient) {}

  createReview = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const customerId = req.user!.id;
      const { bookingId, rating, comment, customerName } = req.body || {};

      if (!bookingId || !UUID_REGEX.test(String(bookingId))) {
        return res.status(400).json({ success: false, message: 'Valid bookingId UUID is required' });
      }
      const numRating = Number(rating);
      if (!Number.isInteger(numRating) || numRating < 1 || numRating > 5) {
        return res.status(400).json({ success: false, message: 'Rating must be an integer between 1 and 5' });
      }

      const booking = await this.prisma.booking.findUnique({ where: { id: String(bookingId) } });
      if (!booking) {
        return res.status(404).json({ success: false, message: 'Booking not found' });
      }
      if (booking.customerId !== customerId) {
        return res.status(403).json({ success: false, message: 'Only the booking customer can leave a review.' });
      }
      if (!['COMPLETED', 'PAID'].includes(booking.status)) {
        return res.status(400).json({
          success: false,
          message: `Reviews can only be submitted after booking completion (current: ${booking.status}).`,
        });
      }
      if (booking.hasReview) {
        return res.status(409).json({ success: false, message: 'You have already reviewed this booking.' });
      }

      const targetProviderId = booking.providerId || booking.assignedProviderId || booking.labId || booking.clinicId;
      if (!targetProviderId) {
        return res.status(400).json({ success: false, message: 'No healthcare specialist/centre linked to this booking.' });
      }

      const review = await this.prisma.$transaction(async (tx) => {
        const created = await tx.review.create({
          data: {
            bookingId: booking.id,
            customerId,
            providerId: targetProviderId,
            serviceId: booking.serviceId,
            serviceCategoryId: booking.serviceCategoryId,
            rating: numRating,
            comment: comment ? String(comment).trim().slice(0, 1000) : null,
            customerName:
              customerName ||
              (booking.customerDetails as any)?.name ||
              req.user?.email?.split('@')[0] ||
              'Vitlojas Patient',
          },
        });

        await tx.booking.update({
          where: { id: booking.id },
          data: { hasReview: true, reviewId: created.id },
        });

        await writeOutboxEvent(tx, {
          eventType: 'booking.review.created',
          aggregateId: created.id,
          payload: {
            reviewId: created.id,
            bookingId: booking.id,
            providerId: targetProviderId,
            rating: numRating,
          },
        });

        return created;
      });

      return res.status(201).json({
        success: true,
        message: 'Thank you for your feedback!',
        review: { ...review, _id: review.id },
      });
    } catch (err) {
      return next(err);
    }
  };

  getBookingReview = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { bookingId } = req.params;
      const review = await this.prisma.review.findUnique({ where: { bookingId } });
      if (!review) {
        return res.status(404).json({ success: false, message: 'No review found for this booking' });
      }
      if (req.user!.role !== 'ADMIN' && review.customerId !== req.user!.id && review.providerId !== req.user!.id) {
        return res.status(403).json({ success: false, message: 'Access denied' });
      }
      return res.json({ success: true, review: { ...review, _id: review.id } });
    } catch (err) {
      return next(err);
    }
  };

  getProviderReviews = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { providerId } = req.params;
      const reviews = await this.prisma.review.findMany({
        where: { providerId },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });

      const count = reviews.length;
      const averageRating = count > 0 ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / count) * 10) / 10 : 5.0;

      return res.json({
        success: true,
        averageRating,
        totalReviews: count,
        reviews: reviews.map((r) => ({ ...r, _id: r.id })),
      });
    } catch (err) {
      return next(err);
    }
  };

  getMyReviews = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const role = req.user!.role;
      const where = role === 'CUSTOMER' ? { customerId: userId } : { providerId: userId };

      const reviews = await this.prisma.review.findMany({
        where,
        orderBy: { createdAt: 'desc' },
      });

      const count = reviews.length;
      const averageRating = count > 0 ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / count) * 10) / 10 : 5.0;

      return res.json({
        success: true,
        averageRating,
        totalReviews: count,
        reviews: reviews.map((r) => ({ ...r, _id: r.id })),
      });
    } catch (err) {
      return next(err);
    }
  };
}
