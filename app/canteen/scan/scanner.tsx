"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { AlertTriangle, Camera, CameraOff, CheckCircle2, Keyboard, Loader2, RotateCcw, ScanLine, Search, UserRoundSearch, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { StudentPhoto } from "@/components/student-photo";
import type { ScanResult, ScanStudent } from "@/lib/serving";
import { EXTRA_REASONS, inServingTime } from "@/lib/serving-shared";

type Meal = { code: string; name: string; start_time: string; end_time: string };
type Stats = { booked: number; served: number; plannedServed: number; extra: number; repeats: number } | null;
type Log = { id: number; at: string; result: ScanResult };

function beep(ok: boolean) {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const tones = ok ? [880, 1320] : [300, 220];
    tones.forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      o.type = ok ? "sine" : "square";
      g.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.12);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + i * 0.12 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.12 + 0.11);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + i * 0.12);
      o.stop(ctx.currentTime + i * 0.12 + 0.12);
    });
    setTimeout(() => ctx.close(), 600);
  } catch {}
}

export function Scanner({ meals, defaultMeal }: { meals: Meal[]; defaultMeal: string | null }) {
  const [meal, setMeal] = useState<string>(defaultMeal ?? "");
  const [mode, setMode] = useState<"camera" | "manual">("camera");
  const [camState, setCamState] = useState<"idle" | "starting" | "on" | "error">("idle");
  const [camError, setCamError] = useState("");
  const [result, setResult] = useState<ScanResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [stats, setStats] = useState<Stats>(null);
  const [log, setLog] = useState<Log[]>([]);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<ScanStudent[]>([]);

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const pausedRef = useRef(false);
  const lastRef = useRef<{ token: string; at: number }>({ token: "", at: 0 });
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refreshStats = useCallback(async () => {
    if (!meal) return setStats(null);
    const r = await fetch(`/api/canteen/stats?meal=${meal}`, { cache: "no-store" }).catch(() => null);
    if (r?.ok) setStats(await r.json());
  }, [meal]);

  useEffect(() => {
    refreshStats();
    const t = setInterval(refreshStats, 8000);
    return () => clearInterval(t);
  }, [refreshStats]);

  const show = useCallback((r: ScanResult) => {
    setResult(r);
    beep(r.status === "served");
    setLog((l) => [{ id: Date.now(), at: new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }), result: r }, ...l].slice(0, 12));
    if (hideTimer.current) clearTimeout(hideTimer.current);
    pausedRef.current = true;
    // Successful scans clear themselves so the queue keeps moving; problems and allergy warnings wait for a tap.
    if (r.status === "served" && !r.student.allergies) {
      hideTimer.current = setTimeout(() => {
        setResult(null);
        pausedRef.current = false;
      }, 2200);
    }
  }, []);

  const submit = useCallback(
    async (payload: { token?: string; studentId?: number; extra?: boolean; extraReason?: string }) => {
      setBusy(true);
      try {
        const res = await fetch("/api/canteen/scan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...payload, meal: meal || undefined }),
        });
        show((await res.json()) as ScanResult);
        refreshStats();
      } catch {
        show({ status: "rejected", message: "No connection to the server. Check Wi-Fi and try again." });
      } finally {
        setBusy(false);
      }
    },
    [meal, show, refreshStats]
  );

  const dismiss = () => {
    setResult(null);
    pausedRef.current = false;
  };

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCamState("idle");
  }, []);

  const startCamera = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamState("error");
      setCamError("Camera needs a secure (https) connection or localhost. Use manual entry instead.");
      return;
    }
    setCamState("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } }, audio: false });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCamState("on");
    } catch (e) {
      setCamState("error");
      setCamError(e instanceof Error && e.name === "NotAllowedError" ? "Camera permission was denied. Allow it in the browser settings." : "Could not start the camera.");
    }
  }, []);

  // Decode loop
  useEffect(() => {
    if (camState !== "on") return;
    let raf = 0;
    let last = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (t - last < 140 || pausedRef.current || busy) return;
      last = t;
      const v = videoRef.current;
      const c = canvasRef.current;
      if (!v || !c || v.readyState < 2) return;
      const w = 480;
      const h = Math.round((v.videoHeight / v.videoWidth) * w) || 360;
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(v, 0, 0, w, h);
      const code = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: "dontInvert" });
      if (code?.data) {
        const now = Date.now();
        if (code.data === lastRef.current.token && now - lastRef.current.at < 4000) return;
        lastRef.current = { token: code.data, at: now };
        submit({ token: code.data });
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [camState, busy, submit]);

  useEffect(() => () => stopCamera(), [stopCamera]);

  useEffect(() => {
    if (mode !== "manual" || q.trim().length < 2) return setFound([]);
    const t = setTimeout(async () => {
      const r = await fetch(`/api/canteen/search?q=${encodeURIComponent(q)}`).catch(() => null);
      if (r?.ok) setFound(await r.json());
    }, 250);
    return () => clearTimeout(t);
  }, [q, mode]);

  const mealName = meals.find((m) => m.code === meal)?.name;
  // QS-03: warn when the chosen meal is outside its serving time (checked every minute on this device)
  const [nowHHMM, setNowHHMM] = useState(() => new Date().toTimeString().slice(0, 5));
  useEffect(() => {
    const t = setInterval(() => setNowHHMM(new Date().toTimeString().slice(0, 5)), 30_000);
    return () => clearInterval(t);
  }, []);
  const chosen = meals.find((m) => m.code === meal);
  const outOfTime = chosen && !inServingTime(chosen, nowHHMM) ? chosen : null;
  const remaining = stats ? Math.max(0, stats.booked - stats.plannedServed) : 0;

  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
      <div className="min-w-0 space-y-4">
        {/* Meal + counters */}
        <div className="flex flex-wrap items-center gap-3 rounded-3xl border border-line bg-white p-3 shadow-card">
          <div className="no-scrollbar flex max-w-full gap-1 overflow-x-auto rounded-2xl bg-canvas p-1">
            {meals.map((m) => (
              <button
                key={m.code}
                onClick={() => setMeal(m.code)}
                className={cn("whitespace-nowrap rounded-xl px-3.5 py-2 text-[13px] font-bold transition", meal === m.code ? "bg-ink-900 text-saffron-300 shadow" : "text-muted hover:text-body")}
              >
                {m.name}
              </button>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-4 pr-2">
            {[
              ["Served", stats?.served ?? 0, "text-brand-700"],
              ["To come", remaining, "text-ink-900"],
              ["Extra", stats?.extra ?? 0, "text-saffron-600"],
              ["Repeats", stats?.repeats ?? 0, "text-sky-600"],
            ].map(([k, v, cls]) => (
              <div key={k as string} className="text-center">
                <p className={cn("num text-2xl font-semibold leading-none", cls as string)}>{v as number}</p>
                <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-muted">{k as string}</p>
              </div>
            ))}
          </div>
        </div>

        {outOfTime && (
          <div className="flex items-start gap-2.5 rounded-2xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800 ring-1 ring-amber-200">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>
              <b>{outOfTime.name}</b> is served {fmt12(outOfTime.start_time)} – {fmt12(outOfTime.end_time)}, and it&apos;s {fmt12(nowHHMM)} now. Check you picked the right meal: scans still count as {outOfTime.name.toLowerCase()}.
            </span>
          </div>
        )}

        {!meal && (
          <div className="flex items-center gap-2.5 rounded-2xl bg-saffron-50 px-4 py-3 text-sm font-medium text-saffron-700 ring-1 ring-saffron-100">
            <AlertTriangle className="size-4" /> No meal is in its serving time right now. Pick the meal you are serving above.
          </div>
        )}

        {/* Mode switch */}
        <div className="flex gap-2">
          <button onClick={() => setMode("camera")} className={cn("flex flex-1 items-center justify-center gap-2 rounded-2xl border py-3 text-sm font-bold", mode === "camera" ? "border-ink-900 bg-ink-900 text-white" : "border-line bg-white text-muted")}>
            <ScanLine className="size-4" /> Scan QR
          </button>
          <button onClick={() => setMode("manual")} className={cn("flex flex-1 items-center justify-center gap-2 rounded-2xl border py-3 text-sm font-bold", mode === "manual" ? "border-ink-900 bg-ink-900 text-white" : "border-line bg-white text-muted")}>
            <Keyboard className="size-4" /> Find student
          </button>
        </div>

        {/* Camera */}
        <div className={cn("relative overflow-hidden rounded-[2rem] bg-ink-950 shadow-pop", !result && "aspect-[4/3]", mode !== "camera" && "hidden")}>
          <video ref={videoRef} playsInline muted className="absolute inset-0 h-full w-full object-cover" />
          <canvas ref={canvasRef} className="hidden" />
          {camState === "on" && !result && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center">
              <div className="relative size-[58%] max-w-80 rounded-3xl border-2 border-white/30">
                {["left-0 top-0 border-l-4 border-t-4 rounded-tl-3xl", "right-0 top-0 border-r-4 border-t-4 rounded-tr-3xl", "bottom-0 left-0 border-b-4 border-l-4 rounded-bl-3xl", "bottom-0 right-0 border-b-4 border-r-4 rounded-br-3xl"].map((c) => (
                  <span key={c} className={cn("absolute size-10 border-saffron-400", c)} />
                ))}
                <span className="absolute inset-x-4 top-1/2 h-0.5 animate-pulse bg-saffron-400/80" />
              </div>
              <p className="absolute bottom-5 rounded-full bg-black/40 px-4 py-1.5 text-xs font-semibold text-white backdrop-blur">Hold the student&apos;s QR inside the frame</p>
            </div>
          )}
          {camState !== "on" && !result && (
            <div className="absolute inset-0 grid place-items-center p-6 text-center text-white">
              <div>
                {camState === "error" ? <CameraOff className="mx-auto size-10 text-rose-300" /> : <Camera className="mx-auto size-10 text-saffron-300" />}
                <p className="mt-3 font-semibold">{camState === "error" ? camError : "Camera is off"}</p>
                <button onClick={startCamera} disabled={camState === "starting"} className="mt-4 inline-flex h-11 items-center gap-2 rounded-xl bg-saffron-400 px-5 text-sm font-bold text-ink-900">
                  {camState === "starting" ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />} {camState === "error" ? "Try again" : "Start camera"}
                </button>
              </div>
            </div>
          )}
          {result && <ResultOverlay result={result} onDismiss={dismiss} onExtra={(id, reason) => submit({ studentId: id, extra: true, extraReason: reason })} busy={busy} />}
        </div>

        {/* Manual */}
        {mode === "manual" && (
          <div className={cn("relative overflow-hidden rounded-[2rem] border border-line bg-white shadow-card", result ? "border-transparent" : "min-h-[26rem] p-4")}>
            {result ? (
              <ResultOverlay result={result} onDismiss={dismiss} onExtra={(id, reason) => submit({ studentId: id, extra: true, extraReason: reason })} busy={busy} />
            ) : (
            <>
            <div className="relative">
              <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-ink-400" />
              <input
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Name, register number or room"
                className="h-14 w-full rounded-2xl border border-line-strong bg-white pl-12 pr-4 text-base focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100"
              />
            </div>
            <p className="mt-2 px-1 text-xs text-muted">Use only when the student&apos;s phone isn&apos;t working. Check their face matches. Manual entries are flagged in reports.</p>
            <ul className="mt-3 divide-y divide-line">
              {found.map((s) => (
                <li key={s.id} className="flex items-center gap-3 py-3">
                  <StudentPhoto id={s.id} name={s.full_name} v={s.photo_v} size="lg" square />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-body">{s.full_name}</p>
                    <p className="text-xs text-muted">
                      {s.reg_no} · {s.room_number ? `Room ${s.room_number}` : "No room"}
                    </p>
                    {s.allergies && (
                      <p className="mt-1 inline-flex max-w-full items-center gap-1 rounded-md bg-rose-50 px-1.5 py-0.5 text-[11px] font-semibold text-rose-700 ring-1 ring-rose-100">
                        <AlertTriangle className="size-3 shrink-0" /> <span className="truncate">Allergies: {s.allergies}</span>
                      </p>
                    )}
                  </div>
                  <button onClick={() => submit({ studentId: s.id })} disabled={busy || !meal} className="h-10 rounded-xl bg-brand-600 px-4 text-sm font-bold text-white disabled:opacity-40">
                    Serve
                  </button>
                </li>
              ))}
            </ul>
            </>
            )}
          </div>
        )}
      </div>

      {/* Recent */}
      <aside className="h-fit rounded-3xl border border-line bg-white shadow-card">
        <div className="border-b border-line px-5 py-4">
          <p className="font-semibold text-body">Recent at this counter</p>
          <p className="text-xs text-muted">{mealName ?? "Choose a meal"}</p>
        </div>
        {log.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted">Scans will appear here.</p>
        ) : (
          <ul className="divide-y divide-line">
            {log.map((l) => {
              const r = l.result;
              const st = "student" in r && r.student ? r.student : null;
              const name = st ? st.full_name : "Unknown";
              return (
                <li key={l.id} className="flex items-center gap-3 px-5 py-2.5">
                  <span className="relative">
                    {st ? <StudentPhoto id={st.id} name={st.full_name} v={st.photo_v} size="sm" /> : <span className="grid size-9 place-items-center rounded-full bg-canvas text-ink-400"><XCircle className="size-4" /></span>}
                    <span className="absolute -bottom-1 -right-1 rounded-full bg-white">
                      {r.status === "served" ? <CheckCircle2 className={cn("size-4", r.servingNo > 1 ? "text-sky-600" : "text-brand-600")} /> : r.status === "not_booked" || r.status === "duplicate" ? <AlertTriangle className="size-4 text-saffron-500" /> : <XCircle className="size-4 text-rose-500" />}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-body">{name}</span>
                  {st?.allergies && <span title={`Allergies: ${st.allergies}`} className="rounded-md bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-rose-700 ring-1 ring-rose-100">Allergy</span>}
                  <span className="text-xs text-muted">{l.at}</span>
                </li>
              );
            })}
          </ul>
        )}
      </aside>
    </div>
  );
}

const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;

function ResultOverlay({ result, onDismiss, onExtra, busy }: { result: ScanResult; onDismiss: () => void; onExtra: (id: number, reason: string) => void; busy: boolean }) {
  const s = "student" in result ? result.student : undefined;
  // Not shown on rejected scans: no food goes out, and the reason must stay the focus
  const allergies = result.status !== "rejected" ? s?.allergies : null;
  const tone =
    result.status === "served"
      ? result.servingNo > 1
        ? "bg-sky-600"
        : "bg-brand-600"
      : result.status === "not_booked" || result.status === "duplicate"
        ? "bg-saffron-500"
        : "bg-rose-600";
  const title =
    result.status === "served"
      ? result.servingNo > 1
        ? "Served again"
        : result.planned
          ? "Served"
          : "Served as extra"
      : result.status === "duplicate"
        ? "Just served"
        : result.status === "not_booked"
          ? "Not booked"
          : "Not accepted";
  const detail =
    result.status === "served"
      ? result.servingNo > 1
        ? `${ordinal(result.servingNo)} serving of ${result.meal} · ${result.servedAt.slice(11, 16)}`
        : `${result.meal} · ${result.servedAt.slice(11, 16)}`
      : result.status === "duplicate"
        ? `${result.meal} was served at ${result.servedAt.slice(11, 16)}. For another serving, scan again after a minute.`
        : result.status === "not_booked"
          ? result.reason
          : result.message;

  return (
    // In the page flow (not laid over a fixed-size box), so the box grows to show everything
    <div className={cn("relative z-10 w-full animate-fade-up text-white", tone)}>
      <div className="flex min-h-[30rem] flex-col items-center justify-center px-6 py-6 text-center">
      <div className="flex items-center gap-2.5">
        {result.status === "served" ? <CheckCircle2 className="size-9" /> : result.status === "not_booked" || result.status === "duplicate" ? <AlertTriangle className="size-9" /> : <XCircle className="size-9" />}
        <p className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">{title}</p>
      </div>
      {s && (
        <div className="mt-4 flex flex-col items-center">
          {/* Photo so the counter can check the face matches */}
          <div className="relative">
            <StudentPhoto id={s.id} name={s.full_name} v={s.photo_v} size="hero" square className="shadow-2xl ring-[6px] ring-white/90" />
            <span className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-ink-900 shadow">
              {s.food_preference === "veg" ? "VEG" : "NON-VEG"}
            </span>
          </div>
          <p className="mt-4 text-2xl font-bold leading-tight">{s.full_name}</p>
          <p className="text-sm opacity-90">
            {s.reg_no} · {s.room_number ? `${s.block_code} ${s.room_number}` : "No room"}
          </p>
          <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-black/20 px-3 py-1 text-xs font-semibold">
            <UserRoundSearch className="size-3.5" /> {s.photo_v ? "Check the face matches the photo" : "No photo on file: check their ID card"}
          </p>
        </div>
      )}
      {allergies && (
        <div role="alert" className="mt-4 flex w-full max-w-sm items-start gap-3 rounded-2xl bg-white px-4 py-3 text-left text-rose-700 shadow-lg ring-2 ring-rose-300">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-rose-600 text-white">
            <AlertTriangle className="size-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-rose-500">Allergy warning</p>
            <p className="break-words text-base font-bold leading-snug text-rose-800">Allergies: {allergies}</p>
          </div>
        </div>
      )}
      <p className="mt-3 max-w-sm text-sm font-medium opacity-95">{detail}</p>
      {result.status === "served" && result.outsideTime && (
        <p className="mt-2 inline-flex max-w-sm items-center gap-1.5 rounded-full bg-black/25 px-3 py-1 text-xs font-semibold">
          <AlertTriangle className="size-3.5 shrink-0" /> Outside serving time: {result.outsideTime}
        </p>
      )}
      {result.status === "not_booked" && s && (
        <div className="mt-4 w-full max-w-sm">
          <p className="text-xs font-bold uppercase tracking-wider opacity-90">Serve anyway? Choose why</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {Object.entries(EXTRA_REASONS).map(([key, label]) => (
              <button key={key} onClick={() => onExtra(s.id, key)} disabled={busy} className="min-h-11 rounded-xl bg-white px-3 py-2 text-sm font-bold leading-tight text-ink-900 transition active:scale-95 disabled:opacity-60">
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
      {(result.status !== "served" || allergies) && (
        <div className="mt-4 flex gap-2">
          <button onClick={onDismiss} className="inline-flex h-11 items-center gap-2 rounded-xl bg-black/20 px-5 text-sm font-bold">
            <RotateCcw className="size-4" /> Next student
          </button>
        </div>
      )}
      </div>
    </div>
  );
}

/** "14:05" -> "2:05 PM" */
function fmt12(hhmm: string) {
  const [h, m] = hhmm.slice(0, 5).split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
