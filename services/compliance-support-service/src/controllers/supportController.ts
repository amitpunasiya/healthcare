import { ChatSender, ComplaintPriority, ComplaintStatus, ComplaintType, PrismaClient } from '@prisma/client';
import { writeOutboxEvent } from '@vitlojas/shared-messaging';
import crypto from 'crypto';
import { NextFunction, Response } from 'express';
import { complianceConfig } from '../config';
import { ComplianceAuthRequest } from '../middlewares/contextAuth';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class SupportController {
  constructor(private readonly prisma: PrismaClient) {}

  private buildDeterministicChatbotReply(message: string, role: string): { reply: string; actions: Array<{ label: string; route: string }> } {
    const q = message.toLowerCase();
    const r = role.toUpperCase();

    if (q.includes('emergency') || q.includes('ambulance') || q.includes('112') || q.includes('sos')) {
      return {
        reply:
          'If you are experiencing a medical or physical safety emergency, call National Emergency Helpline 112 immediately. You can also submit an urgent Safety Report from your Safety section.',
        actions: [{ label: 'Open Safety Center', route: r === 'CUSTOMER' ? '/customer/safety' : '/provider/safety' }],
      };
    }

    if (r === 'PROVIDER' || r === 'CLINIC') {
      if (q.includes('cash') || q.includes('settlement') || q.includes('due') || q.includes('Commission'.toLowerCase()) || q.includes('earning')) {
        return {
          reply:
            'For cash bookings collected directly from patients, the platform commission is tracked in Payments & Earnings and due within 24 hours. Clearing overdue settlements automatically lifts any booking-acceptance restriction.',
          actions: [{ label: 'View Payments & Earnings', route: '/provider/earnings' }],
        };
      }
      if (q.includes('kyc') || q.includes('document') || q.includes('verif') || q.includes('registration')) {
        return {
          reply:
            'You can inspect document verification status, re-upload any rejected certificate, or resume an incomplete registration step under Settings -> Registration Progress & Documents.',
          actions: [{ label: 'Registration & Verification', route: '/provider/profile' }],
        };
      }
      if (q.includes('complaint') || q.includes('patient') || q.includes('dispute')) {
        return {
          reply:
            'You can raise a formal complaint against a booking or patient with supporting attachments directly from the Complaints form in Help & Support.',
          actions: [{ label: 'Raise Complaint', route: '/provider/complaints' }],
        };
      }
      return {
        reply:
          'Vitlojas Provider Support here! I can assist with Online/Offline availability, 4-digit start OTP verification, cash settlements, KYC documents, team management (up to 10 staff), and booking disputes.',
        actions: [
          { label: 'Provider Dashboard', route: '/provider/dashboard' },
          { label: 'Provider Policies', route: '/provider/policies' },
        ],
      };
    }

    if (r === 'LAB' || r === 'LAB_EMPLOYEE') {
      if (q.includes('phlebotom') || q.includes('staff') || q.includes('employee') || q.includes('assign')) {
        return {
          reply:
            'Lab Owners can manage up to 10 verified phlebotomists under Phlebotomist Fleet and assign verified staff to blood sample bookings. Phlebotomists receive sample assignments in their Lab Employee Dashboard.',
          actions: [{ label: 'Manage Phlebotomist Fleet', route: '/owner/fleet' }],
        };
      }
      if (q.includes('350') || q.includes('visiting') || q.includes('charge') || q.includes('test')) {
        return {
          reply:
            'Home blood test orders strictly above ₹350 (> ₹350) include FREE home sample collection. Orders at ₹350 or below (<= ₹350) incur a visiting charge.',
          actions: [{ label: 'Lab Policies', route: '/owner/policies' }],
        };
      }
      return {
        reply:
          'Vitlojas Diagnostics Support here! Ask me about Phlebotomist Fleet management, sample collection OTP workflow, ₹350 free home collection rules, digital reports, or settlements.',
        actions: [{ label: 'Diagnostic Dashboard', route: '/owner/dashboard' }],
      };
    }

    // Default: CUSTOMER (Patient)
    if (q.includes('cancel') || q.includes('refund')) {
      return {
        reply:
          'Bookings cancelled before a professional accepts receive a 100% free cancellation. Once a professional arrives at your home, normal cancellation locks and you can raise a dispute/refund request for non-arrival or service issues.',
        actions: [
          { label: 'My Bookings', route: '/bookings' },
          { label: 'Patient Policies', route: '/customer/policies' },
        ],
      };
    }
    if (q.includes('payment') || q.includes('pay') || q.includes('otp')) {
      return {
        reply:
          'For home visits, share your 4-digit start OTP with the verified professional only after they arrive. Online payment opens cleanly after service execution, and transaction receipts appear under Payments & Transactions.',
        actions: [{ label: 'Payments & Transactions', route: '/customer/payments' }],
      };
    }
    if (q.includes('report') || q.includes('blood') || q.includes('lab')) {
      return {
        reply:
          'Blood sample orders strictly above ₹350 (> ₹350) qualify for free home sample collection! Orders at or below ₹350 carry a visiting charge. Once your lab completes testing, verified digital reports appear in your booking details.',
        actions: [{ label: 'Book Laboratory Tests', route: '/labs' }],
      };
    }

    return {
      reply:
        'Hello! I am the Vitlojas AI Health Assistant. How can I help you today with home-visit bookings, physiotherapy/elder care, laboratory test cart (free visit > ₹350), payments, or complaints?',
      actions: [
        { label: 'My Bookings', route: '/bookings' },
        { label: 'Raise Complaint', route: '/customer/complaints' },
      ],
    };
  }

  getSupportConfig = async (_req: ComplianceAuthRequest, res: Response) => {
    return res.json({
      success: true,
      config: {
        supportPhoneNumber: process.env.SUPPORT_PHONE_NUMBER || '+918120966578',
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
  };

  private async maybeEnhanceWithGemini(userPrompt: string, role: string, fallbackReply: string): Promise<string> {
    if (!complianceConfig.geminiApiKey) return fallbackReply;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(complianceConfig.geminiModel)}:generateContent?key=${encodeURIComponent(complianceConfig.geminiApiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: `You are Vitlojas Support Assistant for role=${role}. Never bypass booking OTP, payment verification, or role isolation rules. Concisely answer: ${userPrompt}`,
                  },
                ],
              },
            ],
          }),
          signal: controller.signal,
        }
      );
      clearTimeout(timer);
      if (!res.ok) return fallbackReply;
      const json: any = await res.json();
      const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
      return typeof text === 'string' && text.trim() ? text.trim() : fallbackReply;
    } catch {
      return fallbackReply;
    }
  }

  createChatSession = async (req: ComplianceAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const userRole = req.user!.role.toUpperCase();
      const title = req.body?.title ? String(req.body.title).trim().slice(0, 80) : 'New Support Conversation';
      const welcome = this.buildDeterministicChatbotReply('hello', userRole);

      const session = await this.prisma.supportChatSession.create({
        data: {
          userId,
          userRole,
          title,
          lastMessageAt: new Date(),
          messages: {
            create: [
              {
                sender: ChatSender.BOT,
                text: welcome.reply,
                actions: welcome.actions,
              },
            ],
          },
        },
        include: { messages: { orderBy: { createdAt: 'asc' } } },
      });

      return res.status(201).json({
        success: true,
        session: { ...session, _id: session.id },
      });
    } catch (err) {
      return next(err);
    }
  };

  getChatSessions = async (req: ComplianceAuthRequest, res: Response, next: NextFunction) => {
    try {
      const sessions = await this.prisma.supportChatSession.findMany({
        where: { userId: req.user!.id },
        include: { messages: { orderBy: { createdAt: 'asc' } } },
        orderBy: { lastMessageAt: 'desc' },
        take: 30,
      });
      return res.json({
        success: true,
        sessions: sessions.map((s) => ({ ...s, _id: s.id })),
      });
    } catch (err) {
      return next(err);
    }
  };

  getChatSessionById = async (req: ComplianceAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { sessionId } = req.params;
      if (!UUID_REGEX.test(sessionId)) return res.status(400).json({ success: false, message: 'Invalid sessionId UUID' });

      const session = await this.prisma.supportChatSession.findUnique({
        where: { id: sessionId },
        include: { messages: { orderBy: { createdAt: 'asc' } } },
      });
      if (!session) return res.status(404).json({ success: false, message: 'Chat session not found' });
      if (session.userId !== req.user!.id && req.user!.role.toUpperCase() !== 'ADMIN') {
        return res.status(403).json({
          success: false,
          code: 'CHAT_SESSION_ISOLATION',
          message: 'Access denied: you cannot view another user chat history.',
        });
      }

      return res.json({ success: true, session: { ...session, _id: session.id } });
    } catch (err) {
      return next(err);
    }
  };

  deleteChatSession = async (req: ComplianceAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { sessionId } = req.params;
      if (!UUID_REGEX.test(sessionId)) return res.status(400).json({ success: false, message: 'Invalid sessionId UUID' });
      const session = await this.prisma.supportChatSession.findUnique({ where: { id: sessionId } });
      if (!session) return res.status(404).json({ success: false, message: 'Chat session not found' });
      if (session.userId !== req.user!.id && req.user!.role.toUpperCase() !== 'ADMIN') {
        return res.status(403).json({ success: false, message: 'Access denied' });
      }
      await this.prisma.supportChatSession.delete({ where: { id: sessionId } });
      return res.json({ success: true, message: 'Chat session deleted' });
    } catch (err) {
      return next(err);
    }
  };

  postChatbotMessage = async (req: ComplianceAuthRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const userRole = req.user!.role.toUpperCase();
      const { message, sessionId } = req.body || {};
      const cleanMsg = String(message || '').trim();
      if (!cleanMsg) {
        return res.status(400).json({ success: false, message: 'Message text is required' });
      }

      let session: any = null;
      if (sessionId && UUID_REGEX.test(String(sessionId))) {
        session = await this.prisma.supportChatSession.findUnique({ where: { id: String(sessionId) } });
        if (session && session.userId !== userId) {
          return res.status(403).json({
            success: false,
            code: 'CHAT_SESSION_ISOLATION',
            message: 'You cannot post into another user chat session.',
          });
        }
      }

      const deterministic = this.buildDeterministicChatbotReply(cleanMsg, userRole);
      const replyText = await this.maybeEnhanceWithGemini(cleanMsg, userRole, deterministic.reply);
      const now = new Date();

      const savedSession = await this.prisma.$transaction(async (tx) => {
        const s =
          session ||
          (await tx.supportChatSession.create({
            data: {
              userId,
              userRole,
              title: cleanMsg.slice(0, 60),
              lastMessageAt: now,
            },
          }));

        await tx.supportChatMessage.createMany({
          data: [
            { sessionId: s.id, sender: ChatSender.USER, text: cleanMsg, actions: [] },
            { sessionId: s.id, sender: ChatSender.BOT, text: replyText, actions: deterministic.actions as any },
          ],
        });

        return tx.supportChatSession.update({
          where: { id: s.id },
          data: { lastMessageAt: now },
          include: { messages: { orderBy: { createdAt: 'asc' } } },
        });
      });

      return res.json({
        success: true,
        reply: replyText,
        actions: deterministic.actions,
        role: userRole,
        session: { ...savedSession, _id: savedSession.id },
      });
    } catch (err) {
      return next(err);
    }
  };

  getReportableTargets = async (req: ComplianceAuthRequest, res: Response, next: NextFunction) => {
    try {
      const url = `${complianceConfig.bookingServiceUrl}/api/v1/bookings/internal/support/targets?userId=${encodeURIComponent(req.user!.id)}&role=${encodeURIComponent(req.user!.role)}`;
      const r = await fetch(url, {
        headers: { 'x-internal-service-secret': complianceConfig.internalServiceSecret },
      });
      if (!r.ok) {
        return res.json({ success: true, targets: [] });
      }
      const data: any = await r.json();
      return res.json({ success: true, targets: data?.targets || [] });
    } catch {
      return res.json({ success: true, targets: [] });
    }
  };

  createComplaint = async (req: ComplianceAuthRequest, res: Response, next: NextFunction) => {
    try {
      const reporterId = req.user!.id;
      const reporterRole = req.user!.role.toUpperCase();
      const { type, reportedUserId, reportedUserRole, bookingId, category, subject, description, attachments, priority } =
        req.body || {};

      if (!subject || !description) {
        return res.status(400).json({ success: false, message: 'subject and description are required' });
      }

      if (bookingId && UUID_REGEX.test(String(bookingId))) {
        const bRes = await fetch(`${complianceConfig.bookingServiceUrl}/api/v1/bookings/internal/${encodeURIComponent(String(bookingId))}`, {
          headers: { 'x-internal-service-secret': complianceConfig.internalServiceSecret },
        }).catch(() => null);
        if (bRes && bRes.ok) {
          const bData: any = await bRes.json();
          const b = bData?.booking;
          if (b && reporterRole !== 'ADMIN') {
            const participated =
              b.customerId === reporterId ||
              b.providerId === reporterId ||
              b.assignedProviderId === reporterId ||
              b.labOwnerUserId === reporterId ||
              b.assignedEmployeeId === reporterId;
            if (!participated) {
              return res.status(403).json({
                success: false,
                code: 'COMPLAINT_BOOKING_OWNERSHIP_DENIED',
                message: 'You can only file a booking complaint for bookings you participated in.',
              });
            }
          }
        }
      }

      const defaultType =
        reporterRole === 'PROVIDER' || reporterRole === 'LAB'
          ? ComplaintType.CUSTOMER_COMPLAINT
          : ComplaintType.PROVIDER_COMPLAINT;
      const rawType = type ? String(type).toUpperCase() : defaultType;
      const typeEnum = rawType in ComplaintType ? (rawType as ComplaintType) : defaultType;

      const rawPrio = priority ? String(priority).toUpperCase() : 'MEDIUM';
      const prioEnum = rawPrio in ComplaintPriority ? (rawPrio as ComplaintPriority) : ComplaintPriority.MEDIUM;

      const complaintNumber = `CMP-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomInt(1000, 9999)}`;

      const created = await this.prisma.$transaction(async (tx) => {
        const cmp = await tx.complaint.create({
          data: {
            complaintNumber,
            type: typeEnum,
            reporterId,
            reporterRole,
            reporterCarePulseId: req.user?.carePulseId || null,
            reportedUserId: reportedUserId && UUID_REGEX.test(String(reportedUserId)) ? String(reportedUserId) : null,
            reportedUserRole: reportedUserRole ? String(reportedUserRole).toUpperCase() : null,
            bookingId: bookingId && UUID_REGEX.test(String(bookingId)) ? String(bookingId) : null,
            category: category ? String(category) : 'Service Dispute',
            subject: String(subject).trim(),
            description: String(description).trim(),
            attachments: Array.isArray(attachments) ? attachments.map(String) : [],
            status: ComplaintStatus.OPEN,
            priority: prioEnum,
          },
        });

        await tx.complianceAuditLog.create({
          data: {
            actorUserId: reporterId,
            actorRole: reporterRole,
            action: 'COMPLAINT_CREATED',
            targetType: 'Complaint',
            targetId: cmp.id,
            reason: `Submitted ${cmp.complaintNumber}: ${cmp.subject}`,
          },
        });

        await writeOutboxEvent(tx, {
          eventType: 'compliance.complaint.created',
          aggregateId: cmp.id,
          payload: {
            complaintId: cmp.id,
            complaintNumber: cmp.complaintNumber,
            reporterId,
            reporterRole,
            reportedUserId: cmp.reportedUserId,
            bookingId: cmp.bookingId,
            priority: cmp.priority,
          },
        });

        return cmp;
      });

      return res.status(201).json({
        success: true,
        message: `Complaint ${complaintNumber} filed successfully`,
        complaint: { ...created, _id: created.id },
      });
    } catch (err) {
      return next(err);
    }
  };

  getMyComplaints = async (req: ComplianceAuthRequest, res: Response, next: NextFunction) => {
    try {
      const complaints = await this.prisma.complaint.findMany({
        where: { reporterId: req.user!.id },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      return res.json({
        success: true,
        complaints: complaints.map((c) => ({ ...c, _id: c.id })),
      });
    } catch (err) {
      return next(err);
    }
  };

  getComplaintById = async (req: ComplianceAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) return res.status(400).json({ success: false, message: 'Invalid complaint UUID' });
      const complaint = await this.prisma.complaint.findUnique({ where: { id } });
      if (!complaint) return res.status(404).json({ success: false, message: 'Complaint not found' });
      if (complaint.reporterId !== req.user!.id && req.user!.role.toUpperCase() !== 'ADMIN') {
        return res.status(403).json({ success: false, message: 'Access denied' });
      }
      return res.json({ success: true, complaint: { ...complaint, _id: complaint.id } });
    } catch (err) {
      return next(err);
    }
  };

  getAdminComplaints = async (req: ComplianceAuthRequest, res: Response, next: NextFunction) => {
    try {
      const status = req.query.status ? String(req.query.status).toUpperCase() : undefined;
      const where: any = {};
      if (status && status in ComplaintStatus) where.status = status as ComplaintStatus;
      const complaints = await this.prisma.complaint.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: 200,
      });
      return res.json({
        success: true,
        complaints: complaints.map((c) => ({ ...c, _id: c.id })),
      });
    } catch (err) {
      return next(err);
    }
  };

  updateAdminComplaint = async (req: ComplianceAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      if (!UUID_REGEX.test(id)) return res.status(400).json({ success: false, message: 'Invalid complaint UUID' });
      const existing = await this.prisma.complaint.findUnique({ where: { id } });
      if (!existing) return res.status(404).json({ success: false, message: 'Complaint not found' });

      const { status, priority, adminNotes } = req.body || {};
      const statusRaw = status ? String(status).toUpperCase() : existing.status;
      const prioRaw = priority ? String(priority).toUpperCase() : existing.priority;

      const updated = await this.prisma.$transaction(async (tx) => {
        const cmp = await tx.complaint.update({
          where: { id },
          data: {
            status: statusRaw in ComplaintStatus ? (statusRaw as ComplaintStatus) : existing.status,
            priority: prioRaw in ComplaintPriority ? (prioRaw as ComplaintPriority) : existing.priority,
            adminNotes: adminNotes !== undefined ? String(adminNotes) : existing.adminNotes,
            resolvedAt: statusRaw === 'RESOLVED' || statusRaw === 'CLOSED' ? new Date() : existing.resolvedAt,
            resolvedById: statusRaw === 'RESOLVED' || statusRaw === 'CLOSED' ? req.user!.id : existing.resolvedById,
          },
        });

        await tx.complianceAuditLog.create({
          data: {
            actorUserId: req.user!.id,
            actorRole: 'ADMIN',
            action: 'COMPLAINT_UPDATED',
            targetType: 'Complaint',
            targetId: cmp.id,
            reason: `Status -> ${cmp.status}`,
          },
        });

        await writeOutboxEvent(tx, {
          eventType: 'compliance.complaint.updated',
          aggregateId: cmp.id,
          payload: {
            complaintId: cmp.id,
            complaintNumber: cmp.complaintNumber,
            userId: cmp.reporterId,
            title: `Complaint ${cmp.complaintNumber} Updated`,
            message: `Your complaint status is now ${cmp.status}.`,
            status: cmp.status,
          },
        });

        return cmp;
      });

      return res.json({ success: true, complaint: { ...updated, _id: updated.id } });
    } catch (err) {
      return next(err);
    }
  };

  getInternalUserComplaints = async (req: ComplianceAuthRequest, res: Response, next: NextFunction) => {
    try {
      const { userId } = req.params;
      if (!UUID_REGEX.test(userId)) {
        return res.status(400).json({ success: false, message: 'Valid userId UUID required' });
      }
      const complaints = await this.prisma.complaint.findMany({
        where: { OR: [{ reporterId: userId }, { reportedUserId: userId }] },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      return res.json({
        success: true,
        count: complaints.length,
        complaints: complaints.map((c) => ({ ...c, _id: c.id })),
      });
    } catch (err) {
      return next(err);
    }
  };
}
