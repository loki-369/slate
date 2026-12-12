export interface ShootDetails {
  /** Optional production or project name shown at the top of the sheet. */
  production: string;
  /** ISO date, YYYY-MM-DD. */
  date: string;
  location: string;
  /** 24-hour time, HH:MM. When the whole crew is due. */
  generalCallTime: string;
}

export interface Scene {
  id: string;
  /** Text, so values like 01A or 12B work. */
  sceneNumber: string;
  description: string;
  /** 24-hour time, HH:MM. */
  time: string;
}

export interface CastMember {
  id: string;
  name: string;
  character: string;
  /** 24-hour time, HH:MM. This person's own call, separate from general call. */
  callTime: string;
}

export interface CallSheet {
  shoot: ShootDetails;
  scenes: Scene[];
  cast: CastMember[];
}

/** One line of the unified, chronological schedule. */
export type ScheduleEvent =
  | { kind: 'general'; key: string; time: string }
  | { kind: 'cast'; key: string; time: string; member: CastMember }
  | { kind: 'scene'; key: string; time: string; scene: Scene };

export type SceneInput = Omit<Scene, 'id'>;
export type CastInput = Omit<CastMember, 'id'>;

export function createEmptyCallSheet(): CallSheet {
  return {
    shoot: { production: '', date: '', location: '', generalCallTime: '' },
    scenes: [],
    cast: [],
  };
}
