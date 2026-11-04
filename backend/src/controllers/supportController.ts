import { Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { AuthRequest } from '../middlewares/auth';
import { Complaint, ComplaintStatus, ComplaintPriority, ComplaintType } from '../models/Complaint';
import Booking from '../models/Booking';
import User from '../models/User';
import Notification from '../models/Notification';
import Service from '../models/Service';
import ServiceCategory from '../models/ServiceCategory';
import { env } from '../config/env';

// Force model registration in Mongoose
const _ensureModels = [Service, ServiceCategory];

// 1. Get Support Configuration & Contact Info
export const getSupportConfig = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    return res.json({
      success: true,
      config: {
        supportPhoneNumber: env.SUPPORT_PHONE_NUMBER || '+918120966578',
        supportEmail: 'support@vitlojas.com',
        workingHours: '24/7 Priority Emergency & Support Helpdesk',
        emergencyNumber: '112',
        safetyGuidelines: [
          'Verify your healthcare specialist identity and credentials upon arrival.',
          'Always share your 4-digit start OTP only after the specialist arrives at your doorstep.',
          'Never make advance offline cash payments before service completion.',
          'If you face any misconduct, report immediately via Vitlojas Help Center or Call Support.',
        ],
      },
    });
  } catch (error) {
    next(error);
  }
};

// 2. Get Reportable Targets (Providers for Customer / Patients for Provider)
export const getReportableTargets = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const userRole = req.user!.role;

    if (userRole === 'CUSTOMER') {
      // Find past & current bookings with assigned providers
      const bookings = await Booking.find({
        customerId: userId,
        providerId: { $ne: null },
      })
        .populate('providerId', 'fullName phone email role verificationStatus')
        .populate('serviceId', 'name basePrice')
        .populate('serviceCategoryId', 'name')
        .sort({ createdAt: -1 })
        .limit(20)
        .lean();

      // Deduplicate or format target list
      const targets = bookings.map((b: any) => ({
        bookingId: b._id,
        bookingNumber: b.bookingNumber || `CP-${b._id.toString().slice(-6).toUpperCase()}`,
        bookingDate: b.bookingDate,
        status: b.status,
        serviceName: b.serviceId?.name || b.serviceCategoryId?.name || 'Healthcare Service',
        targetUser: {
          id: b.providerId?._id,
          name: b.providerId?.fullName || 'Assigned Provider',
          phone: b.providerId?.phone || '',
          role: 'PROVIDER',
        },
      }));

      return res.json({ success: true, targets });
    } else if (userRole === 'PROVIDER') {
      // Find bookings where provider was assigned
      const bookings = await Booking.find({
        $or: [{ providerId: userId }, { assignedProviderId: userId }],
      })
        .populate('customerId', 'fullName phone email')
        .populate('serviceId', 'name')
        .sort({ createdAt: -1 })
        .limit(20)
        .lean();

      const targets = bookings.map((b: any) => ({
        bookingId: b._id,
        bookingNumber: b.bookingNumber || `CP-${b._id.toString().slice(-6).toUpperCase()}`,
        bookingDate: b.bookingDate,
        status: b.status,
        serviceName: b.serviceId?.name || 'Home Healthcare',
        targetUser: {
          id: b.customerId?._id,
          name: b.customerDetails?.name || b.customerId?.fullName || 'Patient',
          phone: b.customerDetails?.phone || b.customerId?.phone || '',
          role: 'CUSTOMER',
        },
      }));

      return res.json({ success: true, targets });
    } else {
      return res.json({ success: true, targets: [] });
    }
  } catch (error) {
    next(error);
  }
};

// 3. Create Support Complaint or Ticket
export const createComplaintOrTicket = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const userRole = req.user!.role as any;
    const {
      type,
      bookingId,
      reportedUserId,
      reportedUserRole,
      category,
      subject,
      description,
      attachments = [],
    } = req.body;

    if (!category || !description) {
      return res.status(400).json({
        success: false,
        message: 'Category and description are strictly required.',
      });
    }

    // Security Check: If bookingId is provided, verify caller was a party to the booking
    let validatedBookingId: mongoose.Types.ObjectId | undefined;
    let validatedReportedUserId: mongoose.Types.ObjectId | undefined;
    let validatedReportedRole = reportedUserRole;

    if (bookingId && mongoose.Types.ObjectId.isValid(bookingId)) {
      const booking = await Booking.findById(bookingId).lean();
      if (!booking) {
        return res.status(404).json({ success: false, message: 'Referenced booking not found.' });
      }

      const isCustomer = booking.customerId?.toString() === userId.toString();
      const isProvider =
        booking.providerId?.toString() === userId.toString() ||
        booking.assignedProviderId?.toString() === userId.toString();

      if (!isCustomer && !isProvider && userRole !== 'ADMIN') {
        return res.status(403).json({
          success: false,
          message: 'Security Violation: You can only file reports regarding your own active or past bookings.',
        });
      }

      validatedBookingId = booking._id as mongoose.Types.ObjectId;

      // Auto-populate reported user if reporting counterparty
      if (isCustomer && booking.providerId) {
        validatedReportedUserId = booking.providerId as mongoose.Types.ObjectId;
        validatedReportedRole = 'PROVIDER';
      } else if (isProvider && booking.customerId) {
        validatedReportedUserId = booking.customerId as mongoose.Types.ObjectId;
        validatedReportedRole = 'CUSTOMER';
      }
    }

    if (reportedUserId && mongoose.Types.ObjectId.isValid(reportedUserId)) {
      validatedReportedUserId = new mongoose.Types.ObjectId(reportedUserId);
    }

    // Auto-determine Priority
    const isSafety =
      category.toUpperCase().includes('SAFETY') ||
      category.toUpperCase().includes('HARASSMENT') ||
      type === ComplaintType.SAFETY_EMERGENCY;

    const isHigh =
      category.toUpperCase().includes('PAYMENT') ||
      category.toUpperCase().includes('NOT_ARRIVE') ||
      category.toUpperCase().includes('MISCONDUCT');

    const priority = isSafety
      ? ComplaintPriority.CRITICAL
      : isHigh
      ? ComplaintPriority.HIGH
      : ComplaintPriority.MEDIUM;

    // Generate unique Complaint Number e.g. CP-2026-000123
    const currentYear = new Date().getFullYear();
    const count = await Complaint.countDocuments();
    const complaintNumber = `CP-${currentYear}-${String(count + 1).padStart(6, '0')}`;

    // Fetch reporter & reported CarePulse IDs
    const reporterUser = await User.findById(userId).select('carePulseId').lean();
    let reportedUserCarePulseId: string | undefined;
    if (validatedReportedUserId) {
      const reportedUser = await User.findById(validatedReportedUserId).select('carePulseId').lean();
      reportedUserCarePulseId = reportedUser?.carePulseId;
    }

    const complaint = await Complaint.create({
      complaintNumber,
      type: type || (userRole === 'CUSTOMER' ? ComplaintType.PROVIDER_COMPLAINT : ComplaintType.CUSTOMER_COMPLAINT),
      reporterId: userId,
      reporterRole: userRole,
      reporterCarePulseId: reporterUser?.carePulseId,
      reportedUserId: validatedReportedUserId,
      reportedUserRole: validatedReportedRole,
      reportedUserCarePulseId,
      bookingId: validatedBookingId,
      category,
      subject: subject || `${category} Report`,
      description,
      attachments: Array.isArray(attachments) ? attachments : [],
      status: ComplaintStatus.OPEN,
      priority,
    });

    // Create confirmation notification for reporter
    await Notification.create({
      userId,
      title: 'Support Ticket Created',
      message: `Your complaint #${complaintNumber} has been lodged. Our support desk will review and update you.`,
      type: 'BOOKING_UPDATE',
      priority: priority === ComplaintPriority.CRITICAL ? 'URGENT' : 'HIGH',
      data: { complaintId: complaint._id, complaintNumber },
    }).catch(() => {});

    return res.status(201).json({
      success: true,
      message: 'Complaint submitted successfully.',
      complaint,
    });
  } catch (error) {
    next(error);
  }
};

// 4. Get Current User's Complaints & Tickets (Strict Privacy Isolation)
export const getMyComplaints = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const complaints = await Complaint.find({ reporterId: userId })
      .populate('bookingId', 'bookingNumber bookingDate serviceMode status')
      .populate('reportedUserId', 'fullName role')
      .sort({ createdAt: -1 })
      .lean();

    return res.json({
      success: true,
      count: complaints.length,
      complaints,
    });
  } catch (error) {
    next(error);
  }
};

// 5. Get Single Complaint Details (Enforces Ownership)
export const getComplaintById = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;
    const userRole = req.user!.role;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid complaint ID' });
    }

    const complaint = await Complaint.findById(id)
      .populate('bookingId', 'bookingNumber bookingDate serviceMode status pricing customerDetails serviceAddress')
      .populate('reportedUserId', 'fullName phone email role')
      .populate('reporterId', 'fullName phone email role')
      .lean();

    if (!complaint) {
      return res.status(404).json({ success: false, message: 'Complaint not found.' });
    }

    // Security check: Only reporter or Admin can view
    const isReporter = complaint.reporterId?._id?.toString() === userId.toString();
    if (!isReporter && userRole !== 'ADMIN') {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    return res.json({ success: true, complaint });
  } catch (error) {
    next(error);
  }
};

// 6. Vitlojas AI Assistant / Context-Aware Chatbot Engine
export const chatWithBot = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const userRole = req.user!.role;
    const { message, conversationHistory = [] } = req.body;

    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ success: false, message: 'Message is required.' });
    }

    const cleanMsg = message.trim().toLowerCase();

    // 1. Fetch Safe Authenticated User Context (Active Booking)
    let activeBookingContext: any = null;
    try {
      if (userRole === 'CUSTOMER') {
        const found = await Booking.findOne({
          customerId: userId,
          status: { $in: ['SEARCHING', 'REQUESTED', 'ACCEPTED', 'IN_PROGRESS', 'PAYMENT_PENDING'] },
        })
          .populate('providerId', 'fullName phone')
          .populate('serviceId', 'name basePrice')
          .sort({ createdAt: -1 })
          .lean();

        if (found) {
          activeBookingContext = {
            id: found._id,
            bookingNumber: found.bookingNumber || `CP-${found._id.toString().slice(-6).toUpperCase()}`,
            status: found.status,
            serviceName: (found.serviceId as any)?.name || 'Home Healthcare Service',
            providerName: (found.providerId as any)?.fullName || null,
            bookingDate: found.bookingDate,
            timeSlot: found.timeSlot?.startTime || 'Scheduled Time',
            totalAmount: found.pricing?.totalAmount || 450,
            serviceOtp: found.serviceOtp,
            paymentStatus: found.paymentStatus || 'PENDING',
          };
        }
      } else if (userRole === 'PROVIDER') {
        const found = await Booking.findOne({
          $or: [{ providerId: userId }, { assignedProviderId: userId }],
          status: { $in: ['ACCEPTED', 'IN_PROGRESS', 'PAYMENT_PENDING'] },
        })
          .populate('customerId', 'fullName phone')
          .populate('serviceId', 'name')
          .sort({ createdAt: -1 })
          .lean();

        if (found) {
          activeBookingContext = {
            id: found._id,
            bookingNumber: found.bookingNumber || `CP-${found._id.toString().slice(-6).toUpperCase()}`,
            status: found.status,
            serviceName: (found.serviceId as any)?.name || 'Patient Visit',
            patientName: (found.customerId as any)?.fullName || found.customerDetails?.name || 'Patient',
            bookingDate: found.bookingDate,
            timeSlot: found.timeSlot?.startTime || 'Scheduled Time',
            totalAmount: found.pricing?.totalAmount || 450,
            paymentStatus: found.paymentStatus || 'PENDING',
          };
        }
      }
    } catch (e) {
      // safe fallback
    }

    // 2. Intelligent Intent & Knowledge Matching
    let botReply = '';
    let actions: Array<{ type: string; label: string; payload?: any }> = [];

    // Check Safety / Emergency first
    if (
      cleanMsg.includes('danger') ||
      cleanMsg.includes('emergency') ||
      cleanMsg.includes('attack') ||
      cleanMsg.includes('harass') ||
      cleanMsg.includes('threat') ||
      cleanMsg.includes('police')
    ) {
      botReply =
        '🚨 EMERGENCY NOTICE: If you are in immediate physical danger, please contact local police/emergency services immediately at 112.\n\nOur Vitlojas Safety & Trust response team is on standby to assist you.';
      actions = [
        { type: 'CALL_EMERGENCY', label: '🚨 Call 112 Emergency', payload: { number: '112' } },
        { type: 'CALL_SUPPORT', label: '📞 Call Vitlojas Support', payload: { number: env.SUPPORT_PHONE_NUMBER } },
        { type: 'REPORT_SAFETY', label: '📝 File Urgent Safety Complaint', payload: { category: 'SAFETY_CONCERN' } },
      ];
      return res.json({ success: true, reply: botReply, actions, context: activeBookingContext });
    }

    // Check Provider Complaints / Issues
    if (
      cleanMsg.includes('provider nahi aaya') ||
      cleanMsg.includes("didn't come") ||
      cleanMsg.includes('did not come') ||
      cleanMsg.includes('nahi aaya') ||
      cleanMsg.includes('not arrived') ||
      cleanMsg.includes('late') ||
      cleanMsg.includes('bad behavior') ||
      cleanMsg.includes('misbehav') ||
      cleanMsg.includes('extra money') ||
      cleanMsg.includes('cheating') ||
      cleanMsg.includes('report provider') ||
      cleanMsg.includes('complaint')
    ) {
      if (activeBookingContext) {
        botReply = `I understand your concern regarding your appointment (${activeBookingContext.bookingNumber} - ${activeBookingContext.serviceName}).\n\nI can help you officially report this provider right now so our operations supervisor investigates immediately.`;
        actions = [
          {
            type: 'REPORT_PROVIDER',
            label: '🚨 Report This Provider',
            payload: {
              bookingId: activeBookingContext.id,
              bookingNumber: activeBookingContext.bookingNumber,
              providerName: activeBookingContext.providerName,
              category: cleanMsg.includes('late') ? 'Provider was late' : 'Provider did not arrive',
            },
          },
          { type: 'CALL_SUPPORT', label: '📞 Call Vitlojas Support', payload: { number: env.SUPPORT_PHONE_NUMBER } },
        ];
      } else {
        botReply =
          'I apologize for the inconvenience. You can file an official complaint against any past or current provider, and our operations team will review it within 2 hours.';
        actions = [
          { type: 'REPORT_PROVIDER', label: '🚨 Select & Report Provider', payload: {} },
          { type: 'CALL_SUPPORT', label: '📞 Call Support Desk', payload: { number: env.SUPPORT_PHONE_NUMBER } },
        ];
      }
      return res.json({ success: true, reply: botReply, actions, context: activeBookingContext });
    }

    // Active Booking Query (Contextual)
    if (
      cleanMsg.includes('my booking') ||
      cleanMsg.includes('booking status') ||
      cleanMsg.includes('kahan hai') ||
      cleanMsg.includes('where is my provider') ||
      cleanMsg.includes('provider kab aayega') ||
      cleanMsg.includes('current booking') ||
      cleanMsg.includes('appointment')
    ) {
      if (activeBookingContext) {
        if (userRole === 'CUSTOMER') {
          if (activeBookingContext.status === 'REQUESTED' || activeBookingContext.status === 'SEARCHING') {
            botReply = `Your visit request for ${activeBookingContext.serviceName} is actively broadcasting to nearby verified healthcare specialists within a 5 km radius. We will notify you the moment a specialist accepts.`;
            actions = [{ type: 'VIEW_BOOKING', label: '🔍 View Search Radar', payload: { bookingId: activeBookingContext.id } }];
          } else if (activeBookingContext.status === 'ACCEPTED') {
            botReply = `Your appointment has been accepted by ${activeBookingContext.providerName || 'your specialist'}.\n• Scheduled: Today at ${activeBookingContext.timeSlot}\n• Start OTP: ${activeBookingContext.serviceOtp || 'Check your app'}\n\nPlease share this 4-digit OTP only when the specialist arrives at your home.`;
            actions = [
              { type: 'VIEW_BOOKING', label: '📍 Track Specialist Location', payload: { bookingId: activeBookingContext.id } },
              { type: 'CALL_SUPPORT', label: '📞 Call Support', payload: { number: env.SUPPORT_PHONE_NUMBER } },
            ];
          } else if (activeBookingContext.status === 'IN_PROGRESS') {
            botReply = `Your treatment session for ${activeBookingContext.serviceName} is currently in progress with ${activeBookingContext.providerName || 'your specialist'}.`;
            actions = [{ type: 'VIEW_BOOKING', label: '📋 View Session Details', payload: { bookingId: activeBookingContext.id } }];
          } else if (activeBookingContext.status === 'PAYMENT_PENDING') {
            botReply = `Your service session has been marked as Completed by ${activeBookingContext.providerName || 'the specialist'}.\n• Booking Amount: ₹${activeBookingContext.totalAmount}\n• Status: Payment Pending.\n\nPlease complete your post-service payment.`;
            actions = [
              { type: 'PAY_NOW', label: `💳 Pay Now (₹${activeBookingContext.totalAmount})`, payload: { bookingId: activeBookingContext.id } },
              { type: 'VIEW_BOOKING', label: 'View Invoice', payload: { bookingId: activeBookingContext.id } },
            ];
          }
        } else {
          // Provider context
          botReply = `You have an active patient visit for ${activeBookingContext.patientName}.\n• Status: ${activeBookingContext.status}\n• Time: ${activeBookingContext.timeSlot}\n• Amount: ₹${activeBookingContext.totalAmount}`;
          actions = [{ type: 'VIEW_BOOKING', label: 'Open Active Duty Card', payload: { bookingId: activeBookingContext.id } }];
        }
      } else {
        botReply = 'You do not have any active appointments in progress at this moment. You can browse our services or book a new home visit anytime!';
        actions = [{ type: 'BOOK_SERVICE', label: '📅 Book a Healthcare Visit', payload: {} }];
      }
      return res.json({ success: true, reply: botReply, actions, context: activeBookingContext });
    }

    // Payment Rules & Help
    if (
      cleanMsg.includes('payment') ||
      cleanMsg.includes('pay') ||
      cleanMsg.includes('paise') ||
      cleanMsg.includes('price') ||
      cleanMsg.includes('charge') ||
      cleanMsg.includes('refund')
    ) {
      if (activeBookingContext && activeBookingContext.status === 'PAYMENT_PENDING') {
        botReply = `Your service is complete and an amount of ₹${activeBookingContext.totalAmount} is currently due. You can pay online via UPI, Cards, Netbanking, or confirm Cash payment.`;
        actions = [
          { type: 'PAY_NOW', label: `💳 Pay Now (₹${activeBookingContext.totalAmount})`, payload: { bookingId: activeBookingContext.id } },
          { type: 'VIEW_BOOKING', label: 'View Appointment', payload: { bookingId: activeBookingContext.id } },
        ];
      } else {
        botReply =
          'At Vitlojas, payment is strictly made AFTER the healthcare service is successfully completed at your doorstep! You never have to pay upfront booking charges. You can pay via UPI, Credit/Debit card, Netbanking, or Cash upon completion.';
        actions = [
          { type: 'CALL_SUPPORT', label: '📞 Payment Helpline', payload: { number: env.SUPPORT_PHONE_NUMBER } },
          { type: 'CREATE_TICKET', label: '📝 Payment Dispute Ticket', payload: { category: 'PAYMENT_ISSUE' } },
        ];
      }
      return res.json({ success: true, reply: botReply, actions, context: activeBookingContext });
    }

    // OTP Policy & Help
    if (cleanMsg.includes('otp') || cleanMsg.includes('start code') || cleanMsg.includes('verification code')) {
      botReply =
        'Vitlojas uses a Single 4-Digit Start OTP:\n1. When the verified specialist reaches your doorstep, you share your 4-digit OTP shown in your app.\n2. The specialist enters it to begin treatment.\n3. Upon completion, the specialist simply uses "Slide to Complete". There is NO second completion OTP.';
      if (activeBookingContext && activeBookingContext.status === 'ACCEPTED' && activeBookingContext.serviceOtp) {
        botReply += `\n\nYour active appointment start OTP is: **${activeBookingContext.serviceOtp}**`;
      }
      actions = [{ type: 'VIEW_BOOKING', label: 'View Active Appointment', payload: {} }];
      return res.json({ success: true, reply: botReply, actions, context: activeBookingContext });
    }

    // Cancellation Policy & Help
    if (cleanMsg.includes('cancel') || cleanMsg.includes('cancellation') || cleanMsg.includes('cancel booking')) {
      botReply =
        'Cancellation Policy:\n• You can cancel your visit anytime BEFORE a specialist accepts without any fee.\n• If cancelled after specialist acceptance or while en route, a minimal nominal cancellation fee may apply.\n• To cancel, open your active booking card and tap "Cancel Visit".';
      actions = [
        { type: 'VIEW_BOOKING', label: 'Open Booking to Cancel', payload: {} },
        { type: 'CALL_SUPPORT', label: '📞 Help with Cancellation', payload: { number: env.SUPPORT_PHONE_NUMBER } },
      ];
      return res.json({ success: true, reply: botReply, actions, context: activeBookingContext });
    }

    // Services & Home Visit Info
    if (
      cleanMsg.includes('physio') ||
      cleanMsg.includes('therapy') ||
      cleanMsg.includes('occupational') ||
      cleanMsg.includes('elder care') ||
      cleanMsg.includes('adult care') ||
      cleanMsg.includes('lab') ||
      cleanMsg.includes('service')
    ) {
      botReply =
        'Vitlojas delivers verified specialized healthcare directly to your home:\n• Home Physiotherapy (Pain relief, post-surgery rehabilitation, stroke recovery)\n• Occupational Therapy (Sensory, motor function & daily living training)\n• Elder Care (Senior care assistance, geriatric nursing, vital checks)\n• Lab Tests (Doorstep sample collection with certified lab reports)';
      actions = [{ type: 'BOOK_SERVICE', label: '📅 Book Home Visit', payload: {} }];
      return res.json({ success: true, reply: botReply, actions, context: activeBookingContext });
    }

    // Human Support Escalation
    if (
      cleanMsg.includes('human') ||
      cleanMsg.includes('agent') ||
      cleanMsg.includes('executive') ||
      cleanMsg.includes('call support') ||
      cleanMsg.includes('support team') ||
      cleanMsg.includes('help desk')
    ) {
      botReply =
        'Our human support team is available 24/7. You can dial our support helpline directly or submit a support ticket for immediate follow-up.';
      actions = [
        { type: 'CALL_SUPPORT', label: '📞 Call Support Team', payload: { number: env.SUPPORT_PHONE_NUMBER } },
        { type: 'CREATE_TICKET', label: '📝 Create Support Ticket', payload: {} },
      ];
      return res.json({ success: true, reply: botReply, actions, context: activeBookingContext });
    }

    // Default Fallback
    botReply =
      'I am Vitlojas Assistant. I can help with booking home visits, active appointment status, payments, OTP verification, and provider complaints.\n\nWould you like to speak directly with our support team?';
    actions = [
      { type: 'CALL_SUPPORT', label: '📞 Call Support Now', payload: { number: env.SUPPORT_PHONE_NUMBER } },
      { type: 'CREATE_TICKET', label: '📝 Submit Support Request', payload: {} },
    ];

    return res.json({
      success: true,
      reply: botReply,
      actions,
      context: activeBookingContext,
    });
  } catch (error) {
    next(error);
  }
};

// 7. Admin: List All Complaints & Support Tickets with Filtering
export const getAdminComplaints = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const {
      status,
      priority,
      category,
      type,
      search,
      page = 1,
      limit = 20,
    } = req.query;

    const query: any = {};

    if (status && status !== 'ALL') {
      query.status = status;
    }
    if (priority && priority !== 'ALL') {
      query.priority = priority;
    }
    if (category && category !== 'ALL') {
      query.category = category;
    }
    if (type && type !== 'ALL') {
      query.type = type;
    }
    if (search) {
      const q = String(search).trim();
      query.$or = [
        { complaintNumber: { $regex: q, $options: 'i' } },
        { reporterCarePulseId: { $regex: q, $options: 'i' } },
        { reportedUserCarePulseId: { $regex: q, $options: 'i' } },
        { subject: { $regex: q, $options: 'i' } },
        { description: { $regex: q, $options: 'i' } },
        { category: { $regex: q, $options: 'i' } },
      ];
    }

    const pageNum = Math.max(1, Number(page));
    const limitNum = Math.min(100, Math.max(1, Number(limit)));
    const skip = (pageNum - 1) * limitNum;

    const [complaints, total, openCount, investigatingCount, resolvedCount, criticalSafetyCount] =
      await Promise.all([
        Complaint.find(query)
          .populate('reporterId', 'fullName email phone role carePulseId')
          .populate('reportedUserId', 'fullName email phone role carePulseId')
          .populate('bookingId', 'bookingNumber bookingDate serviceMode status pricing customerCarePulseId providerCarePulseId')
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limitNum)
          .lean(),
        Complaint.countDocuments(query),
        Complaint.countDocuments({ status: ComplaintStatus.OPEN }),
        Complaint.countDocuments({ status: ComplaintStatus.INVESTIGATING }),
        Complaint.countDocuments({ status: ComplaintStatus.RESOLVED }),
        Complaint.countDocuments({ priority: ComplaintPriority.CRITICAL }),
      ]);

    return res.json({
      success: true,
      meta: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum),
      },
      kpis: {
        totalAll: total,
        open: openCount,
        investigating: investigatingCount,
        resolved: resolvedCount,
        criticalSafety: criticalSafetyCount,
      },
      complaints,
    });
  } catch (error) {
    next(error);
  }
};

// 8. Admin: Update Complaint Status, Priority & Add Notes
export const updateAdminComplaint = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const adminId = req.user!.id;
    const { status, priority, adminNotes, resolutionNotes } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: 'Invalid complaint ID' });
    }

    const complaint = await Complaint.findById(id);
    if (!complaint) {
      return res.status(404).json({ success: false, message: 'Complaint not found.' });
    }

    if (status && Object.values(ComplaintStatus).includes(status)) {
      complaint.status = status;
      if (status === ComplaintStatus.RESOLVED || status === ComplaintStatus.REJECTED) {
        complaint.resolvedAt = new Date();
        complaint.resolvedBy = adminId as any;
      }
    }

    if (priority && Object.values(ComplaintPriority).includes(priority)) {
      complaint.priority = priority;
    }

    if (adminNotes !== undefined) {
      complaint.adminNotes = adminNotes;
    }

    if (resolutionNotes !== undefined) {
      complaint.resolutionNotes = resolutionNotes;
    }

    await complaint.save();

    // Notify the reporter regarding status update
    await Notification.create({
      userId: complaint.reporterId,
      title: `Complaint #${complaint.complaintNumber} Status Updated`,
      message: `Your complaint is now ${complaint.status.replace('_', ' ')}.${resolutionNotes ? ` Resolution: ${resolutionNotes}` : ''}`,
      type: 'BOOKING_UPDATE',
      data: { complaintId: complaint._id, status: complaint.status },
    }).catch(() => {});

    return res.json({
      success: true,
      message: 'Complaint updated successfully.',
      complaint,
    });
  } catch (error) {
    next(error);
  }
};
