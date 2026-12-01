export const initialAttendanceState = {
  due: [], dismissed: [], snoozedUntil: {}, saving: false, error: '',
};

// El reducer gestiona la cola de avisos de asistencia, sin estados dispersos.
export function attendanceReducer(state, action) {
  switch (action.type) {
    case 'SYNC': {
      const live = new Set(action.due.map((item) => item.noticeKey));
      const dismissed = state.dismissed.filter((key) => live.has(key) && (state.snoozedUntil[key] || 0) > (action.now ?? 0));
      const snoozedUntil = Object.fromEntries(dismissed.map((key) => [key, state.snoozedUntil[key]]));
      return { ...state, due: action.due, dismissed, snoozedUntil };
    }
    case 'DISMISS':
      return { ...state, dismissed: [...new Set([...state.dismissed, action.id])], snoozedUntil: { ...state.snoozedUntil, [action.id]: action.until ?? Number.MAX_SAFE_INTEGER }, error: '' };
    case 'REARM':
      return { ...state, dismissed: [], snoozedUntil: {}, error: '' };
    case 'START':
      return { ...state, saving: true, error: '' };
    case 'DONE':
      return { ...state, saving: false, error: '',
        due: state.due.filter((item) => item.id !== action.id),
        dismissed: [...state.dismissed, action.id] };
    case 'ERROR':
      return { ...state, saving: false, error: action.message };
    case 'CLEAR':
      return initialAttendanceState;
    default:
      return state;
  }
}
