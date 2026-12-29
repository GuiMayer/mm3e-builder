import { useRef, type ReactNode, type Ref } from 'react';
import { Search, X, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import './pageLayout.css';

interface PageHeaderProps {
  title: ReactNode;
  icon: LucideIcon;
  description?: string;
  children?: ReactNode;
  headerRef?: Ref<HTMLElement>;
}

export function PageHeader({ title, icon: Icon, description, children, headerRef }: PageHeaderProps) {
  return (
    <header className="page-header" ref={headerRef}>
      <div>
        <h1>
          <Icon size={24} aria-hidden="true" />
          {title}
        </h1>
        {description && <p>{description}</p>}
      </div>
      {children}
    </header>
  );
}

interface PageSearchProps {
  label: string;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
}

export function PageSearch({ label, placeholder = label, value, onChange }: PageSearchProps) {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="page-search">
      <Search size={18} aria-hidden="true" />
      <input
        ref={input}
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {value && (
        <button
          type="button"
          aria-label={t('ref119.clearSearch')}
          onClick={() => {
            onChange('');
            input.current?.focus();
          }}
        >
          <X size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
