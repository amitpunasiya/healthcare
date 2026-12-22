import { PolicyAudience, PrismaClient } from '@prisma/client';
import { writeOutboxEvent } from '@vitlojas/shared-messaging';
import { NextFunction, Response } from 'express';
import { complianceConfig } from '../config';
import { ComplianceAuthRequest } from '../middlewares/contextAuth';
import { ensureDefaultPolicies } from '../services/policySeedService';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class PolicyController {
  constructor(private readonly prisma: PrismaClient) {}

  private resolveAllowedAudiencesForRole(role: string, requestedAudience?: string): PolicyAudience[] {
    const r = role.toUpperCase();
    if (r === 'ADMIN') {
      if (requestedAudience && requestedAudience.toUpperCase() in PolicyAudience) {
        return [requestedAudience.toUpperCase() as PolicyAudience];
      }
      return [PolicyAudience.CUSTOMER, PolicyAudience.PATIENT, PolicyAudience.PROVIDER, PolicyAudience.LAB, PolicyAudience.ALL];
    }
    if (r === 'CUSTOMER') return [PolicyAudience.CUSTOMER, PolicyAudience.PATIENT, PolicyAudience.ALL];
    if (r === 'PROVIDER' || r === 'CLINIC') return [PolicyAudience.PROVIDER, PolicyAudience.ALL];
    if (r === 'LAB' || r === 'LAB_EMPLOYEE') return [PolicyAudience.LAB, PolicyAudience.ALL];
    return [PolicyAudience.CUSTOMER, PolicyAudience.ALL];
  }

  private fetchPoliciesByAudience = async (
    req: ComplianceAuthRequest,
    res: Response,
    next: NextFunction,
    forcedAudience?: string
  ) => {
    try {
      await ensureDefaultPolicies(this.prisma);
      const role = req.user!.role.toUpperCase();
      const requestedAud = forcedAudience || (req.query.audience ? String(req.query.audience).toUpperCase() : undefined);

      // Enforce strict cross-role isolation unless ADMIN
      if (role === 'CUSTOMER' && requestedAud && (requestedAud === 'PROVIDER' || requestedAud === 'LAB')) {
        return res.status(403).json({
          success: false,
          code: 'POLICY_ROLE_ISOLATION',
          message: 'Customers cannot access Provider or Lab operational policies.',
        });
      }
      if ((role === 'PROVIDER' || role === 'CLINIC') && requestedAud && (requestedAud === 'CUSTOMER' || requestedAud === 'PATIENT' || requestedAud === 'LAB')) {
        return res.status(403).json({
          success: false,
          code: 'POLICY_ROLE_ISOLATION',
          message: 'Providers can only view Provider policies.',
        });
      }
      if ((role === 'LAB' || role === 'LAB_EMPLOYEE') && requestedAud && (requestedAud === 'CUSTOMER' || requestedAud === 'PATIENT' || requestedAud === 'PROVIDER')) {
        return res.status(403).json({
          success: false,
          code: 'POLICY_ROLE_ISOLATION',
          message: 'Diagnostic accounts can only view Lab policies.',
        });
      }

      const audiences = this.resolveAllowedAudiencesForRole(role, requestedAud);
      const policies = await this.prisma.policy.findMany({
        where: { isActive: true, audience: { in: audiences } },
        orderBy: [{ order: 'asc' }, { createdAt: 'asc' }],
      });

      return res.json({
        success: true,
        role,
        policies: policies.map((p) => ({ ...p, _id: p.id })),
      });
    } catch (err) {
      return next(err);
    }
  };

  getRolePolicies = async (req: ComplianceAuthRequest, res: Response, next: NextFunction) =>
    this.fetchPoliciesByAudience(req, res, next);

  getMyPolicies = async (req: ComplianceAuthRequest, res: Response, next: NextFunction) =>
    this.fetchPoliciesByAudience(req, res, next);

  getPatientPolicies = async (req: ComplianceAuthRequest, res: Response, next: NextFunction) =>
    this.fetchPoliciesByAudience(req, res, next, 'PATIENT');

  getProviderPolicies = async (req: ComplianceAuthRequest, res: Response, next: NextFunction) =>
    this.fetchPoliciesByAudience(req, res, next, 'PROVIDER');

  getLabPolicies = async (req: ComplianceAuthRequest, res: Response, next: NextFunction) =>
    this.fetchPoliciesByAudience(req, res, next, 'LAB');

  getPendingPolicyUpdates = async (req: ComplianceAuthRequest, res: Response, next: NextFunction) => {
    try {
      await ensureDefaultPolicies(this.prisma);
      const audiences = this.resolveAllowedAudiencesForRole(req.user!.role);
      const activePolicies = await this.prisma.policy.findMany({
        where: { isActive: true, audience: { in: audiences } },
      });

      const acceptances = await this.prisma.policyAcceptance.findMany({
        where: { userId: req.user!.id },
      });
      const acceptedMap = new Map(acceptances.map((a) => [`${a.policySlug}:${a.policyVersion}`, a]));

      const pending = activePolicies.filter((p) => !acceptedMap.has(`${p.slug}:${p.version}`));
      return res.json({
        success: true,
        hasPending: pending.length > 0,
        pendingPolicies: pending.map((p) => ({ ...p, _id: p.id })),
      });
    } catch (err) {
      return next(err);
    }
  };

  acceptPolicies = async (req: ComplianceAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { policyIds, policySlugs } = req.body || {};
      const audiences = this.resolveAllowedAudiencesForRole(req.user!.role);

      const where: any = { isActive: true, audience: { in: audiences } };
      if (Array.isArray(policyIds) && policyIds.length > 0) {
        where.id = { in: policyIds.filter((x: any) => UUID_REGEX.test(String(x))) };
      } else if (Array.isArray(policySlugs) && policySlugs.length > 0) {
        where.slug = { in: policySlugs.map(String) };
      }

      const targetPolicies = await this.prisma.policy.findMany({ where });
      if (targetPolicies.length === 0) {
        return res.status(400).json({ success: false, message: 'No matching policies found for your role to accept' });
      }

      const now = new Date();
      await this.prisma.$transaction(async (tx) => {
        for (const p of targetPolicies) {
          const existing = await tx.policyAcceptance.findFirst({
            where: { userId: req.user!.id, policySlug: p.slug, policyVersion: p.version },
          });
          if (!existing) {
            await tx.policyAcceptance.create({
              data: {
                userId: req.user!.id,
                role: req.user!.role.toUpperCase(),
                audience: p.audience,
                policySlug: p.slug,
                policyVersion: p.version,
                status: 'ACCEPTED',
                effectiveDate: p.effectiveDate,
                acceptedAt: now,
                policy: { connect: { id: p.id } },
              },
            });
          }
        }

        await tx.complianceAuditLog.create({
          data: {
            actorUserId: req.user!.id,
            actorRole: req.user!.role.toUpperCase(),
            action: 'POLICIES_ACCEPTED',
            targetType: 'PolicyAcceptance',
            targetId: req.user!.id,
            reason: `Accepted ${targetPolicies.length} policy document(s)`,
            metadata: { slugs: targetPolicies.map((p) => `${p.slug}@${p.version}`) },
          },
        });
      });

      return res.json({
        success: true,
        acceptedCount: targetPolicies.length,
        acceptedAt: now.toISOString(),
      });
    } catch (err) {
      return next(err);
    }
  };

  acceptSinglePolicy = async (req: ComplianceAuthRequest, res: Response, next: NextFunction) => {
    const id = req.params.id;
    if (!UUID_REGEX.test(id)) {
      return res.status(400).json({ success: false, message: 'Invalid policy UUID' });
    }
    req.body = { ...(req.body || {}), policyIds: [id] };
    return this.acceptPolicies(req, res, next);
  };

  acceptAllPolicies = async (req: ComplianceAuthRequest, res: Response, next: NextFunction) => {
    req.body = {};
    return this.acceptPolicies(req, res, next);
  };

  getBookingPolicyRules = async (req: ComplianceAuthRequest, res: Response, next: NextFunction) => {
    try {
      await ensureDefaultPolicies(this.prisma);
      const rawAud = String(req.params.audience || 'PATIENT').toUpperCase();
      const targetAud =
        rawAud === 'CUSTOMER' || rawAud === 'PATIENT'
          ? PolicyAudience.PATIENT
          : rawAud === 'PROVIDER'
            ? PolicyAudience.PROVIDER
            : rawAud === 'LAB'
              ? PolicyAudience.LAB
              : PolicyAudience.PATIENT;

      const role = req.user!.role.toUpperCase();
      if (role === 'CUSTOMER' && targetAud !== PolicyAudience.PATIENT) {
        return res.status(403).json({ success: false, message: 'Role isolation: restricted policy audience.' });
      }
      if ((role === 'PROVIDER' || role === 'CLINIC') && targetAud !== PolicyAudience.PROVIDER && targetAud !== PolicyAudience.PATIENT) {
        return res.status(403).json({ success: false, message: 'Role isolation: restricted policy audience.' });
      }

      const audiences = targetAud === PolicyAudience.PATIENT ? [PolicyAudience.PATIENT, PolicyAudience.CUSTOMER] : [targetAud];
      const policies = await this.prisma.policy.findMany({
        where: { isActive: true, audience: { in: audiences } },
        orderBy: [{ order: 'asc' }, { createdAt: 'asc' }],
      });

      return res.json({
        success: true,
        audience: targetAud,
        policies: policies.map((p) => ({ ...p, _id: p.id })),
      });
    } catch (err) {
      return next(err);
    }
  };

  getBookingCancellationPreview = async (req: ComplianceAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { bookingId } = req.params;
      if (!UUID_REGEX.test(bookingId)) {
        return res.status(400).json({ success: false, message: 'Invalid bookingId UUID' });
      }
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      try {
        const resp = await fetch(
          `${complianceConfig.paymentServiceUrl}/api/v1/payments/cancellations/${encodeURIComponent(bookingId)}/preview`,
          {
            method: 'GET',
            headers: {
              'x-internal-service-secret': complianceConfig.internalServiceSecret,
              'x-user-id': req.user!.id,
              'x-user-role': req.user!.role,
            },
            signal: controller.signal,
          }
        );
        clearTimeout(timer);
        const json: any = await resp.json().catch(() => null);
        if (!resp.ok) {
          return res.status(resp.status).json(
            json || { success: false, message: 'Unable to calculate cancellation preview' }
          );
        }
        return res.json(json);
      } catch (err: any) {
        clearTimeout(timer);
        return res.status(502).json({
          success: false,
          message: err?.message || 'Payment service unavailable for cancellation preview',
        });
      }
    } catch (err) {
      return next(err);
    }
  };

  getInternalBookingSnapshot = async (_req: ComplianceAuthRequest, res: Response, next: NextFunction) => {
    try {
      await ensureDefaultPolicies(this.prisma);
      const policies = await this.prisma.policy.findMany({
        where: {
          isActive: true,
          slug: { in: ['customer-cancellation-policy', 'customer-refund-policy'] },
        },
      });
      const cancel = policies.find((p) => p.slug === 'customer-cancellation-policy');
      const refund = policies.find((p) => p.slug === 'customer-refund-policy');

      return res.json({
        success: true,
        snapshot: {
          cancellationPolicyVersion: cancel?.version || '1.0',
          cancellationPolicyTitle: cancel?.title || 'Patient Cancellation Policy',
          cancellationSummary: cancel?.summary || 'Free cancellation before acceptance; arrival-locked protection thereafter.',
          refundPolicyVersion: refund?.version || '1.0',
          refundSummary: refund?.summary || 'Refunds processed per verified booking stage.',
          capturedAt: new Date().toISOString(),
        },
      });
    } catch (err) {
      return next(err);
    }
  };

  // --- Admin CRUD ---
  adminGetAcceptanceReport = async (req: ComplianceAuthRequest, res: Response, next: NextFunction) => {
    try {
      const role = req.query.role ? String(req.query.role).toUpperCase() : undefined;
      const audience = req.query.audience ? String(req.query.audience).toUpperCase() : undefined;
      const policySlug = req.query.policySlug ? String(req.query.policySlug) : undefined;
      const where: any = {};
      if (role) where.role = role;
      if (audience && audience in PolicyAudience) where.audience = audience as PolicyAudience;
      if (policySlug) where.policySlug = policySlug;

      const acceptances = await this.prisma.policyAcceptance.findMany({
        where,
        orderBy: { acceptedAt: 'desc' },
        take: 500,
      });
      return res.json({
        success: true,
        total: acceptances.length,
        acceptances: acceptances.map((a) => ({ ...a, _id: a.id })),
      });
    } catch (err) {
      return next(err);
    }
  };

  getAllAdminPolicies = async (_req: ComplianceAuthRequest, res: Response, next: NextFunction) => {
    try {
      await ensureDefaultPolicies(this.prisma);
      const policies = await this.prisma.policy.findMany({
        orderBy: [{ audience: 'asc' }, { order: 'asc' }, { createdAt: 'desc' }],
      });
      return res.json({ success: true, policies: policies.map((p) => ({ ...p, _id: p.id })) });
    } catch (err) {
      return next(err);
    }
  };

  createPolicy = async (req: ComplianceAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { audience, slug, title, category, icon, summary, content, bulletPoints, order, version, effectiveDate, requiresReacceptance } =
        req.body || {};
      if (!audience || !slug || !title || !summary || !content) {
        return res.status(400).json({ success: false, message: 'audience, slug, title, summary, and content are required' });
      }
      const audRaw = String(audience).toUpperCase();
      if (!(audRaw in PolicyAudience)) {
        return res.status(400).json({ success: false, message: `Invalid audience '${audRaw}'` });
      }

      const created = await this.prisma.$transaction(async (tx) => {
        const p = await tx.policy.create({
          data: {
            audience: audRaw as PolicyAudience,
            slug: String(slug).trim().toLowerCase(),
            title: String(title).trim(),
            category: category ? String(category) : 'General',
            icon: icon ? String(icon) : 'file-text',
            summary: String(summary),
            content: String(content),
            bulletPoints: Array.isArray(bulletPoints) ? bulletPoints.map(String) : [],
            order: order !== undefined ? Number(order) : 10,
            version: version ? String(version) : '1.0',
            effectiveDate: effectiveDate ? new Date(effectiveDate) : new Date(),
            lastUpdatedAt: new Date(),
            isActive: true,
            requiresReacceptance: Boolean(requiresReacceptance),
            updatedByAdminId: req.user!.id,
          },
        });

        await tx.complianceAuditLog.create({
          data: {
            actorUserId: req.user!.id,
            actorRole: 'ADMIN',
            action: 'POLICY_CREATED',
            targetType: 'Policy',
            targetId: p.id,
            reason: `Created ${p.audience} policy ${p.slug} v${p.version}`,
          },
        });

        await writeOutboxEvent(tx, {
          eventType: 'compliance.policy.updated',
          aggregateId: p.id,
          payload: { policyId: p.id, slug: p.slug, audience: p.audience, version: p.version, action: 'CREATED' },
        });
        return p;
      });

      return res.status(201).json({ success: true, policy: { ...created, _id: created.id } });
    } catch (err) {
      return next(err);
    }
  };

  updatePolicy = async (req: ComplianceAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) return res.status(400).json({ success: false, message: 'Invalid policy UUID' });
      const existing = await this.prisma.policy.findUnique({ where: { id } });
      if (!existing) return res.status(404).json({ success: false, message: 'Policy not found' });

      const { title, summary, content, bulletPoints, category, version, effectiveDate, isActive, requiresReacceptance, order } =
        req.body || {};

      const updated = await this.prisma.$transaction(async (tx) => {
        const p = await tx.policy.update({
          where: { id },
          data: {
            ...(title !== undefined ? { title: String(title) } : {}),
            ...(summary !== undefined ? { summary: String(summary) } : {}),
            ...(content !== undefined ? { content: String(content) } : {}),
            ...(Array.isArray(bulletPoints) ? { bulletPoints: bulletPoints.map(String) } : {}),
            ...(category !== undefined ? { category: String(category) } : {}),
            ...(version !== undefined ? { version: String(version) } : {}),
            ...(effectiveDate !== undefined ? { effectiveDate: new Date(effectiveDate) } : {}),
            ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
            ...(requiresReacceptance !== undefined ? { requiresReacceptance: Boolean(requiresReacceptance) } : {}),
            ...(order !== undefined ? { order: Number(order) } : {}),
            lastUpdatedAt: new Date(),
            updatedByAdminId: req.user!.id,
          },
        });

        await tx.complianceAuditLog.create({
          data: {
            actorUserId: req.user!.id,
            actorRole: 'ADMIN',
            action: 'POLICY_UPDATED',
            targetType: 'Policy',
            targetId: p.id,
            reason: `Updated policy ${p.slug} to v${p.version}`,
          },
        });

        await writeOutboxEvent(tx, {
          eventType: 'compliance.policy.updated',
          aggregateId: p.id,
          payload: { policyId: p.id, slug: p.slug, audience: p.audience, version: p.version, action: 'UPDATED' },
        });
        return p;
      });

      return res.json({ success: true, policy: { ...updated, _id: updated.id } });
    } catch (err) {
      return next(err);
    }
  };

  togglePolicyStatus = async (req: ComplianceAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) return res.status(400).json({ success: false, message: 'Invalid policy UUID' });
      const existing = await this.prisma.policy.findUnique({ where: { id } });
      if (!existing) return res.status(404).json({ success: false, message: 'Policy not found' });

      const updated = await this.prisma.policy.update({
        where: { id },
        data: { isActive: !existing.isActive, updatedByAdminId: req.user!.id, lastUpdatedAt: new Date() },
      });
      return res.json({ success: true, policy: { ...updated, _id: updated.id } });
    } catch (err) {
      return next(err);
    }
  };

  deletePolicy = async (req: ComplianceAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) return res.status(400).json({ success: false, message: 'Invalid policy UUID' });
      const existing = await this.prisma.policy.findUnique({ where: { id } });
      if (!existing) return res.status(404).json({ success: false, message: 'Policy not found' });

      await this.prisma.policy.delete({ where: { id } });
      return res.json({ success: true, message: 'Policy deleted' });
    } catch (err) {
      return next(err);
    }
  };
}
