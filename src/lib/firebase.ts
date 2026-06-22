import { initializeApp, getApps, getApp } from "firebase/app";
import {
  getAuth,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  onAuthStateChanged as firebaseOnAuthStateChanged,
  User as FirebaseUser,
} from "firebase/auth";
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  updateDoc,
  deleteDoc,
  collection,
  getDocs,
  query,
  where,
} from "firebase/firestore";
import { mockDb } from "./mockDatabase";
import { Student, Class, GradeRecord, Teacher, TermName } from "./types";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

// Check if all essential keys are present
const isFirebaseEnabled = !!(
  process.env.NEXT_PUBLIC_FIREBASE_API_KEY &&
  process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
);

export const isDemoMode = !isFirebaseEnabled;

let app;
let auth: any = null;
let db: any = null;

if (isFirebaseEnabled) {
  try {
    app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
    auth = getAuth(app);
    db = getFirestore(app);
    if (typeof window !== "undefined") {
      console.log("Firebase initialized in LIVE MODE");
    }
  } catch (error) {
    if (typeof window !== "undefined") {
      console.error("Failed to initialize Live Firebase, falling back to Demo Mode", error);
    }
  }
} else {
  if (typeof window !== "undefined") {
    console.log("Firebase keys missing. Running in DEMO MODE (Fallback to LocalStorage)");
  }
}

// ----------------- Service Facades -----------------

// Authentication API
export const authService = {
  login: async (email: string, pass: string): Promise<Teacher> => {
    if (isDemoMode) {
      return mockDb.login(email, pass);
    }
    const userCredential = await signInWithEmailAndPassword(auth, email, pass);
    const user = userCredential.user;
    return {
      uid: user.uid,
      email: user.email || "",
      displayName: user.displayName || "Profesor",
    };
  },

  logout: async (): Promise<void> => {
    if (isDemoMode) {
      return mockDb.logout();
    }
    await firebaseSignOut(auth);
  },

  onAuthStateChange: (callback: (user: Teacher | null) => void) => {
    if (isDemoMode) {
      // Simulate listener with initial value
      const currentUser = mockDb.getCurrentUser();
      callback(currentUser);
      
      // We can mock a simple event emitter using storage events if needed,
      // but standard React State updates cover active transitions.
      const handleStorageChange = () => {
        const u = mockDb.getCurrentUser();
        callback(u);
      };
      if (typeof window !== "undefined") {
        window.addEventListener("storage", handleStorageChange);
      }
      return () => {
        if (typeof window !== "undefined") {
          window.removeEventListener("storage", handleStorageChange);
        }
      };
    }

    return firebaseOnAuthStateChanged(auth, (user: FirebaseUser | null) => {
      if (user) {
        callback({
          uid: user.uid,
          email: user.email || "",
          displayName: user.displayName || "Profesor",
        });
      } else {
        callback(null);
      }
    });
  },
};

// Students API
export const studentService = {
  getAll: async (): Promise<Student[]> => {
    if (isDemoMode) {
      return mockDb.getStudents();
    }
    const snap = await getDocs(collection(db, "students"));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Student));
  },

  create: async (student: Omit<Student, "id" | "createdAt">): Promise<Student> => {
    if (isDemoMode) {
      return mockDb.addStudent(student);
    }
    const newDocRef = doc(collection(db, "students"));
    const newStudent: Student = {
      ...student,
      id: newDocRef.id,
      createdAt: new Date().toISOString(),
    };
    await setDoc(newDocRef, newStudent);
    return newStudent;
  },

  update: async (id: string, updates: Partial<Omit<Student, "id" | "createdAt">>): Promise<Student> => {
    if (isDemoMode) {
      return mockDb.updateStudent(id, updates);
    }
    const docRef = doc(db, "students", id);
    const updateData = {
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    await updateDoc(docRef, updateData);
    
    // Fetch updated document
    const updatedSnap = await getDoc(docRef);
    return { id: updatedSnap.id, ...updatedSnap.data() } as Student;
  },

  delete: async (id: string): Promise<void> => {
    if (isDemoMode) {
      return mockDb.deleteStudent(id);
    }
    // Delete student document
    await deleteDoc(doc(db, "students", id));
    
    // In a live Firebase setup, we could delete associated grades either
    // client-side or through a Cloud Function. For this app, let's do it client-side.
    const gradesSnap = await getDocs(
      query(collection(db, "grades"), where("studentId", "==", id))
    );
    const deletePromises = gradesSnap.docs.map((d) => deleteDoc(d.ref));
    await Promise.all(deletePromises);
  },
};

const normalizeClass = (c: Class): Class => {
  if (!c || !c.termConfigs) return c;
  const termConfigs = { ...c.termConfigs };
  (Object.keys(termConfigs) as TermName[]).forEach((term) => {
    const config = termConfigs[term];
    if (config && config.traits) {
      config.traits = config.traits.map((t: any) => {
        if (typeof t === "string") {
          // Heal legacy string representations to TraitConfig objects
          const count = config.traits.length;
          const maxPoints = count > 0 ? ((20 * config.traitWeight) / 100) / count : 1;
          return { name: t, maxPoints };
        }
        return t;
      });
    }
  });
  return { ...c, termConfigs };
};

// Classes API
export const classService = {
  getAll: async (): Promise<Class[]> => {
    if (isDemoMode) {
      const list = await mockDb.getClasses();
      return list.map(normalizeClass);
    }
    const snap = await getDocs(collection(db, "classes"));
    return snap.docs.map((d) => normalizeClass({ id: d.id, ...d.data() } as Class));
  },

  create: async (newClass: Omit<Class, "id" | "createdAt">): Promise<Class> => {
    if (isDemoMode) {
      const created = await mockDb.addClass(newClass);
      return normalizeClass(created);
    }
    const newDocRef = doc(collection(db, "classes"));
    const item: Class = {
      ...newClass,
      id: newDocRef.id,
      createdAt: new Date().toISOString(),
    };
    await setDoc(newDocRef, item);
    return normalizeClass(item);
  },

  updateConfig: async (classId: string, termConfigs: Class["termConfigs"]): Promise<Class> => {
    if (isDemoMode) {
      const updated = await mockDb.updateClassConfig(classId, termConfigs);
      return normalizeClass(updated);
    }
    const docRef = doc(db, "classes", classId);
    await updateDoc(docRef, { termConfigs });
    const updatedSnap = await getDoc(docRef);
    return normalizeClass({ id: updatedSnap.id, ...updatedSnap.data() } as Class);
  },
};

// Grades API
export const gradeService = {
  getForClass: async (classId: string): Promise<GradeRecord[]> => {
    if (isDemoMode) {
      return mockDb.getGradesForClass(classId);
    }
    const snap = await getDocs(
      query(collection(db, "grades"), where("classId", "==", classId))
    );
    return snap.docs.map((d) => d.data() as GradeRecord);
  },

  save: async (record: Omit<GradeRecord, "id">): Promise<GradeRecord> => {
    const id = `${record.studentId}_${record.classId}`;
    if (isDemoMode) {
      return mockDb.saveGradeRecord(record);
    }
    const docRef = doc(db, "grades", id);
    const fullRecord: GradeRecord = {
      ...record,
      id,
    };
    await setDoc(docRef, fullRecord);
    return fullRecord;
  },
};

// Administrative & System operations
export const systemService = {
  nukeDatabase: async (): Promise<void> => {
    if (isDemoMode) {
      await mockDb.nukeDatabase();
      return;
    }
    
    // Batch deletion of students
    const studentsSnap = await getDocs(collection(db, "students"));
    const deleteStudents = studentsSnap.docs.map((d) => deleteDoc(d.ref));
    
    // Batch deletion of classes
    const classesSnap = await getDocs(collection(db, "classes"));
    const deleteClasses = classesSnap.docs.map((d) => deleteDoc(d.ref));
    
    // Batch deletion of grades
    const gradesSnap = await getDocs(collection(db, "grades"));
    const deleteGrades = gradesSnap.docs.map((d) => deleteDoc(d.ref));
    
    await Promise.all([
      ...deleteStudents,
      ...deleteClasses,
      ...deleteGrades,
    ]);
  }
};
