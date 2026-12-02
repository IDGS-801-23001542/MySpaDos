import { createContext, useContext, useRef } from 'react';

const BookingDraftContext = createContext(null);
export function BookingDraftProvider({ children }) {
  const draft = useRef(null);
  return <BookingDraftContext.Provider value={draft}>{children}</BookingDraftContext.Provider>;
}
export function useBookingDraft() { return useContext(BookingDraftContext); }
