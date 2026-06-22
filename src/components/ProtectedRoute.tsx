"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { School } from "lucide-react";

export default function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login");
    }
  }, [user, loading, router]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0b0b14] flex flex-col items-center justify-center relative overflow-hidden">
        {/* Glow Effects */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-purple-600/5 rounded-full blur-3xl pointer-events-none" />
        
        <div className="flex flex-col items-center space-y-4">
          <div className="relative">
            {/* Spinning accent border */}
            <div className="w-16 h-16 rounded-full border-t-2 border-r-2 border-purple-500 animate-spin" />
            <div className="absolute inset-0 flex items-center justify-center text-purple-400">
              <School className="w-6 h-6 animate-pulse" />
            </div>
          </div>
          <span className="text-sm font-semibold tracking-widest text-purple-400 uppercase animate-pulse">
            Academia Grades
          </span>
          <span className="text-xs text-gray-500">Cargando base de datos...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return null; // Will redirect in useEffect
  }

  return <>{children}</>;
}
