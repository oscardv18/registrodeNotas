export type AcademicYear = "1ro" | "2do" | "3ro" | "4to" | "5to";

export interface Student {
  id: string; // Internal unique ID (e.g. STU_1234)
  firstName: string;
  lastName: string;
  year: AcademicYear;
  section: string; // e.g. "A", "B", "C"
  createdAt: string;
  updatedAt?: string;
  methodologyGrades?: Partial<Record<TermName, number | "N/A">>;
}

export interface TraitConfig {
  name: string;
  maxPoints: number;
}

export interface TermConfig {
  evaluationsCount: number; // e.g. 4
  traits: TraitConfig[];
  traitWeight: number; // e.g. 10 (representing 10% / 2 points out of 20) or 20 (20% / 4 points)
}

export type TermName = "1er Lapso" | "2do Lapso" | "3er Lapso";

export interface Class {
  id: string; // e.g. CLASS_math_5to_A
  subject: string; // e.g. "Matemáticas"
  year: AcademicYear;
  section: string;
  teacherId: string;
  createdAt: string;
  termConfigs: Record<TermName, TermConfig>;
}

export interface TermGrade {
  evaluations: Record<string, number | "N/A" | "Exento">; // key: eval_0, eval_1... value: grade (0-20) or "N/A"
  traits: Record<string, number>; // key: traitName, value: grade (0-20)
  finalGrade: number; // Calculated grade (0-20)
  updatedAt?: string;
}

export interface GradeRecord {
  id: string; // studentId_classId
  studentId: string;
  classId: string;
  terms: Record<TermName, TermGrade>;
}

export interface Teacher {
  uid: string;
  email: string;
  displayName: string;
}
