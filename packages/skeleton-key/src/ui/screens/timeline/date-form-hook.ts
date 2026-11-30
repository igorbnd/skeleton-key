// Extension point for task 10.2. The Timeline's "Add a date" action calls the function this returns.
// 10.2 replaces the body so that it opens the date form; until then the action has no effect.
export function useOpenDateForm(): () => void {
  return () => undefined;
}
