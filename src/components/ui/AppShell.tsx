'use client';

import React, { useState } from 'react';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { CommandPalette } from './CommandPalette';
import { NotificationPanel } from './NotificationPanel';
import { MobileBottomNavigation } from './MobileBottomNavigation';
import { AvenqFooter } from './AvenqFooter';
import { clsx } from 'clsx';

interface AppShellProps {
  children: React.ReactNode;
  userEmail?: string;
  roles?: string[];
  tenantId?: string;
  tenantName?: string;
}

export function AppShell({
  children,
  userEmail = 'admin@didimkiyi.com',
  roles = ['ADMIN'],
  tenantId = 'DIDIM-001',
  tenantName = 'Didim Kıyı Export',
}: AppShellProps) {
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isNotificationPanelOpen, setIsNotificationPanelOpen] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col font-sans">
      {/* Sidebar */}
      <Sidebar
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
        isMobileOpen={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
        tenantName={tenantName}
        roles={roles}
      />

      {/* Main Layout Area */}
      <div
        className={clsx(
          'flex-1 flex flex-col transition-all duration-300',
          isSidebarCollapsed ? 'md:ml-16' : 'md:ml-64'
        )}
      >
        {/* Topbar */}
        <Topbar
          onOpenMobileMenu={() => setIsMobileMenuOpen(true)}
          onOpenCommandPalette={() => setIsCommandPaletteOpen(true)}
          onOpenNotifications={() => setIsNotificationPanelOpen(true)}
          userEmail={userEmail}
          roles={roles}
          tenantId={tenantId}
          isSidebarCollapsed={isSidebarCollapsed}
        />

        {/* Content Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto pb-20 md:pb-8 animate-fade-in">
          {children}
        </main>

        {/* AVENQ Global Footer */}
        <AvenqFooter />
      </div>

      {/* Global Command Palette */}
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
      />

      {/* Notification Drawer */}
      <NotificationPanel
        isOpen={isNotificationPanelOpen}
        onClose={() => setIsNotificationPanelOpen(false)}
      />

      {/* Mobile Bottom Navigation */}
      <MobileBottomNavigation />
    </div>
  );
}
