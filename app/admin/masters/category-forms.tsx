"use client";

import { useActionState, useState } from "react";
import { Plus, Settings2, Trash2 } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { Button, buttonClass } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm";
import { ErrorText, Field, FormAlert, Input, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { createCategoryAction, deleteCategoryAction, updateCategoryAction } from "./actions";

type Cat = { type: string; title: string; singular: string; description: string; group: string; isSystem: boolean; showOnStudent: boolean; isRequired: boolean; isActive: boolean };

function CategoryFields({ cat, groups, state }: { cat?: Partial<Cat>; groups: string[]; state: { values?: Record<string, string> } | null }) {
  const v = (k: string, d = "") => state?.values?.[k] ?? d;
  const [show, setShow] = useState(!!cat?.showOnStudent);
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="List name" htmlFor="cat-title" hint="Shown as the heading, e.g. Scholarship types">
          <Input id="cat-title" name="title" defaultValue={v("title", cat?.title)} placeholder="e.g. Scholarship types" required />
        </Field>
        <Field label="One item is called" htmlFor="cat-singular" hint='Used in buttons, e.g. "Add scholarship type"'>
          <Input id="cat-singular" name="singular" defaultValue={v("singular", cat?.singular)} placeholder="e.g. scholarship type" required />
        </Field>
      </div>
      <Field label="Group" htmlFor="cat-group" hint="Pick an existing group or type a new one">
        <Input id="cat-group" name="group" list="master-groups" defaultValue={v("group", cat?.group ?? "Students")} />
        <datalist id="master-groups">
          {groups.map((g) => (
            <option key={g} value={g} />
          ))}
        </datalist>
      </Field>
      <Field label="Description" htmlFor="cat-desc">
        <Textarea id="cat-desc" name="description" rows={2} defaultValue={v("description", cat?.description)} placeholder="What this list is for" />
      </Field>
      <div className="space-y-2 rounded-2xl border border-line p-4">
        <label className="flex cursor-pointer items-start gap-3 text-sm">
          <input type="checkbox" name="show_on_student" checked={show} onChange={(e) => setShow(e.target.checked)} className="mt-0.5 size-4 accent-brand-600" />
          <span>
            <span className="block font-semibold text-body">Show on the student form</span>
            <span className="block text-xs text-muted">Adds a drop-down with this list under &quot;More details&quot; when adding or editing a student, and shows the choice on the student&apos;s profile.</span>
          </span>
        </label>
        {show && (
          <label className="ml-7 flex cursor-pointer items-center gap-3 text-sm">
            <input type="checkbox" name="is_required" defaultChecked={!!cat?.isRequired} className="size-4 accent-brand-600" />
            Must be filled in for every student
          </label>
        )}
      </div>
    </>
  );
}

export function NewCategoryButton({ groups }: { groups: string[] }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState(createCategoryAction, null);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus className="size-4" /> New master list
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="New master list" description="Create a list of choices, then add its values on the next screen.">
        <form action={action} className="space-y-4">
          <FormAlert state={state} />
          <CategoryFields groups={groups} state={state} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <SubmitButton pendingText="Creating…">Create list</SubmitButton>
          </div>
        </form>
      </Dialog>
    </>
  );
}

export function CategorySettings({ cat, groups, canEdit = true, canDelete = true }: { cat: Cat; groups: string[]; canEdit?: boolean; canDelete?: boolean }) {
  const [state, action] = useActionState(updateCategoryAction, null);
  const [delState, delAction] = useActionState(deleteCategoryAction, null);
  return (
    <div className="space-y-4 p-5">
      {canEdit && <form action={action} className="space-y-4">
        <input type="hidden" name="code" value={cat.type} />
        <FormAlert state={state} />
        {cat.isSystem ? (
          <>
            <Field label="Description" htmlFor="cat-desc">
              <Textarea id="cat-desc" name="description" rows={2} defaultValue={cat.description} />
            </Field>
            <p className="text-xs text-muted">This is a built-in list used by the app, so its name can&apos;t change and it can&apos;t be deleted. You can still add, rename and switch off its values.</p>
          </>
        ) : (
          <>
            <CategoryFields cat={cat} groups={groups} state={null} />
            <label className="flex cursor-pointer items-center gap-3 text-sm">
              <input type="checkbox" name="is_active" defaultChecked={cat.isActive} className="size-4 accent-brand-600" />
              List is in use (untick to hide it from forms without deleting anything)
            </label>
          </>
        )}
        <div className="flex justify-end">
          <SubmitButton variant="secondary" pendingText="Saving…">
            <Settings2 className="size-4" /> Save list settings
          </SubmitButton>
        </div>
      </form>}
      {!canEdit && <p className="text-sm text-muted">{cat.description || "No description."}</p>}
      {!cat.isSystem && canDelete && (
        <div className="border-t border-line pt-4">
          {delState?.message && <ErrorText className="mb-2">{delState.message}</ErrorText>}
          <ConfirmButton
            action={delAction}
            fields={{ code: cat.type }}
            title={`Delete the "${cat.title}" list?`}
            message="The list and all its values will be removed, and it disappears from the student form, import and reports. This can't be undone."
            confirmLabel="Delete list"
            className={buttonClass("ghost", "sm", "text-rose-600 hover:bg-rose-50")}
          >
            <Trash2 className="size-3.5" /> Delete this list
          </ConfirmButton>
        </div>
      )}
    </div>
  );
}
