"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";

interface HabitacionSuciaModalProps {
  hab: any;
  fechaReferencia?: string;
  onClose: () => void;
  onSuccess?: () => void;
  onVerEstado?: (hab: any) => void;
  onEditarHabitacion?: (hab: any) => void;
}

function formatearFechaConsulta(iso?: string): string {
  if (!iso) return "—";
  const limpia = iso.slice(0, 10);
  const [y, m, d] = limpia.split("-").map(Number);
  if (!y || !m || !d) return limpia;
  const meses = [
    "ene", "feb", "mar", "abr", "may", "jun",
    "jul", "ago", "sep", "oct", "nov", "dic",
  ];
  return `${d} ${meses[m - 1] || ""} ${y}`;
}

export function HabitacionSuciaModal({
  hab,
  fechaReferencia,
  onClose,
  onSuccess,
  onVerEstado,
  onEditarHabitacion,
}: HabitacionSuciaModalProps) {
  const [guardando, setGuardando] = useState(false);

  const estadoLower = String(hab?.estado_actual || "").trim().toLowerCase();
  const esAlquilerOAdmin = estadoLower === "alquiler" || estadoLower === "admin";

  const badgeConfig =
    estadoLower === "alquiler"
      ? { label: "Alquiler", cls: "bg-orange-100 text-orange-700" }
      : estadoLower === "admin"
        ? { label: "Admin", cls: "bg-orange-100 text-orange-700" }
        : { label: "Sucio", cls: "bg-rose-100 text-rose-700" };

  const fechaTexto = formatearFechaConsulta(
    fechaReferencia || new Date().toLocaleDateString("en-CA"),
  );

  const handleMarcarLibre = async () => {
    if (!hab?.id || guardando) return;
    setGuardando(true);
    try {
      const payload: Record<string, any> = {
        estado_actual: "L",
      };
      if (!esAlquilerOAdmin) {
        payload.estado_limpieza = "limpio";
      }

      const { error } = await supabase
        .from("habitaciones")
        .update(payload)
        .eq("id", hab.id);

      if (error) throw error;
      onSuccess?.();
      onClose();
    } catch (err: any) {
      console.error("Error al actualizar habitación:", err);
      alert(err?.message || "No se pudo actualizar la habitación.");
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={() => !guardando && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Gestión de habitación ${hab?.numero}`}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-3xl overflow-hidden shadow-2xl bg-white border border-slate-200"
      >
        <div className="bg-slate-950 px-7 py-6 text-white flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-black uppercase tracking-[0.22em] text-slate-400">
              Gestión de estancias
            </p>
            <h2 className="text-3xl sm:text-4xl font-black italic tracking-tight mt-1">
              HABITACIÓN #{hab?.numero}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={guardando}
            aria-label="Cerrar"
            className="w-9 h-9 rounded-xl hover:bg-white/10 text-slate-300 hover:text-white text-xl font-bold flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50"
          >
            ×
          </button>
        </div>

        <div className="p-7 space-y-6">
          <div className="py-5 text-center border-b border-slate-200">
            <p className="text-sm font-medium text-slate-500">
              {esAlquilerOAdmin
                ? "Habitación asignada a alquiler/administración sin check-in activo."
                : "Todavía no se registró un check-in en esta habitación."}
            </p>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-black uppercase tracking-[0.16em] text-slate-500">
                Estado de la habitación
              </span>
              <span
                className={`px-3 py-1 rounded-full text-[11px] font-black uppercase ${badgeConfig.cls}`}
              >
                {badgeConfig.label}
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {hab?.tipo ? (
                <span className="px-3.5 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">
                  {hab.tipo}
                </span>
              ) : null}
              <span className="px-3.5 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">
                Limpieza: {hab?.estado_limpieza || "—"}
              </span>
              <span className="px-3.5 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">
                Consulta: {fechaTexto}
              </span>
            </div>

            {hab?.observaciones ? (
              <div className="bg-amber-50 border-l-4 border-amber-400 px-3.5 py-2.5 rounded-r-xl text-xs font-bold text-amber-900">
                ⚠️ {hab.observaciones}
              </div>
            ) : null}
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5 flex-wrap">
            {onVerEstado ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onVerEstado(hab);
                }}
                className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer"
              >
                Movimientos
              </button>
            ) : null}

            {onEditarHabitacion ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEditarHabitacion(hab);
                }}
                className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer"
              >
                Editar habitación
              </button>
            ) : null}

            <button
              type="button"
              onClick={onClose}
              disabled={guardando}
              className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer disabled:opacity-50"
            >
              Volver
            </button>

            <button
              type="button"
              onClick={handleMarcarLibre}
              disabled={guardando}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
            >
              {guardando
                ? "Actualizando..."
                : esAlquilerOAdmin
                  ? "Finalizar alquiler"
                  : "Marcar libre"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
