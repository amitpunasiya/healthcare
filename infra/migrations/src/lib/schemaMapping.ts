export interface CollectionMigrationSpec {
  mongoCollection: string;
  targetService:
    | 'identity-service'
    | 'directory-service'
    | 'catalog-pricing-service'
    | 'booking-dispatch-service'
    | 'payment-ledger-service'
    | 'media-document-service'
    | 'notification-realtime-service'
    | 'compliance-support-service'
    | 'redis-ephemeral';
  targetDatabase: string;
  primaryTable: string;
  normalizedChildTables?: string[];
  wave: 1 | 2 | 3;
  notes: string;
}

export const COLLECTION_MIGRATION_INVENTORY: CollectionMigrationSpec[] = [
  // Wave 1: Reference Catalog, Auth Core & Policies
  { mongoCollection: 'servicecategories', targetService: 'catalog-pricing-service', targetDatabase: 'db_catalog', primaryTable: 'service_categories', wave: 1, notes: 'Canonical category slugs' },
  { mongoCollection: 'services', targetService: 'catalog-pricing-service', targetDatabase: 'db_catalog', primaryTable: 'services', normalizedChildTables: ['service_plan_pricing'], wave: 1, notes: 'Extracts SINGLE/WEEKLY/MONTHLY planPricing' },
  { mongoCollection: 'globalpricingrules', targetService: 'catalog-pricing-service', targetDatabase: 'db_catalog', primaryTable: 'global_pricing_rules', wave: 1, notes: 'Preserves ₹350 visiting threshold & ₹30 charge' },
  { mongoCollection: 'categorypricingconfigs', targetService: 'catalog-pricing-service', targetDatabase: 'db_catalog', primaryTable: 'category_pricing_configs', normalizedChildTables: ['category_pricing_plan_defaults'], wave: 1, notes: 'Extracts per-plan defaults' },
  { mongoCollection: 'pricingauditlogs', targetService: 'catalog-pricing-service', targetDatabase: 'db_catalog', primaryTable: 'pricing_audit_logs', wave: 1, notes: 'Append-only pricing audit history' },
  { mongoCollection: 'coupons', targetService: 'catalog-pricing-service', targetDatabase: 'db_catalog', primaryTable: 'coupons', wave: 1, notes: 'Preserves CAREPULSE/PROVIDER/PROPORTIONAL allocation' },
  { mongoCollection: 'cancellationpolicies', targetService: 'payment-ledger-service', targetDatabase: 'db_payment', primaryTable: 'cancellation_policies', wave: 1, notes: 'Refund percentage tiers' },
  { mongoCollection: 'users', targetService: 'identity-service', targetDatabase: 'db_identity', primaryTable: 'users', wave: 1, notes: 'Preserves tokenVersion, carePulseId, role & verificationStatus' },
  { mongoCollection: 'counters', targetService: 'identity-service', targetDatabase: 'db_identity', primaryTable: 'id_counters', wave: 1, notes: 'Synced with MAX(seq) safety check' },
  { mongoCollection: 'policies', targetService: 'compliance-support-service', targetDatabase: 'db_compliance', primaryTable: 'policies', wave: 1, notes: '47 active policies (13 Patient, 17 Provider, 17 Lab)' },
  { mongoCollection: 'authotps', targetService: 'redis-ephemeral', targetDatabase: 'redis', primaryTable: 'otp:<purpose>:<identifier>', wave: 1, notes: 'Ephemeral TTL records moved to Redis; active unexpired OTPs optionally seeded' },

  // Wave 2: Profiles, Fleet/Teams, Media Binaries & Audits
  { mongoCollection: 'documents', targetService: 'media-document-service', targetDatabase: 'db_media', primaryTable: 'documents', wave: 2, notes: 'Disk binaries migrated to private S3/MinIO bucket with SHA-256' },
  { mongoCollection: 'customerprofiles', targetService: 'directory-service', targetDatabase: 'db_directory', primaryTable: 'customer_profiles', normalizedChildTables: ['customer_addresses'], wave: 2, notes: 'Normalizes embedded addresses[]' },
  { mongoCollection: 'providerprofiles', targetService: 'directory-service', targetDatabase: 'db_directory', primaryTable: 'provider_profiles', normalizedChildTables: ['provider_working_hours', 'provider_workplace_experiences'], wave: 2, notes: 'Normalizes workingHours[] and experienceWorkplaces[]' },
  { mongoCollection: 'labprofiles', targetService: 'directory-service', targetDatabase: 'db_directory', primaryTable: 'lab_profiles', normalizedChildTables: ['lab_opening_hours', 'lab_custom_pricing'], wave: 2, notes: 'Normalizes openingHours[] and customPricing[]' },
  { mongoCollection: 'clinicprofiles', targetService: 'directory-service', targetDatabase: 'db_directory', primaryTable: 'clinic_profiles', normalizedChildTables: ['clinic_opening_hours'], wave: 2, notes: 'Normalizes openingHours[]' },
  { mongoCollection: 'providerteammembers', targetService: 'directory-service', targetDatabase: 'db_directory', primaryTable: 'provider_team_members', wave: 2, notes: 'Max 10 members/org preserved' },
  { mongoCollection: 'diagnosticemployees', targetService: 'directory-service', targetDatabase: 'db_directory', primaryTable: 'diagnostic_employees', wave: 2, notes: 'Preserves VIT-LAB-XXXX & 9 lifecycle stages' },
  { mongoCollection: 'invites', targetService: 'identity-service', targetDatabase: 'db_identity', primaryTable: 'invites', wave: 2, notes: 'Referral tracking' },
  { mongoCollection: 'auditlogs', targetService: 'identity-service', targetDatabase: 'db_identity', primaryTable: 'audit_logs', wave: 2, notes: 'Admin user block/unblock audit trail' },

  // Wave 3: Bookings, Cart, Reports, Financial Ledgers, Notifications & Support
  { mongoCollection: 'diagnosticcarts', targetService: 'booking-dispatch-service', targetDatabase: 'db_booking', primaryTable: 'diagnostic_carts', normalizedChildTables: ['diagnostic_cart_items'], wave: 3, notes: 'Resolves canonical labId; single-centre constraint' },
  { mongoCollection: 'bookings', targetService: 'booking-dispatch-service', targetDatabase: 'db_booking', primaryTable: 'bookings', normalizedChildTables: ['booking_items', 'booking_provider_responses', 'booking_status_history', 'booking_assignment_history', 'booking_live_tracking'], wave: 3, notes: 'Parents inserted before recurring children; normalizes 5 child tables' },
  { mongoCollection: 'diagnosticreports', targetService: 'media-document-service', targetDatabase: 'db_media', primaryTable: 'diagnostic_reports', normalizedChildTables: ['report_correction_history'], wave: 3, notes: 'Private S3/MinIO reports bucket + revision chain' },
  { mongoCollection: 'payments', targetService: 'payment-ledger-service', targetDatabase: 'db_payment', primaryTable: 'payments', wave: 3, notes: 'Razorpay & cash payment records with DECIMAL(12,2)' },
  { mongoCollection: 'refunds', targetService: 'payment-ledger-service', targetDatabase: 'db_payment', primaryTable: 'refunds', wave: 3, notes: 'Linked to payment_id & booking_id' },
  { mongoCollection: 'settlements', targetService: 'payment-ledger-service', targetDatabase: 'db_payment', primaryTable: 'settlements', wave: 3, notes: '24h cash payable deadlines & verification audit trail' },
  { mongoCollection: 'reviews', targetService: 'booking-dispatch-service', targetDatabase: 'db_booking', primaryTable: 'reviews', wave: 3, notes: '1:1 unique per booking' },
  { mongoCollection: 'complaints', targetService: 'compliance-support-service', targetDatabase: 'db_compliance', primaryTable: 'complaints', wave: 3, notes: 'Customer & provider disputes' },
  { mongoCollection: 'supportchatsessions', targetService: 'compliance-support-service', targetDatabase: 'db_compliance', primaryTable: 'support_chat_sessions', normalizedChildTables: ['support_chat_messages'], wave: 3, notes: 'Role-isolated AI chatbot history' },
  { mongoCollection: 'adminbroadcasts', targetService: 'notification-realtime-service', targetDatabase: 'db_notification', primaryTable: 'admin_broadcasts', normalizedChildTables: ['admin_broadcast_recipients'], wave: 3, notes: 'Idempotent broadcast logs' },
  { mongoCollection: 'notifications', targetService: 'notification-realtime-service', targetDatabase: 'db_notification', primaryTable: 'notifications', wave: 3, notes: 'In-app notifications' },
  { mongoCollection: 'devicetokens', targetService: 'notification-realtime-service', targetDatabase: 'db_notification', primaryTable: 'device_tokens', wave: 3, notes: 'FCM & Expo Push device registrations' },
  { mongoCollection: 'policyacceptances', targetService: 'compliance-support-service', targetDatabase: 'db_compliance', primaryTable: 'policy_acceptances', wave: 3, notes: 'Versioned acceptance records' },
];
