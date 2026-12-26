import React, { useEffect, useState, useMemo, useRef } from 'react';
import adminApi from '../api/adminClient';
import { sortServicesWithLabPriceOrder } from '../utils/serviceSorting';
import {
  PlusCircle,
  Edit3,
  Search,
  Tag,
  History,
  Layers,
  Settings2,
  AlertCircle,
  CheckCircle2,
  Trash2,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Input,
  Modal,
  Select,
  Table,
  TableColumn,
  focusFirstInvalidField,
  useToast,
} from '../components/ui';
import { tokens } from '../theme/tokens';

type ActiveTab = 'SERVICES' | 'CATEGORY_DEFAULTS' | 'COUPONS' | 'AUDIT_LOGS';
type CommissionOption = 'PERCENTAGE' | 'FIXED' | 'MANUAL_PROVIDER' | 'MANUAL_COMMISSION' | 'INDEPENDENT';

export const ServiceManagementPage: React.FC = () => {
  const toast = useToast();
  const editFormRef = useRef<HTMLFormElement>(null);
  const createFormRef = useRef<HTMLFormElement>(null);
  const couponFormRef = useRef<HTMLFormElement>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('SERVICES');
  const [categories, setCategories] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [categoryConfigs, setCategoryConfigs] = useState<any[]>([]);
  const [coupons, setCoupons] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('ALL');

  const [showServiceModal, setShowServiceModal] = useState(false);
  const [isCreatingLabTest, setIsCreatingLabTest] = useState(false);
  const [srvCatId, setSrvCatId] = useState('');
  const [srvName, setSrvName] = useState('');
  const [srvDesc, setSrvDesc] = useState('');
  const [srvTestCat, setSrvTestCat] = useState('');
  const [srvDuration, setSrvDuration] = useState(60);
  const [srvBasePrice, setSrvBasePrice] = useState<number>(450);
  const [srvOriginalPrice] = useState<number>(600);
  const [srvDiscountPercent] = useState<number>(25);
  const [srvCommissionType, setSrvCommissionType] = useState<CommissionOption>('PERCENTAGE');
  const [srvCommissionValue, setSrvCommissionValue] = useState<number>(20);
  const [srvPlatformCommission, setSrvPlatformCommission] = useState<number>(90);
  const [srvProviderPayout, setSrvProviderPayout] = useState<number>(360);
  const [srvReason] = useState('');
  const [srvErrors, setSrvErrors] = useState<Record<string, string>>({});
  const [savingService, setSavingService] = useState(false);

  const [editingService, setEditingService] = useState<any | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editTestCat, setEditTestCat] = useState('');
  const [editDuration, setEditDuration] = useState(60);
  const [editBasePrice, setEditBasePrice] = useState(0);
  const [editOriginalPrice, setEditOriginalPrice] = useState(0);
  const [editDiscountPercent, setEditDiscountPercent] = useState(0);
  const [editCommissionType, setEditCommissionType] = useState<CommissionOption>('PERCENTAGE');
  const [editCommissionValue, setEditCommissionValue] = useState(20);
  const [editPlatformCommission, setEditPlatformCommission] = useState(0);
  const [editProviderPayout, setEditProviderPayout] = useState(0);
  const [editReason, setEditReason] = useState('');
  const [editPlanPricing, setEditPlanPricing] = useState<any>({
    WEEKLY: { customerPrice: 0, platformCommission: 0, providerPayout: 0, isActive: true },
    MONTHLY: { customerPrice: 0, platformCommission: 0, providerPayout: 0, isActive: true },
  });
  const [editVisitChargeType, setEditVisitChargeType] = useState<'FREE' | 'PAID'>('FREE');
  const [editVisitChargeAmount, setEditVisitChargeAmount] = useState<number>(0);
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});
  const [savingEdit, setSavingEdit] = useState(false);

  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [savingBulk, setSavingBulk] = useState(false);

  const [editingCatConfig, setEditingCatConfig] = useState<any | null>(null);
  const [catDefaultType, setCatDefaultType] = useState<CommissionOption>('PERCENTAGE');
  const [catDefaultValue, setCatDefaultValue] = useState<number>(20);
  const [catDefaultCommission, setCatDefaultCommission] = useState<number>(50);
  const [catReason, setCatReason] = useState('');
  const [savingCatConfig, setSavingCatConfig] = useState(false);

  const [showCouponModal, setShowCouponModal] = useState(false);
  const [cpnCode, setCpnCode] = useState('');
  const [cpnDesc, setCpnDesc] = useState('');
  const [cpnType, setCpnType] = useState<'PERCENTAGE' | 'FIXED'>('PERCENTAGE');
  const [cpnValue, setCpnValue] = useState<number>(10);
  const [cpnMaxDiscount, setCpnMaxDiscount] = useState<number>(100);
  const [cpnMinAmount, setCpnMinAmount] = useState<number>(400);
  const [cpnAllocation, setCpnAllocation] = useState<'CAREPULSE' | 'PROVIDER' | 'PROPORTIONAL'>('CAREPULSE');
  const [cpnUsageLimit, setCpnUsageLimit] = useState<number>(500);
  const [cpnExpiryDate, setCpnExpiryDate] = useState('');
  const [cpnErrors, setCpnErrors] = useState<Record<string, string>>({});
  const [savingCoupon, setSavingCoupon] = useState(false);

  const [deleteCouponId, setDeleteCouponId] = useState<string | null>(null);
  const [deletingCoupon, setDeletingCoupon] = useState(false);

  const fetchData = async () => {
    setError(null);
    try {
      setLoading(true);
      const [cRes, sRes, cfgRes, cpnRes, logRes] = await Promise.all([
        adminApi.get('/services/categories'),
        adminApi.get('/services'),
        adminApi.get('/services/category-pricing').catch(() => ({ data: { success: true, configs: [] } })),
        adminApi.get('/coupons').catch(() => ({ data: { success: true, coupons: [] } })),
        adminApi.get('/services/audit-logs').catch(() => ({ data: { success: true, logs: [] } })),
      ]);

      if (cRes.data.success) {
        setCategories(cRes.data.categories || []);
        if (cRes.data.categories?.length > 0 && !srvCatId) {
          setSrvCatId(cRes.data.categories[0]._id);
        }
      }
      if (sRes.data.success) setServices(sortServicesWithLabPriceOrder(sRes.data.services || []));
      if (cfgRes.data?.success) setCategoryConfigs(cfgRes.data.configs || []);
      if (cpnRes.data?.success) setCoupons(cpnRes.data.coupons || []);
      if (logRes.data?.success) setAuditLogs(logRes.data.logs || []);
    } catch (err: any) {
      console.error('Failed to load pricing and service management data', err);
      setError(err.response?.data?.message || 'Failed to load service and pricing catalog.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const filteredServices = useMemo(() => {
    const matched = services.filter((srv) => {
      const catId = typeof srv.categoryId === 'object' ? srv.categoryId?._id : srv.categoryId;
      const catSlug = typeof srv.categoryId === 'object' ? srv.categoryId?.slug : '';
      const catName = typeof srv.categoryId === 'object' ? srv.categoryId?.name : '';

      if (selectedCategoryFilter !== 'ALL') {
        if (catId !== selectedCategoryFilter && catSlug !== selectedCategoryFilter) {
          return false;
        }
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = srv.name?.toLowerCase().includes(q);
        const matchesCat = catName?.toLowerCase().includes(q);
        const matchesTest = srv.testCategory?.toLowerCase().includes(q);
        if (!matchesName && !matchesCat && !matchesTest) return false;
      }

      return true;
    });
    return sortServicesWithLabPriceOrder(matched);
  }, [services, selectedCategoryFilter, searchQuery]);

  const recalculateFinancials = (
    base: number,
    discount: number,
    type: CommissionOption,
    val: number,
    manualComm: number,
    manualProv: number
  ) => {
    const custDiscount = Math.round(base * (discount / 100));
    const finalPrice = Math.max(0, base - custDiscount);

    let comm = 0;
    let prov = 0;

    if (type === 'PERCENTAGE') {
      comm = Math.round(finalPrice * (val / 100));
      prov = finalPrice - comm;
    } else if (type === 'FIXED') {
      comm = Math.min(finalPrice, Math.round(val));
      prov = finalPrice - comm;
    } else if (type === 'MANUAL_PROVIDER') {
      prov = Math.min(finalPrice, Math.round(manualProv));
      comm = finalPrice - prov;
    } else if (type === 'MANUAL_COMMISSION') {
      comm = Math.min(finalPrice, Math.round(manualComm));
      prov = finalPrice - comm;
    } else if (type === 'INDEPENDENT') {
      comm = Math.round(manualComm);
      prov = Math.round(manualProv);
    }

    const isReconciled = finalPrice === comm + prov;
    const diff = finalPrice - (comm + prov);
    return { finalPrice, comm, prov, isReconciled, diff };
  };

  const handleOpenEdit = (srv: any) => {
    setEditingService(srv);
    setEditErrors({});
    setEditName(srv.name || '');
    setEditDesc(srv.description || '');
    setEditTestCat(srv.testCategory || '');
    setEditDuration(srv.durationMinutes || 60);

    const bPrice = Number(srv.basePrice) || 0;
    const oPrice = Number(srv.originalPrice) || Math.round(bPrice / 0.8) || bPrice;
    const dPercent =
      srv.discountPercent !== undefined && srv.discountPercent > 0
        ? srv.discountPercent
        : oPrice > bPrice
        ? Math.round(((oPrice - bPrice) / oPrice) * 100)
        : 0;

    const commType: CommissionOption = srv.commissionType || 'PERCENTAGE';
    const commVal = srv.commissionValue !== undefined ? srv.commissionValue : 20;

    const finalCust = Math.max(0, bPrice - Math.round(bPrice * (dPercent / 100)));
    const defaultComm =
      srv.platformCommission !== undefined
        ? srv.platformCommission
        : commType === 'FIXED'
        ? Math.min(finalCust, commVal)
        : Math.round(finalCust * (commVal / 100));
    const defaultProv = srv.providerPayout !== undefined ? srv.providerPayout : finalCust - defaultComm;

    setEditBasePrice(bPrice);
    setEditOriginalPrice(oPrice);
    setEditDiscountPercent(dPercent);
    setEditCommissionType(commType);
    setEditCommissionValue(commVal);
    setEditPlatformCommission(defaultComm);
    setEditProviderPayout(defaultProv);
    setEditVisitChargeType(srv.visitChargeType === 'PAID' ? 'PAID' : 'FREE');
    setEditVisitChargeAmount(Number(srv.visitChargeAmount) || 0);
    setEditReason('');

    if (srv.planPricing) {
      setEditPlanPricing(srv.planPricing);
    } else {
      setEditPlanPricing({
        WEEKLY: {
          customerPrice: Math.round(finalCust * 0.98),
          platformCommission: Math.max(0, defaultComm - 20),
          providerPayout: Math.round(finalCust * 0.98) - Math.max(0, defaultComm - 20),
          isActive: true,
        },
        MONTHLY: {
          customerPrice: Math.round(finalCust * 0.95),
          platformCommission: Math.max(0, defaultComm - 30),
          providerPayout: Math.round(finalCust * 0.95) - Math.max(0, defaultComm - 30),
          isActive: true,
        },
      });
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingService) return;

    const nextErrs: Record<string, string> = {};
    if (!editName.trim()) nextErrs.editName = 'Enter service or test name.';
    if (!editDuration || editDuration < 15) nextErrs.editDuration = 'Duration must be at least 15 minutes.';
    if (!editBasePrice || editBasePrice < 1) nextErrs.editBasePrice = 'Base price must be at least ₹1.';
    setEditErrors(nextErrs);

    if (Object.keys(nextErrs).length > 0) {
      window.setTimeout(() => focusFirstInvalidField(editFormRef.current, ['editName', 'editDuration', 'editBasePrice']), 0);
      return;
    }

    const { finalPrice, comm, prov, isReconciled, diff } = recalculateFinancials(
      editBasePrice,
      editDiscountPercent,
      editCommissionType,
      editCommissionValue,
      editPlatformCommission,
      editProviderPayout
    );

    if (!isReconciled) {
      toast.error(
        `Reconciliation error: Customer price (₹${finalPrice}) must equal Platform Commission (₹${comm}) + Provider Payout (₹${prov}). Difference: ₹${diff}.`
      );
      return;
    }

    setSavingEdit(true);
    try {
      const res = await adminApi.put(`/services/${editingService._id}`, {
        name: editName.trim(),
        description: editDesc,
        testCategory: editTestCat || undefined,
        basePrice: Number(editBasePrice),
        originalPrice: Number(editOriginalPrice),
        discountPercent: Number(editDiscountPercent),
        durationMinutes: Number(editDuration),
        commissionType: editCommissionType,
        commissionValue: Number(editCommissionValue),
        platformCommission: Number(comm),
        providerPayout: Number(prov),
        planPricing: editPlanPricing,
        visitChargeType: editVisitChargeType,
        visitChargeAmount: editVisitChargeType === 'PAID' ? Number(editVisitChargeAmount) : 0,
        reason: editReason || 'Admin updated pricing, visit charges and commission allocation',
      });

      if (res.data.success) {
        toast.success('Service pricing updated.');
        setEditingService(null);
        fetchData();
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to update service pricing.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleQuickToggleVisitCharge = async (srv: any) => {
    const newType = srv.visitChargeType === 'PAID' ? 'FREE' : 'PAID';
    const newAmount = newType === 'PAID' ? (srv.visitChargeAmount > 0 ? srv.visitChargeAmount : 30) : 0;
    try {
      const res = await adminApi.put(`/services/${srv._id}`, {
        visitChargeType: newType,
        visitChargeAmount: newAmount,
        reason: `Admin quick toggled visit charges to ${newType}`,
      });
      if (res.data.success) {
        toast.success(`Visit charges updated to ${newType === 'FREE' ? 'FREE' : `₹${newAmount}`}.`);
        fetchData();
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to toggle visit charges.');
    }
  };

  const handleBulkApplyVisitCharges = async (type: 'FREE' | 'PAID', amount: number) => {
    if (selectedServiceIds.length === 0) {
      toast.warning('Select at least one service or test first.');
      return;
    }
    setSavingBulk(true);
    try {
      const res = await adminApi.post('/services/bulk-visit-charges', {
        serviceIds: selectedServiceIds,
        visitChargeType: type,
        visitChargeAmount: amount,
        reason: `Bulk updated visit charges to ${type} (₹${amount})`,
      });
      if (res.data.success) {
        toast.success(res.data.message || 'Bulk visit charges updated.');
        setSelectedServiceIds([]);
        fetchData();
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to apply bulk visit charges.');
    } finally {
      setSavingBulk(false);
    }
  };

  const handleToggleSelectService = (id: string) => {
    setSelectedServiceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleToggleSelectAll = () => {
    const visibleIds = filteredServices.map((s) => s._id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedServiceIds.includes(id));
    if (allSelected) {
      setSelectedServiceIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedServiceIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  };

  const handleCreateService = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrs: Record<string, string> = {};
    if (!srvName.trim()) nextErrs.srvName = 'Enter service or test name.';
    if (!srvDesc.trim()) nextErrs.srvDesc = 'Enter service description.';
    if (!srvDuration || srvDuration < 15) nextErrs.srvDuration = 'Duration must be at least 15 minutes.';
    if (!srvBasePrice || srvBasePrice < 1) nextErrs.srvBasePrice = 'Base price must be at least ₹1.';
    setSrvErrors(nextErrs);

    if (Object.keys(nextErrs).length > 0) {
      window.setTimeout(() => focusFirstInvalidField(createFormRef.current, ['srvName', 'srvDuration', 'srvDesc', 'srvBasePrice']), 0);
      return;
    }

    const { finalPrice, comm, prov, isReconciled, diff } = recalculateFinancials(
      srvBasePrice,
      srvDiscountPercent,
      srvCommissionType,
      srvCommissionValue,
      srvPlatformCommission,
      srvProviderPayout
    );

    if (!isReconciled) {
      toast.error(
        `Reconciliation error: Customer price (₹${finalPrice}) must equal Platform Commission (₹${comm}) + Provider Payout (₹${prov}). Difference: ₹${diff}.`
      );
      return;
    }

    setSavingService(true);
    try {
      const res = await adminApi.post('/services', {
        categoryId: srvCatId,
        name: srvName.trim(),
        description: srvDesc.trim(),
        testCategory: srvTestCat || undefined,
        basePrice: Number(srvBasePrice),
        originalPrice: Number(srvOriginalPrice),
        discountPercent: Number(srvDiscountPercent),
        durationMinutes: Number(srvDuration),
        commissionType: srvCommissionType,
        commissionValue: Number(srvCommissionValue),
        platformCommission: Number(comm),
        providerPayout: Number(prov),
        reason: srvReason || 'Admin created new service/therapy with custom pricing',
      });

      if (res.data.success) {
        toast.success('Service created successfully.');
        setShowServiceModal(false);
        setSrvName('');
        setSrvDesc('');
        setSrvTestCat('');
        setSrvErrors({});
        fetchData();
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to create service.');
    } finally {
      setSavingService(false);
    }
  };

  const handleToggleStatus = async (id: string) => {
    try {
      const res = await adminApi.patch(`/services/${id}/toggle`);
      if (res.data.success) {
        toast.success('Service visibility updated.');
        fetchData();
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to toggle service status.');
    }
  };

  const handleSaveCatConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCatConfig) return;
    setSavingCatConfig(true);
    try {
      const catId = editingCatConfig.categoryId?._id || editingCatConfig.categoryId;
      const res = await adminApi.put(`/services/category-pricing/${catId}`, {
        defaultCommissionType: catDefaultType,
        defaultCommissionValue: Number(catDefaultValue),
        defaultPlatformCommission: Number(catDefaultCommission),
        reason: catReason || 'Admin modified category default commission rule',
      });
      if (res.data.success) {
        toast.success('Category defaults updated.');
        setEditingCatConfig(null);
        fetchData();
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to update category defaults.');
    } finally {
      setSavingCatConfig(false);
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrs: Record<string, string> = {};
    if (!cpnCode.trim()) nextErrs.cpnCode = 'Enter an uppercase coupon code.';
    if (!cpnValue || cpnValue < 1) nextErrs.cpnValue = 'Discount value must be at least 1.';
    setCpnErrors(nextErrs);

    if (Object.keys(nextErrs).length > 0) {
      window.setTimeout(() => focusFirstInvalidField(couponFormRef.current, ['cpnCode', 'cpnValue']), 0);
      return;
    }

    setSavingCoupon(true);
    try {
      const res = await adminApi.post('/coupons', {
        code: cpnCode.trim(),
        description: cpnDesc,
        discountType: cpnType,
        discountValue: Number(cpnValue),
        maxDiscount: cpnType === 'PERCENTAGE' ? Number(cpnMaxDiscount) : undefined,
        minBookingAmount: Number(cpnMinAmount),
        financialAllocation: cpnAllocation,
        usageLimit: Number(cpnUsageLimit),
        expiryDate: cpnExpiryDate || undefined,
      });

      if (res.data.success) {
        toast.success(`Coupon ${cpnCode.trim()} created.`);
        setShowCouponModal(false);
        setCpnCode('');
        setCpnDesc('');
        setCpnErrors({});
        fetchData();
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Coupon creation failed.');
    } finally {
      setSavingCoupon(false);
    }
  };

  const handleToggleCoupon = async (id: string) => {
    try {
      const res = await adminApi.patch(`/coupons/${id}/toggle`);
      if (res.data.success) {
        toast.success('Coupon status updated.');
        fetchData();
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to toggle coupon.');
    }
  };

  const handleConfirmDeleteCoupon = async () => {
    if (!deleteCouponId) return;
    setDeletingCoupon(true);
    try {
      const res = await adminApi.delete(`/coupons/${deleteCouponId}`);
      if (res.data.success) {
        toast.success('Coupon deleted.');
        setDeleteCouponId(null);
        fetchData();
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to delete coupon.');
    } finally {
      setDeletingCoupon(false);
    }
  };

  const editCalc = useMemo(
    () =>
      recalculateFinancials(
        editBasePrice,
        editDiscountPercent,
        editCommissionType,
        editCommissionValue,
        editPlatformCommission,
        editProviderPayout
      ),
    [editBasePrice, editDiscountPercent, editCommissionType, editCommissionValue, editPlatformCommission, editProviderPayout]
  );

  const srvCalc = useMemo(
    () =>
      recalculateFinancials(
        srvBasePrice,
        srvDiscountPercent,
        srvCommissionType,
        srvCommissionValue,
        srvPlatformCommission,
        srvProviderPayout
      ),
    [srvBasePrice, srvDiscountPercent, srvCommissionType, srvCommissionValue, srvPlatformCommission, srvProviderPayout]
  );

  const serviceColumns: TableColumn<any>[] = [
    {
      key: 'select',
      header: 'Select',
      render: (srv) => (
        <input
          type="checkbox"
          aria-label={`Select ${srv.name}`}
          checked={selectedServiceIds.includes(srv._id)}
          onChange={() => handleToggleSelectService(srv._id)}
          style={{ width: '18px', height: '18px', cursor: 'pointer' }}
        />
      ),
    },
    {
      key: 'name',
      header: 'Service / Test',
      render: (srv) => (
        <div>
          <strong>{srv.name}</strong>
          {srv.testCategory ? (
            <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.primary, fontWeight: 600 }}>
              {srv.testCategory}
            </div>
          ) : null}
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      hideOnMobile: true,
      render: (srv) => <Badge variant="neutral" hideIcon>{srv.categoryId?.name || 'General'}</Badge>,
    },
    {
      key: 'price',
      header: 'Test Price',
      render: (srv) => <strong style={{ color: tokens.colors.primary }}>₹{Number(srv.basePrice) || 0}</strong>,
    },
    {
      key: 'discount',
      header: 'Discount',
      hideOnMobile: true,
      render: (srv) => {
        const base = Number(srv.basePrice) || 0;
        const orig = Number(srv.originalPrice) || Math.round(base / 0.8) || base;
        const disc = srv.discountPercent || (orig > base ? Math.round(((orig - base) / orig) * 100) : 0);
        return (
          <div>
            <Badge variant="success" hideIcon>{disc}% OFF</Badge>
            <div style={{ color: tokens.colors.textSubtle, fontSize: tokens.fontSize.xs, textDecoration: 'line-through' }}>
              MRP ₹{orig}
            </div>
          </div>
        );
      },
    },
    {
      key: 'visit',
      header: 'Visit Charges',
      render: (srv) => (
        <Button
          type="button"
          variant={srv.visitChargeType === 'PAID' && (srv.visitChargeAmount || 0) > 0 ? 'secondary' : 'ghost'}
          size="sm"
          onClick={() => handleQuickToggleVisitCharge(srv)}
          title={srv.visitChargeType === 'PAID' ? 'Toggle to FREE' : 'Toggle to Paid ₹30'}
        >
          {srv.visitChargeType === 'PAID' && (srv.visitChargeAmount || 0) > 0
            ? `₹${srv.visitChargeAmount}`
            : 'FREE'}
        </Button>
      ),
    },
    {
      key: 'pays',
      header: 'Patient Pays',
      render: (srv) => {
        const base = Number(srv.basePrice) || 0;
        const vCharge = srv.visitChargeType === 'PAID' ? Number(srv.visitChargeAmount) || 0 : 0;
        return <strong>₹{base + vCharge}</strong>;
      },
    },
    {
      key: 'commission',
      header: 'Commission',
      hideOnMobile: true,
      render: (srv) => {
        const base = Number(srv.basePrice) || 0;
        const comm = srv.platformCommission !== undefined ? srv.platformCommission : Math.round(base * 0.2);
        return (
          <div>
            <strong style={{ color: tokens.colors.primary }}>₹{comm}</strong>
            <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
              {srv.commissionType === 'FIXED' ? 'Fixed Fee' : `${srv.commissionValue || 20}%`}
            </div>
          </div>
        );
      },
    },
    {
      key: 'payout',
      header: 'Provider Payout',
      hideOnMobile: true,
      render: (srv) => {
        const base = Number(srv.basePrice) || 0;
        const comm = srv.platformCommission !== undefined ? srv.platformCommission : Math.round(base * 0.2);
        const prov = srv.providerPayout !== undefined ? srv.providerPayout : base - comm;
        return <strong style={{ color: tokens.colors.successText }}>₹{prov}</strong>;
      },
    },
    {
      key: 'status',
      header: 'Status',
      render: (srv) => <Badge variant={srv.isActive ? 'success' : 'danger'}>{srv.isActive ? 'Active' : 'Disabled'}</Badge>,
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (srv) => (
        <div style={{ display: 'flex', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
          <Button variant="secondary" size="sm" onClick={() => handleOpenEdit(srv)} leftIcon={<Edit3 size={14} strokeWidth={2} />}>
            Configure
          </Button>
          <Button variant="secondary" size="sm" onClick={() => handleToggleStatus(srv._id)}>
            {srv.isActive ? 'Disable' : 'Enable'}
          </Button>
        </div>
      ),
    },
  ];

  const couponColumns: TableColumn<any>[] = [
    {
      key: 'code',
      header: 'Coupon Code',
      render: (cpn) => (
        <strong style={{ fontFamily: 'monospace', letterSpacing: '0.04em' }}>{cpn.code}</strong>
      ),
    },
    {
      key: 'discount',
      header: 'Discount',
      render: (cpn) => (
        <div>
          <strong style={{ color: tokens.colors.successText }}>
            {cpn.discountType === 'PERCENTAGE' ? `${cpn.discountValue}% OFF` : `₹${cpn.discountValue} OFF`}
          </strong>
          {cpn.maxDiscount ? (
            <div style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>Max ₹{cpn.maxDiscount}</div>
          ) : null}
        </div>
      ),
    },
    { key: 'min', header: 'Min Booking', render: (cpn) => `₹${cpn.minBookingAmount || 0}` },
    {
      key: 'alloc',
      header: 'Impact Allocation',
      hideOnMobile: true,
      render: (cpn) => (
        <Badge variant={cpn.financialAllocation === 'CAREPULSE' ? 'info' : cpn.financialAllocation === 'PROVIDER' ? 'warning' : 'neutral'}>
          {cpn.financialAllocation === 'CAREPULSE'
            ? 'Vitlojas Commission Absorbs'
            : cpn.financialAllocation === 'PROVIDER'
            ? 'Provider Payout Absorbs'
            : 'Proportional Split'}
        </Badge>
      ),
    },
    { key: 'limit', header: 'Usage Limit', hideOnMobile: true, render: (cpn) => cpn.usageLimit || 'Unlimited' },
    { key: 'used', header: 'Used', render: (cpn) => <strong>{cpn.usedCount || 0}</strong> },
    { key: 'status', header: 'Status', render: (cpn) => <Badge variant={cpn.isActive ? 'success' : 'danger'}>{cpn.isActive ? 'Active' : 'Disabled'}</Badge> },
    {
      key: 'actions',
      header: 'Actions',
      render: (cpn) => (
        <div style={{ display: 'flex', gap: tokens.spacing[2] }}>
          <Button variant="secondary" size="sm" onClick={() => handleToggleCoupon(cpn._id)}>
            {cpn.isActive ? 'Disable' : 'Enable'}
          </Button>
          <Button
            variant="danger"
            size="sm"
            onClick={() => setDeleteCouponId(cpn._id)}
            aria-label={`Delete coupon ${cpn.code}`}
          >
            <Trash2 size={14} strokeWidth={2} />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="admin-page-container">
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Service, Pricing &amp; Revenue Management</h1>
          <p className="admin-page-subtitle">
            Manage service prices, customer discounts, platform commissions, provider payouts, and coupons.
          </p>
        </div>
        <div className="admin-page-actions">
          <Button variant="secondary" onClick={() => setShowCouponModal(true)} leftIcon={<Tag size={16} strokeWidth={2} />}>
            Create Coupon
          </Button>
          <Button variant="primary" onClick={() => setShowServiceModal(true)} leftIcon={<PlusCircle size={16} strokeWidth={2} />}>
            Add Service / Therapy
          </Button>
        </div>
      </div>

      <div role="tablist" aria-label="Service management sections" className="admin-tabs">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'SERVICES'}
          onClick={() => setActiveTab('SERVICES')}
          className={`admin-tab ${activeTab === 'SERVICES' ? 'admin-tab--active' : ''}`}
        >
          <Layers size={16} strokeWidth={2} aria-hidden="true" />
          Services Catalog ({services.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'CATEGORY_DEFAULTS'}
          onClick={() => setActiveTab('CATEGORY_DEFAULTS')}
          className={`admin-tab ${activeTab === 'CATEGORY_DEFAULTS' ? 'admin-tab--active' : ''}`}
        >
          <Settings2 size={16} strokeWidth={2} aria-hidden="true" />
          Category Defaults
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'COUPONS'}
          onClick={() => setActiveTab('COUPONS')}
          className={`admin-tab ${activeTab === 'COUPONS' ? 'admin-tab--active' : ''}`}
        >
          <Tag size={16} strokeWidth={2} aria-hidden="true" />
          Coupons &amp; Discounts ({coupons.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'AUDIT_LOGS'}
          onClick={() => setActiveTab('AUDIT_LOGS')}
          className={`admin-tab ${activeTab === 'AUDIT_LOGS' ? 'admin-tab--active' : ''}`}
        >
          <History size={16} strokeWidth={2} aria-hidden="true" />
          Pricing Audit Trail ({auditLogs.length})
        </button>
      </div>

      {activeTab === 'SERVICES' ? (
        <>
          <Card>
            <div style={{ display: 'flex', gap: tokens.spacing[4], flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', gap: tokens.spacing[2], flexWrap: 'wrap', alignItems: 'center' }}>
                <Button
                  size="sm"
                  variant={selectedCategoryFilter === 'ALL' ? 'primary' : 'secondary'}
                  onClick={() => setSelectedCategoryFilter('ALL')}
                >
                  All Categories ({services.length})
                </Button>
                {categories.map((c) => (
                  <Button
                    key={c._id}
                    size="sm"
                    variant={selectedCategoryFilter === c._id ? 'primary' : 'secondary'}
                    onClick={() => setSelectedCategoryFilter(c._id)}
                  >
                    {c.name}
                  </Button>
                ))}
                <Button size="sm" variant="ghost" onClick={handleToggleSelectAll}>
                  {filteredServices.length > 0 && filteredServices.every((s) => selectedServiceIds.includes(s._id))
                    ? 'Deselect Visible'
                    : 'Select All Visible'}
                </Button>
              </div>

              <div style={{ minWidth: '260px', flex: '1', maxWidth: '360px' }}>
                <Input
                  label="Search services"
                  type="text"
                  placeholder="Search therapy, CBC, or service"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  leftAdornment={<Search size={18} strokeWidth={2} aria-hidden="true" />}
                />
              </div>
            </div>
          </Card>

          {selectedServiceIds.length > 0 ? (
            <Card
              padding="sm"
              style={{
                backgroundColor: tokens.colors.sidebarBg,
                color: tokens.colors.textInverse,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: tokens.spacing[3],
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2] }}>
                <Badge variant="info" hideIcon>{selectedServiceIds.length} Selected</Badge>
                <span style={{ fontSize: tokens.fontSize.sm, color: tokens.colors.sidebarText }}>
                  Bulk update visit charges:
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], flexWrap: 'wrap' }}>
                <Button size="sm" variant="primary" disabled={savingBulk} onClick={() => handleBulkApplyVisitCharges('FREE', 0)}>
                  Set FREE (₹0)
                </Button>
                {[20, 30, 50, 100].map((amt) => (
                  <Button
                    key={amt}
                    size="sm"
                    variant="secondary"
                    disabled={savingBulk}
                    onClick={() => handleBulkApplyVisitCharges('PAID', amt)}
                  >
                    Set ₹{amt}
                  </Button>
                ))}
                <Button size="sm" variant="danger" onClick={() => setSelectedServiceIds([])}>
                  Clear
                </Button>
              </div>
            </Card>
          ) : null}

          {error ? (
            <EmptyState variant="error" title="Unable to load services" description={error} actionLabel="Retry" onAction={fetchData} />
          ) : (
            <Table
              caption="Services catalog"
              columns={serviceColumns}
              data={filteredServices}
              rowKey={(srv) => srv._id}
              loading={loading}
              emptyState={<EmptyState title="No services found" description="Adjust your search query or category filter." />}
            />
          )}
        </>
      ) : null}

      {activeTab === 'CATEGORY_DEFAULTS' ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: tokens.spacing[4] }}>
          {categoryConfigs.map((cfg) => {
            const catName = cfg.categoryId?.name || cfg.categorySlug;
            return (
              <Card key={cfg.categorySlug} padding="md">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: tokens.spacing[3] }}>
                  <div>
                    <h2 style={{ fontSize: tokens.fontSize.lg, fontWeight: 700, margin: 0 }}>{catName}</h2>
                    <span style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                      Category Default Financials
                    </span>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Edit3 size={14} strokeWidth={2} />}
                    onClick={() => {
                      setEditingCatConfig(cfg);
                      setCatDefaultType(cfg.defaultCommissionType || 'PERCENTAGE');
                      setCatDefaultValue(cfg.defaultCommissionValue || 20);
                      setCatDefaultCommission(cfg.defaultPlatformCommission || 50);
                      setCatReason('');
                    }}
                  >
                    Edit Defaults
                  </Button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[2], fontSize: tokens.fontSize.sm, marginBottom: tokens.spacing[4] }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: tokens.colors.textMuted }}>Default Commission Type:</span>
                    <strong>{cfg.defaultCommissionType}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: tokens.colors.textMuted }}>Default Value:</span>
                    <strong style={{ color: tokens.colors.primary }}>
                      {cfg.defaultCommissionType === 'PERCENTAGE' ? `${cfg.defaultCommissionValue}%` : `₹${cfg.defaultCommissionValue}`}
                    </strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: tokens.colors.textMuted }}>Platform Baseline Fee:</span>
                    <strong>₹{cfg.defaultPlatformCommission || 50}</strong>
                  </div>
                </div>

                <Card variant="subtle" padding="sm">
                  <span style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                    <strong>Priority Rule:</strong> Individual service pricing overrides this category default.
                  </span>
                </Card>
              </Card>
            );
          })}
        </div>
      ) : null}

      {activeTab === 'COUPONS' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: tokens.spacing[2] }}>
            <h2 style={{ fontSize: tokens.fontSize.lg, fontWeight: 700, margin: 0 }}>
              Promotional Coupon Codes &amp; Revenue Allocation
            </h2>
            <Button size="sm" onClick={() => setShowCouponModal(true)} leftIcon={<PlusCircle size={14} strokeWidth={2} />}>
              Add New Coupon
            </Button>
          </div>

          <Table
            caption="Promotional coupons"
            columns={couponColumns}
            data={coupons}
            rowKey={(c) => c._id}
            loading={loading}
            emptyState={
              <EmptyState
                icon={<Tag size={24} strokeWidth={2} />}
                title="No promotional coupons yet"
                description="Create a promotional coupon to offer targeted discounts."
                actionLabel="Add New Coupon"
                onAction={() => setShowCouponModal(true)}
              />
            }
          />
        </div>
      ) : null}

      {activeTab === 'AUDIT_LOGS' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
          <h2 style={{ fontSize: tokens.fontSize.lg, fontWeight: 700, margin: 0 }}>
            Authoritative Pricing &amp; Commission Audit Trail
          </h2>
          <Table
            caption="Pricing audit log"
            rowKey={(log: any) => log._id}
            data={auditLogs}
            loading={loading}
            emptyState={<EmptyState title="No pricing changes logged yet" />}
            columns={[
              {
                key: 'ts',
                header: 'Timestamp',
                render: (log) => (
                  <span style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textMuted }}>
                    {new Date(log.createdAt).toLocaleString('en-IN')}
                  </span>
                ),
              },
              { key: 'admin', header: 'Admin', render: (log) => <strong>{log.adminName}</strong> },
              {
                key: 'type',
                header: 'Target Type',
                hideOnMobile: true,
                render: (log) => <Badge variant="neutral" hideIcon>{log.targetType}</Badge>,
              },
              { key: 'name', header: 'Target Name', render: (log) => <strong>{log.targetName}</strong> },
              { key: 'reason', header: 'Reason', render: (log) => log.reason },
              { key: 'ver', header: 'Version', hideOnMobile: true, render: (log) => `v${log.version || 1}` },
              {
                key: 'details',
                header: 'Details',
                hideOnMobile: true,
                render: (log) =>
                  log.newValues?.finalCustomerPrice ? (
                    <span style={{ fontSize: tokens.fontSize.xs, color: tokens.colors.textSecondary }}>
                      Price: ₹{log.newValues.finalCustomerPrice} | Comm: ₹{log.newValues.platformCommission} | Payout: ₹{log.newValues.providerPayout}
                    </span>
                  ) : null,
              },
            ]}
          />
        </div>
      ) : null}

      <Modal
        open={Boolean(editingService)}
        onClose={() => {
          if (!savingEdit) setEditingService(null);
        }}
        title="Configure Service Pricing & Commission"
        description={editingService ? `Service ID: ${editingService._id} (v${editingService.pricingVersion || 1})` : undefined}
        size="lg"
      >
        <form
          ref={editFormRef}
          onSubmit={handleSaveEdit}
          noValidate
          style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}
        >
          <Input
            name="editName"
            label="Service / Diagnostic Test Name"
            required
            value={editName}
            onChange={(e) => {
              setEditName(e.target.value);
              if (editErrors.editName && e.target.value.trim()) {
                setEditErrors((prev) => ({ ...prev, editName: '' }));
              }
            }}
            error={editErrors.editName}
          />

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: tokens.spacing[3] }}>
            <Input
              name="editDuration"
              label="Duration (Minutes)"
              type="number"
              required
              min={15}
              value={editDuration}
              onChange={(e) => setEditDuration(Number(e.target.value))}
              error={editErrors.editDuration}
            />
            <Input
              label="Test Category (Laboratory Tests)"
              type="text"
              value={editTestCat}
              onChange={(e) => setEditTestCat(e.target.value)}
              placeholder="e.g., Haematology, Lipid Profile"
            />
          </div>

          <Card variant="subtle" padding="sm">
            <h3 style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, marginBottom: tokens.spacing[3] }}>
              1. Customer Price &amp; Promotional Discount
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: tokens.spacing[3] }}>
              <Input
                name="editBasePrice"
                label="Base / Final Price (₹)"
                type="number"
                required
                min={1}
                value={editBasePrice}
                onChange={(e) => setEditBasePrice(Number(e.target.value))}
                error={editErrors.editBasePrice}
              />
              <Input
                label="Original MRP (₹)"
                type="number"
                min={1}
                value={editOriginalPrice}
                onChange={(e) => setEditOriginalPrice(Number(e.target.value))}
              />
              <Input
                label="Discount (%)"
                type="number"
                min={0}
                max={99}
                value={editDiscountPercent}
                onChange={(e) => setEditDiscountPercent(Number(e.target.value))}
              />
            </div>
            <div style={{ marginTop: tokens.spacing[2], fontSize: tokens.fontSize.xs, color: tokens.colors.successText, fontWeight: 600 }}>
              Discounted Test Price: ₹{editCalc.finalPrice} (saves ₹{Math.max(0, editOriginalPrice - editCalc.finalPrice)})
            </div>
          </Card>

          <Card variant="subtle" padding="sm">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: tokens.spacing[2], marginBottom: tokens.spacing[3] }}>
              <h3 style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, margin: 0 }}>
                2. Home Visit Charges Control
              </h3>
              <Badge variant={editVisitChargeType === 'FREE' ? 'success' : 'info'}>
                {editVisitChargeType === 'FREE' ? 'FREE (₹0)' : `Charges Apply: ₹${editVisitChargeAmount}`}
              </Badge>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: tokens.spacing[2], marginBottom: tokens.spacing[3] }}>
              <Button
                type="button"
                variant={editVisitChargeType === 'FREE' ? 'primary' : 'secondary'}
                onClick={() => {
                  setEditVisitChargeType('FREE');
                  setEditVisitChargeAmount(0);
                }}
              >
                Free Visit (₹0)
              </Button>
              <Button
                type="button"
                variant={editVisitChargeType === 'PAID' ? 'primary' : 'secondary'}
                onClick={() => {
                  setEditVisitChargeType('PAID');
                  if (editVisitChargeAmount <= 0) setEditVisitChargeAmount(30);
                }}
              >
                Charges Apply (Custom)
              </Button>
            </div>

            {editVisitChargeType === 'PAID' ? (
              <div style={{ display: 'flex', gap: tokens.spacing[2], alignItems: 'flex-end', flexWrap: 'wrap', marginBottom: tokens.spacing[3] }}>
                <div style={{ minWidth: '140px' }}>
                  <Input
                    label="Visit Charge Amount (₹)"
                    type="number"
                    min={1}
                    value={editVisitChargeAmount}
                    onChange={(e) => setEditVisitChargeAmount(Math.max(0, Number(e.target.value)))}
                  />
                </div>
                {[20, 30, 40, 50, 100].map((quickAmt) => (
                  <Button
                    key={quickAmt}
                    type="button"
                    size="sm"
                    variant={editVisitChargeAmount === quickAmt ? 'primary' : 'secondary'}
                    onClick={() => setEditVisitChargeAmount(quickAmt)}
                  >
                    ₹{quickAmt}
                  </Button>
                ))}
              </div>
            ) : null}

            <div style={{ fontSize: tokens.fontSize.xs, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: tokens.spacing[2] }}>
              <span style={{ color: tokens.colors.textSecondary }}>
                Test Price: <strong>₹{editCalc.finalPrice}</strong> + Visit Charges:{' '}
                <strong>{editVisitChargeType === 'FREE' ? '₹0' : `₹${editVisitChargeAmount}`}</strong>
              </span>
              <strong>Patient Pays: ₹{editCalc.finalPrice + (editVisitChargeType === 'FREE' ? 0 : editVisitChargeAmount)}</strong>
            </div>
          </Card>

          <Card variant="subtle" padding="sm">
            <h3 style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, marginBottom: tokens.spacing[3] }}>
              3. Platform Commission &amp; Provider Payout Control
            </h3>

            <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[3] }}>
              <Select
                label="Commission Configuration Option"
                value={editCommissionType}
                onChange={(e) => setEditCommissionType(e.target.value as CommissionOption)}
                options={[
                  { value: 'PERCENTAGE', label: 'Option A: Percentage Commission (e.g., 20%)' },
                  { value: 'FIXED', label: 'Option B: Fixed Commission (e.g., ₹30, ₹50, ₹75)' },
                  { value: 'MANUAL_PROVIDER', label: 'Option C: Manually Set Provider Payout' },
                  { value: 'MANUAL_COMMISSION', label: 'Option D: Manually Set Vitlojas Commission' },
                  { value: 'INDEPENDENT', label: 'Option E: Independent Configuration' },
                ]}
              />

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: tokens.spacing[3] }}>
                {editCommissionType === 'PERCENTAGE' ? (
                  <Input
                    label="Commission Percentage (%)"
                    type="number"
                    min={0}
                    max={100}
                    value={editCommissionValue}
                    onChange={(e) => setEditCommissionValue(Number(e.target.value))}
                  />
                ) : null}

                {editCommissionType === 'FIXED' ? (
                  <Input
                    label="Fixed Commission Amount (₹)"
                    type="number"
                    min={0}
                    value={editCommissionValue}
                    onChange={(e) => setEditCommissionValue(Number(e.target.value))}
                  />
                ) : null}

                {editCommissionType === 'MANUAL_COMMISSION' || editCommissionType === 'INDEPENDENT' ? (
                  <Input
                    label="Vitlojas Commission (₹)"
                    type="number"
                    min={0}
                    value={editPlatformCommission}
                    onChange={(e) => setEditPlatformCommission(Number(e.target.value))}
                  />
                ) : null}

                {editCommissionType === 'MANUAL_PROVIDER' || editCommissionType === 'INDEPENDENT' ? (
                  <Input
                    label="Provider Payout (₹)"
                    type="number"
                    min={0}
                    value={editProviderPayout}
                    onChange={(e) => setEditProviderPayout(Number(e.target.value))}
                  />
                ) : null}
              </div>

              <div
                role="status"
                style={{
                  padding: `${tokens.spacing[2]} ${tokens.spacing[3]}`,
                  borderRadius: tokens.radius.sm,
                  fontSize: tokens.fontSize.xs,
                  backgroundColor: editCalc.isReconciled ? tokens.colors.successBg : tokens.colors.dangerBg,
                  border: `1px solid ${editCalc.isReconciled ? tokens.colors.successBorder : tokens.colors.dangerBorder}`,
                  color: editCalc.isReconciled ? tokens.colors.successText : tokens.colors.dangerText,
                  display: 'flex',
                  alignItems: 'center',
                  gap: tokens.spacing[2],
                }}
              >
                {editCalc.isReconciled ? (
                  <>
                    <CheckCircle2 size={16} strokeWidth={2} aria-hidden="true" />
                    <span>
                      <strong>Reconciled:</strong> Customer ₹{editCalc.finalPrice} = Vitlojas ₹{editCalc.comm} + Provider ₹{editCalc.prov}
                    </span>
                  </>
                ) : (
                  <>
                    <AlertCircle size={16} strokeWidth={2} aria-hidden="true" />
                    <span>
                      <strong>Mismatch:</strong> Customer ₹{editCalc.finalPrice} &ne; Commission ₹{editCalc.comm} + Provider ₹{editCalc.prov} (Diff ₹{editCalc.diff})
                    </span>
                  </>
                )}
              </div>
            </div>
          </Card>

          <Input
            label="Change Reason (Audit Trail)"
            type="text"
            value={editReason}
            onChange={(e) => setEditReason(e.target.value)}
            placeholder="e.g., Adjusted provider incentive"
          />

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[3] }}>
            <Button type="button" variant="secondary" disabled={savingEdit} onClick={() => setEditingService(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={savingEdit} disabled={!editCalc.isReconciled}>
              Save Pricing &amp; Commission
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={showServiceModal}
        onClose={() => {
          if (!savingService) setShowServiceModal(false);
        }}
        title="Add New Service, Therapy, or Blood Test"
        size="lg"
      >
        <form
          ref={createFormRef}
          onSubmit={handleCreateService}
          noValidate
          style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}
        >
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: tokens.spacing[3] }}>
            <Select
              label="Category"
              value={srvCatId}
              onChange={(e) => {
                setSrvCatId(e.target.value);
                const cat = categories.find((c) => c._id === e.target.value);
                setIsCreatingLabTest(cat?.slug === 'lab-test');
              }}
              options={categories.map((c) => ({ value: c._id, label: c.name }))}
            />
            <Input
              name="srvDuration"
              label="Duration (Minutes)"
              type="number"
              required
              min={15}
              value={srvDuration}
              onChange={(e) => setSrvDuration(Number(e.target.value))}
              error={srvErrors.srvDuration}
            />
          </div>

          <Input
            name="srvName"
            label="Service / Test Name"
            type="text"
            required
            value={srvName}
            onChange={(e) => {
              setSrvName(e.target.value);
              if (srvErrors.srvName && e.target.value.trim()) setSrvErrors((prev) => ({ ...prev, srvName: '' }));
            }}
            placeholder="e.g., Knee Osteoarthritis Therapy or Serum Ferritin Test"
            error={srvErrors.srvName}
          />

          {isCreatingLabTest ? (
            <Input
              label="Diagnostic Test Category"
              type="text"
              value={srvTestCat}
              onChange={(e) => setSrvTestCat(e.target.value)}
              placeholder="e.g., Haematology, Biochemistry, Thyroid"
            />
          ) : null}

          <div>
            <label htmlFor="srvDescInput" className="form-label">
              Description <span style={{ color: tokens.colors.danger }}>*</span>
            </label>
            <textarea
              id="srvDescInput"
              name="srvDesc"
              rows={2}
              required
              aria-invalid={Boolean(srvErrors.srvDesc) || undefined}
              value={srvDesc}
              onChange={(e) => {
                setSrvDesc(e.target.value);
                if (srvErrors.srvDesc && e.target.value.trim()) setSrvErrors((prev) => ({ ...prev, srvDesc: '' }));
              }}
              className="form-textarea"
            />
            {srvErrors.srvDesc ? <div role="alert" className="ui-field__error">{srvErrors.srvDesc}</div> : null}
          </div>

          <Card variant="subtle" padding="sm">
            <h3 style={{ fontSize: tokens.fontSize.sm, fontWeight: 700, marginBottom: tokens.spacing[3] }}>
              Financial &amp; Revenue Setup
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: tokens.spacing[3], marginBottom: tokens.spacing[3] }}>
              <Input
                name="srvBasePrice"
                label="Customer Base Price (₹)"
                type="number"
                required
                min={1}
                value={srvBasePrice}
                onChange={(e) => setSrvBasePrice(Number(e.target.value))}
                error={srvErrors.srvBasePrice}
              />
              <Select
                label="Commission Option"
                value={srvCommissionType}
                onChange={(e) => setSrvCommissionType(e.target.value as CommissionOption)}
                options={[
                  { value: 'PERCENTAGE', label: 'Option A: Percentage' },
                  { value: 'FIXED', label: 'Option B: Fixed Commission' },
                  { value: 'MANUAL_PROVIDER', label: 'Option C: Manual Provider Payout' },
                  { value: 'MANUAL_COMMISSION', label: 'Option D: Manual Commission' },
                  { value: 'INDEPENDENT', label: 'Option E: Independent' },
                ]}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: tokens.spacing[3] }}>
              {srvCommissionType === 'PERCENTAGE' ? (
                <Input
                  label="Commission Rate (%)"
                  type="number"
                  min={0}
                  max={100}
                  value={srvCommissionValue}
                  onChange={(e) => setSrvCommissionValue(Number(e.target.value))}
                />
              ) : null}
              {srvCommissionType === 'FIXED' ? (
                <Input
                  label="Fixed Commission (₹)"
                  type="number"
                  min={0}
                  value={srvCommissionValue}
                  onChange={(e) => setSrvCommissionValue(Number(e.target.value))}
                />
              ) : null}
              {srvCommissionType === 'MANUAL_COMMISSION' || srvCommissionType === 'INDEPENDENT' ? (
                <Input
                  label="Commission (₹)"
                  type="number"
                  min={0}
                  value={srvPlatformCommission}
                  onChange={(e) => setSrvPlatformCommission(Number(e.target.value))}
                />
              ) : null}
              {srvCommissionType === 'MANUAL_PROVIDER' || srvCommissionType === 'INDEPENDENT' ? (
                <Input
                  label="Provider Payout (₹)"
                  type="number"
                  min={0}
                  value={srvProviderPayout}
                  onChange={(e) => setSrvProviderPayout(Number(e.target.value))}
                />
              ) : null}
            </div>

            <div
              style={{
                marginTop: tokens.spacing[3],
                padding: `${tokens.spacing[2]} ${tokens.spacing[3]}`,
                borderRadius: tokens.radius.sm,
                fontSize: tokens.fontSize.xs,
                backgroundColor: srvCalc.isReconciled ? tokens.colors.successBg : tokens.colors.dangerBg,
                border: `1px solid ${srvCalc.isReconciled ? tokens.colors.successBorder : tokens.colors.dangerBorder}`,
                color: srvCalc.isReconciled ? tokens.colors.successText : tokens.colors.dangerText,
              }}
            >
              Customer Price ₹{srvCalc.finalPrice} = Vitlojas ₹{srvCalc.comm} + Provider ₹{srvCalc.prov}
            </div>
          </Card>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[3] }}>
            <Button type="button" variant="secondary" disabled={savingService} onClick={() => setShowServiceModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={savingService} disabled={!srvCalc.isReconciled}>
              Create Service
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(editingCatConfig)}
        onClose={() => {
          if (!savingCatConfig) setEditingCatConfig(null);
        }}
        title={
          editingCatConfig
            ? `Edit ${editingCatConfig.categoryId?.name || editingCatConfig.categorySlug} Defaults`
            : 'Category Defaults'
        }
        size="sm"
      >
        <form onSubmit={handleSaveCatConfig} noValidate style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}>
          <Select
            label="Default Commission Type"
            value={catDefaultType}
            onChange={(e) => setCatDefaultType(e.target.value as CommissionOption)}
            options={[
              { value: 'PERCENTAGE', label: 'Percentage Commission (%)' },
              { value: 'FIXED', label: 'Fixed Commission (₹)' },
            ]}
          />
          <Input
            label={`Default Value ${catDefaultType === 'PERCENTAGE' ? '(%)' : '(₹)'}`}
            type="number"
            required
            min={0}
            value={catDefaultValue}
            onChange={(e) => setCatDefaultValue(Number(e.target.value))}
          />
          <Input
            label="Reason for Modification"
            type="text"
            value={catReason}
            onChange={(e) => setCatReason(e.target.value)}
            placeholder="e.g., Updated baseline category margin"
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[3] }}>
            <Button type="button" variant="secondary" disabled={savingCatConfig} onClick={() => setEditingCatConfig(null)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={savingCatConfig}>
              Save Category Defaults
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={showCouponModal}
        onClose={() => {
          if (!savingCoupon) setShowCouponModal(false);
        }}
        title="Create Promotional Coupon Code"
        size="md"
      >
        <form
          ref={couponFormRef}
          onSubmit={handleCreateCoupon}
          noValidate
          style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[4] }}
        >
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: tokens.spacing[3] }}>
            <Input
              name="cpnCode"
              label="Coupon Code (Uppercase)"
              type="text"
              required
              value={cpnCode}
              onChange={(e) => {
                setCpnCode(e.target.value.toUpperCase());
                if (cpnErrors.cpnCode && e.target.value.trim()) setCpnErrors((prev) => ({ ...prev, cpnCode: '' }));
              }}
              placeholder="e.g., CARE50"
              error={cpnErrors.cpnCode}
            />
            <Select
              label="Discount Type"
              value={cpnType}
              onChange={(e) => setCpnType(e.target.value as any)}
              options={[
                { value: 'PERCENTAGE', label: 'Percentage Discount (%)' },
                { value: 'FIXED', label: 'Fixed Amount Discount (₹)' },
              ]}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: tokens.spacing[3] }}>
            <Input
              name="cpnValue"
              label={`Discount Value ${cpnType === 'PERCENTAGE' ? '(%)' : '(₹)'}`}
              type="number"
              required
              min={1}
              value={cpnValue}
              onChange={(e) => setCpnValue(Number(e.target.value))}
              error={cpnErrors.cpnValue}
            />
            {cpnType === 'PERCENTAGE' ? (
              <Input
                label="Maximum Discount Cap (₹)"
                type="number"
                min={1}
                value={cpnMaxDiscount}
                onChange={(e) => setCpnMaxDiscount(Number(e.target.value))}
              />
            ) : null}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: tokens.spacing[3] }}>
            <Input
              label="Minimum Booking Amount (₹)"
              type="number"
              min={0}
              value={cpnMinAmount}
              onChange={(e) => setCpnMinAmount(Number(e.target.value))}
            />
            <Input
              label="Usage Limit (Total Bookings)"
              type="number"
              min={1}
              value={cpnUsageLimit}
              onChange={(e) => setCpnUsageLimit(Number(e.target.value))}
            />
          </div>

          <Card variant="subtle" padding="sm">
            <div style={{ fontSize: tokens.fontSize.xs, fontWeight: 700, color: tokens.colors.primary, marginBottom: tokens.spacing[2] }}>
              Financial Allocation: Who Absorbs This Discount?
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.spacing[2], fontSize: tokens.fontSize.sm }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], cursor: 'pointer', minHeight: '36px' }}>
                <input
                  type="radio"
                  name="allocation"
                  value="CAREPULSE"
                  checked={cpnAllocation === 'CAREPULSE'}
                  onChange={() => setCpnAllocation('CAREPULSE')}
                />
                <span><strong>Vitlojas Commission Absorbs:</strong> Provider payout is protected.</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], cursor: 'pointer', minHeight: '36px' }}>
                <input
                  type="radio"
                  name="allocation"
                  value="PROVIDER"
                  checked={cpnAllocation === 'PROVIDER'}
                  onChange={() => setCpnAllocation('PROVIDER')}
                />
                <span><strong>Provider Payout Absorbs:</strong> Vitlojas platform commission is protected.</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: tokens.spacing[2], cursor: 'pointer', minHeight: '36px' }}>
                <input
                  type="radio"
                  name="allocation"
                  value="PROPORTIONAL"
                  checked={cpnAllocation === 'PROPORTIONAL'}
                  onChange={() => setCpnAllocation('PROPORTIONAL')}
                />
                <span><strong>Proportional Split:</strong> Split based on baseline shares.</span>
              </label>
            </div>
          </Card>

          <Input
            label="Expiry Date (Optional)"
            type="date"
            value={cpnExpiryDate}
            onChange={(e) => setCpnExpiryDate(e.target.value)}
          />

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.spacing[3] }}>
            <Button type="button" variant="secondary" disabled={savingCoupon} onClick={() => setShowCouponModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={savingCoupon}>
              Create Promotional Coupon
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteCouponId)}
        onClose={() => setDeleteCouponId(null)}
        onConfirm={handleConfirmDeleteCoupon}
        loading={deletingCoupon}
        confirmVariant="danger"
        confirmLabel="Delete Coupon"
        title="Delete promotional coupon?"
        message="Are you sure you want to permanently remove this coupon code?"
      />
    </div>
  );
};

export default ServiceManagementPage;
