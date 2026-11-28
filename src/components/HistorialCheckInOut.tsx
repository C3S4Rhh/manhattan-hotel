"use client";
import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/lib/supabase";
import { EstadoEstancias } from "./EstadoEstancias";

interface MovimientoHistorial {
  id: string;
  hospedajeId: string;
  tipo: "Check-in" | "Check-out";
  fechaHoraSort: number;
  fechaTexto: string;
  noches: number;
  idHabitacion: string;
  nroHabitacion: string;
  precioBaseHab: number;
  huesped: string;
  efectivo: number;
  qr: number;
  saldoActual: number;
  recepcionista: string;
}

export function HistorialCheckInOut({
  usuario,
  onVolverHabitaciones,
}: {
  usuario: any;
  onVolverHabitaciones: () => void;
}) {
  const [cargando, setCargando] = useState(true);
  const [movimientos, setMovimientos] = useState<MovimientoHistorial[]>([]);
  const [busqueda, setBusqueda] = useState("");
  const [filtroTipo, setFiltroTipo] = useState<"todos" | "Check-in" | "Check-out">("todos");
  const [habSeleccionada, setHabSeleccionada] = useState<any>(null);

  useEffect(() => {
    cargarHistorial();
  }, []);

  const cargarHistorial = async () => {
    setCargando(true);
    try {
      const [{ data: hospedajesData }, { data: habitacionesData }, { data: usuariosData }, { data: cajaData }] =
        await Promise.all([
          supabase
            .from("hospedajes")
            .select(`
              id,
              id_habitacion,
              id_usuario,
              nombre_huesped,
              cantidad_dias,
              medios_dias_extra,
              fecha_ingreso,
              hora_ingreso,
              fecha_salida,
              hora_salida,
              recepcionista,
              responsable,
              precio_acordado,
              a_cuenta,
              saldo_total,
              descuento_monto,
              estado
            `)
            .order("fecha_ingreso", { ascending: false }),
          supabase.from("habitaciones").select("id, numero, precio_base"),
          supabase.from("usuarios").select("id, nombre"),
          supabase
            .from("caja_movimientos")
            .select("id, id_hospedaje, id_habitacion, fecha, tipo_movimiento, monto_efectivo, monto_qr, monto_a_cuenta, monto_total"),
        ]);

      const habMap = new Map<string, { numero: string; precio_base: number }>();
      (habitacionesData || []).forEach((h: any) => {
        habMap.set(String(h.id), {
          numero: String(h.numero),
          precio_base: Number(h.precio_base || 150),
        });
      });

      const usrMap = new Map<string, string>();
      (usuariosData || []).forEach((u: any) => {
        usrMap.set(String(u.id), u.nombre);
      });

      // Agrupar pagos EF / QR por hospedaje (o por habitación si no tiene id_hospedaje)
      const pagosPorHospedaje = new Map<string, { ef: number; qr: number }>();
      (cajaData || [])
        .filter((m: any) => m.tipo_movimiento === "ingreso")
        .forEach((m: any) => {
          const key = m.id_hospedaje ? String(m.id_hospedaje) : `hab_${m.id_habitacion}`;
          const prev = pagosPorHospedaje.get(key) || { ef: 0, qr: 0 };
          const ef = Number(m.monto_efectivo || 0);
          const qr = Number(m.monto_qr || 0);
          if (ef > 0 || qr > 0) {
            prev.ef += ef;
            prev.qr += qr;
          } else {
            prev.ef += Number(m.monto_a_cuenta || m.monto_total || 0);
          }
          pagosPorHospedaje.set(key, prev);
        });

      const filas: MovimientoHistorial[] = [];

      (hospedajesData || []).forEach((h: any) => {
        const habInfo = habMap.get(String(h.id_habitacion)) || {
          numero: "S/N",
          precio_base: 150,
        };
        const recep =
          h.recepcionista ||
          h.responsable ||
          (h.id_usuario ? usrMap.get(String(h.id_usuario)) : "") ||
          "Administración";

        const noches = Math.max(1, Math.round(Number(h.cantidad_dias || 1) + Number(h.medios_dias_extra || 0)));
        const precioTotal = Number(h.precio_acordado || habInfo.precio_base * noches);
        const pagado = Number(h.a_cuenta || 0);
        const descuento = Number(h.descuento_monto || 0);
        const saldoActual =
          h.saldo_total !== null && h.saldo_total !== undefined
            ? Math.max(0, Number(h.saldo_total))
            : Math.max(0, precioTotal - pagado - descuento);

        const pagosHosp =
          pagosPorHospedaje.get(String(h.id)) ||
          pagosPorHospedaje.get(`hab_${h.id_habitacion}`) || { ef: pagado, qr: 0 };

        const fechaIngresoDate = h.fecha_ingreso ? new Date(h.fecha_ingreso) : new Date();
        const horaIng = h.hora_ingreso
          ? String(h.hora_ingreso).slice(0, 5)
          : fechaIngresoDate.toTimeString().slice(0, 5);
        const fechaIngStr = `${fechaIngresoDate.toISOString().slice(0, 10)} · ${horaIng}`;

        filas.push({
          id: `${h.id}-checkin`,
          hospedajeId: h.id,
          tipo: "Check-in",
          fechaHoraSort: fechaIngresoDate.getTime(),
          fechaTexto: fechaIngStr,
          noches,
          idHabitacion: h.id_habitacion,
          nroHabitacion: habInfo.numero,
          precioBaseHab: habInfo.precio_base,
          huesped: h.nombre_huesped || "Sin registrar",
          efectivo: pagosHosp.ef,
          qr: pagosHosp.qr,
          saldoActual,
          recepcionista: recep,
        });

        if (h.fecha_salida || h.estado === "finalizada" || h.estado === "checkout") {
          const fechaSalidaDate = h.fecha_salida ? new Date(h.fecha_salida) : new Date();
          const horaSal = h.hora_salida
            ? String(h.hora_salida).slice(0, 5)
            : fechaSalidaDate.toTimeString().slice(0, 5);
          const fechaSalStr = `${fechaSalidaDate.toISOString().slice(0, 10)} · ${horaSal}`;

          filas.push({
            id: `${h.id}-checkout`,
            hospedajeId: h.id,
            tipo: "Check-out",
            fechaHoraSort: fechaSalidaDate.getTime(),
            fechaTexto: fechaSalStr,
            noches,
            idHabitacion: h.id_habitacion,
            nroHabitacion: habInfo.numero,
            precioBaseHab: habInfo.precio_base,
            huesped: h.nombre_huesped || "Sin registrar",
            efectivo: pagosHosp.ef,
            qr: pagosHosp.qr,
            saldoActual: 0,
            recepcionista: h.responsable_ultimo_cambio || recep,
          });
        }
      });

      filas.sort((a, b) => b.fechaHoraSort - a.fechaHoraSort);
      setMovimientos(filas);
    } catch (error) {
      console.error("Error cargando historial de check-in y check-out:", error);
    } finally {
      setCargando(false);
    }
  };

  const movimientosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return movimientos.filter((m) => {
      if (filtroTipo !== "todos" && m.tipo !== filtroTipo) return false;
      if (!q) return true;
      return (
        m.huesped.toLowerCase().includes(q) ||
        m.nroHabitacion.toLowerCase().includes(q) ||
        m.recepcionista.toLowerCase().includes(q)
      );
    });
  }, [movimientos, busqueda, filtroTipo]);

  const formatBs = (val: number) =>
    `Bs ${Number(val || 0).toLocaleString("es-BO", {
      minimumFractionDigits: Number.isInteger(val) ? 0 : 2,
      maximumFractionDigits: 2,
    })}`;

  return (
    <div className="min-h-screen bg-slate-100/80 p-4 md:p-8 text-slate-800">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Encabezado */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-slate-400">
              Recepción · Movimientos
            </p>
            <h1 className="text-2xl md:text-3xl font-black tracking-tight text-slate-900 mt-1">
              HISTORIAL DE CHECK-IN Y CHECK-OUT
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              Cada ingreso y salida queda asociado a su habitación, huésped y recepcionista.
            </p>
          </div>

          <button
            onClick={onVolverHabitaciones}
            className="self-start sm:self-auto bg-white hover:bg-slate-50 text-slate-800 font-semibold text-xs px-4 py-2.5 rounded-xl border border-slate-200 shadow-sm transition"
          >
            ← Habitaciones
          </button>
        </div>

        {/* Tarjeta contenedora */}
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-5 md:p-6 space-y-5">
          {/* Barra de filtros */}
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar huésped, habitación o recepcionista"
              className="w-full sm:w-72 text-sm px-3.5 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400"
            />

            <select
              value={filtroTipo}
              onChange={(e) => setFiltroTipo(e.target.value as any)}
              className="text-sm font-medium px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            >
              <option value="todos">Todos</option>
              <option value="Check-in">Check-in</option>
              <option value="Check-out">Check-out</option>
            </select>

            <span className="text-xs font-semibold bg-blue-50 text-blue-600 px-3 py-1.5 rounded-full">
              {movimientosFiltrados.length} movimientos
            </span>
          </div>

          {/* Tabla */}
          {cargando ? (
            <div className="py-12 text-center text-xs font-bold uppercase tracking-wider text-slate-400">
              Cargando historial de movimientos...
            </div>
          ) : movimientosFiltrados.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">
              No se encontraron movimientos con los filtros actuales.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[760px]">
                <thead>
                  <tr className="border-b border-slate-100 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    <th className="py-3 pr-4">Movimiento</th>
                    <th className="py-3 px-4">Habitación / Huésped</th>
                    <th className="py-3 px-4">Fecha y Noches</th>
                    <th className="py-3 px-4">Pagado al Registrar</th>
                    <th className="py-3 px-4">Recepcionista</th>
                    <th className="py-3 pl-4 text-right"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {movimientosFiltrados.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 pr-4 align-middle">
                        {item.tipo === "Check-out" ? (
                          <span className="inline-block text-xs font-bold px-3 py-1 rounded-full bg-blue-50 text-blue-600 border border-blue-100">
                            Check-out
                          </span>
                        ) : (
                          <span className="inline-block text-xs font-bold px-3 py-1 rounded-full bg-emerald-50 text-emerald-600 border border-emerald-100">
                            Check-in
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-middle font-bold text-slate-800">
                        #{item.nroHabitacion} · {item.huesped}
                      </td>

                      <td className="py-3.5 px-4 align-middle">
                        <div className="font-bold text-slate-800 text-xs">
                          {item.fechaTexto}
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5">
                          {item.noches} {item.noches === 1 ? "noche" : "noches"}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-middle">
                        <div className="font-bold text-slate-800 text-xs">
                          EF {formatBs(item.efectivo)} · QR {formatBs(item.qr)}
                        </div>
                        <div className="text-xs text-slate-400 mt-0.5">
                          Saldo actual {formatBs(item.saldoActual)}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-middle text-slate-700 text-xs font-medium">
                        {item.recepcionista}
                      </td>

                      <td className="py-3.5 pl-4 align-middle text-right">
                        <button
                          onClick={() =>
                            setHabSeleccionada({
                              id: item.idHabitacion,
                              numero: item.nroHabitacion,
                              precio_base: item.precioBaseHab,
                              hospedajeId: item.hospedajeId,
                            })
                          }
                          className="text-xs font-bold text-blue-600 hover:text-blue-800 hover:underline whitespace-nowrap"
                        >
                          Ver estancia
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Modal EstadoEstancias  */}
      {habSeleccionada && (
        <EstadoEstancias
          hab={habSeleccionada}
          usuario={usuario}
          onClose={() => setHabSeleccionada(null)}
          onSuccess={() => {
            setHabSeleccionada(null);
            cargarHistorial();
          }}
        />
      )}
    </div>
  );
}
