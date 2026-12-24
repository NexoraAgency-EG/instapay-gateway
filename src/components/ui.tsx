"use client";

import Link from "next/link";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import { Check, Copy, Eye, EyeOff, Loader2, X } from "lucide-react";
import { useLang } from "./LangProvider";

const VARIANTS = {
  primary: "bg-cta text-white shadow-cta hover:brightness-110",
  secondary: "bg-white text-ink ring-1 ring-line hover:bg-soft",
  quiet: "text-brand hover:bg-brand-tint",
  danger: "bg-bad-tint text-bad hover:brightness-95",
};
const SIZES = {
  sm: "min-h-10 px-4 text-sm",
  md: "min-h-12 px-6 text-[0.95rem]",
  lg: "min-h-14 px-8 text-base",
};

export type ButtonStyle = { variant?: keyof typeof VARIANTS; size?: keyof typeof SIZES };

export const buttonClass = ({ variant = "primary", size = "md" }: ButtonStyle = {}) =>
  `inline-flex whitespace-nowrap items-center justify-center gap-2 rounded-full font-extrabold transition disabled:cursor-not-allowed disabled:opacity-60 ${VARIANTS[variant]} ${SIZES[size]}`;

export function useLock() {
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (work: () => unknown) => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    try {
      await work();
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }, []);
  return { busy, run };
}

const FormBusy = createContext(false);

type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> &
  ButtonStyle & { onClick?: () => unknown };

export function Button({
  variant,
  size,
  className = "",
  onClick,
  children,
  type = "button",
  disabled,
  ...rest
}: ButtonProps) {
  const { busy, run } = useLock();
  const formBusy = useContext(FormBusy) && type === "submit";
  const isBusy = busy || formBusy;
  return (
    <button
      {...rest}
      type={type}
      disabled={disabled || isBusy}
      aria-busy={isBusy || undefined}
      onClick={onClick ? () => void run(onClick) : undefined}
      className={`${buttonClass({ variant, size })} ${className}`}
    >
      {isBusy && <Loader2 aria-hidden className="h-4 w-4 shrink-0 animate-spin" />}
      {children}
    </button>
  );
}

export function ButtonLink({
  href,
  variant,
  size,
  className = "",
  children,
  ...rest
}: ButtonStyle & {
  href: string;
  className?: string;
  children: ReactNode;
  target?: string;
  rel?: string;
}) {
  const classes = `${buttonClass({ variant, size })} ${className}`;
  return /^(https?:|#)/.test(href) ? (
    <a href={href} className={classes} {...rest}>{children}</a>
  ) : (
    <Link href={href} className={classes} {...rest}>{children}</Link>
  );
}

export function Form({
  onSubmit,
  children,
  className,
}: {
  onSubmit: (data: FormData, form: HTMLFormElement) => unknown;
  children: ReactNode;
  className?: string;
}) {
  const { busy, run } = useLock();
  return (
    <form
      className={className}
      aria-busy={busy || undefined}
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        void run(() => onSubmit(new FormData(form), form));
      }}
    >
      <FormBusy.Provider value={busy}>{children}</FormBusy.Provider>
    </form>
  );
}

export const fieldClass =
  "w-full min-h-12 rounded-field border border-line bg-white px-4 py-2.5 text-[0.95rem] text-ink outline-none transition placeholder:text-subtle focus:border-brand focus:ring-3 focus:ring-brand/15";

export function Field({
  label,
  hint,
  className = "",
  ltr,
  children,
  ...input
}: Omit<InputHTMLAttributes<HTMLInputElement>, "children"> & {
  label: string;
  hint?: ReactNode;
  ltr?: boolean;
  children?: (props: { id: string; className: string; "aria-describedby"?: string }) => ReactNode;
}) {
  const id = useId();
  const described = hint ? `${id}-hint` : undefined;
  const align = ltr ? "text-left rtl:text-right" : "";
  const { t } = useLang();
  const [shown, setShown] = useState(false);
  const isPassword = input.type === "password";
  const Icon = shown ? EyeOff : Eye;
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-bold text-ink">
        {label}
      </label>
      {children ? (
        children({ id, className: fieldClass, "aria-describedby": described })
      ) : (
        <div className="relative">
          <input
            id={id}
            dir={ltr ? "ltr" : undefined}
            aria-describedby={described}
            className={`${fieldClass} ${align} ${isPassword ? "ltr:pr-12 rtl:pl-12" : ""}`}
            {...input}
            type={isPassword && shown ? "text" : input.type}
          />
          {isPassword && (
            <button
              type="button"
              aria-pressed={shown}
              aria-label={t(`إظهار ${label}`, `Show ${label}`)}
              onClick={() => setShown(!shown)}
              className="absolute inset-y-1 end-1 grid w-10 place-items-center rounded-full text-subtle hover:text-ink"
            >
              <Icon aria-hidden className="h-4 w-4" />
            </button>
          )}
        </div>
      )}
      {hint && (
        <p id={described} className="mt-1.5 text-[0.82rem] leading-relaxed text-subtle">
          {hint}
        </p>
      )}
    </div>
  );
}

export function Panel({ className = "", children }: { className?: string; children: ReactNode }) {
  return (
    <section
      className={`rounded-card bg-white p-5 shadow-panel ring-1 ring-ink/5 sm:p-8 ${className}`}
    >
      {children}
    </section>
  );
}

const TONES = {
  neutral: "bg-soft text-muted",
  brand: "bg-brand-tint text-brand-deep",
  good: "bg-good-tint text-good",
  warn: "bg-warn-tint text-warn",
  bad: "bg-bad-tint text-bad",
};
export type Tone = keyof typeof TONES;

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-3 py-0.5 text-[0.8rem] font-bold ${TONES[tone]}`}
    >
      {children}
    </span>
  );
}

export function Notice({ tone = "brand", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <div
      role={tone === "bad" ? "alert" : "status"}
      className={`rounded-field px-4 py-3 text-sm font-semibold leading-relaxed ${TONES[tone]}`}
    >
      {children}
    </div>
  );
}

async function copyToClipboard(text: string) {
  if (navigator.clipboard) return navigator.clipboard.writeText(text);
  const area = document.createElement("textarea");
  area.value = text;
  document.body.append(area);
  area.select();
  document.execCommand("copy");
  area.remove();
}

export function CopyButton({
  text,
  label,
  className = "",
  iconOnly,
}: {
  text: string;
  label: string;
  className?: string;
  iconOnly?: boolean;
}) {
  const { t } = useLang();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);
  const Icon = copied ? Check : Copy;
  return (
    <button
      type="button"
      aria-label={iconOnly ? label : undefined}
      title={iconOnly ? label : undefined}
      onClick={() => void copyToClipboard(text).then(() => setCopied(true), () => undefined)}
      className={`inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-full px-3 text-sm font-bold transition ${className || "text-brand hover:bg-brand-tint"}`}
    >
      <Icon aria-hidden className="h-4 w-4" />
      {!iconOnly && (copied ? t("اتنسخ", "Copied") : label)}
      <span className="sr-only" aria-live="polite">
        {copied ? t("اتنسخ", "Copied") : ""}
      </span>
    </button>
  );
}

export function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const { t } = useLang();
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current?.close()}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-card bg-white p-0 text-ink shadow-2xl backdrop:bg-ink/60"
    >
      <div className="p-6 sm:p-8">
        <div className="mb-5 flex items-center justify-between gap-4">
          <h2 id={id} className="text-xl">{title}</h2>
          <button
            type="button"
            aria-label={t("إغلاق", "Close")}
            onClick={() => ref.current?.close()}
            className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-soft"
          >
            <X aria-hidden className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export type Ask = (question: {
  title: string;
  text: string;
  confirm: string;
  danger?: boolean;
}) => Promise<boolean>;

export function useConfirm(): { ask: Ask; dialog: ReactNode } {
  const { t } = useLang();
  const [open, setOpen] = useState<
    (Parameters<Ask>[0] & { answer: (yes: boolean) => void }) | null
  >(null);
  const ask: Ask = useCallback(
    (question) => new Promise((resolve) => setOpen({ ...question, answer: resolve })),
    []
  );
  const finish = (yes: boolean) => {
    open?.answer(yes);
    setOpen(null);
  };
  return {
    ask,
    dialog: open && (
      <Modal title={open.title} onClose={() => finish(false)}>
        <p className="text-muted">{open.text}</p>
        <div className="mt-7 flex flex-wrap gap-3">
          <Button variant={open.danger ? "danger" : "primary"} onClick={() => finish(true)}>
            {open.confirm}
          </Button>
          <Button variant="secondary" onClick={() => finish(false)}>{t("رجوع", "Go back")}</Button>
        </div>
      </Modal>
    ),
  };
}

export function Toast({ message, onDone }: { message: string | null; onDone: () => void }) {
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(onDone, 4500);
    return () => clearTimeout(timer);
  }, [message, onDone]);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-24 z-50 flex justify-center">
      {message && (
        <p className="rise rounded-full bg-ink px-6 py-3 text-sm font-bold text-white shadow-2xl">
          {message}
        </p>
      )}
    </div>
  );
}
