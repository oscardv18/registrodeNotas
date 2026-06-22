"use client";

import React, { useState, useEffect } from "react";
import { Class, TermConfig, TermName, TraitConfig } from "@/lib/types";
import { X, Sliders, Plus, Trash2, Save, Sparkles, BookOpen, AlertTriangle } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

interface ClassConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (classId: string, termConfigs: Class["termConfigs"]) => Promise<void>;
  classItem: Class;
}

const TERMS: TermName[] = ["1er Lapso", "2do Lapso", "3er Lapso"];

export default function ClassConfigModal({ isOpen, onClose, onSave, classItem }: ClassConfigModalProps) {
  const [activeTerm, setActiveTerm] = useState<TermName>("1er Lapso");
  
  // Local states matching the selected term's configuration
  const [evaluationsCount, setEvaluationsCount] = useState(4);
  const [traits, setTraits] = useState<TraitConfig[]>([]);
  const [traitWeight, setTraitWeight] = useState(15);
  
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Keep track of unsaved changes in temporary record of all terms
  const [tempConfigs, setTempConfigs] = useState<Record<TermName, TermConfig> | null>(null);

  // Initialize tempConfigs from classItem
  useEffect(() => {
    if (classItem && classItem.termConfigs) {
      setTempConfigs(JSON.parse(JSON.stringify(classItem.termConfigs)));
    }
  }, [classItem, isOpen]);

  // Load configs when activeTerm changes
  useEffect(() => {
    if (tempConfigs && tempConfigs[activeTerm]) {
      const config = tempConfigs[activeTerm];
      setEvaluationsCount(config.evaluationsCount);
      setTraits(
        (config.traits || []).map((t) => ({ name: t.name || "", maxPoints: t.maxPoints || 0 }))
      );
      setTraitWeight(config.traitWeight);
    } else if (classItem && classItem.termConfigs && classItem.termConfigs[activeTerm]) {
      const config = classItem.termConfigs[activeTerm];
      setEvaluationsCount(config.evaluationsCount);
      setTraits(
        (config.traits || []).map((t) => ({ name: t.name || "", maxPoints: t.maxPoints || 0 }))
      );
      setTraitWeight(config.traitWeight);
    } else {
      // Default fallback
      setEvaluationsCount(4);
      setTraits([
        { name: "Puntualidad", maxPoints: 1 },
        { name: "Vocabulario", maxPoints: 1 },
        { name: "Seguir Instrucciones", maxPoints: 1 }
      ]);
      setTraitWeight(15);
    }
    setError(null);
  }, [classItem, activeTerm, isOpen, tempConfigs]);

  // Save changes from local state to tempConfigs
  const saveActiveTermToTemp = () => {
    if (!tempConfigs) return;
    tempConfigs[activeTerm] = {
      evaluationsCount,
      traits: [...traits],
      traitWeight,
    };
  };

  // Sync local states to tempConfigs when they change
  useEffect(() => {
    saveActiveTermToTemp();
  }, [evaluationsCount, traits, traitWeight]);

  // Handle tab switcher: save active configs first, then switch
  const handleTermChange = (term: TermName) => {
    if (!tempConfigs) return;
    
    // Save current active term states to temp
    tempConfigs[activeTerm] = {
      evaluationsCount,
      traits: [...traits],
      traitWeight,
    };
    
    // Switch active tab
    setActiveTerm(term);
  };

  const handleTraitNameChange = (index: number, name: string) => {
    const updated = [...traits];
    updated[index].name = name;
    setTraits(updated);
    setError(null);
  };

  const handleTraitPointsChange = (index: number, points: number) => {
    const updated = [...traits];
    updated[index].maxPoints = Math.max(0, points);
    setTraits(updated);
    setError(null);
  };

  const handleAddTraitRow = () => {
    const allowed = (20 * traitWeight) / 100;
    const currentPointsSum = traits.reduce((sum, t) => sum + t.maxPoints, 0);
    const remaining = Math.max(0, allowed - currentPointsSum);
    
    setTraits([...traits, { name: "", maxPoints: remaining > 0 ? Number(remaining.toFixed(1)) : 1 }]);
    setError(null);
  };

  const handleRemoveTrait = (indexToRemove: number) => {
    setTraits(traits.filter((_, idx) => idx !== indexToRemove));
    setError(null);
  };

  const validateTermConfigPoints = (config: TermConfig, termName: string): boolean => {
    const allowedPoints = (20 * config.traitWeight) / 100;
    const currentPointsSum = config.traits.reduce((sum, t) => sum + t.maxPoints, 0);
    
    if (config.traitWeight > 0 && Math.abs(currentPointsSum - allowedPoints) > 0.01) {
      setError(
        `Error en ${termName}: La suma de los puntos asignados (${currentPointsSum.toFixed(2)} pts) debe ser exactamente igual a ${allowedPoints.toFixed(2)} pts.`
      );
      return false;
    }
    if (config.traits.some((t) => !t.name.trim())) {
      setError(`Error en ${termName}: Hay rasgos con el nombre vacío.`);
      return false;
    }
    return true;
  };

  const handleSubmit = async () => {
    if (!tempConfigs) return;
    
    // Push active local states first
    const activeConfig: TermConfig = {
      evaluationsCount,
      traits: [...traits],
      traitWeight,
    };
    tempConfigs[activeTerm] = activeConfig;

    // Validate ALL terms before saving
    for (const term of TERMS) {
      if (!validateTermConfigPoints(tempConfigs[term], term)) {
        return; // Stop and keep modal open with error
      }
    }

    setIsSubmitting(true);
    setError(null);
    try {
      await onSave(classItem.id, tempConfigs);
      onClose();
    } catch (err: any) {
      setError(err.message || "Error al actualizar la configuración.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const allowedPoints = (20 * traitWeight) / 100;
  const currentPointsSum = traits.reduce((sum, t) => sum + t.maxPoints, 0);
  const hasEmptyNames = traits.some((t) => !t.name.trim());
  const pointsMismatch = traitWeight > 0 && Math.abs(currentPointsSum - allowedPoints) > 0.01;
  const isSaveDisabled = isSubmitting || hasEmptyNames || pointsMismatch;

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

          {/* Modal Container */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 15 }}
            className="glass-modal w-full max-w-2xl rounded-3xl overflow-hidden shadow-2xl relative z-10"
          >
            <div className="flex items-center justify-between px-6 py-5 border-b border-white/5">
              <div className="flex items-center gap-2 text-purple-400">
                <Sliders className="w-5 h-5" />
                <div>
                  <h3 className="font-bold text-white text-base">
                    Configuración Académica del Lapso
                  </h3>
                  <p className="text-xs text-gray-400">
                    {classItem.subject} — {classItem.year} Año, Sección "{classItem.section}"
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-1 rounded-lg text-gray-400 hover:text-white hover:bg-white/5 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Term Tabs */}
            <div className="flex border-b border-white/5 bg-white/[0.01]">
              {TERMS.map((term) => {
                const isActive = activeTerm === term;
                return (
                  <button
                    key={term}
                    onClick={() => handleTermChange(term)}
                    className={`flex-1 py-3.5 text-xs font-semibold uppercase tracking-wider transition-all border-b-2 cursor-pointer ${
                      isActive
                        ? "border-purple-500 text-purple-400 bg-purple-500/[0.02]"
                        : "border-transparent text-gray-400 hover:text-gray-200 hover:bg-white/5"
                    }`}
                  >
                    {term}
                  </button>
                );
              })}
            </div>

            <div className="p-6 space-y-6 max-h-[60vh] overflow-y-auto">
              {error && (
                <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                  {error}
                </div>
              )}

              {/* Evaluations Count Slider */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-bold text-white flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4 text-purple-400" />
                    Evaluaciones Académicas
                  </label>
                  <span className="text-xs font-bold text-purple-400 bg-purple-500/10 border border-purple-500/20 px-2.5 py-1 rounded-lg font-mono">
                    {evaluationsCount} Evals
                  </span>
                </div>
                <p className="text-xs text-gray-400">
                  Establece cuántas columnas de evaluaciones prácticas/teóricas se generarán en la planilla.
                </p>
                <div className="flex items-center gap-4 pt-1">
                  <input
                    type="range"
                    min="1"
                    max="10"
                    value={evaluationsCount}
                    onChange={(e) => setEvaluationsCount(Number(e.target.value))}
                    className="flex-1 accent-purple-500 cursor-pointer h-1.5 bg-white/10 rounded-lg appearance-none"
                  />
                  <span className="text-xs font-semibold text-gray-400 font-mono w-4">
                    {evaluationsCount}
                  </span>
                </div>
              </div>

              <hr className="border-white/5" />

              {/* Traits Weight Selector */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-bold text-white flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-purple-400" />
                    Ponderación de Rasgos Conductuales
                  </label>
                  <span className="text-xs font-bold text-purple-400 bg-purple-500/10 border border-purple-500/20 px-2.5 py-1 rounded-lg">
                    {traitWeight}% ({ allowedPoints.toFixed(1) } Pts Máx)
                  </span>
                </div>
                <p className="text-xs text-gray-400">
                  Porcentaje de la Nota Definitiva del Lapso asignado a rasgos conductuales (máximo 4 puntos = 20%).
                </p>
                <select
                  value={traitWeight}
                  onChange={(e) => {
                    const weight = Number(e.target.value);
                    setTraitWeight(weight);
                    // Initialize or clear rows based on weight
                    if (weight === 0) {
                      setTraits([]);
                    } else {
                      const allowed = (20 * weight) / 100;
                      setTraits([{ name: "Puntualidad", maxPoints: allowed }]);
                    }
                  }}
                  className="glass-input w-full px-4 py-2.5 text-sm rounded-xl cursor-pointer"
                  style={{ colorScheme: "dark" }}
                >
                  <option value={0} className="bg-[#111122]">0% — Sin rasgos (Nota Definitiva 100% evaluaciones)</option>
                  <option value={10} className="bg-[#111122]">10% — Rasgos deben sumar exactamente 2.0 Puntos</option>
                  <option value={15} className="bg-[#111122]">15% — Rasgos deben sumar exactamente 3.0 Puntos</option>
                  <option value={20} className="bg-[#111122]">20% — Rasgos deben sumar exactamente 4.0 Puntos</option>
                </select>
              </div>

              {traitWeight > 0 && (
                <>
                  <hr className="border-white/5" />

                  {/* Traits Repeatable Rows Section */}
                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/5 pb-2">
                      <div>
                        <label className="text-sm font-bold text-white">
                          Rasgos y Puntos Máximos
                        </label>
                        <p className="text-xs text-gray-400 mt-0.5">
                          Modifica los nombres y límites de puntos asignados a cada columna.
                        </p>
                      </div>
                      <div className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-white/5 border border-white/5 shrink-0 self-start sm:self-auto font-mono">
                        Asignado: <span className={Math.abs(currentPointsSum - allowedPoints) < 0.01 ? "text-emerald-400" : "text-amber-400"}>{currentPointsSum.toFixed(1)}</span> / {allowedPoints.toFixed(1)} pts
                      </div>
                    </div>

                    {/* Validation Alerts */}
                    {pointsMismatch && (
                      <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>
                          Falta calibrar: La suma de los puntos ({currentPointsSum.toFixed(1)} pts) debe ser exactamente **{allowedPoints.toFixed(1)}** pts. {currentPointsSum < allowedPoints ? `Te faltan ${(allowedPoints - currentPointsSum).toFixed(1)} pts.` : `Te pasas por ${(currentPointsSum - allowedPoints).toFixed(1)} pts.`}
                        </span>
                      </div>
                    )}

                    {/* Repeatable Rows */}
                    <div className="space-y-3">
                      {traits.length === 0 ? (
                        <p className="text-xs text-gray-500 italic p-4 text-center">
                          Haz clic abajo para añadir tu primer rasgo conductual.
                        </p>
                      ) : (
                        traits.map((trait, idx) => (
                          <div key={idx} className="flex gap-2.5 items-center">
                            <input
                              type="text"
                              required
                              placeholder="Nombre del Rasgo (Ej. Vocabulario)"
                              value={trait.name}
                              onChange={(e) => handleTraitNameChange(idx, e.target.value)}
                              className={`glass-input flex-1 px-3.5 py-2 text-xs rounded-xl ${!trait.name.trim() ? "border-red-500/50" : ""}`}
                            />
                            <div className="flex items-center gap-1.5 bg-white/5 border border-white/5 px-2.5 py-1 rounded-xl w-32 shrink-0">
                              <label htmlFor={`pts_${idx}`} className="text-[10px] text-gray-400 font-semibold uppercase">Límite:</label>
                              <input
                                id={`pts_${idx}`}
                                type="number"
                                step="0.1"
                                min="0.1"
                                max={allowedPoints}
                                value={trait.maxPoints}
                                onChange={(e) => handleTraitPointsChange(idx, Number(e.target.value))}
                                className="bg-transparent border-none text-white text-xs font-bold w-full text-center focus:outline-none font-mono"
                              />
                              <span className="text-[10px] text-gray-400 shrink-0">pts</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveTrait(idx)}
                              className="p-2 rounded-xl text-red-400 hover:text-red-300 hover:bg-red-500/10 border border-transparent hover:border-red-500/10 transition-colors cursor-pointer"
                              title="Remover fila"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={handleAddTraitRow}
                      disabled={currentPointsSum >= allowedPoints - 0.01}
                      className="flex items-center justify-center gap-1.5 w-full bg-white/5 hover:bg-white/10 disabled:opacity-40 disabled:pointer-events-none text-white px-4 py-2.5 rounded-xl text-xs font-semibold cursor-pointer border border-white/10 transition-colors"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Añadir Fila de Rasgo</span>
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* Footer */}
            <div className="flex justify-end gap-3 px-6 py-5 border-t border-white/5 bg-white/[0.01]">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 rounded-xl text-sm font-semibold border border-white/10 text-gray-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
                disabled={isSubmitting}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={isSaveDisabled}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-purple-600 hover:bg-purple-500 disabled:bg-purple-800 disabled:opacity-50 text-white shadow-lg shadow-purple-600/20 transition-all cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {isSubmitting ? "Guardando..." : "Guardar Configuración"}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
