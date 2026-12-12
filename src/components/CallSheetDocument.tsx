import { useMemo } from 'react';
import { useNow } from '../hooks/useNow';
import type { CallSheet } from '../types/callsheet';
import { buildSchedule, findNextEventKey, sortCast, sortScenes } from '../utils/schedule';
import { formatDate, formatTime, isValidTime } from '../utils/time';
import { ScheduleTimeline } from './ScheduleTimeline';

interface CallSheetDocumentProps {
  sheet: CallSheet;
}

/**
 * The finished call sheet. Read-only: used for the live preview, the full
 * preview, the shared link and printing.
 */
export function CallSheetDocument({ sheet }: CallSheetDocumentProps) {
  const { shoot } = sheet;
  const schedule = useMemo(() => buildSchedule(sheet), [sheet]);
  const cast = useMemo(() => sortCast(sheet.cast), [sheet.cast]);
  const scenes = useMemo(() => sortScenes(sheet.scenes), [sheet.scenes]);
  const now = useNow();
  const nextKey = findNextEventKey(schedule, shoot.date, now);
  const dateLabel = formatDate(shoot.date);

  return (
    <article className="doc" aria-label="Call sheet">
      <header className="doc__header">
        <div className="doc__masthead">
          <span className="doc__kicker">Call sheet</span>
          {shoot.production.trim() && <span className="doc__production">{shoot.production}</span>}
        </div>
        <h1 className={`doc__date${dateLabel ? '' : ' doc__placeholder'}`}>
          {dateLabel || 'Shoot date not set'}
        </h1>

        <dl className="doc__facts">
          <div className="doc__fact doc__fact--call">
            <dt>General call</dt>
            <dd className="doc__call-time">
              {isValidTime(shoot.generalCallTime) ? formatTime(shoot.generalCallTime) : '--:--'}
            </dd>
          </div>
          <div className="doc__fact doc__fact--location">
            <dt>Location</dt>
            <dd className={shoot.location.trim() ? '' : 'doc__placeholder'}>
              {shoot.location.trim() || 'Not set'}
            </dd>
          </div>
        </dl>
      </header>

      <section className="doc__section" aria-labelledby="doc-schedule">
        <h2 id="doc-schedule" className="doc__heading">
          Schedule
        </h2>
        <ScheduleTimeline events={schedule} nextKey={nextKey} />
      </section>

      <section className="doc__section" aria-labelledby="doc-cast">
        <h2 id="doc-cast" className="doc__heading">
          Cast <span className="doc__count">{cast.length}</span>
        </h2>
        {cast.length === 0 ? (
          <p className="doc-empty">No cast added.</p>
        ) : (
          <table className="doc-table doc-table--cast">
            <thead>
              <tr>
                <th scope="col">Call</th>
                <th scope="col">Name</th>
                <th scope="col">Character</th>
              </tr>
            </thead>
            <tbody>
              {cast.map((member) => (
                <tr key={member.id}>
                  <td className="doc-table__time">{formatTime(member.callTime)}</td>
                  <td className="doc-table__strong">{member.name}</td>
                  <td>{member.character}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="doc__section" aria-labelledby="doc-scenes">
        <h2 id="doc-scenes" className="doc__heading">
          Scenes <span className="doc__count">{scenes.length}</span>
        </h2>
        {scenes.length === 0 ? (
          <p className="doc-empty">No scenes added.</p>
        ) : (
          <table className="doc-table doc-table--scenes">
            <thead>
              <tr>
                <th scope="col">Time</th>
                <th scope="col">Sc.</th>
                <th scope="col">Description</th>
              </tr>
            </thead>
            <tbody>
              {scenes.map((scene) => (
                <tr key={scene.id}>
                  <td className="doc-table__time">{formatTime(scene.time)}</td>
                  <td className="doc-table__strong">{scene.sceneNumber}</td>
                  <td>{scene.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <footer className="doc__footer">
        <span>Times are local to the shoot location.</span>
        <span className="doc__brand">Made with Slate</span>
      </footer>
    </article>
  );
}
