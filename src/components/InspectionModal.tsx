import { useEffect, useState, type FormEvent } from 'react';
import { CheckCheck, Minus, Plus, Trash2, X } from 'lucide-react';
import type { GearItem, GearStatus, VehicleRecord } from '../shared/fleetTypes';

interface InspectionModalProps {
  vehicle: VehicleRecord | null;
  onClose: () => void;
  onSave: (vehicleId: number, gear: GearItem[]) => Promise<void>;
}

const STATUS_OPTIONS: { value: GearStatus; label: string }[] = [
  { value: '', label: 'Chưa kiểm' },
  { value: 'ok', label: 'Đạt' },
  { value: 'thieu', label: 'Thiếu' },
  { value: 'hong', label: 'Hỏng' },
];

export function InspectionModal({ vehicle, onClose, onSave }: InspectionModalProps) {
  const [items, setItems] = useState<GearItem[]>([]);
  const [newName, setNewName] = useState('');
  const [newQty, setNewQty] = useState('1');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (vehicle) {
      setItems(vehicle.gear.map((g) => ({ ...g })));
      setNewName('');
      setNewQty('1');
    }
  }, [vehicle]);

  if (!vehicle) return null;

  const total = items.length;
  const done = items.filter((g) => g.status !== '').length;
  const okCount = items.filter((g) => g.status === 'ok').length;
  const badCount = items.filter((g) => g.status === 'thieu' || g.status === 'hong').length;
  const progressPct = total > 0 ? Math.round((okCount / total) * 100) : 0;

  const updateQty = (index: number, delta: number) => {
    setItems((prev) =>
      prev.map((it, idx) =>
        idx === index ? { ...it, quantity: Math.max(0, it.quantity + delta) } : it
      )
    );
  };

  const updateStatus = (index: number, status: GearStatus) => {
    setItems((prev) =>
      prev.map((it, idx) => (idx === index ? { ...it, status } : it))
    );
  };

  const removeItem = (index: number) => {
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const markAllOk = () => {
    setItems((prev) => prev.map((it) => ({ ...it, status: 'ok' })));
  };

  const handleAddItem = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    setItems((prev) => [
      ...prev,
      { name: trimmed, quantity: Math.max(0, Number(newQty) || 0), status: '' },
    ]);
    setNewName('');
    setNewQty('1');
  };

  const handleCommit = async () => {
    setSaving(true);
    try {
      await onSave(vehicle.id, items);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="inspection-modal-title"
        className="w-full max-w-2xl max-h-[92dvh] flex flex-col rounded-t-2xl sm:rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2
              id="inspection-modal-title"
              className="text-base font-bold text-slate-900 dark:text-slate-100"
            >
              Kiểm tra phương tiện: <span className="font-mono">{vehicle.plate}</span>
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {vehicle.type} · Đã kiểm {done}/{total} · Đạt {okCount} · Thiếu/hỏng {badCount}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại kiểm tra"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Progress + Quick Action */}
        <div className="px-5 py-3 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex-1 min-w-[200px]">
            <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-emerald-600 transition-all duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
          <button
            type="button"
            onClick={markAllOk}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CheckCheck className="h-3.5 w-3.5 text-emerald-600" />
            Đánh dấu tất cả đạt
          </button>
        </div>

        {/* Equipment Checklist */}
        <div className="flex-1 overflow-y-auto px-5 py-2 divide-y divide-slate-100 dark:divide-slate-800">
          {items.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Chưa có trang thiết bị nào trên phương tiện này.
            </p>
          ) : (
            items.map((item, idx) => {
              const statusStyle =
                item.status === 'ok'
                  ? 'border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                  : item.status === 'thieu' || item.status === 'hong'
                    ? 'border-red-300 dark:border-red-700 text-red-700 dark:text-red-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300';

              return (
                <div
                  key={`${item.name}-${idx}`}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                >
                  <span className="flex-1 min-w-[180px] text-sm font-medium text-slate-800 dark:text-slate-200">
                    {item.name}
                  </span>

                  <div className="flex w-full sm:w-auto items-center justify-between sm:justify-end gap-2">
                    <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950">
                      <button
                        type="button"
                        onClick={() => updateQty(idx, -1)}
                        aria-label={`Giảm số lượng ${item.name}`}
                        className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded-l-lg cursor-pointer"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-10 text-center text-xs font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQty(idx, 1)}
                        aria-label={`Tăng số lượng ${item.name}`}
                        className="p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 rounded-r-lg cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <select
                      value={item.status}
                      onChange={(e) => updateStatus(idx, e.target.value as GearStatus)}
                      aria-label={`Trạng thái ${item.name}`}
                      className={`rounded-lg border bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-medium ${statusStyle}`}
                    >
                      {STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => removeItem(idx)}
                      aria-label={`Xóa ${item.name}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Add Gear + Footer Save */}
        <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 space-y-3 bg-slate-50/70 dark:bg-slate-950/40 rounded-b-xl">
          <form onSubmit={handleAddItem} className="grid grid-cols-2 sm:flex sm:items-center gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Thêm trang thiết bị mới..."
              className="col-span-2 sm:flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-600/30"
            />
            <input
              type="number"
              min={0}
              value={newQty}
              onChange={(e) => setNewQty(e.target.value)}
              aria-label="Số lượng thiết bị mới"
              className="w-full sm:w-20 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              + Thêm mục
            </button>
          </form>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleCommit}
              className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {saving ? 'Đang lưu vào DB...' : 'Lưu kết quả kiểm tra'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
