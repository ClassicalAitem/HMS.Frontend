import { createContext, useContext } from 'react';

/** Shared by ShiftGuard: the signed-in person's shift and a way to ask for more time. */
export const ShiftContext = createContext(null);
export const useShift = () => useContext(ShiftContext);
