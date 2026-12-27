import * as React from 'react';
import { cn, formatCurrencyInputValue, parseCurrencyInputValue } from '@/lib/utils';

/**
 * Reusable live comma-formatted CurrencyInput (e.g. 719,000 or 1,639,000.50).
 * - Formats thousands & millions live as you type
 * - Supports optional decimals (default 2 decimal places)
 * - Preserves caret position cleanly across comma insertions/deletions
 * - Uses inputMode="decimal" & 16px mobile text to prevent iOS Safari auto-zoom
 */
export const CurrencyInput = React.forwardRef(
  (
    {
      value,
      onValueChange,
      prefix = '₱',
      placeholder = '0',
      maxDecimals = 2,
      allowNegative = false,
      disabled = false,
      className,
      inputClassName,
      id,
      'aria-label': ariaLabel,
      onFocus,
      onBlur,
      ...props
    },
    ref
  ) => {
    const innerRef = React.useRef(null);
    const [displayText, setDisplayText] = React.useState(() =>
      formatCurrencyInputValue(value, { maxDecimals, allowNegative })
    );
    const isFocusedRef = React.useRef(false);

    // Sync external value changes (e.g., loading a snapshot or clicking "Match Live")
    React.useEffect(() => {
      const externalParsed = parseCurrencyInputValue(value, { allowNegative });
      const currentParsed = parseCurrencyInputValue(displayText, { allowNegative });

      // While actively typing a trailing decimal (e.g. "719,000." or "719,000.0"),
      // don't overwrite the user's in-progress decimal text if the numeric value still matches.
      if (isFocusedRef.current && externalParsed === currentParsed) {
        return;
      }

      const nextFormatted = formatCurrencyInputValue(value, { maxDecimals, allowNegative });
      if (nextFormatted !== displayText) {
        setDisplayText(nextFormatted);
      }
    }, [value, maxDecimals, allowNegative, displayText]);

    const setRefs = React.useCallback(
      (node) => {
        innerRef.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
      },
      [ref]
    );

    const handleChange = (e) => {
      const inputEl = e.target;
      const rawInput = inputEl.value;
      const caretPos = inputEl.selectionStart ?? rawInput.length;

      // Count significant characters (digits, decimal point, optional leading minus) before caret
      const beforeCaret = rawInput.slice(0, caretPos);
      const sigBeforeCaret = beforeCaret.replace(/[^0-9.-]/g, '').length;

      const formatted = formatCurrencyInputValue(rawInput, { maxDecimals, allowNegative });
      setDisplayText(formatted);

      const numericVal = parseCurrencyInputValue(formatted, { allowNegative });
      if (typeof onValueChange === 'function') {
        onValueChange(numericVal, formatted);
      }

      // Restore caret position accounting for inserted/removed commas
      window.requestAnimationFrame(() => {
        const el = innerRef.current;
        if (!el || document.activeElement !== el) return;
        let seen = 0;
        let nextCaret = formatted.length;
        for (let i = 0; i < formatted.length; i += 1) {
          if (seen >= sigBeforeCaret) {
            nextCaret = i;
            break;
          }
          if (/[0-9.-]/.test(formatted[i])) {
            seen += 1;
          }
          if (seen >= sigBeforeCaret) {
            nextCaret = i + 1;
            break;
          }
        }
        if (sigBeforeCaret === 0) nextCaret = 0;
        try {
          el.setSelectionRange(nextCaret, nextCaret);
        } catch (_) {
          // Ignore selection errors on unsupported input types
        }
      });
    };

    const handleFocus = (e) => {
      isFocusedRef.current = true;
      if (typeof onFocus === 'function') onFocus(e);
    };

    const handleBlur = (e) => {
      isFocusedRef.current = false;
      const parsed = parseCurrencyInputValue(displayText, { allowNegative });
      const cleanFormatted = formatCurrencyInputValue(parsed, { maxDecimals, allowNegative });
      setDisplayText(cleanFormatted);
      if (typeof onBlur === 'function') onBlur(e);
    };

    return (
      <div className={cn('relative flex items-center', className)}>
        {prefix && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-3 font-mono text-sm font-medium text-muted-foreground select-none"
          >
            {prefix}
          </span>
        )}
        <input
          ref={setRefs}
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          spellCheck={false}
          disabled={disabled}
          value={displayText}
          onChange={handleChange}
          onFocus={handleFocus}
          onBlur={handleBlur}
          placeholder={placeholder}
          aria-label={ariaLabel}
          className={cn(
            'flex h-11 md:h-9 w-full rounded-xl md:rounded-lg border border-input bg-secondary/55 py-2 text-right font-mono text-base md:text-sm font-semibold tabular-nums text-foreground transition-colors',
            prefix ? 'pl-7 pr-3' : 'px-3',
            'placeholder:text-muted-foreground/70 placeholder:font-normal focus-visible:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
            inputClassName
          )}
          {...props}
        />
      </div>
    );
  }
);
CurrencyInput.displayName = 'CurrencyInput';
