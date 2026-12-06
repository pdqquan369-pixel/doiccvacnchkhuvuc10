import type {
  DatabaseOverview,
  FixedEquipmentItem,
  GearItem,
  VehicleRecord,
  VehicleStatus,
} from '../shared/fleetTypes';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Lỗi máy chủ (${res.status})`);
  }
  return data;
}

export async function fetchVehicles(): Promise<VehicleRecord[]> {
  const data = await requestJson<{ vehicles: VehicleRecord[] }>('/api/vehicles');
  return data.vehicles;
}

export interface AppConfigInfo {
  publicUrl: string;
  savedPublicUrl: string;
  currentOrigin: string;
  sharedOrigin: string;
  isSharedLive: boolean;
  isPublicOpen: boolean;
  activeClients: number;
}

export async function fetchAppConfig(): Promise<AppConfigInfo> {
  return requestJson<AppConfigInfo>('/api/config');
}

export async function savePublicUrl(publicUrl: string): Promise<AppConfigInfo> {
  return requestJson<AppConfigInfo>('/api/config/public-url', {
    method: 'PUT',
    body: JSON.stringify({ publicUrl }),
  });
}

export async function fetchVehicleByQr(code: string): Promise<VehicleRecord> {
  const data = await requestJson<{ vehicle: VehicleRecord }>(
    `/api/vehicles/by-qr/${encodeURIComponent(code)}`
  );
  return data.vehicle;
}

export function buildVehicleQrUrl(qrCode: string, baseOrigin?: string): string {
  const origin = (baseOrigin || window.location.origin).trim().replace(/\/+$/, '');
  return `${origin}/?xe=${encodeURIComponent(qrCode)}`;
}

export function extractQrCodeFromScan(rawText: string): string | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;
  try {
    const parsed =
      trimmed.startsWith('http://') || trimmed.startsWith('https://')
        ? new URL(trimmed)
        : new URL(
            trimmed.startsWith('?')
              ? `https://local.invalid/${trimmed}`
              : `https://local.invalid/?${trimmed}`
          );
    const xe = parsed.searchParams.get('xe')?.trim();
    if (xe) return xe;

    const returnUrl = parsed.searchParams.get('return_url')?.trim();
    if (returnUrl) {
      const nested = extractQrCodeFromScan(returnUrl);
      if (nested) return nested;
    }

    const pathMatch = parsed.pathname.match(/\/xe\/([^/]+)$/i);
    if (pathMatch?.[1]) {
      return decodeURIComponent(pathMatch[1]).trim();
    }
  } catch {
    // Not a URL, fall through to raw code / plate match
  }
  if (/^[A-Za-z0-9._-]+$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}

export async function createVehicle(input: {
  plate: string;
  type: string;
  station: string;
  waterCapacity: number;
  fuelCapacity: number;
  nextMaintenance: string;
  nextRegistration?: string;
}): Promise<VehicleRecord> {
  const data = await requestJson<{ vehicle: VehicleRecord }>('/api/vehicles', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return data.vehicle;
}

export async function updateVehicle(
  id: number,
  patch: Partial<{
    plate: string;
    type: string;
    station: string;
    status: VehicleStatus;
    waterLevel: number;
    waterCapacity: number;
    fuelCapacity: number;
    nextMaintenance: string;
    nextRegistration: string;
  }>
): Promise<VehicleRecord> {
  const data = await requestJson<{ vehicle: VehicleRecord }>(`/api/vehicles/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
  return data.vehicle;
}

export async function completeMaintenance(
  id: number,
  note?: string,
  nextDate?: string
): Promise<VehicleRecord> {
  const data = await requestJson<{ vehicle: VehicleRecord }>(
    `/api/vehicles/${id}/maintenance/complete`,
    {
      method: 'POST',
      body: JSON.stringify({ note, nextDate }),
    }
  );
  return data.vehicle;
}

export async function completeRegistration(
  id: number,
  note?: string,
  nextDate?: string
): Promise<VehicleRecord> {
  const data = await requestJson<{ vehicle: VehicleRecord }>(
    `/api/vehicles/${id}/registration/complete`,
    {
      method: 'POST',
      body: JSON.stringify({ note, nextDate }),
    }
  );
  return data.vehicle;
}

export async function addFuelLog(
  id: number,
  payload: { liters?: number; date?: string; fillFull?: boolean; note?: string }
): Promise<{ vehicle: VehicleRecord; addedLiters: number; capped: boolean }> {
  return requestJson<{ vehicle: VehicleRecord; addedLiters: number; capped: boolean }>(
    `/api/vehicles/${id}/fuel`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
}

export async function saveVehicleGear(
  id: number,
  gear: GearItem[],
  commitInspection = true
): Promise<VehicleRecord> {
  const data = await requestJson<{ vehicle: VehicleRecord }>(`/api/vehicles/${id}/gear`, {
    method: 'PUT',
    body: JSON.stringify({ gear, commitInspection }),
  });
  return data.vehicle;
}

export async function saveVehicleFixedEquipment(
  id: number,
  fixedEquipment: FixedEquipmentItem[]
): Promise<VehicleRecord> {
  const data = await requestJson<{ vehicle: VehicleRecord }>(
    `/api/vehicles/${id}/fixed-equipment`,
    {
      method: 'PUT',
      body: JSON.stringify({ fixedEquipment }),
    }
  );
  return data.vehicle;
}

export async function deleteVehicle(id: number): Promise<void> {
  await requestJson<{ ok: boolean }>(`/api/vehicles/${id}`, {
    method: 'DELETE',
  });
}

export async function fetchDatabaseOverview(): Promise<DatabaseOverview> {
  const data = await requestJson<{ overview: DatabaseOverview }>('/api/database/overview');
  return data.overview;
}

export async function exportDatabaseFile(): Promise<void> {
  const res = await fetch('/api/database/export');
  if (!res.ok) {
    throw new Error('Không thể xuất bản sao lưu cơ sở dữ liệu.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'pccc-kv10-fleet-backup.json';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function importDatabaseJson(
  payload: unknown,
  replaceExisting = false
): Promise<{ importedCount: number; vehicles: VehicleRecord[] }> {
  return requestJson<{ ok: boolean; importedCount: number; vehicles: VehicleRecord[] }>(
    '/api/database/import',
    {
      method: 'POST',
      body: JSON.stringify({ payload, replaceExisting }),
    }
  );
}

export async function resetSampleDatabase(): Promise<VehicleRecord[]> {
  const data = await requestJson<{ ok: boolean; vehicles: VehicleRecord[] }>(
    '/api/database/reset-sample',
    { method: 'POST' }
  );
  return data.vehicles;
}

export function todayIso(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatViNumber(n: number): string {
  return Number(n).toLocaleString('vi-VN');
}

export function formatViDate(isoDate: string): string {
  if (!isoDate || !isoDate.includes('-')) return isoDate;
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

export function daysUntil(isoDate: string): number {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return 0;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(target.getTime())) return 0;
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}
