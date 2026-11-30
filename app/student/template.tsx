/** Each student screen slides in gently when you switch tabs, like a phone app. */
export default function StudentTemplate({ children }: { children: React.ReactNode }) {
  return <div className="animate-screen-in">{children}</div>;
}
