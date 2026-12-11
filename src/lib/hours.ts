import { RESTAURANT_CONFIG as CFG } from "./config";
import { parseHm, zonedParts } from "./time";

export type TodaysHours = {
  weekday: string;
  openTime: string;
  closeTime: string;
  lastSeatingTime: string;
  openNow: boolean;
};

/** Same hours every day. Open from openTime up to, but not including, closeTime. */
export function todaysHours(now: Date): TodaysHours {
  const parts = zonedParts(now);
  const minutes = Number(parts.hour) * 60 + Number(parts.minute);
  const open = parseHm(CFG.openTime);
  const close = parseHm(CFG.closeTime);
  const openMin = open.hour * 60 + open.minute;
  const closeMin = close.hour * 60 + close.minute;
  return {
    weekday: new Intl.DateTimeFormat("en-IN", { timeZone: CFG.timezone, weekday: "long" }).format(now),
    openTime: CFG.openTime,
    closeTime: CFG.closeTime,
    lastSeatingTime: CFG.lastSeatingTime,
    openNow: minutes >= openMin && minutes < closeMin,
  };
}
