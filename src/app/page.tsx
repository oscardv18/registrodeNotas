"use client";

import React, { useEffect, useState } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { useAuth } from "@/context/AuthContext";
import { classService, studentService, gradeService } from "@/lib/firebase";
import { Class, Student, GradeRecord, TermName, AcademicYear } from "@/lib/types";
import {
  Users,
  GraduationCap,
  TrendingUp,
  Award,
  BookOpen,
  Calendar,
  ChevronRight,
  ArrowRight,
  School,
  ArrowUpRight,
  FileSpreadsheet,
  Download,
  CheckCircle,
} from "lucide-react";
import Link from "next/link";
import { motion } from "framer-motion";
import { exportConsolidatedExcel } from "@/lib/excelGenerator";

const YEARS: { key: AcademicYear; label: string }[] = [
  { key: "1ro", label: "1er Año" },
  { key: "2do", label: "2do Año" },
  { key: "3ro", label: "3er Año" },
  { key: "4to", label: "4to Año" },
  { key: "5to", label: "5to Año" },
];

export default function HomePage() {
  const { user } = useAuth();
  const [classes, setClasses] = useState<Class[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);

  // Export Master Modal state & filters
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [exportScope, setExportScope] = useState<"term" | "full">("full");
  const [selectedTerm, setSelectedTerm] = useState<TermName>("1er Lapso");
  const [exportProgress, setExportProgress] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [availableSections, setAvailableSections] = useState<string[]>([]);
  const [selectedYears, setSelectedYears] = useState<AcademicYear[]>(["1ro", "2do", "3ro", "4to", "5to"]);
  const [selectedSections, setSelectedSections] = useState<string[]>([]);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("nuked") === "true") {
        setSuccessMessage("Base de datos borrada con éxito. Todo el roster y las calificaciones han sido purgados de la nube.");
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    }
  }, []);

  const handleToggleYear = (yr: AcademicYear) => {
    setSelectedYears((prev) =>
      prev.includes(yr) ? prev.filter((y) => y !== yr) : [...prev, yr]
    );
  };

  const handleToggleAllYears = () => {
    if (selectedYears.length === 5) {
      setSelectedYears([]);
    } else {
      setSelectedYears(["1ro", "2do", "3ro", "4to", "5to"]);
    }
  };

  const handleToggleSection = (sec: string) => {
    setSelectedSections((prev) =>
      prev.includes(sec) ? prev.filter((s) => s !== sec) : [...prev, sec]
    );
  };

  const handleToggleAllSections = () => {
    if (selectedSections.length === availableSections.length) {
      setSelectedSections([]);
    } else {
      setSelectedSections([...availableSections]);
    }
  };

  const handleExecuteExport = async () => {
    setIsExporting(true);
    setExportProgress("Iniciando exportación...");
    try {
      const professorName = (user?.displayName || user?.email || "ING. OSCAR DÍAZ").toUpperCase();
      const filteredClasses = classes.filter(
        (c) => selectedYears.includes(c.year) && selectedSections.includes(c.section.toUpperCase())
      );
      await exportConsolidatedExcel(
        exportScope,
        exportScope === "term" ? selectedTerm : undefined,
        filteredClasses,
        students,
        gradeService,
        professorName,
        (progressText) => setExportProgress(progressText)
      );
      setExportProgress(null);
      setIsExportModalOpen(false);
    } catch (e: any) {
      console.error("Error exporting master grade sheet", e);
      setExportProgress(`Error: ${e.message || "No se pudo generar el archivo"}`);
    } finally {
      setIsExporting(false);
    }
  };

  // Global metrics
  const [globalAvg, setGlobalAvg] = useState(0);
  const [globalPassRate, setGlobalPassRate] = useState(0);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const classList = await classService.getAll();
        const studentList = await studentService.getAll();

        setClasses(classList);
        setStudents(studentList);

        const uniqueSecs = Array.from(new Set(classList.map((c) => c.section.toUpperCase()))).sort();
        setAvailableSections(uniqueSecs);
        setSelectedSections(uniqueSecs);

        // Fetch all grades to compute global stats
        let totalSum = 0;
        let totalCount = 0;
        let passCount = 0;

        const allGradesPromises = classList.map((c) => gradeService.getForClass(c.id));
        const allGradesResults = await Promise.all(allGradesPromises);

        allGradesResults.forEach((records, classIdx) => {
          const currentClass = classList[classIdx];
          records.forEach((record) => {
            // Check grades for 1er Lapso (usually has most pre-seeded grades)
            const termData = record.terms["1er Lapso"];
            if (termData && (Object.keys(termData.evaluations).length > 0 || Object.keys(termData.traits).length > 0)) {
              // Recalculate
              let academicSum = 0;
              let academicCount = 0;
              const evalsCount = currentClass.termConfigs["1er Lapso"].evaluationsCount;
              
              for (let i = 0; i < evalsCount; i++) {
                const grade = termData.evaluations[`eval_${i}`];
                if (grade !== undefined && grade !== null && typeof grade === "number") {
                  academicSum += grade;
                  academicCount++;
                }
              }
              const academicAvg = academicCount > 0 ? academicSum / academicCount : 0;

              let traitsSum = 0;
              const traitList = currentClass.termConfigs["1er Lapso"].traits;
              const traitWeight = currentClass.termConfigs["1er Lapso"].traitWeight;
              
              traitList.forEach((trait) => {
                const grade = termData.traits[trait.name];
                if (grade !== undefined && grade !== null && typeof grade === "number") {
                  traitsSum += grade;
                }
              });

              let finalGrade = 0;
              if (traitList.length === 0 || traitWeight === 0) {
                finalGrade = academicAvg;
              } else {
                const academicWeight = 100 - traitWeight;
                finalGrade = (academicAvg * academicWeight) / 100 + traitsSum;
              }

              const finalGradeRounded = Math.min(20, Math.max(0, Math.round(finalGrade)));

              totalSum += finalGrade;
              totalCount++;
              if (finalGradeRounded >= 10) {
                passCount++;
              }
            }
          });
        });

        setGlobalAvg(totalCount > 0 ? totalSum / totalCount : 0);
        setGlobalPassRate(totalCount > 0 ? (passCount / totalCount) * 100 : 0);
      } catch (e) {
        console.error("Error loading global metrics", e);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  // Calculate year counts
  const yearDistribution = ["1ro", "2do", "3ro", "4to", "5to"].map((yr) => {
    const count = students.filter((s) => s.year === yr).length;
    const pct = students.length > 0 ? (count / students.length) * 100 : 0;
    return { name: yr, count, pct };
  });

  return (
    <DashboardLayout>
      <div className="space-y-8">
        {/* Success message toast notification */}
        {successMessage && (
          <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-semibold flex items-center justify-between shadow-lg animate-fadeIn">
            <div className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 shrink-0" />
              <span>{successMessage}</span>
            </div>
            <button
              onClick={() => setSuccessMessage(null)}
              className="text-emerald-400 hover:text-emerald-300 transition-colors font-bold cursor-pointer text-base leading-none"
            >
              &times;
            </button>
          </div>
        )}

        {/* Welcome Banner */}
        <div className="relative rounded-3xl overflow-hidden glass-panel p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-2xl">
          <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
            <School className="w-48 h-48 text-purple-400" />
          </div>
          <div className="space-y-2 relative z-10">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-purple-400">
              <Calendar className="w-4 h-4" />
              <span>Año Escolar 2025 - 2026</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
              ¡Bienvenido, {user?.displayName || "Profesor"}!
            </h1>
            <p className="text-gray-300 text-sm max-w-xl leading-relaxed">
              Academia Grades centraliza el control de notas, realiza ponderaciones automáticas en tiempo real y calcula los lapsos lectivos del bachillerato.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 relative z-10 shrink-0">
            <button
              onClick={() => setIsExportModalOpen(true)}
              className="flex items-center justify-center gap-1.5 px-5 py-3 rounded-xl bg-purple-600 hover:bg-purple-500 text-white shadow-lg shadow-purple-600/10 transition-all cursor-pointer font-semibold text-xs"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Exportar Master</span>
            </button>
            <Link
              href="/students"
              className="flex items-center justify-center gap-1.5 px-5 py-3 rounded-xl border border-white/10 text-xs font-semibold text-gray-300 hover:text-white hover:bg-white/5 transition-colors"
            >
              <span>Matrícula</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/classes"
              className="flex items-center justify-center gap-1.5 px-5 py-3 rounded-xl border border-white/10 text-xs font-semibold text-gray-300 hover:text-white hover:bg-white/5 transition-colors"
            >
              <span>Asignaturas</span>
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

        {/* Global Statistics Cards */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="h-24 glass-panel rounded-2xl animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {/* Stat 1 */}
            <div className="glass-panel rounded-3xl p-5 flex items-center justify-between shadow-lg">
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block">Matrícula Escolar</span>
                <span className="text-3xl font-extrabold text-white font-mono">{students.length}</span>
                <span className="text-[10px] text-gray-400 block">Alumnos censados</span>
              </div>
              <div className="p-4 bg-purple-500/10 border border-purple-500/20 text-purple-400 rounded-2xl">
                <Users className="w-6 h-6" />
              </div>
            </div>

            {/* Stat 2 */}
            <div className="glass-panel rounded-3xl p-5 flex items-center justify-between shadow-lg">
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block">Asignaturas Activas</span>
                <span className="text-3xl font-extrabold text-white font-mono">{classes.length}</span>
                <span className="text-[10px] text-gray-400 block">Cursos administrados</span>
              </div>
              <div className="p-4 bg-purple-500/10 border border-purple-500/20 text-purple-400 rounded-2xl">
                <GraduationCap className="w-6 h-6" />
              </div>
            </div>

            {/* Stat 3 */}
            <div className="glass-panel rounded-3xl p-5 flex items-center justify-between shadow-lg">
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block">Rendimiento Promedio</span>
                <span className="text-3xl font-extrabold text-white font-mono">
                  {globalAvg > 0 ? globalAvg.toFixed(2) : "—"}
                </span>
                <span className="text-[10px] text-gray-400 block">Sobre 20 pts de escala</span>
              </div>
              <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-2xl">
                <TrendingUp className="w-6 h-6" />
              </div>
            </div>

            {/* Stat 4 */}
            <div className="glass-panel rounded-3xl p-5 flex items-center justify-between shadow-lg">
              <div className="space-y-1.5">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block">Índice de Aprobación</span>
                <span className="text-3xl font-extrabold text-emerald-400 font-mono">
                  {globalPassRate > 0 ? `${globalPassRate.toFixed(1)}%` : "—"}
                </span>
                <span className="text-[10px] text-gray-400 block">Alumnos con nota &ge; 10</span>
              </div>
              <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-2xl">
                <Award className="w-6 h-6" />
              </div>
            </div>
          </div>
        )}

        {/* Dynamic Panels */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Year Distribution Chart */}
          <div className="glass-panel rounded-3xl p-6 shadow-xl space-y-4 lg:col-span-1">
            <div>
              <h3 className="font-bold text-white text-base">Distribución por Año</h3>
              <p className="text-xs text-gray-400 mt-1">Porcentaje de estudiantes inscritos por año de bachillerato.</p>
            </div>
            {loading ? (
              <div className="space-y-4 pt-4">
                {Array.from({ length: 5 }).map((_, idx) => (
                  <div key={idx} className="h-6 bg-white/5 rounded-lg animate-pulse" />
                ))}
              </div>
            ) : (
              <div className="space-y-4 pt-2">
                {yearDistribution.map((item) => (
                  <div key={item.name} className="space-y-1.5">
                    <div className="flex justify-between text-xs font-semibold text-gray-300">
                      <span>{item.name} Año</span>
                      <span className="font-mono text-gray-400">
                        {item.count} estudiantes ({item.pct.toFixed(0)}%)
                      </span>
                    </div>
                    <div className="h-2 w-full bg-white/5 rounded-full overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${item.pct}%` }}
                        transition={{ duration: 0.8, ease: "easeOut" }}
                        className="h-full bg-purple-500 rounded-full"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Quick Access to Classes / Courses */}
          <div className="glass-panel rounded-3xl p-6 shadow-xl space-y-4 lg:col-span-2">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-white text-base">Asignaturas de Evaluación</h3>
                <p className="text-xs text-gray-400 mt-1">Planillas de notas más recientes.</p>
              </div>
              <Link
                href="/classes"
                className="text-xs font-semibold text-purple-400 hover:text-purple-300 flex items-center gap-1"
              >
                <span>Ver todas</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {loading ? (
              <div className="space-y-3 pt-2">
                {Array.from({ length: 3 }).map((_, idx) => (
                  <div key={idx} className="h-16 bg-white/5 rounded-2xl animate-pulse" />
                ))}
              </div>
            ) : classes.length === 0 ? (
              <p className="text-xs text-gray-500 italic p-12 text-center">
                Aún no tienes asignaturas registradas. Registra una para comenzar.
              </p>
            ) : (
              <div className="space-y-3 pt-2">
                {classes.slice(0, 3).map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between p-4 rounded-2xl bg-white/[0.02] border border-white/5 hover:border-purple-500/20 hover:bg-white/[0.04] transition-all group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 bg-purple-500/10 border border-purple-500/20 text-purple-400 rounded-xl group-hover:bg-purple-600 group-hover:text-white transition-all">
                        <BookOpen className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="font-bold text-white text-sm block">{c.subject}</span>
                        <span className="text-[10px] text-gray-400 uppercase tracking-wide">
                          {c.year} Año — Sección "{c.section}"
                        </span>
                      </div>
                    </div>

                    <Link
                      href={`/grades/${c.id}`}
                      className="flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-purple-400 hover:text-purple-300 bg-purple-500/10 border border-purple-500/15 rounded-xl hover:bg-purple-500/20 transition-all"
                    >
                      <span>Planilla</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {isExportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* Backdrop blur overlay */}
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-sm transition-opacity"
            onClick={() => !isExporting && setIsExportModalOpen(false)}
          />

          {/* Modal Container */}
          <div className="relative w-full max-w-md overflow-hidden rounded-3xl bg-zinc-950 border border-white/10 shadow-2xl p-6 z-10 space-y-6">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-purple-400">
                <FileSpreadsheet className="w-5 h-5" />
                <h3 className="text-lg font-bold text-white">Exportar Planilla Master</h3>
              </div>
              <p className="text-xs text-gray-400 leading-normal">
                Descarga un único archivo Excel consolidado con múltiples pestañas para todos los cursos y secciones.
              </p>
            </div>

            <div className="space-y-4">
              {/* Scope Selection */}
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block">Alcance del Reporte</label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setExportScope("full")}
                    disabled={isExporting}
                    className={`p-4 rounded-2xl border text-left flex flex-col justify-between h-24 transition-all cursor-pointer ${
                      exportScope === "full"
                        ? "bg-purple-500/10 border-purple-500 text-white"
                        : "bg-white/[0.01] border-white/5 text-gray-400 hover:bg-white/[0.03]"
                    }`}
                  >
                    <span className="text-xs font-bold block">Año Completo</span>
                    <span className="text-[10px] text-gray-400 leading-normal block">Consolidado de los 3 Momentos de forma vertical</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setExportScope("term")}
                    disabled={isExporting}
                    className={`p-4 rounded-2xl border text-left flex flex-col justify-between h-24 transition-all cursor-pointer ${
                      exportScope === "term"
                        ? "bg-purple-500/10 border-purple-500 text-white"
                        : "bg-white/[0.01] border-white/5 text-gray-400 hover:bg-white/[0.03]"
                    }`}
                  >
                    <span className="text-xs font-bold block">Lapso Específico</span>
                    <span className="text-[10px] text-gray-400 leading-normal block">Notas y promedios solo de un lapso lectivo</span>
                  </button>
                </div>
              </div>

              {/* Term Picker (Conditional) */}
              {exportScope === "term" && (
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block">Seleccionar Lapso</label>
                  <div className="grid grid-cols-3 gap-2">
                    {(["1er Lapso", "2do Lapso", "3er Lapso"] as TermName[]).map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => setSelectedTerm(term)}
                        disabled={isExporting}
                        className={`py-2 px-3 rounded-xl border text-xs font-semibold text-center transition-all cursor-pointer ${
                          selectedTerm === term
                            ? "bg-purple-500/20 border-purple-500/50 text-purple-300 shadow-md"
                            : "bg-white/[0.01] border-white/5 text-gray-400 hover:bg-white/[0.03]"
                        }`}
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Advanced Multi-Selection Filters */}
              <div className="space-y-4 border-t border-b border-white/5 py-4">
                {/* Year Filter */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block">Años (Cursos)</label>
                    <button
                      type="button"
                      onClick={handleToggleAllYears}
                      disabled={isExporting}
                      className="text-[10px] font-bold text-purple-400 hover:text-purple-300 transition-colors cursor-pointer"
                    >
                      {selectedYears.length === 5 ? "Deseleccionar Todos" : "Seleccionar Todos"}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {YEARS.map((yr) => {
                      const isSelected = selectedYears.includes(yr.key);
                      return (
                        <button
                          key={yr.key}
                          type="button"
                          onClick={() => handleToggleYear(yr.key)}
                          disabled={isExporting}
                          className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                            isSelected
                              ? "bg-purple-500/20 border-purple-500/50 text-purple-300 shadow-md"
                              : "bg-white/[0.01] border-white/5 text-gray-400 hover:bg-white/[0.03]"
                          }`}
                        >
                          {yr.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Section Filter */}
                {availableSections.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block">Secciones</label>
                      <button
                        type="button"
                        onClick={handleToggleAllSections}
                        disabled={isExporting}
                        className="text-[10px] font-bold text-purple-400 hover:text-purple-300 transition-colors cursor-pointer"
                      >
                        {selectedSections.length === availableSections.length ? "Deseleccionar Todas" : "Seleccionar Todas"}
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {availableSections.map((sec) => {
                        const isSelected = selectedSections.includes(sec);
                        return (
                          <button
                            key={sec}
                            type="button"
                            onClick={() => handleToggleSection(sec)}
                            disabled={isExporting}
                            className={`px-3.5 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                              isSelected
                                ? "bg-purple-500/20 border-purple-500/50 text-purple-300 shadow-md"
                                : "bg-white/[0.01] border-white/5 text-gray-400 hover:bg-white/[0.03]"
                            }`}
                          >
                            Sección "{sec}"
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Dynamic Live Summary Text */}
              <div className="text-center bg-white/[0.01] border border-white/5 rounded-2xl p-3">
                <span className="text-[9px] font-bold text-gray-400 uppercase tracking-widest block">Resumen de Filtros</span>
                <p className="text-xs font-semibold text-purple-400 mt-1 leading-relaxed">
                  {classes.filter((c) => selectedYears.includes(c.year) && selectedSections.includes(c.section.toUpperCase())).length === 0
                    ? "Ninguna asignatura coincide con los filtros seleccionados."
                    : `Listo para exportar: ${
                        classes.filter((c) => selectedYears.includes(c.year) && selectedSections.includes(c.section.toUpperCase())).length
                      } asignatura(s) (${
                        Array.from(new Set(classes.filter((c) => selectedYears.includes(c.year) && selectedSections.includes(c.section.toUpperCase())).map((c) => c.year))).length
                      } Años, ${
                        Array.from(new Set(classes.filter((c) => selectedYears.includes(c.year) && selectedSections.includes(c.section.toUpperCase())).map((c) => c.section))).length
                      } Secciones) en 1 archivo Excel.`}
                </p>
              </div>
            </div>

            {/* Progress / Status */}
            {exportProgress && (
              <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 flex items-center gap-3">
                <div className="w-4 h-4 rounded-full border-2 border-t-transparent border-purple-500 animate-spin shrink-0" />
                <span className="text-xs text-gray-400 font-mono">{exportProgress}</span>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex gap-3 justify-end pt-2">
              <button
                type="button"
                onClick={() => setIsExportModalOpen(false)}
                disabled={isExporting}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-400 hover:text-white transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleExecuteExport}
                disabled={
                  isExporting ||
                  classes.filter((c) => selectedYears.includes(c.year) && selectedSections.includes(c.section.toUpperCase())).length === 0
                }
                className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white shadow-lg transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isExporting ? (
                  <>
                    <div className="w-3.5 h-3.5 rounded-full border-2 border-t-transparent border-white animate-spin" />
                    <span>Exportando...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>Descargar Planilla</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
