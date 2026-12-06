import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Globe, Moon, Plus, QrCode, Search, Sun, X } from 'lucide-react';
import { AddVehiclePanel } from './components/AddVehiclePanel';
import { ConfirmModal } from './components/ConfirmModal';
import { DatabaseView } from './components/DatabaseView';
import { FixedEquipmentModal } from './components/FixedEquipmentModal';
import { InspectionModal } from './components/InspectionModal';
import { OperationsLogView } from './components/OperationsLogView';
import { QrBatchView } from './components/QrBatchView';
import { QrScannerModal } from './components/QrScannerModal';
import { QrStickerModal } from './components/QrStickerModal';
import { SharePublicModal } from './components/SharePublicModal';
import { VehicleCard } from './components/VehicleCard';
import {
  addFuelLog,
  completeMaintenance,
  completeRegistration,
  createVehicle,
  deleteVehicle,
  fetchAppConfig,
  fetchVehicleByQr,
  fetchVehicles,
  formatViNumber,
  savePublicUrl,
  saveVehicleFixedEquipment,
  saveVehicleGear,
  updateVehicle,
} from './lib/fleetApi';
import {
  UNIT_NAME,
  VEHICLE_GROUPS,
  VEHICLE_STATUSES,
  type FixedEquipmentItem,
  type GearItem,
  type VehicleRecord,
  type VehicleStatus,
} from './shared/fleetTypes';

type ActiveTab = 'fleet' | 'qr-stickers' | 'operations' | 'database';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('fleet');
  const [vehicles, setVehicles] = useState<VehicleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [showAddForm, setShowAddForm] = useState(false);

  const [inspectingId, setInspectingId] = useState<number | null>(null);
  const [fixedEqVehicleId, setFixedEqVehicleId] = useState<number | null>(null);
  const [qrModalVehicleId, setQrModalVehicleId] = useState<number | null>(null);
  const [deletingVehicle, setDeletingVehicle] = useState<VehicleRecord | null>(null);
  const [busyDelete, setBusyDelete] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);

  const [qrBaseUrl, setQrBaseUrl] = useState<string>(() => window.location.origin);
  const [originMeta, setOriginMeta] = useState<{
    currentOrigin: string;
    sharedOrigin: string;
    isSharedLive: boolean;
    isPublicOpen: boolean;
    savedPublicUrl: string;
  }>(() => ({
    currentOrigin: window.location.origin,
    sharedOrigin: window.location.origin.replace('://ais-dev-', '://ais-pre-'),
    isSharedLive: false,
    isPublicOpen:
      !window.location.origin.includes('://ais-dev-') &&
      !window.location.origin.includes('://ais-pre-'),
    savedPublicUrl: '',
  }));

  // QR scan focused view state (?xe=KV10-XE-01 or /xe/KV10-XE-01)
  const [scannedCode, setScannedCode] = useState<string | null>(() => {
    const raw = new URLSearchParams(window.location.search).get('xe');
    if (raw && raw.trim()) return raw.trim();
    const pathMatch = window.location.pathname.match(/^\/xe\/([^/]+)$/i);
    return pathMatch?.[1] ? decodeURIComponent(pathMatch[1]).trim() : null;
  });
  const [scannedVehicle, setScannedVehicle] = useState<VehicleRecord | null>(null);
  const [loadingScan, setLoadingScan] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('pccc-theme');
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('pccc-theme', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage restrictions
    }
  }, [darkMode]);

  const showNotice = useCallback((type: 'ok' | 'error', text: string) => {
    setNotice({ type, text });
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const loadFleet = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const list = await fetchVehicles();
      setVehicles(list);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Không thể kết nối cơ sở dữ liệu phương tiện.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFleet();
    void fetchAppConfig()
      .then((cfg) => {
        if (cfg.publicUrl) setQrBaseUrl(cfg.publicUrl);
        setOriginMeta({
          currentOrigin: cfg.currentOrigin || window.location.origin,
          sharedOrigin:
            cfg.sharedOrigin ||
            window.location.origin.replace('://ais-dev-', '://ais-pre-'),
          isSharedLive: Boolean(cfg.isSharedLive),
          isPublicOpen: Boolean(cfg.isPublicOpen),
          savedPublicUrl: cfg.savedPublicUrl || '',
        });
      })
      .catch(() => {
        // Fallback to current window.location.origin
      });
  }, [loadFleet]);

  // Real-time Server-Sent Events sync across all concurrent users
  useEffect(() => {
    const es = new EventSource('/api/events');
    let hasConnectedOnce = false;

    es.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as {
          type?: string;
          vehicle?: VehicleRecord;
          vehicleId?: number;
          vehicles?: VehicleRecord[];
          publicUrl?: string;
        };

        if (msg.type === 'connected') {
          if (hasConnectedOnce) {
            void loadFleet();
          }
          hasConnectedOnce = true;
          return;
        }

        if (msg.type === 'vehicle:created' && msg.vehicle) {
          const created = msg.vehicle;
          setVehicles((prev) =>
            prev.some((v) => v.id === created.id)
              ? prev.map((v) => (v.id === created.id ? created : v))
              : [created, ...prev]
          );
        } else if (msg.type === 'vehicle:updated' && msg.vehicle) {
          const updated = msg.vehicle;
          setVehicles((prev) => prev.map((v) => (v.id === updated.id ? updated : v)));
          setScannedVehicle((prev) => (prev && prev.id === updated.id ? updated : prev));
        } else if (msg.type === 'vehicle:deleted' && typeof msg.vehicleId === 'number') {
          const deletedId = msg.vehicleId;
          setVehicles((prev) => prev.filter((v) => v.id !== deletedId));
        } else if (msg.type === 'fleet:replaced' && Array.isArray(msg.vehicles)) {
          setVehicles(msg.vehicles);
        } else if (msg.type === 'config:updated' && typeof msg.publicUrl === 'string') {
          setQrBaseUrl(msg.publicUrl);
        }
      } catch {
        // Ignore malformed SSE frame
      }
    };

    return () => {
      es.close();
    };
  }, [loadFleet]);

  useEffect(() => {
    if (!scannedCode) {
      setScannedVehicle(null);
      setScanError(null);
      return;
    }
    let active = true;
    setLoadingScan(true);
    setScanError(null);
    void fetchVehicleByQr(scannedCode)
      .then((veh) => {
        if (!active) return;
        setScannedVehicle(veh);
      })
      .catch((err) => {
        if (!active) return;
        setScannedVehicle(null);
        setScanError(
          err instanceof Error ? err.message : 'Không tìm thấy phương tiện cho mã QR này.'
        );
      })
      .finally(() => {
        if (active) setLoadingScan(false);
      });
    return () => {
      active = false;
    };
  }, [scannedCode]);

  const openScannedVehicle = (qrCode: string) => {
    setQrModalVehicleId(null);
    setScannedCode(qrCode);
    const url = new URL(window.location.href);
    url.searchParams.set('xe', qrCode);
    window.history.replaceState({}, '', url.toString());
  };

  const exitScannedView = () => {
    setScannedCode(null);
    setScannedVehicle(null);
    setScanError(null);
    const url = new URL(window.location.href);
    url.searchParams.delete('xe');
    window.history.replaceState({}, '', url.toString());
  };

  const replaceVehicleInState = useCallback((updated: VehicleRecord) => {
    setVehicles((prev) => prev.map((v) => (v.id === updated.id ? updated : v)));
    setScannedVehicle((prev) => (prev && prev.id === updated.id ? updated : prev));
  }, []);

  const stats = useMemo(() => {
    let ready = 0;
    let duty = 0;
    let attention = 0;
    let totalWater = 0;
    let totalFuel = 0;
    for (const v of vehicles) {
      if (v.status === 'Sẵn sàng') ready += 1;
      else if (v.status === 'Đang làm nhiệm vụ') duty += 1;
      else attention += 1;
      totalWater += v.waterLevel;
      totalFuel += v.fuelLevel;
    }
    return {
      total: vehicles.length,
      ready,
      duty,
      attention,
      totalWater,
      totalFuel: Math.round(totalFuel),
    };
  }, [vehicles]);

  const filteredVehicles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vehicles.filter((v) => {
      if (statusFilter && v.status !== statusFilter) return false;
      if (!q) return true;
      return `${v.plate} ${v.station} ${v.type} ${v.qrCode}`.toLowerCase().includes(q);
    });
  }, [vehicles, search, statusFilter]);

  const groupedVehicles = useMemo(() => {
    const usedIds = new Set<number>();
    const sections = VEHICLE_GROUPS.map((group) => {
      const items = filteredVehicles.filter((v) => group.types.includes(v.type));
      items.forEach((v) => usedIds.add(v.id));
      return { label: group.label, items };
    }).filter((s) => s.items.length > 0);

    const rest = filteredVehicles.filter((v) => !usedIds.has(v.id));
    if (rest.length > 0) {
      sections.push({ label: 'Khác', items: rest });
    }
    return sections;
  }, [filteredVehicles]);

  const inspectingVehicle = useMemo(
    () =>
      vehicles.find((v) => v.id === inspectingId) ||
      (scannedVehicle && scannedVehicle.id === inspectingId ? scannedVehicle : null),
    [vehicles, inspectingId, scannedVehicle]
  );

  const fixedEqVehicle = useMemo(
    () =>
      vehicles.find((v) => v.id === fixedEqVehicleId) ||
      (scannedVehicle && scannedVehicle.id === fixedEqVehicleId ? scannedVehicle : null),
    [vehicles, fixedEqVehicleId, scannedVehicle]
  );

  const qrModalVehicle = useMemo(
    () =>
      vehicles.find((v) => v.id === qrModalVehicleId) ||
      (scannedVehicle && scannedVehicle.id === qrModalVehicleId ? scannedVehicle : null),
    [vehicles, qrModalVehicleId, scannedVehicle]
  );

  const handleCreateVehicle = async (input: {
    plate: string;
    type: string;
    station: string;
    waterCapacity: number;
    fuelCapacity: number;
    nextMaintenance: string;
    nextRegistration?: string;
  }) => {
    const created = await createVehicle(input);
    setVehicles((prev) => [created, ...prev]);
    setShowAddForm(false);
    setActiveTab('fleet');
    showNotice('ok', `Đã thêm xe ${created.plate} (Mã QR: ${created.qrCode}).`);
  };

  const handleUpdateStatus = async (id: number, status: VehicleStatus) => {
    try {
      const updated = await updateVehicle(id, { status });
      replaceVehicleInState(updated);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Cập nhật trạng thái thất bại.');
    }
  };

  const handleUpdateWater = async (id: number, waterLevel: number) => {
    try {
      const updated = await updateVehicle(id, { waterLevel });
      replaceVehicleInState(updated);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Cập nhật lượng nước thất bại.');
    }
  };

  const handleUpdateDeadlines = async (
    id: number,
    patch: { nextMaintenance?: string; nextRegistration?: string }
  ) => {
    try {
      const updated = await updateVehicle(id, patch);
      replaceVehicleInState(updated);
      showNotice('ok', `Đã cập nhật hạn đăng kiểm & bảo dưỡng cho ${updated.plate}.`);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Cập nhật thời hạn thất bại.');
    }
  };

  const handleAddFuel = async (
    id: number,
    payload: { liters?: number; date?: string; fillFull?: boolean }
  ) => {
    try {
      const res = await addFuelLog(id, payload);
      replaceVehicleInState(res.vehicle);
      if (res.capped) {
        showNotice(
          'ok',
          `Bình chỉ chứa thêm được ${formatViNumber(res.addedLiters)} lít, đã ghi nhận đầy bình cho ${res.vehicle.plate}.`
        );
      } else {
        showNotice(
          'ok',
          `Đã bổ sung +${formatViNumber(res.addedLiters)} lít nhiên liệu cho ${res.vehicle.plate}.`
        );
      }
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Không thể bổ sung nhiên liệu.');
    }
  };

  const handleCompleteMaintenance = async (id: number) => {
    try {
      const updated = await completeMaintenance(id);
      replaceVehicleInState(updated);
      showNotice('ok', `Đã ghi nhận bảo dưỡng xong cho ${updated.plate} (+90 ngày).`);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Không thể cập nhật bảo dưỡng.');
    }
  };

  const handleCompleteRegistration = async (id: number) => {
    try {
      const updated = await completeRegistration(id);
      replaceVehicleInState(updated);
      showNotice('ok', `Đã gia hạn đăng kiểm cho ${updated.plate} (+180 ngày).`);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Không thể gia hạn đăng kiểm.');
    }
  };

  const handleSaveInspection = async (id: number, gear: GearItem[]) => {
    try {
      const updated = await saveVehicleGear(id, gear, true);
      replaceVehicleInState(updated);
      showNotice('ok', `Đã lưu kết quả kiểm tra trang thiết bị cho ${updated.plate}.`);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Lưu kiểm tra thất bại.');
      throw err;
    }
  };

  const handleSaveFixedEquipment = async (id: number, fixedEquipment: FixedEquipmentItem[]) => {
    try {
      const updated = await saveVehicleFixedEquipment(id, fixedEquipment);
      replaceVehicleInState(updated);
      showNotice('ok', `Đã lưu danh mục thiết bị cấp phát cố định cho ${updated.plate}.`);
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error ? err.message : 'Lưu thiết bị cấp phát cố định thất bại.'
      );
      throw err;
    }
  };

  const handleSavePublicUrl = async (nextUrl: string) => {
    try {
      const cfg = await savePublicUrl(nextUrl);
      setQrBaseUrl(cfg.publicUrl);
      setOriginMeta({
        currentOrigin: cfg.currentOrigin,
        sharedOrigin: cfg.sharedOrigin,
        isSharedLive: Boolean(cfg.isSharedLive),
        isPublicOpen: Boolean(cfg.isPublicOpen),
        savedPublicUrl: cfg.savedPublicUrl || '',
      });
      showNotice(
        'ok',
        cfg.savedPublicUrl
          ? `Đã lưu địa chỉ web QR cố định: ${cfg.savedPublicUrl}`
          : 'Đã khôi phục địa chỉ web QR mặc định.'
      );
    } catch (err) {
      showNotice(
        'error',
        err instanceof Error ? err.message : 'Không thể lưu địa chỉ trang web QR.'
      );
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingVehicle) return;
    setBusyDelete(true);
    try {
      await deleteVehicle(deletingVehicle.id);
      const removedPlate = deletingVehicle.plate;
      setVehicles((prev) => prev.filter((v) => v.id !== deletingVehicle.id));
      if (scannedVehicle && scannedVehicle.id === deletingVehicle.id) {
        exitScannedView();
      }
      setDeletingVehicle(null);
      showNotice('ok', `Đã xóa phương tiện ${removedPlate} khỏi cơ sở dữ liệu.`);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Xóa phương tiện thất bại.');
    } finally {
      setBusyDelete(false);
    }
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 flex flex-col">
      {/* 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 print:hidden">
        <div className="mx-auto flex h-14 sm:h-16 max-w-[1360px] items-center justify-between gap-3 lg:gap-8 px-4 sm:px-6">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => {
              if (scannedCode) exitScannedView();
              setActiveTab('fleet');
            }}
            className="min-w-0 truncate text-left text-sm sm:text-base lg:text-lg font-extrabold tracking-tight text-slate-900 dark:text-white cursor-pointer"
          >
            {UNIT_NAME}
          </button>

          {/* Zone 2: Concise single-line navigation */}
          {!scannedCode && (
            <nav className="hidden lg:flex items-center gap-5 xl:gap-6 text-sm font-semibold">
              {(
                [
                  { id: 'fleet', label: 'Xe & Phương tiện' },
                  { id: 'qr-stickers', label: 'Tem QR dán xe' },
                  { id: 'operations', label: 'Đăng kiểm & Bảo dưỡng' },
                  { id: 'database', label: 'Cơ sở dữ liệu' },
                ] as { id: ActiveTab; label: string }[]
              ).map((nav) => (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() => setActiveTab(nav.id)}
                  className={`border-b-2 py-5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeTab === nav.id
                      ? 'border-red-600 text-slate-900 dark:text-white'
                      : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {nav.label}
                </button>
              ))}
            </nav>
          )}

          {/* Zone 3: Single primary CTA */}
          <div className="flex items-center shrink-0">
            {scannedCode ? (
              <button
                type="button"
                onClick={exitScannedView}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 sm:px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Toàn bộ đội xe</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('fleet');
                  setShowAddForm((prev) => !prev);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 sm:px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="sm:hidden">Thêm xe</span>
                <span className="hidden sm:inline">Thêm phương tiện</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile & Tablet Navigation Strip */}
      {!scannedCode && (
        <div className="lg:hidden border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 sm:px-6 py-2 flex items-center gap-4 overflow-x-auto print:hidden">
          {(
            [
              { id: 'fleet', label: 'Xe & Phương tiện' },
              { id: 'qr-stickers', label: 'Tem QR dán xe' },
              { id: 'operations', label: 'Đăng kiểm & Bảo dưỡng' },
              { id: 'database', label: 'Cơ sở dữ liệu' },
            ] as { id: ActiveTab; label: string }[]
          ).map((nav) => (
            <button
              key={nav.id}
              type="button"
              onClick={() => setActiveTab(nav.id)}
              className={`text-xs font-semibold py-1 whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === nav.id
                  ? 'text-red-600 dark:text-red-400 underline underline-offset-4'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {nav.label}
            </button>
          ))}
        </div>
      )}

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-6 sm:px-6 space-y-6">
        {/* Feedback Banner */}
        {notice && (
          <div
            role="status"
            className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium print:hidden ${
              notice.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300'
                : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900/60 dark:bg-red-950/50 dark:text-red-300'
            }`}
          >
            <span>{notice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Đóng thông báo"
              className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* QR-Scanned Single Vehicle Focused View */}
        {scannedCode ? (
          <div className="mx-auto max-w-3xl space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 sm:px-5 py-4">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-red-600 dark:text-red-400">
                  <QrCode className="h-4 w-4 shrink-0" />
                  <span className="truncate">Hồ sơ phương tiện qua mã QR · {scannedCode}</span>
                </div>
                <h1 className="mt-1 text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                  {scannedVehicle
                    ? `${scannedVehicle.type} — ${scannedVehicle.plate}`
                    : 'Đang tra cứu phương tiện...'}
                </h1>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setScannerOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                >
                  <QrCode className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
                  Quét mã khác
                </button>
                <button
                  type="button"
                  onClick={() => setDarkMode((d) => !d)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
                >
                  {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                  {darkMode ? 'Sáng' : 'Tối'}
                </button>
              </div>
            </div>

            {loadingScan ? (
              <div className="h-96 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
            ) : scanError || !scannedVehicle ? (
              <div className="rounded-xl border border-red-200 dark:border-red-900 bg-white dark:bg-slate-900 p-8 text-center space-y-3">
                <p className="text-sm font-medium text-red-700 dark:text-red-400">
                  {scanError || 'Không tìm thấy phương tiện.'}
                </p>
                <button
                  type="button"
                  onClick={exitScannedView}
                  className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
                >
                  Xem danh sách toàn đội xe
                </button>
              </div>
            ) : (
              <div className="space-y-6">
                <VehicleCard
                  vehicle={scannedVehicle}
                  onUpdateStatus={handleUpdateStatus}
                  onUpdateWater={handleUpdateWater}
                  onUpdateDeadlines={handleUpdateDeadlines}
                  onAddFuel={handleAddFuel}
                  onCompleteMaintenance={handleCompleteMaintenance}
                  onCompleteRegistration={handleCompleteRegistration}
                  onOpenInspection={(v) => setInspectingId(v.id)}
                  onOpenFixedEquipment={(v) => setFixedEqVehicleId(v.id)}
                  onOpenQr={(v) => setQrModalVehicleId(v.id)}
                  onRequestDelete={(v) => setDeletingVehicle(v)}
                />

                {/* Full Fixed Equipment Table directly visible upon scanning */}
                <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                    <div className="min-w-0">
                      <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        Danh mục thiết bị cấp phát cố định trên xe ({scannedVehicle.fixedEquipment.length})
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        Tài sản kỹ thuật lắp đặt, cấp phát cố định theo xe {scannedVehicle.plate}.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFixedEqVehicleId(scannedVehicle.id)}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Chỉnh sửa
                    </button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[540px] text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400">
                          <th className="py-2.5 px-4 font-semibold">Mã tài sản</th>
                          <th className="py-2.5 px-4 font-semibold">Tên thiết bị cố định</th>
                          <th className="py-2.5 px-4 font-semibold text-right">Số lượng</th>
                          <th className="py-2.5 px-4 font-semibold">Tình trạng</th>
                          <th className="py-2.5 px-4 font-semibold">Ghi chú</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {scannedVehicle.fixedEquipment.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-6 text-center text-slate-500">
                              Chưa có thiết bị cấp phát cố định nào.
                            </td>
                          </tr>
                        ) : (
                          scannedVehicle.fixedEquipment.map((item, idx) => (
                            <tr key={`${item.assetCode}-${idx}`}>
                              <td className="py-2.5 px-4 font-mono text-slate-500 whitespace-nowrap">
                                {item.assetCode}
                              </td>
                              <td className="py-2.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                                {item.name}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                                {item.quantity} {item.unit}
                              </td>
                              <td className="py-2.5 px-4 whitespace-nowrap font-medium text-slate-700 dark:text-slate-300">
                                {item.condition}
                              </td>
                              <td className="py-2.5 px-4 text-slate-500 dark:text-slate-400">
                                {item.note || '—'}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* KPI Overview Strip */}
            <section
              aria-label="Tổng quan phương tiện Khu vực số 10"
              className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 print:hidden"
            >
              {[
                { label: 'Tổng phương tiện', value: formatViNumber(stats.total) },
                { label: 'Sẵn sàng chiến đấu', value: formatViNumber(stats.ready) },
                { label: 'Đang làm nhiệm vụ', value: formatViNumber(stats.duty) },
                { label: 'Bảo dưỡng / Hỏng hóc', value: formatViNumber(stats.attention) },
                { label: 'Tổng lượng nước (lít)', value: formatViNumber(stats.totalWater) },
                { label: 'Tổng nhiên liệu (lít)', value: formatViNumber(stats.totalFuel) },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3.5"
                >
                  <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {stat.value}
                  </div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {stat.label}
                  </div>
                </div>
              ))}
            </section>

            {/* Active View */}
            {activeTab === 'fleet' && (
              <div className="space-y-6">
                {/* Search & Filter Toolbar */}
                <div className="flex flex-col lg:flex-row lg:items-center gap-2.5 sm:gap-3 print:hidden">
                  <div className="relative w-full lg:flex-1 lg:min-w-[240px]">
                    <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Tìm biển số, mã QR, bộ phận trực hoặc loại xe…"
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-9 pr-3 py-2.5 sm:py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-600/30 focus:border-red-600"
                    />
                  </div>

                  <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      aria-label="Lọc theo trạng thái"
                      className="col-span-2 sm:col-span-1 w-full sm:w-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2.5 sm:py-2 text-sm sm:text-xs font-medium text-slate-700 dark:text-slate-200"
                    >
                      <option value="">Tất cả trạng thái</option>
                      {VEHICLE_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => setScannerOpen(true)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2.5 sm:py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <QrCode className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
                      Quét QR
                    </button>

                    <button
                      type="button"
                      onClick={() => setShareOpen(true)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2.5 sm:py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Globe className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
                      Chia sẻ web
                    </button>

                    <button
                      type="button"
                      onClick={() => setDarkMode((d) => !d)}
                      aria-label={darkMode ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
                      className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2.5 sm:py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                      {darkMode ? 'Giao diện sáng' : 'Giao diện tối'}
                    </button>
                  </div>
                </div>

                {showAddForm && (
                  <AddVehiclePanel
                    onSubmit={handleCreateVehicle}
                    onCancel={() => setShowAddForm(false)}
                  />
                )}

                {loading ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                    {[1, 2, 3].map((n) => (
                      <div
                        key={n}
                        className="h-80 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse p-5"
                      />
                    ))}
                  </div>
                ) : loadError ? (
                  <div className="rounded-xl border border-red-200 dark:border-red-900 bg-white dark:bg-slate-900 p-8 text-center space-y-3">
                    <p className="text-sm font-medium text-red-700 dark:text-red-400">
                      {loadError}
                    </p>
                    <button
                      type="button"
                      onClick={() => void loadFleet()}
                      className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
                    >
                      Thử kết nối lại
                    </button>
                  </div>
                ) : groupedVehicles.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      {vehicles.length === 0
                        ? `Chưa có phương tiện nào của ${UNIT_NAME}.`
                        : 'Không tìm thấy phương tiện phù hợp với bộ lọc hiện tại.'}
                    </p>
                    {vehicles.length === 0 ? (
                      <button
                        type="button"
                        onClick={() => setShowAddForm(true)}
                        className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
                      >
                        + Thêm phương tiện đầu tiên
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setSearch('');
                          setStatusFilter('');
                        }}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Xóa bộ lọc
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-8">
                    {groupedVehicles.map((section) => (
                      <section key={section.label} className="space-y-3">
                        <div className="flex items-baseline justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                            {section.label}
                          </h2>
                          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {section.items.length} phương tiện
                          </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                          {section.items.map((vehicle) => (
                            <VehicleCard
                              key={vehicle.id}
                              vehicle={vehicle}
                              onUpdateStatus={handleUpdateStatus}
                              onUpdateWater={handleUpdateWater}
                              onUpdateDeadlines={handleUpdateDeadlines}
                              onAddFuel={handleAddFuel}
                              onCompleteMaintenance={handleCompleteMaintenance}
                              onCompleteRegistration={handleCompleteRegistration}
                              onOpenInspection={(v) => setInspectingId(v.id)}
                              onOpenFixedEquipment={(v) => setFixedEqVehicleId(v.id)}
                              onOpenQr={(v) => setQrModalVehicleId(v.id)}
                              onRequestDelete={(v) => setDeletingVehicle(v)}
                            />
                          ))}
                        </div>
                      </section>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'qr-stickers' && (
              <QrBatchView
                vehicles={vehicles}
                baseUrl={qrBaseUrl}
                currentOrigin={originMeta.currentOrigin}
                sharedOrigin={originMeta.sharedOrigin}
                isSharedLive={originMeta.isSharedLive}
                onChangeBaseUrl={setQrBaseUrl}
                onSaveBaseUrl={handleSavePublicUrl}
                onTestScan={openScannedVehicle}
                onOpenScanner={() => setScannerOpen(true)}
              />
            )}

            {activeTab === 'operations' && (
              <OperationsLogView
                vehicles={vehicles}
                onCompleteMaintenance={handleCompleteMaintenance}
                onCompleteRegistration={handleCompleteRegistration}
                onRefillWater={handleUpdateWater}
                onFillFuel={(id) => handleAddFuel(id, { fillFull: true })}
              />
            )}

            {activeTab === 'database' && (
              <DatabaseView
                vehicles={vehicles}
                onDataReplaced={(nextVehicles, msg) => {
                  setVehicles(nextVehicles);
                  showNotice('ok', msg);
                }}
                onError={(msg) => showNotice('error', msg)}
              />
            )}
          </>
        )}
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 py-5 px-4 text-center text-xs text-slate-500 dark:text-slate-400 print:hidden">
        {UNIT_NAME} · Dữ liệu phương tiện lưu trữ trong cơ sở dữ liệu SQLite.
      </footer>

      <InspectionModal
        vehicle={inspectingVehicle}
        onClose={() => setInspectingId(null)}
        onSave={handleSaveInspection}
      />

      <FixedEquipmentModal
        vehicle={fixedEqVehicle}
        onClose={() => setFixedEqVehicleId(null)}
        onSave={handleSaveFixedEquipment}
      />

      <QrStickerModal
        vehicle={qrModalVehicle}
        baseUrl={qrBaseUrl}
        currentOrigin={originMeta.currentOrigin}
        sharedOrigin={originMeta.sharedOrigin}
        isSharedLive={originMeta.isSharedLive}
        onChangeBaseUrl={setQrBaseUrl}
        onSaveBaseUrl={handleSavePublicUrl}
        onClose={() => setQrModalVehicleId(null)}
        onTestScan={openScannedVehicle}
      />

      <SharePublicModal
        open={shareOpen}
        publicUrl={qrBaseUrl}
        isSharedLive={originMeta.isSharedLive}
        onChangePublicUrl={setQrBaseUrl}
        onSavePublicUrl={handleSavePublicUrl}
        onClose={() => setShareOpen(false)}
      />

      <QrScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetectedCode={openScannedVehicle}
      />

      <ConfirmModal
        open={Boolean(deletingVehicle)}
        title={`Xóa phương tiện ${deletingVehicle?.plate ?? ''}?`}
        description="Phương tiện này cùng toàn bộ thiết bị cấp phát cố định, lịch sử đổ nhiên liệu, đăng kiểm và bảo dưỡng sẽ bị xóa khỏi cơ sở dữ liệu SQLite."
        confirmLabel="Xóa phương tiện"
        busy={busyDelete}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingVehicle(null)}
      />
    </div>
  );
}
