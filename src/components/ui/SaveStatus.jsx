import { AlertCircle, CloudCheck, CloudUpload, HardDrive, LoaderCircle } from "lucide-react";
import { useTranslation } from "../../i18n";
import { getSaveStatus } from "../../utils/saveStatus";

export default function SaveStatus({ loading, source, error, localError, saving, refreshing, lastSyncedAt, onRetry, onRetryLocal, hasAttendanceConflict = false, onReviewConflicts, sticky = false, stableGeometry = false }) {
  const { t, language } = useTranslation();
  const baseStatus = getSaveStatus({ loading, source, error, localError, saving, refreshing });
  const status = hasAttendanceConflict && ['retry','pending'].includes(baseStatus) ? 'conflict' : baseStatus;
  const showLocalRetry = Boolean(localError) && !loading;
  const showSync = onRetry && !loading && !saving && !refreshing && ["retry", "pending", "localError"].includes(status);
  const showConflict = hasAttendanceConflict && onReviewConflicts && !loading && !saving && !refreshing;
  const Icon = status === "online" ? CloudCheck : status === "saving" || status === "loading" ? LoaderCircle : status === "device" ? HardDrive : status === "pending" ? CloudUpload : AlertCircle;
  const tone = status === "online" ? "#86d9b4" : status === "localError" ? "#fca5a5" : status === "saving" || status === "loading" ? "#93bbff" : "#f2c47d";
  const timestamp = lastSyncedAt && !Number.isNaN(new Date(lastSyncedAt).getTime())
    ? new Date(lastSyncedAt).toLocaleTimeString(language === "en" ? "en-GB" : "it-IT", { hour: "2-digit", minute: "2-digit" }) : null;
  return (
    <div className={"save-status" + (sticky ? " attendance-save-status" : "") + (stableGeometry ? " match-edit-save-status" : "")} data-save-status={status}>
      <div role="status" aria-live="polite" aria-atomic="true" style={{ display: "flex", alignItems: "center", gap: 9, minWidth: 0, color: tone }}>
        <Icon size={17} aria-hidden="true" className={status === "saving" || status === "loading" ? "save-status-spinner" : undefined} style={{ flexShrink: 0 }} />
        <span className="save-status-copy"><strong title={stableGeometry ? t(`saveStatus.${status}`) : undefined} style={{ fontSize: 12 }}>{t(`saveStatus.${status}`)}</strong>
          {showLocalRetry && <small className="save-status-time">{t("saveStatus.localDetails." + localError)}</small>}
          {status === "online" && timestamp && <small className="save-status-time">{t("saveStatus.lastSaved", { time: timestamp })}</small>}
        </span>
      </div>
      {(showLocalRetry || showSync || showConflict) && (
        <div className="save-status-actions">
          {showLocalRetry && onRetryLocal && <button type="button" onClick={onRetryLocal} className="save-status-retry">{t("saveStatus.retryLocal")}</button>}
          {showSync && <button type="button" onClick={onRetry} className="save-status-retry">{t("saveStatus.retryAction")}</button>}
          {showConflict && <button type="button" onClick={onReviewConflicts} className="save-status-retry">{t('attendanceSync.review')}</button>}
        </div>
      )}
    </div>
  );
}
