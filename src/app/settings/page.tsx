"use client";

import React, { useState } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useAuth } from "@/context/AuthContext";
import { systemService } from "@/lib/firebase";
import { useRouter } from "next/navigation";
import {
  Settings,
  AlertTriangle,
  Shield,
  Trash2,
  Lock,
} from "lucide-react";

export default function SettingsPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [isNukeOpen, setIsNukeOpen] = useState(false);
  const [verificationInput, setVerificationInput] = useState("");
  const [isNuking, setIsNuking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleNuke = async () => {
    if (verificationInput !== "BORRAR TODO") return;
    setIsNuking(true);
    setError(null);
    try {
      await systemService.nukeDatabase();
      setIsNukeOpen(false);
      // Redirect to home with nuked query param to show toast
      router.push("/?nuked=true");
    } catch (e: any) {
      console.error("Purge database failure", e);
      setError(e.message || "Error al restablecer la base de datos.");
    } finally {
      setIsNuking(false);
    }
  };

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="space-y-8 max-w-4xl mx-auto">
          {/* Header */}
          <div className="flex items-center gap-3">
            <div className="p-3 bg-purple-500/10 border border-purple-500/20 text-purple-400 rounded-2xl">
              <Settings className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold text-white">Configuración de Administrador</h1>
              <p className="text-xs text-gray-400 mt-1">
                Administra las opciones globales, tu perfil de docente y la base de datos del sistema.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Left Column: Profile Info Card */}
            <div className="glass-panel rounded-3xl p-6 border border-white/5 space-y-6 md:col-span-1">
              <div className="text-center space-y-4">
                <div className="w-20 h-20 rounded-full bg-purple-600/15 border border-purple-500/20 flex items-center justify-center text-purple-400 font-bold text-3xl mx-auto">
                  {user?.displayName?.split(" ").pop()?.[0] || "A"}
                </div>
                <div>
                  <h3 className="text-base font-bold text-white leading-tight">{user?.displayName}</h3>
                  <span className="text-[10px] text-purple-400 font-bold uppercase tracking-wider mt-1 block">
                    Docente Administrador
                  </span>
                </div>
              </div>

              <div className="space-y-4 border-t border-white/5 pt-4 text-xs">
                <div className="space-y-1">
                  <span className="text-gray-400 block font-semibold">Correo Electrónico:</span>
                  <span className="text-white font-mono block truncate">{user?.email}</span>
                </div>
                <div className="space-y-1">
                  <span className="text-gray-400 block font-semibold">Rol de Cuenta:</span>
                  <span className="text-white block">Administrador del Plantel</span>
                </div>
              </div>
            </div>

            {/* Right Column: Danger Zone Panel */}
            <div className="glass-panel rounded-3xl p-6 border border-white/5 space-y-6 md:col-span-2">
              <div className="space-y-1">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Shield className="w-5 h-5 text-purple-400" />
                  <span>Seguridad del Sistema</span>
                </h3>
                <p className="text-xs text-gray-400">
                  Opciones avanzadas y herramientas de mantenimiento de la base de datos.
                </p>
              </div>

              {/* Danger Zone Block */}
              <div className="rounded-2xl border border-red-500/20 bg-red-500/5 p-5 space-y-4">
                <div className="flex gap-3">
                  <div className="p-2 bg-red-500/10 border border-red-500/20 text-red-400 rounded-xl shrink-0 h-10 w-10 flex items-center justify-center">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-sm font-bold text-red-400">Zona de Peligro: Restablecer Base de Datos</h4>
                    <p className="text-xs text-gray-300 leading-normal">
                      Esta operación es destructiva e irreversible. Eliminará todos los estudiantes matriculados, asignaturas configuradas, rasgos y calificaciones de todos los lapsos lectivos registrados en la nube.
                    </p>
                  </div>
                </div>

                <div className="flex justify-end pt-2 border-t border-red-500/10">
                  <button
                    type="button"
                    onClick={() => {
                      setVerificationInput("");
                      setError(null);
                      setIsNukeOpen(true);
                    }}
                    className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-500 text-white shadow-lg shadow-red-600/10 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Borrar Todos los Datos de Producción</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Multi-Step Nuke Confirmation Modal */}
        {isNukeOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Backdrop Blur Overlay */}
            <div
              className="fixed inset-0 bg-black/55 backdrop-blur-md transition-opacity"
              onClick={() => !isNuking && setIsNukeOpen(false)}
            />

            {/* Modal Container */}
            <div className="relative w-full max-w-md overflow-hidden rounded-3xl bg-zinc-950 border border-red-500/20 shadow-2xl p-6 z-10 space-y-6">
              <div className="flex gap-3.5 items-start">
                <div className="p-3 bg-red-500/10 border border-red-500/25 text-red-500 rounded-2xl shrink-0">
                  <AlertTriangle className="w-6 h-6 animate-pulse" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-lg font-bold text-white leading-snug">¿Confirmar destrucción de datos?</h3>
                  <p className="text-xs text-red-300 leading-normal">
                    ¡CUIDADO! Esta acción es permanente. Todos los perfiles de alumnos, materias y notas del año escolar se borrarán por completo de la nube de forma irreversible.
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block">
                    Guardia de Seguridad
                  </label>
                  <p className="text-xs text-gray-300 leading-normal mb-2">
                    Escribe la frase <span className="font-bold text-red-400 font-mono">BORRAR TODO</span> a continuación para habilitar la purga final:
                  </p>
                  <div className="relative">
                    <input
                      type="text"
                      value={verificationInput}
                      onChange={(e) => setVerificationInput(e.target.value)}
                      disabled={isNuking}
                      placeholder="Escribe BORRAR TODO"
                      className="w-full bg-white/[0.02] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-red-500/50 transition-colors uppercase"
                    />
                    {verificationInput === "BORRAR TODO" && (
                      <div className="absolute right-3.5 top-1/2 -translate-y-1/2 text-emerald-500">
                        <Lock className="w-4 h-4" />
                      </div>
                    )}
                  </div>
                </div>

                {error && (
                  <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs">
                    {error}
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex gap-3 justify-end pt-2 border-t border-white/5">
                <button
                  type="button"
                  onClick={() => setIsNukeOpen(false)}
                  disabled={isNuking}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-400 hover:text-white transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleNuke}
                  disabled={isNuking || verificationInput !== "BORRAR TODO"}
                  className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-500 text-white shadow-lg transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isNuking ? (
                    <>
                      <div className="w-3.5 h-3.5 rounded-full border-2 border-t-transparent border-white animate-spin" />
                      <span>Borrando datos...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-4 h-4" />
                      <span>Confirmar Purga</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </DashboardLayout>
    </ProtectedRoute>
  );
}
