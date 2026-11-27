'use client';
import AdminShell from '@/components/admin/AdminShell';
import { AIGrid } from '@/components/admin/AdminIcons';

const MENU = [{ href: '/pengelola', label: 'Koperasi', Icon: AIGrid }];

export default function PengelolaShell({ children }) {
  return <AdminShell menu={MENU} pengelola>{children}</AdminShell>;
}
