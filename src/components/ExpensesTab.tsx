import React, { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Modal } from './Modal';
import { localDateKey, isValidExpenseDate, formatExpenseDate, blockingSettlements, splitAllocationMessage } from '../lib/expenseEditing';
import { Trip, Member, Expense, ExpenseSplit, Currency, ExchangeRate, Settlement, ExpenseFeeInput, ExpenseSplitInput, SUPPORTED_CURRENCIES } from '../types';
import {
  calculateConvertedAmount,
  calculateOpenMemberBalances,
  calculateSmartCustomSplitsWithFee,
} from '../lib/calculations';
import {
  isDecimalInputValue,
  isMoneyInputValue,
  normalizeDecimalInput,
  parsePositiveDecimal,
  parsePositiveMoney,
} from '../lib/decimalInput';
import { formatDisplayMoney, getMemberDisplayCurrency, getTripExchangeRate } from '../lib/exchangeRates';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Check,
  Edit2,
  Plus,
  Receipt,
  Search,
  SlidersHorizontal,
  Trash2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { DoodleReceipt } from './NaiveDoodles';
import { MemberAvatar } from './MemberAvatar';
import { ExpenseIcon } from './ExpenseIcon';
import { ExpenseVisualPicker } from './ExpenseVisualPicker';
import {
  getExpenseVisualCategory,
  getExpenseVisualPreset,
  readExpenseVisualPreference,
  resolveExpenseVisual,
  writeExpenseVisualPreference,
  type ExpenseVisualId,
} from '../lib/expenseVisuals';
import { isReceiptImportEnabled } from '../features/receipt/config';
import type { ReceiptExpenseDraft } from '../features/receipt/ReceiptImportFlow';
import { createModuleLoader, lazyComponent } from '../lib/lazyComponent';

// The receipt scanner is downloaded only when someone is about to start a scan.
const receiptImportLoader = createModuleLoader(() => import('../features/receipt/ReceiptImportFlow'));
const ReceiptImportFlow = lazyComponent(receiptImportLoader, 'ReceiptImportFlow');

interface ExpensesTabProps {
  trip: Trip;
  currentMember: Member;
  expenses: Expense[];
  splits: ExpenseSplit[];
  settlements: Settlement[];
  exchangeRates?: ExchangeRate[];
  members: Member[];
  onCreateExpense: (
    title: string,
    amount: number,
    currency: Currency,
    exchangeRate: number,
    convertedAmount: number,
    paidByMemberId: string,
    expenseDate: string,
    notes: string,
    splitsList: ExpenseSplitInput[],
    feeInput?: ExpenseFeeInput | null
  ) => void | Promise<void>;
  onUpdateExpense: (
    expenseId: string,
    title: string,
    amount: number,
    currency: Currency,
    exchangeRate: number,
    convertedAmount: number,
    paidByMemberId: string,
    expenseDate: string,
    notes: string,
    splitsList: ExpenseSplitInput[],
    feeInput?: ExpenseFeeInput | null
  ) => void | Promise<void>;
  onUpdateExpenseMetadata: (id: string, title: string, date: string, notes: string) => void | Promise<void>;
  onOpenSettlement: (id: string) => void;
  onDeleteExpense: (expenseId: string) => void | Promise<void>;
  selectedExpenseIdForDetail: string | null;
  onSetSelectedExpenseId: (id: string | null) => void;
  isAddingExpense: boolean;
  onSetAddingExpense: (val: boolean) => void;
  isReadOnly?: boolean;
}

type FormStep = 'basic' | 'preview';
type ExpenseListFilter = 'all' | 'mine';
interface ExpenseDateGroup {
  dateKey: string;
  label: string;
  expenses: Expense[];
}

const toLocalDateKey = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const getExpenseDateGroupLabel = (dateKey: string) => {
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);

  if (dateKey === toLocalDateKey(today)) return 'Today';
  if (dateKey === toLocalDateKey(yesterday)) return 'Yesterday';

  const parsedDate = new Date(`${dateKey}T00:00:00`);
  return parsedDate.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: parsedDate.getFullYear() === today.getFullYear() ? undefined : 'numeric',
  });
};

export const ExpensesTab: React.FC<ExpensesTabProps> = ({
  trip,
  currentMember,
  expenses,
  splits,
  settlements,
  exchangeRates = [],
  members,
  onCreateExpense,
  onUpdateExpense,
  onDeleteExpense,
  onUpdateExpenseMetadata,
  onOpenSettlement,
  selectedExpenseIdForDetail,
  onSetSelectedExpenseId,
  isAddingExpense,
  onSetAddingExpense,
  isReadOnly = false,
}) => {
  const approvedMembers = members.filter(m => m.status === 'approved');
  const tripBaseCurrency = trip?.base_currency ?? 'CNY';
  const displayCurrency = getMemberDisplayCurrency(currentMember, trip);
  const safeExchangeRates = useMemo(
    () => Array.isArray(exchangeRates) ? exchangeRates : [],
    [exchangeRates]
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [expenseListFilter, setExpenseListFilter] = useState<ExpenseListFilter>('all');
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [formStep, setFormStep] = useState<FormStep>('basic');
  const [showCustomizeSplit, setShowCustomizeSplit] = useState(false);
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [hasReceiptImportSession, setHasReceiptImportSession] = useState(false);
  const [hasAppliedReceiptDraft, setHasAppliedReceiptDraft] = useState(false);
  const [isReceiptImportOpen, setIsReceiptImportOpen] = useState(false);

  const [formTitle, setFormTitle] = useState('');
  const [formVisualId, setFormVisualId] = useState<ExpenseVisualId | null>(null);
  const [formAmount, setFormAmount] = useState('');
  const [isServiceFeeEnabled, setIsServiceFeeEnabled] = useState(false);
  const [feePercentInput, setFeePercentInput] = useState('');
  const [feeLabelInput, setFeeLabelInput] = useState('Service fee');
  const [formCurrency, setFormCurrency] = useState<Currency>(tripBaseCurrency);
  const [useCustomExchangeRate, setUseCustomExchangeRate] = useState(false);
  const [customExchangeRateInput, setCustomExchangeRateInput] = useState('');
  const [formPayer, setFormPayer] = useState(currentMember.id);
  const [formDate, setFormDate] = useState(localDateKey());
  const [formParticipants, setFormParticipants] = useState<string[]>(approvedMembers.map(m => m.id));
  const [formSplitMethod, setFormSplitMethod] = useState<'equal' | 'custom'>('equal');
  const [formCustomSplits, setFormCustomSplits] = useState<Record<string, string>>({});
  const [formNotes, setFormNotes] = useState('');

  const [formError, setFormError] = useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const submitSourceRef = useRef<string | null>(null);
  const formScrollRef = useRef<HTMLDivElement>(null);

  const setBlockingError = (message: string) => {
    setFormError(message);
  };

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const financialSnapshot = useRef('');
  const financialState = JSON.stringify([formAmount, isServiceFeeEnabled, feePercentInput, feeLabelInput, formCurrency, useCustomExchangeRate, customExchangeRateInput, formPayer, formParticipants, formSplitMethod, formCustomSplits]);
  const captureSnapshot = useRef(false);
  useEffect(() => {
    if (captureSnapshot.current) { financialSnapshot.current = financialState; captureSnapshot.current = false; }
  }, [financialState, editingExpense]);
  useEffect(() => {
    setFormError(null);
    setFieldErrors(previous => Object.fromEntries(Object.entries(previous).filter(([id]) => {
      if (id === 'input-expense-title') return !formTitle.trim();
      if (id === 'input-expense-amount') return parsePositiveMoney(formAmount) === null;
      if (id === 'input-expense-date') return !isValidExpenseDate(formDate);
      if (id === 'select-expense-payer') return !formPayer;
      if (id === 'expense-participants') return formParticipants.length === 0;
      if (id === 'input-exchange-rate') return useCustomExchangeRate && parsePositiveDecimal(customExchangeRateInput) === null;
      if (id === 'input-fee-percent') return isServiceFeeEnabled && (!Number.isFinite(Number(feePercentInput)) || Number(feePercentInput) < 0 || Number(feePercentInput) > 100);
      return false;
    })));
  }, [formTitle, formAmount, formDate, formNotes, formPayer, financialState]);
  const fieldError = (id: string) => fieldErrors[id]
    ? <p id={`${id}-error`} role="alert" className="mt-2 text-xs font-semibold text-[var(--color-negative)]">{fieldErrors[id]}</p> : null;
  const setValidationError = (message: string, id: string) => {
    setFieldErrors({ [id]: message });
    setFormStep('basic');
    requestAnimationFrame(() => document.getElementById(id)?.focus());
  };

  const getBlockingErrorMessage = (error: unknown, fallback: string) => {
    if (!(error instanceof Error) || !error.message.trim()) return fallback;

    const message = error.message.trim();
    const looksRaw = /(PGRST|SQLSTATE|violates|constraint|duplicate key|invalid input syntax|relation .* does not exist|function .* does not exist|column .* does not exist)/i.test(message);

    return looksRaw ? fallback : message;
  };

  const setFormStepWithReason = (nextStep: FormStep, reason: string) => {
    void reason;
    setFormStep(previousStep => {
      void previousStep;
      return nextStep;
    });
  };

  const setFormCurrencyWithReason = (nextCurrency: Currency, reason: string) => {
    void reason;
    setFormCurrency(previousCurrency => {
      void previousCurrency;
      return nextCurrency;
    });
  };

  const roundMoney = (value: number) => Math.round(value * 100) / 100;
  const subtotalValue = parsePositiveMoney(formAmount) ?? Number.NaN;
  const hasValidAmount = Number.isFinite(subtotalValue);
  const feePercentValue = isServiceFeeEnabled && feePercentInput.trim() !== ''
    ? Number(feePercentInput)
    : 0;
  const hasValidFeePercent = !isServiceFeeEnabled
    || (Number.isFinite(feePercentValue) && feePercentValue >= 0 && feePercentValue <= 100);
  const feeAmountValue = hasValidAmount && hasValidFeePercent && isServiceFeeEnabled
    ? roundMoney(subtotalValue * feePercentValue / 100)
    : 0;
  const amountValue = hasValidAmount ? roundMoney(subtotalValue + feeAmountValue) : Number.NaN;
  const displayAmount = Number.isFinite(amountValue) ? amountValue : 0;
  const isBaseCurrencyExpense = formCurrency === tripBaseCurrency;
  const tripExchangeRate = useMemo(() => {
    if (formCurrency === tripBaseCurrency) return 1;
    const match = getTripExchangeRate(safeExchangeRates, trip?.id, formCurrency, tripBaseCurrency);
    return match ? match.rate : null;
  }, [formCurrency, safeExchangeRates, trip?.id, tripBaseCurrency]);

  const customExchangeRate = parsePositiveDecimal(customExchangeRateInput);
  const activeExchangeRate = isBaseCurrencyExpense
    ? 1
    : useCustomExchangeRate
      ? customExchangeRate
      : tripExchangeRate;
  const hasValidRate = activeExchangeRate !== null;
  const rateValue = activeExchangeRate ?? Number.NaN;
  const convertedSubtotalAmount = hasValidAmount && hasValidRate
    ? calculateConvertedAmount(subtotalValue, rateValue)
    : Number.NaN;
  const convertedAmount = hasValidAmount && hasValidRate && hasValidFeePercent
    ? calculateConvertedAmount(amountValue, rateValue)
    : Number.NaN;
  const convertedFeeAmount = Number.isFinite(convertedAmount) && Number.isFinite(convertedSubtotalAmount)
    ? roundMoney(convertedAmount - convertedSubtotalAmount)
    : Number.NaN;
  const hasValidConvertedAmount = Number.isFinite(convertedAmount);

  const participantNames = formParticipants
    .map(id => approvedMembers.find(member => member.id === id)?.display_name)
    .filter(Boolean);
  const totalSpending = expenses.reduce((sum, expense) => sum + expense.converted_amount, 0);
  const balances = calculateOpenMemberBalances(expenses, splits, settlements, approvedMembers);
  const currentUserBalance = balances.find(balance => balance.member_id === currentMember.id);
  const userBalanceDisplay = formatDisplayMoney(
    currentUserBalance?.net_balance ?? 0,
    tripBaseCurrency,
    displayCurrency,
    safeExchangeRates,
    trip.id
  );
  const totalSpendingDisplay = formatDisplayMoney(
    totalSpending,
    tripBaseCurrency,
    displayCurrency,
    safeExchangeRates,
    trip.id
  );
  const balanceLabel = !currentUserBalance || Math.abs(currentUserBalance.net_balance) <= 0.01
    ? 'Settled up'
    : currentUserBalance.net_balance > 0
      ? 'You are owed'
      : 'You owe';

  const equalSplitResult = useMemo(
    () => calculateSmartCustomSplitsWithFee({
      subtotalBaseAmount: hasValidConvertedAmount && Number.isFinite(convertedSubtotalAmount) ? convertedSubtotalAmount : 0,
      finalBaseAmount: hasValidConvertedAmount ? convertedAmount : 0,
      participantIds: formParticipants,
      manualSubtotalAmounts: {},
    }),
    [convertedAmount, convertedSubtotalAmount, formParticipants, hasValidConvertedAmount]
  );
  const equalPreviewSplits = equalSplitResult.splits;
  const smartCustomSplitResult = useMemo(
    () => calculateSmartCustomSplitsWithFee({
      subtotalBaseAmount: hasValidConvertedAmount && Number.isFinite(convertedSubtotalAmount) ? convertedSubtotalAmount : 0,
      finalBaseAmount: hasValidConvertedAmount ? convertedAmount : 0,
      participantIds: formParticipants,
      manualSubtotalAmounts: formCustomSplits,
    }),
    [convertedAmount, convertedSubtotalAmount, formCustomSplits, formParticipants, hasValidConvertedAmount]
  );

  const filteredExpenses = expenses.filter(expense => {
    const isCurrentMemberPayer = expense.paid_by_member_id === currentMember.id;
    const hasCurrentMemberSplit = splits.some(split =>
      split.expense_id === expense.id && split.member_id === currentMember.id
    );
    if (expenseListFilter === 'mine' && !isCurrentMemberPayer && !hasCurrentMemberSplit) {
      return false;
    }

    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;

    const paidByMember = approvedMembers.find(m => m.id === expense.paid_by_member_id);
    const visual = resolveExpenseVisual(
      expense.title,
      readExpenseVisualPreference(trip.id, expense.title),
    );
    const visualCategory = getExpenseVisualCategory(visual.categoryId);
    const searchable = [
      expense.title,
      visual.label,
      visualCategory.label,
      visualCategory.shortLabel,
      expense.notes ?? '',
      paidByMember?.display_name ?? '',
      expense.amount.toString(),
      expense.amount.toFixed(2),
      (expense.subtotal_amount ?? '').toString(),
      (expense.fee_percent ?? '').toString(),
      expense.fee_label ?? '',
      expense.converted_amount.toString(),
      expense.converted_amount.toFixed(2),
      expense.currency,
      tripBaseCurrency,
      expense.expense_date,
      new Date(`${expense.expense_date}T00:00:00`).toLocaleDateString(),
    ].join(' ').toLowerCase();

    return searchable.includes(q);
  }).sort((a, b) => new Date(b.expense_date).getTime() - new Date(a.expense_date).getTime());

  const groupedExpenses: ExpenseDateGroup[] = filteredExpenses.reduce((groups: ExpenseDateGroup[], expense: Expense) => {
    const currentGroup = groups.at(-1);
    if (currentGroup?.dateKey === expense.expense_date) {
      currentGroup.expenses.push(expense);
      return groups;
    }

    groups.push({
      dateKey: expense.expense_date,
      label: getExpenseDateGroupLabel(expense.expense_date),
      expenses: [expense],
    });
    return groups;
  }, [] as ExpenseDateGroup[]);

  const detailExpense = expenses.find(e => e.id === selectedExpenseIdForDetail);
  const detailVisual = detailExpense
    ? resolveExpenseVisual(
      detailExpense.title,
      readExpenseVisualPreference(trip.id, detailExpense.title),
    )
    : null;
  const detailVisualCategory = detailVisual
    ? getExpenseVisualCategory(detailVisual.categoryId)
    : null;
  const detailSplits = detailExpense ? splits.filter(s => s.expense_id === detailExpense.id) : [];
  const detailPayer = detailExpense ? approvedMembers.find(m => m.id === detailExpense.paid_by_member_id) : null;
  const detailDisplayAmount = detailExpense
    ? formatDisplayMoney(detailExpense.converted_amount, tripBaseCurrency, displayCurrency, safeExchangeRates, trip.id)
    : null;
  const detailBlockingSettlements = detailExpense
    ? settlements
      .filter(settlement => {
        if (settlement.status !== 'paid' || settlement.voided_at) return false;

        const settlementTime = Date.parse(settlement.paid_at ?? settlement.created_at);
        const expenseTime = Date.parse(detailExpense.created_at);
        return Number.isFinite(settlementTime)
          && Number.isFinite(expenseTime)
          && settlementTime >= expenseTime;
      })
      .sort((left, right) => Date.parse(right.paid_at ?? right.created_at) - Date.parse(left.paid_at ?? left.created_at))
    : [];
  const formVisual = resolveExpenseVisual(formTitle, formVisualId);
  const formVisualCategory = getExpenseVisualCategory(formVisual.categoryId);

  useEffect(() => {
    if (formCurrency === tripBaseCurrency && (useCustomExchangeRate || customExchangeRateInput)) {
      setUseCustomExchangeRate(false);
      setCustomExchangeRateInput('');
    }
  }, [
    customExchangeRateInput,
    editingExpense?.id,
    formCurrency,
    tripBaseCurrency,
    useCustomExchangeRate,
  ]);

  const initializeCustomSplits = (participantIds: string[]) => {
    const custom: Record<string, string> = {};
    participantIds.forEach(id => {
      custom[id] = '';
    });
    setFormCustomSplits(custom);
  };

  const clearReceiptImportSession = () => {
    setIsReceiptImportOpen(false);
    setHasReceiptImportSession(false);
    setHasAppliedReceiptDraft(false);
  };

  const resetFormView = (reason: string) => {
    setFormStepWithReason('basic', `reset:${reason}`);
    setShowCustomizeSplit(false);
    setShowMoreOptions(false);
    setFieldErrors({});
    setFormError(null);
  };

  const closeForm = () => {
    clearReceiptImportSession();
    onSetAddingExpense(false);
    setEditingExpense(null);
    setFormVisualId(null);
    resetFormView('close-form');
  };

  const handleSelectExpenseVisual = (visualId: ExpenseVisualId) => {
    setFormVisualId(visualId);
    if (!formTitle.trim()) {
      const selectedVisual = getExpenseVisualPreset(visualId);
      if (selectedVisual) setFormTitle(selectedVisual.label);
    }
  };

  const handleOpenAddForm = () => {
    if (isReadOnly) return;

    clearReceiptImportSession();
    const activeIds = approvedMembers.map(m => m.id);
    setFormTitle('');
    setFormVisualId(null);
    setFormAmount('');
    setIsServiceFeeEnabled(false);
    setFeePercentInput('');
    setFeeLabelInput('Service fee');
    setFormCurrencyWithReason(tripBaseCurrency, 'open-add-form');
    setUseCustomExchangeRate(false);
    setCustomExchangeRateInput('');
    setFormPayer(currentMember.id);
    setFormDate(localDateKey());
    setFormParticipants(activeIds);
    setFormSplitMethod('equal');
    initializeCustomSplits(activeIds);
    setFormNotes('');
    setEditingExpense(null);
    resetFormView('open-add-form');
    onSetAddingExpense(true);
  };

  const handleOpenEditForm = (expense: Expense) => {
    if (isReadOnly || blockingSettlements(expense, settlements).length) return;

    clearReceiptImportSession();
    const expenseSplits = splits.filter(s => s.expense_id === expense.id);
    const participantIds = expenseSplits.map(s => s.member_id);
    const expenseSubtotal = expense.subtotal_amount ?? expense.amount;
    const expenseFeePercent = expense.fee_percent ?? 0;
    const hasExpenseFee = expenseFeePercent > 0 || (expense.fee_amount ?? 0) > 0;
    const expenseConvertedSubtotal = calculateConvertedAmount(expenseSubtotal, expense.exchange_rate_to_base);
    const equalsResult = calculateSmartCustomSplitsWithFee({
      subtotalBaseAmount: expenseConvertedSubtotal,
      finalBaseAmount: expense.converted_amount,
      participantIds,
      manualSubtotalAmounts: {},
    }).splits;
    let isSplitEqual = true;
    const custom: Record<string, string> = {};

    approvedMembers.forEach(member => {
      const split = expenseSplits.find(s => s.member_id === member.id);
      const splitAmount = hasExpenseFee
        ? split?.subtotal_amount_owed ?? split?.amount_owed
        : split?.amount_owed;
      custom[member.id] = splitAmount !== undefined ? splitAmount.toString() : '';
    });

    for (const split of expenseSplits) {
      const equalSplit = equalsResult.find(item => item.member_id === split.member_id);
      if (!equalSplit || Math.round(equalSplit.amount_owed * 100) !== Math.round(split.amount_owed * 100)) {
        isSplitEqual = false;
        break;
      }
    }

    captureSnapshot.current = true;
    setEditingExpense(expense);
    setFormTitle(expense.title);
    setFormVisualId(readExpenseVisualPreference(trip.id, expense.title));
    setFormAmount(expenseSubtotal.toString());
    setIsServiceFeeEnabled(hasExpenseFee);
    setFeePercentInput(hasExpenseFee ? expenseFeePercent.toString() : '');
    setFeeLabelInput(expense.fee_label || 'Service fee');
    setFormCurrencyWithReason(expense.currency, 'open-edit-form');
    if (expense.currency === tripBaseCurrency) {
      setUseCustomExchangeRate(false);
      setCustomExchangeRateInput('');
    } else {
      setUseCustomExchangeRate(true);
      setCustomExchangeRateInput(expense.exchange_rate_to_base.toString());
    }
    setFormPayer(expense.paid_by_member_id);
    setFormDate(expense.expense_date);
    setFormNotes(expense.notes || '');
    setFormParticipants(participantIds);
    setFormSplitMethod(isSplitEqual ? 'equal' : 'custom');
    setFormCustomSplits(custom);
    setFormStepWithReason('basic', 'open-edit-form');
    setShowCustomizeSplit(!isSplitEqual);
    setShowMoreOptions(expense.currency !== tripBaseCurrency || Boolean(expense.notes) || hasExpenseFee);
    setFormError(null);
    onSetAddingExpense(false);
    onSetSelectedExpenseId(null);
  };

  const handleApplyReceiptDraft = (draft: ReceiptExpenseDraft) => {
    const customSplits: Record<string, string> = {};
    draft.participantIds.forEach(memberId => {
      customSplits[memberId] = ((draft.baseShareMinorByMember[memberId] ?? 0) / 100).toFixed(2);
    });

    setFormTitle(draft.title);
    setFormAmount((draft.totalMinor / 100).toFixed(2));
    setFormCurrencyWithReason(draft.currency, 'receipt-import');
    setFormDate(draft.expenseDate);
    setFormPayer(draft.payerId);
    setIsServiceFeeEnabled(false);
    setFeePercentInput('');
    setFeeLabelInput('Service fee');
    setFormParticipants(draft.participantIds);
    setFormSplitMethod('custom');
    setFormCustomSplits(customSplits);
    setUseCustomExchangeRate(draft.rateMode === 'custom');
    setCustomExchangeRateInput(
      draft.rateMode === 'custom' ? draft.exchangeRateToBase.toString() : '',
    );
    setShowCustomizeSplit(true);
    setShowMoreOptions(draft.currency !== tripBaseCurrency || draft.rateMode === 'custom');
    setFormError(null);
    setHasReceiptImportSession(true);
    setHasAppliedReceiptDraft(true);
    setIsReceiptImportOpen(false);
    setFormStepWithReason('preview', 'receipt-import-applied');
  };

  const validateBasicFields = () => {
    if (!formTitle.trim()) {
      setValidationError('What was it for? Enter a description.', 'input-expense-title');
      return false;
    }

    const amount = parsePositiveMoney(formAmount);
    if (amount === null) {
      setValidationError(isServiceFeeEnabled ? 'Subtotal before fee must be greater than zero' : 'Amount must be greater than zero', 'input-expense-amount');
      return false;
    }

    if (!hasValidFeePercent) {
      setValidationError('Fee % must be between 0 and 100', 'input-fee-percent');
      return false;
    }

    if (!formPayer) {
      setValidationError('Paid by: choose a payer', 'select-expense-payer');
      return false;
    }

    if (formParticipants.length === 0) {
      setValidationError('Select at least one participant', 'expense-participants');
      return false;
    }
    if (!isValidExpenseDate(formDate)) {
      setValidationError('Expense date must be a valid date in YYYY-MM-DD format', 'input-expense-date');
      return false;
    }
    setFieldErrors({});
    setFormError(null);
    return true;
  };

  const handleContinueToPreview = (event?: React.MouseEvent<HTMLButtonElement>) => {
    event?.preventDefault();
    event?.stopPropagation();
    submitSourceRef.current = null;

    if (!validateBasicFields()) return;

    if (formCurrency !== tripBaseCurrency && !hasValidRate) {
      if (useCustomExchangeRate) setFieldErrors({ 'input-exchange-rate': 'Custom exchange rate must be greater than zero' });
      setFormStepWithReason('preview', 'continue-missing-rate');
      return;
    }

    setFormError(null);
    setFormStepWithReason('preview', 'continue');
  };

  const buildSplitsList = (): ExpenseSplitInput[] | null => {
    if (formParticipants.length === 0) {
      setBlockingError('At least one participant must be selected');
      return null;
    }

    if (!hasValidConvertedAmount) {
      setBlockingError('Enter a valid amount and exchange rate first');
      return null;
    }

    if (formSplitMethod === 'equal') {
      if (!equalSplitResult.isValid) {
        setBlockingError(equalSplitResult.error ?? 'Could not calculate equal splits for this total.');
        return null;
      }
      return equalSplitResult.splits;
    }

    if (!smartCustomSplitResult.isValid) {
      setFormError(null);
      requestAnimationFrame(() => document.getElementById(`input-custom-split-${formParticipants[0]}`)?.focus());
      return null;
    }

    return smartCustomSplitResult.splits;
  };

  const handleFormSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const submitSource = submitSourceRef.current;

    if (formStep !== 'preview' || submitSource !== 'save-expense') {
      submitSourceRef.current = null;
      return;
    }

    if (isSaving) return;

    if (!validateBasicFields()) {
      submitSourceRef.current = null;
      return;
    }

    if (editingExpense && financialState === financialSnapshot.current) {
      setIsSaving(true);
      try {
        await onUpdateExpenseMetadata(editingExpense.id, formTitle.trim(), formDate, formNotes.trim());
        if (formVisualId) writeExpenseVisualPreference(trip.id, formTitle.trim(), formVisualId);
        closeForm();
      } catch (error) { setBlockingError(getBlockingErrorMessage(error, 'Could not save this expense')); }
      finally { setIsSaving(false); submitSourceRef.current = null; }
      return;
    }

    const amount = amountValue;
    const feeInput: ExpenseFeeInput = {
      subtotal_amount: subtotalValue,
      fee_percent: isServiceFeeEnabled ? feePercentValue : 0,
      fee_label: isServiceFeeEnabled ? (feeLabelInput.trim() || 'Service fee') : null,
    };
    const exchangeRate = activeExchangeRate;
    if (exchangeRate === null || !Number.isFinite(exchangeRate) || exchangeRate <= 0) {
      if (useCustomExchangeRate) setFieldErrors({ 'input-exchange-rate': 'Custom exchange rate must be greater than zero' });
      requestAnimationFrame(() => document.getElementById('input-exchange-rate')?.focus());
      setFormStepWithReason('preview', 'submit-invalid-rate');
      submitSourceRef.current = null;
      return;
    }

    const splitsList = buildSplitsList();
    if (!splitsList) {
      setFormStepWithReason('preview', 'submit-invalid-splits');
      setShowCustomizeSplit(true);
      submitSourceRef.current = null;
      return;
    }

    setIsSaving(true);
    try {
      if (editingExpense) {
        await onUpdateExpense(
          editingExpense.id,
          formTitle.trim(),
          amount,
          formCurrency,
          exchangeRate,
          convertedAmount,
          formPayer,
          formDate,
          formNotes.trim(),
          splitsList,
          feeInput
        );
      } else {
        await onCreateExpense(
          formTitle.trim(),
          amount,
          formCurrency,
          exchangeRate,
          convertedAmount,
          formPayer,
          formDate,
          formNotes.trim(),
          splitsList,
          feeInput
        );
      }

      if (formVisualId) {
        writeExpenseVisualPreference(trip.id, formTitle.trim(), formVisualId);
      }

      closeForm();
    } catch (error) {
      console.error(error);
      setBlockingError(getBlockingErrorMessage(error, 'Could not save this expense'));
    } finally {
      submitSourceRef.current = null;
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedExpenseIdForDetail) return;
    if (detailBlockingSettlements.length > 0) {
      setBlockingError(
        `Void ${detailBlockingSettlements.length} remaining paid settlement${detailBlockingSettlements.length === 1 ? '' : 's'} in Balances before deleting this expense.`
      );
      return;
    }
    setIsSaving(true);
    try {
      await onDeleteExpense(selectedExpenseIdForDetail);
      setShowDeleteConfirm(false);
      onSetSelectedExpenseId(null);
    } catch (error) {
      console.error(error);
      setBlockingError(getBlockingErrorMessage(error, 'Could not delete this expense'));
    } finally {
      setIsSaving(false);
    }
  };

  const toggleParticipant = (memberId: string) => {
    setFormParticipants(prev => {
      if (prev.includes(memberId)) {
        setFormCustomSplits(current => {
          const next = { ...current };
          delete next[memberId];
          return next;
        });
        return prev.filter(id => id !== memberId);
      }
      return [...prev, memberId];
    });
  };

  const isFormOpen = isAddingExpense || Boolean(editingExpense);

  useEffect(() => {
    if (isFormOpen) return;
    setIsReceiptImportOpen(false);
    setHasReceiptImportSession(false);
    setHasAppliedReceiptDraft(false);
  }, [isFormOpen]);

  useLayoutEffect(() => {
    if (!isFormOpen) return;
    formScrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [editingExpense?.id, formStep, isFormOpen]);
  const readOnlyMessage = (trip.status ?? 'active') === 'closed'
    ? 'This group is closed and read-only. Expenses can still be viewed, but they cannot be added, edited, or deleted.'
    : 'This group is being closed. Cancel the close request before changing expenses.';
  const payerName = approvedMembers.find(member => member.id === formPayer)?.display_name ?? 'Unknown';
  const formPayerMember = approvedMembers.find(member => member.id === formPayer);
  const participantSummary = formParticipants.length === approvedMembers.length
    ? 'Everyone'
    : `${formParticipants.length} people`;
  const firstEqualSplit = equalPreviewSplits[0]?.amount_owed ?? 0;
  const customSplitTotal = smartCustomSplitResult.splits.reduce((sum, item) => sum + item.amount_owed, 0);
  const convertedTotalDisplay = hasValidConvertedAmount
    ? formatDisplayMoney(convertedAmount, tripBaseCurrency, displayCurrency, safeExchangeRates, trip.id)
    : null;
  const customSplitTotalDisplay = formatDisplayMoney(
    customSplitTotal,
    tripBaseCurrency,
    displayCurrency,
    safeExchangeRates,
    trip.id
  );
  const rateSourceText = isBaseCurrencyExpense
    ? 'Same as base currency'
    : useCustomExchangeRate
      ? activeExchangeRate
        ? `Using custom rate: 1 ${formCurrency} = ${activeExchangeRate.toString()} ${tripBaseCurrency}`
        : 'Enter a custom exchange rate'
      : tripExchangeRate
        ? `Using group rate: 1 ${formCurrency} = ${tripExchangeRate.toString()} ${tripBaseCurrency}`
        : `No group exchange rate set for ${formCurrency} -> ${tripBaseCurrency}`;

  const splitErrorMessage = !hasValidConvertedAmount
    ? 'Enter an amount and exchange rate to calculate shares.'
    : formParticipants.length === 0
      ? 'Select at least one participant.'
      : smartCustomSplitResult.error?.includes('zero or positive')
        ? 'Enter shares as zero or positive amounts with up to two decimals.'
        : smartCustomSplitResult.remainingAmount !== 0
          ? splitAllocationMessage(smartCustomSplitResult.remainingAmount, tripBaseCurrency)
          : 'Check that the shares match the expense total.';

  const splitEditor = (
    <section id="expense-split-editor" tabIndex={-1} className="rounded-3xl bg-[var(--color-surface)] border border-[var(--color-border)] p-4 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[var(--color-text)]">Customize split</h3>
          <p className="text-[11px] text-[var(--color-muted)] mt-0.5">
            {isServiceFeeEnabled
              ? `Enter pre-fee shares in ${tripBaseCurrency}. Parité adds the service fee automatically.`
              : `Split amounts are in ${tripBaseCurrency}. Personal display currency is only a preview.`}
          </p>
        </div>
        <button
          type="button"
          id="btn-split-all-match"
          onClick={() => {
            const allIds = approvedMembers.map(member => member.id);
            setFormParticipants(allIds);
            setFormCustomSplits(prev => {
              const next: Record<string, string> = {};
              allIds.forEach(id => {
                next[id] = formParticipants.includes(id) ? prev[id] ?? '' : '';
              });
              return next;
            });
          }}
          className="text-[10px] font-bold text-[var(--color-positive)] bg-[var(--color-wash-beige)] border border-[var(--color-border)] px-3 py-2 rounded-xl cursor-pointer"
        >
          Select all
        </button>
      </div>

      <div className="grid gap-2 md:grid-cols-2">
        {approvedMembers.map(member => {
          const isChecked = formParticipants.includes(member.id);
          return (
            <button
              type="button"
              key={member.id}
              id={`checkbox-participant-${member.id}`}
              aria-pressed={isChecked}
              onClick={() => toggleParticipant(member.id)}
              className={`min-h-11 rounded-2xl border px-3 py-2 flex items-center gap-3 text-left cursor-pointer ${
                isChecked
                  ? 'bg-[var(--color-wash-beige)] border-[var(--color-border)] text-[var(--color-text)]'
                  : 'bg-[var(--color-app-background)] border-[var(--color-border)] text-[var(--color-muted)]'
              }`}
            >
              <span className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                isChecked ? 'bg-[var(--color-action)] border-indigo-600 text-[var(--color-on-action)]' : 'border-[var(--color-border)]'
              }`}>
                {isChecked && <Check className="w-3.5 h-3.5" />}
              </span>
              <MemberAvatar member={member} size="xs" />
              <span className="text-sm font-semibold truncate">{member.display_name}</span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-2 bg-[var(--color-app-background)] border border-[var(--color-border)] p-1 rounded-2xl">
        <button
          type="button"
          id="btn-split-equal"
          onClick={() => {
            setFormSplitMethod('equal');
            initializeCustomSplits(formParticipants);
          }}
          className={`min-h-10 rounded-xl text-xs font-bold cursor-pointer ${
            formSplitMethod === 'equal' ? 'bg-[var(--color-action)] text-[var(--color-on-action)]' : 'text-[var(--color-muted)]'
          }`}
        >
          Equal
        </button>
        <button
          type="button"
          id="btn-split-custom"
          onClick={() => setFormSplitMethod('custom')}
          className={`min-h-10 rounded-xl text-xs font-bold cursor-pointer ${
            formSplitMethod === 'custom' ? 'bg-[var(--color-action)] text-[var(--color-on-action)]' : 'text-[var(--color-muted)]'
          }`}
        >
          Custom
        </button>
      </div>

      {formSplitMethod === 'equal' ? (
        <div className="grid gap-2 lg:grid-cols-2">
          {equalPreviewSplits.map(item => {
            const member = approvedMembers.find(m => m.id === item.member_id);
            return (
              <div key={item.member_id} className="flex items-center justify-between gap-3 text-xs text-[var(--color-muted)]">
                <span className="flex min-w-0 items-center gap-2 truncate">
                  <MemberAvatar member={member} size="xs" />
                  <span className="truncate">{member?.display_name ?? 'Participant'}</span>
                </span>
                <span className="font-mono font-bold text-[var(--color-text)]">
                  {item.amount_owed.toFixed(2)} {tripBaseCurrency}
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                initializeCustomSplits(formParticipants);
                setFormSplitMethod('equal');
                setFormError(null);
              }}
              className="text-[10px] font-bold text-[var(--color-text)] bg-[var(--color-app-background)] border border-[var(--color-border)] px-3 py-2 rounded-xl cursor-pointer"
            >
              Reset equal split
            </button>
            <button
              type="button"
              onClick={() => {
                initializeCustomSplits(formParticipants);
                setFormError(null);
              }}
              className="text-[10px] font-bold text-[var(--color-positive)] bg-[var(--color-wash-beige)] border border-[var(--color-border)] px-3 py-2 rounded-xl cursor-pointer"
            >
              Clear manual amounts
            </button>
          </div>
          <div className={`rounded-2xl border px-3 py-2 text-[11px] ${
            smartCustomSplitResult.isValid
              ? 'bg-[var(--color-app-background)] border-[var(--color-border)] text-[var(--color-muted)]'
              : 'bg-[var(--color-negative-soft)] border-[var(--color-negative)] text-[var(--color-negative)] font-bold'
          }`}>
            <div className="mb-2 border-b border-[var(--color-border)] pb-2">
              <p className="font-mono text-[var(--color-text)]">
                Total: {hasValidConvertedAmount ? convertedAmount.toFixed(2) : '--'} {tripBaseCurrency}
              </p>
              {isServiceFeeEnabled && (
                <>
                  <p className="font-mono text-[var(--color-muted)] mt-1">
                    Pre-fee subtotal: {Number.isFinite(convertedSubtotalAmount) ? convertedSubtotalAmount.toFixed(2) : '--'} {tripBaseCurrency}
                  </p>
                  <p className="font-mono text-[var(--color-muted)] mt-1">
                    Service fee: {Number.isFinite(convertedFeeAmount) ? convertedFeeAmount.toFixed(2) : '--'} {tripBaseCurrency}
                  </p>
                </>
              )}
              {convertedTotalDisplay?.converted && (
                <p className="font-mono text-[var(--color-positive)] mt-1">
                  {convertedTotalDisplay.primary}
                </p>
              )}
              {convertedTotalDisplay?.helper && (
                <p className="mt-1">{convertedTotalDisplay.helper}</p>
              )}
            </div>
            <p>
              {smartCustomSplitResult.isValid ? (smartCustomSplitResult.autoParticipantCount > 0 ? `${tripBaseCurrency} ${smartCustomSplitResult.remainingAmount.toFixed(2)} assigned automatically · Fully allocated` : 'Fully allocated') : splitErrorMessage}
            </p>
          </div>
          <div className="grid gap-2 lg:grid-cols-2">
            {formParticipants.map(participantId => {
              const member = approvedMembers.find(m => m.id === participantId);
              const splitRow = smartCustomSplitResult.rows.find(row => row.member_id === participantId);
              const manualValue = formCustomSplits[participantId] ?? '';
              const isManual = manualValue.trim() !== '' && splitRow?.mode === 'manual';
              const displaySplit = splitRow?.amount_owed ?? 0;
              const displaySubtotalSplit = splitRow?.subtotal_amount_owed ?? displaySplit;
              const displayFeeSplit = splitRow?.fee_amount_owed ?? 0;
              const displaySplitEquivalent = formatDisplayMoney(
                displaySplit,
                tripBaseCurrency,
                displayCurrency,
                safeExchangeRates,
                trip.id
              );
              return (
                <label key={participantId} className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--color-app-background)] border border-[var(--color-border)] px-3 py-2">
                  <span className="flex min-w-0 items-center gap-2.5">
                    <MemberAvatar member={member} size="xs" />
                    <span className="min-w-0">
                      <span className="text-sm font-semibold text-[var(--color-text)] truncate block">
                        {member?.display_name ?? 'Participant'}
                      </span>
                      <span className={`text-[10px] font-bold uppercase mt-1 inline-block ${
                        isManual ? 'text-[var(--color-positive)]' : 'text-[var(--color-muted)]'
                      }`}>
                        {isManual ? 'Manual' : 'Auto'}
                      </span>
                      {!isManual && (
                        <span className="text-[10px] text-[var(--color-muted)] font-mono block mt-0.5">
                          Auto {displaySubtotalSplit.toFixed(2)} {tripBaseCurrency}
                        </span>
                      )}
                      {isServiceFeeEnabled && (
                        <span className="text-[10px] text-[var(--color-muted)] font-mono block mt-0.5">
                          +{displayFeeSplit.toFixed(2)} fee = {displaySplit.toFixed(2)} {tripBaseCurrency}
                        </span>
                      )}
                      {displaySplitEquivalent.converted && (
                        <span className="text-[10px] text-[var(--color-muted)] font-mono block mt-0.5">
                          {displaySplit.toFixed(2)} {tripBaseCurrency} {displaySplitEquivalent.primary}
                        </span>
                      )}
                    </span>
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    <input
                      type="text"
                      inputMode="decimal"
                      id={`input-custom-split-${participantId}`}
                      aria-label={`${member?.display_name ?? "Participant"} share in ${tripBaseCurrency}`}
                      value={manualValue}
                      onChange={event => {
                        const nextValue = normalizeDecimalInput(event.target.value);
                        if (isMoneyInputValue(nextValue)) {
                          setFormCustomSplits(prev => ({
                            ...prev,
                            [participantId]: nextValue,
                          }));
                        }
                      }}
                      placeholder={displaySubtotalSplit.toFixed(2)}
                      className="w-24 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-xl px-3 py-2 font-mono text-xs text-right text-[var(--color-text)] focus:border-indigo-500 focus:outline-none"
                    />
                    <span className="text-[10px] font-mono text-[var(--color-muted)]">{tripBaseCurrency}</span>
                  </span>
                </label>
              );
            })}
          </div>
          <div className="flex justify-between border-t border-[var(--color-border)] pt-3 text-xs">
            <span className="text-[var(--color-muted)]">Calculated total</span>
            <span className="font-mono text-[var(--color-text)] text-right">
              <span className="block">
                {customSplitTotal.toFixed(2)}
                {' / '}
                {hasValidConvertedAmount ? convertedAmount.toFixed(2) : '--'} {tripBaseCurrency}
              </span>
              {customSplitTotalDisplay.converted && (
                <span className="block text-[10px] text-[var(--color-muted)] mt-0.5">
                  {customSplitTotalDisplay.primary}
                </span>
              )}
            </span>
          </div>
        </div>
      )}
    </section>
  );

  return (
    <div className={`relative flex h-full min-h-0 flex-col overflow-hidden ${isFormOpen ? '' : 'animate-fade-in'}`}>
      {isFormOpen ? createPortal(
        <form
          noValidate onSubmit={handleFormSubmit}
          className="parite-shell fixed inset-0 z-[70] mx-auto flex h-[100dvh] min-h-0 w-full max-w-md flex-col bg-[var(--color-app-background)] font-sans md:inset-6 md:h-auto md:max-w-6xl md:overflow-hidden md:rounded-3xl md:border md:border-black/10 md:shadow-2xl"
        >
          <div
            className="sticky top-0 z-10 flex shrink-0 items-center justify-between gap-3 border-b border-black/10 bg-white/95 px-4 pb-3 pt-3 backdrop-blur md:px-6 lg:px-8"
            style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}
          >
            <button
              type="button"
              onClick={closeForm}
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-black/10 bg-white text-[var(--color-muted)] transition active:scale-95"
              aria-label="Cancel expense form"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="min-w-0 text-center">
              <h2 id="expense-form-title" className="font-display text-sm font-bold text-slate-900">
                {editingExpense ? 'Edit expense' : 'Add expense'}
              </h2>
              <p className="mt-0.5 text-[10px] text-[var(--color-muted)]">
                {formStep === 'basic' ? 'Value first, then the details' : 'Review and save'}
              </p>
            </div>
            <div className="w-10" />
          </div>

          <div
            ref={formScrollRef}
            className="no-scrollbar min-h-0 flex-1 overscroll-contain overflow-y-auto px-4 py-5 scroll-pb-6 md:px-6 lg:px-8"
          >
            {formError && (
              <div role="alert" className="mx-auto mb-4 max-w-4xl bg-[var(--color-negative-soft)] border border-[var(--color-negative)] text-[var(--color-negative)] p-3 rounded-2xl text-xs font-bold flex gap-2 items-start">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            {isReceiptImportEnabled && !editingExpense && (
              <section className="mx-auto mb-4 flex w-full max-w-4xl items-center gap-3 rounded-2xl border border-[var(--color-positive)]/45 bg-[var(--color-positive-soft)] p-3 shadow-sm">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-[var(--color-positive)] shadow-sm">
                  <Receipt className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-slate-900">
                    {hasAppliedReceiptDraft
                      ? 'Receipt split applied'
                      : hasReceiptImportSession
                        ? 'Receipt scan in progress'
                        : 'Split from a receipt'}
                  </p>
                  <p className="mt-0.5 text-[10px] leading-4 text-[var(--color-muted)]">
                    {hasAppliedReceiptDraft
                      ? 'Review items before saving. The photo and rows are still temporary.'
                      : hasReceiptImportSession
                        ? 'Continue checking items and assigning people.'
                        : 'Read item rows, assign people, then return to this preview.'}
                  </p>
                </div>
                <button
                  type="button"
                  onPointerEnter={receiptImportLoader.preload}
                  onFocus={receiptImportLoader.preload}
                  onClick={() => {
                    setHasReceiptImportSession(true);
                    setIsReceiptImportOpen(true);
                  }}
                  className="min-h-11 shrink-0 rounded-xl bg-[var(--color-action)] px-3 text-xs font-bold text-[var(--color-on-action)]"
                >
                  {hasReceiptImportSession ? 'Review' : 'Scan'}
                </button>
              </section>
            )}

            {formStep === 'basic' ? (
              <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
                <section className="rounded-2xl border border-black/10 bg-white p-4 shadow-sm">
                  <div className="grid grid-cols-[minmax(0,1fr)_96px] gap-3">
                    <div>
                      <label htmlFor="input-expense-amount" className="mb-2 block text-xs font-semibold text-[var(--color-muted)]">
                        {isServiceFeeEnabled ? 'Subtotal before fee' : 'Amount'}
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        required
                        id="input-expense-amount" aria-invalid={Boolean(fieldErrors["input-expense-amount"]) } aria-describedby="input-expense-amount-error"
                        value={formAmount}
                        onChange={event => {
                          const nextValue = normalizeDecimalInput(event.target.value);
                          if (isMoneyInputValue(nextValue)) setFormAmount(nextValue);
                        }}
                        placeholder="0.00"
                        className="w-full border-0 border-b-2 border-[var(--color-positive)] bg-transparent px-1 py-2 font-mono text-4xl font-bold text-slate-900 placeholder-slate-300 focus:border-[var(--color-positive)] focus:outline-none"
                      />
                      {fieldError('input-expense-amount')}
                    </div>

                    <div>
                      <label htmlFor="select-expense-currency" className="mb-2 block text-xs font-semibold text-[var(--color-muted)]">Currency</label>
                      <select
                        value={formCurrency}
                        id="select-expense-currency"
                        onChange={event => setFormCurrencyWithReason(event.target.value as Currency, 'basic-currency-select')}
                        className="min-h-12 w-full cursor-pointer rounded-2xl border border-black/10 bg-[var(--color-app-background)] px-3 py-3 text-sm font-bold text-slate-800 focus:border-[var(--color-positive)] focus:outline-none"
                      >
                        {SUPPORTED_CURRENCIES.map(currency => (
                          <option key={currency} value={currency}>{currency}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {isServiceFeeEnabled && hasValidAmount && (
                    <p className="mt-3 text-right text-[11px] font-medium text-[var(--color-muted)]">
                      Total with fee <span className="font-mono font-bold text-slate-800">{amountValue.toFixed(2)} {formCurrency}</span>
                    </p>
                  )}
                </section>

                <section className="grid grid-cols-2 gap-2 rounded-2xl border border-black/10 bg-white p-2.5 shadow-sm">
                  <button type="button" onClick={() => document.getElementById("select-expense-payer")?.focus()} className="flex min-w-0 items-center gap-2 rounded-2xl bg-[var(--color-positive-soft)] px-3 py-2.5 text-left">
                    <MemberAvatar member={formPayerMember} size="xs" />
                    <span className="min-w-0">
                      <span className="block text-[10px] font-medium text-[var(--color-muted)]">Paid by</span>
                      <span className="block truncate text-xs font-bold text-slate-800">
                        {formPayer === currentMember.id ? 'You' : payerName}
                      </span>
                    </span>
                  </button>
                  <button type="button" aria-expanded={showCustomizeSplit} onClick={() => { setShowCustomizeSplit(true); requestAnimationFrame(() => document.getElementById("expense-split-editor")?.focus()); }} className="text-left min-w-0 rounded-2xl bg-[var(--color-wash-beige)] px-3 py-2.5">
                    <span className="block text-[10px] font-medium text-[var(--color-muted)]">
                      {formSplitMethod === 'equal' ? 'Split equally' : 'Custom split'}
                    </span>
                    <span className="block truncate text-xs font-bold text-slate-800">{participantSummary} · Edit</span>
                  </button>
                </section>

                <section className="rounded-2xl border border-black/10 bg-white p-4 shadow-sm">
                  <label htmlFor="input-expense-title" className="mb-2 block text-xs font-semibold text-[var(--color-muted)]">What was it for?</label>
                  <input
                    type="text"
                    id="input-expense-title" aria-invalid={Boolean(fieldErrors["input-expense-title"]) } aria-describedby="input-expense-title-error"
                    required
                    value={formTitle}
                    onChange={event => setFormTitle(event.target.value)}
                    placeholder="Dinner, taxi, tickets"
                    className="min-h-12 w-full rounded-2xl border border-black/10 bg-[var(--color-app-background)] px-4 py-3 text-sm text-slate-900 placeholder-slate-400 focus:border-[var(--color-positive)] focus:outline-none"
                  />
                      {fieldError('input-expense-title')}
                  <div className="mt-4">
                    <label htmlFor="input-expense-date" className="mb-2 block text-xs font-semibold text-[var(--color-muted)]">Expense date</label>
                    {/* Capture native date input immediately, before change is committed. */}
                    <input id="input-expense-date" type="date" required
                      value={formDate} onInput={event => setFormDate(event.currentTarget.value)} onChange={event => setFormDate(event.target.value)}
                      aria-invalid={Boolean(fieldErrors['input-expense-date'])} aria-describedby="expense-date-hint input-expense-date-error"
                      className="min-h-12 w-full rounded-2xl border border-black/10 bg-[var(--color-app-background)] px-4 py-3 font-mono text-sm" />
                    <p id="expense-date-hint" className="mt-1 text-[11px] text-[var(--color-muted)]">Use the purchase date, including past dates.</p>
                    {fieldError('input-expense-date')}
                  </div>
                </section>

                <section className="rounded-2xl border border-black/10 bg-white p-4 shadow-sm">
                  <label htmlFor="select-expense-payer" className="mb-2 block text-xs font-semibold text-[var(--color-muted)]">Paid by</label>
                  <div className="flex items-center gap-3">
                    <MemberAvatar member={formPayerMember} size="md" />
                    <select
                      value={formPayer}
                      id="select-expense-payer" aria-invalid={Boolean(fieldErrors["select-expense-payer"]) } aria-describedby="select-expense-payer-error"
                      onChange={event => setFormPayer(event.target.value)}
                      className="min-h-12 min-w-0 flex-1 cursor-pointer rounded-2xl border border-black/10 bg-[var(--color-app-background)] px-4 py-3 text-sm text-slate-900 focus:border-[var(--color-positive)] focus:outline-none"
                    >
                      {approvedMembers.map(member => (
                        <option key={member.id} value={member.id}>
                          {member.display_name}{member.id === currentMember.id ? ' (You)' : ''}
                        </option>
                      ))}
                    </select>
                    {fieldError('select-expense-payer')}
                  </div>
                </section>

                <section id="expense-participants" tabIndex={-1} className="rounded-2xl border border-black/10 bg-white p-4">
                  <h3 className="text-sm font-bold">Participants · {formSplitMethod === 'equal' ? 'Equal split' : 'Custom split'}</h3>
                  <div className={`${showCustomizeSplit ? "hidden" : "flex"} mt-3 flex-wrap gap-2`}>{approvedMembers.map(member => <button key={member.id} type="button"
                    aria-pressed={formParticipants.includes(member.id)} onClick={() => toggleParticipant(member.id)}
                    className={`min-h-11 rounded-xl border px-3 text-xs ${formParticipants.includes(member.id) ? 'bg-[var(--color-positive-soft)] border-[var(--color-positive)]' : 'border-black/10'}`}>{member.display_name}</button>)}</div>
                  <button type="button" className="mt-3 min-h-10 text-xs font-bold text-[var(--color-positive)]" onClick={() => setShowCustomizeSplit(value => !value)}>Edit split amounts</button>
                  {formParticipants.length === 0 && <p role="alert" className="text-xs text-[var(--color-negative)]">Select at least one participant</p>}
                </section>
                {showCustomizeSplit && splitEditor}
                <details className="rounded-2xl border border-black/10 bg-white p-4">
                  <summary className="cursor-pointer text-xs font-semibold">Expense icon · Optional</summary>
                  <div className="mt-4">
                    <ExpenseVisualPicker
                      title={formTitle}
                      value={formVisualId}
                      onChange={handleSelectExpenseVisual}
                    />
                  </div>
                </details>

                <section className="flex flex-col gap-3 rounded-2xl border border-black/10 bg-white p-4 shadow-sm">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">Service fee</h3>
                      <p className="mt-0.5 text-[11px] text-[var(--color-muted)]">Optional percentage added to this expense.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsServiceFeeEnabled(prev => {
                          const next = !prev;
                          if (!next) {
                            setFeePercentInput('');
                            setFeeLabelInput('Service fee');
                            initializeCustomSplits(formParticipants);
                          }
                          return next;
                        });
                      }}
                      className={`min-h-10 cursor-pointer rounded-xl px-3 text-xs font-bold ${
                        isServiceFeeEnabled
                          ? 'bg-[var(--color-forest)] text-[var(--color-on-action)]'
                          : 'border border-black/10 bg-[var(--color-app-background)] text-slate-700'
                      }`}
                    >
                      {isServiceFeeEnabled ? 'Remove fee' : 'Add service fee'}
                    </button>
                  </div>

                  {isServiceFeeEnabled && (
                    <div className="flex flex-col gap-3">
                      <div className="grid grid-cols-[1fr_96px] gap-3">
                        <div>
                          <label htmlFor="input-fee-label" className="mb-2 block text-xs font-semibold text-[var(--color-muted)]">Fee label</label>
                          <input
                            type="text"
                            id="input-fee-label" value={feeLabelInput}
                            onChange={event => setFeeLabelInput(event.target.value)}
                            placeholder="Service fee"
                            className="min-h-11 w-full rounded-2xl border border-black/10 bg-[var(--color-app-background)] px-4 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-[var(--color-positive)] focus:outline-none"
                          />
                        </div>
                        <div>
                          <label htmlFor="input-fee-percent" className="mb-2 block text-xs font-semibold text-[var(--color-muted)]">Fee %</label>
                          <input
                            type="text"
                            inputMode="decimal"
                            id="input-fee-percent" aria-invalid={Boolean(fieldErrors["input-fee-percent"]) } aria-describedby="input-fee-percent-error" value={feePercentInput}
                            onChange={event => {
                              const nextValue = normalizeDecimalInput(event.target.value);
                              if (isDecimalInputValue(nextValue)) setFeePercentInput(nextValue);
                            }}
                            placeholder="10"
                            className="min-h-11 w-full rounded-2xl border border-black/10 bg-[var(--color-app-background)] px-3 py-2.5 font-mono text-sm text-slate-900 placeholder-slate-400 focus:border-[var(--color-positive)] focus:outline-none"
                          />
                      {fieldError('input-fee-percent')}
                        </div>
                      </div>

                      <div className={`rounded-2xl border px-3 py-2 text-xs ${
                        hasValidFeePercent
                          ? 'border-black/10 bg-[var(--color-app-background)] text-[var(--color-muted)]'
                          : 'border-[var(--color-negative)] bg-[var(--color-negative-soft)] font-bold text-[var(--color-negative)]'
                      }`}>
                        {hasValidFeePercent ? (
                          <div className="flex items-center justify-between gap-3">
                            <span>Fee <strong className="font-mono text-slate-900">{feeAmountValue.toFixed(2)} {formCurrency}</strong></span>
                            <span>Total <strong className="font-mono text-slate-900">{hasValidAmount ? amountValue.toFixed(2) : '0.00'} {formCurrency}</strong></span>
                          </div>
                        ) : (
                          <p>Service fee must be between 0 and 100 percent.</p>
                        )}
                      </div>
                    </div>
                  )}
                </section>
              </div>
            ) : (
              <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
                <section className="rounded-3xl bg-[var(--color-surface)] border border-[var(--color-border)] p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex min-w-0 items-center gap-3">
                      <ExpenseIcon title={formTitle} visualId={formVisualId} size="lg" />
                      <div className="min-w-0">
                        <p className="text-[10px] uppercase tracking-wider font-bold text-[var(--color-muted)]">
                          Preview
                        </p>
                        <h3 className="text-lg font-bold text-[var(--color-text)] truncate mt-1">{formTitle}</h3>
                        <p className="mt-2 text-xs text-[var(--color-muted)]">Expense date · {formatExpenseDate(formDate)}</p>
                        <span
                          className="mt-1 inline-flex rounded-xl border px-2 py-0.5 text-[10px] font-bold"
                          style={{
                            backgroundColor: formVisualCategory.palette.surface,
                            borderColor: formVisualCategory.palette.border,
                            color: formVisualCategory.palette.foreground,
                          }}
                        >
                          {formVisualCategory.label}
                        </span>
                        <p className="mt-2 flex items-center gap-1.5 text-xs text-[var(--color-muted)]">
                          <MemberAvatar member={formPayerMember} size="xs" />
                          Paid by <span className="font-semibold text-[var(--color-text)]">{payerName}</span>
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono text-lg font-bold text-[var(--color-text)]">
                        {displayAmount.toFixed(2)} {formCurrency}
                      </p>
                      {isServiceFeeEnabled && (
                        <p className="text-[10px] text-[var(--color-muted)] font-mono mt-1">
                          {hasValidAmount ? subtotalValue.toFixed(2) : '--'} + {feeAmountValue.toFixed(2)}
                        </p>
                      )}
                      {formCurrency !== tripBaseCurrency && (
                        <>
                          <p className="text-[10px] text-[var(--color-positive)] font-mono mt-1">
                            {hasValidConvertedAmount ? `${convertedAmount.toFixed(2)} ${tripBaseCurrency}` : 'Enter rate'}
                          </p>
                          {hasValidRate && (
                            <p className="text-[10px] text-[var(--color-muted)] font-mono mt-1">
                              {useCustomExchangeRate ? 'Custom' : 'Group'} rate {rateValue.toString()}
                            </p>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-2xl bg-[var(--color-app-background)] border border-[var(--color-border)] p-3">
                      <p className="text-[var(--color-muted)] mb-1">Split between</p>
                      <p className="text-[var(--color-text)] font-semibold">{participantSummary}</p>
                    </div>
                    <div className="rounded-2xl bg-[var(--color-app-background)] border border-[var(--color-border)] p-3">
                      <p className="text-[var(--color-muted)] mb-1">Each person’s share</p>
                      <p className="text-[var(--color-text)] font-mono font-bold">
                        {formSplitMethod === 'equal'
                          ? hasValidConvertedAmount
                            ? `${firstEqualSplit.toFixed(2)} ${tripBaseCurrency}`
                            : 'Enter rate'
                          : 'Custom'}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 rounded-2xl bg-[var(--color-app-background)] border border-[var(--color-border)] p-3">
                    {isServiceFeeEnabled && (
                      <div className="mb-3 border-b border-[var(--color-border)] pb-3 text-[11px] text-[var(--color-muted)]">
                        <p className="font-mono">
                          Subtotal: <span className="text-[var(--color-text)]">{hasValidAmount ? subtotalValue.toFixed(2) : '--'} {formCurrency}</span>
                        </p>
                        <p className="font-mono mt-1">
                          {(feeLabelInput.trim() || 'Service fee')} {feePercentValue || 0}%:{' '}
                          <span className="text-[var(--color-text)]">{feeAmountValue.toFixed(2)} {formCurrency}</span>
                        </p>
                        <p className="font-mono mt-1">
                          Total: <span className="text-[var(--color-text)]">{hasValidAmount ? amountValue.toFixed(2) : '--'} {formCurrency}</span>
                        </p>
                        {hasValidConvertedAmount && (
                          <>
                            <p className="font-mono mt-1 text-[var(--color-muted)]">
                              Converted subtotal: {convertedSubtotalAmount.toFixed(2)} {tripBaseCurrency}
                            </p>
                            <p className="font-mono mt-1 text-[var(--color-muted)]">
                              Converted fee: {convertedFeeAmount.toFixed(2)} {tripBaseCurrency}
                            </p>
                          </>
                        )}
                      </div>
                    )}
                    <p className="text-[10px] uppercase tracking-wider font-bold text-[var(--color-muted)]">
                      Rate used
                    </p>
                    <p className={`text-xs font-semibold mt-1 ${
                      !isBaseCurrencyExpense && !hasValidRate ? 'text-amber-200' : 'text-[var(--color-text)]'
                    }`}>
                      {rateSourceText}
                    </p>
                    {hasValidConvertedAmount ? (
                      <p className="text-[11px] text-[var(--color-positive)] mt-1 font-mono">
                        {displayAmount.toFixed(2)} {formCurrency} = {convertedAmount.toFixed(2)} {tripBaseCurrency}
                      </p>
                    ) : (
                      <p className="text-[11px] text-[var(--color-muted)] mt-1">
                        Enter a valid amount and rate to preview the converted total.
                      </p>
                    )}
                  </div>

                  <div className="mt-3 rounded-2xl bg-[var(--color-app-background)] border border-[var(--color-border)] p-3">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-[10px] uppercase tracking-wider font-bold text-[var(--color-muted)]">
                          Split preview
                        </p>
                        <p className="text-[11px] text-[var(--color-muted)] mt-1">
                          {formSplitMethod === 'equal' ? 'Equal split' : 'Custom split'} across {participantSummary.toLowerCase()}.
                        </p>
                      </div>
                      <span className="text-[10px] font-mono text-[var(--color-muted)] shrink-0">
                        {tripBaseCurrency}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-col gap-2">
                      {formSplitMethod === 'equal' ? (
                        equalPreviewSplits.length > 0 ? (
                          equalPreviewSplits.map(item => {
                            const member = approvedMembers.find(m => m.id === item.member_id);
                            return (
                              <div key={item.member_id} className="flex items-center justify-between gap-3 text-xs text-[var(--color-muted)]">
                                <span className="flex min-w-0 items-center gap-2">
                                  <MemberAvatar member={member} size="xs" />
                                  <span className="min-w-0 truncate">
                                    {member?.display_name ?? 'Participant'}
                                    {isServiceFeeEnabled && (
                                      <span className="block text-[10px] text-[var(--color-muted)] font-mono mt-0.5">
                                        {item.subtotal_amount_owed?.toFixed(2) ?? '--'} + {item.fee_amount_owed?.toFixed(2) ?? '--'}
                                      </span>
                                    )}
                                  </span>
                                </span>
                                <span className="font-mono font-bold text-[var(--color-text)]">
                                  {item.amount_owed.toFixed(2)} {tripBaseCurrency}
                                </span>
                              </div>
                            );
                          })
                        ) : (
                          <p className="text-xs text-[var(--color-muted)]">Enter a valid amount and rate to preview splits.</p>
                        )
                      ) : (
                        formParticipants.map(participantId => {
                          const member = approvedMembers.find(m => m.id === participantId);
                          const splitRow = smartCustomSplitResult.rows.find(row => row.member_id === participantId);
                          return (
                            <div key={participantId} className="flex items-center justify-between gap-3 text-xs text-[var(--color-muted)]">
                              <span className="flex min-w-0 items-center gap-2">
                                <MemberAvatar member={member} size="xs" />
                                <span className="min-w-0 truncate">
                                  {member?.display_name ?? 'Participant'}
                                  <span className="ml-1 text-[9px] uppercase">
                                    {splitRow?.mode ?? 'auto'}
                                  </span>
                                  {isServiceFeeEnabled && splitRow && (
                                    <span className="block text-[10px] text-[var(--color-muted)] font-mono mt-0.5">
                                      {splitRow.subtotal_amount_owed?.toFixed(2) ?? '--'} + {splitRow.fee_amount_owed?.toFixed(2) ?? '--'}
                                    </span>
                                  )}
                                </span>
                              </span>
                              <span className="font-mono font-bold text-[var(--color-text)]">
                                {splitRow ? splitRow.amount_owed.toFixed(2) : '--'} {tripBaseCurrency}
                              </span>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </section>

                {formCurrency !== tripBaseCurrency && (
                  <section className="rounded-3xl bg-[var(--color-surface)] border border-[var(--color-border)] p-4">
                    {!useCustomExchangeRate && tripExchangeRate && (
                      <div>
                        <p className="text-xs text-[var(--color-text)]">
                          Using group rate:
                        </p>
                        <p className="font-mono text-sm text-[var(--color-positive)] mt-1">
                          1 {formCurrency} = {tripExchangeRate.toString()} {tripBaseCurrency}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setUseCustomExchangeRate(true);
                            setCustomExchangeRateInput('');
                          }}
                          className="mt-3 text-[11px] font-bold text-[var(--color-positive)] cursor-pointer"
                        >
                          Use custom exchange rate
                        </button>
                      </div>
                    )}

                    {!useCustomExchangeRate && !tripExchangeRate && (
                      <div>
                        <p className="text-xs text-amber-200 leading-relaxed">
                          No group exchange rate set for {formCurrency} -&gt; {tripBaseCurrency}. Ask admin to set it or enter a custom rate.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setUseCustomExchangeRate(true);
                            setCustomExchangeRateInput('');
                          }}
                          className="mt-3 text-[11px] font-bold text-[var(--color-positive)] cursor-pointer"
                        >
                          Enter custom rate
                        </button>
                      </div>
                    )}

                    {useCustomExchangeRate && (
                      <div>
                        <label htmlFor="input-exchange-rate" className="block text-xs font-semibold text-[var(--color-text)] mb-2">Custom exchange rate</label>
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono text-[var(--color-muted)]">1 {formCurrency} =</span>
                          <input
                            type="text"
                            inputMode="decimal"
                            id="input-exchange-rate" aria-describedby="input-exchange-rate-error" aria-invalid={Boolean(fieldErrors["input-exchange-rate"])}
                            value={customExchangeRateInput}
                            onChange={event => {
                              const nextValue = normalizeDecimalInput(event.target.value);
                              if (isDecimalInputValue(nextValue)) {
                                setCustomExchangeRateInput(nextValue);
                              }
                            }}
                            placeholder="Required"
                            className="min-w-0 flex-1 bg-[var(--color-app-background)] border border-[var(--color-border)] rounded-2xl px-4 py-3 font-mono text-sm text-[var(--color-text)] focus:border-indigo-500 focus:outline-none"
                          />
                          <span className="text-xs font-mono text-[var(--color-muted)]">{tripBaseCurrency}</span>
                        </div>
                        {fieldError("input-exchange-rate")}
                        {tripExchangeRate && (
                          <button
                            type="button"
                            onClick={() => {
                              setUseCustomExchangeRate(false);
                              setCustomExchangeRateInput('');
                            }}
                            className="mt-3 text-[11px] font-bold text-[var(--color-positive)] cursor-pointer"
                          >
                            Use group rate
                          </button>
                        )}
                      </div>
                    )}
                  </section>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setShowCustomizeSplit(prev => !prev)}
                    className={`min-h-12 rounded-2xl border px-3 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer ${
                      showCustomizeSplit
                        ? 'bg-[var(--color-action)] border-indigo-500 text-[var(--color-on-action)]'
                        : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text)]'
                    }`}
                  >
                    <Users className="w-4 h-4" />
                    Customize Split
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowMoreOptions(prev => !prev)}
                    className={`min-h-12 rounded-2xl border px-3 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer ${
                      showMoreOptions
                        ? 'bg-[var(--color-action)] border-indigo-500 text-[var(--color-on-action)]'
                        : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text)]'
                    }`}
                  >
                    <SlidersHorizontal className="w-4 h-4" />
                    More
                  </button>
                </div>

                {showCustomizeSplit && splitEditor}

                {showMoreOptions && (
                  <section className="rounded-3xl bg-[var(--color-surface)] border border-[var(--color-border)] p-4 flex flex-col gap-4">
                    <h3 className="text-sm font-bold text-[var(--color-text)]">More options</h3>

                    <div>
                      <label htmlFor="input-expense-notes" className="block text-xs font-semibold text-[var(--color-text)] mb-2">Notes</label>
                      <textarea
                        value={formNotes}
                        id="input-expense-notes"
                        onChange={event => setFormNotes(event.target.value)}
                        placeholder="Optional memo"
                        rows={3}
                        className="w-full bg-[var(--color-app-background)] border border-[var(--color-border)] rounded-2xl px-4 py-3 text-sm text-[var(--color-text)] placeholder-slate-600 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </section>
                )}
              </div>
            )}
          </div>

          <div
            className="flex shrink-0 justify-center gap-3 border-t border-black/10 bg-white p-4 md:px-6 lg:px-8"
            style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
          >
            {formStep === 'basic' ? (
              <>
                <button
                  type="button"
                  onClick={closeForm}
                  className="min-h-12 flex-1 cursor-pointer rounded-2xl border border-black/10 bg-[var(--color-app-background)] text-sm font-bold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleContinueToPreview}
                  className="min-h-12 flex-[1.4] cursor-pointer rounded-2xl bg-[var(--color-action)] text-sm font-bold text-[var(--color-on-action)] shadow-sm"
                >
                  Continue
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setFormStepWithReason('basic', 'back')}
                  className="min-h-12 rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text)] px-4 font-bold text-sm cursor-pointer flex items-center justify-center"
                  aria-label="Back to basic fields"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <button
                  type="submit"
                  id="btn-expense-submit"
                  disabled={isSaving}
                  onClick={() => {
                    submitSourceRef.current = 'save-expense';
                  }}
                  className="min-h-12 flex-1 rounded-2xl bg-[var(--color-action)] text-[var(--color-on-action)] font-bold text-sm cursor-pointer"
                >
                  {isSaving ? 'Saving...' : editingExpense ? 'Save changes' : 'Save expense'}
                </button>
              </>
            )}
          </div>
        </form>,
        document.body
      ) : (
        <>
          <div className="shrink-0 px-4 pb-3 pt-4 md:px-6 lg:px-8">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h1 className="font-display text-xl font-bold tracking-tight text-slate-900">Expenses</h1>
                <p className="mt-0.5 text-xs text-[var(--color-muted)]">{trip.name} · Base {tripBaseCurrency}</p>
              </div>

              {!isReadOnly && (
                <button
                  type="button"
                  id="btn-add-expense-tab"
                  onClick={handleOpenAddForm}
                  className="flex h-12 w-12 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[var(--color-action)] text-[var(--color-on-action)] transition active:scale-95 md:h-auto md:min-h-11 md:w-auto md:rounded-2xl md:px-4"
                  title="Add expense"
                  aria-label="Add expense"
                >
                  <Plus className="h-6 w-6 stroke-[2.5]" />
                  <span className="hidden text-sm font-bold md:inline">Add expense</span>
                </button>
              )}
            </div>

            {isReadOnly && (
              <div className="mb-3 rounded-2xl border border-[var(--color-negative)] bg-[var(--color-negative-soft)] px-4 py-3 text-xs font-semibold leading-relaxed text-[var(--color-negative)] shadow-sm">
                {readOnlyMessage}
              </div>
            )}

            <section className="rounded-3xl border border-[var(--color-border)] bg-[var(--color-positive-soft)] p-4 shadow-sm">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-[var(--color-positive)]">
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/75 text-[var(--color-positive)]">
                      <Wallet className="h-4 w-4" />
                    </span>
                    Your balance
                  </div>
                  <p
                    id="user-net-balance"
                    className={`font-display text-3xl font-bold leading-none ${
                      currentUserBalance && currentUserBalance.net_balance > 0.01
                        ? 'text-[var(--color-positive)]'
                        : currentUserBalance && currentUserBalance.net_balance < -0.01
                          ? 'text-[var(--color-negative)]'
                          : 'text-slate-700'
                    }`}
                  >
                    {currentUserBalance && currentUserBalance.net_balance > 0 ? '+' : ''}
                    {userBalanceDisplay.primary}
                  </p>
                  <p className="mt-2 text-xs font-semibold text-[var(--color-positive)]">{balanceLabel}</p>
                  {userBalanceDisplay.secondary && (
                    <p className="mt-1 font-mono text-[10px] text-[var(--color-positive)]">{userBalanceDisplay.secondary}</p>
                  )}
                  {userBalanceDisplay.helper && (
                    <p className="mt-1 text-[10px] text-[var(--color-positive)]">{userBalanceDisplay.helper}</p>
                  )}
                </div>

                <div className="min-w-[128px] rounded-2xl border border-[var(--color-border)] bg-[var(--color-wash-beige)] p-3 text-right">
                  <div className="flex items-center justify-end gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--color-muted)]">
                    <Receipt className="h-3.5 w-3.5" />
                    {searchQuery ? 'Group total' : 'Total spent'}
                  </div>
                  <p className="mt-2 font-mono text-base font-bold text-slate-800">{totalSpendingDisplay.primary}</p>
                  {totalSpendingDisplay.secondary && (
                    <p className="mt-1 font-mono text-[9px] text-[var(--color-muted)]">{totalSpendingDisplay.secondary}</p>
                  )}
                  <p className="mt-1 text-[10px] text-[var(--color-muted)]">{expenses.length} expenses</p>
                </div>
              </div>
            </section>
          </div>

          <section className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-t-3xl border-x border-t border-black/10 bg-white">
            <div className="flex shrink-0 gap-2 border-b border-black/10 bg-white px-4 py-3 md:px-6 lg:px-8">
              <div className="relative min-w-0 flex-1">
                <input
                  type="text"
                  id="expense-search" aria-label="Search expenses"
                  value={searchQuery}
                  onChange={event => setSearchQuery(event.target.value)}
                  placeholder="Search title, category or payer"
                  className="min-h-11 w-full rounded-2xl border border-black/10 bg-[var(--color-app-background)] py-3 pl-10 pr-11 text-sm text-slate-900 placeholder-slate-400 focus:border-[var(--color-positive)] focus:outline-none"
                />
                {searchQuery && <button type="button" aria-label="Clear search" onClick={() => setSearchQuery('')} className="absolute right-1 top-1 min-h-9 min-w-9 rounded-xl bg-white"><X className="mx-auto h-4 w-4" /></button>}
                <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-[var(--color-muted)]" />
              </div>
              <button
                type="button"
                onClick={() => setExpenseListFilter(current => current === 'all' ? 'mine' : 'all')}
                aria-pressed={expenseListFilter === 'mine'}
                className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-2xl border px-3 text-xs font-bold transition active:scale-95 ${
                  expenseListFilter === 'mine'
                    ? 'border-[var(--color-positive)] bg-[var(--color-positive-soft)] text-[var(--color-positive)]'
                    : 'border-black/10 bg-[var(--color-app-background)] text-[var(--color-muted)]'
                }`}
              >
                <SlidersHorizontal className="h-4 w-4" />
                {expenseListFilter === 'mine' ? 'Involving me' : 'All'}
              </button>
            </div>

            <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto pb-4 md:pb-8">
              {filteredExpenses.length === 0 ? (
                <div className="m-4 rounded-3xl border border-dashed border-black/10 bg-[var(--color-app-background)] px-4 py-12 text-center">
                  {searchQuery || expenseListFilter === 'mine'
                    ? <Search className="mx-auto mb-3 h-9 w-9 text-[var(--color-text)]" />
                    : <DoodleReceipt className="mx-auto mb-3 h-20 w-16" />}
                  <p className="text-sm font-semibold text-slate-700">
                    {searchQuery || expenseListFilter === 'mine'
                      ? 'No matching expenses'
                      : isReadOnly
                        ? 'No expenses in this read-only group'
                        : 'No expenses yet'}
                  </p>
                  <p className="mt-1 text-xs text-[var(--color-muted)]">
                    {searchQuery || expenseListFilter === 'mine'
                      ? 'Try another search or show all expenses.'
                      : isReadOnly
                        ? 'Historical expenses will appear here.'
                        : 'Tap the plus button to add the first shared cost.'}
                  </p>
                  {(searchQuery || expenseListFilter === 'mine') && <button type="button" className="mt-4 min-h-11 rounded-xl bg-[var(--color-forest)] px-4 text-xs font-bold text-[var(--color-on-action)]" onClick={() => { setSearchQuery(''); setExpenseListFilter('all'); }}>Show all expenses</button>}
                </div>
              ) : (
                groupedExpenses.map(group => (
                  <section key={group.dateKey} aria-labelledby={`expense-group-${group.dateKey}`}>
                    <div className="sticky top-0 z-[1] flex items-center justify-between border-b border-black/5 bg-[var(--color-app-background)]/95 px-4 py-2.5 backdrop-blur md:px-6 lg:px-8">
                      <h2 id={`expense-group-${group.dateKey}`} className="text-xs font-bold text-slate-700">
                        {group.label}
                      </h2>
                      <span className="text-[10px] font-medium text-[var(--color-muted)]">
                        {group.expenses.length} {group.expenses.length === 1 ? 'expense' : 'expenses'}
                      </span>
                    </div>

                    <div className="divide-y divide-black/5">
                      {group.expenses.map(expense => {
                        const paidBy = approvedMembers.find(member => member.id === expense.paid_by_member_id);
                        const currentMemberSplit = splits.find(split =>
                          split.expense_id === expense.id && split.member_id === currentMember.id
                        );
                        const currentMemberShare = currentMemberSplit?.amount_owed ?? 0;
                        const currentMemberPaid = expense.paid_by_member_id === currentMember.id
                          ? expense.converted_amount
                          : 0;
                        const currentMemberNet = currentMemberPaid - currentMemberShare;
                        const positionAmount = Math.abs(currentMemberNet) > 0.01
                          ? Math.abs(currentMemberNet)
                          : currentMemberShare;
                        const positionDisplay = formatDisplayMoney(
                          positionAmount,
                          tripBaseCurrency,
                          displayCurrency,
                          safeExchangeRates,
                          trip.id,
                        );
                        const positionLabel = currentMemberNet > 0.01
                          ? 'you lent'
                          : currentMemberNet < -0.01
                            ? 'you borrowed'
                            : currentMemberShare > 0.01
                              ? 'your share'
                              : 'not in split';
                        const positionTone = currentMemberNet > 0.01
                          ? 'text-[var(--color-positive)]'
                          : currentMemberNet < -0.01
                            ? 'text-[var(--color-negative)]'
                            : 'text-[var(--color-muted)]';

                        return (
                          <button
                            type="button"
                            key={expense.id}
                            id={`expense-card-${expense.id}`}
                            onClick={() => onSetSelectedExpenseId(expense.id)}
                            className="flex w-full cursor-pointer items-center gap-3 bg-white px-4 py-3 text-left transition hover:bg-[var(--color-app-background)] active:bg-[var(--color-app-background)] md:px-6 lg:px-8"
                          >
                            <ExpenseIcon
                              title={expense.title}
                              visualId={readExpenseVisualPreference(trip.id, expense.title)}
                              size="md"
                            />

                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-bold text-slate-900">{expense.title}</span>
                              <span className="mt-1 block truncate text-[11px] text-[var(--color-muted)]">
                                {paidBy
                                  ? paidBy.id === currentMember.id ? 'You paid' : `${paidBy.display_name} paid`
                                  : 'Removed member paid'}
                                {' · '}
                                {new Date(`${expense.expense_date}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                              </span>
                              {(expense.fee_percent ?? 0) > 0 && (
                                <span className="mt-0.5 block truncate text-[9px] text-[var(--color-muted)]">
                                  Includes {expense.fee_percent}% {expense.fee_label || 'service fee'}
                                </span>
                              )}
                            </span>

                            <span className="min-w-[104px] shrink-0 text-right">
                              <span className="block font-mono text-sm font-bold text-slate-900">
                                {expense.amount.toFixed(2)} {expense.currency}
                              </span>
                              <span className={`mt-1 block text-[9px] font-bold ${positionTone}`}>
                                {positionLabel}
                              </span>
                              {positionLabel !== 'not in split' && (
                                <span className={`block font-mono text-[11px] font-bold ${positionTone}`}>
                                  {positionDisplay.primary}
                                </span>
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                ))
              )}
            </div>
          </section>
        </>
      )}

      {detailExpense && (
        <Modal label="Expense details" onClose={() => { setFormError(null); onSetSelectedExpenseId(null); }}>
          <div className="flex max-h-[85dvh] min-h-0 w-full max-w-sm flex-col overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-app-background)] shadow-2xl animate-slide-up md:max-w-xl">
            <div className="flex shrink-0 items-center justify-between border-b border-[var(--color-border)] px-5 py-4">
              <h3 className="text-sm font-bold text-[var(--color-text)] font-display">Expense details</h3>
              <button
                type="button"
                onClick={() => onSetSelectedExpenseId(null)}
                className="text-[var(--color-muted)] hover:text-[var(--color-text)] p-1 cursor-pointer"
                aria-label="Close expense details"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="no-scrollbar flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
              <div className="flex items-center gap-3">
                <ExpenseIcon
                  title={detailExpense.title}
                  visualId={readExpenseVisualPreference(trip.id, detailExpense.title)}
                  size="lg"
                />
                <div className="min-w-0">
                  <h4 id="detail-expense-title" className="truncate text-lg font-bold leading-snug text-[var(--color-text)]">
                    {detailExpense.title}
                  </h4>
                  {detailVisual && detailVisualCategory && (
                    <span
                      className="mt-1 inline-flex rounded-xl border px-2 py-0.5 text-[10px] font-bold"
                      style={{
                        backgroundColor: detailVisualCategory.palette.surface,
                        borderColor: detailVisualCategory.palette.border,
                        color: detailVisualCategory.palette.foreground,
                      }}
                    >
                      {detailVisual.label} · {detailVisualCategory.label}
                    </span>
                  )}
                  <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[var(--color-muted)]">
                    <Calendar className="h-3.5 w-3.5" />
                    <span>Expense date · {formatExpenseDate(detailExpense.expense_date)}</span>
                  </div>
                </div>
              </div>

              <div className="rounded-3xl bg-[var(--color-surface)] border border-[var(--color-border)] p-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider font-bold text-[var(--color-muted)]">
                      Amount
                    </p>
                    <p className="font-mono text-xl font-bold text-[var(--color-text)] mt-1">
                      {detailExpense.amount.toFixed(2)} {detailExpense.currency}
                    </p>
                    {detailExpense.currency === tripBaseCurrency && detailDisplayAmount?.converted && detailDisplayAmount.currency !== detailExpense.currency && (
                      <p className="text-[10px] text-[var(--color-muted)] font-mono mt-1">
                        {detailDisplayAmount.primary}
                      </p>
                    )}
                    {detailExpense.currency === tripBaseCurrency && detailDisplayAmount?.helper && (
                      <p className="text-[10px] text-[var(--color-muted)] mt-1">
                        {detailDisplayAmount.helper}
                      </p>
                    )}
                    {(detailExpense.fee_percent ?? 0) > 0 && (
                      <div className="mt-3 text-[10px] text-[var(--color-muted)] font-mono leading-relaxed">
                        <p>Subtotal {(detailExpense.subtotal_amount ?? detailExpense.amount).toFixed(2)} {detailExpense.currency}</p>
                        <p>{detailExpense.fee_label || 'Service fee'} {detailExpense.fee_percent}% +{(detailExpense.fee_amount ?? 0).toFixed(2)} {detailExpense.currency}</p>
                      </div>
                    )}
                  </div>
                  {detailExpense.currency !== tripBaseCurrency && (
                    <div className="text-right">
                      <p className="text-[10px] uppercase tracking-wider font-bold text-[var(--color-muted)]">
                        Converted
                      </p>
                      <p className="font-mono text-sm font-bold text-[var(--color-positive)] mt-1">
                        {Number.isFinite(detailExpense.converted_amount) ? detailExpense.converted_amount.toFixed(2) : '--'} {tripBaseCurrency}
                      </p>
                      <p className="text-[10px] text-[var(--color-muted)] font-mono mt-1">
                        Rate {Number.isFinite(detailExpense.exchange_rate_to_base) ? detailExpense.exchange_rate_to_base.toFixed(4) : '--'}
                      </p>
                      {detailDisplayAmount?.converted && detailDisplayAmount.currency !== detailExpense.currency && (
                        <p className="text-[10px] text-[var(--color-muted)] font-mono mt-1">
                          {detailDisplayAmount.primary}
                        </p>
                      )}
                      {detailDisplayAmount?.helper && (
                        <p className="text-[10px] text-[var(--color-muted)] mt-1">
                          {detailDisplayAmount.helper}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div>
                <p className="text-[10px] uppercase tracking-wider font-bold text-[var(--color-muted)] mb-2">
                  Paid by
                </p>
                <div className="flex items-center gap-2">
                  <MemberAvatar member={detailPayer} size="sm" />
                  <p className="text-sm font-semibold text-[var(--color-text)]">
                    {detailPayer ? (detailPayer.id === currentMember.id ? 'You' : detailPayer.display_name) : 'Removed member'}
                  </p>
                </div>
              </div>

              <div>
                <p className="text-[10px] uppercase tracking-wider font-bold text-[var(--color-muted)] mb-2">
                  Split
                </p>
                <div className="flex flex-col gap-2 rounded-3xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
                  {detailSplits.map(split => {
                    const participant = approvedMembers.find(m => m.id === split.member_id);
                    return (
                      <div key={split.id} className="flex justify-between items-center gap-3 text-xs">
                        <span className="flex min-w-0 items-center gap-2 text-[var(--color-muted)]">
                          <MemberAvatar member={participant} size="xs" />
                          <span className="truncate">
                            {participant ? (participant.id === currentMember.id ? 'You' : participant.display_name) : 'Removed member'}
                          </span>
                        </span>
                        <span className="font-mono font-bold text-[var(--color-text)]">
                          {Number.isFinite(split.amount_owed) ? split.amount_owed.toFixed(2) : '--'} {tripBaseCurrency}
                          {((split.fee_amount_owed ?? 0) > 0 || (detailExpense.fee_percent ?? 0) > 0) && (
                            <span className="block text-[10px] text-[var(--color-muted)] font-normal mt-0.5">
                              {(split.subtotal_amount_owed ?? split.amount_owed).toFixed(2)} + {(split.fee_amount_owed ?? 0).toFixed(2)}
                            </span>
                          )}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <p className="text-[10px] text-[var(--color-muted)]">Added on {new Date(detailExpense.created_at).toLocaleString()}<br />Last edited {new Date(detailExpense.updated_at).toLocaleString()}</p>
              {detailExpense.notes && (
                <div className="rounded-2xl bg-[var(--color-surface)] border border-[var(--color-border)] p-3">
                  <p className="text-[10px] uppercase tracking-wider font-bold text-[var(--color-muted)] mb-1">
                    Notes
                  </p>
                  <p className="text-sm text-[var(--color-text)] leading-relaxed">{detailExpense.notes}</p>
                </div>
              )}
            </div>

            {blockingSettlements(detailExpense, settlements).length > 0 && <div className="max-h-48 shrink-0 overflow-y-auto border-t border-black/10 bg-[var(--color-ochre-soft)] p-3 text-xs text-[var(--color-ochre-ink)]">
              <p className="font-bold">Editing is locked by recorded repayments</p>
              <p className="mt-1">This expense was added before these repayments. Date and notes corrections are also locked to protect settled accounting. Review the history before making a correction.</p>
              {blockingSettlements(detailExpense, settlements).map(item => <button key={item.id} type="button" className="mt-2 block min-h-9 text-left font-semibold underline" onClick={() => onOpenSettlement(item.id)}>
                {members.find(m => m.id === item.from_member_id)?.display_name} → {members.find(m => m.id === item.to_member_id)?.display_name} · {item.amount.toFixed(2)} {item.currency} · {new Date(item.paid_at ?? item.created_at).toLocaleDateString()} · View repayment
              </button>)}
            </div>}
            <div className="bg-[var(--color-surface)] border-t border-[var(--color-border)] p-4 shrink-0">
              {!isReadOnly && (currentMember.role === 'admin' || detailExpense.created_by_member_id === currentMember.id) ? (
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    id="btn-edit-expense" disabled={blockingSettlements(detailExpense, settlements).length > 0}
                    onClick={() => handleOpenEditForm(detailExpense)}
                    className="flex items-center justify-center gap-2 bg-[var(--color-app-background)] border border-[var(--color-border)] hover:bg-[var(--color-surface-soft)] text-[var(--color-text)] font-bold min-h-11 px-4 rounded-2xl text-sm cursor-pointer"
                  >
                    <Edit2 className="w-4 h-4" />
                    Edit
                  </button>
                  <button
                    type="button"
                    id="btn-delete-confirm-open"
                    onClick={() => {
                      setFormError(null);
                      setShowDeleteConfirm(true);
                    }}
                    className="flex items-center justify-center gap-2 bg-[var(--color-negative)] text-[var(--color-on-action)] font-bold min-h-11 px-4 rounded-2xl text-sm cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    Delete
                  </button>
                </div>
              ) : (
                <p className="text-xs text-[var(--color-muted)] text-center leading-normal">
                  {isReadOnly
                    ? readOnlyMessage
                    : 'Only the creator or an admin can modify this expense.'}
                </p>
              )}
            </div>
          </div>
        </Modal>
      )}

      {isReceiptImportEnabled && hasReceiptImportSession && !editingExpense && (
        <Suspense fallback={null}>
          <ReceiptImportFlow
            isOpen={isReceiptImportOpen}
            tripId={trip.id}
            tripBaseCurrency={tripBaseCurrency}
            exchangeRates={safeExchangeRates}
            members={approvedMembers}
            currentMember={currentMember}
            onClose={clearReceiptImportSession}
            onApply={handleApplyReceiptDraft}
          />
        </Suspense>
      )}

      {showDeleteConfirm && (
        <Modal label="Delete expense?" onClose={() => { setShowDeleteConfirm(false); setFormError(null); }}>
          <div className="bg-[var(--color-app-background)] rounded-3xl p-5 shadow-2xl max-w-sm md:max-w-md w-full border border-[var(--color-border)] flex flex-col gap-4 animate-fade-in">
            <div className="text-center">
              <div className="w-12 h-12 rounded-xl bg-[var(--color-negative)]/15 border border-[var(--color-negative)]/45 text-[var(--color-negative)] flex items-center justify-center mx-auto mb-3">
                <Trash2 className="w-5 h-5" />
              </div>
              <h4 className="text-sm font-bold text-[var(--color-text)] font-display">Delete expense?</h4>
              <p className="text-xs text-[var(--color-muted)] mt-1.5 leading-relaxed">
                This will remove the expense from normal lists and recalculate balances.
              </p>
            </div>

            {detailBlockingSettlements.length > 0 && (
              <div className="rounded-2xl border border-amber-400/35 bg-amber-400/10 p-3 text-left">
                <div className="flex gap-2 text-amber-200">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div>
                    <p className="text-xs font-bold">
                      {detailBlockingSettlements.length} paid settlement{detailBlockingSettlements.length === 1 ? '' : 's'} must be voided first
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-amber-100/75">
                      Open Balances → Settlement history and void every blocking paid settlement. The expense will then be deletable immediately.
                    </p>
                  </div>
                </div>
                <div className="mt-2 space-y-1.5">
                  {detailBlockingSettlements.slice(0, 3).map(settlement => {
                    const fromMember = members.find(member => member.id === settlement.from_member_id);
                    const toMember = members.find(member => member.id === settlement.to_member_id);
                    return (
                      <p key={settlement.id} className="rounded-xl bg-slate-950/35 px-2.5 py-2 text-[11px] text-[var(--color-text)]">
                        {fromMember?.display_name ?? 'Member'} → {toMember?.display_name ?? 'Member'} · {settlement.amount.toFixed(2)} {settlement.currency}
                      </p>
                    );
                  })}
                  {detailBlockingSettlements.length > 3 && (
                    <p className="px-2.5 text-[11px] text-amber-100/70">
                      +{detailBlockingSettlements.length - 3} more paid settlements
                    </p>
                  )}
                </div>
              </div>
            )}

            {formError && (
              <div role="alert" className="bg-[var(--color-negative-soft)] border border-[var(--color-negative)] text-[var(--color-negative)] p-3 rounded-2xl text-xs font-bold flex gap-2 items-start">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => { setShowDeleteConfirm(false); setFormError(null); }}
                className="bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text)] font-bold min-h-11 px-4 rounded-2xl text-sm cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                id="btn-delete-expense-submit"
                onClick={handleDelete}
                disabled={isSaving || detailBlockingSettlements.length > 0}
                className="bg-[var(--color-negative)] disabled:opacity-60 text-[var(--color-on-action)] font-bold min-h-11 px-4 rounded-2xl text-sm cursor-pointer"
              >
                {isSaving
                  ? 'Deleting...'
                  : detailBlockingSettlements.length > 0
                    ? 'Void first'
                    : 'Delete'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
