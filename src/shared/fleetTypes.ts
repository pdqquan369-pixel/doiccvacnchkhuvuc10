export type VehicleStatus =
  | 'Sẵn sàng'
  | 'Đang làm nhiệm vụ'
  | 'Bảo dưỡng'
  | 'Hỏng hóc';

export type GearStatus = '' | 'ok' | 'thieu' | 'hong';

export type FixedEquipmentCondition = 'Hoạt động tốt' | 'Cần hiệu chỉnh' | 'Hư hỏng';

export interface GearItem {
  id?: number;
  name: string;
  quantity: number;
  status: GearStatus;
}

export interface FixedEquipmentItem {
  id?: number;
  name: string;
  assetCode: string;
  quantity: number;
  unit: string;
  condition: FixedEquipmentCondition;
  note: string;
}

export interface FuelLogItem {
  id?: number;
  vehicleId?: number;
  plate?: string;
  vehicleType?: string;
  date: string;
  liters: number;
  note?: string;
  createdAt?: string;
}

export interface InspectionSummary {
  date: string;
  ok: number;
  total: number;
  bad: number;
}

export interface InspectionLogItem {
  id: number;
  vehicleId: number;
  plate: string;
  vehicleType: string;
  checkedDate: string;
  okCount: number;
  totalCount: number;
  badCount: number;
  createdAt: string;
}

export interface MaintenanceLogItem {
  id: number;
  vehicleId: number;
  plate: string;
  vehicleType: string;
  logType: 'maintenance' | 'registration';
  performedDate: string;
  nextDueDate: string;
  note: string;
  createdAt: string;
}

export const UNIT_NAME = 'Đội PCCC & CNCH Khu vực số 10';

export interface VehicleRecord {
  id: number;
  qrCode: string;
  plate: string;
  type: string;
  station: string;
  waterCapacity: number;
  waterLevel: number;
  fuelCapacity: number;
  fuelLevel: number;
  status: VehicleStatus;
  nextMaintenance: string;
  nextRegistration: string;
  lastCheck: InspectionSummary | null;
  gear: GearItem[];
  fixedEquipment: FixedEquipmentItem[];
  fuelLog: FuelLogItem[];
  createdAt: string;
  updatedAt: string;
}

export interface TableSchemaSummary {
  name: string;
  label: string;
  rowCount: number;
  columns: {
    name: string;
    type: string;
    nullable: boolean;
    pk: boolean;
  }[];
}

export interface DatabaseOverview {
  engine: string;
  filePath: string;
  fileSizeBytes: number;
  tables: TableSchemaSummary[];
  recentFuelLogs: FuelLogItem[];
  recentInspections: InspectionLogItem[];
  recentMaintenances: MaintenanceLogItem[];
}

export const VEHICLE_STATUSES: VehicleStatus[] = [
  'Sẵn sàng',
  'Đang làm nhiệm vụ',
  'Bảo dưỡng',
  'Hỏng hóc',
];

export const FIXED_EQUIPMENT_CONDITIONS: FixedEquipmentCondition[] = [
  'Hoạt động tốt',
  'Cần hiệu chỉnh',
  'Hư hỏng',
];

export const VEHICLE_GROUPS: { label: string; types: string[] }[] = [
  {
    label: 'Xe chuyên dụng',
    types: [
      'Xe chữa cháy',
      'Xe cứu nạn cứu hộ',
      'Xe thang',
      'Xe trạm bơm',
      'Xe cung cấp chất khí chữa cháy',
      'Xe chở và nạp bình khí thở',
      'Xe hút khói',
    ],
  },
  {
    label: 'Phương tiện đường thủy',
    types: [
      'Tàu chữa cháy',
      'Xuồng chữa cháy',
      'Ca nô chữa cháy',
      'Cấu trúc nổi chữa cháy có động cơ',
    ],
  },
  {
    label: 'Máy bay và mô tô',
    types: ['Máy bay chữa cháy', 'Mô tô chữa cháy'],
  },
  {
    label: 'Máy bơm',
    types: ['Máy bơm chữa cháy'],
  },
];

const WATER_VESSEL_GEAR: [string, number][] = [
  ['Vòi chữa cháy', 6],
  ['Lăng chữa cháy', 3],
  ['Đầu nối', 6],
  ['Chất tạo bọt (lít)', 200],
  ['Bình chữa cháy xách tay', 4],
  ['Phao cứu sinh', 6],
  ['Đèn chiếu sáng sự cố', 2],
];

export const DEFAULT_GEAR_BY_TYPE: Record<string, [string, number][]> = {
  'Xe chữa cháy': [
    ['Vòi chữa cháy', 8],
    ['Ống hút chữa cháy', 3],
    ['Lăng chữa cháy', 4],
    ['Đầu nối', 8],
    ['Ba chạc', 1],
    ['Hai chạc', 1],
    ['Bình chữa cháy xách tay', 2],
    ['Chất tạo bọt (lít)', 200],
    ['Dụng cụ phá dỡ đa năng', 1],
    ['Trang phục bảo vệ chuyên dùng', 6],
    ['Đèn chiếu sáng sự cố', 2],
  ],
  'Xe cứu nạn cứu hộ': [
    ['Kìm cộng lực', 1],
    ['Cưa', 2],
    ['Búa', 2],
    ['Rìu', 2],
    ['Xà beng', 3],
    ['Dụng cụ phá dỡ đa năng', 1],
    ['Thang cứu người', 1],
    ['Ống tụt cứu người', 1],
    ['Thiết bị dò tìm người bị nạn', 1],
    ['Trang phục bảo vệ chuyên dùng', 6],
    ['Đèn chiếu sáng sự cố', 3],
  ],
  'Xe thang': [
    ['Thang cứu người', 1],
    ['Ống tụt cứu người', 1],
    ['Vòi chữa cháy', 4],
    ['Lăng chữa cháy', 2],
    ['Trang phục bảo vệ chuyên dùng', 4],
    ['Đèn chiếu sáng sự cố', 2],
  ],
  'Xe trạm bơm': [
    ['Máy bơm chữa cháy', 1],
    ['Ống hút chữa cháy', 6],
    ['Vòi chữa cháy', 12],
    ['Ba chạc', 2],
    ['Hai chạc', 2],
    ['Đầu nối', 10],
  ],
  'Xe cung cấp chất khí chữa cháy': [
    ['Chai chứa khí chữa cháy', 10],
    ['Khí chữa cháy (kg)', 200],
    ['Bột chữa cháy (kg)', 100],
    ['Bình chữa cháy CO2', 4],
    ['Trang phục bảo vệ chuyên dùng', 3],
  ],
  'Xe chở và nạp bình khí thở': [
    ['Bình khí thở', 20],
    ['Thiết bị nạp khí', 1],
    ['Mặt nạ thở', 10],
    ['Trang phục bảo vệ chuyên dùng', 4],
  ],
  'Xe hút khói': [
    ['Quạt hút khói', 1],
    ['Ống dẫn khói', 6],
    ['Đèn chiếu sáng sự cố', 2],
    ['Trang phục bảo vệ chuyên dùng', 3],
  ],
  'Tàu chữa cháy': WATER_VESSEL_GEAR,
  'Xuồng chữa cháy': WATER_VESSEL_GEAR,
  'Ca nô chữa cháy': WATER_VESSEL_GEAR,
  'Cấu trúc nổi chữa cháy có động cơ': WATER_VESSEL_GEAR,
  'Máy bay chữa cháy': [
    ['Chất chữa cháy gốc nước (lít)', 3000],
    ['Bình chữa cháy xách tay', 2],
    ['Trang phục bảo vệ chuyên dùng', 2],
  ],
  'Mô tô chữa cháy': [
    ['Bình chữa cháy xách tay', 2],
    ['Lăng chữa cháy mini', 1],
    ['Đèn chiếu sáng sự cố', 1],
    ['Trang phục bảo vệ chuyên dùng', 1],
  ],
  'Máy bơm chữa cháy': [
    ['Ống hút chữa cháy', 2],
    ['Vòi chữa cháy', 4],
    ['Đầu nối', 4],
    ['Nhiên liệu dự phòng (lít)', 20],
  ],
};

// Fixed onboard allocated equipment per vehicle type (Name, Quantity, Unit)
export const DEFAULT_FIXED_EQUIPMENT_BY_TYPE: Record<string, [string, number, string][]> = {
  'Xe chữa cháy': [
    ['Bơm chữa cháy ly tâm gắn xe', 1, 'Hệ thống'],
    ['Hệ thống trộn bọt Foam tự động', 1, 'Bộ'],
    ['Lăng giá nóc xe', 1, 'Bộ'],
    ['Cuộn vòi cao áp rulo cố định', 1, 'Cuộn'],
    ['Bộ đàm liên lạc gắn cabin', 1, 'Bộ'],
    ['Thiết bị định vị GPS hành trình', 1, 'Bộ'],
  ],
  'Xe cứu nạn cứu hộ': [
    ['Tời kéo thủy lực gắn đầu xe', 1, 'Bộ'],
    ['Cần cẩu gập chuyên dùng', 1, 'Hệ thống'],
    ['Cột đèn chiếu sáng nâng hạ khí nén', 1, 'Bộ'],
    ['Máy phát điện lắp cố định trên xe', 1, 'Máy'],
    ['Bộ đàm liên lạc gắn cabin', 1, 'Bộ'],
    ['Thiết bị định vị GPS hành trình', 1, 'Bộ'],
  ],
  'Xe thang': [
    ['Hệ thống thang nâng thủy lực tầm cao', 1, 'Hệ thống'],
    ['Giỏ cứu nạn tích hợp đầu phun', 1, 'Bộ'],
    ['Bộ 4 chân chống cân bằng thủy lực', 1, 'Bộ'],
    ['Đường ống dẫn nước dọc thang', 1, 'Hệ thống'],
    ['Bộ đàm liên lạc giỏ thang - cabin', 2, 'Bộ'],
  ],
  'Xe trạm bơm': [
    ['Cụm bơm chữa cháy lưu lượng lớn gắn xe', 1, 'Hệ thống'],
    ['Tủ điều khiển áp suất & van phân phối', 1, 'Bộ'],
    ['Bộ đàm liên lạc gắn cabin', 1, 'Bộ'],
  ],
  'Xe cung cấp chất khí chữa cháy': [
    ['Giàn bình nén khí chữa cháy cố định', 1, 'Hệ thống'],
    ['Hệ thống van điều áp & ống dẫn cao áp', 1, 'Bộ'],
    ['Bộ đàm liên lạc gắn cabin', 1, 'Bộ'],
  ],
  'Xe chở và nạp bình khí thở': [
    ['Máy nén khí thở cao áp 300 bar gắn xe', 1, 'Máy'],
    ['Khoang nạp chống nổ an toàn', 1, 'Bộ'],
    ['Giàn lọc tách ẩm không khí thở', 1, 'Bộ'],
    ['Bộ đàm liên lạc gắn cabin', 1, 'Bộ'],
  ],
  'Xe hút khói': [
    ['Quạt thổi/hút khói công suất lớn gắn thùng xe', 1, 'Hệ thống'],
    ['Cơ cấu nâng xoay hướng quạt thủy lực', 1, 'Bộ'],
    ['Máy phát điện dẫn động cố định', 1, 'Máy'],
  ],
  'Mô tô chữa cháy': [
    ['Bơm chữa cháy mini gắn khung xe', 1, 'Bộ'],
    ['Bình chứa chất chữa cháy cố định 2x25L', 1, 'Hệ thống'],
    ['Còi ưu tiên & đèn cảnh báo', 1, 'Bộ'],
  ],
  'Máy bơm chữa cháy': [
    ['Khung bảo vệ thép & tay khiêng cố định', 1, 'Bộ'],
    ['Đồng hồ đo áp suất đầu đẩy & chân không', 2, 'Cái'],
    ['Đèn chiếu sáng làm việc gắn khung', 1, 'Cái'],
  ],
};

export const DEFAULT_FUEL_CAPACITY_BY_TYPE: Record<string, number> = {
  'Xe chữa cháy': 200,
  'Xe cứu nạn cứu hộ': 120,
  'Xe thang': 200,
  'Xe trạm bơm': 150,
  'Xe cung cấp chất khí chữa cháy': 150,
  'Xe chở và nạp bình khí thở': 120,
  'Xe hút khói': 120,
  'Tàu chữa cháy': 1000,
  'Xuồng chữa cháy': 100,
  'Ca nô chữa cháy': 150,
  'Cấu trúc nổi chữa cháy có động cơ': 800,
  'Máy bay chữa cháy': 3000,
  'Mô tô chữa cháy': 15,
  'Máy bơm chữa cháy': 20,
};

export function defaultGearForType(type: string): GearItem[] {
  const list = DEFAULT_GEAR_BY_TYPE[type] || DEFAULT_GEAR_BY_TYPE['Xe chữa cháy'];
  return list.map(([name, quantity]) => ({ name, quantity, status: '' }));
}

export function defaultFixedEquipmentForType(
  type: string,
  qrPrefix: string
): FixedEquipmentItem[] {
  const list =
    DEFAULT_FIXED_EQUIPMENT_BY_TYPE[type] || DEFAULT_FIXED_EQUIPMENT_BY_TYPE['Xe chữa cháy'];
  return list.map(([name, quantity, unit], idx) => ({
    name,
    assetCode: `${qrPrefix}-CD-${String(idx + 1).padStart(2, '0')}`,
    quantity,
    unit,
    condition: 'Hoạt động tốt',
    note: '',
  }));
}
