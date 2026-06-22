"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { isDemoMode } from "@/lib/firebase";
import { motion } from "framer-motion";
import { KeyRound, Mail, AlertCircle, School, ArrowRight } from "lucide-react";

export default function LoginPage() {
  const { user, login, loading } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      router.push("/");
    }
  }, [user, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      await login(email, password);
      router.push("/");
    } catch (err: any) {
      setError(err.message || "Error al iniciar sesión");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex-1 min-h-screen flex items-center justify-center p-4 relative overflow-hidden">
      {/* Background decorations */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-purple-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-md"
      >
        <div className="text-center mb-8">
          <div className="inline-flex p-3 rounded-2xl bg-purple-600/10 border border-purple-500/20 text-purple-400 mb-3">
            <School className="w-10 h-10" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-white">Academia Grades</h1>
          <p className="text-gray-400 mt-2">Plataforma de Control de Notas del Bachillerato</p>
        </div>

        <div className="glass-panel rounded-3xl p-8 shadow-2xl relative">
          <div className="absolute top-0 right-0 p-3">
            <span className="text-[10px] font-semibold tracking-wider uppercase px-2.5 py-1 rounded-full bg-purple-500/10 border border-purple-500/20 text-purple-400">
              {isDemoMode ? "Modo Demo Activo" : "Modo Producción"}
            </span>
          </div>

          <h2 className="text-xl font-semibold text-white mb-6">Iniciar Sesión</h2>

          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm"
              >
                <AlertCircle className="w-5 h-5 shrink-0" />
                <span>{error}</span>
              </motion.div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="email" className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                Correo Electrónico
              </label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  id="email"
                  type="email"
                  required
                  placeholder="profesor@colegio.edu"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="glass-input w-full pl-11 pr-4 py-3 rounded-xl"
                  disabled={loading || isSubmitting}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="pass" className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                Contraseña
              </label>
              <div className="relative">
                <KeyRound className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  id="pass"
                  type="password"
                  required
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="glass-input w-full pl-11 pr-4 py-3 rounded-xl"
                  disabled={loading || isSubmitting}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || isSubmitting}
              className="w-full mt-2 flex items-center justify-center gap-2 py-3.5 px-4 rounded-xl font-semibold bg-purple-600 hover:bg-purple-500 disabled:bg-purple-800 disabled:opacity-50 text-white shadow-lg transition-all duration-200 cursor-pointer"
            >
              {isSubmitting || loading ? "Iniciando..." : "Ingresar"}
              <ArrowRight className="w-5 h-5" />
            </button>
          </form>

          {isDemoMode && (
            <div className="mt-8 pt-6 border-t border-white/5 space-y-2 text-xs text-gray-400">
              <p className="font-semibold text-purple-400">Credenciales de Acceso Demo:</p>
              <div className="bg-white/5 rounded-xl p-3 font-mono space-y-1">
                <div>Correo: <span className="text-white">admin@grades.com</span></div>
                <div>Clave: <span className="text-white">admin123</span></div>
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
