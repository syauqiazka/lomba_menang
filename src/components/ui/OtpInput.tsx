'use client';

import { useRef } from 'react';

interface OtpInputProps {
  value: string;
  onChange: (nextValue: string) => void;
  length?: number;
  disabled?: boolean;
  id?: string;
  ariaLabel?: string;
}

export function OtpInput({
  value,
  onChange,
  length = 6,
  disabled = false,
  id,
  ariaLabel = 'Kode verifikasi OTP 6 digit',
}: OtpInputProps) {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const cleanDigits = value.replace(/\D/g, '').slice(0, length);

  const focusBox = (index: number) => {
    const clamped = Math.max(0, Math.min(length - 1, index));
    inputRefs.current[clamped]?.focus();
    inputRefs.current[clamped]?.select();
  };

  const setDigitAt = (index: number, digit: string) => {
    const chars = Array.from({ length }, (_, idx) => cleanDigits[idx] ?? '');
    chars[index] = digit;
    onChange(chars.join(''));
  };

  const handleChange = (index: number, raw: string) => {
    const digitsOnly = raw.replace(/\D/g, '');
    if (!digitsOnly) {
      setDigitAt(index, '');
      return;
    }

    if (digitsOnly.length > 1) {
      const chars = Array.from({ length }, (_, idx) => cleanDigits[idx] ?? '');
      for (let offset = 0; offset < digitsOnly.length && index + offset < length; offset += 1) {
        chars[index + offset] = digitsOnly[offset];
      }
      onChange(chars.join(''));
      focusBox(Math.min(length - 1, index + digitsOnly.length));
      return;
    }

    setDigitAt(index, digitsOnly);
    if (index + 1 < length) {
      focusBox(index + 1);
    }
  };

  const handleKeyDown = (index: number, event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Backspace') {
      event.preventDefault();
      if (cleanDigits[index]) {
        setDigitAt(index, '');
      } else if (index > 0) {
        setDigitAt(index - 1, '');
        focusBox(index - 1);
      }
      return;
    }

    if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault();
      focusBox(index - 1);
      return;
    }

    if (event.key === 'ArrowRight' && index + 1 < length) {
      event.preventDefault();
      focusBox(index + 1);
    }
  };

  const handlePaste = (index: number, event: React.ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault();
    const pastedDigits = event.clipboardData.getData('text').replace(/\D/g, '');
    if (!pastedDigits) {
      return;
    }

    const chars = Array.from({ length }, (_, idx) => cleanDigits[idx] ?? '');
    const startIdx = pastedDigits.length >= length ? 0 : index;
    for (let offset = 0; offset < pastedDigits.length && startIdx + offset < length; offset += 1) {
      chars[startIdx + offset] = pastedDigits[offset];
    }
    onChange(chars.join(''));
    focusBox(Math.min(length - 1, startIdx + pastedDigits.length - 1));
  };

  return (
    <div role="group" aria-label={ariaLabel} className="grid grid-cols-6 gap-2 sm:gap-2.5">
      {Array.from({ length }, (_, idx) => {
        const digit = cleanDigits[idx] ?? '';
        return (
          <input
            key={idx}
            ref={(el) => {
              inputRefs.current[idx] = el;
            }}
            id={idx === 0 ? id : undefined}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete={idx === 0 ? 'one-time-code' : 'off'}
            maxLength={length}
            value={digit}
            disabled={disabled}
            aria-label={`Digit ${idx + 1} dari ${length}`}
            onChange={(event) => handleChange(idx, event.target.value)}
            onKeyDown={(event) => handleKeyDown(idx, event)}
            onPaste={(event) => handlePaste(idx, event)}
            onFocus={(event) => event.currentTarget.select()}
            className={`h-12 sm:h-13 w-full rounded-xl border text-center font-mono text-lg font-bold text-primary transition-all focus:outline-none focus:ring-2 focus:ring-primary/15 ${
              digit
                ? 'border-primary/50 bg-white shadow-xs'
                : 'border-border bg-white focus:border-primary'
            } disabled:opacity-60`}
          />
        );
      })}
    </div>
  );
}
