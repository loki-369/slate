import type {
  ContinuityReport,
  ContinuitySeverity,
  ContinuityStatus,
  ContinuityTarget,
} from '../types/continuity';
import { SectionHeading } from './SectionHeading';

interface ContinuityGuardSectionProps {
  report: ContinuityReport;
  onNavigate: (target: ContinuityTarget) => void;
}

const STATUS_META: Record<
  ContinuityStatus,
  { badge: string; headline: string }
> = {
  ready: {
    badge: 'READY',
    headline: 'No critical issues or warnings detected.',
  },
  needs_review: {
    badge: 'NEEDS REVIEW',
    headline: 'Warnings or incomplete details require review.',
  },
  attention_required: {
    badge: 'ATTENTION REQUIRED',
    headline: 'Critical scheduling or requirement issues need attention.',
  },
};

const SEVERITY_LABEL: Record<ContinuitySeverity, string> = {
  critical: 'Critical',
  warning: 'Warning',
  info: 'Info',
};

export function ContinuityGuardSection({
  report,
  onNavigate,
}: ContinuityGuardSectionProps) {
  const statusInfo = STATUS_META[report.status];

  return (
    <section className="editor-section" aria-labelledby="continuity-heading">
      <SectionHeading
        index="04"
        id="continuity-heading"
        title="Continuity Guard"
        description="Check your schedule before it goes out."
      />

      <div className={`guard-status guard-status--${report.status}`} role="status">
        <div className="guard-status__main">
          <span className="guard-status__badge">{statusInfo.badge}</span>
          <span className="guard-status__headline">{statusInfo.headline}</span>
        </div>
        <div className="guard-status__counts">
          <span>
            {report.criticalCount} critical
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {report.warningCount} {report.warningCount === 1 ? 'warning' : 'warnings'}
          </span>
          <span aria-hidden="true">·</span>
          <span>{report.infoCount} info</span>
        </div>
      </div>

      {report.issues.length > 0 ? (
        <ul className="guard-list" aria-label="Detected continuity issues">
          {report.issues.map((issue) => (
            <li key={issue.id} className={`guard-issue guard-issue--${issue.severity}`}>
              <div className="guard-issue__meta">
                <span className={`severity-tag severity-tag--${issue.severity}`}>
                  {SEVERITY_LABEL[issue.severity]}
                </span>
                <span className="guard-issue__category">{issue.category}</span>
              </div>
              <div className="guard-issue__body">
                <h3 className="guard-issue__title">{issue.title}</h3>
                <p className="guard-issue__desc">{issue.description}</p>
                <div className="guard-issue__actions">
                  {issue.secondaryTargets && issue.secondaryTargets.length > 0 ? (
                    issue.secondaryTargets.map((sec, idx) => (
                      <button
                        key={`${issue.id}-target-${idx}`}
                        type="button"
                        className="text-btn guard-issue__link"
                        onClick={() => onNavigate(sec.target)}
                      >
                        {sec.label} →
                      </button>
                    ))
                  ) : (
                    <button
                      type="button"
                      className="text-btn guard-issue__link"
                      onClick={() => onNavigate(issue.target)}
                    >
                      {issue.actionLabel} →
                    </button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="guard-clear">
          All automated schedule, timing, and completeness checks passed with no issues found.
        </p>
      )}

      <p className="guard-disclaimer">
        SLATE checks the information provided. Always review production arrangements before sharing.
      </p>
    </section>
  );
}
