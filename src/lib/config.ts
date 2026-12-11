export const RESTAURANT_CONFIG = {
  name: "Saffron Table",
  tagline: "A neighbourhood kitchen for long lunches and late tables.",
  address: "14 Residency Lane",
  city: "Bengaluru",
  neighbourhood: "A quiet lane off the market road, with window seats and a small private room.",
  timezone: "Asia/Kolkata",
  openTime: "11:00",
  lastSeatingTime: "21:00",
  closeTime: "22:30",
  turnTimeMinutes: 90,
  gracePeriodMinutes: 15,
  slotIntervalMinutes: 15,
  bookingHorizonDays: 30,
  tableResetMinutes: 10,
  /** Optional booking deposit, in paise. Applied to the bill. Assumption: ₹500. Simulated only. */
  depositPaise: 50_000,
} as const;

export type RestaurantConfig = typeof RESTAURANT_CONFIG;

/** Room layout for the host floor plan. Tables not listed here appear under "Other tables". */
export const FLOOR_ZONES: ReadonlyArray<{ name: string; tableIds: readonly string[] }> = [
  { name: "Window", tableIds: ["tbl-01", "tbl-02", "tbl-03"] },
  { name: "Main floor", tableIds: ["tbl-04", "tbl-05", "tbl-06", "tbl-07", "tbl-08", "tbl-09", "tbl-10"] },
  { name: "Private room", tableIds: ["tbl-11", "tbl-12"] },
];
