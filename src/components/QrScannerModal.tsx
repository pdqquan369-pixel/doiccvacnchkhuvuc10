import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import jsQR from 'jsqr';
import { Camera, CameraOff, ImagePlus, QrCode, X } from 'lucide-react';
import { extractQrCodeFromScan } from '../lib/fleetApi';

interface QrScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDetectedCode: (qrCode: string) => void;
}

type BarcodeDetectorLike = {
  detect: (source: CanvasImageSource) => Promise<Array<{ rawValue?: string }>>;
};

function createNativeQrDetector(): BarcodeDetectorLike | null {
  const Ctor = (
    window as unknown as {
      BarcodeDetector?: new (opts?: { formats?: string[] }) => BarcodeDetectorLike;
    }
  ).BarcodeDetector;
  if (!Ctor) return null;
  try {
    return new Ctor({ formats: ['qr_code'] });
  } catch {
    return null;
  }
}

async function decodeQrFromImage(img: HTMLImageElement): Promise<string | null> {
  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;
  if (!naturalW || !naturalH) return null;

  const detector = createNativeQrDetector();
  if (detector) {
    try {
      const results = await detector.detect(img);
      const hit = results.find((r) => r.rawValue && r.rawValue.trim());
      if (hit?.rawValue) return hit.rawValue;
    } catch {
      // Fall back to jsQR multi-scale decoding
    }
  }

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  const targetSizes = [1280, 800, 512];
  for (const maxSide of targetSizes) {
    const scale = Math.min(1, maxSide / Math.max(naturalW, naturalH));
    const w = Math.max(1, Math.round(naturalW * scale));
    const h = Math.max(1, Math.round(naturalH * scale));
    canvas.width = w;
    canvas.height = h;
    ctx.drawImage(img, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h);
    const decoded = jsQR(data.data, w, h, { inversionAttempts: 'attemptBoth' });
    if (decoded?.data) return decoded.data;
  }

  // Center-crop fallback for camera photos where QR sits in the middle
  const cropSide = Math.round(Math.min(naturalW, naturalH) * 0.65);
  if (cropSide >= 160) {
    const sx = Math.round((naturalW - cropSide) / 2);
    const sy = Math.round((naturalH - cropSide) / 2);
    const out = Math.min(900, cropSide);
    canvas.width = out;
    canvas.height = out;
    ctx.drawImage(img, sx, sy, cropSide, cropSide, 0, 0, out, out);
    const data = ctx.getImageData(0, 0, out, out);
    const decoded = jsQR(data.data, out, out, { inversionAttempts: 'attemptBoth' });
    if (decoded?.data) return decoded.data;
  }

  return null;
}

export function QrScannerModal({ open, onClose, onDetectedCode }: QrScannerModalProps) {
  const [error, setError] = useState<string | null>(null);
  const [manualInput, setManualInput] = useState('');
  const [cameraActive, setCameraActive] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = () => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    if (!open) {
      stopCamera();
      setError(null);
    }
    return () => {
      stopCamera();
    };
  }, [open]);

  useEffect(() => {
    if (!cameraActive || !streamRef.current) return;
    const video = videoRef.current;
    if (!video) return;

    video.srcObject = streamRef.current;
    void video.play().catch(() => {});

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    let lastScanAt = 0;

    const tick = (now: number) => {
      if (!streamRef.current) return;
      if (
        now - lastScanAt >= 120 &&
        video.readyState >= video.HAVE_ENOUGH_DATA &&
        ctx &&
        video.videoWidth > 0
      ) {
        lastScanAt = now;
        const maxSide = 960;
        const scale = Math.min(1, maxSide / Math.max(video.videoWidth, video.videoHeight));
        const w = Math.max(1, Math.round(video.videoWidth * scale));
        const h = Math.max(1, Math.round(video.videoHeight * scale));
        canvas.width = w;
        canvas.height = h;
        ctx.drawImage(video, 0, 0, w, h);
        const imageData = ctx.getImageData(0, 0, w, h);
        const decoded = jsQR(imageData.data, w, h, {
          inversionAttempts: 'attemptBoth',
        });
        if (decoded && decoded.data) {
          const code = extractQrCodeFromScan(decoded.data);
          if (code) {
            stopCamera();
            onClose();
            onDetectedCode(code);
            return;
          }
          setError(
            'Không đọc được mã xe từ mã QR này. Hãy thử quét lại hoặc nhập mã tem (ví dụ: KV10-XE-01).'
          );
        }
      }
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [cameraActive, onClose, onDetectedCode]);

  if (!open) return null;

  const handleDecodedText = (raw: string) => {
    const code = extractQrCodeFromScan(raw);
    if (!code) {
      setError(
        'Không đọc được mã xe từ mã QR này. Hãy thử quét lại hoặc nhập mã tem / biển số (ví dụ: KV10-XE-01).'
      );
      return;
    }
    stopCamera();
    onClose();
    onDetectedCode(code);
  };

  const startCamera = async () => {
    setError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setError('Trình duyệt không hỗ trợ bật camera trực tiếp. Hãy chọn ảnh QR hoặc nhập mã tem.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
    } catch {
      stopCamera();
      setError(
        'Trình duyệt hoặc khung xem trước đang chặn camera. Hãy cho phép quyền camera hoặc dùng nút "Chọn ảnh QR" để quét từ ảnh chụp.'
      );
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    const imgUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Không thể đọc ảnh đã chọn.'));
        el.src = imgUrl;
      });
      const rawValue = await decodeQrFromImage(img);
      if (!rawValue) {
        throw new Error('Không phát hiện mã QR nào trong ảnh vừa chọn.');
      }
      handleDecodedText(rawValue);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể giải mã ảnh QR.');
    } finally {
      URL.revokeObjectURL(imgUrl);
    }
  };

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    handleDecodedText(manualInput);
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
        aria-labelledby="qr-scanner-title"
        className="w-full max-w-md rounded-t-2xl sm:rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
      >
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <QrCode className="h-4 w-4 text-red-600" />
            <h2
              id="qr-scanner-title"
              className="text-base font-bold text-slate-900 dark:text-slate-100"
            >
              Quét mã QR phương tiện
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng trình quét QR"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {cameraActive ? (
            <div className="space-y-2.5">
              <div className="overflow-hidden rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-950 aspect-video flex items-center justify-center">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Đưa camera vào tem QR dán trên xe…
                </span>
                <button
                  type="button"
                  onClick={stopCamera}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <CameraOff className="h-3.5 w-3.5" />
                  Tắt camera
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => void startCamera()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-red-600 px-3 py-2.5 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer"
              >
                <Camera className="h-4 w-4" />
                Mở camera quét
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
              >
                <ImagePlus className="h-4 w-4" />
                Chọn ảnh QR
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={(e) => void handleFileChange(e)}
                className="hidden"
              />
            </div>
          )}

          <form
            onSubmit={handleManualSubmit}
            className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2"
          >
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Hoặc nhập mã tem / biển số / dán link QR
              <input
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="KV10-XE-01 hoặc 81A-006.52"
                className="mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100"
              />
            </label>
            <button
              type="submit"
              disabled={!manualInput.trim()}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              Mở hồ sơ xe
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
