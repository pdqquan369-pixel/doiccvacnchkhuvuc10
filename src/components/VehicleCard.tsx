import { useEffect, useState } from 'react';
import {
  CalendarCheck,
  ChevronDown,
  ClipboardCheck,
  Droplets,
  Fuel,
  PackageCheck,
  QrCode,
  Trash2,
  Wrench,
} from 'lucide-react';
import { VEHICLE_STATUSES, type VehicleRecord, type VehicleStatus } from '../shared/fleetTypes';
import { daysUntil, formatViDate, formatViNumber, todayIso } from '../lib/fleetApi';

interface VehicleCardProps {
  vehicle: VehicleRecord;
  onUpdateStatus: (id: number, status: VehicleStatus) => Promise<void>;
  onUpdateWater: (id: number, waterLevel: number) => Promise<void>;
  onUpdateDeadlines: (
    id: number,
    patch: { nextMaintenance?: string; nextRegistration?: string }
  ) => Promise<void>;
  onAddFuel: (
    id: number,
    payload: { liters?: number; date?: string; fillFull?: boolean }
  ) => Promise<void>;
  onCompleteMaintenance: (id: number) => Promise<void>;
  onCompleteRegistration: (id: number) => Promise<void>;
  onOpenInspection: (vehicle: VehicleRecord) => void;
  onOpenFixedEquipment: (vehicle: VehicleRecord) => void;
  onOpenQr?: (vehicle: VehicleRecord) => void;
  onRequestDelete?: (vehicle: VehicleRecord) => void;
  allowDelete?: boolean;
}

const STATUS_TEXT_CLASS: Record<VehicleStatus, string> = {
  'Sẵn sàng': 'text-emerald-700 dark:text-emerald-400',
  'Đang làm nhiệm vụ': 'text-blue-700 dark:text-blue-400',
  'Bảo dưỡng': 'text-amber-700 dark:text-amber-400',
  'Hỏng hóc': 'text-red-700 dark:text-red-400',
};

function deadlineMeta(isoDate: string, warnDays: number): {
  toneClass: string;
  label: string;
} {
  if (!isoDate) {
    return { toneClass: 'text-slate-500 dark:text-slate-400', label: 'Không áp dụng' };
  }
  const d = daysUntil(isoDate);
  if (d < 0) {
    return {
      toneClass: 'text-red-700 dark:text-red-400',
      label: `Quá hạn ${-d} ngày`,
    };
  }
  if (d <= warnDays) {
    return {
      toneClass: 'text-amber-700 dark:text-amber-400',
      label: `Còn ${d} ngày`,
    };
  }
  return {
    toneClass: 'text-emerald-700 dark:text-emerald-400',
    label: `Còn ${d} ngày`,
  };
}

export function VehicleCard({
  vehicle,
  onUpdateStatus,
  onUpdateWater,
  onUpdateDeadlines,
  onAddFuel,
  onCompleteMaintenance,
  onCompleteRegistration,
  onOpenInspection,
  onOpenFixedEquipment,
  onOpenQr,
  onRequestDelete,
  allowDelete = true,
}: VehicleCardProps) {
  const [waterDraft, setWaterDraft] = useState(vehicle.waterLevel);
  const [fuelInput, setFuelInput] = useState('');
  const [fuelDate, setFuelDate] = useState(() => todayIso(0));
  const [showFuelHistory, setShowFuelHistory] = useState(false);
  const [showGearList, setShowGearList] = useState(false);
  const [showFixedList, setShowFixedList] = useState(false);
  const [editingDates, setEditingDates] = useState(false);
  const [maintDraft, setMaintDraft] = useState(vehicle.nextMaintenance);
  const [regDraft, setRegDraft] = useState(vehicle.nextRegistration);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  useEffect(() => {
    setWaterDraft(vehicle.waterLevel);
  }, [vehicle.waterLevel]);

  useEffect(() => {
    setMaintDraft(vehicle.nextMaintenance);
    setRegDraft(vehicle.nextRegistration);
  }, [vehicle.nextMaintenance, vehicle.nextRegistration]);

  const waterPct =
    vehicle.waterCapacity > 0
      ? Math.round((waterDraft / vehicle.waterCapacity) * 100)
      : 0;
  const waterBarColor =
    waterPct <= 25 ? 'bg-red-600' : waterPct <= 50 ? 'bg-amber-500' : 'bg-blue-600';

  const fuelPct =
    vehicle.fuelCapacity > 0
      ? Math.round((vehicle.fuelLevel / vehicle.fuelCapacity) * 100)
      : 0;
  const fuelBarColor =
    fuelPct <= 30 ? 'bg-red-600' : fuelPct <= 60 ? 'bg-amber-500' : 'bg-emerald-600';

  const fuelByDay = vehicle.fuelLog.reduce<Record<string, number>>((acc, entry) => {
    acc[entry.date] = (acc[entry.date] || 0) + entry.liters;
    return acc;
  }, {});
  const fuelDayRows = Object.entries(fuelByDay)
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .slice(0, 14);

  const maintInfo = deadlineMeta(vehicle.nextMaintenance, 14);
  const regInfo = deadlineMeta(vehicle.nextRegistration, 30);

  const fixedIssues = vehicle.fixedEquipment.filter(
    (f) => f.condition !== 'Hoạt động tốt'
  ).length;

  const commitWater = async (targetLevel: number) => {
    const clamped = Math.min(vehicle.waterCapacity, Math.max(0, Math.round(targetLevel)));
    setWaterDraft(clamped);
    if (clamped === vehicle.waterLevel) return;
    setBusyAction('water');
    try {
      await onUpdateWater(vehicle.id, clamped);
    } finally {
      setBusyAction(null);
    }
  };

  const handleFuelSubmit = async (fillFull: boolean) => {
    setBusyAction('fuel');
    try {
      if (fillFull) {
        await onAddFuel(vehicle.id, { date: fuelDate, fillFull: true });
      } else {
        const liters = parseFloat(fuelInput);
        await onAddFuel(vehicle.id, { liters, date: fuelDate, fillFull: false });
        setFuelInput('');
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveDates = async () => {
    setBusyAction('dates');
    try {
      await onUpdateDeadlines(vehicle.id, {
        nextMaintenance: maintDraft,
        nextRegistration: regDraft,
      });
      setEditingDates(false);
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <article className="flex flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
      <div className="space-y-4">
        {/* Top Row: Type + Status */}
        <div>
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
              {vehicle.type}
            </span>
            <span
              className={`font-semibold whitespace-nowrap shrink-0 ${STATUS_TEXT_CLASS[vehicle.status]}`}
            >
              {vehicle.status}
            </span>
          </div>

          <div className="mt-2.5 flex items-center justify-between gap-2.5">
            <div className="min-w-0 truncate rounded-md border-2 border-slate-900 dark:border-slate-200 bg-white dark:bg-slate-950 px-2.5 sm:px-3 py-1 font-mono text-lg sm:text-xl font-bold tracking-wider text-slate-950 dark:text-white tabular-nums">
              {vehicle.plate}
            </div>
            {onOpenQr && (
              <button
                type="button"
                onClick={() => onOpenQr(vehicle)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 sm:py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <QrCode className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
                Mã QR
              </button>
            )}
          </div>

          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              {vehicle.station}
            </span>
            <span className="mx-1.5" aria-hidden="true">
              ·
            </span>
            <span className="font-mono text-slate-500 dark:text-slate-400">
              {vehicle.qrCode}
            </span>
          </p>
        </div>

        {/* Water Tank */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
          {vehicle.waterCapacity > 0 ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-400">
                  <Droplets className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                  Lượng nước trong xe
                </span>
                {waterPct <= 25 ? (
                  <span className="font-semibold text-red-700 dark:text-red-400">Sắp hết nước</span>
                ) : waterPct >= 100 ? (
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">Đầy</span>
                ) : null}
              </div>

              <div className="flex items-baseline gap-1.5 tabular-nums">
                <span className="text-lg font-bold font-mono text-slate-900 dark:text-slate-100">
                  {formatViNumber(waterDraft)}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  / {formatViNumber(vehicle.waterCapacity)} lít ({waterPct}%)
                </span>
              </div>

              <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all duration-150 ${waterBarColor}`}
                  style={{ width: `${waterPct}%` }}
                />
              </div>

              <input
                type="range"
                min={0}
                max={vehicle.waterCapacity}
                step={50}
                value={waterDraft}
                onChange={(e) => setWaterDraft(Number(e.target.value))}
                onPointerUp={() => void commitWater(waterDraft)}
                onKeyUp={() => void commitWater(waterDraft)}
                onBlur={() => void commitWater(waterDraft)}
                aria-label={`Chỉnh lượng nước xe ${vehicle.plate}`}
                className="w-full accent-blue-600 cursor-pointer"
              />

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busyAction === 'water'}
                  onClick={() => void commitWater(vehicle.waterCapacity)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Bơm đầy
                </button>
                <button
                  type="button"
                  disabled={busyAction === 'water'}
                  onClick={() => void commitWater(Math.max(0, waterDraft - 1000))}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Dùng 1.000 lít
                </button>
              </div>
            </div>
          ) : (
            <p className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <Droplets className="h-3.5 w-3.5 text-slate-400" />
              Phương tiện này không có téc nước
            </p>
          )}
        </div>

        {/* Fuel Section */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-600 dark:text-slate-400">
              <Fuel className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              Nhiên liệu
            </span>
            <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
              <strong className="text-slate-900 dark:text-slate-100">
                {formatViNumber(vehicle.fuelLevel)}
              </strong>{' '}
              / {formatViNumber(vehicle.fuelCapacity)} lít ({fuelPct}%)
            </span>
          </div>

          <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full transition-all duration-150 ${fuelBarColor}`}
              style={{ width: `${fuelPct}%` }}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min={0}
              step="any"
              placeholder="Số lít"
              value={fuelInput}
              onChange={(e) => setFuelInput(e.target.value)}
              aria-label={`Số lít bổ sung cho xe ${vehicle.plate}`}
              className="w-full min-w-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 sm:py-1.5 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
            />
            <input
              type="date"
              value={fuelDate}
              onChange={(e) => setFuelDate(e.target.value)}
              aria-label={`Ngày đổ nhiên liệu xe ${vehicle.plate}`}
              className="w-full min-w-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-2 sm:py-1.5 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
            />
            <button
              type="button"
              disabled={busyAction === 'fuel'}
              onClick={() => void handleFuelSubmit(false)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 sm:py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
            >
              + Bổ sung
            </button>
            <button
              type="button"
              disabled={busyAction === 'fuel'}
              onClick={() => void handleFuelSubmit(true)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 sm:py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap cursor-pointer"
            >
              Đổ đầy
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowFuelHistory((p) => !p)}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
          >
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${showFuelHistory ? 'rotate-180' : ''}`}
            />
            Lịch sử đổ nhiên liệu theo ngày ({fuelDayRows.length})
          </button>

          {showFuelHistory && (
            <ul className="pl-4 list-disc text-xs text-slate-600 dark:text-slate-400 space-y-0.5 tabular-nums">
              {fuelDayRows.length === 0 ? (
                <li>Chưa có lần đổ nào</li>
              ) : (
                fuelDayRows.map(([d, liters]) => (
                  <li key={d}>
                    {formatViDate(d)}:{' '}
                    <strong className="font-mono text-slate-900 dark:text-slate-200">
                      +{formatViNumber(Math.round(liters * 10) / 10)} lít
                    </strong>
                  </li>
                ))
              )}
            </ul>
          )}
        </div>

        {/* Fixed Allocated Equipment Section */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowFixedList((p) => !p)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${showFixedList ? 'rotate-180' : ''}`}
              />
              <span>Thiết bị cấp phát cố định ({vehicle.fixedEquipment.length})</span>
            </button>

            <span
              className={`text-xs font-medium ${
                fixedIssues > 0
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {fixedIssues > 0 ? `${fixedIssues} cần lưu ý` : 'Đủ & tốt'}
            </span>
          </div>

          {showFixedList && (
            <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
              {vehicle.fixedEquipment.length === 0 ? (
                <li>Chưa khai báo thiết bị cố định</li>
              ) : (
                vehicle.fixedEquipment.map((f, idx) => (
                  <li
                    key={`${f.assetCode}-${idx}`}
                    className="flex items-baseline justify-between gap-2 border-b border-slate-100 dark:border-slate-800/70 pb-1 last:border-0"
                  >
                    <span className="truncate text-slate-700 dark:text-slate-300">
                      {f.name}{' '}
                      <span className="font-mono text-[11px] text-slate-400">
                        ({f.assetCode})
                      </span>
                    </span>
                    <span className="font-mono tabular-nums whitespace-nowrap shrink-0 text-slate-800 dark:text-slate-200">
                      {f.quantity} {f.unit}
                      {f.condition !== 'Hoạt động tốt' ? ` · ${f.condition}` : ''}
                    </span>
                  </li>
                ))
              )}
            </ul>
          )}

          <button
            type="button"
            onClick={() => onOpenFixedEquipment(vehicle)}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <PackageCheck className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
            Quản lý thiết bị cấp phát cố định
          </button>
        </div>

        {/* Gear & Inspection Checklist */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <button
            type="button"
            onClick={() => setShowGearList((p) => !p)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${showGearList ? 'rotate-180' : ''}`}
            />
            Trang thiết bị kiểm tra trên xe ({vehicle.gear.length} hạng mục)
          </button>

          {showGearList && (
            <ul className="pl-4 list-disc text-xs text-slate-600 dark:text-slate-400 space-y-0.5">
              {vehicle.gear.map((item, idx) => (
                <li key={`${item.name}-${idx}`}>
                  {item.name}:{' '}
                  <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-200">
                    {item.quantity}
                  </strong>
                </li>
              ))}
            </ul>
          )}

          <div className="flex items-center justify-between gap-2 text-xs">
            {vehicle.lastCheck ? (
              <>
                <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                  Kiểm tra ngày {formatViDate(vehicle.lastCheck.date)}
                </span>
                <span
                  className={`font-semibold tabular-nums ${
                    vehicle.lastCheck.ok === vehicle.lastCheck.total
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : vehicle.lastCheck.bad > 0
                        ? 'text-red-700 dark:text-red-400'
                        : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {vehicle.lastCheck.ok}/{vehicle.lastCheck.total} đạt
                </span>
              </>
            ) : (
              <span className="text-slate-500 dark:text-slate-400">Chưa kiểm tra lần nào</span>
            )}
          </div>

          <button
            type="button"
            onClick={() => onOpenInspection(vehicle)}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700 transition-colors cursor-pointer"
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            Kiểm tra phương tiện
          </button>
        </div>
      </div>

      {/* Registration, Maintenance & Status Controls */}
      <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
        {/* Registration Deadline */}
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs tabular-nums">
          <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
            <CalendarCheck className="h-3.5 w-3.5 shrink-0" />
            Đăng kiểm:{' '}
            <span className="font-mono text-slate-700 dark:text-slate-300">
              {vehicle.nextRegistration ? formatViDate(vehicle.nextRegistration) : '—'}
            </span>
          </span>
          <span className={`font-semibold whitespace-nowrap ${regInfo.toneClass}`}>{regInfo.label}</span>
        </div>

        {/* Maintenance Deadline */}
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs tabular-nums">
          <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
            <Wrench className="h-3.5 w-3.5 shrink-0" />
            Bảo dưỡng:{' '}
            <span className="font-mono text-slate-700 dark:text-slate-300">
              {formatViDate(vehicle.nextMaintenance)}
            </span>
          </span>
          <span className={`font-semibold whitespace-nowrap ${maintInfo.toneClass}`}>{maintInfo.label}</span>
        </div>

        {/* Optional inline deadline editor */}
        {editingDates ? (
          <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-2.5 space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="min-w-0 text-[11px] text-slate-500 dark:text-slate-400 flex flex-col gap-1">
                Hạn đăng kiểm
                <input
                  type="date"
                  value={regDraft}
                  onChange={(e) => setRegDraft(e.target.value)}
                  className="w-full min-w-0 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
              </label>
              <label className="min-w-0 text-[11px] text-slate-500 dark:text-slate-400 flex flex-col gap-1">
                Hạn bảo dưỡng
                <input
                  type="date"
                  value={maintDraft}
                  onChange={(e) => setMaintDraft(e.target.value)}
                  className="w-full min-w-0 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
              </label>
            </div>
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setEditingDates(false)}
                className="rounded border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={busyAction === 'dates'}
                onClick={() => void handleSaveDates()}
                className="rounded bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
              >
                Lưu hạn
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => void onCompleteRegistration(vehicle.id)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-2 sm:py-1.5 text-[11px] sm:text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 truncate cursor-pointer"
            >
              Đã đăng kiểm
            </button>
            <button
              type="button"
              onClick={() => void onCompleteMaintenance(vehicle.id)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-2 sm:py-1.5 text-[11px] sm:text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 truncate cursor-pointer"
            >
              Đã bảo dưỡng
            </button>
            <button
              type="button"
              onClick={() => setEditingDates(true)}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2 sm:py-1.5 text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 truncate cursor-pointer"
            >
              Sửa hạn
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={vehicle.status}
            onChange={(e) => void onUpdateStatus(vehicle.id, e.target.value as VehicleStatus)}
            aria-label={`Trạng thái xe ${vehicle.plate}`}
            className="flex-1 min-w-[140px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200"
          >
            {VEHICLE_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          {allowDelete && onRequestDelete && (
            <button
              type="button"
              onClick={() => onRequestDelete(vehicle)}
              aria-label={`Xóa xe ${vehicle.plate}`}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Xóa
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
