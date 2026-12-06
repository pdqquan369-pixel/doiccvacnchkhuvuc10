import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { DEFAULT_FUEL_CAPACITY_BY_TYPE, UNIT_NAME, VEHICLE_GROUPS } from '../shared/fleetTypes';
import { todayIso } from '../lib/fleetApi';

interface AddVehiclePanelProps {
  onSubmit: (input: {
    plate: string;
    type: string;
    station: string;
    waterCapacity: number;
    fuelCapacity: number;
    nextMaintenance: string;
    nextRegistration?: string;
  }) => Promise<void>;
  onCancel: () => void;
}

export function AddVehiclePanel({ onSubmit, onCancel }: AddVehiclePanelProps) {
  const [plate, setPlate] = useState('');
  const [type, setType] = useState('Xe chữa cháy');
  const [station, setStation] = useState(UNIT_NAME);
  const [waterCapacity, setWaterCapacity] = useState('5000');
  const [fuelCapacity, setFuelCapacity] = useState('200');
  const [nextMaintenance, setNextMaintenance] = useState(() => todayIso(90));
  const [nextRegistration, setNextRegistration] = useState(() => todayIso(180));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleTypeChange = (nextType: string) => {
    setType(nextType);
    const suggestedFuel = DEFAULT_FUEL_CAPACITY_BY_TYPE[nextType];
    if (suggestedFuel) {
      setFuelCapacity(String(suggestedFuel));
    }
    if (nextType === 'Máy bơm chữa cháy') {
      setNextRegistration('');
    } else if (!nextRegistration) {
      setNextRegistration(todayIso(180));
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!plate.trim() || !station.trim()) {
      setError('Vui lòng nhập đầy đủ biển số và đơn vị quản lý.');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit({
        plate: plate.trim(),
        type,
        station: station.trim(),
        waterCapacity: Math.max(0, Number(waterCapacity) || 0),
        fuelCapacity: Math.max(1, Number(fuelCapacity) || 200),
        nextMaintenance: nextMaintenance || todayIso(90),
        nextRegistration: nextRegistration.trim() || undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu phương tiện.');
      setSubmitting(false);
    }
  };

  return (
    <section
      aria-label="Thêm phương tiện mới"
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
    >
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Thêm phương tiện — {UNIT_NAME}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Hệ thống tự động tạo mã QR dán xe, danh mục thiết bị cấp phát cố định và trang thiết bị theo loại xe.
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Đóng biểu mẫu thêm xe"
          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {error && (
        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
          Biển số / Số hiệu
          <input
            type="text"
            required
            value={plate}
            onChange={(e) => setPlate(e.target.value)}
            placeholder="VD: 29A-010.09"
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-600/30 focus:border-red-600"
          />
        </label>

        <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
          Loại phương tiện
          <select
            value={type}
            onChange={(e) => handleTypeChange(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-600/30 focus:border-red-600"
          >
            {VEHICLE_GROUPS.map((group) => (
              <optgroup key={group.label} label={group.label}>
                {group.types.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 sm:col-span-2">
          Đơn vị / Bộ phận trực
          <input
            type="text"
            required
            value={station}
            onChange={(e) => setStation(e.target.value)}
            placeholder={`VD: ${UNIT_NAME} · Tổ trực 1`}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-600/30 focus:border-red-600"
          />
        </label>

        <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
          Sức chứa nước (lít, nhập 0 nếu không có)
          <input
            type="number"
            min={0}
            value={waterCapacity}
            onChange={(e) => setWaterCapacity(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-600/30 focus:border-red-600"
          />
        </label>

        <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
          Dung tích bình nhiên liệu (lít)
          <input
            type="number"
            min={1}
            value={fuelCapacity}
            onChange={(e) => setFuelCapacity(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-600/30 focus:border-red-600"
          />
        </label>

        <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
          Hạn đăng kiểm (để trống nếu không áp dụng)
          <input
            type="date"
            value={nextRegistration}
            onChange={(e) => setNextRegistration(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-600/30 focus:border-red-600"
          />
        </label>

        <label className="flex flex-col gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
          Hạn bảo dưỡng tiếp theo
          <input
            type="date"
            required
            value={nextMaintenance}
            onChange={(e) => setNextMaintenance(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-600/30 focus:border-red-600"
          />
        </label>

        <div className="sm:col-span-2 lg:col-span-4 flex items-center justify-end gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {submitting ? 'Đang lưu...' : 'Lưu phương tiện'}
          </button>
        </div>
      </form>
    </section>
  );
}
