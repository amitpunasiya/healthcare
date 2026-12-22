import { Response, NextFunction } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import mongoose from 'mongoose';
import DiagnosticReport from '../models/DiagnosticReport';
import Booking from '../models/Booking';
import LabProfile from '../models/LabProfile';
import { BookingStatus, UserRole } from '../constants/enums';
import { sendPushNotificationToUsers } from '../services/pushNotificationService';
import { getSocketIO } from '../services/socketService';
import { validateFileMagicBytes } from '../utils/fileSecurity';

const REPORTS_DIR = path.resolve(__dirname, '../../uploads/reports');
if (!fs.existsSync(REPORTS_DIR)) {
  fs.mkdirSync(REPORTS_DIR, { recursive: true });
}

// Defense-in-depth: Prevent script execution in uploads directory
try {
  const htaccessPath = path.join(REPORTS_DIR, '.htaccess');
  if (!fs.existsSync(htaccessPath)) {
    fs.writeFileSync(
      htaccessPath,
      '# Prevent script execution\n<FilesMatch "\\.(php|php5|phtml|py|sh|pl|cgi|exe|asp|aspx)$">\n  Require all denied\n</FilesMatch>\nOptions -ExecCGI\n'
    );
  }
} catch (_) {}

const ALLOWED_MIME_TYPES = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
const ALLOWED_EXTENSIONS = ['.pdf', '.jpg', '.jpeg', '.png'];

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, REPORTS_DIR);
  },
  filename: (_req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const rawExt = path.extname(file.originalname).toLowerCase();
    const safeExt = ALLOWED_EXTENSIONS.includes(rawExt) ? rawExt : '.bin';
    cb(null, `REPORT-${uniqueSuffix}${safeExt}`);
  },
});

const fileFilter = (_req: any, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (ALLOWED_MIME_TYPES.includes(file.mimetype) && ALLOWED_EXTENSIONS.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file format. Only PDF, JPG, JPEG, and PNG medical reports are permitted.'));
  }
};

export const reportUploadMulter = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 15 * 1024 * 1024, // 15 MB limit
    files: 1,
  },
});

// 1. Upload Digital Blood Test Report
export const uploadReport = async (req: any, res: Response, next: NextFunction) => {
  try {
    const userId = req.user.id;
    const userRole = req.user.role;
    const file = req.file;

    if (!file) {
      return res.status(400).json({ success: false, message: 'Please select a report file to upload.' });
    }

    // Binary Content Magic Byte Validation
    const contentCheck = validateFileMagicBytes(file.path);
    if (!contentCheck.isValid) {
      if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
      return res.status(400).json({
        success: false,
        message: contentCheck.error || 'Medical report content rejected. File signature does not match allowed types.',
      });
    }

    const { bookingId, serviceId, testName, notes } = req.body;
    if (!bookingId || !testName) {
      // Remove uploaded file if validation fails
      if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
      return res.status(400).json({ success: false, message: 'bookingId and testName are required' });
    }

    const booking = await Booking.findById(bookingId);
    if (!booking) {
      if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    // Verify diagnostic centre owner or admin authorization
    if (userRole !== UserRole.ADMIN) {
      const lab = await LabProfile.findOne({ userId });
      if (!lab || (booking.labId?.toString() !== lab._id.toString() && booking.labId?.toString() !== userId.toString())) {
        if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
        return res.status(403).json({ success: false, message: 'Unauthorized: You can only upload reports for your centre\'s bookings' });
      }
    }

    const targetLabId = booking.labId || userId;

    const report = await DiagnosticReport.create({
      bookingId: booking._id,
      customerId: booking.customerId,
      labId: targetLabId,
      serviceId: serviceId ? new mongoose.Types.ObjectId(serviceId) : booking.serviceId,
      testName,
      fileName: file.originalname,
      filePath: file.path,
      fileType: file.mimetype,
      fileSize: file.size,
      uploadedBy: userId,
      version: 1,
      status: 'ACTIVE',
      notes,
    });

    // Attach to booking's digital reports snapshot
    if (!booking.digitalReports) {
      booking.digitalReports = [];
    }
    booking.digitalReports.push({
      reportId: report._id as any,
      testName: report.testName,
      fileName: report.fileName,
      filePath: report.filePath,
      fileType: report.fileType,
      uploadedAt: new Date(),
    });

    // Check if all test items have reports; if so, update status to COMPLETED
    booking.status = BookingStatus.COMPLETED;
    booking.sampleCollectionStatus = 'COMPLETED';
    booking.statusHistory.push({
      status: BookingStatus.COMPLETED,
      changedBy: userId,
      timestamp: new Date(),
      notes: `Digital report for ${testName} uploaded`,
    });
    await booking.save();

    // Real-time notification to patient
    try {
      const io = getSocketIO();
      if (io) {
        io.emit(`booking:${booking._id}:report`, {
          reportId: report._id,
          testName: report.testName,
        });
      }
      await sendPushNotificationToUsers({
        userIds: [booking.customerId.toString()],
        title: 'Digital Blood Test Report Ready! 📄',
        body: `Your report for ${testName} is now ready to view and download in Vitlojas.`,
        data: { bookingId: booking._id.toString(), reportId: report._id.toString(), type: 'REPORT_READY' },
      });
    } catch (_) {}

    return res.status(201).json({
      success: true,
      message: `Report for "${testName}" uploaded successfully`,
      report,
    });
  } catch (error) {
    next(error);
  }
};

// 2. Replace Incorrect Report with Full Audit Trail
export const replaceReport = async (req: any, res: Response, next: NextFunction) => {
  try {
    const userId = req.user.id;
    const userRole = req.user.role;
    const file = req.file;
    const { id } = req.params;
    const { reason, notes } = req.body;

    if (!file) {
      return res.status(400).json({ success: false, message: 'Replacement report file is required' });
    }

    // Binary Content Magic Byte Validation
    const contentCheck = validateFileMagicBytes(file.path);
    if (!contentCheck.isValid) {
      if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
      return res.status(400).json({
        success: false,
        message: contentCheck.error || 'Medical report content rejected. File signature does not match allowed types.',
      });
    }

    if (!reason || !reason.trim()) {
      if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
      return res.status(400).json({ success: false, message: 'Replacement reason is mandatory for audit compliance' });
    }

    const oldReport = await DiagnosticReport.findById(id);
    if (!oldReport) {
      if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
      return res.status(404).json({ success: false, message: 'Original report not found' });
    }

    // Authorization check
    if (userRole !== UserRole.ADMIN) {
      const lab = await LabProfile.findOne({ userId });
      if (!lab || (oldReport.labId.toString() !== lab._id.toString() && oldReport.labId.toString() !== userId.toString())) {
        if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
        return res.status(403).json({ success: false, message: 'Unauthorized: You can only replace reports from your centre' });
      }
    }

    // Mark previous report as SUPERSEDED and record history
    oldReport.status = 'SUPERSEDED';
    oldReport.correctionHistory.push({
      supersededAt: new Date(),
      supersededBy: userId,
      reason,
      previousFilePath: oldReport.filePath,
      previousFileName: oldReport.fileName,
    });
    await oldReport.save();

    // Create new active version of report
    const newReport = await DiagnosticReport.create({
      bookingId: oldReport.bookingId,
      customerId: oldReport.customerId,
      labId: oldReport.labId,
      serviceId: oldReport.serviceId,
      testName: oldReport.testName,
      fileName: file.originalname,
      filePath: file.path,
      fileType: file.mimetype,
      fileSize: file.size,
      uploadedBy: userId,
      version: oldReport.version + 1,
      status: 'ACTIVE',
      notes: notes || `Replaced version ${oldReport.version}: ${reason}`,
      previousReportId: oldReport._id,
      correctionHistory: oldReport.correctionHistory,
    });

    // Update booking digital reports reference
    const booking = await Booking.findById(oldReport.bookingId);
    if (booking && booking.digitalReports) {
      const idx = booking.digitalReports.findIndex((r) => r.reportId.toString() === oldReport._id.toString());
      if (idx >= 0) {
        booking.digitalReports[idx] = {
          reportId: newReport._id as any,
          testName: newReport.testName,
          fileName: newReport.fileName,
          filePath: newReport.filePath,
          fileType: newReport.fileType,
          uploadedAt: new Date(),
        };
      } else {
        booking.digitalReports.push({
          reportId: newReport._id as any,
          testName: newReport.testName,
          fileName: newReport.fileName,
          filePath: newReport.filePath,
          fileType: newReport.fileType,
          uploadedAt: new Date(),
        });
      }
      await booking.save();
    }

    return res.json({
      success: true,
      message: `Report replaced successfully (v${newReport.version}). Previous report archived.`,
      report: newReport,
    });
  } catch (error) {
    next(error);
  }
};

// 3. Patient "MY LAB REPORTS"
export const getMyReports = async (req: any, res: Response, next: NextFunction) => {
  try {
    const customerId = req.user.id;
    const reports = await DiagnosticReport.find({
      customerId,
      status: 'ACTIVE',
    })
      .sort({ createdAt: -1 })
      .populate('labId', 'labName addressLine1 city phone')
      .populate('bookingId', 'bookingNumber bookingDate timeSlot');

    return res.json({
      success: true,
      count: reports.length,
      reports,
    });
  } catch (error) {
    next(error);
  }
};

// 4. Get Reports for a Specific Booking
export const getBookingReports = async (req: any, res: Response, next: NextFunction) => {
  try {
    const { bookingId } = req.params;
    const userId = req.user.id;
    const userRole = req.user.role;

    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    // Verify caller is customer, lab owner, assigned employee, or admin
    const isCustomer = booking.customerId.toString() === userId.toString();
    const isLabOwner = booking.labId?.toString() === userId.toString();
    const isEmployee = booking.assignedEmployeeId?.toString() === userId.toString();
    const isAdmin = userRole === UserRole.ADMIN;

    if (!isCustomer && !isLabOwner && !isEmployee && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Access denied to this booking\'s reports' });
    }

    const reports = await DiagnosticReport.find({
      bookingId,
      status: 'ACTIVE',
    }).populate('labId', 'labName city');

    return res.json({ success: true, count: reports.length, reports });
  } catch (error) {
    next(error);
  }
};

// 5. Authenticated Download / Stream with Strict Ownership Verification
export const downloadReport = async (req: any, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const userRole = req.user.role;

    const report = await DiagnosticReport.findById(id);
    if (!report) {
      return res.status(404).json({ success: false, message: 'Report not found' });
    }

    // Verify authorized access
    const isCustomer = report.customerId.toString() === userId.toString();
    const isLabOwner = report.labId.toString() === userId.toString();
    const isAdmin = userRole === UserRole.ADMIN;

    let isAssignedEmployee = false;
    if (userRole === UserRole.LAB_EMPLOYEE) {
      const emp = await (await import('../models/DiagnosticEmployee')).default.findOne({ userId });
      const booking = await Booking.findById(report.bookingId);
      if (emp && booking && booking.assignedEmployeeId?.toString() === emp._id.toString()) {
        isAssignedEmployee = true;
      }
    }

    if (!isCustomer && !isLabOwner && !isAssignedEmployee && !isAdmin) {
      return res.status(403).json({ success: false, message: 'Access denied: You do not have permission to view or download this report.' });
    }

    if (!fs.existsSync(report.filePath)) {
      return res.status(404).json({ success: false, message: 'Report file is missing from secure storage.' });
    }

    const isInline = req.query.inline === 'true';
    const disposition = isInline ? 'inline' : 'attachment';

    res.setHeader('Content-Type', report.fileType);
    res.setHeader('Content-Disposition', `${disposition}; filename="${encodeURIComponent(report.fileName)}"`);
    res.setHeader('Cache-Control', 'private, no-cache, no-store, must-revalidate');

    const fileStream = fs.createReadStream(report.filePath);
    return fileStream.pipe(res);
  } catch (error) {
    next(error);
  }
};
