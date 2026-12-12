import { useState } from 'react';
import type { CallSheetRevision, ChangeSummary } from '../types/revision';
import { formatRevisionCode, formatRevisionTimestamp } from '../utils/revisions';
import type { RevisionLoadStatus } from '../utils/revisionStorage';
import { SectionHeading } from './SectionHeading';

interface ChangeIntelligenceSectionProps {
  revisions: CallSheetRevision[];
  latestRevision: CallSheetRevision | null;
  pendingSummary: ChangeSummary | null;
  revisionLoadStatus: RevisionLoadStatus;
  onCommitPending: () => void;
}

function ChangeSummaryBlock({ summary }: { summary: ChangeSummary }) {
  return (
    <div className="change-summary">
      <div className="change-stats" aria-label="Change counts">
        <span>
          {summary.totalChanges} {summary.totalChanges === 1 ? 'change' : 'changes'}
        </span>
        <span aria-hidden="true">·</span>
        <span>
          {summary.scenesAffected} {summary.scenesAffected === 1 ? 'scene' : 'scenes'} affected
        </span>
        <span aria-hidden="true">·</span>
        <span>{summary.castAffected} cast affected</span>
        <span aria-hidden="true">·</span>
        <span>{summary.addedCount} added</span>
        <span aria-hidden="true">·</span>
        <span>{summary.removedCount} removed</span>
        <span aria-hidden="true">·</span>
        <span>{summary.modifiedCount} modified</span>
      </div>

      <ul className="change-list">
        {summary.changes.map((change) => (
          <li key={change.id} className={`change-item change-item--${change.operation}`}>
            <span className="change-item__summary">{change.summary}</span>
            {change.oldValue && change.newValue && (
              <span className="change-item__diff">
                <span className="change-item__old">{change.oldValue}</span>
                <span aria-hidden="true"> → </span>
                <span className="change-item__new">{change.newValue}</span>
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function AffectedPeopleBlock({ summary }: { summary: ChangeSummary }) {
  if (summary.affectedPeople.length === 0) return null;

  return (
    <div className="intel-subblock">
      <h3 className="intel-subblock__heading">Who is affected?</h3>
      <ul className="affected-list">
        {summary.affectedPeople.map((person) => (
          <li key={person.id} className="affected-item">
            <div className="affected-item__top">
              <span className="affected-item__name">{person.name}</span>
              <span
                className={`certainty-tag certainty-tag--${person.certainty}`}
              >
                {person.certainty === 'confirmed' ? 'Confirmed' : 'Potentially affected'}
              </span>
            </div>
            {person.roleOrDetail && (
              <p className="affected-item__detail">{person.roleOrDetail}</p>
            )}
            <ul className="affected-item__reasons">
              {person.reasons.map((reason, idx) => (
                <li key={`${person.id}-r-${idx}`}>{reason}</li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ChangeIntelligenceSection({
  revisions,
  latestRevision,
  pendingSummary,
  revisionLoadStatus,
  onCommitPending,
}: ChangeIntelligenceSectionProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [noticeDismissed, setNoticeDismissed] = useState(false);

  const showHistoryNotice =
    (revisionLoadStatus === 'recovered' || revisionLoadStatus === 'unreadable') &&
    !noticeDismissed;

  const activeSummary: ChangeSummary | null =
    pendingSummary ?? (latestRevision && latestRevision.changes.length > 0 ? latestRevision.summary : null);

  const reversedRevisions = [...revisions].reverse();

  return (
    <section className="editor-section" aria-labelledby="change-intel-heading">
      <SectionHeading
        index="05"
        id="change-intel-heading"
        title="Change Intelligence"
        description="Track meaningful revisions and see who each update affects."
      />

      {showHistoryNotice && (
        <div className="recovery-notice" role="status">
          <p>
            {revisionLoadStatus === 'unreadable'
              ? 'Previous revision history in this browser could not be read and was backed up.'
              : 'Some damaged revision records were removed and backed up.'}
          </p>
          <button
            type="button"
            className="text-btn"
            onClick={() => setNoticeDismissed(true)}
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="intel-subblock">
        <div className="intel-subblock__header">
          <h3 className="intel-subblock__heading">What’s changed?</h3>
          {latestRevision && !pendingSummary && (
            <span className="revision-pill">
              {formatRevisionCode(latestRevision.revisionNumber)} ·{' '}
              {formatRevisionTimestamp(latestRevision.createdAt)}
            </span>
          )}
          {pendingSummary && (
            <button
              type="button"
              className="text-btn"
              onClick={onCommitPending}
            >
              Record revision now
            </button>
          )}
        </div>

        {activeSummary ? (
          <ChangeSummaryBlock summary={activeSummary} />
        ) : latestRevision ? (
          <p className="intel-empty">
            {formatRevisionCode(latestRevision.revisionNumber)} recorded as the baseline. Changes to
            shoot details, scenes, or cast will be summarized here.
          </p>
        ) : (
          <p className="intel-empty">
            No revisions recorded yet. Add shoot details, scenes, or cast to create Revision 01.
          </p>
        )}
      </div>

      {activeSummary && <AffectedPeopleBlock summary={activeSummary} />}

      {reversedRevisions.length > 0 && (
        <div className="intel-subblock">
          <h3 className="intel-subblock__heading">Revision history</h3>
          <ol className="revision-log">
            {reversedRevisions.map((rev) => {
              const isOpen = selectedId === rev.id;
              return (
                <li key={rev.id} className="revision-entry">
                  <button
                    type="button"
                    className="revision-entry__toggle"
                    aria-expanded={isOpen}
                    onClick={() => setSelectedId(isOpen ? null : rev.id)}
                  >
                    <span className="revision-entry__title">
                      {formatRevisionCode(rev.revisionNumber)} — {formatRevisionTimestamp(rev.createdAt)}
                    </span>
                    <span className="revision-entry__meta">
                      {rev.changes.length === 0
                        ? 'Initial baseline'
                        : `${rev.changes.length} ${rev.changes.length === 1 ? 'change' : 'changes'}`}
                    </span>
                  </button>

                  {isOpen && (
                    <div className="revision-entry__panel">
                      {rev.changes.length === 0 ? (
                        <p className="intel-empty">
                          Initial call sheet snapshot ({rev.snapshot.scenes.length} scenes,{' '}
                          {rev.snapshot.cast.length} cast).
                        </p>
                      ) : (
                        <>
                          <ChangeSummaryBlock summary={rev.summary} />
                          <AffectedPeopleBlock summary={rev.summary} />
                        </>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
}
