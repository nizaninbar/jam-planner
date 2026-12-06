import { CredentialsForm } from './CredentialsForm';

interface NoAccessScreenProps {
  message?: string | null;
  signedIn: boolean;
  /** An invite link is waiting: sign in first (keeps all bands on one account) or continue as new. */
  pendingInvite?: boolean;
  onContinueAsNew?: () => void;
  onGoogleSignIn: () => void;
  onPasswordSignIn: (username: string, password: string) => Promise<void>;
  onSignedIn: () => void;
  onSignOut: () => void;
}

export function NoAccessScreen({
  message,
  signedIn,
  pendingInvite,
  onContinueAsNew,
  onGoogleSignIn,
  onPasswordSignIn,
  onSignedIn,
  onSignOut,
}: NoAccessScreenProps) {
  return (
    <div className="no-access">
      <div className="no-access-card">
        <span className="app-brand" dir="ltr">
          🎸 Jam Planner
        </span>
        {pendingInvite && (
          <>
            <h2>הוזמנת ללהקה</h2>
            <p className="muted">
              כבר יש לך חשבון בלהקה אחרת? היכנס אליו כאן והלהקה החדשה תתווסף לאותו חשבון. אחרת, המשך
              כמשתמש חדש.
            </p>
            <button type="button" className="toggle-btn toggle-available" onClick={onContinueAsNew}>
              זו הפעם הראשונה שלי – המשך
            </button>
            <p className="muted">או היכנס לחשבון קיים:</p>
          </>
        )}
        {!pendingInvite && <h2>אין גישה</h2>}
        <p className="muted">
          כדי להיכנס צריך קישור הזמנה אישי ממנהל הלהקה. אם כבר הגדרת שם משתמש וסיסמה או צירפת חשבון
          Google, אפשר להיכנס איתם.
        </p>
        <p className="muted">
          לא הגדרת כניסה לפני שהתנתקת או הסרת את האפליקציה? בקש מהמנהל קישור הזמנה חדש, ואז הגדר שם
          משתמש וסיסמה בהגדרות.
        </p>
        {message && <p className="error-text">{message}</p>}
        <CredentialsForm submitLabel="כניסה" validate={false} onSubmit={onPasswordSignIn} onDone={onSignedIn} />
        <button type="button" className="toggle-btn toggle-available" onClick={onGoogleSignIn}>
          כניסה עם Google
        </button>
        {signedIn && (
          <button type="button" className="modal-close" onClick={onSignOut}>
            התנתק
          </button>
        )}
      </div>
    </div>
  );
}
