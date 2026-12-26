/**
 * Focuses the first invalid form field inside a form or container without triggering native alerts.
 */
export function focusFirstInvalidField(container: HTMLElement | null, fieldOrder?: string[]): void {
  if (!container) return;

  if (fieldOrder && fieldOrder.length > 0) {
    for (const name of fieldOrder) {
      const target = container.querySelector<HTMLElement>(`[name="${name}"], #${name}`);
      if (target) {
        target.focus();
        return;
      }
    }
  }

  const invalid = container.querySelector<HTMLElement>('[aria-invalid="true"], :invalid');
  invalid?.focus();
}
