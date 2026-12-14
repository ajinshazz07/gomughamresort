import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type SearchValues = { checkIn: string; checkOut: string; adults: string; children: string; rooms: string; roomType?: string };

/** A plain GET form: works before JavaScript loads, and the address is the search (shareable, and the login `next`). */
export function SearchForm({ values, minDate }: { values: SearchValues; minDate: string }) {
  const field = "grid gap-1.5";
  return (
    <form action="/book" method="get" className="grid grid-cols-2 items-end gap-3 rounded-xl border p-4 sm:grid-cols-3 lg:grid-cols-6">
      <div className={field}>
        <Label htmlFor="book-check-in">Check-in</Label>
        <Input id="book-check-in" name="checkIn" type="date" min={minDate} defaultValue={values.checkIn} required />
      </div>
      <div className={field}>
        <Label htmlFor="book-check-out">Check-out</Label>
        <Input id="book-check-out" name="checkOut" type="date" min={minDate} defaultValue={values.checkOut} required />
      </div>
      <div className={field}>
        <Label htmlFor="book-adults">Adults</Label>
        <Input id="book-adults" name="adults" type="number" min={1} max={20} defaultValue={values.adults} required />
      </div>
      <div className={field}>
        <Label htmlFor="book-children">Children</Label>
        <Input id="book-children" name="children" type="number" min={0} max={20} defaultValue={values.children} />
      </div>
      <div className={field}>
        <Label htmlFor="book-rooms">Rooms</Label>
        <Input id="book-rooms" name="rooms" type="number" min={1} max={5} defaultValue={values.rooms} />
      </div>
      {values.roomType ? <input type="hidden" name="roomType" value={values.roomType} /> : null}
      <Button type="submit" className="col-span-2 sm:col-span-1">Search</Button>
    </form>
  );
}
