import { BookingPlan, BookingSource, BookingStatus, EngagementType, PrismaClient, ServiceMode } from '@prisma/client';
import { writeOutboxEvent } from '@vitlojas/shared-messaging';
import { NextFunction, Response } from 'express';
import { bookingConfig } from '../config';
import { BookingAuthRequest } from '../middlewares/contextAuth';
import {
  callInternalJson,
  fetchCatalogQuote,
  fetchCatalogServicesByIds,
  fetchPolicySnapshotFromCompliance,
  generateBookingNumber,
  generateStartOtp,
  redeemCouponInternal,
  serializeBooking,
  toNum,
  UUID_REGEX,
  validateBookingDateTimeIST,
} from '../utils/bookingUtils';

export class CartController {
  constructor(private readonly prisma: PrismaClient) {}

  private formatCart(cart: any) {
    if (!cart) {
      return { items: [], subtotal: 0, visitingCharge: 0, couponDiscount: 0, totalAmount: 0 };
    }
    return {
      ...cart,
      _id: cart.id,
      subtotal: toNum(cart.subtotal),
      visitingCharge: toNum(cart.visitingCharge),
      couponDiscount: toNum(cart.couponDiscount),
      totalAmount: toNum(cart.totalAmount),
      items: (cart.items || []).map((it: any) => ({
        ...it,
        _id: it.id,
        price: toNum(it.price),
        originalPrice: it.originalPrice != null ? toNum(it.originalPrice) : toNum(it.price),
        discountPercent: toNum(it.discountPercent),
      })),
    };
  }

  getCart = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const customerId = req.user!.id;
      const cart = await this.prisma.diagnosticCart.findUnique({
        where: { customerId },
        include: { items: true },
      });

      if (!cart || cart.items.length === 0) {
        return res.json({ success: true, cart: this.formatCart(cart) });
      }

      const quoteRes = await fetchCatalogQuote({
        labId: cart.labId,
        multiTestItems: cart.items.map((it) => ({ serviceId: it.serviceId })),
        couponDiscount: toNum(cart.couponDiscount),
        couponCode: cart.couponCode || undefined,
      });

      if (quoteRes.ok && quoteRes.data?.calculation) {
        const calc = quoteRes.data.calculation;
        const updated = await this.prisma.diagnosticCart.update({
          where: { id: cart.id },
          data: {
            subtotal: calc.customerPrice,
            visitingCharge: calc.visitingCharges,
            totalAmount: calc.finalPayableAmount,
          },
          include: { items: true },
        });
        return res.json({ success: true, cart: this.formatCart(updated), calc });
      }

      return res.json({ success: true, cart: this.formatCart(cart) });
    } catch (err) {
      return next(err);
    }
  };

  addToCart = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const customerId = req.user!.id;
      const { serviceId, labId, replaceCart, switchCentre } = req.body || {};

      if (!serviceId || !UUID_REGEX.test(String(serviceId))) {
        return res.status(400).json({ success: false, message: 'Valid serviceId UUID is required' });
      }
      if (!labId || !UUID_REGEX.test(String(labId))) {
        return res.status(400).json({ success: false, message: 'Valid labId (diagnostic centre) UUID is required' });
      }

      const [srvRes, labRes] = await Promise.all([
        fetchCatalogServicesByIds([String(serviceId)]),
        callInternalJson<{ success: boolean; pricing?: any }>(
          `${bookingConfig.directoryServiceUrl}/api/v1/labs/internal/${encodeURIComponent(String(labId))}/pricing`
        ),
      ]);

      const service = srvRes.data?.services?.[0];
      if (!service) {
        return res.status(404).json({ success: false, message: 'Diagnostic test not found' });
      }

      const customPricingList = labRes.data?.pricing?.customPricing || [];
      const resolvedLabId = labRes.data?.pricing?.labId || String(labId);

      const existingCart = await this.prisma.diagnosticCart.findUnique({
        where: { customerId },
        include: { items: true },
      });

      if (existingCart && existingCart.items.length > 0 && existingCart.labId !== resolvedLabId) {
        if (replaceCart !== true && switchCentre !== true) {
          return res.status(409).json({
            success: false,
            conflict: 'DIFFERENT_CENTRE',
            message:
              'Your cart already contains tests from another Diagnostic Centre. You can only order tests from one diagnostic centre at a time.',
            existingLabId: existingCart.labId,
          });
        }
      }

      if (existingCart && existingCart.items.some((it) => it.serviceId === String(serviceId)) && existingCart.labId === resolvedLabId) {
        return res.status(400).json({ success: false, message: 'This test is already in your cart' });
      }

      const customEntry = customPricingList.find((cp: any) => cp.serviceId === service.id && cp.isEnabled);
      const itemPrice = customEntry?.customPrice != null ? Number(customEntry.customPrice) : Number(service.basePrice);

      const savedCart = await this.prisma.$transaction(async (tx) => {
        let cart = existingCart;
        if (!cart) {
          cart = await tx.diagnosticCart.create({
            data: { customerId, labId: resolvedLabId },
            include: { items: true },
          });
        } else if (cart.labId !== resolvedLabId) {
          await tx.diagnosticCartItem.deleteMany({ where: { cartId: cart.id } });
          cart = await tx.diagnosticCart.update({
            where: { id: cart.id },
            data: { labId: resolvedLabId, couponCode: null, couponDiscount: 0 },
            include: { items: true },
          });
        }

        await tx.diagnosticCartItem.create({
          data: {
            cartId: cart.id,
            serviceId: service.id,
            name: service.name,
            serviceName: service.name,
            price: itemPrice,
            originalPrice: service.originalPrice ?? service.basePrice,
            discountPercent: service.discountPercent ?? 0,
            testCategory: service.testCategory || 'General Pathology',
          },
        });

        return tx.diagnosticCart.findUniqueOrThrow({
          where: { id: cart.id },
          include: { items: true },
        });
      }, { maxWait: 10000, timeout: 15000 });

      const quoteRes = await fetchCatalogQuote({
        labId: resolvedLabId,
        multiTestItems: savedCart.items.map((it) => ({ serviceId: it.serviceId })),
        couponDiscount: toNum(savedCart.couponDiscount),
      });

      let finalCart = savedCart;
      if (quoteRes.ok && quoteRes.data?.calculation) {
        const c = quoteRes.data.calculation;
        finalCart = await this.prisma.diagnosticCart.update({
          where: { id: savedCart.id },
          data: {
            subtotal: c.customerPrice,
            visitingCharge: c.visitingCharges,
            totalAmount: c.finalPayableAmount,
          },
          include: { items: true },
        });
      }

      return res.json({
        success: true,
        message: 'Test added to cart',
        cart: this.formatCart(finalCart),
        calc: quoteRes.data?.calculation,
      });
    } catch (err) {
      return next(err);
    }
  };

  batchSetCart = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const customerId = req.user!.id;
      const { labId, serviceIds } = req.body || {};

      if (!labId || !UUID_REGEX.test(String(labId)) || !Array.isArray(serviceIds) || serviceIds.length === 0) {
        return res.status(400).json({ success: false, message: 'Valid labId and non-empty serviceIds array are required' });
      }

      const [srvRes, labRes] = await Promise.all([
        fetchCatalogServicesByIds(serviceIds.map(String)),
        callInternalJson<{ success: boolean; pricing?: any }>(
          `${bookingConfig.directoryServiceUrl}/api/v1/labs/internal/${encodeURIComponent(String(labId))}/pricing`
        ),
      ]);

      const services = srvRes.data?.services || [];
      if (services.length !== serviceIds.length) {
        return res.status(400).json({ success: false, message: 'One or more selected tests are invalid or inactive' });
      }

      const customPricingList = labRes.data?.pricing?.customPricing || [];
      const resolvedLabId = labRes.data?.pricing?.labId || String(labId);

      const updatedCart = await this.prisma.$transaction(async (tx) => {
        const cart = await tx.diagnosticCart.upsert({
          where: { customerId },
          create: { customerId, labId: resolvedLabId },
          update: { labId: resolvedLabId, couponCode: null, couponDiscount: 0 },
        });

        await tx.diagnosticCartItem.deleteMany({ where: { cartId: cart.id } });
        for (const srv of services) {
          const cp = customPricingList.find((p: any) => p.serviceId === srv.id && p.isEnabled);
          const itemPrice = cp?.customPrice != null ? Number(cp.customPrice) : Number(srv.basePrice);
          await tx.diagnosticCartItem.create({
            data: {
              cartId: cart.id,
              serviceId: srv.id,
              name: srv.name,
              serviceName: srv.name,
              price: itemPrice,
              originalPrice: srv.originalPrice ?? srv.basePrice,
              discountPercent: srv.discountPercent ?? 0,
              testCategory: srv.testCategory || 'General Pathology',
            },
          });
        }

        return tx.diagnosticCart.findUniqueOrThrow({ where: { id: cart.id }, include: { items: true } });
      }, { maxWait: 10000, timeout: 15000 });

      const quoteRes = await fetchCatalogQuote({
        labId: resolvedLabId,
        multiTestItems: updatedCart.items.map((it) => ({ serviceId: it.serviceId })),
      });

      let finalCart = updatedCart;
      if (quoteRes.ok && quoteRes.data?.calculation) {
        const c = quoteRes.data.calculation;
        finalCart = await this.prisma.diagnosticCart.update({
          where: { id: updatedCart.id },
          data: {
            subtotal: c.customerPrice,
            visitingCharge: c.visitingCharges,
            totalAmount: c.finalPayableAmount,
          },
          include: { items: true },
        });
      }

      return res.json({
        success: true,
        message: `Diagnostic cart updated with ${finalCart.items.length} tests.`,
        cart: this.formatCart(finalCart),
      });
    } catch (err) {
      return next(err);
    }
  };

  removeFromCart = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const customerId = req.user!.id;
      const { serviceId } = req.params;

      const cart = await this.prisma.diagnosticCart.findUnique({
        where: { customerId },
        include: { items: true },
      });
      if (!cart) {
        return res.status(404).json({ success: false, message: 'Cart not found' });
      }

      await this.prisma.diagnosticCartItem.deleteMany({
        where: { cartId: cart.id, serviceId },
      });

      const remaining = await this.prisma.diagnosticCart.findUniqueOrThrow({
        where: { id: cart.id },
        include: { items: true },
      });

      if (remaining.items.length === 0) {
        const cleared = await this.prisma.diagnosticCart.update({
          where: { id: cart.id },
          data: { subtotal: 0, visitingCharge: 0, couponCode: null, couponDiscount: 0, totalAmount: 0 },
          include: { items: true },
        });
        return res.json({ success: true, message: 'Item removed from cart', cart: this.formatCart(cleared) });
      }

      const quoteRes = await fetchCatalogQuote({
        labId: remaining.labId,
        multiTestItems: remaining.items.map((it) => ({ serviceId: it.serviceId })),
        couponDiscount: toNum(remaining.couponDiscount),
      });

      let finalCart = remaining;
      if (quoteRes.ok && quoteRes.data?.calculation) {
        const c = quoteRes.data.calculation;
        finalCart = await this.prisma.diagnosticCart.update({
          where: { id: remaining.id },
          data: {
            subtotal: c.customerPrice,
            visitingCharge: c.visitingCharges,
            totalAmount: c.finalPayableAmount,
          },
          include: { items: true },
        });
      }

      return res.json({
        success: true,
        message: 'Item removed from cart',
        cart: this.formatCart(finalCart),
        calc: quoteRes.data?.calculation,
      });
    } catch (err) {
      return next(err);
    }
  };

  clearCart = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const customerId = req.user!.id;
      await this.prisma.diagnosticCart.deleteMany({ where: { customerId } });
      return res.json({ success: true, message: 'Cart cleared successfully' });
    } catch (err) {
      return next(err);
    }
  };

  applyCouponToCart = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const customerId = req.user!.id;
      const code = String(req.body?.code || '').trim().toUpperCase();
      if (!code) {
        return res.status(400).json({ success: false, message: 'Coupon code is required' });
      }

      const cart = await this.prisma.diagnosticCart.findUnique({
        where: { customerId },
        include: { items: true },
      });
      if (!cart || cart.items.length === 0) {
        return res.status(400).json({ success: false, message: 'Cart is empty' });
      }

      const valRes = await callInternalJson<{ success: boolean; impact?: any; coupon?: any; message?: string }>(
        `${bookingConfig.catalogServiceUrl}/api/v1/coupons/validate`,
        {
          method: 'POST',
          headers: {
            'x-user-id': customerId,
            'x-user-role': req.user!.role,
          },
          body: JSON.stringify({
            code,
            customerId,
            categorySlug: 'lab-test',
            plan: 'SINGLE',
            amount: toNum(cart.subtotal),
          }),
        }
      );

      if (!valRes.ok || !valRes.data?.impact) {
        return res.status(valRes.status || 400).json({
          success: false,
          message: valRes.data?.message || 'Invalid or inapplicable coupon code',
        });
      }

      const discount = Number(valRes.data.impact.discountAmount) || 0;
      const quoteRes = await fetchCatalogQuote({
        labId: cart.labId,
        multiTestItems: cart.items.map((it) => ({ serviceId: it.serviceId })),
        couponDiscount: discount,
        couponCode: code,
      });

      const c = quoteRes.data?.calculation;
      const updated = await this.prisma.diagnosticCart.update({
        where: { id: cart.id },
        data: {
          couponCode: code,
          couponDiscount: discount,
          subtotal: c ? c.customerPrice : cart.subtotal,
          visitingCharge: c ? c.visitingCharges : cart.visitingCharge,
          totalAmount: c ? c.finalPayableAmount : Math.max(0, toNum(cart.subtotal) + toNum(cart.visitingCharge) - discount),
        },
        include: { items: true },
      });

      return res.json({
        success: true,
        message: `Coupon "${code}" applied! You saved ₹${discount}`,
        cart: this.formatCart(updated),
        calc: c,
      });
    } catch (err) {
      return next(err);
    }
  };

  checkoutCart = async (req: BookingAuthRequest, res: Response, next: NextFunction) => {
    try {
      const customerId = req.user!.id;
      const { serviceAddress, bookingDate, timeSlot, notes, serviceCategoryId } = req.body || {};

      if (!serviceAddress || !bookingDate || !timeSlot?.startTime) {
        return res.status(400).json({
          success: false,
          message: 'serviceAddress, bookingDate and timeSlot are mandatory for sample collection checkout.',
        });
      }

      const slotCheck = validateBookingDateTimeIST(String(bookingDate), String(timeSlot.startTime));
      if (!slotCheck.valid) {
        return res.status(400).json({ success: false, message: slotCheck.message });
      }

      const cart = await this.prisma.diagnosticCart.findUnique({
        where: { customerId },
        include: { items: true },
      });
      if (!cart || cart.items.length === 0) {
        return res.status(400).json({ success: false, message: 'Your cart is empty. Add blood tests before checkout.' });
      }

      const quoteRes = await fetchCatalogQuote({
        labId: cart.labId,
        multiTestItems: cart.items.map((it) => ({ serviceId: it.serviceId })),
        couponDiscount: toNum(cart.couponDiscount),
        couponCode: cart.couponCode || undefined,
      });

      if (!quoteRes.ok || !quoteRes.data?.calculation) {
        return res.status(503).json({ success: false, message: 'Unable to calculate authoritative pricing for checkout.' });
      }

      const calc = quoteRes.data.calculation;
      const policySnapshot = await fetchPolicySnapshotFromCompliance();
      const serviceOtp = generateStartOtp();
      const resolvedCategoryId =
        serviceCategoryId && UUID_REGEX.test(String(serviceCategoryId)) ? String(serviceCategoryId) : cart.items[0].serviceId;

      const labProfileRes = await callInternalJson<{ success: boolean; lab?: any }>(
        `${bookingConfig.directoryServiceUrl}/api/v1/labs/${encodeURIComponent(cart.labId)}`
      );
      const labOwnerUserId = labProfileRes.data?.lab?.userId || null;

      let booking: any;
      for (let attempt = 0; attempt < 3; attempt++) {
        const bookingNumber = generateBookingNumber();
        try {
          booking = await this.prisma.$transaction(
            async (tx) => {
              // Claim/delete the cart atomically inside tx first so concurrent checkouts return 409 instead of P2025 (500).
              const claimed = await tx.diagnosticCart.deleteMany({ where: { id: cart.id } });
              if (claimed.count === 0) {
                const err: any = new Error('Your cart was already checked out or cleared.');
                err.statusCode = 409;
                throw err;
              }

              const created = await tx.booking.create({
                data: {
                  bookingNumber,
                  bookingSource: BookingSource.ONLINE,
                  createdById: customerId,
                  customerId,
                  customerCarePulseId: req.user?.carePulseId || null,
                  customerDetails: {
                    name: req.body?.customerName || 'Customer',
                    phone: req.body?.customerPhone || '',
                    email: req.user?.email || '',
                  },
                  labId: cart.labId,
                  labOwnerUserId,
                  serviceCategoryId: resolvedCategoryId,
                  serviceId: cart.items[0].serviceId,
                  serviceMode: ServiceMode.HOME_VISIT,
                  engagementType: EngagementType.ONE_TIME,
                  bookingPlan: BookingPlan.SINGLE,
                  planType: BookingPlan.SINGLE,
                  serviceAddress,
                  bookingDate: String(bookingDate),
                  startTime: String(timeSlot.startTime),
                  endTime: String(timeSlot.endTime || '10:00'),
                  baseFee: calc.customerPrice,
                  homeCollectionFee: calc.visitingCharges,
                  visitCharges: calc.visitingCharges,
                  visitChargeType: calc.visitingCharges === 0 ? 'FREE' : 'PAID',
                  discountFee: calc.discountAmount,
                  totalAmount: calc.finalPayableAmount,
                  perVisitPrice: calc.finalPayableAmount,
                  scheduledVisitsCount: 1,
                  discountPercent: calc.discountPercent,
                  platformFee: calc.platformCommission,
                  platformCommission: calc.platformCommission,
                  providerAmount: calc.providerEarnings,
                  couponCode: cart.couponCode,
                  couponDiscount: cart.couponDiscount,
                  pricingRules: calc,
                  policySnapshot: policySnapshot as any,
                  serviceOtp,
                  serviceOtpHash: serviceOtp,
                  status: BookingStatus.REQUESTED,
                  sampleCollectionStatus: 'PENDING',
                  notes: notes ? String(notes) : null,
                  items: {
                    create: cart.items.map((it) => ({
                      serviceId: it.serviceId,
                      name: it.name,
                      serviceName: it.serviceName || it.name,
                      price: it.price,
                      originalPrice: it.originalPrice,
                      discountPercent: it.discountPercent,
                      testCategory: it.testCategory,
                    })),
                  },
                  statusHistory: {
                    create: {
                      status: BookingStatus.REQUESTED,
                      changedBy: customerId,
                      notes: `Diagnostic multi-test booking created with ${cart.items.length} tests.`,
                    },
                  },
                },
                include: { items: true, statusHistory: true },
              });

              await writeOutboxEvent(tx, {
                eventType: 'booking.created',
                aggregateId: created.id,
                payload: {
                  bookingId: created.id,
                  bookingNumber: created.bookingNumber,
                  customerId,
                  labId: cart.labId,
                  labOwnerUserId,
                  totalAmount: toNum(created.totalAmount),
                  testCount: cart.items.length,
                  bookingDate: created.bookingDate,
                },
              });

              return created;
            },
            { maxWait: 10000, timeout: 20000 }
          );
          break;
        } catch (txErr: any) {
          if (txErr?.code === 'P2002' && attempt < 2) {
            continue;
          }
          throw txErr;
        }
      }

      if (cart.couponCode) {
        await redeemCouponInternal({
          couponCode: cart.couponCode,
          customerId,
          bookingId: booking.id,
        }).catch(() => {});
      }

      return res.status(201).json({
        success: true,
        message: 'Diagnostic booking created successfully! Your order has been placed with the diagnostic centre.',
        booking: serializeBooking(booking),
      });
    } catch (err) {
      return next(err);
    }
  };
}
