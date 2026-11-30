import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Icon, { type IconName } from './Icon';
import { CountUp } from './Motion';

export type Variant = 'primary' | 'secondary' | 'soft' | 'ghost' | 'danger';
export type Tone = 'hot' | 'warm' | 'cold' | 'good' | 'warn' | 'brand' | 'plain';

const VARIANT: Record<Variant, string> = {
  primary: 'primary',
  secondary: 'line',
  soft: 'soft',
  ghost: 'ghost',
  danger: 'danger',
};

export const inputClass = 'input';

function buttonClass(variant: Variant, size: 'md' | 'sm', full: boolean, extra: string): string {
  return ['btn', VARIANT[variant], size === 'sm' ? 'sm' : '', full ? 'full' : '', extra].filter(Boolean).join(' ');
}

export function Button({
  variant = 'primary',
  size = 'md',
  full = false,
  busy = false,
  className = '',
  children,
  disabled,
  type = 'button',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'md' | 'sm'; full?: boolean; busy?: boolean }) {
  return (
    <button type={type} disabled={disabled || busy} className={buttonClass(variant, size, full, className)} {...rest}>
      {busy && <Spinner small />}
      {children}
    </button>
  );
}

export function LinkButton({
  to,
  variant = 'primary',
  size = 'md',
  full = false,
  className = '',
  children,
}: {
  to: string;
  variant?: Variant;
  size?: 'md' | 'sm';
  full?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link to={to} className={buttonClass(variant, size, full, className)}>
      {children}
    </Link>
  );
}

export function Card({ className = '', style, children }: { className?: string; style?: CSSProperties; children: ReactNode }) {
  return (
    <div className={`card ${className}`} style={style}>
      {children}
    </div>
  );
}

export function Tile({ icon, tone = 'plain', className = '' }: { icon: IconName; tone?: Tone; className?: string }) {
  return (
    <span className={`tile ${tone === 'plain' ? '' : tone} ${className}`}>
      <Icon name={icon} className="h-[18px] w-[18px]" />
    </span>
  );
}

export function Field({
  label,
  hint,
  error,
  required,
  group,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  /** Use for button groups, which a <label> should not wrap. */
  group?: boolean;
  children: ReactNode;
}) {
  const inner = (
    <>
      <span className="field-label">
        {label}
        {required && <span className="req"> *</span>}
      </span>
      {children}
      {hint && !error && <small className="field-hint">{hint}</small>}
      {error && <small className="field-error">{error}</small>}
    </>
  );
  return group ? (
    <div role="group" aria-label={label} className="field">
      {inner}
    </div>
  ) : (
    <label className="field">{inner}</label>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder,
  id,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  id?: string;
}) {
  return (
    <div className="with-icon">
      <Icon name="search" className="h-[18px] w-[18px]" />
      <input
        id={id}
        type="search"
        className="input"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
      />
    </div>
  );
}

export function Spinner({ small }: { small?: boolean }) {
  return <span role="status" aria-label="Loading" className={`spinner ${small ? 'small' : ''}`} />;
}

export function Loading() {
  return (
    <div className="loading">
      <Spinner />
    </div>
  );
}

export function Empty({ title, icon = 'list', children }: { title: string; icon?: IconName; children?: ReactNode }) {
  return (
    <div className="card" style={{ textAlign: 'center', padding: '32px 20px' }}>
      <span className="tile mx-auto" style={{ width: 52, height: 52, borderRadius: 16 }}>
        <Icon name={icon} className="h-[22px] w-[22px]" />
      </span>
      <h3 className="mt-3">{title}</h3>
      {children && <p className="small muted mt-1.5">{children}</p>}
    </div>
  );
}

// Chrome, Firefox and Safari word a dropped connection differently.
const NETWORK_ERROR = /failed to fetch|networkerror|load failed|network request failed/i;

export function ErrorBox({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  const text = NETWORK_ERROR.test(message)
    ? 'No connection to the server. Check your mobile data or Wi-Fi, then try again.'
    : message;
  return (
    <div role="alert" className="error-box">
      {text}
    </div>
  );
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'success' | 'warning'; children: ReactNode }) {
  return <div className={`notice ${tone}`}>{children}</div>;
}

/** Sticky screen title. With `back`, shows a back arrow and a smaller title. */
export function PageHeader({ title, back, actions }: { title: string; back?: string; actions?: ReactNode }) {
  const navigate = useNavigate();
  return (
    <div className={`topbar ${back ? 'small' : ''}`}>
      {back && (
        <button
          type="button"
          onClick={() => (window.history.length > 1 ? navigate(-1) : navigate(back))}
          className="icon-btn"
          aria-label="Back"
        >
          <Icon name="chevron-left" className="h-6 w-6" />
        </button>
      )}
      <h1>{title}</h1>
      {actions}
    </div>
  );
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section>
      <div className="sec">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Segmented control; the white thumb slides to the selected option. */
export function Tabs<T extends string>({
  value,
  onChange,
  options,
  className = '',
}: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string; count?: number; className?: string }[];
  className?: string;
}) {
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div className={`seg ${className}`} role="tablist" style={{ '--n': options.length, '--idx': idx } as CSSProperties}>
      <span className="thumb" aria-hidden="true" />
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={value === o.value}
          className={o.className}
          onClick={() => onChange(o.value)}
        >
          {o.label}
          {o.count ? <i>{o.count}</i> : null}
        </button>
      ))}
    </div>
  );
}

export function Stat({
  label,
  value,
  icon,
  tone = 'brand',
  emphasis,
}: {
  label: string;
  value: number;
  icon?: IconName;
  tone?: Tone;
  emphasis?: 'hot' | 'good';
}) {
  return (
    <div className="kpi">
      {icon && <Tile icon={icon} tone={tone} />}
      <b className={emphasis ?? ''}>
        <CountUp value={value} />
      </b>
      <span>{label}</span>
    </div>
  );
}

export function errorMessage(e: unknown): string {
  if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message);
  return String(e);
}
