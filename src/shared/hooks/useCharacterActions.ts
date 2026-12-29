import { useSheetStores } from '../../store/sheetScope';
import { useCallback } from 'react';
import { migratePowers, migrateAdvantages } from '../lib/powerMigration';
import type { ICharacter, AbilityKey, IPPLogEntry, IManualOffenseRow } from '../../entities/types';
import { ADVANTAGE_DEFS } from '../../entities/gameDataLoaders';
import { createDefaultCharacter } from '../../entities/characterDefaults';
import { createId } from '../lib/identity';
import { campaignReversals, createCampaign, validCampaignEntry, isCampaignAmount, isCampaignDate, localCampaignDate } from '../lib/campaign';


/**
 * Hook providing character mutation actions.
 * Works on the currently active character in charactersStore.
 * 
 * Use alongside useActiveCharacter() for a complete replacement of useCharStore.
 */
export function useCharacterActions() {
  const getCharactersStore = useSheetStores().characters.getState;
  const updateHeader = useCallback((partial: Partial<ICharacter['header']>) => {
    const activeId = getCharactersStore().activeCharacterId;
    if (!activeId) return;

    const active = getCharactersStore().getCharacterById(activeId);
    if (!active) return;

    getCharactersStore().updateCharacter(activeId, {
      header: { ...active.character.header, ...partial },
    }, {
      group: `header:${Object.keys(partial).sort().join(',')}`,
    });
  }, [getCharactersStore]);

  const setAbility = useCallback((key: AbilityKey, value: number) => {
    const activeId = getCharactersStore().activeCharacterId;
    if (!activeId) return;

    const active = getCharactersStore().getCharacterById(activeId);
    if (!active) return;

    getCharactersStore().updateCharacter(activeId, {
      abilities: { ...active.character.abilities, [key]: value },
    }, { group: `abilities:${key}` });
  }, [getCharactersStore]);

  const toggleAbsentAbility = useCallback((key: AbilityKey) => {
    const activeId = getCharactersStore().activeCharacterId;
    if (!activeId) return;

    const active = getCharactersStore().getCharacterById(activeId);
    if (!active) return;

    const absent = active.character.absentAbilities;
    const newAbsent = absent.includes(key)
      ? absent.filter((k) => k !== key)
      : [...absent, key];

    getCharactersStore().updateCharacter(activeId, {
      absentAbilities: newAbsent,
      abilities: {
        ...active.character.abilities,
        ...(newAbsent.includes(key) ? { [key]: 0 } : {}),
      },
    });
  }, [getCharactersStore]);

  const setDefense = useCallback((key: keyof ICharacter['defenses'], value: number) => {
    const activeId = getCharactersStore().activeCharacterId;
    if (!activeId) return;

    const active = getCharactersStore().getCharacterById(activeId);
    if (!active) return;

    getCharactersStore().updateCharacter(activeId, {
      defenses: { ...active.character.defenses, [key]: value },
    }, { group: `defenses:${key}` });
  }, [getCharactersStore]);

  const loadCharacter = useCallback((character: ICharacter) => {
    const activeId = getCharactersStore().activeCharacterId;

    const migratedCharacter = {
      ...character,
      powers: migratePowers(character.powers as unknown[]),
      advantages: migrateAdvantages((character.advantages as unknown[]) ?? [], ADVANTAGE_DEFS),
    };

    // Validate characterId format if present
    let hasValidCharacterId = false;
    if (migratedCharacter.characterId) {
      // UUID v4 format validation: 8-4-4-4-12 hex digits
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      
      if (uuidRegex.test(migratedCharacter.characterId)) {
        hasValidCharacterId = true;
      } else {
        console.warn('[loadCharacter] Invalid characterId format detected, treating as character without ID');
        // Remove invalid characterId - will be treated as new character
        migratedCharacter.characterId = undefined;
      }
    }

    // Smart import logic based on characterId matching
    if (activeId && hasValidCharacterId) {
      const activeTab = getCharactersStore().getCharacterById(activeId);
      
      // If characterId matches the current active tab's character â†’ REPLACE
      if (activeTab?.character.characterId === migratedCharacter.characterId) {
        console.log('[loadCharacter] Updating existing character (same characterId)');
        getCharactersStore().updateCharacter(activeId, migratedCharacter);
        return;
      }
    }
    
    // FALLBACK: Different ID, no ID, or no active tab â†’ CREATE NEW TAB
    console.log('[loadCharacter] Creating new tab (different or missing characterId)');
    
    // Ensure imported character has characterId
    if (!migratedCharacter.characterId) {
      migratedCharacter.characterId = createId();
    }
    
    getCharactersStore().addCharacter(migratedCharacter);
  }, [getCharactersStore]);

  const resetCharacter = useCallback(() => {
    const activeId = getCharactersStore().activeCharacterId;

    if (activeId) {
      const active = getCharactersStore().getCharacterById(activeId);
      if (active) {
        getCharactersStore().updateCharacter(activeId, createDefaultCharacter());
        // isDirty is already set to true by updateCharacter
        // Auto-save will be triggered automatically after debounce
      }
    }
  }, [getCharactersStore]);

  const setSkills = useCallback((skills: ICharacter['skills']) => {
    const activeId = getCharactersStore().activeCharacterId;
    if (!activeId) return;

    getCharactersStore().updateCharacter(activeId, { skills });
  }, [getCharactersStore]);

  const setAdvantages = useCallback((advantages: ICharacter['advantages']) => {
    const activeId = getCharactersStore().activeCharacterId;
    if (!activeId) return;

    getCharactersStore().updateCharacter(activeId, { advantages });
  }, [getCharactersStore]);

  const setPowers = useCallback((powers: ICharacter['powers']) => {
    const activeId = getCharactersStore().activeCharacterId;
    if (!activeId) return;

    getCharactersStore().updateCharacter(activeId, { powers });
  }, [getCharactersStore]);

  const setComplications = useCallback((complications: ICharacter['complications']) => {
    const activeId = getCharactersStore().activeCharacterId;
    if (!activeId) return;

    getCharactersStore().updateCharacter(activeId, { complications });
  }, [getCharactersStore]);

  const setEquipment = useCallback((equipment: ICharacter['equipment']) => {
    const activeId = getCharactersStore().activeCharacterId;
    if (!activeId) return;

    getCharactersStore().updateCharacter(activeId, { equipment });
  }, [getCharactersStore]);

  const setResourceLinks = useCallback((resourceLinks: NonNullable<ICharacter['resourceLinks']>) => {
    const activeId = getCharactersStore().activeCharacterId;
    if (!activeId) return;
    getCharactersStore().updateCharacter(activeId, { resourceLinks });
  }, [getCharactersStore]);

  const setEquipmentNotes = useCallback((notes: string) => {
    const activeId = getCharactersStore().activeCharacterId;
    if (!activeId) return;

    getCharactersStore().updateCharacter(
      activeId,
      { equipmentNotes: notes },
      { group: 'equipment-notes' }
    );
  }, [getCharactersStore]);

  const setNotes = useCallback((notes: string) => {
    const activeId = getCharactersStore().activeCharacterId;
    if (!activeId) return;

    getCharactersStore().updateCharacter(activeId, { notes }, { group: 'notes' });
  }, [getCharactersStore]);

  const setManualOffenseRows = useCallback((rows: IManualOffenseRow[]) => {
    const activeId = getCharactersStore().activeCharacterId;
    if (!activeId) return;

    getCharactersStore().updateCharacter(activeId, { manualOffenseRows: rows });
  }, [getCharactersStore]);

  const setCampaignMode = useCallback((enabled: boolean, targetId?: string) => {
    const activeId = targetId ?? getCharactersStore().activeCharacterId;
    if (!activeId) return;
    const active = getCharactersStore().getCharacterById(activeId);
    if (!active) return;
    getCharactersStore().updateCharacter(activeId, { campaignMode: enabled,
      campaign: active.character.campaign ?? createCampaign(active.character.header.powerLevel) });
  }, [getCharactersStore]);

  const addPPLogEntry = useCallback((entry: Omit<IPPLogEntry, 'id'>, targetId?: string) => {
    const activeId = targetId ?? getCharactersStore().activeCharacterId;
    if (!activeId || !validCampaignEntry(entry)) return false;

    const active = getCharactersStore().getCharacterById(activeId);
    if (!active) return false;

    const newEntry: IPPLogEntry = {
      ...entry,
      id: createId(),
    };

    const ppLog = active.character.ppLog || [];
    getCharactersStore().updateCharacter(activeId, {
      ppLog: [...ppLog, newEntry],
      campaign: active.character.campaign ?? createCampaign(active.character.header.powerLevel),
    });
    return true;
  }, [getCharactersStore]);

  const removePPLogEntry = useCallback((id: string, targetId?: string, index?: number, expected?: IPPLogEntry) => {
    const activeId = targetId ?? getCharactersStore().activeCharacterId;
    if (!activeId) return false;

    const active = getCharactersStore().getCharacterById(activeId);
    if (!active) return false;

    const ppLog = active.character.ppLog || [];
    const selected = index ?? ppLog.findIndex(entry => entry.id === id);
    if (!ppLog[selected] || ppLog[selected].id !== id || (expected && JSON.stringify(ppLog[selected]) !== JSON.stringify(expected))) return false;
    if (campaignReversals(ppLog).locked(ppLog[selected])) return false;
    getCharactersStore().updateCharacter(activeId, { ppLog: ppLog.filter((_, position) => position !== selected) });
    return true;
  }, [getCharactersStore]);

  const editPPLogEntry = useCallback((targetId: string, index: number, expected: IPPLogEntry, changes: Omit<IPPLogEntry, 'id'>) => {
    const active = getCharactersStore().getCharacterById(targetId);
    const entry = active?.character.ppLog?.[index];
    if (!active || !entry || JSON.stringify(entry) !== JSON.stringify(expected)) return false;
    if ('reversesEntryId' in changes && changes.reversesEntryId !== entry.reversesEntryId) return false;
    const locked = campaignReversals(active.character.ppLog!).locked(entry);
    if (locked && (changes.amount !== entry.amount || (changes.kind !== undefined && changes.kind !== (entry.kind ?? 'adjustment')))) return false;
    // Permit editing notes on historical fractions/dates without silently changing those values.
    if ((changes.amount !== entry.amount && !isCampaignAmount(changes.amount)) || (changes.date !== entry.date && !isCampaignDate(changes.date)) || (changes.kind === 'award' && changes.amount <= 0)) return false;
    const updated = locked
      ? { ...entry, note: changes.note, session: changes.session, date: changes.date }
      : { ...entry, ...changes, id: entry.id };
    getCharactersStore().updateCharacter(targetId, { ppLog: active.character.ppLog!.map((item, position) => position === index ? updated : item) });
    return true;
  }, [getCharactersStore]);

  const reversePPLogEntry = useCallback((targetId: string, index: number, expected: IPPLogEntry, note: string) => {
    const active = getCharactersStore().getCharacterById(targetId);
    const entry = active?.character.ppLog?.[index];
    if (!active || !entry || JSON.stringify(entry) !== JSON.stringify(expected) || !campaignReversals(active.character.ppLog!).canReverse(entry)) return false;
    getCharactersStore().updateCharacter(targetId, { ppLog: [...active.character.ppLog!, { id: createId(), date: localCampaignDate(), amount: -entry.amount, note, kind: 'adjustment', reversesEntryId: entry.id }] });
    return true;
  }, [getCharactersStore]);

  const setCampaignBudget = useCallback((targetId: string, initialPP: number) => {
    const active = getCharactersStore().getCharacterById(targetId);
    if (!active || !Number.isSafeInteger(initialPP) || initialPP < 0 || initialPP > 1_000_000) return false;
    getCharactersStore().updateCharacter(targetId, { campaign: { ...(active.character.campaign ?? createCampaign(active.character.header.powerLevel)), initialPP } });
    return true;
  }, [getCharactersStore]);

  const markClean = useCallback(() => {
    const activeId = getCharactersStore().activeCharacterId;
    if (activeId) {
      getCharactersStore().markCharacterClean(activeId);
    }
  }, [getCharactersStore]);

  return {
    updateHeader,
    setAbility,
    toggleAbsentAbility,
    setDefense,
    loadCharacter,
    resetCharacter,
    setSkills,
    setAdvantages,
    setPowers,
    setComplications,
    setEquipment,
    setResourceLinks,
    setEquipmentNotes,
    setNotes,
    setManualOffenseRows,
    setCampaignMode,
    addPPLogEntry,
    removePPLogEntry,
    editPPLogEntry,
    reversePPLogEntry,
    setCampaignBudget,
    markClean,
  };
}
