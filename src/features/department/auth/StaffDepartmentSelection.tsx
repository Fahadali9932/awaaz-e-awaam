import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import {
  STAFF_DEPARTMENTS,
  type StaffDepartmentKey,
} from '../services/departmentThemes';
import '../v20-atmospheric.css';
import { StaffLoginHeader } from './StaffLoginHeader';

export interface StaffDepartmentSelectionProps {
  role: 'head' | 'officer';
  onSelectDepartment: (deptKey: StaffDepartmentKey) => void;
  themeMode?: 'light' | 'dark';
  onToggleTheme?: () => void;
}

export const StaffDepartmentSelection: React.FC<StaffDepartmentSelectionProps> = ({
  role,
  onSelectDepartment,
  themeMode = 'dark',
  onToggleTheme,
}) => {
  const [selectedKey, setSelectedKey] = useState<StaffDepartmentKey | null>(null);
  const [isAnimatingOut, setIsAnimatingOut] = useState(false);
  const isLight = themeMode === 'light';

  const handleCardClick = (deptKey: StaffDepartmentKey) => {
    if (isAnimatingOut) return;
    setSelectedKey(deptKey);
    setIsAnimatingOut(true);

    // Controlled easing transition: row feedback -> transition to Stage 2
    setTimeout(() => {
      onSelectDepartment(deptKey);
    }, 420);
  };

  const isHead = role === 'head';

  return (
    <div
      className={`v20-portal-root ${isLight ? 'v20-light-mode' : ''}`}
      data-dept="selection"
      data-theme={themeMode}
      data-role={role}
      data-testid="staff-department-selection-page"
      style={{
        minHeight: '100vh',
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        boxSizing: 'border-box',
        overflowX: 'hidden',
        padding: '24px 20px 48px',
      }}
    >
      {/* 1. Neutral Atmospheric Background (Graphite / Slate / Silver Glow) */}
      <div className="v20-atmospheric-background" aria-hidden="true" />

      {/* 2. Top Header Navigation */}
      <StaffLoginHeader role={role} themeMode={themeMode} onToggleTheme={onToggleTheme} />

      {/* 3. Main Composition */}
      {isHead ? (
        /* HOD Selection: Asymmetric 2-Column Editorial Grid (Objective 3) */
        <main
          style={{
            position: 'relative',
            zIndex: 1,
            width: '100%',
            maxWidth: '1120px',
            margin: 'auto',
            opacity: isAnimatingOut ? 0.9 : 1,
            transition: 'opacity 300ms ease',
          }}
        >
          <div className="v20-hod-selection-grid">
            {/* Left Column: Role Identifier, Display Heading, Concise Instruction */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div>
                <span
                  style={{
                    display: 'inline-block',
                    fontSize: '12px',
                    fontWeight: 700,
                    letterSpacing: '0.12em',
                    textTransform: 'uppercase',
                    color: isLight ? '#454545' : 'rgba(242, 239, 233, 0.72)',
                    marginBottom: '14px',
                  }}
                >
                  Department Head.
                </span>

                <h1
                  style={{
                    fontFamily: 'var(--v20-font-display, "Inter Display", "Inter", sans-serif)',
                    fontSize: 'clamp(52px, 6.8vw, 104px)',
                    fontWeight: 750,
                    letterSpacing: '-0.04em',
                    lineHeight: 1.02,
                    margin: '0 0 18px 0',
                    color: isLight ? '#171717' : '#FFFFFF',
                    textWrap: 'balance',
                  }}
                >
                  Select your department.
                </h1>

                <p
                  style={{
                    fontSize: 'clamp(16px, 1.8vw, 20px)',
                    fontWeight: 500,
                    lineHeight: 1.45,
                    color: isLight ? '#454545' : 'rgba(242, 239, 233, 0.75)',
                    margin: 0,
                    maxWidth: '460px',
                  }}
                >
                  Choose your department to sign in.
                </p>
              </div>
            </div>

            {/* Right Column: 6 Clean Vertical Department Selection Rows */}
            <div
              role="group"
              aria-label="Municipal Departments"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
                width: '100%',
              }}
            >
              {STAFF_DEPARTMENTS.map((dept) => {
                const isSelected = selectedKey === dept.key;
                const isFading = isAnimatingOut && !isSelected;

                return (
                  <button
                    key={dept.key}
                    type="button"
                    className="v20-dept-row"
                    data-testid={`dept-card-${dept.key}`}
                    data-dept-row={dept.key}
                    aria-label={`Select ${dept.code} — ${dept.category}`}
                    onClick={() => handleCardClick(dept.key)}
                    style={{
                      opacity: isFading ? 0.3 : 1,
                      borderColor: isSelected ? dept.accent : undefined,
                      transform: isSelected ? 'scale(1.015)' : undefined,
                    }}
                  >
                    <div className="v20-dept-row-left">
                      <span
                        className="v20-dept-row-dot"
                        style={{ backgroundColor: dept.accent }}
                        aria-hidden="true"
                      />
                      <div className="v20-dept-row-label">
                        <span className="v20-dept-row-code">{dept.code}</span>
                        <span className="v20-dept-row-separator">—</span>
                        <span className="v20-dept-row-category">{dept.category}</span>
                      </div>
                    </div>

                    <div className="v20-dept-row-arrow">
                      <ArrowRight size={16} />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </main>
      ) : (
        /* Officer Selection: Independent Centered Composition (Objective 4) */
        <main
          style={{
            position: 'relative',
            zIndex: 1,
            width: '100%',
            maxWidth: '960px',
            margin: 'auto',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            textAlign: 'center',
            opacity: isAnimatingOut ? 0.9 : 1,
            transition: 'opacity 300ms ease',
          }}
        >
          {/* Header Typography Block */}
          <div style={{ maxWidth: '720px', marginBottom: '36px' }}>
            <span
              style={{
                display: 'inline-block',
                fontSize: '12px',
                fontWeight: 700,
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                color: isLight ? '#454545' : 'rgba(242, 239, 233, 0.72)',
                marginBottom: '12px',
              }}
            >
              Field Officer.
            </span>

            <h1
              style={{
                fontFamily: 'var(--v20-font-display, "Inter Display", "Inter", sans-serif)',
                fontSize: 'clamp(44px, 5.8vw, 84px)',
                fontWeight: 750,
                letterSpacing: '-0.04em',
                lineHeight: 1.02,
                margin: '0 0 14px 0',
                color: isLight ? '#171717' : '#FFFFFF',
                textWrap: 'balance',
              }}
            >
              Select your department.
            </h1>

            <p
              style={{
                fontSize: 'clamp(15px, 1.6vw, 18px)',
                fontWeight: 500,
                lineHeight: 1.45,
                color: isLight ? '#454545' : 'rgba(242, 239, 233, 0.75)',
                margin: '0 auto',
                maxWidth: '520px',
              }}
            >
              Choose your department to sign in.
            </p>
          </div>

          {/* 6 Clean Department Rows (2 cols desktop, 1 col mobile) */}
          <div
            role="group"
            aria-label="Municipal Departments"
            className="v20-officer-selection-grid"
          >
            {STAFF_DEPARTMENTS.map((dept) => {
              const isSelected = selectedKey === dept.key;
              const isFading = isAnimatingOut && !isSelected;

              return (
                <button
                  key={dept.key}
                  type="button"
                  className="v20-dept-row"
                  data-testid={`dept-card-${dept.key}`}
                  data-dept-row={dept.key}
                  aria-label={`Select ${dept.code} — ${dept.category}`}
                  onClick={() => handleCardClick(dept.key)}
                  style={{
                    opacity: isFading ? 0.3 : 1,
                    borderColor: isSelected ? dept.accent : undefined,
                    transform: isSelected ? 'scale(1.015)' : undefined,
                  }}
                >
                  <div className="v20-dept-row-left">
                    <span
                      className="v20-dept-row-dot"
                      style={{ backgroundColor: dept.accent }}
                      aria-hidden="true"
                    />
                    <div className="v20-dept-row-label">
                      <span className="v20-dept-row-code">{dept.code}</span>
                      <span className="v20-dept-row-separator">—</span>
                      <span className="v20-dept-row-category">{dept.category}</span>
                    </div>
                  </div>

                  <div className="v20-dept-row-arrow">
                    <ArrowRight size={16} />
                  </div>
                </button>
              );
            })}
          </div>
        </main>
      )}
    </div>
  );
};

export default StaffDepartmentSelection;
