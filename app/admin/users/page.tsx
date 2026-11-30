import type { Metadata } from "next";
import { query } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { formatDate } from "@/lib/utils";
import { ConfirmButton } from "@/components/ui/confirm";
import { Card } from "@/components/ui/card";
import { PageHeader, Table, Td, Th } from "@/components/ui/misc";
import { UserPhoto } from "@/components/student-photo";
import { UserPhotoButton } from "@/components/photo-forms";
import { USER_PHOTO_V } from "@/lib/user-photo";
import { Badge, ROLE_LABEL } from "@/components/ui/badge";
import { Button, buttonClass } from "@/components/ui/button";
import { NewStaffButton, ResetPasswordButton } from "./user-forms";
import { toggleUserAction } from "./actions";
import { paginate } from "@/lib/paging";
import { Pagination } from "@/components/ui/pagination";

export const metadata: Metadata = { title: "Staff & users" };

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const session = await requireRole("admin");
  const [paged, counts] = await Promise.all([
    paginate<{ photo_v: number | null; id: number; name: string; email: string | null; mobile: string | null; role: string; status: string; last_login_at: string | null; blocks: string | null }>(
      `SELECT u.id, u.name, u.email, u.mobile, u.role, u.status, u.last_login_at, ${USER_PHOTO_V("u")} AS photo_v,
              (SELECT GROUP_CONCAT(b.code ORDER BY b.code SEPARATOR ', ') FROM blocks b WHERE b.warden_user_id = u.id) AS blocks
         FROM users u WHERE u.role IN ('admin','warden','canteen','staff','asset')
        ORDER BY FIELD(u.role,'admin','warden','canteen','staff','asset'), u.name`,
      [],
      (await searchParams).page
    ),
    query<{ role: string; n: number }>("SELECT role, COUNT(*) AS n FROM users WHERE status = 'active' GROUP BY role"),
  ]);
  const staff = paged.rows;
  const count = Object.fromEntries(counts.map((c) => [c.role, c.n]));

  return (
    <>
      <PageHeader title="Staff & users" description="Accounts for the people who run the hostel. Student and parent logins are created with each student." actions={<NewStaffButton />} />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
        {(["admin", "warden", "canteen", "staff", "asset", "student", "parent"] as const).map((r) => (
          <Card key={r} className="px-4 py-3.5">
            <p className="text-xs font-semibold text-muted">{ROLE_LABEL[r].label}s</p>
            <p className="num mt-1 text-2xl font-semibold text-ink-900">{count[r] ?? 0}</p>
          </Card>
        ))}
      </div>

      <Card className="overflow-hidden">
        <Table>
          <thead>
            <tr>
              <Th>Name</Th>
              <Th>Role</Th>
              <Th>Contact</Th>
              <Th>Last sign-in</Th>
              <Th>Status</Th>
              <Th className="text-right">Actions</Th>
            </tr>
          </thead>
          <tbody>
            {staff.map((u) => (
              <tr key={u.id} className="hover:bg-canvas/60">
                <Td>
                  <div className="flex items-center gap-3">
                    <UserPhoto id={u.id} name={u.name} v={u.photo_v} />
                    <div>
                      <p className="whitespace-nowrap font-semibold text-body">
                        {u.name} {u.id === session.uid && <span className="text-xs font-medium text-muted">(you)</span>}
                      </p>
                      {u.blocks && <p className="text-xs text-muted">Block {u.blocks}</p>}
                    </div>
                  </div>
                </Td>
                <Td>
                  <Badge tone={ROLE_LABEL[u.role].tone}>{ROLE_LABEL[u.role].label}</Badge>
                </Td>
                <Td>
                  <p className="text-body">{u.email}</p>
                  <p className="text-xs text-muted">{u.mobile ?? "—"}</p>
                </Td>
                <Td className="whitespace-nowrap text-muted">{u.last_login_at ? formatDate(u.last_login_at, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "Never"}</Td>
                <Td>
                  <Badge tone={u.status === "active" ? "green" : "slate"} dot>
                    {u.status === "active" ? "Active" : "Inactive"}
                  </Badge>
                </Td>
                <Td className="text-right">
                  <div className="flex justify-end gap-1">
                    <UserPhotoButton userId={u.id} name={u.name} v={u.photo_v} />
                    <ResetPasswordButton id={u.id} name={u.name} />
                    {u.id !== session.uid && (
                      u.status === "active" ? (
                        <ConfirmButton
                          action={toggleUserAction}
                          fields={{ id: u.id }}
                          tone="warning"
                          title={`Deactivate ${u.name}?`}
                          message="They will not be able to sign in until you activate the account again. Nothing is deleted."
                          confirmLabel="Deactivate"
                          className={buttonClass("ghost", "sm", "text-rose-600 hover:bg-rose-50")}
                        >
                          Deactivate
                        </ConfirmButton>
                      ) : (
                        <form action={toggleUserAction}>
                          <input type="hidden" name="id" value={u.id} />
                          <Button variant="ghost" size="sm" className="text-brand-700">
                            Activate
                          </Button>
                        </form>
                      )
                    )}
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
        <Pagination {...paged} path="/admin/users" noun={["staff account", "staff accounts"]} />
      </Card>
    </>
  );
}
