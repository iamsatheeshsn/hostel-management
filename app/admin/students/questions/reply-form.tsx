"use client";

import { useActionState } from "react";
import { Send } from "lucide-react";
import { FormAlert, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { replyQuestionAction } from "./actions";

/** Reply box under a parent's question. */
export function ReplyForm({ id, existing }: { id: number; existing?: string | null }) {
  const [state, action] = useActionState(replyQuestionAction, null);
  return (
    <form action={action} className="space-y-2.5">
      <input type="hidden" name="id" value={id} />
      <FormAlert state={state} />
      <Textarea name="reply" rows={3} defaultValue={existing ?? ""} placeholder="Write a reply to the parent…" invalid={!!state?.errors?.reply} />
      {state?.errors?.reply && <p className="text-xs font-medium text-rose-600">{state.errors.reply}</p>}
      <div className="flex justify-end">
        <SubmitButton pendingText="Sending…" size="sm">
          <Send className="size-3.5" /> {existing ? "Update reply" : "Send reply"}
        </SubmitButton>
      </div>
    </form>
  );
}
