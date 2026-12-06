'use client';

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';

export interface CustomSelectOption {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
}

export interface CustomSelectProps {
  id?: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  options: CustomSelectOption[];
  placeholder?: string;
  disabled?: boolean;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  variant?: 'default' | 'bare' | 'compact';
  className?: string;
  menuMinWidth?: number;
}

interface MenuCoords {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  placement: 'bottom' | 'top';
}

function getNextEnabledIndex(
  options: CustomSelectOption[],
  startIndex: number,
  direction: 1 | -1
): number {
  if (options.length === 0) return -1;
  let idx = startIndex;
  for (let step = 0; step < options.length; step++) {
    idx = (idx + direction + options.length) % options.length;
    if (!options[idx]?.disabled) return idx;
  }
  return -1;
}

function getEdgeEnabledIndex(options: CustomSelectOption[], fromEnd: boolean): number {
  if (options.length === 0) return -1;
  if (!fromEnd) {
    return options.findIndex((o) => !o.disabled);
  }
  for (let i = options.length - 1; i >= 0; i--) {
    if (!options[i]?.disabled) return i;
  }
  return -1;
}

export function CustomSelect({
  id,
  name,
  value,
  onChange,
  options,
  placeholder = 'Pilih opsi…',
  disabled = false,
  ariaLabel,
  ariaLabelledBy,
  variant = 'default',
  className = '',
  menuMinWidth,
}: CustomSelectProps) {
  const generatedId = useId();
  const listboxId = `custom-select-listbox-${generatedId}`;
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const typeAheadRef = useRef<{ buffer: string; timer: number | null }>({
    buffer: '',
    timer: null,
  });

  const [open, setOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const [coords, setCoords] = useState<MenuCoords | null>(null);

  const selectedIndex = options.findIndex((o) => o.value === value);
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : undefined;

  const computeCoords = useCallback((): MenuCoords | null => {
    const trigger = triggerRef.current;
    if (!trigger || typeof window === 'undefined') return null;

    const rect = trigger.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const gutter = 12;
    const gap = 6;
    const maxCap = 264;

    const spaceBelow = viewportH - rect.bottom - gutter - gap;
    const spaceAbove = rect.top - gutter - gap;
    const flipUp = spaceBelow < 240 && spaceAbove > spaceBelow;
    const availableSpace = Math.max(140, flipUp ? spaceAbove : spaceBelow);
    const maxHeight = Math.min(maxCap, availableSpace);

    const desiredWidth = Math.max(rect.width, menuMinWidth ?? 0);
    const width = Math.min(viewportW - gutter * 2, desiredWidth);
    const left = Math.min(Math.max(gutter, rect.left), viewportW - width - gutter);
    const top = flipUp ? Math.max(gutter, rect.top - gap) : rect.bottom + gap;

    return {
      top,
      left,
      width,
      maxHeight,
      placement: flipUp ? 'top' : 'bottom',
    };
  }, [menuMinWidth]);

  const closeMenu = useCallback((returnFocus = false) => {
    setOpen(false);
    setHighlightedIndex(-1);
    if (returnFocus) {
      triggerRef.current?.focus();
    }
  }, []);

  const openMenu = useCallback(
    (initialHighlight?: number) => {
      if (disabled) return;
      const nextCoords = computeCoords();
      if (nextCoords) setCoords(nextCoords);
      const fallbackIdx =
        selectedIndex >= 0 && !options[selectedIndex]?.disabled
          ? selectedIndex
          : getEdgeEnabledIndex(options, false);
      setHighlightedIndex(initialHighlight ?? fallbackIdx);
      setOpen(true);
    },
    [computeCoords, disabled, options, selectedIndex]
  );

  const selectIndex = useCallback(
    (index: number) => {
      const opt = options[index];
      if (!opt || opt.disabled) return;
      onChange(opt.value);
      closeMenu(true);
    },
    [closeMenu, onChange, options]
  );

  useEffect(() => {
    if (!open) return;

    const handleReposition = () => {
      const nextCoords = computeCoords();
      if (nextCoords) setCoords(nextCoords);
    };

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (menuRef.current?.contains(target)) return;
      closeMenu(false);
    };

    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    document.addEventListener('pointerdown', handlePointerDown);

    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
      document.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [closeMenu, computeCoords, open]);

  useEffect(() => {
    if (!open || highlightedIndex < 0) return;
    optionRefs.current[highlightedIndex]?.scrollIntoView({ block: 'nearest' });
  }, [highlightedIndex, open]);

  useEffect(() => {
    const state = typeAheadRef.current;
    return () => {
      if (state.timer !== null) {
        window.clearTimeout(state.timer);
      }
    };
  }, []);

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;

    switch (e.key) {
      case 'ArrowDown': {
        e.preventDefault();
        if (!open) {
          const start =
            selectedIndex >= 0
              ? selectedIndex
              : getEdgeEnabledIndex(options, false);
          openMenu(start >= 0 ? start : 0);
        } else {
          setHighlightedIndex((prev) => getNextEnabledIndex(options, prev, 1));
        }
        return;
      }
      case 'ArrowUp': {
        e.preventDefault();
        if (!open) {
          const start =
            selectedIndex >= 0
              ? selectedIndex
              : getEdgeEnabledIndex(options, true);
          openMenu(start >= 0 ? start : 0);
        } else {
          setHighlightedIndex((prev) => getNextEnabledIndex(options, prev, -1));
        }
        return;
      }
      case 'Home': {
        e.preventDefault();
        if (!open) {
          openMenu(getEdgeEnabledIndex(options, false));
        } else {
          setHighlightedIndex(getEdgeEnabledIndex(options, false));
        }
        return;
      }
      case 'End': {
        e.preventDefault();
        if (!open) {
          openMenu(getEdgeEnabledIndex(options, true));
        } else {
          setHighlightedIndex(getEdgeEnabledIndex(options, true));
        }
        return;
      }
      case 'Enter':
      case ' ': {
        e.preventDefault();
        if (!open) {
          openMenu();
        } else if (highlightedIndex >= 0) {
          selectIndex(highlightedIndex);
        } else {
          closeMenu(true);
        }
        return;
      }
      case 'Escape': {
        if (open) {
          e.preventDefault();
          closeMenu(true);
        }
        return;
      }
      case 'Tab': {
        if (open) {
          closeMenu(false);
        }
        return;
      }
      default: {
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
          const state = typeAheadRef.current;
          if (state.timer !== null) window.clearTimeout(state.timer);
          state.buffer += e.key.toLowerCase();
          state.timer = window.setTimeout(() => {
            state.buffer = '';
            state.timer = null;
          }, 450);

          const startFrom = highlightedIndex >= 0 ? highlightedIndex : -1;
          const ordered = [
            ...options.slice(startFrom + 1).map((o, offset) => ({ o, i: startFrom + 1 + offset })),
            ...options.slice(0, startFrom + 1).map((o, i) => ({ o, i })),
          ];
          const match = ordered.find(
            ({ o }) => !o.disabled && o.label.toLowerCase().startsWith(state.buffer)
          );
          if (match) {
            if (!open) {
              openMenu(match.i);
            } else {
              setHighlightedIndex(match.i);
            }
          }
        }
      }
    }
  };

  const triggerVariantClasses =
    variant === 'bare'
      ? `mt-0.5 w-full min-h-[34px] py-1 px-1.5 -mx-1.5 rounded-lg bg-transparent hover:bg-[#0f3548]/[0.05] text-xs sm:text-sm font-medium text-primary flex items-center justify-between gap-2 text-left transition-colors cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
          open ? 'bg-[#0f3548]/[0.06] text-[#0f3548]' : ''
        }`
      : variant === 'compact'
        ? `w-full min-h-[36px] px-3 py-1.5 rounded-lg border border-border bg-white hover:border-primary/45 text-xs text-primary flex items-center justify-between gap-2 text-left transition-colors cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
            open ? 'border-[#16697a] ring-2 ring-[#16697a]/20' : ''
          }`
        : `w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-border bg-white/95 hover:border-primary/45 text-sm text-primary shadow-[0_1px_2px_rgba(15,53,72,0.04)] flex items-center justify-between gap-2 text-left transition-colors cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${
            open ? 'border-[#16697a] ring-2 ring-[#16697a]/20' : ''
          }`;

  const activeDescendantId =
    open && highlightedIndex >= 0
      ? `${listboxId}-opt-${highlightedIndex}`
      : undefined;

  return (
    <>
      {name ? <input type="hidden" name={name} value={value} /> : null}
      <button
        ref={triggerRef}
        type="button"
        id={id}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={activeDescendantId}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        disabled={disabled}
        onClick={() => {
          if (open) {
            closeMenu(false);
          } else {
            openMenu();
          }
        }}
        onKeyDown={handleKeyDown}
        className={`${triggerVariantClasses} ${className}`.trim()}
      >
        <span className={`truncate ${selectedOption ? '' : 'text-secondary-text'}`}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <svg
          className={`h-4 w-4 shrink-0 text-[#536b7a] transition-transform duration-150 ${
            open ? 'rotate-180 text-[#0f3548]' : ''
          }`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.85}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {open && coords && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={menuRef}
              id={listboxId}
              role="listbox"
              aria-label={ariaLabel ?? placeholder}
              style={{
                top: coords.top,
                left: coords.left,
                width: coords.width,
                maxHeight: coords.maxHeight,
                transform: coords.placement === 'top' ? 'translateY(-100%)' : undefined,
              }}
              className="fixed z-[80] rounded-2xl border border-[#0f3548]/15 bg-[#faf9f6] p-1.5 shadow-[0_18px_44px_rgba(8,19,27,0.16),0_2px_8px_rgba(8,19,27,0.06)] overflow-y-auto overscroll-contain"
            >
              {options.length === 0 ? (
                <div className="px-3 py-2.5 text-sm text-secondary-text">
                  Tidak ada opsi tersedia.
                </div>
              ) : (
                options.map((opt, idx) => {
                  const isSelected = opt.value === value;
                  const isHighlighted = idx === highlightedIndex && !isSelected;
                  return (
                    <button
                      key={`${opt.value}-${idx}`}
                      ref={(el) => {
                        optionRefs.current[idx] = el;
                      }}
                      id={`${listboxId}-opt-${idx}`}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      disabled={opt.disabled}
                      onMouseEnter={() => {
                        if (!opt.disabled) setHighlightedIndex(idx);
                      }}
                      onClick={() => selectIndex(idx)}
                      className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-left text-sm leading-snug transition-colors ${
                        opt.disabled
                          ? 'opacity-45 cursor-not-allowed text-[#536b7a]'
                          : isSelected
                            ? 'bg-[#0f3548] text-white font-medium cursor-pointer'
                            : isHighlighted
                              ? 'bg-[#0f3548]/[0.08] text-[#0f3548] cursor-pointer'
                              : 'text-[#1b2d36] hover:bg-[#0f3548]/[0.08] hover:text-[#0f3548] cursor-pointer'
                      }`}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{opt.label}</span>
                        {opt.description ? (
                          <span
                            className={`block text-xs mt-0.5 truncate ${
                              isSelected ? 'text-white/80' : 'text-secondary-text'
                            }`}
                          >
                            {opt.description}
                          </span>
                        ) : null}
                      </span>
                      {isSelected ? (
                        <svg
                          className="h-4 w-4 shrink-0 text-white"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={2.25}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      ) : null}
                    </button>
                  );
                })
              )}
            </div>,
            document.body
          )
        : null}
    </>
  );
}
