import { RESTAURANT_CONFIG } from "./config";
import type { Reservation, StoreData, TableRecord } from "./types";
import { addMinutes, dateKey, zonedTime } from "./time";

export const SEED_TABLES: TableRecord[] = [
  { id: "tbl-01", name: "T1", capacity: 2 },
  { id: "tbl-02", name: "T2", capacity: 2 },
  { id: "tbl-03", name: "T3", capacity: 2 },
  { id: "tbl-04", name: "T4", capacity: 4 },
  { id: "tbl-05", name: "T5", capacity: 4 },
  { id: "tbl-06", name: "T6", capacity: 4 },
  { id: "tbl-07", name: "T7", capacity: 4 },
  { id: "tbl-08", name: "T8", capacity: 6 },
  { id: "tbl-09", name: "T9", capacity: 6 },
  { id: "tbl-10", name: "T10", capacity: 6 },
  { id: "tbl-11", name: "T11", capacity: 8 },
  { id: "tbl-12", name: "T12", capacity: 10 },
];

function reservation(input: {
  id: string;
  reference: string;
  tableId: string;
  partySize: number;
  start: Date;
  status: Reservation["status"];
  guestName: string;
  phone: string;
  source?: Reservation["source"];
}): Reservation {
  const end = addMinutes(input.start, RESTAURANT_CONFIG.turnTimeMinutes);
  const seated = input.status === "seated";
  return {
    id: input.id,
    reference: input.reference,
    tableId: input.tableId,
    partySize: input.partySize,
    start: input.start.toISOString(),
    end: end.toISOString(),
    status: input.status,
    guestName: input.guestName,
    phone: input.phone,
    source: input.source ?? "guest",
    seatedAt: seated ? input.start.toISOString() : undefined,
    completedAt: input.status === "completed" ? end.toISOString() : undefined,
    createdAt: addMinutes(input.start, -120).toISOString(),
  };
}

/** Sample day around "now" so the floor shows every state when the app first starts. */
export function createSeedData(now = new Date()): StoreData {
  const today = dateKey(now);
  const evening = (hm: string) => zonedTime(today, hm);

  const reservations: Reservation[] = [
    reservation({ id: "res-01", reference: "TF-4K2M", tableId: "tbl-01", partySize: 2, start: addMinutes(now, -240), status: "completed", guestName: "Ananya Rao", phone: "9811100001" }),
    reservation({ id: "res-02", reference: "TF-8Q1P", tableId: "tbl-04", partySize: 3, start: addMinutes(now, -180), status: "no_show", guestName: "Vikram Shah", phone: "9811100002" }),
    reservation({ id: "res-03", reference: "TF-2N7C", tableId: "tbl-05", partySize: 4, start: addMinutes(now, -120), status: "cancelled", guestName: "Meera Iyer", phone: "9811100003" }),
    reservation({ id: "res-04", reference: "TF-WALK", tableId: "tbl-06", partySize: 2, start: addMinutes(now, -25), status: "seated", guestName: "Walk-in", phone: "", source: "walk_in" }),
    reservation({ id: "res-05", reference: "TF-9H3L", tableId: "tbl-08", partySize: 5, start: addMinutes(now, -10), status: "seated", guestName: "Kabir Menon", phone: "9811100005" }),
    reservation({ id: "res-06", reference: "TF-1B6D", tableId: "tbl-02", partySize: 2, start: addMinutes(now, 10), status: "booked", guestName: "Sana Qureshi", phone: "9811100006" }),
    reservation({ id: "res-07", reference: "TF-6LTE", tableId: "tbl-07", partySize: 4, start: addMinutes(now, -20), status: "booked", guestName: "Rohan Das", phone: "9811100010" }),
    reservation({ id: "res-08", reference: "TF-5T0W", tableId: "tbl-09", partySize: 6, start: evening("19:00"), status: "booked", guestName: "Priya Nair", phone: "9811100009" }),
    reservation({ id: "res-09", reference: "TF-7R4E", tableId: "tbl-11", partySize: 7, start: evening("19:30"), status: "booked", guestName: "The Fernandes party", phone: "9811100007" }),
    reservation({ id: "res-10", reference: "TF-3M8A", tableId: "tbl-12", partySize: 9, start: evening("20:00"), status: "booked", guestName: "Office dinner", phone: "9811100008" }),
  ];

  return { tables: SEED_TABLES, reservations };
}
