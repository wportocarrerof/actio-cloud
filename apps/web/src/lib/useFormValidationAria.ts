import { useEffect, type RefObject } from 'react';

/**
 * Sincroniza aria-invalid y aria-describedby con el estado nativo :user-invalid
 * para que lectores de pantalla reciban el error solo tras interacción o intento de envío.
 */
export function useFormValidationAria(
  formRef: RefObject<HTMLFormElement | null>,
  active: boolean,
): void {
  useEffect(() => {
    const form = formRef.current;
    if (!form || !active) return;

    const linkError = (el: HTMLElement, shown: boolean) => {
      const errorId = el.dataset.error;
      if (!errorId) return;
      const existingIds = (el.getAttribute('aria-describedby') ?? '')
        .split(/\s+/)
        .filter((id) => id && id !== errorId);
      if (shown) existingIds.push(errorId);
      if (existingIds.length > 0) {
        el.setAttribute('aria-describedby', existingIds.join(' '));
      } else {
        el.removeAttribute('aria-describedby');
      }
    };

    const syncField = (target: EventTarget | null) => {
      if (
        !(
          target instanceof HTMLInputElement ||
          target instanceof HTMLSelectElement ||
          target instanceof HTMLTextAreaElement
        )
      ) {
        return;
      }
      const isInvalid = target.matches(':user-invalid');
      target.setAttribute('aria-invalid', isInvalid ? 'true' : 'false');
      linkError(target, isInvalid);
    };

    const controls = form.querySelectorAll<HTMLElement>('input, select, textarea');
    controls.forEach((el) => {
      el.setAttribute('aria-invalid', 'false');
      linkError(el, false);
    });

    const onBlur = (e: Event) => syncField(e.target);
    const onInput = (e: Event) => syncField(e.target);
    const onChange = (e: Event) => syncField(e.target);
    const onInvalid = (e: Event) => syncField(e.target);

    form.addEventListener('blur', onBlur, true);
    form.addEventListener('input', onInput);
    form.addEventListener('change', onChange, true);
    form.addEventListener('invalid', onInvalid, true);

    return () => {
      form.removeEventListener('blur', onBlur, true);
      form.removeEventListener('input', onInput);
      form.removeEventListener('change', onChange, true);
      form.removeEventListener('invalid', onInvalid, true);
    };
  }, [formRef, active]);
}
