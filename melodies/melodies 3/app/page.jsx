"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

// Ce que l'utilisateur a déjà noté (pour l'afficher sur les pochettes).
const Rated = createContext(new Map());

/* ---------- outils ---------- */
async function api(path, opts = {}) {
  const r = await fetch(path, {
    method: opts.method || "GET",
    headers: opts.body ? { "Content-Type": "application/json" } : undefined,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    signal: opts.signal,
    cache: "no-store",
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "Le serveur ne répond pas. Réessaie.");
  return d;
}
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const fdate = (s) => {
  const [y, m, d] = String(s).split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
};
const monthLabel = (s) => {
  const [y, m] = String(s).split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
};
const stars = (r) => (r ? "★".repeat(Math.floor(r)) + (r % 1 ? "½" : "") : "");
const keyOf = (it) => `${it.kind}-${it.deezerId}`;
const hsh = (s) => {
  let h = 2166136261;
  for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
};

/* ---------- logo et pochettes ---------- */
function Logo({ size = 28, big = false }) {
  const c = "#b9a6ff";
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className={big ? "logo-big" : undefined}>
      <g className={big ? "rec" : undefined}>
        <circle cx="28" cy="34" r="24" fill="#101012" stroke={c} strokeWidth={big ? 1.2 : 2} />
        <circle cx="28" cy="34" r="17" fill="none" stroke="#2a2a30" strokeWidth={big ? 0.8 : 1.5} />
        {big && <circle cx="28" cy="34" r="12" fill="none" stroke="#2a2a30" strokeWidth=".8" />}
        {big && <path d="M14 22 A19 19 0 0 1 24 16" fill="none" stroke={c} strokeWidth="1.2" strokeLinecap="round" opacity=".55" />}
        <circle cx="28" cy="34" r="6.5" fill="#0b0b0d" stroke={c} strokeWidth={big ? 1.2 : 2} />
      </g>
      <path d="M56 6 L56 22 L38 32" fill="none" stroke={c} strokeWidth={big ? 2 : 3} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="56" cy="6" r={big ? 2.6 : 3.5} fill={c} />
    </svg>
  );
}

function Cover({ item, badge = true, mark = null }) {
  const [broken, setBroken] = useState(false);
  const h = hsh(keyOf(item));
  return (
    <div className="cv">
      {item.cover && !broken ? (
        <img src={item.cover} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
      ) : (
        <svg viewBox="0 0 200 200" aria-hidden="true">
          <defs>
            <linearGradient id={`g${h}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor={`hsl(${h % 360} 70% 50%)`} />
              <stop offset="1" stopColor={`hsl(${(h >> 8) % 360} 60% 16%)`} />
            </linearGradient>
          </defs>
          <rect width="200" height="200" fill={`url(#g${h})`} />
          <circle cx="100" cy="100" r="60" fill="#0d0d0f" />
          <circle cx="100" cy="100" r="18" fill={`hsl(${(h + 180) % 360} 80% 82%)`} />
        </svg>
      )}
      {badge && <i className={`bdg ${item.kind === "titre" ? "sg" : "ab"}`}>{item.kind === "titre" ? "Chanson" : "Album"}</i>}
      {mark && <i className="mark" title="Déjà noté">{mark}</i>}
    </div>
  );
}

function Tile({ item, sub, onOpen }) {
  const rated = useContext(Rated).get(keyOf(item));
  const mark = rated ? (rated.rating ? "✓ " + stars(rated.rating) : "✓ Écouté") : null;
  return (
    <button className="al" onClick={() => onOpen(item)} aria-label={`${item.kind === "titre" ? "Chanson" : "Album"} : ${item.title}${rated ? ", déjà noté" : ""}`}>
      <Cover item={item} mark={mark} />
      <b>{item.title}</b>
      <span className="sub">{sub || `${item.artist}${item.year ? " · " + item.year : ""}`}</span>
    </button>
  );
}

function LogSub({ log }) {
  return (
    <>
      <span className="st">{stars(log.rating)}</span>
      {log.liked && <span className="lv"> ♥</span>} {fdate(log.date)}
    </>
  );
}

/* ---------- entrée : connexion, inscription, attente ---------- */
function Auth({ onDone }) {
  const [mode, setMode] = useState("login");
  const [pseudo, setPseudo] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setErr("");
    if (mode === "new" && pw !== pw2) return setErr("Les deux mots de passe ne correspondent pas.");
    setBusy(true);
    try {
      await api(mode === "new" ? "/api/auth/signup" : "/api/auth/login", { method: "POST", body: { pseudo, password: pw } });
      onDone();
    } catch (x) {
      setErr(x.message);
    }
    setBusy(false);
  };
  return (
    <main className="gate">
      <form className="lk" onSubmit={submit}>
        <Logo big size={150} />
        <h1>Melodies</h1>
        <p>
          {mode === "new"
            ? "Choisis un pseudo et un mot de passe. Sur Melodies, ton journal et ta watchlist sont visibles par les membres qui t’ajoutent en ami."
            : "Connecte-toi avec ton pseudo."}
        </p>
        <input value={pseudo} onChange={(e) => setPseudo(e.target.value)} placeholder="Pseudo" aria-label="Pseudo" autoComplete="username" maxLength={20} required />
        <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Mot de passe" aria-label="Mot de passe" autoComplete={mode === "new" ? "new-password" : "current-password"} required />
        {mode === "new" && (
          <input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} placeholder="Confirmer le mot de passe" aria-label="Confirmer le mot de passe" autoComplete="new-password" required />
        )}
        <button className="btn" disabled={busy}>{busy ? "…" : mode === "new" ? "Créer mon compte" : "Se connecter"}</button>
        <div className="err" role="alert">{err}</div>
        <button type="button" className="lnk" onClick={() => { setMode(mode === "new" ? "login" : "new"); setErr(""); }}>
          {mode === "new" ? "J’ai déjà un compte" : "Pas encore de compte ? Créer un compte"}
        </button>
      </form>
    </main>
  );
}

function Pending({ me, contact, onLogout, onCheck }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const t = setInterval(onCheck, 15000);
    return () => clearInterval(t);
  }, [onCheck]);
  const mail = `mailto:${contact}?subject=${encodeURIComponent("Demande d’accès à Melodies")}&body=${encodeURIComponent(
    `Bonjour,\n\nJe voudrais rejoindre Melodies.\nMon pseudo : ${me.pseudo}\n\nMerci !`
  )}`;
  return (
    <main className="gate">
      <div className="lk">
        <Logo big size={150} />
        <h1>Melodies</h1>
        <p>Bonjour {me.pseudo} ! Pour rejoindre Melodies, envoie une demande d’accès. Ta page s’ouvrira dès qu’elle sera acceptée.</p>
        {contact ? (
          <>
            <a className="btn" href={mail}>Envoyer la demande par mail</a>
            <p className="note" style={{ margin: "12px 0 8px" }}>
              Si ta messagerie ne s’ouvre pas, écris à <b style={{ color: "var(--ink)" }}>{contact}</b> en indiquant ton pseudo.
            </p>
            <button type="button" className="btn gh" onClick={() => navigator.clipboard?.writeText(contact).then(() => setCopied(true), () => {})}>
              {copied ? "Adresse copiée" : "Copier l’adresse"}
            </button>
          </>
        ) : (
          <p>Demande au propriétaire du site d’accepter ton pseudo.</p>
        )}
        <br />
        <button type="button" className="lnk" onClick={onCheck}>J’ai été accepté·e, vérifier</button>
        <span className="note"> · </span>
        <button type="button" className="lnk" onClick={onLogout}>Se déconnecter</button>
      </div>
    </main>
  );
}

/* ---------- fiche d'une œuvre ---------- */
function Sheet({ item, edit, onClose, onChanged, toast }) {
  const [data, setData] = useState(null);
  const [editId, setEditId] = useState(edit?.id || null);
  const [rating, setRating] = useState(edit?.rating || 0);
  const [date, setDate] = useState(edit?.date || today());
  const [liked, setLiked] = useState(!!edit?.liked);
  const [review, setReview] = useState(edit?.review || "");
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(null);
  const autoRef = useRef(false);
  const startEdit = (l) => { setEditId(l.id); setRating(l.rating); setDate(l.date); setLiked(l.liked); setReview(l.review || ""); setSure(null); };
  const stopEdit = () => { setEditId(null); setRating(0); setDate(today()); setLiked(false); setReview(""); setSure(null); };
  const load = useCallback(async () => {
    try {
      setData(await api(`/api/item?kind=${item.kind}&id=${item.deezerId}`));
    } catch {
      setData({ info: null, logs: [], inWatch: false });
    }
  }, [item]);
  // Œuvre déjà notée : on ouvre directement la dernière écoute en modification.
  useEffect(() => {
    if (!autoRef.current && !edit && data?.logs?.length) {
      autoRef.current = true;
      startEdit(data.logs[0]);
    }
  }, [data, edit]);
  useEffect(() => {
    load();
    const k = (e) => e.key === "Escape" && onClose();
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [load, onClose]);
  const full = { ...item, ...(data?.info || {}) };
  const clickStar = (i) => setRating(rating === i ? i - 0.5 : i);
  const save = async (over = {}) => {
    setBusy(true);
    const body = { date: date || today(), rating, liked, review, ...over };
    try {
      if (editId) {
        await api("/api/logs", { method: "PATCH", body: { id: editId, ...body } });
        toast(over.review === "" ? "Critique supprimée" : "Écoute modifiée");
        onChanged();
        if (over.review === "") { setReview(""); load(); setBusy(false); return; }
      } else {
        await api("/api/logs", { method: "POST", body: { item: full, ...body } });
        toast("Écoute enregistrée");
        onChanged();
      }
      onClose();
    } catch (x) {
      toast(x.message);
    }
    setBusy(false);
  };
  const toggleWatch = async () => {
    try {
      if (data?.inWatch) {
        await api(`/api/watch?kind=${item.kind}&id=${item.deezerId}`, { method: "DELETE" });
        toast("Retiré de la watchlist");
      } else {
        await api("/api/watch", { method: "POST", body: { item: full } });
        toast("Ajouté à la watchlist");
      }
      onChanged();
      load();
    } catch (x) {
      toast(x.message);
    }
  };
  const delLog = async (id) => {
    try {
      await api(`/api/logs?id=${id}`, { method: "DELETE" });
      toast("Écoute supprimée");
      onChanged();
      if (id === editId) stopEdit();
      load();
    } catch (x) {
      toast(x.message);
    }
  };
  return (
    <div className="dlg" role="dialog" aria-modal="true" aria-label={full.title} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="pan">
        <button className="x" onClick={onClose} aria-label="Fermer">×</button>
        <div>
          <Cover item={full} />
          {full.preview && <audio controls src={full.preview} preload="none" aria-label="Extrait de 30 secondes" />}
          {full.tracks?.length > 0 && (
            <ol className="trk">{full.tracks.map((t, i) => <li key={i}>{t}</li>)}</ol>
          )}
        </div>
        <div>
          {editId && (() => {
            const cur = data?.logs?.find((l) => l.id === editId);
            return (
              <div className="already">
                <b>Déjà noté{cur ? ` : ${cur.rating ? stars(cur.rating) : "sans note"} · ${fdate(cur.date)}` : ""}</b>
                <span>Tu peux modifier ta note et ta critique ci-dessous. <button className="lnk" onClick={stopEdit}>Enregistrer plutôt une nouvelle écoute</button></span>
              </div>
            );
          })()}
          <h2>{full.title}</h2>
          <div className="meta">
            {full.artist}
            {full.year ? ` · ${full.year}` : ""}
            {full.genre ? ` · ${full.genre}` : ""} · {full.kind === "titre" ? "chanson" : "album"}
            {full.album && full.kind === "titre" ? ` · extrait de ${full.album}` : ""}
          </div>
          <div className="fl">
            <div className="rate">
              {[1, 2, 3, 4, 5].map((i) => (
                <button key={i} onClick={() => clickStar(i)} aria-label={`${i} étoile${i > 1 ? "s" : ""}`} className={rating >= i ? "on" : rating === i - 0.5 ? "hf" : ""}>★</button>
              ))}
            </div>
            <button className="lnk" onClick={() => setRating(0)}>Effacer</button>
          </div>
          <div className="fl">
            <input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} aria-label="Date d’écoute" />
            <button className="tg" aria-pressed={liked} onClick={() => setLiked(!liked)}>♥ Coup de cœur</button>
            <button className="tg" aria-pressed={!!data?.inWatch} onClick={toggleWatch} disabled={!data}>
              {data?.inWatch ? "✓ Dans ma watchlist" : "+ Watchlist"}
            </button>
          </div>
          <textarea value={review} onChange={(e) => setReview(e.target.value)} placeholder="Ta critique (facultatif)…" aria-label="Critique" maxLength={5000} />
          <div className="fl">
            <button className="btn" onClick={() => save()} disabled={busy}>{busy ? "Enregistrement…" : editId ? "Enregistrer les modifications" : "Enregistrer l’écoute"}</button>
            {editId && review && (sure === "rev"
              ? <button className="lnk" style={{ color: "#ff8a73" }} onClick={() => { setSure(null); save({ review: "" }); }}>Confirmer : supprimer la critique</button>
              : <button className="lnk" onClick={() => setSure("rev")}>Supprimer la critique</button>)}
            {editId && (sure === "log"
              ? <button className="lnk" style={{ color: "#ff8a73" }} onClick={() => { setSure(null); delLog(editId); }}>Confirmer : supprimer l’écoute</button>
              : <button className="lnk" onClick={() => setSure("log")}>Supprimer l’écoute</button>)}
          </div>
          {data?.logs?.length > 0 && (
            <div className="hist">
              <b>Tes écoutes</b>
              {data.logs.map((l) => (
                <div key={l.id}>
                  <span>{fdate(l.date)} <span className="st">{stars(l.rating)}</span>{l.liked && <span className="lv"> ♥</span>}{l.review && <span className="note"> · critique</span>}</span>
                  <span className="tools"><button className="lnk" onClick={() => startEdit(l)}>Modifier</button><button className="lnk" onClick={() => delLog(l.id)}>Supprimer</button></span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------- journal (le sien ou celui d'un ami) ---------- */
function JournalList({ logs, onOpen, onDelete, onEdit }) {
  const [sure, setSure] = useState(null);
  if (!logs.length) return <div className="empty">Aucune écoute pour l’instant.</div>;
  let month = "";
  const out = [];
  for (const l of logs) {
    const m = monthLabel(l.date);
    if (m !== month) {
      month = m;
      out.push(<div className="mo" key={"m" + m}>{m}</div>);
    }
    out.push(
      <div className="row" key={l.id}>
        <button className="al" onClick={() => onOpen(l.item)} aria-label={l.item.title}><Cover item={l.item} /></button>
        <div>
          <h3>{l.item.title} <span className="note">{l.item.artist}</span></h3>
          <div><span className="st">{stars(l.rating)}</span>{l.liked && <span className="lv"> ♥</span>}</div>
          {l.review && <p>{l.review}</p>}
        </div>
        <div className="dt">
          {fdate(l.date)}
          {onEdit && (<><br /><button className="lnk" onClick={() => onEdit(l)}>Modifier</button></>)}
          {onDelete && (<><br />{sure === l.id
            ? <button className="lnk" style={{ color: "#ff8a73" }} onClick={() => { setSure(null); onDelete(l.id); }}>Confirmer</button>
            : <button className="lnk" onClick={() => setSure(l.id)}>Supprimer</button>}</>)}
        </div>
      </div>
    );
  }
  return <>{out}</>;
}

function Stats({ logs }) {
  const R = logs.filter((l) => l.rating);
  const dist = [5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1, 0.5].map((r) => [r, R.filter((l) => l.rating === r).length]);
  const mx = Math.max(1, ...dist.map((d) => d[1]));
  const top = (f) => {
    const m = {};
    logs.forEach((l) => { const k = f(l.item); if (k) m[k] = (m[k] || 0) + 1; });
    return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 6);
  };
  const Block = ({ title, arr }) => {
    const m = Math.max(1, ...arr.map((x) => x[1]));
    return (
      <div className="card">
        <h3>{title}</h3>
        {arr.length ? (
          <div className="bars">{arr.map(([k, v]) => (<div key={k}><span>{k}</span><i style={{ width: `${(v / m) * 100}%` }} /><em>{v}</em></div>))}</div>
        ) : <p className="note">Pas encore de données.</p>}
      </div>
    );
  };
  return (
    <div className="two">
      <div className="card">
        <h3>Répartition des notes</h3>
        <div className="bars">{dist.map(([r, v]) => (<div key={r}><span className="st">{stars(r)}</span><i style={{ width: `${(v / mx) * 100}%` }} /><em>{v}</em></div>))}</div>
      </div>
      <Block title="Artistes les plus écoutés" arr={top((i) => i.artist)} />
      <Block title="Genres" arr={top((i) => i.genre)} />
    </div>
  );
}

/* ---------- l'application ---------- */
const VIEWS = [["accueil", "Accueil"], ["catalogue", "Catalogue"], ["journal", "Journal"], ["watchlist", "Watchlist"], ["amis", "Amis"], ["profil", "Profil"]];

function App({ me, onLogout }) {
  const [view, setView] = useState("accueil");
  const [mine, setMine] = useState({ logs: [], watch: [] });
  const [charts, setCharts] = useState(null);
  const [open, setOpen] = useState(null);
  const [editLog, setEditLog] = useState(null);
  const openItem = useCallback((it) => { setEditLog(null); setOpen(it); }, []);
  const [msg, setMsg] = useState("");
  const tRef = useRef(0);
  const toast = useCallback((m) => {
    setMsg(m);
    clearTimeout(tRef.current);
    tRef.current = setTimeout(() => setMsg(""), 2200);
  }, []);
  const [profile, setProfile] = useState(null);
  useEffect(() => { api("/api/profile").then((d) => setProfile(d.profile), () => {}); }, []);
  const [notifs, setNotifs] = useState([]);
  const loadNotifs = useCallback(async () => {
    try { setNotifs((await api("/api/notifications")).requests); } catch {}
  }, []);
  useEffect(() => {
    loadNotifs();
    const t = setInterval(loadNotifs, 60000);
    return () => clearInterval(t);
  }, [loadNotifs]);
  const answer = useCallback(async (n, action) => {
    try {
      await api("/api/notifications", { method: "POST", body: { key: n.key, action } });
      toast(action === "follow" ? `Tu suis maintenant ${n.pseudo}` : "Demande ignorée");
      loadNotifs();
      setFriendsTick((x) => x + 1);
    } catch (x) { toast(x.message); }
  }, [toast, loadNotifs]);
  const [friendsTick, setFriendsTick] = useState(0);
  const rated = useMemo(() => {
    const m = new Map();
    for (const l of mine.logs) { const k = keyOf(l.item); if (!m.has(k)) m.set(k, l); }
    return m;
  }, [mine.logs]);
  const loadMine = useCallback(async () => {
    try { setMine(await api("/api/journal")); } catch (x) { toast(x.message); }
  }, [toast]);
  useEffect(() => {
    const read = () => setView(location.hash.slice(1) || "accueil");
    read();
    addEventListener("hashchange", read);
    return () => removeEventListener("hashchange", read);
  }, []);
  useEffect(() => { loadMine(); api("/api/charts").then(setCharts, () => setCharts({ albums: [], tracks: [] })); }, [loadMine]);
  useEffect(() => { scrollTo(0, 0); }, [view]);
  const go = (v) => { location.hash = v; };
  const close = useCallback(() => { setOpen(null); setEditLog(null); }, []);

  let body;
  if (view === "catalogue") body = <Catalogue charts={charts} onOpen={openItem} />;
  else if (view === "journal") body = (
    <>
      <h1 className="ttl">Journal</h1>
      <JournalList logs={mine.logs} onOpen={openItem} onEdit={(l) => { setEditLog(l); setOpen(l.item); }} onDelete={async (id) => { try { await api(`/api/logs?id=${id}`, { method: "DELETE" }); toast("Écoute supprimée"); loadMine(); } catch (x) { toast(x.message); } }} />
    </>
  );
  else if (view === "watchlist") body = (
    <>
      <h1 className="ttl">Watchlist</h1>
      <p className="note">{mine.watch.length} en attente</p>
      {mine.watch.length ? <div className="grid">{mine.watch.map((i) => <Tile key={keyOf(i)} item={i} onOpen={openItem} />)}</div> : <div className="empty">Ajoute des disques depuis leur fiche avec « + Watchlist ».</div>}
    </>
  );
  else if (view === "amis") body = <Friends me={me} onOpen={openItem} toast={toast} tick={friendsTick} />;
  else if (view.startsWith("ami-")) body = <FriendPage pkey={decodeURIComponent(view.slice(4))} onOpen={openItem} />;
  else if (view === "profil") body = <Profile me={me} mine={mine} toast={toast} onLogout={onLogout} onOpen={openItem} profile={profile} setProfile={setProfile} />;
  else body = <Home mine={mine} charts={charts} onOpen={openItem} go={go} />;

  const current = view.startsWith("ami-") ? "amis" : view;
  return (
    <>
      <header>
        <div className="hd">
          <a className="logo" href="#accueil"><Logo size={28} />melodies</a>
          <nav aria-label="Sections">
            {VIEWS.map(([k, l]) => <a key={k} href={"#" + k} aria-current={current === k ? "page" : undefined}>{l}{k === "amis" && notifs.length > 0 && <span className="dot" aria-label={`${notifs.length} nouvelle(s) demande(s)`}>{notifs.length}</span>}</a>)}
          </nav>
          <div className="who">
            <a className="me" href="#profil" aria-label="Mon profil">{profile && <Avatar pkey={profile.key} pseudo={profile.pseudo} av={profile.av} size={34} />}<span className="note">{me.pseudo}</span></a>
            <button className="btn" onClick={() => go("catalogue")}>+ Écoute</button>
          </div>
        </div>
      </header>
      <main className="band"><div className="wrap">
        {notifs.length > 0 && (view === "accueil" || view === "amis") && (
          <div className="notifs" role="status">
            {notifs.map((n) => (
              <div className="notif" key={n.key}>
                <span><b>{n.pseudo}</b> t’a ajouté en ami. Tu le suis en retour ?</span>
                <span className="tools">
                  <button className="btn" onClick={() => answer(n, "follow")}>Suivre en retour</button>
                  <button className="btn gh" onClick={() => answer(n, "ignore")}>Ne pas suivre</button>
                </span>
              </div>
            ))}
          </div>
        )}
        <Rated.Provider value={rated}>{body}</Rated.Provider>
      </div></main>
      {open && <Sheet key={keyOf(open) + (editLog ? "-" + editLog.id : "")} item={open} edit={editLog} onClose={close} onChanged={loadMine} toast={toast} />}
      {msg && <div className="toast" role="status">{msg}</div>}
    </>
  );
}

function Home({ mine, charts, onOpen, go }) {
  const y = String(new Date().getFullYear());
  const R = mine.logs.filter((l) => l.rating);
  const avg = R.length ? (R.reduce((s, l) => s + l.rating, 0) / R.length).toFixed(1) : "–";
  const wall = (mine.logs.length ? mine.logs.map((l) => l.item) : charts?.albums || []).slice(0, 8);
  return (
    <>
      <section className="hero">
        <div>
          <h1>{mine.logs.length ? "Ce que tu as posé sur la platine" : "Chaque disque mérite sa critique"}</h1>
          <p>{mine.logs.length ? "Ton journal, tes notes, tes coups de cœur. Ajoute une écoute ou fouille le catalogue." : "Cherche un album ou une chanson, note-le, écris ce qu’il t’a fait. Ton bac à disques se remplit au fil des écoutes."}</p>
          <div className="kp">
            <div>{mine.logs.length}<small>écoutes</small></div>
            <div>{mine.logs.filter((l) => l.date.startsWith(y)).length}<small>en {y}</small></div>
            <div>{avg}<small>note moyenne</small></div>
            <div>{mine.watch.length}<small>en watchlist</small></div>
          </div>
        </div>
        <div className="wall">{wall.map((i, n) => <Cover key={n} item={i} badge={false} />)}</div>
      </section>
      <div className="sec"><h2>Écoutes récentes</h2><a className="lnk" href="#journal">Tout le journal</a></div>
      {mine.logs.length ? (
        <div className="grid">{mine.logs.slice(0, 12).map((l) => <Tile key={l.id} item={l.item} sub={<LogSub log={l} />} onOpen={onOpen} />)}</div>
      ) : <div className="empty">Aucune écoute pour l’instant. Ouvre une pochette ci-dessous et clique sur « Enregistrer l’écoute ».</div>}
      <div className="sec"><h2>Albums du moment</h2><button className="lnk" onClick={() => go("catalogue")}>Catalogue</button></div>
      {charts ? <div className="grid">{charts.albums.slice(0, 12).map((i) => <Tile key={keyOf(i)} item={i} onOpen={onOpen} />)}</div> : <p className="note">Chargement…</p>}
    </>
  );
}

function Catalogue({ charts, onOpen }) {
  const [q, setQ] = useState("");
  const [type, setType] = useState("tout");
  const [res, setRes] = useState([]);
  const [state, setState] = useState("");
  useEffect(() => {
    const s = q.trim();
    if (s.length < 2) { setRes([]); setState(""); return; }
    const ac = new AbortController();
    const t = setTimeout(async () => {
      setState("Recherche…");
      try {
        const d = await api(`/api/search?q=${encodeURIComponent(s)}&type=${type}`, { signal: ac.signal });
        setRes(d.results);
        setState(d.results.length ? "" : "Aucun résultat. Vérifie l’orthographe.");
      } catch (x) {
        if (x.name !== "AbortError") setState(x.message);
      }
    }, 400);
    return () => { clearTimeout(t); ac.abort(); };
  }, [q, type]);
  const albums = res.filter((r) => r.kind === "album"), songs = res.filter((r) => r.kind === "titre");
  return (
    <>
      <h1 className="ttl">Catalogue</h1>
      <div className="tools" style={{ marginTop: 16 }}>
        <input className="srch" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cherche n’importe quel album, chanson ou artiste…" aria-label="Rechercher" autoFocus />
        <select value={type} onChange={(e) => setType(e.target.value)} aria-label="Type">
          <option value="tout">Albums et chansons</option>
          <option value="album">Albums</option>
          <option value="titre">Chansons</option>
        </select>
      </div>
      <p className="note" role="status" style={{ minHeight: "1.5em" }}>{state}</p>
      {q.trim().length >= 2 ? (
        <>
          {albums.length > 0 && (<><div className="sec"><h2>Albums</h2></div><div className="grid">{albums.map((i) => <Tile key={keyOf(i)} item={i} onOpen={onOpen} />)}</div></>)}
          {songs.length > 0 && (<><div className="sec"><h2>Chansons</h2></div><div className="grid">{songs.map((i) => <Tile key={keyOf(i)} item={i} onOpen={onOpen} />)}</div></>)}
        </>
      ) : charts ? (
        <>
          <div className="sec"><h2>Albums du moment</h2></div>
          <div className="grid">{charts.albums.map((i) => <Tile key={keyOf(i)} item={i} onOpen={onOpen} />)}</div>
          <div className="sec"><h2>Chansons du moment</h2></div>
          <div className="grid">{charts.tracks.map((i) => <Tile key={keyOf(i)} item={i} onOpen={onOpen} />)}</div>
        </>
      ) : <p className="note">Chargement…</p>}
      <p className="note" style={{ marginTop: 40 }}>Catalogue et pochettes fournis par Deezer.</p>
    </>
  );
}

/* ---------- profils : photo, bio, Top 4 ---------- */
function Avatar({ pkey, pseudo, av, size = 44 }) {
  const [broken, setBroken] = useState(false);
  const style = { width: size, height: size, fontSize: Math.round(size * 0.42) };
  if (av && !broken)
    return <img className="avatar" style={style} src={`/api/avatar?key=${encodeURIComponent(pkey)}&v=${av}`} alt="" onError={() => setBroken(true)} />;
  return <span className="avatar" style={style} aria-hidden="true">{(pseudo || "?").trim().charAt(0).toUpperCase()}</span>;
}

// Réduit une photo à 320 px de côté (carré centré) pour la stocker légère.
async function squarePhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = url; });
    const s = Math.min(img.naturalWidth, img.naturalHeight);
    const c = document.createElement("canvas");
    c.width = c.height = Math.min(320, s);
    c.getContext("2d").drawImage(img, (img.naturalWidth - s) / 2, (img.naturalHeight - s) / 2, s, s, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function Top4({ items, onOpen, onPick, onRemove }) {
  const slots = [0, 1, 2, 3].map((i) => (items || [])[i] || null);
  if (!onPick && !slots.some(Boolean)) return null;
  return (
    <section className="top4">
      <h2>Top 4</h2>
      <div className="t4">
        {slots.map((it, i) =>
          it ? (
            <div key={i} className="t4s">
              <button className="al" onClick={() => onOpen(it)} aria-label={it.title}>
                <Cover item={it} badge={false} />
                <b>{it.title}</b>
                <span className="sub">{it.artist}</span>
              </button>
              {onPick && (
                <span className="t4a">
                  <button className="lnk" onClick={() => onPick(i)}>Changer</button>
                  <button className="lnk" onClick={() => onRemove(i)}>Retirer</button>
                </span>
              )}
            </div>
          ) : onPick ? (
            <button key={i} className="t4e" onClick={() => onPick(i)}><span>+</span>Choisir un album</button>
          ) : (
            <div key={i} className="t4e t4n" aria-hidden="true" />
          )
        )}
      </div>
    </section>
  );
}

function AlbumPicker({ onChoose, onClose }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState([]);
  const [state, setState] = useState("Tape le nom d’un album ou d’un artiste.");
  useEffect(() => {
    const s = q.trim();
    if (s.length < 2) { setRes([]); return; }
    const ac = new AbortController();
    const t = setTimeout(async () => {
      setState("Recherche…");
      try {
        const d = await api(`/api/search?q=${encodeURIComponent(s)}&type=album`, { signal: ac.signal });
        setRes(d.results);
        setState(d.results.length ? "" : "Aucun album trouvé.");
      } catch (x) { if (x.name !== "AbortError") setState(x.message); }
    }, 400);
    return () => { clearTimeout(t); ac.abort(); };
  }, [q]);
  useEffect(() => {
    const k = (e) => e.key === "Escape" && onClose();
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="dlg" role="dialog" aria-modal="true" aria-label="Choisir un album" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="pan picker">
        <button className="x" onClick={onClose} aria-label="Fermer">×</button>
        <h2>Choisir un album</h2>
        <input className="srch" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Album ou artiste…" aria-label="Rechercher un album" autoFocus />
        <p className="note" role="status">{state}</p>
        <div className="grid">{res.map((a) => (
          <button key={keyOf(a)} className="al" onClick={() => onChoose(a)}>
            <Cover item={a} badge={false} /><b>{a.title}</b><span className="sub">{a.artist}{a.year ? " · " + a.year : ""}</span>
          </button>
        ))}</div>
      </div>
    </div>
  );
}

function ProfileHead({ p, children }) {
  return (
    <div className="phead">
      <Avatar pkey={p.key} pseudo={p.pseudo} av={p.av} size={88} />
      <div>
        <h1 className="ttl">{p.pseudo}</h1>
        {p.bio && <p className="bio">{p.bio}</p>}
        {children}
      </div>
    </div>
  );
}

function Friends({ me, onOpen, toast, tick }) {
  const [list, setList] = useState(null);
  const [members, setMembers] = useState(null);
  const [q, setQ] = useState("");
  const load = useCallback(async () => {
    try { setList((await api("/api/friends")).friends); } catch (x) { toast(x.message); setList([]); }
    try { setMembers((await api("/api/members")).members); } catch { setMembers([]); }
  }, [toast]);
  useEffect(() => { load(); }, [load, tick]);
  const follow = async (m) => {
    try { await api("/api/friends", { method: "POST", body: { pseudo: m.key } }); toast(`Tu suis maintenant ${m.pseudo}`); load(); } catch (x) { toast(x.message); }
  };
  const remove = async (key) => {
    try { await api(`/api/friends?key=${encodeURIComponent(key)}`, { method: "DELETE" }); toast("Ami retiré"); load(); } catch (x) { toast(x.message); }
  };
  const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const shown = (members || []).filter((m) => !q.trim() || norm(m.pseudo).includes(norm(q.trim())));
  return (
    <>
      <h1 className="ttl">Amis</h1>
      <div className="card" style={{ marginTop: 16 }}>
        <h3>Trouver des membres</h3>
        <input className="srch" style={{ width: "100%" }} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher un membre par pseudo…" aria-label="Chercher un membre" />
        <div className="members">
          {members === null ? <p className="note">Chargement…</p> : !shown.length ? (
            <p className="note">{members.length ? "Aucun membre avec ce pseudo." : "Tu es le premier membre ! Invite tes amis."}</p>
          ) : shown.slice(0, 60).map((m) => (
            <div className="mrow" key={m.key}>
              <Avatar pkey={m.key} pseudo={m.pseudo} av={m.av} size={44} />
              <div className="mtxt">
                <b>{m.pseudo}</b> {m.followsMe && <span className="note">· te suit</span>}
                {m.bio && <span className="note">{m.bio}</span>}
              </div>
              {m.following ? (
                <a className="btn gh" href={"#ami-" + encodeURIComponent(m.key)}>✓ Suivi · Voir</a>
              ) : (
                <button className="btn" onClick={() => follow(m)}>{m.followsMe ? "Suivre en retour" : "Ajouter"}</button>
              )}
            </div>
          ))}
        </div>
      </div>
      <p className="note">Ton pseudo : <b>{me.pseudo}</b>. Ton journal complet et ta watchlist sont visibles par les membres qui t’ajoutent en ami.</p>
      <div className="sec"><h2>Tes amis</h2></div>
      {list === null ? <p className="note">Chargement…</p> : !list.length ? (
        <div className="empty">Ajoute des membres ci-dessus pour suivre leurs écoutes.</div>
      ) : list.map((f) => (
        <div className="card" style={{ marginBottom: 16 }} key={f.key}>
          <div className="fhead">
            <Avatar pkey={f.key} pseudo={f.pseudo} av={f.av} size={48} />
            <div className="mtxt">
              <h3 style={{ margin: 0 }}>{f.pseudo} {f.mutual && <span className="note" style={{ fontFamily: "DM Sans", fontWeight: 400 }}>· vous vous suivez</span>}</h3>
              {f.bio && <span className="note">{f.bio}</span>}
            </div>
            <span className="note">{f.n} écoutes · {f.w} en watchlist · <button className="lnk" onClick={() => remove(f.key)}>Retirer</button></span>
          </div>
          {f.recent.length ? <div className="grid">{f.recent.map((l) => <Tile key={l.id} item={l.item} sub={<LogSub log={l} />} onOpen={onOpen} />)}</div> : <p className="note">Pas encore d’écoute.</p>}
          <div className="fl" style={{ marginBottom: 0 }}><a className="btn gh" href={"#ami-" + encodeURIComponent(f.key)}>Voir son profil, son journal et sa watchlist</a></div>
        </div>
      ))}
    </>
  );
}

function FriendPage({ pkey, onOpen }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    setD(null); setErr("");
    api(`/api/journal?user=${encodeURIComponent(pkey)}`).then(setD, (x) => setErr(x.message));
  }, [pkey]);
  if (err) return (<><p><a className="lnk" href="#amis">← Amis</a></p><div className="empty">{err}</div></>);
  if (!d) return <p className="note">Chargement…</p>;
  return (
    <>
      <p style={{ margin: "0 0 12px" }}><a className="lnk" href="#amis">← Amis</a></p>
      <ProfileHead p={d}>
        <div className="kp" style={{ marginTop: 10 }}>
          <div>{d.logs.length}<small>écoutes</small></div>
          <div>{d.logs.filter((l) => l.liked).length}<small>coups de cœur</small></div>
          <div>{d.watch.length}<small>en watchlist</small></div>
        </div>
      </ProfileHead>
      <Top4 items={d.top4} onOpen={onOpen} />
      <div className="sec"><h2>Journal</h2></div>
      <JournalList logs={d.logs} onOpen={onOpen} />
      <div className="sec"><h2>Watchlist</h2></div>
      {d.watch.length ? <div className="grid">{d.watch.map((i) => <Tile key={keyOf(i)} item={i} onOpen={onOpen} />)}</div> : <div className="empty">Watchlist vide.</div>}
    </>
  );
}

function Profile({ me, mine, toast, onLogout, onOpen, profile, setProfile }) {
  const L = mine.logs;
  const [bio, setBio] = useState(profile?.bio || "");
  const [picking, setPicking] = useState(null);
  const fileRef = useRef(null);
  useEffect(() => { setBio(profile?.bio || ""); }, [profile?.bio]);
  const patch = async (body, msg) => {
    try { setProfile((await api("/api/profile", { method: "PATCH", body })).profile); toast(msg); } catch (x) { toast(x.message); }
  };
  const onFile = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (!f.type.startsWith("image/")) return toast("Choisis une image.");
    try { await patch({ avatar: await squarePhoto(f) }, "Photo mise à jour"); } catch { toast("Cette image n’a pas pu être lue."); }
  };
  const top = profile?.top4 || [];
  const setSlot = (i, item) => {
    const t = [0, 1, 2, 3].map((n) => top[n] || null);
    t[i] = item;
    patch({ top4: t }, item ? "Top 4 mis à jour" : "Album retiré du Top 4");
  };
  if (!profile) return <p className="note">Chargement…</p>;
  return (
    <>
      <div className="phead">
        <div className="avwrap">
          <Avatar pkey={profile.key} pseudo={profile.pseudo} av={profile.av} size={96} />
          <button className="lnk" onClick={() => fileRef.current?.click()}>{profile.av ? "Changer la photo" : "Ajouter une photo"}</button>
          {profile.av > 0 && <button className="lnk" onClick={() => patch({ avatar: null }, "Photo retirée")}>Retirer</button>}
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} />
        </div>
        <div style={{ flex: 1 }}>
          <h1 className="ttl">{me.pseudo}</h1>
          <form className="bioedit" onSubmit={(e) => { e.preventDefault(); patch({ bio }, "Bio enregistrée"); }}>
            <textarea value={bio} onChange={(e) => setBio(e.target.value.replace(/\n/g, " "))} maxLength={160} rows={2} placeholder="Ta bio en une ou deux lignes…" aria-label="Bio" />
            <div className="fl" style={{ margin: "6px 0 0" }}>
              <button className="btn gh" disabled={bio === (profile.bio || "")}>Enregistrer la bio</button>
              <span className="note">{bio.length}/160</span>
            </div>
          </form>
        </div>
      </div>
      <Top4 items={top} onOpen={onOpen} onPick={(i) => setPicking(i)} onRemove={(i) => setSlot(i, null)} />
      <div className="kp" style={{ margin: "28px 0" }}>
        <div>{L.length}<small>écoutes</small></div>
        <div>{L.filter((l) => l.liked).length}<small>coups de cœur</small></div>
        <div>{L.filter((l) => l.review).length}<small>critiques</small></div>
        <div>{new Set(L.map((l) => l.item.artist)).size}<small>artistes</small></div>
      </div>
      <Stats logs={L} />
      {me.admin && <Admin toast={toast} />}
      <div className="fl" style={{ marginTop: 28 }}><button className="btn gh" onClick={onLogout}>Se déconnecter</button></div>
      {picking !== null && <AlbumPicker onClose={() => setPicking(null)} onChoose={(a) => { setSlot(picking, a); setPicking(null); }} />}
    </>
  );
}

function Admin({ toast }) {
  const [users, setUsers] = useState(null);
  const load = useCallback(async () => {
    try { setUsers((await api("/api/admin")).users); } catch (x) { toast(x.message); setUsers([]); }
  }, [toast]);
  useEffect(() => { load(); }, [load]);
  const act = async (body, m) => {
    try { await api("/api/admin", { method: "POST", body }); toast(m); load(); } catch (x) { toast(x.message); }
  };
  const [confirm, setConfirm] = useState(null);
  return (
    <div className="card" style={{ marginTop: 28 }}>
      <h3>Demandes d’accès</h3>
      <p className="note" style={{ marginTop: -6 }}>Accepte le pseudo indiqué dans le mail de demande.</p>
      {users === null ? <p className="note">Chargement…</p> : !users.length ? <p className="note">Aucun compte pour l’instant.</p> : users.map((u) => (
        <div className="ul" key={u.id}>
          <span><b>{u.pseudo}</b> <span className="note">· {u.approved ? "accepté" : "en attente"}</span></span>
          <span className="tools">
            <button className="lnk" onClick={() => act({ id: u.id, approved: !u.approved }, u.approved ? "Accès retiré" : "Accès accepté")}>{u.approved ? "Retirer l’accès" : "Accepter"}</button>
            {confirm === u.id ? (
              <button className="lnk" style={{ color: "#ff8a73" }} onClick={() => { setConfirm(null); act({ id: u.id, remove: true }, "Compte supprimé"); }}>Confirmer la suppression</button>
            ) : <button className="lnk" onClick={() => setConfirm(u.id)}>Supprimer</button>}
          </span>
        </div>
      ))}
    </div>
  );
}

/* ---------- racine ---------- */
export default function Page() {
  const [me, setMe] = useState(undefined);
  const [contact, setContact] = useState("");
  const check = useCallback(async () => {
    try {
      const d = await api("/api/me");
      setMe(d.user);
      setContact(d.contact);
    } catch {
      setMe(null);
    }
  }, []);
  useEffect(() => { check(); }, [check]);
  const logout = useCallback(async () => {
    try { await api("/api/auth/logout", { method: "POST" }); } catch {}
    location.hash = "";
    setMe(null);
  }, []);
  if (me === undefined) return (<main className="gate"><div className="lk"><Logo big size={150} /><h1>Melodies</h1><p>Ouverture…</p></div></main>);
  if (!me) return <Auth onDone={check} />;
  if (!me.approved) return <Pending me={me} contact={contact} onLogout={logout} onCheck={check} />;
  return <App me={me} onLogout={logout} />;
}
