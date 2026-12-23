import { IconAlarm, IconChartHistogram, IconMail, IconPhoto, IconAlertCircle, IconBuildingWarehouse, IconCalendarCheck, IconCalendarWeek, IconCash, IconChartBar, IconChefHat, IconClock, IconHome, IconId, IconMoodKid, IconPackageExport, IconPackageImport, IconReceipt, IconReportAnalytics, IconTable, IconToolsKitchen2, IconTrendingUp, IconUserDollar, IconWallet } from "@tabler/icons-react";
import type { Icon } from "@tabler/icons-react";
import type { Role } from "./types";

export interface NavItem { href: string; label: string; icon: Icon }
export interface NavGroup { title?: string; items: NavItem[] }

const HOME: NavGroup = { items: [{ href: "/", label: "Bosh sahifa", icon: IconHome }] };

const ATTENDANCE: NavGroup = {
  title: "Davomat",
  items: [
    { href: "/davomat", label: "Davomat", icon: IconCalendarCheck },
    { href: "/davomat/hisobot", label: "Hisobot", icon: IconReportAnalytics },
    { href: "/davomat/oylik", label: "Jadval", icon: IconTable },
  ],
};

const FINANCE: NavGroup = {
  title: "Moliya",
  items: [
    { href: "/moliya/tolovlar", label: "To'lovlar", icon: IconCash },
    { href: "/moliya/qarzdorlar", label: "Qarzdorlar", icon: IconAlertCircle },
    { href: "/moliya/kirimlar", label: "Kirimlar", icon: IconTrendingUp },
    { href: "/moliya/xarajatlar", label: "Xarajatlar", icon: IconReceipt },
    { href: "/moliya/foyda", label: "Foyda", icon: IconChartBar },
    { href: "/statistika", label: "Statistika", icon: IconChartHistogram },
  ],
};

const STAFF: NavGroup = {
  title: "Xodimlar",
  items: [
    { href: "/oyliklar", label: "Oyliklar", icon: IconUserDollar },
    { href: "/xodimlar", label: "Xodimlar", icon: IconId },
    { href: "/xodimlar/ish-vaqti", label: "Ish vaqti", icon: IconClock },
  ],
};

const KITCHEN: NavGroup = {
  title: "Oshxona",
  items: [
    { href: "/oshxona", label: "Ovqat", icon: IconChefHat },
    { href: "/oshxona/ombor", label: "Ombor", icon: IconBuildingWarehouse },
    { href: "/oshxona/kirim", label: "Kirim", icon: IconPackageImport },
    { href: "/oshxona/chiqim", label: "Chiqim", icon: IconPackageExport },
    { href: "/oshxona/hisobot", label: "Hisobot", icon: IconChartBar },
  ],
};

const FOOD: NavGroup = {
  title: "Taomlar",
  items: [
    { href: "/menyu", label: "Menyu", icon: IconCalendarWeek },
    { href: "/taomlar", label: "Taomlar", icon: IconToolsKitchen2 },
  ],
};

/** Har bir rolga faqat o'z vazifalari (TZ 2). */
export const NAV: Record<Role, NavGroup[]> = {
  director: [
    { items: [
      { href: "/", label: "Bosh sahifa", icon: IconHome },
      { href: "/moliya", label: "Moliya", icon: IconWallet },
      { href: "/statistika", label: "Statistika", icon: IconChartHistogram },
      { href: "/arizalar", label: "Arizalar", icon: IconMail },
      { href: "/albom", label: "Albom", icon: IconPhoto },
      { href: "/kun-tartibi", label: "Kun tartibi", icon: IconAlarm },
    ] },
  ],
  accountant: [
    HOME,
    FINANCE,
    STAFF,
    { title: "Bolalar", items: [{ href: "/bolalar", label: "Bolalar", icon: IconMoodKid }] },
  ],
  cook: [
    HOME,
    KITCHEN,
    FOOD,
    { title: "Boshqa", items: [{ href: "/albom", label: "Albom", icon: IconPhoto }, { href: "/kun-tartibi", label: "Kun tartibi", icon: IconAlarm }] },
  ],
  teacher: [
    HOME,
    ATTENDANCE,
    { title: "Boshqa", items: [{ href: "/arizalar", label: "Arizalar", icon: IconMail }, { href: "/bolalar", label: "Bolalar", icon: IconMoodKid }, { href: "/menyu", label: "Menyu", icon: IconCalendarWeek }, { href: "/albom", label: "Albom", icon: IconPhoto }, { href: "/kun-tartibi", label: "Kun tartibi", icon: IconAlarm }] },
  ],
};
