import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helperText?: string;
  error?: string;
  leftPrefix?: ReactNode;
  rightSuffix?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, helperText, error, leftPrefix, rightSuffix, id, className = '', ...rest },
  ref
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;
  const helperId = `${inputId}-helper`;

  return (
    <div className="w-full space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="block text-sm font-medium text-zinc-800">
          {label}
          {rest.required && (
            <span className="ml-1 text-red-600" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}

      <div
        className={[
          'flex items-center rounded-lg border bg-white transition-colors duration-150 focus-within:ring-2 focus-within:ring-emerald-700/20',
          error
            ? 'border-red-500 focus-within:border-red-600'
            : 'border-zinc-200 focus-within:border-emerald-700',
          rest.disabled ? 'bg-zinc-50 opacity-75' : '',
        ].join(' ')}
      >
        {leftPrefix && (
          <span className="pl-3.5 text-sm text-zinc-500 select-none shrink-0">{leftPrefix}</span>
        )}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : helperText ? helperId : undefined}
          className={[
            'w-full min-h-[44px] bg-transparent px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none',
            leftPrefix ? 'pl-1.5' : '',
            rightSuffix ? 'pr-2' : '',
            className,
          ]
            .filter(Boolean)
            .join(' ')}
          {...rest}
        />
        {rightSuffix && <span className="pr-3 text-sm text-zinc-500 shrink-0">{rightSuffix}</span>}
      </div>

      {error ? (
        <p id={errorId} role="alert" className="text-xs font-medium text-red-600">
          {error}
        </p>
      ) : helperText ? (
        <p id={helperId} className="text-xs text-zinc-500">
          {helperText}
        </p>
      ) : null}
    </div>
  );
});
