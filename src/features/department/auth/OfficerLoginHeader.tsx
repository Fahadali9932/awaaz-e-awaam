import { Link } from 'react-router-dom';
import { ArrowLeft, Moon, Sun } from 'lucide-react';
import { AwaazLogo } from '../../../components/common/AwaazLogo';
import './officer-login-header.css';

interface OfficerLoginHeaderProps {
  themeMode: 'light' | 'dark';
  onToggleTheme?: () => void;
  onChangeDepartment?: () => void;
}

/** Officer-only selection and credential-entry navigation. */
export function OfficerLoginHeader({ themeMode, onToggleTheme, onChangeDepartment }: OfficerLoginHeaderProps) {
  const actionLabel = onChangeDepartment ? 'Change department' : 'Homepage';
  const themeLabel = themeMode === 'light' ? 'Switch to dark mode' : 'Switch to light mode';
  const actionContent = <>
    <ArrowLeft size={16} aria-hidden="true" />
    <span className="officer-login-header__action-text">{actionLabel}</span>
    <span className="officer-login-header__action-short" aria-hidden="true">{onChangeDepartment ? 'Back' : 'Home'}</span>
  </>;
  return (
    <header className="officer-login-header" data-testid="officer-login-header" data-stage={onChangeDepartment ? 'credentials' : 'selection'} data-staff-role="officer" data-staff-theme={themeMode}>
      <Link className="officer-login-header__brand" to="/" aria-label="Awaaz-e-Awam">
        <AwaazLogo size={28} />
        <span className="officer-login-header__identity">
          <span className="officer-login-header__name">Awaaz-e-Awam</span>
          <span className="officer-login-header__role">Field Officer</span>
        </span>
      </Link>
      <div className="officer-login-header__actions">
        {onChangeDepartment ? (
          <button type="button" className="officer-login-header__action" aria-label={actionLabel} title={actionLabel} data-testid="officer-change-dept-header-btn" onClick={onChangeDepartment}>{actionContent}</button>
        ) : (
          <Link to="/" className="officer-login-header__action" aria-label={actionLabel} title={actionLabel}>{actionContent}</Link>
        )}
        {onToggleTheme && (
          <button type="button" className="officer-login-header__theme" aria-label={themeLabel} title={themeLabel} data-testid={onChangeDepartment ? 'officer-login-theme-toggle' : 'staff-selection-theme-toggle'} onClick={onToggleTheme}>
            {themeMode === 'light' ? <Moon size={18} aria-hidden="true" /> : <Sun size={18} aria-hidden="true" />}
          </button>
        )}
      </div>
    </header>
  );
}
