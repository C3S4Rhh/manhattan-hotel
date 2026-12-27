"use client";

import type { EstadoCronometro } from "@/hook/useCronometroSalida";

interface CronometroSalidaBadgeProps {
  cronometro: EstadoCronometro | null;
}

export function CronometroSalidaBadge({
  cronometro,
}: CronometroSalidaBadgeProps) {
  if (!cronometro) return null;

  return (
    <div
      className={`px-3 py-1.5 rounded-xl border flex items-center justify-between gap-2 ${
        cronometro.atrasado
          ? "bg-rose-50 border-rose-200 text-rose-700"
          : "bg-slate-900 border-slate-700 text-white"
      }`}
    >
      <span
        className={`text-[8px] font-black uppercase tracking-wider ${
          cronometro.atrasado ? "text-rose-500" : "text-sky-400"
        }`}
      >
        {cronometro.atrasado ? "Excedido" : "Salida"}
      </span>
      <span className="text-xs font-black font-mono tabular-nums">
        {cronometro.texto}
      </span>
    </div>
  );
}