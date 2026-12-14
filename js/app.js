import {
  ENERGY_MODES,
  calculateStreak,
  computeDailyTaskCountdowns,
  computeEightDayWrapped,
  findActiveRoutineBlockId,
  formatDurationMinutes,
  formatHMS,
  formatHHMM,
  formatTimeRange,
  getCutoffReminderStatus,
  getMilestoneCelebration,
  getPetStage,
  getRecentMomentumDays,
  getShiftCountdownStatus,
  getShiftCycleInfo,
  getTikTokFlameStage,
  getTimeUntilShiftRollover,
  scaleDurationByEnergy
} from './shift.js';
import {
  VALID_THEMES,
  createDefaultState,
  exportStateToJson,
  loadState,
  saveState,
  validateAndParseImport
} from './storage.js';
import { CountdownTimer, playCompletionChime, playMilestoneFanfare } from './timer.js';
import {
  formatCurrentHHMM,
  getNotificationPermission,
  requestNotificationPermission,
  sendBrowserNotification
} from './notifications.js';

const COMPLETION_RING_CIRCUMFERENCE = 2 * Math.PI * 19; // r=19 in index.html
const TIMER_RING_CIRCUMFERENCE = 2 * Math.PI * 80; // r=80 in index.html

const state = loadState();
let activeView = 'focus';
let activeRoutineTab = null; // initialized to today's dayType on boot
let activeGoalsTab = null; // initialized to today's dayType on boot
let selectedFocusIndex = 0;
let activeTimerPreset = 'goal'; // 'starter' | 'sprint' | 'goal' | 'custom'
let customTimerSeconds = 600;
let skipModalState = { goalId: null, reason: null };
let dismissedCutoffDateKey = null;
let forcedCutoffPreview = false;
let activeWrappedSlide = 0;
let lastCountdownSignature = '';

const el = {
  body: document.body,
  effectiveDateLabel: document.getElementById('effective-date-label'),
  shiftPillBtn: document.getElementById('shift-pill-btn'),
  shiftBadgeText: document.getElementById('shift-badge-text'),
  cycleStrip: document.getElementById('cycle-strip'),
  energyButtons: Array.from(document.querySelectorAll('[data-energy-option]')),
  energyHint: document.getElementById('energy-hint'),
  completionRingCircle: document.getElementById('completion-ring-circle'),
  completionRingText: document.getElementById('completion-ring-text'),
  completionSub: document.getElementById('completion-sub'),
  streakCardBtn: document.getElementById('streak-card-btn'),
  streakStatusPill: document.getElementById('streak-status-pill'),
  streakMiniDots: document.getElementById('streak-mini-dots'),
  streakCount: document.getElementById('streak-count'),
  streakUnit: document.getElementById('streak-unit'),
  streakSub: document.getElementById('streak-sub'),
  themeCycleBtn: document.getElementById('theme-cycle-btn'),
  themeSwatchButtons: Array.from(document.querySelectorAll('[data-theme-option]')),
  viewPanels: {
    focus: document.getElementById('view-focus'),
    countdown: document.getElementById('view-countdown'),
    routine: document.getElementById('view-routine'),
    goals: document.getElementById('view-goals'),
    settings: document.getElementById('view-settings')
  },
  navButtons: Array.from(document.querySelectorAll('[data-view]')),

  // Focus view
  countdownBanner: document.getElementById('countdown-banner'),
  openCountdownViewBtn: document.getElementById('open-countdown-view-btn'),
  countdownPhaseBadge: document.getElementById('countdown-phase-badge'),
  countdownText: document.getElementById('countdown-text'),
  openWrappedBtn: document.getElementById('open-wrapped-btn'),
  unfinishedAlert: document.getElementById('unfinished-alert'),
  unfinishedAlertTitle: document.getElementById('unfinished-alert-title'),
  unfinishedAlertCopy: document.getElementById('unfinished-alert-copy'),
  unfinishedGoalsList: document.getElementById('unfinished-goals-list'),
  dismissUnfinishedBtn: document.getElementById('dismiss-unfinished-btn'),
  focusCardContainer: document.getElementById('focus-card-container'),
  focusDoneContainer: document.getElementById('focus-done-container'),
  focusQueuePill: document.getElementById('focus-queue-pill'),
  prevTaskBtn: document.getElementById('prev-task-btn'),
  nextTaskBtn: document.getElementById('next-task-btn'),
  focusTaskTag: document.getElementById('focus-task-tag'),
  focusMvwBadge: document.getElementById('focus-mvw-badge'),
  focusTaskTitle: document.getElementById('focus-task-title'),
  focusMvwNote: document.getElementById('focus-mvw-note'),
  focusScaledDuration: document.getElementById('focus-scaled-duration'),
  focusBaseDuration: document.getElementById('focus-base-duration'),
  timerDial: document.getElementById('timer-dial'),
  timerArc: document.getElementById('timer-arc'),
  timerDisplay: document.getElementById('timer-display'),
  timerStatus: document.getElementById('timer-status'),
  presetChips: Array.from(document.querySelectorAll('[data-preset]')),
  toggleCustomTimerBtn: document.getElementById('toggle-custom-timer-btn'),
  customTimerForm: document.getElementById('custom-timer-form'),
  customMinInput: document.getElementById('custom-min-input'),
  customSecInput: document.getElementById('custom-sec-input'),
  timerStartBtn: document.getElementById('timer-start-btn'),
  completeTaskBtn: document.getElementById('complete-task-btn'),
  timerResetBtn: document.getElementById('timer-reset-btn'),
  skipTaskBtn: document.getElementById('skip-task-btn'),
  doneSummaryPills: document.getElementById('done-summary-pills'),
  doneAddGoalBtn: document.getElementById('done-add-goal-btn'),
  doneManageGoalsBtn: document.getElementById('done-manage-goals-btn'),

  // Dedicated Countdown view
  cdDayBadge: document.getElementById('cd-day-badge'),
  cdDayModePills: Array.from(document.querySelectorAll('[data-cd-override]')),
  cdPhaseBadge: document.getElementById('cd-phase-badge'),
  cdPhaseLabel: document.getElementById('cd-phase-label'),
  cdPhaseTimer: document.getElementById('cd-phase-timer'),
  cdBudgetPill: document.getElementById('cd-budget-pill'),
  cdProgressLabel: document.getElementById('cd-progress-label'),
  cdRemainingMeta: document.getElementById('cd-remaining-meta'),
  cdLiveClock: document.getElementById('cd-live-clock'),
  cdProgressFill: document.getElementById('cd-progress-fill'),
  cdHeroCard: document.getElementById('cd-hero-card'),
  cdHeroRank: document.getElementById('cd-hero-rank'),
  cdHeroTag: document.getElementById('cd-hero-tag'),
  cdHeroState: document.getElementById('cd-hero-state'),
  cdHeroTitle: document.getElementById('cd-hero-title'),
  cdHeroWindow: document.getElementById('cd-hero-window'),
  cdHeroClockLabel: document.getElementById('cd-hero-clock-label'),
  cdHeroH: document.getElementById('cd-hero-h'),
  cdHeroM: document.getElementById('cd-hero-m'),
  cdHeroS: document.getElementById('cd-hero-s'),
  cdHeroWindowBar: document.getElementById('cd-hero-window-bar'),
  cdHeroFit: document.getElementById('cd-hero-fit'),
  cdHeroFocusBtn: document.getElementById('cd-hero-focus-btn'),
  cdHeroDoneBtn: document.getElementById('cd-hero-done-btn'),
  cdHeroMvwBtn: document.getElementById('cd-hero-mvw-btn'),
  cdHeroSkipBtn: document.getElementById('cd-hero-skip-btn'),
  cdAllDoneCard: document.getElementById('cd-all-done-card'),
  cdAllDoneSub: document.getElementById('cd-all-done-sub'),
  cdResetClock: document.getElementById('cd-reset-clock'),
  cdDoneWrappedBtn: document.getElementById('cd-done-wrapped-btn'),
  cdDoneAddGoalBtn: document.getElementById('cd-done-add-goal-btn'),
  cdQueueSection: document.getElementById('cd-queue-section'),
  cdQueueCount: document.getElementById('cd-queue-count'),
  cdQueueList: document.getElementById('cd-queue-list'),
  cdAnchorsHeading: document.getElementById('cd-anchors-heading'),
  cdOpenWrappedBtn: document.getElementById('cd-open-wrapped-btn'),
  cdAnchorsGrid: document.getElementById('cd-anchors-grid'),

  // Routine view
  routineTabShift: document.getElementById('routine-tab-shift'),
  routineTabOff: document.getElementById('routine-tab-off'),
  addRoutineBtn: document.getElementById('add-routine-btn'),
  routineSummaryTitle: document.getElementById('routine-summary-title'),
  routineSummaryNote: document.getElementById('routine-summary-note'),
  routineList: document.getElementById('routine-list'),

  // Goals view
  goalsTabShift: document.getElementById('goals-tab-shift'),
  goalsTabOff: document.getElementById('goals-tab-off'),
  addGoalBtn: document.getElementById('add-goal-btn'),
  goalsListNote: document.getElementById('goals-list-note'),
  goalsList: document.getElementById('goals-list'),

  // Settings view
  shiftStartInput: document.getElementById('shift-start-input'),
  dayOverrideSelect: document.getElementById('day-override-select'),
  upcomingCalendar: document.getElementById('upcoming-calendar'),
  anchorHomeInput: document.getElementById('anchor-home-input'),
  anchorCutoffInput: document.getElementById('anchor-cutoff-input'),
  anchorLeaveInput: document.getElementById('anchor-leave-input'),
  anchorShiftInput: document.getElementById('anchor-shift-input'),
  notifPermissionBadge: document.getElementById('notif-permission-badge'),
  notifEnabledToggle: document.getElementById('notif-enabled-toggle'),
  notifTimeInput: document.getElementById('notif-time-input'),
  cutoffReminderInput: document.getElementById('cutoff-reminder-input'),
  soundEnabledToggle: document.getElementById('sound-enabled-toggle'),
  testNotifBtn: document.getElementById('test-notif-btn'),
  testCutoffBtn: document.getElementById('test-cutoff-btn'),
  exportJsonBtn: document.getElementById('export-json-btn'),
  importJsonInput: document.getElementById('import-json-input'),
  resetDefaultsBtn: document.getElementById('reset-defaults-btn'),
  backupStatus: document.getElementById('backup-status'),

  // Skip Modal
  skipModal: document.getElementById('skip-modal'),
  closeSkipModalBtn: document.getElementById('close-skip-modal-btn'),
  skipTaskName: document.getElementById('skip-task-name'),
  reasonButtons: Array.from(document.querySelectorAll('[data-skip-reason]')),
  mvwOfferBox: document.getElementById('mvw-offer-box'),
  mvwOfferCopy: document.getElementById('mvw-offer-copy'),
  mvwOfferStep: document.getElementById('mvw-offer-step'),
  acceptMvwBtn: document.getElementById('accept-mvw-btn'),
  cancelSkipBtn: document.getElementById('cancel-skip-btn'),
  confirmFullSkipBtn: document.getElementById('confirm-full-skip-btn'),

  // Goal Modal
  goalModal: document.getElementById('goal-modal'),
  goalForm: document.getElementById('goal-form'),
  goalModalTitle: document.getElementById('goal-modal-title'),
  closeGoalModalBtn: document.getElementById('close-goal-modal-btn'),
  cancelGoalBtn: document.getElementById('cancel-goal-btn'),
  goalEditId: document.getElementById('goal-edit-id'),
  goalTitleInput: document.getElementById('goal-title-input'),
  goalDayTypeSelect: document.getElementById('goal-daytype-select'),
  goalMinutesInput: document.getElementById('goal-minutes-input'),
  goalTagInput: document.getElementById('goal-tag-input'),
  goalMvwInput: document.getElementById('goal-mvw-input'),
  goalStartInput: document.getElementById('goal-start-input'),
  goalEndInput: document.getElementById('goal-end-input'),

  // Routine Modal
  routineModal: document.getElementById('routine-modal'),
  routineForm: document.getElementById('routine-form'),
  routineModalTitle: document.getElementById('routine-modal-title'),
  closeRoutineModalBtn: document.getElementById('close-routine-modal-btn'),
  cancelRoutineBtn: document.getElementById('cancel-routine-btn'),
  routineEditId: document.getElementById('routine-edit-id'),
  routineTitleInput: document.getElementById('routine-title-input'),
  routineDayTypeSelect: document.getElementById('routine-daytype-select'),
  routineCategoryInput: document.getElementById('routine-category-input'),
  routineStartInput: document.getElementById('routine-start-input'),
  routineEndInput: document.getElementById('routine-end-input'),
  routineNoteInput: document.getElementById('routine-note-input'),

  // Streak Hub Modal & Sparks
  streakModal: document.getElementById('streak-modal'),
  closeStreakModalBtn: document.getElementById('close-streak-modal-btn'),
  closeStreakCtaBtn: document.getElementById('close-streak-cta-btn'),
  streakSavesPill: document.getElementById('streak-saves-pill'),
  streakEmblemBtn: document.getElementById('streak-emblem-btn'),
  streakModalCount: document.getElementById('streak-modal-count'),
  streakModalTier: document.getElementById('streak-modal-tier'),
  streakCountdownLine: document.getElementById('streak-countdown-line'),
  streakRestoreBox: document.getElementById('streak-restore-box'),
  streakRestoreCopy: document.getElementById('streak-restore-copy'),
  restoreStreakBtn: document.getElementById('restore-streak-btn'),
  streakMilestoneLabel: document.getElementById('streak-milestone-label'),
  streakMilestoneBar: document.getElementById('streak-milestone-bar'),
  streakMilestones: document.getElementById('streak-milestones'),
  streakPetBtn: document.getElementById('streak-pet-btn'),
  streakPetName: document.getElementById('streak-pet-name'),
  streakPetStage: document.getElementById('streak-pet-stage'),
  renamePetBtn: document.getElementById('rename-pet-btn'),
  petRenameForm: document.getElementById('pet-rename-form'),
  petNameInput: document.getElementById('pet-name-input'),
  streakQuote: document.getElementById('streak-quote'),
  streakMetricBest: document.getElementById('streak-metric-best'),
  streakMetricFull: document.getElementById('streak-metric-full'),
  streakMetricMvw: document.getElementById('streak-metric-mvw'),
  streakHeatmap: document.getElementById('streak-heatmap'),
  streakDayDetail: document.getElementById('streak-day-detail'),
  wrappedModal: document.getElementById('wrapped-modal'),
  wrappedProgressBars: document.getElementById('wrapped-progress-bars'),
  closeWrappedBtn: document.getElementById('close-wrapped-btn'),
  wrappedStage: document.getElementById('wrapped-stage'),
  wrappedPrevBtn: document.getElementById('wrapped-prev-btn'),
  wrappedStepLabel: document.getElementById('wrapped-step-label'),
  wrappedNextBtn: document.getElementById('wrapped-next-btn'),
  copyWrappedBtn: document.getElementById('copy-wrapped-btn'),
  milestoneOverlay: document.getElementById('milestone-overlay'),
  milestoneStage: document.getElementById('milestone-stage'),
  milestoneDaysChip: document.getElementById('milestone-days-chip'),
  milestoneTitle: document.getElementById('milestone-title'),
  milestoneBadge: document.getElementById('milestone-badge'),
  milestoneSubtitle: document.getElementById('milestone-subtitle'),
  closeMilestoneBtn: document.getElementById('close-milestone-btn'),
  sparkLayer: document.getElementById('spark-layer'),

  toastRegion: document.getElementById('toast-region')
};

function showToast(message) {
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  el.toastRegion.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, 3200);
}

function getCycle() {
  return getShiftCycleInfo(state.settings.shiftStartDate, new Date(), state.settings.dayOverride);
}

function getDayRecord(dateKey) {
  if (!state.dailyHistory[dateKey]) {
    state.dailyHistory[dateKey] = { statuses: {}, routineDone: {} };
  }
  if (!state.dailyHistory[dateKey].statuses) {
    state.dailyHistory[dateKey].statuses = {};
  }
  if (!state.dailyHistory[dateKey].routineDone) {
    state.dailyHistory[dateKey].routineDone = {};
  }
  return state.dailyHistory[dateKey];
}

function getPendingGoals(cycle) {
  const dayGoals = state.goals[cycle.dayType] || [];
  const dayRecord = getDayRecord(cycle.effectiveDateKey);
  return dayGoals.filter((goal) => {
    const entry = dayRecord.statuses[goal.id];
    if (!entry) return true;
    return entry.status === 'pending' || entry.status === 'mvw_active';
  });
}

function getActiveFocusGoal(cycle) {
  const pending = getPendingGoals(cycle);
  if (pending.length === 0) return { goal: null, pending, index: 0 };
  if (selectedFocusIndex >= pending.length) {
    selectedFocusIndex = 0;
  } else if (selectedFocusIndex < 0) {
    selectedFocusIndex = pending.length - 1;
  }
  return { goal: pending[selectedFocusIndex], pending, index: selectedFocusIndex };
}

function getTargetMinutesForGoal(goal, cycle) {
  const dayRecord = getDayRecord(cycle.effectiveDateKey);
  const entry = dayRecord.statuses[goal.id];
  if (entry && entry.status === 'mvw_active') {
    return 5;
  }
  return scaleDurationByEnergy(goal.baseMinutes, state.settings.energy);
}

function getPresetSeconds(goal, cycle) {
  if (activeTimerPreset === 'starter') return 5 * 60;
  if (activeTimerPreset === 'sprint') return 15 * 60;
  if (activeTimerPreset === 'custom') return Math.max(1, customTimerSeconds);
  return getTargetMinutesForGoal(goal, cycle) * 60;
}

function persistTimerSnapshot(snapshot) {
  const cycle = getCycle();
  const { goal } = getActiveFocusGoal(cycle);
  if (!goal) {
    state.activeTimer = null;
  } else {
    state.activeTimer = {
      dateKey: cycle.effectiveDateKey,
      goalId: goal.id,
      preset: activeTimerPreset,
      totalSeconds: snapshot.totalSeconds,
      remainingMs: snapshot.remainingMs,
      running: snapshot.running,
      targetEndMs: snapshot.targetEndMs
    };
  }
  saveState(state);
}

const timer = new CountdownTimer({
  onTick: (snapshot) => {
    renderTimerVisuals(snapshot);
    if (snapshot.running) {
      persistTimerSnapshot(snapshot);
    }
  },
  onComplete: () => {
    if (state.settings.soundEnabled) {
      playCompletionChime();
    }
    const cycle = getCycle();
    const { goal } = getActiveFocusGoal(cycle);
    if (goal) {
      completeGoal(goal.id, 'Timer complete');
      if (state.settings.notificationsEnabled) {
        sendBrowserNotification('Timer Complete — Win Logged!', `Finished: ${goal.title}`);
      }
    }
  }
});

function getCategoryTone(category) {
  const value = String(category || '').toLowerCase();
  if (value.includes('calisthenics') || value.includes('mobility')) return 'calisthenics';
  if (value.includes('security') || value.includes('recall') || value.includes('audio')) {
    return 'security';
  }
  if (value.includes('htb') || value.includes('log') || value.includes('packet') || value.includes('lab')) {
    return 'htb';
  }
  if (value.includes('sleep')) return 'sleep';
  if (value.includes('prep') || value.includes('commute')) return 'prep';
  if (value === 'work') return 'work';
  return 'neutral';
}

function renderTimerVisuals(snapshot) {
  el.timerDisplay.textContent = snapshot.formatted;
  el.timerDial.classList.toggle('is-running', Boolean(snapshot.running));
  el.timerArc.style.strokeDasharray = `${TIMER_RING_CIRCUMFERENCE}`;
  el.timerArc.style.strokeDashoffset = `${TIMER_RING_CIRCUMFERENCE * (1 - snapshot.progress)}`;

  if (snapshot.running) {
    el.timerStartBtn.textContent = 'Pause';
    el.timerStatus.textContent = 'Focus active';
  } else if (snapshot.remainingMs < snapshot.totalSeconds * 1000 && snapshot.remainingMs > 0) {
    el.timerStartBtn.textContent = 'Resume';
    el.timerStatus.textContent = 'Paused';
  } else {
    el.timerStartBtn.textContent = 'Start Focus';
    el.timerStatus.textContent = 'Ready to start';
  }
}

function syncTimerToActiveGoal(forceDuration = false) {
  const cycle = getCycle();
  const { goal } = getActiveFocusGoal(cycle);
  if (!goal) {
    timer.pause();
    state.activeTimer = null;
    saveState(state);
    return;
  }

  const snap = timer.getSnapshot();
  if (snap.running && !forceDuration) return;

  const targetSeconds = getPresetSeconds(goal, cycle);
  timer.setDuration(targetSeconds);
  persistTimerSnapshot(timer.getSnapshot());
}

function triggerEmberBurst(originEl, count = 14, color = null) {
  if (!originEl || !el.sparkLayer) return;
  const rect = originEl.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;

  for (let i = 0; i < count; i += 1) {
    const spark = document.createElement('span');
    spark.className = 'spark-particle';
    if (color) {
      spark.style.setProperty('--spark-color', color);
    }
    const angle = (Math.PI * 2 * i) / count + (Math.random() * 0.35 - 0.17);
    const dist = 34 + Math.random() * (count > 14 ? 86 : 52);
    spark.style.left = `${cx}px`;
    spark.style.top = `${cy}px`;
    spark.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
    spark.style.setProperty('--dy', `${Math.sin(angle) * dist - 14}px`);
    el.sparkLayer.appendChild(spark);
    setTimeout(() => spark.remove(), 820);
  }
}

function showMilestoneCelebration(days, isPreview = false) {
  const milestone = getMilestoneCelebration(days);
  if (!milestone || !el.milestoneOverlay) return;

  el.milestoneOverlay.style.setProperty('--milestone-color', milestone.flameColor);
  el.milestoneOverlay.style.setProperty('--milestone-core', milestone.coreColor);
  el.milestoneOverlay.style.setProperty('--milestone-glow', milestone.glowColor);
  el.milestoneDaysChip.textContent = `${milestone.days} DAYS${isPreview ? ' · PREVIEW' : ''}`;
  el.milestoneTitle.textContent = milestone.title;
  el.milestoneBadge.textContent = milestone.badge;
  el.milestoneSubtitle.textContent = milestone.subtitle;
  el.closeMilestoneBtn.textContent = isPreview ? 'Close Preview' : 'Keep Grinding';

  el.milestoneOverlay.hidden = false;
  if (el.milestoneStage) {
    el.milestoneStage.style.animation = 'none';
    void el.milestoneStage.offsetWidth;
    el.milestoneStage.style.animation = '';
  }

  triggerEmberBurst(el.milestoneStage || el.milestoneOverlay, 28, milestone.flameColor);
  if (state.settings.soundEnabled) {
    playMilestoneFanfare();
  }
}

function closeMilestoneCelebration() {
  if (el.milestoneOverlay) {
    el.milestoneOverlay.hidden = true;
  }
}

const THEME_LABELS = {
  cyber_lime: 'Cyber Lime',
  crimson: 'Crimson',
  stealth_mono: 'Stealth Mono',
  solar_amber: 'Solar Amber',
  electric_violet: 'Violet'
};

function applyTheme(themeKey) {
  const safeTheme = VALID_THEMES.includes(themeKey) ? themeKey : 'cyber_lime';
  el.body.dataset.theme = safeTheme;
  for (const btn of el.themeSwatchButtons) {
    const isSelected = btn.dataset.themeOption === safeTheme;
    btn.classList.toggle('is-active', isSelected);
    btn.setAttribute('aria-checked', String(isSelected));
  }
  if (el.themeCycleBtn) {
    el.themeCycleBtn.title = `Theme: ${THEME_LABELS[safeTheme] || safeTheme} (tap to switch)`;
  }
}

function setThemeColor(themeKey, notify = false) {
  const safeTheme = VALID_THEMES.includes(themeKey) ? themeKey : 'cyber_lime';
  state.settings.themeColor = safeTheme;
  saveState(state);
  applyTheme(safeTheme);
  if (notify) {
    showToast(`Theme: ${THEME_LABELS[safeTheme]}`);
  }
}

function completeGoal(goalId, sourceLabel = 'Marked done') {
  const cycle = getCycle();
  const prevStreak = calculateStreak(state.dailyHistory, cycle.effectiveDateKey, state.bestStreak).currentStreak;
  const dayRecord = getDayRecord(cycle.effectiveDateKey);
  const existing = dayRecord.statuses[goalId];
  const isMvw = existing && existing.status === 'mvw_active';
  dayRecord.statuses[goalId] = {
    status: isMvw ? 'mvw_done' : 'done',
    skipReason: existing?.skipReason || null,
    completedAt: new Date().toISOString()
  };

  const streak = calculateStreak(state.dailyHistory, cycle.effectiveDateKey, state.bestStreak);
  state.bestStreak = streak.bestStreak;

  // Earn +1 Streak Save shield (max 2) on every 7-day milestone
  const earnedMilestone = Math.floor(streak.currentStreak / 7) * 7;
  let earnedNewSave = false;
  if (earnedMilestone >= 7 && earnedMilestone > (state.lastSaveEarnedAt || 0)) {
    state.lastSaveEarnedAt = earnedMilestone;
    if ((state.streakSaves ?? 1) < 2) {
      state.streakSaves = Math.min(2, (state.streakSaves ?? 1) + 1);
      earnedNewSave = true;
    }
  }

  state.activeTimer = null;
  activeTimerPreset = 'goal';
  saveState(state);

  const stage = getTikTokFlameStage(streak.currentStreak);
  showToast(
    earnedNewSave
      ? `${streak.currentStreak}-day flame! +1 Streak Save earned`
      : isMvw
        ? `5-Min Win! ${stage.label}: ${streak.currentStreak}d`
        : `${sourceLabel}! ${stage.label}: ${streak.currentStreak}d`
  );

  renderAll();
  syncTimerToActiveGoal(true);

  if (el.streakCardBtn) {
    el.streakCardBtn.classList.remove('is-popping');
    void el.streakCardBtn.offsetWidth;
    el.streakCardBtn.classList.add('is-popping');
    triggerEmberBurst(el.streakCardBtn);
    setTimeout(() => el.streakCardBtn.classList.remove('is-popping'), 600);
  }

  if (streak.currentStreak > prevStreak && getMilestoneCelebration(streak.currentStreak)) {
    showMilestoneCelebration(streak.currentStreak, false);
  }
}

function renderHeader(cycle, streak) {
  const formattedDate = cycle.effectiveDate.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric'
  });
  el.effectiveDateLabel.textContent = `${formattedDate} · ${cycle.windowLabel}`;
  el.shiftBadgeText.textContent = cycle.badgeText;
  el.shiftPillBtn.classList.toggle('is-shift', cycle.dayType === 'shift');
  el.shiftPillBtn.classList.toggle('is-off', cycle.dayType === 'off');

  el.cycleStrip.innerHTML = '';
  for (const cell of cycle.cycleStrip) {
    const div = document.createElement('div');
    div.className = `cycle-cell is-${cell.type}${cell.isToday ? ' is-today' : ''}`;
    div.title = cell.label;
    div.innerHTML = `<span class="cycle-cell-code">${cell.code}</span><span>${cell.type === 'shift' ? 'On' : 'Off'}</span>`;
    el.cycleStrip.appendChild(div);
  }

  applyTheme(state.settings.themeColor);

  const energy = state.settings.energy;
  el.body.dataset.energy = energy;
  for (const btn of el.energyButtons) {
    const isSelected = btn.dataset.energyOption === energy;
    btn.classList.toggle('is-active', isSelected);
    btn.setAttribute('aria-checked', String(isSelected));
  }
  const energyHints = {
    exhausted:
      cycle.dayType === 'shift'
        ? 'Low battery mode · 50% duration — even a 5-min win protects your streak'
        : 'Recovery pace · 50% duration (min 5 min)',
    normal:
      cycle.dayType === 'shift'
        ? 'Steady night-shift pace · All pre-shift tasks done by 4:00 PM'
        : 'Standard durations (100%)',
    locked_in: 'High focus · 150% deep-work blocks'
  };
  el.energyHint.textContent = energyHints[energy] || (ENERGY_MODES[energy] || ENERGY_MODES.normal).hint;

  const dayGoals = state.goals[cycle.dayType] || [];
  const totalCount = dayGoals.length;
  const doneCount = dayGoals.filter((g) => {
    const st = getDayRecord(cycle.effectiveDateKey).statuses[g.id]?.status;
    return st === 'done' || st === 'mvw_done';
  }).length;
  const ratio = totalCount > 0 ? doneCount / totalCount : 0;

  el.completionRingCircle.style.strokeDasharray = `${COMPLETION_RING_CIRCUMFERENCE}`;
  el.completionRingCircle.style.strokeDashoffset = `${COMPLETION_RING_CIRCUMFERENCE * (1 - ratio)}`;
  el.completionRingText.textContent = `${doneCount}/${totalCount}`;
  el.completionSub.textContent = `${doneCount} completed${streak.todayMvwCount > 0 ? ` (${streak.todayMvwCount} MVW)` : ''}`;

  const stage = getTikTokFlameStage(streak.currentStreak);
  const rollover = getTimeUntilShiftRollover(new Date());
  const savesCount = state.streakSaves ?? 1;

  el.streakCardBtn.dataset.flameStage = stage.id;
  el.streakCardBtn.classList.toggle('is-lit', streak.litToday && streak.currentStreak > 0);
  el.streakCardBtn.classList.toggle('is-at-risk', streak.atRisk);
  el.streakCardBtn.classList.toggle('is-restorable', streak.canRestore && savesCount > 0);

  el.streakCount.textContent = String(streak.currentStreak);
  el.streakUnit.textContent = streak.currentStreak === 1 ? 'day' : 'days';

  el.streakStatusPill.classList.remove('is-lit', 'is-risk', 'is-restore');
  if (streak.litToday) {
    el.streakStatusPill.textContent = 'Lit ✓';
    el.streakStatusPill.classList.add('is-lit');
  } else if (streak.atRisk) {
    el.streakStatusPill.textContent = `⏳ ${rollover.formatted}`;
    el.streakStatusPill.classList.add('is-risk');
  } else if (streak.canRestore && savesCount > 0) {
    el.streakStatusPill.textContent = 'Restore!';
    el.streakStatusPill.classList.add('is-restore');
  } else {
    el.streakStatusPill.textContent = 'Start';
  }

  el.streakSub.textContent = `Best: ${streak.bestStreak} · ${savesCount} Save${savesCount === 1 ? '' : 's'}`;

  const recent7 = getRecentMomentumDays(state.dailyHistory, cycle.effectiveDateKey, 7);
  el.streakMiniDots.innerHTML = '';
  for (const day of recent7) {
    const dot = document.createElement('span');
    dot.className = `mini-dot is-${day.state}${day.isToday ? ' is-today' : ''}`;
    el.streakMiniDots.appendChild(dot);
  }
}

function getCountdownSnapshot(cycle, now = new Date()) {
  const dayGoals = state.goals[cycle.dayType] || [];
  const dayRecord = getDayRecord(cycle.effectiveDateKey);
  const routineBlocks = state.routine?.[cycle.dayType] || [];
  return computeDailyTaskCountdowns(
    now,
    state.settings,
    cycle.dayType,
    dayGoals,
    dayRecord.statuses,
    routineBlocks,
    state.settings.energy
  );
}

function renderCountdownAndAlerts(cycle, checkCutoffNotify = true) {
  const pending = getPendingGoals(cycle);
  const now = new Date();
  const data = getCountdownSnapshot(cycle, now);

  if (data.allDone || !data.nextTask) {
    el.countdownPhaseBadge.textContent = 'All Clear ✓';
    el.countdownText.textContent = 'All tasks completed for today!';
    el.countdownBanner.classList.toggle('is-urgent', false);
  } else {
    const task = data.nextTask;
    el.countdownPhaseBadge.textContent =
      task.state === 'live'
        ? `Live Slot · 1/${data.pendingCount}`
        : `Up Next · 1/${data.pendingCount}`;
    el.countdownText.textContent = `${task.title} · ${task.hms.formatted}`;
    el.countdownBanner.classList.toggle('is-urgent', task.isUrgent);
  }

  if (!checkCutoffNotify) return;

  const reminder = getCutoffReminderStatus(now, state.settings, pending, cycle.effectiveDateKey);
  const showBanner =
    pending.length > 0 &&
    ((reminder.isDue && dismissedCutoffDateKey !== cycle.effectiveDateKey) || forcedCutoffPreview);

  el.unfinishedAlert.classList.toggle('hidden', !showBanner);
  if (showBanner) {
    const cutoffLabel = formatHHMM(state.settings.cutoffTime || '16:00');
    el.unfinishedAlertTitle.textContent = `Unfinished before ${cutoffLabel} prep`;
    el.unfinishedAlertCopy.textContent = `${pending.length} goal${pending.length === 1 ? '' : 's'} left — knock out a 5-min win or full rep now:`;
    el.unfinishedGoalsList.innerHTML = '';
    for (const g of pending) {
      const chip = document.createElement('span');
      chip.className = 'unfinished-goal-chip';
      chip.textContent = g.title;
      el.unfinishedGoalsList.appendChild(chip);
    }
  }

  if (reminder.shouldNotifyBrowser && state.settings.notificationsEnabled) {
    state.settings.lastCutoffNotifDate = cycle.effectiveDateKey;
    saveState(state);
    sendBrowserNotification(`Unfinished Goals · ${formatHHMM(state.settings.cutoffTime || '16:00')} Cutoff`, reminder.message);
  }
}

function focusGoalById(goalId, startMvw = false) {
  const cycle = getCycle();
  if (startMvw) {
    const dayRecord = getDayRecord(cycle.effectiveDateKey);
    const existing = dayRecord.statuses[goalId];
    dayRecord.statuses[goalId] = {
      status: 'mvw_active',
      skipReason: existing?.skipReason || null,
      completedAt: null
    };
    saveState(state);
  }

  const pending = getPendingGoals(cycle);
  const idx = pending.findIndex((g) => g.id === goalId);
  if (idx === -1) return;

  if (timer.getSnapshot().running) {
    timer.pause();
  }
  selectedFocusIndex = idx;
  activeTimerPreset = startMvw ? 'starter' : 'goal';
  switchView('focus');
  renderAll();
  syncTimerToActiveGoal(true);
  if (startMvw) {
    timer.start();
    persistTimerSnapshot(timer.getSnapshot());
    renderTimerVisuals(timer.getSnapshot());
    showToast('Switched to 5-min Minimum Viable Win!');
  }
}

function renderCountdownView(cycle, forceRebuild = false) {
  if (!el.cdHeroCard) return;
  const now = new Date();
  const data = getCountdownSnapshot(cycle, now);

  if (el.cdLiveClock) {
    el.cdLiveClock.textContent = now.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  }

  if (el.cdPhaseTimer && data.phaseInfo) {
    el.cdPhaseTimer.textContent = `${data.phaseInfo.nextChangeLabel} ${formatHMS(data.phaseInfo.nextChangeSeconds).formatted}`;
  }

  const cleared = data.completedCount + data.skippedCount;
  const ratio = data.totalCount > 0 ? Math.min(1, cleared / data.totalCount) : 0;
  el.cdProgressLabel.textContent = `${data.completedCount} of ${data.totalCount} cleared`;
  el.cdRemainingMeta.textContent =
    data.pendingCount > 0
      ? `${data.pendingCount} left · ${formatDurationMinutes(data.remainingMinutes)} total`
      : '0 left · All done!';
  el.cdProgressFill.style.width = `${Math.round(ratio * 100)}%`;

  const signature = [
    cycle.effectiveDateKey,
    cycle.dayType,
    state.settings.dayOverride,
    state.settings.energy,
    state.settings.cutoffTime,
    data.phaseInfo?.id,
    data.cutoffBudget?.isPastCutoff,
    data.cutoffBudget?.fitsAllBeforeCutoff,
    data.completedCount,
    data.skippedCount,
    data.queue.map((q) => `${q.goalId}:${q.state}:${q.isMvw}:${q.fitsInWindow}`).join('|'),
    data.anchors.map((a) => `${a.id}:${a.passed}`).join('|')
  ].join('::');

  const needsRebuild = forceRebuild || signature !== lastCountdownSignature;
  lastCountdownSignature = signature;

  if (needsRebuild) {
    if (el.cdDayBadge) {
      el.cdDayBadge.textContent = cycle.badgeText;
      el.cdDayBadge.classList.toggle('is-shift', cycle.dayType === 'shift');
      el.cdDayBadge.classList.toggle('is-off', cycle.dayType === 'off');
    }
    for (const pill of el.cdDayModePills) {
      pill.classList.toggle('is-active', pill.dataset.cdOverride === state.settings.dayOverride);
    }
    if (el.cdPhaseBadge && data.phaseInfo) {
      el.cdPhaseBadge.textContent = data.phaseInfo.badge;
      el.cdPhaseLabel.textContent = data.phaseInfo.label;
    }
    if (el.cdBudgetPill) {
      let budgetText = '';
      let isTight = false;
      if (cycle.dayType === 'shift') {
        if (data.pendingCount === 0) {
          budgetText = `All pre-${formatHHMM(state.settings.cutoffTime || '16:00')} Shift Day tasks complete!`;
        } else if (data.cutoffBudget.isPastCutoff) {
          budgetText = `Past ${formatHHMM(state.settings.cutoffTime || '16:00')} prep cutoff — work prep, commute & 6 PM–6 AM shift`;
          isTight = true;
        } else if (data.cutoffBudget.fitsAllBeforeCutoff) {
          budgetText = `${data.pendingCount} task${data.pendingCount === 1 ? '' : 's'} (${formatDurationMinutes(data.cutoffBudget.totalRemainingMinutes)}) fit inside ${formatDurationMinutes(data.cutoffBudget.availableMinutesBeforeCutoff)} before ${formatHHMM(state.settings.cutoffTime || '16:00')} prep`;
        } else {
          budgetText = `${formatDurationMinutes(data.cutoffBudget.totalRemainingMinutes)} left exceeds ${formatDurationMinutes(data.cutoffBudget.availableMinutesBeforeCutoff)} before ${formatHHMM(state.settings.cutoffTime || '16:00')} — use 5m MVW`;
          isTight = true;
        }
      } else {
        budgetText =
          data.pendingCount === 0
            ? 'All Day Off goals complete!'
            : `${data.pendingCount} Day Off task${data.pendingCount === 1 ? '' : 's'} · ${formatDurationMinutes(data.remainingMinutes)} scheduled today`;
      }
      el.cdBudgetPill.textContent = budgetText;
      el.cdBudgetPill.classList.toggle('is-tight', isTight);
    }
    if (el.cdAnchorsHeading) {
      el.cdAnchorsHeading.textContent =
        cycle.dayType === 'shift' ? 'Shift Day Anchors (7 AM → 6 PM)' : 'Day Off Schedule';
    }
  }

  if (data.pendingCount === 0 || !data.nextTask) {
    el.cdHeroCard.classList.add('hidden');
    el.cdQueueSection.classList.add('hidden');
    el.cdAllDoneCard.classList.remove('hidden');
    el.cdResetClock.textContent = data.rolloverHms.formatted;
    if (needsRebuild) {
      el.cdAllDoneSub.textContent =
        data.totalCount > 0
          ? `All ${data.totalCount} goals handled (${data.completedCount} wins, ${data.skippedCount} skipped). Next cycle starts at 6:00 AM.`
          : 'No goals queued for today. Add a goal or switch tabs anytime.';
    }
  } else {
    const hero = data.nextTask;
    el.cdHeroCard.classList.remove('hidden');
    el.cdAllDoneCard.classList.add('hidden');
    el.cdHeroCard.classList.toggle('is-urgent', hero.isUrgent);

    el.cdHeroH.textContent = hero.hms.hh;
    el.cdHeroM.textContent = hero.hms.mm;
    el.cdHeroS.textContent = hero.hms.ss;
    el.cdHeroWindowBar.style.width = `${Math.round(hero.progressRatio * 100)}%`;

    if (needsRebuild) {
      el.cdHeroCard.dataset.goalId = hero.goalId;
      el.cdHeroRank.textContent = `Next Up · 1 of ${data.pendingCount}`;
      el.cdHeroTag.textContent = hero.tag;
      el.cdHeroTag.className = `task-tag tone-${getCategoryTone(hero.tag)}`;
      el.cdHeroState.textContent = hero.statusBadge;
      el.cdHeroState.className = `cd-state-pill${hero.state === 'live' ? ' is-live' : ''}${hero.isUrgent && hero.state !== 'live' ? ' is-overdue' : ''}`;
      el.cdHeroTitle.textContent = hero.title;
      el.cdHeroWindow.textContent = `${hero.windowLabel} · ${hero.targetMinutes}m target${hero.isMvw ? ' (MVW)' : ''}`;
      el.cdHeroClockLabel.textContent = hero.countdownLabel;
      el.cdHeroFit.textContent = hero.fitMessage;
      el.cdHeroFit.classList.toggle('is-tight', !hero.fitsInWindow);

      const rest = data.queue.slice(1);
      el.cdQueueSection.classList.toggle('hidden', rest.length === 0);
      el.cdQueueCount.textContent = `${rest.length} later`;
      el.cdQueueList.innerHTML = '';

      rest.forEach((item, idx) => {
        const card = document.createElement('article');
        card.className = `cd-queue-card${item.isUrgent ? ' is-urgent' : ''}`;
        card.innerHTML = `
          <div class="cd-queue-top">
            <div class="cd-queue-info">
              <div class="cd-queue-title-row">
                <span class="cd-queue-rank">#${idx + 2}</span>
                <span class="task-tag tone-${getCategoryTone(item.tag)}">${escapeHtml(item.tag)}</span>
                <span class="cd-state-pill${item.state === 'live' ? ' is-live' : ''}${item.isUrgent && item.state !== 'live' ? ' is-overdue' : ''}">${escapeHtml(item.statusBadge)}</span>
              </div>
              <h4 class="cd-queue-title">${escapeHtml(item.title)}</h4>
              <p class="cd-queue-sub">${escapeHtml(item.windowLabel)} · ${item.targetMinutes}m target</p>
            </div>
            <div class="cd-queue-timer">
              <span class="cd-queue-timer-label">${escapeHtml(item.countdownLabel)}</span>
              <span class="cd-queue-clock" data-queue-cd="${escapeHtml(item.goalId)}">${item.hms.formatted}</span>
            </div>
          </div>
          <div class="cd-queue-actions">
            <span class="cd-fit-note${item.fitsInWindow ? '' : ' is-tight'}">${escapeHtml(item.fitMessage)}</span>
            <div class="cd-queue-btns">
              <button type="button" class="cd-mini-btn" data-cd-action="focus" data-goal-id="${escapeHtml(item.goalId)}">Focus</button>
              <button type="button" class="cd-mini-btn is-done" data-cd-action="done" data-goal-id="${escapeHtml(item.goalId)}">Done ✓</button>
            </div>
          </div>
        `;
        el.cdQueueList.appendChild(card);
      });
    } else {
      for (const item of data.queue.slice(1)) {
        const clockEl = el.cdQueueList.querySelector(`[data-queue-cd="${CSS.escape(item.goalId)}"]`);
        if (clockEl) {
          clockEl.textContent = item.hms.formatted;
        }
      }
    }
  }

  if (needsRebuild) {
    el.cdAnchorsGrid.innerHTML = '';
    for (const anchor of data.anchors) {
      const tile = document.createElement('div');
      tile.className = `cd-anchor-tile${anchor.passed ? ' is-passed' : ''}`;
      tile.innerHTML = `
        <div class="cd-anchor-top">
          <span>${escapeHtml(anchor.label)}</span>
          <span>${escapeHtml(anchor.time)}</span>
        </div>
        <span class="cd-anchor-clock" data-anchor-cd="${escapeHtml(anchor.id)}">${anchor.passed ? 'Passed' : anchor.hms.formatted}</span>
      `;
      el.cdAnchorsGrid.appendChild(tile);
    }
  } else {
    for (const anchor of data.anchors) {
      const anchorEl = el.cdAnchorsGrid.querySelector(`[data-anchor-cd="${CSS.escape(anchor.id)}"]`);
      if (anchorEl) {
        anchorEl.textContent = anchor.passed ? 'Passed' : anchor.hms.formatted;
      }
    }
  }
}

function renderFocusView(cycle, streak) {
  renderCountdownAndAlerts(cycle);
  const { goal, pending, index } = getActiveFocusGoal(cycle);
  if (!goal) {
    el.focusCardContainer.classList.add('hidden');
    el.focusDoneContainer.classList.remove('hidden');

    el.doneSummaryPills.innerHTML = '';
    const pills = [
      `${streak.todayDoneCount} Win${streak.todayDoneCount === 1 ? '' : 's'} Today`,
      `${streak.todayMvwCount} MVW`,
      `${streak.todaySkippedCount} Skipped`
    ];
    for (const label of pills) {
      const span = document.createElement('span');
      span.className = 'queue-pill';
      span.textContent = label;
      el.doneSummaryPills.appendChild(span);
    }
    return;
  }

  el.focusCardContainer.classList.remove('hidden');
  el.focusDoneContainer.classList.add('hidden');

  el.focusQueuePill.textContent = `Next Action · ${index + 1} of ${pending.length}`;
  el.prevTaskBtn.disabled = pending.length <= 1;
  el.nextTaskBtn.disabled = pending.length <= 1;

  const entry = getDayRecord(cycle.effectiveDateKey).statuses[goal.id];
  const isMvw = entry && entry.status === 'mvw_active';
  const targetMinutes = getTargetMinutesForGoal(goal, cycle);

  el.focusTaskTag.textContent = goal.tag;
  el.focusTaskTag.className = `task-tag tone-${getCategoryTone(goal.tag)}`;
  el.focusTaskTitle.textContent = goal.title;
  el.focusMvwBadge.classList.toggle('hidden', !isMvw);
  el.focusMvwNote.classList.toggle('hidden', !isMvw);
  el.focusMvwNote.textContent = isMvw ? `5-Min Win: ${goal.mvwNote}` : '';

  el.focusScaledDuration.textContent = `${targetMinutes} min target`;
  const showBase = targetMinutes !== goal.baseMinutes;
  el.focusBaseDuration.classList.toggle('hidden', !showBase);
  el.focusBaseDuration.textContent = `${goal.baseMinutes} min base`;

  for (const chip of el.presetChips) {
    chip.classList.toggle('is-selected', chip.dataset.preset === activeTimerPreset);
  }
}

function renderRoutineView(cycle) {
  if (!activeRoutineTab) {
    activeRoutineTab = cycle.dayType;
  }

  el.routineTabShift.classList.toggle('is-active', activeRoutineTab === 'shift');
  el.routineTabShift.setAttribute('aria-selected', String(activeRoutineTab === 'shift'));
  el.routineTabOff.classList.toggle('is-active', activeRoutineTab === 'off');
  el.routineTabOff.setAttribute('aria-selected', String(activeRoutineTab === 'off'));

  const blocks = state.routine?.[activeRoutineTab] || [];
  const isTodayList = activeRoutineTab === cycle.dayType;
  const activeBlockId = isTodayList ? findActiveRoutineBlockId(blocks, new Date()) : null;

  if (activeRoutineTab === 'shift') {
    const homeTxt = formatHHMM(state.settings.homeTime || '07:00');
    const leaveTxt = formatHHMM(state.settings.leaveTime || '17:00');
    const shiftTxt = formatHHMM(state.settings.shiftStartTime || '18:00');
    el.routineSummaryTitle.textContent = `Shift Day Blueprint (${homeTxt} Home → ${leaveTxt} Leave)`;
    el.routineSummaryNote.textContent = `Home ${homeTxt} · Calisthenics & Study done by 4:00 PM · Prep 4–5 PM · Leave ${leaveTxt} · Shift ${shiftTxt}`;
  } else {
    el.routineSummaryTitle.textContent = 'Day Off Blueprint (Training + Deep Work)';
    el.routineSummaryNote.textContent =
      'Recovery sleep, full 45m Calisthenics session, timed Security+ practice, and HTB SOC labs.';
  }

  el.routineList.innerHTML = '';
  if (blocks.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'settings-card';
    empty.innerHTML = `<p class="muted-text">No routine blocks yet. Tap <strong>+ Add Block</strong> to add one.</p>`;
    el.routineList.appendChild(empty);
    return;
  }

  for (const block of blocks) {
    const isNow = block.id === activeBlockId;
    const tone = getCategoryTone(block.category);
    const isCalisthenics = tone === 'calisthenics';
    const hasLinkedGoal =
      block.linkedGoalId &&
      (state.goals[activeRoutineTab] || []).some((g) => g.id === block.linkedGoalId);

    const card = document.createElement('article');
    card.className = `routine-block${isNow ? ' is-now' : ''}${isCalisthenics ? ' is-calisthenics' : ''}`;
    card.innerHTML = `
      <div class="routine-block-top">
        <div class="routine-time-wrap">
          <span class="routine-time">${escapeHtml(formatTimeRange(block.startTime, block.endTime))}</span>
          ${isNow ? '<span class="now-pill">Active Now</span>' : ''}
          <span class="task-tag tone-${tone}">${escapeHtml(block.category)}</span>
        </div>
      </div>
      <h3 class="routine-block-title">${escapeHtml(block.title)}</h3>
      ${block.note ? `<p class="routine-block-note">${escapeHtml(block.note)}</p>` : ''}
      <div class="routine-actions">
        ${
          hasLinkedGoal
            ? `<button type="button" class="mini-btn mini-btn-accent" data-routine-action="focus" data-routine-id="${escapeHtml(block.id)}">Start in Focus</button>`
            : ''
        }
        <button type="button" class="mini-btn" data-routine-action="edit" data-routine-id="${escapeHtml(block.id)}">Edit</button>
        <button type="button" class="mini-btn mini-btn-danger" data-routine-action="delete" data-routine-id="${escapeHtml(block.id)}">Delete</button>
      </div>
    `;
    el.routineList.appendChild(card);
  }
}

function renderGoalsView(cycle) {
  if (!activeGoalsTab) {
    activeGoalsTab = cycle.dayType;
  }

  el.goalsTabShift.classList.toggle('is-active', activeGoalsTab === 'shift');
  el.goalsTabShift.setAttribute('aria-selected', String(activeGoalsTab === 'shift'));
  el.goalsTabOff.classList.toggle('is-active', activeGoalsTab === 'off');
  el.goalsTabOff.setAttribute('aria-selected', String(activeGoalsTab === 'off'));

  el.goalsListNote.textContent =
    activeGoalsTab === 'shift'
      ? 'Shift Days (6 PM – 6 AM): keep goals short and low-friction.'
      : 'Days Off: ideal for deeper hands-on HTB labs and timed practice.';

  const list = state.goals[activeGoalsTab] || [];
  const isTodayList = activeGoalsTab === cycle.dayType;
  const dayRecord = getDayRecord(cycle.effectiveDateKey);

  el.goalsList.innerHTML = '';
  if (list.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'settings-card';
    empty.innerHTML = `<p class="muted-text">No goals in this list yet. Tap <strong>+ Add Goal</strong> to create one.</p>`;
    el.goalsList.appendChild(empty);
    return;
  }

  list.forEach((goal, idx) => {
    const card = document.createElement('article');
    card.className = 'goal-item';

    const scaled = scaleDurationByEnergy(goal.baseMinutes, state.settings.energy);
    const durationText =
      scaled === goal.baseMinutes
        ? `${goal.baseMinutes} min`
        : `${scaled} min (${goal.baseMinutes}m base)`;

    const entry = isTodayList ? dayRecord.statuses[goal.id] : null;
    let statusBadgeHtml = '';
    if (entry?.status === 'done') {
      statusBadgeHtml = `<span class="goal-status-badge is-done">Done</span>`;
    } else if (entry?.status === 'mvw_done') {
      statusBadgeHtml = `<span class="goal-status-badge is-mvw">5m MVW Done</span>`;
    } else if (entry?.status === 'mvw_active') {
      statusBadgeHtml = `<span class="goal-status-badge is-mvw">5m MVW Active</span>`;
    } else if (entry?.status === 'skipped') {
      statusBadgeHtml = `<span class="goal-status-badge is-skipped">Skipped (${escapeHtml(entry.skipReason || 'n/a')})</span>`;
    }

    const canRestore =
      isTodayList && entry && (entry.status === 'done' || entry.status === 'mvw_done' || entry.status === 'skipped');

    card.innerHTML = `
      <div class="goal-item-top">
        <h3 class="goal-item-title">${escapeHtml(goal.title)}</h3>
        ${statusBadgeHtml}
      </div>
      <div class="goal-item-meta">
        <span class="task-tag tone-${getCategoryTone(goal.tag)}">${escapeHtml(goal.tag)}</span>
        <span>${durationText}</span>
        <span>· MVW: ${escapeHtml(goal.mvwNote)}</span>
      </div>
      <div class="goal-item-actions">
        <button type="button" class="mini-btn" data-goal-action="edit" data-goal-id="${escapeHtml(goal.id)}">Edit</button>
        <button type="button" class="mini-btn" data-goal-action="up" data-goal-id="${escapeHtml(goal.id)}" ${idx === 0 ? 'disabled' : ''}>↑</button>
        <button type="button" class="mini-btn" data-goal-action="down" data-goal-id="${escapeHtml(goal.id)}" ${idx === list.length - 1 ? 'disabled' : ''}>↓</button>
        ${canRestore ? `<button type="button" class="mini-btn" data-goal-action="restore" data-goal-id="${escapeHtml(goal.id)}">Re-queue Today</button>` : ''}
        <button type="button" class="mini-btn mini-btn-danger" data-goal-action="delete" data-goal-id="${escapeHtml(goal.id)}">Delete</button>
      </div>
    `;
    el.goalsList.appendChild(card);
  });
}

function renderSettingsView(cycle) {
  el.shiftStartInput.value = state.settings.shiftStartDate;
  el.dayOverrideSelect.value = state.settings.dayOverride;
  el.anchorHomeInput.value = state.settings.homeTime || '07:00';
  el.anchorCutoffInput.value = state.settings.cutoffTime || '16:00';
  el.anchorLeaveInput.value = state.settings.leaveTime || '17:00';
  el.anchorShiftInput.value = state.settings.shiftStartTime || '18:00';
  el.notifEnabledToggle.checked = state.settings.notificationsEnabled;
  el.notifTimeInput.value = state.settings.nudgeTime;
  el.cutoffReminderInput.value = state.settings.cutoffReminderTime || '15:30';
  el.soundEnabledToggle.checked = state.settings.soundEnabled;

  const perm = getNotificationPermission();
  const permLabels = {
    granted: 'Granted',
    denied: 'Blocked in browser',
    default: 'Not asked yet',
    unsupported: 'Unsupported'
  };
  el.notifPermissionBadge.textContent = permLabels[perm] || perm;

  el.upcomingCalendar.innerHTML = '';
  for (const day of cycle.upcomingDays) {
    const tile = document.createElement('div');
    tile.className = `upcoming-tile is-${day.type}`;
    tile.innerHTML = `
      <span>${day.isToday ? 'Today' : day.weekday}</span>
      <strong>${day.shortDate}</strong>
      <span>${day.label}</span>
    `;
    el.upcomingCalendar.appendChild(tile);
  }
}

function renderAll() {
  const cycle = getCycle();
  const streak = calculateStreak(state.dailyHistory, cycle.effectiveDateKey, state.bestStreak);
  state.bestStreak = streak.bestStreak;

  renderHeader(cycle, streak);
  renderFocusView(cycle, streak);
  renderCountdownView(cycle, true);
  renderRoutineView(cycle);
  renderGoalsView(cycle);
  renderSettingsView(cycle);
  renderTimerVisuals(timer.getSnapshot());
}

function switchView(viewName) {
  activeView = viewName;
  for (const [key, panel] of Object.entries(el.viewPanels)) {
    panel.classList.toggle('is-active', key === viewName);
  }
  for (const btn of el.navButtons) {
    btn.classList.toggle('is-active', btn.dataset.view === viewName);
  }
  if (viewName === 'countdown') {
    renderCountdownView(getCycle(), true);
  }
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

// --- Skip Accountability Modal ---
function openSkipModal(optionalGoalId = null) {
  const cycle = getCycle();
  let goal = null;
  if (typeof optionalGoalId === 'string' && optionalGoalId) {
    const dayGoals = state.goals[cycle.dayType] || [];
    goal = dayGoals.find((g) => g.id === optionalGoalId) || null;
  } else {
    goal = getActiveFocusGoal(cycle).goal;
  }
  if (!goal) return;

  skipModalState = { goalId: goal.id, reason: null };
  el.skipTaskName.textContent = `Task: ${goal.title}`;
  el.mvwOfferStep.textContent = `5-min Micro-Win: ${goal.mvwNote}`;
  el.mvwOfferBox.classList.add('hidden');
  el.confirmFullSkipBtn.disabled = true;

  for (const btn of el.reasonButtons) {
    btn.classList.remove('is-selected');
  }
  el.skipModal.classList.remove('hidden');
}

function closeSkipModal() {
  el.skipModal.classList.add('hidden');
  skipModalState = { goalId: null, reason: null };
}

function selectSkipReason(reason) {
  skipModalState.reason = reason;
  for (const btn of el.reasonButtons) {
    btn.classList.toggle('is-selected', btn.dataset.skipReason === reason);
  }
  const copyByReason = {
    'Too tired': 'Night shifts drain your battery. Shrink it to 5 minutes so you win without burning out:',
    'No time': 'Short on time? A quick 5-minute rep still locks in your streak today:',
    Distracted: 'Start tiny to beat friction — commit to just 5 minutes and see how it feels:'
  };
  el.mvwOfferCopy.textContent =
    copyByReason[reason] ||
    'Before skipping completely, shrink this to just 5 minutes to keep your streak alive:';
  el.mvwOfferBox.classList.remove('hidden');
  el.confirmFullSkipBtn.disabled = false;
}

function activateMinimumViableWin() {
  if (!skipModalState.goalId) return;
  const cycle = getCycle();
  const dayRecord = getDayRecord(cycle.effectiveDateKey);
  dayRecord.statuses[skipModalState.goalId] = {
    status: 'mvw_active',
    skipReason: skipModalState.reason,
    completedAt: null
  };
  activeTimerPreset = 'starter';
  saveState(state);
  closeSkipModal();
  renderAll();
  timer.setDuration(5 * 60);
  timer.start();
  persistTimerSnapshot(timer.getSnapshot());
  showToast('Shrunk to a 5-min Minimum Viable Win — timer started!');
}

function confirmFullSkip() {
  if (!skipModalState.goalId || !skipModalState.reason) return;
  const cycle = getCycle();
  const dayRecord = getDayRecord(cycle.effectiveDateKey);
  dayRecord.statuses[skipModalState.goalId] = {
    status: 'skipped',
    skipReason: skipModalState.reason,
    completedAt: new Date().toISOString()
  };
  timer.pause();
  state.activeTimer = null;
  activeTimerPreset = 'goal';
  saveState(state);
  closeSkipModal();
  renderAll();
  syncTimerToActiveGoal(true);
  showToast(`Skipped (${skipModalState.reason || 'logged'}).`);
}

// --- Goal CRUD Modal ---
function openGoalModal(goal = null, defaultList = activeGoalsTab || getCycle().dayType) {
  if (goal) {
    el.goalModalTitle.textContent = 'Edit Daily Goal';
    el.goalEditId.value = goal.id;
    el.goalTitleInput.value = goal.title;
    el.goalDayTypeSelect.value = defaultList;
    el.goalDayTypeSelect.disabled = true;
    el.goalMinutesInput.value = String(goal.baseMinutes);
    el.goalTagInput.value = goal.tag;
    el.goalMvwInput.value = goal.mvwNote;
    if (el.goalStartInput) el.goalStartInput.value = goal.scheduledStart || '';
    if (el.goalEndInput) el.goalEndInput.value = goal.scheduledEnd || '';
  } else {
    el.goalModalTitle.textContent = 'Add Daily Goal';
    el.goalEditId.value = '';
    el.goalTitleInput.value = '';
    el.goalDayTypeSelect.value = defaultList;
    el.goalDayTypeSelect.disabled = false;
    el.goalMinutesInput.value = defaultList === 'shift' ? '15' : '30';
    el.goalTagInput.value = '';
    el.goalMvwInput.value = '';
    if (el.goalStartInput) el.goalStartInput.value = '';
    if (el.goalEndInput) el.goalEndInput.value = '';
  }
  el.goalModal.classList.remove('hidden');
  el.goalTitleInput.focus();
}

function closeGoalModal() {
  el.goalModal.classList.add('hidden');
}

// --- Interactive TikTok-Style Streak Hub Modal ---
const STREAK_QUOTES = [
  'Even a 5-min rep before work keeps the flame lit.',
  'Night-shift consistency beats off-day perfection every time.',
  'Unlock 3d, 10d, 30d & 100d flames before Security+ exam day!',
  '15 min of calisthenics + 10 questions = unstoppable shift habit.'
];
let streakQuoteIndex = 0;

const FLAME_MILESTONES = [
  { days: 3, name: 'Orange', color: '#ff4d00' },
  { days: 10, name: 'Hot Pink', color: '#ff2e93' },
  { days: 30, name: 'Violet', color: '#a855f7' },
  { days: 100, name: 'Blue', color: '#00d4ff' }
];

function getPetSvg(stage, flameColor) {
  if (stage === 0) {
    return `<svg viewBox="0 0 48 48" width="40" height="40" fill="none" aria-hidden="true">
      <ellipse cx="24" cy="26" rx="13" ry="16" fill="#1e1e26" stroke="${flameColor}" stroke-width="2.4"/>
      <path d="M17 24l4 3 4-4 5 3" stroke="${flameColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="24" cy="17" r="2.2" fill="${flameColor}"/>
    </svg>`;
  }
  if (stage === 1) {
    return `<svg viewBox="0 0 48 48" width="40" height="40" fill="none" aria-hidden="true">
      <rect x="11" y="13" width="26" height="24" rx="8" fill="#1e1e26" stroke="${flameColor}" stroke-width="2.4"/>
      <circle cx="19" cy="24" r="2.5" fill="${flameColor}"/>
      <circle cx="29" cy="24" r="2.5" fill="${flameColor}"/>
      <path d="M20 30c2.5 2 5.5 2 8 0" stroke="#f4f4f5" stroke-width="2" stroke-linecap="round"/>
      <line x1="24" y1="8" x2="24" y2="13" stroke="${flameColor}" stroke-width="2.2" stroke-linecap="round"/>
      <circle cx="24" cy="7" r="2.2" fill="${flameColor}"/>
    </svg>`;
  }
  if (stage === 2) {
    return `<svg viewBox="0 0 48 48" width="40" height="40" fill="none" aria-hidden="true">
      <rect x="10" y="13" width="28" height="25" rx="8" fill="#1e1e26" stroke="${flameColor}" stroke-width="2.4"/>
      <rect x="14" y="20" width="20" height="7" rx="3.5" fill="${flameColor}" opacity="0.9"/>
      <line x1="18" y1="23.5" x2="30" y2="23.5" stroke="#09090b" stroke-width="2" stroke-linecap="round"/>
      <path d="M20 32h8" stroke="#f4f4f5" stroke-width="2" stroke-linecap="round"/>
      <path d="M15 13l-2-5M33 13l2-5" stroke="${flameColor}" stroke-width="2.2" stroke-linecap="round"/>
    </svg>`;
  }
  if (stage === 3) {
    return `<svg viewBox="0 0 48 48" width="40" height="40" fill="none" aria-hidden="true">
      <path d="M24 6l14 6v11c0 9.5-6 15.5-14 19-8-3.5-14-9.5-14-19V12l14-6Z" fill="#1e1e26" stroke="${flameColor}" stroke-width="2.4"/>
      <rect x="16" y="19" width="16" height="6" rx="3" fill="${flameColor}"/>
      <path d="M19 30l3.5 3.5L29 27" stroke="#f4f4f5" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`;
  }
  return `<svg viewBox="0 0 48 48" width="40" height="40" fill="none" aria-hidden="true">
    <path d="M15 14l4-6 5 4 5-4 4 6" stroke="${flameColor}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="10" y="15" width="28" height="24" rx="9" fill="#1e1e26" stroke="${flameColor}" stroke-width="2.5"/>
    <rect x="14" y="22" width="20" height="7" rx="3.5" fill="${flameColor}"/>
    <path d="M20 33c2.5 2 5.5 2 8 0" stroke="#f4f4f5" stroke-width="2" stroke-linecap="round"/>
  </svg>`;
}

function formatDayDetail(day) {
  const parts = [];
  if (day.fullWins > 0) parts.push(`${day.fullWins} Full Win${day.fullWins === 1 ? '' : 's'}`);
  if (day.mvwWins > 0) parts.push(`${day.mvwWins} MVW${day.mvwWins === 1 ? '' : 's'}`);
  if (day.savedCount > 0) parts.push('Streak Saved');
  if (day.skippedCount > 0) parts.push(`${day.skippedCount} Skipped`);
  const summary = parts.length > 0 ? parts.join(' · ') : 'No wins logged';
  return `${day.isToday ? 'Today' : `${day.weekday}, ${day.shortDate}`} · ${summary}`;
}

function renderStreakModal() {
  const cycle = getCycle();
  const streak = calculateStreak(state.dailyHistory, cycle.effectiveDateKey, state.bestStreak);
  const stage = getTikTokFlameStage(streak.currentStreak);
  const pet = getPetStage(streak.currentStreak);
  const rollover = getTimeUntilShiftRollover(new Date());
  const savesCount = state.streakSaves ?? 1;

  el.streakModal.dataset.flameStage = stage.id;
  el.streakSavesPill.textContent = `🛡 ${savesCount}/2 Save${savesCount === 1 ? '' : 's'}`;
  el.streakModalCount.textContent = String(streak.currentStreak);
  el.streakModalTier.textContent = stage.label;
  el.streakModalTier.classList.toggle('is-lit', streak.currentStreak > 0);
  el.streakEmblemBtn.classList.toggle('is-lit', streak.currentStreak > 0);

  el.streakCountdownLine.classList.toggle('is-risk', streak.atRisk);
  if (streak.litToday) {
    el.streakCountdownLine.textContent = `Flame lit today! Next reset at 6:00 AM (in ${rollover.formatted}).`;
  } else if (streak.atRisk) {
    el.streakCountdownLine.textContent = `⏳ At risk! ${rollover.formatted} left until 6:00 AM reset.`;
  } else if (streak.canRestore && savesCount > 0) {
    el.streakCountdownLine.textContent = `Yesterday was missed — restore your ${streak.restorableStreak}-day flame!`;
  } else {
    el.streakCountdownLine.textContent = 'Finish 1 goal or a 5-min MVW to ignite your flame.';
  }

  const showRestore = streak.canRestore && savesCount > 0;
  el.streakRestoreBox.classList.toggle('hidden', !showRestore);
  if (showRestore) {
    el.streakRestoreCopy.textContent = `Missed yesterday? Use 1 Streak Save to restore your ${streak.restorableStreak}-day flame!`;
  }

  el.streakMilestoneLabel.textContent = `${streak.currentStreak} / ${stage.nextTarget} days`;
  el.streakMilestoneBar.style.width = `${Math.round(stage.progressRatio * 100)}%`;

  el.streakMilestones.innerHTML = '';
  for (const m of FLAME_MILESTONES) {
    const unlocked = streak.currentStreak >= m.days;
    const badge = document.createElement('button');
    badge.type = 'button';
    badge.className = `milestone-badge${unlocked ? ' is-unlocked' : ''}`;
    badge.style.setProperty('--stage-color', m.color);
    badge.setAttribute('aria-label', `Preview ${m.days}-day ${m.name} flame animation`);
    badge.innerHTML = `<span class="milestone-badge-days">${m.days}d</span><span class="milestone-badge-name">${m.name}</span>`;
    badge.addEventListener('click', () => {
      showMilestoneCelebration(m.days, true);
    });
    el.streakMilestones.appendChild(badge);
  }

  el.streakPetBtn.innerHTML = getPetSvg(pet.stage, stage.flameColor);
  el.streakPetName.textContent = state.petName || 'Byte';
  el.streakPetStage.textContent = pet.name;
  el.streakPetStage.classList.toggle('is-lit', streak.currentStreak >= 3);
  el.streakQuote.textContent = pet.hint;
  el.petRenameForm.classList.add('hidden');

  el.streakMetricBest.textContent = String(streak.bestStreak);
  el.streakMetricFull.textContent = String(streak.totalFullWins);
  el.streakMetricMvw.textContent = String(streak.totalMvwWins);

  const days = getRecentMomentumDays(state.dailyHistory, cycle.effectiveDateKey, 14);
  el.streakHeatmap.innerHTML = '';
  days.forEach((day) => {
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = `heat-tile is-${day.state}${day.isToday ? ' is-today is-selected' : ''}`;
    tile.textContent = String(day.dayNum);
    tile.setAttribute('aria-label', formatDayDetail(day));
    tile.addEventListener('click', () => {
      for (const node of el.streakHeatmap.querySelectorAll('.heat-tile')) {
        node.classList.remove('is-selected');
      }
      tile.classList.add('is-selected');
      el.streakDayDetail.textContent = formatDayDetail(day);
    });
    el.streakHeatmap.appendChild(tile);
    if (day.isToday) {
      el.streakDayDetail.textContent = formatDayDetail(day);
    }
  });
}

function openStreakModal() {
  renderStreakModal();
  el.streakModal.classList.remove('hidden');
}

function closeStreakModal() {
  el.streakModal.classList.add('hidden');
}

function restoreMissedStreak() {
  const cycle = getCycle();
  const streak = calculateStreak(state.dailyHistory, cycle.effectiveDateKey, state.bestStreak);
  if (!streak.canRestore || !streak.missedDateKey || (state.streakSaves ?? 0) < 1) {
    return;
  }
  const missedRecord = getDayRecord(streak.missedDateKey);
  missedRecord.statuses.__streak_save__ = {
    status: 'streak_saved',
    completedAt: new Date().toISOString()
  };
  state.streakSaves = Math.max(0, (state.streakSaves ?? 1) - 1);

  const updated = calculateStreak(state.dailyHistory, cycle.effectiveDateKey, state.bestStreak);
  state.bestStreak = updated.bestStreak;
  saveState(state);

  renderAll();
  renderStreakModal();
  triggerEmberBurst(el.streakEmblemBtn);
  showToast(`Flame restored to ${updated.currentStreak} days!`);
}

// --- 8-Day Shift Wrapped Story Modal (5 Slides) ---
function renderWrappedSlide() {
  const cycle = getCycle();
  const wrapped = computeEightDayWrapped(state, cycle.effectiveDateKey);

  el.wrappedProgressBars.innerHTML = '';
  for (let i = 0; i < 5; i += 1) {
    const bar = document.createElement('button');
    bar.type = 'button';
    bar.className = `wrapped-bar-btn${i < activeWrappedSlide ? ' is-passed' : ''}${i === activeWrappedSlide ? ' is-active' : ''}`;
    bar.setAttribute('aria-label', `Wrapped slide ${i + 1}`);
    bar.addEventListener('click', () => {
      activeWrappedSlide = i;
      renderWrappedSlide();
    });
    el.wrappedProgressBars.appendChild(bar);
  }

  el.wrappedStepLabel.textContent = `${activeWrappedSlide + 1} / 5`;
  el.wrappedPrevBtn.disabled = activeWrappedSlide === 0;
  el.wrappedNextBtn.textContent = activeWrappedSlide === 4 ? 'Done ✓' : 'Next ›';
  el.wrappedStage.dataset.slide = String(activeWrappedSlide);

  if (activeWrappedSlide === 0) {
    const maxDayWins = Math.max(1, ...wrapped.days.map((d) => d.wins || 0));
    const barsHtml = wrapped.days
      .map((d) => {
        const pct = d.wins > 0 ? Math.max(22, Math.round((d.wins / maxDayWins) * 100)) : 10;
        const typeCls = d.dayType === 'shift' ? 'is-shift' : 'is-off';
        return `
          <div class="wrapped-day-col ${typeCls}" title="${escapeHtml(d.shortDate)}: ${d.wins} wins">
            <div class="wrapped-bar-track">
              <div class="wrapped-bar-fill${d.wins > 0 ? ' is-active' : ''}" style="height:${pct}%"></div>
            </div>
            <span class="wrapped-day-code">${escapeHtml(d.phaseTag)}</span>
          </div>`;
      })
      .join('');

    el.wrappedStage.innerHTML = `
      <p class="wrapped-eyebrow">1 · 8-Day Cycle Snapshot</p>
      <h3 class="wrapped-persona-title">${escapeHtml(wrapped.persona.title)}</h3>
      <p class="wrapped-hero-stat">${wrapped.activeDays}/8 <span style="font-size:1.05rem;font-weight:700;color:var(--muted);">days · ${wrapped.consistencyPct}%</span></p>
      <div class="wrapped-day-bars">${barsHtml}</div>
      <div class="wrapped-stat-pills">
        <span class="queue-pill">${wrapped.totalWins} Wins</span>
        <span class="queue-pill">${wrapped.fullWins} Full</span>
        <span class="queue-pill">${wrapped.mvwWins} MVW</span>
      </div>
    `;
  } else if (activeWrappedSlide === 1) {
    const peakHtml = wrapped.peakDay
      ? `<strong>Peak Day:</strong> ${escapeHtml(wrapped.peakDay.weekday)}, ${escapeHtml(wrapped.peakDay.shortDate)} (${escapeHtml(wrapped.peakDay.phaseTag)}) — ${wrapped.peakDay.wins} wins · ${escapeHtml(formatDurationMinutes(wrapped.peakDay.minutes))}`
      : 'No peak day yet — log your first win today to claim the crown.';

    el.wrappedStage.innerHTML = `
      <p class="wrapped-eyebrow">2 · 4-On Shift vs 4-Off Battle</p>
      <div class="wrapped-split-grid">
        <div class="wrapped-split-card is-shift">
          <span>4-On Night Shifts</span>
          <strong>${wrapped.shiftStats.wins} wins</strong>
          <small>${wrapped.shiftStats.activeDays}/${wrapped.shiftStats.totalDays} days · ${escapeHtml(formatDurationMinutes(wrapped.shiftStats.minutes))}</small>
        </div>
        <div class="wrapped-split-card is-off">
          <span>4-Off Recovery Days</span>
          <strong>${wrapped.offStats.wins} wins</strong>
          <small>${wrapped.offStats.activeDays}/${wrapped.offStats.totalDays} days · ${escapeHtml(formatDurationMinutes(wrapped.offStats.minutes))}</small>
        </div>
      </div>
      <div class="wrapped-peak-banner">${peakHtml}</div>
      <p class="wrapped-sub">Shift Days protect consistency before 4 PM; Days Off drive deep Security+ &amp; HTB growth.</p>
    `;
  } else if (activeWrappedSlide === 2) {
    const pillarsHtml = wrapped.pillars
      .map(
        (p) => `
        <div class="wrapped-cat-row">
          <div class="wrapped-cat-meta">
            <span>${escapeHtml(p.name)}</span>
            <span>${escapeHtml(formatDurationMinutes(p.minutes))} (${p.wins} win${p.wins === 1 ? '' : 's'})</span>
          </div>
          <div class="wrapped-cat-track">
            <div class="wrapped-cat-fill" style="width:${p.minutes > 0 ? Math.max(10, p.percent) : 4}%"></div>
          </div>
        </div>`
      )
      .join('');

    el.wrappedStage.innerHTML = `
      <p class="wrapped-eyebrow">3 · Core Tracks &amp; Security+ Goal</p>
      <p class="wrapped-hero-stat">${escapeHtml(formatDurationMinutes(wrapped.totalMinutes))}</p>
      <span class="wrapped-exam-pill">Security+ Jan Target · ${wrapped.daysToSecPlusJan} days left</span>
      <div class="wrapped-cat-list">${pillarsHtml}</div>
    `;
  } else if (activeWrappedSlide === 3) {
    const skipTitle = wrapped.topSkipReason
      ? `${escapeHtml(wrapped.topSkipReason.reason)} (${wrapped.topSkipReason.count}x)`
      : 'Zero full skips logged';

    el.wrappedStage.innerHTML = `
      <p class="wrapped-eyebrow">4 · Grit, Skips &amp; Next-Cycle Move</p>
      <p class="wrapped-hero-stat">${wrapped.mvwWins} <span style="font-size:1.05rem;font-weight:700;color:var(--muted);">MVW saves</span></p>
      <div class="wrapped-insight-box">
        <strong>#1 Blocker: ${skipTitle}</strong>
        <p class="wrapped-sub">${escapeHtml(wrapped.coachingTip)}</p>
      </div>
      <div class="wrapped-stat-pills">
        <span class="queue-pill">${wrapped.savedDays} Streak Save${wrapped.savedDays === 1 ? '' : 's'} used</span>
        <span class="queue-pill">${wrapped.skippedCount} Skipped</span>
      </div>
    `;
  } else {
    el.wrappedStage.innerHTML = `
      <p class="wrapped-eyebrow">5 · Your 8-Day Summary Card</p>
      <div class="wrapped-collector-card">
        <div class="wrapped-collector-row">
          <div>
            <h3 class="wrapped-persona-title">${escapeHtml(wrapped.persona.title)}</h3>
            <p class="wrapped-sub">${wrapped.activeDays}/8 Active · ${wrapped.totalWins} Wins · ${escapeHtml(formatDurationMinutes(wrapped.totalMinutes))}</p>
          </div>
          <span class="wrapped-grade-pill">${escapeHtml(wrapped.grade)}</span>
        </div>
        <div class="wrapped-collector-pet">
          <div class="pet-avatar-btn" style="pointer-events:none;">${getPetSvg(wrapped.pet.stage, wrapped.flame.flameColor)}</div>
          <div>
            <strong style="color:${wrapped.flame.flameColor}">${wrapped.streakDays}d ${escapeHtml(wrapped.flame.label)}</strong>
            <p class="wrapped-sub">${escapeHtml(wrapped.petName)} · ${escapeHtml(wrapped.pet.name)}</p>
          </div>
        </div>
      </div>
      <p class="wrapped-sub">Tap <strong>Copy Summary for Discord</strong> below to share your 8-day run.</p>
    `;
  }
}

function openWrappedModal() {
  activeWrappedSlide = 0;
  renderWrappedSlide();
  el.wrappedModal.classList.remove('hidden');
}

function closeWrappedModal() {
  el.wrappedModal.classList.add('hidden');
}

async function copyWrappedSummary() {
  const cycle = getCycle();
  const wrapped = computeEightDayWrapped(state, cycle.effectiveDateKey);
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(wrapped.shareText);
      showToast('8-Day Wrapped copied for Discord!');
      return;
    }
  } catch {
    // Fallback below
  }
  const area = document.createElement('textarea');
  area.value = wrapped.shareText;
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  try {
    document.execCommand('copy');
    showToast('8-Day Wrapped copied for Discord!');
  } catch {
    showToast('Copy unavailable in this browser.');
  }
  area.remove();
}

// --- Routine Block CRUD Modal ---
function openRoutineModal(block = null, defaultList = activeRoutineTab || getCycle().dayType) {
  if (block) {
    el.routineModalTitle.textContent = 'Edit Routine Block';
    el.routineEditId.value = block.id;
    el.routineTitleInput.value = block.title;
    el.routineDayTypeSelect.value = defaultList;
    el.routineDayTypeSelect.disabled = true;
    el.routineCategoryInput.value = block.category;
    el.routineStartInput.value = block.startTime;
    el.routineEndInput.value = block.endTime;
    el.routineNoteInput.value = block.note || '';
  } else {
    el.routineModalTitle.textContent = 'Add Routine Block';
    el.routineEditId.value = '';
    el.routineTitleInput.value = '';
    el.routineDayTypeSelect.value = defaultList;
    el.routineDayTypeSelect.disabled = false;
    el.routineCategoryInput.value = 'Calisthenics';
    el.routineStartInput.value = defaultList === 'shift' ? '14:55' : '10:30';
    el.routineEndInput.value = defaultList === 'shift' ? '15:15' : '11:15';
    el.routineNoteInput.value = '';
  }
  el.routineModal.classList.remove('hidden');
  el.routineTitleInput.focus();
}

function closeRoutineModal() {
  el.routineModal.classList.add('hidden');
}

function handleRoutineFormSubmit(event) {
  event.preventDefault();
  const title = el.routineTitleInput.value.trim();
  if (!title) return;

  const listType = el.routineDayTypeSelect.value === 'off' ? 'off' : 'shift';
  const category = el.routineCategoryInput.value.trim() || 'Routine';
  const startTime = el.routineStartInput.value || '14:55';
  const endTime = el.routineEndInput.value || '15:15';
  const note = el.routineNoteInput.value.trim();
  const editId = el.routineEditId.value;

  if (!state.routine[listType]) state.routine[listType] = [];

  if (editId) {
    const target = state.routine[listType].find((b) => b.id === editId);
    if (target) {
      target.title = title;
      target.category = category;
      target.startTime = startTime;
      target.endTime = endTime;
      target.note = note;
    }
    showToast('Routine block updated.');
  } else {
    state.routine[listType].push({
      id: `r-${listType}-${Date.now().toString(36)}`,
      startTime,
      endTime,
      title,
      category,
      note,
      linkedGoalId: null
    });
    activeRoutineTab = listType;
    showToast('Routine block added.');
  }

  saveState(state);
  closeRoutineModal();
  renderAll();
}

function handleGoalFormSubmit(event) {
  event.preventDefault();
  const title = el.goalTitleInput.value.trim();
  if (!title) return;

  const listType = el.goalDayTypeSelect.value === 'off' ? 'off' : 'shift';
  const baseMinutes = Math.min(240, Math.max(1, Math.round(Number(el.goalMinutesInput.value) || 15)));
  const tag = el.goalTagInput.value.trim() || 'Focus';
  const mvwNote =
    el.goalMvwInput.value.trim() || 'Do just 5 minutes to keep your momentum alive.';
  const scheduledStart = el.goalStartInput?.value || null;
  const scheduledEnd = el.goalEndInput?.value || null;
  const editId = el.goalEditId.value;

  if (editId) {
    const list = state.goals[listType] || [];
    const target = list.find((g) => g.id === editId);
    if (target) {
      target.title = title;
      target.baseMinutes = baseMinutes;
      target.tag = tag;
      target.mvwNote = mvwNote;
      target.scheduledStart = scheduledStart;
      target.scheduledEnd = scheduledEnd;
    }
    showToast('Goal updated.');
  } else {
    const newGoal = {
      id: `${listType}-${Date.now().toString(36)}`,
      title,
      baseMinutes,
      tag,
      scheduledStart,
      scheduledEnd,
      mvwNote
    };
    state.goals[listType].push(newGoal);
    activeGoalsTab = listType;
    showToast('Custom goal added.');
  }

  saveState(state);
  closeGoalModal();
  renderAll();
  syncTimerToActiveGoal();
}

// --- Event Listeners ---
function bindEvents() {
  el.navButtons.forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  el.shiftPillBtn.addEventListener('click', () => switchView('settings'));

  el.streakCardBtn.addEventListener('click', openStreakModal);
  el.closeStreakModalBtn.addEventListener('click', closeStreakModal);
  el.closeStreakCtaBtn.addEventListener('click', closeStreakModal);
  el.streakModal.addEventListener('click', (event) => {
    if (event.target === el.streakModal) closeStreakModal();
  });
  el.streakEmblemBtn.addEventListener('click', () => {
    streakQuoteIndex = (streakQuoteIndex + 1) % STREAK_QUOTES.length;
    el.streakQuote.textContent = STREAK_QUOTES[streakQuoteIndex];
    triggerEmberBurst(el.streakEmblemBtn);
  });

  el.restoreStreakBtn.addEventListener('click', restoreMissedStreak);

  el.streakPetBtn.addEventListener('click', () => {
    streakQuoteIndex = (streakQuoteIndex + 1) % STREAK_QUOTES.length;
    el.streakQuote.textContent = `${state.petName || 'Byte'}: "${STREAK_QUOTES[streakQuoteIndex]}"`;
  });

  if (el.closeMilestoneBtn) {
    el.closeMilestoneBtn.addEventListener('click', closeMilestoneCelebration);
  }
  if (el.milestoneOverlay) {
    el.milestoneOverlay.addEventListener('click', (event) => {
      if (event.target === el.milestoneOverlay) closeMilestoneCelebration();
    });
  }

  el.renamePetBtn.addEventListener('click', () => {
    const isHidden = el.petRenameForm.classList.contains('hidden');
    el.petRenameForm.classList.toggle('hidden', !isHidden);
    if (isHidden) {
      el.petNameInput.value = state.petName || 'Byte';
      el.petNameInput.focus();
    }
  });

  el.petRenameForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const nextName = el.petNameInput.value.trim().slice(0, 20);
    if (!nextName) return;
    state.petName = nextName;
    saveState(state);
    el.streakPetName.textContent = nextName;
    el.petRenameForm.classList.add('hidden');
    showToast(`Pet renamed to ${nextName}!`);
  });

  el.themeCycleBtn.addEventListener('click', () => {
    const idx = VALID_THEMES.indexOf(state.settings.themeColor);
    const nextTheme = VALID_THEMES[(idx + 1) % VALID_THEMES.length];
    setThemeColor(nextTheme, true);
  });

  el.themeSwatchButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      setThemeColor(btn.dataset.themeOption, true);
    });
  });

  el.openWrappedBtn.addEventListener('click', openWrappedModal);
  if (el.openCountdownViewBtn) {
    el.openCountdownViewBtn.addEventListener('click', () => switchView('countdown'));
  }
  if (el.cdOpenWrappedBtn) {
    el.cdOpenWrappedBtn.addEventListener('click', openWrappedModal);
  }
  if (el.cdDoneWrappedBtn) {
    el.cdDoneWrappedBtn.addEventListener('click', openWrappedModal);
  }
  if (el.cdDoneAddGoalBtn) {
    el.cdDoneAddGoalBtn.addEventListener('click', () => openGoalModal());
  }
  if (el.cdHeroFocusBtn) {
    el.cdHeroFocusBtn.addEventListener('click', () => {
      const id = el.cdHeroCard?.dataset.goalId;
      if (id) focusGoalById(id, false);
    });
  }
  if (el.cdHeroDoneBtn) {
    el.cdHeroDoneBtn.addEventListener('click', () => {
      const id = el.cdHeroCard?.dataset.goalId;
      if (id) completeGoal(id, 'Cleared from Countdown');
    });
  }
  if (el.cdHeroMvwBtn) {
    el.cdHeroMvwBtn.addEventListener('click', () => {
      const id = el.cdHeroCard?.dataset.goalId;
      if (id) focusGoalById(id, true);
    });
  }
  if (el.cdHeroSkipBtn) {
    el.cdHeroSkipBtn.addEventListener('click', () => {
      const id = el.cdHeroCard?.dataset.goalId;
      if (id) openSkipModal(id);
    });
  }
  for (const pill of el.cdDayModePills) {
    pill.addEventListener('click', () => {
      const nextMode = pill.dataset.cdOverride;
      if (!nextMode) return;
      state.settings.dayOverride = nextMode;
      activeRoutineTab = getCycle().dayType;
      activeGoalsTab = getCycle().dayType;
      selectedFocusIndex = 0;
      saveState(state);
      renderAll();
      syncTimerToActiveGoal(true);
    });
  }
  if (el.cdQueueList) {
    el.cdQueueList.addEventListener('click', (event) => {
      const btn = event.target.closest('[data-cd-action]');
      if (!btn) return;
      const goalId = btn.dataset.goalId;
      if (!goalId) return;
      if (btn.dataset.cdAction === 'focus') {
        focusGoalById(goalId, false);
      } else if (btn.dataset.cdAction === 'done') {
        completeGoal(goalId, 'Cleared from Countdown');
      }
    });
  }
  el.closeWrappedBtn.addEventListener('click', closeWrappedModal);
  el.wrappedModal.addEventListener('click', (event) => {
    if (event.target === el.wrappedModal) closeWrappedModal();
  });
  el.wrappedPrevBtn.addEventListener('click', () => {
    if (activeWrappedSlide > 0) {
      activeWrappedSlide -= 1;
      renderWrappedSlide();
    }
  });
  el.wrappedNextBtn.addEventListener('click', () => {
    if (activeWrappedSlide < 4) {
      activeWrappedSlide += 1;
      renderWrappedSlide();
    } else {
      closeWrappedModal();
    }
  });
  el.copyWrappedBtn.addEventListener('click', copyWrappedSummary);

  el.dismissUnfinishedBtn.addEventListener('click', () => {
    dismissedCutoffDateKey = getCycle().effectiveDateKey;
    forcedCutoffPreview = false;
    el.unfinishedAlert.classList.add('hidden');
  });

  el.energyButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextEnergy = btn.dataset.energyOption;
      if (!ENERGY_MODES[nextEnergy]) return;
      state.settings.energy = nextEnergy;
      saveState(state);
      renderAll();
      if (!timer.getSnapshot().running && activeTimerPreset === 'goal') {
        syncTimerToActiveGoal(true);
      }
    });
  });

  el.prevTaskBtn.addEventListener('click', () => {
    if (timer.getSnapshot().running) {
      timer.pause();
    }
    selectedFocusIndex -= 1;
    activeTimerPreset = 'goal';
    renderAll();
    syncTimerToActiveGoal(true);
  });

  el.nextTaskBtn.addEventListener('click', () => {
    if (timer.getSnapshot().running) {
      timer.pause();
    }
    selectedFocusIndex += 1;
    activeTimerPreset = 'goal';
    renderAll();
    syncTimerToActiveGoal(true);
  });

  el.presetChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const preset = chip.dataset.preset;
      if (preset === 'custom') {
        const willOpen = el.customTimerForm.classList.contains('hidden');
        el.customTimerForm.classList.toggle('hidden', !willOpen);
        el.toggleCustomTimerBtn.setAttribute('aria-expanded', String(willOpen));
        activeTimerPreset = 'custom';
        renderAll();
        return;
      }

      activeTimerPreset = preset;
      el.customTimerForm.classList.add('hidden');
      el.toggleCustomTimerBtn.setAttribute('aria-expanded', 'false');
      timer.pause();
      renderAll();
      syncTimerToActiveGoal(true);
    });
  });

  el.customTimerForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const mins = Math.max(0, Math.min(180, Number(el.customMinInput.value) || 0));
    const secs = Math.max(0, Math.min(59, Number(el.customSecInput.value) || 0));
    const total = mins * 60 + secs;
    if (total < 1) {
      showToast('Enter at least 1 second.');
      return;
    }
    customTimerSeconds = total;
    activeTimerPreset = 'custom';
    timer.setDuration(total);
    persistTimerSnapshot(timer.getSnapshot());
    renderAll();
    showToast(`Timer set to ${timer.getSnapshot().formatted}`);
  });

  el.timerStartBtn.addEventListener('click', () => {
    const snap = timer.getSnapshot();
    if (snap.running) {
      timer.pause();
      persistTimerSnapshot(timer.getSnapshot());
    } else {
      timer.start();
      persistTimerSnapshot(timer.getSnapshot());
    }
  });

  el.timerResetBtn.addEventListener('click', () => {
    const cycle = getCycle();
    const { goal } = getActiveFocusGoal(cycle);
    if (!goal) return;
    timer.setDuration(getPresetSeconds(goal, cycle));
    persistTimerSnapshot(timer.getSnapshot());
  });

  el.completeTaskBtn.addEventListener('click', () => {
    const cycle = getCycle();
    const { goal } = getActiveFocusGoal(cycle);
    if (!goal) return;
    timer.pause();
    completeGoal(goal.id, 'Goal completed');
  });

  el.skipTaskBtn.addEventListener('click', openSkipModal);
  el.closeSkipModalBtn.addEventListener('click', closeSkipModal);
  el.cancelSkipBtn.addEventListener('click', closeSkipModal);
  el.reasonButtons.forEach((btn) => {
    btn.addEventListener('click', () => selectSkipReason(btn.dataset.skipReason));
  });
  el.acceptMvwBtn.addEventListener('click', activateMinimumViableWin);
  el.confirmFullSkipBtn.addEventListener('click', confirmFullSkip);

  // Routine view
  el.routineTabShift.addEventListener('click', () => {
    activeRoutineTab = 'shift';
    renderRoutineView(getCycle());
  });
  el.routineTabOff.addEventListener('click', () => {
    activeRoutineTab = 'off';
    renderRoutineView(getCycle());
  });
  el.addRoutineBtn.addEventListener('click', () => openRoutineModal(null, activeRoutineTab));

  el.routineList.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-routine-action]');
    if (!btn) return;
    const action = btn.dataset.routineAction;
    const blockId = btn.dataset.routineId;
    const list = state.routine?.[activeRoutineTab] || [];
    const idx = list.findIndex((b) => b.id === blockId);
    if (idx === -1) return;

    if (action === 'focus') {
      const cycle = getCycle();
      const targetGoalId = list[idx].linkedGoalId;
      if (activeRoutineTab !== cycle.dayType) {
        showToast('Switch to today’s active day type or override in Shift settings to start this goal.');
        return;
      }
      const dayRecord = getDayRecord(cycle.effectiveDateKey);
      const existingEntry = dayRecord.statuses[targetGoalId];
      if (existingEntry && (existingEntry.status === 'done' || existingEntry.status === 'mvw_done')) {
        delete dayRecord.statuses[targetGoalId];
        saveState(state);
      }
      const pending = getPendingGoals(cycle);
      const pendingIdx = pending.findIndex((g) => g.id === targetGoalId);
      if (pendingIdx !== -1) {
        if (timer.getSnapshot().running) {
          timer.pause();
        }
        selectedFocusIndex = pendingIdx;
        activeTimerPreset = 'goal';
        switchView('focus');
        renderAll();
        syncTimerToActiveGoal(true);
        showToast(`Loaded in Focus: ${pending[pendingIdx].title}`);
      } else {
        showToast('Linked goal was not found in today’s list.');
      }
      return;
    }

    if (action === 'edit') {
      openRoutineModal(list[idx], activeRoutineTab);
      return;
    }

    if (action === 'delete') {
      list.splice(idx, 1);
      saveState(state);
      renderRoutineView(getCycle());
      showToast('Routine block deleted.');
    }
  });

  el.closeRoutineModalBtn.addEventListener('click', closeRoutineModal);
  el.cancelRoutineBtn.addEventListener('click', closeRoutineModal);
  el.routineForm.addEventListener('submit', handleRoutineFormSubmit);

  // Goals view
  el.goalsTabShift.addEventListener('click', () => {
    activeGoalsTab = 'shift';
    renderGoalsView(getCycle());
  });
  el.goalsTabOff.addEventListener('click', () => {
    activeGoalsTab = 'off';
    renderGoalsView(getCycle());
  });
  el.addGoalBtn.addEventListener('click', () => openGoalModal(null, activeGoalsTab));
  el.doneAddGoalBtn.addEventListener('click', () => openGoalModal(null, getCycle().dayType));
  el.doneManageGoalsBtn.addEventListener('click', () => {
    activeGoalsTab = getCycle().dayType;
    switchView('goals');
    renderGoalsView(getCycle());
  });

  el.goalsList.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-goal-action]');
    if (!btn) return;
    const action = btn.dataset.goalAction;
    const goalId = btn.dataset.goalId;
    const list = state.goals[activeGoalsTab] || [];
    const idx = list.findIndex((g) => g.id === goalId);
    if (idx === -1) return;

    if (action === 'edit') {
      openGoalModal(list[idx], activeGoalsTab);
      return;
    }
    if (action === 'up' && idx > 0) {
      [list[idx - 1], list[idx]] = [list[idx], list[idx - 1]];
    } else if (action === 'down' && idx < list.length - 1) {
      [list[idx], list[idx + 1]] = [list[idx + 1], list[idx]];
    } else if (action === 'delete') {
      list.splice(idx, 1);
      showToast('Goal deleted.');
    } else if (action === 'restore') {
      const cycle = getCycle();
      const dayRecord = getDayRecord(cycle.effectiveDateKey);
      delete dayRecord.statuses[goalId];
      showToast('Goal returned to today’s Focus queue.');
    }

    saveState(state);
    renderAll();
    syncTimerToActiveGoal();
  });

  el.closeGoalModalBtn.addEventListener('click', closeGoalModal);
  el.cancelGoalBtn.addEventListener('click', closeGoalModal);
  el.goalForm.addEventListener('submit', handleGoalFormSubmit);

  // Settings & Backup
  el.shiftStartInput.addEventListener('change', () => {
    if (!el.shiftStartInput.value) return;
    state.settings.shiftStartDate = el.shiftStartInput.value;
    saveState(state);
    renderAll();
    syncTimerToActiveGoal();
  });

  el.dayOverrideSelect.addEventListener('change', () => {
    state.settings.dayOverride = el.dayOverrideSelect.value;
    activeRoutineTab = getCycle().dayType;
    activeGoalsTab = getCycle().dayType;
    selectedFocusIndex = 0;
    saveState(state);
    renderAll();
    syncTimerToActiveGoal(true);
  });

  el.anchorHomeInput.addEventListener('change', () => {
    state.settings.homeTime = el.anchorHomeInput.value || '07:00';
    saveState(state);
    renderAll();
  });

  el.anchorCutoffInput.addEventListener('change', () => {
    state.settings.cutoffTime = el.anchorCutoffInput.value || '16:00';
    saveState(state);
    renderAll();
  });

  el.anchorLeaveInput.addEventListener('change', () => {
    state.settings.leaveTime = el.anchorLeaveInput.value || '17:00';
    saveState(state);
    renderAll();
  });

  el.anchorShiftInput.addEventListener('change', () => {
    state.settings.shiftStartTime = el.anchorShiftInput.value || '18:00';
    saveState(state);
    renderAll();
  });

  el.notifEnabledToggle.addEventListener('change', async () => {
    if (el.notifEnabledToggle.checked) {
      const perm = await requestNotificationPermission();
      state.settings.notificationsEnabled = perm === 'granted';
      el.notifEnabledToggle.checked = state.settings.notificationsEnabled;
      if (perm !== 'granted') {
        showToast('Notification permission was not granted.');
      } else {
        showToast('Browser nudges enabled.');
      }
    } else {
      state.settings.notificationsEnabled = false;
    }
    saveState(state);
    renderSettingsView(getCycle());
  });

  el.notifTimeInput.addEventListener('change', () => {
    state.settings.nudgeTime = el.notifTimeInput.value || '14:45';
    saveState(state);
  });

  el.cutoffReminderInput.addEventListener('change', () => {
    state.settings.cutoffReminderTime = el.cutoffReminderInput.value || '15:30';
    saveState(state);
    renderCountdownAndAlerts(getCycle());
  });

  el.soundEnabledToggle.addEventListener('change', () => {
    state.settings.soundEnabled = el.soundEnabledToggle.checked;
    saveState(state);
  });

  el.testNotifBtn.addEventListener('click', async () => {
    let perm = getNotificationPermission();
    if (perm === 'default') {
      perm = await requestNotificationPermission();
    }
    if (perm === 'granted') {
      sendBrowserNotification('ShiftFocus Nudge', 'Time for a quick 5-minute starter win!');
      el.backupStatus.textContent = 'Test notification dispatched.';
    } else {
      el.backupStatus.textContent =
        perm === 'unsupported'
          ? 'Notifications are not supported in this browser.'
          : 'Notifications are blocked; enable them in browser site settings.';
    }
    renderSettingsView(getCycle());
  });

  el.testCutoffBtn.addEventListener('click', async () => {
    const cycle = getCycle();
    const pending = getPendingGoals(cycle);
    if (pending.length === 0) {
      el.backupStatus.textContent = 'All today’s goals are already finished!';
      showToast('No unfinished goals left today!');
      return;
    }
    forcedCutoffPreview = true;
    dismissedCutoffDateKey = null;
    switchView('focus');
    renderCountdownAndAlerts(cycle);
    const preview = pending.slice(0, 2).map((g) => g.title).join(', ');
    if (getNotificationPermission() === 'granted') {
      sendBrowserNotification(
        `Unfinished Goals · ${formatHHMM(state.settings.cutoffTime || '16:00')} Cutoff`,
        `${pending.length} unfinished: ${preview}`
      );
    }
    showToast(`${pending.length} unfinished goal${pending.length === 1 ? '' : 's'} highlighted!`);
  });

  el.exportJsonBtn.addEventListener('click', () => {
    const json = exportStateToJson(state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `shiftfocus-backup-${getCycle().effectiveDateKey}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    el.backupStatus.textContent = 'Backup JSON exported.';
  });

  el.importJsonInput.addEventListener('change', async () => {
    const file = el.importJsonInput.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const imported = validateAndParseImport(text);
      Object.assign(state, imported);
      saveState(state);
      selectedFocusIndex = 0;
      activeGoalsTab = getCycle().dayType;
      renderAll();
      syncTimerToActiveGoal(true);
      el.backupStatus.textContent = 'Backup imported successfully.';
      showToast('Backup restored.');
    } catch (err) {
      el.backupStatus.textContent = err.message || 'Import failed.';
      showToast('Import failed.');
    } finally {
      el.importJsonInput.value = '';
    }
  });

  el.resetDefaultsBtn.addEventListener('click', () => {
    const fresh = createDefaultState();
    state.goals = fresh.goals;
    state.routine = fresh.routine;
    state.dailyHistory = {};
    state.bestStreak = 0;
    state.streakSaves = 1;
    state.lastSaveEarnedAt = 0;
    state.petName = 'Byte';
    state.activeTimer = null;
    saveState(state);
    selectedFocusIndex = 0;
    renderAll();
    syncTimerToActiveGoal(true);
    el.backupStatus.textContent = 'Reset to sample Shift Day and Day Off goals & routine.';
    showToast('Sample goals & routine restored.');
  });
}

function startNudgeChecker() {
  setInterval(() => {
    const cycle = getCycle();
    const streak = calculateStreak(state.dailyHistory, cycle.effectiveDateKey, state.bestStreak);
    renderHeader(cycle, streak);
    renderCountdownAndAlerts(cycle);
    if (activeView === 'routine') {
      renderRoutineView(cycle);
    }
    if (!el.streakModal.classList.contains('hidden')) {
      renderStreakModal();
    }
    if (!state.settings.notificationsEnabled) return;
    const pending = getPendingGoals(cycle);
    if (pending.length === 0) return;

    const nowHHMM = formatCurrentHHMM(new Date());
    if (
      nowHHMM === state.settings.nudgeTime &&
      state.settings.lastNudgeDate !== cycle.effectiveDateKey
    ) {
      state.settings.lastNudgeDate = cycle.effectiveDateKey;
      saveState(state);
      sendBrowserNotification(
        `${cycle.autoLabel} · Next Action Ready`,
        `Start small: ${pending[0].title} (5-min starter available)`
      );
    }
  }, 30000);
}

function startLiveCountdownTicker() {
  setInterval(() => {
    const cycle = getCycle();
    renderCountdownAndAlerts(cycle, false);
    if (activeView === 'countdown') {
      renderCountdownView(cycle, false);
    }
  }, 1000);
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

function boot() {
  const cycle = getCycle();
  activeRoutineTab = cycle.dayType;
  activeGoalsTab = cycle.dayType;
  saveState(state); // persist v1->v2 migration if upgraded

  bindEvents();
  renderAll();

  if (
    state.activeTimer &&
    state.activeTimer.dateKey === cycle.effectiveDateKey &&
    getPendingGoals(cycle).some((g) => g.id === state.activeTimer.goalId)
  ) {
    const pending = getPendingGoals(cycle);
    selectedFocusIndex = Math.max(
      0,
      pending.findIndex((g) => g.id === state.activeTimer.goalId)
    );
    activeTimerPreset = state.activeTimer.preset || 'goal';
    timer.restore(state.activeTimer);
    renderAll();
  } else {
    syncTimerToActiveGoal(true);
  }

  startLiveCountdownTicker();
  startNudgeChecker();
  registerServiceWorker();
}

boot();
