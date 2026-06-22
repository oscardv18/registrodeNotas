"use client";

import React, { useEffect, useState, useRef, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import DashboardLayout from "@/components/DashboardLayout";
import { classService, studentService, gradeService } from "@/lib/firebase";
import { Class, Student, GradeRecord, TermGrade, TermName, TraitConfig } from "@/lib/types";
import { useAuth } from "@/context/AuthContext";
import {
  ArrowLeft,
  FileSpreadsheet,
  Save,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  TrendingUp,
  Award,
  AlertTriangle,
  Download,
  Users,
  Settings,
} from "lucide-react";
import * as XLSX from "xlsx";
import ClassConfigModal from "@/components/ClassConfigModal";

const TERMS: TermName[] = ["1er Lapso", "2do Lapso", "3er Lapso"];

// Calculations Helper
function calculateTermGrades(
  evaluations: Record<string, number | "N/A" | "Exento">,
  evalsCount: number,
  traitGrades: Record<string, number>,
  traitList: TraitConfig[],
  traitWeight: number
) {
  // 1. Academic Average
  let academicSum = 0;
  let academicCount = 0;
  for (let i = 0; i < evalsCount; i++) {
    const grade = evaluations[`eval_${i}`];
    if (grade !== undefined && grade !== null && typeof grade === "number") {
      academicSum += grade;
      academicCount++;
    }
  }
  const academicAvg = academicCount > 0 ? academicSum / academicCount : 0;

  // 2. Sum of Raw Trait Points Obtained
  let traitsSum = 0;
  let traitsCount = 0;
  traitList.forEach((trait) => {
    const grade = traitGrades[trait.name];
    if (grade !== undefined && grade !== null && typeof grade === "number") {
      traitsSum += grade;
      traitsCount++;
    }
  });

  // 3. Final Grade = (Academic Average * (100 - traitWeight) / 100) + Raw Trait Points Sum
  let finalGrade = 0;
  if (traitList.length === 0 || traitWeight === 0) {
    finalGrade = academicAvg;
  } else {
    const academicWeight = 100 - traitWeight;
    finalGrade = (academicAvg * academicWeight) / 100 + traitsSum;
  }

  // Venezuelan rounding rule: >= 0.5 rounds up, < 0.5 rounds down to nearest integer (e.g. 14.5 -> 15)
  // Enforces 0 to 20 range
  const finalGradeRounded = Math.min(20, Math.max(0, Math.round(finalGrade)));

  return {
    academicAvg,
    traitsAvg: traitsCount > 0 ? traitsSum / traitsCount : 0,
    traitsSum,
    finalGrade,
    finalGradeRounded,
  };
}

export default function GradeSheetPage() {
  const params = useParams();
  const router = useRouter();
  const classId = params.classId as string;
  const { user } = useAuth();

  const [classItem, setClassItem] = useState<Class | null>(null);
  const [students, setStudents] = useState<Student[]>([]);
  const [grades, setGrades] = useState<Record<string, GradeRecord>>({}); // Key: studentId, Value: GradeRecord
  
  const [activeTerm, setActiveTerm] = useState<TermName>("1er Lapso");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  
  // Autosave status state
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const saveTimeoutRef = useRef<Record<string, NodeJS.Timeout>>({});

  const handleSaveConfig = async (classId: string, termConfigs: Class["termConfigs"]) => {
    const updated = await classService.updateConfig(classId, termConfigs);
    setClassItem(updated);
    await loadData();
  };

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const classes = await classService.getAll();
      const currentClass = classes.find((c) => c.id === classId);
      if (!currentClass) {
        throw new Error("La asignatura solicitada no existe.");
      }

      setClassItem(currentClass);

      // Fetch students in this class's year and section
      const allStudents = await studentService.getAll();
      const enrolled = allStudents.filter(
        (s) => s.year === currentClass.year && s.section === currentClass.section
      );
      setStudents(enrolled);

      // Fetch grades for this class
      const gradeRecords = await gradeService.getForClass(classId);
      const gradesMap: Record<string, GradeRecord> = {};
      gradeRecords.forEach((rec) => {
        gradesMap[rec.studentId] = rec;
      });

      setGrades(gradesMap);
    } catch (err: any) {
      setError(err.message || "Error al cargar la planilla.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (classId) {
      loadData();
    }
  }, [classId]);

  // Clean up timeouts on unmount
  useEffect(() => {
    return () => {
      Object.values(saveTimeoutRef.current).forEach((t) => clearTimeout(t));
    };
  }, []);

  const config = classItem?.termConfigs[activeTerm];
  const evalsCount = config?.evaluationsCount || 0;
  const traitList = config?.traits || [];
  const traitWeight = config?.traitWeight || 0;

  // Trigger debounced save to database
  const triggerDebouncedSave = useCallback((studentId: string, record: GradeRecord) => {
    // Clear existing timeout for this student
    if (saveTimeoutRef.current[studentId]) {
      clearTimeout(saveTimeoutRef.current[studentId]);
    }

    setSaveStatus("saving");

    saveTimeoutRef.current[studentId] = setTimeout(async () => {
      try {
        await gradeService.save(record);
        setSaveStatus("saved");
        // Revert status to idle after 2 seconds
        setTimeout(() => setSaveStatus("idle"), 2000);
      } catch (err) {
        setSaveStatus("error");
      }
    }, 1000); // 1-second debounce delay
  }, []);

  // Handle cell edits
  const handleCellChange = (
    studentId: string,
    type: "evaluation" | "trait",
    fieldKey: string,
    rawVal: string
  ) => {
    if (!classItem) return;

    // Get current record or initialize a new one
    const currentRecord: GradeRecord = grades[studentId] || {
      id: `${studentId}_${classId}`,
      studentId,
      classId,
      terms: {
        "1er Lapso": { evaluations: {}, traits: {}, finalGrade: 0 },
        "2do Lapso": { evaluations: {}, traits: {}, finalGrade: 0 },
        "3er Lapso": { evaluations: {}, traits: {}, finalGrade: 0 },
      },
    };

    const termData: TermGrade = currentRecord.terms[activeTerm] || {
      evaluations: {},
      traits: {},
      finalGrade: 0,
    };

    let isValValid = true;
    let finalVal: number | "N/A" | "Exento" | "" = "";

    const cleanRaw = rawVal.trim().toUpperCase();

    if (cleanRaw === "N/A" || cleanRaw === "NA") {
      finalVal = "N/A";
    } else if (cleanRaw === "EXENTO" || cleanRaw === "EX") {
      finalVal = "Exento";
    } else if (cleanRaw === "") {
      finalVal = "";
    } else {
      const num = Number(cleanRaw);
      if (type === "evaluation") {
        if (!isNaN(num) && num >= 0 && num <= 20) {
          finalVal = num;
        } else {
          isValValid = false;
        }
      } else {
        const traitConfig = traitList.find((t) => t.name === fieldKey);
        const maxLimit = traitConfig ? traitConfig.maxPoints : 20;
        if (!isNaN(num) && num >= 0 && num <= maxLimit) {
          finalVal = num;
        } else {
          isValValid = false;
        }
      }
    }

    // Apply value to record structure
    if (type === "evaluation") {
      if (finalVal === "") {
        delete termData.evaluations[fieldKey];
      } else {
        termData.evaluations[fieldKey] = finalVal;
      }
    } else {
      if (finalVal === "" || typeof finalVal !== "number") {
        delete termData.traits[fieldKey];
      } else {
        termData.traits[fieldKey] = finalVal;
      }
    }

    // Recalculate averages and final grade
    const calcs = calculateTermGrades(
      termData.evaluations,
      evalsCount,
      termData.traits,
      traitList,
      traitWeight
    );

    termData.finalGrade = calcs.finalGrade;
    termData.updatedAt = new Date().toISOString();

    const updatedRecord = {
      ...currentRecord,
      terms: {
        ...currentRecord.terms,
        [activeTerm]: termData,
      },
    };

    // Update frontend state immediately
    setGrades((prev) => ({
      ...prev,
      [studentId]: updatedRecord,
    }));

    // Trigger save if value is valid
    if (isValValid) {
      triggerDebouncedSave(studentId, updatedRecord);
    }
  };

  const handleMethodologyChange = async (studentId: string, rawVal: string) => {
    if (!classItem) return;

    const cleanRaw = rawVal.trim().toUpperCase();
    let finalVal: number | "N/A" | "" = "";
    let isValValid = true;

    if (cleanRaw === "N/A" || cleanRaw === "NA") {
      finalVal = "N/A";
    } else if (cleanRaw === "") {
      finalVal = "";
    } else {
      const num = Number(cleanRaw);
      if (!isNaN(num) && Number.isInteger(num) && num >= 1 && num <= 20) {
        finalVal = num;
      } else {
        isValValid = false;
      }
    }

    // Update students state locally first to reflect immediately
    setStudents((prev) =>
      prev.map((s) => {
        if (s.id === studentId) {
          const currentGrades = s.methodologyGrades || {};
          return {
            ...s,
            methodologyGrades: {
              ...currentGrades,
              [activeTerm]: finalVal,
            },
          };
        }
        return s;
      })
    );

    if (isValValid) {
      setSaveStatus("saving");
      try {
        const student = students.find((s) => s.id === studentId);
        const currentGrades = student?.methodologyGrades || {};
        const updatedGrades = {
          ...currentGrades,
          [activeTerm]: finalVal,
        };
        await studentService.update(studentId, {
          methodologyGrades: updatedGrades,
        });
        setSaveStatus("saved");
        setTimeout(() => setSaveStatus("idle"), 2000);
      } catch (err) {
        setSaveStatus("error");
      }
    }
  };

  // Class analytics calculations for the active term
  const getAnalytics = () => {
    let sumDefinitiva = 0;
    let passCount = 0;
    let activeGradesCount = 0;

    students.forEach((s) => {
      const termGrade = grades[s.id]?.terms[activeTerm];
      if (termGrade) {
        // Calculate rounded grade
        const calcs = calculateTermGrades(
          termGrade.evaluations,
          evalsCount,
          termGrade.traits,
          traitList,
          traitWeight
        );
        
        // Count if some work is actually graded
        const hasEvaluations = Object.keys(termGrade.evaluations).length > 0;
        const hasTraits = Object.keys(termGrade.traits).length > 0;
        
        if (hasEvaluations || hasTraits) {
          let studentFinalGrade = calcs.finalGradeRounded;
          if (classItem?.year === "5to" && classItem.subject.toUpperCase() === "AMT") {
            const methGrade = s.methodologyGrades?.[activeTerm] ?? "";
            const isNA = methGrade === "N/A";
            const numVal = Number(methGrade);
            const isInvalid = (methGrade as any) !== "" && !isNA && (isNaN(numVal) || !Number.isInteger(numVal) || numVal < 1 || numVal > 20);

            if (methGrade !== "" && methGrade !== undefined && methGrade !== null && !isNA && !isInvalid) {
              studentFinalGrade = Math.round((calcs.finalGradeRounded + numVal) / 2);
            }
          }

          sumDefinitiva += (classItem?.year === "5to" && classItem.subject.toUpperCase() === "AMT") ? studentFinalGrade : calcs.finalGrade;
          activeGradesCount++;
          if (((classItem?.year === "5to" && classItem.subject.toUpperCase() === "AMT") ? studentFinalGrade : calcs.finalGradeRounded) >= 10) {
            passCount++;
          }
        }
      }
    });

    const average = activeGradesCount > 0 ? sumDefinitiva / activeGradesCount : 0;
    const passRate = activeGradesCount > 0 ? (passCount / activeGradesCount) * 100 : 0;
    const failCount = activeGradesCount - passCount;

    return {
      average,
      passRate,
      failCount,
      passCount,
      activeGradesCount,
    };
  };

  const analytics = getAnalytics();

  const handleExportTerm = () => {
    if (!classItem) return;

    const today = new Date();
    const pad = (n: number) => n.toString().padStart(2, "0");
    const dateStr = `${pad(today.getDate())}-${pad(today.getMonth() + 1)}-${today.getFullYear().toString().slice(-2)}`;
    const schoolYear = `${today.getFullYear() - 1}-${today.getFullYear()}`;
    const professorName = (user?.displayName || user?.email || "ING. OSCAR DÍAZ").toUpperCase();

    const is5to = classItem.year === "5to" && classItem.subject.toUpperCase() === "AMT";
    const numCols = evalsCount + traitList.length + 7 + (is5to ? 2 : 0);

    const cell = (val: any, bold = false, alignRight = false) => {
      if (val === null || val === undefined) return null;
      return {
        v: val,
        t: typeof val === "number" ? "n" : "s",
        s: {
          font: { bold, name: "Calibri" },
          alignment: alignRight ? { horizontal: "right" } : undefined,
        },
      };
    };

    const headerRows: any[][] = [];

    // Row 1 (Index 0)
    const row1 = Array(numCols).fill(null);
    row1[1] = cell("        REGISTRO DE LOS RESULTADOS DE LA EVALUACIÓN ", true);
    row1[2 + evalsCount + traitList.length] = cell(dateStr, false, true); // Date string right-aligned
    headerRows.push(row1);

    // Row 2 (Index 1)
    const row2 = Array(numCols).fill(null);
    row2[0] = cell(`AREA ACADEMICA: ${classItem.subject.toUpperCase()}`, true);
    row2[2] = cell("INST. EVALUACION", true);
    row2[2 + evalsCount + 1] = cell("RASGOS DE LA PERSONALIDAD", true);
    row2[2 + evalsCount + traitList.length + 1] = cell("TOTAL DE RASGOS", true);
    row2[2 + evalsCount + traitList.length + 2] = cell("TOTAL ACUMULADO 100 %", true);
    row2[2 + evalsCount + traitList.length + 3] = cell("REAJUSTE CONSEJO DE SECC.", true);
    row2[2 + evalsCount + traitList.length + 4] = cell("DEFINITIVA", true);
    if (is5to) {
      row2[2 + evalsCount + traitList.length + 5] = cell("DEFINITIVA METODOLOGÍA", true);
      row2[2 + evalsCount + traitList.length + 6] = cell("NOTA FINAL PROMEDIADA", true);
    }
    headerRows.push(row2);

    // Row 3 (Index 2)
    const row3 = Array(numCols).fill(null);
    row3[0] = cell(`PROFESOR: ${professorName}`, true);
    for (let i = 0; i < evalsCount; i++) {
      row3[2 + i] = cell("ACTIVIDAD PRÁCTICA", true);
    }
    // Col 2 + evalsCount is a spacer column, so it remains null.
    // Traits columns
    traitList.forEach((trait, i) => {
      row3[2 + evalsCount + 1 + i] = cell(trait.name.toUpperCase(), true);
    });
    headerRows.push(row3);

    // Row 4 (Index 3)
    const row4 = Array(numCols).fill(null);
    row4[0] = cell(`CURSO:   ${classItem.year.toUpperCase()}        SECCION: "${classItem.section.toUpperCase()}"`, true);
    headerRows.push(row4);

    // Row 5 (Index 4)
    const row5 = Array(numCols).fill(null);
    const momentStr = activeTerm === "1er Lapso" ? "I" : activeTerm === "2do Lapso" ? "II" : "III";
    row5[0] = cell(`MOMENTO: ${momentStr}      AÑO ESCOLAR ${schoolYear}`, true);
    headerRows.push(row5);

    // Row 6 (Index 5)
    const row6 = Array(numCols).fill(null);
    row6[0] = cell("NRO.", true);
    row6[1] = cell("APELLIDOS Y NOMBRES", true);
    row6[2] = cell("PUNTAJE Y % ASIGNADO A LA EVALUACION", true);
    headerRows.push(row6);

    // Sort students alphabetically by combined LastName FirstName
    const sortedStudents = [...students].sort((a, b) => {
      const nameA = `${a.lastName} ${a.firstName}`.toUpperCase();
      const nameB = `${b.lastName} ${b.firstName}`.toUpperCase();
      return nameA.localeCompare(nameB, "es");
    });

    // Map student data rows
    const studentRows = sortedStudents.map((s, idx) => {
      const termGrade = grades[s.id]?.terms[activeTerm];
      const row = Array(numCols).fill(null);

      // Col 0: Index
      row[0] = cell(idx + 1);

      // Col 1: Combined Capitalized Name
      row[1] = cell(`${s.lastName} ${s.firstName}`.toUpperCase());

      // Col 2 to 2 + E - 1: Academic Evaluations
      for (let i = 0; i < evalsCount; i++) {
        const evalGrade = termGrade?.evaluations[`eval_${i}`];
        if (evalGrade === "Exento") {
          row[2 + i] = cell("EX");
        } else if (evalGrade === "N/A") {
          row[2 + i] = cell("N/A");
        } else if (typeof evalGrade === "number") {
          row[2 + i] = cell(evalGrade);
        } else {
          row[2 + i] = null;
        }
      }

      // Col 2 + E: Spacer column (remains null)

      // Col 2 + E + 1 to 2 + E + T: Trait Scores
      traitList.forEach((trait, i) => {
        const val = termGrade?.traits[trait.name];
        row[2 + evalsCount + 1 + i] = typeof val === "number" ? cell(val) : null;
      });

      // Calculate term grades
      const calcs = calculateTermGrades(
        termGrade?.evaluations || {},
        evalsCount,
        termGrade?.traits || {},
        traitList,
        traitWeight
      );

      // Col 2 + E + T + 1: TOTAL DE RASGOS
      row[2 + evalsCount + traitList.length + 1] = cell(Number(calcs.traitsSum.toFixed(2)));

      // Col 2 + E + T + 2: TOTAL ACUMULADO 100%
      row[2 + evalsCount + traitList.length + 2] = cell(Number(calcs.finalGrade.toFixed(2)));

      // Col 2 + E + T + 3: REAJUSTE CONSEJO DE SECC. (remains null)

      // Col 2 + E + T + 4: DEFINITIVA
      row[2 + evalsCount + traitList.length + 4] = cell(calcs.finalGradeRounded);

      if (is5to) {
        const methGrade = s.methodologyGrades?.[activeTerm] ?? "";
        const isNA = methGrade === "N/A";
        const numVal = Number(methGrade);
        const isInvalid = (methGrade as any) !== "" && !isNA && (isNaN(numVal) || !Number.isInteger(numVal) || numVal < 1 || numVal > 20);

        let finalPromediada: number | string = "";
        if (methGrade === "" || methGrade === undefined || methGrade === null) {
          finalPromediada = calcs.finalGradeRounded;
        } else if (isNA) {
          finalPromediada = calcs.finalGradeRounded;
        } else if (!isInvalid) {
          finalPromediada = Math.round((calcs.finalGradeRounded + numVal) / 2);
        }

        row[2 + evalsCount + traitList.length + 5] = methGrade !== "" ? cell(methGrade) : null;
        row[2 + evalsCount + traitList.length + 6] = finalPromediada !== "" ? cell(finalPromediada) : null;
      }

      return row;
    });

    const aoaData = [...headerRows, ...studentRows];
    const ws = XLSX.utils.aoa_to_sheet(aoaData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, activeTerm);

    // Apply Merges
    const merges: XLSX.Range[] = [];

    // Row 1 Merges:
    // B1 to Col (2 + E + T - 1)
    merges.push({
      s: { r: 0, c: 1 },
      e: { r: 0, c: 2 + evalsCount + traitList.length - 1 },
    });
    // Col (2 + E + T) to Col (2 + E + T + 4 + 2 if 5to)
    merges.push({
      s: { r: 0, c: 2 + evalsCount + traitList.length },
      e: { r: 0, c: 2 + evalsCount + traitList.length + 4 + (is5to ? 2 : 0) },
    });

    // Row 2 Merges:
    // A2 to B2 (AREA ACADEMICA)
    merges.push({ s: { r: 1, c: 0 }, e: { r: 1, c: 1 } });
    // C2 to H2 / C2 to (2 + E) (INST. EVALUACION)
    merges.push({ s: { r: 1, c: 2 }, e: { r: 1, c: 2 + evalsCount } });
    // (2 + E + 1) to (2 + E + T) (RASGOS DE LA PERSONALIDAD)
    merges.push({
      s: { r: 1, c: 2 + evalsCount + 1 },
      e: { r: 1, c: 2 + evalsCount + traitList.length },
    });
    // TOTAL DE RASGOS (L2 to L6, i.e., r: 1 to 5, c: 2 + E + T + 1)
    merges.push({
      s: { r: 1, c: 2 + evalsCount + traitList.length + 1 },
      e: { r: 5, c: 2 + evalsCount + traitList.length + 1 },
    });
    // TOTAL ACUMULADO 100% (M2 to M6, i.e., r: 1 to 5, c: 2 + E + T + 2)
    merges.push({
      s: { r: 1, c: 2 + evalsCount + traitList.length + 2 },
      e: { r: 5, c: 2 + evalsCount + traitList.length + 2 },
    });
    // REAJUSTE CONSEJO DE SECC. (N2 to N6, i.e., r: 1 to 5, c: 2 + E + T + 3)
    merges.push({
      s: { r: 1, c: 2 + evalsCount + traitList.length + 3 },
      e: { r: 5, c: 2 + evalsCount + traitList.length + 3 },
    });
    // DEFINITIVA (O2 to O6, i.e., r: 1 to 5, c: 2 + E + T + 4)
    merges.push({
      s: { r: 1, c: 2 + evalsCount + traitList.length + 4 },
      e: { r: 5, c: 2 + evalsCount + traitList.length + 4 },
    });
    if (is5to) {
      merges.push({
        s: { r: 1, c: 2 + evalsCount + traitList.length + 5 },
        e: { r: 5, c: 2 + evalsCount + traitList.length + 5 },
      });
      merges.push({
        s: { r: 1, c: 2 + evalsCount + traitList.length + 6 },
        e: { r: 5, c: 2 + evalsCount + traitList.length + 6 },
      });
    }

    // Row 3 Merges:
    // A3 to B3 (PROFESOR)
    merges.push({ s: { r: 2, c: 0 }, e: { r: 2, c: 1 } });
    // Evaluation columns vertical merges (C3 to C5, D3 to D5, etc. including spacer column)
    for (let i = 0; i <= evalsCount; i++) {
      merges.push({
        s: { r: 2, c: 2 + i },
        e: { r: 4, c: 2 + i },
      });
    }
    // Traits columns vertical merges (I3 to I6, J3 to J6, etc., i.e. r: 2 to 5)
    for (let i = 0; i < traitList.length; i++) {
      merges.push({
        s: { r: 2, c: 2 + evalsCount + 1 + i },
        e: { r: 5, c: 2 + evalsCount + 1 + i },
      });
    }

    // Row 4 Merges:
    // A4 to B4 (CURSO)
    merges.push({ s: { r: 3, c: 0 }, e: { r: 3, c: 1 } });

    // Row 5 Merges:
    // A5 to B5 (MOMENTO)
    merges.push({ s: { r: 4, c: 0 }, e: { r: 4, c: 1 } });

    // Row 6 Merges:
    // C6 to H6 (PUNTAJE Y % ASIGNADO A LA EVALUACION)
    merges.push({
      s: { r: 5, c: 2 },
      e: { r: 5, c: 2 + evalsCount },
    });

    ws["!merges"] = merges;

    // Explicitly enable gridlines
    ws["!views"] = [{ showGridLines: true }];
    ws["!sheetViews"] = [{ showGridLines: true }];

    // Column widths
    const maxLens = Array(numCols).fill(10);
    maxLens[0] = 5;
    maxLens[1] = 35;
    sortedStudents.forEach((s) => {
      const len = `${s.lastName} ${s.firstName}`.length;
      if (len > maxLens[1]) {
        maxLens[1] = len;
      }
    });

    ws["!cols"] = maxLens.map((l) => ({ wch: l + 3 }));

    XLSX.writeFile(wb, `Planilla_Notas_${classItem.subject}_${classItem.year}_${classItem.section}_${activeTerm.replace(" ", "_")}.xlsx`);
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex flex-col items-center justify-center p-32 space-y-4">
          <div className="w-8 h-8 rounded-full border-2 border-t-transparent border-purple-500 animate-spin" />
          <span className="text-sm text-gray-400">Generando planilla interactiva...</span>
        </div>
      </DashboardLayout>
    );
  }

  if (error || !classItem) {
    return (
      <DashboardLayout>
        <div className="p-6 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm max-w-lg mx-auto text-center space-y-4 mt-12">
          <AlertCircle className="w-8 h-8 mx-auto" />
          <p className="font-semibold">{error || "No se pudo cargar la planilla."}</p>
          <button
            onClick={() => router.push("/classes")}
            className="flex items-center gap-1.5 mx-auto bg-white/5 border border-white/10 text-gray-300 hover:text-white px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Volver a Asignaturas</span>
          </button>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Back and Page Title Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <button
              onClick={() => router.push("/classes")}
              className="p-3.5 rounded-2xl bg-white/5 border border-white/5 text-gray-400 hover:text-white hover:bg-white/10 transition-all cursor-pointer mt-1"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <div className="flex items-center gap-3">
                <span className="text-[10px] font-bold uppercase tracking-widest text-purple-400 bg-purple-500/10 border border-purple-500/20 px-2.5 py-1 rounded-full">
                  {classItem.year} Año — Sección "{classItem.section}"
                </span>
                {/* Autosave badge */}
                <div>
                  {saveStatus === "saving" && (
                    <span className="flex items-center gap-1 text-[10px] font-medium text-purple-400">
                      <span className="w-1.5 h-1.5 rounded-full bg-purple-500 animate-ping" />
                      Guardando...
                    </span>
                  )}
                  {saveStatus === "saved" && (
                    <span className="flex items-center gap-1 text-[10px] font-medium text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Guardado
                    </span>
                  )}
                  {saveStatus === "error" && (
                    <span className="flex items-center gap-1 text-[10px] font-medium text-red-400">
                      <AlertCircle className="w-3.5 h-3.5" />
                      Error al guardar
                    </span>
                  )}
                </div>
              </div>
              <h1 className="text-3xl font-extrabold text-white tracking-tight mt-1.5">
                Planilla: {classItem.subject}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5 self-start sm:self-auto">
            <button
              onClick={() => setIsConfigOpen(true)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/10 text-xs font-semibold text-gray-300 hover:text-white hover:bg-white/5 transition-all cursor-pointer"
            >
              <Settings className="w-4 h-4" />
              <span>Configurar Lapso</span>
            </button>

            <button
              onClick={handleExportTerm}
              disabled={students.length === 0}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold bg-purple-600 hover:bg-purple-500 text-white shadow-lg cursor-pointer disabled:opacity-40"
            >
              <Download className="w-4 h-4" />
              <span>Descargar {activeTerm} (Excel)</span>
            </button>
          </div>
        </div>

        {/* Analytics Highlights */}
        {students.length > 0 && analytics.activeGradesCount > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Metric 1 */}
            <div className="glass-panel rounded-2xl p-4 flex items-center gap-4">
              <div className="p-3 bg-purple-500/10 border border-purple-500/20 text-purple-400 rounded-xl">
                <TrendingUp className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider block">Promedio General</span>
                <span className="text-lg font-bold text-white font-mono">{analytics.average.toFixed(2)} pts</span>
              </div>
            </div>

            {/* Metric 2 */}
            <div className="glass-panel rounded-2xl p-4 flex items-center gap-4">
              <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-xl">
                <Award className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider block">Tasa de Aprobación</span>
                <span className="text-lg font-bold text-emerald-400 font-mono">{analytics.passRate.toFixed(1)}%</span>
              </div>
            </div>

            {/* Metric 3 */}
            <div className="glass-panel rounded-2xl p-4 flex items-center gap-4">
              <div className="p-3 bg-red-500/10 border border-red-500/20 text-red-400 rounded-xl">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider block">Estudiantes Aplazados</span>
                <span className="text-lg font-bold text-red-400 font-mono">{analytics.failCount} alumnos</span>
              </div>
            </div>

            {/* Metric 4 */}
            <div className="glass-panel rounded-2xl p-4 flex items-center gap-4">
              <div className="p-3 bg-white/5 border border-white/5 text-gray-400 rounded-xl">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] font-semibold text-gray-400 uppercase tracking-wider block">Evaluados / Matrícula</span>
                <span className="text-lg font-bold text-white font-mono">
                  {analytics.activeGradesCount} / {students.length}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Term Tabs */}
        <div className="flex border-b border-white/5 bg-white/[0.01] rounded-t-2xl overflow-hidden">
          {TERMS.map((term) => (
            <button
              key={term}
              onClick={() => setActiveTerm(term)}
              className={`flex-1 py-3 text-xs font-semibold uppercase tracking-wider border-b-2 cursor-pointer transition-colors ${
                activeTerm === term
                  ? "border-purple-500 text-purple-400 bg-purple-500/[0.02]"
                  : "border-transparent text-gray-400 hover:text-gray-200 hover:bg-white/5"
              }`}
            >
              {term}
            </button>
          ))}
        </div>

        {/* Main Grading Grid */}
        <div className="glass-panel rounded-2xl overflow-hidden shadow-xl border border-white/5">
          {students.length === 0 ? (
            <div className="p-16 text-center text-gray-400 space-y-4">
              <HelpCircle className="w-12 h-12 mx-auto text-gray-600 animate-pulse" />
              <div className="max-w-md mx-auto space-y-1">
                <p className="font-semibold text-white">No hay estudiantes matriculados</p>
                <p className="text-xs text-gray-500 leading-relaxed">
                  Para evaluar en esta asignatura, primero debes registrar estudiantes asignados al año{" "}
                  <span className="text-purple-400 font-semibold">{classItem.year} Año</span> y la sección{" "}
                  <span className="text-purple-400 font-semibold">"{classItem.section}"</span> en el panel de Estudiantes.
                </p>
              </div>
              <button
                onClick={() => router.push("/students")}
                className="bg-purple-600 hover:bg-purple-500 text-white px-5 py-2.5 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Ir a Matrícula de Estudiantes
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[900px] table-fixed">
                <thead>
                  <tr className="bg-white/5 text-gray-400 border-b border-white/5 text-[10px] font-bold uppercase tracking-wider">
                    <th className="p-3 w-16 text-center shrink-0">N°</th>
                    <th className="p-3 w-64 shrink-0">Estudiante</th>
                    
                    {/* Academic Evaluations Headers */}
                    {Array.from({ length: evalsCount }).map((_, i) => (
                      <th key={`eval_h_${i}`} className="p-3 text-center w-20 shrink-0">
                        Eval {i + 1}
                      </th>
                    ))}

                    {/* Behavioral Traits Headers */}
                    {traitList.map((trait) => (
                      <th key={`trait_h_${trait.name}`} className="p-3 text-center w-28 shrink-0 truncate" title={`${trait.name} (Max ${trait.maxPoints} pts)`}>
                        <div className="flex flex-col items-center">
                          <span className="truncate max-w-[90px]">{trait.name}</span>
                          <span className="text-[8px] text-gray-500 font-mono font-bold">({trait.maxPoints} pts)</span>
                        </div>
                      </th>
                    ))}

                    <th className="p-3 text-center w-24 shrink-0 bg-white/[0.02]">Prom Acad</th>
                    {traitList.length > 0 && (
                      <th className="p-3 text-center w-24 shrink-0 bg-white/[0.02]">Suma Rasg</th>
                    )}
                    <th className="p-3 text-center w-28 shrink-0 bg-purple-500/5 border-l border-purple-500/10 font-bold text-purple-400">
                      Definitiva
                    </th>
                    {classItem.year === "5to" && classItem.subject.toUpperCase() === "AMT" && (
                      <>
                        <th className="p-3 text-center w-36 shrink-0 bg-white/[0.01] border-l border-white/5 font-semibold text-gray-300">
                          Definitiva Metodología
                        </th>
                        <th className="p-3 text-center w-36 shrink-0 bg-purple-500/5 border-l border-purple-500/10 font-bold text-purple-400">
                          Nota Final Promediada
                        </th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {students.map((student, index) => {
                    const studentRecord = grades[student.id];
                    const termGrade = studentRecord?.terms[activeTerm];
                    
                    // Calc averages for this row in real-time
                    const calcs = calculateTermGrades(
                      termGrade?.evaluations || {},
                      evalsCount,
                      termGrade?.traits || {},
                      traitList,
                      traitWeight
                    );

                    const isPass = calcs.finalGradeRounded >= 10;

                    return (
                      <tr
                        key={student.id}
                        className="border-b border-white/5 hover:bg-white/[0.02] text-xs text-gray-300 transition-colors"
                      >
                        {/* Student ID */}
                        <td className="p-3 text-center font-mono font-medium text-gray-500">{index + 1}</td>
                        {/* Name */}
                        <td className="p-3 truncate font-semibold text-white">
                          {student.lastName}, {student.firstName}
                        </td>

                        {/* Evaluation Inputs */}
                        {Array.from({ length: evalsCount }).map((_, i) => {
                          const evalKey = `eval_${i}`;
                          const val = termGrade?.evaluations[evalKey] ?? "";
                          const isNA = val === "N/A" || val === "Exento";
                          const numVal = Number(val);
                          const isInvalid = (val as any) !== "" && !isNA && (isNaN(numVal) || numVal < 0 || numVal > 20);
                          
                          return (
                            <td key={`eval_td_${i}`} className="p-1 text-center">
                              <input
                                type="text"
                                value={val}
                                onChange={(e) =>
                                  handleCellChange(student.id, "evaluation", evalKey, e.target.value)
                                }
                                placeholder="—"
                                className={`grade-cell-input border border-white/5 rounded-lg ${
                                  isNA ? "na" : ""
                                } ${isInvalid ? "invalid" : ""}`}
                                title="Nota 0-20 o N/A para justificados"
                              />
                            </td>
                          );
                        })}

                        {/* Traits Inputs */}
                        {traitList.map((trait) => {
                          const val = termGrade?.traits[trait.name] ?? "";
                          const numVal = Number(val);
                          const isInvalid = (val as any) !== "" && (isNaN(numVal) || numVal < 0 || numVal > trait.maxPoints);

                          return (
                            <td key={`trait_td_${trait.name}`} className="p-1 text-center">
                              <input
                                type="text"
                                value={val}
                                onChange={(e) =>
                                  handleCellChange(student.id, "trait", trait.name, e.target.value)
                                }
                                placeholder="—"
                                className={`grade-cell-input border border-white/5 rounded-lg font-semibold ${isInvalid ? "invalid" : ""}`}
                                title={`Nota 0-${trait.maxPoints} para ${trait.name}`}
                              />
                            </td>
                          );
                        })}

                        {/* Academic Avg */}
                        <td className="p-3 text-center font-mono font-bold bg-white/[0.01]">
                          {calcs.academicAvg > 0 ? calcs.academicAvg.toFixed(2) : "—"}
                        </td>

                        {/* Traits Sum */}
                        {traitList.length > 0 && (
                          <td className="p-3 text-center font-mono font-bold bg-white/[0.01]">
                            {calcs.traitsSum > 0 ? calcs.traitsSum.toFixed(2) : "—"}
                          </td>
                        )}

                        {/* Final Grade Definitiva */}
                        <td
                          className={`p-3 text-center border-l border-purple-500/10 font-bold bg-purple-500/[0.02] ${
                            isPass ? "text-emerald-400" : "text-red-400"
                          }`}
                        >
                          <div className="flex flex-col items-center">
                            <span className="text-sm font-extrabold">{calcs.finalGradeRounded}</span>
                            <span className="text-[9px] text-gray-500 font-mono">
                              ({calcs.finalGrade.toFixed(2)})
                            </span>
                          </div>
                        </td>

                        {classItem.year === "5to" && classItem.subject.toUpperCase() === "AMT" && (() => {
                          const methGrade = student.methodologyGrades?.[activeTerm] ?? "";
                          const isNA = methGrade === "N/A";
                          const numVal = Number(methGrade);
                          const isInvalid = (methGrade as any) !== "" && !isNA && (isNaN(numVal) || !Number.isInteger(numVal) || numVal < 1 || numVal > 20);

                          let finalPromediada: number | string = "";
                          if (methGrade === "" || methGrade === undefined || methGrade === null) {
                            finalPromediada = calcs.finalGradeRounded;
                          } else if (isNA) {
                            finalPromediada = calcs.finalGradeRounded;
                          } else if (!isInvalid) {
                            finalPromediada = Math.round((calcs.finalGradeRounded + numVal) / 2);
                          }

                          return (
                            <>
                              <td className="p-1 text-center border-l border-white/5">
                                <input
                                  type="text"
                                  value={methGrade}
                                  onChange={(e) => handleMethodologyChange(student.id, e.target.value)}
                                  placeholder="—"
                                  className={`grade-cell-input border border-white/5 rounded-lg text-center ${
                                    isNA ? "na" : ""
                                  } ${isInvalid ? "invalid" : ""}`}
                                  title="Nota 1-20 o N/A para exentos"
                                />
                              </td>
                              <td className="p-3 text-center border-l border-purple-500/10 font-bold bg-purple-500/[0.02] text-purple-400">
                                <div className="flex flex-col items-center">
                                  <span className="text-sm font-extrabold">{finalPromediada !== "" ? finalPromediada : "—"}</span>
                                </div>
                              </td>
                            </>
                          );
                        })()}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Legend Panel */}
        <div className="p-4 bg-white/5 border border-white/5 rounded-2xl flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center text-[10px] text-gray-400">
          <div className="space-y-1">
            <span className="font-bold text-white uppercase block">Leyenda de Calificación</span>
            <p>Escribe notas del <strong className="text-white">0 al 20</strong> directamente en las evaluaciones.</p>
            <p>Escribe notas del <strong className="text-white">0 al límite máximo</strong> indicado en los rasgos conductuales.</p>
            <p>Ingresa <strong className="text-purple-400">N/A</strong> o <strong className="text-purple-400">EX</strong> para justificaciones. Modificará el divisor de forma automática.</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" /> Nota Aprobatoria (10 a 20)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-400" /> Nota Aplazada (0 a 9)
            </span>
            <span className="flex items-center gap-1.5 font-semibold text-purple-400">
              <span className="w-2.5 h-2.5 rounded-full bg-purple-400 animate-ping" /> Guardado Automático Activo
            </span>
          </div>
        </div>

        {isConfigOpen && classItem && (
          <ClassConfigModal
            isOpen={isConfigOpen}
            onClose={() => setIsConfigOpen(false)}
            onSave={handleSaveConfig}
            classItem={classItem}
          />
        )}
      </div>
    </DashboardLayout>
  );
}
