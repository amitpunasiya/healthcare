import { Response, NextFunction } from 'express';
import DiagnosticEmployee from '../models/DiagnosticEmployee';
import LabProfile from '../models/LabProfile';
import Booking from '../models/Booking';
import DocumentModel from '../models/Document';
import Notification from '../models/Notification';
import { BookingStatus } from '../constants/enums';
import { sendPushNotificationToUsers } from '../services/pushNotificationService';
import { getSocketIO } from '../services/socketService';
import { resolveProviderPhotoUrl } from '../utils/photoUtils';

const ensureEligibleForBookingAction = (employee: any): { ok: boolean; message?: string } => {
  if (!employee.isActive || employee.isSuspended) {
    return {
      ok: false,
      message: 'Your Lab Employee account is currently inactive or suspended. Booking actions are restricted.',
    };
  }
  if (employee.verificationStatus !== 'VERIFIED') {
    return {
      ok: false,
      message: `Your account verification status is '${employee.verificationStatus}'. Only Admin-verified employees can accept or complete blood sample collections.`,
    };
  }
  return { ok: true };
};

// GET /api/v1/employee/profile
export const getEmployeeProfile = async (req: any, res: Response, next: NextFunction) => {
  try {
    const userId = req.user.id;
    const employee = await DiagnosticEmployee.findOne({ userId })
      .populate('labId', 'labName ownerFullName contactPerson phone city state')
      .populate('dmltCertDocId', 'originalName mimeType status uploadedAt rejectionReason documentType')
      .populate('qualificationDocId', 'originalName mimeType status uploadedAt rejectionReason documentType')
      .populate('idProofDocId', 'originalName mimeType status uploadedAt rejectionReason documentType');

    if (!employee) {
      return res.status(403).json({ success: false, message: 'Lab employee record not found' });
    }

    const lab: any = employee.labId || (await LabProfile.findById(employee.labId).lean());

    const docIds = [
      employee.dmltCertDocId && ((employee.dmltCertDocId as any)._id || employee.dmltCertDocId),
      employee.qualificationDocId && ((employee.qualificationDocId as any)._id || employee.qualificationDocId),
      employee.idProofDocId && ((employee.idProofDocId as any)._id || employee.idProofDocId),
      ...(Array.isArray(employee.otherDocIds) ? employee.otherDocIds : []),
    ].filter(Boolean);

    const docs = await DocumentModel.find({
      $or: [{ userId }, ...(docIds.length > 0 ? [{ _id: { $in: docIds } }] : [])],
      documentType: { $nin: ['PROFILE_PHOTO', 'SELFIE', 'TEAM_PHOTO'] },
    })
      .sort({ uploadedAt: -1 })
      .lean();

    const resolvedPhoto = resolveProviderPhotoUrl(employee) || employee.photo;

    return res.json({
      success: true,
      employee: {
        _id: employee._id,
        employeeId: employee.employeeId,
        fullName: employee.fullName,
        photo: resolvedPhoto,
        phone: employee.phone,
        email: employee.email || '',
        dob: employee.dob || '',
        gender: employee.gender || 'OTHER',
        professionalCategory: employee.professionalCategory || 'Phlebotomist',
        qualification: employee.qualification || 'DMLT / Certified Phlebotomist',
        experienceYears: employee.experienceYears ?? 1,
        specialization: employee.specialization || 'Home Blood Sample Collection',
        previousWorkExperience: employee.previousWorkExperience || '',
        role: employee.role,
        verificationStatus: employee.verificationStatus,
        lifecycleStage: employee.lifecycleStage,
        rejectionReason: employee.rejectionReason || null,
        isActive: employee.isActive,
        isSuspended: Boolean(employee.isSuspended),
        isAvailable: employee.isAvailable !== false,
        joiningDate: employee.joiningDate || employee.createdAt,
        rating: employee.rating ?? 4.9,
        reviewCount: employee.reviewCount ?? 0,
      },
      personalInfo: {
        fullName: employee.fullName,
        photo: resolvedPhoto,
        phone: employee.phone,
        email: employee.email || '',
        dob: employee.dob || '',
        gender: employee.gender || 'OTHER',
        employeeId: employee.employeeId,
      },
      professionalInfo: {
        professionalCategory: employee.professionalCategory || 'Phlebotomist',
        qualification: employee.qualification || 'DMLT / Certified Phlebotomist',
        experienceYears: employee.experienceYears ?? 1,
        specialization: employee.specialization || 'Home Blood Sample Collection',
        previousWorkExperience: employee.previousWorkExperience || '',
      },
      documents: docs.map((d) => ({
        docId: d._id.toString(),
        documentType: d.documentType,
        originalName: d.originalName,
        mimeType: d.mimeType,
        status: d.status,
        uploadedAt: d.uploadedAt || d.createdAt,
        rejectionReason: d.rejectionReason || null,
      })),
      employmentInfo: {
        labName: lab?.labName || 'Diagnostic Laboratory',
        labOwnerName: lab?.ownerFullName || lab?.contactPerson || 'Lab Owner',
        labCity: lab?.city || '',
        joiningDate: employee.joiningDate || employee.createdAt,
        isActive: employee.isActive,
        isSuspended: Boolean(employee.isSuspended),
        verificationStatus: employee.verificationStatus,
        lifecycleStage: employee.lifecycleStage,
      },
    });
  } catch (error) {
    next(error);
  }
};

// PUT /api/v1/employee/profile — Permits updating ONLY safe personal fields; Lab association is immutable
export const updateEmployeeProfile = async (req: any, res: Response, next: NextFunction) => {
  try {
    const userId = req.user.id;
    const employee = await DiagnosticEmployee.findOne({ userId });
    if (!employee) {
      return res.status(403).json({ success: false, message: 'Lab employee record not found' });
    }

    // Explicitly block attempts to alter lab association or verification status
    if (req.body.labId || req.body.labOwnerUserId || req.body.verificationStatus || req.body.employeeId) {
      return res.status(403).json({
        success: false,
        message: 'Employees cannot modify their laboratory association, Employee ID, or verification status.',
      });
    }

    const { fullName, email, dob, gender, isAvailable, specialization } = req.body;
    if (fullName && String(fullName).trim()) employee.fullName = String(fullName).trim();
    if (email !== undefined) employee.email = email ? String(email).trim().toLowerCase() : undefined;
    if (dob !== undefined) employee.dob = dob ? String(dob).trim() : undefined;
    if (gender && ['MALE', 'FEMALE', 'OTHER'].includes(gender)) employee.gender = gender;
    if (isAvailable !== undefined) employee.isAvailable = Boolean(isAvailable);
    if (specialization !== undefined) employee.specialization = String(specialization).trim();

    await employee.save();
    return res.json({
      success: true,
      message: 'Employee profile updated successfully.',
      employee,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/v1/employee/bookings
export const getEmployeeAssignedBookings = async (req: any, res: Response, next: NextFunction) => {
  try {
    const userId = req.user.id;
    const employee = await DiagnosticEmployee.findOne({ userId }).populate('labId', 'labName ownerFullName');
    if (!employee) {
      return res.status(403).json({ success: false, message: 'Diagnostic employee record not found' });
    }

    // STRICT DATA ISOLATION:
    // Only return bookings where assignedEmployeeId === employee._id
    // NEVER project owner revenue, platform commissions, or other staff's records
    const bookings = await Booking.find({ assignedEmployeeId: employee._id })
      .sort({ bookingDate: 1, 'timeSlot.startTime': 1 })
      .populate('serviceId', 'name durationMinutes prepInstructions')
      .select(
        '-pricing -pricingRules -platformFee -platformCommission -providerAmount -netEarning -platformPayableAmount -serviceOtp -serviceOtpHash'
      )
      .lean();

    const todayIST = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

    const todayCollections = bookings.filter((b) => b.bookingDate === todayIST && b.status !== BookingStatus.CANCELLED).length;
    const pendingCollections = bookings.filter(
      (b) => b.status === BookingStatus.ASSIGNED && b.employeeAcceptanceStatus !== 'ACCEPTED'
    ).length;
    const activeBookings = bookings.filter(
      (b) =>
        (b.status === BookingStatus.ASSIGNED && b.employeeAcceptanceStatus === 'ACCEPTED') ||
        b.status === BookingStatus.ON_THE_WAY ||
        b.status === BookingStatus.ACCEPTED ||
        b.status === BookingStatus.IN_PROGRESS
    ).length;
    const completedCollections = bookings.filter((b) =>
      [BookingStatus.SAMPLE_COLLECTED, BookingStatus.REPORTS_PENDING, BookingStatus.COMPLETED, BookingStatus.PAID].includes(b.status)
    ).length;

    const lab: any = employee.labId || {};

    return res.json({
      success: true,
      employee: {
        _id: employee._id,
        name: employee.fullName,
        fullName: employee.fullName,
        employeeId: employee.employeeId,
        photo: resolveProviderPhotoUrl(employee) || employee.photo,
        role: employee.role,
        professionalCategory: employee.professionalCategory || 'Phlebotomist',
        qualification: employee.qualification || 'DMLT / Certified Phlebotomist',
        experienceYears: employee.experienceYears ?? 1,
        labName: lab.labName || 'Diagnostic Laboratory',
        verificationStatus: employee.verificationStatus,
        lifecycleStage: employee.lifecycleStage,
        isActive: employee.isActive,
        isSuspended: Boolean(employee.isSuspended),
        rejectionReason: employee.rejectionReason || null,
      },
      summary: {
        todayCollections,
        pendingCollections,
        activeBookings,
        completedCollections,
        totalAssigned: bookings.length,
      },
      count: bookings.length,
      bookings,
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/v1/employee/bookings/:id/accept
export const acceptAssignedBooking = async (req: any, res: Response, next: NextFunction) => {
  try {
    const userId = req.user.id;
    const { id } = req.params;
    const employee = await DiagnosticEmployee.findOne({ userId }).populate('labId', 'labName userId');
    if (!employee) {
      return res.status(403).json({ success: false, message: 'Diagnostic employee record not found' });
    }

    const eligibility = ensureEligibleForBookingAction(employee);
    if (!eligibility.ok) {
      return res.status(403).json({ success: false, message: eligibility.message });
    }

    // Atomic concurrency-safe guard: only the currently assigned employee can accept when not already accepted
    const booking = await Booking.findOneAndUpdate(
      {
        _id: id,
        assignedEmployeeId: employee._id,
        status: BookingStatus.ASSIGNED,
        employeeAcceptanceStatus: { $ne: 'ACCEPTED' },
      },
      {
        $set: {
          employeeAcceptanceStatus: 'ACCEPTED',
          sampleCollectionStatus: 'ACCEPTED',
        },
        $push: {
          statusHistory: {
            status: BookingStatus.ASSIGNED,
            changedBy: userId,
            timestamp: new Date(),
            notes: `Assignment accepted by ${employee.fullName} (${employee.employeeId})`,
          },
          assignmentHistory: {
            employeeId: employee._id,
            employeeCode: employee.employeeId,
            employeeName: employee.fullName,
            action: 'ACCEPTED',
            actorUserId: userId,
            timestamp: new Date(),
          },
        },
      },
      { new: true }
    );

    if (!booking) {
      return res.status(409).json({
        success: false,
        message: 'Booking could not be accepted. It may have already been accepted, reassigned, or cancelled.',
      });
    }

    const lab: any = employee.labId || {};
    const ownerUserId = employee.labOwnerUserId || lab.userId;

    try {
      if (ownerUserId) {
        await Notification.create({
          userId: ownerUserId,
          type: 'EMPLOYEE_ACCEPTED_BOOKING',
          title: 'Assignment Accepted',
          message: `${employee.fullName} (${employee.employeeId}) accepted blood sample booking #${booking.bookingNumber}.`,
          relatedBookingId: booking._id,
        });
      }
      const io = getSocketIO();
      if (io) {
        io.emit(`booking:${booking._id}:status`, {
          status: booking.status,
          employeeAcceptanceStatus: 'ACCEPTED',
          assignedProfessional: booking.assignedProfessional,
        });
      }
    } catch (_) {}

    return res.json({
      success: true,
      message: `Booking #${booking.bookingNumber} accepted successfully.`,
      booking: {
        _id: booking._id,
        bookingNumber: booking.bookingNumber,
        status: booking.status,
        employeeAcceptanceStatus: booking.employeeAcceptanceStatus,
      },
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/v1/employee/bookings/:id/reject
export const rejectAssignedBooking = async (req: any, res: Response, next: NextFunction) => {
  try {
    const userId = req.user.id;
    const { id } = req.params;
    const { reason } = req.body;

    if (!reason || !String(reason).trim()) {
      return res.status(400).json({ success: false, message: 'A rejection reason is mandatory.' });
    }

    const employee = await DiagnosticEmployee.findOne({ userId }).populate('labId', 'labName userId');
    if (!employee) {
      return res.status(403).json({ success: false, message: 'Diagnostic employee record not found' });
    }

    const cleanReason = String(reason).trim();

    const booking = await Booking.findOneAndUpdate(
      {
        _id: id,
        assignedEmployeeId: employee._id,
        status: { $in: [BookingStatus.ASSIGNED, BookingStatus.ON_THE_WAY] },
      },
      {
        $unset: {
          assignedEmployeeId: '',
          assignedEmployeeDetails: '',
          assignedProfessional: '',
        },
        $set: {
          status: BookingStatus.PENDING,
          sampleCollectionStatus: 'PENDING_REASSIGNMENT',
          employeeAcceptanceStatus: 'REJECTED',
        },
        $push: {
          statusHistory: {
            status: BookingStatus.PENDING,
            changedBy: userId,
            timestamp: new Date(),
            notes: `Assignment rejected by ${employee.fullName} (${employee.employeeId}): ${cleanReason}`,
          },
          assignmentHistory: {
            employeeId: employee._id,
            employeeCode: employee.employeeId,
            employeeName: employee.fullName,
            action: 'REJECTED',
            actorUserId: userId,
            reason: cleanReason,
            timestamp: new Date(),
          },
        },
      },
      { new: true }
    );

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: 'Assigned booking not found or can no longer be rejected.',
      });
    }

    const lab: any = employee.labId || {};
    const ownerUserId = employee.labOwnerUserId || lab.userId;

    try {
      if (ownerUserId) {
        await Notification.create({
          userId: ownerUserId,
          type: 'EMPLOYEE_REJECTED_BOOKING',
          title: 'Assignment Rejected — Reassignment Needed',
          message: `${employee.fullName} (${employee.employeeId}) rejected booking #${booking.bookingNumber}. Reason: ${cleanReason}`,
          relatedBookingId: booking._id,
        });
        await sendPushNotificationToUsers({
          userIds: [ownerUserId.toString()],
          title: 'Phlebotomist Rejected Assignment',
          body: `${employee.fullName} rejected #${booking.bookingNumber}: ${cleanReason}`,
          data: { bookingId: booking._id.toString(), type: 'EMPLOYEE_REJECTED_BOOKING' },
        });
      }
      const io = getSocketIO();
      if (io) {
        io.emit(`booking:${booking._id}:status`, {
          status: BookingStatus.PENDING,
          employeeAcceptanceStatus: 'REJECTED',
        });
      }
    } catch (_) {}

    return res.json({
      success: true,
      message: 'Assignment rejected and Lab Owner notified for reassignment.',
      bookingId: booking._id,
      status: booking.status,
    });
  } catch (error) {
    next(error);
  }
};

// PUT / PATCH /api/v1/employee/bookings/:id/status
export const updateSampleCollectionStatus = async (req: any, res: Response, next: NextFunction) => {
  try {
    const userId = req.user.id;
    const employee = await DiagnosticEmployee.findOne({ userId }).populate('labId', 'labName userId');
    if (!employee) {
      return res.status(403).json({ success: false, message: 'Diagnostic employee record not found' });
    }

    const eligibility = ensureEligibleForBookingAction(employee);
    if (!eligibility.ok) {
      return res.status(403).json({ success: false, message: eligibility.message });
    }

    const { id } = req.params;
    const { status, notes, otp } = req.body;

    const booking = await Booking.findOne({ _id: id, assignedEmployeeId: employee._id });
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Assigned booking not found' });
    }

    const validStatuses = ['ON_THE_WAY', 'SAMPLE_COLLECTED', 'REPORTS_PENDING'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status. Allowed statuses for field staff: ${validStatuses.join(', ')}`,
      });
    }

    // If marking SAMPLE_COLLECTED, verify serviceOtp if OTP was configured
    if (status === 'SAMPLE_COLLECTED' && booking.serviceOtp) {
      if (!otp || otp.toString().trim() !== booking.serviceOtp.toString().trim()) {
        return res.status(400).json({
          success: false,
          message: 'Invalid patient service OTP. Please collect the 4-digit OTP from the patient to confirm collection.',
        });
      }
    }

    booking.sampleCollectionStatus = status;
    booking.employeeAcceptanceStatus = 'ACCEPTED';
    if (status === 'ON_THE_WAY') {
      booking.status = BookingStatus.ON_THE_WAY;
    } else if (status === 'SAMPLE_COLLECTED') {
      booking.status = BookingStatus.SAMPLE_COLLECTED;
      booking.serviceCompletedAt = new Date();
      booking.assignmentHistory = booking.assignmentHistory || [];
      booking.assignmentHistory.push({
        employeeId: employee._id as any,
        employeeCode: employee.employeeId,
        employeeName: employee.fullName,
        action: 'COMPLETED',
        actorUserId: userId,
        timestamp: new Date(),
      });
    } else if (status === 'REPORTS_PENDING') {
      booking.status = BookingStatus.REPORTS_PENDING;
    }

    booking.statusHistory.push({
      status: booking.status,
      changedBy: userId,
      timestamp: new Date(),
      notes: notes || `Sample collection status updated to ${status} by ${employee.fullName} (${employee.employeeId})`,
    });

    await booking.save();

    const lab: any = employee.labId || {};
    const ownerUserId = employee.labOwnerUserId || lab.userId;

    // Notify Patient & Lab Owner
    try {
      const io = getSocketIO();
      if (io) {
        io.emit(`booking:${booking._id}:status`, {
          status: booking.status,
          sampleCollectionStatus: status,
          assignedProfessional: booking.assignedProfessional,
        });
      }

      let notifTitle = 'Phlebotomist On The Way';
      let notifBody = `Your verified phlebotomist ${employee.fullName} is on the way for blood sample collection.`;
      if (status === 'SAMPLE_COLLECTED') {
        notifTitle = 'Sample Collection Completed!';
        notifBody = `Your blood samples have been collected by ${employee.fullName} and transferred to ${lab.labName || 'the diagnostic lab'}.`;
      }

      await Notification.create({
        userId: booking.customerId,
        type: 'SAMPLE_COLLECTION_UPDATE',
        title: notifTitle,
        message: notifBody,
        relatedBookingId: booking._id,
      });

      if (status === 'SAMPLE_COLLECTED' && ownerUserId) {
        await Notification.create({
          userId: ownerUserId,
          type: 'EMPLOYEE_COMPLETED_COLLECTION',
          title: 'Sample Collection Completed',
          message: `${employee.fullName} (${employee.employeeId}) completed sample collection for booking #${booking.bookingNumber}.`,
          relatedBookingId: booking._id,
        });
      }

      await sendPushNotificationToUsers({
        userIds: [booking.customerId.toString()],
        title: notifTitle,
        body: notifBody,
        data: { bookingId: booking._id.toString(), status },
      });
    } catch (_) {
      // ignore notification errors
    }

    return res.json({
      success: true,
      message: `Collection status updated to ${status}`,
      bookingStatus: booking.status,
      sampleCollectionStatus: booking.sampleCollectionStatus,
    });
  } catch (error) {
    next(error);
  }
};
