export type ReservationStatus =
  | "booked"
  | "seated"
  | "completed"
  | "cancelled"
  | "no_show";

export type ReservationSource = "guest" | "walk_in";

export type TableRecord = {
  id: string;
  name: string;
  capacity: number;
};

export type Reservation = {
  id: string;
  reference: string;
  tableId: string;
  partySize: number;
  start: string;
  end: string;
  status: ReservationStatus;
  guestName: string;
  phone: string;
  source: ReservationSource;
  clientRequestId?: string;
  seatedAt?: string;
  completedAt?: string;
  createdAt: string;
};

export type StoreData = {
  tables: TableRecord[];
  reservations: Reservation[];
};

export type DerivedTableStatus = "free" | "reserved" | "seated" | "done";
