"use client";

import React, { useEffect, useState } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { classService, studentService } from "@/lib/firebase";
import { Class, AcademicYear } from "@/lib/types";
import { useAuth } from "@/context/AuthContext";
import {
  GraduationCap,
  BookOpen,
  Settings,
  Plus,
  Users,
  Grid,
  FileSpreadsheet,
  X,
  PlusCircle,
  FolderPlus,
} from "lucide-react";
import ClassConfigModal from "@/components/ClassConfigModal";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";

const YEARS: AcademicYear[] = ["1ro", "2do", "3ro", "4to", "5to"];
const SECTIONS = ["A", "B", "C", "D"];

export default function ClassesPage() {
  const { user } = useAuth();
  const [classes, setClasses] = useState<Class[]>([]);
  const [studentCounts, setStudentCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // New class modal states
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newSubject, setNewSubject] = useState("");
  const [newYear, setNewYear] = useState<AcademicYear>("5to");
  const [newSection, setNewSection] = useState("A");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Config modal states
  const [selectedClass, setSelectedClass] = useState<Class | null>(null);
  const [isConfigOpen, setIsConfigOpen] = useState(false);

  const loadClassesAndStats = async () => {
    setLoading(true);
    setError(null);
    try {
      const classList = await classService.getAll();
      const studentList = await studentService.getAll();

      // Calculate student counts per Year & Section
      const counts: Record<string, number> = {};
      studentList.forEach((s) => {
        const key = `${s.year}_${s.section}`;
        counts[key] = (counts[key] || 0) + 1;
      });

      setClasses(classList);
      setStudentCounts(counts);
    } catch (err: any) {
      setError("Error al cargar la información de asignaturas.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadClassesAndStats();
  }, []);

  const handleAddClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubject.trim() || !user) return;

    setIsSubmitting(true);
    try {
      // Default configs for all 3 terms
      const defaultTermConfig = {
        evaluationsCount: 4,
        traits: [
          { name: "Puntualidad", maxPoints: 1 },
          { name: "Vocabulario", maxPoints: 1 },
          { name: "Seguir Instrucciones", maxPoints: 1 }
        ],
        traitWeight: 15,
      };

      const created = await classService.create({
        subject: newSubject.trim(),
        year: newYear,
        section: newSection,
        teacherId: user.uid,
        termConfigs: {
          "1er Lapso": { ...defaultTermConfig },
          "2do Lapso": { ...defaultTermConfig },
          "3er Lapso": { ...defaultTermConfig },
        },
      });

      setClasses((prev) => [...prev, created]);
      setIsAddOpen(false);
      setNewSubject("");
    } catch (err: any) {
      alert("Error al registrar asignatura: " + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveConfig = async (classId: string, termConfigs: Class["termConfigs"]) => {
    const updated = await classService.updateConfig(classId, termConfigs);
    setClasses((prev) => prev.map((c) => (c.id === classId ? updated : c)));
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Page Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-white flex items-center gap-3 tracking-tight">
              <GraduationCap className="w-8 h-8 text-purple-400 shrink-0" />
              Gestión de Calificaciones (Asignaturas)
            </h1>
            <p className="text-gray-400 text-sm mt-1">
              Administra las materias escolares que dictas y ajusta las reglas de evaluación por cada lapso.
            </p>
          </div>

          <button
            onClick={() => setIsAddOpen(true)}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold bg-purple-600 hover:bg-purple-500 text-white shadow-lg shadow-purple-600/20 transition-all cursor-pointer self-start"
          >
            <FolderPlus className="w-4 h-4" />
            <span>Crear Asignatura</span>
          </button>
        </div>

        {/* Classes grid */}
        {loading ? (
          <div className="flex flex-col items-center justify-center p-16 space-y-4">
            <div className="w-8 h-8 rounded-full border-2 border-t-transparent border-purple-500 animate-spin" />
            <span className="text-sm text-gray-400">Cargando asignaturas...</span>
          </div>
        ) : error ? (
          <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm text-center">
            {error}
          </div>
        ) : classes.length === 0 ? (
          <div className="glass-panel rounded-2xl p-16 text-center text-gray-400">
            <div className="max-w-xs mx-auto space-y-2">
              <BookOpen className="w-10 h-10 mx-auto text-gray-600" />
              <p className="font-semibold text-white">No tienes asignaturas registradas</p>
              <p className="text-xs text-gray-500 leading-relaxed">
                Registra tu primera asignatura (ej. Matemáticas de 5to Año Sección A) para comenzar a evaluar.
              </p>
              <button
                onClick={() => setIsAddOpen(true)}
                className="mt-4 flex items-center gap-1.5 mx-auto bg-purple-600/25 border border-purple-500/35 hover:bg-purple-600 hover:text-white text-purple-400 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Registrar Asignatura Ahora</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {classes.map((c) => {
              const countKey = `${c.year}_${c.section}`;
              const enrolledCount = studentCounts[countKey] || 0;
              return (
                <div
                  key={c.id}
                  className="glass-panel glass-panel-hover rounded-3xl p-6 flex flex-col justify-between h-56 relative group overflow-hidden"
                >
                  {/* Subtle card glow */}
                  <div className="absolute -right-12 -bottom-12 w-24 h-24 bg-purple-600/10 rounded-full blur-2xl group-hover:bg-purple-600/20 transition-colors" />

                  {/* Header info */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-widest text-purple-400 bg-purple-500/10 border border-purple-500/20 px-2.5 py-1 rounded-full">
                        {c.year} Año — Secc "{c.section}"
                      </span>
                      <div className="flex items-center gap-1 text-gray-400 text-xs font-semibold">
                        <Users className="w-4 h-4 text-purple-400" />
                        <span>{enrolledCount} Est.</span>
                      </div>
                    </div>

                    <h3 className="text-xl font-bold text-white tracking-tight pt-1 group-hover:text-purple-300 transition-colors">
                      {c.subject}
                    </h3>
                  </div>

                  {/* Content details */}
                  <div className="text-[11px] text-gray-400 flex flex-col gap-1 border-t border-white/5 pt-3">
                    <div>1er Lapso: <span className="text-white font-medium">{c.termConfigs["1er Lapso"].evaluationsCount} Evals | {c.termConfigs["1er Lapso"].traits.length} Rasgos</span></div>
                    <div>2do Lapso: <span className="text-white font-medium">{c.termConfigs["2do Lapso"].evaluationsCount} Evals | {c.termConfigs["2do Lapso"].traits.length} Rasgos</span></div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex gap-2.5 mt-4">
                    <button
                      onClick={() => {
                        setSelectedClass(c);
                        setIsConfigOpen(true);
                      }}
                      className="p-2.5 rounded-xl border border-white/10 hover:bg-white/5 text-gray-400 hover:text-white transition-colors cursor-pointer"
                      title="Configurar Evaluaciones y Rasgos"
                    >
                      <Settings className="w-4 h-4" />
                    </button>
                    <Link
                      href={`/grades/${c.id}`}
                      className="flex-1 flex items-center justify-center gap-1.5 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-semibold py-2.5 transition-colors cursor-pointer"
                    >
                      <FileSpreadsheet className="w-4 h-4" />
                      <span>Planilla de Notas</span>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Modal to Register a new Class/Course */}
        <AnimatePresence>
          {isAddOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 0.5 }}
                exit={{ opacity: 0 }}
                onClick={() => setIsAddOpen(false)}
                className="fixed inset-0 bg-black/50 backdrop-blur-md"
              />

              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                className="glass-modal w-full max-w-md rounded-3xl overflow-hidden shadow-2xl relative z-10"
              >
                <div className="flex items-center justify-between px-6 py-5 border-b border-white/5">
                  <div className="flex items-center gap-2 text-purple-400">
                    <BookOpen className="w-5 h-5" />
                    <h3 className="font-bold text-white text-lg">Registrar Asignatura</h3>
                  </div>
                  <button
                    onClick={() => setIsAddOpen(false)}
                    className="p-1 rounded-lg text-gray-400 hover:text-white hover:bg-white/5"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <form onSubmit={handleAddClass} className="p-6 space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                      Nombre de la Asignatura
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Ej. Física o Matemáticas"
                      value={newSubject}
                      onChange={(e) => setNewSubject(e.target.value)}
                      className="glass-input w-full px-4 py-2.5 rounded-xl"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                        Año de Bachillerato
                      </label>
                      <select
                        value={newYear}
                        onChange={(e) => setNewYear(e.target.value as AcademicYear)}
                        className="glass-input w-full px-4 py-2.5 rounded-xl appearance-none cursor-pointer"
                        style={{ colorScheme: "dark" }}
                      >
                        {YEARS.map((y) => (
                          <option key={y} value={y} className="bg-[#111122]">
                            {y} Año
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                        Sección
                      </label>
                      <select
                        value={newSection}
                        onChange={(e) => setNewSection(e.target.value)}
                        className="glass-input w-full px-4 py-2.5 rounded-xl appearance-none cursor-pointer"
                        style={{ colorScheme: "dark" }}
                      >
                        {SECTIONS.map((sec) => (
                          <option key={sec} value={sec} className="bg-[#111122]">
                            Sección "{sec}"
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex justify-end gap-3 pt-4 border-t border-white/5">
                    <button
                      type="button"
                      onClick={() => setIsAddOpen(false)}
                      className="px-5 py-2.5 rounded-xl text-sm font-semibold border border-white/10 text-gray-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-purple-600 hover:bg-purple-500 text-white shadow-lg cursor-pointer"
                      disabled={isSubmitting}
                    >
                      {isSubmitting ? "Registrando..." : "Registrar"}
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Modal: Class configuration rules per term */}
        {selectedClass && (
          <ClassConfigModal
            isOpen={isConfigOpen}
            onClose={() => {
              setIsConfigOpen(false);
              setSelectedClass(null);
            }}
            onSave={handleSaveConfig}
            classItem={selectedClass}
          />
        )}
      </div>
    </DashboardLayout>
  );
}
