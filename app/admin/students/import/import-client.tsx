"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Upload } from "lucide-react";
import { Card } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/submit-button";
import { FormAlert } from "@/components/ui/form";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { previewImportAction, runImportAction } from "./actions";

export function ImportClient() {
  const [preview, previewAction] = useActionState(previewImportAction, null);
  const [result, importAction] = useActionState(runImportAction, null);
  const [fileName, setFileName] = useState("");
  const rows = preview?.rows ?? [];
  const valid = rows.filter((r) => !r.errors.length);
  const bad = rows.length - valid.length;

  if (result?.imported !== undefined) {
    return (
      <Card className="p-8 text-center">
        <CheckCircle2 className="mx-auto size-12 text-brand-600" />
        <p className="mt-3 font-display text-2xl font-semibold text-ink-900">{result.imported} students imported</p>
        <p className="mt-1 text-sm text-muted">Student and parent logins were created. Next, allocate rooms from the Students list (Without room tab).</p>
        {!!result.failed?.length && (
          <div className="mx-auto mt-5 max-w-md rounded-2xl bg-rose-50 p-4 text-left text-sm text-rose-800">
            <p className="font-semibold">{result.failed.length} rows were not imported:</p>
            <ul className="mt-1 list-disc pl-5">
              {result.failed.slice(0, 10).map((f) => (
                <li key={f.row}>
                  Row {f.row}: {f.message}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="mt-6 flex justify-center gap-2">
          <Link href="/admin/students?tab=unallocated" className={buttonClass("primary")}>
            Allocate rooms
          </Link>
          <Link href="/admin/students/import" className={buttonClass("secondary")} onClick={() => location.reload()}>
            Import another file
          </Link>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-muted">Step 1</p>
          <p className="mt-1 font-semibold text-body">Download the template</p>
          <p className="mt-1 text-sm text-muted">One student per row, with parent details. The second sheet explains each column.</p>
          <a href="/api/students/template" className={buttonClass("secondary", "md", "mt-4")}>
            <FileSpreadsheet className="size-4" /> Download template (.xlsx)
          </a>
        </Card>
        <Card className="p-5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-muted">Step 2</p>
          <p className="mt-1 font-semibold text-body">Upload the filled file</p>
          <form action={previewAction} className="mt-4 flex flex-wrap items-center gap-3">
            <label className={cn(buttonClass("secondary"), "cursor-pointer")}>
              <Upload className="size-4" /> {fileName || "Choose file"}
              <input type="file" name="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" onChange={(e) => setFileName(e.target.files?.[0]?.name ?? "")} />
            </label>
            <SubmitButton pendingText="Checking…" disabled={!fileName}>
              Check file
            </SubmitButton>
          </form>
          {preview?.error && <FormAlert state={{ message: preview.error }} className="mt-3" />}
        </Card>
      </div>

      {rows.length > 0 && (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <p className="font-semibold text-body">Step 3 · Check and import</p>
              <p className="text-sm text-muted">
                <b className="text-brand-700">{valid.length} ready</b>
                {bad > 0 && (
                  <>
                    {" · "}
                    <b className="text-rose-600">{bad} with problems</b> (fix them in the file and upload again, or import the rest now)
                  </>
                )}
              </p>
            </div>
            <form action={importAction}>
              <input type="hidden" name="rows" value={JSON.stringify(valid)} />
              <SubmitButton disabled={!valid.length} pendingText="Importing…">
                Import {valid.length} student{valid.length === 1 ? "" : "s"}
              </SubmitButton>
            </form>
          </div>
          <div className="max-h-[520px] overflow-auto">
            <table className="w-full text-left text-[13px]">
              <thead className="sticky top-0">
                <tr>
                  {["Row", "Name", "Reg. no", "Mobile", "Email", "Parent", "Check"].map((h) => (
                    <th key={h} className="border-b border-line bg-canvas px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-muted">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.row} className={r.errors.length ? "bg-rose-50/60" : ""}>
                    <td className="border-b border-line px-4 py-2 text-muted">{r.row}</td>
                    <td className="border-b border-line px-4 py-2 font-semibold text-body">{r.data.full_name || "—"}</td>
                    <td className="border-b border-line px-4 py-2">{r.data.reg_no}</td>
                    <td className="border-b border-line px-4 py-2 tabular-nums">{r.data.mobile}</td>
                    <td className="border-b border-line px-4 py-2">{r.data.email}</td>
                    <td className="border-b border-line px-4 py-2">
                      {r.data.parent_name}
                      <span className="block text-xs text-muted">{r.data.parent_mobile}</span>
                    </td>
                    <td className="border-b border-line px-4 py-2">
                      {r.errors.length ? (
                        <ul className="space-y-0.5 text-xs text-rose-700">
                          {r.errors.map((e) => (
                            <li key={e} className="flex gap-1">
                              <AlertTriangle className="mt-0.5 size-3 shrink-0" /> {e}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700">
                          <CheckCircle2 className="size-3.5" /> Ready
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
