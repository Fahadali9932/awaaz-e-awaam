import { useState } from 'react';
import { Copy } from 'lucide-react';

interface Props {
  username: string;
  employeeId: string;
  accessKey: string;
}

/** Only mounted while the one-time provisioning/reset result is displayed. */
export function OfficerCredentialPanel({ username, employeeId, accessKey }: Props) {
  const [feedback, setFeedback] = useState('');
  const copy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setFeedback(label + ' copied.');
    } catch {
      setFeedback('Clipboard unavailable. Select and copy the displayed text manually.');
    }
  };
  const fields = [
    { label: 'Staff username', value: username },
    { label: 'Employee ID', value: employeeId },
    { label: 'Temporary access key', value: accessKey },
  ].filter(field => field.value);
  return (
    <div className="hod-officer-credentials">
      {fields.map(field => (
        <div className="hod-officer-credential-row" key={field.label}>
          <div>
            <span className="hod-officer-username-label">{field.label}</span>
            <strong className="hod-officer-full-id">{field.value}</strong>
          </div>
          <button type="button" className="v19-action-icon-btn" aria-label={'Copy ' + field.label.toLowerCase()} onClick={() => copy(field.value, field.label)}><Copy size={16} /></button>
        </div>
      ))}
      <p>{accessKey?'Save these details securely now. The key is shown only once. A lost key must be reset from the officer profile.':'Share the new username with the officer. Their registered email and password are unchanged.'}</p>
      <div role="status" className="hod-officer-copy-feedback">{feedback}</div>
    </div>
  );
}
