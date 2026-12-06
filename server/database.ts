import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  DEFAULT_FUEL_CAPACITY_BY_TYPE,
  FIXED_EQUIPMENT_CONDITIONS,
  UNIT_NAME,
  VEHICLE_STATUSES,
  defaultFixedEquipmentForType,
  defaultGearForType,
  type DatabaseOverview,
  type FixedEquipmentCondition,
  type FixedEquipmentItem,
  type FuelLogItem,
  type GearItem,
  type GearStatus,
  type InspectionLogItem,
  type MaintenanceLogItem,
  type TableSchemaSummary,
  type VehicleRecord,
  type VehicleStatus,
} from '../src/shared/fleetTypes.ts';

function todayViParts(): { y: number; m: number; d: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
    .format(new Date())
    .split('-');
  return {
    y: Number(parts[0]),
    m: Number(parts[1]),
    d: Number(parts[2]),
  };
}

function addDaysIso(offsetDays: number, baseDate?: string): string {
  let y: number;
  let m: number;
  let d: number;
  if (baseDate && /^\d{4}-\d{2}-\d{2}$/.test(baseDate)) {
    const [yy, mm, dd] = baseDate.split('-').map(Number);
    y = yy;
    m = mm;
    d = dd;
  } else {
    const today = todayViParts();
    y = today.y;
    m = today.m;
    d = today.d;
  }
  const utc = new Date(Date.UTC(y, m - 1, d + offsetDays));
  const yy = utc.getUTCFullYear();
  const mm = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(utc.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function generateQrCode(hint?: number): string {
  if (hint !== undefined) {
    return `KV10-XE-${String(hint).padStart(2, '0')}`;
  }
  return `KV10-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

const VALID_GEAR_STATUSES = new Set<GearStatus>(['', 'ok', 'thieu', 'hong']);
const VALID_VEHICLE_STATUSES = new Set<VehicleStatus>(VEHICLE_STATUSES);
const VALID_FIXED_CONDITIONS = new Set<FixedEquipmentCondition>(FIXED_EQUIPMENT_CONDITIONS);

// Fleet specifically belonging to Đội PCCC & CNCH Khu vực số 10
// [plate, type, station, waterCap, waterLevel, fuelPctDecile, status, nextMaintDays, nextRegDays (null if N/A)]
const SEED_RAW: [
  string,
  string,
  string,
  number,
  number,
  number,
  VehicleStatus,
  number,
  number | null,
][] = [
  ['29A-010.01', 'Xe chữa cháy', `${UNIT_NAME} · Tổ trực 1`, 6000, 5600, 90, 'Sẵn sàng', 45, 130],
  ['29A-010.02', 'Xe chữa cháy', `${UNIT_NAME} · Tổ trực 2`, 5000, 5000, 80, 'Sẵn sàng', 30, 85],
  ['29B-010.03', 'Xe cứu nạn cứu hộ', `${UNIT_NAME} · Tổ CNCH`, 1000, 1000, 75, 'Đang làm nhiệm vụ', 20, 14],
  ['29C-010.04', 'Xe thang', `${UNIT_NAME} · Đội hình cao tầng`, 0, 0, 65, 'Sẵn sàng', 55, 160],
  ['29C-010.05', 'Xe trạm bơm', `${UNIT_NAME} · Tổ cấp nước`, 0, 0, 70, 'Sẵn sàng', 60, 110],
  ['29D-010.06', 'Xe chở và nạp bình khí thở', `${UNIT_NAME} · Tổ hậu cần kỹ thuật`, 0, 0, 60, 'Sẵn sàng', 35, 95],
  ['29D-010.07', 'Xe hút khói', `${UNIT_NAME} · Tổ xử lý khói`, 0, 0, 40, 'Bảo dưỡng', -3, 10],
  ['29E-010.08', 'Xe cung cấp chất khí chữa cháy', `${UNIT_NAME} · Tổ hóa chất - khí`, 0, 0, 85, 'Sẵn sàng', 70, 145],
  ['29K-1009', 'Mô tô chữa cháy', `${UNIT_NAME} · Tổ cơ động ngõ nhỏ`, 50, 40, 80, 'Sẵn sàng', 40, 210],
  ['MB-1010', 'Máy bơm chữa cháy', `${UNIT_NAME} · Kho phương tiện`, 0, 0, 95, 'Sẵn sàng', 50, null],
];

const LEGACY_GENERIC_STATIONS = new Set([
  'Cảng Quảng Ninh',
  'Cảng Hải Phòng',
  'Cảng Sài Gòn',
  'Sân bay Nội Bài',
  'Đội PCCC Sơn Trà',
  'Đội PCCC Hải Châu',
]);

interface VehicleRow {
  id: number;
  qr_code: string | null;
  plate: string;
  type: string;
  station: string;
  water_capacity: number;
  water_level: number;
  fuel_capacity: number;
  fuel_level: number;
  status: string;
  next_maintenance: string;
  next_registration: string | null;
  last_check_date: string | null;
  last_check_ok: number | null;
  last_check_total: number | null;
  last_check_bad: number | null;
  sort_priority: number;
  created_at: string;
  updated_at: string;
}

export class FleetDatabase {
  private db: DatabaseSync;
  public readonly dbFilePath: string;

  constructor(dataDir: string) {
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    this.dbFilePath = path.resolve(dataDir, 'pccc_fleet.db');
    this.db = new DatabaseSync(this.dbFilePath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA busy_timeout = 5000;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.initSchema();
    this.ensureMigrationsAndSeed();
  }

  private initSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS app_meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS vehicles (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        qr_code TEXT,
        plate TEXT NOT NULL,
        type TEXT NOT NULL,
        station TEXT NOT NULL,
        water_capacity REAL NOT NULL DEFAULT 0,
        water_level REAL NOT NULL DEFAULT 0,
        fuel_capacity REAL NOT NULL DEFAULT 200,
        fuel_level REAL NOT NULL DEFAULT 200,
        status TEXT NOT NULL DEFAULT 'Sẵn sàng',
        next_maintenance TEXT NOT NULL,
        next_registration TEXT NOT NULL DEFAULT '',
        last_check_date TEXT,
        last_check_ok INTEGER,
        last_check_total INTEGER,
        last_check_bad INTEGER,
        sort_priority INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS vehicle_gear (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        vehicle_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        quantity INTEGER NOT NULL DEFAULT 1,
        status TEXT NOT NULL DEFAULT '',
        sort_order INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS vehicle_fixed_equipment (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        vehicle_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        asset_code TEXT NOT NULL DEFAULT '',
        quantity INTEGER NOT NULL DEFAULT 1,
        unit TEXT NOT NULL DEFAULT 'Bộ',
        condition TEXT NOT NULL DEFAULT 'Hoạt động tốt',
        note TEXT NOT NULL DEFAULT '',
        sort_order INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS fuel_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        vehicle_id INTEGER NOT NULL,
        log_date TEXT NOT NULL,
        liters REAL NOT NULL,
        note TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS inspection_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        vehicle_id INTEGER NOT NULL,
        checked_date TEXT NOT NULL,
        ok_count INTEGER NOT NULL,
        total_count INTEGER NOT NULL,
        bad_count INTEGER NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS maintenance_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        vehicle_id INTEGER NOT NULL,
        log_type TEXT NOT NULL DEFAULT 'maintenance',
        performed_date TEXT NOT NULL,
        next_due_date TEXT NOT NULL,
        note TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_vehicles_status ON vehicles(status);
      CREATE INDEX IF NOT EXISTS idx_vehicle_gear_vid ON vehicle_gear(vehicle_id, sort_order);
      CREATE INDEX IF NOT EXISTS idx_vehicle_fixed_vid ON vehicle_fixed_equipment(vehicle_id, sort_order);
      CREATE INDEX IF NOT EXISTS idx_fuel_logs_vid_date ON fuel_logs(vehicle_id, log_date DESC);
      CREATE INDEX IF NOT EXISTS idx_inspection_logs_vid ON inspection_logs(vehicle_id, id DESC);
      CREATE INDEX IF NOT EXISTS idx_maintenance_logs_vid ON maintenance_logs(vehicle_id, id DESC);
    `);
  }

  private runInTransaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  private ensureMigrationsAndSeed() {
    // 1. Add missing columns or remove obsolete columns cleanly
    const vCols = this.db.prepare('PRAGMA table_info(vehicles)').all() as { name: string }[];
    if (!vCols.some((c) => c.name === 'qr_code')) {
      this.db.exec('ALTER TABLE vehicles ADD COLUMN qr_code TEXT;');
    }
    if (vCols.some((c) => c.name === 'qr_access_key')) {
      try {
        this.db.exec('ALTER TABLE vehicles DROP COLUMN qr_access_key;');
      } catch {
        // Ignore if older SQLite build does not support DROP COLUMN
      }
    }
    if (!vCols.some((c) => c.name === 'next_registration')) {
      this.db.exec("ALTER TABLE vehicles ADD COLUMN next_registration TEXT NOT NULL DEFAULT '';");
    }
    this.db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_vehicles_qr_code ON vehicles(qr_code);');

    const mCols = this.db.prepare('PRAGMA table_info(maintenance_logs)').all() as {
      name: string;
    }[];
    if (!mCols.some((c) => c.name === 'log_type')) {
      this.db.exec(
        "ALTER TABLE maintenance_logs ADD COLUMN log_type TEXT NOT NULL DEFAULT 'maintenance';"
      );
    }

    // Remove obsolete team_qr_key metadata from earlier access-gate version
    this.db.prepare("DELETE FROM app_meta WHERE key = 'team_qr_key'").run();

    // 2. Check if seeded for Khu vực số 10
    const kv10Meta = this.db
      .prepare("SELECT value FROM app_meta WHERE key = 'seeded_kv10_v2'")
      .get() as { value: string } | undefined;

    if (!kv10Meta) {
      const existingRows = this.db
        .prepare('SELECT id, station FROM vehicles')
        .all() as { id: number; station: string }[];

      const isEmpty = existingRows.length === 0;
      const isUntouchedLegacySeed =
        existingRows.length > 0 &&
        existingRows.some((r) => LEGACY_GENERIC_STATIONS.has(r.station));

      if (isEmpty || isUntouchedLegacySeed) {
        this.resetToSampleData();
      } else {
        this.db
          .prepare("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('seeded_kv10_v2', '1')")
          .run();
      }
    }

    // 3. Backfill qr_code, next_registration, and fixed equipment for any existing vehicles
    const existingVehicles = this.db
      .prepare('SELECT id, qr_code, type, next_registration FROM vehicles')
      .all() as {
      id: number;
      qr_code: string | null;
      type: string;
      next_registration: string | null;
    }[];

    for (const v of existingVehicles) {
      let qrCode = v.qr_code;
      if (!qrCode) {
        qrCode = this.createUniqueQrCode(v.id);
        this.db.prepare('UPDATE vehicles SET qr_code = ? WHERE id = ?').run(qrCode, v.id);
      }

      if (!v.next_registration && v.type !== 'Máy bơm chữa cháy') {
        const regDate = addDaysIso(120 + (v.id % 5) * 20);
        this.db
          .prepare('UPDATE vehicles SET next_registration = ? WHERE id = ?')
          .run(regDate, v.id);
      }

      const fixedCnt = this.db
        .prepare('SELECT COUNT(*) AS cnt FROM vehicle_fixed_equipment WHERE vehicle_id = ?')
        .get(v.id) as { cnt: number };
      if (fixedCnt.cnt === 0) {
        const defaults = defaultFixedEquipmentForType(v.type, qrCode);
        const ins = this.db.prepare(`
          INSERT INTO vehicle_fixed_equipment
            (vehicle_id, name, asset_code, quantity, unit, condition, note, sort_order)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `);
        defaults.forEach((f, idx) => {
          ins.run(v.id, f.name, f.assetCode, f.quantity, f.unit, f.condition, f.note, idx);
        });
      }
    }
  }

  private createUniqueQrCode(hint?: number): string {
    const existsStmt = this.db.prepare('SELECT 1 FROM vehicles WHERE UPPER(qr_code) = UPPER(?)');
    if (hint !== undefined) {
      const candidate = generateQrCode(hint);
      if (!existsStmt.get(candidate)) return candidate;
    }

    const existingCodes = this.db
      .prepare('SELECT qr_code FROM vehicles WHERE qr_code IS NOT NULL')
      .all() as { qr_code: string }[];
    let maxSeq = 0;
    for (const row of existingCodes) {
      const match = /^KV10-XE-(\d+)$/i.exec(row.qr_code.trim());
      if (match) {
        const num = Number(match[1]);
        if (Number.isInteger(num) && num > maxSeq) maxSeq = num;
      }
    }

    let seq = maxSeq + 1;
    let candidate = generateQrCode(seq);
    while (existsStmt.get(candidate)) {
      seq += 1;
      candidate = seq <= 999 ? generateQrCode(seq) : generateQrCode();
    }
    return candidate;
  }

  private insertSeedData() {
    this.runInTransaction(() => {
      const insertVehicle = this.db.prepare(`
        INSERT INTO vehicles (
          qr_code, plate, type, station, water_capacity, water_level,
          fuel_capacity, fuel_level, status, next_maintenance, next_registration, sort_priority
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const insertGear = this.db.prepare(`
        INSERT INTO vehicle_gear (vehicle_id, name, quantity, status, sort_order)
        VALUES (?, ?, ?, ?, ?)
      `);
      const insertFixed = this.db.prepare(`
        INSERT INTO vehicle_fixed_equipment (
          vehicle_id, name, asset_code, quantity, unit, condition, note, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const insertFuel = this.db.prepare(`
        INSERT INTO fuel_logs (vehicle_id, log_date, liters, note)
        VALUES (?, ?, ?, ?)
      `);

      const dMinus2 = addDaysIso(-2);
      const dMinus1 = addDaysIso(-1);

      SEED_RAW.forEach((r, idx) => {
        const [
          plate,
          type,
          station,
          waterCap,
          waterLevel,
          fuelPctDecile,
          status,
          nextMaintDays,
          nextRegDays,
        ] = r;
        const fuelCap = DEFAULT_FUEL_CAPACITY_BY_TYPE[type] || 200;
        const fuelLevel = round1((fuelCap * fuelPctDecile) / 100);
        const nextMaint = addDaysIso(nextMaintDays);
        const nextReg = nextRegDays !== null ? addDaysIso(nextRegDays) : '';
        const qrCode = generateQrCode(idx + 1);

        const res = insertVehicle.run(
          qrCode,
          plate,
          type,
          station,
          waterCap,
          waterLevel,
          fuelCap,
          fuelLevel,
          status,
          nextMaint,
          nextReg,
          SEED_RAW.length - idx
        );
        const vehicleId = Number(res.lastInsertRowid);

        const gear = defaultGearForType(type);
        gear.forEach((g, gIdx) => {
          insertGear.run(vehicleId, g.name, g.quantity, g.status, gIdx);
        });

        const fixed = defaultFixedEquipmentForType(type, qrCode);
        fixed.forEach((f, fIdx) => {
          insertFixed.run(
            vehicleId,
            f.name,
            f.assetCode,
            f.quantity,
            f.unit,
            f.condition,
            f.note,
            fIdx
          );
        });

        insertFuel.run(vehicleId, dMinus2, Math.round(fuelCap * 0.3), 'Đổ nhiên liệu định kỳ');
        insertFuel.run(vehicleId, dMinus1, Math.round(fuelCap * 0.2), 'Bổ sung sau ca trực');
      });

      this.db
        .prepare("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('seeded_kv10_v2', '1')")
        .run();
    });
  }

  public resetToSampleData(): VehicleRecord[] {
    this.runInTransaction(() => {
      this.db.exec('DELETE FROM vehicles');
      this.db.exec(
        "DELETE FROM sqlite_sequence WHERE name IN ('vehicles','vehicle_gear','vehicle_fixed_equipment','fuel_logs','inspection_logs','maintenance_logs')"
      );
      this.db.prepare("DELETE FROM app_meta WHERE key = 'seeded_kv10_v2'").run();
    });
    this.insertSeedData();
    return this.listVehicles();
  }

  private hydrateVehicle(row: VehicleRow): VehicleRecord {
    const qrCode = row.qr_code || generateQrCode(row.id);

    const gearRows = this.db
      .prepare(
        'SELECT id, name, quantity, status FROM vehicle_gear WHERE vehicle_id = ? ORDER BY sort_order ASC, id ASC'
      )
      .all(row.id) as { id: number; name: string; quantity: number; status: string }[];

    const fixedRows = this.db
      .prepare(
        'SELECT id, name, asset_code, quantity, unit, condition, note FROM vehicle_fixed_equipment WHERE vehicle_id = ? ORDER BY sort_order ASC, id ASC'
      )
      .all(row.id) as {
      id: number;
      name: string;
      asset_code: string;
      quantity: number;
      unit: string;
      condition: string;
      note: string;
    }[];

    const fuelRows = this.db
      .prepare(
        'SELECT id, vehicle_id, log_date, liters, note, created_at FROM fuel_logs WHERE vehicle_id = ? ORDER BY log_date DESC, id DESC LIMIT 100'
      )
      .all(row.id) as {
      id: number;
      vehicle_id: number;
      log_date: string;
      liters: number;
      note: string;
      created_at: string;
    }[];

    const status: VehicleStatus = VALID_VEHICLE_STATUSES.has(row.status as VehicleStatus)
      ? (row.status as VehicleStatus)
      : 'Sẵn sàng';

    return {
      id: row.id,
      qrCode,
      plate: row.plate,
      type: row.type,
      station: row.station,
      waterCapacity: row.water_capacity,
      waterLevel: row.water_level,
      fuelCapacity: row.fuel_capacity,
      fuelLevel: row.fuel_level,
      status,
      nextMaintenance: row.next_maintenance,
      nextRegistration: row.next_registration || '',
      lastCheck:
        row.last_check_date && row.last_check_total !== null
          ? {
              date: row.last_check_date,
              ok: row.last_check_ok ?? 0,
              total: row.last_check_total,
              bad: row.last_check_bad ?? 0,
            }
          : null,
      gear: gearRows.map((g) => ({
        id: g.id,
        name: g.name,
        quantity: g.quantity,
        status: VALID_GEAR_STATUSES.has(g.status as GearStatus) ? (g.status as GearStatus) : '',
      })),
      fixedEquipment: fixedRows.map((f): FixedEquipmentItem => ({
        id: f.id,
        name: f.name,
        assetCode: f.asset_code,
        quantity: f.quantity,
        unit: f.unit,
        condition: VALID_FIXED_CONDITIONS.has(f.condition as FixedEquipmentCondition)
          ? (f.condition as FixedEquipmentCondition)
          : 'Hoạt động tốt',
        note: f.note,
      })),
      fuelLog: fuelRows.map((f) => ({
        id: f.id,
        vehicleId: f.vehicle_id,
        date: f.log_date,
        liters: f.liters,
        note: f.note,
        createdAt: f.created_at,
      })),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  public listVehicles(): VehicleRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM vehicles ORDER BY sort_priority DESC, id DESC')
      .all() as unknown as VehicleRow[];
    return rows.map((r) => this.hydrateVehicle(r));
  }

  public getVehicleById(id: number): VehicleRecord | null {
    const row = this.db
      .prepare('SELECT * FROM vehicles WHERE id = ?')
      .get(id) as unknown as VehicleRow | undefined;
    return row ? this.hydrateVehicle(row) : null;
  }

  public getVehicleByQrCode(code: string): VehicleRecord | null {
    const cleaned = code.trim();
    if (!cleaned) return null;
    const byCode = this.db
      .prepare('SELECT * FROM vehicles WHERE UPPER(TRIM(qr_code)) = UPPER(?)')
      .get(cleaned) as unknown as VehicleRow | undefined;
    if (byCode) return this.hydrateVehicle(byCode);

    const byPlate = this.db
      .prepare('SELECT * FROM vehicles WHERE UPPER(TRIM(plate)) = UPPER(?)')
      .get(cleaned) as unknown as VehicleRow | undefined;
    if (byPlate) return this.hydrateVehicle(byPlate);

    const asNum = Number(cleaned);
    if (Number.isInteger(asNum) && asNum > 0) {
      return this.getVehicleById(asNum);
    }
    return null;
  }

  public createVehicle(input: {
    plate: string;
    type: string;
    station: string;
    waterCapacity: number;
    fuelCapacity: number;
    nextMaintenance: string;
    nextRegistration?: string;
  }): VehicleRecord {
    const plate = input.plate.trim().slice(0, 40);
    const type = input.type.trim().slice(0, 80) || 'Xe chữa cháy';
    const station = (input.station || UNIT_NAME).trim().slice(0, 120) || UNIT_NAME;
    const waterCap = Math.max(0, Math.round(Number(input.waterCapacity) || 0));
    const fuelCap = Math.max(1, Math.round(Number(input.fuelCapacity) || 200));
    const nextMaintenance = input.nextMaintenance.trim() || addDaysIso(90);
    const nextRegistration =
      typeof input.nextRegistration === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.nextRegistration.trim())
        ? input.nextRegistration.trim()
        : '';

    if (!plate) {
      throw new Error('Biển số / số hiệu không được để trống.');
    }

    const dupPlate = this.db
      .prepare('SELECT id FROM vehicles WHERE UPPER(TRIM(plate)) = UPPER(?)')
      .get(plate) as { id: number } | undefined;
    if (dupPlate) {
      throw new Error(`Biển số / số hiệu "${plate}" đã tồn tại trong cơ sở dữ liệu.`);
    }

    const newId = this.runInTransaction(() => {
      const maxPriRow = this.db
        .prepare('SELECT COALESCE(MAX(sort_priority), 0) AS max_pri FROM vehicles')
        .get() as { max_pri: number };
      const nextPriority = (maxPriRow?.max_pri ?? 0) + 1;
      const qrCode = this.createUniqueQrCode();

      const res = this.db
        .prepare(`
          INSERT INTO vehicles (
            qr_code, plate, type, station, water_capacity, water_level,
            fuel_capacity, fuel_level, status, next_maintenance, next_registration, sort_priority
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Sẵn sàng', ?, ?, ?)
        `)
        .run(
          qrCode,
          plate,
          type,
          station,
          waterCap,
          waterCap,
          fuelCap,
          fuelCap,
          nextMaintenance,
          nextRegistration,
          nextPriority
        );
      const vehicleId = Number(res.lastInsertRowid);

      const gear = defaultGearForType(type);
      const insertGear = this.db.prepare(`
        INSERT INTO vehicle_gear (vehicle_id, name, quantity, status, sort_order)
        VALUES (?, ?, ?, '', ?)
      `);
      gear.forEach((g, idx) => {
        insertGear.run(vehicleId, g.name, g.quantity, idx);
      });

      const fixed = defaultFixedEquipmentForType(type, qrCode);
      const insertFixed = this.db.prepare(`
        INSERT INTO vehicle_fixed_equipment (
          vehicle_id, name, asset_code, quantity, unit, condition, note, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      fixed.forEach((f, idx) => {
        insertFixed.run(
          vehicleId,
          f.name,
          f.assetCode,
          f.quantity,
          f.unit,
          f.condition,
          f.note,
          idx
        );
      });

      return vehicleId;
    });

    const created = this.getVehicleById(newId);
    if (!created) throw new Error('Không thể đọc phương tiện vừa tạo.');
    return created;
  }

  public updateVehicle(
    id: number,
    patch: {
      plate?: string;
      type?: string;
      station?: string;
      status?: VehicleStatus;
      waterLevel?: number;
      waterCapacity?: number;
      fuelCapacity?: number;
      nextMaintenance?: string;
      nextRegistration?: string;
    }
  ): VehicleRecord | null {
    const existing = this.getVehicleById(id);
    if (!existing) return null;

    const plate =
      patch.plate !== undefined ? patch.plate.trim().slice(0, 40) || existing.plate : existing.plate;
    if (plate.toUpperCase() !== existing.plate.toUpperCase()) {
      const dup = this.db
        .prepare('SELECT id FROM vehicles WHERE UPPER(TRIM(plate)) = UPPER(?) AND id != ?')
        .get(plate, id) as { id: number } | undefined;
      if (dup) {
        throw new Error(`Biển số / số hiệu "${plate}" đã thuộc về phương tiện khác.`);
      }
    }
    const type =
      patch.type !== undefined ? patch.type.trim().slice(0, 80) || existing.type : existing.type;
    const station =
      patch.station !== undefined
        ? patch.station.trim().slice(0, 120) || existing.station
        : existing.station;
    const status =
      patch.status !== undefined && VALID_VEHICLE_STATUSES.has(patch.status)
        ? patch.status
        : existing.status;
    const waterCapacity =
      patch.waterCapacity !== undefined
        ? Math.max(0, Math.round(Number(patch.waterCapacity) || 0))
        : existing.waterCapacity;
    const rawWater =
      patch.waterLevel !== undefined ? Number(patch.waterLevel) : existing.waterLevel;
    const waterLevel = Math.min(waterCapacity, Math.max(0, Math.round(rawWater || 0)));
    const fuelCapacity =
      patch.fuelCapacity !== undefined
        ? Math.max(1, Math.round(Number(patch.fuelCapacity) || existing.fuelCapacity))
        : existing.fuelCapacity;
    const fuelLevel = Math.min(fuelCapacity, existing.fuelLevel);
    const nextMaintenance =
      patch.nextMaintenance !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(patch.nextMaintenance)
        ? patch.nextMaintenance
        : existing.nextMaintenance;
    const nextRegistration =
      patch.nextRegistration !== undefined
        ? /^\d{4}-\d{2}-\d{2}$/.test(patch.nextRegistration.trim())
          ? patch.nextRegistration.trim()
          : ''
        : existing.nextRegistration;

    this.db
      .prepare(`
        UPDATE vehicles
        SET plate = ?, type = ?, station = ?, status = ?,
            water_capacity = ?, water_level = ?, fuel_capacity = ?, fuel_level = ?,
            next_maintenance = ?, next_registration = ?, updated_at = datetime('now')
        WHERE id = ?
      `)
      .run(
        plate,
        type,
        station,
        status,
        waterCapacity,
        waterLevel,
        fuelCapacity,
        fuelLevel,
        nextMaintenance,
        nextRegistration,
        id
      );

    return this.getVehicleById(id);
  }

  public completeMaintenance(
    id: number,
    note = 'Hoàn thành bảo dưỡng định kỳ',
    customNextDate?: string
  ): VehicleRecord | null {
    const existing = this.getVehicleById(id);
    if (!existing) return null;

    const today = addDaysIso(0);
    const nextDue =
      customNextDate && /^\d{4}-\d{2}-\d{2}$/.test(customNextDate)
        ? customNextDate
        : addDaysIso(90);
    const nextStatus: VehicleStatus =
      existing.status === 'Bảo dưỡng' ? 'Sẵn sàng' : existing.status;

    this.runInTransaction(() => {
      this.db
        .prepare(`
          UPDATE vehicles
          SET next_maintenance = ?, status = ?, updated_at = datetime('now')
          WHERE id = ?
        `)
        .run(nextDue, nextStatus, id);

      this.db
        .prepare(`
          INSERT INTO maintenance_logs (vehicle_id, log_type, performed_date, next_due_date, note)
          VALUES (?, 'maintenance', ?, ?, ?)
        `)
        .run(id, today, nextDue, note.trim().slice(0, 240));
    });

    return this.getVehicleById(id);
  }

  public completeRegistration(
    id: number,
    note = 'Gia hạn đăng kiểm phương tiện',
    customNextDate?: string
  ): VehicleRecord | null {
    const existing = this.getVehicleById(id);
    if (!existing) return null;

    const today = addDaysIso(0);
    const nextDue =
      customNextDate && /^\d{4}-\d{2}-\d{2}$/.test(customNextDate)
        ? customNextDate
        : addDaysIso(180);

    this.runInTransaction(() => {
      this.db
        .prepare(`
          UPDATE vehicles
          SET next_registration = ?, updated_at = datetime('now')
          WHERE id = ?
        `)
        .run(nextDue, id);

      this.db
        .prepare(`
          INSERT INTO maintenance_logs (vehicle_id, log_type, performed_date, next_due_date, note)
          VALUES (?, 'registration', ?, ?, ?)
        `)
        .run(id, today, nextDue, note.trim().slice(0, 240));
    });

    return this.getVehicleById(id);
  }

  public deleteVehicle(id: number): boolean {
    const res = this.db.prepare('DELETE FROM vehicles WHERE id = ?').run(id);
    return Number(res.changes) > 0;
  }

  public addFuelLog(
    id: number,
    input: { liters?: number; date?: string; fillFull?: boolean; note?: string }
  ): { vehicle: VehicleRecord; addedLiters: number; capped: boolean } {
    return this.runInTransaction(() => {
      const existing = this.getVehicleById(id);
      if (!existing) {
        throw new Error('NOT_FOUND');
      }

      const room = round1(existing.fuelCapacity - existing.fuelLevel);
      if (room <= 0) {
        throw new Error('Bình nhiên liệu đã đầy.');
      }

      let added = 0;
      let capped = false;
      if (input.fillFull) {
        added = room;
      } else {
        const requested = Number(input.liters);
        if (!Number.isFinite(requested) || requested <= 0) {
          throw new Error('Hãy nhập số lít lớn hơn 0.');
        }
        if (requested > room) {
          added = room;
          capped = true;
        } else {
          added = round1(requested);
        }
      }

      const logDate =
        input.date && /^\d{4}-\d{2}-\d{2}$/.test(input.date) ? input.date : addDaysIso(0);
      const nextFuel = round1(Math.min(existing.fuelCapacity, existing.fuelLevel + added));
      const note = (input.note || (input.fillFull ? 'Đổ đầy bình' : 'Bổ sung nhiên liệu'))
        .trim()
        .slice(0, 200);

      this.db
        .prepare("UPDATE vehicles SET fuel_level = ?, updated_at = datetime('now') WHERE id = ?")
        .run(nextFuel, id);

      this.db
        .prepare('INSERT INTO fuel_logs (vehicle_id, log_date, liters, note) VALUES (?, ?, ?, ?)')
        .run(id, logDate, added, note);

      const updated = this.getVehicleById(id)!;
      return { vehicle: updated, addedLiters: added, capped };
    });
  }

  public saveGearInspection(
    id: number,
    items: GearItem[],
    commitInspection: boolean
  ): VehicleRecord | null {
    return this.runInTransaction(() => {
      const existing = this.getVehicleById(id);
      if (!existing) return null;

      this.db.prepare('DELETE FROM vehicle_gear WHERE vehicle_id = ?').run(id);

      const insertGear = this.db.prepare(`
        INSERT INTO vehicle_gear (vehicle_id, name, quantity, status, sort_order)
        VALUES (?, ?, ?, ?, ?)
      `);

      const sanitized: GearItem[] = items
        .map((it) => ({
          name: String(it.name || '').trim().slice(0, 140),
          quantity: Math.max(0, Math.round(Number(it.quantity) || 0)),
          status: VALID_GEAR_STATUSES.has(it.status) ? it.status : ('' as GearStatus),
        }))
        .filter((it) => it.name.length > 0);

      sanitized.forEach((g, idx) => {
        insertGear.run(id, g.name, g.quantity, g.status, idx);
      });

      if (commitInspection) {
        const checkedDate = addDaysIso(0);
        const total = sanitized.length;
        const okCount = sanitized.filter((g) => g.status === 'ok').length;
        const badCount = sanitized.filter(
          (g) => g.status === 'thieu' || g.status === 'hong'
        ).length;

        this.db
          .prepare(`
            UPDATE vehicles
            SET last_check_date = ?, last_check_ok = ?, last_check_total = ?,
                last_check_bad = ?, updated_at = datetime('now')
            WHERE id = ?
          `)
          .run(checkedDate, okCount, total, badCount, id);

        this.db
          .prepare(`
            INSERT INTO inspection_logs (vehicle_id, checked_date, ok_count, total_count, bad_count)
            VALUES (?, ?, ?, ?, ?)
          `)
          .run(id, checkedDate, okCount, total, badCount);
      } else {
        this.db
          .prepare("UPDATE vehicles SET updated_at = datetime('now') WHERE id = ?")
          .run(id);
      }

      return this.getVehicleById(id);
    });
  }

  public saveFixedEquipment(
    id: number,
    items: FixedEquipmentItem[]
  ): VehicleRecord | null {
    return this.runInTransaction(() => {
      const existing = this.getVehicleById(id);
      if (!existing) return null;

      this.db.prepare('DELETE FROM vehicle_fixed_equipment WHERE vehicle_id = ?').run(id);

      const insertFixed = this.db.prepare(`
        INSERT INTO vehicle_fixed_equipment (
          vehicle_id, name, asset_code, quantity, unit, condition, note, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const sanitized = items
        .map((it) => ({
          name: String(it.name || '').trim().slice(0, 140),
          assetCode: String(it.assetCode || '').trim().slice(0, 60),
          quantity: Math.max(1, Math.round(Number(it.quantity) || 1)),
          unit: String(it.unit || 'Bộ').trim().slice(0, 30) || 'Bộ',
          condition: VALID_FIXED_CONDITIONS.has(it.condition)
            ? it.condition
            : ('Hoạt động tốt' as FixedEquipmentCondition),
          note: String(it.note || '').trim().slice(0, 200),
        }))
        .filter((it) => it.name.length > 0);

      sanitized.forEach((f, idx) => {
        insertFixed.run(
          id,
          f.name,
          f.assetCode || `${existing.qrCode}-CD-${String(idx + 1).padStart(2, '0')}`,
          f.quantity,
          f.unit,
          f.condition,
          f.note,
          idx
        );
      });

      this.db
        .prepare("UPDATE vehicles SET updated_at = datetime('now') WHERE id = ?")
        .run(id);

      return this.getVehicleById(id);
    });
  }

  public getDatabaseOverview(): DatabaseOverview {
    const tableDefs: { name: string; label: string }[] = [
      { name: 'vehicles', label: 'Phương tiện (vehicles)' },
      { name: 'vehicle_fixed_equipment', label: 'Thiết bị cấp phát cố định (vehicle_fixed_equipment)' },
      { name: 'vehicle_gear', label: 'Trang thiết bị kiểm tra (vehicle_gear)' },
      { name: 'fuel_logs', label: 'Nhật ký nhiên liệu (fuel_logs)' },
      { name: 'inspection_logs', label: 'Lịch sử kiểm tra (inspection_logs)' },
      { name: 'maintenance_logs', label: 'Đăng kiểm & Bảo dưỡng (maintenance_logs)' },
    ];

    const tables: TableSchemaSummary[] = tableDefs.map((t) => {
      const cntRow = this.db.prepare(`SELECT COUNT(*) AS cnt FROM ${t.name}`).get() as {
        cnt: number;
      };
      const cols = this.db.prepare(`PRAGMA table_info(${t.name})`).all() as {
        name: string;
        type: string;
        notnull: number;
        pk: number;
      }[];
      return {
        name: t.name,
        label: t.label,
        rowCount: cntRow.cnt,
        columns: cols.map((c) => ({
          name: c.name,
          type: c.type || 'TEXT',
          nullable: c.notnull === 0,
          pk: c.pk === 1,
        })),
      };
    });

    const recentFuelLogs = (
      this.db
        .prepare(`
          SELECT f.id, f.vehicle_id, v.plate, v.type AS vehicle_type,
                 f.log_date, f.liters, f.note, f.created_at
          FROM fuel_logs f
          JOIN vehicles v ON v.id = f.vehicle_id
          ORDER BY f.log_date DESC, f.id DESC
          LIMIT 30
        `)
        .all() as {
        id: number;
        vehicle_id: number;
        plate: string;
        vehicle_type: string;
        log_date: string;
        liters: number;
        note: string;
        created_at: string;
      }[]
    ).map(
      (r): FuelLogItem => ({
        id: r.id,
        vehicleId: r.vehicle_id,
        plate: r.plate,
        vehicleType: r.vehicle_type,
        date: r.log_date,
        liters: r.liters,
        note: r.note,
        createdAt: r.created_at,
      })
    );

    const recentInspections = (
      this.db
        .prepare(`
          SELECT i.id, i.vehicle_id, v.plate, v.type AS vehicle_type,
                 i.checked_date, i.ok_count, i.total_count, i.bad_count, i.created_at
          FROM inspection_logs i
          JOIN vehicles v ON v.id = i.vehicle_id
          ORDER BY i.id DESC
          LIMIT 30
        `)
        .all() as {
        id: number;
        vehicle_id: number;
        plate: string;
        vehicle_type: string;
        checked_date: string;
        ok_count: number;
        total_count: number;
        bad_count: number;
        created_at: string;
      }[]
    ).map(
      (r): InspectionLogItem => ({
        id: r.id,
        vehicleId: r.vehicle_id,
        plate: r.plate,
        vehicleType: r.vehicle_type,
        checkedDate: r.checked_date,
        okCount: r.ok_count,
        totalCount: r.total_count,
        badCount: r.bad_count,
        createdAt: r.created_at,
      })
    );

    const recentMaintenances = (
      this.db
        .prepare(`
          SELECT m.id, m.vehicle_id, v.plate, v.type AS vehicle_type,
                 m.log_type, m.performed_date, m.next_due_date, m.note, m.created_at
          FROM maintenance_logs m
          JOIN vehicles v ON v.id = m.vehicle_id
          ORDER BY m.id DESC
          LIMIT 30
        `)
        .all() as {
        id: number;
        vehicle_id: number;
        plate: string;
        vehicle_type: string;
        log_type: string;
        performed_date: string;
        next_due_date: string;
        note: string;
        created_at: string;
      }[]
    ).map(
      (r): MaintenanceLogItem => ({
        id: r.id,
        vehicleId: r.vehicle_id,
        plate: r.plate,
        vehicleType: r.vehicle_type,
        logType: r.log_type === 'registration' ? 'registration' : 'maintenance',
        performedDate: r.performed_date,
        nextDueDate: r.next_due_date,
        note: r.note,
        createdAt: r.created_at,
      })
    );

    try {
      this.db.exec('PRAGMA wal_checkpoint(PASSIVE);');
    } catch {
      // Ignore busy checkpoint
    }

    let fileSizeBytes = 0;
    try {
      fileSizeBytes = fs.statSync(this.dbFilePath).size;
      const walPath = `${this.dbFilePath}-wal`;
      if (fs.existsSync(walPath)) {
        fileSizeBytes += fs.statSync(walPath).size;
      }
    } catch {
      fileSizeBytes = 0;
    }

    return {
      engine: 'SQLite 3 (WAL · Foreign Keys ON)',
      filePath: '.data/pccc_fleet.db',
      fileSizeBytes,
      tables,
      recentFuelLogs,
      recentInspections,
      recentMaintenances,
    };
  }

  public exportSnapshot() {
    return {
      exportedAt: new Date().toISOString(),
      schemaVersion: 4,
      unit: UNIT_NAME,
      vehicles: this.listVehicles(),
      overview: this.getDatabaseOverview(),
    };
  }

  public importRecords(rawPayload: unknown, replaceExisting = false): number {
    let rawList: Record<string, unknown>[] = [];
    if (Array.isArray(rawPayload)) {
      rawList = rawPayload.filter((x) => x && typeof x === 'object') as Record<string, unknown>[];
    } else if (
      rawPayload &&
      typeof rawPayload === 'object' &&
      Array.isArray((rawPayload as Record<string, unknown>).vehicles)
    ) {
      rawList = (rawPayload as Record<string, unknown>).vehicles as Record<string, unknown>[];
    } else {
      throw new Error('Định dạng JSON không hợp lệ. Cần mảng phương tiện hoặc tệp sao lưu hợp lệ.');
    }

    const validList = rawList.filter((item) => String(item.plate || '').trim().length > 0);
    if (validList.length === 0) {
      throw new Error('Tệp nhập không chứa phương tiện hợp lệ nào (thiếu biển số / số hiệu).');
    }

    return this.runInTransaction(() => {
      if (replaceExisting) {
        this.db.exec('DELETE FROM vehicles');
      }

      const maxPriRow = this.db
        .prepare('SELECT COALESCE(MAX(sort_priority), 0) AS max_pri FROM vehicles')
        .get() as { max_pri: number };
      let pri = maxPriRow?.max_pri ?? 0;

      const insertVehicle = this.db.prepare(`
        INSERT INTO vehicles (
          qr_code, plate, type, station, water_capacity, water_level,
          fuel_capacity, fuel_level, status, next_maintenance, next_registration,
          last_check_date, last_check_ok, last_check_total, last_check_bad, sort_priority
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const insertGear = this.db.prepare(`
        INSERT INTO vehicle_gear (vehicle_id, name, quantity, status, sort_order)
        VALUES (?, ?, ?, ?, ?)
      `);
      const insertFixed = this.db.prepare(`
        INSERT INTO vehicle_fixed_equipment (
          vehicle_id, name, asset_code, quantity, unit, condition, note, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const insertFuel = this.db.prepare(`
        INSERT INTO fuel_logs (vehicle_id, log_date, liters, note)
        VALUES (?, ?, ?, ?)
      `);
      const qrExistsStmt = this.db.prepare('SELECT 1 FROM vehicles WHERE UPPER(qr_code) = UPPER(?)');

      let importedCount = 0;

      for (const item of validList) {
        const plate = String(item.plate || '').trim().slice(0, 40);
        const type = String(item.type || 'Xe chữa cháy').trim().slice(0, 80);
        const station = String(item.station || UNIT_NAME).trim().slice(0, 120);
        if (!plate) continue;

        const rawQr = typeof item.qrCode === 'string' ? item.qrCode.trim().slice(0, 40) : '';
        const qrCode =
          rawQr && !qrExistsStmt.get(rawQr)
            ? rawQr.toUpperCase()
            : this.createUniqueQrCode();

        const waterCap = Math.max(
          0,
          Math.round(Number(item.waterCapacity ?? item.cap ?? 0) || 0)
        );
        const waterLevel = Math.min(
          waterCap,
          Math.max(0, Math.round(Number(item.waterLevel ?? item.water ?? waterCap) || 0))
        );
        const fuelCap = Math.max(
          1,
          Math.round(
            Number(item.fuelCapacity ?? item.fuelCap ?? DEFAULT_FUEL_CAPACITY_BY_TYPE[type] ?? 200)
          )
        );
        const fuelLevel = Math.min(
          fuelCap,
          Math.max(0, round1(Number(item.fuelLevel ?? item.fuelL ?? fuelCap) || 0))
        );
        const rawStatus = String(item.status || 'Sẵn sàng') as VehicleStatus;
        const status: VehicleStatus = VALID_VEHICLE_STATUSES.has(rawStatus)
          ? rawStatus
          : 'Sẵn sàng';
        const nextDate = String(item.nextMaintenance ?? item.next ?? addDaysIso(90));
        const validNext = /^\d{4}-\d{2}-\d{2}$/.test(nextDate) ? nextDate : addDaysIso(90);

        const rawReg = typeof item.nextRegistration === 'string' ? item.nextRegistration.trim() : '';
        const validReg = /^\d{4}-\d{2}-\d{2}$/.test(rawReg) ? rawReg : '';

        const chk = (item.lastCheck ?? item.chk ?? null) as Record<string, unknown> | null;
        const chkDate =
          chk && typeof (chk.date ?? chk.d) === 'string' ? String(chk.date ?? chk.d) : null;
        const chkOk = chk ? Number(chk.ok ?? 0) : null;
        const chkTotal = chk ? Number(chk.total ?? 0) : null;
        const chkBad = chk ? Number(chk.bad ?? 0) : null;

        pri += 1;
        const res = insertVehicle.run(
          qrCode,
          plate,
          type,
          station,
          waterCap,
          waterLevel,
          fuelCap,
          fuelLevel,
          status,
          validNext,
          validReg,
          chkDate,
          chkOk,
          chkTotal,
          chkBad,
          pri
        );
        const vehicleId = Number(res.lastInsertRowid);

        const rawGear = Array.isArray(item.gear) ? item.gear : [];
        if (rawGear.length > 0) {
          rawGear.forEach((g, idx) => {
            const gRec = g as Record<string, unknown>;
            const gName = String(gRec.name ?? gRec.n ?? '').trim().slice(0, 140);
            if (!gName) return;
            const gQty = Math.max(0, Math.round(Number(gRec.quantity ?? gRec.q ?? 0) || 0));
            const gStatusRaw = String(gRec.status ?? gRec.s ?? '') as GearStatus;
            const gStatus = VALID_GEAR_STATUSES.has(gStatusRaw) ? gStatusRaw : '';
            insertGear.run(vehicleId, gName, gQty, gStatus, idx);
          });
        } else {
          defaultGearForType(type).forEach((g, idx) => {
            insertGear.run(vehicleId, g.name, g.quantity, g.status, idx);
          });
        }

        const rawFixed = Array.isArray(item.fixedEquipment) ? item.fixedEquipment : [];
        if (rawFixed.length > 0) {
          rawFixed.forEach((f, idx) => {
            const fRec = f as Record<string, unknown>;
            const fName = String(fRec.name ?? '').trim().slice(0, 140);
            if (!fName) return;
            const fCode = String(fRec.assetCode ?? '').trim().slice(0, 60);
            const fQty = Math.max(1, Math.round(Number(fRec.quantity ?? 1) || 1));
            const fUnit = String(fRec.unit ?? 'Bộ').trim().slice(0, 30) || 'Bộ';
            const fCondRaw = String(fRec.condition ?? 'Hoạt động tốt') as FixedEquipmentCondition;
            const fCond = VALID_FIXED_CONDITIONS.has(fCondRaw) ? fCondRaw : 'Hoạt động tốt';
            const fNote = String(fRec.note ?? '').trim().slice(0, 200);
            insertFixed.run(vehicleId, fName, fCode, fQty, fUnit, fCond, fNote, idx);
          });
        } else {
          defaultFixedEquipmentForType(type, qrCode).forEach((f, idx) => {
            insertFixed.run(
              vehicleId,
              f.name,
              f.assetCode,
              f.quantity,
              f.unit,
              f.condition,
              f.note,
              idx
            );
          });
        }

        const rawFuel = Array.isArray(item.fuelLog) ? item.fuelLog : [];
        rawFuel.forEach((f) => {
          const fRec = f as Record<string, unknown>;
          const fDate = String(fRec.date ?? fRec.d ?? addDaysIso(0));
          const fLiters = round1(Number(fRec.liters ?? fRec.l ?? 0) || 0);
          const fNote = String(fRec.note ?? 'Nhập từ dữ liệu sao lưu').slice(0, 200);
          if (fLiters > 0 && /^\d{4}-\d{2}-\d{2}$/.test(fDate)) {
            insertFuel.run(vehicleId, fDate, fLiters, fNote);
          }
        });

        importedCount += 1;
      }

      this.db
        .prepare("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('seeded_kv10_v2', '1')")
        .run();

      return importedCount;
    });
  }

  public getCustomPublicUrl(): string {
    const row = this.db
      .prepare("SELECT value FROM app_meta WHERE key = 'custom_public_url'")
      .get() as { value: string } | undefined;
    return row?.value?.trim() || '';
  }

  public setCustomPublicUrl(rawUrl: string): string {
    const trimmed = rawUrl.trim().replace(/\/+$/, '');
    if (!trimmed) {
      this.db.prepare("DELETE FROM app_meta WHERE key = 'custom_public_url'").run();
      return '';
    }
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      throw new Error('Địa chỉ trang web không hợp lệ (phải bắt đầu bằng http:// hoặc https://).');
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('Chỉ hỗ trợ địa chỉ http:// hoặc https://.');
    }
    const cleanOrigin = `${parsed.protocol}//${parsed.host}${parsed.pathname === '/' ? '' : parsed.pathname}`.replace(
      /\/+$/,
      ''
    );
    this.db
      .prepare("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('custom_public_url', ?)")
      .run(cleanOrigin);
    return cleanOrigin;
  }
}
