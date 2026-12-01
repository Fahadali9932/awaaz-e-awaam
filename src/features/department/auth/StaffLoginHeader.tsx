import { Link } from 'react-router-dom';
import { ArrowLeft, Moon, Sun } from 'lucide-react';
import { AwaazLogo } from '../../../components/common/AwaazLogo';
import './staff-login-header.css';

interface StaffLoginHeaderProps {
  role: 'head' | 'officer';
  themeMode: 'light' | 'dark';
  onToggleTheme?: () => void;
  onChangeDepartment?: () => void;
}

/** Shared selection and credential-entry navigation. No cross-role links. */
export function StaffLoginHeader({ role, themeMode, onToggleTheme, onChangeDepartment }: StaffLoginHeaderProps) {
  const prefix = role === 'head' ? 'hod' : 'officer';
  const roleLabel = role === 'head' ? 'Department Head' : 'Field Officer';
  const actionLabel = onChangeDepartment ? 'Change department' : 'Homepage';
  const themeLabel = themeMode === 'light' ? 'Switch to dark mode' : 'Switch to light mode';
  const actionContent = <>
    <ArrowLeft size={16} aria-hidden="true" />
    <span className="staff-login-header__action-text">{actionLabel}</span>
    <span className="staff-login-header__action-short" aria-hidden="true">{onChangeDepartment ? 'Back' : 'Home'}</span>
  </>;
  return (
    <header className="staff-login-header" data-testid="staff-login-header" data-stage={onChangeDepartment ? 'credentials' : 'selection'} data-staff-role={role} data-staff-theme={themeMode}>
      <Link className="staff-login-header__brand" to="/" aria-label="Awaaz-e-Awam">
        <AwaazLogo size={28} />
        <span className="staff-login-header__identity">
          <span className="staff-login-header__name">Awaaz-e-Awam</span>
          <span className="staff-login-header__role">{roleLabel}</span>
        </span>
      </Link>
      <div className="staff-login-header__actions">
        {onChangeDepartment ? (
          <button type="button" className="staff-login-header__action" aria-label={actionLabel} title={actionLabel} data-testid={prefix + '-change-dept-header-btn'} onClick={onChangeDepartment}>{actionContent}</button>
        ) : (
          <Link to="/" className="staff-login-header__action" aria-label={actionLabel} title={actionLabel}>{actionContent}</Link>
        )}
        {onToggleTheme && (
          <button type="button" className="staff-login-header__theme" aria-label={themeLabel} title={themeLabel} data-testid={onChangeDepartment ? prefix + '-login-theme-toggle' : 'staff-selection-theme-toggle'} onClick={onToggleTheme}>
            {themeMode === 'light' ? <Moon size={18} aria-hidden="true" /> : <Sun size={18} aria-hidden="true" />}
          </button>
        )}
      </div>
    </header>
  );
}
