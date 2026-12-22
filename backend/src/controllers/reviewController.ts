import { Response, NextFunction } from 'express';
import Booking from '../models/Booking';
import Review from '../models/Review';
import ProviderProfile from '../models/ProviderProfile';
import CustomerProfile from '../models/CustomerProfile';
import User from '../models/User';
import { AuthRequest } from '../middlewares/auth';
import { BookingStatus, UserRole } from '../constants/enums';

// 1. Submit Rating and Review for a Completed Booking
export const createReview = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const customerId = req.user!.id;
    const { bookingId, rating, comment } = req.body;

    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    // Security: Only the customer who created this booking can review it
    if (booking.customerId.toString() !== customerId.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Unauthorized. You can only rate and review your own completed bookings.',
      });
    }

    // Rule: Review allowed ONLY after booking is completed
    const completedStatuses: string[] = [
      BookingStatus.COMPLETED,
      BookingStatus.PAYMENT_PENDING,
      BookingStatus.PAID,
    ];
    if (!completedStatuses.includes(booking.status)) {
      return res.status(400).json({
        success: false,
        message: 'Reviews can only be submitted after the service has been completed by the specialist.',
      });
    }

    // Rule: Must have an assigned provider
    const providerId = booking.providerId || booking.assignedProviderId;
    if (!providerId) {
      return res.status(400).json({
        success: false,
        message: 'No specialist is linked with this booking to review.',
      });
    }

    // Rule: One review per booking (prevent duplicate/fake reviews)
    if (booking.hasReview) {
      return res.status(409).json({
        success: false,
        message: 'You have already submitted a rating and review for this appointment.',
      });
    }

    const existingReview = await Review.findOne({ bookingId });
    if (existingReview) {
      booking.hasReview = true;
      booking.reviewId = existingReview._id as any;
      await booking.save();
      return res.status(409).json({
        success: false,
        message: 'A review has already been submitted for this booking.',
      });
    }

    // Resolve customer display name
    let customerName = booking.customerDetails?.name;
    if (!customerName) {
      const cProfile = await CustomerProfile.findOne({ userId: customerId });
      const cUser = await User.findById(customerId);
      customerName = cProfile?.fullName || (cUser as any)?.fullName || 'Verified Patient';
    }

    // Create Review Record
    const review = await Review.create({
      bookingId,
      customerId,
      providerId,
      serviceId: booking.serviceId,
      serviceCategoryId: booking.serviceCategoryId,
      rating: Number(rating),
      comment: comment ? comment.trim() : undefined,
      customerName: customerName.trim(),
    });

    // Mark booking as reviewed
    booking.hasReview = true;
    booking.reviewId = review._id as any;
    await booking.save();

    // Recalculate and update Provider's Average Rating & Review Count
    const allProviderReviews = await Review.find({ providerId });
    const count = allProviderReviews.length;
    const avg = Number(
      (allProviderReviews.reduce((sum, r) => sum + r.rating, 0) / count).toFixed(1)
    );

    await ProviderProfile.findOneAndUpdate(
      { userId: providerId },
      {
        $set: {
          rating: avg,
          reviewCount: count,
        },
      }
    );

    return res.status(201).json({
      success: true,
      message: 'Thank you! Your rating and review have been submitted successfully.',
      review,
      providerRating: avg,
      reviewCount: count,
    });
  } catch (error) {
    next(error);
  }
};

// 2. Get Review for a Specific Booking
export const getBookingReview = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { bookingId } = req.params;
    const userId = req.user!.id;
    const userRole = req.user!.role;

    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    // Security: Only the customer who booked, the assigned provider, or admin can query this review
    const isOwnerCustomer = booking.customerId.toString() === userId.toString();
    const isAssignedProvider =
      booking.providerId?.toString() === userId.toString() ||
      booking.assignedProviderId?.toString() === userId.toString();
    const isAdmin = userRole === UserRole.ADMIN;

    if (!isOwnerCustomer && !isAssignedProvider && !isAdmin) {
      return res.status(403).json({
        success: false,
        message: 'Unauthorized to view this booking review.',
      });
    }

    const review = await Review.findOne({ bookingId });

    return res.json({
      success: true,
      hasReview: Boolean(review),
      review: review || null,
    });
  } catch (error) {
    next(error);
  }
};

// 3. Get Public Reviews & Average Rating for a Provider
export const getProviderReviews = async (req: any, res: Response, next: NextFunction) => {
  try {
    const { providerId } = req.params;

    const profile = await ProviderProfile.findOne({
      $or: [{ userId: providerId }, { _id: providerId }],
    }).select('userId fullName photo rating reviewCount qualification experienceYears');

    const targetUserId = profile?.userId || providerId;

    const reviews = await Review.find({ providerId: targetUserId })
      .sort({ createdAt: -1 })
      .limit(20)
      .select('rating comment customerName createdAt');

    const totalCount = profile?.reviewCount ?? reviews.length;
    const avgRating = profile?.rating ?? (reviews.length > 0
      ? Number((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1))
      : 5.0);

    return res.json({
      success: true,
      providerId: targetUserId,
      averageRating: avgRating,
      totalReviews: totalCount,
      reviews,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/v1/reviews/my-reviews
 * Role-specific ratings & reviews for the authenticated user:
 * - CUSTOMER: reviews submitted by this customer
 * - PROVIDER: reviews received by this provider
 */
export const getMyReviews = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const role = req.user!.role;

    if (role === UserRole.PROVIDER || role === UserRole.LAB) {
      const [profile, reviews] = await Promise.all([
        role === UserRole.PROVIDER
          ? ProviderProfile.findOne({ userId }).select('rating reviewCount fullName').lean()
          : Promise.resolve(null),
        Review.find({ providerId: userId })
          .populate('bookingId', 'bookingNumber bookingDate serviceId')
          .sort({ createdAt: -1 })
          .limit(50)
          .lean(),
      ]);

      const totalReviews = profile?.reviewCount ?? reviews.length;
      const averageRating =
        profile?.rating ??
        (reviews.length > 0
          ? Number((reviews.reduce((sum, r) => sum + (r.rating || 0), 0) / reviews.length).toFixed(1))
          : 5.0);

      return res.json({
        success: true,
        role: role === UserRole.LAB ? 'LAB' : 'PROVIDER',
        averageRating,
        totalReviews,
        reviews,
      });
    }

    // Customer reviews submitted
    const reviews = await Review.find({ customerId: userId })
      .populate('bookingId', 'bookingNumber bookingDate serviceId')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    const averageRating =
      reviews.length > 0
        ? Number((reviews.reduce((sum, r) => sum + (r.rating || 0), 0) / reviews.length).toFixed(1))
        : 0;

    return res.json({
      success: true,
      role: 'CUSTOMER',
      averageRating,
      totalReviews: reviews.length,
      reviews,
    });
  } catch (error) {
    next(error);
  }
};
