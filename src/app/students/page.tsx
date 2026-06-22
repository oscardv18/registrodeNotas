"use client";

import React, { useEffect, useState } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { studentService } from "@/lib/firebase";
import { Student, AcademicYear } from "@/lib/types";
import {
  Search,
  UserPlus,
  Edit2,
  Trash2,
  Download,
  Upload,
  RefreshCw,
  Users,
  Grid,
  Filter,
  X,
  FileSpreadsheet,
} from "lucide-react";
import StudentFormModal from "@/components/StudentFormModal";
import ConfirmDeleteModal from "@/components/ConfirmDeleteModal";
import ExcelImport from "@/components/ExcelImport";
import * as XLSX from "xlsx";
import { motion, AnimatePresence } from "framer-motion";

const YEARS: (AcademicYear | "TODOS")[] = ["TODOS", "1ro", "2do", "3ro", "4to", "5to"];
const SECTIONS = ["TODOS", "A", "B", "C", "D"];

export default function StudentsPage() {
  const [students, setStudents] = useState<Student[]>([]);
  const [filteredStudents, setFilteredStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Search & Filter State
  const [search, setSearch] = useState("");
  const [selectedYear, setSelectedYear] = useState<AcademicYear | "TODOS">("TODOS");
  const [selectedSection, setSelectedSection] = useState<string>("TODOS");

  // Modals state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);

  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [deletingStudent, setDeletingStudent] = useState<Student | null>(null);

  const [isImportOpen, setIsImportOpen] = useState(false);

  const loadStudents = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await studentService.getAll();
      // Sort alphabetically by last name then first name
      const sorted = data.sort((a, b) => {
        const nameA = `${a.lastName} ${a.firstName}`.toLowerCase();
        const nameB = `${b.lastName} ${b.firstName}`.toLowerCase();
        return nameA.localeCompare(nameB);
      });
      setStudents(sorted);
    } catch (err: any) {
      setError("No se pudieron cargar los estudiantes.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStudents();
  }, []);

  // Filter application logic
  useEffect(() => {
    let result = [...students];

    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(
        (s) =>
          s.firstName.toLowerCase().includes(q) ||
          s.lastName.toLowerCase().includes(q)
      );
    }

    if (selectedYear !== "TODOS") {
      result = result.filter((s) => s.year === selectedYear);
    }

    if (selectedSection !== "TODOS") {
      result = result.filter((s) => s.section === selectedSection);
    }

    setFilteredStudents(result);
  }, [students, search, selectedYear, selectedSection]);

  const handleSaveStudent = async (studentData: Omit<Student, "id" | "createdAt">) => {
    if (editingStudent) {
      // Update
      const updated = await studentService.update(editingStudent.id, studentData);
      setStudents((prev) => prev.map((s) => (s.id === editingStudent.id ? updated : s)));
    } else {
      // Create
      const created = await studentService.create(studentData);
      setStudents((prev) => [...prev, created].sort((a, b) => {
        const nameA = `${a.lastName} ${a.firstName}`.toLowerCase();
        const nameB = `${b.lastName} ${b.firstName}`.toLowerCase();
        return nameA.localeCompare(nameB);
      }));
    }
    setIsFormOpen(false);
    setEditingStudent(null);
  };

  const handleDeleteStudent = async () => {
    if (!deletingStudent) return;
    await studentService.delete(deletingStudent.id);
    setStudents((prev) => prev.filter((s) => s.id !== deletingStudent.id));
    setIsDeleteOpen(false);
    setDeletingStudent(null);
  };

  const handleExcelImport = async (importedStudents: Omit<Student, "id" | "createdAt">[]) => {
    // Save all imported students
    const promises = importedStudents.map((s) => studentService.create(s));
    await Promise.all(promises);
    await loadStudents();
    setIsImportOpen(false);
  };

  const exportToExcel = () => {
    const dataToExport = filteredStudents.map((s, idx) => ({
      Nro: idx + 1,
      Nombres: s.firstName,
      Apellidos: s.lastName,
      Año: `${s.year} Año`,
      Sección: s.section,
      "Fecha de Registro": new Date(s.createdAt).toLocaleDateString(),
    }));

    const ws = XLSX.utils.json_to_sheet(dataToExport);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Estudiantes");
    
    // Fit columns size
    const maxLens = Object.keys(dataToExport[0] || {}).map((key) => {
      return Math.max(
        key.length,
        ...dataToExport.map((row: any) => String(row[key] || "").length)
      );
    });
    ws["!cols"] = maxLens.map((l) => ({ wch: l + 3 }));

    XLSX.writeFile(wb, "listado_estudiantes.xlsx");
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Page Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold text-white flex items-center gap-3 tracking-tight">
              <Users className="w-8 h-8 text-purple-400 shrink-0" />
              Matrícula de Estudiantes
            </h1>
            <p className="text-gray-400 text-sm mt-1">
              Registra, migra secciones y gestiona el censo de estudiantes del bachillerato.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              onClick={() => setIsImportOpen(true)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/10 text-xs font-semibold text-gray-300 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Importar Excel</span>
            </button>

            <button
              onClick={exportToExcel}
              disabled={filteredStudents.length === 0}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/10 text-xs font-semibold text-gray-300 hover:text-white hover:bg-white/5 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Exportar Excel</span>
            </button>

            <button
              onClick={() => {
                setEditingStudent(null);
                setIsFormOpen(true);
              }}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold bg-purple-600 hover:bg-purple-500 text-white shadow-lg shadow-purple-600/20 transition-all cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>Registrar Estudiante</span>
            </button>
          </div>
        </div>

        {/* Filters Panel */}
        <div className="glass-panel rounded-2xl p-5 shadow-lg space-y-4">
          <div className="flex items-center justify-between border-b border-white/5 pb-3">
            <span className="text-xs font-bold uppercase tracking-wider text-purple-400 flex items-center gap-1.5">
              <Filter className="w-4 h-4" /> Filtros de Búsqueda
            </span>
            <button
              onClick={() => {
                setSearch("");
                setSelectedYear("TODOS");
                setSelectedSection("TODOS");
              }}
              className="text-[11px] font-semibold text-gray-400 hover:text-white transition-colors cursor-pointer"
            >
              Limpiar Filtros
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            {/* Search input */}
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                placeholder="Buscar por cédula o nombre..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="glass-input w-full pl-10 pr-4 py-2.5 text-xs rounded-xl"
              />
            </div>

            {/* Year selector */}
            <div>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value as AcademicYear | "TODOS")}
                className="glass-input w-full px-4 py-2.5 text-xs rounded-xl cursor-pointer"
                style={{ colorScheme: "dark" }}
              >
                {YEARS.map((y) => (
                  <option key={y} value={y} className="bg-[#111122]">
                    {y === "TODOS" ? "Todos los Años" : `${y} Año`}
                  </option>
                ))}
              </select>
            </div>

            {/* Section selector */}
            <div>
              <select
                value={selectedSection}
                onChange={(e) => setSelectedSection(e.target.value)}
                className="glass-input w-full px-4 py-2.5 text-xs rounded-xl cursor-pointer"
                style={{ colorScheme: "dark" }}
              >
                {SECTIONS.map((sec) => (
                  <option key={sec} value={sec} className="bg-[#111122]">
                    {sec === "TODOS" ? "Todas las Secciones" : `Sección "${sec}"`}
                  </option>
                ))}
              </select>
            </div>

            {/* Total Indicator */}
            <div className="flex items-center justify-end sm:col-span-2 md:col-span-1">
              <span className="text-xs font-semibold text-gray-400 bg-white/5 border border-white/5 py-2.5 px-4 rounded-xl block text-center w-full md:w-auto">
                Total: <span className="text-white font-mono">{filteredStudents.length}</span> / {students.length}
              </span>
            </div>
          </div>
        </div>

        {/* Students Table */}
        <div className="glass-panel rounded-2xl overflow-hidden shadow-xl border border-white/5">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-white/5 text-gray-400 border-b border-white/5 text-xs font-semibold uppercase tracking-wider">
                  <th className="p-4 w-16 text-center">N°</th>
                  <th className="p-4">Estudiante</th>
                  <th className="p-4">Año</th>
                  <th className="p-4">Sección</th>
                  <th className="p-4">Fecha Censo</th>
                  <th className="p-4 text-center">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={6} className="p-12 text-center text-gray-400 text-sm">
                      <div className="flex flex-col items-center space-y-3.5 justify-center">
                        <div className="w-8 h-8 rounded-full border-2 border-t-transparent border-purple-500 animate-spin" />
                        <span>Cargando listado...</span>
                      </div>
                    </td>
                  </tr>
                ) : students.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-16 text-center text-gray-400 text-sm">
                      <div className="max-w-md mx-auto space-y-4">
                        <Users className="w-12 h-12 mx-auto text-purple-400/60" />
                        <div>
                          <p className="font-semibold text-white text-base">No hay estudiantes registrados</p>
                          <p className="text-xs text-gray-500 leading-relaxed mt-1">
                            Comienza importando una nómina desde un archivo Excel/CSV o registra alumnos de forma manual.
                          </p>
                        </div>
                        <div className="flex justify-center gap-3">
                          <button
                            onClick={() => setIsImportOpen(true)}
                            className="flex items-center gap-1.5 bg-purple-600/25 border border-purple-500/35 hover:bg-purple-600 hover:text-white text-purple-400 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-all"
                          >
                            <Upload className="w-4 h-4" />
                            <span>Importar Excel</span>
                          </button>
                          <button
                            onClick={() => {
                              setEditingStudent(null);
                              setIsFormOpen(true);
                            }}
                            className="flex items-center gap-1.5 bg-white/5 border border-white/10 hover:bg-white/10 text-white px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-all"
                          >
                            <UserPlus className="w-4 h-4" />
                            <span>Registrar Manual</span>
                          </button>
                        </div>
                      </div>
                    </td>
                  </tr>
                ) : filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-16 text-center text-gray-400 text-sm">
                      <div className="max-w-xs mx-auto space-y-2">
                        <Grid className="w-10 h-10 mx-auto text-gray-600" />
                        <p className="font-semibold text-white">No se hallaron estudiantes</p>
                        <p className="text-xs text-gray-500 leading-relaxed">
                          Intenta modificar los filtros de búsqueda o limpia los filtros para ver todos.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map((student, index) => (
                    <tr
                      key={student.id}
                      className="border-b border-white/5 hover:bg-white/5 transition-colors text-sm text-gray-300"
                    >
                      <td className="p-4 text-center font-mono font-medium text-gray-500">{index + 1}</td>
                      <td className="p-4">
                        <span className="font-semibold text-white">
                          {student.lastName}, {student.firstName}
                        </span>
                      </td>
                      <td className="p-4">
                        <span className="px-2.5 py-1 text-xs rounded-full bg-purple-500/10 border border-purple-500/20 text-purple-400 font-medium">
                          {student.year} Año
                        </span>
                      </td>
                      <td className="p-4">
                        <span className="px-2.5 py-1 text-xs rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 font-mono font-medium">
                          {student.section}
                        </span>
                      </td>
                      <td className="p-4 text-xs text-gray-500">
                        {new Date(student.createdAt).toLocaleDateString()}
                      </td>
                      <td className="p-4">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => {
                              setEditingStudent(student);
                              setIsFormOpen(true);
                            }}
                            className="p-2 rounded-xl text-gray-400 hover:text-white hover:bg-white/5 border border-transparent hover:border-white/5 transition-all cursor-pointer"
                            title="Editar estudiante / Cambiar sección"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => {
                              setDeletingStudent(student);
                              setIsDeleteOpen(true);
                            }}
                            className="p-2 rounded-xl text-red-400 hover:text-red-300 hover:bg-red-500/10 border border-transparent hover:border-red-500/10 transition-all cursor-pointer"
                            title="Eliminar estudiante"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Modal: Student Registration / Modification */}
        <StudentFormModal
          isOpen={isFormOpen}
          onClose={() => {
            setIsFormOpen(false);
            setEditingStudent(null);
          }}
          onSave={handleSaveStudent}
          student={editingStudent}
        />

        {/* Modal: Student Deletion Confirmation */}
        <ConfirmDeleteModal
          isOpen={isDeleteOpen}
          onClose={() => {
            setIsDeleteOpen(false);
            setDeletingStudent(null);
          }}
          onConfirm={handleDeleteStudent}
          title="Eliminar Estudiante"
          description={`¿Estás seguro de que deseas eliminar a ${deletingStudent?.firstName} ${deletingStudent?.lastName}? Esta acción es irreversible y ELIMINARÁ permanentemente sus datos y todas sus notas registradas en todos los lapsos.`}
        />

        {/* Modal: Excel Bulk Import */}
        <AnimatePresence>
          {isImportOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              {/* Backdrop */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 0.5 }}
                exit={{ opacity: 0 }}
                onClick={() => setIsImportOpen(false)}
                className="fixed inset-0 bg-black/50 backdrop-blur-md"
              />

              {/* Modal Container */}
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 15 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 15 }}
                className="glass-modal w-full max-w-lg rounded-3xl overflow-hidden shadow-2xl relative z-10"
              >
                <div className="flex items-center justify-between px-6 py-5 border-b border-white/5">
                  <div className="flex items-center gap-2 text-purple-400">
                    <FileSpreadsheet className="w-5 h-5" />
                    <h3 className="font-bold text-white text-lg">Importar Lote desde Excel</h3>
                  </div>
                  <button
                    onClick={() => setIsImportOpen(false)}
                    className="p-1 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="p-6">
                  <ExcelImport onImport={handleExcelImport} />
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    </DashboardLayout>
  );
}
