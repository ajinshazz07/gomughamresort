"use client";

import { useState, useSyncExternalStore } from "react";

export type RoomOption = { slug: string; name: string };

const subscribeNever = () => () => {};
const browserToday = () => new Date().toLocaleDateString("en-CA");
const serverToday = () => undefined;

const field = "w-full bg-transparent font-kr-label text-sm text-kr-ink outline-none";
const label = "eyebrow mb-2 block text-[0.625rem] text-kr-secondary";

/** The booking bar at the bottom of the cinematic hero. Sends the guest to /book with the dates and guests filled in. */
export function HeroBookingBar({ rooms }: { rooms: RoomOption[] }) {
  // Today's date is read in the browser, so the server-rendered page stays the same for everyone.
  const today = useSyncExternalStore(subscribeNever, browserToday, serverToday);
  const [checkIn, setCheckIn] = useState("");

  return (
    <form action="/book" method="get" className="mx-auto grid w-full max-w-[1200px] bg-kr-ivory md:grid-cols-[1fr_1fr_0.8fr_1fr_auto]">
      <div className="border-b border-kr-ink/10 px-6 py-4 md:border-r md:border-b-0">
        <label htmlFor="hb-in" className={label}>Check in</label>
        <input id="hb-in" name="checkIn" type="date" required min={today} value={checkIn} onChange={(e) => setCheckIn(e.target.value)} className={field} />
      </div>
      <div className="border-b border-kr-ink/10 px-6 py-4 md:border-r md:border-b-0">
        <label htmlFor="hb-out" className={label}>Check out</label>
        <input id="hb-out" name="checkOut" type="date" required min={checkIn || today} className={field} />
      </div>
      <div className="border-b border-kr-ink/10 px-6 py-4 md:border-r md:border-b-0">
        <label htmlFor="hb-guests" className={label}>Guests</label>
        <select id="hb-guests" name="adults" defaultValue="2" className={field}>
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <option key={n} value={n}>{n} {n === 1 ? "guest" : "guests"}</option>
          ))}
        </select>
      </div>
      <div className="border-b border-kr-ink/10 px-6 py-4 md:border-b-0">
        <label htmlFor="hb-room" className={label}>Room preference</label>
        <select id="hb-room" name="roomType" defaultValue="" className={field}>
          <option value="">No preference</option>
          {rooms.map((r) => (
            <option key={r.slug} value={r.slug}>{r.name}</option>
          ))}
        </select>
      </div>
      <button type="submit" className="eyebrow bg-kr-forest px-10 py-6 text-kr-ivory transition-colors hover:bg-kr-ink md:min-w-[17rem]">
        Check availability
      </button>
    </form>
  );
}
