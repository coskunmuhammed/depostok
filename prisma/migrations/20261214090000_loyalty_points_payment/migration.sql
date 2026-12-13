-- A sale paid with loyalty points needs its own tender, so reports do not count it as money in the till.
ALTER TYPE "PaymentType" ADD VALUE IF NOT EXISTS 'LOYALTY_POINTS';
