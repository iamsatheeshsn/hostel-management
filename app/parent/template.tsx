/** Each parent app screen slides in gently when you switch tabs, like a phone app. */
export default function ParentTemplate({ children }: { children: React.ReactNode }) {
  return <div className="animate-screen-in">{children}</div>;
}
