"use client";

import { useState } from "react";
import { DAYS_IN, MONTHS } from "@/lib/birthday-dates";

// Required birthday (day + month, no year) for sign-up forms (Kai, 7 Dec
// 2026). Posts as `birth_day` and `birth_month`; save it after the account is
// made with `saveMyBirthday` (attendee-actions).
export function BirthdaySelect({ label = "Birthday" }: { label?: string }) {
  const [day, setDay] = useState("");
  const [month, setMonth] = useState("");
  const max = month ? DAYS_IN[Number(month) - 1] : 31;
  const sel =
    "rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-base outline-none focus:border-navy focus:ring-2 focus:ring-pink/40";
  return (
    <fieldset>
      <legend className="mb-1.5 block text-sm font-medium text-stone-700">
        {label}
        <span className="font-normal text-stone-400">
          {" "}
          · day and month, no year
        </span>
      </legend>
      <div className="grid grid-cols-[6rem_1fr] gap-3">
        <select
          name="birth_day"
          aria-label="Birthday: day"
          required
          value={day}
          onChange={(e) => setDay(e.target.value)}
          className={sel}
        >
          <option value="">Day</option>
          {Array.from({ length: max }, (_, i) => (
            <option key={i + 1} value={i + 1}>
              {i + 1}
            </option>
          ))}
        </select>
        <select
          name="birth_month"
          aria-label="Birthday: month"
          required
          value={month}
          onChange={(e) => {
            const m = e.target.value;
            if (m && day && Number(day) > DAYS_IN[Number(m) - 1]) setDay("");
            setMonth(m);
          }}
          className={sel}
        >
          <option value="">Month</option>
          {MONTHS.map((name, i) => (
            <option key={name} value={i + 1}>
              {name}
            </option>
          ))}
        </select>
      </div>
    </fieldset>
  );
}
