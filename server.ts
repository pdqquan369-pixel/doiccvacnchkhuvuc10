import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { FleetDatabase } from './server/database.ts';
import type {
  FixedEquipmentItem,
  GearItem,
  VehicleRecord,
  VehicleStatus,
} from './src/shared/fleetTypes.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(__dirname, '.data');
const db = new FleetDatabase(DATA_DIR);

type FleetSyncEvent =
  | { type: 'vehicle:created'; vehicle: VehicleRecord }
  | { type: 'vehicle:updated'; vehicle: VehicleRecord }
  | { type: 'vehicle:deleted'; vehicleId: number }
  | { type: 'fleet:replaced'; vehicles: VehicleRecord[] }
  | { type: 'config:updated'; publicUrl: string };

const sseClients = new Set<Response>();

function broadcastFleetEvent(event: FleetSyncEvent) {
  const payload = `data: ${JSON.stringify(event)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(payload);
    } catch {
      sseClients.delete(client);
    }
  }
}

function parseId(raw: string | string[] | undefined): number | null {
  const val = Array.isArray(raw) ? raw[0] : raw;
  const n = Number(val);
  if (!Number.isInteger(n) || n <= 0) return null;
  return n;
}

let cachedSharedCheck: { url: string; live: boolean; openPublic: boolean; checkedAt: number } | null =
  null;

function isAiStudioProxyHost(urlStr: string): boolean {
  return urlStr.includes('://ais-dev-') || urlStr.includes('://ais-pre-');
}

async function checkSharedOrigin(sharedOrigin: string): Promise<{ live: boolean; openPublic: boolean }> {
  const now = Date.now();
  if (
    cachedSharedCheck &&
    cachedSharedCheck.url === sharedOrigin &&
    now - cachedSharedCheck.checkedAt < 15_000
  ) {
    return { live: cachedSharedCheck.live, openPublic: cachedSharedCheck.openPublic };
  }
  try {
    const res = await fetch(`${sharedOrigin}/api/health`, {
      redirect: 'manual',
      signal: AbortSignal.timeout(1500),
    });
    const live = res.status !== 404 && res.status < 500;
    const openPublic = res.status === 200 && !isAiStudioProxyHost(sharedOrigin);
    cachedSharedCheck = { url: sharedOrigin, live, openPublic, checkedAt: now };
    return { live, openPublic };
  } catch {
    cachedSharedCheck = { url: sharedOrigin, live: false, openPublic: false, checkedAt: now };
    return { live: false, openPublic: false };
  }
}

async function resolveOriginInfo(req: Request): Promise<{
  publicUrl: string;
  savedPublicUrl: string;
  currentOrigin: string;
  sharedOrigin: string;
  isSharedLive: boolean;
  isPublicOpen: boolean;
}> {
  const forwardedProto = req.headers['x-forwarded-proto'];
  const proto = Array.isArray(forwardedProto)
    ? forwardedProto[0]
    : forwardedProto || req.protocol || 'https';
  const hostHeader = req.headers['x-forwarded-host'] || req.headers.host || '';
  const reqHost = (Array.isArray(hostHeader) ? hostHeader[0] : hostHeader).trim();
  const safeReqHost = /^[a-zA-Z0-9.-]+(:\d+)?$/.test(reqHost) ? reqHost : '';

  const configured = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  const hasConfigured = Boolean(configured && configured !== 'MY_APP_URL');

  let currentOrigin = '';
  if (safeReqHost && !safeReqHost.startsWith('127.0.0.1') && !safeReqHost.startsWith('localhost')) {
    currentOrigin = `${proto}://${safeReqHost}`.replace(/\/+$/, '');
  } else if (hasConfigured) {
    currentOrigin = configured;
  } else if (safeReqHost) {
    currentOrigin = `${proto}://${safeReqHost}`.replace(/\/+$/, '');
  } else {
    currentOrigin = 'http://localhost:3000';
  }

  const sharedOrigin = currentOrigin.replace('://ais-dev-', '://ais-pre-');
  const savedPublicUrl = db.getCustomPublicUrl();
  const sharedCheck =
    sharedOrigin === currentOrigin
      ? { live: true, openPublic: !isAiStudioProxyHost(currentOrigin) }
      : await checkSharedOrigin(sharedOrigin);

  const effectivePublicUrl =
    savedPublicUrl ||
    (!isAiStudioProxyHost(currentOrigin)
      ? currentOrigin
      : sharedCheck.live
        ? sharedOrigin
        : currentOrigin);

  return {
    publicUrl: effectivePublicUrl,
    savedPublicUrl,
    currentOrigin,
    sharedOrigin,
    isSharedLive: sharedCheck.live,
    isPublicOpen: !isAiStudioProxyHost(effectivePublicUrl),
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'pccc-kv10-fleet-database' });
  });

  app.get('/api/config', async (req: Request, res: Response) => {
    const info = await resolveOriginInfo(req);
    res.json({
      ...info,
      activeClients: sseClients.size,
    });
  });

  app.put('/api/config/public-url', async (req: Request, res: Response) => {
    try {
      const rawUrl = typeof req.body?.publicUrl === 'string' ? req.body.publicUrl : '';
      const saved = db.setCustomPublicUrl(rawUrl);
      const info = await resolveOriginInfo(req);
      broadcastFleetEvent({ type: 'config:updated', publicUrl: info.publicUrl });
      res.json({ ...info, savedPublicUrl: saved });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Không thể lưu địa chỉ trang web QR.',
      });
    }
  });

  // Real-time Server-Sent Events stream for multi-user collaborative edits
  app.get('/api/events', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    res.write(`data: ${JSON.stringify({ type: 'connected' })}\n\n`);
    sseClients.add(res);

    const keepalive = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        clearInterval(keepalive);
        sseClients.delete(res);
      }
    }, 25_000);

    req.on('close', () => {
      clearInterval(keepalive);
      sseClients.delete(res);
    });
  });

  // List all vehicles with hydrated equipment and fuel logs
  app.get('/api/vehicles', (_req: Request, res: Response) => {
    try {
      const vehicles = db.listVehicles();
      res.json({ vehicles });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Không thể truy vấn danh sách phương tiện.',
      });
    }
  });

  // Lookup a single vehicle by its printed QR sticker code (or numeric ID)
  app.get('/api/vehicles/by-qr/:code', (req: Request, res: Response) => {
    try {
      const raw = Array.isArray(req.params.code) ? req.params.code[0] : req.params.code;
      const vehicle = db.getVehicleByQrCode(String(raw || ''));
      if (!vehicle) {
        res.status(404).json({ error: 'Không tìm thấy phương tiện ứng với mã QR này.' });
        return;
      }
      res.json({ vehicle });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Lỗi tra cứu mã QR phương tiện.',
      });
    }
  });

  // Create a new vehicle and default equipment list
  app.post('/api/vehicles', (req: Request, res: Response) => {
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const plate = typeof body.plate === 'string' ? body.plate : '';
      const type = typeof body.type === 'string' ? body.type : 'Xe chữa cháy';
      const station = typeof body.station === 'string' ? body.station : '';
      const waterCapacity = Number(body.waterCapacity ?? 0);
      const fuelCapacity = Number(body.fuelCapacity ?? 200);
      const nextMaintenance =
        typeof body.nextMaintenance === 'string' ? body.nextMaintenance : '';
      const nextRegistration =
        typeof body.nextRegistration === 'string' ? body.nextRegistration : '';

      const created = db.createVehicle({
        plate,
        type,
        station,
        waterCapacity,
        fuelCapacity,
        nextMaintenance,
        nextRegistration,
      });
      broadcastFleetEvent({ type: 'vehicle:created', vehicle: created });
      res.status(201).json({ vehicle: created });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể thêm phương tiện mới.';
      res.status(400).json({ error: msg });
    }
  });

  // Update vehicle status, water level, deadlines, or metadata
  app.patch('/api/vehicles/:id', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID phương tiện không hợp lệ.' });
      return;
    }

    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const updated = db.updateVehicle(id, {
        plate: typeof body.plate === 'string' ? body.plate : undefined,
        type: typeof body.type === 'string' ? body.type : undefined,
        station: typeof body.station === 'string' ? body.station : undefined,
        status: typeof body.status === 'string' ? (body.status as VehicleStatus) : undefined,
        waterLevel: body.waterLevel !== undefined ? Number(body.waterLevel) : undefined,
        waterCapacity: body.waterCapacity !== undefined ? Number(body.waterCapacity) : undefined,
        fuelCapacity: body.fuelCapacity !== undefined ? Number(body.fuelCapacity) : undefined,
        nextMaintenance:
          typeof body.nextMaintenance === 'string' ? body.nextMaintenance : undefined,
        nextRegistration:
          typeof body.nextRegistration === 'string' ? body.nextRegistration : undefined,
      });

      if (!updated) {
        res.status(404).json({ error: 'Không tìm thấy phương tiện.' });
        return;
      }
      broadcastFleetEvent({ type: 'vehicle:updated', vehicle: updated });
      res.json({ vehicle: updated });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Cập nhật phương tiện thất bại.',
      });
    }
  });

  // Complete maintenance (+90 days or custom date, sets Bảo dưỡng -> Sẵn sàng, records log)
  app.post('/api/vehicles/:id/maintenance/complete', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID phương tiện không hợp lệ.' });
      return;
    }
    try {
      const note =
        typeof req.body?.note === 'string' && req.body.note.trim()
          ? req.body.note.trim()
          : 'Hoàn thành bảo dưỡng định kỳ';
      const customNextDate =
        typeof req.body?.nextDate === 'string' ? req.body.nextDate.trim() : undefined;
      const updated = db.completeMaintenance(id, note, customNextDate);
      if (!updated) {
        res.status(404).json({ error: 'Không tìm thấy phương tiện.' });
        return;
      }
      broadcastFleetEvent({ type: 'vehicle:updated', vehicle: updated });
      res.json({ vehicle: updated });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Không thể ghi nhận bảo dưỡng.',
      });
    }
  });

  // Complete registration renewal (+180 days or custom date, records log)
  app.post('/api/vehicles/:id/registration/complete', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID phương tiện không hợp lệ.' });
      return;
    }
    try {
      const note =
        typeof req.body?.note === 'string' && req.body.note.trim()
          ? req.body.note.trim()
          : 'Gia hạn đăng kiểm phương tiện';
      const customNextDate =
        typeof req.body?.nextDate === 'string' ? req.body.nextDate.trim() : undefined;
      const updated = db.completeRegistration(id, note, customNextDate);
      if (!updated) {
        res.status(404).json({ error: 'Không tìm thấy phương tiện.' });
        return;
      }
      broadcastFleetEvent({ type: 'vehicle:updated', vehicle: updated });
      res.json({ vehicle: updated });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Không thể gia hạn đăng kiểm.',
      });
    }
  });

  // Add fuel log or fill full tank
  app.post('/api/vehicles/:id/fuel', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID phương tiện không hợp lệ.' });
      return;
    }
    try {
      const body = (req.body || {}) as Record<string, unknown>;
      const result = db.addFuelLog(id, {
        liters: body.liters !== undefined ? Number(body.liters) : undefined,
        date: typeof body.date === 'string' ? body.date : undefined,
        fillFull: Boolean(body.fillFull),
        note: typeof body.note === 'string' ? body.note : undefined,
      });
      broadcastFleetEvent({ type: 'vehicle:updated', vehicle: result.vehicle });
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể cập nhật nhiên liệu.';
      if (msg === 'NOT_FOUND') {
        res.status(404).json({ error: 'Không tìm thấy phương tiện.' });
        return;
      }
      res.status(400).json({ error: msg });
    }
  });

  // Save inspection gear list and optionally commit an inspection record
  app.put('/api/vehicles/:id/gear', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID phương tiện không hợp lệ.' });
      return;
    }
    try {
      const gear = Array.isArray(req.body?.gear) ? (req.body.gear as GearItem[]) : [];
      const commitInspection = req.body?.commitInspection !== false;
      const updated = db.saveGearInspection(id, gear, commitInspection);
      if (!updated) {
        res.status(404).json({ error: 'Không tìm thấy phương tiện.' });
        return;
      }
      broadcastFleetEvent({ type: 'vehicle:updated', vehicle: updated });
      res.json({ vehicle: updated });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Không thể lưu kiểm tra thiết bị.',
      });
    }
  });

  // Save fixed onboard allocated equipment per vehicle
  app.put('/api/vehicles/:id/fixed-equipment', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID phương tiện không hợp lệ.' });
      return;
    }
    try {
      const fixedEquipment = Array.isArray(req.body?.fixedEquipment)
        ? (req.body.fixedEquipment as FixedEquipmentItem[])
        : [];
      const updated = db.saveFixedEquipment(id, fixedEquipment);
      if (!updated) {
        res.status(404).json({ error: 'Không tìm thấy phương tiện.' });
        return;
      }
      broadcastFleetEvent({ type: 'vehicle:updated', vehicle: updated });
      res.json({ vehicle: updated });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Không thể lưu thiết bị cấp phát cố định.',
      });
    }
  });

  // Delete a vehicle
  app.delete('/api/vehicles/:id', (req: Request, res: Response) => {
    const id = parseId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID phương tiện không hợp lệ.' });
      return;
    }
    try {
      const deleted = db.deleteVehicle(id);
      if (!deleted) {
        res.status(404).json({ error: 'Không tìm thấy phương tiện.' });
        return;
      }
      broadcastFleetEvent({ type: 'vehicle:deleted', vehicleId: id });
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Không thể xóa phương tiện.',
      });
    }
  });

  // Database schema, row counts, and audit logs overview
  app.get('/api/database/overview', (_req: Request, res: Response) => {
    try {
      const overview = db.getDatabaseOverview();
      res.json({ overview });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Không thể đọc thông tin cơ sở dữ liệu.',
      });
    }
  });

  // Export full database JSON snapshot
  app.get('/api/database/export', (_req: Request, res: Response) => {
    try {
      const snapshot = db.exportSnapshot();
      res.setHeader('Content-Disposition', 'attachment; filename="pccc-kv10-fleet-backup.json"');
      res.json(snapshot);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Không thể xuất dữ liệu.',
      });
    }
  });

  // Import JSON snapshot into SQLite
  app.post('/api/database/import', (req: Request, res: Response) => {
    try {
      const payload = req.body?.payload ?? req.body;
      const replaceExisting = Boolean(req.body?.replaceExisting);
      const importedCount = db.importRecords(payload, replaceExisting);
      const vehicles = db.listVehicles();
      broadcastFleetEvent({ type: 'fleet:replaced', vehicles });
      res.json({
        ok: true,
        importedCount,
        vehicles,
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Nhập dữ liệu thất bại.',
      });
    }
  });

  // Reset database back to sample vehicles
  app.post('/api/database/reset-sample', (_req: Request, res: Response) => {
    try {
      const vehicles = db.resetToSampleData();
      broadcastFleetEvent({ type: 'fleet:replaced', vehicles });
      res.json({ ok: true, vehicles });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Không thể khôi phục dữ liệu mẫu.',
      });
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Không tìm thấy API.' });
  });

  // Frontend serving: Vite middleware in dev, static dist in production
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`PCCC KV10 Fleet Management running on http://0.0.0.0:${port}`);
  });
}

startServer();
