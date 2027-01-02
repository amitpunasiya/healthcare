import { BookingPlan, CommissionType, EngagementType, PricingAuditTargetType, PrismaClient, ServiceMode, VisitChargeType } from '@prisma/client';
import { writeOutboxEvent } from '@vitlojas/shared-messaging';
import { NextFunction, Response } from 'express';
import { z } from 'zod';
import { CatalogAuthRequest } from '../middlewares/contextAuth';
import { CatalogCacheService } from '../services/cacheService';
import { calculateCommissionFromFinancialInputs } from '../utils/commissionCalculator';
import { sanitizeCategoryName, serializeCategory, serializeCategoryPricingConfig, serializeService } from '../utils/serializers';
import { sortCatalogServices } from '../utils/serviceSorting';

const createCategorySchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().min(2).max(1000),
  iconName: z.string().trim().max(64).optional(),
  displayOrder: z.coerce.number().int().min(0).max(1000).optional(),
});

const planDetailSchema = z.object({
  customerPrice: z.coerce.number().min(0),
  platformCommission: z.coerce.number().min(0),
  providerPayout: z.coerce.number().min(0),
  discountPercent: z.coerce.number().min(0).max(100).optional(),
  isActive: z.boolean().optional(),
});

const createServiceSchema = z.object({
  categoryId: z.string().uuid('categoryId must be a valid UUID'),
  name: z.string().trim().min(2).max(200),
  description: z.string().trim().min(2).max(2000),
  basePrice: z.coerce.number().min(0),
  originalPrice: z.coerce.number().min(0).optional(),
  discountPercent: z.coerce.number().min(0).max(100).optional(),
  durationMinutes: z.coerce.number().int().min(5).max(1440).optional(),
  prepInstructions: z.string().trim().max(2000).optional().nullable(),
  sampleCollectionInfo: z.string().trim().max(2000).optional().nullable(),
  testCategory: z.string().trim().max(100).optional().nullable(),
  visitChargeType: z.enum(['FREE', 'PAID']).optional(),
  visitChargeAmount: z.coerce.number().min(0).optional(),
  commissionType: z.enum(['PERCENTAGE', 'FIXED', 'MANUAL_COMMISSION', 'MANUAL_PROVIDER', 'INDEPENDENT']).optional(),
  commissionValue: z.coerce.number().min(0).optional(),
  platformCommission: z.coerce.number().min(0).optional(),
  providerPayout: z.coerce.number().min(0).optional(),
  planPricing: z.record(z.enum(['SINGLE', 'WEEKLY', 'MONTHLY']), planDetailSchema).optional(),
  serviceModesSupported: z.array(z.enum(['HOME_VISIT', 'CLINIC_VISIT', 'LAB_VISIT'])).optional(),
  reason: z.string().trim().max(500).optional(),
});

const updateServiceSchema = createServiceSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export class ServiceController {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly cache: CatalogCacheService
  ) {}

  suggestCatalog = async (req: CatalogAuthRequest, res: Response, next: NextFunction) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      if (q.length < 2) {
        return res.json({ success: true, query: q, categories: [], services: [], labTests: [], total: 0 });
      }
      const limit = Math.min(12, Math.max(1, Number(req.query.limit || 8)));

      const [cats, svcs] = await Promise.all([
        this.prisma.serviceCategory.findMany({
          where: {
            isActive: true,
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { slug: { contains: q, mode: 'insensitive' } },
              { description: { contains: q, mode: 'insensitive' } },
            ],
          },
          orderBy: { displayOrder: 'asc' },
          take: 3,
        }),
        this.prisma.service.findMany({
          where: {
            isActive: true,
            category: { isActive: true },
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { description: { contains: q, mode: 'insensitive' } },
              { testCategory: { contains: q, mode: 'insensitive' } },
            ],
          },
          include: { category: true, planPricing: true },
          orderBy: [{ basePrice: 'asc' }, { name: 'asc' }],
          take: limit * 2,
        }),
      ]);

      const labTests: any[] = [];
      const services: any[] = [];
      for (const s of svcs) {
        const dto = serializeService(s);
        if (s.category?.slug === 'lab-test') {
          if (labTests.length < 4) labTests.push(dto);
        } else {
          if (services.length < 4) services.push(dto);
        }
      }

      const categories = cats.map(serializeCategory);
      const total = Math.min(limit, categories.length + services.length + labTests.length);
      return res.json({
        success: true,
        query: q,
        categories,
        services,
        labTests,
        total,
      });
    } catch (err) {
      return next(err);
    }
  };

  getCategories = async (_req: CatalogAuthRequest, res: Response, next: NextFunction) => {
    try {
      const cached = await this.cache.getJson<any>('vitlojas:catalog:categories');
      if (cached) {
        return res.json({ success: true, categories: cached, cached: true });
      }

      const raw = await this.prisma.serviceCategory.findMany({
        where: { isActive: true },
        orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
      });

      const seen = new Set<string>();
      const categories: any[] = [];
      for (const c of raw) {
        const s = serializeCategory(c)!;
        const key = s.name.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        categories.push(s);
      }

      await this.cache.setJson('vitlojas:catalog:categories', categories);
      return res.json({ success: true, categories });
    } catch (err) {
      return next(err);
    }
  };

  getCategoryBySlug = async (req: CatalogAuthRequest, res: Response, next: NextFunction) => {
    try {
      const slugRaw = String(req.params.slug || '').trim().toLowerCase();
      let targetSlug = slugRaw;
      if (slugRaw === 'lab-tests' || slugRaw === 'laboratory-test' || /^lab-test[_-]?\d*/i.test(slugRaw)) targetSlug = 'lab-test';
      else if (slugRaw === 'adult-care' || /^adult-care[_-]?\d*/i.test(slugRaw)) targetSlug = 'elder-care';

      let category = await this.prisma.serviceCategory.findFirst({
        where: {
          isActive: true,
          OR: [{ slug: targetSlug }, { slug: slugRaw }, { id: /^[0-9a-f-]{36}$/i.test(slugRaw) ? slugRaw : undefined }],
        },
      });

      if (!category) {
        return res.status(404).json({ success: false, message: 'Service category not found' });
      }

      const services = await this.prisma.service.findMany({
        where: { categoryId: category.id, isActive: true },
        include: { planPricing: true, category: true },
        orderBy: { name: 'asc' },
      });

      return res.json({
        success: true,
        category: serializeCategory(category),
        services: sortCatalogServices(services.map(serializeService)),
      });
    } catch (err) {
      return next(err);
    }
  };

  getServices = async (req: CatalogAuthRequest, res: Response, next: NextFunction) => {
    try {
      const categoryId = typeof req.query.categoryId === 'string' ? req.query.categoryId.trim() : undefined;
      const rawSlug =
        typeof req.query.categorySlug === 'string'
          ? req.query.categorySlug.trim().toLowerCase()
          : typeof req.query.category === 'string'
          ? req.query.category.trim().toLowerCase()
          : undefined;
      const includeInactive = req.user?.role === 'ADMIN' && req.query.includeInactive === 'true';

      const cacheKey = !includeInactive ? `vitlojas:catalog:services:${categoryId || rawSlug || 'all'}` : null;
      if (cacheKey) {
        const cached = await this.cache.getJson<any>(cacheKey);
        if (cached) return res.json({ success: true, services: cached, cached: true });
      }

      const where: any = {};
      if (!includeInactive) where.isActive = true;
      if (categoryId) {
        where.OR = [{ categoryId }, { legacyMongoId: categoryId }];
      } else if (rawSlug) {
        let normalizedSlug = rawSlug;
        if (rawSlug === 'lab-tests' || rawSlug === 'laboratory-test' || /^lab-test[_-]?\d*/i.test(rawSlug)) {
          normalizedSlug = 'lab-test';
        } else if (rawSlug === 'adult-care' || /^adult-care[_-]?\d*/i.test(rawSlug)) {
          normalizedSlug = 'elder-care';
        }
        const matchedCategory = await this.prisma.serviceCategory.findFirst({
          where: {
            ...(includeInactive ? {} : { isActive: true }),
            OR: [{ slug: normalizedSlug }, { slug: rawSlug }],
          },
          select: { id: true },
        });
        if (!matchedCategory) {
          return res.json({ success: true, services: [] });
        }
        where.categoryId = matchedCategory.id;
      }

      const rows = await this.prisma.service.findMany({
        where,
        include: { category: true, planPricing: true },
        orderBy: { name: 'asc' },
      });

      const services = sortCatalogServices(rows.map(serializeService));
      if (cacheKey) await this.cache.setJson(cacheKey, services);

      return res.json({ success: true, services });
    } catch (err) {
      return next(err);
    }
  };

  createCategory = async (req: CatalogAuthRequest, res: Response, next: NextFunction) => {
    try {
      const parsed = createCategorySchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ success: false, message: parsed.error.issues[0]?.message || 'Invalid category payload.' });
      }
      const { name, description, iconName, displayOrder } = parsed.data;
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

      const existing = await this.prisma.serviceCategory.findFirst({
        where: { OR: [{ slug }, { name }] },
      });
      if (existing) {
        return res.status(400).json({ success: false, message: 'Category with this name or slug already exists' });
      }

      const category = await this.prisma.$transaction(async (tx) => {
        const created = await tx.serviceCategory.create({
          data: {
            name,
            slug,
            description,
            iconName: iconName || 'Activity',
            displayOrder: displayOrder ?? 0,
            isActive: true,
          },
        });
        await tx.pricingAuditLog.create({
          data: {
            adminId: req.user?.id || null,
            adminName: req.user?.email || 'Administrator',
            adminEmail: req.user?.email || null,
            targetType: PricingAuditTargetType.CATEGORY,
            targetId: created.id,
            targetName: created.name,
            action: 'CREATE_CATEGORY',
            categoryName: created.name,
            oldValues: {},
            newValues: { name: created.name, slug: created.slug },
            reason: 'Created service category',
            version: 1,
            ipAddress: req.ip || null,
          },
        });
        await writeOutboxEvent(tx, {
          eventType: 'catalog.category.created',
          aggregateId: created.id,
          payload: { categoryId: created.id, slug: created.slug, name: created.name },
        });
        return created;
      });

      await this.cache.invalidateCatalog();
      return res.status(201).json({ success: true, message: 'Category created', category: serializeCategory(category) });
    } catch (err) {
      return next(err);
    }
  };

  createService = async (req: CatalogAuthRequest, res: Response, next: NextFunction) => {
    try {
      const parsed = createServiceSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ success: false, message: parsed.error.issues[0]?.message || 'Invalid service payload.' });
      }
      const data = parsed.data;

      const cat = await this.prisma.serviceCategory.findUnique({ where: { id: data.categoryId } });
      if (!cat) {
        return res.status(404).json({ success: false, message: 'Category not found' });
      }

      const finalBasePrice = Number(data.basePrice);
      const finalOrigPrice = data.originalPrice ?? finalBasePrice;
      const finalDiscount = data.discountPercent !== undefined ? Number(data.discountPercent) : 0;

      const financials = calculateCommissionFromFinancialInputs({
        basePrice: finalBasePrice,
        discountPercent: finalDiscount,
        commissionType: data.commissionType || 'PERCENTAGE',
        commissionValue: data.commissionValue ?? 20,
        platformCommission: data.platformCommission,
        providerPayout: data.providerPayout,
      });

      if (!financials.reconciled) {
        return res.status(400).json({ success: false, message: financials.error });
      }

      if (data.planPricing) {
        for (const [pKey, detail] of Object.entries(data.planPricing)) {
          if (detail && detail.isActive !== false && detail.customerPrice !== detail.platformCommission + detail.providerPayout) {
            return res.status(400).json({
              success: false,
              message: `Plan ${pKey} reconciliation error: Customer Price must equal Commission + Provider Payout.`,
            });
          }
        }
      }

      const vChargeAmt = Math.max(0, Number(data.visitChargeAmount ?? 0));
      const vChargeType: VisitChargeType =
        data.visitChargeType === 'PAID' || vChargeAmt > 0 ? VisitChargeType.PAID : VisitChargeType.FREE;

      const created = await this.prisma.$transaction(async (tx) => {
        const srv = await tx.service.create({
          data: {
            categoryId: cat.id,
            name: data.name,
            description: data.description,
            basePrice: financials.basePrice,
            originalPrice: finalOrigPrice,
            discountPercent: financials.discountPercent,
            durationMinutes: data.durationMinutes ?? 45,
            testCategory: data.testCategory || null,
            visitChargeType: vChargeType,
            visitChargeAmount: vChargeType === 'PAID' ? vChargeAmt : 0,
            serviceModesSupported: (data.serviceModesSupported as ServiceMode[]) || [ServiceMode.HOME_VISIT],
            engagementTypesSupported: [EngagementType.ONE_TIME, EngagementType.REGULAR_RECURRING],
            prepInstructions: data.prepInstructions || null,
            sampleCollectionInfo: data.sampleCollectionInfo || null,
            commissionType: (data.commissionType || 'PERCENTAGE') as CommissionType,
            commissionValue: financials.commissionValue,
            platformCommission: financials.platformCommission,
            providerPayout: financials.providerPayout,
            pricingEffectiveDate: new Date(),
            pricingVersion: 1,
            isActive: true,
          },
        });

        if (data.planPricing) {
          for (const [planKey, detail] of Object.entries(data.planPricing)) {
            if (!detail) continue;
            await tx.servicePlanPricing.create({
              data: {
                serviceId: srv.id,
                plan: planKey as BookingPlan,
                customerPrice: detail.customerPrice,
                platformCommission: detail.platformCommission,
                providerPayout: detail.providerPayout,
                discountPercent: detail.discountPercent ?? 0,
                isActive: detail.isActive !== false,
              },
            });
          }
        }

        const full = await tx.service.findUniqueOrThrow({
          where: { id: srv.id },
          include: { category: true, planPricing: true },
        });

        await tx.pricingAuditLog.create({
          data: {
            adminId: req.user?.id || null,
            adminName: req.user?.email || 'Administrator',
            adminEmail: req.user?.email || null,
            targetType: PricingAuditTargetType.SERVICE,
            targetId: srv.id,
            targetName: srv.name,
            action: 'CREATE_SERVICE',
            categoryName: sanitizeCategoryName(cat.name),
            oldValues: {},
            newValues: {
              basePrice: Number(srv.basePrice),
              originalPrice: Number(srv.originalPrice || srv.basePrice),
              discountPercent: Number(srv.discountPercent),
              platformCommission: Number(srv.platformCommission || 0),
              providerPayout: Number(srv.providerPayout || 0),
            },
            reason: data.reason || 'Created new healthcare service/test with pricing rules',
            version: 1,
            ipAddress: req.ip || null,
          },
        });

        await writeOutboxEvent(tx, {
          eventType: 'catalog.service.created',
          aggregateId: srv.id,
          payload: { serviceId: srv.id, categoryId: cat.id, name: srv.name, basePrice: Number(srv.basePrice) },
        });

        return full;
      });

      await this.cache.invalidateCatalog();
      return res.status(201).json({
        success: true,
        message: 'Service created successfully',
        service: serializeService(created),
        financials,
      });
    } catch (err) {
      return next(err);
    }
  };

  updateService = async (req: CatalogAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const parsed = updateServiceSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ success: false, message: parsed.error.issues[0]?.message || 'Invalid service update data.' });
      }
      const data = parsed.data;

      const existing = await this.prisma.service.findFirst({
        where: { OR: [{ id }, { legacyMongoId: id }] },
        include: { category: true, planPricing: true },
      });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Service not found' });
      }

      const newBase = data.basePrice !== undefined ? Number(data.basePrice) : Number(existing.basePrice);
      let newOrig = data.originalPrice !== undefined ? Number(data.originalPrice) : Number(existing.originalPrice || newBase);
      if (!newOrig || newOrig < newBase) newOrig = Math.round(newBase / 0.8);

      let newDisc = data.discountPercent !== undefined ? Number(data.discountPercent) : Number(existing.discountPercent);
      if (data.discountPercent === undefined && newOrig > newBase) {
        newDisc = Math.round(((newOrig - newBase) / newOrig) * 100);
      }

      const commType = data.commissionType || existing.commissionType || 'PERCENTAGE';
      const commVal = data.commissionValue !== undefined ? Number(data.commissionValue) : Number(existing.commissionValue ?? 20);
      const platComm = data.platformCommission !== undefined ? Number(data.platformCommission) : existing.platformCommission != null ? Number(existing.platformCommission) : undefined;
      const provPay = data.providerPayout !== undefined ? Number(data.providerPayout) : existing.providerPayout != null ? Number(existing.providerPayout) : undefined;

      const financials = calculateCommissionFromFinancialInputs({
        basePrice: newBase,
        discountPercent: newDisc,
        commissionType: commType,
        commissionValue: commVal,
        platformCommission: platComm,
        providerPayout: provPay,
      });

      if (!financials.reconciled) {
        return res.status(400).json({ success: false, message: financials.error });
      }

      if (data.planPricing) {
        for (const [pKey, detail] of Object.entries(data.planPricing)) {
          if (detail && detail.isActive !== false && detail.customerPrice !== detail.platformCommission + detail.providerPayout) {
            return res.status(400).json({
              success: false,
              message: `Plan ${pKey} reconciliation error: Customer Price (₹${detail.customerPrice}) must equal Commission + Provider Payout.`,
            });
          }
        }
      }

      let visitChargeType = existing.visitChargeType;
      let visitChargeAmount = Number(existing.visitChargeAmount);
      if (data.visitChargeType !== undefined) {
        visitChargeType = data.visitChargeType === 'PAID' ? VisitChargeType.PAID : VisitChargeType.FREE;
        if (visitChargeType === VisitChargeType.FREE) visitChargeAmount = 0;
      }
      if (data.visitChargeAmount !== undefined) {
        visitChargeAmount = Math.max(0, Number(data.visitChargeAmount));
        if (visitChargeAmount > 0) visitChargeType = VisitChargeType.PAID;
      }

      const nextVersion = existing.pricingVersion + 1;

      const updated = await this.prisma.$transaction(async (tx) => {
        const srv = await tx.service.update({
          where: { id: existing.id },
          data: {
            name: data.name ?? existing.name,
            description: data.description ?? existing.description,
            testCategory: data.testCategory !== undefined ? data.testCategory : existing.testCategory,
            durationMinutes: data.durationMinutes ?? existing.durationMinutes,
            isActive: data.isActive !== undefined ? data.isActive : existing.isActive,
            visitChargeType,
            visitChargeAmount,
            basePrice: financials.basePrice,
            originalPrice: newOrig,
            discountPercent: financials.discountPercent,
            commissionType: financials.commissionType as CommissionType,
            commissionValue: financials.commissionValue,
            platformCommission: financials.platformCommission,
            providerPayout: financials.providerPayout,
            serviceModesSupported: (data.serviceModesSupported as ServiceMode[]) || existing.serviceModesSupported,
            pricingVersion: nextVersion,
            pricingEffectiveDate: new Date(),
          },
        });

        if (data.planPricing) {
          for (const [planKey, detail] of Object.entries(data.planPricing)) {
            if (!detail) continue;
            await tx.servicePlanPricing.upsert({
              where: { serviceId_plan: { serviceId: srv.id, plan: planKey as BookingPlan } },
              create: {
                serviceId: srv.id,
                plan: planKey as BookingPlan,
                customerPrice: detail.customerPrice,
                platformCommission: detail.platformCommission,
                providerPayout: detail.providerPayout,
                discountPercent: detail.discountPercent ?? 0,
                isActive: detail.isActive !== false,
              },
              update: {
                customerPrice: detail.customerPrice,
                platformCommission: detail.platformCommission,
                providerPayout: detail.providerPayout,
                discountPercent: detail.discountPercent ?? 0,
                isActive: detail.isActive !== false,
              },
            });
          }
        }

        const full = await tx.service.findUniqueOrThrow({
          where: { id: srv.id },
          include: { category: true, planPricing: true },
        });

        await tx.pricingAuditLog.create({
          data: {
            adminId: req.user?.id || null,
            adminName: req.user?.email || 'Administrator',
            adminEmail: req.user?.email || null,
            targetType: PricingAuditTargetType.SERVICE,
            targetId: srv.id,
            targetName: srv.name,
            action: 'UPDATE_SERVICE',
            categoryName: sanitizeCategoryName(existing.category.name),
            oldValues: {
              basePrice: Number(existing.basePrice),
              discountPercent: Number(existing.discountPercent),
              visitChargeType: existing.visitChargeType,
              visitChargeAmount: Number(existing.visitChargeAmount),
              pricingVersion: existing.pricingVersion,
            },
            newValues: {
              basePrice: Number(srv.basePrice),
              discountPercent: Number(srv.discountPercent),
              visitChargeType: srv.visitChargeType,
              visitChargeAmount: Number(srv.visitChargeAmount),
              platformCommission: Number(srv.platformCommission || 0),
              providerPayout: Number(srv.providerPayout || 0),
              pricingVersion: nextVersion,
            },
            reason: data.reason || 'Updated service pricing/commission rules',
            version: nextVersion,
            ipAddress: req.ip || null,
          },
        });

        await writeOutboxEvent(tx, {
          eventType: 'catalog.service.updated',
          aggregateId: srv.id,
          payload: { serviceId: srv.id, pricingVersion: nextVersion, basePrice: Number(srv.basePrice) },
        });

        return full;
      });

      await this.cache.invalidateCatalog();
      return res.json({
        success: true,
        message: 'Service and pricing updated successfully',
        service: serializeService(updated),
        financials,
      });
    } catch (err) {
      return next(err);
    }
  };

  bulkUpdateVisitCharges = async (req: CatalogAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { serviceIds, visitChargeType, visitChargeAmount, updates, reason } = req.body || {};

      if (Array.isArray(updates) && updates.length > 0) {
        await this.prisma.$transaction(async (tx) => {
          for (const u of updates) {
            const type: VisitChargeType = u.visitChargeType === 'PAID' ? VisitChargeType.PAID : VisitChargeType.FREE;
            const amt = type === VisitChargeType.PAID ? Math.max(0, Number(u.visitChargeAmount) || 0) : 0;
            await tx.service.updateMany({
              where: { OR: [{ id: String(u.serviceId) }, { legacyMongoId: String(u.serviceId) }] },
              data: { visitChargeType: type, visitChargeAmount: amt },
            });
          }
          await tx.pricingAuditLog.create({
            data: {
              adminId: req.user?.id || null,
              adminName: req.user?.email || 'Administrator',
              adminEmail: req.user?.email || null,
              targetType: PricingAuditTargetType.SERVICE,
              targetId: req.user?.id || null,
              targetName: `Bulk Update (${updates.length} services)`,
              action: 'BULK_VISIT_CHARGES',
              oldValues: {},
              newValues: { updatesCount: updates.length },
              reason: reason || `Batch updated visit charges for ${updates.length} services`,
              ipAddress: req.ip || null,
            },
          });
          await writeOutboxEvent(tx, {
            eventType: 'catalog.pricing.bulk_visit_charges_updated',
            aggregateId: req.user?.id || 'admin',
            payload: { updatedCount: updates.length },
          });
        });

        await this.cache.invalidateCatalog();
        return res.json({
          success: true,
          message: `Successfully updated visit charges for ${updates.length} services.`,
          updatedCount: updates.length,
        });
      }

      if (!Array.isArray(serviceIds) || serviceIds.length === 0) {
        return res.status(400).json({ success: false, message: 'Please provide serviceIds array or updates array.' });
      }

      const type: VisitChargeType = visitChargeType === 'PAID' ? VisitChargeType.PAID : VisitChargeType.FREE;
      const amt = type === VisitChargeType.PAID ? Math.max(0, Number(visitChargeAmount) || 0) : 0;

      const modifiedCount = await this.prisma.$transaction(async (tx) => {
        const resUpdate = await tx.service.updateMany({
          where: { OR: [{ id: { in: serviceIds } }, { legacyMongoId: { in: serviceIds } }] },
          data: { visitChargeType: type, visitChargeAmount: amt },
        });
        await tx.pricingAuditLog.create({
          data: {
            adminId: req.user?.id || null,
            adminName: req.user?.email || 'Administrator',
            adminEmail: req.user?.email || null,
            targetType: PricingAuditTargetType.SERVICE,
            targetId: req.user?.id || null,
            targetName: `Bulk Update (${resUpdate.count} services)`,
            action: 'BULK_VISIT_CHARGES',
            oldValues: {},
            newValues: { serviceIdsCount: serviceIds.length, modifiedCount: resUpdate.count, visitChargeType: type, visitChargeAmount: amt },
            reason: reason || `Bulk set visit charges to ${type} (₹${amt}) for ${resUpdate.count} services`,
            ipAddress: req.ip || null,
          },
        });
        await writeOutboxEvent(tx, {
          eventType: 'catalog.pricing.bulk_visit_charges_updated',
          aggregateId: req.user?.id || 'admin',
          payload: { modifiedCount: resUpdate.count, visitChargeType: type, visitChargeAmount: amt },
        });
        return resUpdate.count;
      });

      await this.cache.invalidateCatalog();
      return res.json({
        success: true,
        message: `Successfully set visit charges to ${type}${type === 'PAID' ? ` (₹${amt})` : ''} for ${modifiedCount} services.`,
        modifiedCount,
      });
    } catch (err) {
      return next(err);
    }
  };

  toggleServiceStatus = async (req: CatalogAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const existing = await this.prisma.service.findFirst({
        where: { OR: [{ id }, { legacyMongoId: id }] },
        include: { category: true, planPricing: true },
      });
      if (!existing) {
        return res.status(404).json({ success: false, message: 'Service not found' });
      }

      const nextActive = !existing.isActive;
      const updated = await this.prisma.$transaction(async (tx) => {
        const srv = await tx.service.update({
          where: { id: existing.id },
          data: { isActive: nextActive },
          include: { category: true, planPricing: true },
        });
        await tx.pricingAuditLog.create({
          data: {
            adminId: req.user?.id || null,
            adminName: req.user?.email || 'Administrator',
            adminEmail: req.user?.email || null,
            targetType: PricingAuditTargetType.SERVICE,
            targetId: srv.id,
            targetName: srv.name,
            action: 'TOGGLE_SERVICE',
            oldValues: { isActive: existing.isActive },
            newValues: { isActive: nextActive },
            reason: `Service status toggled to ${nextActive ? 'Active' : 'Disabled'}`,
            version: srv.pricingVersion,
            ipAddress: req.ip || null,
          },
        });
        await writeOutboxEvent(tx, {
          eventType: 'catalog.service.toggled',
          aggregateId: srv.id,
          payload: { serviceId: srv.id, isActive: nextActive },
        });
        return srv;
      });

      await this.cache.invalidateCatalog();
      return res.json({
        success: true,
        message: `Service ${nextActive ? 'activated' : 'disabled'}`,
        service: serializeService(updated),
      });
    } catch (err) {
      return next(err);
    }
  };

  getCategoryPricingConfigs = async (_req: CatalogAuthRequest, res: Response, next: NextFunction) => {
    try {
      const [categories, configs] = await Promise.all([
        this.prisma.serviceCategory.findMany({ where: { isActive: true }, orderBy: { displayOrder: 'asc' } }),
        this.prisma.categoryPricingConfig.findMany({ include: { category: true, planDefaults: true } }),
      ]);

      const cfgMap = new Map<string, any>();
      for (const c of configs) cfgMap.set(c.categorySlug, serializeCategoryPricingConfig(c));

      const result = categories.map((cat) => {
        const existing = cfgMap.get(cat.slug);
        if (existing) return existing;

        const isFixedTherapy = cat.slug === 'physiotherapy' || cat.slug === 'occupational-therapy';
        return {
          categoryId: serializeCategory(cat),
          categorySlug: cat.slug,
          defaultCommissionType: isFixedTherapy ? 'FIXED' : 'PERCENTAGE',
          defaultCommissionValue: isFixedTherapy ? 50 : 20,
          defaultPlatformCommission: isFixedTherapy ? 50 : undefined,
          plans: {
            SINGLE: { isActive: true },
            WEEKLY: { isActive: cat.slug !== 'lab-test' },
            MONTHLY: { isActive: cat.slug !== 'lab-test' },
          },
        };
      });

      return res.json({ success: true, configs: result });
    } catch (err) {
      return next(err);
    }
  };

  updateCategoryPricingConfig = async (req: CatalogAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { categoryId } = req.params;
      const { defaultCommissionType, defaultCommissionValue, defaultPlatformCommission, defaultProviderPayoutShare, plans, reason } =
        req.body || {};

      const category = await this.prisma.serviceCategory.findFirst({
        where: { OR: [{ id: categoryId }, { slug: categoryId }, { legacyMongoId: categoryId }] },
      });
      if (!category) {
        return res.status(404).json({ success: false, message: 'Category not found' });
      }

      const saved = await this.prisma.$transaction(async (tx) => {
        const prev = await tx.categoryPricingConfig.findUnique({
          where: { categoryId: category.id },
          include: { planDefaults: true },
        });

        const cfg = await tx.categoryPricingConfig.upsert({
          where: { categoryId: category.id },
          create: {
            categoryId: category.id,
            categorySlug: category.slug,
            defaultCommissionType: (defaultCommissionType || 'PERCENTAGE') as CommissionType,
            defaultCommissionValue: defaultCommissionValue != null ? Number(defaultCommissionValue) : 20,
            defaultPlatformCommission: defaultPlatformCommission != null ? Number(defaultPlatformCommission) : null,
            defaultProviderPayoutShare: defaultProviderPayoutShare != null ? Number(defaultProviderPayoutShare) : null,
            updatedByUserId: req.user?.id || null,
          },
          update: {
            defaultCommissionType: defaultCommissionType ? (defaultCommissionType as CommissionType) : undefined,
            defaultCommissionValue: defaultCommissionValue != null ? Number(defaultCommissionValue) : undefined,
            defaultPlatformCommission: defaultPlatformCommission != null ? Number(defaultPlatformCommission) : undefined,
            defaultProviderPayoutShare: defaultProviderPayoutShare != null ? Number(defaultProviderPayoutShare) : undefined,
            updatedByUserId: req.user?.id || null,
          },
        });

        if (plans && typeof plans === 'object') {
          for (const [planKey, pVal] of Object.entries(plans)) {
            if (!['SINGLE', 'WEEKLY', 'MONTHLY'].includes(planKey) || !pVal) continue;
            const detail = pVal as any;
            await tx.categoryPricingPlanDefault.upsert({
              where: {
                categoryPricingConfigId_plan: { categoryPricingConfigId: cfg.id, plan: planKey as BookingPlan },
              },
              create: {
                categoryPricingConfigId: cfg.id,
                plan: planKey as BookingPlan,
                customerPrice: detail.customerPrice != null ? Number(detail.customerPrice) : null,
                platformCommission: detail.platformCommission != null ? Number(detail.platformCommission) : null,
                providerPayout: detail.providerPayout != null ? Number(detail.providerPayout) : null,
                commissionType: (detail.commissionType || 'PERCENTAGE') as CommissionType,
                commissionValue: detail.commissionValue != null ? Number(detail.commissionValue) : null,
                discountPercent: detail.discountPercent != null ? Number(detail.discountPercent) : 0,
                isActive: detail.isActive !== false,
              },
              update: {
                customerPrice: detail.customerPrice != null ? Number(detail.customerPrice) : null,
                platformCommission: detail.platformCommission != null ? Number(detail.platformCommission) : null,
                providerPayout: detail.providerPayout != null ? Number(detail.providerPayout) : null,
                commissionType: detail.commissionType ? (detail.commissionType as CommissionType) : undefined,
                commissionValue: detail.commissionValue != null ? Number(detail.commissionValue) : null,
                discountPercent: detail.discountPercent != null ? Number(detail.discountPercent) : 0,
                isActive: detail.isActive !== false,
              },
            });
          }
        }

        const fullCfg = await tx.categoryPricingConfig.findUniqueOrThrow({
          where: { id: cfg.id },
          include: { category: true, planDefaults: true },
        });

        await tx.pricingAuditLog.create({
          data: {
            adminId: req.user?.id || null,
            adminName: req.user?.email || 'Administrator',
            adminEmail: req.user?.email || null,
            targetType: PricingAuditTargetType.CATEGORY,
            targetId: category.id,
            targetName: category.name,
            action: 'UPDATE_CATEGORY_PRICING',
            categoryName: category.name,
            oldValues: prev ? (serializeCategoryPricingConfig(prev) as any) : {},
            newValues: serializeCategoryPricingConfig(fullCfg) as any,
            reason: reason || 'Updated category default commission configuration',
            version: 1,
            ipAddress: req.ip || null,
          },
        });

        await writeOutboxEvent(tx, {
          eventType: 'catalog.pricing.category_updated',
          aggregateId: category.id,
          payload: { categoryId: category.id, categorySlug: category.slug },
        });

        return fullCfg;
      });

      await this.cache.invalidateCatalog();
      return res.json({
        success: true,
        message: 'Category pricing defaults updated successfully',
        config: serializeCategoryPricingConfig(saved),
      });
    } catch (err) {
      return next(err);
    }
  };

  getPricingAuditLogs = async (req: CatalogAuthRequest, res: Response, next: NextFunction) => {
    try {
      const targetType = typeof req.query.targetType === 'string' ? req.query.targetType.trim().toUpperCase() : undefined;
      const targetId = typeof req.query.targetId === 'string' ? req.query.targetId.trim() : undefined;
      const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
      const page = Math.max(1, Number(req.query.page) || 1);

      const where: any = {};
      if (targetType && ['SERVICE', 'CATEGORY', 'COUPON', 'GLOBAL_RULE'].includes(targetType)) {
        where.targetType = targetType;
      }
      if (targetId) where.targetId = targetId;

      const [logs, total] = await Promise.all([
        this.prisma.pricingAuditLog.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
        }),
        this.prisma.pricingAuditLog.count({ where }),
      ]);

      return res.json({
        success: true,
        logs,
        total,
        page,
        pages: Math.ceil(total / limit) || 1,
      });
    } catch (err) {
      return next(err);
    }
  };

  // Internal cross-service read for directory-service (Lab owner catalogue) & booking-dispatch-service
  getInternalServicesByIds = async (req: CatalogAuthRequest, res: Response, next: NextFunction) => {
    try {
      const ids: string[] = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : [];
      const labTestsOnly = Boolean(req.body?.labTestsOnly);

      const where: any = { isActive: true };
      if (ids.length > 0) {
        where.OR = [{ id: { in: ids } }, { legacyMongoId: { in: ids } }];
      } else if (labTestsOnly) {
        where.OR = [
          { testCategory: { not: null } },
          { category: { slug: { in: ['lab-test', 'lab-tests'] } } },
        ];
      }

      const rows = await this.prisma.service.findMany({
        where,
        include: { category: true, planPricing: true },
        orderBy: { name: 'asc' },
      });

      return res.json({ success: true, services: rows.map(serializeService) });
    } catch (err) {
      return next(err);
    }
  };
}
