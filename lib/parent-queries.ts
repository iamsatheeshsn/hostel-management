// PP-08: questions parents send to the hostel office.

export const QUERY_TOPICS: Record<string, string> = {
  general: "General",
  fees: "Fees & payments",
  leave: "Leave & travel",
  food: "Food & meals",
  room: "Room & facilities",
  health: "Health & safety",
  other: "Something else",
};

export type ParentQuery = {
  id: number;
  parent_user_id: number;
  parent_name: string;
  student_id: number | null;
  student_name: string | null;
  room_number: string | null;
  topic: string;
  message: string;
  status: "open" | "answered" | "closed";
  reply: string | null;
  replied_by_name: string | null;
  replied_at: string | null;
  created_at: string;
};

/** Base SELECT for questions with the parent, child and replier names. */
export const QUERY_SELECT = `
  SELECT q.id, q.parent_user_id, u.name AS parent_name, q.student_id, s.full_name AS student_name, r.room_number,
         q.topic, q.message, q.status, q.reply, rb.name AS replied_by_name, q.replied_at, q.created_at
    FROM parent_queries q
    JOIN users u ON u.id = q.parent_user_id
    LEFT JOIN students s ON s.id = q.student_id
    LEFT JOIN room_allocations ra ON ra.student_id = s.id AND ra.end_date IS NULL
    LEFT JOIN rooms r ON r.id = ra.room_id
    LEFT JOIN users rb ON rb.id = q.replied_by`;
