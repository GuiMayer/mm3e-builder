/** PDF field limits per section (matches the actual fillable PDF). */
export const PDF_LIMITS = {
  attacks:        4,   // Attack 1-4 / Offense 1-4 / Description 1-4
  advantages:    11,   // Advantages 1-11 (p.2)
  equipment:     10,   // Equipment 1-10 (p.2)
  complications: 11,   // Complications 1-11 (p.2)
  powers:        18,   // Powers and Devices 1-18 (p.1)
  closeCombat:    3,   // CC 1-3 subtypes (p.2)
  rangedCombat:   3,   // RC 1-3 subtypes (p.2)
  expertise:      4,   // EX 1-4 subtypes (p.2)
  mechanical:     7,   // Notes and Conditions at 8 pt (p.1)
  notes:          7,   // Notes 1-7 (p.2)
} as const;
