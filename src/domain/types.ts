export type Unit = 'lb' | 'kg';

export const MUSCLES = [
  'chest',
  'back',
  'lats',
  'upperTraps',
  'frontDelt',
  'sideDelt',
  'rearDelt',
  'biceps',
  'triceps',
  'forearms',
  'quads',
  'hamstrings',
  'glutes',
  'adductors',
  'abductors',
  'calves',
  'abs',
  'lowerBack',
] as const;
export type Muscle = (typeof MUSCLES)[number];

/** Weekly targets are set per group ("legs 20"), not per individual muscle. */
export const MUSCLE_GROUPS = {
  legs: ['quads', 'hamstrings', 'glutes', 'adductors', 'abductors', 'calves'],
  back: ['back', 'lats', 'upperTraps', 'lowerBack'],
  chest: ['chest'],
  shoulders: ['frontDelt', 'sideDelt', 'rearDelt'],
  triceps: ['triceps'],
  biceps: ['biceps'],
  forearms: ['forearms'],
  abs: ['abs'],
} as const satisfies Record<string, readonly Muscle[]>;
export type MuscleGroup = keyof typeof MUSCLE_GROUPS;

export type Equipment =
  'barbell' | 'dumbbell' | 'smith' | 'cable' | 'machine' | 'bodyweight' | 'kettlebell' | 'other';
export type LoadKind = 'external' | 'perHand' | 'stack' | 'bodyweightPlus' | 'distance';

export interface Stamped {
  id: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface Exercise extends Stamped {
  name: string;
  aliases: string[];
  /** Names that mean this exercise only when the load is written `180(90)`. */
  parenAliases?: string[];
  equipment: Equipment;
  loadKind: LoadKind;
  unilateral: boolean;
  defaultUnit: Unit;
  /** Logged in both lb and kg, so a bare number is never taken for granted. */
  unitVaries?: boolean;
  loadIncrement: number;
  stackMaxWeight?: number;
  primaryMuscles: Muscle[];
  secondaryMuscles: Muscle[];
  variationTags: string[];
  /** Tags that make sets incomparable for PRs (cuff vs normal handle). */
  separateTags?: string[];
  archived: boolean;
}

export type SetType = 'normal' | 'warmup' | 'drop' | 'restPause' | 'failedAttempt' | 'amrap';

export type ReviewCode =
  | 'exercise'
  | 'unit'
  | 'perHand'
  | 'setCount'
  | 'reps'
  | 'load'
  | 'addedLoad'
  | 'leftRight'
  | 'stackWeight'
  | 'extraLoad'
  | 'drop'
  | 'cluster'
  | 'leftover'
  | 'inherited'
  | 'failedReps';

/** An open question about how a ledger line was read. Stays on the set until answered. */
export interface ReviewFlag {
  code: ReviewCode;
  message: string;
  suggestUnit?: Unit;
  suggestExerciseIds?: string[];
  suggestLoad?: number;
  suggestSets?: number;
  /** The exercise name as written, for saving it as an alias. */
  name?: string;
  /** The alias holds only for loads written `180(90)`. */
  perHandName?: boolean;
  /** Taken off the list of questions without an answer. The set still does not count. */
  dismissed?: boolean;
}

export interface Segment {
  load: number;
  unit: Unit;
  reps?: number;
}

export interface SetEntry {
  id: string;
  order: number;
  setType: SetType;
  load?: number;
  unit?: Unit;
  loadIsFullStack?: boolean;
  extraLoad?: number;
  /** "Stack + extra" where the amount was never written down. */
  extraLoadUnknown?: boolean;
  perHand?: boolean;
  addedLoad?: number;
  reps?: number;
  repsLeft?: number;
  assistedReps?: number;
  distanceM?: number;
  totalLoad?: number;
  segments?: Segment[];
  incomplete: boolean;
  failed: boolean;
  note?: string;
  rawText?: string;
  tags: string[];
  review?: ReviewFlag[];
  /** Prefilled from last time and not confirmed yet. Never counted or exported. */
  ghost?: boolean;
  deletedAt?: string;
}

export interface ExerciseEntry {
  id: string;
  exerciseId: string;
  /** The name as written, kept while the exercise is unresolved. */
  nameText?: string;
  order: number;
  notes?: string;
  sets: SetEntry[];
  deletedAt?: string;
}

export interface Session extends Stamped {
  date: string;
  title?: string;
  notes?: string;
  startedAt?: string;
  endedAt?: string;
  bodyweightLbAtSession?: number;
  entries: ExerciseEntry[];
  source: 'app' | 'import';
  isPlaceholder?: boolean;
}

export interface BodyweightEntry extends Stamped {
  date: string;
  weightLb: number;
  fasted: boolean;
  note?: string;
}

export interface LockedDay extends Stamped {
  /** Same value as `id`: one record per calendar day. */
  date: string;
  locked: boolean;
  kcal?: number;
  proteinG?: number;
  plannedHighDay?: boolean;
}

export const MEASUREMENT_SITES = [
  'armL',
  'armR',
  'waistNavel',
  'chest',
  'thighL',
  'thighR',
  'other',
] as const;
export type MeasurementSite = (typeof MEASUREMENT_SITES)[number];
export interface Measurement extends Stamped {
  date: string;
  site: MeasurementSite;
  valueIn: number;
  flexed?: boolean;
  pumped?: boolean;
  note?: string;
}

export type PainContext = 'firstRep' | 'duringSet' | 'nextMorning' | 'atRest' | 'daily';
export interface PainLog extends Stamped {
  date: string;
  area: string;
  score0to10: number;
  context: PainContext;
  sessionId?: string;
  exerciseId?: string;
  note?: string;
}

export interface Goal extends Stamped {
  type: 'bodyweight' | 'lift' | 'measurement';
  exerciseId?: string;
  site?: MeasurementSite;
  target: number;
  targetReps?: number;
  unit: Unit | 'in';
  targetDate?: string;
  metric: 'e1rm' | 'topSet' | 'weight' | 'size';
}

export interface Template extends Stamped {
  name: string;
  exerciseIds: string[];
  order: number;
}

export interface Checkpoint {
  date: string;
  weightLb: number;
}

export interface Settings {
  defaultUnit: Unit;
  displayUnit: 'asLogged' | Unit;
  /** The unit on the Body page. Follows `displayUnit` until it is switched there. */
  bodyweightUnit?: Unit;
  weeklySetTargets: Partial<Record<MuscleGroup, number>>;
  showRecoverySuggestions: boolean;
  theme: 'system' | 'dark' | 'light';
  barWeightLb?: number;
  /** Used for pull-ups and dips on dates with no earlier weigh-in. */
  fallbackBodyweightLb?: number;
  timeZone: string;
  restTimerSeconds: number;
  planRateLbPerWeek: number;
  checkpoints: Checkpoint[];
  adherenceStart?: string;
  lastBackupAt?: string;
  /** The rules last taken from gym.md, by exercise. */
  gymRules: Record<string, string>;
  /** The lift on the front page graph. */
  chartExerciseId?: string;
}

/** One field changed on an already finished set or session. */
export interface EditRecord {
  id: string;
  sessionId: string;
  setId?: string;
  field: string;
  oldValue: unknown;
  newValue: unknown;
  at: string;
}
