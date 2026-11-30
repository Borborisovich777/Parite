import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Save, X } from 'lucide-react';
import { Currency, ExchangeRate, Member, SUPPORTED_CURRENCIES, Trip } from '../types';
import { isDecimalInputValue, normalizeDecimalInput, parsePositiveDecimal } from '../lib/decimalInput';
import { getTripExchangeRate } from '../lib/exchangeRates';

interface ExchangeRatesSheetProps {
  isOpen: boolean;
  trip: Trip;
  currentMember: Member;
  members?: Member[];
  exchangeRates?: ExchangeRate[];
  canEdit: boolean;
  onClose: () => void;
  onUpdateRate: (fromCurrency: Currency, toCurrency: Currency, rate: number) => Promise<void>;
  onActionError?: (message: string) => void;
}

const focusableSelector = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

export const ExchangeRatesSheet: React.FC<ExchangeRatesSheetProps> = ({
  isOpen,
  trip,
  currentMember,
  members = [],
  exchangeRates = [],
  canEdit,
  onClose,
  onUpdateRate,
  onActionError,
}) => {
  const headingId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previouslyFocusedElementRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const [rateInputs, setRateInputs] = useState<Record<string, string>>({});
  const [savingPair, setSavingPair] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const tripBaseCurrency = trip?.base_currency ?? 'CNY';
  const tripStatus = trip.status ?? 'active';
  const isTripReadOnly = tripStatus === 'closing' || tripStatus === 'closed';
  const safeExchangeRates = useMemo(
    () => Array.isArray(exchangeRates) ? exchangeRates : [],
    [exchangeRates]
  );

  const pairs = useMemo(
    () => SUPPORTED_CURRENCIES.filter(currency => currency !== tripBaseCurrency),
    [tripBaseCurrency]
  );

  const currentTripRates = useMemo(
    () => safeExchangeRates.filter(rate => rate.trip_id === trip.id && Number.isFinite(Number(rate.rate)) && Number(rate.rate) > 0),
    [safeExchangeRates, trip.id]
  );

  const memberNameById = useMemo(() => {
    const map = new Map<string, string>();
    members.forEach(member => map.set(member.id, member.display_name));
    return map;
  }, [members]);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;

    const nextInputs: Record<string, string> = {};
    pairs.forEach(fromCurrency => {
      const rate = getTripExchangeRate(safeExchangeRates, trip?.id, fromCurrency, tripBaseCurrency);
      nextInputs[fromCurrency] = rate ? rate.rate.toString() : '';
    });

    setRateInputs(nextInputs);
    setError(null);
    setSavingPair(null);
  }, [isOpen, pairs, safeExchangeRates, trip?.id, tripBaseCurrency]);

  useEffect(() => {
    if (!isOpen) return;

    previouslyFocusedElementRef.current = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;

    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusFrame = window.requestAnimationFrame(() => {
      closeButtonRef.current?.focus();
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }

      if (event.key !== 'Tab') return;

      const dialog = dialogRef.current;
      if (!dialog) return;

      const focusableCandidates = Array.from(
        dialog.querySelectorAll(focusableSelector),
      ) as HTMLElement[];
      const focusableElements = focusableCandidates.filter(element => (
        !element.hasAttribute('disabled')
        && element.getAttribute('aria-hidden') !== 'true'
        && element.getClientRects().length > 0
        && window.getComputedStyle(element).visibility !== 'hidden'
      ));

      if (focusableElements.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];
      const activeElement = document.activeElement;

      if (event.shiftKey && (activeElement === firstElement || !dialog.contains(activeElement))) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && (activeElement === lastElement || !dialog.contains(activeElement))) {
        event.preventDefault();
        firstElement.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);

    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener('keydown', handleKeyDown, true);
      document.body.style.overflow = previousBodyOverflow;

      const isVisibleFocusTarget = (element: HTMLElement | null): element is HTMLElement => Boolean(
        element
        && element !== document.body
        && element.isConnected
        && element.getClientRects().length > 0
        && window.getComputedStyle(element).visibility !== 'hidden',
      );
      const previousFocus = previouslyFocusedElementRef.current;
      previouslyFocusedElementRef.current = null;

      if (isVisibleFocusTarget(previousFocus)) {
        previousFocus.focus();
        return;
      }

      const fallbackFocus = [
        document.getElementById('btn-menu-exchange-rates'),
        document.getElementById('btn-desktop-group-settings'),
        document.getElementById('btn-open-side-menu'),
      ].find(isVisibleFocusTarget);
      fallbackFocus?.focus();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const isAdmin = currentMember.role === 'admin' && currentMember.status === 'approved';
  const canEditRates = canEdit && isAdmin && !isTripReadOnly;
  const helperText = isTripReadOnly
    ? 'This group is read-only. Exchange rates can still be viewed.'
    : canEditRates
      ? null
      : 'Exchange rates are managed by group admins.';
  const getSafeMessage = (error: unknown, fallback: string) => {
    if (!(error instanceof Error) || !error.message.trim()) return fallback;

    const message = error.message.trim();
    const looksRaw = /(PGRST|SQLSTATE|violates|constraint|duplicate key|invalid input syntax|relation .* does not exist|function .* does not exist|column .* does not exist)/i.test(message);

    return looksRaw ? fallback : message;
  };

  const handleSave = async (fromCurrency: Currency) => {
    if (!canEditRates) {
      const message = isTripReadOnly
        ? 'This group is read-only. Exchange rates can still be viewed.'
        : 'Only group admins can update exchange rates.';
      setError(message);
      onActionError?.(message);
      return;
    }

    const rawValue = rateInputs[fromCurrency] ?? '';
    const rate = parsePositiveDecimal(rawValue);

    if (rate === null) {
      const message = 'Exchange rate must be greater than zero.';
      setError(message);
      onActionError?.(message);
      return;
    }

    setSavingPair(fromCurrency);
    setError(null);
    try {
      await onUpdateRate(fromCurrency, tripBaseCurrency, rate);
    } catch (saveError) {
      console.error(saveError);
      const fallback = isTripReadOnly
        ? 'This group is read-only. Exchange rates can still be viewed.'
        : !isAdmin
          ? 'Only group admins can update exchange rates.'
          : 'Could not save exchange rate.';
      const message = getSafeMessage(saveError, fallback);
      setError(message);
      onActionError?.(message);
    } finally {
      setSavingPair(null);
    }
  };

  const formatUpdatedAt = (value: string | undefined) => {
    if (!value) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;

    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  };

  const renderRateMeta = (rate: ExchangeRate | null) => {
    if (!rate) return null;

    const updatedAt = formatUpdatedAt(rate.updated_at);
    const updatedBy = rate.updated_by_member_id ? memberNameById.get(rate.updated_by_member_id) : null;
    const meta = [
      updatedAt ? `Updated ${updatedAt}` : null,
      updatedBy ? `by ${updatedBy}` : null,
    ].filter(Boolean).join(' ');

    return meta ? (
      <p className="text-[11px] text-[var(--color-muted)] mt-2 leading-relaxed">
        {meta}
      </p>
    ) : null;
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center md:items-center md:p-6">
      <button
        type="button"
        tabIndex={-1}
        className="absolute inset-0 bg-slate-950/75 backdrop-blur-[2px] cursor-default"
        aria-label="Close exchange rates"
        onClick={onClose}
      />

      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        aria-describedby={descriptionId}
        tabIndex={-1}
        className="relative z-10 flex max-h-[94dvh] min-h-0 w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-[var(--color-border)] bg-[var(--color-app-background)] shadow-2xl animate-slide-up md:max-h-[calc(100dvh-3rem)] md:max-w-2xl md:rounded-3xl"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--color-border)] px-4 py-4">
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-wider font-bold text-[var(--color-muted)]">
              Exchange rates
            </p>
            <h2 id={headingId} className="text-lg font-bold text-[var(--color-text)] font-display truncate">
              Defaults to {tripBaseCurrency}
            </h2>
            <p id={descriptionId} className="sr-only">
              View or manage the exchange rates used by {trip.name}.
            </p>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-muted)] hover:text-[var(--color-text)] flex items-center justify-center cursor-pointer"
            aria-label="Close exchange rates"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="no-scrollbar flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-4">
          {error && (
            <div className="rounded-2xl border border-[var(--color-negative)] bg-[var(--color-negative-soft)] px-3 py-2 text-xs font-bold text-[var(--color-negative)]">
              {error}
            </div>
          )}

          {helperText && (
            <p className="text-[11px] text-[var(--color-muted)] leading-relaxed">
              {helperText}
            </p>
          )}

          {canEditRates ? (
            <>
              {currentTripRates.length === 0 && (
                <p className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-3 text-xs text-[var(--color-muted)] leading-relaxed">
                  No exchange rates set yet. Add rates for currencies used in this group.
                </p>
              )}
              {pairs.map(fromCurrency => {
                const pairKey = `${fromCurrency}-${tripBaseCurrency}`;
                const rate = getTripExchangeRate(safeExchangeRates, trip?.id, fromCurrency, tripBaseCurrency);
                return (
                  <div key={pairKey} className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-3">
                    <label className="block text-[10px] uppercase tracking-wider font-bold text-[var(--color-muted)] mb-2">
                      1 {fromCurrency} equals
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        inputMode="decimal"
                        disabled={savingPair === fromCurrency}
                        value={rateInputs[fromCurrency] ?? ''}
                        onChange={event => {
                          const nextValue = normalizeDecimalInput(event.target.value);
                          setRateInputs(prev => ({
                            ...prev,
                            [fromCurrency]: isDecimalInputValue(nextValue)
                              ? nextValue
                              : prev[fromCurrency] ?? '',
                          }));
                        }}
                        placeholder="Manual rate"
                        className="min-w-0 flex-1 bg-[var(--color-app-background)] border border-[var(--color-border)] rounded-2xl px-4 py-3 font-mono text-sm text-[var(--color-text)] placeholder-slate-600 focus:border-indigo-500 focus:outline-none disabled:opacity-60"
                      />
                      <span className="text-xs font-mono text-[var(--color-muted)]">{tripBaseCurrency}</span>
                      <button
                        type="button"
                        onClick={() => handleSave(fromCurrency)}
                        disabled={savingPair === fromCurrency}
                        className="w-11 h-11 rounded-2xl bg-[var(--color-action)] text-[var(--color-on-action)] flex items-center justify-center cursor-pointer disabled:opacity-60"
                        aria-label={`Save ${fromCurrency} rate`}
                      >
                        <Save className="w-4 h-4" />
                      </button>
                    </div>
                    {renderRateMeta(rate)}
                  </div>
                );
              })}
            </>
          ) : currentTripRates.length > 0 ? (
            currentTripRates.map(rate => (
              <div key={rate.id} className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-3">
                <p className="text-[10px] uppercase tracking-wider font-bold text-[var(--color-muted)] mb-2">
                  {rate.from_currency} to {rate.to_currency}
                </p>
                <p className="font-mono text-sm font-bold text-[var(--color-text)]">
                  1 {rate.from_currency} = {rate.rate.toString()} {rate.to_currency}
                </p>
                {renderRateMeta(rate)}
              </div>
            ))
          ) : (
            <p className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-3 text-xs text-[var(--color-muted)] leading-relaxed">
              {isAdmin
                ? 'No exchange rates set yet. Add rates for currencies used in this group.'
                : 'No exchange rates have been set yet. Ask a group admin to add them.'}
            </p>
          )}
        </div>
      </section>
    </div>
  );
};
