// A user's e-mail is also their sign-in name, and answers that name a person (who rang up a sale, opened a register,
// recorded a cash movement, asked for stock) are read by cashiers too, so they carry the person's id and name only.
export const NAMED_PERSON = { select: { id: true, name: true } } as const;
