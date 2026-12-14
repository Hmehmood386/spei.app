import { formatDateKey, getEffectiveShiftDate } from './shift.js';

export const STORAGE_KEY = 'dailyActionPlanner.v1';
export const SCHEMA_VERSION = 4;
export const VALID_THEMES = [
  'cyber_lime',
  'crimson',
  'stealth_mono',
  'solar_amber',
  'electric_violet'
];

const LEGACY_DEFAULT_SHIFT_GOAL_IDS = new Set([
  'shift-calisthenics',
  'shift-secplus-qs',
  'shift-flashcards',
  'shift-audio-review'
]);

const DEFAULT_SHIFT_ROUTINE_IDS = new Set([
  'r-shift-winddown',
  'r-shift-sleep',
  'r-shift-fuel',
  'r-shift-calisthenics',
  'r-shift-reset',
  'r-shift-htb',
  'r-shift-study',
  'r-shift-leave',
  'r-shift-prep',
  'r-shift-commute-in',
  'r-shift-work',
  'r-shift-commute-home'
]);

const DEFAULT_OFF_ROUTINE_IDS = new Set([
  'r-off-sleep',
  'r-off-calisthenics',
  'r-off-fuel',
  'r-off-secplus',
  'r-off-break',
  'r-off-htb',
  'r-off-logs',
  'r-off-evening'
]);

export function createSampleGoals() {
  return {
    shift: [
      {
        id: 'shift-calisthenics',
        title: 'Pre-Shift Calisthenics Circuit',
        baseMinutes: 15,
        tag: 'Calisthenics',
        scheduledStart: '14:45',
        scheduledEnd: '15:05',
        mvwNote: '1 quick round: 10 push-ups, 15 squats, 30s plank (5 min).'
      },
      {
        id: 'shift-htb-micro',
        title: 'HTB SOC Hands-On Micro-Lab',
        baseMinutes: 15,
        tag: 'HTB SOC',
        scheduledStart: '15:15',
        scheduledEnd: '15:35',
        mvwNote: 'Complete 1 interactive task or command in your current HTB module.'
      },
      {
        id: 'shift-secplus-qs',
        title: '10 Security+ Practice Questions',
        baseMinutes: 15,
        tag: 'Security+',
        scheduledStart: '15:35',
        scheduledEnd: '15:55',
        mvwNote: 'Answer & review 3 exam questions before 4:00 PM work prep.'
      }
    ],
    off: [
      {
        id: 'off-calisthenics',
        title: 'Full Calisthenics Workout (Push/Pull/Legs/Core)',
        baseMinutes: 45,
        tag: 'Calisthenics',
        scheduledStart: '10:30',
        scheduledEnd: '11:15',
        mvwNote: '5-min mobility warm-up + 2 sets of push-ups & bodyweight squats.'
      },
      {
        id: 'off-practice-exam',
        title: 'Timed Security+ Practice Exam Block',
        baseMinutes: 45,
        tag: 'Security+',
        scheduledStart: '13:00',
        scheduledEnd: '13:45',
        mvwNote: 'Complete and review just 5 timed exam questions.'
      },
      {
        id: 'off-htb-module',
        title: 'HTB Academy SOC Hands-On Lab',
        baseMinutes: 45,
        tag: 'HTB SOC',
        scheduledStart: '15:00',
        scheduledEnd: '15:45',
        mvwNote: 'Boot the lab target and finish the first guided step.'
      },
      {
        id: 'off-weak-domains',
        title: 'SOC Log Drill & Security+ Weak Domains',
        baseMinutes: 30,
        tag: 'Logs & PBQs',
        scheduledStart: '16:30',
        scheduledEnd: '17:00',
        mvwNote: 'Inspect 1 firewall rule or auth log snippet (5 min).'
      }
    ]
  };
}

export function createDefaultRoutine() {
  return {
    shift: [
      {
        id: 'r-shift-winddown',
        startTime: '07:00',
        endTime: '07:30',
        title: 'Home & Wind Down',
        category: 'Recovery',
        note: 'Arrive home 7 AM. Shower, light snack, blackout room, screens off.',
        linkedGoalId: null
      },
      {
        id: 'r-shift-sleep',
        startTime: '07:30',
        endTime: '14:30',
        title: 'Protected Sleep (7h)',
        category: 'Sleep',
        note: 'Phone on DND. Solid sleep drives muscle recovery and Security+ retention.',
        linkedGoalId: null
      },
      {
        id: 'r-shift-fuel',
        startTime: '14:30',
        endTime: '14:45',
        title: 'Wake, Hydrate & Quick Fuel',
        category: 'Fuel',
        note: 'Water + electrolytes and a light snack to wake up before training.',
        linkedGoalId: null
      },
      {
        id: 'r-shift-calisthenics',
        startTime: '14:45',
        endTime: '15:05',
        title: 'Pre-Shift Calisthenics (15m)',
        category: 'Calisthenics',
        note: 'Push-ups, rows/pull-ups, squats, plank. Done early before 4 PM work prep.',
        linkedGoalId: 'shift-calisthenics'
      },
      {
        id: 'r-shift-reset',
        startTime: '15:05',
        endTime: '15:15',
        title: 'Quick Shower & Reset',
        category: 'Reset',
        note: 'Freshen up after calisthenics before hands-on study.',
        linkedGoalId: null
      },
      {
        id: 'r-shift-htb',
        startTime: '15:15',
        endTime: '15:35',
        title: 'HTB SOC Micro-Lab (15m)',
        category: 'HTB SOC',
        note: 'One focused hands-on module step while fresh.',
        linkedGoalId: 'shift-htb-micro'
      },
      {
        id: 'r-shift-study',
        startTime: '15:35',
        endTime: '15:55',
        title: 'Security+ Practice Questions (15m)',
        category: 'Security+',
        note: '10 practice questions — all pre-shift tasks finished before 4:00 PM prep.',
        linkedGoalId: 'shift-secplus-qs'
      },
      {
        id: 'r-shift-prep',
        startTime: '16:00',
        endTime: '17:00',
        title: 'Prepare for Work (No Tasks)',
        category: 'Work Prep',
        note: 'Cook/eat main meal, uniform, pack lunch & badge, leave house at 5:00 PM.',
        linkedGoalId: null
      },
      {
        id: 'r-shift-commute-in',
        startTime: '17:00',
        endTime: '18:00',
        title: 'Leave 5 PM & Commute to Work',
        category: 'Commute',
        note: 'Arrive at work by 6:00 PM — zero planner tasks required here.',
        linkedGoalId: null
      },
      {
        id: 'r-shift-work',
        startTime: '18:00',
        endTime: '06:00',
        title: 'AMR Night Shift (6 PM – 6 AM)',
        category: 'Work',
        note: 'Focus on shift duties cleanly. Rest well after shift ends at 6 AM.',
        linkedGoalId: null
      },
      {
        id: 'r-shift-commute-home',
        startTime: '06:00',
        endTime: '07:00',
        title: 'Commute Home (Arrive 7 AM)',
        category: 'Recovery',
        note: 'Sunglasses if sunny, calm drive home, wind down straight into sleep at 7 AM.',
        linkedGoalId: null
      }
    ],
    off: [
      {
        id: 'r-off-sleep',
        startTime: '08:00',
        endTime: '10:00',
        title: 'Recovery Wake & Sunlight',
        category: 'Recovery',
        note: 'On Off Day 1 after Shift 4, sleep 7:30 AM–1:30 PM first, then keep it light.',
        linkedGoalId: null
      },
      {
        id: 'r-off-calisthenics',
        startTime: '10:30',
        endTime: '11:15',
        title: 'Full Calisthenics Session (45m)',
        category: 'Calisthenics',
        note: 'Warm-up + Push (push-ups/dips), Pull (pull-ups/rows), Legs (squats/lunges), Core.',
        linkedGoalId: 'off-calisthenics'
      },
      {
        id: 'r-off-fuel',
        startTime: '11:30',
        endTime: '12:30',
        title: 'Shower & Post-Workout Meal',
        category: 'Fuel',
        note: 'Protein + carbs to recover from training before deep study.',
        linkedGoalId: null
      },
      {
        id: 'r-off-secplus',
        startTime: '13:00',
        endTime: '13:45',
        title: 'Security+ Timed Practice Exam',
        category: 'Security+',
        note: 'Timed practice block + deep review of missed questions for Jan test.',
        linkedGoalId: 'off-practice-exam'
      },
      {
        id: 'r-off-break',
        startTime: '14:00',
        endTime: '14:50',
        title: 'Lunch & Screen-Free Walk',
        category: 'Recovery',
        note: 'Step away from screens so exam concepts consolidate.',
        linkedGoalId: null
      },
      {
        id: 'r-off-htb',
        startTime: '15:00',
        endTime: '15:45',
        title: 'HTB Academy SOC Hands-On Lab',
        category: 'HTB SOC',
        note: 'Hands-on defensive lab module + concise notes.',
        linkedGoalId: 'off-htb-module'
      },
      {
        id: 'r-off-logs',
        startTime: '16:30',
        endTime: '17:00',
        title: 'SOC Log Drill & Weak Domains',
        category: 'Logs & PBQs',
        note: 'Inspect SIEM/firewall logs and patch Security+ weak areas.',
        linkedGoalId: 'off-weak-domains'
      },
      {
        id: 'r-off-evening',
        startTime: '18:00',
        endTime: '22:00',
        title: 'Mobility, Free Time & Sleep Reset',
        category: 'Recovery',
        note: '10-min stretching, hobbies, unwind. On Off Day 4, shift sleep later for Shift 1.',
        linkedGoalId: null
      }
    ]
  };
}

export function createDefaultState(now = new Date()) {
  const effectiveDateKey = formatDateKey(getEffectiveShiftDate(now));
  return {
    version: SCHEMA_VERSION,
    settings: {
      shiftStartDate: effectiveDateKey,
      dayOverride: 'auto',
      energy: 'normal',
      themeColor: 'cyber_lime',
      notificationsEnabled: false,
      nudgeTime: '14:45',
      homeTime: '07:00',
      cutoffTime: '16:00',
      cutoffReminderTime: '15:30',
      leaveTime: '17:00',
      shiftStartTime: '18:00',
      soundEnabled: true,
      lastNudgeDate: null,
      lastCutoffNotifDate: null
    },
    goals: createSampleGoals(),
    routine: createDefaultRoutine(),
    dailyHistory: {},
    bestStreak: 0,
    streakSaves: 1,
    lastSaveEarnedAt: 0,
    petName: 'Byte',
    activeTimer: null
  };
}

function getSafeStorage(customStorage) {
  if (customStorage) return customStorage;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function sanitizeGoal(goal, fallbackPrefix, index) {
  if (!goal || typeof goal !== 'object') return null;
  const title = String(goal.title || '').trim().slice(0, 80);
  if (!title) return null;
  const id = String(goal.id || `${fallbackPrefix}-${index + 1}`).trim();
  const baseMinutes = Math.min(240, Math.max(1, Math.round(Number(goal.baseMinutes) || 15)));
  const tag = String(goal.tag || 'Focus').trim().slice(0, 24) || 'Focus';
  const mvwNote =
    String(goal.mvwNote || 'Do just the first 5 minutes to protect your streak.')
      .trim()
      .slice(0, 120) || 'Do just the first 5 minutes to protect your streak.';
  const hhmmRegex = /^\d{2}:\d{2}$/;
  const scheduledStart = hhmmRegex.test(String(goal.scheduledStart || '')) ? goal.scheduledStart : null;
  const scheduledEnd = hhmmRegex.test(String(goal.scheduledEnd || '')) ? goal.scheduledEnd : null;
  return { id, title, baseMinutes, tag, mvwNote, scheduledStart, scheduledEnd };
}

function sanitizeRoutineBlock(block, fallbackPrefix, index) {
  if (!block || typeof block !== 'object') return null;
  const title = String(block.title || '').trim().slice(0, 80);
  if (!title) return null;
  const id = String(block.id || `${fallbackPrefix}-${index + 1}`).trim();
  const hhmmRegex = /^\d{2}:\d{2}$/;
  const startTime = hhmmRegex.test(String(block.startTime || '')) ? block.startTime : '15:00';
  const endTime = hhmmRegex.test(String(block.endTime || '')) ? block.endTime : '15:30';
  const category = String(block.category || 'Routine').trim().slice(0, 24) || 'Routine';
  const note = String(block.note || '').trim().slice(0, 160);
  const linkedGoalId =
    typeof block.linkedGoalId === 'string' && block.linkedGoalId.trim()
      ? block.linkedGoalId.trim()
      : null;
  return { id, startTime, endTime, title, category, note, linkedGoalId };
}

function hasCalisthenicsGoal(list) {
  return list.some(
    (g) =>
      String(g.tag || '').toLowerCase() === 'calisthenics' ||
      String(g.title || '').toLowerCase().includes('calisthenics')
  );
}

export function normalizeState(raw, now = new Date()) {
  const defaults = createDefaultState(now);
  if (!raw || typeof raw !== 'object') return defaults;

  const rawSettings = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
  const validEnergies = new Set(['exhausted', 'normal', 'locked_in']);
  const validOverrides = new Set(['auto', 'shift', 'off']);
  const rawVersion = Number(raw.version) || 1;
  const hhmmRegex = /^\d{2}:\d{2}$/;

  const settings = {
    shiftStartDate:
      typeof rawSettings.shiftStartDate === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(rawSettings.shiftStartDate)
        ? rawSettings.shiftStartDate
        : defaults.settings.shiftStartDate,
    dayOverride: validOverrides.has(rawSettings.dayOverride) ? rawSettings.dayOverride : 'auto',
    energy: validEnergies.has(rawSettings.energy) ? rawSettings.energy : 'normal',
    themeColor: VALID_THEMES.includes(rawSettings.themeColor)
      ? rawSettings.themeColor
      : defaults.settings.themeColor,
    notificationsEnabled: Boolean(rawSettings.notificationsEnabled),
    nudgeTime: hhmmRegex.test(String(rawSettings.nudgeTime || ''))
      ? rawSettings.nudgeTime
      : defaults.settings.nudgeTime,
    homeTime: hhmmRegex.test(String(rawSettings.homeTime || ''))
      ? rawSettings.homeTime
      : defaults.settings.homeTime,
    cutoffTime: hhmmRegex.test(String(rawSettings.cutoffTime || ''))
      ? rawSettings.cutoffTime
      : defaults.settings.cutoffTime,
    cutoffReminderTime: hhmmRegex.test(String(rawSettings.cutoffReminderTime || ''))
      ? rawSettings.cutoffReminderTime
      : defaults.settings.cutoffReminderTime,
    leaveTime: hhmmRegex.test(String(rawSettings.leaveTime || ''))
      ? rawSettings.leaveTime
      : defaults.settings.leaveTime,
    shiftStartTime: hhmmRegex.test(String(rawSettings.shiftStartTime || ''))
      ? rawSettings.shiftStartTime
      : defaults.settings.shiftStartTime,
    soundEnabled:
      rawSettings.soundEnabled === undefined ? true : Boolean(rawSettings.soundEnabled),
    lastNudgeDate:
      typeof rawSettings.lastNudgeDate === 'string' ? rawSettings.lastNudgeDate : null,
    lastCutoffNotifDate:
      typeof rawSettings.lastCutoffNotifDate === 'string' ? rawSettings.lastCutoffNotifDate : null
  };

  const rawGoals = raw.goals && typeof raw.goals === 'object' ? raw.goals : {};
  let shiftGoals = Array.isArray(rawGoals.shift)
    ? rawGoals.shift.map((g, idx) => sanitizeGoal(g, 'shift', idx)).filter(Boolean)
    : [...defaults.goals.shift];
  let offGoals = Array.isArray(rawGoals.off)
    ? rawGoals.off.map((g, idx) => sanitizeGoal(g, 'off', idx)).filter(Boolean)
    : [...defaults.goals.off];

  // Upgrade v1/v2/v3 -> v4: align Shift Day goals strictly pre-4 PM & Day Off goals with full blocks, keeping custom goals
  if (rawVersion < SCHEMA_VERSION) {
    const hasLegacyPostCutoffDefaults = shiftGoals.some(
      (g) => g.id === 'shift-audio-review' || g.id === 'shift-flashcards'
    );
    const customShiftGoals = shiftGoals.filter((g) => !LEGACY_DEFAULT_SHIFT_GOAL_IDS.has(g.id));
    if (hasLegacyPostCutoffDefaults) {
      shiftGoals = [...defaults.goals.shift, ...customShiftGoals];
    } else if (!hasCalisthenicsGoal(shiftGoals)) {
      shiftGoals = [defaults.goals.shift[0], ...shiftGoals];
    } else {
      const defaultShiftById = new Map(defaults.goals.shift.map((g) => [g.id, g]));
      shiftGoals = shiftGoals.map((g) => {
        const def = defaultShiftById.get(g.id);
        return def && (!g.scheduledStart || !g.scheduledEnd)
          ? { ...g, scheduledStart: def.scheduledStart, scheduledEnd: def.scheduledEnd }
          : g;
      });
    }

    const defaultOffById = new Map(defaults.goals.off.map((g) => [g.id, g]));
    offGoals = offGoals.map((g) => {
      const def = defaultOffById.get(g.id);
      return def && (!g.scheduledStart || !g.scheduledEnd)
        ? { ...g, scheduledStart: def.scheduledStart, scheduledEnd: def.scheduledEnd }
        : g;
    });
    if (!hasCalisthenicsGoal(offGoals)) {
      offGoals = [defaults.goals.off[0], ...offGoals];
    }
  }

  const rawRoutine = raw.routine && typeof raw.routine === 'object' ? raw.routine : null;
  let shiftRoutine =
    rawRoutine && Array.isArray(rawRoutine.shift)
      ? rawRoutine.shift.map((b, idx) => sanitizeRoutineBlock(b, 'r-shift', idx)).filter(Boolean)
      : [...defaults.routine.shift];
  let offRoutine =
    rawRoutine && Array.isArray(rawRoutine.off)
      ? rawRoutine.off.map((b, idx) => sanitizeRoutineBlock(b, 'r-off', idx)).filter(Boolean)
      : [...defaults.routine.off];

  // Refresh built-in v1/v2/v3 routine blocks so every block aligns with pre-4 PM Shift & Day Off slots, keeping custom blocks
  if (rawVersion < SCHEMA_VERSION && rawRoutine) {
    if (Array.isArray(rawRoutine.shift)) {
      const customShiftBlocks = shiftRoutine.filter((b) => !DEFAULT_SHIFT_ROUTINE_IDS.has(b.id));
      shiftRoutine = [...defaults.routine.shift, ...customShiftBlocks];
    }
    if (Array.isArray(rawRoutine.off)) {
      const customOffBlocks = offRoutine.filter((b) => !DEFAULT_OFF_ROUTINE_IDS.has(b.id));
      offRoutine = [...defaults.routine.off, ...customOffBlocks];
    }
  }

  const dailyHistory =
    raw.dailyHistory && typeof raw.dailyHistory === 'object' && !Array.isArray(raw.dailyHistory)
      ? raw.dailyHistory
      : {};

  const activeTimer =
    raw.activeTimer && typeof raw.activeTimer === 'object' ? raw.activeTimer : null;

  return {
    version: SCHEMA_VERSION,
    settings,
    goals: {
      shift: shiftGoals,
      off: offGoals
    },
    routine: {
      shift: shiftRoutine,
      off: offRoutine
    },
    dailyHistory,
    bestStreak: Math.max(0, Number(raw.bestStreak) || 0),
    streakSaves:
      raw.streakSaves === undefined
        ? 1
        : Math.min(2, Math.max(0, Math.floor(Number(raw.streakSaves) || 0))),
    lastSaveEarnedAt: Math.max(0, Math.floor(Number(raw.lastSaveEarnedAt) || 0)),
    petName:
      typeof raw.petName === 'string' && raw.petName.trim()
        ? raw.petName.trim().slice(0, 20)
        : 'Byte',
    activeTimer
  };
}

export function loadState(customStorage = null, now = new Date()) {
  const storage = getSafeStorage(customStorage);
  if (!storage) return createDefaultState(now);
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState(now);
    const parsed = JSON.parse(raw);
    return normalizeState(parsed, now);
  } catch {
    return createDefaultState(now);
  }
}

export function saveState(state, customStorage = null) {
  const storage = getSafeStorage(customStorage);
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function exportStateToJson(state) {
  const payload = {
    app: 'ShiftFocus',
    exportedAt: new Date().toISOString(),
    data: state
  };
  return JSON.stringify(payload, null, 2);
}

export function validateAndParseImport(jsonText, now = new Date()) {
  if (typeof jsonText !== 'string' || !jsonText.trim()) {
    throw new Error('Backup file is empty.');
  }
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Invalid JSON file. Please select a valid ShiftFocus backup.');
  }

  const candidate = parsed && typeof parsed === 'object' && parsed.data ? parsed.data : parsed;
  if (
    !candidate ||
    typeof candidate !== 'object' ||
    !candidate.goals ||
    !Array.isArray(candidate.goals.shift) ||
    !Array.isArray(candidate.goals.off)
  ) {
    throw new Error('Backup schema mismatch: missing Shift/Off goal lists.');
  }

  return normalizeState(candidate, now);
}
