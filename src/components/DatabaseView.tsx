import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Database, Download, HardDrive, RefreshCw, RotateCcw, Upload } from 'lucide-react';
import type { DatabaseOverview, VehicleRecord } from '../shared/fleetTypes';
import {
  exportDatabaseFile,
  fetchDatabaseOverview,
  formatViDate,
  formatViNumber,
  importDatabaseJson,
  resetSampleDatabase,
} from '../lib/fleetApi';
import { ConfirmModal } from './ConfirmModal';

interface DatabaseViewProps {
  vehicles: VehicleRecord[];
  onDataReplaced: (vehicles: VehicleRecord[], message: string) => void;
  onError: (message: string) => void;
}

type LogTab = 'schema' | 'vehicles' | 'fuel' | 'inspections' | 'maintenances';

export function DatabaseView({ vehicles, onDataReplaced, onError }: DatabaseViewProps) {
  const [overview, setOverview] = useState<DatabaseOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<LogTab>('schema');
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [busyReset, setBusyReset] = useState(false);
  const [busyImport, setBusyImport] = useState(false);
  const [hasLegacyBrowserData, setHasLegacyBrowserData] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadOverview = async () => {
    setLoading(true);
    try {
      const data = await fetchDatabaseOverview();
      setOverview(data);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Không thể đọc thông tin cơ sở dữ liệu.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadOverview();
    try {
      const raw = localStorage.getItem('pccc-fleet-v4');
      setHasLegacyBrowserData(Boolean(raw && raw.trim().startsWith('[')));
    } catch {
      setHasLegacyBrowserData(false);
    }
  }, [vehicles]);

  const handleExport = () => {
    void exportDatabaseFile().catch((err) => {
      onError(err instanceof Error ? err.message : 'Xuất sao lưu thất bại.');
    });
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBusyImport(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await importDatabaseJson(parsed, true);
      onDataReplaced(
        res.vehicles,
        `Đã nhập thành công ${res.importedCount} phương tiện vào cơ sở dữ liệu SQLite.`
      );
      await loadOverview();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Tệp JSON không hợp lệ.');
    } finally {
      setBusyImport(false);
    }
  };

  const handleImportLegacyLocalStorage = async () => {
    try {
      const raw = localStorage.getItem('pccc-fleet-v4');
      if (!raw) {
        onError('Không tìm thấy dữ liệu trình duyệt cũ (pccc-fleet-v4).');
        return;
      }
      setBusyImport(true);
      const parsed = JSON.parse(raw);
      const res = await importDatabaseJson(parsed, true);
      onDataReplaced(
        res.vehicles,
        `Đã đồng bộ ${res.importedCount} phương tiện từ trình duyệt vào SQLite.`
      );
      await loadOverview();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Không thể đồng bộ dữ liệu trình duyệt.');
    } finally {
      setBusyImport(false);
    }
  };

  const handleConfirmReset = async () => {
    setBusyReset(true);
    try {
      const nextVehicles = await resetSampleDatabase();
      setConfirmResetOpen(false);
      onDataReplaced(nextVehicles, 'Đã khôi phục dữ liệu mẫu Đội PCCC & CNCH Khu vực số 10.');
      await loadOverview();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Khôi phục dữ liệu mẫu thất bại.');
    } finally {
      setBusyReset(false);
    }
  };

  const totalRows =
    overview?.tables.reduce((sum, t) => sum + t.rowCount, 0) ?? 0;

  return (
    <div className="space-y-6">
      {/* Database Engine Header Summary */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Database className="h-5 w-5 text-red-600" />
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Cơ sở dữ liệu SQLite
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {overview ? (
                <>
                  {overview.engine} · Tệp lưu trữ:{' '}
                  <span className="font-mono text-slate-700 dark:text-slate-300">
                    {overview.filePath}
                  </span>{' '}
                  · Dung lượng:{' '}
                  <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {formatViNumber(Math.round(overview.fileSizeBytes / 1024))} KB
                  </span>
                </>
              ) : (
                'Đang tải thông tin cơ sở dữ liệu...'
              )}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full lg:w-auto">
            <button
              type="button"
              onClick={() => void loadOverview()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Làm mới
            </button>
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Xuất JSON
            </button>
            <button
              type="button"
              disabled={busyImport}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              {busyImport ? 'Đang nhập...' : 'Nhập JSON'}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
            {hasLegacyBrowserData && (
              <button
                type="button"
                disabled={busyImport}
                onClick={() => void handleImportLegacyLocalStorage()}
                className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 px-3 py-2 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-950 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <HardDrive className="h-3.5 w-3.5" />
                Chuyển dữ liệu trình duyệt vào DB
              </button>
            )}
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs font-semibold text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-950 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Khôi phục mẫu
            </button>
          </div>
        </div>

        {/* Table Row Count Strip */}
        {overview && (
          <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <div className="space-y-0.5">
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {formatViNumber(totalRows)}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Tổng bản ghi</div>
            </div>
            {overview.tables.map((t) => (
              <div key={t.name} className="space-y-0.5">
                <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {formatViNumber(t.rowCount)}
                </div>
                <div className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                  {t.name}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Sub-navigation Tabs */}
      <div className="flex w-full sm:w-auto sm:inline-flex sm:flex-wrap items-center gap-1 overflow-x-auto rounded-lg bg-slate-200/70 dark:bg-slate-800/80 p-1">
        {(
          [
            { id: 'schema', label: 'Lược đồ bảng (Schema)' },
            { id: 'vehicles', label: `Bảng vehicles (${vehicles.length})` },
            {
              id: 'fuel',
              label: `Nhật ký nhiên liệu (${overview?.recentFuelLogs.length ?? 0})`,
            },
            {
              id: 'inspections',
              label: `Lịch sử kiểm tra (${overview?.recentInspections.length ?? 0})`,
            },
            {
              id: 'maintenances',
              label: `Đăng kiểm & Bảo dưỡng (${overview?.recentMaintenances.length ?? 0})`,
            },
          ] as { id: LogTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === tab.id
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Content View */}
      {loading && !overview ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-xs text-slate-500">
          Đang đọc cấu trúc cơ sở dữ liệu...
        </div>
      ) : activeTab === 'schema' && overview ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {overview.tables.map((table) => (
            <div
              key={table.name}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
            >
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60">
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  {table.label}
                </span>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {formatViNumber(table.rowCount)} dòng
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[340px] text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2 px-4 font-semibold">Cột</th>
                      <th className="py-2 px-4 font-semibold">Kiểu</th>
                      <th className="py-2 px-4 font-semibold text-right">Ràng buộc</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                    {table.columns.map((col) => (
                      <tr key={col.name}>
                        <td className="py-1.5 px-4 text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          {col.name}
                        </td>
                        <td className="py-1.5 px-4 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {col.type}
                        </td>
                        <td className="py-1.5 px-4 text-right text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {col.pk ? 'PRIMARY KEY' : col.nullable ? 'NULL' : 'NOT NULL'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      ) : activeTab === 'vehicles' ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full min-w-[680px] text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-4 font-semibold">Mã QR</th>
                <th className="py-2.5 px-4 font-semibold">Biển số</th>
                <th className="py-2.5 px-4 font-semibold">Loại</th>
                <th className="py-2.5 px-4 font-semibold text-right">TB cố định</th>
                <th className="py-2.5 px-4 font-semibold text-right">TB kiểm tra</th>
                <th className="py-2.5 px-4 font-semibold">Đăng kiểm</th>
                <th className="py-2.5 px-4 font-semibold">Bảo dưỡng</th>
                <th className="py-2.5 px-4 font-semibold">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {vehicles.map((v) => (
                <tr key={v.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 px-4 font-mono text-slate-500 whitespace-nowrap">{v.qrCode}</td>
                  <td className="py-2.5 px-4 font-mono font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {v.plate}
                  </td>
                  <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">{v.type}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {v.fixedEquipment.length}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    {v.gear.length}
                  </td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {v.nextRegistration ? formatViDate(v.nextRegistration) : '—'}
                  </td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {formatViDate(v.nextMaintenance)}
                  </td>
                  <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {v.status}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : activeTab === 'fuel' && overview ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full min-w-[580px] text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-4 font-semibold">Ngày đổ</th>
                <th className="py-2.5 px-4 font-semibold">Biển số</th>
                <th className="py-2.5 px-4 font-semibold">Loại phương tiện</th>
                <th className="py-2.5 px-4 font-semibold text-right">Số lít</th>
                <th className="py-2.5 px-4 font-semibold">Ghi chú</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {overview.recentFuelLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    Chưa có bản ghi đổ nhiên liệu nào.
                  </td>
                </tr>
              ) : (
                overview.recentFuelLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {formatViDate(log.date)}
                    </td>
                    <td className="py-2.5 px-4 font-mono font-bold text-slate-900 dark:text-slate-100">
                      {log.plate}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">
                      {log.vehicleType}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                      +{formatViNumber(log.liters)} lít
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">
                      {log.note || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : activeTab === 'inspections' && overview ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full min-w-[580px] text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-4 font-semibold">Ngày kiểm tra</th>
                <th className="py-2.5 px-4 font-semibold">Biển số</th>
                <th className="py-2.5 px-4 font-semibold">Loại phương tiện</th>
                <th className="py-2.5 px-4 font-semibold text-right">Đạt</th>
                <th className="py-2.5 px-4 font-semibold text-right">Thiếu / Hỏng</th>
                <th className="py-2.5 px-4 font-semibold text-right">Tổng hạng mục</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {overview.recentInspections.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    Chưa có lượt kiểm tra phương tiện nào được lưu.
                  </td>
                </tr>
              ) : (
                overview.recentInspections.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {formatViDate(log.checkedDate)}
                    </td>
                    <td className="py-2.5 px-4 font-mono font-bold text-slate-900 dark:text-slate-100">
                      {log.plate}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">
                      {log.vehicleType}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                      {log.okCount}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-red-700 dark:text-red-400">
                      {log.badCount}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {log.totalCount}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
          <table className="w-full min-w-[620px] text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-4 font-semibold">Ngày thực hiện</th>
                <th className="py-2.5 px-4 font-semibold">Loại</th>
                <th className="py-2.5 px-4 font-semibold">Biển số</th>
                <th className="py-2.5 px-4 font-semibold">Loại phương tiện</th>
                <th className="py-2.5 px-4 font-semibold">Hạn tiếp theo</th>
                <th className="py-2.5 px-4 font-semibold">Ghi chú</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {!overview || overview.recentMaintenances.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    Chưa có lượt đăng kiểm hoặc bảo dưỡng nào được ghi nhận.
                  </td>
                </tr>
              ) : (
                overview.recentMaintenances.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {formatViDate(log.performedDate)}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {log.logType === 'registration' ? 'Đăng kiểm' : 'Bảo dưỡng'}
                    </td>
                    <td className="py-2.5 px-4 font-mono font-bold text-slate-900 dark:text-slate-100">
                      {log.plate}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">
                      {log.vehicleType}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      {formatViDate(log.nextDueDate)}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">
                      {log.note || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmModal
        open={confirmResetOpen}
        title="Khôi phục dữ liệu mẫu Khu vực số 10?"
        description="Thao tác này sẽ xóa dữ liệu hiện tại trong SQLite và nạp lại danh sách xe mẫu của Đội PCCC & CNCH Khu vực số 10. Bạn nên xuất sao lưu JSON trước nếu muốn giữ lại thay đổi."
        confirmLabel="Khôi phục dữ liệu mẫu"
        busy={busyReset}
        onConfirm={handleConfirmReset}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </div>
  );
}
