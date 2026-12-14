import { z } from "zod";

export const cancelReasonSchema = z.string().trim().min(1, "Give a reason (up to 500 characters).").max(500, "Give a reason (up to 500 characters).");
export const staffNoteSchema = z.string().trim().max(500, "Use at most 500 characters.").default("");
export const roomIdsSchema = z.array(z.guid()).min(1, "Choose the rooms to assign.").max(5, "Choose at most 5 rooms.");
