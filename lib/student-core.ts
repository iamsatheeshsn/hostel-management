import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { execute, isDuplicate, queryOne, transaction } from "./db";
import { audit } from "./audit";
import { isValidMaster } from "./masters";
import { str, type FormState } from "./utils";

const mobile = z.string().regex(/^[6-9]\d{9}$/, "Enter a 10-digit mobile number");
const optionalMobile = z.union([z.literal(""), mobile]);
const optionalEmail = z.union([z.literal(""), z.string().email("Enter a valid email")]);

export const studentSchema = z.object({
  full_name: z.string().min(2, "Enter the student's full name").max(120),
  reg_no: z.string().min(2, "Enter the register / roll number").max(30),
  gender: z.enum(["male", "female", "other"], { message: "Choose a gender" }),
  dob: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]),
  course: z.string().max(80),
  department: z.string().max(80),
  year_of_study: z.union([z.literal(""), z.coerce.number().int().min(1).max(6)]),
  mobile,
  email: z.string().email("Enter a valid email"),
  address: z.string().max(500),
  blood_group: z.string().max(5),
  food_preference: z.enum(["veg", "non_veg"]),
  allergies: z.string().max(255),
  joined_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the joining date"),
  parent_name: z.string().min(2, "Enter the parent / guardian name").max(120),
  parent_relation: z.enum(["father", "mother", "guardian"]),
  parent_mobile: mobile,
  parent_whatsapp: optionalMobile,
  parent_email: optionalEmail,
});

export const STUDENT_FIELDS = Object.keys(studentSchema.shape) as (keyof z.infer<typeof studentSchema>)[];

export function parseStudentForm(form: FormData) {
  const raw = Object.fromEntries(STUDENT_FIELDS.map((f) => [f, str(form, f)]));
  raw.email = raw.email.toLowerCase();
  raw.parent_email = raw.parent_email.toLowerCase();
  return { raw, result: studentSchema.safeParse(raw) };
}

export function zodErrors(err: z.ZodError) {
  const errors: Record<string, string> = {};
  for (const issue of err.issues) {
    const k = String(issue.path[0]);
    if (!errors[k]) errors[k] = issue.message;
  }
  return errors;
}

export function duplicateMessage(err: unknown): FormState {
  if (isDuplicate(err, "uq_students_reg")) return { errors: { reg_no: "This register number is already used." } };
  if (isDuplicate(err, "uq_students_mobile") || isDuplicate(err, "uq_users_mobile")) return { errors: { mobile: "This mobile number is already registered." } };
  if (isDuplicate(err, "uq_students_email") || isDuplicate(err, "uq_users_email")) return { errors: { email: "This email is already registered." } };
  return null;
}

export const tempPassword = () => crypto.randomBytes(6).toString("base64url");


export type StudentInput = z.infer<typeof studentSchema>;

/** Creates the student, their login, and links (or creates) the parent and parent login. Returns the student id. */
export async function insertStudent(d: StudentInput, byUser: number): Promise<number> {
  let studentId = 0;
  studentId = await transaction(async (conn) => {
      const user = await execute(
        "INSERT INTO users (name, email, mobile, password_hash, role, must_change_password) VALUES (?, ?, ?, ?, 'student', 1)",
        [d.full_name, d.email, d.mobile, await bcrypt.hash(tempPassword(), 10)],
        conn
      );
      const s = await execute(
        `INSERT INTO students (user_id, reg_no, full_name, gender, dob, course, department, year_of_study, mobile, email, address,
           blood_group, food_preference, allergies, joined_on, qr_salt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [user.insertId, d.reg_no, d.full_name, d.gender, d.dob || null, d.course || null, d.department || null,
          d.year_of_study === "" ? null : d.year_of_study, d.mobile, d.email, d.address || null, d.blood_group || null,
          d.food_preference, d.allergies || null, d.joined_on, crypto.randomBytes(16).toString("hex")],
        conn
      );

      // Reuse an existing parent (sibling already in the hostel) by mobile number
      let parent = await queryOne<{ id: number; user_id: number | null }>("SELECT id, user_id FROM parents WHERE mobile = ?", [d.parent_mobile], conn);
      if (!parent) {
        const existingUser = await queryOne<{ id: number; role: string }>("SELECT id, role FROM users WHERE mobile = ? OR (? <> '' AND email = ?)", [d.parent_mobile, d.parent_email, d.parent_email], conn);
        let parentUserId: number | null = null;
        if (!existingUser) {
          const pu = await execute(
            "INSERT INTO users (name, email, mobile, password_hash, role, must_change_password) VALUES (?, ?, ?, ?, 'parent', 1)",
            [d.parent_name, d.parent_email || null, d.parent_mobile, await bcrypt.hash(tempPassword(), 10)],
            conn
          );
          parentUserId = pu.insertId;
        } else if (existingUser.role === "parent") {
          parentUserId = existingUser.id;
        }
        const p = await execute(
          "INSERT INTO parents (user_id, name, relation, mobile, whatsapp, email) VALUES (?, ?, ?, ?, ?, ?)",
          [parentUserId, d.parent_name, d.parent_relation, d.parent_mobile, d.parent_whatsapp || d.parent_mobile, d.parent_email || null],
          conn
        );
        parent = { id: p.insertId, user_id: parentUserId };
      } else if (parent.user_id) {
        await execute("UPDATE users SET status = 'active' WHERE id = ?", [parent.user_id], conn);
      }
      await execute("INSERT INTO student_parents (student_id, parent_id, is_primary) VALUES (?, ?, 1)", [s.insertId, parent.id], conn);
      await audit(byUser, "create", "student", s.insertId, { reg_no: d.reg_no, name: d.full_name }, conn);
      return s.insertId;
    });
  return studentId;
}

/** Course and department must come from Masters (an unchanged existing value is kept on edit). */
export async function checkStudentMasters(d: { course: string; department: string }, current?: { course: string | null; department: string | null } | null) {
  const errors: Record<string, string> = {};
  if (d.course && d.course !== current?.course && !(await isValidMaster("course", d.course))) errors.course = "Choose a course from Masters > Courses.";
  if (d.department && d.department !== current?.department && !(await isValidMaster("department", d.department))) errors.department = "Choose a department from Masters > Departments.";
  return errors;
}
