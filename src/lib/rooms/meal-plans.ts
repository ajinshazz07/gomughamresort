export const MEAL_PLANS = ["room_only", "breakfast", "half_board", "full_board"] as const;
export type MealPlan = (typeof MEAL_PLANS)[number];

export const MEAL_PLAN_LABELS: Record<MealPlan, string> = {
  room_only: "Room only (EP)",
  breakfast: "Breakfast included (CP)",
  half_board: "Half board (MAP)",
  full_board: "Full board (AP)",
};
