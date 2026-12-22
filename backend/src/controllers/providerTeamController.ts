import { Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { AuthRequest } from '../middlewares/auth';
import ProviderProfile from '../models/ProviderProfile';
import ProviderTeamMember from '../models/ProviderTeamMember';
import Booking from '../models/Booking';
import DocumentModel from '../models/Document';
import Notification from '../models/Notification';
import { BookingStatus } from '../constants/enums';
import { resolveProviderPhotoUrl } from '../utils/photoUtils';
import { getSocketIO } from '../services/socketService';
import { sendPushNotificationToUsers } from '../services/pushNotificationService';

export const MAX_TEAM_MEMBERS_PER_PROVIDER = 10;

// GET /api/v1/providers/team
export const getProviderTeamMembers = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const members = await ProviderTeamMember.find({ providerUserId: userId })
      .populate('qualificationDocIds', 'originalName mimeType status uploadedAt rejectionReason')
      .populate('idProofDocId', 'originalName mimeType status uploadedAt rejectionReason')
      .sort({ createdAt: -1 });

    const enriched = members.map((m) => {
      const obj: any = m.toObject();
      obj.photo = resolveProviderPhotoUrl(obj) || obj.photo;
      return obj;
    });

    const activeCount = enriched.filter((m) => m.isActive).length;
    const verifiedCount = enriched.filter((m) => m.verificationStatus === 'VERIFIED').length;
    const pendingCount = enriched.filter((m) => m.verificationStatus === 'PENDING_VERIFICATION').length;

    return res.json({
      success: true,
      members: enriched,
      summary: {
        totalMembers: enriched.length,
        activeMembers: activeCount,
        verifiedMembers: verifiedCount,
        pendingMembers: pendingCount,
        maxLimit: MAX_TEAM_MEMBERS_PER_PROVIDER,
        canAddMore: activeCount < MAX_TEAM_MEMBERS_PER_PROVIDER,
      },
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/v1/providers/team
export const createProviderTeamMember = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const providerProfile = await ProviderProfile.findOne({ userId }).populate('category', 'name');

    // Enforce strict max 10 active team members
    const activeCount = await ProviderTeamMember.countDocuments({ providerUserId: userId, isActive: true });
    if (activeCount >= MAX_TEAM_MEMBERS_PER_PROVIDER) {
      return res.status(400).json({
        success: false,
        message: `Maximum team limit reached (${MAX_TEAM_MEMBERS_PER_PROVIDER} active healthcare professionals). Deactivate an existing member before adding a new one.`,
      });
    }

    const {
      fullName,
      phone,
      gender,
      category,
      qualification,
      experienceYears,
      specialization,
      photo,
      photoDocId,
      qualificationDocIds,
      qualificationDocId,
      idProofDocId,
      notes,
    } = req.body;

    if (!fullName || !phone || !qualification) {
      return res.status(400).json({
        success: false,
        message: 'Full name, mobile number, and professional qualification are mandatory.',
      });
    }

    const resolvedPhoto =
      (photo && String(photo).trim()) ||
      (photoDocId ? `/api/v1/documents/profile-photo/${String(photoDocId).trim()}` : '');

    if (!resolvedPhoto) {
      return res.status(400).json({
        success: false,
        message: 'An individual real profile photograph is mandatory for each team member.',
      });
    }

    // Prevent reusing the business owner's photo for every team member
    const ownerPhoto = resolveProviderPhotoUrl(providerProfile);
    if (ownerPhoto && resolvedPhoto === ownerPhoto) {
      return res.status(400).json({
        success: false,
        message: 'Each team member must have their own individual photograph. Do not reuse the provider owner photo.',
      });
    }

    const finalQualDocIds: string[] = [];
    if (Array.isArray(qualificationDocIds)) {
      qualificationDocIds.filter(Boolean).forEach((id: any) => finalQualDocIds.push(String(id)));
    }
    if (qualificationDocId && !finalQualDocIds.includes(String(qualificationDocId))) {
      finalQualDocIds.push(String(qualificationDocId));
    }

    const defaultCategory = (providerProfile?.category as any)?.name || 'Healthcare Specialist';

    const member = await ProviderTeamMember.create({
      providerUserId: userId,
      providerProfileId: providerProfile?._id,
      fullName: String(fullName).trim(),
      phone: String(phone).trim(),
      gender: gender || 'OTHER',
      category: (category && String(category).trim()) || defaultCategory,
      qualification: String(qualification).trim(),
      experienceYears: experienceYears != null ? Math.max(0, Number(experienceYears)) : 0,
      specialization: specialization ? String(specialization).trim() : '',
      photo: resolvedPhoto,
      photoDocId: photoDocId || undefined,
      qualificationDocIds: finalQualDocIds,
      idProofDocId: idProofDocId || undefined,
      verificationStatus: 'PENDING_VERIFICATION',
      isActive: true,
      notes: notes ? String(notes).trim() : undefined,
    });

    // Associate all uploaded team member documents with the provider userId for secure owner + admin preview
    const docIdsToLink = [photoDocId, idProofDocId, ...finalQualDocIds].filter(Boolean);
    if (docIdsToLink.length > 0) {
      await DocumentModel.updateMany({ _id: { $in: docIdsToLink } }, { $set: { userId } }).catch(() => {});
    }

    return res.status(201).json({
      success: true,
      message: `${member.fullName} added to your team and submitted for Admin Verification.`,
      member,
    });
  } catch (error) {
    next(error);
  }
};

// PUT /api/v1/providers/team/:memberId
export const updateProviderTeamMember = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const { memberId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(memberId)) {
      return res.status(400).json({ success: false, message: 'Invalid team member ID' });
    }

    const member = await ProviderTeamMember.findOne({ _id: memberId, providerUserId: userId });
    if (!member) {
      return res.status(404).json({ success: false, message: 'Team member not found' });
    }

    const {
      fullName,
      phone,
      gender,
      category,
      qualification,
      experienceYears,
      specialization,
      photo,
      photoDocId,
      qualificationDocIds,
      idProofDocId,
      notes,
    } = req.body;

    if (fullName) member.fullName = String(fullName).trim();
    if (phone) member.phone = String(phone).trim();
    if (gender) member.gender = gender;
    if (category) member.category = String(category).trim();
    if (qualification) member.qualification = String(qualification).trim();
    if (experienceYears != null) member.experienceYears = Math.max(0, Number(experienceYears));
    if (specialization !== undefined) member.specialization = String(specialization).trim();
    if (photoDocId) {
      member.photoDocId = new mongoose.Types.ObjectId(photoDocId);
      member.photo = `/api/v1/documents/profile-photo/${String(photoDocId).trim()}`;
      await DocumentModel.updateOne({ _id: photoDocId }, { $set: { userId } }).catch(() => {});
    } else if (photo && String(photo).trim()) {
      member.photo = String(photo).trim();
    }
    if (Array.isArray(qualificationDocIds)) {
      member.qualificationDocIds = qualificationDocIds.filter(Boolean).map((id: string) => new mongoose.Types.ObjectId(id));
      member.verificationStatus = 'PENDING_VERIFICATION';
      member.rejectionReason = undefined;
    }
    if (idProofDocId) {
      member.idProofDocId = new mongoose.Types.ObjectId(idProofDocId);
      member.verificationStatus = 'PENDING_VERIFICATION';
      member.rejectionReason = undefined;
    }
    if (notes !== undefined) member.notes = String(notes).trim();

    await member.save();
    return res.json({ success: true, message: 'Team member updated successfully', member });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/v1/providers/team/:memberId/status
export const toggleProviderTeamMemberStatus = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const { memberId } = req.params;
    const { isActive } = req.body;

    const member = await ProviderTeamMember.findOne({ _id: memberId, providerUserId: userId });
    if (!member) {
      return res.status(404).json({ success: false, message: 'Team member not found' });
    }

    if (isActive === true && !member.isActive) {
      const activeCount = await ProviderTeamMember.countDocuments({ providerUserId: userId, isActive: true });
      if (activeCount >= MAX_TEAM_MEMBERS_PER_PROVIDER) {
        return res.status(400).json({
          success: false,
          message: `Cannot activate: Maximum ${MAX_TEAM_MEMBERS_PER_PROVIDER} active team members allowed.`,
        });
      }
    }

    member.isActive = Boolean(isActive);
    await member.save();
    return res.json({
      success: true,
      message: `Team member ${member.isActive ? 'activated' : 'deactivated'} successfully`,
      member,
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/v1/bookings/:id/assign-team-member
// Allows Provider to assign a VERIFIED team member (or 'SELF') to an accepted booking and notifies the patient
export const assignTeamMemberToBooking = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user!.id;
    const { id } = req.params;
    const { teamMemberId } = req.body; // Pass 'SELF' or null to assign the provider themselves

    const booking = await Booking.findOne({
      _id: id,
      $or: [{ providerId: userId }, { assignedProviderId: userId }],
    });

    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found or not assigned to your account' });
    }

    const nonAssignableStatuses = [
      BookingStatus.COMPLETED,
      BookingStatus.PAID,
      BookingStatus.CANCELLED,
      BookingStatus.REJECTED,
    ];
    if (nonAssignableStatuses.includes(booking.status)) {
      return res.status(400).json({
        success: false,
        message: `Cannot change assigned professional when booking is '${booking.status}'.`,
      });
    }

    const previousName = booking.assignedProfessional?.fullName || null;
    const previousId = booking.assignedProfessional?.professionalId || null;

    let assignedProfessional: any;
    let newTeamMemberObjectId: mongoose.Types.ObjectId | undefined = undefined;

    if (!teamMemberId || teamMemberId === 'SELF') {
      const provProfile = await ProviderProfile.findOne({ userId }).populate('category', 'name');
      if (!provProfile) {
        return res.status(404).json({ success: false, message: 'Provider profile not found' });
      }
      const ownPhoto = resolveProviderPhotoUrl(provProfile) || undefined;
      assignedProfessional = {
        source: 'INDIVIDUAL_PROVIDER',
        professionalId: userId,
        fullName: provProfile.fullName,
        photo: ownPhoto,
        category: (provProfile.category as any)?.name || 'Healthcare Specialist',
        qualification: provProfile.qualification,
        experienceYears: provProfile.experienceYears || 0,
        specialization: (provProfile.category as any)?.name || 'Home Visit Specialist',
        isVerified: true,
        rating: provProfile.rating ?? 5.0,
        reviewCount: provProfile.reviewCount ?? 0,
        assignedAt: new Date(),
      };
      booking.providerPhotoSnapshot = ownPhoto;
    } else {
      if (!mongoose.Types.ObjectId.isValid(teamMemberId)) {
        return res.status(400).json({ success: false, message: 'Invalid teamMemberId' });
      }

      const member = await ProviderTeamMember.findOne({
        _id: teamMemberId,
        providerUserId: userId,
        isActive: true,
      });

      if (!member) {
        return res.status(404).json({ success: false, message: 'Active team member not found in your organization' });
      }

      if (member.verificationStatus !== 'VERIFIED') {
        return res.status(400).json({
          success: false,
          message: `Cannot assign ${member.fullName}: Verification status is '${member.verificationStatus}'. Unverified staff cannot be assigned to patient bookings.`,
        });
      }

      const memberPhoto = resolveProviderPhotoUrl(member) || member.photo;
      newTeamMemberObjectId = member._id as mongoose.Types.ObjectId;
      assignedProfessional = {
        source: 'PROVIDER_TEAM_MEMBER',
        professionalId: member._id.toString(),
        fullName: member.fullName,
        photo: memberPhoto,
        category: member.category,
        qualification: member.qualification,
        experienceYears: member.experienceYears || 0,
        specialization: member.specialization || member.category,
        phone: member.phone,
        isVerified: true,
        rating: member.rating ?? 4.9,
        reviewCount: member.reviewCount ?? 0,
        assignedAt: new Date(),
      };
      booking.providerPhotoSnapshot = memberPhoto;
    }

    const isChange = Boolean(previousId && previousId !== assignedProfessional.professionalId);

    booking.assignedTeamMemberId = newTeamMemberObjectId;
    booking.assignedProfessional = assignedProfessional;
    booking.statusHistory.push({
      status: booking.status,
      changedBy: new mongoose.Types.ObjectId(userId),
      timestamp: new Date(),
      notes: isChange
        ? `Assigned professional changed from ${previousName || 'previous specialist'} to ${assignedProfessional.fullName} (${assignedProfessional.qualification || assignedProfessional.category})`
        : `Assigned ${assignedProfessional.fullName} (${assignedProfessional.qualification || assignedProfessional.category}) to patient home visit`,
    });
    await booking.save();

    // Notify patient whenever assigned professional is set or changed
    const notifTitle = isChange ? 'Assigned Specialist Updated' : 'Specialist Assigned to Your Home Visit';
    const notifBody = isChange
      ? `Your visiting specialist has been updated to ${assignedProfessional.fullName} (${assignedProfessional.qualification || assignedProfessional.category}). View their verified profile in your booking.`
      : `${assignedProfessional.fullName} (${assignedProfessional.qualification || assignedProfessional.category}) has been assigned to your home visit.`;

    try {
      await Notification.create({
        userId: booking.customerId,
        type: 'BOOKING_ASSIGNED',
        title: notifTitle,
        message: notifBody,
        relatedBookingId: booking._id,
      });

      const io = getSocketIO();
      if (io) {
        io.emit(`booking:${booking._id}:status`, {
          status: booking.status,
          assignedProfessional,
          isProfessionalChanged: isChange,
        });
      }

      await sendPushNotificationToUsers({
        userIds: [booking.customerId.toString()],
        title: notifTitle,
        body: notifBody,
        data: {
          bookingId: booking._id.toString(),
          type: isChange ? 'PROFESSIONAL_REASSIGNED' : 'PROFESSIONAL_ASSIGNED',
        },
      });
    } catch (_) {
      // non-blocking notification error
    }

    return res.json({
      success: true,
      message: isChange
        ? `Booking updated to ${assignedProfessional.fullName} and patient has been notified.`
        : `${assignedProfessional.fullName} assigned to your booking.`,
      booking,
      assignedProfessional,
      isChange,
    });
  } catch (error) {
    next(error);
  }
};
