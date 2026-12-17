"use client";

import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { MEAL_PLAN_LABELS } from "@/features/rooms/lib/meal-plans";
import { createRatePlanAction, updateRatePlanAction } from "@/app/admin/(panel)/rates/actions";
import type { AdminRatePlan } from "@/features/rates/services/rates.service";
import { RatePlanForm } from "./rate-plan-form";

type TypeOption = { id: string; name: string };

export function SelectedPlan({ plan, roomTypes, canManage }: { plan: AdminRatePlan; roomTypes: TypeOption[]; canManage: boolean }) {
  const [editing, setEditing] = useState(false);
  if (editing) {
    return (
      <RatePlanForm
        label="Edit rate plan"
        lockRoomType
        defaults={{ roomTypeId: plan.roomTypeId, name: plan.name, mealPlan: plan.mealPlan, cancellationPolicy: plan.cancellationPolicy, sortOrder: plan.sortOrder, active: plan.active }}
        roomTypes={roomTypes}
        submitLabel="Save plan"
        onSave={(v) => updateRatePlanAction(plan.id, v)}
        onDone={() => setEditing(false)}
      />
    );
  }
  return (
    <div className="flex flex-wrap items-start gap-3">
      <div className="mr-auto grid gap-1">
        <h2 className="text-lg font-semibold">{plan.roomTypeName} — {plan.name}</h2>
        <p className="text-sm text-muted-foreground">
          {MEAL_PLAN_LABELS[plan.mealPlan]} · {plan.active ? "Bookable" : "Not bookable"}
        </p>
        {plan.cancellationPolicy ? <p className="text-sm">{plan.cancellationPolicy}</p> : null}
      </div>
      {canManage ? <Button type="button" variant="outline" size="sm" onClick={() => setEditing(true)}>Edit plan</Button> : null}
    </div>
  );
}

export function AddRatePlan({ roomTypes, defaultRoomTypeId }: { roomTypes: TypeOption[]; defaultRoomTypeId: string }) {
  const [round, setRound] = useState(0);
  return (
    <RatePlanForm
      key={round}
      label="Add rate plan"
      defaults={{ roomTypeId: defaultRoomTypeId, name: "", mealPlan: "room_only", cancellationPolicy: "", sortOrder: 0, active: true }}
      roomTypes={roomTypes}
      submitLabel="Add rate plan"
      onSave={async (v) => {
        const r = await createRatePlanAction(v);
        if (r.ok) setRound((n) => n + 1);
        return r;
      }}
    />
  );
}
