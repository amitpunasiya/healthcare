import { CourseStatus, ExperienceType, GenderType, PrismaClient } from '@prisma/client';
import { DomainEventEnvelope, RabbitMqClient, RedisIdempotencyStore } from '@vitlojas/shared-messaging';
import { createClient, RedisClientType } from 'redis';
import { directoryConfig } from '../config';
import { UUID_REGEX } from '../utils/directoryUtils';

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
                verificationStatus: p.verificationStatus ? String(p.verificationStatus) : undefined,
              },
            });

            const prof = p.profilePayload || {};
            const role = String(p.role || '').toUpperCase();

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
            } else if (role === 'PROVIDER' && UUID_REGEX.test(String(prof.categoryId || ''))) {
              await tx.providerProfile.upsert({
                where: { userId },
                create: {
                  userId,
                  fullName: String(prof.fullName || String(p.email || 'Provider').split('@')[0]),
                  categoryId: String(prof.categoryId),
                  qualification: String(prof.qualification || 'Medical Professional'),
                  experienceYears: Number(prof.experienceYears || 0),
                  experienceType: (prof.experienceType as ExperienceType) || ExperienceType.YEARS,
                  experienceValue: Number(prof.experienceValue || prof.experienceYears || 0),
                  courseStatus: (prof.courseStatus as CourseStatus) || CourseStatus.COMPLETED,
                  gender: (['MALE', 'FEMALE', 'OTHER', 'UNDISCLOSED'].includes(String(prof.gender || '').toUpperCase())
                    ? String(prof.gender).toUpperCase()
                    : 'UNDISCLOSED') as GenderType,
                  city: prof.city ? String(prof.city) : null,
                  address: prof.address ? String(prof.address) : null,
                  chargesPerSession: Number(prof.chargesPerSession || 450),
                },
                update: {},
              });
            } else if (role === 'LAB') {
              await tx.labProfile.upsert({
                where: { userId },
                create: {
                  userId,
                  labName: String(prof.labName || `${prof.fullName || 'Vitlojas'} Diagnostic Centre`),
                  contactPerson: String(prof.contactPerson || prof.fullName || 'Lab Director'),
                  ownerFullName: prof.ownerFullName ? String(prof.ownerFullName) : String(prof.fullName || ''),
                  phone: String(p.phone || prof.phone || ''),
                  email: String(p.email || ''),
                  addressLine1: String(prof.addressLine1 || prof.address || 'Address Pending'),
                  city: String(prof.city || 'Indore'),
                  state: String(prof.state || 'Madhya Pradesh'),
                  pincode: String(prof.pincode || '452001'),
                },
                update: {},
              });
            } else if (role === 'CLINIC') {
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
                },
                update: {},
              });
            }
          });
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
    payload: { status: string; rejectionReason?: string | null; adminId?: string }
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
