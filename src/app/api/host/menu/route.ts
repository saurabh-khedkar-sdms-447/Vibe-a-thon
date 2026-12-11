import { isStaff, requireStaff } from "@/lib/auth-core";
import { asString, failureResponse, readJsonBody, serverError } from "@/lib/http";
import { updateMenuItem } from "@/lib/menu-admin";
import { readStore, transact } from "@/lib/store";

export async function GET(request: Request) {
  const staff = requireStaff(request, "manager");
  if (!isStaff(staff)) return staff;
  try {
    const store = await readStore();
    return Response.json({ menu: store.menu ?? [] });
  } catch (error) {
    return serverError("GET /api/host/menu failed", error);
  }
}

export async function POST(request: Request) {
  const staff = requireStaff(request, "manager");
  if (!isStaff(staff)) return staff;
  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  try {
    const result = await transact((store) =>
      updateMenuItem(store, asString(parsed.body.id), {
        available: parsed.body.available,
        pricePaise: parsed.body.pricePaise,
      }),
    );
    if (!result.ok) return failureResponse(result);
    return Response.json({ item: result.value });
  } catch (error) {
    return serverError("POST /api/host/menu failed", error);
  }
}
