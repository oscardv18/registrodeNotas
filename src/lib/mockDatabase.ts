// LocalStorage-backed Mock Database for High School Grade Management
import { Student, Class, GradeRecord } from "./types";

const LOCAL_STORAGE_KEYS = {
  STUDENTS: "grades_mock_students",
  CLASSES: "grades_mock_classes",
  GRADES: "grades_mock_grades",
  AUTH: "grades_mock_auth_user",
};

// Seed data
const DEFAULT_STUDENTS: Student[] = [];

const DEFAULT_CLASSES: Class[] = [];

const DEFAULT_GRADES: GradeRecord[] = [];

// Helper to initialize LocalStorage with seed data
function initializeStorage() {
  if (typeof window === "undefined") return;
  if (!localStorage.getItem(LOCAL_STORAGE_KEYS.STUDENTS)) {
    localStorage.setItem(LOCAL_STORAGE_KEYS.STUDENTS, JSON.stringify(DEFAULT_STUDENTS));
  }
  if (!localStorage.getItem(LOCAL_STORAGE_KEYS.CLASSES)) {
    localStorage.setItem(LOCAL_STORAGE_KEYS.CLASSES, JSON.stringify(DEFAULT_CLASSES));
  }
  if (!localStorage.getItem(LOCAL_STORAGE_KEYS.GRADES)) {
    localStorage.setItem(LOCAL_STORAGE_KEYS.GRADES, JSON.stringify(DEFAULT_GRADES));
  }
}

// Read database helper
function getStore<T>(key: string): T[] {
  if (typeof window === "undefined") return [];
  initializeStorage();
  const data = localStorage.getItem(key);
  return data ? JSON.parse(data) : [];
}

// Save database helper
function setStore<T>(key: string, data: T[]): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(key, JSON.stringify(data));
}

export const mockDb = {
  // Auth Operations
  getCurrentUser: () => {
    if (typeof window === "undefined") return null;
    const userStr = localStorage.getItem(LOCAL_STORAGE_KEYS.AUTH);
    return userStr ? JSON.parse(userStr) : null;
  },
  login: async (email: string, pass: string) => {
    if (email === "admin@grades.com" && pass === "admin123") {
      const user = { uid: "TEACHER_001", email: "admin@grades.com", displayName: "Prof. Administrador" };
      localStorage.setItem(LOCAL_STORAGE_KEYS.AUTH, JSON.stringify(user));
      return user;
    }
    throw new Error("Credenciales inválidas. Use admin@grades.com / admin123 para el modo demo.");
  },
  logout: async () => {
    localStorage.removeItem(LOCAL_STORAGE_KEYS.AUTH);
  },

  // Student CRUD Operations
  getStudents: async (): Promise<Student[]> => {
    return getStore<Student>(LOCAL_STORAGE_KEYS.STUDENTS);
  },
  addStudent: async (student: Omit<Student, "id" | "createdAt">): Promise<Student> => {
    const students = getStore<Student>(LOCAL_STORAGE_KEYS.STUDENTS);
    const newStudent: Student = {
      ...student,
      id: `STU_${Math.random().toString(36).substring(2, 11).toUpperCase()}`,
      createdAt: new Date().toISOString(),
    };
    students.push(newStudent);
    setStore(LOCAL_STORAGE_KEYS.STUDENTS, students);
    return newStudent;
  },
  updateStudent: async (id: string, updates: Partial<Omit<Student, "id" | "createdAt">>): Promise<Student> => {
    const students = getStore<Student>(LOCAL_STORAGE_KEYS.STUDENTS);
    const idx = students.findIndex((s) => s.id === id);
    if (idx === -1) throw new Error("Student not found");
    students[idx] = { ...students[idx], ...updates, updatedAt: new Date().toISOString() };
    setStore(LOCAL_STORAGE_KEYS.STUDENTS, students);
    return students[idx];
  },
  deleteStudent: async (id: string): Promise<void> => {
    const students = getStore<Student>(LOCAL_STORAGE_KEYS.STUDENTS);
    const filtered = students.filter((s) => s.id !== id);
    setStore(LOCAL_STORAGE_KEYS.STUDENTS, filtered);

    // Also remove grades associated with this student
    const grades = getStore<GradeRecord>(LOCAL_STORAGE_KEYS.GRADES);
    const remainingGrades = grades.filter((g) => g.studentId !== id);
    setStore(LOCAL_STORAGE_KEYS.GRADES, remainingGrades);
  },

  // Class Operations
  getClasses: async (): Promise<Class[]> => {
    return getStore<Class>(LOCAL_STORAGE_KEYS.CLASSES);
  },
  addClass: async (newClass: Omit<Class, "id" | "createdAt">): Promise<Class> => {
    const classes = getStore<Class>(LOCAL_STORAGE_KEYS.CLASSES);
    const item: Class = {
      ...newClass,
      id: `CLASS_${newClass.subject.toLowerCase().replace(/[^a-z0-9]/g, "")}_${newClass.year}_${newClass.section}`,
      createdAt: new Date().toISOString(),
    };
    classes.push(item);
    setStore(LOCAL_STORAGE_KEYS.CLASSES, classes);
    return item;
  },
  updateClassConfig: async (classId: string, termConfigs: Class["termConfigs"]): Promise<Class> => {
    const classes = getStore<Class>(LOCAL_STORAGE_KEYS.CLASSES);
    const idx = classes.findIndex((c) => c.id === classId);
    if (idx === -1) throw new Error("Class not found");
    classes[idx].termConfigs = termConfigs;
    setStore(LOCAL_STORAGE_KEYS.CLASSES, classes);
    return classes[idx];
  },

  // Grades Operations
  getGradesForClass: async (classId: string): Promise<GradeRecord[]> => {
    const grades = getStore<GradeRecord>(LOCAL_STORAGE_KEYS.GRADES);
    return grades.filter((g) => g.classId === classId);
  },
  saveGradeRecord: async (record: Omit<GradeRecord, "id">): Promise<GradeRecord> => {
    const grades = getStore<GradeRecord>(LOCAL_STORAGE_KEYS.GRADES);
    const id = `${record.studentId}_${record.classId}`;
    const idx = grades.findIndex((g) => g.id === id);

    const fullRecord: GradeRecord = {
      ...record,
      id,
    };

    if (idx === -1) {
      grades.push(fullRecord);
    } else {
      grades[idx] = fullRecord;
    }
    setStore(LOCAL_STORAGE_KEYS.GRADES, grades);
    return fullRecord;
  },
  nukeDatabase: async () => {
    localStorage.setItem(LOCAL_STORAGE_KEYS.STUDENTS, JSON.stringify([]));
    localStorage.setItem(LOCAL_STORAGE_KEYS.CLASSES, JSON.stringify([]));
    localStorage.setItem(LOCAL_STORAGE_KEYS.GRADES, JSON.stringify([]));
  },
};
