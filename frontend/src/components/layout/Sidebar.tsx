'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { clsx } from 'clsx';
import { useAuthStore } from '@/stores/authStore';
import { useSidebarStore } from '@/stores/sidebarStore';
import { VertexLogo } from '@/components/brand/VertexLogo';

interface NavItem {
  label: string;
  href: string;
  icon: string;
  roles?: string[]; // if specified, only show for these roles
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const navigation: NavGroup[] = [
  {
    title: 'Overview',
    items: [
      { label: 'Dashboard', href: '/dashboard', icon: 'dashboard' },
      { label: 'Analytics', href: '/dashboard/analytics', icon: 'analytics', roles: ['TENANT_ADMIN', 'TEACHER'] },
    ],
  },
  {
    title: 'Assessment',
    items: [
      { label: 'Exams', href: '/dashboard/exams', icon: 'quiz', roles: ['TEACHER', 'CANDIDATE'] },
      { label: 'Exams Taken', href: '/dashboard/exams-taken', icon: 'history', roles: ['CANDIDATE'] },
      { label: 'Review Submissions', href: '/dashboard/submissions', icon: 'grading', roles: ['TEACHER', 'PROCTOR'] },
      { label: 'Question Bank', href: '/dashboard/questions', icon: 'help_center', roles: ['TEACHER'] },
      { label: 'Coding Questions', href: '/dashboard/coding', icon: 'code', roles: ['CANDIDATE'] },
    ],
  },
  {
    title: 'People',
    items: [
      { label: 'Users', href: '/dashboard/users', icon: 'group', roles: ['TENANT_ADMIN'] },
      { label: 'Candidates', href: '/dashboard/candidates', icon: 'school', roles: ['TENANT_ADMIN', 'TEACHER', 'PROCTOR'] },
    ],
  },
  {
    title: 'Monitoring',
    items: [
      { label: 'Live Proctoring', href: '/dashboard/proctoring', icon: 'videocam', roles: ['PROCTOR', 'TENANT_ADMIN', 'PLATFORM_ADMIN'] },
      { label: 'Incidents', href: '/dashboard/incidents', icon: 'warning', roles: ['TEACHER', 'PROCTOR'] },
    ],
  },
  {
    title: 'Admin',
    items: [
      { label: 'Tenants', href: '/dashboard/tenants', icon: 'apartment', roles: ['PLATFORM_ADMIN'] },
      { label: 'Plans & Billing', href: '/dashboard/billing', icon: 'receipt_long', roles: ['PLATFORM_ADMIN'] },
      { label: 'Global Configurations', href: '/dashboard/settings', icon: 'settings', roles: ['TENANT_ADMIN'] },
      { label: 'Audit Log', href: '/dashboard/audit', icon: 'history', roles: ['PLATFORM_ADMIN', 'TENANT_ADMIN'] },
    ],
  },
  {
    title: 'My Data',
    items: [
      { label: 'Data Requests', href: '/dashboard/dsar', icon: 'privacy_tip', roles: ['CANDIDATE'] },
    ],
  },
];

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuthStore();
  const { isOpen, close } = useSidebarStore();

  const effectiveUser = (user as any)?.user || user;
  const userRole = effectiveUser?.role || 'TEACHER';
  const userName = effectiveUser ? `${effectiveUser.firstName || ''} ${effectiveUser.lastName || ''}`.trim() || 'User' : 'Guest User';
  const userEmail = effectiveUser?.email || '';
  const userInitials = effectiveUser
    ? `${effectiveUser.firstName?.[0] || ''}${effectiveUser.lastName?.[0] || ''}`.toUpperCase() || 'U'
    : 'GU';

  const isActive = (href: string) => {
    if (href === '/dashboard') return pathname === '/dashboard';
    return pathname.startsWith(href);
  };

  const handleLogout = async () => {
    close();
    await logout();
    router.replace('/login');
  };

  // Filter nav items by role
  const filteredNavigation = navigation
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        if (!item.roles) return true;
        return item.roles.includes(userRole);
      }),
    }))
    .filter((group) => group.items.length > 0);

  const sidebarContent = (
    <aside
      className="w-[240px] md:w-[220px] flex flex-col h-full shadow-2xl md:shadow-none bg-primary dark:bg-surface border-r border-transparent dark:border-border transition-colors duration-200"
    >
      {/* Logo Header */}
      <div
        className="px-5 py-4 flex items-center justify-between gap-3 min-h-[64px] bg-primary-dark dark:bg-surface-alt border-b border-white/10 dark:border-border transition-colors duration-200"
      >
        <Link href="/dashboard" className="flex items-center gap-2 flex-shrink-0 hover:opacity-90 transition-opacity">
          <VertexLogo variant="white" size="sm" />
        </Link>
        {/* Mobile close button */}
        <button
          onClick={close}
          className="md:hidden text-white/70 hover:text-white p-1 rounded-lg transition-colors"
          title="Close Navigation"
        >
          <span className="material-symbols-outlined text-xl">close</span>
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto py-3">
        {filteredNavigation.map((group) => (
          <div key={group.title} className="mb-1">
            <div className="sidebar-group">{group.title}</div>
            <div className="flex flex-col gap-0.5">
              {group.items.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={close}
                  className={clsx(
                    isActive(item.href) ? 'sidebar-item-active' : 'sidebar-item',
                  )}
                >
                  <span className="material-symbols-outlined text-lg">{item.icon}</span>
                  <span className="truncate">{item.label}</span>
                </Link>
              ))}
            </div>
          </div>
        ))}
      </nav>

      {/* Bottom Section */}
      <div
        className="p-4 mt-auto border-t border-white/10 dark:border-border transition-colors duration-200"
      >
        {/* User info */}
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-cta/20 flex items-center justify-center flex-shrink-0">
            <span className="text-cta text-xs font-bold">{userInitials}</span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-white text-xs font-medium truncate">
              {userName || userRole.replace('_', ' ')}
            </p>
            <p className="text-white/40 text-[10px] truncate">{userEmail}</p>
          </div>
          <button
            onClick={handleLogout}
            className="text-white/40 hover:text-white transition-colors"
            title="Sign out"
          >
            <span className="material-symbols-outlined text-lg">logout</span>
          </button>
        </div>
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop Permanent Sidebar */}
      <div className="hidden md:flex h-full flex-shrink-0">
        {sidebarContent}
      </div>

      {/* Mobile Drawer Overlay & Backdrop */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden animate-fade-in">
          {/* Backdrop Blur */}
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
            onClick={close}
          />
          {/* Sliding Sidebar */}
          <div className="relative z-10 h-full animate-slide-right">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
}
