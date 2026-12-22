import { useId, cloneElement } from 'react';

// A form field: label on top, input in the middle, hint or error below.
// It wires up id, aria-invalid and aria-describedby on the input it wraps.
export default function Field({ label, error, hint, children }) {
  const id = useId();
  const messageId = `${id}-message`;
  const input = cloneElement(children, {
    id,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error || hint ? messageId : undefined,
  });

  return (
    <div className={`field${error ? ' field-has-error' : ''}`}>
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      {input}
      {error ? (
        <span id={messageId} className="field-error">
          {error}
        </span>
      ) : (
        hint && (
          <span id={messageId} className="field-hint">
            {hint}
          </span>
        )
      )}
    </div>
  );
}
