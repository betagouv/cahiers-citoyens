CREATE TABLE "bot_room_requests" (
	"room_id" text PRIMARY KEY NOT NULL,
	"inviter" text NOT NULL,
	"status" text NOT NULL,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	CONSTRAINT "bot_room_requests_status_check" CHECK ("bot_room_requests"."status" in ('pending', 'accepted', 'refused', 'expired')),
	CONSTRAINT "bot_room_requests_decision_check" CHECK (("bot_room_requests"."status" = 'pending') = ("bot_room_requests"."decided_by" is null) and ("bot_room_requests"."decided_by" is null) = ("bot_room_requests"."decided_at" is null))
);
--> statement-breakpoint
CREATE TABLE "bot_rooms" (
	"room_id" text PRIMARY KEY NOT NULL,
	"approved_by" text NOT NULL,
	"approved_at" timestamp with time zone NOT NULL,
	"mac" text NOT NULL
);
