import { SCHEMA_VERSION } from '../../entities/constants';
import type { ICharacter, ICharacterFile, IResource } from '../../entities/types';
import { downloadBlob, sanitizeFileName } from '../downloadHelper';
import { sanitizeCharacterForExport } from './sanitizeCharacter';
import { encodeRollbackCompatibleCharacter } from './rollbackCompatibility';
import { RESOURCE_LIBRARY_VERSION } from '../storage/resourceLibraryStorage';

export async function exportCharacterJSON(
  character: ICharacter,
  language = 'en',
  filename?: string,
  resources: IResource[] = []
): Promise<void> {
  const blob = serializeCharacterJSON(character, language, resources);
  const name = filename || `${sanitizeFileName(character.header.name)}.json`;
  await downloadBlob(blob, name);
}

export function serializeCharacterJSON(character: ICharacter, language = 'en', resources: IResource[] = []): Blob {
  if (!character.characterId) {
    console.warn(
      '[fileService] Exporting character without characterId. This should not happen after migration.'
    );
  }

  const file: ICharacterFile = {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    language,
    character: encodeRollbackCompatibleCharacter(sanitizeCharacterForExport(character)),
    ...(resources.length > 0 ? { appendix: { resources: { version: RESOURCE_LIBRARY_VERSION, items: resources } } } : {}),
  };
  return new Blob([JSON.stringify(file, null, 2)], {
    type: 'application/json',
  });
}
