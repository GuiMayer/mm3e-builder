/* ================================================
   M&M 3e Builder — Core Type Definitions
   All interfaces follow the I* prefix convention.
   ================================================ */

// ── Ability Keys ──
export type AbilityKey = 'str' | 'sta' | 'agl' | 'dex' | 'fgt' | 'int' | 'awe' | 'pre';

// ── Cost Types for Modifiers ──
// per_rank:    costValue × rank_of_POWER  (e.g. Area: +1 per rank of the power)
// flat:        fixed cost added once to total  (e.g. Innate: always +1pp)
// flat_ranked: costValue × ranks_of_MODIFIER  (e.g. Accurate 3: +3pp regardless of power rank)
export type CostType = 'per_rank' | 'flat' | 'flat_ranked';

// ── Modifier Category ──
export type ModifierCategory = 'extra' | 'flaw';

// ── Power Effect Types ──
export type EffectType = 'attack' | 'defense' | 'movement' | 'sensory' | 'general' | 'control';

// ── Action Types ──
export type ActionType = 'standard' | 'move' | 'free' | 'reaction' | 'none';

// ── Range Types ──
export type RangeType = 'rank' | 'personal' | 'close' | 'ranged' | 'perception';

// ── Duration Types ──
export type DurationType = 'instant' | 'concentration' | 'sustained' | 'continuous' | 'permanent';

// ── Configurable Field Types ──
export type ConfigurableFieldControl = 'dropdown' | 'text' | 'multi-select' | 'multiselect';

export interface IConfigurableFieldOption {
  value: string;
  label: string;
  description?: string;
  cost?: number;              // For options affecting cost (Illusion: 1-5, Transform: 2-5, etc.)
  i18n?: Record<string, {
    label?: string;
    description?: string;
  }>;
}

export interface IConfigurableField {
  id: string;                  // e.g., "resistance", "sense_medium", "trait_target"
  label: string;               // Display label
  control: ConfigurableFieldControl;
  required: boolean;
  options?: IConfigurableFieldOption[];  // For dropdown/multi-select only
  placeholder?: string;        // For text inputs
  i18n?: Record<string, {
    label?: string;
    placeholder?: string;
  }>;
}

// ── Variable Cost Option (for effects like Senses, Immunity) ──
export interface IVariableCostOption {
  name: string;
  cost: number;
}

/**
 * Some effects express their selected cost as a complete package rather than
 * a price per effect rank (for example, Immunity 10). Keeping that distinction
 * on the definition prevents the UI and cost engine from treating a package as
 * "10 PP/rank".
 */
export type VariableCostType = 'per_rank' | 'flat';

// ── Modifier Subtype (for modifiers with variable cost per chosen option) ──
// e.g. Alternate Resistance: Will (+1/rank), Fortitude (+2/rank), Dodge (+1/rank)
export interface IModifierSubtype {
  id: string;
  label: string;
  costValue: number;   // overrides the parent modifier's costValue
  i18n?: Record<string, { label?: string }>;
}

// ── Modifier Definition (from modifiers.json or powers.json extras/flaws) ──
export interface IModifierDef {
  id: string;
  name: string;
  category: ModifierCategory;
  costType: CostType;
  costValue: number;
  maxRanks?: number;             // max ranks purchasable (e.g. Indirect=4, Accurate=PL)
  /** A per-rank modifier that may be applied more than once. */
  repeatable?: boolean;
  description: string;
  longDescription?: string;      // full rulebook text
  options?: { label: string; notes: string }[];  // sub-options (e.g. Area shapes)
  subtypes?: IModifierSubtype[];  // variable-cost sub-choices (e.g. Alternate Resistance)
  appliesToPower?: boolean;       // true = power-level flaw (e.g. Removable), not per-component
  incompatibleWith: string[];
  i18n?: Record<string, {
    name?: string;
    description?: string;
    longDescription?: string;
  }>;
}

// ── Power Effect (from powers.json) ──
export interface IPowerEffect {
  id: string;
  name: string;
  type: EffectType;
  baseCost: number;
  action: ActionType;
  range: RangeType;
  duration: DurationType;
  description: string;
  longDescription?: string;
  enhancesDefense?: string;      // technical debt flag: effect boosts a defense/resistance
  variableCost: { options: IVariableCostOption[]; costType?: VariableCostType } | null;
  configurableFields?: IConfigurableField[];  // NEW: configurable fields at acquisition
  extras: IModifierDef[];        // power-specific extras
  flaws: IModifierDef[];         // power-specific flaws
  i18n?: Record<string, {
    name?: string;
    description?: string;
    longDescription?: string;
  }>;
}

// ── Advantage Category Types ──
export type AdvantageType = 'combat' | 'fortune' | 'general' | 'skill';

// ── Advantage (from advantages.json) ──
export interface IAdvantageDef {
  id: string;
  name: string;
  i18n?: Record<string, { name?: string; description?: string; longDescription?: string }>;
  advantageType: AdvantageType;
  ranked: boolean;
  maxRank: number | null;
  description: string;
  longDescription: string;
  // Multi-instance support (e.g., Skill Mastery, Fascinate, Improved Critical)
  allowMultiple?: boolean;        // Can be taken multiple times with different subtypes
  subtypePrompt?: string | null;  // Prompt text for subtype input (e.g., "Choose a skill:")
  subtypeRequired?: boolean;      // Whether subtype must be provided
  hybridMode?: boolean;           // Can either increase ranks OR add new instances (e.g., Improved Critical)
}

// ── Skill Usage (sub-section within skill description) ──
export interface ISkillUsage {
  title: string;
  description: string;
}

// ── Skill Definition (from skills.json) ──
export interface ISkillDef {
  id: string;
  name: string;
  baseAbility: AbilityKey;
  subtyped: boolean;
  trainedOnly: boolean;
  interaction: boolean;
  manipulation: boolean;
  requiresTools: boolean;
  description: string;
  longDescription: string;
  usages: ISkillUsage[];
}

// ── Character Abilities ──
export type Abilities = Record<AbilityKey, number>;

// ── Character Defenses (bought ranks only, not totals) ──
export interface IDefenses {
  dodge: number;
  parry: number;
  fortitude: number;
  will: number;
}

// ── Character Skill Entry ──
export interface ICharacterSkill {
  skillId: string;
  ranks: number;
  subtype: string | null;
  otherBonus?: number;           // F-11: optional situational modifier column
}

// ── Character Advantage Entry ──
export interface ICharacterAdvantage {
  advantageId: string;
  ranks: number;
  subtype?: string | null;  // For advantages like Skill Mastery, Fascinate, Improved Critical, etc.
}

// ── Applied Modifier (on a power component) ──
export interface IAppliedModifier {
  /** Optional editing identity; legacy entries remain valid without it. */
  instanceId?: string;
  modifierId: string;
  ranks: number;                 // modifier ranks; per_rank only scales when its definition is repeatable
  isPowerSpecific?: boolean;     // modifier comes from power's own extras/flaws list
  option?: string;               // selected sub-option (e.g. "Burst" for Area)
  options?: Record<string, boolean | number | string>; // flexible flags; string used for subtypeId
  /** Number of effect ranks modified; omitted means every rank (legacy-safe). */
  affectedRanks?: number;
}

/** A discrete trait purchased as part of the Senses effect. */
export interface ISenseTraitPurchase {
  id: string;
  ranks: number;
  senseType?: string;
  scope?: 'sense' | 'type';
  detail?: string;
}

// ── Power Component (a single effect within a power) ──
export interface ICharacterPowerComponent {
  /** Explicit Immunity purchase, distinct from a fixed package. */
  immunityByRank?: boolean;
  /** An accompanying effect paid for in the same power, outside the Linked group. */
  independentEffect?: boolean;
  /** Absent on legacy powers; never inferred from notes or category alone. */
  enhancedTarget?: ITraitTarget;
  id: string;                    // uuid for keying
  effectId: string;
  ranks: number;
  modifiers: IAppliedModifier[];
  variableCostOption?: string;   // selected variable cost option name (for effects like Affliction, Illusion)
  fieldValues?: Record<string, string | string[]>;  // NEW: configurable field values { "resistance": "fortitude", "sense_types": ["visual", "auditory"] }
  /** Present only for the structured Senses builder. Absence preserves legacy Senses ranks. */
  senseTraits?: ISenseTraitPurchase[];
}

// ── Alternate Effect (nested inside a power) ──
// Uses the same components[] contract as ICharacterPower,
// enabling Linked Powers within a single array slot (canonical MM3e technique).
export interface IAlternateEffect {
  id: string;
  name: string;
  components: ICharacterPowerComponent[];   // same format as ICharacterPower
  dynamic: boolean;
  notes: string;
}

// ── Character Power ──
// IMPORTANT: components[] replaces the old effectId + ranks + modifiers fields.
// The migration utility (powerMigration.ts) handles backward compatibility.
export interface ICharacterPower {
  id: string;
  name: string;
  descriptors?: string[];           // Power descriptors (Fire, Ice, Magic, Technology, etc.)
  components: ICharacterPowerComponent[];
  notes: string;
  alternateEffects: IAlternateEffect[];
  /** Dynamic base effect in an Alternate Effect array (+1 PP). */
  baseDynamic?: boolean;
  /** Activation is a flat flaw on the whole power, never on one component. */
  activation?: 'move' | 'standard';
  removable?: 'none' | 'removable' | 'easily_removable'; // F-06: device discount
}

// ── Equipment Item (F-15: structured equipment system) ──
// Reuses the same component structure as powers for consistency.
// Equipment items are essentially powers with the "Easily Removable" flaw built-in.
// Cost: 1 EP (Equipment Point) = 1 PP after the Easily Removable discount.
export interface IEquipmentItem {
  id: string;
  name: string;
  components: ICharacterPowerComponent[];
  notes?: string;
  alternateEffects?: IAlternateEffect[];   // For equipment arrays (e.g., utility belt)
}

// ── Resource Library ──
// Resources are reusable items kept outside individual characters. Equipment
// is one resource category; vehicles and headquarters carry their own traits.
export type ResourceType = 'gadget' | 'gear' | 'vehicle' | 'headquarters' | 'custom';

export interface IResourceFeature {
  id: string;
  name: string;
  ranks?: number;
  notes?: string;
}

export interface IResourceBase {
  id: string;
  type: ResourceType;
  name: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

/** Gadgets, mundane gear and custom items reuse the established power model. */
export interface IPowerResource extends IResourceBase {
  type: 'gadget' | 'gear' | 'custom';
  power: ICharacterPower;
  costMode?: 'equipment' | 'device';
  costReviewRequired?: boolean;
}

export type VehicleSize = 'medium' | 'large' | 'huge' | 'gargantuan' | 'colossal' | 'awesome';

export interface IVehicleResource extends IResourceBase {
  type: 'vehicle';
  size: VehicleSize;
  strength: number;
  speed: number;
  /** When present, replaces legacy speed cost; the original value remains preserved. */
  movement?: ICharacterPower;
  movementReviewRequired?: boolean;
  defense: number;
  toughness: number;
  features: IResourceFeature[];
  systems: ICharacterPower[];
}

export type HeadquartersSize =
  | 'miniscule' | 'fine' | 'diminutive' | 'tiny' | 'small' | 'medium'
  | 'large' | 'huge' | 'gargantuan' | 'colossal' | 'awesome';

export interface IHeadquartersResource extends IResourceBase {
  type: 'headquarters';
  size: HeadquartersSize;
  toughness: number;
  features: IResourceFeature[];
  effects: ICharacterPower[];
  powerLevel?: number;
  effectSettings?: Record<string, {
    kind: 'effect' | 'defense-system';
    target: 'resource' | 'occupants' | 'both';
  }>;
}

export type IResource = IPowerResource | IVehicleResource | IHeadquartersResource;

/** A character owns a link, rather than a copy, to a library resource. */
export interface ICharacterResourceLink {
  id: string;
  resourceId: string;
  /** GM-granted resources remain visible, but do not consume Equipment Points. */
  isFree: boolean;
  /** Optional EP share for team-owned resources; absent means full calculated cost. */
  contributionEP?: number;
  /** Resources in the same set use Alternate Equipment pricing. */
  alternateSetId?: string;
  /** The selected item in its Alternate Equipment set. */
  alternateActive?: boolean;
}

export interface IResourceAppendix {
  version: number;
  items: IResource[];
}

// ── Complication Type ──
export type ComplicationType =
  | 'motivation' | 'enemy' | 'identity' | 'relationship'
  | 'responsibility' | 'secret' | 'weakness' | 'accident'
  | 'social' | 'disability' | 'power_loss';

// ── Complication ──
export interface IComplication {
  title: string;
  description: string;
  type?: ComplicationType;       // F-08: optional structured type badge
}

// ── Character Header ──
export interface ICharacterHeader {
  /** Portable remote portrait address; image bytes live outside the character. */
  portraitUrl?: string;
  /** Display fit only; the original portrait remains unchanged. */
  portraitFit?: 'contain' | 'cover' | 'fill';
  name: string;
  player: string;
  identity: string;
  identityType?: 'secret' | 'public';  // F-03: optional identity type toggle
  base: string;
  powerLevel: number;
  heroPoints: number;
  // F-07: Physical description fields (all optional)
  gender?: string;
  age?: string;
  height?: string;
  weight?: string;
  eyes?: string;
  hair?: string;
  groupAffiliation?: string;
  series?: string;
  gameMaster?: string;
}

// ── Manual Offense Row (F-13 custom attack) ──
export interface IManualOffenseRow {
  id: string;
  name: string;
  bonus: number;                    // user-entered total bonus (positive or negative)
  range: 'close' | 'ranged' | 'perception';
  effect: string;                   // free text: "Damage 6", "Affliction 4", etc.
  notes: string;
}

// ── PP Advancement Log Entry (F-17 Campaign Mode) ──
export interface IPPLogEntry {
  id: string;       // uuid for keying
  date: string;     // ISO date: YYYY-MM-DD
  amount: number;   // positive = award, negative = deduction
  note: string;
  kind?: 'award' | 'adjustment';
  session?: string;
  reversesEntryId?: string;
}

// ── Full Character ──
export interface ICampaign {
  version: 1;
  initialPP: number;
  initialPowerLevel: number;
}

export type DefenseKey = keyof IDefenses | 'toughness';
export type ITraitTarget =
  | { kind: 'ability'; key: AbilityKey }
  | { kind: 'defense'; key: DefenseKey }
  | { kind: 'skill'; skillId: string; subtype?: string | null };
export interface ITraitModifier {
  id: string; target: ITraitTarget; value: number; source: string;
  scope: 'check' | 'active-defense'; active: boolean;
}
/** Usage belongs to the character, including for a shared resource power. */
export interface IPowerUsage {
  enabled?: boolean;
  branchId?: string;
  allocations?: Record<string, number>;
  recipient?: 'character' | 'resource';
  variable?: Record<string, IVariableReserve>;
}

export interface IVariableReserve {
  configurations: ICharacterPower[];
  activeId?: string;
  appliedConfiguration?: ICharacterPower;
  branchId?: string;
}

export interface ICharacter {
  traitModifiers?: ITraitModifier[];
  powerUsage?: Record<string, IPowerUsage>;
  characterId?: string;          // Unique immutable ID for cross-device sync
  header: ICharacterHeader;
  abilities: Abilities;
  absentAbilities: AbilityKey[];
  defenses: IDefenses;
  skills: ICharacterSkill[];
  advantages: ICharacterAdvantage[];
  powers: ICharacterPower[];
  complications: IComplication[];
  equipmentNotes: string;        // F-09: free-text equipment block (v1.0, kept for migration)
  equipment?: ICharacterPower[]; // F-15: equipment items are powers with 'easily_removable'
  resourceLinks?: ICharacterResourceLink[];
  notes?: string;                // F-14: background & notes
  manualOffenseRows?: IManualOffenseRow[]; // F-13: custom attack rows
  validationRules?: Partial<IValidationRules>;
  campaignMode?: boolean;        // F-17: opt-in PP advancement tracking (default: false)
  ppLog?: IPPLogEntry[];         // F-17: PP award log (only used when campaignMode = true)
  campaign?: ICampaign;
}

// ── Exported File Schema ──
export interface ICharacterFile {
  schemaVersion: string;
  exportedAt: string;
  language?: string;
  character: ICharacter;
  appendix?: { resources?: IResourceAppendix };
}

// ── Validation Rule Configuration ──
// Allows GMs and players to toggle specific rules on/off
export interface IValidationRules {
  // Core limits (NEW - can disable fundamental rules)
  enforcePLLimits: boolean;                   // Warn about Power Level limits
  enforcePPBudget: boolean;                   // Enforce PP spending limit (prevent overspending)
  enforceMinimumAbilityScore: boolean;        // Enforce minimum ability score of -5
  enforceAlternateEffectCap: boolean;         // Alternate Effects cannot exceed base power cost
  enforceEquipmentPPLimit: boolean;           // Equipment limited to 5 EP per Equipment advantage rank
  
  // Modifier restrictions
  enforceIncompatibleModifiers: boolean;      // Prevent incompatible modifier combinations
  enforceDuplicateModifiers: boolean;         // Show advisory warnings for repeated modifier applications
  enforceModifierMaxRanks: boolean;           // Enforce maxRanks limits on modifiers
  enforceAccuratePLCap: boolean;              // Show the Accurate-specific PL warning
  enforcePowerSpecificModifiers: boolean;     // Only allow modifiers valid for the power
  
  // Power validations
  enforceAfflictionProgression: boolean;      // Validate Affliction condition degrees
  enforceAbsentAbilityRestrictions: boolean;  // Warn about powers requiring absent abilities
  
  /** Retained for persisted preferences. PL violations are advisory. */
  plTradeOffsAsErrors: boolean;
  
  // Skill validations
  enforceTrainedOnlySkills: boolean;          // Prevent untrained use of trained-only skills
  enforceSkillAbilityRequirements: boolean;   // Warn about skills with absent base abilities
  
  // Power field validations
  enforceRequiredPowerFields: boolean;        // Require configurable power fields to be set at acquisition
}

// ── App Preferences ──
export interface IAppPreferences {
  theme: string;
  language: string;
  analyticsEnabled: boolean;                 // Browser preference, independent of character data
  validationRules?: IValidationRules;         // Optional validation rule overrides
  useLegacyPdfExporter?: boolean;             // Use legacy PDF system (pdf-lib) instead of new HTML→PDF system
}
