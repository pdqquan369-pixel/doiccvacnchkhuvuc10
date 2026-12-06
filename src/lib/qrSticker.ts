import QRCode from 'qrcode';
import { UNIT_NAME, type VehicleRecord } from '../shared/fleetTypes';

export async function generateQrDataUrl(targetUrl: string): Promise<string> {
  return QRCode.toDataURL(targetUrl, {
    width: 512,
    margin: 2,
    errorCorrectionLevel: 'H',
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadVehicleQrStickerPng(
  vehicle: VehicleRecord,
  targetUrl: string
): Promise<void> {
  const qrDataUrl = await generateQrDataUrl(targetUrl);
  const qrImg = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Không thể dựng ảnh QR.'));
    img.src = qrDataUrl;
  });

  const width = 640;
  const height = 820;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Trình duyệt không hỗ trợ xuất ảnh.');

  // Background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // Outer cut border
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 6;
  ctx.strokeRect(18, 18, width - 36, height - 36);

  // Top Red Unit Header
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(21, 21, width - 42, 92);

  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(UNIT_NAME.toUpperCase(), width / 2, 62);
  ctx.font = '500 16px "Public Sans", system-ui, sans-serif';
  ctx.fillText('QUÉT MÃ ĐỂ MỞ HỒ SƠ PHƯƠNG TIỆN', width / 2, 92);

  // QR Code
  const qrSize = 420;
  const qrX = (width - qrSize) / 2;
  const qrY = 142;
  ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

  // License Plate Box
  const plateBoxW = 460;
  const plateBoxH = 82;
  const plateBoxX = (width - plateBoxW) / 2;
  const plateBoxY = 582;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(plateBoxX, plateBoxY, plateBoxW, plateBoxH);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 5;
  ctx.strokeRect(plateBoxX, plateBoxY, plateBoxW, plateBoxH);

  ctx.fillStyle = '#0f172a';
  ctx.font = '700 44px "JetBrains Mono", monospace';
  ctx.fillText(vehicle.plate, width / 2, plateBoxY + 56);

  // Vehicle Type & QR Code ID
  ctx.fillStyle = '#334155';
  ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(vehicle.type, width / 2, 706);

  ctx.fillStyle = '#64748b';
  ctx.font = '500 18px "JetBrains Mono", monospace';
  ctx.fillText(`Mã tem: ${vehicle.qrCode}`, width / 2, 744);

  const safePlate = vehicle.plate.replace(/[^a-zA-Z0-9.-]/g, '_');
  const link = document.createElement('a');
  link.download = `tem-qr-${safePlate}.png`;
  link.href = canvas.toDataURL('image/png');
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function downloadAllStickersPrintHtml(
  vehicles: VehicleRecord[],
  qrMap: Record<number, string>,
  buildUrl: (qrCode: string) => string
): Promise<void> {
  const entries = await Promise.all(
    vehicles.map(async (v) => ({
      vehicle: v,
      qrSrc: qrMap[v.id] || (await generateQrDataUrl(buildUrl(v.qrCode))),
    }))
  );

  const cardsHtml = entries
    .map(
      ({ vehicle, qrSrc }) => `
      <div class="sticker">
        <div class="sticker-head">
          <div class="unit">${escapeHtml(UNIT_NAME)}</div>
          <div class="sub">Quét mã để xem &amp; kiểm tra xe</div>
        </div>
        <div class="sticker-body">
          <img src="${qrSrc}" alt="QR ${escapeHtml(vehicle.plate)}" class="qr" />
          <div class="plate">${escapeHtml(vehicle.plate)}</div>
          <div class="type">${escapeHtml(vehicle.type)}</div>
          <div class="code">${escapeHtml(vehicle.qrCode)}</div>
        </div>
      </div>`
    )
    .join('\n');

  const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Trang in tem QR - ${escapeHtml(UNIT_NAME)}</title>
  <style>
    @page { size: A4 portrait; margin: 10mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      background: #f1f5f9;
      color: #0f172a;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .toolbar {
      position: sticky;
      top: 0;
      z-index: 10;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 12px 20px;
      background: #ffffff;
      border-bottom: 1px solid #e2e8f0;
    }
    .toolbar h1 { margin: 0; font-size: 14px; font-weight: 700; }
    .btn {
      border: 0;
      border-radius: 8px;
      background: #dc2626;
      color: #ffffff;
      padding: 8px 16px;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
    }
    .page {
      max-width: 210mm;
      margin: 16px auto;
      background: #ffffff;
      padding: 10mm;
      box-shadow: 0 2px 12px rgba(15, 23, 42, 0.08);
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
    }
    .sticker {
      border: 2px solid #0f172a;
      border-radius: 8px;
      overflow: hidden;
      background: #ffffff;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .sticker-head {
      background: #dc2626;
      color: #ffffff;
      text-align: center;
      padding: 7px 6px;
    }
    .unit { font-size: 10px; font-weight: 800; line-height: 1.25; }
    .sub { font-size: 9px; opacity: 0.92; margin-top: 2px; }
    .sticker-body {
      padding: 10px 8px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      text-align: center;
    }
    .qr { width: 132px; height: 132px; object-fit: contain; display: block; }
    .plate {
      border: 2px solid #0f172a;
      border-radius: 4px;
      padding: 2px 10px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 15px;
      font-weight: 800;
      letter-spacing: 0.04em;
    }
    .type { font-size: 11px; font-weight: 700; color: #1e293b; }
    .code { font-family: ui-monospace, monospace; font-size: 10px; color: #64748b; }
    @media print {
      body { background: #ffffff; }
      .toolbar { display: none; }
      .page { margin: 0; padding: 0; box-shadow: none; max-width: none; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <h1>Trang in tem QR (${vehicles.length} phương tiện) — ${escapeHtml(UNIT_NAME)}</h1>
    <button class="btn" onclick="window.print()">In ngay (Ctrl+P)</button>
  </div>
  <main class="page">
    <div class="grid">
      ${cardsHtml}
    </div>
  </main>
  <script>
    window.addEventListener('load', function () {
      setTimeout(function () { window.print(); }, 250);
    });
  </script>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  triggerBlobDownload(blob, 'trang-in-tem-qr-kv10.html');
}

export async function downloadAllStickersSheetPng(
  vehicles: VehicleRecord[],
  qrMap: Record<number, string>,
  buildUrl: (qrCode: string) => string
): Promise<void> {
  if (vehicles.length === 0) return;
  const loaded = await Promise.all(
    vehicles.map(async (v) => {
      const src = qrMap[v.id] || (await generateQrDataUrl(buildUrl(v.qrCode)));
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Không thể dựng ảnh QR.'));
        el.src = src;
      });
      return { vehicle: v, img };
    })
  );

  const cols = 3;
  const rows = Math.ceil(loaded.length / cols);
  const pad = 48;
  const gap = 28;
  const cardW = 480;
  const cardH = 620;
  const headerH = 90;
  const width = pad * 2 + cols * cardW + (cols - 1) * gap;
  const height = pad * 2 + headerH + rows * cardH + Math.max(0, rows - 1) * gap;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Trình duyệt không hỗ trợ xuất ảnh.');

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // Sheet title
  ctx.fillStyle = '#0f172a';
  ctx.textAlign = 'left';
  ctx.font = '800 28px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(`TEM MÃ QR PHƯƠNG TIỆN — ${UNIT_NAME.toUpperCase()}`, pad, pad + 34);
  ctx.fillStyle = '#475569';
  ctx.font = '500 20px "Public Sans", system-ui, sans-serif';
  ctx.fillText(`Tổng số ${loaded.length} phương tiện · Cắt theo đường viền đen để dán xe`, pad, pad + 68);

  loaded.forEach(({ vehicle, img }, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = pad + col * (cardW + gap);
    const y = pad + headerH + row * (cardH + gap);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, y, cardW, cardH);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4;
    ctx.strokeRect(x, y, cardW, cardH);

    // Card red header
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(x + 2, y + 2, cardW - 4, 72);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '700 16px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(UNIT_NAME, x + cardW / 2, y + 34);
    ctx.font = '500 13px "Public Sans", system-ui, sans-serif';
    ctx.fillText('Quét mã để xem & kiểm tra xe', x + cardW / 2, y + 58);

    // QR
    const qrSize = 310;
    ctx.drawImage(img, x + (cardW - qrSize) / 2, y + 96, qrSize, qrSize);

    // Plate box
    const pbW = 340;
    const pbH = 62;
    const pbX = x + (cardW - pbW) / 2;
    const pbY = y + 426;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(pbX, pbY, pbW, pbH);
    ctx.fillStyle = '#0f172a';
    ctx.font = '800 32px "JetBrains Mono", monospace';
    ctx.fillText(vehicle.plate, x + cardW / 2, pbY + 42);

    // Type & code
    ctx.fillStyle = '#1e293b';
    ctx.font = '700 18px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(vehicle.type, x + cardW / 2, y + 532);
    ctx.fillStyle = '#64748b';
    ctx.font = '500 15px "JetBrains Mono", monospace';
    ctx.fillText(vehicle.qrCode, x + cardW / 2, y + 564);
  });

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png')
  );
  if (!blob) throw new Error('Không thể tạo ảnh bảng tem QR.');
  triggerBlobDownload(blob, 'bang-tem-qr-kv10.png');
}
