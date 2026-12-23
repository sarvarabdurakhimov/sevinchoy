export type Role = "director" | "accountant" | "cook" | "teacher";
export type Access = "r" | "rw";
export type Module = "children" | "attendance" | "staff" | "payroll" | "finance" | "kitchen" | "dishes" | "menu" | "users" | "settings" | "audit" | "schedule" | "album" | "requests" | "stats";

export interface Me {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  full_name: string;
  phone: string;
  role: Role;
  role_display: string;
  permissions: Partial<Record<Module, Access>>;
}

export interface User {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  full_name: string;
  phone: string;
  role: Role;
  role_display: string;
  is_active: boolean;
  locked: boolean;
}

export interface Child {
  id: number;
  first_name: string;
  last_name: string;
  full_name: string;
  birth_date: string;
  gender: "m" | "f";
  gender_display: string;
  parent_name: string;
  phone: string;
  address: string;
  monthly_fee: number;
  joined_date: string;
  left_date: string | null;
  left_reason: string;
  is_active: boolean;
  note: string;
  allergies: string;
  health_notes: string;
  telegram_code?: string;
  parent_links?: { id: number; name: string; phone: string; linked_at: string }[];
}

export type Status = "present" | "absent";
export type MealValue = "" | "full" | "partial" | "none";
export type BehaviorValue = "" | "good" | "normal" | "bad";

export interface AttendanceRecord {
  id?: number;
  child: number;
  date?: string;
  status: Status;
  source?: "manual" | "camera";
  arrived_at: string | null;
  left_at: string | null;
  breakfast: MealValue;
  lunch: MealValue;
  snack: MealValue;
  behavior: BehaviorValue;
  activities: string;
  summary: string;
  note: string;
  absence_reason?: "" | "sick" | "excused" | "unexcused";
  marked_by_name?: string | null;
  version?: string | null;
}

export interface ChildBrief {
  id: number;
  full_name: string;
  gender: "m" | "f";
  allergies?: string;
}

export interface KgSettings {
  name: string;
  address: string;
  phone: string;
  absent_notify_time: string;
  daily_report_time: string;
  fee_due_day: number;
  fee_reminder_days: number;
  bot_username: string;
}

export type Method = "cash" | "card" | "transfer";

export interface Staff {
  id: number;
  full_name: string;
  position: string;
  phone: string;
  user: number | null;
  username: string | null;
  salary: number;
  salary_day: number;
  daily_hours: string;
  eats_at_kindergarten: boolean;
  hired_date: string;
  left_date: string | null;
  is_active: boolean;
}

export interface PayrollPayment { id: number; kind: "advance" | "salary"; date: string; amount: number; method: Method }

export interface Payroll {
  id: number;
  staff: number;
  staff_name: string;
  position: string;
  salary_day: number;
  month: string;
  base_salary: number;
  bonus: number;
  penalty: number;
  note: string;
  total: number;
  advance: number;
  paid_salary: number;
  remaining: number;
  status: "unpaid" | "partial" | "paid";
  payments: PayrollPayment[];
}

export interface Ingredient { id: number; name: string; unit: "kg" | "l" | "pcs"; min_stock: string; stock: string; last_price: number; low: boolean }

export interface Dish {
  id: number;
  name: string;
  meal_time: MealTime;
  meal_time_display: string;
  ingredients: { ingredient: number; name: string; unit: string; quantity: string }[];
}

export type MealTime = "breakfast" | "lunch" | "snack";

export interface MenuItem { id: number; date: string; meal_time: MealTime; dish: number; dish_name: string }

export interface ScheduleItem { id: number; start: string; end: string | null; title: string }

export interface Photo {
  id: number;
  url: string;
  caption: string;
  created_by_name: string | null;
  created_at: string;
  sent_count: number;
}
