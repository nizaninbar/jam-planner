import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { appUrl, type LoginMethods } from '../data/authService';
import { CredentialsForm } from './CredentialsForm';
import { Icon } from './Icon';

interface OtherDeviceModalProps {
  methods: LoginMethods;
  onAttachGoogle: () => void;
  onAttachPassword: (username: string, password: string) => Promise<void>;
  onClose: () => void;
}

const canShare = typeof navigator.share === 'function';

function signInHint({ google, password }: LoginMethods): string {
  if (google && password) {
    return 'עם Google או עם שם המשתמש והסיסמה שלך';
  }
  return google ? 'עם אותו חשבון Google' : 'עם שם המשתמש והסיסמה שלך';
}

// Sends the app's address to another device. Without a password or Google that device would only show
// "no access" (the invite link's session stays in this browser), so a sign-in is set up first.
export function OtherDeviceModal({ methods, onAttachGoogle, onAttachPassword, onClose }: OtherDeviceModalProps) {
  const [copied, setCopied] = useState(false);
  const hasLogin = methods.google || methods.password;
  const url = appUrl();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const share = async () => {
    try {
      await navigator.share({ title: 'Jam Planner', url });
    } catch {
      // Cancelled, or sharing failed: the copy button and the link below are still there.
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // Clipboard is unavailable on non-secure pages; the link stays selectable in the box.
    }
  };

  return createPortal(
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="other-device-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h3 id="other-device-title">פתיחה במכשיר נוסף</h3>
          <button type="button" className="modal-close" onClick={onClose} aria-label="סגור">
            ✕
          </button>
        </div>
        {hasLogin ? (
          <div className="other-device">
            <p>
              שלח את הקישור לעצמך, פתח אותו במכשיר השני והיכנס {signInHint(methods)}.
            </p>
            <input type="text" dir="ltr" readOnly aria-label="כתובת האפליקציה" value={url} onFocus={(e) => e.target.select()} />
            {canShare && (
              <button type="button" className="toggle-btn toggle-available" onClick={() => void share()}>
                <Icon name="share" size={16} /> שתף קישור
              </button>
            )}
            <button type="button" className="toggle-btn toggle-available" onClick={() => void copy()}>
              {copied ? (
                <>
                  <Icon name="check" size={16} /> הועתק
                </>
              ) : (
                'העתק קישור'
              )}
            </button>
            <p className="muted">להתקנה במכשיר השני: הגדרות ← התקן.</p>
          </div>
        ) : (
          <div className="other-device">
            <p>
              קודם צריך להגדיר כניסה, אחרת במכשיר השני יופיע "אין גישה". הגדר שם משתמש וסיסמה:
            </p>
            <CredentialsForm submitLabel="שמור והמשך" validate onSubmit={onAttachPassword} />
            <p className="muted">או:</p>
            <button type="button" className="toggle-btn toggle-available" onClick={onAttachGoogle}>
              צרף Google
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
