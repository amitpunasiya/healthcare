import { PrismaClient } from '@prisma/client';
import { writeOutboxEvent } from '@vitlojas/shared-messaging';
import { NextFunction, Response } from 'express';
import { DirectoryAuthRequest } from '../middlewares/contextAuth';

export class CustomerDirectoryController {
  constructor(private readonly prisma: PrismaClient) {}

  getCustomerProfile = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const [profile, userRef] = await Promise.all([
        this.prisma.customerProfile.findUnique({
          where: { userId },
          include: { addresses: true },
        }),
        this.prisma.directoryUserRef.findUnique({ where: { userId } }),
      ]);

      const formattedProfile = profile
        ? {
            id: profile.id,
            _id: profile.id,
            userId: profile.userId,
            fullName: profile.fullName,
            gender: profile.gender,
            dob: profile.dob,
            photo: profile.photo,
            emergencyContact: profile.emergencyContact,
            emergencyContactDetails: {
              name: profile.emergencyContactName || '',
              relation: profile.emergencyContactRel || '',
              phone: profile.emergencyContactPhone || '',
            },
            addresses: profile.addresses.map((a) => ({ ...a, _id: a.id })),
            createdAt: profile.createdAt,
            updatedAt: profile.updatedAt,
          }
        : null;

      return res.json({
        success: true,
        profile: formattedProfile,
        user: userRef
          ? {
              id: userRef.userId,
              _id: userRef.userId,
              carePulseId: userRef.carePulseId,
              email: userRef.email,
              phone: userRef.phone,
              role: userRef.role,
              verificationStatus: userRef.verificationStatus,
              rejectionReason: userRef.rejectionReason,
              createdAt: userRef.createdAt,
              fullName: profile?.fullName || 'Customer',
              photo: profile?.photo || null,
            }
          : {
              id: userId,
              _id: userId,
              role: req.user!.role,
              email: req.user!.email,
              fullName: profile?.fullName || 'Customer',
              photo: profile?.photo || null,
            },
      });
    } catch (err) {
      return next(err);
    }
  };

  updateCustomerProfile = async (req: DirectoryAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const { fullName, gender, dob, emergencyContact, emergencyContactDetails, photo, addresses } = req.body || {};

      const updated = await this.prisma.$transaction(async (tx) => {
        const existing = await tx.customerProfile.findUnique({ where: { userId } });

        const profile = await tx.customerProfile.upsert({
          where: { userId },
          create: {
            userId,
            fullName: fullName && String(fullName).trim() ? String(fullName).trim() : 'Customer',
            gender: gender !== undefined ? String(gender).trim() : null,
            dob: dob !== undefined ? String(dob).trim() : null,
            photo: photo !== undefined ? photo : null,
            emergencyContact: emergencyContact !== undefined ? String(emergencyContact).trim() : null,
            emergencyContactName: emergencyContactDetails?.name ? String(emergencyContactDetails.name).trim() : null,
            emergencyContactRel: emergencyContactDetails?.relation ? String(emergencyContactDetails.relation).trim() : null,
            emergencyContactPhone: emergencyContactDetails?.phone ? String(emergencyContactDetails.phone).trim() : null,
          },
          update: {
            fullName: fullName !== undefined && String(fullName).trim() ? String(fullName).trim() : existing?.fullName,
            gender: gender !== undefined ? String(gender).trim() : existing?.gender,
            dob: dob !== undefined ? String(dob).trim() : existing?.dob,
            photo: photo !== undefined ? photo : existing?.photo,
            emergencyContact:
              emergencyContact !== undefined ? String(emergencyContact).trim() : existing?.emergencyContact,
            emergencyContactName:
              emergencyContactDetails?.name !== undefined
                ? String(emergencyContactDetails.name).trim()
                : existing?.emergencyContactName,
            emergencyContactRel:
              emergencyContactDetails?.relation !== undefined
                ? String(emergencyContactDetails.relation).trim()
                : existing?.emergencyContactRel,
            emergencyContactPhone:
              emergencyContactDetails?.phone !== undefined
                ? String(emergencyContactDetails.phone).trim()
                : existing?.emergencyContactPhone,
          },
        });

        if (Array.isArray(addresses)) {
          await tx.customerAddress.deleteMany({ where: { customerProfileId: profile.id } });
          for (const addr of addresses) {
            if (!addr?.addressLine1 || !addr?.city || !addr?.state || !addr?.pincode) continue;
            await tx.customerAddress.create({
              data: {
                customerProfileId: profile.id,
                label: String(addr.label || 'Home'),
                addressLine1: String(addr.addressLine1),
                addressLine2: addr.addressLine2 ? String(addr.addressLine2) : null,
                city: String(addr.city),
                state: String(addr.state),
                pincode: String(addr.pincode),
                landmark: addr.landmark ? String(addr.landmark) : null,
                isDefault: Boolean(addr.isDefault),
              },
            });
          }
        }

        const loaded = await tx.customerProfile.findUniqueOrThrow({
          where: { id: profile.id },
          include: { addresses: true },
        });

        await writeOutboxEvent(tx, {
          eventType: 'directory.customer.updated',
          aggregateId: userId,
          payload: { userId, customerProfileId: loaded.id, fullName: loaded.fullName },
        });

        return loaded;
      });

      const userRef = await this.prisma.directoryUserRef.findUnique({ where: { userId } });

      return res.json({
        success: true,
        message: 'Profile updated successfully',
        user: {
          id: userId,
          _id: userId,
          carePulseId: userRef?.carePulseId || req.user?.carePulseId,
          email: userRef?.email || req.user?.email,
          phone: userRef?.phone,
          role: userRef?.role || req.user!.role,
          fullName: updated.fullName,
          photo: updated.photo || null,
          verificationStatus: userRef?.verificationStatus || 'NOT_REQUIRED',
          rejectionReason: userRef?.rejectionReason || null,
          createdAt: userRef?.createdAt || updated.createdAt,
          profile: {
            ...updated,
            _id: updated.id,
            addresses: updated.addresses.map((a) => ({ ...a, _id: a.id })),
          },
        },
      });
    } catch (err) {
      return next(err);
    }
  };
}
