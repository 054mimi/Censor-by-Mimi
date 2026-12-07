/* Censor by Mimi source guide: Shared application layout and navigation component used by routed dashboard pages. */
/** Reusable dashboard component Copyright; composes shared state/services with the dashboard UI for its feature area. */
export function Copyright() {
  const currentYear = new Date().getFullYear();
  return <span>© {currentYear} Censor by Mimi. All rights reserved.</span>;
}
