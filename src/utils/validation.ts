import type {
  CallSheet,
  CastInput,
  CastMember,
  Scene,
  SceneInput,
  ShootDetails,
} from '../types/callsheet';
import { isValidDate, isValidTime } from './time';

export const LIMITS = {
  production: 80,
  location: 160,
  sceneNumber: 10,
  description: 140,
  name: 60,
  character: 60,
} as const;

export type FieldErrors<T> = Partial<Record<keyof T, string>>;

export function hasErrors<T>(errors: FieldErrors<T>): boolean {
  return Object.keys(errors).length > 0;
}

function requiredText(value: string, label: string, max: number): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return `${label} is required.`;
  if (trimmed.length > max) return `${label} must be ${max} characters or fewer.`;
  return undefined;
}

function requiredTime(value: string, label: string): string | undefined {
  if (!value) return `${label} is required.`;
  if (!isValidTime(value)) return 'Enter a time like 07:30.';
  return undefined;
}

/** Drops keys whose value is undefined so `hasErrors` stays simple. */
function compact<T>(errors: Record<keyof T, string | undefined>): FieldErrors<T> {
  const result: FieldErrors<T> = {};
  for (const key of Object.keys(errors) as (keyof T)[]) {
    if (errors[key]) result[key] = errors[key];
  }
  return result;
}

export function validateShoot(shoot: ShootDetails): FieldErrors<ShootDetails> {
  return compact<ShootDetails>({
    production:
      shoot.production.trim().length > LIMITS.production
        ? `Keep it under ${LIMITS.production} characters.`
        : undefined,
    date: !shoot.date
      ? 'Shoot date is required.'
      : isValidDate(shoot.date)
        ? undefined
        : 'Enter a valid date.',
    location: requiredText(shoot.location, 'Location', LIMITS.location),
    generalCallTime: requiredTime(shoot.generalCallTime, 'General call time'),
  });
}

export function validateScene(scene: SceneInput): FieldErrors<SceneInput> {
  return compact<SceneInput>({
    sceneNumber: requiredText(scene.sceneNumber, 'Scene number', LIMITS.sceneNumber),
    description: requiredText(scene.description, 'Description', LIMITS.description),
    time: requiredTime(scene.time, 'Scheduled time'),
  });
}

export function validateCast(member: CastInput): FieldErrors<CastInput> {
  return compact<CastInput>({
    name: requiredText(member.name, 'Name', LIMITS.name),
    character: requiredText(member.character, 'Character', LIMITS.character),
    callTime: requiredTime(member.callTime, 'Call time'),
  });
}

// ---- Structural checks for data coming from LocalStorage or a share link ----

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasStrings(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return keys.every((key) => typeof value[key] === 'string');
}

function isScene(value: unknown): value is Scene {
  return isRecord(value) && hasStrings(value, ['id', 'sceneNumber', 'description', 'time']);
}

function isCastMember(value: unknown): value is CastMember {
  return isRecord(value) && hasStrings(value, ['id', 'name', 'character', 'callTime']);
}

export interface ParseResult {
  sheet: CallSheet;
  /** How many scene/cast records were unreadable (or duplicated) and left out. */
  dropped: number;
}

/**
 * Rebuilds a clean CallSheet from data we did not create in this session
 * (LocalStorage or a share link). Returns null if the shoot details are
 * unreadable. Individual bad scene/cast records are left out and counted,
 * so one damaged record can never wipe out the rest of the sheet.
 */
export function parseCallSheet(value: unknown): ParseResult | null {
  if (!isRecord(value) || !isRecord(value.shoot)) return null;
  const { shoot } = value;
  if (!hasStrings(shoot, ['date', 'location', 'generalCallTime'])) return null;

  const rawScenes = Array.isArray(value.scenes) ? value.scenes : [];
  const rawCast = Array.isArray(value.cast) ? value.cast : [];
  const seenIds = new Set<string>();
  const isNewId = (id: string) => !seenIds.has(id) && Boolean(seenIds.add(id));

  const scenes = rawScenes
    .filter(isScene)
    .filter((scene) => isNewId(scene.id))
    .map(({ id, sceneNumber, description, time }) => ({ id, sceneNumber, description, time }));
  const cast = rawCast
    .filter(isCastMember)
    .filter((member) => isNewId(member.id))
    .map(({ id, name, character, callTime }) => ({ id, name, character, callTime }));

  const missingLists = Number(!Array.isArray(value.scenes)) + Number(!Array.isArray(value.cast));
  const dropped = rawScenes.length - scenes.length + rawCast.length - cast.length + missingLists;

  return {
    sheet: {
      shoot: {
        production: typeof shoot.production === 'string' ? shoot.production : '',
        date: shoot.date as string,
        location: shoot.location as string,
        generalCallTime: shoot.generalCallTime as string,
      },
      scenes,
      cast,
    },
    dropped,
  };
}
