import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MILESTONE_DAYS,
  calculateStreak,
  computeDailyTaskCountdowns,
  computeEightDayWrapped,
  findActiveRoutineBlockId,
  formatDateKey,
  formatHMS,
  getCutoffReminderStatus,
  getEffectiveShiftDate,
  getMilestoneCelebration,
  getPetStage,
  getRecentMomentumDays,
  getShiftCountdownStatus,
  getShiftCycleInfo,
  getStreakTier,
  getTikTokFlameStage,
  getTimeUntilShiftRollover,
  isTimeInRange,
  scaleDurationByEnergy
} from '../js/shift.js';
import {
  VALID_THEMES,
  createDefaultRoutine,
  createDefaultState,
  exportStateToJson,
  loadState,
  normalizeState,
  saveState,
  validateAndParseImport
} from '../js/storage.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, val) => map.set(key, String(val))
  };
}

test('6:00 AM rollover treats 02:30 as previous shift day and 06:05 as new day', () => {
  const preRollover = new Date(2026, 11, 15, 2, 30, 0); // Dec 15 02:30 AM -> Dec 14 shift
  const postRollover = new Date(2026, 11, 15, 6, 5, 0); // Dec 15 06:05 AM -> Dec 15

  assert.equal(formatDateKey(getEffectiveShiftDate(preRollover)), '2026-12-14');
  assert.equal(formatDateKey(getEffectiveShiftDate(postRollover)), '2026-12-15');
});

test('4-on / 4-off cycle math maps 8-day rotation and manual overrides accurately', () => {
  const start = '2026-12-14';
  const expected = [
    { day: 14, type: 'shift', label: 'Shift Day 1/4' },
    { day: 15, type: 'shift', label: 'Shift Day 2/4' },
    { day: 16, type: 'shift', label: 'Shift Day 3/4' },
    { day: 17, type: 'shift', label: 'Shift Day 4/4' },
    { day: 18, type: 'off', label: 'Day Off 1/4' },
    { day: 19, type: 'off', label: 'Day Off 2/4' },
    { day: 20, type: 'off', label: 'Day Off 3/4' },
    { day: 21, type: 'off', label: 'Day Off 4/4' },
    { day: 22, type: 'shift', label: 'Shift Day 1/4' }
  ];

  for (const item of expected) {
    const info = getShiftCycleInfo(start, new Date(2026, 11, item.day, 18, 0, 0), 'auto');
    assert.equal(info.dayType, item.type);
    assert.equal(info.autoLabel, item.label);
  }

  // Day 14 at 02:00 AM belongs to Dec 13 (7 days into previous cycle -> Off 4/4)
  const preShiftRoll = getShiftCycleInfo(start, new Date(2026, 11, 14, 2, 0, 0), 'auto');
  assert.equal(preShiftRoll.effectiveDateKey, '2026-12-13');
  assert.equal(preShiftRoll.dayType, 'off');

  // Manual override takes precedence
  const forcedOff = getShiftCycleInfo(start, new Date(2026, 11, 14, 18, 0, 0), 'off');
  assert.equal(forcedOff.dayType, 'off');
  assert.equal(forcedOff.isOverridden, true);
});

test('energy scaling adjusts duration and enforces 5-minute floor when exhausted', () => {
  assert.equal(scaleDurationByEnergy(15, 'normal'), 15);
  assert.equal(scaleDurationByEnergy(15, 'exhausted'), 10); // 7.5 -> 10
  assert.equal(scaleDurationByEnergy(8, 'exhausted'), 5); // 4 -> floor 5
  assert.equal(scaleDurationByEnergy(20, 'locked_in'), 30);
  assert.equal(scaleDurationByEnergy(40, 'exhausted'), 20);
});

test('streak counter counts full wins and 5-minute Minimum Viable Wins, ignoring skipped-only days', () => {
  const history = {
    '2026-12-11': { statuses: { a: { status: 'done' } } },
    '2026-12-12': { statuses: { a: { status: 'mvw_done', skipReason: 'Too tired' } } },
    '2026-12-13': { statuses: { a: { status: 'mvw_done', skipReason: 'No time' } } }
  };

  // Before today's first win on Dec 14, yesterday's 3-day streak stays active
  const beforeTodayWin = calculateStreak(history, '2026-12-14', 0);
  assert.equal(beforeTodayWin.currentStreak, 3);
  assert.equal(beforeTodayWin.totalMvwWins, 2);

  // Adding a win today extends streak to 4
  history['2026-12-14'] = { statuses: { a: { status: 'done' } } };
  const afterTodayWin = calculateStreak(history, '2026-12-14', 3);
  assert.equal(afterTodayWin.currentStreak, 4);
  assert.equal(afterTodayWin.bestStreak, 4);

  // If Dec 12 only had a skip, streak on Dec 14 only counts Dec 13 + Dec 14 = 2
  history['2026-12-12'] = { statuses: { a: { status: 'skipped', skipReason: 'Too tired' } } };
  const brokenStreak = calculateStreak(history, '2026-12-14', 4);
  assert.equal(brokenStreak.currentStreak, 2);
  assert.equal(brokenStreak.bestStreak, 4);
});

test('storage persistence and JSON export/import validation round-trip cleanly', () => {
  const storage = createMemoryStorage();
  const state = createDefaultState(new Date(2026, 11, 14, 18, 0, 0));
  assert.ok(state.goals.shift.length >= 3);
  assert.ok(state.goals.off.length >= 3);

  state.settings.energy = 'exhausted';
  state.goals.shift.push({
    id: 'custom-1',
    title: 'Custom Test Goal',
    baseMinutes: 25,
    tag: 'Lab',
    mvwNote: 'Do 5 min'
  });

  assert.equal(saveState(state, storage), true);
  const reloaded = loadState(storage, new Date(2026, 11, 14, 18, 0, 0));
  assert.equal(reloaded.settings.energy, 'exhausted');
  assert.equal(reloaded.goals.shift.at(-1).title, 'Custom Test Goal');

  const json = exportStateToJson(reloaded);
  const imported = validateAndParseImport(json);
  assert.equal(imported.settings.energy, 'exhausted');
  assert.equal(imported.goals.shift.at(-1).title, 'Custom Test Goal');

  assert.throws(() => validateAndParseImport('{bad json'), /Invalid JSON/);
  assert.throws(() => validateAndParseImport('{"hello":"world"}'), /schema mismatch/i);
});

test('routine time range and active block detection handle daytime and overnight shift hours', () => {
  const shiftRoutine = createDefaultRoutine().shift;

  assert.equal(isTimeInRange(15 * 60 + 5, '14:55', '15:15'), true);
  assert.equal(isTimeInRange(15 * 60 + 15, '14:55', '15:15'), false); // end exclusive
  assert.equal(isTimeInRange(23 * 60 + 30, '18:00', '06:00'), true); // overnight before midnight
  assert.equal(isTimeInRange(2 * 60 + 15, '18:00', '06:00'), true); // overnight after midnight
  assert.equal(isTimeInRange(6 * 60 + 15, '18:00', '06:00'), false);

  assert.equal(
    findActiveRoutineBlockId(shiftRoutine, new Date(2026, 11, 14, 15, 5, 0)),
    'r-shift-calisthenics'
  );
  assert.equal(
    findActiveRoutineBlockId(shiftRoutine, new Date(2026, 11, 14, 16, 20, 0)),
    'r-shift-prep'
  );
  assert.equal(
    findActiveRoutineBlockId(shiftRoutine, new Date(2026, 11, 15, 2, 15, 0)),
    'r-shift-work'
  );
  assert.equal(
    findActiveRoutineBlockId(shiftRoutine, new Date(2026, 11, 15, 7, 10, 0)),
    'r-shift-winddown'
  );
});

test('v3 defaults keep 4-5 PM work prep task-free, include Calisthenics goals, and migrate v1/v2 cleanly', () => {
  const defaults = createDefaultState(new Date(2026, 11, 14, 18, 0, 0));
  assert.equal(defaults.version, 3);
  assert.equal(defaults.settings.homeTime, '07:00');
  assert.equal(defaults.settings.leaveTime, '17:00');
  assert.equal(defaults.settings.shiftStartTime, '18:00');
  assert.ok(defaults.goals.shift.some((g) => g.tag === 'Calisthenics'));
  assert.ok(defaults.goals.off.some((g) => g.tag === 'Calisthenics'));
  assert.ok(defaults.routine.shift.some((b) => b.startTime === '07:00' && b.title.includes('Home')));

  const studyBlock = defaults.routine.shift.find((b) => b.id === 'r-shift-study');
  const prepBlock = defaults.routine.shift.find((b) => b.id === 'r-shift-prep');
  assert.equal(studyBlock.endTime, '16:00');
  assert.equal(prepBlock.startTime, '16:00');
  assert.equal(prepBlock.endTime, '17:00');
  assert.equal(prepBlock.linkedGoalId, null);

  // Simulate upgrading an existing v1 saved state without routine or calisthenics
  const legacyV1 = {
    version: 1,
    settings: { shiftStartDate: '2026-12-14', energy: 'exhausted' },
    goals: {
      shift: [{ id: 'custom-v1', title: 'Keep My Custom Goal', baseMinutes: 20, tag: 'Lab', mvwNote: '5m' }],
      off: [{ id: 'off-v1', title: 'Keep Off Goal', baseMinutes: 30, tag: 'HTB', mvwNote: '5m' }]
    },
    dailyHistory: { '2026-12-14': { statuses: { 'custom-v1': { status: 'done' } } } },
    bestStreak: 3
  };

  const migrated = normalizeState(legacyV1);
  assert.equal(migrated.version, 3);
  assert.equal(migrated.bestStreak, 3);
  assert.ok(migrated.goals.shift.some((g) => g.id === 'custom-v1'));
  assert.ok(migrated.goals.shift.some((g) => g.tag === 'Calisthenics'));
  assert.ok(migrated.goals.off.some((g) => g.tag === 'Calisthenics'));
  assert.ok(migrated.routine.shift.length >= 8);
  assert.ok(migrated.routine.off.length >= 5);

  // Simulate upgrading a v2 state with a user-added custom routine block
  const legacyV2 = {
    version: 2,
    settings: { shiftStartDate: '2026-12-14' },
    goals: defaults.goals,
    routine: {
      shift: [
        { id: 'r-shift-study', startTime: '16:15', endTime: '16:40', title: 'Old Study', category: 'Security+' },
        { id: 'r-shift-custom99', startTime: '14:40', endTime: '14:55', title: 'Custom Stretch', category: 'Mobility' }
      ],
      off: defaults.routine.off
    }
  };
  const migratedV2 = normalizeState(legacyV2);
  assert.equal(migratedV2.routine.shift.find((b) => b.id === 'r-shift-study').endTime, '16:00');
  assert.ok(migratedV2.routine.shift.some((b) => b.id === 'r-shift-custom99'));

  // Routine blocks round-trip through JSON export/import
  const imported = validateAndParseImport(exportStateToJson(migratedV2));
  assert.equal(imported.routine.shift.at(-1).title, 'Custom Stretch');
});

test('streak tiers, 14-day momentum heatmap, and themeColor validation work accurately', () => {
  assert.equal(getStreakTier(0).name, 'Cold Start');
  assert.equal(getStreakTier(2).name, 'Spark');
  assert.equal(getStreakTier(5).name, 'On Fire');
  assert.equal(getStreakTier(10).name, 'Unstoppable');
  assert.equal(getStreakTier(20).name, 'Shift Legend');

  const history = {
    '2026-12-13': { statuses: { a: { status: 'mvw_done' } } },
    '2026-12-14': { statuses: { a: { status: 'done' }, b: { status: 'mvw_done' } } }
  };
  const days = getRecentMomentumDays(history, '2026-12-14', 14);
  assert.equal(days.length, 14);
  assert.equal(days.at(-1).dateKey, '2026-12-14');
  assert.equal(days.at(-1).state, 'full');
  assert.equal(days.at(-1).fullWins, 1);
  assert.equal(days.at(-1).mvwWins, 1);
  assert.equal(days.at(-2).state, 'mvw');
  assert.equal(days[0].state, 'empty');

  const valid = normalizeState({
    settings: { themeColor: 'crimson' },
    goals: createDefaultState().goals
  });
  assert.equal(valid.settings.themeColor, 'crimson');

  const invalid = normalizeState({
    settings: { themeColor: 'neon_pink_invalid' },
    goals: createDefaultState().goals
  });
  assert.equal(invalid.settings.themeColor, 'cyber_lime');
  assert.ok(VALID_THEMES.includes('stealth_mono'));
});

test('TikTok flame stages, rollover countdown, Streak Restore, and Cyber Pet evolution work accurately', () => {
  assert.equal(getTikTokFlameStage(0).id, 'unlit');
  assert.equal(getTikTokFlameStage(2).id, 'ignite');
  assert.equal(getTikTokFlameStage(3).id, 'flame_3');
  assert.equal(getTikTokFlameStage(10).id, 'flame_10');
  assert.equal(getTikTokFlameStage(30).id, 'flame_30');
  assert.equal(getTikTokFlameStage(100).id, 'flame_100');

  assert.equal(getPetStage(0).name, 'Cyber Egg');
  assert.equal(getPetStage(3).name, 'Baby Byte');
  assert.equal(getPetStage(12).name, 'Cyber Scout');
  assert.equal(getPetStage(35).name, 'SOC Guardian');
  assert.equal(getPetStage(105).name, 'Apex Legend');

  // Countdown until next 6:00 AM rollover
  assert.equal(getTimeUntilShiftRollover(new Date(2026, 11, 14, 1, 30, 0)).formatted, '4h 30m');
  assert.equal(getTimeUntilShiftRollover(new Date(2026, 11, 14, 23, 0, 0)).formatted, '7h 0m');

  // Streak at risk vs. restorable via streak_saved
  const history = {
    '2026-12-11': { statuses: { a: { status: 'done' } } },
    '2026-12-12': { statuses: { a: { status: 'done' } } }
  };
  // On Dec 13 (before midnight/6AM), streak is 2 and atRisk = true
  const onDec13 = calculateStreak(history, '2026-12-13', 2);
  assert.equal(onDec13.currentStreak, 2);
  assert.equal(onDec13.litToday, false);
  assert.equal(onDec13.atRisk, true);
  assert.equal(onDec13.canRestore, false);

  // On Dec 14 (Dec 13 missed), streak is 0 but canRestore = true with restorableStreak = 3
  const onDec14Missed = calculateStreak(history, '2026-12-14', 2);
  assert.equal(onDec14Missed.currentStreak, 0);
  assert.equal(onDec14Missed.canRestore, true);
  assert.equal(onDec14Missed.missedDateKey, '2026-12-13');
  assert.equal(onDec14Missed.restorableStreak, 3);

  // Applying a Streak Save restores the 3-day chain!
  history['2026-12-13'] = { statuses: { __streak_save__: { status: 'streak_saved' } } };
  const afterRestore = calculateStreak(history, '2026-12-14', 2);
  assert.equal(afterRestore.currentStreak, 3);
  assert.equal(afterRestore.canRestore, false);
  assert.equal(afterRestore.atRisk, true);
  assert.equal(getRecentMomentumDays(history, '2026-12-14', 3)[1].state, 'saved');

  // streakSaves & petName persistence
  const normalized = normalizeState({
    streakSaves: 2,
    petName: 'Hex',
    goals: createDefaultState().goals
  });
  assert.equal(normalized.streakSaves, 2);
  assert.equal(normalized.petName, 'Hex');
});

test('countdown banner phases, unfinished cutoff reminder, and 8-day Shift Wrapped compute accurately', () => {
  const settings = {
    homeTime: '07:00',
    cutoffTime: '16:00',
    cutoffReminderTime: '15:30',
    leaveTime: '17:00',
    shiftStartTime: '18:00',
    lastCutoffNotifDate: null
  };

  // Pre-4 PM action window (15:20 -> 40m left, urgent when pending > 0)
  const actionBanner = getShiftCountdownStatus(new Date(2026, 11, 14, 15, 20, 0), settings, 'shift', 2);
  assert.equal(actionBanner.phase, 'action');
  assert.equal(actionBanner.isUrgent, true);
  assert.ok(actionBanner.text.includes('40m'));

  // Work prep window (16:15 -> Leave at 5:00 PM in 45m)
  const prepBanner = getShiftCountdownStatus(new Date(2026, 11, 14, 16, 15, 0), settings, 'shift', 1);
  assert.equal(prepBanner.phase, 'prep');
  assert.ok(prepBanner.text.includes('45m'));

  // Cutoff reminder triggers at 15:40 when goals are pending
  const pendingGoals = [{ id: 'shift-calisthenics', title: 'Pre-Shift Calisthenics' }];
  const due = getCutoffReminderStatus(new Date(2026, 11, 14, 15, 40, 0), settings, pendingGoals, '2026-12-14');
  assert.equal(due.isDue, true);
  assert.equal(due.shouldNotifyBrowser, true);
  assert.ok(due.message.includes('Pre-Shift Calisthenics'));

  const notDueYet = getCutoffReminderStatus(new Date(2026, 11, 14, 15, 0, 0), settings, pendingGoals, '2026-12-14');
  assert.equal(notDueYet.isDue, false);

  // 8-Day Shift Wrapped summary aggregation
  const state = createDefaultState(new Date(2026, 11, 14, 18, 0, 0));
  state.petName = 'Hex';
  state.dailyHistory = {
    '2026-12-12': {
      statuses: {
        'shift-calisthenics': { status: 'done' },
        'shift-secplus-qs': { status: 'mvw_done' }
      }
    },
    '2026-12-13': {
      statuses: {
        'shift-calisthenics': { status: 'skipped', skipReason: 'Too tired' },
        'shift-flashcards': { status: 'mvw_done' }
      }
    },
    '2026-12-14': {
      statuses: {
        'off-htb-module': { status: 'done' }
      }
    }
  };
  const wrapped = computeEightDayWrapped(state, '2026-12-14');
  assert.equal(wrapped.activeDays, 3);
  assert.equal(wrapped.fullWins, 2);
  assert.equal(wrapped.mvwWins, 2);
  assert.equal(wrapped.totalWins, 4);
  assert.equal(wrapped.totalMinutes, 15 + 5 + 5 + 40);
  assert.equal(wrapped.topSkipReason.reason, 'Too tired');
  assert.equal(wrapped.categories[0].name, 'HTB SOC');
  assert.equal(wrapped.petName, 'Hex');
  assert.ok(wrapped.shareText.includes('ShiftFocus 8-Day Wrapped'));
});

test('getShiftCountdownStatus adapts dynamically to active Focus task and pre-4 PM fit', () => {
  const settings = {
    homeTime: '07:00',
    cutoffTime: '16:00',
    leaveTime: '17:00',
    shiftStartTime: '18:00',
    cutoffReminderMinutes: 30
  };
  const at1535 = new Date(2026, 11, 14, 15, 35, 0); // 25m before 16:00

  const fitsTask = getShiftCountdownStatus(
    at1535,
    settings,
    'shift',
    2,
    { id: 'shift-calisthenics', title: 'Pre-Shift Calisthenics', targetMinutes: 15 },
    []
  );
  assert.ok(fitsTask.text.includes('Pre-Shift Calisthenics (15m)'));
  assert.ok(fitsTask.text.includes('25m left'));

  const overflowTask = getShiftCountdownStatus(
    at1535,
    settings,
    'shift',
    2,
    { id: 'shift-htb', title: 'HTB Lab Deep Dive', targetMinutes: 45 },
    []
  );
  assert.equal(overflowTask.isUrgent, true);
  assert.ok(overflowTask.text.includes('HTB Lab Deep Dive (45m)'));
  assert.ok(overflowTask.text.includes('5m MVW'));

  // Day Off linked routine slot countdown
  const routineOff = [
    { id: 'off-1', title: 'HTB Block', start: '13:00', end: '15:00', linkedGoalId: 'off-htb-module' }
  ];
  const at1415 = new Date(2026, 11, 14, 14, 15, 0);
  const activeSlot = getShiftCountdownStatus(
    at1415,
    settings,
    'off',
    2,
    { id: 'off-htb-module', title: 'Complete 1 HTB SOC Lab Section', targetMinutes: 40 },
    routineOff
  );
  assert.equal(activeSlot.badge, 'Active Slot');
  assert.ok(activeSlot.text.includes('45m left in slot'));
});

test('getMilestoneCelebration resolves 3d, 10d, 30d, 100d milestones only', () => {
  assert.deepEqual(MILESTONE_DAYS, [3, 10, 30, 100]);
  assert.equal(getMilestoneCelebration(2), null);
  assert.equal(getMilestoneCelebration(11), null);
  const m3 = getMilestoneCelebration(3);
  const m100 = getMilestoneCelebration(100);
  assert.equal(m3.flameColor, '#ff4d00');
  assert.ok(m3.title.includes('3-Day'));
  assert.equal(m100.flameColor, '#00d4ff');
  assert.ok(m100.title.includes('100-Day'));
});

test('formatHMS formats seconds into HH:MM:SS cleanly', () => {
  assert.equal(formatHMS(0).formatted, '00:00:00');
  const hms = formatHMS(3665);
  assert.equal(hms.hh, '01');
  assert.equal(hms.mm, '01');
  assert.equal(hms.ss, '05');
  assert.equal(hms.formatted, '01:01:05');
});

test('computeDailyTaskCountdowns orders tasks, removes finished countdowns, and handles overnight hours', () => {
  const fresh = createDefaultState(new Date(2026, 11, 14, 14, 0, 0));
  const shiftGoals = fresh.goals.shift;
  const shiftRoutine = fresh.routine.shift;
  const settings = fresh.settings;

  // At 14:40: Calisthenics (14:55) is 15m away; chronological order puts it first
  const at1440 = new Date(2026, 11, 14, 14, 40, 0);
  const res1 = computeDailyTaskCountdowns(at1440, settings, 'shift', shiftGoals, {}, shiftRoutine, 'normal');
  assert.equal(res1.pendingCount, 4);
  assert.equal(res1.nextTask.goalId, 'shift-calisthenics');
  assert.equal(res1.nextTask.hms.formatted, '00:15:00');
  assert.deepEqual(
    res1.queue.map((q) => q.goalId),
    ['shift-calisthenics', 'shift-secplus-qs', 'shift-audio-review', 'shift-flashcards']
  );

  // Completing Calisthenics removes its countdown and promotes Security+ to Hero Spotlight
  const statusesAfterOne = {
    'shift-calisthenics': { status: 'done' }
  };
  const res2 = computeDailyTaskCountdowns(at1440, settings, 'shift', shiftGoals, statusesAfterOne, shiftRoutine, 'normal');
  assert.equal(res2.pendingCount, 3);
  assert.equal(res2.completedCount, 1);
  assert.equal(res2.nextTask.goalId, 'shift-secplus-qs');
  assert.equal(res2.queue.some((q) => q.goalId === 'shift-calisthenics'), false);

  // Completing all tasks sets allDone true, empty queue, and live rollover countdown
  const allStatuses = {
    'shift-calisthenics': { status: 'done' },
    'shift-secplus-qs': { status: 'mvw_done' },
    'shift-audio-review': { status: 'done' },
    'shift-flashcards': { status: 'done' }
  };
  const resDone = computeDailyTaskCountdowns(at1440, settings, 'shift', shiftGoals, allStatuses, shiftRoutine, 'normal');
  assert.equal(resDone.allDone, true);
  assert.equal(resDone.nextTask, null);
  assert.equal(resDone.queue.length, 0);
  assert.ok(resDone.rolloverSeconds > 0);

  // Overnight at 02:00 AM: 18:00-06:00 flashcards block is still Live with 04:00:00 remaining
  const at0200 = new Date(2026, 11, 15, 2, 0, 0);
  const onlyFlashcards = {
    'shift-calisthenics': { status: 'done' },
    'shift-secplus-qs': { status: 'done' },
    'shift-audio-review': { status: 'done' }
  };
  const resNight = computeDailyTaskCountdowns(at0200, settings, 'shift', shiftGoals, onlyFlashcards, shiftRoutine, 'normal');
  assert.equal(resNight.nextTask.goalId, 'shift-flashcards');
  assert.equal(resNight.nextTask.state, 'live');
  assert.equal(resNight.nextTask.hms.formatted, '04:00:00');
});
