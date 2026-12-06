import { useEffect, useState } from 'react';
import { Download, ExternalLink, Printer, QrCode, X } from 'lucide-react';
import { UNIT_NAME, type VehicleRecord } from '../shared/fleetTypes';
import { buildVehicleQrUrl } from '../lib/fleetApi';
import { downloadVehicleQrStickerPng, generateQrDataUrl } from '../lib/qrSticker';

interface QrStickerModalProps {
  vehicle: VehicleRecord | null;
  baseUrl: string;
  currentOrigin?: string;
  sharedOrigin?: string;
  isSharedLive?: boolean;
  onChangeBaseUrl: (val: string) => void;
  onSaveBaseUrl?: (val: string) => Promise<void> | void;
  onClose: () => void;
  onTestScan: (qrCode: string) => void;
}

export function QrStickerModal({
  vehicle,
  baseUrl,
  currentOrigin,
  sharedOrigin,
  isSharedLive = true,
  onChangeBaseUrl,
  onSaveBaseUrl,
  onClose,
  onTestScan,
}: QrStickerModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [downloading, setDownloading] = useState(false);

  const targetUrl = vehicle ? buildVehicleQrUrl(vehicle.qrCode, baseUrl) : '';

  useEffect(() => {
    if (!targetUrl) return;
    let active = true;
    void generateQrDataUrl(targetUrl).then((url) => {
      if (active) setQrDataUrl(url);
    });
    return () => {
      active = false;
    };
  }, [targetUrl]);

  if (!vehicle) return null;

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadVehicleQrStickerPng(vehicle, targetUrl);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4 print:static print:bg-white print:p-0"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="qr-modal-title"
        className="w-full max-w-md max-h-[92dvh] flex flex-col rounded-t-2xl sm:rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden print:max-h-none print:border-0"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0 print:hidden">
          <div className="flex items-center gap-2">
            <QrCode className="h-4 w-4 text-red-600" />
            <h2
              id="qr-modal-title"
              className="text-base font-bold text-slate-900 dark:text-slate-100"
            >
              Tem mã QR dán xe
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại mã QR"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto print:overflow-visible">
          {/* Printable Sticker Card */}
          <div className="mx-auto max-w-[300px] rounded-xl border-2 border-slate-900 bg-white text-slate-950 overflow-hidden">
            <div className="bg-red-600 px-3 py-2.5 text-center text-white">
              <div className="text-xs font-extrabold tracking-tight">{UNIT_NAME}</div>
              <div className="text-[11px] opacity-90">Quét mã để xem & kiểm tra xe</div>
            </div>

            <div className="p-4 flex flex-col items-center gap-3">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`Mã QR xe ${vehicle.plate}`}
                  className="h-48 w-48 object-contain"
                />
              ) : (
                <div className="h-48 w-48 bg-slate-100 animate-pulse rounded" />
              )}

              <div className="rounded-md border-2 border-slate-900 bg-white px-4 py-1 font-mono text-xl font-extrabold tracking-wider text-slate-950 tabular-nums">
                {vehicle.plate}
              </div>

              <div className="text-center space-y-0.5">
                <div className="text-xs font-bold text-slate-800">{vehicle.type}</div>
                <div className="text-[11px] font-mono text-slate-500">
                  Mã tem: {vehicle.qrCode}
                </div>
              </div>
            </div>
          </div>

          {/* Target URL field */}
          <div className="space-y-2 print:hidden">
            <div className="flex items-end gap-2">
              <label className="flex-1 min-w-0 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Địa chỉ liên kết trong mã QR
                <input
                  type="url"
                  value={baseUrl}
                  onChange={(e) => onChangeBaseUrl(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs font-mono text-slate-700 dark:text-slate-300"
                />
              </label>
              {onSaveBaseUrl && (
                <button
                  type="button"
                  onClick={() => void onSaveBaseUrl(baseUrl)}
                  className="rounded-lg bg-slate-900 dark:bg-slate-100 px-3 py-1.5 text-xs font-semibold text-white dark:text-slate-900 hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Lưu link
                </button>
              )}
            </div>

            {currentOrigin && sharedOrigin && currentOrigin !== sharedOrigin && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onChangeBaseUrl(currentOrigin)}
                  className={`rounded-md border px-2 py-1 text-[11px] font-semibold cursor-pointer ${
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
                  className={`rounded-md border px-2 py-1 text-[11px] font-semibold ${
                    !isSharedLive
                      ? 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/60 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                      : baseUrl === sharedOrigin
                        ? 'border-red-600 bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300 cursor-pointer'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer'
                  }`}
                >
                  {isSharedLive
                    ? 'Link Share (ais-pre-…)'
                    : 'Link Share (Đang 404)'}
                </button>
              </div>
            )}

            {!isSharedLive && baseUrl.includes('ais-pre-') && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-[11px] text-red-800 dark:text-red-200">
                <span>Link <span className="font-mono">ais-pre-…</span> chưa xuất bản nên đang báo 404.</span>
                {currentOrigin && (
                  <button
                    type="button"
                    onClick={() => onChangeBaseUrl(currentOrigin)}
                    className="rounded bg-red-600 px-2 py-0.5 font-semibold text-white cursor-pointer"
                  >
                    Dùng link đang chạy
                  </button>
                )}
              </div>
            )}

            {(baseUrl.includes('ais-dev-') || baseUrl.includes('ais-pre-')) && (
              <p className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-[11px] leading-relaxed text-amber-900 dark:text-amber-200">
                <strong>Lưu ý:</strong> Link <span className="font-mono">ais-dev-…</span> là bản chạy thử riêng tư, còn <span className="font-mono">ais-pre-…</span> là link từ nút <strong>Share / Publish</strong> ở góc trên bên phải. Khi bạn bấm <strong>Publish</strong> xuất bản công khai và nhận được link riêng, hãy dán vào ô trên rồi bấm <strong>Lưu link</strong>.
              </p>
            )}

            <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 break-all">
              Link quét: {targetUrl}
            </p>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 print:hidden">
            <button
              type="button"
              disabled={downloading}
              onClick={() => void handleDownload()}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              {downloading ? 'Đang tạo ảnh...' : 'Tải ảnh PNG'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              In tem
            </button>
            <button
              type="button"
              onClick={() => onTestScan(vehicle.qrCode)}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Mở thử khi quét
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

