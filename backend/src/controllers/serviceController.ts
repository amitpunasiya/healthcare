import { Request, Response, NextFunction } from 'express';
import ServiceCategory from '../models/ServiceCategory';
import Service from '../models/Service';
import LabProfile from '../models/LabProfile';
import CategoryPricingConfig from '../models/CategoryPricingConfig';
import PricingAuditLog from '../models/PricingAuditLog';
import { ServiceMode, EngagementType } from '../constants/enums';
import { rawLabTestsCatalog } from '../data/labTestsCatalog';
import { calculateCommissionFromFinancialInputs } from '../utils/commissionCalculator';

// Auto-seed and update default categories & sub-services idempotently
export const seedDefaultServices = async () => {
  try {
    console.log('[Seed] Ensuring Healthcare Service Categories & Sub-Services...');

    const defaultCategories = [
      {
        name: 'Physiotherapy',
        slug: 'physiotherapy',
        description: 'Physical therapy for movement restoration, rehabilitation, pain management, and mobility enhancement.',
        iconName: 'Activity',
        displayOrder: 1,
      },
      {
        name: 'Occupational Therapy',
        slug: 'occupational-therapy',
        description: 'Therapy helping individuals regain daily living skills, motor coordination, and workplace adaptability.',
        iconName: 'HeartHandshake',
        displayOrder: 2,
      },
      {
        name: 'Elder Care',
        slug: 'elder-care',
        description: 'Compassionate senior care, geriatric nursing, daily living assistance, and companion care.',
        iconName: 'UserCheck',
        displayOrder: 3,
      },
      {
        name: 'Lab Test',
        slug: 'lab-test',
        description: 'Comprehensive diagnostic blood panels, pathology testing, and home sample collection.',
        iconName: 'FlaskConical',
        displayOrder: 4,
      },
    ];

    const catMap: { [key: string]: any } = {};

    for (const catData of defaultCategories) {
      let query: any = { $or: [{ slug: catData.slug }, { name: catData.name }] };
      if (catData.slug === 'lab-test') {
        query = {
          $or: [
            { slug: 'lab-test' },
            { slug: 'lab-tests' },
            { name: 'Lab Test' },
            { name: 'Lab Tests' },
          ],
        };
      }

      let cat = await ServiceCategory.findOne(query);

      if (!cat) {
        cat = await ServiceCategory.create({ ...catData, isActive: true });
      } else {
        cat.name = catData.name;
        cat.slug = catData.slug;
        cat.isActive = true;
        cat.description = catData.description;
        cat.displayOrder = catData.displayOrder;
        await cat.save();
      }
      catMap[catData.slug] = cat._id;
      if (catData.slug === 'lab-test') {
        catMap['lab-tests'] = cat._id;
      }
    }

    // Cleanup & deactivate any legacy duplicate Lab Test category documents
    const canonicalLabId = catMap['lab-test'];
    if (canonicalLabId) {
      const duplicateCats = await ServiceCategory.find({
        _id: { $ne: canonicalLabId },
        $or: [
          { slug: 'lab-tests' },
          { slug: 'lab-test' },
          { name: /^lab/i },
        ],
      });

      for (const dupCat of duplicateCats) {
        await Service.updateMany(
          { categoryId: dupCat._id },
          { $set: { categoryId: canonicalLabId } }
        );
        dupCat.isActive = false;
        await dupCat.save();
      }
    }

    // Cleanup & deactivate any legacy Adult Care categories and consolidate into Elder Care
    const canonicalElderId = catMap['elder-care'];
    if (canonicalElderId) {
      const legacyAdultCats = await ServiceCategory.find({
        $or: [
          { slug: /^adult-care/i },
          { name: /^adultcare/i },
          { name: 'Adult Care' },
          { slug: 'adult-care' },
        ],
      });

      if (legacyAdultCats.length > 0) {
        const legacyAdultIds = legacyAdultCats.map((c) => c._id);
        await Service.updateMany(
          { categoryId: { $in: legacyAdultIds } },
          { $set: { categoryId: canonicalElderId } }
        );
        const ProviderProfile = (await import('../models/ProviderProfile')).default;
        await ProviderProfile.updateMany(
          { category: { $in: legacyAdultIds } },
          { $set: { category: canonicalElderId } }
        );
        for (const ac of legacyAdultCats) {
          ac.isActive = false;
          await ac.save();
        }
      }
    }

    // Strictly deactivate legacy Child Care categories & services
    const childCats = await ServiceCategory.find({
      $or: [{ slug: 'child-care' }, { name: /^child/i }],
    });
    if (childCats.length > 0) {
      const childCatIds = childCats.map((c) => c._id);
      await Service.updateMany(
        { categoryId: { $in: childCatIds } },
        { $set: { isActive: false } }
      );
      for (const cc of childCats) {
        cc.isActive = false;
        await cc.save();
      }
    }

    // 1. Physiotherapy Services (ALL set to ₹450 with 25% discount from ₹600)
    const physioServices = [
      {
        name: 'Home Physiotherapy',
        description: 'Full physiotherapy sessions delivered at your doorstep.',
        basePrice: 450,
        originalPrice: 600,
        discountPercent: 25,
        durationMinutes: 60,
      },
      {
        name: 'Geriatric Physiotherapy',
        description: 'Mobility and strength care for the elderly.',
        basePrice: 450,
        originalPrice: 600,
        discountPercent: 25,
        durationMinutes: 60,
      },
      {
        name: 'Pain Management',
        description: 'Evidence-based relief for chronic pain.',
        basePrice: 450,
        originalPrice: 600,
        discountPercent: 25,
        durationMinutes: 45,
      },
      {
        name: 'Joint & Back Pain',
        description: 'Targeted therapy for knees, hips and spine.',
        basePrice: 450,
        originalPrice: 600,
        discountPercent: 25,
        durationMinutes: 60,
      },
      {
        name: 'Sports Injury Rehab',
        description: 'Return-to-play plans for athletes.',
        basePrice: 450,
        originalPrice: 600,
        discountPercent: 25,
        durationMinutes: 60,
      },
      {
        name: 'Hand Therapy',
        description: 'Fine motor recovery and splinting.',
        basePrice: 450,
        originalPrice: 600,
        discountPercent: 25,
        durationMinutes: 45,
      },
      {
        name: 'Balance & Fall Prevention',
        description: 'Gait training and balance work.',
        basePrice: 450,
        originalPrice: 600,
        discountPercent: 25,
        durationMinutes: 50,
      },
      {
        name: 'Orthopedic Physiotherapy Session',
        description: 'Specialized therapy for bone, muscle, ligament and joint recovery.',
        basePrice: 450,
        originalPrice: 600,
        discountPercent: 25,
        durationMinutes: 60,
      },
      {
        name: 'Neuro Rehabilitation Session',
        description: 'Rehabilitation therapy for neurological conditions and stroke recovery.',
        basePrice: 450,
        originalPrice: 600,
        discountPercent: 25,
        durationMinutes: 60,
      },
    ];

    for (const srv of physioServices) {
      await Service.findOneAndUpdate(
        { categoryId: catMap['physiotherapy'], name: srv.name },
        {
          categoryId: catMap['physiotherapy'],
          name: srv.name,
          description: srv.description,
          basePrice: srv.basePrice,
          originalPrice: srv.originalPrice,
          discountPercent: srv.discountPercent,
          durationMinutes: srv.durationMinutes,
          serviceModesSupported: [ServiceMode.HOME_VISIT],
          engagementTypesSupported: [EngagementType.ONE_TIME, EngagementType.REGULAR_RECURRING],
          isActive: true,
        },
        { upsert: true, new: true }
      );
    }

    // Ensure ALL existing and custom Physiotherapy services in DB are strictly ₹450
    if (catMap['physiotherapy']) {
      await Service.updateMany(
        {
          $or: [
            { categoryId: catMap['physiotherapy'] },
            { name: /physio/i },
          ],
        },
        {
          $set: {
            basePrice: 450,
            originalPrice: 600,
            discountPercent: 25,
            serviceModesSupported: [ServiceMode.HOME_VISIT],
          },
        }
      );
    }

    // 2. Occupational Therapy Services (ALL set to ₹550 with 27% discount from ₹750)
    const otServices = [
      {
        name: 'Occupational Therapy',
        description: 'Regain independence in everyday activities.',
        basePrice: 550,
        originalPrice: 750,
        discountPercent: 27,
        durationMinutes: 60,
      },
      {
        name: 'Pediatric Occupational Therapy',
        description: "Therapy focused on children's developmental and everyday functional skills.",
        basePrice: 550,
        originalPrice: 750,
        discountPercent: 27,
        durationMinutes: 60,
      },
      {
        name: 'Hand & Fine Motor Therapy',
        description: 'Improve hand function, coordination and fine motor skills.',
        basePrice: 550,
        originalPrice: 750,
        discountPercent: 27,
        durationMinutes: 50,
      },
      {
        name: 'Activities of Daily Living Training',
        description: 'Support independence in dressing, eating, grooming and everyday activities.',
        basePrice: 550,
        originalPrice: 750,
        discountPercent: 27,
        durationMinutes: 60,
      },
      {
        name: 'Sensory Integration Therapy',
        description: 'Support sensory processing, regulation and functional participation.',
        basePrice: 550,
        originalPrice: 750,
        discountPercent: 27,
        durationMinutes: 60,
      },
      {
        name: 'Cognitive & Functional Rehabilitation',
        description: 'Improve cognitive and functional skills needed for everyday activities.',
        basePrice: 550,
        originalPrice: 750,
        discountPercent: 27,
        durationMinutes: 60,
      },
      {
        name: 'Adult Functional Therapy',
        description: 'Comprehensive occupational therapy for adult independence and function.',
        basePrice: 550,
        originalPrice: 750,
        discountPercent: 27,
        durationMinutes: 60,
      },
    ];

    for (const srv of otServices) {
      await Service.findOneAndUpdate(
        { categoryId: catMap['occupational-therapy'], name: srv.name },
        {
          categoryId: catMap['occupational-therapy'],
          name: srv.name,
          description: srv.description,
          basePrice: srv.basePrice,
          originalPrice: srv.originalPrice,
          discountPercent: srv.discountPercent,
          durationMinutes: srv.durationMinutes,
          serviceModesSupported: [ServiceMode.HOME_VISIT],
          engagementTypesSupported: [EngagementType.ONE_TIME, EngagementType.REGULAR_RECURRING],
          isActive: true,
        },
        { upsert: true, new: true }
      );
    }

    // Ensure ALL existing and custom Occupational Therapy services in DB are strictly ₹550
    if (catMap['occupational-therapy']) {
      await Service.updateMany(
        {
          $or: [
            { categoryId: catMap['occupational-therapy'] },
            { name: /occupational/i },
          ],
        },
        {
          $set: {
            basePrice: 550,
            originalPrice: 750,
            discountPercent: 27,
            serviceModesSupported: [ServiceMode.HOME_VISIT],
          },
        }
      );
    }

    // 3. Elder Care Services (All active services with 20% discount)
    const elderServices = [
      {
        name: 'Senior Companion & Caregiver',
        description: 'Assistance with daily living activities (bathing, dressing, meals, mobility, medication reminders).',
        basePrice: 1100,
        originalPrice: 1375,
        discountPercent: 20,
        durationMinutes: 240,
      },
      {
        name: 'Geriatric Nursing & Wound Care',
        description: 'Catheter care, bed sore treatment, IV drip management, and vital checks for elderly patients.',
        basePrice: 1400,
        originalPrice: 1750,
        discountPercent: 20,
        durationMinutes: 60,
      },
      {
        name: 'Geriatric Nursing & Daily Assistance',
        description: 'Compassionate assistance with daily living, monitoring and senior care.',
        basePrice: 600,
        originalPrice: 750,
        discountPercent: 20,
        durationMinutes: 120,
      },
    ];

    for (const srv of elderServices) {
      await Service.findOneAndUpdate(
        { categoryId: catMap['elder-care'], name: srv.name },
        {
          categoryId: catMap['elder-care'],
          name: srv.name,
          description: srv.description,
          basePrice: srv.basePrice,
          originalPrice: srv.originalPrice,
          discountPercent: srv.discountPercent,
          durationMinutes: srv.durationMinutes,
          serviceModesSupported: [ServiceMode.HOME_VISIT],
          engagementTypesSupported: [EngagementType.ONE_TIME, EngagementType.REGULAR_RECURRING],
          isActive: true,
        },
        { upsert: true, new: true }
      );
    }

    // Ensure any other services missing discount are granted standard 20% savings without double discounting
    const unDiscountedServices = await Service.find({
      $or: [
        { originalPrice: { $exists: false } },
        { originalPrice: null },
        { discountPercent: { $exists: false } },
        { discountPercent: 0 },
      ],
    });
    for (const s of unDiscountedServices) {
      if (!s.originalPrice || s.originalPrice <= s.basePrice) {
        s.originalPrice = Math.round(s.basePrice / 0.8);
        s.discountPercent = 20;
        await s.save();
      }
    }

    // 4. Lab Test Services: Clean replacement with exact 146 Blood Tests from RATE_LIST
    const targetLabCategoryId = canonicalLabId || catMap['lab-tests'] || catMap['lab-test'];
    const validTestNames = new Set(rawLabTestsCatalog.map((t) => t.name));

    // Remove obsolete blood tests not in the 146 catalog
    await Service.deleteMany({
      categoryId: targetLabCategoryId,
      name: { $nin: Array.from(validTestNames) },
    });

    // Bulk upsert all 146 Blood Tests with exact 20% Discount
    const labTestOps = rawLabTestsCatalog.map((t) => {
      const discountedPrice = Math.round(t.originalPrice * 0.8 * 100) / 100;
      return {
        updateOne: {
          filter: { categoryId: targetLabCategoryId, name: t.name },
          update: {
            $set: {
              categoryId: targetLabCategoryId,
              name: t.name,
              description: `Diagnostic pathology blood test (${t.name}). MRP ₹${t.originalPrice} with 20% discount applied.`,
              basePrice: discountedPrice,
              originalPrice: t.originalPrice,
              discountPercent: 20,
              testCategory: 'Blood Test',
              durationMinutes: 15,
              serviceModesSupported: [ServiceMode.HOME_VISIT, ServiceMode.LAB_VISIT],
              engagementTypesSupported: [EngagementType.ONE_TIME],
              sampleCollectionInfo: 'Hygienic home sample collection or visit accredited laboratory center.',
              isActive: true,
            },
            $setOnInsert: {
              visitChargeType: 'FREE' as const,
              visitChargeAmount: 0,
            },
          },
          upsert: true,
        },
      };
    });

    if (labTestOps.length > 0) {
      await Service.bulkWrite(labTestOps as any);
    }

    // Associate all lab tests with verified labs
    const allLabTestDocIds = await Service.find({ categoryId: targetLabCategoryId, isActive: true }).distinct('_id');
    if (allLabTestDocIds.length > 0) {
      await LabProfile.updateMany({}, { $addToSet: { testsOffered: { $each: allLabTestDocIds } } });
    }

    // Deactivate legacy un-discounted duplicate lab tests
    await Service.updateMany(
      {
        categoryId: targetLabCategoryId,
        originalPrice: { $exists: false },
      },
      { $set: { isActive: false } }
    );

    // Deactivate legacy/unmapped services to prevent duplicate/stale options
    await Service.updateMany(
      {
        $or: [
          { categoryId: { $exists: false } },
          { categoryId: null },
          { name: 'Comprehensive Lipid Profile' },
          { name: 'HbA1c Diabetes Profile Test' },
        ],
      },
      { $set: { isActive: false } }
    );

    console.log('[Seed] Categories & Sub-Services ensured and updated successfully.');
  } catch (error) {
    console.error('[Seed Error]:', error);
  }
};

// Get all active Categories
export const getCategories = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rawCategories = await ServiceCategory.find({ isActive: true }).sort({ displayOrder: 1 });
    
    // Deduplicate categories by normalized slug/name and sanitize autogenerated names
    const seen = new Set<string>();
    const categories: any[] = [];

    const ALLOWED_SLUGS = new Set(['physiotherapy', 'occupational-therapy', 'elder-care', 'lab-test']);
    
    for (const cat of rawCategories) {
      let cleanName = cat.name;
      let cleanSlug = cat.slug;

      if (/^Physio[_-]?\d*/i.test(cat.name)) {
        cleanName = 'Physiotherapy';
        cleanSlug = 'physiotherapy';
      } else if (/^Occupational[_-]?\d*/i.test(cat.name)) {
        cleanName = 'Occupational Therapy';
        cleanSlug = 'occupational-therapy';
      } else if (/^ElderCare[_-]?\d*/i.test(cat.name) || /^AdultCare[_-]?\d*/i.test(cat.name) || cat.name === 'Adult Care') {
        cleanName = 'Elder Care';
        cleanSlug = 'elder-care';
      }

      if (!ALLOWED_SLUGS.has(cleanSlug)) {
        continue;
      }

      const key = cleanSlug;
      if (seen.has(key)) continue;
      seen.add(key);

      const catObj = cat.toObject ? cat.toObject() : { ...cat };
      categories.push({
        ...catObj,
        name: cleanName,
        slug: cleanSlug,
      });
    }

    return res.json({ success: true, categories });
  } catch (error) {
    next(error);
  }
};

// Get single Category by Slug or ID with its Sub-Services
export const getCategoryBySlug = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { slug } = req.params;
    let query: any = { slug, isActive: true };
    if (slug === 'lab-test' || slug === 'lab-tests') {
      query = { slug: { $in: ['lab-test', 'lab-tests'] }, isActive: true };
    } else if (slug === 'adult-care' || /^adult-care[_-]?\d*/i.test(slug)) {
      query = { slug: 'elder-care', isActive: true };
    }

    let category = await ServiceCategory.findOne(query);
    if (!category && slug.match(/^[0-9a-fA-F]{24}$/)) {
      category = await ServiceCategory.findById(slug);
    }
    if (!category) {
      return res.status(404).json({ success: false, message: 'Service category not found' });
    }

    const catObj = category.toObject ? category.toObject() : { ...category };
    if (/^Physio[_-]?\d*/i.test(catObj.name)) {
      catObj.name = 'Physiotherapy';
    } else if (/^Occupational[_-]?\d*/i.test(catObj.name)) {
      catObj.name = 'Occupational Therapy';
    } else if (/^ElderCare[_-]?\d*/i.test(catObj.name) || /^AdultCare[_-]?\d*/i.test(catObj.name) || catObj.name === 'Adult Care') {
      catObj.name = 'Elder Care';
      catObj.slug = 'elder-care';
    }

    const services = await Service.find({ categoryId: category._id, isActive: true });
    return res.json({ success: true, category: catObj, services });
  } catch (error) {
    next(error);
  }
};

// Get all active Sub-Services
export const getServices = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { categoryId } = req.query;
    const filter: any = { isActive: true };
    if (categoryId) filter.categoryId = categoryId;

    const services = await Service.find(filter).populate('categoryId');
    return res.json({ success: true, services });
  } catch (error) {
    next(error);
  }
};

// Admin: Create Category
export const createCategory = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { name, description, iconName, displayOrder } = req.body;
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');

    const existing = await ServiceCategory.findOne({ slug });
    if (existing) {
      return res.status(400).json({ success: false, message: 'Category with this name already exists' });
    }

    const category = await ServiceCategory.create({
      name,
      slug,
      description,
      iconName: iconName || 'Activity',
      displayOrder: displayOrder || 0,
    });

    return res.status(201).json({ success: true, message: 'Category created', category });
  } catch (error) {
    next(error);
  }
};

// Admin: Create Sub-Service with Authoritative Financial & Commission Setup
export const createService = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const {
      categoryId,
      name,
      description,
      basePrice,
      originalPrice,
      discountPercent,
      durationMinutes,
      prepInstructions,
      sampleCollectionInfo,
      testCategory,
      commissionType = 'PERCENTAGE',
      commissionValue,
      platformCommission,
      providerPayout,
      planPricing,
      serviceModesSupported,
      reason,
    } = req.body;

    const finalBasePrice = Number(basePrice);
    const finalOrigPrice = originalPrice ? Number(originalPrice) : Math.round(finalBasePrice / 0.8);
    const finalDiscount = discountPercent !== undefined
      ? Number(discountPercent)
      : Math.round(((finalOrigPrice - finalBasePrice) / finalOrigPrice) * 100);

    // Calculate & validate financials
    const financials = calculateCommissionFromFinancialInputs({
      basePrice: finalBasePrice,
      discountPercent: finalDiscount,
      commissionType,
      commissionValue,
      platformCommission,
      providerPayout,
    });

    if (!financials.reconciled) {
      return res.status(400).json({ success: false, message: financials.error });
    }

    const service = await Service.create({
      categoryId,
      name,
      description,
      basePrice: finalBasePrice,
      originalPrice: finalOrigPrice,
      discountPercent: finalDiscount,
      durationMinutes: durationMinutes || 45,
      testCategory,
      serviceModesSupported: serviceModesSupported && serviceModesSupported.length > 0 ? serviceModesSupported : [ServiceMode.HOME_VISIT],
      engagementTypesSupported: [EngagementType.ONE_TIME, EngagementType.REGULAR_RECURRING],
      prepInstructions,
      sampleCollectionInfo,
      commissionType,
      commissionValue: financials.commissionValue,
      platformCommission: financials.platformCommission,
      providerPayout: financials.providerPayout,
      pricingEffectiveDate: new Date(),
      pricingVersion: 1,
      planPricing: planPricing || undefined,
      isActive: true,
    });

    // Record Audit Log
    const adminUser = (req as any).user;
    await PricingAuditLog.create({
      adminId: adminUser?._id,
      adminName: adminUser?.name || 'Administrator',
      adminEmail: adminUser?.email,
      targetType: 'SERVICE',
      targetId: service._id,
      targetName: service.name,
      oldValues: {},
      newValues: {
        basePrice: service.basePrice,
        originalPrice: service.originalPrice,
        discountPercent: service.discountPercent,
        finalCustomerPrice: financials.finalCustomerPrice,
        commissionType: service.commissionType,
        commissionValue: service.commissionValue,
        platformCommission: service.platformCommission,
        providerPayout: service.providerPayout,
        planPricing: service.planPricing,
      },
      reason: reason || 'Created new healthcare service/test with pricing rules',
      version: 1,
    });

    return res.status(201).json({ success: true, message: 'Service created successfully', service, financials });
  } catch (error) {
    next(error);
  }
};

// Admin: Update Service Details, Pricing & Commissions
export const updateService = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const {
      name,
      description,
      basePrice,
      originalPrice,
      discountPercent,
      durationMinutes,
      testCategory,
      isActive,
      commissionType,
      commissionValue,
      platformCommission,
      providerPayout,
      planPricing,
      reason,
      visitChargeType,
      visitChargeAmount,
      serviceModesSupported,
    } = req.body;

    const service = await Service.findById(id);
    if (!service) {
      return res.status(404).json({ success: false, message: 'Service not found' });
    }

    const oldValues = {
      name: service.name,
      basePrice: service.basePrice,
      originalPrice: service.originalPrice,
      discountPercent: service.discountPercent,
      visitChargeType: service.visitChargeType,
      visitChargeAmount: service.visitChargeAmount,
      commissionType: service.commissionType,
      commissionValue: service.commissionValue,
      platformCommission: service.platformCommission,
      providerPayout: service.providerPayout,
      planPricing: service.planPricing,
      pricingVersion: service.pricingVersion,
    };

    if (name !== undefined) service.name = name;
    if (description !== undefined) service.description = description;
    if (testCategory !== undefined) service.testCategory = testCategory;
    if (durationMinutes !== undefined) service.durationMinutes = Number(durationMinutes);
    if (isActive !== undefined) service.isActive = Boolean(isActive);

    // Individual Visit Charges Handling
    if (visitChargeType !== undefined) {
      service.visitChargeType = visitChargeType === 'PAID' ? 'PAID' : 'FREE';
      if (service.visitChargeType === 'FREE') {
        service.visitChargeAmount = 0;
      }
    }
    if (visitChargeAmount !== undefined) {
      service.visitChargeAmount = Math.max(0, Number(visitChargeAmount) || 0);
      if (service.visitChargeAmount > 0) {
        service.visitChargeType = 'PAID';
      }
    }

    const newBase = basePrice !== undefined ? Number(basePrice) : service.basePrice;
    let newOrig = originalPrice !== undefined ? Number(originalPrice) : service.originalPrice;
    if (!newOrig || newOrig < newBase) newOrig = Math.round(newBase / 0.8);

    let newDiscount = discountPercent !== undefined ? Number(discountPercent) : service.discountPercent;
    if (discountPercent === undefined && newOrig > newBase) {
      newDiscount = Math.round(((newOrig - newBase) / newOrig) * 100);
    }

    const newCommType = commissionType !== undefined ? commissionType : (service.commissionType || 'PERCENTAGE');
    const newCommVal = commissionValue !== undefined ? Number(commissionValue) : (service.commissionValue ?? 20);
    const newPlatformComm = platformCommission !== undefined ? Number(platformCommission) : service.platformCommission;
    const newProvPayout = providerPayout !== undefined ? Number(providerPayout) : service.providerPayout;

    // Financial reconciliation calculation & validation
    const financials = calculateCommissionFromFinancialInputs({
      basePrice: newBase,
      discountPercent: newDiscount,
      commissionType: newCommType,
      commissionValue: newCommVal,
      platformCommission: newPlatformComm,
      providerPayout: newProvPayout,
    });

    if (!financials.reconciled) {
      return res.status(400).json({ success: false, message: financials.error });
    }

    // Validate planPricing reconciliation if provided
    if (planPricing) {
      for (const [pKey, pVal] of Object.entries(planPricing as any)) {
        const detail = pVal as any;
        if (detail && detail.isActive !== false) {
          const expectedCustomer = detail.customerPrice;
          const sum = (detail.platformCommission || 0) + (detail.providerPayout || 0);
          if (expectedCustomer !== sum) {
            return res.status(400).json({
              success: false,
              message: `Plan ${pKey} reconciliation error: Customer Price (₹${expectedCustomer}) must equal Commission (₹${detail.platformCommission}) + Provider Payout (₹${detail.providerPayout}). Sum is ₹${sum}.`,
            });
          }
        }
      }
      service.planPricing = planPricing;
    }

    service.basePrice = financials.basePrice;
    service.originalPrice = newOrig;
    service.discountPercent = financials.discountPercent;
    service.commissionType = financials.commissionType as any;
    service.commissionValue = financials.commissionValue;
    service.platformCommission = financials.platformCommission;
    service.providerPayout = financials.providerPayout;
    service.pricingVersion = (service.pricingVersion || 1) + 1;
    service.pricingEffectiveDate = new Date();

    // Preserve or update service modes supported
    if (Array.isArray(serviceModesSupported) && serviceModesSupported.length > 0) {
      service.serviceModesSupported = serviceModesSupported as any;
    } else if (!service.serviceModesSupported || service.serviceModesSupported.length === 0) {
      service.serviceModesSupported = [ServiceMode.HOME_VISIT];
    }

    await service.save();

    // Record Audit Log
    const adminUser = (req as any).user;
    await PricingAuditLog.create({
      adminId: adminUser?._id,
      adminName: adminUser?.name || 'Administrator',
      adminEmail: adminUser?.email,
      targetType: 'SERVICE',
      targetId: service._id,
      targetName: service.name,
      oldValues,
      newValues: {
        basePrice: service.basePrice,
        originalPrice: service.originalPrice,
        discountPercent: service.discountPercent,
        visitChargeType: service.visitChargeType,
        visitChargeAmount: service.visitChargeAmount,
        finalCustomerPrice: financials.finalCustomerPrice,
        commissionType: service.commissionType,
        commissionValue: service.commissionValue,
        platformCommission: service.platformCommission,
        providerPayout: service.providerPayout,
        planPricing: service.planPricing,
        pricingVersion: service.pricingVersion,
      },
      reason: reason || 'Updated service pricing/commission rules',
      version: service.pricingVersion,
    });

    return res.json({ success: true, message: 'Service and pricing updated successfully', service, financials });
  } catch (error) {
    next(error);
  }
};

// Admin: Bulk update Visit Charges for multiple blood tests / services
export const bulkUpdateVisitCharges = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { serviceIds, visitChargeType, visitChargeAmount, updates, reason } = req.body;

    if (Array.isArray(updates) && updates.length > 0) {
      const ops = updates.map((u: any) => {
        const type: 'FREE' | 'PAID' = u.visitChargeType === 'PAID' ? 'PAID' : 'FREE';
        const amt = type === 'PAID' ? Math.max(0, Number(u.visitChargeAmount) || 0) : 0;
        return {
          updateOne: {
            filter: { _id: u.serviceId },
            update: {
              $set: {
                visitChargeType: type,
                visitChargeAmount: amt,
              },
            },
          },
        };
      });
      await Service.bulkWrite(ops as any);

      const adminUser = (req as any).user;
      await PricingAuditLog.create({
        adminId: adminUser?._id,
        adminName: adminUser?.name || 'Administrator',
        adminEmail: adminUser?.email,
        targetType: 'SERVICE',
        targetId: adminUser?._id,
        targetName: `Bulk Update (${updates.length} services)`,
        oldValues: {},
        newValues: { updatesCount: updates.length },
        reason: reason || `Batch updated visit charges for ${updates.length} services`,
      });

      return res.json({
        success: true,
        message: `Successfully updated visit charges for ${updates.length} services.`,
        updatedCount: updates.length,
      });
    }

    if (!Array.isArray(serviceIds) || serviceIds.length === 0) {
      return res.status(400).json({ success: false, message: 'Please provide serviceIds array or updates array.' });
    }

    const type = visitChargeType === 'PAID' ? 'PAID' : 'FREE';
    const amt = type === 'PAID' ? Math.max(0, Number(visitChargeAmount) || 0) : 0;

    const result = await Service.updateMany(
      { _id: { $in: serviceIds } },
      {
        $set: {
          visitChargeType: type,
          visitChargeAmount: amt,
        },
      }
    );

    const adminUser = (req as any).user;
    await PricingAuditLog.create({
      adminId: adminUser?._id,
      adminName: adminUser?.name || 'Administrator',
      adminEmail: adminUser?.email,
      targetType: 'SERVICE',
      targetId: adminUser?._id,
      targetName: `Bulk Update (${result.modifiedCount} services)`,
      oldValues: {},
      newValues: { serviceIdsCount: serviceIds.length, modifiedCount: result.modifiedCount, visitChargeType: type, visitChargeAmount: amt },
      reason: reason || `Bulk set visit charges to ${type} (₹${amt}) for ${result.modifiedCount} services`,
    });

    return res.json({
      success: true,
      message: `Successfully set visit charges to ${type}${type === 'PAID' ? ` (₹${amt})` : ''} for ${result.modifiedCount} services.`,
      modifiedCount: result.modifiedCount,
    });
  } catch (error) {
    next(error);
  }
};

// Admin: Toggle Service Status
export const toggleServiceStatus = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const service = await Service.findById(id);
    if (!service) {
      return res.status(404).json({ success: false, message: 'Service not found' });
    }

    service.isActive = !service.isActive;
    await service.save();

    const adminUser = (req as any).user;
    await PricingAuditLog.create({
      adminId: adminUser?._id,
      adminName: adminUser?.name || 'Administrator',
      adminEmail: adminUser?.email,
      targetType: 'SERVICE',
      targetId: service._id,
      targetName: service.name,
      oldValues: { isActive: !service.isActive },
      newValues: { isActive: service.isActive },
      reason: `Service status toggled to ${service.isActive ? 'Active' : 'Disabled'}`,
      version: service.pricingVersion || 1,
    });

    return res.json({ success: true, message: `Service ${service.isActive ? 'activated' : 'disabled'}`, service });
  } catch (error) {
    next(error);
  }
};

// Admin: Get Category-Level Default Pricing Configs
export const getCategoryPricingConfigs = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const categories = await ServiceCategory.find({ isActive: true }).sort({ displayOrder: 1 });
    const configs = await CategoryPricingConfig.find().populate('categoryId');

    const configMap = new Map<string, any>();
    configs.forEach((c) => {
      configMap.set(c.categorySlug, c);
    });

    const result = categories.map((cat) => {
      const existing = configMap.get(cat.slug);
      if (existing) return existing;

      // Built-in safe baseline default based on category slug
      const slug = cat.slug;
      let defaultType = 'PERCENTAGE';
      let defaultVal = 20;
      let defaultComm = 50;

      if (slug === 'physiotherapy' || slug === 'occupational-therapy') {
        defaultType = 'FIXED';
        defaultVal = 50;
        defaultComm = 50;
      }

      return {
        categoryId: cat,
        categorySlug: cat.slug,
        defaultCommissionType: defaultType,
        defaultCommissionValue: defaultVal,
        defaultPlatformCommission: defaultComm,
        plans: {
          SINGLE: { isActive: true },
          WEEKLY: { isActive: slug !== 'lab-test' },
          MONTHLY: { isActive: slug !== 'lab-test' },
        },
      };
    });

    return res.json({ success: true, configs: result });
  } catch (error) {
    next(error);
  }
};

// Admin: Update Category-Level Default Pricing Config
export const updateCategoryPricingConfig = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { categoryId } = req.params;
    const {
      defaultCommissionType,
      defaultCommissionValue,
      defaultPlatformCommission,
      defaultProviderPayoutShare,
      plans,
      reason,
    } = req.body;

    const category = await ServiceCategory.findById(categoryId);
    if (!category) {
      return res.status(404).json({ success: false, message: 'Category not found' });
    }

    let config = await CategoryPricingConfig.findOne({ categoryId });
    const oldValues = config ? config.toObject() : {};

    if (!config) {
      config = new CategoryPricingConfig({
        categoryId,
        categorySlug: category.slug,
        defaultCommissionType,
        defaultCommissionValue,
        defaultPlatformCommission,
        defaultProviderPayoutShare,
        plans,
        updatedBy: (req as any).user?._id,
      });
    } else {
      config.defaultCommissionType = defaultCommissionType;
      config.defaultCommissionValue = defaultCommissionValue;
      config.defaultPlatformCommission = defaultPlatformCommission;
      config.defaultProviderPayoutShare = defaultProviderPayoutShare;
      if (plans) config.plans = plans;
      config.updatedBy = (req as any).user?._id;
    }

    await config.save();

    // Log to PricingAuditLog
    const adminUser = (req as any).user;
    await PricingAuditLog.create({
      adminId: adminUser?._id,
      adminName: adminUser?.name || 'Administrator',
      adminEmail: adminUser?.email,
      targetType: 'CATEGORY',
      targetId: category._id,
      targetName: category.name,
      categoryName: category.name,
      oldValues,
      newValues: config.toObject(),
      reason: reason || 'Updated category default commission configuration',
      version: 1,
    });

    return res.json({ success: true, message: 'Category pricing defaults updated successfully', config });
  } catch (error) {
    next(error);
  }
};

// Admin: Get Pricing Audit Logs
export const getPricingAuditLogs = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { targetType, targetId, limit = 50, page = 1 } = req.query;
    const filter: any = {};
    if (targetType) filter.targetType = targetType;
    if (targetId) filter.targetId = targetId;

    const skip = (Number(page) - 1) * Number(limit);
    const logs = await PricingAuditLog.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(Number(limit));

    const total = await PricingAuditLog.countDocuments(filter);

    return res.json({ success: true, logs, total, page: Number(page), pages: Math.ceil(total / Number(limit)) });
  } catch (error) {
    next(error);
  }
};
