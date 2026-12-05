"use client";
import { useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Caras, IconoEstado, Svg } from "@/components/piezas";
import { fechaCorta, hoyIso, iso, mas } from "@/lib/fechas";
import { KPIS, medirAcuerdo, semaforo } from "@/lib/acuerdo";

/* ════════════════════════════════════════════════════════════════════════════════
   KPIs DEL ACUERDO (5-dic-2026) — la sección «Tus KPIs» del MR Playbook de asistencia
   ejecutiva, dentro del Resumen. Siete números con meta, piso y semáforo, más el registro
   de errores de datos y de dinero ahorrado. Cada número abre su lista.
   Las cuentas viven en lib/acuerdo.js.
   ════════════════════════════════════════════════════════════════════════════════ */

const PERIODOS = [["semana", "Esta semana"], ["pasada", "Semana pasada"], ["mes", "Este mes"], ["mespasado", "Mes pasado"]];
function rango(p, hoy) {
  const d = new Date(hoy + "T12:00:00"), dw = (d.getDay() + 6) % 7; // lunes = 0
  const lunes = mas(hoy, -dw);
  if (p === "semana") return [lunes, hoy];
  if (p === "pasada") return [mas(lunes, -7), mas(lunes, -1)];
  if (p === "mes") return [hoy.slice(0, 8) + "01", hoy];
  const y = d.getFullYear(), m = d.getMonth();
  return [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))];
}
const dinero = (n) => "$" + Math.round(n).toLocaleString("es-AR");
const fmt = (k, n) => (k.unidad === "%" ? n + "%" : k.unidad === "$" ? dinero(n) : String(n));
const metaTxt = (k, meta, piso) => (k.menor ? "Meta " + fmt(k, meta) + (k.unidad === "%" ? " o menos" : "") + " · piso " + fmt(k, piso) : "Meta " + fmt(k, meta) + " · piso " + fmt(k, piso));

export default function Acuerdo({ tareas, coms, historial, registro, setRegistro, corridas, P, claves, yo, avisar, abrirTarea }) {
  const hoy = hoyIso();
  const asistentes = claves.filter((k) => /asistente/i.test(P[k]?.rol || ""));
  const [persona, setPersona] = useState(asistentes[0] || claves.find((k) => k !== "F") || claves[0]);
  const lider = "F";
  const [periodo, setPeriodo] = useState("semana");
  const [lista, setLista] = useState(null);
  const [form, setForm] = useState(null); // { tipo, fecha, texto, cambio, monto, comprobante }
  const [d, h] = rango(periodo, hoy);

  const r = useMemo(() => medirAcuerdo({ tareas, coms, historial, registro, persona, lider, d, h, hoy }), [tareas, coms, historial, registro, persona, d, h, hoy]);
  const movidas = r.abiertas.filter((t) => (corridas.get(t.id) || []).length >= 2);
  const p = P[persona];

  const guardar = async () => {
    const f = form;
    const fila = { tipo: f.tipo, persona, fecha: f.fecha || hoy, texto: f.texto.trim(), cambio: f.cambio?.trim() || null, monto: f.tipo === "ahorro" ? Number(String(f.monto).replace(/\./g, "").replace(",", ".")) || 0 : null, comprobante: f.comprobante?.trim() || null, creado_por: yo };
    if (!fila.texto) { avisar("Falta contar qué pasó."); return; }
    const { data, error } = await supabase.from("registro").insert(fila).select().single();
    if (error) { avisar("No se pudo guardar."); return; }
    setRegistro((xs) => xs.concat([data]));
    setForm(null);
    avisar(f.tipo === "error" ? "Error anotado" : "Ahorro anotado");
  };
  const borrar = async (id) => {
    setRegistro((xs) => xs.filter((x) => x.id !== id));
    setLista((l) => l && { ...l, registro: l.registro.filter((x) => x.id !== id) });
    const { error } = await supabase.from("registro").delete().eq("id", id);
    if (error) avisar("No se pudo borrar.");
  };

  if (!p) return null;
  return (
    <div className="rs-card acu">
      <div className="rs-card-cab acu-cab">
        <h3>KPIs del acuerdo</h3>
        <span className="rs-seg">{claves.filter((k) => k !== lider).map((k) => (
          <button key={k} type="button" className={persona === k ? "on" : ""} onClick={() => setPersona(k)}>{P[k].nombre.split(" ")[0]}</button>
        ))}</span>
        <span className="esp" />
        <span className="rs-seg">{PERIODOS.map(([k, l]) => <button key={k} type="button" className={periodo === k ? "on" : ""} onClick={() => setPeriodo(k)}>{l}</button>)}</span>
      </div>
      <p className="acu-sub">Del playbook de asistencia: siete números con meta y piso. <b>Verde</b> llega a la meta, <b>ámbar</b> está entre la meta y el piso, <b>rojo</b> está debajo del piso. {fechaCorta(d)} – {fechaCorta(h)}.</p>

      <div className="acu-grilla">
        {KPIS.map((k) => {
          const x = r.v[k.id];
          const meta = x.meta ?? k.meta, piso = x.piso ?? k.piso;
          const tono = semaforo({ ...k, meta, piso }, x.valor, x.base > 0);
          return (
            <button key={k.id} type="button" className={"acu-kpi " + tono + (k.principal ? " principal" : "")}
              onClick={() => setLista({ titulo: "KPI " + k.n + " · " + k.nombre, tareas: x.lista || null, registro: x.registro || null, tipo: k.id === "k4" ? "error" : k.id === "k7" ? "ahorro" : null, mensajes: x.mensajes || null })}>
              <span className="acu-n">KPI {k.n}{k.principal ? " · tu número uno" : ""}</span>
              <span className="acu-nom">{k.nombre}</span>
              <span className="acu-val num"><i className="acu-dot" />{x.base > 0 ? fmt(k, x.valor) : fmt(k, 0)}</span>
              <span className="acu-det">{x.det}{x.extra ? " · " + x.extra : ""}</span>
              <span className="acu-meta">{metaTxt(k, meta, piso)} · {k.id === "k7" && meta !== k.meta ? "proporcional a $500 por mes" : k.cada}</span>
            </button>
          );
        })}
      </div>

      <div className="acu-pie">
        <button type="button" className={"acu-chequeo" + (r.abiertas.length > 12 ? " rojo" : "")} onClick={() => setLista({ titulo: p.nombre.split(" ")[0] + " · temas abiertos", tareas: r.abiertas })}
          title="El playbook: con más de 12 temas abiertos a la vez, el problema es la carga, no la persona. Se saca un área en el ODR.">
          <b className="num">{r.abiertas.length}</b> temas abiertos{r.abiertas.length > 12 ? " · más de 12: hay que sacar carga" : " · límite 12"}
        </button>
        <button type="button" className={"acu-chequeo" + (movidas.length ? " ambar" : "")} onClick={() => setLista({ titulo: "Fecha movida más de una vez", tareas: movidas })}
          title="El playbook: cada pedido sale con fecha el mismo día y esa fecha no se mueve más de una vez.">
          <b className="num">{movidas.length}</b> con la fecha movida más de una vez
        </button>
        <span className="esp" />
        <button type="button" className="btn-chico sec" onClick={() => setForm({ tipo: "error", fecha: hoy, texto: "", cambio: "" })}>Anotar error de datos</button>
        <button type="button" className="btn-chico sec" onClick={() => setForm({ tipo: "ahorro", fecha: hoy, texto: "", monto: "", comprobante: "" })}>Anotar ahorro</button>
      </div>

      {form && (<>
        <button type="button" className="pop-fondo" onClick={() => setForm(null)} aria-label="Cerrar" />
        <div className="rs-lista acu-form" role="dialog" aria-label={form.tipo === "error" ? "Anotar error de datos" : "Anotar ahorro"}>
          <div className="rs-lista-cab"><b>{form.tipo === "error" ? "Anotar error de datos" : "Anotar dinero ahorrado o recuperado"}</b><span className="esp" />
            <button type="button" className="rs-ibtn" onClick={() => setForm(null)} aria-label="Cerrar"><Svg tam={15} ancho={2}><path d="M6 6l12 12" /><path d="M18 6 6 18" /></Svg></button></div>
          <div className="rs-lista-cuerpo acu-campos">
            <label>Fecha<input type="date" className="reu-fecha" value={form.fecha} onChange={(e) => setForm({ ...form, fecha: e.target.value })} /></label>
            {form.tipo === "error" ? (<>
              <label>¿Qué dato salió mal?<textarea className="obj-ddc" autoFocus placeholder="Fecha, hora, zona horaria, nombre, pago, código o monto que llegó mal a alguien." value={form.texto} onChange={(e) => setForm({ ...form, texto: e.target.value })} /></label>
              <label>¿Qué se cambió para que no vuelva a pasar?<textarea className="obj-ddc" placeholder="La regla, el paso o el acceso que se sumó." value={form.cambio} onChange={(e) => setForm({ ...form, cambio: e.target.value })} /></label>
            </>) : (<>
              <label>¿Cómo se consiguió?<textarea className="obj-ddc" autoFocus placeholder="Descuento, reembolso, disputa ganada o mejora sin costo." value={form.texto} onChange={(e) => setForm({ ...form, texto: e.target.value })} /></label>
              <label>Monto en dólares<input className="obj-num" inputMode="decimal" placeholder="0" value={form.monto} onChange={(e) => setForm({ ...form, monto: e.target.value.replace(/[^\d.,]/g, "") })} /></label>
              <label>Comprobante<input className="obj-num" placeholder="Link o referencia" value={form.comprobante} onChange={(e) => setForm({ ...form, comprobante: e.target.value })} /></label>
            </>)}
            <span className="acu-nota">Queda a nombre de {p.nombre.split(" ")[0]}. Nada de claves ni números de tarjeta acá: esos van en 1Password.</span>
            <div className="acu-acc"><button type="button" className="btn-chico sec" onClick={() => setForm(null)}>Cancelar</button><button type="button" className="btn-chico pri" onClick={guardar}>Guardar</button></div>
          </div>
        </div>
      </>)}

      {lista && (<>
        <button type="button" className="pop-fondo" onClick={() => setLista(null)} aria-label="Cerrar lista" />
        <div className="rs-lista" role="dialog" aria-label={lista.titulo}>
          <div className="rs-lista-cab"><b>{lista.titulo}</b><span className="num">{(lista.tareas || lista.registro || []).length}</span><span className="esp" />
            <button type="button" className="rs-ibtn" onClick={() => setLista(null)} aria-label="Cerrar"><Svg tam={15} ancho={2}><path d="M6 6l12 12" /><path d="M18 6 6 18" /></Svg></button></div>
          <div className="rs-lista-cuerpo">
            {lista.tareas && !lista.tareas.length && <span className="rs-vacio-chico">No hay tareas acá en este período.</span>}
            {lista.tareas && lista.tareas.map((t) => {
              const msj = lista.mensajes ? lista.mensajes.filter((m) => m.t.id === t.id) : [];
              return (
                <button key={t.id} type="button" className="rs-tarea" onClick={() => { setLista(null); abrirTarea(t.id); }}>
                  <IconoEstado estado={t.estado} /><span className="rs-tarea-nom">{t.nombre}</span>
                  <Caras ids={t.resp} P={P} />
                  <span className="rs-tarea-fecha">{msj.length ? msj.filter((m) => m.ok).length + " de " + msj.length + " a tiempo" : t.completada ? "Hecha " + fechaCorta(iso(new Date(t.completada))) : t.fecha ? "Vence " + fechaCorta(t.fecha) : "Sin fecha"}</span>
                </button>
              );
            })}
            {lista.registro && !lista.registro.length && <span className="rs-vacio-chico">Nada anotado en este período.</span>}
            {lista.registro && lista.registro.map((x) => (
              <div key={x.id} className="acu-reg">
                <span className="acu-reg-f num">{fechaCorta(x.fecha)}</span>
                <span className="acu-reg-t">{x.texto}{x.cambio && <em>Se cambió: {x.cambio}</em>}{x.comprobante && <em>Comprobante: {x.comprobante}</em>}</span>
                {x.tipo === "ahorro" && <b className="num">{dinero(Number(x.monto || 0))}</b>}
                <button type="button" className="plant-x" onClick={() => borrar(x.id)} aria-label="Borrar" title="Borrar"><Svg tam={12} ancho={2}><path d="M6 6l12 12" /><path d="M18 6 6 18" /></Svg></button>
              </div>
            ))}
            {lista.tipo && <button type="button" className="btn-chico sec acu-mas" onClick={() => { setLista(null); setForm(lista.tipo === "error" ? { tipo: "error", fecha: hoy, texto: "", cambio: "" } : { tipo: "ahorro", fecha: hoy, texto: "", monto: "", comprobante: "" }); }}>{lista.tipo === "error" ? "Anotar error de datos" : "Anotar ahorro"}</button>}
          </div>
        </div>
      </>)}
    </div>
  );
}
