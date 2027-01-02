import { CourseStatus, ExperienceType, GenderType, PrismaClient } from '@prisma/client';
import { DomainEventEnvelope, RabbitMqClient, RedisIdempotencyStore } from '@vitlojas/shared-messaging';
import { createClient, RedisClientType } from 'redis';
import { directoryConfig } from '../config';
import {
  claimDocumentsInMediaService,
  fetchCatalogCategoriesMap,
  UUID_REGEX,
} from '../utils/directoryUtils';

export class IdentitySyncService {
  private redisClient: RedisClientType | null = null;
  private redisConnected = false;
  private idempotencyStore: RedisIdempotencyStore | null = null;

  constructor(
    private readonly prisma: PrismaClient,
    private readonly redisUrl = directoryConfig.redisUrl
  ) {
    if (redisUrl) {
      this.redisClient = createClient({
        url: redisUrl,
        socket: { reconnectStrategy: (r) => (r > 2 ? false : 200) },
      });
      this.redisClient.on('error', () => {
        this.redisConnected = false;
      });
      this.redisClient.on('ready', () => {
        this.redisConnected = true;
      });
      this.idempotencyStore = new RedisIdempotencyStore(this.redisClient as any, 'vitlojas:idemp:directory');
    }
  }

  async connectRedis(): Promise<void> {
    if (!this.redisClient || this.redisConnected) return;
    try {
      await this.redisClient.connect();
      this.redisConnected = true;
    } catch {
      this.redisConnected = false;
    }
  }

  async disconnectRedis(): Promise<void> {
    if (!this.redisClient) return;
    try {
      if (this.redisConnected) await this.redisClient.quit();
    } catch {
      // swallow on shutdown
    }
    this.redisConnected = false;
  }

  async pingRedis(): Promise<boolean> {
    if (!this.redisClient || !this.redisConnected) return false;
    try {
      return (await this.redisClient.ping()) === 'PONG';
    } catch {
      return false;
    }
  }

  /**
   * Handles incoming Identity domain events idempotently into db_directory.
   */
  async handleIdentityEvent(event: DomainEventEnvelope<any>): Promise<{ processed: boolean; duplicate?: boolean }> {
    const scope = 'directory-sync';
    const key = event.eventId;
    if (this.redisConnected && this.idempotencyStore) {
      const claim = await this.idempotencyStore.claim(scope, key);
      if (claim === 'duplicate') {
        return { processed: false, duplicate: true };
      }
    }

    try {
      const p = event.payload || {};
      switch (event.eventType) {
        case 'identity.user.registered': {
          const userId = String(p.userId || event.aggregateId);
          if (!UUID_REGEX.test(userId)) break;

          const prof = p.profilePayload || {};
          const role = String(p.role || '').toUpperCase();
          const asUuid = (v: unknown): string | null =>
            typeof v === 'string' && UUID_REGEX.test(v.trim()) ? v.trim() : null;

          let resolvedProviderCategoryId = asUuid(prof.categoryId) || asUuid(prof.category);
          if (role === 'PROVIDER' && !resolvedProviderCategoryId) {
            const catMap = await fetchCatalogCategoriesMap();
            const firstCat = catMap.values().next().value;
            if (firstCat?.id) resolvedProviderCategoryId = firstCat.id;
          }

          const claimedDocIds: string[] = [];

          await this.prisma.$transaction(async (tx) => {
            await tx.directoryUserRef.upsert({
              where: { userId },
              create: {
                userId,
                carePulseId: p.carePulseId || null,
                email: String(p.email || ''),
                phone: p.phone || null,
                role: String(p.role || 'CUSTOMER').toUpperCase(),
                verificationStatus: String(p.verificationStatus || 'PENDING_VERIFICATION'),
                isPhoneVerified: true,
                isActive: true,
                isBlocked: false,
              },
              update: {
                carePulseId: p.carePulseId || undefined,
                email: p.email ? String(p.email) : undefined,
                phone: p.phone ?? undefined,
                role: p.role ? String(p.role).toUpperCase() : undefined,
              },
            });

            if (role === 'CUSTOMER') {
              await tx.customerProfile.upsert({
                where: { userId },
                create: {
                  userId,
                  fullName: String(prof.fullName || String(p.email || 'Customer').split('@')[0]),
                  gender: prof.gender ? String(prof.gender) : null,
                  dob: prof.dob ? String(prof.dob) : null,
                },
                update: {},
              });
            } else if (role === 'PROVIDER' && resolvedProviderCategoryId) {
              const aadhaarDocId = asUuid(prof.aadhaarDocId);
              const panDocId = asUuid(prof.panDocId);
              const degreeDocId = asUuid(prof.degreeDocId);
              const studentIdDocId = asUuid(prof.studentIdDocId);
              const profilePhotoDocId = asUuid(prof.profilePhotoDocId);
              const selfieDocId = asUuid(prof.selfieDocId);
              const experienceCertDocId = asUuid(prof.experienceCertDocId);
              const labCertDocId = asUuid(prof.labCertDocId);
              const nursingDegreeDocId = asUuid(prof.nursingDetails?.degreeDocId);
              const nursingRegistrationDocId = asUuid(prof.nursingDetails?.registrationDocId);

              for (const id of [
                aadhaarDocId,
                panDocId,
                degreeDocId,
                studentIdDocId,
                profilePhotoDocId,
                selfieDocId,
                experienceCertDocId,
                labCertDocId,
                nursingDegreeDocId,
                nursingRegistrationDocId,
              ]) {
                if (id) claimedDocIds.push(id);
              }

              const workplacesCreate = Array.isArray(prof.experienceWorkplaces)
                ? prof.experienceWorkplaces
                    .filter((wp: any) => wp && String(wp.facilityName || '').trim().length > 0)
                    .map((wp: any) => {
                      const certId = asUuid(wp.certificateDocId);
                      if (certId) claimedDocIds.push(certId);
                      return {
                        facilityName: String(wp.facilityName).trim().slice(0, 200),
                        fromYear: Number(wp.fromYear) || new Date().getFullYear(),
                        toYear: Number(wp.toYear) || new Date().getFullYear(),
                        certificateDocId: certId,
                      };
                    })
                : [];

              const rawCourseStatus = String(prof.education?.courseStatus || 'COMPLETED').toUpperCase();
              const resolvedCourseStatus =
                rawCourseStatus === 'CURRENTLY_STUDYING' ? CourseStatus.CURRENTLY_STUDYING : CourseStatus.COMPLETED;

              const rawExpType = String(prof.experienceType || 'YEARS').toUpperCase();
              const resolvedExpType =
                rawExpType === 'FRESHER'
                  ? ExperienceType.FRESHER
                  : rawExpType === 'MONTHS'
                    ? ExperienceType.MONTHS
                    : ExperienceType.YEARS;

              await tx.providerProfile.upsert({
                where: { userId },
                create: {
                  userId,
                  fullName: String(prof.fullName || String(p.email || 'Provider').split('@')[0]),
                  categoryId: resolvedProviderCategoryId,
                  qualification: String(prof.qualification || 'Medical Professional'),
                  experienceYears: Number(prof.experienceYears ?? prof.experienceValue ?? 0),
                  experienceType: resolvedExpType,
                  experienceValue: Number(prof.experienceValue ?? prof.experienceYears ?? 0),
                  collegeName: prof.education?.collegeName ? String(prof.education.collegeName).trim() : null,
                  studentIdNumber: prof.education?.studentIdNumber ? String(prof.education.studentIdNumber).trim() : null,
                  courseName: prof.education?.courseName ? String(prof.education.courseName).trim() : null,
                  courseStartYear: prof.education?.startYear ? Number(prof.education.startYear) : null,
                  courseCompletionYear: prof.education?.completionYear ? Number(prof.education.completionYear) : null,
                  courseStatus: resolvedCourseStatus,
                  degreeDocId,
                  studentIdDocId,
                  profilePhotoDocId,
                  selfieDocId,
                  experienceCertDocId,
                  labCertDocId,
                  aadhaarDocId,
                  panDocId,
                  isNurse: Boolean(prof.isNurse),
                  nursingQualification: prof.nursingDetails?.qualification ? String(prof.nursingDetails.qualification).trim() : null,
                  nursingRegistrationNumber: prof.nursingDetails?.registrationNumber
                    ? String(prof.nursingDetails.registrationNumber).trim()
                    : null,
                  nursingDegreeDocId,
                  nursingRegistrationDocId,
                  gender: (['MALE', 'FEMALE', 'OTHER', 'UNDISCLOSED'].includes(String(prof.gender || '').toUpperCase())
                    ? String(prof.gender).toUpperCase()
                    : 'UNDISCLOSED') as GenderType,
                  city: prof.city ? String(prof.city) : null,
                  address: prof.address ? String(prof.address) : null,
                  chargesPerSession: Number(prof.chargesPerSession || 450),
                  homeVisitAvailable: prof.homeVisitAvailable !== undefined ? Boolean(prof.homeVisitAvailable) : true,
                  clinicVisitAvailable: prof.clinicVisitAvailable !== undefined ? Boolean(prof.clinicVisitAvailable) : false,
                  workplaceExperiences: workplacesCreate.length > 0 ? { create: workplacesCreate } : undefined,
                },
                update: {},
              });
            } else if (role === 'LAB') {
              const labCertDocId = asUuid(prof.labCertDocId);
              const ownerPhotoDocId = asUuid(prof.ownerPhotoDocId || prof.profilePhotoDocId);
              const ownerAadhaarDocId = asUuid(prof.ownerAadhaarDocId);
              const ownerPanDocId = asUuid(prof.ownerPanDocId);
              const dmltCertDocId = asUuid(prof.dmltCertDocId);
              for (const id of [labCertDocId, ownerPhotoDocId, ownerAadhaarDocId, ownerPanDocId, dmltCertDocId]) {
                if (id) claimedDocIds.push(id);
              }
              await tx.labProfile.upsert({
                where: { userId },
                create: {
                  userId,
                  labName: String(prof.labName || `${prof.fullName || 'Vitlojas'} Diagnostic Centre`),
                  labCertNumber: prof.labCertNumber ? String(prof.labCertNumber).trim() : null,
                  labCertDocId,
                  contactPerson: String(prof.contactPerson || prof.fullName || 'Lab Director'),
                  ownerFullName: prof.ownerFullName ? String(prof.ownerFullName) : String(prof.fullName || ''),
                  ownerDob: prof.ownerDob ? String(prof.ownerDob) : null,
                  ownerPhotoDocId,
                  ownerAadhaarDocId,
                  ownerPanDocId,
                  dmltQualification: prof.dmltQualification ? String(prof.dmltQualification).trim() : null,
                  dmltCertNumber: prof.dmltCertNumber ? String(prof.dmltCertNumber).trim() : null,
                  dmltCertDocId,
                  phone: String(p.phone || prof.phone || ''),
                  email: String(p.email || ''),
                  addressLine1: String(prof.addressLine1 || prof.address || 'Address Pending'),
                  city: String(prof.city || 'Indore'),
                  district: prof.district ? String(prof.district) : null,
                  state: String(prof.state || 'Madhya Pradesh'),
                  pincode: String(prof.pincode || '452001'),
                  homeCollectionFee: Number(prof.homeCollectionFee || 50),
                },
                update: {},
              });
            } else if (role === 'CLINIC') {
              const clinicPhotoDocId = asUuid(prof.profilePhotoDocId || prof.photoDocId || prof.ownerPhotoDocId);
              if (clinicPhotoDocId) claimedDocIds.push(clinicPhotoDocId);
              const initialPhotos = Array.isArray(prof.photos)
                ? prof.photos.map((x: unknown) => String(x || '').trim()).filter(Boolean)
                : clinicPhotoDocId
                ? [`/api/v1/documents/profile-photo/${clinicPhotoDocId}`]
                : typeof prof.photo === 'string' && prof.photo.trim()
                ? [prof.photo.trim()]
                : [];
              await tx.clinicProfile.upsert({
                where: { userId },
                create: {
                  userId,
                  clinicName: String(prof.clinicName || `${prof.fullName || 'Vitlojas'} Clinic`),
                  ownerContactPerson: String(prof.contactPerson || prof.fullName || 'Clinic Director'),
                  phone: String(p.phone || ''),
                  email: String(p.email || ''),
                  addressLine1: String(prof.addressLine1 || prof.address || 'Address Pending'),
                  city: String(prof.city || 'Indore'),
                  state: String(prof.state || 'Madhya Pradesh'),
                  pincode: String(prof.pincode || '452001'),
                  photos: initialPhotos,
                },
                update: {},
              });
            }
          });

          if (claimedDocIds.length > 0) {
            await claimDocumentsInMediaService(userId, claimedDocIds);
          }
          break;
        }
        case 'identity.user.phone_changed': {
          const userId = String(p.userId || event.aggregateId);
          if (UUID_REGEX.test(userId) && p.phone) {
            await this.prisma.directoryUserRef.updateMany({
              where: { userId },
              data: { phone: String(p.phone), isPhoneVerified: true },
            });
          }
          break;
        }
        case 'identity.user.verification_updated': {
          const userId = String(p.userId || event.aggregateId);
          if (UUID_REGEX.test(userId) && p.status) {
            const updated = await this.prisma.directoryUserRef.updateMany({
              where: { userId },
              data: {
                verificationStatus: String(p.status),
                ...(p.rejectionReason !== undefined ? { rejectionReason: p.rejectionReason } : {}),
              },
            });
            if (updated.count === 0) {
              throw new Error(`Directory user reference missing for verification update: ${userId}`);
            }
          }
          break;
        }
        case 'identity.user.blocked': {
          const userId = String(p.userId || event.aggregateId);
          if (UUID_REGEX.test(userId)) {
            await this.prisma.directoryUserRef.updateMany({
              where: { userId },
              data: {
                isBlocked: true,
                blockedReason: String(p.reason || 'Blocked by administrator'),
                blockedAt: new Date(),
              },
            });
          }
          break;
        }
        case 'identity.user.unblocked': {
          const userId = String(p.userId || event.aggregateId);
          if (UUID_REGEX.test(userId)) {
            await this.prisma.directoryUserRef.updateMany({
              where: { userId },
              data: { isBlocked: false, blockedReason: null, blockedAt: null },
            });
          }
          break;
        }
        case 'settlement.cash.status_changed': {
          const providerUserId = String(p.providerUserId || p.entityUserId || event.aggregateId);
          if (UUID_REGEX.test(providerUserId)) {
            await this.prisma.providerProfile.updateMany({
              where: { userId: providerUserId },
              data: {
                isCashSettlementOverdue: Boolean(p.isCashSettlementOverdue),
                cashSettlementRestrictedAt: p.isCashSettlementOverdue ? new Date() : null,
              },
            });
          }
          break;
        }
        case 'booking.review.created': {
          const targetProviderId = String(p.providerId || '');
          const newRating = Number(p.rating);
          if (UUID_REGEX.test(targetProviderId) && Number.isFinite(newRating)) {
            const prov = await this.prisma.providerProfile.findUnique({ where: { userId: targetProviderId } });
            if (prov) {
              const prevCount = Number(prov.reviewCount || 0);
              const prevAvg = Number(prov.rating || 0);
              const nextCount = prevCount + 1;
              const nextAvg = Number(((prevAvg * prevCount + newRating) / nextCount).toFixed(2));
              await this.prisma.providerProfile.update({
                where: { userId: targetProviderId },
                data: { rating: nextAvg, reviewCount: nextCount },
              });
            }
          }
          break;
        }
      }

      if (this.redisConnected && this.idempotencyStore) {
        await this.idempotencyStore.markDone(scope, key);
      }
      return { processed: true };
    } catch (err) {
      if (this.redisConnected && this.idempotencyStore) {
        await this.idempotencyStore.release(scope, key).catch(() => {});
      }
      throw err;
    }
  }

  async startRabbitConsumer(rabbit: RabbitMqClient): Promise<void> {
    await rabbit.consumeWithRetryAndDlq({
      queueName: 'q.directory.events',
      retryExchange: 'vitlojas.retry',
      retryRoutingKey: 'retry.q.directory.events',
      dlxExchange: 'vitlojas.dlx',
      dlqRoutingKey: 'dlq.q.directory.events',
      prefetch: 1,
      maxRetries: 3,
      handler: async (evt) => {
        await this.handleIdentityEvent(evt);
      },
    });
  }

  async createIdentityEmployeeAccount(input: {
    phone: string;
    email?: string;
    employeeId: string;
    password?: string;
  }): Promise<{ ok: boolean; status?: number; message?: string; user?: any }> {
    try {
      const res = await fetch(`${directoryConfig.identityServiceUrl}/api/v1/auth/internal/employees`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-internal-service-secret': directoryConfig.internalServiceSecret,
        },
        body: JSON.stringify(input),
      });
      const json: any = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, status: res.status, message: json?.message || 'Failed to provision employee account in Identity Service' };
      }
      return { ok: true, user: json.user };
    } catch {
      return { ok: false, status: 503, message: 'Identity Service unavailable for employee provisioning' };
    }
  }

  async syncUserVerificationToIdentity(
    userId: string,
    payload: {
      status: string;
      rejectionReason?: string | null;
      reapplyWaitDays?: number | null;
      reapplyAfter?: string | null;
      adminId?: string;
    }
  ): Promise<boolean> {
    try {
      const res = await fetch(`${directoryConfig.identityServiceUrl}/api/v1/auth/internal/users/${encodeURIComponent(userId)}/verification`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-internal-service-secret': directoryConfig.internalServiceSecret,
        },
        body: JSON.stringify(payload),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  async syncUserStatusToIdentity(
    userId: string,
    payload: { isActive?: boolean; isBlocked?: boolean; blockedReason?: string | null; adminId?: string }
  ): Promise<boolean> {
    try {
      const res = await fetch(`${directoryConfig.identityServiceUrl}/api/v1/auth/internal/users/${encodeURIComponent(userId)}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-internal-service-secret': directoryConfig.internalServiceSecret,
        },
        body: JSON.stringify(payload),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  async fetchLabTestsFromCatalog(ids?: string[]): Promise<any[] | null> {
    try {
      const res = await fetch(`${directoryConfig.catalogServiceUrl}/api/v1/services/internal/by-ids`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-internal-service-secret': directoryConfig.internalServiceSecret,
        },
        body: JSON.stringify(ids && ids.length > 0 ? { ids } : { labTestsOnly: true }),
      });
      if (!res.ok) return null;
      const body: any = await res.json();
      return Array.isArray(body?.services) ? body.services : [];
    } catch {
      return null;
    }
  }
}
