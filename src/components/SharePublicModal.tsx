import { useEffect, useState } from 'react';
import { Check, Copy, Globe, X } from 'lucide-react';
import { UNIT_NAME } from '../shared/fleetTypes';
import { generateQrDataUrl } from '../lib/qrSticker';

interface SharePublicModalProps {
  open: boolean;
  publicUrl: string;
  isSharedLive?: boolean;
  onChangePublicUrl: (val: string) => void;
  onSavePublicUrl?: (val: string) => Promise<void> | void;
  onClose: () => void;
}

export function SharePublicModal({
  open,
  publicUrl,
  isSharedLive = true,
  onChangePublicUrl,
  onSavePublicUrl,
  onClose,
}: SharePublicModalProps) {
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');

  useEffect(() => {
    if (!open || !publicUrl) return;
    let active = true;
    void generateQrDataUrl(publicUrl).then((url) => {
      if (active) setQrDataUrl(url);
    });
    return () => {
      active = false;
    };
  }, [open, publicUrl]);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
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
        aria-labelledby="share-public-title"
        className="w-full max-w-lg rounded-t-2xl sm:rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-red-600" />
            <h2
              id="share-public-title"
              className="text-base font-bold text-slate-900 dark:text-slate-100"
            >
              Chia sẻ công khai trang web
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại chia sẻ"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
            Mọi người trong <strong>{UNIT_NAME}</strong> mở liên kết dưới đây sẽ vào thẳng trang quản lý và chỉnh sửa trực tiếp cùng một cơ sở dữ liệu; mọi thay đổi tự động đồng bộ theo thời gian thực giữa các thiết bị.
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="url"
              value={publicUrl}
              onChange={(e) => onChangePublicUrl(e.target.value)}
              aria-label="Đường dẫn web công khai"
              className="flex-1 min-w-[200px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-800 dark:text-slate-200"
            />
            {onSavePublicUrl && (
              <button
                type="button"
                onClick={() => void onSavePublicUrl(publicUrl)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Lưu cố định
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Đã sao chép' : 'Sao chép link'}
            </button>
          </div>

          <div className="flex flex-col items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="Mã QR truy cập trang web"
                className="h-40 w-40 rounded bg-white p-1.5"
              />
            ) : (
              <div className="h-40 w-40 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
            )}
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Quét bằng điện thoại để mở trang quản lý toàn đội xe
            </span>
          </div>

          <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/80 dark:bg-amber-950/40 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 space-y-1">
            <p className="font-semibold">
              {!publicUrl.includes('ais-dev-') && !publicUrl.includes('ais-pre-')
                ? 'Địa chỉ công khai đã sẵn sàng — ai quét QR cũng vào được thẳng xe'
                : isSharedLive
                  ? 'Link Share (ais-pre-…) vẫn yêu cầu tài khoản Google'
                  : 'Vì sao điện thoại ngoài quét bị chặn trên link ais-dev-… / ais-pre-…:'}
            </p>
            <p>
              {!publicUrl.includes('ais-dev-') && !publicUrl.includes('ais-pre-') ? (
                <>
                  Mọi người trong đơn vị có thể quét trực tiếp bằng camera điện thoại hoặc Zalo để vào thẳng trang xe mà không cần đăng nhập.
                </>
              ) : (
                <>
                  Link <span className="font-mono">ais-dev-…</span> và <span className="font-mono">ais-pre-…</span> đều nằm sau cổng xác thực của AI Studio. Hãy bấm nút <strong>Publish</strong> (cạnh nút <strong>Share</strong> ở góc trên bên phải) để xuất bản trang web công khai; nếu có đường dẫn công khai riêng, hãy dán vào ô trên và bấm <strong>Lưu cố định</strong>.
                </>
              )}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

