import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Download,
  ExternalLink,
  FileText,
  Printer,
  QrCode,
} from 'lucide-react';
import { UNIT_NAME, type VehicleRecord } from '../shared/fleetTypes';
import { buildVehicleQrUrl } from '../lib/fleetApi';
import {
  downloadAllStickersPrintHtml,
  downloadAllStickersSheetPng,
  downloadVehicleQrStickerPng,
  generateQrDataUrl,
} from '../lib/qrSticker';

interface QrBatchViewProps {
  vehicles: VehicleRecord[];
  baseUrl: string;
  currentOrigin?: string;
  sharedOrigin?: string;
  isSharedLive?: boolean;
  onChangeBaseUrl: (val: string) => void;
  onSaveBaseUrl?: (val: string) => Promise<void> | void;
  onTestScan: (qrCode: string) => void;
  onOpenScanner?: () => void;
}

export function QrBatchView({
  vehicles,
  baseUrl,
  currentOrigin,
  sharedOrigin,
  isSharedLive = true,
  onChangeBaseUrl,
  onSaveBaseUrl,
  onTestScan,
  onOpenScanner,
}: QrBatchViewProps) {
  const [qrMap, setQrMap] = useState<Record<number, string>>({});
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [printPreviewOpen, setPrintPreviewOpen] = useState(false);
  const [busyExport, setBusyExport] = useState<'html' | 'png' | null>(null);
  const [isEmbeddedIframe] = useState(() => {
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  });

  useEffect(() => {
    let active = true;
    const generateAll = async () => {
      const entries = await Promise.all(
        vehicles.map(async (v) => {
          const url = buildVehicleQrUrl(v.qrCode, baseUrl);
          const dataUrl = await generateQrDataUrl(url);
          return [v.id, dataUrl] as const;
        })
      );
      if (!active) return;
      const next: Record<number, string> = {};
      entries.forEach(([id, url]) => {
        next[id] = url;
      });
      setQrMap(next);
    };
    void generateAll();
    return () => {
      active = false;
    };
  }, [vehicles, baseUrl]);

  const handleDownloadOne = async (vehicle: VehicleRecord) => {
    setDownloadingId(vehicle.id);
    try {
      await downloadVehicleQrStickerPng(
        vehicle,
        buildVehicleQrUrl(vehicle.qrCode, baseUrl)
      );
    } finally {
      setDownloadingId(null);
    }
  };

  const triggerNativePrint = () => {
    window.setTimeout(() => {
      try {
        window.print();
      } catch {
        // Bị chặn trong khung xem trước nhúng; người dùng dùng các nút tải trang in ngay trên giao diện.
      }
    }, 120);
  };

  const handleOpenPrintPage = () => {
    setPrintPreviewOpen(true);
    triggerNativePrint();
  };

  const handleDownloadPrintHtml = async () => {
    setBusyExport('html');
    try {
      await downloadAllStickersPrintHtml(vehicles, qrMap, (qrCode) =>
        buildVehicleQrUrl(qrCode, baseUrl)
      );
    } finally {
      setBusyExport(null);
    }
  };

  const handleDownloadSheetPng = async () => {
    setBusyExport('png');
    try {
      await downloadAllStickersSheetPng(vehicles, qrMap, (qrCode) =>
        buildVehicleQrUrl(qrCode, baseUrl)
      );
    } finally {
      setBusyExport(null);
    }
  };

  if (printPreviewOpen) {
    return (
      <div className="space-y-5">
        {/* Print Sheet Toolbar */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setPrintPreviewOpen(false)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Quay lại
              </button>
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                  Trang xem trước &amp; In tem QR (khổ A4 · {vehicles.length} xe)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Bố cục 3 tem/hàng chuẩn A4 để cắt dán lên từng phương tiện.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => {
                  try {
                    window.print();
                  } catch {
                    // Fallback buttons beside this button handle embedded environments
                  }
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                In trực tiếp (Ctrl+P)
              </button>
              <button
                type="button"
                disabled={busyExport !== null}
                onClick={() => void handleDownloadPrintHtml()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileText className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
                {busyExport === 'html' ? 'Đang tạo...' : 'Tải trang in (HTML)'}
              </button>
              <button
                type="button"
                disabled={busyExport !== null}
                onClick={() => void handleDownloadSheetPng()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                {busyExport === 'png' ? 'Đang xuất...' : 'Tải ảnh bảng in (PNG)'}
              </button>
            </div>
          </div>

          {isEmbeddedIframe && (
            <p className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2 text-xs text-amber-900 dark:text-amber-200">
              <strong>Mẹo in trong khung xem trước:</strong> Trình duyệt chặn hộp thoại in tự động bên trong khung xem trước nhúng. Hãy bấm <strong>Tải trang in (HTML)</strong> rồi mở tệp vừa tải để trình duyệt bật trang in A4 ngay, hoặc dùng <strong>Tải ảnh bảng in (PNG)</strong> để in trực tiếp.
            </p>
          )}
        </section>

        {/* A4 Printable Sheet */}
        <div className="mx-auto max-w-[920px] rounded-xl border border-slate-300 bg-white p-5 sm:p-8 text-slate-950 shadow-sm print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-2 border-b-2 border-slate-900 pb-3">
            <div>
              <div className="text-sm font-extrabold uppercase tracking-tight text-slate-950">
                {UNIT_NAME}
              </div>
              <div className="text-xs text-slate-600">
                Bảng tem mã QR dán phương tiện ({vehicles.length} xe)
              </div>
            </div>
            <div className="text-[11px] font-mono text-slate-500">
              Cắt theo viền đen để dán lên xe
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 print:grid-cols-3 print:gap-3">
            {vehicles.map((vehicle) => {
              const qrSrc = qrMap[vehicle.id];
              return (
                <div
                  key={vehicle.id}
                  className="break-inside-avoid rounded-lg border-2 border-slate-900 bg-white text-slate-950 overflow-hidden"
                >
                  <div className="bg-red-600 px-2.5 py-2 text-center text-white">
                    <div className="text-[11px] font-extrabold tracking-tight leading-tight">
                      {UNIT_NAME}
                    </div>
                    <div className="text-[10px] opacity-90">
                      Quét mã để xem &amp; kiểm tra xe
                    </div>
                  </div>
                  <div className="p-3 flex flex-col items-center gap-2">
                    {qrSrc ? (
                      <img
                        src={qrSrc}
                        alt={`QR ${vehicle.plate}`}
                        className="h-36 w-36 object-contain"
                      />
                    ) : (
                      <div className="h-36 w-36 bg-slate-100 animate-pulse rounded" />
                    )}
                    <div className="rounded border-2 border-slate-900 bg-white px-3 py-0.5 font-mono text-base font-extrabold tracking-wider text-slate-950 tabular-nums">
                      {vehicle.plate}
                    </div>
                    <div className="text-center">
                      <div className="text-xs font-bold text-slate-800">{vehicle.type}</div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {vehicle.qrCode}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Control Strip (Hidden when printing) */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 print:hidden">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="inline-flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100">
              <QrCode className="h-4 w-4 text-red-600" />
              Tem mã QR dán lên từng phương tiện
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Mỗi xe của {UNIT_NAME} có một mã QR cố định. Khi quét bằng điện thoại sẽ mở thẳng hồ sơ xe đó để xem nước, nhiên liệu và kiểm tra thiết bị.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            {onOpenScanner && (
              <button
                type="button"
                onClick={onOpenScanner}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <QrCode className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
                Quét QR
              </button>
            )}
            <button
              type="button"
              onClick={handleOpenPrintPage}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              In tất cả tem QR ({vehicles.length} xe)
            </button>
          </div>
        </div>

        <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex-1 min-w-[240px] flex flex-col gap-1 text-xs font-medium text-slate-600 dark:text-slate-400">
              Địa chỉ trang web gắn vào mã QR
              <input
                type="url"
                value={baseUrl}
                onChange={(e) => onChangeBaseUrl(e.target.value)}
                placeholder="https://ten-ung-dung.run.app"
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-800 dark:text-slate-200"
              />
            </label>

            {onSaveBaseUrl && (
              <button
                type="button"
                onClick={() => void onSaveBaseUrl(baseUrl)}
                className="rounded-lg bg-slate-900 dark:bg-slate-100 px-3.5 py-2 text-xs font-semibold text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Lưu link QR cố định
              </button>
            )}

            {currentOrigin && sharedOrigin && currentOrigin !== sharedOrigin && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onChangeBaseUrl(currentOrigin)}
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer ${
                    baseUrl === currentOrigin
                      ? 'border-red-600 bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Link đang chạy
                </button>
                <button
                  type="button"
                  disabled={!isSharedLive}
                  onClick={() => onChangeBaseUrl(sharedOrigin)}
                  title={
                    isSharedLive
                      ? 'Link chia sẻ qua AI Studio (yêu cầu đăng nhập Google)'
                      : 'Link ais-pre- chưa hoạt động (đang 404)'
                  }
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold ${
                    !isSharedLive
                      ? 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/60 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                      : baseUrl === sharedOrigin
                        ? 'border-red-600 bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300 cursor-pointer'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer'
                  }`}
                >
                  {isSharedLive
                    ? 'Link Share (ais-pre-…)'
                    : 'Link Share (Chưa bật · đang 404)'}
                </button>
              </div>
            )}
          </div>

          {!isSharedLive && baseUrl.includes('ais-pre-') && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2 text-xs text-red-800 dark:text-red-200">
              <span>
                <strong>Cảnh báo lỗi 404:</strong> Đường dẫn <span className="font-mono">ais-pre-…</span> chưa được xuất bản nên khi quét sẽ báo <strong>404</strong>.
              </span>
              {currentOrigin && (
                <button
                  type="button"
                  onClick={() => onChangeBaseUrl(currentOrigin)}
                  className="rounded-md bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
                >
                  Đổi về link đang chạy
                </button>
              )}
            </div>
          )}

          {(baseUrl.includes('ais-dev-') || baseUrl.includes('ais-pre-')) && (
            <p className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
              <strong>Lưu ý để ai quét QR cũng vào được thẳng xe:</strong> Đường dẫn <span className="font-mono">ais-dev-…</span> là bản chạy thử riêng tư, còn <span className="font-mono">ais-pre-…</span> là link sau khi bấm <strong>Share / Publish</strong> ở góc trên bên phải. Nếu bấm <strong>Publish</strong> để xuất bản công khai ra link riêng (dạng <span className="font-mono">https://….run.app</span> hoặc chọn chế độ công khai trong Share), hãy dán link công khai vào ô trên và bấm <strong>Lưu link QR cố định</strong> rồi in tem.
            </p>
          )}
        </div>
      </section>

      {/* Printable Sticker Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 print:grid-cols-3 print:gap-4">
        {vehicles.map((vehicle) => {
          const qrSrc = qrMap[vehicle.id];
          return (
            <div
              key={vehicle.id}
              className="break-inside-avoid rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3 print:border-2 print:border-slate-900 print:rounded-lg print:p-3"
            >
              {/* Printable Sticker Body */}
              <div className="rounded-lg border-2 border-slate-900 bg-white text-slate-950 overflow-hidden">
                <div className="bg-red-600 px-2.5 py-2 text-center text-white">
                  <div className="text-[11px] font-extrabold tracking-tight leading-tight">
                    {UNIT_NAME}
                  </div>
                </div>
                <div className="p-3 flex flex-col items-center gap-2">
                  {qrSrc ? (
                    <img
                      src={qrSrc}
                      alt={`QR ${vehicle.plate}`}
                      className="h-36 w-36 object-contain"
                    />
                  ) : (
                    <div className="h-36 w-36 bg-slate-100 animate-pulse rounded" />
                  )}
                  <div className="rounded border-2 border-slate-900 bg-white px-3 py-0.5 font-mono text-base font-extrabold tracking-wider text-slate-950 tabular-nums">
                    {vehicle.plate}
                  </div>
                  <div className="text-center">
                    <div className="text-xs font-bold text-slate-800">{vehicle.type}</div>
                    <div className="text-[11px] font-mono text-slate-500">
                      {vehicle.qrCode}
                    </div>
                  </div>
                </div>
              </div>

              {/* Card Buttons (Hidden in Print) */}
              <div className="flex items-center gap-2 print:hidden">
                <button
                  type="button"
                  disabled={downloadingId === vehicle.id}
                  onClick={() => void handleDownloadOne(vehicle)}
                  className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  {downloadingId === vehicle.id ? 'Đang tải...' : 'Tải PNG'}
                </button>
                <button
                  type="button"
                  onClick={() => onTestScan(vehicle.qrCode)}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Mở xe
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
