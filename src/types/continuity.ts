import type { CallSheet, Scene } from './callsheet';

export type ContinuitySeverity = 'critical' | 'warning' | 'info';

export type ContinuityStatus = 'ready' | 'needs_review' | 'attention_required';

export type ContinuityCategory =
  | 'Missing info'
  | 'Duplicates'
  | 'Timing'
  | 'Cast'
  | 'Locations'
  | 'Overnight';

export type ContinuityTarget =
  | {
      section: 'shoot';
      field: 'production' | 'date' | 'location' | 'generalCallTime';
    }
  | {
      section: 'scene';
      sceneId?: string;
      field?: 'time' | 'sceneNumber' | 'description';
    }
  | {
      section: 'cast';
      castId?: string;
      field?: 'callTime' | 'name' | 'character';
    };

export interface ContinuitySecondaryTarget {
  label: string;
  target: ContinuityTarget;
}

export interface FocusRequest {
  id: number;
  target: ContinuityTarget;
}

export interface ContinuityIssue {
  id: string;
  rule: string;
  severity: ContinuitySeverity;
  category: ContinuityCategory;
  title: string;
  description: string;
  actionLabel: string;
  target: ContinuityTarget;
  secondaryTargets?: ContinuitySecondaryTarget[];
}

export interface ContinuityReport {
  status: ContinuityStatus;
  criticalCount: number;
  warningCount: number;
  infoCount: number;
  issues: ContinuityIssue[];
}

/**
 * Optional extended scene fields supported by Continuity Guard when present,
 * without requiring or fabricating them in standard SLATE call sheets.
 */
export interface ContinuityScene extends Scene {
  durationMinutes?: number;
  location?: string;
  castIds?: string[];
}

export interface ContinuityCallSheet extends Omit<CallSheet, 'scenes'> {
  scenes: ContinuityScene[];
}
