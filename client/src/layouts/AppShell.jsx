import { ROLE_LABELS } from '@brgy/shared';
import { LogOut, Menu } from 'lucide-react';
import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { useAuth } from '@/context/AuthContext';
import { cn, initials } from '@/lib/utils';

export function BrandMark({ className }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-8', className)} aria-hidden="true">
      <rect width="32" height="32" rx="7" className="fill-gold" />
      <path d="M8 23V13l8-5 8 5v10h-5v-6h-6v6z" className="fill-sidebar" />
    </svg>
  );
}

function SidebarNav({ nav, onNavigate }) {
  return (
    <nav className="flex flex-1 flex-col gap-6 overflow-y-auto px-3 py-4">
      {nav.map((section) => (
        <div key={section.label} className="space-y-1">
          <p className="text-sidebar-foreground/50 px-3 pb-1 text-[11px] font-semibold tracking-[0.14em] uppercase">
            {section.label}
          </p>
          {section.items.map((item) =>
            item.soon ? (
              <div
                key={item.label}
                className="text-sidebar-foreground/40 flex cursor-not-allowed items-center gap-3 rounded-md px-3 py-2 text-sm"
                title={`Coming in ${item.soon}`}
              >
                <item.icon className="size-4" />
                <span className="flex-1">{item.label}</span>
                <span className="border-sidebar-border rounded border px-1.5 py-px text-[10px] tracking-wide uppercase">
                  {item.soon}
                </span>
              </div>
            ) : (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={onNavigate}
                className={({ isActive }) =>
                  cn(
                    'relative flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-sidebar-accent text-sidebar-accent-foreground before:bg-sidebar-primary before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded-full'
                      : 'text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground'
                  )
                }
              >
                <item.icon className="size-4" />
                {item.label}
              </NavLink>
            )
          )}
        </div>
      ))}
    </nav>
  );
}

function SidebarContents({ nav, scopeLabel, onNavigate }) {
  return (
    <div className="bg-sidebar text-sidebar-foreground flex h-full flex-col">
      <div className="border-sidebar-border flex items-center gap-3 border-b px-5 py-4">
        <BrandMark />
        <div className="min-w-0 leading-tight">
          <p className="truncate text-sm font-bold tracking-tight">Barangay IS</p>
          <p className="text-sidebar-foreground/60 truncate text-xs">{scopeLabel}</p>
        </div>
      </div>
      <SidebarNav nav={nav} onNavigate={onNavigate} />
      <div className="border-sidebar-border text-sidebar-foreground/50 border-t px-5 py-3 text-[11px]">
        v0.4 · Phase 4 Households
      </div>
    </div>
  );
}

export function AppShell({ nav }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const scopeLabel =
    user?.role === 'super_admin'
      ? 'Platform administration'
      : [user?.barangay?.name, user?.barangay?.city?.name].filter(Boolean).join(', ');

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="flex min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 lg:block">
        <SidebarContents nav={nav} scopeLabel={scopeLabel} />
      </aside>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-64 border-0 p-0 [&>button]:text-sidebar-foreground">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <SheetDescription className="sr-only">Main navigation</SheetDescription>
          <SidebarContents nav={nav} scopeLabel={scopeLabel} onNavigate={() => setMobileOpen(false)} />
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="bg-background/85 sticky top-0 z-30 flex h-14 items-center gap-3 border-b px-4 backdrop-blur sm:px-6">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(true)}>
            <Menu />
            <span className="sr-only">Open navigation</span>
          </Button>
          <p className="text-muted-foreground hidden truncate text-sm sm:block">{scopeLabel}</p>
          <div className="ml-auto">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="h-10 gap-2 px-2">
                  <Avatar className="size-8">
                    <AvatarFallback className="bg-primary text-primary-foreground">{initials(user?.name)}</AvatarFallback>
                  </Avatar>
                  <div className="hidden text-left leading-tight sm:block">
                    <p className="text-sm font-medium">{user?.name}</p>
                    <p className="text-muted-foreground text-xs">{ROLE_LABELS[user?.role]}</p>
                  </div>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="font-normal">
                  <p className="text-sm font-medium">{user?.name}</p>
                  <p className="text-muted-foreground truncate text-xs">{user?.email}</p>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={handleLogout}>
                  <LogOut /> Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
