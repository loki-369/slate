import type { ScheduleEvent } from '../types/callsheet';
import { formatTime } from '../utils/time';

interface ScheduleTimelineProps {
  events: ScheduleEvent[];
  nextKey: string | null;
}

const KIND_LABEL: Record<ScheduleEvent['kind'], string> = {
  general: 'Crew',
  cast: 'Cast',
  scene: 'Scene',
};

function EventContent({ event }: { event: ScheduleEvent }) {
  switch (event.kind) {
    case 'general':
      return <span className="event__title">General call</span>;
    case 'cast':
      return (
        <>
          <span className="event__title">{event.member.name}</span>
          <span className="event__detail">as {event.member.character}</span>
        </>
      );
    case 'scene':
      return (
        <>
          <span className="event__title">Scene {event.scene.sceneNumber}</span>
          <span className="event__detail">{event.scene.description}</span>
        </>
      );
  }
}

export function ScheduleTimeline({ events, nextKey }: ScheduleTimelineProps) {
  if (events.length === 0) {
    return <p className="doc-empty">Add a general call, scenes or cast to build the schedule.</p>;
  }

  return (
    <ol className="timeline">
      {events.map((event) => {
        const isNext = event.key === nextKey;
        return (
          <li
            key={event.key}
            className={`event event--${event.kind}${isNext ? ' event--next' : ''}`}
            aria-current={isNext ? 'time' : undefined}
          >
            <time className="event__time" dateTime={event.time}>
              {formatTime(event.time)}
            </time>
            <span className="event__kind">
              {KIND_LABEL[event.kind]}
              {isNext && <span className="event__next">Next</span>}
            </span>
            <span className="event__body">
              <EventContent event={event} />
            </span>
          </li>
        );
      })}
    </ol>
  );
}
