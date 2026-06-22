"use client";

import React, { useState, useRef } from "react";
import * as XLSX from "xlsx";
import { Upload, FileText, CheckCircle2, AlertCircle, X, Eye, Users, Check, Loader2 } from "lucide-react";
import { Student, AcademicYear, TermName } from "@/lib/types";
import { motion, AnimatePresence } from "framer-motion";

interface ExcelImportProps {
  onImport: (students: Omit<Student, "id" | "createdAt">[]) => Promise<void>;
}

// Helper to parse Spanish names: Lastnames Firstnames
function parseFullName(fullName: string) {
  // Clean string and strip suffixes like (N), (NUEVO), (NUEVA), (NUEVOS), (NUEVAS)
  const cleaned = fullName
    .replace(/\s*\((?:N|NUEVO|NUEVA|NUEVOS|NUEVAS)\)\s*$/i, "")
    .trim()
    .replace(/\s+/g, " ");

  if (cleaned.includes(",")) {
    const parts = cleaned.split(",");
    return {
      lastName: parts[0].trim(),
      firstName: parts.slice(1).join(",").trim(),
    };
  }

  const words = cleaned.split(" ");
  if (words.length <= 1) {
    return { lastName: cleaned, firstName: cleaned || "Estudiante" };
  }

  if (words.length === 2) {
    return { lastName: words[0], firstName: words[1] };
  }

  if (words.length === 3) {
    // Convention: First 2 words are Surnames, 3rd is First name
    return { lastName: `${words[0]} ${words[1]}`, firstName: words[2] };
  }

  // 4 or more words: e.g. "BARAJAS QUEREGUAN JOSUE ALEJANDRO" -> Surname: BARAJAS QUEREGUAN, Firstname: JOSUE ALEJANDRO
  return {
    lastName: `${words[0]} ${words[1]}`,
    firstName: words.slice(2).join(" "),
  };
}

const mapYear = (rawYear: string): AcademicYear | null => {
  const clean = rawYear.trim().toUpperCase();
  if (clean.startsWith("1")) return "1ro";
  if (clean.startsWith("2")) return "2do";
  if (clean.startsWith("3")) return "3ro";
  if (clean.startsWith("4")) return "4to";
  if (clean.startsWith("5")) return "5to";
  return null;
};

export default function ExcelImport({ onImport }: ExcelImportProps) {
  const [dragActive, setDragActive] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [parsedStudents, setParsedStudents] = useState<Omit<Student, "id" | "createdAt">[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isModalOpen, setModalOpen] = useState(false);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const processFile = (selectedFile: File) => {
    setError(null);
    setSuccess(null);
    setFile(selectedFile);
    setIsProcessing(true);

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = e.target?.result;
        const workbook = XLSX.read(data, { type: "binary" });
        const allStudents: Omit<Student, "id" | "createdAt">[] = [];

        workbook.SheetNames.forEach((sheetName) => {
          const sheet = workbook.Sheets[sheetName];
          if (!sheet || !sheet["!ref"]) return;

          const range = XLSX.utils.decode_range(sheet["!ref"]);
          let currentYear: AcademicYear | null = null;
          let currentSection: string | null = null;
          let currentTerm: TermName = "1er Lapso";

          // Scan top rows (first 10) for MOMENTO metadata
          for (let r = range.s.r; r <= Math.min(range.e.r, 10); r++) {
            for (let c = range.s.c; c <= range.e.c; c++) {
              const cellRef = XLSX.utils.encode_cell({ r, c });
              const cell = sheet[cellRef];
              if (cell && typeof cell.v === "string") {
                const text = cell.v.trim();
                const momentMatch = text.match(/MOMENTO:\s*([^\s]+)/i);
                if (momentMatch) {
                  const m = momentMatch[1].toUpperCase();
                  if (m.includes("III") || m === "3") {
                    currentTerm = "3er Lapso";
                  } else if (m.includes("II") || m === "2") {
                    currentTerm = "2do Lapso";
                  } else if (m.includes("I") || m === "1") {
                    currentTerm = "1er Lapso";
                  }
                }
              }
            }
          }

          for (let r = range.s.r; r <= range.e.r; r++) {
            // 1. Scan row for CURSO: [Año] SECCION: [Sección] metadata
            let foundMetaInRow = false;
            for (let c = range.s.c; c <= range.e.c; c++) {
              const cellRef = XLSX.utils.encode_cell({ r, c });
              const cell = sheet[cellRef];
              if (cell && typeof cell.v === "string") {
                const text = cell.v.trim();
                const match = text.match(/CURSO:\s*([^\s]+)\s+SECCION:\s*["']?\s*([A-Z])\s*["']?/i);
                if (match) {
                  const parsedYear = mapYear(match[1]);
                  const parsedSection = match[2].trim().toUpperCase();
                  if (parsedYear && parsedSection) {
                    currentYear = parsedYear;
                    currentSection = parsedSection;
                    foundMetaInRow = true;
                    break;
                  }
                }
              }
            }

            if (foundMetaInRow) continue;

            // 2. Scan for APELLIDOS Y NOMBRES roster header & Metodología column
            let rosterColIdx = -1;
            let methodologyColIdx = -1;
            for (let c = range.s.c; c <= range.e.c; c++) {
              const cellRef = XLSX.utils.encode_cell({ r, c });
              const cell = sheet[cellRef];
              if (cell && typeof cell.v === "string") {
                const valUpper = cell.v.trim().toUpperCase();
                if (valUpper === "APELLIDOS Y NOMBRES") {
                  rosterColIdx = c;
                }
                if (valUpper.includes("METODOLO")) {
                  methodologyColIdx = c;
                }
              }
            }

            if (rosterColIdx !== -1) {
              // Roster begins. If metadata was missing, guess from Sheet name
              let tempYear = currentYear;
              let tempSection = currentSection;

              if (!tempYear || !tempSection) {
                const sheetUpper = sheetName.toUpperCase();
                if (sheetUpper.includes("1")) tempYear = "1ro";
                else if (sheetUpper.includes("2")) tempYear = "2do";
                else if (sheetUpper.includes("3")) tempYear = "3ro";
                else if (sheetUpper.includes("4")) tempYear = "4to";
                else if (sheetUpper.includes("5")) tempYear = "5to";

                const secMatch = sheetUpper.match(/\b([A-D])\b/);
                tempSection = secMatch ? secMatch[1] : "A";
              }

              // Read cells below
              let nextRow = r + 1;
              while (nextRow <= range.e.r) {
                const nameCellRef = XLSX.utils.encode_cell({ r: nextRow, c: rosterColIdx });
                const nameCell = sheet[nameCellRef];

                if (!nameCell || nameCell.v === undefined || nameCell.v === null) {
                  break;
                }

                const rawName = String(nameCell.v).trim();
                if (!rawName || rawName.toUpperCase() === "APELLIDOS Y NOMBRES") {
                  break;
                }

                // Skip non-student cells or separators
                if (
                  rawName.length < 3 ||
                  rawName.startsWith("---") ||
                  rawName.includes("REGISTRO DE LOS RESULTADOS")
                ) {
                  break;
                }

                const { lastName, firstName } = parseFullName(rawName);

                // Read methodology grade if methodologyColIdx is found
                let parsedMeth: number | "N/A" | undefined = undefined;
                if (tempYear === "5to" && methodologyColIdx !== -1) {
                  const methCellRef = XLSX.utils.encode_cell({ r: nextRow, c: methodologyColIdx });
                  const methCell = sheet[methCellRef];
                  if (methCell && methCell.v !== undefined && methCell.v !== null) {
                    const rawMeth = String(methCell.v).trim().toUpperCase();
                    if (rawMeth === "N/A" || rawMeth === "NA") {
                      parsedMeth = "N/A";
                    } else if (rawMeth !== "") {
                      const num = Number(rawMeth);
                      if (!isNaN(num) && Number.isInteger(num) && num >= 1 && num <= 20) {
                        parsedMeth = num;
                      }
                    }
                  }
                }

                const studentItem: Omit<Student, "id" | "createdAt"> & { methodologyGrades?: Partial<Record<TermName, number | "N/A">> } = {
                  firstName,
                  lastName,
                  year: tempYear || "5to",
                  section: tempSection || "A",
                };

                if (parsedMeth !== undefined) {
                  studentItem.methodologyGrades = {
                    [currentTerm]: parsedMeth
                  };
                }

                allStudents.push(studentItem as any);

                nextRow++;
              }

              r = nextRow - 1; // Skip rows already processed
            }
          }
        });

        if (allStudents.length === 0) {
          throw new Error(
            "No se pudieron encontrar listas de alumnos. El archivo debe contener la columna 'APELLIDOS Y NOMBRES'."
          );
        }

        setParsedStudents(allStudents);
        setModalOpen(true);
      } catch (err: any) {
        setError(err.message || "Error al leer el archivo Excel.");
        setFile(null);
        setParsedStudents([]);
      } finally {
        setIsProcessing(false);
      }
    };

    reader.onerror = () => {
      setError("Error de lectura del archivo.");
      setIsProcessing(false);
    };

    reader.readAsBinaryString(selectedFile);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processFile(e.target.files[0]);
    }
  };

  const handleImportClick = async () => {
    if (parsedStudents.length === 0) return;
    setIsProcessing(true);
    setError(null);
    try {
      await onImport(parsedStudents);
      setSuccess(`¡Se han importado con éxito ${parsedStudents.length} estudiantes!`);
      setFile(null);
      setParsedStudents([]);
      setModalOpen(false);
    } catch (err: any) {
      setError(err.message || "Ocurrió un error al guardar los estudiantes.");
    } finally {
      setIsProcessing(false);
    }
  };

  const clearFile = () => {
    setFile(null);
    setParsedStudents([]);
    setError(null);
    setSuccess(null);
    setModalOpen(false);
  };

  // Group students by Class for summary display
  const getClassroomSummary = () => {
    const counts: Record<string, number> = {};
    parsedStudents.forEach((s) => {
      const key = `${s.year} Año "${s.section}"`;
      counts[key] = (counts[key] || 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => a[0].localeCompare(b[0]));
  };

  return (
    <div className="space-y-4">
      {/* Messages */}
      {error && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
          <AlertCircle className="w-5 h-5 shrink-0 animate-bounce" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-sm">
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Drag & Drop Area */}
      {!file && !isProcessing && (
        <div
          onDragEnter={handleDrag}
          onDragOver={handleDrag}
          onDragLeave={handleDrag}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`border-2 border-dashed rounded-2xl p-10 text-center cursor-pointer transition-all duration-200 ${
            dragActive
              ? "border-purple-500 bg-purple-500/5 shadow-inner"
              : "border-white/10 hover:border-purple-500/40 hover:bg-white/5"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx, .xls, .csv"
            onChange={handleFileInput}
            className="hidden"
          />
          <Upload className="w-12 h-12 mx-auto text-purple-400 mb-3" />
          <p className="font-semibold text-white text-sm">Cargar Plantilla de Ingestión</p>
          <p className="text-xs text-gray-400 mt-1">Arrastra tu archivo Excel/CSV aquí o haz clic para buscar</p>
          <p className="text-[10px] text-gray-500 mt-4">Extrae nombres de la columna "APELLIDOS Y NOMBRES" y clasifica por CURSO y SECCIÓN</p>
        </div>
      )}

      {/* Loading state for initial parsing */}
      {isProcessing && !isModalOpen && (
        <div className="border border-white/5 rounded-2xl p-10 text-center bg-white/5 flex flex-col items-center justify-center space-y-4">
          <Loader2 className="w-10 h-10 text-purple-500 animate-spin" />
          <p className="text-sm text-gray-300">Analizando estructura de nómina en las hojas...</p>
        </div>
      )}

      {/* Summary Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            {/* Modal Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.6 }}
              exit={{ opacity: 0 }}
              onClick={clearFile}
              className="fixed inset-0 bg-black/50 backdrop-blur-md"
            />

            {/* Modal Content */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="glass-modal w-full max-w-2xl rounded-3xl overflow-hidden shadow-2xl relative z-10 border border-white/10"
            >
              <div className="flex items-center justify-between px-6 py-5 border-b border-white/5 bg-white/[0.02]">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 bg-purple-500/10 border border-purple-500/20 text-purple-400 rounded-xl">
                    <Users className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-white text-lg">Resumen de Importación</h3>
                    <p className="text-xs text-gray-400">Revisa la nómina parsed antes de guardarla en la base de datos.</p>
                  </div>
                </div>
                <button
                  onClick={clearFile}
                  className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-6 max-h-[70vh] overflow-y-auto">
                {/* Total Counts Header */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-4 rounded-2xl bg-white/5 border border-white/5 text-center">
                    <span className="text-xs text-gray-400 block">Total Estudiantes</span>
                    <span className="text-3xl font-extrabold text-white font-mono">{parsedStudents.length}</span>
                  </div>
                  <div className="p-4 rounded-2xl bg-white/5 border border-white/5 text-center">
                    <span className="text-xs text-gray-400 block">Cursos Detectados</span>
                    <span className="text-3xl font-extrabold text-purple-400 font-mono">
                      {getClassroomSummary().length}
                    </span>
                  </div>
                </div>

                {/* Classroom Breakdown badges */}
                <div className="space-y-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-purple-400">Distribución por Aula</span>
                  <div className="flex flex-wrap gap-2">
                    {getClassroomSummary().map(([cls, count]) => (
                      <span
                        key={cls}
                        className="px-3 py-1.5 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-400 font-semibold text-xs flex items-center gap-1.5"
                      >
                        <Users className="w-3.5 h-3.5" />
                        {cls}: <span className="text-white font-mono">{count}</span>
                      </span>
                    ))}
                  </div>
                </div>

                {/* Detailed Table Roster */}
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold uppercase tracking-wider text-purple-400">Listado Extraído (Nómina)</span>
                    <span className="text-[10px] text-gray-500">Se generarán IDs únicos automáticamente</span>
                  </div>
                  <div className="border border-white/5 rounded-2xl overflow-hidden max-h-48 overflow-y-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-white/5 text-gray-400 border-b border-white/5">
                          <th className="p-2.5 w-12 text-center">N°</th>
                          <th className="p-2.5">Apellidos y Nombres</th>
                          <th className="p-2.5 w-24">Curso</th>
                          <th className="p-2.5 w-24">Sección</th>
                        </tr>
                      </thead>
                      <tbody>
                        {parsedStudents.map((row, idx) => (
                          <tr key={idx} className="border-b border-white/5 hover:bg-white/5 text-gray-300">
                            <td className="p-2.5 text-center font-mono text-gray-500">{idx + 1}</td>
                            <td className="p-2.5 font-semibold text-white">
                              {row.lastName}, {row.firstName}
                            </td>
                            <td className="p-2.5">
                              <span className="px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-400 text-[10px]">
                                {row.year} Año
                              </span>
                            </td>
                            <td className="p-2.5">
                              <span className="px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-400 font-mono text-[10px]">
                                {row.section}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex justify-end gap-3 px-6 py-5 border-t border-white/5 bg-white/[0.02]">
                <button
                  type="button"
                  onClick={clearFile}
                  className="px-5 py-2.5 rounded-xl text-sm font-semibold border border-white/10 text-gray-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
                  disabled={isProcessing}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleImportClick}
                  disabled={isProcessing}
                  className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-sm font-semibold bg-purple-600 hover:bg-purple-500 text-white shadow-lg shadow-purple-600/20 transition-all cursor-pointer disabled:opacity-50"
                >
                  {isProcessing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Importando...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Confirmar e Importar</span>
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
