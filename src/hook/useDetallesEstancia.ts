"use client";
import { useState, useEffect, useCallback } from "react";
import { cargarDetallesEstanciaService } from "@/services/estanciasService";

export function useDetallesEstancia({
  hab,
  displayResponsable,
}: {
  hab: any;
  displayResponsable: string;
}) {
  const [cargando, setCargando] = useState(true);
  const [registro, setRegistro] = useState<any>(null);
  const [reservaVinculada, setReservaVinculada] = useState<any>(null);
  const [clientes, setClientes] = useState<any[]>([]);
  const [movimientosCaja, setMovimientosCaja] = useState<any[]>([]);
  const [historialDias, setHistorialDias] = useState<any[]>([]);
  const [habitacionesVinculadas, setHabitacionesVinculadas] = useState<
    string[]
  >([]);
  const [precioBaseHab, setPrecioBaseHab] = useState<number>(0);

  const cargar = useCallback(async () => {
    if (!hab?.id && !hab?.hospedajeId) {
      setCargando(false);
      return;
    }

    setCargando(true);
    try {
      const datos = await cargarDetallesEstanciaService({
        hab,
        displayResponsable,
      });

      setRegistro(datos.registro);
      setReservaVinculada(datos.reservaVinculada);
      setClientes(datos.clientes);
      setMovimientosCaja(datos.movimientosCaja);
      setHistorialDias(datos.historialDias);
      setHabitacionesVinculadas(datos.habitacionesVinculadas);
      setPrecioBaseHab(datos.precioBaseHab);
    } catch (error) {
      console.error("Error al cargar detalles de la estancia:", error);
    } finally {
      setCargando(false);
    }
  }, [hab?.id, hab?.hospedajeId, hab?.numero, hab?.precio_base, displayResponsable]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  return {
    cargando,
    registro,
    reservaVinculada,
    clientes,
    movimientosCaja,
    historialDias,
    setHistorialDias,
    habitacionesVinculadas,
    precioBaseHab,
    recargar: cargar,
  };
}
