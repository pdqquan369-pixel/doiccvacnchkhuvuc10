import { CalendarCheck, Droplets, Fuel, Wrench } from 'lucide-react';
import type { VehicleRecord } from '../shared/fleetTypes';
import { daysUntil, formatViDate, formatViNumber } from '../lib/fleetApi';

interface OperationsLogViewProps {
  vehicles: VehicleRecord[];
  onCompleteMaintenance: (id: number) => Promise<void>;
  onCompleteRegistration: (id: number) => Promise<void>;
  onRefillWater: (id: number, capacity: number) => Promise<void>;
  onFillFuel: (id: number) => Promise<void>;
}

export function OperationsLogView({
  vehicles,
  onCompleteMaintenance,
  onCompleteRegistration,
  onRefillWater,
  onFillFuel,
}: OperationsLogViewProps) {
  const registrationQueue = vehicles
    .filter((v) => Boolean(v.nextRegistration))
    .map((v) => ({ vehicle: v, daysLeft: daysUntil(v.nextRegistration) }))
    .sort((a, b) => a.daysLeft - b.daysLeft);

  const maintenanceQueue = [...vehicles]
    .map((v) => ({ vehicle: v, daysLeft: daysUntil(v.nextMaintenance) }))
    .sort((a, b) => a.daysLeft - b.daysLeft);

  const lowWater = vehicles.filter(
    (v) => v.waterCapacity > 0 && v.waterLevel / v.waterCapacity <= 0.5
  );

  const lowFuel = vehicles.filter(
    (v) => v.fuelCapacity > 0 && v.fuelLevel / v.fuelCapacity <= 0.5
  );

  return (
    <div className="space-y-8">
      {/* Low Water & Fuel Alerts */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <h2 className="inline-flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
              <Droplets className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              Cảnh báo lượng nước (&le; 50%)
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {lowWater.length} phương tiện
            </span>
          </div>

          {lowWater.length === 0 ? (
            <p className="py-6 text-xs text-slate-500 dark:text-slate-400">
              Tất cả phương tiện có téc nước đều đạt trên 50% dung tích.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {lowWater.map((v) => {
                const pct = Math.round((v.waterLevel / v.waterCapacity) * 100);
                return (
                  <div key={v.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                          {v.plate}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="truncate text-slate-600 dark:text-slate-400">{v.type}</span>
                      </div>
                      <p className="mt-0.5 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {formatViNumber(v.waterLevel)} / {formatViNumber(v.waterCapacity)} lít ({pct}%)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onRefillWater(v.id, v.waterCapacity)}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Bơm đầy
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <h2 className="inline-flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
              <Fuel className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              Cảnh báo nhiên liệu (&le; 50%)
            </h2>
            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {lowFuel.length} phương tiện
            </span>
          </div>

          {lowFuel.length === 0 ? (
            <p className="py-6 text-xs text-slate-500 dark:text-slate-400">
              Tất cả phương tiện đều có mức nhiên liệu trên 50%.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {lowFuel.map((v) => {
                const pct = Math.round((v.fuelLevel / v.fuelCapacity) * 100);
                return (
                  <div key={v.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                          {v.plate}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="truncate text-slate-600 dark:text-slate-400">{v.type}</span>
                      </div>
                      <p className="mt-0.5 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {formatViNumber(v.fuelLevel)} / {formatViNumber(v.fuelCapacity)} lít ({pct}%)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onFillFuel(v.id)}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Đổ đầy
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Registration Schedule Table */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="inline-flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
              <CalendarCheck className="h-4 w-4 text-slate-500 dark:text-slate-400" />
              Lịch hạn đăng kiểm phương tiện
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Theo dõi hạn đăng kiểm định kỳ các xe cơ giới của đội.
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
            {registrationQueue.length} xe
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-4 font-semibold">Biển số</th>
                <th className="py-2.5 px-4 font-semibold">Loại phương tiện</th>
                <th className="py-2.5 px-4 font-semibold">Đơn vị</th>
                <th className="py-2.5 px-4 font-semibold">Hạn đăng kiểm</th>
                <th className="py-2.5 px-4 font-semibold">Thời hạn</th>
                <th className="py-2.5 px-4 font-semibold text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {registrationQueue.map(({ vehicle, daysLeft }) => {
                const tone =
                  daysLeft < 0
                    ? 'text-red-700 dark:text-red-400 font-semibold'
                    : daysLeft <= 30
                      ? 'text-amber-700 dark:text-amber-400 font-semibold'
                      : 'text-emerald-700 dark:text-emerald-400';

                return (
                  <tr
                    key={vehicle.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                  >
                    <td className="py-2.5 px-4 font-mono font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {vehicle.plate}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">
                      {vehicle.type}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">
                      {vehicle.station}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {formatViDate(vehicle.nextRegistration)}
                    </td>
                    <td className={`py-2.5 px-4 font-mono tabular-nums whitespace-nowrap ${tone}`}>
                      {daysLeft < 0 ? `Quá hạn ${-daysLeft} ngày` : `Còn ${daysLeft} ngày`}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => void onCompleteRegistration(vehicle.id)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Đã đăng kiểm (+180 ngày)
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Maintenance Schedule Table */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="inline-flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
              <Wrench className="h-4 w-4 text-slate-500 dark:text-slate-400" />
              Lịch bảo dưỡng toàn đội xe
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Sắp xếp theo hạn bảo dưỡng gần nhất hoặc đã quá hạn.
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
            {maintenanceQueue.length} xe
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-4 font-semibold">Biển số</th>
                <th className="py-2.5 px-4 font-semibold">Loại phương tiện</th>
                <th className="py-2.5 px-4 font-semibold">Trạng thái</th>
                <th className="py-2.5 px-4 font-semibold">Hạn bảo dưỡng</th>
                <th className="py-2.5 px-4 font-semibold">Thời hạn</th>
                <th className="py-2.5 px-4 font-semibold text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {maintenanceQueue.map(({ vehicle, daysLeft }) => {
                const tone =
                  daysLeft < 0
                    ? 'text-red-700 dark:text-red-400 font-semibold'
                    : daysLeft <= 14
                      ? 'text-amber-700 dark:text-amber-400 font-semibold'
                      : 'text-emerald-700 dark:text-emerald-400';

                return (
                  <tr
                    key={vehicle.id}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                  >
                    <td className="py-2.5 px-4 font-mono font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {vehicle.plate}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300">
                      {vehicle.type}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {vehicle.status}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {formatViDate(vehicle.nextMaintenance)}
                    </td>
                    <td className={`py-2.5 px-4 font-mono tabular-nums whitespace-nowrap ${tone}`}>
                      {daysLeft < 0 ? `Quá hạn ${-daysLeft} ngày` : `Còn ${daysLeft} ngày`}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => void onCompleteMaintenance(vehicle.id)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Đã bảo dưỡng (+90 ngày)
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
