const MS_PER_DAY = 86400000;
export const SHIFT_ROLLOVER_HOUR = 6; // 6:00 AM boundary for 6 PM - 6 AM night shifts

export const ENERGY_MODES = {
  exhausted: {
    key: 'exhausted',
    label: 'Exhausted',
    factor: 0.5,
    hint: 'Recovery pace · 50% duration (min 5 min)'
  },
  normal: {
    key: 'normal',
    label: 'Normal',
    factor: 1,
    hint: 'Standard durations (100%)'
  },
  locked_in: {
    key: 'locked_in',
    label: 'Locked In',
    factor: 1.5,
    hint: 'Deep focus · 150% duration'
  }
};

/**
 * Formats a Date into local YYYY-MM-DD without UTC timezone drift.
 */
export function formatDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Parses YYYY-MM-DD into local noon to avoid DST/UTC midnight boundary shifts.
 */
export function parseDateKey(dateStr) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || '').trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day, 12, 0, 0, 0);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

/**
 * Returns local noon Date for the effective shift day.
 * Hours before 06:00 belong to the previous evening's 6 PM - 6 AM shift.
 */
export function getEffectiveShiftDate(now = new Date()) {
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0);
  if (now.getHours() < SHIFT_ROLLOVER_HOUR) {
    base.setDate(base.getDate() - 1);
  }
  return base;
}

/**
 * Computes 4-on / 4-off cycle position, day type, 8-day cycle strip, and upcoming 8-day calendar.
 */
export function getShiftCycleInfo(shiftStartDateStr, now = new Date(), override = 'auto') {
  const effectiveDate = getEffectiveShiftDate(now);
  const effectiveDateKey = formatDateKey(effectiveDate);
  const parsedStart = parseDateKey(shiftStartDateStr) || effectiveDate;

  const diffDays = Math.round((effectiveDate.getTime() - parsedStart.getTime()) / MS_PER_DAY);
  const cycleIndex = ((diffDays % 8) + 8) % 8; // 0..3 = Shift 1..4, 4..7 = Off 1..4
  const autoDayType = cycleIndex < 4 ? 'shift' : 'off';
  const dayType = override === 'shift' || override === 'off' ? override : autoDayType;
  const isOverridden = dayType !== autoDayType && (override === 'shift' || override === 'off');
  const dayInPhase = cycleIndex < 4 ? cycleIndex + 1 : cycleIndex - 3;

  const autoLabel =
    autoDayType === 'shift' ? `Shift Day ${dayInPhase}/4` : `Day Off ${dayInPhase}/4`;
  const badgeText = isOverridden
    ? `${dayType === 'shift' ? 'Shift (Override)' : 'Off (Override)'}`
    : autoLabel;

  const windowLabel =
    dayType === 'shift' ? '6 PM – 6 AM' : 'Day Off · Deep Study';

  const cycleStrip = Array.from({ length: 8 }, (_, idx) => {
    const type = idx < 4 ? 'shift' : 'off';
    const num = idx < 4 ? idx + 1 : idx - 3;
    return {
      index: idx,
      type,
      code: `${type === 'shift' ? 'S' : 'O'}${num}`,
      label: type === 'shift' ? `Shift ${num}` : `Off ${num}`,
      isToday: idx === cycleIndex
    };
  });

  const upcomingDays = Array.from({ length: 8 }, (_, offset) => {
    const date = new Date(effectiveDate.getTime());
    date.setDate(date.getDate() + offset);
    const idx = (((diffDays + offset) % 8) + 8) % 8;
    const type = idx < 4 ? 'shift' : 'off';
    const num = idx < 4 ? idx + 1 : idx - 3;
    return {
      offset,
      dateKey: formatDateKey(date),
      weekday: date.toLocaleDateString('en-US', { weekday: 'short' }),
      shortDate: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      type,
      label: type === 'shift' ? `Shift ${num}/4` : `Off ${num}/4`,
      isToday: offset === 0
    };
  });

  return {
    effectiveDate,
    effectiveDateKey,
    cycleIndex,
    autoDayType,
    dayType,
    isOverridden,
    dayInPhase,
    autoLabel,
    badgeText,
    windowLabel,
    cycleStrip,
    upcomingDays
  };
}

/**
 * Scales a goal's base duration (minutes) according to the active energy mode.
 */
export function scaleDurationByEnergy(baseMinutes, energyKey = 'normal') {
  const safeBase = Math.max(1, Number(baseMinutes) || 15);
  const mode = ENERGY_MODES[energyKey] || ENERGY_MODES.normal;
  if (mode.key === 'normal') {
    return Math.round(safeBase);
  }
  const scaled = Math.round((safeBase * mode.factor) / 5) * 5;
  return Math.max(5, scaled);
}

/**
 * Returns true if a daily history entry contains at least one full win, 5-min MVW, or Streak Save.
 */
export function hasDailyWin(dayRecord) {
  if (!dayRecord || !dayRecord.statuses) return false;
  return Object.values(dayRecord.statuses).some(
    (entry) =>
      entry &&
      (entry.status === 'done' || entry.status === 'mvw_done' || entry.status === 'streak_saved')
  );
}

function stepDateKey(dateKey, deltaDays) {
  const d = parseDateKey(dateKey);
  if (!d) return null;
  d.setDate(d.getDate() + deltaDays);
  return formatDateKey(d);
}

/**
 * Computes current streak (preserving yesterday's streak until today closes), best streak,
 * and Minimum Viable Win counts.
 */
export function calculateStreak(dailyHistory = {}, effectiveDateKey, previousBest = 0) {
  const todayRecord = dailyHistory[effectiveDateKey];
  const todayHasWin = hasDailyWin(todayRecord);
  const yesterdayKey = stepDateKey(effectiveDateKey, -1);

  let cursorKey = todayHasWin ? effectiveDateKey : yesterdayKey;
  let currentStreak = 0;

  while (cursorKey && hasDailyWin(dailyHistory[cursorKey])) {
    currentStreak += 1;
    cursorKey = stepDateKey(cursorKey, -1);
  }

  let totalMvwWins = 0;
  let totalFullWins = 0;
  const winKeys = Object.keys(dailyHistory)
    .filter((key) => hasDailyWin(dailyHistory[key]))
    .sort();

  let maxRun = 0;
  let activeRun = 0;
  let prevWinKey = null;

  for (const key of winKeys) {
    const statuses = Object.values(dailyHistory[key]?.statuses || {});
    totalMvwWins += statuses.filter((s) => s && s.status === 'mvw_done').length;
    totalFullWins += statuses.filter((s) => s && s.status === 'done').length;

    if (prevWinKey && stepDateKey(prevWinKey, 1) === key) {
      activeRun += 1;
    } else {
      activeRun = 1;
    }
    if (activeRun > maxRun) {
      maxRun = activeRun;
    }
    prevWinKey = key;
  }

  const todayStatuses = Object.values(todayRecord?.statuses || {});
  const todayDoneCount = todayStatuses.filter(
    (s) => s && (s.status === 'done' || s.status === 'mvw_done')
  ).length;
  const todayMvwCount = todayStatuses.filter((s) => s && s.status === 'mvw_done').length;
  const todaySkippedCount = todayStatuses.filter((s) => s && s.status === 'skipped').length;

  const litToday = todayHasWin;
  const atRisk = !litToday && currentStreak > 0;
  const twoDaysAgoKey = stepDateKey(effectiveDateKey, -2);
  const canRestore = !litToday && currentStreak === 0 && hasDailyWin(dailyHistory[twoDaysAgoKey]);
  let restorableStreak = 0;
  if (canRestore) {
    let restoreCursor = twoDaysAgoKey;
    while (restoreCursor && hasDailyWin(dailyHistory[restoreCursor])) {
      restorableStreak += 1;
      restoreCursor = stepDateKey(restoreCursor, -1);
    }
    restorableStreak += 1; // +1 for restoring yesterday
  }

  return {
    currentStreak,
    bestStreak: Math.max(Number(previousBest) || 0, currentStreak, maxRun),
    totalMvwWins,
    totalFullWins,
    todayDoneCount,
    todayMvwCount,
    todaySkippedCount,
    litToday,
    atRisk,
    canRestore,
    missedDateKey: canRestore ? yesterdayKey : null,
    restorableStreak
  };
}

/**
 * Parses an 'HH:MM' 24-hour string into minutes since midnight (0..1439), or null if invalid.
 */
export function parseHHMMToMinutes(hhmm) {
  const match = /^(\d{2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const mins = Number(match[2]);
  if (hours < 0 || hours > 23 || mins < 0 || mins > 59) return null;
  return hours * 60 + mins;
}

/**
 * Returns true if nowMinutes falls within [startHHMM, endHHMM), handling overnight wrap-around.
 */
export function isTimeInRange(nowMinutes, startHHMM, endHHMM) {
  const start = parseHHMMToMinutes(startHHMM);
  const end = parseHHMMToMinutes(endHHMM);
  if (start === null || end === null || !Number.isFinite(nowMinutes)) return false;
  if (start === end) return true;
  if (start < end) {
    return nowMinutes >= start && nowMinutes < end;
  }
  return nowMinutes >= start || nowMinutes < end;
}

/**
 * Finds the first routine block matching the current local time.
 */
export function findActiveRoutineBlockId(blocks = [], now = new Date()) {
  if (!Array.isArray(blocks) || blocks.length === 0) return null;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const match = blocks.find(
    (block) => block && isTimeInRange(nowMinutes, block.startTime, block.endTime)
  );
  return match ? match.id : null;
}

/**
 * Formats an 'HH:MM' string into 12-hour clock display like '7:00 AM'.
 */
export function formatHHMM(hhmm) {
  const total = parseHHMMToMinutes(hhmm);
  if (total === null) return String(hhmm || '');
  const hours24 = Math.floor(total / 60);
  const mins = total % 60;
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 || 12;
  return `${hours12}:${String(mins).padStart(2, '0')} ${period}`;
}

/**
 * Formats a start/end pair like '7:00 AM – 7:30 AM'.
 */
export function formatTimeRange(startTime, endTime) {
  return `${formatHHMM(startTime)} – ${formatHHMM(endTime)}`;
}

/**
 * Maps current streak count to a heat tier and milestone progress.
 */
export function getStreakTier(currentStreak = 0) {
  const n = Math.max(0, Math.floor(Number(currentStreak) || 0));
  if (n === 0) {
    return { name: 'Cold Start', prevTarget: 0, nextTarget: 1, progressRatio: 0, heatLevel: 0 };
  }
  if (n < 3) {
    return {
      name: 'Spark',
      prevTarget: 0,
      nextTarget: 3,
      progressRatio: Math.min(1, n / 3),
      heatLevel: 1
    };
  }
  if (n < 7) {
    return {
      name: 'On Fire',
      prevTarget: 3,
      nextTarget: 7,
      progressRatio: Math.min(1, (n - 3) / 4),
      heatLevel: 2
    };
  }
  if (n < 14) {
    return {
      name: 'Unstoppable',
      prevTarget: 7,
      nextTarget: 14,
      progressRatio: Math.min(1, (n - 7) / 7),
      heatLevel: 3
    };
  }
  return {
    name: 'Shift Legend',
    prevTarget: 14,
    nextTarget: 30,
    progressRatio: Math.min(1, (n - 14) / 16),
    heatLevel: 4
  };
}

/**
 * Returns the last `count` effective shift days (oldest -> newest) with momentum status.
 */
export function getRecentMomentumDays(dailyHistory = {}, effectiveDateKey, count = 14) {
  const anchor = parseDateKey(effectiveDateKey) || getEffectiveShiftDate(new Date());
  const days = [];

  for (let offset = -(count - 1); offset <= 0; offset += 1) {
    const d = new Date(anchor.getTime());
    d.setDate(d.getDate() + offset);
    const key = formatDateKey(d);
    const statuses = Object.values(dailyHistory[key]?.statuses || {});
    const fullWins = statuses.filter((s) => s && s.status === 'done').length;
    const mvwWins = statuses.filter((s) => s && s.status === 'mvw_done').length;
    const savedCount = statuses.filter((s) => s && s.status === 'streak_saved').length;
    const skippedCount = statuses.filter((s) => s && s.status === 'skipped').length;

    let state = 'empty';
    if (fullWins > 0) state = 'full';
    else if (mvwWins > 0) state = 'mvw';
    else if (savedCount > 0) state = 'saved';
    else if (skippedCount > 0) state = 'skipped';

    days.push({
      dateKey: key,
      weekday: d.toLocaleDateString('en-US', { weekday: 'short' }),
      shortDate: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      dayNum: d.getDate(),
      isToday: offset === 0,
      fullWins,
      mvwWins,
      savedCount,
      skippedCount,
      state
    });
  }

  return days;
}

/**
 * Returns remaining hours and minutes until the next 6:00 AM local shift-day rollover.
 */
export function getTimeUntilShiftRollover(now = new Date()) {
  const nextReset = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    SHIFT_ROLLOVER_HOUR,
    0,
    0,
    0
  );
  if (now.getHours() >= SHIFT_ROLLOVER_HOUR) {
    nextReset.setDate(nextReset.getDate() + 1);
  }
  const diffMs = Math.max(0, nextReset.getTime() - now.getTime());
  const totalMinutes = Math.floor(diffMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return {
    hours,
    minutes,
    totalMinutes,
    formatted: `${hours}h ${minutes}m`
  };
}

/**
 * Maps streak count to TikTok-style color-evolving flame stages (3d, 10d, 30d, 100d).
 */
export function getTikTokFlameStage(currentStreak = 0) {
  const n = Math.max(0, Math.floor(Number(currentStreak) || 0));
  if (n === 0) {
    return {
      id: 'unlit',
      label: 'Unlit',
      minDays: 0,
      nextTarget: 1,
      progressRatio: 0,
      flameColor: '#71717a',
      coreColor: '#a1a1aa',
      glowColor: 'rgba(113, 113, 122, 0.2)'
    };
  }
  if (n < 3) {
    return {
      id: 'ignite',
      label: 'Spark',
      minDays: 1,
      nextTarget: 3,
      progressRatio: Math.min(1, n / 3),
      flameColor: '#ff7a18',
      coreColor: '#fde047',
      glowColor: 'rgba(255, 122, 24, 0.45)'
    };
  }
  if (n < 10) {
    return {
      id: 'flame_3',
      label: '3+ Flame',
      minDays: 3,
      nextTarget: 10,
      progressRatio: Math.min(1, (n - 3) / 7),
      flameColor: '#ff4d00',
      coreColor: '#ffd166',
      glowColor: 'rgba(255, 77, 0, 0.5)'
    };
  }
  if (n < 30) {
    return {
      id: 'flame_10',
      label: '10+ Pink',
      minDays: 10,
      nextTarget: 30,
      progressRatio: Math.min(1, (n - 10) / 20),
      flameColor: '#ff2e93',
      coreColor: '#ffd6e7',
      glowColor: 'rgba(255, 46, 147, 0.5)'
    };
  }
  if (n < 100) {
    return {
      id: 'flame_30',
      label: '30+ Blaze',
      minDays: 30,
      nextTarget: 100,
      progressRatio: Math.min(1, (n - 30) / 70),
      flameColor: '#a855f7',
      coreColor: '#f472b6',
      glowColor: 'rgba(168, 85, 247, 0.52)'
    };
  }
  return {
    id: 'flame_100',
    label: '100+ Blue',
    minDays: 100,
    nextTarget: 100,
    progressRatio: 1,
    flameColor: '#00d4ff',
    coreColor: '#e0f2fe',
    glowColor: 'rgba(0, 212, 255, 0.58)'
  };
}

/**
 * Returns the evolving Cyber Streak Pet stage based on streak length.
 */
export function getPetStage(currentStreak = 0) {
  const n = Math.max(0, Math.floor(Number(currentStreak) || 0));
  if (n < 3) {
    return {
      stage: 0,
      name: 'Cyber Egg',
      minDays: 0,
      nextStageDays: 3,
      hint: 'Hit a 3-day streak to hatch!'
    };
  }
  if (n < 10) {
    return {
      stage: 1,
      name: 'Baby Byte',
      minDays: 3,
      nextStageDays: 10,
      hint: 'Hatched! Keep the flame lit to evolve at 10d.'
    };
  }
  if (n < 30) {
    return {
      stage: 2,
      name: 'Cyber Scout',
      minDays: 10,
      nextStageDays: 30,
      hint: 'Visor unlocked! Next evolution at 30d.'
    };
  }
  if (n < 100) {
    return {
      stage: 3,
      name: 'SOC Guardian',
      minDays: 30,
      nextStageDays: 100,
      hint: 'Shield aura active! Blue flame legend at 100d.'
    };
  }
  return {
    stage: 4,
    name: 'Apex Legend',
    minDays: 100,
    nextStageDays: null,
    hint: 'Max evolution reached — unstoppable!'
  };
}

/**
 * Formats minutes as '1h 15m' or '25m'.
 */
export function formatDurationMinutes(totalMinutes) {
  const mins = Math.max(0, Math.round(Number(totalMinutes) || 0));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

function minutesUntil(nowMinutes, targetMinutes) {
  return (((targetMinutes - nowMinutes) % 1440) + 1440) % 1440;
}

/**
 * Returns the live shift-phase countdown message for the Focus view banner.
 */
export function getShiftCountdownStatus(
  now = new Date(),
  settings = {},
  dayType = 'shift',
  pendingCount = 0,
  activeGoal = null,
  routineBlocks = []
) {
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const hasGoal = Boolean(activeGoal && activeGoal.title);
  const durMinutes = hasGoal ? Math.max(0, Math.round(Number(activeGoal.targetMinutes) || 0)) : 0;
  const durLabel = durMinutes > 0 ? `${durMinutes}m` : '';
  const goalLabel = hasGoal ? (durLabel ? `${activeGoal.title} (${durLabel})` : activeGoal.title) : '';

  if (dayType === 'off') {
    const rollover = getTimeUntilShiftRollover(now);
    const linkedBlock =
      hasGoal && Array.isArray(routineBlocks)
        ? routineBlocks.find((b) => b && b.linkedGoalId === activeGoal.id && (b.startTime || b.start) && (b.endTime || b.end))
        : null;

    if (hasGoal && pendingCount > 0 && linkedBlock) {
      const bStart = linkedBlock.startTime || linkedBlock.start;
      const bEnd = linkedBlock.endTime || linkedBlock.end;
      const startMin = parseHHMMToMinutes(bStart);
      const endMin = parseHHMMToMinutes(bEnd);
      if (endMin !== null && isTimeInRange(nowMinutes, bStart, bEnd)) {
        const slotLeft = minutesUntil(nowMinutes, endMin);
        const fitsSlot = durMinutes <= slotLeft;
        return {
          phase: 'off',
          badge: 'Active Slot',
          text: fitsSlot
            ? `${goalLabel} · ${formatDurationMinutes(slotLeft)} left in slot`
            : `${goalLabel} · Only ${formatDurationMinutes(slotLeft)} left in slot`,
          isUrgent: !fitsSlot || slotLeft <= 15
        };
      }
      if (startMin !== null) {
        const untilSlot = minutesUntil(nowMinutes, startMin);
        return {
          phase: 'off',
          badge: 'Day Off',
          text: `${goalLabel} · Slot at ${formatHHMM(bStart)} (in ${formatDurationMinutes(untilSlot)})`,
          isUrgent: false
        };
      }
    }

    if (hasGoal && pendingCount > 0) {
      return {
        phase: 'off',
        badge: 'Day Off',
        text: `${goalLabel} · Reset in ${rollover.formatted}`,
        isUrgent: false
      };
    }

    return {
      phase: 'off',
      badge: 'Day Off',
      text:
        pendingCount > 0
          ? `${pendingCount} goal${pendingCount === 1 ? '' : 's'} left · Reset in ${rollover.formatted}`
          : 'All Day Off goals complete!',
      isUrgent: false
    };
  }

  const homeTime = settings.homeTime || '07:00';
  const wakeTime = '14:30';
  const cutoffTime = settings.cutoffTime || '16:00';
  const leaveTime = settings.leaveTime || '17:00';
  const shiftStartTime = settings.shiftStartTime || '18:00';
  const shiftEndTime = '06:00';

  const homeMin = parseHHMMToMinutes(homeTime) ?? 7 * 60;
  const wakeMin = parseHHMMToMinutes(wakeTime) ?? 14 * 60 + 30;
  const cutoffMin = parseHHMMToMinutes(cutoffTime) ?? 16 * 60;
  const leaveMin = parseHHMMToMinutes(leaveTime) ?? 17 * 60;
  const shiftStartMin = parseHHMMToMinutes(shiftStartTime) ?? 18 * 60;

  if (isTimeInRange(nowMinutes, homeTime, wakeTime)) {
    const left = minutesUntil(nowMinutes, wakeMin);
    return {
      phase: 'sleep',
      badge: 'Protected Sleep',
      text:
        hasGoal && pendingCount > 0
          ? `Wake ${formatHHMM(wakeTime)} (in ${formatDurationMinutes(left)}) · Next: ${goalLabel}`
          : `Wake at ${formatHHMM(wakeTime)} · in ${formatDurationMinutes(left)}`,
      isUrgent: false
    };
  }

  if (isTimeInRange(nowMinutes, wakeTime, cutoffTime)) {
    const left = minutesUntil(nowMinutes, cutoffMin);
    if (pendingCount <= 0) {
      return {
        phase: 'action',
        badge: `Pre-${formatHHMM(cutoffTime)}`,
        text: `All shift goals done before ${formatHHMM(cutoffTime)}!`,
        isUrgent: false
      };
    }
    if (hasGoal) {
      const fitsBeforeCutoff = durMinutes <= left;
      return {
        phase: 'action',
        badge: `Pre-${formatHHMM(cutoffTime)}`,
        text: fitsBeforeCutoff
          ? `${goalLabel} · ${formatDurationMinutes(left)} left before ${formatHHMM(cutoffTime)} prep`
          : `${goalLabel} won't fit in ${formatDurationMinutes(left)} before ${formatHHMM(cutoffTime)} — use 5m MVW`,
        isUrgent: !fitsBeforeCutoff || left <= 45
      };
    }
    return {
      phase: 'action',
      badge: `Pre-${formatHHMM(cutoffTime)}`,
      text: `${formatDurationMinutes(left)} left before ${formatHHMM(cutoffTime)} prep`,
      isUrgent: left <= 45
    };
  }

  if (isTimeInRange(nowMinutes, cutoffTime, leaveTime)) {
    const left = minutesUntil(nowMinutes, leaveMin);
    return {
      phase: 'prep',
      badge: 'Work Prep',
      text:
        hasGoal && pendingCount > 0
          ? `Leave ${formatHHMM(leaveTime)} (in ${formatDurationMinutes(left)}) · Queued: ${goalLabel}`
          : `Leave at ${formatHHMM(leaveTime)} · in ${formatDurationMinutes(left)}`,
      isUrgent: false
    };
  }

  if (isTimeInRange(nowMinutes, leaveTime, shiftStartTime)) {
    const left = minutesUntil(nowMinutes, shiftStartMin);
    return {
      phase: 'commute',
      badge: 'Commute In',
      text:
        hasGoal && pendingCount > 0
          ? `Shift at ${formatHHMM(shiftStartTime)} (in ${formatDurationMinutes(left)}) · Next: ${goalLabel}`
          : `Shift starts at ${formatHHMM(shiftStartTime)} · in ${formatDurationMinutes(left)}`,
      isUrgent: false
    };
  }

  if (isTimeInRange(nowMinutes, shiftStartTime, shiftEndTime)) {
    const left = minutesUntil(nowMinutes, 6 * 60);
    return {
      phase: 'work',
      badge: 'Night Shift',
      text:
        hasGoal && pendingCount > 0
          ? `Shift ends 6:00 AM (${formatDurationMinutes(left)} left) · Queued: ${goalLabel}`
          : `Shift ends 6:00 AM · ${formatDurationMinutes(left)} left`,
      isUrgent: false
    };
  }

  const left = minutesUntil(nowMinutes, homeMin);
  return {
    phase: 'commute_home',
    badge: 'Heading Home',
    text:
      hasGoal && pendingCount > 0
        ? `Home ${formatHHMM(homeTime)} (in ${formatDurationMinutes(left)}) · Queued: ${goalLabel}`
        : `Home at ${formatHHMM(homeTime)} · in ${formatDurationMinutes(left)}`,
    isUrgent: false
  };
}

/**
 * Checks whether unfinished goals should trigger the pre-prep cutoff alert.
 */
export function getCutoffReminderStatus(
  now = new Date(),
  settings = {},
  pendingGoals = [],
  effectiveDateKey = ''
) {
  const pendingTitles = Array.isArray(pendingGoals)
    ? pendingGoals.map((g) => g.title).filter(Boolean)
    : [];

  if (pendingTitles.length === 0) {
    return { isDue: false, shouldNotifyBrowser: false, pendingTitles: [], message: '' };
  }

  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const reminderMin = parseHHMMToMinutes(settings.cutoffReminderTime || '15:30') ?? 15 * 60 + 30;
  let leaveMin = parseHHMMToMinutes(settings.leaveTime || '17:00') ?? 17 * 60;
  if (leaveMin <= reminderMin) {
    leaveMin = reminderMin + 90;
  }

  const isDue = nowMinutes >= reminderMin && nowMinutes < leaveMin;
  const shouldNotifyBrowser = isDue && settings.lastCutoffNotifDate !== effectiveDateKey;
  const cutoffLabel = formatHHMM(settings.cutoffTime || '16:00');
  const preview = pendingTitles.slice(0, 2).join(', ');
  const extra = pendingTitles.length > 2 ? ` +${pendingTitles.length - 2} more` : '';
  const message = `${pendingTitles.length} goal${pendingTitles.length === 1 ? '' : 's'} unfinished before ${cutoffLabel}: ${preview}${extra}`;

  return {
    isDue,
    shouldNotifyBrowser,
    pendingTitles,
    message
  };
}

/**
 * Computes the 8-day cycle ("Shift Wrapped") summary from dailyHistory.
 */
export function computeEightDayWrapped(state = {}, effectiveDateKey, now = new Date()) {
  const history = state.dailyHistory || {};
  const rawDays = getRecentMomentumDays(history, effectiveDateKey, 8);
  const goalMap = new Map();
  for (const g of [...(state.goals?.shift || []), ...(state.goals?.off || [])]) {
    if (g && g.id) goalMap.set(g.id, g);
  }

  let activeDays = 0;
  let fullWins = 0;
  let mvwWins = 0;
  let savedDays = 0;
  let skippedCount = 0;
  let totalMinutes = 0;
  const categoryMinutes = new Map();
  const skipReasons = new Map();

  const shiftStats = { totalDays: 0, activeDays: 0, wins: 0, fullWins: 0, mvwWins: 0, minutes: 0 };
  const offStats = { totalDays: 0, activeDays: 0, wins: 0, fullWins: 0, mvwWins: 0, minutes: 0 };

  const pillarTotals = {
    htb: { id: 'htb', name: 'HTB SOC', minutes: 0, wins: 0 },
    security: { id: 'security', name: 'Security+', minutes: 0, wins: 0 },
    calisthenics: { id: 'calisthenics', name: 'Calisthenics', minutes: 0, wins: 0 }
  };

  let peakDay = null;

  const days = rawDays.map((day) => {
    const parsed = parseDateKey(day.dateKey);
    const noonDate = parsed
      ? new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate(), 12, 0, 0, 0)
      : new Date();
    const cycleInfo = getShiftCycleInfo(state.settings?.shiftStartDate, noonDate, 'auto');
    const dayType = cycleInfo.dayType;
    const phaseTag = `${dayType === 'shift' ? 'S' : 'O'}${cycleInfo.dayIndexInPhase}`;

    const statusesObj = history[day.dateKey]?.statuses || {};
    const entries = Object.entries(statusesObj);
    let dayHadWin = false;
    let dayMinutes = 0;
    let dayFullWins = 0;
    let dayMvwWins = 0;

    for (const [goalId, entry] of entries) {
      if (!entry) continue;
      const goal = goalMap.get(goalId);
      const tag = goal?.tag || 'Focus';
      const lowerTag = tag.toLowerCase();

      let pillarKey = null;
      if (lowerTag.includes('htb') || lowerTag.includes('lab')) {
        pillarKey = 'htb';
      } else if (
        lowerTag.includes('security') ||
        lowerTag.includes('recall') ||
        lowerTag.includes('log') ||
        lowerTag.includes('pbq') ||
        lowerTag.includes('audio')
      ) {
        pillarKey = 'security';
      } else if (lowerTag.includes('calisthenics') || lowerTag.includes('mobility')) {
        pillarKey = 'calisthenics';
      }

      if (entry.status === 'done') {
        const mins = Math.max(1, Number(goal?.baseMinutes) || 15);
        fullWins += 1;
        dayFullWins += 1;
        totalMinutes += mins;
        dayMinutes += mins;
        categoryMinutes.set(tag, (categoryMinutes.get(tag) || 0) + mins);
        if (pillarKey) {
          pillarTotals[pillarKey].minutes += mins;
          pillarTotals[pillarKey].wins += 1;
        }
        dayHadWin = true;
      } else if (entry.status === 'mvw_done') {
        mvwWins += 1;
        dayMvwWins += 1;
        totalMinutes += 5;
        dayMinutes += 5;
        categoryMinutes.set(tag, (categoryMinutes.get(tag) || 0) + 5);
        if (pillarKey) {
          pillarTotals[pillarKey].minutes += 5;
          pillarTotals[pillarKey].wins += 1;
        }
        dayHadWin = true;
      } else if (entry.status === 'streak_saved') {
        savedDays += 1;
        dayHadWin = true;
      } else if (entry.status === 'skipped') {
        skippedCount += 1;
        const reason = String(entry.skipReason || 'Other').trim();
        skipReasons.set(reason, (skipReasons.get(reason) || 0) + 1);
      }
    }

    const dayWins = dayFullWins + dayMvwWins;
    const bucket = dayType === 'shift' ? shiftStats : offStats;
    bucket.totalDays += 1;
    bucket.fullWins += dayFullWins;
    bucket.mvwWins += dayMvwWins;
    bucket.wins += dayWins;
    bucket.minutes += dayMinutes;

    if (dayHadWin) {
      activeDays += 1;
      bucket.activeDays += 1;
    }

    if (
      dayWins > 0 &&
      (!peakDay ||
        dayMinutes > peakDay.minutes ||
        (dayMinutes === peakDay.minutes && dayWins > peakDay.wins))
    ) {
      peakDay = {
        dateKey: day.dateKey,
        shortDate: day.shortDate,
        weekday: day.weekday,
        dayType,
        phaseTag,
        wins: dayWins,
        minutes: dayMinutes
      };
    }

    return {
      ...day,
      dayType,
      phaseTag,
      wins: dayWins,
      minutes: dayMinutes
    };
  });

  const totalWins = fullWins + mvwWins;
  const categories = Array.from(categoryMinutes.entries())
    .map(([name, minutes]) => ({
      name,
      minutes,
      percent: totalMinutes > 0 ? Math.round((minutes / totalMinutes) * 100) : 0
    }))
    .sort((a, b) => b.minutes - a.minutes);

  const pillars = [pillarTotals.htb, pillarTotals.security, pillarTotals.calisthenics].map((p) => ({
    ...p,
    percent: totalMinutes > 0 ? Math.round((p.minutes / totalMinutes) * 100) : 0
  }));

  let topSkipReason = null;
  for (const [reason, count] of skipReasons.entries()) {
    if (!topSkipReason || count > topSkipReason.count) {
      topSkipReason = { reason, count };
    }
  }

  const caliMinutes = pillarTotals.calisthenics.minutes;
  const secMinutes = pillarTotals.security.minutes + pillarTotals.htb.minutes;

  let persona = {
    title: 'Fresh 8-Day Cycle',
    tagline: 'Light your first win today to start building your cycle report.'
  };
  if (totalWins > 0) {
    if (mvwWins >= fullWins && mvwWins >= 2) {
      persona = {
        title: 'Clutch MVW Survivor',
        tagline: 'Even when night shifts hit hard, you refused to let the flame die.'
      };
    } else if (activeDays >= 6 && skippedCount === 0) {
      persona = {
        title: 'Zero-Excuse Grinder',
        tagline: 'Locked-in consistency across your 4-on / 4-off rotation.'
      };
    } else if (caliMinutes > secMinutes && caliMinutes > 0) {
      persona = {
        title: 'Iron Shift Athlete',
        tagline: 'Bodyweight training stayed sharp alongside your shift recovery.'
      };
    } else if (secMinutes >= caliMinutes && secMinutes > 0) {
      persona = {
        title: 'SOC Analyst in Training',
        tagline: 'Stacking Security+ & lab reps every cycle toward January.'
      };
    } else {
      persona = {
        title: 'Night-Shift Operator',
        tagline: 'Steady momentum across work nights and recovery days.'
      };
    }
  }

  const consistencyPct = Math.round((activeDays / 8) * 100);
  const grade =
    activeDays >= 7 ? 'S' : activeDays >= 5 ? 'A' : activeDays >= 3 ? 'B' : activeDays >= 1 ? 'C' : 'New';

  const anchorDate = parseDateKey(effectiveDateKey) || new Date(now.getFullYear(), now.getMonth(), now.getDate());
  anchorDate.setHours(0, 0, 0, 0);
  let janTarget = new Date(anchorDate.getFullYear(), 0, 31, 0, 0, 0, 0);
  if (anchorDate > janTarget) {
    janTarget = new Date(anchorDate.getFullYear() + 1, 0, 31, 0, 0, 0, 0);
  }
  const daysToSecPlusJan = Math.max(0, Math.round((janTarget - anchorDate) / MS_PER_DAY));

  let coachingTip;
  if (totalWins === 0) {
    coachingTip = 'Complete one 15m pre-4 PM task or 5m MVW today to start scoring your 8-day cycle.';
  } else if (shiftStats.wins === 0 && offStats.wins > 0) {
    coachingTip = 'Strong Days Off! Add one 5-min Calisthenics or HTB MVW before 4:00 PM on Shift Days.';
  } else if (topSkipReason?.reason === 'Too tired') {
    coachingTip = 'Tiredness hit hardest — flip Energy to Exhausted and lock 5m MVWs before 4 PM prep.';
  } else if (mvwWins >= 2) {
    coachingTip = 'Your 5m MVWs protected the streak on work days — stack deeper HTB labs on Days Off.';
  } else {
    coachingTip = 'Clean 4-on / 4-off balance! Keep timed Security+ blocks sharp ahead of January.';
  }

  const streakInfo = calculateStreak(history, effectiveDateKey, state.bestStreak);
  const flame = getTikTokFlameStage(streakInfo.currentStreak);
  const pet = getPetStage(streakInfo.currentStreak);

  const shareText = [
    `🔥 ShiftFocus 8-Day Wrapped — ${persona.title} (Grade ${grade})`,
    `• Consistency: ${activeDays}/8 days (${consistencyPct}%) | Wins: ${totalWins} (${fullWins} Full, ${mvwWins} MVW)`,
    `• 4-On Shifts: ${shiftStats.wins} wins (${formatDurationMinutes(shiftStats.minutes)}) | 4-Off Days: ${offStats.wins} wins (${formatDurationMinutes(offStats.minutes)})`,
    `• Pillars: HTB SOC ${formatDurationMinutes(pillarTotals.htb.minutes)} · Security+ ${formatDurationMinutes(pillarTotals.security.minutes)} · Calisthenics ${formatDurationMinutes(pillarTotals.calisthenics.minutes)}`,
    `• Flame: ${streakInfo.currentStreak}d (${flame.label}) | Pet: ${state.petName || 'Byte'} (${pet.name})`
  ].join('\n');

  return {
    days,
    activeDays,
    totalWins,
    fullWins,
    mvwWins,
    savedDays,
    skippedCount,
    totalMinutes,
    categories,
    pillars,
    shiftStats,
    offStats,
    peakDay,
    consistencyPct,
    grade,
    daysToSecPlusJan,
    coachingTip,
    topSkipReason,
    persona,
    streakDays: streakInfo.currentStreak,
    flame,
    pet,
    petName: state.petName || 'Byte',
    shareText
  };
}

export const MILESTONE_DAYS = [3, 10, 30, 100];

const MILESTONE_CELEBRATIONS = {
  3: {
    days: 3,
    title: '3-Day Spark Ignited!',
    badge: 'Ember Orange Flame',
    subtitle: 'Three straight shift-days protected. The starter habit is alive.',
    flameColor: '#ff4d00',
    coreColor: '#ffd166',
    glowColor: 'rgba(255, 77, 0, 0.55)'
  },
  10: {
    days: 10,
    title: '10-Day Pink Flame Unlocked!',
    badge: 'Hot Pink Streak',
    subtitle: 'Full 4-on / 4-off rotation cleared with momentum to spare.',
    flameColor: '#ff2e93',
    coreColor: '#ffd6e7',
    glowColor: 'rgba(255, 46, 147, 0.55)'
  },
  30: {
    days: 30,
    title: '30-Day Violet Blaze!',
    badge: 'Violet Blaze Tier',
    subtitle: 'One full month of night-shift discipline toward Security+ & SOC.',
    flameColor: '#a855f7',
    coreColor: '#f472b6',
    glowColor: 'rgba(168, 85, 247, 0.58)'
  },
  100: {
    days: 100,
    title: '100-Day Blue Nova Legend!',
    badge: 'Cyber Blue Legend',
    subtitle: 'Hundred-day unstoppable flame. Elite consistency under night shifts.',
    flameColor: '#00d4ff',
    coreColor: '#e0f2fe',
    glowColor: 'rgba(0, 212, 255, 0.6)'
  }
};

export function getMilestoneCelebration(days) {
  const n = Math.floor(Number(days) || 0);
  return MILESTONE_CELEBRATIONS[n] || null;
}

/**
 * Formats seconds into zero-padded HH:MM:SS parts for 1-second live countdowns.
 */
export function formatHMS(totalSeconds) {
  const clamped = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  return {
    hours,
    minutes,
    seconds,
    hh,
    mm,
    ss,
    formatted: `${hh}:${mm}:${ss}`
  };
}

/**
 * Returns elapsed seconds since 06:00:00 AM of the current effective shift day (0..86399).
 */
export function getShiftRelativeSeconds(now = new Date()) {
  const rawSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  const rolloverSec = SHIFT_ROLLOVER_HOUR * 3600;
  return rawSec >= rolloverSec ? rawSec - rolloverSec : rawSec + (86400 - rolloverSec);
}

/**
 * Converts HH:MM into seconds since 06:00:00 AM of the effective shift day.
 */
export function hhmmToShiftRelativeSeconds(hhmm, isEndOfDay = false) {
  const mins = parseHHMMToMinutes(hhmm);
  if (mins === null) return null;
  const rawSec = mins * 60;
  const rolloverSec = SHIFT_ROLLOVER_HOUR * 3600;
  if (isEndOfDay && rawSec === rolloverSec) return 86400;
  return rawSec >= rolloverSec ? rawSec - rolloverSec : rawSec + (86400 - rolloverSec);
}

/**
 * Builds the detailed, dynamically updating daily countdown queue for every pending goal.
 * Completed and skipped goals disappear from the active countdown queue immediately.
 */
export function computeDailyTaskCountdowns(
  now = new Date(),
  settings = {},
  dayType = 'shift',
  goals = [],
  statuses = {},
  routineBlocks = [],
  energy = 'normal'
) {
  const nowSec = getShiftRelativeSeconds(now);
  const rolloverSeconds = Math.max(0, 86400 - nowSec);

  const homeTime = settings.homeTime || '07:00';
  const homeSec = hhmmToShiftRelativeSeconds(homeTime) ?? 3600;
  const wakeSec = hhmmToShiftRelativeSeconds('14:30') ?? 30600;
  const cutoffTime = settings.cutoffTime || '16:00';
  const cutoffSec = hhmmToShiftRelativeSeconds(cutoffTime) ?? 36000;
  const leaveTime = settings.leaveTime || '17:00';
  const leaveSec = hhmmToShiftRelativeSeconds(leaveTime) ?? 39600;
  const shiftStartTime = settings.shiftStartTime || '18:00';
  const shiftStartSec = hhmmToShiftRelativeSeconds(shiftStartTime) ?? 43200;

  const safeGoals = Array.isArray(goals) ? goals : [];
  const safeStatuses = statuses || {};
  const safeBlocks = Array.isArray(routineBlocks) ? routineBlocks : [];

  let phaseInfo;
  if (dayType === 'shift') {
    if (nowSec < homeSec) {
      phaseInfo = {
        id: 'commute_home',
        badge: 'Heading Home',
        label: `Shift done — arrive home at ${formatHHMM(homeTime)}`,
        nextChangeLabel: 'Home in',
        nextChangeSeconds: homeSec - nowSec
      };
    } else if (nowSec < wakeSec) {
      phaseInfo = {
        id: 'sleep',
        badge: 'Protected Sleep',
        label: `Home ${formatHHMM(homeTime)} · Sleep until 2:30 PM`,
        nextChangeLabel: 'Wake in',
        nextChangeSeconds: wakeSec - nowSec
      };
    } else if (nowSec < cutoffSec) {
      phaseInfo = {
        id: 'action',
        badge: `Pre-${formatHHMM(cutoffTime)} Action Window`,
        label: `Finish pre-shift tasks before ${formatHHMM(cutoffTime)} prep`,
        nextChangeLabel: 'Prep cutoff in',
        nextChangeSeconds: cutoffSec - nowSec
      };
    } else if (nowSec < leaveSec) {
      phaseInfo = {
        id: 'prep',
        badge: 'Work Prep · No Tasks',
        label: `Prep meal, uniform & gear · Leave at ${formatHHMM(leaveTime)}`,
        nextChangeLabel: 'Leave in',
        nextChangeSeconds: leaveSec - nowSec
      };
    } else if (nowSec < shiftStartSec) {
      phaseInfo = {
        id: 'commute',
        badge: 'Commute In',
        label: `Heading to AMR Night Shift (${formatHHMM(shiftStartTime)})`,
        nextChangeLabel: 'Shift starts in',
        nextChangeSeconds: shiftStartSec - nowSec
      };
    } else {
      phaseInfo = {
        id: 'work',
        badge: 'Night Shift (6 PM–6 AM)',
        label: 'On shift — focus on work & rest after 6 AM',
        nextChangeLabel: 'Shift ends in',
        nextChangeSeconds: rolloverSeconds
      };
    }
  } else {
    const offMorningEnd = hhmmToShiftRelativeSeconds('10:30') ?? 16200;
    const offEveningStart = hhmmToShiftRelativeSeconds('18:00') ?? 43200;
    if (nowSec < offMorningEnd) {
      phaseInfo = {
        id: 'off_morning',
        badge: 'Day Off · Recovery',
        label: 'Recovery morning before full training',
        nextChangeLabel: 'Training in',
        nextChangeSeconds: offMorningEnd - nowSec
      };
    } else if (nowSec < offEveningStart) {
      phaseInfo = {
        id: 'off_deep',
        badge: 'Day Off · Deep Work',
        label: 'Full Calisthenics, Security+ & HTB SOC Labs',
        nextChangeLabel: 'Evening unwind in',
        nextChangeSeconds: offEveningStart - nowSec
      };
    } else {
      phaseInfo = {
        id: 'off_evening',
        badge: 'Day Off · Evening',
        label: 'Mobility, free time & sleep rhythm prep',
        nextChangeLabel: '6:00 AM reset in',
        nextChangeSeconds: rolloverSeconds
      };
    }
  }

  let completedCount = 0;
  let skippedCount = 0;
  const pendingEntries = [];

  safeGoals.forEach((goal, originalIndex) => {
    if (!goal || !goal.id) return;
    const entry = safeStatuses[goal.id];
    const st = entry?.status;
    if (st === 'done' || st === 'mvw_done') {
      completedCount += 1;
      return;
    }
    if (st === 'skipped') {
      skippedCount += 1;
      return;
    }
    pendingEntries.push({ goal, isMvw: st === 'mvw_active', originalIndex });
  });

  const queue = pendingEntries.map(({ goal, isMvw, originalIndex }) => {
    const targetMinutes = isMvw ? 5 : scaleDurationByEnergy(goal.baseMinutes, energy);
    const targetSeconds = targetMinutes * 60;
    const linkedBlock = safeBlocks.find(
      (b) => b && b.linkedGoalId === goal.id && (b.startTime || b.start) && (b.endTime || b.end)
    );
    const bStartStr = linkedBlock
      ? linkedBlock.startTime || linkedBlock.start
      : goal.scheduledStart || null;
    const bEndStr = linkedBlock
      ? linkedBlock.endTime || linkedBlock.end
      : goal.scheduledEnd || null;

    let state;
    let statusBadge;
    let countdownLabel;
    let countdownSeconds;
    let windowLabel;
    let progressRatio;
    let fitsInWindow;
    let isUrgent;
    let sortKey;

    if (bStartStr && bEndStr) {
      const slotStartSec = hhmmToShiftRelativeSeconds(bStartStr, false) ?? 0;
      let slotEndSec = hhmmToShiftRelativeSeconds(bEndStr, true) ?? 86400;
      if (slotEndSec <= slotStartSec) {
        slotEndSec = Math.min(86400, slotEndSec + 86400);
      }
      windowLabel = formatTimeRange(bStartStr, bEndStr);

      if (nowSec < slotStartSec) {
        state = 'upcoming';
        statusBadge = 'Upcoming';
        countdownLabel = 'Starts in';
        countdownSeconds = slotStartSec - nowSec;
        const slotDurationSec = Math.max(60, slotEndSec - slotStartSec);
        fitsInWindow = targetSeconds <= slotDurationSec;
        progressRatio = 0;
        isUrgent = false;
        sortKey = slotStartSec;
      } else if (nowSec < slotEndSec) {
        state = 'live';
        statusBadge = 'Live Slot';
        countdownLabel = 'Slot ends in';
        countdownSeconds = slotEndSec - nowSec;
        fitsInWindow = targetSeconds <= countdownSeconds;
        progressRatio = Math.min(
          1,
          Math.max(0, (nowSec - slotStartSec) / Math.max(1, slotEndSec - slotStartSec))
        );
        isUrgent = !fitsInWindow || countdownSeconds <= 900;
        sortKey = slotStartSec - 100000;
      } else {
        if (dayType === 'shift' && nowSec < cutoffSec) {
          state = 'overdue_cutoff';
          statusBadge = 'Overdue';
          countdownLabel = `Before ${formatHHMM(cutoffTime)} prep`;
          countdownSeconds = cutoffSec - nowSec;
        } else {
          state = 'overdue';
          statusBadge = 'Overdue';
          countdownLabel = 'Day reset in';
          countdownSeconds = rolloverSeconds;
        }
        fitsInWindow = targetSeconds <= countdownSeconds;
        progressRatio = 1;
        isUrgent = true;
        sortKey = slotStartSec - 200000;
      }
    } else if (dayType === 'shift' && nowSec < cutoffSec) {
      state = 'before_cutoff';
      statusBadge = `Pre-${formatHHMM(cutoffTime)}`;
      countdownLabel = `Until ${formatHHMM(cutoffTime)} prep`;
      windowLabel = `Finish by ${formatHHMM(cutoffTime)}`;
      countdownSeconds = cutoffSec - nowSec;
      fitsInWindow = targetSeconds <= countdownSeconds;
      progressRatio =
        nowSec <= wakeSec ? 0 : Math.min(1, (nowSec - wakeSec) / Math.max(1, cutoffSec - wakeSec));
      isUrgent = !fitsInWindow || countdownSeconds <= 2700;
      sortKey = cutoffSec - 1 + originalIndex;
    } else {
      state = 'day_window';
      statusBadge = dayType === 'off' ? 'Flexible' : 'Before Reset';
      countdownLabel = 'Until 6:00 AM reset';
      windowLabel = dayType === 'off' ? 'Flexible Day Off task' : 'Complete before 6:00 AM';
      countdownSeconds = rolloverSeconds;
      fitsInWindow = targetSeconds <= countdownSeconds;
      progressRatio = Math.min(1, nowSec / 86400);
      isUrgent = countdownSeconds <= 3600;
      sortKey = 86400 + originalIndex;
    }

    let fitMessage;
    if (state === 'upcoming') {
      fitMessage = fitsInWindow
        ? `Fits scheduled slot (${targetMinutes}m task)`
        : `Tight slot (${targetMinutes}m task) — 5m MVW ready`;
    } else if (fitsInWindow) {
      fitMessage = `Fits remaining window (${targetMinutes}m task)`;
    } else {
      fitMessage = `Exceeds remaining window (${targetMinutes}m) — try 5m MVW`;
    }

    return {
      goalId: goal.id,
      title: goal.title,
      tag: goal.tag || 'Focus',
      mvwNote: goal.mvwNote || 'Do just 5 minutes to protect your streak.',
      isMvw,
      targetMinutes,
      state,
      statusBadge,
      countdownLabel,
      countdownSeconds,
      hms: formatHMS(countdownSeconds),
      windowLabel,
      progressRatio,
      fitsInWindow,
      fitMessage,
      isUrgent,
      sortKey,
      originalIndex
    };
  });

  queue.sort((a, b) => a.sortKey - b.sortKey || a.originalIndex - b.originalIndex);

  const remainingMinutes = queue.reduce((sum, item) => sum + item.targetMinutes, 0);
  const availableMinutesBeforeCutoff = Math.floor(Math.max(0, cutoffSec - nowSec) / 60);
  const isPastCutoff = dayType === 'shift' && nowSec >= cutoffSec;
  const cutoffBudget = {
    availableMinutesBeforeCutoff,
    totalRemainingMinutes: remainingMinutes,
    fitsAllBeforeCutoff:
      dayType !== 'shift'
        ? true
        : nowSec < cutoffSec && remainingMinutes <= availableMinutesBeforeCutoff,
    isPastCutoff
  };

  let rawAnchors;
  if (dayType === 'shift') {
    rawAnchors = [
      { id: 'home', label: 'Home', time: formatHHMM(homeTime), targetSec: homeSec },
      { id: 'wake', label: 'Wake', time: formatHHMM('14:30'), targetSec: wakeSec },
      { id: 'cutoff', label: 'Prep Cutoff', time: formatHHMM(cutoffTime), targetSec: cutoffSec },
      { id: 'leave', label: 'Leave House', time: formatHHMM(leaveTime), targetSec: leaveSec },
      { id: 'shift', label: 'Shift Starts', time: formatHHMM(shiftStartTime), targetSec: shiftStartSec },
      { id: 'reset', label: '6 AM Reset', time: '6:00 AM', targetSec: 86400 }
    ];
  } else {
    rawAnchors = safeBlocks
      .filter((b) => b && b.linkedGoalId && (b.startTime || b.start))
      .slice(0, 4)
      .map((b) => {
        const startStr = b.startTime || b.start;
        return {
          id: b.id,
          label: b.category || b.title,
          time: formatHHMM(startStr),
          targetSec: hhmmToShiftRelativeSeconds(startStr, false) ?? 0
        };
      });
    rawAnchors.push({ id: 'reset', label: '6 AM Reset', time: '6:00 AM', targetSec: 86400 });
  }

  const anchors = rawAnchors.map((a) => {
    const passed = a.id !== 'reset' && nowSec >= a.targetSec;
    const remainingSeconds = Math.max(0, a.targetSec - nowSec);
    return {
      ...a,
      passed,
      remainingSeconds,
      hms: formatHMS(remainingSeconds)
    };
  });

  return {
    nextTask: queue[0] || null,
    queue,
    totalCount: safeGoals.length,
    completedCount,
    skippedCount,
    pendingCount: queue.length,
    remainingMinutes,
    allDone: queue.length === 0 && safeGoals.length > 0,
    rolloverSeconds,
    rolloverHms: formatHMS(rolloverSeconds),
    cutoffSeconds: Math.max(0, cutoffSec - nowSec),
    phaseInfo,
    cutoffBudget,
    anchors
  };
}



