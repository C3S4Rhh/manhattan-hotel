"use client";
import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import { useCheckOut } from "@/hook/useCheckOut";
import { HuespedItem } from "./HuespedItem";
import { CambioHabitacionModal } from "./CambioHabitacionModal";
import { GuestForm } from "./GuestForm";

export function CheckOutModal({
  hab,
  onClose,
  onSuccess,
  onVerEstado,
}: {
  hab: any;
  onClose: () => void;
  onSuccess: () => void;
  onVerEstado: (h: any) => void;
}) {
  const [huespedesAdicionales, setHuespedesAdicionales] = useState<any[]>([]);
  const [datosHospedaje, setDatosHospedaje] = useState<any>(null);
  const [pagoEfectivo, setPagoEfectivo] = useState(0);
  const [pagoQR, setPagoQR] = useState(0);
  const [abiertoCambio, setAbiertoCambio] = useState(false);
  const [cargandoRegistro, setCargandoRegistro] = useState(false);

  // Nuevo estado para prevenir doble clic en registrar pago
  const [registrandoPago, setRegistrandoPago] = useState(false);

  const [tiempoRestante, setTiempoRestante] = useState<string>("");
  const [estaAtrasado, setEstaAtrasado] = useState<boolean>(false);
  const [abiertoConfirmarSalida, setAbiertoConfirmarSalida] = useState(false);

  // Estado para guardar el usuario actual de la sesión
  const [usuarioActual, setUsuarioActual] = useState("");

  // Estado local para la justificación del descuento
  const [justificacionDescuento, setJustificacionDescuento] = useState("");

  // Estado para evitar cierres accidentales al seleccionar/arrastrar texto
  const [cerrarPorBackdrop, setCerrarPorBackdrop] = useState(false);

  const {
    registro,
    huespedesDetalle,
    cargando,
    procesando,
    saldoLiquidado,
    saldoFinal,
    diasExtra,
    setDiasExtra,
    descuentoMonto,
    setDescuentoMonto,
    retirarHuesped,
    realizarSalidaTotal,
    registrarPagoParcial,
  } = useCheckOut(hab, onSuccess);

  const ocupado = procesando || registrandoPago || cargandoRegistro;
  const saldoTrasPago = Number(saldoFinal || 0) - (Number(pagoEfectivo || 0) + Number(pagoQR || 0));
  const puedeFinalizar = saldoTrasPago <= 0 && !procesando;

  // Obtener el usuario autenticado actual desde Supabase
  useEffect(() => {
    const obtenerUsuario = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        setUsuarioActual(
          user.user_metadata?.full_name || user.email || "Usuario Anónimo",
        );
      }
    };
    obtenerUsuario();
  }, []);

  // Sincronizar y limpiar el texto guardado para dejar solo la justificación en el input
  useEffect(() => {
    if (registro) {
      setDatosHospedaje(registro);
      const obsBD =
        registro.observaciones_descuento ||
        registro.observaciones ||
        registro.observacion ||
        "";

      if (obsBD) {
        const partes = obsBD.split(" - Descuento:");
        setJustificacionDescuento(partes[0].trim());
      }
    }
  }, [registro]);

  // inicio cronometro
  useEffect(() => {
    const calcularTiempo = () => {
      if (!registro?.fecha_ingreso) return;

      const [fechaParte, horaParte] = registro.fecha_ingreso.split("T");
      const [year, month, day] = fechaParte.split("-").map(Number);
      const [hours, minutes] = horaParte.split(":").map(Number);

      const ahora = new Date();
      const fechaSalida = new Date(year, month - 1, day, 13, 0, 0);

      if (hours >= 5 && hours < 13) {
        fechaSalida.setDate(fechaSalida.getDate() + 1);
      } else if (hours >= 13) {
        fechaSalida.setDate(fechaSalida.getDate() + 1);
      }

      const diasContratados = Number(registro?.cantidad_dias) || 1;
      const totalDiasASumar = diasContratados - 1 + (Number(diasExtra) || 0);
      fechaSalida.setDate(fechaSalida.getDate() + totalDiasASumar);

      const diferencia = fechaSalida.getTime() - ahora.getTime();

      if (diferencia <= 0) {
        setEstaAtrasado(true);
        const excedido = Math.abs(diferencia);
        const horas = Math.floor(excedido / (1000 * 60 * 60));
        const minutos = Math.floor((excedido % (1000 * 60 * 60)) / (1000 * 60));
        setTiempoRestante(
          `+${horas.toString().padStart(2, "0")}:${minutos.toString().padStart(2, "0")}`,
        );
      } else {
        setEstaAtrasado(false);
        const horas = Math.floor(diferencia / (1000 * 60 * 60));
        const minutos = Math.floor(
          (diferencia % (1000 * 60 * 60)) / (1000 * 60),
        );
        const segundos = Math.floor((diferencia % (1000 * 60)) / 1000);
        setTiempoRestante(
          `${horas.toString().padStart(2, "0")}:${minutos.toString().padStart(2, "0")}:${segundos.toString().padStart(2, "0")}`,
        );
      }
    };

    calcularTiempo();
    const timer = setInterval(calcularTiempo, 1000);
    return () => clearInterval(timer);
  }, [registro?.fecha_ingreso, diasExtra, registro?.cantidad_dias]);
  // fin cronometro

  // Guardar ajustes de días extra, descuento y su justificación unida al monto en tiempo real (con auditoría)
  useEffect(() => {
    const guardarAjustes = async () => {
      if (!registro?.id) return;

      let textoObservacion = justificacionDescuento;
      if (descuentoMonto > 0) {
        textoObservacion = `${justificacionDescuento ? justificacionDescuento + " - " : ""}Descuento: ${descuentoMonto} Bs.`;
      }

      await supabase
        .from("hospedajes")
        .update({
          medios_dias_extra: diasExtra,
          descuento_monto: descuentoMonto,
          observaciones: textoObservacion,
          responsable_ultimo_cambio: usuarioActual,
          ultima_modificacion_at: new Date().toISOString(),
        })
        .eq("id", registro.id);
    };

    const timer = setTimeout(guardarAjustes, 300);
    return () => clearTimeout(timer);
  }, [
    diasExtra,
    descuentoMonto,
    justificacionDescuento,
    registro?.id,
    usuarioActual,
  ]);

  const cerrarReservaAlFinalizar = async () => {
    const reservaId =
      registro?.id_reserva ||
      registro?.reserva_id ||
      hab?.hospedaje_activo?.id_reserva ||
      hab?.reserva_activa?.id ||
      null;

    if (reservaId) {
      await supabase
        .from("reservas")
        .update({ estado: "finalizada" })
        .eq("id", reservaId);
      return;
    }

    if (hab?.id) {
      const { data: reservasVinculadas } = await supabase
        .from("reservas")
        .select("id, estado")
        .eq("id_habitacion", hab.id)
        .in("estado", ["alojada", "ocupada", "checkin_realizado"]);

      const ids = (reservasVinculadas || []).map((r) => r.id);
      if (ids.length > 0) {
        await supabase
          .from("reservas")
          .update({ estado: "finalizada" })
          .in("id", ids);
      }
    }
  };

  // Función para manejar el botón Volver asegurando que guarde con auditoría antes de cerrar
  const handleVolver = async () => {
    if (registro?.id) {
      let textoObservacion = justificacionDescuento;
      if (descuentoMonto > 0) {
        textoObservacion = `${justificacionDescuento ? justificacionDescuento + " - " : ""}Descuento: - ${descuentoMonto} Bs.`;
      }
      await supabase
        .from("hospedajes")
        .update({
          medios_dias_extra: diasExtra,
          descuento_monto: descuentoMonto,
          observaciones: textoObservacion,
          responsable_ultimo_cambio: usuarioActual,
          ultima_modificacion_at: new Date().toISOString(),
        })
        .eq("id", registro.id);
    }
    onClose();
  };

  if (cargando) return null;

  const agregarFicha = () => {
    setHuespedesAdicionales([
      ...huespedesAdicionales,
      { nombre: "", documento: "", celular: "", profesion: "" },
    ]);
  };

  const actualizarHuespedAdicional = (
    index: number,
    campo: string,
    valor: string,
  ) => {
    const nuevos = [...huespedesAdicionales];
    nuevos[index][campo] = valor;
    setHuespedesAdicionales(nuevos);
  };

  const guardarHuespedesAdicionales = async () => {
    if (huespedesAdicionales.length === 0) return;
    setCargandoRegistro(true);

    try {
      for (const h of huespedesAdicionales) {
        const { data: clienteExistente } = await supabase
          .from("clientes")
          .select("id")
          .eq("documento", h.documento)
          .maybeSingle();

        let clienteId;

        if (clienteExistente) {
          clienteId = clienteExistente.id;
        } else {
          const { data: nuevoCliente, error: errorCliente } = await supabase
            .from("clientes")
            .insert({
              nombre: h.nombre,
              documento: h.documento,
              profesion: h.profesion || null,
              nacionalidad: h.nacionalidad || null,
              celular: h.celular || null,
              fecha_nacimiento: h.fecha_nacimiento || null,
              estado_civil: h.estado_civil || null,
            })
            .select()
            .single();

          if (errorCliente) throw errorCliente;
          clienteId = nuevoCliente.id;
        }

        const { error: errorDetalle } = await supabase
          .from("detalle_hospedaje_huespedes")
          .insert({
            id_hospedaje: registro.id,
            id_cliente: clienteId,
            estado: "activo",
          });

        if (errorDetalle) throw errorDetalle;
      }

      alert("Huéspedes registrados correctamente.");
      setHuespedesAdicionales([]);
      onSuccess();
    } catch (error) {
      console.error("Error al registrar:", error);
      alert("Hubo un error al guardar los datos.");
    } finally {
      setCargandoRegistro(false);
    }
  };

  // Manejador seguro para evitar doble inserción en pagos parciales
  const handleRegistrarPagoParcial = async () => {
    if (registrandoPago) return;
    setRegistrandoPago(true);
    try {
      await registrarPagoParcial(pagoEfectivo, pagoQR);
    } finally {
      setRegistrandoPago(false);
    }
  };

  return (
    <div
      onMouseDown={(e) => {
        setCerrarPorBackdrop(
          !ocupado &&
            !abiertoCambio &&
            !abiertoConfirmarSalida &&
            e.target === e.currentTarget,
        );
      }}
      onClick={(e) => {
        if (
          cerrarPorBackdrop &&
          !ocupado &&
          !abiertoCambio &&
          !abiertoConfirmarSalida &&
          e.target === e.currentTarget
        ) {
          handleVolver();
        }
        setCerrarPorBackdrop(false);
      }}
      className="fixed inset-0 bg-slate-900/65 backdrop-blur-md z-[100] flex items-center justify-center p-4"
    >
      <div
        onMouseDown={() => setCerrarPorBackdrop(false)}
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-[32px] w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] border border-slate-200/80"
      >
        {/* Header profesional */}
        <div className="bg-rose-950 px-6 py-5 text-white shrink-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-800">
          <div className="flex items-start justify-between sm:block">
            <div>
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
                <p className="text-[14px] font-bold text-rose-400 uppercase tracking-[0.28em]">
                  Gestión de Salida
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 mt-1">
                <h2 className="text-2xl font-black italic tracking-tight">
                  HABITACIÓN #{hab.numero}
                </h2>
                <span className="bg-slate-800 border border-slate-700 text-slate-200 text-[11px] font-bold px-3 py-0.5 rounded-full">
                  {diasExtra + (Number(registro?.cantidad_dias) || 0)}{" "}
                  {diasExtra + (Number(registro?.cantidad_dias) || 0) === 1
                    ? "día"
                    : "días"}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleVolver}
              className="sm:hidden text-slate-400 hover:text-white transition-colors text-2xl font-bold leading-none cursor-pointer"
            >
              ×
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            
            <button
              type="button"
              onClick={() => setAbiertoCambio(true)}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-slate-100 text-[11px] font-bold uppercase tracking-wider transition-all cursor-pointer"
            >
              Cambiar Habitación
            </button>
            <button
              type="button"
              onClick={handleVolver}
              className="hidden sm:inline-flex items-center justify-center w-9 h-9 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors text-2xl font-bold leading-none cursor-pointer ml-1"
              aria-label="Cerrar modal"
            >
              ×
            </button>
          </div>
        </div>

        {/* Cuerpo en 2 columnas */}
        <div className="p-6 overflow-y-auto flex-1 bg-slate-50/70">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Columna Izquierda: Operación y Huéspedes */}
            <div className="lg:col-span-6 space-y-5">
              {/* Cronómetro y Días */}
              <div className="grid grid-cols-3 gap-3">
                <div
                  className={`col-span-2 p-4 rounded-2xl border shadow-xs flex flex-col justify-center ${
                    estaAtrasado
                      ? "bg-rose-50 border-rose-200"
                      : "bg-slate-900 border-slate-800"
                  }`}
                >
                  <p
                    className={`text-[10px] font-black uppercase tracking-[0.2em] ${
                      estaAtrasado ? "text-rose-600" : "text-sky-400"
                    }`}
                  >
                    {estaAtrasado ? "Tiempo excedido" : "Tiempo para salida"}
                  </p>
                  <p
                    className={`text-3xl font-black font-mono tabular-nums mt-1 ${
                      estaAtrasado ? "text-rose-600" : "text-white"
                    }`}
                  >
                    {tiempoRestante || "--:--:--"}
                  </p>
                </div>

                <div className="col-span-1 bg-white border border-slate-200 rounded-2xl p-3 flex flex-col items-center justify-center text-center shadow-xs">
                  <p className="text-[9px] font-black text-slate-400 uppercase tracking-wider">
                    Total Días
                  </p>
                  <p className="text-3xl font-black text-slate-800 tabular-nums mt-0.5">
                    {diasExtra + (Number(registro?.cantidad_dias) || 0)}
                  </p>
                </div>
              </div>

              {/* Huéspedes actuales */}
              <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-black text-slate-600 uppercase tracking-wider">
                    Huéspedes en habitación
                  </p>
                  <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
                    {huespedesDetalle.length}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {huespedesDetalle.map((item) => (
                    <HuespedItem
                      key={item.id}
                      item={item}
                      fechaIngreso={registro?.fecha_ingreso}
                      onRetirar={retirarHuesped}
                    />
                  ))}
                </div>
              </div>

              {/* Huéspedes adicionales */}
              <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs space-y-3">
                <p className="text-[11px] font-black text-slate-600 uppercase tracking-wider">
                  Huéspedes adicionales
                </p>

                {huespedesAdicionales.map((h, i) => (
                  <GuestForm
                    key={i}
                    index={i}
                    huesped={h}
                    onChange={actualizarHuespedAdicional}
                    onAutoCompletar={() => {}}
                  />
                ))}

                {huespedesAdicionales.length > 0 && (
                  <button
                    type="button"
                    onClick={guardarHuespedesAdicionales}
                    disabled={cargandoRegistro}
                    className={`w-full bg-emerald-600 text-white font-black py-3 rounded-xl hover:bg-emerald-700 transition-all uppercase text-[11px] tracking-widest shadow-sm cursor-pointer ${
                      cargandoRegistro ? "opacity-50 cursor-not-allowed" : ""
                    }`}
                  >
                    {cargandoRegistro
                      ? "Registrando..."
                      : "Registrar Huéspedes en Sistema"}
                  </button>
                )}

                <button
                  type="button"
                  onClick={agregarFicha}
                  className="w-full py-2.5 border-2 border-dashed border-slate-200 rounded-xl text-[10px] font-black text-slate-500 uppercase tracking-wider hover:border-blue-400 hover:text-blue-600 hover:bg-blue-50/40 transition-all cursor-pointer"
                >
                  + Agregar ficha de huésped
                </button>
              </div>
            </div>

            {/* Columna Derecha: Ajustes, Cuenta y Pagos */}
            <div className="lg:col-span-6 space-y-5">
              {/* Ajustes de estancia */}
              <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs space-y-4">
                <p className="text-[11px] font-black text-slate-600 uppercase tracking-wider">
                  Ajustes de estancia
                </p>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-500 uppercase ml-1">
                      Días extra
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      value={diasExtra}
                      onWheel={(e) => (e.target as HTMLInputElement).blur()}
                      onChange={(e) => setDiasExtra(Number(e.target.value))}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-slate-800 focus:outline-none focus:border-blue-500 focus:bg-white transition-colors"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-slate-500 uppercase ml-1">
                      Descuento (Bs.)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={descuentoMonto}
                      onWheel={(e) => (e.target as HTMLInputElement).blur()}
                      onChange={(e) =>
                        setDescuentoMonto(
                          Math.max(0, parseFloat(e.target.value) || 0),
                        )
                      }
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-emerald-600 focus:outline-none focus:border-emerald-500 focus:bg-white transition-colors"
                    />
                  </div>
                </div>

                {descuentoMonto > 0 && (
                  <div className="bg-amber-50/70 p-3 rounded-xl border border-amber-200 space-y-1">
                    <label className="text-[10px] font-black text-amber-700 uppercase ml-1">
                      Justificación del descuento
                    </label>
                    <textarea
                      rows={2}
                      value={justificacionDescuento}
                      onChange={(e) => setJustificacionDescuento(e.target.value)}
                      placeholder="Ej: Descuento por cortesía gerencial, cliente frecuente, etc."
                      className="w-full p-2.5 text-xs rounded-lg border border-amber-300 bg-white focus:outline-none focus:ring-2 focus:ring-amber-400 text-slate-700 font-medium"
                    />
                  </div>
                )}
              </div>

              {/* Resumen financiero */}
              <div className="bg-slate-900 rounded-2xl p-5 text-white shadow-md space-y-3">
                <div className="flex justify-between items-center pb-3 border-b border-slate-700/80">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Ya pagado (A cuenta)
                  </span>
                  <span className="text-base font-bold text-sky-400 tabular-nums">
                    Bs. {Number(registro?.a_cuenta || 0).toFixed(2)}
                  </span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                    Total a pagar (Final)
                  </span>
                  <span className="text-2xl font-black text-emerald-400 tabular-nums">
                    Bs. {Number(saldoFinal || 0).toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Registro de abono */}
              <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-black text-slate-600 uppercase tracking-wider">
                    Registrar cobro / abono
                  </p>
                  <span
                    className={`text-[11px] font-black px-2.5 py-1 rounded-full tabular-nums ${
                      saldoTrasPago > 0
                        ? "bg-amber-50 text-amber-700 border border-amber-200"
                        : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    }`}
                  >
                    Saldo tras pago: Bs. {saldoTrasPago.toFixed(2)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase text-emerald-600 ml-1">
                      Efectivo (Bs.)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={pagoEfectivo}
                      onWheel={(e) => (e.target as HTMLInputElement).blur()}
                      onChange={(e) => setPagoEfectivo(Number(e.target.value))}
                      className="w-full px-3 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50/50 text-sm font-bold text-emerald-700 focus:outline-none focus:border-emerald-500 focus:bg-white transition-colors"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase text-sky-600 ml-1">
                      QR (Bs.)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={pagoQR}
                      onWheel={(e) => (e.target as HTMLInputElement).blur()}
                      onChange={(e) => setPagoQR(Number(e.target.value))}
                      className="w-full px-3 py-2.5 rounded-xl border border-sky-200 bg-sky-50/50 text-sm font-bold text-sky-700 focus:outline-none focus:border-sky-500 focus:bg-white transition-colors"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleRegistrarPagoParcial}
                  disabled={registrandoPago}
                  className={`bg-blue-600 text-white font-black py-3 rounded-xl w-full text-xs uppercase tracking-wider shadow-sm transition-all cursor-pointer ${
                    registrandoPago
                      ? "opacity-50 cursor-not-allowed"
                      : "hover:bg-blue-700"
                  }`}
                >
                  {registrandoPago
                    ? "Procesando Pago..."
                    : "Registrar Pago (Abono)"}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Footer fijo */}
        <div className="px-6 py-4 bg-white border-t border-slate-200 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={handleVolver}
            className="px-6 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-black text-xs uppercase tracking-wider transition-all cursor-pointer"
          >
            Volver
          </button>

          <button
            type="button"
            onClick={() => setAbiertoConfirmarSalida(true)}
            disabled={!puedeFinalizar}
            className={`px-8 py-3.5 rounded-xl font-black uppercase text-xs tracking-widest transition-all ${
              puedeFinalizar
                ? "bg-emerald-600 text-white shadow-lg shadow-emerald-600/20 hover:bg-emerald-700 cursor-pointer"
                : "bg-slate-200 text-slate-400 cursor-not-allowed"
            }`}
          >
            {procesando ? "Procesando..." : "Finalizar Estancia Total"}
          </button>
        </div>
      </div>

      {abiertoCambio && (
        <CambioHabitacionModal
          hab={hab}
          registro={registro}
          onClose={() => setAbiertoCambio(false)}
          onSuccess={onSuccess}
        />
      )}

      {abiertoConfirmarSalida && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setAbiertoConfirmarSalida(false);
          }}
          className="fixed inset-0 bg-slate-900/55 backdrop-blur-xs z-[200] flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white p-6 rounded-3xl shadow-2xl border border-slate-100 max-w-sm w-full"
          >
            <h3 className="text-lg font-black text-slate-900 mb-2">
              ¿Finalizar estancia?
            </h3>
            <p className="text-sm text-slate-600 mb-6 leading-relaxed">
              Esta acción marcará la habitación como disponible y finalizará el
              registro. ¿Estás seguro de continuar?
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setAbiertoConfirmarSalida(false)}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-slate-600 text-xs uppercase tracking-wider cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  setAbiertoConfirmarSalida(false);
                  await cerrarReservaAlFinalizar();
                  await realizarSalidaTotal(pagoEfectivo, pagoQR);
                }}
                className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 font-black text-white text-xs uppercase tracking-wider cursor-pointer"
              >
                Confirmar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
