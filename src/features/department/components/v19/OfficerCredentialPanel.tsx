import { useState } from 'react';
import { Copy } from 'lucide-react';

interface Props {
  username: string;
  employeeId: string;
  accessKey: string;
  recoverable?: boolean;
  officialEmail?: string;
  viewing?: boolean;
}

/** Only mounted while the one-time provisioning/reset result is displayed. */
export function OfficerCredentialPanel({ username, employeeId, accessKey, recoverable, officialEmail, viewing }: Props) {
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
    { label: 'Official email', value: officialEmail || '' },
    { label: 'Access key', value: accessKey },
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
      {accessKey?<p>{viewing?'Keep these credentials private. The key remains valid until reset.':recoverable?'Share this permanent access key securely. Authorized department heads can view it again after authenticator verification.':'Save this permanent key securely now. It could not be stored for later viewing; reset it if needed.'}</p>:null}
      <div role="status" className="hod-officer-copy-feedback">{feedback}</div>
    </div>
  );
}
