"use client";

import React, { useEffect, useState } from "react";
import { Student, AcademicYear } from "@/lib/types";
import { X, UserPlus, Save } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

interface StudentFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (studentData: Omit<Student, "id" | "createdAt">) => Promise<void>;
  student?: Student | null; // If null/undefined, we are in "Create" mode
}

const YEARS: AcademicYear[] = ["1ro", "2do", "3ro", "4to", "5to"];
const SECTIONS = ["A", "B", "C", "D"];

export default function StudentFormModal({ isOpen, onClose, onSave, student }: StudentFormModalProps) {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [year, setYear] = useState<AcademicYear>("5to");
  const [section, setSection] = useState("A");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (student) {
      setFirstName(student.firstName);
      setLastName(student.lastName);
      setYear(student.year);
      setSection(student.section);
    } else {
      // Clear fields for new student
      setFirstName("");
      setLastName("");
      setYear("5to");
      setSection("A");
    }
    setError(null);
  }, [student, isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    
    if (!firstName.trim() || !lastName.trim()) {
      setError("Nombres y Apellidos son obligatorios.");
      return;
    }

    setIsSubmitting(true);
    try {
      await onSave({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        year,
        section: section.trim().toUpperCase(),
      });
      onClose();
    } catch (err: any) {
      setError(err.message || "Ocurrió un error al guardar.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.5 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/50 backdrop-blur-md"
          />

          {/* Modal Content */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 15 }}
            className="glass-modal w-full max-w-lg rounded-3xl overflow-hidden shadow-2xl relative z-10"
          >
            <div className="flex items-center justify-between px-6 py-5 border-b border-white/5">
              <div className="flex items-center gap-2 text-purple-400">
                <UserPlus className="w-5 h-5" />
                <h3 className="font-bold text-white text-lg">
                  {student ? "Editar Estudiante" : "Registrar Nuevo Estudiante"}
                </h3>
              </div>
              <button
                onClick={onClose}
                className="p-1 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-5">
              {error && (
                <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                    Nombres <span className="text-purple-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Juan Carlos"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className="glass-input w-full px-4 py-2.5 rounded-xl"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                    Apellidos <span className="text-purple-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ej. Pérez Gómez"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className="glass-input w-full px-4 py-2.5 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                    Año de Bachillerato
                  </label>
                  <select
                    value={year}
                    onChange={(e) => setYear(e.target.value as AcademicYear)}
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
                    value={section}
                    onChange={(e) => setSection(e.target.value)}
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
                  onClick={onClose}
                  className="px-5 py-2.5 rounded-xl text-sm font-semibold border border-white/10 text-gray-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
                  disabled={isSubmitting}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-purple-600 hover:bg-purple-500 text-white shadow-lg shadow-purple-600/20 transition-all cursor-pointer"
                  disabled={isSubmitting}
                >
                  <Save className="w-4 h-4" />
                  {isSubmitting ? "Guardando..." : "Guardar"}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
