import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BulkInventoryForm } from "@/features/inventory/components/admin/bulk-inventory-form";
import { MonthGrid } from "@/features/rates/components/admin/month-grid";
import { hasPermission } from "@/shared/lib/permissions/permissions";
import { todayInResort } from "@/shared/lib/date-range";
import { requirePagePermission } from "@/features/auth/services/session";
import { getInventoryMonth } from "@/features/inventory/services/inventory.service";
import { monthRange } from "@/features/rates/services/rates.service";
import { listRoomTypes } from "@/features/rooms/services/room-types.service";

export const metadata: Metadata = { title: "Inventory" };

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

async function Inventory({ searchParams }: { searchParams: PageProps<"/admin/inventory">["searchParams"] }) {
  const user = await requirePagePermission("inventory.view");
  const canManage = hasPermission(user.permissions, "inventory.manage");
  const params = await searchParams;
  const typeParam = typeof params.type === "string" ? params.type : undefined;
  const month = typeof params.month === "string" && MONTH.test(params.month) ? params.month : todayInResort().slice(0, 7);

  const roomTypes = await listRoomTypes();
  const type = roomTypes.find((t) => t.id === typeParam) ?? roomTypes[0];
  if (!type) return <p className="text-sm text-muted-foreground">No room types yet. Add them on the Rooms page.</p>;

  const days = await getInventoryMonth(type.id, month);
  const { from, to } = monthRange(month);
  const href = (t: string, m: string) => `/admin/inventory?type=${t}&month=${m}`;

  return (
    <div className="grid gap-6 lg:grid-cols-[14rem_1fr]">
      <nav aria-label="Room types" className="grid content-start gap-1 text-sm">
        {roomTypes.map((t) => (
          <Link
            key={t.id}
            href={href(t.id, month)}
            aria-current={t.id === type.id ? "page" : undefined}
            className={`rounded-md px-3 py-2 hover:bg-muted ${t.id === type.id ? "bg-muted font-medium" : ""}`}
          >
            {t.name}
          </Link>
        ))}
      </nav>
      <div className="grid min-w-0 gap-6">
        <div className="grid gap-1">
          <h2 className="text-lg font-semibold">{type.name}</h2>
          <p className="text-sm text-muted-foreground">
            {type.roomCount === 1 ? "1 physical room" : `${type.roomCount} physical rooms`} (not counting retired rooms)
          </p>
        </div>
        <MonthGrid
          month={month}
          days={days}
          title="Inventory"
          hrefFor={(m) => href(type.id, m)}
          highlight={(d) => d.available === 0}
          renderDay={(d) => (
            <>
              <span className="text-sm">Available <strong className="text-base">{d.available}</strong></span>
              {d.available === 0 ? <span className="font-medium text-destructive">No rooms left</span> : null}
              <span className="text-muted-foreground">{d.isDefaultTotal ? `Total ${d.totalRooms} (default)` : `Total ${d.totalRooms}`}</span>
              {d.outOfOrder ? <span>Out of order {d.outOfOrder}</span> : null}
              {d.manualAdjustment ? <span>Adj. {d.manualAdjustment > 0 ? `+${d.manualAdjustment}` : `−${-d.manualAdjustment}`}</span> : null}
              {d.booked ? <span>Booked {d.booked}</span> : null}
            </>
          )}
        />
        {canManage ? <BulkInventoryForm key={`${type.id}-${month}`} roomTypeId={type.id} from={from} to={to} /> : null}
      </div>
    </div>
  );
}

export default function InventoryPage(props: PageProps<"/admin/inventory">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading inventory…</p>}>
      <Inventory searchParams={props.searchParams} />
    </Suspense>
  );
}
