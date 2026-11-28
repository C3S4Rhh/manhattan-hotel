"use client";

/**
 * Componente de formulario de huésped con autocompletado por CI/Documento
 */
import { supabase } from "@/lib/supabase";

interface GuestFormProps {
  index: number;
  huesped: any;
  onChange: (index: number, campo: string, valor: string) => void;
  onAutoCompletar: (index: number, datosCompletos: any) => void;
}

export function GuestForm({
  index,
  huesped,
  onChange,
  onAutoCompletar,
}: GuestFormProps) {
  // Función para buscar al cliente en Supabase cuando se introduce el documento
  const buscarClienteExistente = async (documento: string) => {
    onChange(index, "documento", documento);

    // Solo buscamos si el documento tiene una longitud razonable (evita consultas vacías)
    if (documento.trim().length > 4) {
      try {
        const { data, error } = await supabase
          .from("clientes")
          .select(
            "nombre, profesion, celular, nacionalidad, fecha_nacimiento, estado_civil"
          )
          .eq("documento", documento.trim())
          .maybeSingle();

        if (!error && data) {
          // Conserva datos precargados (por ejemplo desde reserva) si el registro en clientes viene vacío
          onAutoCompletar(index, {
            ...huesped,
            documento: documento.trim(),
            nombre: data.nombre || huesped?.nombre || "",
            profesion: data.profesion || huesped?.profesion || "",
            celular: data.celular || huesped?.celular || "",
            nacionalidad: data.nacionalidad || huesped?.nacionalidad || "Boliviana",
            fecha_nacimiento:
              data.fecha_nacimiento || huesped?.fecha_nacimiento || "",
            estado_civil: data.estado_civil || huesped?.estado_civil || "",
          });
        }
      } catch (err) {
        console.error("Error al buscar cliente frecuente:", err);
      }
    }
  };

  // Función para mostrar visualmente si es Adulto o Menor en tiempo real
  const calcularEstadoEdad = (fecha: string) => {
    if (!fecha) return "";
    const hoy = new Date();
    const cumpleanos = new Date(fecha);
    let edad = hoy.getFullYear() - cumpleanos.getFullYear();
    const mes = hoy.getMonth() - cumpleanos.getMonth();
    if (mes < 0 || (mes === 0 && hoy.getDate() < cumpleanos.getDate())) {
      edad--;
    }
    return edad >= 18 ? "🧑 Adulto" : "🧒 Menor de edad";
  };

  const estadoEdad = calcularEstadoEdad(huesped?.fecha_nacimiento || "");

  return (
    <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 space-y-3">
      <div className="flex justify-between items-center">
        <p className="text-[9px] font-black text-blue-500 uppercase tracking-wider">
          Huésped #{index + 1} {index === 0 ? "(Titular)" : ""}
        </p>
        {estadoEdad && (
          <span
            className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-md ${
              estadoEdad.includes("Adulto")
                ? "bg-emerald-50 text-emerald-600 border border-emerald-100"
                : "bg-amber-50 text-amber-600 border border-amber-100"
            }`}
          >
            {estadoEdad}
          </span>
        )}
      </div>

      {/* CI / Pasaporte y Profesión */}
      <div className="grid grid-cols-2 gap-3">
        <input
          required
          placeholder="CI / Pasaporte"
          value={huesped?.documento || ""}
          onChange={(e) => buscarClienteExistente(e.target.value)}
          className="w-full border-b border-slate-200 bg-transparent p-1 outline-none focus:border-blue-500 font-bold text-xs placeholder:text-slate-400 text-blue-600"
        />
        <input
          placeholder="Profesión"
          value={huesped?.profesion || ""}
          onChange={(e) => onChange(index, "profesion", e.target.value)}
          className="w-full border-b border-slate-200 bg-transparent p-1 outline-none focus:border-blue-500 font-bold text-xs placeholder:text-slate-400 text-green-600"
        />
      </div>

      {/* Nombre Completo */}
      <input
        required
        placeholder="Nombre Completo"
        value={huesped?.nombre || ""}
        onChange={(e) => onChange(index, "nombre", e.target.value)}
        className="w-full border-b border-slate-200 bg-transparent p-1 outline-none focus:border-blue-500 font-bold text-sm placeholder:text-slate-400 text-green-600"
      />

      {/* Nacionalidad y Fecha de Nacimiento */}
      <div className="grid grid-cols-2 gap-3">
        <input
          required
          placeholder="Nacionalidad (Ej. Boliviana)"
          value={huesped?.nacionalidad || ""}
          onChange={(e) => onChange(index, "nacionalidad", e.target.value)}
          className="w-full border-b border-slate-200 bg-transparent p-1 outline-none focus:border-blue-500 font-bold text-xs placeholder:text-slate-400 text-green-600"
        />
        <div className="relative flex flex-col justify-end">
          <span className="text-[8px] font-bold text-slate-400 uppercase ml-1 mb-0.5">
            F. de Nacimiento
          </span>
          <input
            required
            type="date"
            value={huesped?.fecha_nacimiento || ""}
            onChange={(e) =>
              onChange(index, "fecha_nacimiento", e.target.value)
            }
            className="w-full border-b border-slate-200 bg-transparent p-0.5 outline-none focus:border-blue-500 font-bold text-xs cursor-pointer text-green-600"
          />
        </div>
      </div>

      {/* Celular de Referencia */}
      <input
        type="tel"
        placeholder="Celular de Referencia"
        value={huesped?.celular || ""}
        onChange={(e) => onChange(index, "celular", e.target.value)}
        className="w-full border-b border-slate-200 bg-transparent p-1 outline-none focus:border-blue-500 font-bold text-xs placeholder:text-slate-400 text-green-600"
      />

      {/* Estado civil */}
      <div className="space-y-1">
        <select
          value={huesped?.estado_civil || ""}
          onChange={(e) => onChange(index, "estado_civil", e.target.value)}
          className="w-full border-b border-slate-200 bg-transparent p-1 outline-none focus:border-blue-500 font-bold text-xs"
        >
          <option value="">Estado civil...</option>
          <option value="soltero">Soltero(a)</option>
          <option value="casado">Casado(a)</option>
          <option value="viudo">Viudo(a)</option>
          <option value="divorciado">Divorciado(a)</option>
          <option value="infante">infante</option>
        </select>
      </div>
    </div>
  );
}
