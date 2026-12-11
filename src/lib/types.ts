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

export type Diet = "veg" | "non_veg";

export type MenuItem = {
  id: string;
  name: string;
  category: string;
  description: string;
  pricePaise: number;
  diet: Diet;
  available: boolean;
};

export type OrderStatus = "placed" | "preparing" | "served";

export type OrderLine = {
  menuItemId: string;
  name: string;
  quantity: number;
  unitPricePaise: number;
};

export type Order = {
  id: string;
  reservationId: string;
  status: OrderStatus;
  lines: OrderLine[];
  clientRequestId?: string;
  createdAt: string;
};

export type PayMethod = "card" | "upi" | "pay_at_table";
export type PayPurpose = "deposit" | "bill" | "refund";
export type PaymentStanding = "unpaid" | "deposit" | "paid";

export type Payment = {
  id: string;
  reservationId: string;
  method: PayMethod;
  purpose: PayPurpose;
  /** Integer paise. Never a float, never taken from the browser. */
  amountPaise: number;
  /** False for "pay at table": recorded, but not treated as money received. */
  settles: boolean;
  clientRequestId?: string;
  createdAt: string;
};

export type StoreData = {
  tables: TableRecord[];
  reservations: Reservation[];
  menu?: MenuItem[];
  orders?: Order[];
  payments?: Payment[];
};

export type DerivedTableStatus = "free" | "reserved" | "seated" | "done";
