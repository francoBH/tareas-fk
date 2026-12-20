"use client";
import { useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { Caras, IcoX, Svg } from "@/components/piezas";
import { fechaCorta, fechaRel, hoyIso, iso, sinTildes } from "@/lib/fechas";

/* ════════════════════════════════════════════════════════════════════════════════
   PIPELINE DE CONTENIDO (20-dic-2026) — pedido de Franco: «de a tandas, no quiero que se
   suba nada». Cada tanda tiene nombre, etiqueta (el formato o la cuenta) y cuántas piezas
   son, y pasa por cinco etapas. La app NO publica nada en redes: solo lleva el estado.
   · Un toque en «Pasar a …» la lleva a la etapa siguiente; también se arrastra entre columnas.
   · Pasar a «Programado» pide el día que sale.
   · Las subidas hace más de 14 días se pliegan para que la columna no crezca sin fin.
   ════════════════════════════════════════════════════════════════════════════════ */

export const ETAPAS = [
  { id: "idea", label: "Idea", corto: "Idea", ayuda: "Todavía es una idea: falta grabar o diseñar." },
  { id: "produccion", label: "En producción", corto: "Producción", ayuda: "Se está grabando, editando o diseñando." },
  { id: "listo", label: "Listo para subir", corto: "Listo", ayuda: "Terminado y revisado: falta programarlo o subirlo." },
  { id: "programado", label: "Programado", corto: "Programado", ayuda: "Ya tiene día y hora de salida." },
  { id: "subido", label: "Subido", corto: "Subido", ayuda: "Ya está publicado." },
];
const idx = (e) => ETAPAS.findIndex((x) => x.id === e);
const siguiente = (e) => ETAPAS[idx(e) + 1] || null;
const DIAS_VISIBLES_SUBIDO = 14;

/* Un color estable por etiqueta, de una paleta corta. */
const etiquetaColor = (t) => { let h = 0; for (const ch of sinTildes(t || "")) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return "et-" + (h % 6); };
const piezasTxt = (n) => n + (n === 1 ? " pieza" : " piezas");
const fechaTxt = (t, hoy) => {
  if (!t.fecha) return null;
  if (t.estado === "subido") return "Subida " + fechaCorta(t.fecha);
  if (t.estado === "programado") return "Sale " + fechaRel(hoy, t.fecha).toLowerCase();
  return "Para " + fechaRel(hoy, t.fecha).toLowerCase();
};

export default function Pipeline({ tandas, setTandas, P, claves, yo, avisar }) {
  const hoy = hoyIso();
  const [filtro, setFiltro] = useState(null);       // etiqueta elegida
  const [abierta, setAbierta] = useState(null);     // id de la tanda en el panel, o "nueva"
  const [borrador, setBorrador] = useState(null);   // la tanda que se está creando
  const [pideDia, setPideDia] = useState(null);     // { id, fecha } al pasar a Programado
  const [verViejas, setVerViejas] = useState(false);
  const [arrastra, setArrastra] = useState(null);
  const [sobre, setSobre] = useState(null);         // columna con algo arrastrado encima
  const [borrarConf, setBorrarConf] = useState(false);
  const nombreRef = useRef(null);

  const activas = tandas.filter((t) => !t.archivada);
  const etiquetas = useMemo(() => {
    const m = new Map();
    activas.forEach((t) => { if (t.etiqueta) m.set(t.etiqueta, (m.get(t.etiqueta) || 0) + 1); });
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [activas]);
  const visibles = activas.filter((t) => !filtro || t.etiqueta === filtro);
  const viejaSubida = (t) => t.estado === "subido" && (t.pasos?.subido || t.actualizada || "").slice(0, 10) < iso(new Date(Date.now() - DIAS_VISIBLES_SUBIDO * 86400000));

  /* ── escritura ── */
  const guardar = async (id, cambios) => {
    const ahora = new Date().toISOString();
    const t = tandas.find((x) => x.id === id);
    if (!t) return;
    const c = { ...cambios, actualizada: ahora };
    if (cambios.estado && cambios.estado !== t.estado) c.pasos = { ...(t.pasos || {}), [cambios.estado]: ahora };
    setTandas((xs) => xs.map((x) => (x.id === id ? { ...x, ...c } : x)));
    const { error } = await supabase.from("tandas").update(c).eq("id", id);
    if (error) { avisar("No se pudo guardar. Vuelve a intentar."); setTandas((xs) => xs.map((x) => (x.id === id ? t : x))); }
  };
  const ultimoOrden = (estado) => Math.max(0, ...activas.filter((x) => x.estado === estado).map((x) => x.orden || 0)) + 1;
  const mover = (t, estado, orden) => {
    if (estado === t.estado && orden === undefined) return;
    if (estado === "programado" && t.estado !== "programado" && !(t.fecha && t.fecha >= hoy)) {
      setPideDia({ id: t.id, fecha: t.fecha && t.fecha >= hoy ? t.fecha : hoy, orden });
      return;
    }
    const c = { estado, orden: orden ?? ultimoOrden(estado) };
    if (estado === "subido" && t.estado !== "subido") c.fecha = hoy;
    guardar(t.id, c);
    if (estado !== t.estado) avisar("«" + t.nombre + "» pasó a " + ETAPAS[idx(estado)].label);
  };
  const crear = async () => {
    const b = borrador;
    const nombre = (b.nombre || "").trim();
    if (!nombre) { nombreRef.current?.focus(); return; }
    const ahora = new Date().toISOString();
    const fila = { id: crypto.randomUUID(), nombre: nombre.slice(0, 120), etiqueta: (b.etiqueta || "").trim().slice(0, 40) || null, cantidad: Math.max(1, Math.min(2000, Number(b.cantidad) || 1)),
      estado: b.estado || "idea", resp: b.resp || [yo], fecha: b.fecha || null, link: (b.link || "").trim() || null, notas: (b.notas || "").trim(),
      orden: ultimoOrden(b.estado || "idea"), pasos: { [b.estado || "idea"]: ahora }, archivada: false, creado_por: yo };
    setTandas((xs) => xs.concat([{ ...fila, creado: ahora, actualizada: ahora }]));
    setBorrador(null); setAbierta(null);
    const { error } = await supabase.from("tandas").insert(fila);
    if (error) { setTandas((xs) => xs.filter((x) => x.id !== fila.id)); avisar("No se pudo crear la tanda."); return; }
    avisar("Tanda creada en " + ETAPAS[idx(fila.estado)].label);
  };
  const borrar = async (id) => {
    const t = tandas.find((x) => x.id === id);
    setTandas((xs) => xs.filter((x) => x.id !== id)); setAbierta(null); setBorrarConf(false);
    const { error } = await supabase.from("tandas").delete().eq("id", id);
    if (error) { setTandas((xs) => xs.concat([t])); avisar("No se pudo borrar."); } else avisar("Tanda borrada");
  };
  const nueva = (estado = "idea") => { setBorrador({ nombre: "", etiqueta: filtro || "", cantidad: 10, estado, resp: [yo], fecha: "", link: "", notas: "" }); setAbierta("nueva"); setBorrarConf(false); };

  /* ── soltar en una columna (al final) o encima de una tarjeta (antes de ella) ── */
  const soltar = (estado, antesDe) => {
    const t = tandas.find((x) => x.id === arrastra);
    setArrastra(null); setSobre(null);
    if (!t) return;
    let orden;
    if (antesDe && antesDe !== t.id) {
      const col = activas.filter((x) => x.estado === estado && x.id !== t.id).sort((a, b) => a.orden - b.orden);
      const i = col.findIndex((x) => x.id === antesDe);
      const prev = i > 0 ? col[i - 1].orden : (col[i]?.orden ?? 1) - 1;
      orden = ((col[i]?.orden ?? 1) + prev) / 2;
    }
    if (estado === t.estado && orden === undefined) return;
    mover(t, estado, orden);
  };

  const tA = abierta && abierta !== "nueva" ? tandas.find((x) => x.id === abierta) : null;
  const ed = abierta === "nueva" ? borrador : tA;
  const setEd = (cambios) => { if (abierta === "nueva") setBorrador((b) => ({ ...b, ...cambios })); else guardar(tA.id, cambios); };

  const totPiezas = (xs) => xs.reduce((s, t) => s + (t.cantidad || 0), 0);

  return (
    <div className="pipe">
      <div className="pipe-barra">
        <button type="button" className="btn-pri" onClick={() => nueva()}><Svg tam={14} ancho={2}><path d="M12 5v14" /><path d="M5 12h14" /></Svg>Nueva tanda</button>
        {etiquetas.length > 1 && (
          <div className="pipe-filtros" role="tablist" aria-label="Filtrar por etiqueta">
            <button type="button" role="tab" aria-selected={!filtro} className={!filtro ? "on" : ""} onClick={() => setFiltro(null)}>Todas</button>
            {etiquetas.map(([e, n]) => (
              <button key={e} type="button" role="tab" aria-selected={filtro === e} className={filtro === e ? "on" : ""} onClick={() => setFiltro(filtro === e ? null : e)}>
                <i className={"pipe-dot " + etiquetaColor(e)} />{e}<span className="num">{n}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {!activas.length && (
        <div className="vacio pipe-vacio">
          <span className="vacio-ico"><Svg tam={24} ancho={1.7}><rect x="3" y="4" width="5" height="16" rx="1.5" /><rect x="10" y="4" width="5" height="11" rx="1.5" /><rect x="17" y="4" width="4" height="7" rx="1.5" /></Svg></span>
          <b>Todavía no hay tandas</b>
          <span>Una tanda es un grupo de contenido que avanza junto: por ejemplo, «25 reels de Problemas». Ponle un nombre, una etiqueta y cuántas piezas son, y muévela de etapa a medida que avanza. La app no sube nada a redes.</span>
          <button type="button" className="btn-pri" onClick={() => nueva()}>Crear la primera tanda</button>
        </div>
      )}

      {activas.length > 0 && (
        <nav className="pipe-pasos" aria-label="Etapas">
          {ETAPAS.map((et, i) => {
            const xs = visibles.filter((t) => t.estado === et.id);
            return (<span key={et.id} className="pipe-pasos-it">
              {i > 0 && <Svg tam={12} ancho={2}><path d="m9 6 6 6-6 6" /></Svg>}
              <button type="button" className={"e-" + et.id + (xs.length ? " con" : "")} onClick={() => document.getElementById("pipe-col-" + et.id)?.scrollIntoView({ behavior: "smooth", inline: "start", block: "nearest" })}
                title={et.ayuda}><i className="pipe-dot" />{et.label}<b className="num">{xs.length}</b></button>
            </span>);
          })}
        </nav>
      )}

      {activas.length > 0 && (
        <div className="pipe-tablero">
          {ETAPAS.map((et) => {
            let col = visibles.filter((t) => t.estado === et.id).sort((a, b) => (a.orden || 0) - (b.orden || 0));
            const viejas = et.id === "subido" ? col.filter(viejaSubida) : [];
            if (et.id === "subido") col = col.filter((t) => !viejaSubida(t)).sort((a, b) => String(b.pasos?.subido || "").localeCompare(String(a.pasos?.subido || "")));
            const mostrar = et.id === "subido" && verViejas ? col.concat(viejas) : col;
            const todas = col.concat(viejas);
            const sig = siguiente(et.id);
            return (
              <section key={et.id} id={"pipe-col-" + et.id} className={"pipe-col e-" + et.id + (sobre === et.id ? " sobre" : "")}
                onDragOver={(e) => { if (arrastra) { e.preventDefault(); if (sobre !== et.id) setSobre(et.id); } }}
                onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setSobre(null); }}
                onDrop={(e) => { e.preventDefault(); soltar(et.id, null); }}
                aria-label={et.label}>
                <header className="pipe-col-cab" title={et.ayuda}>
                  <span className="pipe-col-n">{idx(et.id) + 1}</span>
                  <b>{et.label}</b>
                  <span className="pipe-col-cuenta num">{todas.length ? piezasTxt(totPiezas(todas)) : ""}</span>
                </header>
                <div className="pipe-col-cuerpo">
                  {mostrar.map((t) => {
                    const ft = fechaTxt(t, hoy);
                    const vencida = t.fecha && t.fecha < hoy && t.estado !== "subido";
                    return (
                      <article key={t.id} className={"pipe-card" + (arrastra === t.id ? " arrastrando" : "")} draggable
                        onDragStart={(e) => { setArrastra(t.id); e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", t.id); } catch {} }}
                        onDragEnd={() => { setArrastra(null); setSobre(null); }}
                        onDragOver={(e) => { if (arrastra && arrastra !== t.id) e.preventDefault(); }}
                        onDrop={(e) => { e.preventDefault(); e.stopPropagation(); soltar(et.id, t.id); }}>
                        <button type="button" className="pipe-card-abrir" onClick={() => { setAbierta(t.id); setBorrarConf(false); }} aria-label={"Abrir " + t.nombre}>
                          {t.etiqueta && <span className={"pipe-et " + etiquetaColor(t.etiqueta)}>{t.etiqueta}</span>}
                          <span className="pipe-card-nom">{t.nombre}</span>
                          <span className="pipe-card-pie">
                            <b className="num">{piezasTxt(t.cantidad)}</b>
                            {ft && <span className={"pipe-card-f" + (vencida ? " venc" : "")}>{ft}</span>}
                            <span className="esp" />
                            {t.link && <span className="pipe-link-ico" title="Tiene link"><Svg tam={13} ancho={1.8}><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" /><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></Svg></span>}
                            <Caras ids={t.resp} P={P} />
                          </span>
                        </button>
                        {sig && <button type="button" className="pipe-pasar" onClick={() => mover(t, sig.id)}>Pasar a {sig.label}<Svg tam={13} ancho={2}><path d="M5 12h13" /><path d="m13 6 6 6-6 6" /></Svg></button>}
                      </article>
                    );
                  })}
                  {!todas.length && <span className="pipe-col-vacia">{et.id === "idea" ? "Sin ideas cargadas" : "Nada en esta etapa"}</span>}
                  {et.id === "subido" && viejas.length > 0 && (
                    <button type="button" className="pipe-viejas" onClick={() => setVerViejas((v) => !v)}>
                      {verViejas ? "Ocultar las de hace más de " + DIAS_VISIBLES_SUBIDO + " días" : "Ver " + viejas.length + (viejas.length === 1 ? " subida" : " subidas") + " de hace más de " + DIAS_VISIBLES_SUBIDO + " días"}
                    </button>
                  )}
                  {et.id !== "subido" && <button type="button" className="pipe-agregar" onClick={() => nueva(et.id)}><Svg tam={12} ancho={2}><path d="M12 5v14" /><path d="M5 12h14" /></Svg>Agregar tanda</button>}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* ── ¿Qué día sale? (al pasar a Programado) ── */}
      {pideDia && (() => {
        const t = tandas.find((x) => x.id === pideDia.id);
        if (!t) return null;
        const ok = () => { if (!pideDia.fecha) return; guardar(t.id, { estado: "programado", fecha: pideDia.fecha, orden: pideDia.orden ?? ultimoOrden("programado") }); avisar("«" + t.nombre + "» quedó programada para el " + fechaCorta(pideDia.fecha)); setPideDia(null); };
        return (<>
          <button type="button" className="pop-fondo pipe-dia-fondo" onClick={() => setPideDia(null)} aria-label="Cerrar" />
          <div className="pipe-dia" role="dialog" aria-label="Día de salida">
            <b>¿Qué día sale «{t.nombre}»?</b>
            <span>Las {piezasTxt(t.cantidad)} pasan a Programado con ese día.</span>
            <input type="date" className="reu-fecha" value={pideDia.fecha} min={hoy} autoFocus onChange={(e) => setPideDia({ ...pideDia, fecha: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") ok(); }} />
            <div className="pipe-dia-acc"><button type="button" className="btn-chico sec" onClick={() => setPideDia(null)}>Cancelar</button><button type="button" className="btn-chico pri" disabled={!pideDia.fecha} onClick={ok}>Programar</button></div>
          </div>
        </>);
      })()}

      {/* ── Panel de la tanda: crear o editar ── */}
      {ed && (<>
        <button type="button" className="pop-fondo" onClick={() => { setAbierta(null); setBorrador(null); }} aria-label="Cerrar" />
        <aside className="rs-lista pipe-panel" role="dialog" aria-label={abierta === "nueva" ? "Nueva tanda" : ed.nombre}>
          <div className="rs-lista-cab">
            <b>{abierta === "nueva" ? "Nueva tanda" : "Tanda"}</b>
            <span className="esp" />
            {tA && <button type="button" className="rs-ibtn" onClick={() => { guardar(tA.id, { archivada: true }); setAbierta(null); avisar("Tanda archivada"); }} title="Archivar: sale del tablero"><Svg tam={15} ancho={1.8}><rect x="3" y="4" width="18" height="5" rx="1.5" /><path d="M5 9v10h14V9" /><path d="M10 13h4" /></Svg></button>}
            <button type="button" className="rs-ibtn" onClick={() => { setAbierta(null); setBorrador(null); }} aria-label="Cerrar"><IcoX tam={15} /></button>
          </div>
          <div className="rs-lista-cuerpo pipe-ed">
            <label className="pipe-campo"><span>Nombre</span>
              <input ref={nombreRef} className="obj-num" autoFocus={abierta === "nueva"} maxLength={120} placeholder="Ej.: Reels de Problemas" key={"n" + (tA?.id || "nueva")}
                defaultValue={ed.nombre} onChange={abierta === "nueva" ? (e) => setEd({ nombre: e.target.value }) : undefined}
                onBlur={tA ? (e) => { const v = e.target.value.trim(); if (v && v !== tA.nombre) guardar(tA.id, { nombre: v }); } : undefined}
                onKeyDown={(e) => { if (e.key === "Enter" && abierta === "nueva") crear(); }} />
            </label>
            <div className="pipe-fila2">
              <label className="pipe-campo"><span>Etiqueta</span>
                <input className="obj-num" list="pipe-etiquetas" maxLength={40} placeholder="Reels, Carruseles, YouTube…" key={"e" + (tA?.id || "nueva")}
                  defaultValue={ed.etiqueta || ""} onChange={abierta === "nueva" ? (e) => setEd({ etiqueta: e.target.value }) : undefined}
                  onBlur={tA ? (e) => { const v = e.target.value.trim() || null; if (v !== (tA.etiqueta || null)) guardar(tA.id, { etiqueta: v }); } : undefined} />
                <datalist id="pipe-etiquetas">{etiquetas.map(([e]) => <option key={e} value={e} />)}</datalist>
              </label>
              <label className="pipe-campo pipe-cant"><span>¿Cuántas piezas?</span>
                <span className="pipe-paso">
                  <button type="button" aria-label="Una menos" onClick={() => setEd({ cantidad: Math.max(1, (Number(ed.cantidad) || 1) - 1) })}>−</button>
                  <input className="num" inputMode="numeric" value={ed.cantidad} aria-label="Cantidad de piezas"
                    onChange={(e) => { const n = e.target.value.replace(/\D/g, "").slice(0, 4); if (abierta === "nueva") setEd({ cantidad: n }); else setTandas((xs) => xs.map((x) => (x.id === tA.id ? { ...x, cantidad: n } : x))); }}
                    onBlur={tA ? (e) => guardar(tA.id, { cantidad: Math.max(1, Math.min(2000, Number(e.target.value) || 1)) }) : undefined} />
                  <button type="button" aria-label="Una más" onClick={() => setEd({ cantidad: Math.min(2000, (Number(ed.cantidad) || 0) + 1) })}>+</button>
                </span>
              </label>
            </div>
            <div className="pipe-campo"><span>Etapa</span>
              <div className="pipe-etapas">
                {ETAPAS.map((e, i) => (
                  <button key={e.id} type="button" className={"e-" + e.id + (ed.estado === e.id ? " on" : idx(ed.estado) > i ? " hecha" : "")} title={e.ayuda}
                    onClick={() => (abierta === "nueva" ? setEd({ estado: e.id }) : mover(tA, e.id))}>
                    <span className="num">{i + 1}</span>{e.corto}
                  </button>
                ))}
              </div>
            </div>
            <div className="pipe-fila2">
              <label className="pipe-campo"><span>{ed.estado === "programado" ? "Día que sale" : ed.estado === "subido" ? "Día que se subió" : "Para cuándo"}</span>
                <input type="date" className={"reu-fecha" + (ed.estado === "programado" && !ed.fecha ? " falta" : "")} value={ed.fecha || ""} onChange={(e) => setEd({ fecha: e.target.value || null })} />
              </label>
              <div className="pipe-campo"><span>Responsable</span>
                <span className="obj-personas">{claves.map((k) => {
                  const on = (ed.resp || []).includes(k);
                  return <button key={k} type="button" className={"obj-persona" + (on ? " on" : "")} title={P[k].nombre}
                    onClick={() => setEd({ resp: on ? ed.resp.filter((x) => x !== k) : (ed.resp || []).concat([k]) })}>
                    <span className="cara g" style={{ background: P[k].color }}>{P[k].iniciales}</span>{P[k].nombre.split(" ")[0]}</button>;
                })}</span>
              </div>
            </div>
            <label className="pipe-campo"><span>Link (carpeta de Drive, guion, calendario)</span>
              <span className="pipe-link">
                <input className="obj-num" maxLength={500} placeholder="https://" key={"l" + (tA?.id || "nueva")} defaultValue={ed.link || ""}
                  onChange={abierta === "nueva" ? (e) => setEd({ link: e.target.value }) : undefined}
                  onBlur={tA ? (e) => { const v = e.target.value.trim() || null; if (v !== (tA.link || null)) guardar(tA.id, { link: v }); } : undefined} />
                {tA?.link && /^https?:\/\//.test(tA.link) && <a className="btn-chico sec" href={tA.link} target="_blank" rel="noreferrer">Abrir</a>}
              </span>
            </label>
            <label className="pipe-campo"><span>Notas</span>
              <textarea className="obj-ddc" maxLength={2000} placeholder="Qué lleva, para qué cuenta, qué falta…" key={"t" + (tA?.id || "nueva")} defaultValue={ed.notas || ""}
                onChange={abierta === "nueva" ? (e) => setEd({ notas: e.target.value }) : undefined}
                onBlur={tA ? (e) => { if (e.target.value.trim() !== (tA.notas || "")) guardar(tA.id, { notas: e.target.value.trim() }); } : undefined} />
            </label>

            {tA && (
              <div className="pipe-historia">
                <span className="pipe-historia-tit">Recorrido</span>
                {ETAPAS.filter((e) => tA.pasos?.[e.id]).map((e) => (
                  <span key={e.id} className="pipe-historia-paso"><i className={"pipe-dot e-" + e.id} />{e.label}<span className="num">{fechaCorta(iso(new Date(tA.pasos[e.id])))}</span></span>
                ))}
              </div>
            )}

            {abierta === "nueva" ? (
              <div className="pipe-acc"><button type="button" className="btn-chico sec" onClick={() => { setAbierta(null); setBorrador(null); }}>Cancelar</button><button type="button" className="btn-chico pri" disabled={!(ed.nombre || "").trim()} onClick={crear}>Crear tanda</button></div>
            ) : (
              <div className="pipe-acc">
                <button type="button" className={"btn-chico sec peligro" + (borrarConf ? " conf" : "")} onClick={() => (borrarConf ? borrar(tA.id) : setBorrarConf(true))}>{borrarConf ? "Sí, borrarla" : "Borrar tanda"}</button>
                <span className="esp" />
                {siguiente(tA.estado) && <button type="button" className="btn-chico pri" onClick={() => mover(tA, siguiente(tA.estado).id)}>Pasar a {siguiente(tA.estado).label}</button>}
              </div>
            )}
          </div>
        </aside>
      </>)}
    </div>
  );
}
