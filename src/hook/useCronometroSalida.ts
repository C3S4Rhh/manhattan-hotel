"use client";

import { useEffect, useState } from "react";

export interface EstadoCronometro {
  texto: string;
  atrasado: boolean;
}

export function useCronometroSalida(
  activo: boolean,
  fechaIngreso?: string | null,
  cantidadDias: number = 1,
  diasExtra: number = 0
): EstadoCronometro | null {
  const [cronometro, setCronometro] = useState<EstadoCronometro | null>(null);

  useEffect(() => {
    if (!activo || !fechaIngreso) {
      setCronometro(null);
      return;
    }

    const calcular = () => {
      const fechaIso = String(fechaIngreso);
      const [fechaParte, horaParte = "12:00:00"] = fechaIso.includes("T")
        ? fechaIso.split("T")
        : fechaIso.split(" ");
      const [year, month, day] = (fechaParte || "").split("-").map(Number);
      const [hours = 12] = (horaParte || "").split(":").map(Number);

      if (!year || !month || !day) {
        setCronometro(null);
        return;
      }

      const ahora = new Date();
      const fechaSalida = new Date(year, month - 1, day, 13, 0, 0);

      if (hours >= 5 && hours < 13) {
        fechaSalida.setDate(fechaSalida.getDate() + 1);
      } else if (hours >= 13) {
        fechaSalida.setDate(fechaSalida.getDate() + 1);
      }

      const diasContratados = Number(cantidadDias) || 1;
      const totalDiasASumar = diasContratados - 1 + (Number(diasExtra) || 0);
      fechaSalida.setDate(fechaSalida.getDate() + totalDiasASumar);

      const diferencia = fechaSalida.getTime() - ahora.getTime();

      if (diferencia <= 0) {
        const excedido = Math.abs(diferencia);
        const h = Math.floor(excedido / (1000 * 60 * 60));
        const m = Math.floor((excedido % (1000 * 60 * 60)) / (1000 * 60));
        setCronometro({
          texto: `+${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`,
          atrasado: true,
        });
      } else {
        const h = Math.floor(diferencia / (1000 * 60 * 60));
        const m = Math.floor((diferencia % (1000 * 60 * 60)) / (1000 * 60));
        const s = Math.floor((diferencia % (1000 * 60)) / 1000);
        setCronometro({
          texto: `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`,
          atrasado: false,
        });
      }
    };

    calcular();
    const timer = setInterval(calcular, 1000);
    return () => clearInterval(timer);
  }, [activo, fechaIngreso, cantidadDias, diasExtra]);

  return cronometro;
}
