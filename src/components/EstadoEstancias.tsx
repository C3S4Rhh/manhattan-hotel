"use client";
import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { useDetallesEstancia } from "@/hook/useDetallesEstancia";
import { ResumenFinancieroEstancia } from "@/components/estancias/ResumenFinancieroEstancia";
import { TablaSeguimientoDiario } from "@/components/estancias/TablaSeguimientoDiario";

function formatearFechaTabla(valor?: string | null) {
  if (!valor) return "Sin registrar";
  const match = String(valor).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  return String(valor);
}

function formatearHoraTabla(valor?: string | null, fallbackTimestamp?: string | null) {
  if (valor) {
    return String(valor).slice(0, 5);
  }
  if (fallbackTimestamp) {
    const match = String(fallbackTimestamp).match(/T(\d{2}:\d{2})| (\d{2}:\d{2})/);
    const hora = match?.[1] || match?.[2];
    if (hora) return hora;
  }
  return "Sin registrar";
}

export function EstadoEstancias({
  hab,
  usuario,
  onClose,
  onSuccess,
  onIrACheckout,
}: {
  hab: any;
  usuario: any;
  onClose: () => void;
  onSuccess: () => void;
  onIrACheckout?: (datos: { hab: any; hospedaje: any }) => void;
}) {
  const [guardando, setGuardando] = useState(false);
  const [cerrarPorBackdrop, setCerrarPorBackdrop] = useState(false);

  const displayResponsable =
    usuario?.nombre || usuario?.user_metadata?.nombre || "admin";

  const {
    cargando,
    registro,
    reservaVinculada,
    clientes,
    movimientosCaja,
    historialDias,
    setHistorialDias,
    habitacionesVinculadas,
    precioBaseHab,
    recargar,
  } = useDetallesEstancia({
    hab,
    displayResponsable,
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !guardando) onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, guardando]);

  const handleCambiarPrecioDia = (index: number, nuevoPrecio: number) => {
    setHistorialDias((prev) => {
      const actualizado = [...prev];
      const fila = { ...actualizado[index] };
      fila.precioHabitacion = nuevoPrecio;
      fila.saldoTotalDia = Math.max(
        0,
        nuevoPrecio - Number(fila.aCuenta || 0) - Number(fila.descuentoDia || 0),
      );
      actualizado[index] = fila;
      return actualizado;
    });
  };

  const sumaPreciosDias = historialDias.reduce(
    (acc, f) => acc + Number(f.precioHabitacion || 0),
    0,
  );
  const acordadoUnitario =
    historialDias.length > 0
      ? Number((sumaPreciosDias / historialDias.length).toFixed(2))
      : Number(registro?.precio_acordado || 0);
  const mostrarAcordadoHeader =
    historialDias.length > 0 &&
    precioBaseHab > 0 &&
    Math.abs(acordadoUnitario - precioBaseHab) >= 0.01;

  const fechaIngresoRaw =
    registro?.fecha_ingreso ||
    registro?.created_at ||
    hab?.hospedaje_activo?.fecha_ingreso ||
    null;
  const fechaIngresoTexto = formatearFechaTabla(fechaIngresoRaw);
  const horaIngresoTexto = formatearHoraTabla(
    registro?.hora_ingreso,
    fechaIngresoRaw,
  );

  const handleGuardarCambios = async () => {
    if (!registro?.id) return;
    setGuardando(true);
    try {
      const sumaPrecios = sumaPreciosDias;
      const totalCobrado = movimientosCaja.reduce(
        (acc, m) => acc + Number(m.montoCobrado || 0),
        0,
      );
      const descuentoAplicado = Number(registro.descuento_monto || 0);
      const saldoRestante = Math.max(
        0,
        sumaPrecios - totalCobrado - descuentoAplicado,
      );

      const { error } = await supabase
        .from("hospedajes")
        .update({
          precio_acordado:
            sumaPrecios > 0 ? sumaPrecios : registro.precio_acordado,
          a_cuenta: totalCobrado,
          saldo_total: sumaPrecios,
          cuenta_pendiente: saldoRestante,
          responsable_ultimo_cambio: displayResponsable,
          ultima_modificacion_at: new Date().toISOString(),
        })
        .eq("id", registro.id);

      if (error) {
        console.error("Error al guardar cambios de estancia:", error.message);
        alert("No se pudieron guardar los cambios.");
        return;
      }

      await recargar();
      onSuccess();
    } finally {
      setGuardando(false);
    }
  };

  const totalCajaVinculado = movimientosCaja.reduce(
    (acc, m) => acc + Number(m.montoCobrado || 0),
    0,
  );
  const descuentoAplicado = Number(registro?.descuento_monto || 0);
  const totalYaPagado = historialDias.reduce(
    (acc, curr) => acc + Number(curr.aCuenta || 0),
    0,
  );
  const saldoPendienteTotal = historialDias.reduce(
    (acc, curr) => acc + Number(curr.saldoTotalDia || 0),
    0,
  );

  if (cargando) {
    return (
      <div
        onClick={onClose}
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="bg-white p-8 rounded-3xl text-center"
        >
          <p className="font-bold text-slate-500 uppercase text-xs">
            Cargando datos financieros...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      onMouseDown={(e) => {
        setCerrarPorBackdrop(!guardando && e.target === e.currentTarget);
      }}
      onClick={(e) => {
        if (cerrarPorBackdrop && e.target === e.currentTarget) {
          onClose();
        }
        setCerrarPorBackdrop(false);
      }}
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-[100] flex items-center justify-center p-4"
    >
      <div
        onMouseDown={() => setCerrarPorBackdrop(false)}
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-[32px] w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="bg-slate-950 p-6 text-white shrink-0 flex justify-between items-center">
          <div>
            <p className="text-[10px] font-bold text-blue-400 uppercase tracking-[0.3em]">
              Estado de Estancias y Caja
            </p>
            <div className="flex flex-wrap items-center gap-3 mt-0.5">
              <h2 className="text-2xl font-black italic">
                HABITACIÓN #{hab?.numero}
              </h2>
              {precioBaseHab > 0 && (
                <span className="bg-blue-500/20 border border-blue-400/40 text-blue-200 text-xs font-bold px-3 py-1 rounded-full">
                  Precio Habitación: Bs. {precioBaseHab.toFixed(2)} / día
                </span>
              )}
              {mostrarAcordadoHeader && (
                <span className="bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-bold px-3 py-1 rounded-full">
                  Acordado: Bs. {acordadoUnitario.toFixed(2)} / noche
                </span>
              )}
              {historialDias.length > 0 && (
                <span className="bg-indigo-500/20 border border-indigo-400/40 text-indigo-200 text-xs font-bold px-3 py-1 rounded-full">
                  {historialDias.length}{" "}
                  {historialDias.length === 1 ? "noche" : "noches"}
                </span>
              )}
            </div>
            {habitacionesVinculadas.length > 1 && (
              <p className="text-[10px] text-amber-300 font-semibold mt-0.5">
                Incluye historial de cambio de habitación (
                {habitacionesVinculadas.length} habitaciones)
              </p>
            )}
            {reservaVinculada && (
              <p className="text-[10px] text-slate-300 mt-0.5">
                Origen: Reserva ({reservaVinculada.estado}) · Adelanto inicial:
                Bs. {Number(reservaVinculada.monto_adelanto || 0).toFixed(2)}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white transition-colors text-2xl font-bold cursor-pointer"
          >
            ×
          </button>
        </div>

        {/* Contenido scrolleable */}
        <div className="p-6 space-y-6 overflow-y-auto">
          {/* Check-In / Check-Out */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-emerald-50/60 border border-emerald-100 p-4 rounded-2xl space-y-2">
              <span className="text-[10px] font-black text-emerald-700 uppercase tracking-wider block">
                📥 Check-In y Huéspedes
              </span>
              <div className="text-xs space-y-1 text-slate-700 font-medium">
                {clientes.length > 0 ? (
                  clientes.map((c, i) => (
                    <div
                      key={c.id || i}
                      className={
                        i > 0 ? "mt-2 pt-2 border-t border-emerald-200/50" : ""
                      }
                    >
                      <p>
                        <strong className="text-slate-900">Nombre:</strong>{" "}
                        {c.clientes?.nombre || "Sin registrar"}
                      </p>
                      <p>
                        <strong className="text-slate-900">Doc:</strong>{" "}
                        {c.clientes?.documento || "S/N"}
                      </p>
                    </div>
                  ))
                ) : (
                  <p>
                    <strong className="text-slate-900">Nombres:</strong>{" "}
                    {registro?.nombre_huesped || "Sin registrar"}
                  </p>
                )}
                <p className="pt-1">
                  <strong className="text-slate-900">Fecha Ingreso:</strong>{" "}
                  {fechaIngresoTexto}
                </p>
                <p>
                  <strong className="text-slate-900">Hora Ingreso:</strong>{" "}
                  {horaIngresoTexto}
                </p>
                <p>
                  <strong className="text-slate-900">
                    Responsable Check-In:
                  </strong>{" "}
                  {registro?.responsable ||
                    registro?.recepcionista ||
                    displayResponsable}
                </p>
              </div>
            </div>

            <div className="bg-rose-50/60 border border-rose-100 p-4 rounded-2xl space-y-2">
              <span className="text-[10px] font-black text-rose-700 uppercase tracking-wider block">
                📤 Estado y Salida
              </span>
              <div className="text-xs space-y-1 text-slate-700 font-medium">
                <p>
                  <strong className="text-slate-900">Estado Estancia:</strong>{" "}
                  {registro?.estado || "activo"}
                </p>
                <p>
                  <strong className="text-slate-900">Fecha Salida:</strong>{" "}
                  {registro?.fecha_salida
                    ? formatearFechaTabla(registro.fecha_salida)
                    : "En curso"}
                </p>
                <p>
                  <strong className="text-slate-900">
                    Último Responsable:
                  </strong>{" "}
                  {registro?.responsable_ultimo_cambio ||
                    registro?.responsable ||
                    "Pendiente"}
                </p>
              </div>
            </div>
          </div>

          {/* Resumen Financiero */}
          <ResumenFinancieroEstancia
            habNumero={hab?.numero}
            movimientosCaja={movimientosCaja}
            totalCajaVinculado={totalCajaVinculado}
            descuentoAplicado={descuentoAplicado}
            totalYaPagado={totalYaPagado}
            saldoPendienteTotal={saldoPendienteTotal}
          />

          {/* Tabla de Control Diario */}
          <TablaSeguimientoDiario
            historialDias={historialDias}
            onCambiarPrecioDia={handleCambiarPrecioDia}
          />
        </div>

        {/* Footer */}
        <div className="p-5 bg-slate-50 border-t border-slate-100 flex flex-wrap justify-end gap-3 shrink-0">
          {registro && (
            <button
              type="button"
              disabled={guardando}
              onClick={handleGuardarCambios}
              className="bg-slate-900 text-white px-5 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider hover:bg-slate-800 disabled:opacity-50 transition-all cursor-pointer"
            >
              {guardando ? "Guardando..." : "Guardar Cambios"}
            </button>
          )}
          {registro && onIrACheckout && (
            <button
              type="button"
              onClick={() => onIrACheckout({ hab, hospedaje: registro })}
              className="bg-rose-600 text-white px-6 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider hover:bg-rose-700 transition-all shadow-md shadow-rose-600/20 cursor-pointer"
            >
              Ir a Gestión de Salida
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="bg-slate-200 text-slate-700 px-6 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider hover:bg-slate-300 transition-all cursor-pointer"
          >
            Cerrar Vista
          </button>
        </div>
      </div>
    </div>
  );
}

export default EstadoEstancias;
