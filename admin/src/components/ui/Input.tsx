import React, { useId } from 'react';
import { AlertCircle } from 'lucide-react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  helperText?: string;
  leftAdornment?: React.ReactNode;
  rightAdornment?: React.ReactNode;
  containerClassName?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      label,
      error,
      helperText,
      leftAdornment,
      rightAdornment,
      required,
      id,
      className = '',
      containerClassName = '',
      ...rest
    },
    ref
  ) => {
    const generatedId = useId();
    const inputId = id || generatedId;
    const errorId = `${inputId}-error`;
    const helperId = `${inputId}-helper`;

    const describedBy = [
      error ? errorId : '',
      helperText && !error ? helperId : '',
    ]
      .filter(Boolean)
      .join(' ') || undefined;

    const inputClasses = [
      'ui-input',
      leftAdornment ? 'ui-input--with-left' : '',
      rightAdornment ? 'ui-input--with-right' : '',
      error ? 'ui-input--error' : '',
      className,
    ]
      .filter(Boolean)
      .join(' ');

    return (
      <div className={`ui-field ${containerClassName}`.trim()}>
        <label htmlFor={inputId} className="ui-field__label">
          <span>{label}</span>
          {required ? (
            <span className="ui-field__required" aria-hidden="true">
              *
            </span>
          ) : null}
        </label>

        <div className="ui-input-wrap">
          {leftAdornment ? <span className="ui-input__adornment-left">{leftAdornment}</span> : null}
          <input
            ref={ref}
            id={inputId}
            required={required}
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={describedBy}
            className={inputClasses}
            {...rest}
          />
          {rightAdornment ? <span className="ui-input__adornment-right">{rightAdornment}</span> : null}
        </div>

        {error ? (
          <div id={errorId} role="alert" className="ui-field__error">
            <AlertCircle size={14} strokeWidth={2} aria-hidden="true" />
            <span>{error}</span>
          </div>
        ) : helperText ? (
          <div id={helperId} className="ui-field__helper">
            {helperText}
          </div>
        ) : null}
      </div>
    );
  }
);

Input.displayName = 'Input';
