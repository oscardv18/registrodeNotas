import * as XLSX from "xlsx";
import { Class, Student, GradeRecord, TermName, TraitConfig } from "./types";

// Shared Term Grades Calculator
export function calculateTermGrades(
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

  const finalGradeRounded = Math.min(20, Math.max(0, Math.round(finalGrade)));

  return {
    academicAvg,
    traitsAvg: traitsCount > 0 ? traitsSum / traitsCount : 0,
    traitsSum,
    finalGrade,
    finalGradeRounded,
  };
}

// Helper to construct SheetJS cell objects with Calibri typography
export function getCellObject(val: any, bold = false, alignRight = false) {
  if (val === null || val === undefined) return null;
  return {
    v: val,
    t: typeof val === "number" ? "n" : "s",
    s: {
      font: { bold, name: "Calibri" },
      alignment: alignRight ? { horizontal: "right" } : undefined,
    },
  };
}

// Programmatically constructs Row 1 to 6 header block + Student rows for a single term,
// returning the rows matrix, shifted merges, total columns, and block height.
export function generateClassTermBlock(
  classItem: Class,
  students: Student[],
  grades: Record<string, GradeRecord>,
  termName: TermName,
  professorName: string,
  rowOffset: number
) {
  const config = classItem.termConfigs[termName];
  const evalsCount = config?.evaluationsCount || 0;
  const traitList = config?.traits || [];
  const traitWeight = config?.traitWeight || 0;

  const is5to = classItem.year === "5to" && classItem.subject.toUpperCase() === "AMT";
  const numCols = evalsCount + traitList.length + 7 + (is5to ? 2 : 0);

  const today = new Date();
  const pad = (n: number) => n.toString().padStart(2, "0");
  const dateStr = `${pad(today.getDate())}-${pad(today.getMonth() + 1)}-${today.getFullYear().toString().slice(-2)}`;
  const schoolYear = `${today.getFullYear() - 1}-${today.getFullYear()}`;

  const blockRows: any[][] = [];

  // Row 1 (Offset + 0): Merged main title & date
  const row1 = Array(numCols).fill(null);
  row1[1] = getCellObject("        REGISTRO DE LOS RESULTADOS DE LA EVALUACIÓN ", true);
  row1[2 + evalsCount + traitList.length] = getCellObject(dateStr, false, true);
  blockRows.push(row1);

  // Row 2 (Offset + 1): Class & category headers
  const row2 = Array(numCols).fill(null);
  row2[0] = getCellObject(`AREA ACADEMICA: ${classItem.subject.toUpperCase()}`, true);
  row2[2] = getCellObject("INST. EVALUACION", true);
  row2[2 + evalsCount + 1] = getCellObject("RASGOS DE LA PERSONALIDAD", true);
  row2[2 + evalsCount + traitList.length + 1] = getCellObject("TOTAL DE RASGOS", true);
  row2[2 + evalsCount + traitList.length + 2] = getCellObject("TOTAL ACUMULADO 100 %", true);
  row2[2 + evalsCount + traitList.length + 3] = getCellObject("REAJUSTE CONSEJO DE SECC.", true);
  row2[2 + evalsCount + traitList.length + 4] = getCellObject("DEFINITIVA", true);
  if (is5to) {
    row2[2 + evalsCount + traitList.length + 5] = getCellObject("DEFINITIVA METODOLOGÍA", true);
    row2[2 + evalsCount + traitList.length + 6] = getCellObject("NOTA FINAL PROMEDIADA", true);
  }
  blockRows.push(row2);

  // Row 3 (Offset + 2): Teacher & column sub-headers
  const row3 = Array(numCols).fill(null);
  row3[0] = getCellObject(`PROFESOR: ${professorName}`, true);
  for (let i = 0; i < evalsCount; i++) {
    row3[2 + i] = getCellObject("ACTIVIDAD PRÁCTICA", true);
  }
  // Col index 2 + evalsCount is the spacer column, remains null.
  traitList.forEach((trait, i) => {
    row3[2 + evalsCount + 1 + i] = getCellObject(trait.name.toUpperCase(), true);
  });
  blockRows.push(row3);

  // Row 4 (Offset + 3): Room context
  const row4 = Array(numCols).fill(null);
  row4[0] = getCellObject(`CURSO:   ${classItem.year.toUpperCase()}        SECCION: "${classItem.section.toUpperCase()}"`, true);
  blockRows.push(row4);

  // Row 5 (Offset + 4): MOMENTO and School Year
  const row5 = Array(numCols).fill(null);
  const momentStr = termName === "1er Lapso" ? "I" : termName === "2do Lapso" ? "II" : "III";
  row5[0] = getCellObject(`MOMENTO: ${momentStr}      AÑO ESCOLAR ${schoolYear}`, true);
  blockRows.push(row5);

  // Row 6 (Offset + 5): Index headers
  const row6 = Array(numCols).fill(null);
  row6[0] = getCellObject("NRO.", true);
  row6[1] = getCellObject("APELLIDOS Y NOMBRES", true);
  row6[2] = getCellObject("PUNTAJE Y % ASIGNADO A LA EVALUACION", true);
  blockRows.push(row6);

  // Sort students alphabetically
  const sortedStudents = [...students].sort((a, b) => {
    const nameA = `${a.lastName} ${a.firstName}`.toUpperCase();
    const nameB = `${b.lastName} ${b.firstName}`.toUpperCase();
    return nameA.localeCompare(nameB, "es");
  });

  // Student roster rows mapping grades and calculations
  const studentRows = sortedStudents.map((s, idx) => {
    const termGrade = grades[s.id]?.terms[termName];
    const r = Array(numCols).fill(null);

    r[0] = getCellObject(idx + 1);
    r[1] = getCellObject(`${s.lastName} ${s.firstName}`.toUpperCase());

    for (let i = 0; i < evalsCount; i++) {
      const evalGrade = termGrade?.evaluations[`eval_${i}`];
      if (evalGrade === "Exento") {
        r[2 + i] = getCellObject("EX");
      } else if (evalGrade === "N/A") {
        r[2 + i] = getCellObject("N/A");
      } else if (typeof evalGrade === "number") {
        r[2 + i] = getCellObject(evalGrade);
      } else {
        r[2 + i] = null;
      }
    }

    traitList.forEach((trait, i) => {
      const val = termGrade?.traits[trait.name];
      r[2 + evalsCount + 1 + i] = typeof val === "number" ? getCellObject(val) : null;
    });

    const calcs = calculateTermGrades(
      termGrade?.evaluations || {},
      evalsCount,
      termGrade?.traits || {},
      traitList,
      traitWeight
    );

    r[2 + evalsCount + traitList.length + 1] = getCellObject(Number(calcs.traitsSum.toFixed(2)));
    r[2 + evalsCount + traitList.length + 2] = getCellObject(Number(calcs.finalGrade.toFixed(2)));
    // Col 2 + evalsCount + traitList.length + 3 is the Reajuste column, remains null.
    r[2 + evalsCount + traitList.length + 4] = getCellObject(calcs.finalGradeRounded);

    if (is5to) {
      const methGrade = s.methodologyGrades?.[termName] ?? "";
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

      r[2 + evalsCount + traitList.length + 5] = methGrade !== "" ? getCellObject(methGrade) : null;
      r[2 + evalsCount + traitList.length + 6] = finalPromediada !== "" ? getCellObject(finalPromediada) : null;
    }

    return r;
  });

  blockRows.push(...studentRows);

  // Set merges adjusted by rowOffset
  const merges: XLSX.Range[] = [];
  const o = rowOffset;

  // Row 1 Merges: B1 to Col (2 + E + T - 1), Date from (2 + E + T) to end
  merges.push({ s: { r: o, c: 1 }, e: { r: o, c: 2 + evalsCount + traitList.length - 1 } });
  merges.push({ s: { r: o, c: 2 + evalsCount + traitList.length }, e: { r: o, c: 2 + evalsCount + traitList.length + 4 + (is5to ? 2 : 0) } });

  // Row 2 Merges: A2 to B2, C2 to H2/spacer, traits summary
  merges.push({ s: { r: o + 1, c: 0 }, e: { r: o + 1, c: 1 } });
  merges.push({ s: { r: o + 1, c: 2 }, e: { r: o + 1, c: 2 + evalsCount } });
  merges.push({ s: { r: o + 1, c: 2 + evalsCount + 1 }, e: { r: o + 1, c: 2 + evalsCount + traitList.length } });

  // Vertical merges for summary metrics columns (Row 2 to 6, i.e., index o + 1 to o + 5)
  merges.push({ s: { r: o + 1, c: 2 + evalsCount + traitList.length + 1 }, e: { r: o + 5, c: 2 + evalsCount + traitList.length + 1 } });
  merges.push({ s: { r: o + 1, c: 2 + evalsCount + traitList.length + 2 }, e: { r: o + 5, c: 2 + evalsCount + traitList.length + 2 } });
  merges.push({ s: { r: o + 1, c: 2 + evalsCount + traitList.length + 3 }, e: { r: o + 5, c: 2 + evalsCount + traitList.length + 3 } });
  merges.push({ s: { r: o + 1, c: 2 + evalsCount + traitList.length + 4 }, e: { r: o + 5, c: 2 + evalsCount + traitList.length + 4 } });
  if (is5to) {
    merges.push({ s: { r: o + 1, c: 2 + evalsCount + traitList.length + 5 }, e: { r: o + 5, c: 2 + evalsCount + traitList.length + 5 } });
    merges.push({ s: { r: o + 1, c: 2 + evalsCount + traitList.length + 6 }, e: { r: o + 5, c: 2 + evalsCount + traitList.length + 6 } });
  }

  // Row 3 Merges: A3 to B3, vertical evaluations and traits
  merges.push({ s: { r: o + 2, c: 0 }, e: { r: o + 2, c: 1 } });
  for (let i = 0; i <= evalsCount; i++) {
    merges.push({ s: { r: o + 2, c: 2 + i }, e: { r: o + 4, c: 2 + i } });
  }
  for (let i = 0; i < traitList.length; i++) {
    merges.push({ s: { r: o + 2, c: 2 + evalsCount + 1 + i }, e: { r: o + 5, c: 2 + evalsCount + 1 + i } });
  }

  // Row 4 & 5 merges
  merges.push({ s: { r: o + 3, c: 0 }, e: { r: o + 3, c: 1 } });
  merges.push({ s: { r: o + 4, c: 0 }, e: { r: o + 4, c: 1 } });

  // Row 6 merges: C6 to spacer column
  merges.push({ s: { r: o + 5, c: 2 }, e: { r: o + 5, c: 2 + evalsCount } });

  return {
    rows: blockRows,
    merges,
    numCols,
    blockHeight: blockRows.length,
  };
}

function getUltimateGrade(
  student: Student,
  termGrade: any,
  config: any,
  termName: TermName,
  is5to: boolean
): { finalGrade: number; hasData: boolean } {
  if (!termGrade) return { finalGrade: 0, hasData: false };
  const hasEvaluations = Object.keys(termGrade.evaluations).length > 0;
  const hasTraits = Object.keys(termGrade.traits).length > 0;
  if (!hasEvaluations && !hasTraits) return { finalGrade: 0, hasData: false };

  const calcs = calculateTermGrades(
    termGrade.evaluations,
    config.evaluationsCount,
    termGrade.traits,
    config.traits,
    config.traitWeight
  );

  let finalVal = calcs.finalGradeRounded;
  if (is5to) {
    const methGrade = student.methodologyGrades?.[termName] ?? "";
    const isNA = methGrade === "N/A";
    const numVal = Number(methGrade);
    const isInvalid = (methGrade as any) !== "" && !isNA && (isNaN(numVal) || !Number.isInteger(numVal) || numVal < 1 || numVal > 20);

    if (methGrade !== "" && methGrade !== undefined && methGrade !== null && !isNA && !isInvalid) {
      finalVal = Math.round((calcs.finalGradeRounded + numVal) / 2);
    }
  }

  return { finalGrade: finalVal, hasData: true };
}

// Asynchronous Consolidated Master Exporter
export async function exportConsolidatedExcel(
  scope: "term" | "full",
  selectedTerm: TermName | undefined,
  classesList: Class[],
  studentsList: Student[],
  gradeService: any,
  professorName: string,
  onProgress?: (progressText: string) => void
) {
  const wb = XLSX.utils.book_new();
  const sheetNamesUsed = new Set<string>();

  for (let cIdx = 0; cIdx < classesList.length; cIdx++) {
    const classItem = classesList[cIdx];

    if (onProgress) {
      onProgress(`Procesando asignatura: ${classItem.subject} (${cIdx + 1}/${classesList.length})...`);
    }

    // Yield control to main UI thread to prevent blocking
    await new Promise((resolve) => setTimeout(resolve, 10));

    // Fetch grades for this specific class
    const gradesList = await gradeService.getForClass(classItem.id);
    const gradesMap: Record<string, GradeRecord> = {};
    gradesList.forEach((g: any) => {
      gradesMap[g.studentId] = g;
    });

    // Filter students enrolled in this classroom's course/section
    const enrolled = studentsList.filter(
      (s) => s.year === classItem.year && s.section === classItem.section
    );

    let sheetRows: any[][] = [];
    let merges: XLSX.Range[] = [];
    let numCols = 10;

    if (scope === "term") {
      const termName = selectedTerm || "1er Lapso";
      const block = generateClassTermBlock(classItem, enrolled, gradesMap, termName, professorName, 0);
      sheetRows = block.rows;
      merges = block.merges;
      numCols = block.numCols;
    } else {
      let currentOffset = 0;

      // 1. Momento I Block
      const block1 = generateClassTermBlock(classItem, enrolled, gradesMap, "1er Lapso", professorName, currentOffset);
      sheetRows.push(...block1.rows);
      merges.push(...block1.merges);
      numCols = Math.max(numCols, block1.numCols);
      currentOffset += block1.blockHeight;

      // Spacer row
      sheetRows.push(Array(numCols).fill(null));
      currentOffset += 1;

      // 2. Momento II Block
      const block2 = generateClassTermBlock(classItem, enrolled, gradesMap, "2do Lapso", professorName, currentOffset);
      sheetRows.push(...block2.rows);
      merges.push(...block2.merges);
      numCols = Math.max(numCols, block2.numCols);
      currentOffset += block2.blockHeight;

      // Spacer row
      sheetRows.push(Array(numCols).fill(null));
      currentOffset += 1;

      // 3. Momento III Block
      const block3 = generateClassTermBlock(classItem, enrolled, gradesMap, "3er Lapso", professorName, currentOffset);
      sheetRows.push(...block3.rows);
      merges.push(...block3.merges);
      numCols = Math.max(numCols, block3.numCols);
      currentOffset += block3.blockHeight;

      // Spacer row
      sheetRows.push(Array(numCols).fill(null));
      currentOffset += 1;

      // 4. Annual Performance Summary Block
      const summaryStartRow = currentOffset;
      const summaryRowsData: any[][] = [];

      // Summary Title Row
      const sRow1 = Array(numCols).fill(null);
      sRow1[0] = getCellObject("RESUMEN DE RENDIMIENTO ANUAL", true);
      summaryRowsData.push(sRow1);

      // Summary Sub-Headers
      const sRow2 = Array(numCols).fill(null);
      sRow2[0] = getCellObject("NRO.", true);
      sRow2[1] = getCellObject("APELLIDOS Y NOMBRES", true);
      sRow2[2] = getCellObject("MOMENTO I", true);
      sRow2[3] = getCellObject("MOMENTO II", true);
      sRow2[4] = getCellObject("MOMENTO III", true);
      sRow2[5] = getCellObject("DEF. ANUAL", true);
      sRow2[6] = getCellObject("DEFINITIVA ANUAL", true);
      summaryRowsData.push(sRow2);

      // Map annual performance row per student
      const sortedStudents = [...enrolled].sort((a, b) => {
        const nameA = `${a.lastName} ${a.firstName}`.toUpperCase();
        const nameB = `${b.lastName} ${b.firstName}`.toUpperCase();
        return nameA.localeCompare(nameB, "es");
      });

      sortedStudents.forEach((s, idx) => {
        const term1 = gradesMap[s.id]?.terms["1er Lapso"];
        const term2 = gradesMap[s.id]?.terms["2do Lapso"];
        const term3 = gradesMap[s.id]?.terms["3er Lapso"];

        const config1 = classItem.termConfigs["1er Lapso"];
        const config2 = classItem.termConfigs["2do Lapso"];
        const config3 = classItem.termConfigs["3er Lapso"];

        const is5to = classItem.year === "5to" && classItem.subject.toUpperCase() === "AMT";
        const res1 = getUltimateGrade(s, term1, config1, "1er Lapso", is5to);
        const res2 = getUltimateGrade(s, term2, config2, "2do Lapso", is5to);
        const res3 = getUltimateGrade(s, term3, config3, "3er Lapso", is5to);

        let defsSum = 0;
        let defsCount = 0;

        if (res1.hasData) { defsSum += res1.finalGrade; defsCount++; }
        if (res2.hasData) { defsSum += res2.finalGrade; defsCount++; }
        if (res3.hasData) { defsSum += res3.finalGrade; defsCount++; }

        const rawAvg = defsCount > 0 ? defsSum / defsCount : 0;
        const roundedAvg = defsCount > 0 ? Math.min(20, Math.max(0, Math.round(rawAvg))) : 0;

        const sRow = Array(numCols).fill(null);
        sRow[0] = getCellObject(idx + 1);
        sRow[1] = getCellObject(`${s.lastName} ${s.firstName}`.toUpperCase());
        sRow[2] = res1.hasData ? getCellObject(res1.finalGrade) : getCellObject("—");
        sRow[3] = res2.hasData ? getCellObject(res2.finalGrade) : getCellObject("—");
        sRow[4] = res3.hasData ? getCellObject(res3.finalGrade) : getCellObject("—");
        sRow[5] = defsCount > 0 ? getCellObject(Number(rawAvg.toFixed(2))) : getCellObject("—");
        sRow[6] = defsCount > 0 ? getCellObject(roundedAvg) : getCellObject("—");
        summaryRowsData.push(sRow);
      });

      sheetRows.push(...summaryRowsData);

      // Horizontal merge for annual summary header
      merges.push({
        s: { r: summaryStartRow, c: 0 },
        e: { r: summaryStartRow, c: numCols - 1 },
      });
    }

    const ws = XLSX.utils.aoa_to_sheet(sheetRows);
    ws["!merges"] = merges;

    // Enable Excel Gridlines
    ws["!views"] = [{ showGridLines: true }];
    ws["!sheetViews"] = [{ showGridLines: true }];

    // Auto-fit Column widths
    const maxLens = Array(numCols).fill(10);
    maxLens[0] = 5;
    maxLens[1] = 35;
    enrolled.forEach((s) => {
      const len = `${s.lastName} ${s.firstName}`.length;
      if (len > maxLens[1]) {
        maxLens[1] = len;
      }
    });
    ws["!cols"] = maxLens.map((l) => ({ wch: l + 3 }));

    // Generate unique tab names (max 31 chars in Excel)
    let baseTabName = `${classItem.year.toUpperCase()} AÑO ${classItem.section.toUpperCase()}`;
    if (sheetNamesUsed.has(baseTabName)) {
      const subjPart = classItem.subject.substring(0, 10).toUpperCase();
      baseTabName = `${classItem.year.toUpperCase()} ${classItem.section.toUpperCase()} (${subjPart})`;
    }
    if (baseTabName.length > 31) {
      baseTabName = baseTabName.substring(0, 31);
    }
    let tabIndex = 1;
    let finalTabName = baseTabName;
    while (sheetNamesUsed.has(finalTabName)) {
      const suffix = `_${tabIndex}`;
      finalTabName = baseTabName.substring(0, 31 - suffix.length) + suffix;
      tabIndex++;
    }

    sheetNamesUsed.add(finalTabName);
    XLSX.utils.book_append_sheet(wb, ws, finalTabName);
  }

  if (onProgress) {
    onProgress("Escribiendo archivo de Excel...");
  }
  await new Promise((resolve) => setTimeout(resolve, 10));

  const filename = scope === "term"
    ? `Planilla_Consolidada_${selectedTerm?.replace(" ", "_")}.xlsx`
    : "Planilla_Consolidada_Ano_Escolar.xlsx";

  XLSX.writeFile(wb, filename);
}
