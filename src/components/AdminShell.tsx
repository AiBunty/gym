"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import Image from "next/image";
import {
  LayoutDashboard,
  QrCode,
  Filter,
  Users,
  ClipboardList,
  MessageCircle,
  LogOut,
  Menu,
  X,
  Globe,
  Mail,
  CalendarDays,
  UserCheck,
  Phone,
  ChevronDown,
  ChevronRight,
  type LucideIcon,
} from "lucide-react";
import AdminInstallApp from "@/components/AdminInstallApp";

type NavChild = { href: string; label: string; exact?: boolean };
type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
  children?: NavChild[];
};

const NAV: NavItem[] = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/admin/website", label: "Website CMS", icon: Globe },
  { href: "/admin/email", label: "Email Settings", icon: Mail },
  { href: "/admin/forms", label: "Forms & QR", icon: QrCode },
  { href: "/admin/events", label: "Events", icon: CalendarDays },
  { href: "/admin/crm", label: "Lead CRM", icon: Filter },
  { href: "/admin/members", label: "Members", icon: Users },
  { href: "/admin/followup", label: "Follow Up", icon: Phone },
  {
    href: "/admin/attendance",
    label: "Attendance",
    icon: UserCheck,
    children: [
      { href: "/admin/attendance", label: "Daily Attendance", exact: true },
      { href: "/admin/attendance/report", label: "Monthly Report", exact: true },
    ],
  },
  {
    href: "/admin/operations",
    label: "Operations Center",
    icon: ClipboardList,
    children: [
      { href: "/admin/operations", label: "Overview", exact: true },
      { href: "/admin/operations/trial", label: "Trial Users", exact: true },
      { href: "/admin/operations/payment", label: "Payment Users", exact: true },
      { href: "/admin/operations/pt-leads", label: "PT Leads", exact: true },
      { href: "/admin/operations/reports", label: "Reports", exact: true },
      { href: "/admin/operations/lap-reports", label: "LAP Reports", exact: true },
      { href: "/admin/operations/shake-approvals", label: "Shake Approvals", exact: true },
      { href: "/admin/operations/packages", label: "Packages", exact: true },
      { href: "/admin/operations/rules", label: "Rules", exact: true },
      { href: "/admin/operations/audit", label: "Audit Logs", exact: true },
    ],
  },
  { href: "/admin/whatsapp", label: "WhatsApp", icon: MessageCircle },
];

function isActivePath(pathname: string, href: string, exact?: boolean) {
  return exact ? pathname === href : pathname === href || pathname.startsWith(href + "/");
}

function SidebarNav({
  pathname,
  openGroups,
  onToggleGroup,
  onNavigate,
}: {
  pathname: string;
  openGroups: Record<string, boolean>;
  onToggleGroup: (href: string) => void;
  onNavigate?: () => void;
}) {
  return (
    <nav className="flex flex-1 flex-col gap-1 overflow-y-auto">
      {NAV.map((item) => {
        const Icon = item.icon;
        if (!item.children) {
          const active = isActivePath(pathname, item.href, item.exact);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={`flex items-center gap-3 rounded-xl border-l-2 px-3 py-2.5 text-sm font-semibold transition ${
                active ? "border-brand-orange bg-brand-orange/10 text-brand-orange" : "border-transparent text-zinc-100 hover:bg-zinc-900 hover:text-white"
              }`}
            >
              <Icon size={18} />
              {item.label}
            </Link>
          );
        }
        const groupActive = item.children.some((c) => isActivePath(pathname, c.href, c.exact));
        const isOpen = Boolean(openGroups[item.href]);
        return (
          <div key={item.href}>
            <button
              type="button"
              onClick={() => onToggleGroup(item.href)}
              className={`flex w-full items-center gap-3 rounded-xl border-l-2 px-3 py-2.5 text-sm font-semibold transition ${
                groupActive ? "border-brand-orange bg-brand-orange/10 text-brand-orange" : "border-transparent text-zinc-100 hover:bg-zinc-900 hover:text-white"
              }`}
              aria-expanded={isOpen}
            >
              <Icon size={18} />
              <span className="flex-1 text-left">{item.label}</span>
              {isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
            </button>
            {isOpen ? (
              <div className="mt-1 ml-4 space-y-0.5 border-l border-zinc-800 pl-3">
                {item.children.map((child) => {
                  const childActive = isActivePath(pathname, child.href, child.exact);
                  return (
                    <Link
                      key={child.href}
                      href={child.href}
                      onClick={onNavigate}
                      className={`block rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        childActive ? "bg-brand-orange/10 text-brand-orange" : "text-zinc-200 hover:bg-zinc-900 hover:text-white"
                      }`}
                    >
                      {child.label}
                    </Link>
                  );
                })}
              </div>
            ) : null}
          </div>
        );
      })}
    </nav>
  );
}

export default function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "";
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  const logout = () => {
    localStorage.removeItem("admin_token");
    router.push("/admin-login");
  };

  useEffect(() => {
    setOpenGroups((prev) => {
      let next: Record<string, boolean> | null = null;
      for (const item of NAV) {
        if (!item.children) continue;
        const shouldOpen = item.children.some((c) => isActivePath(pathname, c.href, c.exact));
        if (shouldOpen && !prev[item.href]) {
          if (!next) next = { ...prev };
          next[item.href] = true;
        }
      }
      return next || prev;
    });
  }, [pathname]);

  const toggleGroup = (href: string) => {
    setOpenGroups((prev) => ({ ...prev, [href]: !prev[href] }));
  };

  return (
    <div className="admin-shell min-h-screen bg-zinc-950 text-white">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-zinc-800 bg-zinc-950 p-4 lg:flex">
        <Link href="/admin" className="mb-5 flex items-center gap-2.5 px-1">
          <Image src="https://i.ibb.co/QBfngyt/Untitled-design-7.png" alt="Level Up" width={38} height={38} className="rounded-full bg-white object-contain p-1" />
          <span className="font-display text-sm uppercase tracking-[0.16em] text-brand-orange">Admin Panel</span>
        </Link>
        <SidebarNav pathname={pathname} openGroups={openGroups} onToggleGroup={toggleGroup} />
        <div className="mt-4 border-t border-zinc-800 pt-4">
          <AdminInstallApp className="mb-2 flex w-full items-center justify-center gap-2 rounded-xl border border-brand-orange/60 bg-brand-orange/10 px-3 py-2 text-xs font-semibold text-brand-orange hover:bg-brand-orange/20" />
          <a href="/" target="_blank" rel="noreferrer" className="mb-2 block rounded-xl px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-900 hover:text-white">
            View Website ↗
          </a>
          <button onClick={logout} className="flex w-full items-center gap-2 rounded-xl bg-red-600/80 px-3 py-2.5 text-sm font-semibold text-white hover:bg-red-600">
            <LogOut size={16} /> Logout
          </button>
        </div>
      </aside>

      {/* Mobile top bar */}
      <div className="sticky top-0 z-30 flex items-center justify-between border-b border-zinc-800 bg-zinc-950 px-4 py-3 lg:hidden">
        <Link href="/admin" className="flex items-center gap-2">
          <Image src="https://i.ibb.co/QBfngyt/Untitled-design-7.png" alt="Level Up" width={32} height={32} className="rounded-full bg-white object-contain p-1" />
          <span className="font-display text-xs uppercase tracking-[0.14em] text-brand-orange">Admin Panel</span>
        </Link>
        <button onClick={() => setOpen(true)} aria-label="Open menu" className="rounded-lg border border-zinc-700 p-2 text-zinc-200">
          <Menu size={20} />
        </button>
      </div>

      {/* Mobile drawer */}
      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-72 flex-col border-r border-zinc-800 bg-zinc-950 p-4">
            <div className="mb-5 flex items-center justify-between">
              <span className="font-display text-sm uppercase tracking-[0.16em] text-brand-orange">Menu</span>
              <button onClick={() => setOpen(false)} aria-label="Close menu" className="rounded-lg border border-zinc-700 p-1.5 text-zinc-300">
                <X size={18} />
              </button>
            </div>
            <SidebarNav pathname={pathname} openGroups={openGroups} onToggleGroup={toggleGroup} onNavigate={() => setOpen(false)} />
            <div className="mt-4 border-t border-zinc-800 pt-4">
              <AdminInstallApp className="mb-2 flex w-full items-center justify-center gap-2 rounded-xl border border-brand-orange/60 bg-brand-orange/10 px-3 py-2 text-xs font-semibold text-brand-orange hover:bg-brand-orange/20" />
              <button onClick={logout} className="flex w-full items-center gap-2 rounded-xl bg-red-600/80 px-3 py-2.5 text-sm font-semibold text-white">
                <LogOut size={16} /> Logout
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <div className="lg:pl-64">{children}</div>
    </div>
  );
}
