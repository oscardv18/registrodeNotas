"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { isDemoMode } from "@/lib/firebase";
import { motion, AnimatePresence } from "framer-motion";
import {
  School,
  LayoutDashboard,
  Users,
  GraduationCap,
  LogOut,
  Menu,
  X,
  Database,
  UserCheck,
  Settings,
} from "lucide-react";

export default function Sidebar() {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);

  const navItems = [
    { name: "Inicio", path: "/", icon: LayoutDashboard },
    { name: "Estudiantes", path: "/students", icon: Users },
    { name: "Calificaciones", path: "/classes", icon: GraduationCap },
    { name: "Configuración", path: "/settings", icon: Settings },
  ];

  const handleLogout = async () => {
    if (confirm("¿Estás seguro de que deseas cerrar sesión?")) {
      await logout();
    }
  };

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-[#111122]/90 backdrop-blur-xl border-r border-white/5 py-6 px-4">
      {/* Brand Header */}
      <div className="flex items-center gap-3 px-3 mb-8">
        <div className="p-2 bg-purple-500/10 border border-purple-500/20 text-purple-400 rounded-xl">
          <School className="w-6 h-6" />
        </div>
        <div>
          <span className="font-bold text-white tracking-wide text-lg block">Academia Grades</span>
          <span className="text-[10px] font-semibold tracking-wider text-purple-400 uppercase">Colegio</span>
        </div>
      </div>

      {/* Nav Menu */}
      <nav className="flex-1 space-y-1">
        {navItems.map((item) => {
          const isActive = pathname === item.path || (item.path !== "/" && pathname.startsWith(item.path));
          const Icon = item.icon;
          return (
            <Link
              key={item.path}
              href={item.path}
              className={`flex items-center gap-3.5 px-4 py-3 rounded-xl text-sm font-medium transition-all duration-200 group relative ${
                isActive
                  ? "bg-purple-600/15 text-purple-400 border border-purple-500/20"
                  : "text-gray-400 hover:text-white hover:bg-white/5 border border-transparent"
              }`}
            >
              {isActive && (
                <motion.div
                  layoutId="active-indicator"
                  className="absolute left-0 top-1/4 bottom-1/4 w-1 bg-purple-500 rounded-r-md"
                  transition={{ type: "spring", stiffness: 300, damping: 30 }}
                />
              )}
              <Icon className={`w-5 h-5 shrink-0 ${isActive ? "text-purple-400" : "text-gray-400 group-hover:text-white"}`} />
              <span>{item.name}</span>
            </Link>
          );
        })}
      </nav>

      {/* Database/Environment Status */}
      <div className="mb-4 p-3.5 rounded-2xl bg-white/5 border border-white/5 space-y-2">
        <div className="flex items-center gap-2 text-xs">
          <Database className="w-4 h-4 text-purple-400" />
          <span className="font-medium text-gray-300">Base de Datos:</span>
        </div>
        <div className="flex items-center gap-2">
          <span className={`w-2.5 h-2.5 rounded-full ${isDemoMode ? "bg-amber-500 animate-pulse" : "bg-emerald-500 animate-pulse"}`} />
          <span className="text-xs font-semibold text-white">
            {isDemoMode ? "Demo Mode (LocalStorage)" : "Producción (Firestore)"}
          </span>
        </div>
      </div>

      {/* User Info & Logout */}
      {user && (
        <div className="pt-4 border-t border-white/5 flex flex-col gap-3">
          <div className="flex items-center gap-3 px-3">
            <div className="w-10 h-10 rounded-full bg-purple-600/10 border border-purple-500/20 flex items-center justify-center text-purple-400 font-semibold shrink-0">
              {user.displayName.split(" ").pop()?.[0] || "T"}
            </div>
            <div className="min-w-0">
              <span className="block text-sm font-semibold text-white truncate">{user.displayName}</span>
              <span className="block text-[11px] text-gray-400 truncate">{user.email}</span>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="flex items-center gap-3 w-full px-4 py-3 rounded-xl text-sm font-medium text-red-400 hover:text-red-300 hover:bg-red-500/10 border border-transparent hover:border-red-500/10 transition-all duration-200 cursor-pointer"
          >
            <LogOut className="w-5 h-5 shrink-0" />
            <span>Cerrar Sesión</span>
          </button>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Mobile Header Bar */}
      <div className="lg:hidden flex items-center justify-between bg-[#111122]/95 backdrop-blur-md border-b border-white/5 py-4 px-5 z-40 relative">
        <div className="flex items-center gap-2.5">
          <School className="w-6 h-6 text-purple-500" />
          <span className="font-bold text-white text-base">Academia Grades</span>
        </div>
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="p-1.5 rounded-lg bg-white/5 border border-white/10 text-gray-300 hover:text-white"
        >
          {isOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {/* Desktop Sidebar (Permanent) */}
      <div className="hidden lg:block w-64 h-screen shrink-0 sticky top-0">
        <SidebarContent />
      </div>

      {/* Mobile Drawer (Overlay) */}
      <AnimatePresence>
        {isOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.5 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsOpen(false)}
              className="fixed inset-0 bg-black"
            />
            {/* Drawer */}
            <motion.div
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", bounce: 0.1, duration: 0.4 }}
              className="relative w-64 max-w-xs h-full flex flex-col z-50 shadow-2xl"
            >
              <SidebarContent />
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
