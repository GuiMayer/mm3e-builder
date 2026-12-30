import {usePackSource} from '../content-packs/usePackSource';
import { animatePanel } from '../../shared/ui/panelMotion';
import { useCompactLibrary, focusLibraryPane } from './useLibraryLayout';
import { Tooltip } from '../../shared/ui/Tooltip';
import { useSlidingSelection } from '../../shared/ui/useSlidingSelection';
import { PageHeader, PageSearch } from '../../shared/ui/PageHeader';
import { useViewState, type LibrarySection } from '../../shared/hooks/viewSession';
import { useViewPosition } from '../../shared/hooks/useViewPosition';
import { Fragment, lazy, Suspense, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Grid2X2, Info } from 'lucide-react';
import type { ICharacterPower } from '../../entities/types';
import { useCharactersStore } from '../../store/charactersStore';
import { useResourcesStore } from '../../store/resourcesStore';
import { getPricingStrengthContext } from '../../shared/lib/pricingStrength';
import { calculatePowerPricing } from '../../shared/lib/mathEngine';
import { POWER_DEFS, MODIFIER_DEFS } from '../../entities/gameDataLoaders';
import { downloadBlob } from '../../services/downloadHelper';
import { useAppDialog } from '../../shared/ui/appDialogContext';
import { PowerLibraryDialog } from './PowerLibraryDialog';
import { PowerCompositionPreview } from './PowerCompositionPreview';
import { PersonalModelDetail } from './PersonalModelPicker';
import { PersonalModelEditor } from './PersonalModelEditor';
import { usePersonalLibraryStore } from './personalLibraryStore';
import { createPersonalModel, duplicatePersonalModel, searchPersonalModels, updateModelComposition, type PersonalPowerModel } from './personalPowerModel';
import { usePersonalLibrarySync } from './usePersonalLibrarySync';
import { resolveLibraryPowerDestination, type LibraryPowerEdit } from './libraryCharacterEditing';
import { getLibraryDestinationStrength } from './libraryPricing';
import { PowerDestinationDialog } from './PowerDestinationDialog';
import './powerLibrary.css';
import './personalLibrary.css';
const CharacterCreationDialog = lazy(()=>import('../character-creation/CharacterCreationDialog').then(module=>({default:module.CharacterCreationDialog})));

const PowerBuilderOverlay = lazy(() => import('../power-builder/PowerBuilderOverlay').then(module => ({ default: module.PowerBuilderOverlay })));

function LibraryPane({ section, children }: { section: LibrarySection; children: React.ReactNode }) {
  useViewPosition(section);
  return children;
}

export function PowerLibraryView({ onOpenPower, onTransfer }: { onTransfer: (mode: 'models'|'import') => void; onOpenPower: (edit: LibraryPowerEdit) => void }) {
  const { t, i18n } = useTranslation(); const dialog = useAppDialog();
  const tabs = useCharactersStore(state => state.tabs);
  const resources = useResourcesStore(state => state.resources);
  const library = usePersonalLibraryStore();
  const [section, setSection] = useViewState('section', 'profiles');
  const sectionRef = useSlidingSelection<HTMLElement>(section);
  const [pendingPower, setPendingPower] = useState<ICharacterPower | null>(null);
  const [creatingCharacter,setCreatingCharacter] = useState(false);
  const [destinationError, setDestinationError] = useState<string | null>(null);
  const characterSearch = useViewState('characterQuery', '');
  const modelSearch = useViewState('modelQuery', '');
  const [query, setQuery] = section === 'characters' ? characterSearch : modelSearch;
  const compact = useCompactLibrary();
  const [filter, setCharacterFilter] = useViewState('characterFilter', '');
  const characterFilter = tabs.some(tab => tab.id === filter) ? filter : '';
  const [selectedPower, setSelectedPower] = useViewState('selectedPower', '');
  const [selectedModel, setSelectedModel] = useViewState('selectedModel', '');
  const [editor, setEditor] = useState<{ draft: PersonalPowerModel; original?: PersonalPowerModel } | null>(null);
  const [compositionOpen, setCompositionOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const previewRef = useRef<HTMLElement>(null);
  const userNavigatedRef = useRef(false);
  usePersonalLibrarySync();
  const strengthForPower = (power: ICharacterPower) => getLibraryDestinationStrength(power);
  const usePower = (draft: ICharacterPower) => {
    setDestinationError(null); setPendingPower(structuredClone(draft));
  };
  const selectDestination = (tabId: string) => {
    if (!pendingPower) return;
    const edit = resolveLibraryPowerDestination(useCharactersStore.getState().tabs, tabId, pendingPower);
    if (!edit) { setDestinationError('personalLibrary.destinationMissing'); return; }
    setPendingPower(null); onOpenPower(edit);
  };
  const normalize = (value: string) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase();
  const words = normalize(query).trim().split(/\s+/).filter(Boolean);
  const powers = tabs.flatMap(tab => tab.character.powers.map(power => ({ tab, power, key: `${tab.id}:${power.id}` })))
    .filter(item => (!characterFilter || item.tab.id === characterFilter) && words.every(word => normalize([item.power.name, item.power.notes, item.tab.character.header.name, ...(item.power.descriptors ?? [])].join(' ')).includes(word)))
    .sort((a, b) => a.power.name.localeCompare(b.power.name, i18n.language) || a.tab.character.header.name.localeCompare(b.tab.character.header.name, i18n.language));
  const currentPower = powers.find(item => item.key === selectedPower) ?? (compact ? undefined : powers[0]);
  const packs=usePackSource('power',library.models,()=>setSelectedModel(''));
  const models = searchPersonalModels(packs.values, query, i18n.language);
  const currentModel = models.find(model => model.id === selectedModel) ?? (compact ? undefined : models[0]);
  const activePreviewKey = section === 'characters' ? currentPower?.key : currentModel?.id;
  useLayoutEffect(() => {
    if (!activePreviewKey || !userNavigatedRef.current) return;
    userNavigatedRef.current = false;
    if (previewRef.current) previewRef.current.scrollTop = 0;
  }, [activePreviewKey]);
  const beginModel = (power: ICharacterPower) => { setError(null); setEditor({ draft: createPersonalModel(power) }); };
  const saveModel = () => {
    if (!editor) return;
    const name = editor.draft.name.trim();
    const model = { ...editor.draft, name, power: { ...editor.draft.power, name }, updatedAt: new Date().toISOString() };
    if (library.put(model, editor.original)) { packs.personal(); setSelectedModel(model.id); setSection('models'); setEditor(null); setError(null); setMessage('personalLibrary.saved'); }
  };
  const exportOriginal = async () => {
    try {
      const text = library.source;
      if (text !== null) await downloadBlob(new Blob([text], { type: 'application/json' }), 'power-models-original.json');
    } catch { setError('bundle.exportError'); }
  };
  function switchSection(value: LibrarySection) {
    if (section === value) return;
    setSection(value);
    setMessage(null);
    setError(null);
    requestAnimationFrame(() => animatePanel(sectionRef.current?.closest('.personal-library')?.querySelector('.power-library-embedded'), 'fade'));
  }
  const help = t(section === 'profiles' ? 'personalLibrary.profilesHelp' : section === 'characters' ? 'personalLibrary.charactersHelp' : 'personalLibrary.backupNotice');
  return <div className="personal-library">
    <PageHeader title={<>{t('personalLibrary.title')}<Tooltip content={help}>
      <button className="library-help" aria-label={help} onClick={()=>void dialog.alert({title:t('personalLibrary.title'),message:help})}><Info size={16}/></button>
    </Tooltip>{section==='models'&&packs.filter}</>} icon={Grid2X2}>
    <nav ref={sectionRef} className="personal-library-tabs sliding-selection" aria-label={t('personalLibrary.sources')}>{(['profiles', 'characters', 'models'] as const).map(value => <button key={value} type="button" aria-pressed={section === value} onClick={() => switchSection(value)}>{t(`personalLibrary.${value}`)}</button>)}</nav>
    </PageHeader>
    {(error || library.error) && <div role="alert"><p>{t(error ?? library.error!)}</p>{library.error && <div className="personal-actions"><button onClick={() => { library.reload(); setError(null); }}>{t('personalLibrary.reload')}</button>{library.source !== null && <button onClick={() => void exportOriginal()}>{t('personalLibrary.exportOriginal')}</button>}</div>}</div>}
    {message && <p role="status">{t(message)}</p>}
    <LibraryPane key={section} section={section}>
    {section === 'profiles' ? <PowerLibraryDialog embedded strength={0} strengthForPower={strengthForPower} costUnit="PP" onUse={usePower}/> : <div className="power-library-embedded">
      <div className={`power-library-dialog ${section === 'models' ? currentModel ? 'power-library-dialog--detail' : '' : currentPower ? 'power-library-dialog--detail' : ''}`}>
        {section === 'models' && <header><div className="personal-browser-actions">
          <button disabled={library.error === 'personalLibrary.readError'} onClick={() => { setEditor(null); setCompositionOpen(true); }}>{t('personalLibrary.create')}</button>
          <button disabled={!library.models.length || library.error === 'personalLibrary.readError'} onClick={() => onTransfer('models')}>{t('personalLibrary.export')}</button>
          <button disabled={library.error === 'personalLibrary.readError'} onClick={() => onTransfer('import')}>{t('personalLibrary.import')}</button>
        </div></header>}
      <div className="power-library-filters"><PageSearch value={query} onChange={setQuery} label={t(section === 'models' ? 'personalLibrary.searchModels' : 'personalLibrary.searchPowers')} />
        {(section === 'characters' && characterFilter) && <button className="library-clear" onClick={() => { setQuery(''); if (section === 'characters') setCharacterFilter(''); }}>{t('resources.clearFilters')}</button>}
        {section === 'characters' && <select className="app-select" value={characterFilter} aria-label={t('personalLibrary.characters')} onChange={event => setCharacterFilter(event.target.value)}><option value="">{t('personalLibrary.allCharacters')}</option>{tabs.map(tab => <option key={tab.id} value={tab.id}>{tab.character.header.name || t('tabs.unnamed')}</option>)}</select>}
      </div>
      <div className={`power-library-workspace ${section === 'models' ? 'power-library-workspace--no-sidebar' : ''}`}>
        {section === 'characters' && <nav className="power-library-profiles" aria-label={t('personalLibrary.characters')}>
          <button type="button" aria-pressed={!characterFilter} onClick={() => setCharacterFilter('')}>{t('personalLibrary.allCharacters')}</button>
          {tabs.map(tab => <button type="button" key={tab.id} aria-pressed={characterFilter === tab.id} onClick={() => setCharacterFilter(tab.id)}>{tab.character.header.name || t('tabs.unnamed')}</button>)}
        </nav>}
        <div className="power-library-results" aria-label={t('powerLibrary.results')}><p className="power-library-count">{t('personalLibrary.resultCount', { count: section === 'characters' ? powers.length : models.length })}</p>{section === 'characters' ? <>{powers.map(item => <button key={item.key} className="power-library-result" aria-pressed={item.key === currentPower?.key} onClick={event => {
          const sameItem = item.key === currentPower?.key;
          if (sameItem && !compact) return;
          if (!sameItem) {
            userNavigatedRef.current = true;
            setSelectedPower(item.key);
          }
          focusLibraryPane(event.currentTarget, false);
        }}><strong>{item.power.name || t('powers.unnamed')}</strong><small>{item.tab.character.header.name || t('tabs.unnamed')} · {calculatePowerPricing(item.power, POWER_DEFS, MODIFIER_DEFS, getPricingStrengthContext(item.tab.character, resources)).total} PP</small>{item.power.notes && <span>{item.power.notes}</span>}</button>)}{!powers.length && <p>{t('personalLibrary.emptyPowers')}</p>}</> : <>{models.map(model => <button key={model.id} className="power-library-result" aria-pressed={model.id === currentModel?.id} onClick={event => {
          const sameItem = model.id === currentModel?.id;
          if (sameItem && !compact) return;
          if (!sameItem) {
            userNavigatedRef.current = true;
            setSelectedModel(model.id);
          }
          focusLibraryPane(event.currentTarget, false);
        }}><strong>{model.name}</strong>{packs.suffix(model)&&<small>{packs.origin(model)?.name??t('pack.shortPersonal')}</small>}{model.description && <span>{model.description}</span>}</button>)}{!models.length && <p>{t('personalLibrary.emptyModels')}</p>}</>}</div>
        <section ref={previewRef} className="power-library-preview" aria-label={t('powerLibrary.preview')}>
          <button className="power-library-back" onClick={event => { focusLibraryPane(event.currentTarget, true); if (section === 'characters') setSelectedPower(''); else setSelectedModel(''); }}><ArrowLeft size={16}/>{t('powerLibrary.back')}</button>
          {section === 'characters' ? currentPower ? <Fragment key={activePreviewKey}><h3>{currentPower.power.name || t('powers.unnamed')}</h3><p className="power-library-source">{currentPower.tab.character.header.name || t('tabs.unnamed')}</p><div className="personal-actions"><button disabled={library.error === 'personalLibrary.readError'} onClick={() => beginModel(currentPower.power)}>{t('personalLibrary.saveModel')}</button></div><PowerCompositionPreview power={currentPower.power} strength={getPricingStrengthContext(currentPower.tab.character, resources)} showCost={false}/><footer><strong>{calculatePowerPricing(currentPower.power, POWER_DEFS, MODIFIER_DEFS, getPricingStrengthContext(currentPower.tab.character, resources)).total} PP</strong><button className="power-library-apply" onClick={() => onOpenPower({ tabId: currentPower.tab.id, draft: structuredClone(currentPower.power), original: structuredClone(currentPower.power) })}>{t('personalLibrary.editPower')}</button></footer></Fragment> : <p>{t('personalLibrary.choose')}</p> : currentModel ? <Fragment key={activePreviewKey}>
            <div className="personal-actions"><button hidden={!!packs.origin(currentModel)} disabled={!!packs.origin(currentModel)} onClick={() => { setError(null); setEditor({ draft: structuredClone(currentModel), original: structuredClone(currentModel) }); }}>{t('personalLibrary.edit')}</button><button onClick={() => { const copy = duplicatePersonalModel(currentModel); copy.name = t('personalLibrary.copyName', { name: copy.name.slice(0, 190) }); copy.power.name = copy.name; if (library.put(copy)) {packs.personal();setSelectedModel(copy.id);} }}>{t('personalLibrary.duplicate')}</button><button hidden={!!packs.origin(currentModel)} disabled={!!packs.origin(currentModel)} onClick={async () => { if (await dialog.confirm({ title: t('personalLibrary.delete'), message: t('personalLibrary.deleteConfirm', { name: currentModel.name }), danger: true }) && library.remove(currentModel)) setSelectedModel(''); }}>{t('personalLibrary.delete')}</button></div>
            <PersonalModelDetail key={`${currentModel.id}:${currentModel.updatedAt}`} model={currentModel} strength={0} strengthForPower={strengthForPower} onUse={usePower} footer/>
          </Fragment> : <p>{t('personalLibrary.choose')}</p>}
        </section>
      </div></div>
    </div>}
    </LibraryPane>
    {pendingPower && !creatingCharacter && <PowerDestinationDialog power={pendingPower} error={destinationError} onClose={() => { setPendingPower(null); setDestinationError(null); }} onSelect={selectDestination} onCreate={() => setCreatingCharacter(true)}/>}
    {creatingCharacter && <Suspense fallback={<p role="status">{t('common.loading')}</p>}><CharacterCreationDialog onClose={()=>setCreatingCharacter(false)} onCreated={id=>{setCreatingCharacter(false);selectDestination(id);}}/></Suspense>}
    {editor && !compositionOpen && <PersonalModelEditor model={editor.draft} onChange={draft => setEditor({ ...editor, draft })} onComposition={() => setCompositionOpen(true)} onSave={saveModel} onClose={() => setEditor(null)} error={library.error}/>}
    {compositionOpen && <Suspense fallback={<p role="status">{t('common.loading')}</p>}><PowerBuilderOverlay templateMode existingPower={editor?.draft.power} isNewPower={!editor} onClose={() => setCompositionOpen(false)} onSave={power => { setEditor(editor ? { ...editor, draft: updateModelComposition(editor.draft, power) } : { draft: createPersonalModel(power) }); setCompositionOpen(false); }}/></Suspense>}
  </div>;
}
