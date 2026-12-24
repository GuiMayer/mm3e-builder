import { SCHEMA_VERSION } from '../../entities/constants';
import { CHARACTER_GROUPS_SCHEMA_VERSION } from '../../features/character-roster/characterGroupsStore';
import { PERSONAL_LIBRARY_VERSION } from '../../features/power-library/personalPowerModel';
import { DRAFT_STORAGE_VERSION } from './characterDraftStorage';
import { PORTRAIT_DB_VERSION } from './portraitStorage';
import { RESOURCE_LIBRARY_VERSION } from './resourceLibraryStorage';

/**
 * Composite signature derived from every persisted subsystem schema.
 * Pure UI/bugfix app releases leave this unchanged so users are not fatigued
 * by backup prompts on every patch version.
 */
export const STORAGE_SCHEMA_MARKER = [
  `sheet:${SCHEMA_VERSION}`,
  `draft:${DRAFT_STORAGE_VERSION}`,
  `resources:${RESOURCE_LIBRARY_VERSION}`,
  `personal-library:${PERSONAL_LIBRARY_VERSION}`,
  `portraits:${PORTRAIT_DB_VERSION}`,
  `groups:${CHARACTER_GROUPS_SCHEMA_VERSION}`,
].join('|');

/**
 * Append a version or milestone identifier (e.g., '1.30.0') here to force a
 * one-time pre-update backup prompt even when no schema constant changed.
 * Users who already passed the latest entry will not be prompted again.
 */
export const FORCED_BACKUP_NOTICE_MILESTONES: readonly string[] = [
  'raw-zip-backup-v1',
];

export function getBackupNoticeMarker(options?: {
  schemaMarker?: string;
  forcedMilestones?: readonly string[];
}): string {
  const schemaMarker = options?.schemaMarker ?? STORAGE_SCHEMA_MARKER;
  const milestones = options?.forcedMilestones ?? FORCED_BACKUP_NOTICE_MILESTONES;
  const latest = milestones.at(-1)?.trim();
  return latest ? `${schemaMarker}|forced:${latest}` : schemaMarker;
}

export function shouldPromptPreUpdateBackup(
  storedNotice: string | null,
  options?: {
    schemaMarker?: string;
    forcedMilestones?: readonly string[];
    hasPendingMigration?: boolean;
  },
): boolean {
  if (options?.hasPendingMigration) return true;
  return storedNotice !== getBackupNoticeMarker(options);
}
