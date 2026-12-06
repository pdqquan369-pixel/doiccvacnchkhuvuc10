import { useEffect, useState, type FormEvent } from 'react';
import { PackageCheck, Plus, Trash2, X } from 'lucide-react';
import {
  FIXED_EQUIPMENT_CONDITIONS,
  type FixedEquipmentCondition,
  type FixedEquipmentItem,
  type VehicleRecord,
} from '../shared/fleetTypes';

interface FixedEquipmentModalProps {
  vehicle: VehicleRecord | null;
  onClose: () => void;
  onSave: (vehicleId: number, fixedEquipment: FixedEquipmentItem[]) => Promise<void>;
}

export function FixedEquipmentModal({
  vehicle,
  onClose,
  onSave,
}: FixedEquipmentModalProps) {
  const [items, setItems] = useState<FixedEquipmentItem[]>([]);
  const [name, setName] = useState('');
  const [assetCode, setAssetCode] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('Bộ');
  const [condition, setCondition] = useState<FixedEquipmentCondition>('Hoạt động tốt');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (vehicle) {
      setItems(vehicle.fixedEquipment.map((f) => ({ ...f })));
      setName('');
      setAssetCode(`${vehicle.qrCode}-CD-${String(vehicle.fixedEquipment.length + 1).padStart(2, '0')}`);
      setQuantity('1');
      setUnit('Bộ');
      setCondition('Hoạt động tốt');
      setNote('');
    }
  }, [vehicle]);

  if (!vehicle) return null;

  const updateItem = (index: number, patch: Partial<FixedEquipmentItem>) => {
    setItems((prev) => prev.map((it, idx) => (idx === index ? { ...it, ...patch } : it)));
  };

  const removeItem = (index: number) => {
    setItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    const nextIdx = items.length + 1;
    setItems((prev) => [
      ...prev,
      {
        name: trimmed,
        assetCode:
          assetCode.trim() || `${vehicle.qrCode}-CD-${String(nextIdx).padStart(2, '0')}`,
        quantity: Math.max(1, Number(quantity) || 1),
        unit: unit.trim() || 'Bộ',
        condition,
        note: note.trim(),
      },
    ]);
    setName('');
    setAssetCode(`${vehicle.qrCode}-CD-${String(nextIdx + 1).padStart(2, '0')}`);
    setQuantity('1');
    setUnit('Bộ');
    setCondition('Hoạt động tốt');
    setNote('');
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
        aria-labelledby="fixed-eq-modal-title"
        className="w-full max-w-3xl max-h-[92dvh] flex flex-col rounded-t-2xl sm:rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2
              id="fixed-eq-modal-title"
              className="inline-flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100"
            >
              <PackageCheck className="h-4 w-4 text-red-600" />
              Thiết bị cấp phát cố định trên xe: <span className="font-mono">{vehicle.plate}</span>
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {vehicle.type} · Quản lý tài sản kỹ thuật gắn/cấp phát cố định theo xe ({items.length} hạng mục).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại thiết bị cố định"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto px-5 py-3 space-y-3">
          {items.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Chưa có thiết bị cấp phát cố định nào cho xe này.
            </p>
          ) : (
            items.map((item, idx) => {
              const condTone =
                item.condition === 'Hoạt động tốt'
                  ? 'border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                  : item.condition === 'Cần hiệu chỉnh'
                    ? 'border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300'
                    : 'border-red-300 dark:border-red-700 text-red-700 dark:text-red-300';

              return (
                <div
                  key={`${item.assetCode}-${idx}`}
                  className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 p-3 space-y-2"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={item.name}
                      onChange={(e) => updateItem(idx, { name: e.target.value })}
                      aria-label="Tên thiết bị cố định"
                      className="flex-1 min-w-[200px] rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100"
                    />
                    <input
                      type="text"
                      value={item.assetCode}
                      onChange={(e) => updateItem(idx, { assetCode: e.target.value })}
                      placeholder="Mã tài sản"
                      aria-label="Mã tài sản / Seri"
                      className="w-32 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono text-slate-700 dark:text-slate-300"
                    />
                    <button
                      type="button"
                      onClick={() => removeItem(idx)}
                      aria-label={`Xóa ${item.name}`}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      SL:
                      <input
                        type="number"
                        min={1}
                        value={item.quantity}
                        onChange={(e) =>
                          updateItem(idx, { quantity: Math.max(1, Number(e.target.value) || 1) })
                        }
                        className="w-16 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
                      />
                    </label>
                    <input
                      type="text"
                      value={item.unit}
                      onChange={(e) => updateItem(idx, { unit: e.target.value })}
                      placeholder="ĐVT"
                      aria-label="Đơn vị tính"
                      className="w-20 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs text-slate-700 dark:text-slate-300"
                    />
                    <select
                      value={item.condition}
                      onChange={(e) =>
                        updateItem(idx, {
                          condition: e.target.value as FixedEquipmentCondition,
                        })
                      }
                      aria-label="Tình trạng thiết bị"
                      className={`rounded-md border bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-medium ${condTone}`}
                    >
                      {FIXED_EQUIPMENT_CONDITIONS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={item.note}
                      onChange={(e) => updateItem(idx, { note: e.target.value })}
                      placeholder="Ghi chú (vị trí lắp, năm cấp phát...)"
                      aria-label="Ghi chú thiết bị"
                      className="flex-1 min-w-[160px] rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs text-slate-700 dark:text-slate-300"
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Add Form + Footer */}
        <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 space-y-3 rounded-b-xl">
          <form
            onSubmit={handleAdd}
            className="grid grid-cols-2 sm:grid-cols-[minmax(0,1fr)_140px_72px_84px_auto] gap-2"
          >
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Tên thiết bị cấp phát cố định..."
              className="col-span-2 sm:col-span-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              value={assetCode}
              onChange={(e) => setAssetCode(e.target.value)}
              placeholder="Mã tài sản / Seri"
              className="col-span-2 sm:col-span-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono text-slate-900 dark:text-slate-100"
            />
            <input
              type="number"
              min={1}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              aria-label="Số lượng"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
            />
            <input
              type="text"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="ĐVT"
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
            />
            <button
              type="submit"
              className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm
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
              {saving ? 'Đang lưu...' : 'Lưu thiết bị cố định'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
