let installed = false;

type ValidatableControl = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

function isValidatableControl(node: unknown): node is ValidatableControl {
  return (
    node instanceof HTMLInputElement ||
    node instanceof HTMLSelectElement ||
    node instanceof HTMLTextAreaElement
  );
}

function cleanLabelText(raw: string | null | undefined): string {
  return String(raw || '')
    .replace(/\*/g, '')
    .replace(/[:\s]+$/, '')
    .trim();
}

export function resolveFieldLabel(el: ValidatableControl): string {
  const explicit = cleanLabelText(el.getAttribute('data-label') || el.getAttribute('aria-label'));
  if (explicit) return explicit;

  if (el.id) {
    const forLabel = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
    const text = cleanLabelText(forLabel?.textContent);
    if (text) return text;
  }

  const wrappingLabel = el.closest('label');
  if (wrappingLabel) {
    const clone = wrappingLabel.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('input,select,textarea,button').forEach((n) => n.remove());
    const text = cleanLabelText(clone.textContent);
    if (text) return text;
  }

  const fieldWrap = el.closest('.form-group, div, td, fieldset');
  const siblingLabel = fieldWrap?.querySelector('label, .form-label');
  const siblingText = cleanLabelText(siblingLabel?.textContent);
  if (siblingText && siblingText.length <= 60) return siblingText;

  const placeholder = cleanLabelText(el.getAttribute('placeholder'));
  if (placeholder && placeholder.length <= 50) return placeholder;

  const name = cleanLabelText(el.getAttribute('name'));
  if (name) {
    return name
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/[_-]+/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());
  }

  return 'This field';
}

export function describeControlError(el: ValidatableControl): string {
  const label = resolveFieldLabel(el);
  const v = el.validity;
  if (v.valueMissing) return `${label} is required.`;
  if (v.typeMismatch) {
    if (el instanceof HTMLInputElement && el.type === 'email') {
      return `${label} must be a valid email address.`;
    }
    if (el instanceof HTMLInputElement && el.type === 'url') {
      return `${label} must be a valid URL.`;
    }
    return `${label} has an invalid format.`;
  }
  if (v.tooShort) {
    return `${label} must be at least ${el.getAttribute('minlength') || ''} characters.`.trim();
  }
  if (v.tooLong) {
    return `${label} must be at most ${el.getAttribute('maxlength') || ''} characters.`.trim();
  }
  if (v.rangeUnderflow) {
    return `${label} must be at least ${el.getAttribute('min') || ''}.`.trim();
  }
  if (v.rangeOverflow) {
    return `${label} must be at most ${el.getAttribute('max') || ''}.`.trim();
  }
  if (v.patternMismatch) {
    return el.title ? `${label}: ${el.title}` : `${label} format is invalid.`;
  }
  return el.validationMessage ? `${label}: ${el.validationMessage}` : `${label} is invalid.`;
}

function highlightInvalidControl(el: HTMLElement): void {
  if (!el.dataset.vitlojasInvalidHighlighted) {
    el.dataset.vitlojasInvalidHighlighted = '1';
    el.dataset.vitlojasPrevOutline = el.style.outline || '';
    el.style.outline = '2px solid #dc2626';
    const clearHighlight = () => {
      if (el.dataset.vitlojasInvalidHighlighted) {
        el.style.outline = el.dataset.vitlojasPrevOutline || '';
        delete el.dataset.vitlojasInvalidHighlighted;
        delete el.dataset.vitlojasPrevOutline;
      }
      el.removeEventListener('input', clearHighlight);
      el.removeEventListener('change', clearHighlight);
    };
    el.addEventListener('input', clearHighlight);
    el.addEventListener('change', clearHighlight);
  }
}

export function showValidationAlert(issues: string[], focusEl?: HTMLElement | null): boolean {
  if (issues.length === 0) return false;
  if (focusEl) {
    highlightInvalidControl(focusEl);
    try {
      focusEl.focus();
    } catch {
      // Ignore focus errors on hidden/custom widgets
    }
  }
  window.alert(`Please check the form before submitting:\n\n• ${issues.join('\n• ')}`);
  return true;
}

export function installFormValidationAlerts(): void {
  if (installed || typeof document === 'undefined') return;
  installed = true;

  const alertedFormsInTick = new WeakSet<HTMLFormElement>();

  document.addEventListener(
    'invalid',
    (event) => {
      const target = event.target;
      if (!isValidatableControl(target)) return;
      const form = target.form;
      if (!form || form.hasAttribute('data-no-global-alert')) return;

      // Suppress tiny clipped browser popup inside scrollable modals and show consolidated alert
      event.preventDefault();

      if (alertedFormsInTick.has(form)) return;
      alertedFormsInTick.add(form);

      queueMicrotask(() => {
        alertedFormsInTick.delete(form);
        const issues: string[] = [];
        let firstInvalid: ValidatableControl | null = null;

        for (const node of Array.from(form.elements)) {
          if (!isValidatableControl(node) || !node.willValidate) continue;
          if (!node.validity.valid) {
            if (!firstInvalid) firstInvalid = node;
            highlightInvalidControl(node);
            issues.push(describeControlError(node));
          }
        }

        if (issues.length > 0) {
          showValidationAlert(issues, firstInvalid);
        }
      });
    },
    true
  );

  document.addEventListener(
    'submit',
    (event) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement) || form.noValidate || form.hasAttribute('data-no-global-alert')) {
        return;
      }

      const blankIssues: string[] = [];
      let firstBlank: ValidatableControl | null = null;

      for (const node of Array.from(form.elements)) {
        if (!isValidatableControl(node) || node.disabled || !node.hasAttribute('required')) continue;
        if (node instanceof HTMLInputElement && (node.type === 'file' || node.type === 'checkbox' || node.type === 'radio')) {
          continue;
        }
        if (node.value.length > 0 && node.value.trim().length === 0) {
          if (!firstBlank) firstBlank = node;
          highlightInvalidControl(node);
          blankIssues.push(`${resolveFieldLabel(node)} cannot be blank spaces.`);
        }
      }

      if (blankIssues.length > 0) {
        event.preventDefault();
        event.stopPropagation();
        showValidationAlert(blankIssues, firstBlank);
      }
    },
    true
  );
}
